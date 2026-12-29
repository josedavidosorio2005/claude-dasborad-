// orlant-sta-movimientos.js — de qué asesora salió cada caso de la STA, a cuál llegó, quién lo hizo y cuándo (pedido del usuario, 28/12/2026).
// Solo se agrega: nada la borra ni la reescribe. La llenan dos disparadores sobre sta_casos, así que vale para cualquier ruta, carga o migración que
// cambie la asesora de un caso, lo retire o lo borre; y cada acción les pone, en su misma transacción, el motivo, quién la hizo y los nombres de ese
// momento (`anotar`). Registra desde que se publicó: de antes no hay de dónde sacarlo. Guarda números de autorización y nombres de asesoras, nunca
// datos del caso, y no cuenta para datos_version (db.js, TABLAS_STA_SIN_VERSION).
//   estaba / queda: el estado del caso antes y después ('pendiente', 'gestionado', 'fuera'), o 'retirado' y 'eliminado'.
'use strict';

const MOTIVOS = {
  asignar: 'Asignar', devolver: 'Devolver a disponibles', pasar: 'Pasar a otra asesora', regresar: 'Regresar gestionados', carga: 'Carga de la base', estado: 'Actualizar estado',
  retirar: 'Retirar autorizaciones', devolver_retiro: 'Devolver un retiro', eliminar_carga: 'Eliminar una carga', revertir: 'Revertir reactivados',
  unir: 'Unir autorizaciones repetidas', revertir_union: 'Revertir una unión', otro: 'Sin dato',
};
const PAGINA = 50;

const _listas = new WeakSet();
function asegurar(db) {
  if (_listas.has(db)) return;
  // La bandeja de un caso retirado no la ve nadie: retirarlo cuenta como salir de ella, y volver a la STA, como llegar.
  const antes = 'CASE WHEN OLD.retiroId IS NULL THEN OLD.agenteId END', despues = 'CASE WHEN NEW.retiroId IS NULL THEN NEW.agenteId END';
  const hora = "strftime('%Y-%m-%d %H:%M:%S', 'now', '-5 hours')"; // hora de Colombia, como las demás fechas de la STA
  db.exec(`
    CREATE TABLE IF NOT EXISTS sta_movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      numero TEXT NOT NULL,
      fecha TEXT NOT NULL,
      deId INTEGER,
      de TEXT NOT NULL DEFAULT '',
      aId INTEGER,
      a TEXT NOT NULL DEFAULT '',
      estaba TEXT NOT NULL,
      queda TEXT NOT NULL,
      motivo TEXT NOT NULL DEFAULT 'otro',
      detalle TEXT NOT NULL DEFAULT '',
      por TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_sta_movimientos_fecha ON sta_movimientos (campana, fecha);
    CREATE INDEX IF NOT EXISTS idx_sta_movimientos_numero ON sta_movimientos (campana, numero);
    CREATE TRIGGER IF NOT EXISTS sta_movimientos_u AFTER UPDATE OF agenteId, retiroId ON sta_casos WHEN (${antes}) IS NOT (${despues}) BEGIN
      INSERT INTO sta_movimientos (campana, numero, fecha, deId, aId, estaba, queda)
      VALUES (NEW.campana, NEW.numero, ${hora}, ${antes}, ${despues}, CASE WHEN OLD.retiroId IS NULL THEN OLD.estado ELSE 'retirado' END, CASE WHEN NEW.retiroId IS NULL THEN NEW.estado ELSE 'retirado' END);
    END;
    CREATE TRIGGER IF NOT EXISTS sta_movimientos_d AFTER DELETE ON sta_casos WHEN OLD.agenteId IS NOT NULL AND OLD.retiroId IS NULL BEGIN
      INSERT INTO sta_movimientos (campana, numero, fecha, deId, aId, estaba, queda) VALUES (OLD.campana, OLD.numero, ${hora}, OLD.agenteId, NULL, OLD.estado, 'eliminado');
    END;
  `);
  _listas.add(db);
}
// Corre fn, que cambia casos, y a los movimientos que dejó les pone el motivo, quién lo hizo y los nombres. Va dentro de la transacción de cada
// acción: si la acción se deshace, también esto. Devuelve cuántos casos fueron de dónde a dónde (`cuentas`).
function anotar(db, { motivo, por, detalle }, fn) {
  asegurar(db);
  const desde = db.prepare('SELECT COALESCE(MAX(id), 0) n FROM sta_movimientos').get().n;
  fn();
  const nombre = db.prepare('SELECT nombre FROM users WHERE id = ?');
  const de = (id) => (id == null ? '' : String((nombre.get(id) || {}).nombre || 'Cuenta ' + id).slice(0, 120));
  const poner = db.prepare('UPDATE sta_movimientos SET de = ?, a = ?, motivo = ?, detalle = ?, por = ? WHERE id > ? AND deId IS ? AND aId IS ?');
  for (const p of db.prepare('SELECT DISTINCT deId, aId FROM sta_movimientos WHERE id > ?').all(desde)) {
    poner.run(de(p.deId), de(p.aId), motivo, String(detalle || '').slice(0, 200), String(por || '').slice(0, 120), desde, p.deId, p.aId);
  }
  return cuentas(db, desde);
}
function cuentas(db, desde) {
  return db.prepare('SELECT deId, de, aId, a, estaba, queda, COUNT(*) n FROM sta_movimientos WHERE id > ? GROUP BY deId, aId, estaba, queda ORDER BY n DESC, de, a').all(desde);
}
// Para el Historial de la plataforma: « · de Ana a Luisa: 19 · de Ana a disponibles: 3». Con muchas parejas, las más grandes y cuántas faltan.
const LUGAR = { pendiente: 'disponibles', gestionado: 'sin asesora', fuera: 'fuera de gestión', retirado: 'retirados', eliminado: 'eliminados' };
const lugar = (nombre, estado) => (nombre ? '«' + nombre + '»' : LUGAR[estado] || estado);
function texto(lista, max = 12) {
  const m = new Map();
  for (const x of lista || []) { const k = `de ${lugar(x.de, x.estaba)} a ${lugar(x.a, x.queda)}`; m.set(k, (m.get(k) || 0) + x.n); }
  const l = [...m.entries()].sort((a, b) => b[1] - a[1]);
  return l.slice(0, max).map(([k, n]) => ` · ${k}: ${n}`).join('') + (l.length > max ? ` · y ${l.length - max} movimientos más` : '');
}
// Lo que muestra Gestionados: los más nuevos primero, por número (en cualquier parte, de cualquier fecha) o por fechas. igual: el número sin los ceros
// de adelante; con ellos o sin ellos es el mismo caso, aunque se haya corregido después.
function listar(db, campana, { buscar, igual, desde, hasta, pagina }) {
  asegurar(db);
  const q = String(buscar || '').trim(), v = [campana], w = ['campana = ?'];
  if (q) { w.push("(numero LIKE ? ESCAPE '\\' OR ltrim(numero, '0') = ?)"); v.push('%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%', String(igual || q)); } else {
    if (desde) { w.push('fecha >= ?'); v.push(desde + ' 00:00:00'); }
    if (hasta) { w.push('fecha <= ?'); v.push(hasta + ' 23:59:59'); }
  }
  const donde = w.join(' AND '), total = db.prepare('SELECT COUNT(*) n FROM sta_movimientos WHERE ' + donde).get(...v).n;
  return { total, pagina, porPagina: PAGINA, desde: (db.prepare('SELECT MIN(fecha) f FROM sta_movimientos WHERE campana = ?').get(campana).f || '').slice(0, 10),
    filas: db.prepare(`SELECT numero, fecha, de, a, estaba, queda, motivo, detalle, por FROM sta_movimientos WHERE ${donde} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...v, PAGINA, (pagina - 1) * PAGINA)
      .map((x) => ({ numero: x.numero, fecha: x.fecha, de: x.de || LUGAR[x.estaba] || x.estaba, a: x.a || LUGAR[x.queda] || x.queda, deAsesora: !!x.de, aAsesora: !!x.a, gestionado: x.estaba === 'gestionado',
        motivo: MOTIVOS[x.motivo] || x.motivo, detalle: x.detalle, por: x.por })) };
}

module.exports = { MOTIVOS, PAGINA, asegurar, anotar, texto, listar };
