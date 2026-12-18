// wolkvox-recontacto.js — Recontacto en 24 h del ORLANT real (autorización escrita del usuario, 18/12/2026; CLAUDE.md y
// docs/plan-orlant-servicio-inbound.md). Sale de la MISMA descarga diaria de cdr_1 (sin consultas nuevas):
//  - el teléfono (TELEPHONE) se usa SOLO en memoria, dentro de esta función, para saber si el mismo número ya había llamado
//    en las 24 h anteriores; nunca se guarda (ni el número, ni una huella, ni en logs) y nunca sale de aquí;
//  - se guarda SOLO, por día: llamadas de entrada con teléfono, cuántas de ellas son recontacto, cuántas no traen teléfono y
//    si las 24 h anteriores estaban en la descarga (ventanaCompleta). La corrida diaria de las 7:00 baja un solo día, así que
//    sus recontactos solo miran ese día (ventanaCompleta = 0); «Ejecutar ahora» por meses cubre del segundo día en adelante.
// La definición (qué llamadas cuentan y desde cuál se mide) queda pendiente de Jhojan: el tablero lo muestra solo con la
// bandera encendida (server/orlant-nuevo.js, BANDERAS.recontacto).
'use strict';

const VENTANA_SEG = 24 * 3600;
const _SALIDA = ['outbound_ma', 'out_pre'];

function crearTabla(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_recontacto_diario (
    campana TEXT NOT NULL,
    fecha TEXT NOT NULL,                       -- AAAA-MM-DD (día de la llamada que vuelve)
    llamadas INTEGER NOT NULL DEFAULT 0,       -- llamadas de entrada con teléfono
    recontactos INTEGER NOT NULL DEFAULT 0,    -- de esas, el mismo número ya había llamado en las 24 h anteriores
    sinTelefono INTEGER NOT NULL DEFAULT 0,    -- llamadas de entrada sin teléfono (no entran a la cuenta)
    ventanaCompleta INTEGER NOT NULL DEFAULT 0, -- 1 si el día anterior también estaba en la descarga
    actualizadoEn TEXT NOT NULL,
    PRIMARY KEY (campana, fecha)
  )`);
}

function _v(fila, clave) {
  for (const k of Object.keys(fila || {})) if (k.toLowerCase() === clave) return fila[k];
  return undefined;
}
// «AAAA-MM-DD HH:MM:SS» (hora de Colombia, como la manda Wolkvox) -> segundos. Solo sirven las diferencias.
function _segundos(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(fecha || '').trim());
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) / 1000;
}
function _diaAnterior(d) {
  const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1);
  return x.toISOString().slice(0, 10);
}

// data: filas crudas de cdr_1 (en memoria). dias: los días que trae la descarga (sin los que Wolkvox rechazó).
// skillOk: qué skills son de entrada (las de Edwin). -> Map día -> { llamadas, recontactos, sinTelefono, ventanaCompleta }.
// El mapa de números vive solo dentro de esta función.
function contar(data, dias, skillOk) {
  const enDescarga = new Set(dias || []);
  const out = new Map();
  for (const d of enDescarga) out.set(d, { llamadas: 0, recontactos: 0, sinTelefono: 0, ventanaCompleta: enDescarga.has(_diaAnterior(d)) ? 1 : 0 });
  const llamadas = [];
  for (const r of data || []) {
    const tipo = String(_v(r, 'type_interaction') || '').trim().toLowerCase();
    if (_SALIDA.includes(tipo)) continue;
    if (skillOk && !skillOk(_v(r, 'skill_name'))) continue;
    const t = _segundos(_v(r, 'date'));
    if (t === null) continue;
    const dia = String(_v(r, 'date')).slice(0, 10);
    const fila = out.get(dia);
    if (!fila) continue; // fuera de los días de la descarga
    const num = String(_v(r, 'telephone') == null ? '' : _v(r, 'telephone')).replace(/\D/g, '').slice(-10);
    if (num.length < 7) { fila.sinTelefono++; continue; }
    llamadas.push({ t, dia, num });
  }
  llamadas.sort((a, b) => a.t - b.t);
  let ultima = new Map();
  for (const x of llamadas) {
    const fila = out.get(x.dia);
    fila.llamadas++;
    const antes = ultima.get(x.num);
    if (antes !== undefined && x.t - antes <= VENTANA_SEG) fila.recontactos++;
    ultima.set(x.num, x.t);
  }
  ultima = null;
  llamadas.length = 0; // los números no se quedan en memoria
  return out;
}

// Reemplaza los días contados (una transacción). Solo números.
function guardar(db, campana, porDia, ahora) {
  crearTabla(db);
  const up = db.prepare(`INSERT INTO wolkvox_recontacto_diario (campana, fecha, llamadas, recontactos, sinTelefono, ventanaCompleta, actualizadoEn)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(campana, fecha) DO UPDATE SET llamadas = excluded.llamadas, recontactos = excluded.recontactos,
      sinTelefono = excluded.sinTelefono, ventanaCompleta = excluded.ventanaCompleta, actualizadoEn = excluded.actualizadoEn`);
  const cuando = (ahora instanceof Date ? ahora : new Date()).toISOString();
  db.transaction(() => { for (const [d, f] of porDia) up.run(campana, d, f.llamadas, f.recontactos, f.sinTelefono, f.ventanaCompleta, cuando); })();
  let llamadas = 0, recontactos = 0;
  for (const f of porDia.values()) { llamadas += f.llamadas; recontactos += f.recontactos; }
  return { dias: porDia.size, llamadas, recontactos };
}

// Para el tablero: [[día, llamadas, recontactos, ventanaCompleta]] de la campaña.
function porDia(db, campana) {
  crearTabla(db);
  return db.prepare('SELECT fecha, llamadas, recontactos, ventanaCompleta FROM wolkvox_recontacto_diario WHERE campana = ? ORDER BY fecha').all(campana)
    .map((r) => [r.fecha, r.llamadas, r.recontactos, r.ventanaCompleta]);
}

module.exports = { VENTANA_SEG, crearTabla, contar, guardar, porDia };
