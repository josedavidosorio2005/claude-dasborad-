// inv-estado.js — P2 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el Inventario de activos tecnológicos de
// Edwin guarda en el servidor en vez del navegador. Su documento se parte por secciones (cada tipo de elemento,
// agentes, asignaciones, actas, historial, listas…), cada una con su `version`:
//   - un guardado trae todas las secciones que cambiaron y se hace completo o no se hace (una entrega toca 4 o 5);
//   - si otra persona guardó antes alguna, responde 409 con lo que hay y no guarda nada;
//   - inv_bitacora dice quién guardó, cuándo y cuántos registros quedaron, NUNCA el contenido;
//   - antes de un cambio grande («Borrar todo», «Restaurar», importar un Excel) queda una copia en inv_respaldo.
// Las secciones y la revisión de los códigos internos son las mismas del navegador (inventario-api.js).
// Quién: el administrador completo y el rol SISTEMAS, como el inventario de antes.
'use strict';

const { esSeccion, esObjeto, vacio, revisarCopia } = require('../public/gestion-humana/inventario-api.js');

const TABLAS = Object.freeze(['inv_estado', 'inv_bitacora', 'inv_respaldo', 'inv_archivos']);
const MAX_BYTES = 6 * 1024 * 1024; // por sección (el cuerpo de esta ruta admite 8 MB)
const MAX_SECCIONES = 100;
const CAMBIO_GRANDE = 20; // registros que se quitan o se cambian en un solo guardado

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_estado (
  seccion TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  version INTEGER NOT NULL,
  actualizadoPor TEXT NOT NULL DEFAULT '',
  actualizadoAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT '',
  secciones TEXT NOT NULL,
  bytes INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_respaldo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT '',
  afectados INTEGER NOT NULL,
  valor TEXT NOT NULL
);
`);
}

// auth se carga aquí (no arriba): db.js carga este archivo y auth.js necesita db.js.
function puede(actor) { return !!actor && (require('./auth').isFullAdmin(actor) || actor.rol === 'SISTEMAS'); }

function leerTodo(db) {
  const out = {};
  for (const r of db.prepare('SELECT seccion, valor, version FROM inv_estado').all()) {
    if (esSeccion(r.seccion)) out[r.seccion] = { valor: r.valor, version: r.version };
  }
  return out;
}

// Sube con cada guardado: si no cambió, nadie ha guardado nada.
function revision(secciones) { return Object.values(secciones).reduce((n, s) => n + s.version, 0); }

// El documento completo, con la forma de la copia .json de Edwin (se puede volver a cargar con «Restaurar copia»).
function documento(db) {
  const d = { v: 2 };
  for (const [k, s] of Object.entries(leerTodo(db))) d[k] = JSON.parse(s.valor);
  return d;
}

const clave = (x) => (x && typeof x === 'object' ? x.id || x.key : undefined);
// Cuántos de los registros que había se quitan o quedan distintos (los nuevos no cuentan).
function afectados(antes, ahora) {
  if (!Array.isArray(antes) || !Array.isArray(ahora)) return 0;
  const m = new Map(ahora.map((x) => [clave(x), JSON.stringify(x)]));
  return antes.filter((x) => m.get(clave(x)) !== JSON.stringify(x)).length;
}

function leerCambios(cuerpo) {
  const cambios = cuerpo && cuerpo.cambios;
  if (!cambios || typeof cambios !== 'object' || Array.isArray(cambios)) return { error: 'Faltan los cambios' };
  const secciones = Object.keys(cambios);
  if (!secciones.length || secciones.length > MAX_SECCIONES) return { error: 'Faltan los cambios' };
  const lista = [], datos = {};
  for (const k of secciones) {
    const c = cambios[k] || {};
    if (!esSeccion(k)) return { error: 'Sección no permitida' };
    if (!Number.isInteger(c.version) || c.version < 0) return { error: 'Falta la versión' };
    if (typeof c.valor !== 'string') return { error: 'El valor debe ser texto' };
    const bytes = Buffer.byteLength(c.valor, 'utf8');
    if (bytes > MAX_BYTES) return { status: 413, error: 'Demasiado grande para guardar (máximo 6 MB por sección)' };
    let dato;
    try { dato = JSON.parse(c.valor); } catch (e) { return { error: 'El valor no es JSON válido' }; }
    if (dato === null || typeof dato !== 'object' || Array.isArray(dato) === esObjeto(k)) return { error: 'El valor no es de esa sección' };
    datos[k] = dato;
    lista.push({ k, valor: c.valor, version: c.version, dato, bytes });
  }
  try { revisarCopia(datos); } catch (e) { return { error: 'Hay códigos internos que no son válidos' }; }
  return { lista };
}

// Guarda las secciones que cambiaron si cada `version` es la que hay (0 = todavía no existe). Todo o nada.
function guardar(db, cuerpo, quien) {
  const r = leerCambios(cuerpo);
  if (r.error) return { status: r.status || 400, error: r.error };
  const ahora = new Date().toISOString();
  return db.transaction(() => {
    const leer = db.prepare('SELECT valor, version FROM inv_estado WHERE seccion = ?');
    const choques = {};
    for (const c of r.lista) {
      c.fila = leer.get(c.k) || { valor: vacio(c.k), version: 0 };
      if (c.fila.version !== c.version) choques[c.k] = { valor: c.fila.valor, version: c.fila.version };
    }
    if (Object.keys(choques).length) return { status: 409, error: 'Otra persona guardó cambios antes', secciones: choques };

    const anterior = {};
    let n = 0;
    for (const c of r.lista) { anterior[c.k] = JSON.parse(c.fila.valor); n += afectados(anterior[c.k], c.dato); }
    let respaldo = null;
    if (n >= CAMBIO_GRANDE) {
      respaldo = Number(db.prepare('INSERT INTO inv_respaldo (fecha, usuario, afectados, valor) VALUES (?,?,?,?)').run(ahora, quien || '', n, JSON.stringify(documento(db))).lastInsertRowid);
    }
    const poner = db.prepare(`INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,?,?,?)
      ON CONFLICT(seccion) DO UPDATE SET valor = excluded.valor, version = excluded.version, actualizadoPor = excluded.actualizadoPor, actualizadoAt = excluded.actualizadoAt`);
    const versiones = {}, resumen = {};
    const cuantos = (x) => Object.keys(x).length;
    for (const c of r.lista) {
      versiones[c.k] = c.fila.version + 1;
      poner.run(c.k, c.valor, versiones[c.k], quien || '', ahora);
      resumen[c.k] = { version: versiones[c.k], antes: cuantos(anterior[c.k]), ahora: cuantos(c.dato) };
    }
    db.prepare('INSERT INTO inv_bitacora (fecha, usuario, secciones, bytes) VALUES (?,?,?,?)')
      .run(ahora, quien || '', JSON.stringify(resumen), r.lista.reduce((t, c) => t + c.bytes, 0));
    return { status: 200, versiones, respaldo, afectados: n };
  })();
}

// Lo que pasa con los PDF firmados también queda en la bitácora (sin el nombre del archivo).
function anotar(db, que, quien, bytes) {
  db.prepare('INSERT INTO inv_bitacora (fecha, usuario, secciones, bytes) VALUES (?,?,?,?)').run(new Date().toISOString(), quien || '', JSON.stringify({ [que]: {} }), bytes || 0);
}

function bitacora(db, limite) {
  const n = Math.min(Math.max(Number(limite) || 200, 1), 500);
  return db.prepare('SELECT fecha, usuario, secciones, bytes FROM inv_bitacora ORDER BY id DESC LIMIT ?').all(n)
    .map((f) => Object.assign(f, { secciones: JSON.parse(f.secciones) }));
}

function respaldos(db) { return db.prepare('SELECT id, fecha, usuario, afectados, length(valor) AS letras FROM inv_respaldo ORDER BY id DESC LIMIT 200').all(); }
function respaldo(db, id) {
  const f = db.prepare('SELECT valor FROM inv_respaldo WHERE id = ?').get(id);
  return f ? JSON.parse(f.valor) : null;
}

module.exports = { TABLAS, MAX_BYTES, CAMBIO_GRANDE, crearTablas, puede, leerTodo, revision, documento, guardar, anotar, bitacora, respaldos, respaldo };
