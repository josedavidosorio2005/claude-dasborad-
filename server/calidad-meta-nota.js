// calidad-meta-nota.js — 09/12/2026 (decisión de Edwin, transmitida por el usuario: «las metas de Calidad se ponen
// solas»; opciones elegidas: «Nota por asesor» y «Promedio contra meta»). META DE NOTA de Calidad por asesor:
//  - Cada campaña tiene UNA meta de nota, igual para todos sus asesores: 85 % por defecto (META_DEFECTO, en el
//    código: ni el deploy ni el arranque escriben una meta). Un administrador la puede cambiar en Admin › Metas
//    Calidad › «Meta de nota»; solo entonces queda una fila en calidad_meta_nota_campana.
//  - Una meta puesta a mano para un asesor (calidad_meta_nota_asesor, por la clave de nombre de la Fase 361) siempre
//    gana sobre la de la campaña. Los asesores nuevos toman solos la de su campaña: no hay que dar de alta a nadie.
//  - El cumplimiento (cumple si su nota promedio del mes es >= su meta) lo calcula el navegador con
//    public/js/calidad-meta-nota-logic.js, sobre los monitoreos que ya muestra el módulo de Calidad.
//  - No toca cronograma_metas (las metas de MONITOREOS de los evaluadores) ni ninguna meta ya guardada.
'use strict';

const { calClaveNombre } = require('../public/js/calidad-nombre-clave.js');

const META_DEFECTO = 85;

// Tablas nuevas, solo con IF NOT EXISTS (no tocan datos). Las crea db.js al arrancar.
function asegurarTablas(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS calidad_meta_nota_campana (
      campana TEXT PRIMARY KEY,
      metaPct REAL NOT NULL,
      actualizadoPor TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS calidad_meta_nota_asesor (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      asesorClave TEXT NOT NULL,
      asesor TEXT NOT NULL,
      metaPct REAL NOT NULL,
      actualizadoPor TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      UNIQUE(campana, asesorClave)
    );
  `);
}

// La meta con un decimal como mucho (la validación de la ruta ya exige 0 < meta <= 100).
function redondear(v) {
  return Math.round(Number(v) * 10) / 10;
}

// El nombre como se muestra (espacios de más fuera) y su clave; null si no queda nombre.
function nombreYClave(v) {
  const asesor = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const clave = calClaveNombre(asesor);
  return asesor && clave ? { asesor, clave } : null;
}

// La meta de la campaña: la que puso un administrador o, si no hay, la de por defecto.
function metaCampana(db, campana) {
  const r = db.prepare('SELECT metaPct FROM calidad_meta_nota_campana WHERE campana = ?').get(campana);
  return r ? { metaPct: r.metaPct, de: 'admin' } : { metaPct: META_DEFECTO, de: 'defecto' };
}

// Lo que necesita el módulo de Calidad de una campaña para calcular el cumplimiento. Solo lee.
function leer(db, campana) {
  const c = metaCampana(db, campana);
  const asesores = db
    .prepare('SELECT id, asesor, metaPct FROM calidad_meta_nota_asesor WHERE campana = ? ORDER BY asesor')
    .all(campana);
  return { campana, metaDefecto: META_DEFECTO, metaCampana: c.metaPct, metaCampanaDe: c.de, asesores };
}

// Administración: la meta de cada campaña (la puesta por un administrador o la de por defecto) y las puestas a mano.
function leerTodo(db, campanas) {
  const puestas = {};
  for (const r of db.prepare('SELECT campana, metaPct, actualizadoPor, updatedAt FROM calidad_meta_nota_campana').all()) {
    puestas[r.campana] = r;
  }
  const nombres = Array.from(new Set([...(campanas || []), ...Object.keys(puestas)]));
  return {
    metaDefecto: META_DEFECTO,
    campanas: nombres.map((campana) => {
      const p = puestas[campana];
      return p
        ? { campana, metaPct: p.metaPct, de: 'admin', actualizadoPor: p.actualizadoPor, updatedAt: p.updatedAt }
        : { campana, metaPct: META_DEFECTO, de: 'defecto', actualizadoPor: '', updatedAt: null };
    }),
    asesores: db
      .prepare('SELECT id, campana, asesor, metaPct, actualizadoPor, updatedAt FROM calidad_meta_nota_asesor ORDER BY campana, asesor')
      .all(),
  };
}

// Nombres para sugerir en Administración (solo el administrador): los asesores de los monitoreos de la campaña y sus
// usuarios ASESOR activos, uno por clave de nombre.
function nombresDeCampana(db, campana) {
  const vistos = new Map();
  const filas = db.prepare('SELECT DISTINCT asesor AS nombre FROM monitoreos WHERE campana = ?').all(campana)
    .concat(db.prepare("SELECT nombre FROM users WHERE rol = 'ASESOR' AND active = 1 AND asesorCampana = ?").all(campana));
  for (const f of filas) {
    const n = nombreYClave(f.nombre);
    if (n && n.clave !== 'invalid date' && !vistos.has(n.clave)) vistos.set(n.clave, n.asesor);
  }
  return Array.from(vistos.values()).sort((x, y) => x.localeCompare(y, 'es')).slice(0, 3000);
}

function guardarCampana(db, campana, metaPct, quien) {
  const meta = redondear(metaPct);
  const antes = db.prepare('SELECT metaPct FROM calidad_meta_nota_campana WHERE campana = ?').get(campana);
  db.prepare(`INSERT INTO calidad_meta_nota_campana (campana, metaPct, actualizadoPor, updatedAt) VALUES (?, ?, ?, ?)
    ON CONFLICT(campana) DO UPDATE SET metaPct = excluded.metaPct, actualizadoPor = excluded.actualizadoPor,
      updatedAt = excluded.updatedAt`)
    .run(campana, meta, quien || '', new Date().toISOString());
  return { campana, antes: antes ? antes.metaPct : null, metaPct: meta };
}

// Pone (o cambia) la meta de UN asesor. Devuelve null si el nombre no sirve.
function guardarAsesor(db, campana, nombre, metaPct, quien) {
  const n = nombreYClave(nombre);
  if (!n) return null;
  const meta = redondear(metaPct);
  const now = new Date().toISOString();
  const antes = db
    .prepare('SELECT metaPct FROM calidad_meta_nota_asesor WHERE campana = ? AND asesorClave = ?')
    .get(campana, n.clave);
  db.prepare(`INSERT INTO calidad_meta_nota_asesor (campana, asesorClave, asesor, metaPct, actualizadoPor, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(campana, asesorClave) DO UPDATE SET asesor = excluded.asesor, metaPct = excluded.metaPct,
      actualizadoPor = excluded.actualizadoPor, updatedAt = excluded.updatedAt`)
    .run(campana, n.clave, n.asesor, meta, quien || '', now, now);
  const fila = db
    .prepare('SELECT id, campana, asesor, metaPct FROM calidad_meta_nota_asesor WHERE campana = ? AND asesorClave = ?')
    .get(campana, n.clave);
  return Object.assign({ antes: antes ? antes.metaPct : null }, fila);
}

// Quita SOLO una meta puesta a mano (el asesor vuelve a la de su campaña). Devuelve la fila quitada o null.
function quitarAsesor(db, id) {
  const fila = db.prepare('SELECT id, campana, asesor, metaPct FROM calidad_meta_nota_asesor WHERE id = ?').get(id);
  if (!fila) return null;
  db.prepare('DELETE FROM calidad_meta_nota_asesor WHERE id = ?').run(id);
  return fila;
}

module.exports = {
  META_DEFECTO, asegurarTablas, nombreYClave, metaCampana, leer, leerTodo, nombresDeCampana, guardarCampana, guardarAsesor,
  quitarAsesor,
};
