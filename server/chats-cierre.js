'use strict';
// chats-cierre.js — 28/12/2026 (OK del usuario; solo ORLANT y Aurora reales, `sumarCierres` en wolkvox-destinos.js): los chats de
// WhatsApp que se abren un día y se cierran otro. Wolkvox entrega chat_1 por el día del CIERRE y la Tipificación cuenta cada chat en
// el día en que se ABRIÓ: el que se abrió ayer y se cerró hoy llega en la descarga de hoy. Antes se descartaba y no quedaba en ningún
// día. Ahora se suma a su día, sin consultas nuevas y sin borrar lo que ese día ya tiene.
//
// Cada fila guarda el día de su cierre (`tipificaciones.cierre`), y con eso:
//  - repetir un día no duplica: antes de sumar se quitan los que ya habían llegado con esos mismos cierres;
//  - volver a cargar un día, una tanda o el mes no pierde los que cerraron después: no vienen en esa descarga y se conservan;
//  - un chat que ya estaba (mes cargado completo antes de guardar el cierre) no se repite;
//  - un día cargado a mano no se toca, porque esa base ya los cuenta a su manera; tampoco los meses que la API no toca (`desdeMes`).
const { aplicarAliasAFilas } = require('./alias-asesores');
const { respaldarAntesDeCambiar, mesesEntre } = require('./cargas-versiones');

const CANAL = 'WHATSAPP';
const DONDE = `FROM tipificaciones WHERE campana = ? AND canal = '${CANAL}'`;
const mesDe = (fecha) => String(fecha).slice(0, 7);
// El mismo chat: asesor, segundo en que se abrió y cola.
const claveChat = (f) => [f.agente, f.fecha, f.hora || '', f.skillId || f.skill].join('|');

function asegurarColumna(db) {
  if (!db.prepare('PRAGMA table_info(tipificaciones)').all().some((c) => c.name === 'cierre')) db.exec('ALTER TABLE tipificaciones ADD COLUMN cierre TEXT');
}

// `filas`: [{ fila: [...CAMPOS_FILA], cierre: 'AAAA-MM-DD' o null }], la descarga de los chats CERRADOS de `desde` a `hasta`.
// Reemplaza esos días y suma los demás al suyo, con respaldo de cada mes que cambia, en una sola transacción.
// -> { insertadas, borradas, conservadas, sumadas: { 'AAAA-MM-DD': n }, totalSumadas, aMano, yaEstaban, mesesIntactos, fuera }
function cargarChats(db, { campana, archivoNombre, cargadoPorNombre, filas, desde, hasta, desdeMes }) {
  const T = require('./tipificaciones');
  const r = { insertadas: 0, borradas: 0, conservadas: 0, sumadas: {}, totalSumadas: 0, aMano: 0, yaEstaban: 0, mesesIntactos: 0, fuera: 0 };
  const chats = aplicarAliasAFilas(db, campana, filas.map((x) => Object.assign(T.filaArrayAObjeto(x.fila), { cierre: x.cierre || null })), 'agente').filas;
  const delDia = [], antes = [];
  for (const f of chats) {
    if (f.fecha >= desde && f.fecha <= hasta) delDia.push(f);
    else if (!(f.fecha < desde && f.cierre && f.cierre >= desde && f.cierre <= hasta)) r.fuera++;
    else if (desdeMes && mesDe(f.fecha) < desdeMes) r.mesesIntactos++;
    else antes.push(f);
  }
  const hayManual = db.prepare(`SELECT 1 ${DONDE} AND fecha = ? AND COALESCE(archivoNombre, '') NOT LIKE 'API Wolkvox%' LIMIT 1`);
  const yaLlegaron = `${DONDE} AND fecha < ? AND cierre >= ? AND cierre <= ?`;
  db.transaction(() => {
    const aMano = new Map();
    const sumar = antes.filter((f) => {
      if (!aMano.has(f.fecha)) aMano.set(f.fecha, !!hayManual.get(campana, f.fecha));
      return !aMano.get(f.fecha);
    });
    r.aMano = antes.length - sumar.length;
    if (!delDia.length && !sumar.length) return;
    const viejas = db.prepare(`SELECT DISTINCT substr(fecha, 1, 7) AS m ${yaLlegaron}`).all(campana, desde, desde, hasta).map((x) => x.m);
    const meses = [...new Set(viejas.concat(delDia.length ? mesesEntre(desde, hasta) : [], sumar.map((f) => mesDe(f.fecha))))].sort();
    respaldarAntesDeCambiar(db, 'tipificaciones', { campana, meses, filtro: { canal: CANAL }, guardadoPorNombre: cargadoPorNombre });
    if (delDia.length) {
      r.borradas = db.prepare(`DELETE ${DONDE} AND fecha >= ? AND fecha <= ? AND (cierre IS NULL OR cierre <= ?)`).run(campana, desde, hasta, hasta).changes;
      r.conservadas = db.prepare(`SELECT COUNT(*) AS n ${DONDE} AND fecha >= ? AND fecha <= ?`).get(campana, desde, hasta).n;
    }
    db.prepare(`DELETE ${yaLlegaron}`).run(campana, desde, desde, hasta);
    // Lo que sigue guardado en esos días: un chat con el mismo cierre, o de una carga que no guardaba el cierre, no se repite.
    const quedan = new Map();
    const primero = sumar.reduce((a, f) => (f.fecha < a ? f.fecha : a), desde);
    for (const x of db.prepare(`SELECT agente, fecha, hora, skill, skillId, cierre ${DONDE} AND fecha >= ? AND fecha <= ?`).iterate(campana, primero, hasta)) {
      const k = claveChat(x);
      if (quedan.has(k)) quedan.get(k).push(x.cierre); else quedan.set(k, [x.cierre]);
    }
    const yaEsta = (f) => {
      const l = quedan.get(claveChat(f)), i = l ? l.findIndex((c) => c == null || c === f.cierre) : -1;
      if (i !== -1) l.splice(i, 1);
      return i !== -1;
    };
    const insertar = T.insertadorFilas(db, { campana, canal: CANAL, archivoNombre, cargadoPorNombre }, true);
    for (const f of delDia) if (yaEsta(f)) r.yaEstaban++; else { insertar(f, f.cierre); r.insertadas++; }
    for (const f of sumar) {
      if (yaEsta(f)) { r.yaEstaban++; continue; }
      insertar(f, f.cierre);
      r.sumadas[f.fecha] = (r.sumadas[f.fecha] || 0) + 1;
      r.totalSumadas++;
    }
  })();
  return r;
}

// Lo que dice el Historial. '' si no llegó ningún chat de días anteriores.
function texto(r) {
  const dias = Object.keys(r.sumadas).sort();
  const p = [];
  if (dias.length) p.push(r.totalSumadas + ' que se abrieron antes, sumados a su día (' + dias.slice(-3).map((d) => d + ': ' + r.sumadas[d]).join(', ') + (dias.length > 3 ? ' y ' + (dias.length - 3) + ' días más' : '') + ')');
  if (r.yaEstaban) p.push(r.yaEstaban + ' que ya estaban');
  if (r.aMano) p.push(r.aMano + ' de días cargados a mano, sin tocar');
  if (r.mesesIntactos) p.push(r.mesesIntactos + ' de meses que la API no toca');
  if (r.conservadas) p.push(r.conservadas + ' que cerraron después, conservados');
  return p.length ? '; ' + p.join('; ') : '';
}

module.exports = { asegurarColumna, cargarChats, texto };
