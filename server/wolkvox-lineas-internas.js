// wolkvox-lineas-internas.js — Pedidos de Edwin (reunión del 04/12/2026, Aurora real), con autorización escrita del
// usuario: «Gestión líneas internas» de la Clínica Aurora con la API de Wolkvox, SIN consultas nuevas: se reutilizan
// las descargas que la Aurora real ya hace para sus otras pestañas.
//  - Flujo WhatsApp de entrada: de la misma respuesta de skill_1 («3. Llamadas y nivel de servicio por día») del Flujo,
//    las filas de las skills cuyo nombre empieza por «AREA» (sin distinguir mayúsculas ni tildes), un registro por día y
//    por área. Se leen con el MISMO lector de la carga manual (public/js/lineas-internas-logic.js, liFlujoParse), así
//    cada área queda con la misma clave que una carga manual y sus botones siguen funcionando.
// Se enciende con «lineas_internas» en la lista de módulos del destino (SSM; lo hace el usuario). Solo destinos con
// `lineasInternas` (hoy la Aurora real) y solo desde su `desdeMes` (diciembre de 2026): los meses anteriores, cargados a
// mano, nunca se piden ni se tocan. Cada día que trae la descarga se reemplaza, con respaldo; la carga manual sigue igual.
'use strict';
const LI = require('../public/js/lineas-internas-logic.js');
const { respaldarAntesDeCambiar } = require('./cargas-versiones');
const AG = require('./wolkvox-agentes');

const MODULO = 'lineas_internas';
const ARCHIVO_FLUJO = 'API Wolkvox (skill_1)';

// ¿La lista de módulos del destino (valor de SSM) enciende las líneas internas?
function enLista(dest, valor) {
  if (!dest || !dest.lineasInternas) return false;
  return String(valor == null ? '' : valor).split(',').some((x) => x.trim().toLowerCase() === MODULO);
}
// ¿La skill es de un área de líneas internas? Su nombre empieza por el prefijo del destino («AREA»), como palabra.
function esSkillArea(dest, nombre) {
  const p = AG.norm(dest && dest.lineasInternas && dest.lineasInternas.prefijoFlujo);
  const n = AG.norm(nombre);
  return !!p && (n === p || n.startsWith(p + ' '));
}

function _ahora() {
  const d = new Date();
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; // como aurora-bases
}

// Filas del Flujo de skill_1 (ya convertidas: { fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas,
// serviceLevel20secPct }) -> { filas: [{ mes, fecha, skill, total, contestadas, abandonadas, nivelServicio }], areas }.
// Arma la misma hoja que el HistQueue manual (solo esas columnas) y la lee con liFlujoParse.
function flujoDesdeSkill1(dest, filas) {
  const deArea = (filas || []).filter((f) => esSkillArea(dest, f.skillName));
  if (!deArea.length) return { filas: [], areas: [] };
  const n = (v) => (v === undefined || v === null || Number.isNaN(v) ? '' : v);
  const aoa = [['SKILL NAME', 'DATE', 'INBOUND CALLS', 'ANSWER CALLS', 'ABANDON CALLS', 'SERVICE LEVEL 20SEC']]
    .concat(deArea.map((f) => [f.skillName, f.fecha, n(f.totalLlamadas), n(f.contestadas), n(f.llamadasAbandonadas), n(f.serviceLevel20secPct)]));
  const p = LI.liFlujoParse([{ nombre: 'skill_1', aoa }], ARCHIVO_FLUJO);
  if (p.error) return { error: p.error, filas: [], areas: [] };
  return { filas: p.filas, areas: [...new Set(p.filas.map((f) => f.skill))] };
}

// Reemplaza en aurora_li_flujo los `dias` que trajo la descarga (solo esos días: los demás, también los de una carga
// manual, se quedan) con las `filas` de esos días. Respaldo del mes antes de cambiar (como la carga manual).
function escribirFlujo(db, { campana, dias, filas, quien }) {
  const lista = [...new Set(dias || [])].sort();
  if (!lista.length) return { borradas: 0, insertadas: 0 };
  const meses = [...new Set(lista.map((d) => d.slice(0, 7)))];
  const del = db.prepare('DELETE FROM aurora_li_flujo WHERE campana = ? AND fecha = ?');
  const ins = db.prepare(`INSERT INTO aurora_li_flujo (campana, mes, fecha, skill, total, contestadas, abandonadas, nivelServicio, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (@campana, @mes, @fecha, @skill, @total, @contestadas, @abandonadas, @nivelServicio, @archivoNombre, @cargadoPorNombre, @createdAt)`);
  const ts = _ahora();
  let borradas = 0, insertadas = 0;
  db.transaction(() => {
    respaldarAntesDeCambiar(db, 'aurora_li_flujo', { campana, meses, guardadoPorNombre: quien });
    for (const d of lista) borradas += del.run(campana, d).changes;
    for (const f of filas || []) {
      if (!lista.includes(f.fecha)) continue;
      ins.run({ campana, mes: f.mes, fecha: f.fecha, skill: f.skill, total: f.total, contestadas: f.contestadas, abandonadas: f.abandonadas,
        nivelServicio: f.nivelServicio === undefined ? null : f.nivelServicio, archivoNombre: ARCHIVO_FLUJO, cargadoPorNombre: quien || '-', createdAt: ts });
      insertadas++;
    }
  })();
  return { borradas, insertadas };
}

// Para el Historial: los códigos de las áreas que la operación ya vio en skill_1 (mapa skill_id -> nombre), p. ej.
// «4170 AREA ENFERMERIA». Así la primera corrida confirma los códigos sin gastar consultas.
function codigosAreas(db, dest) {
  return [...AG.mapaSkills(db, dest.operacion)].filter(([, nombre]) => esSkillArea(dest, nombre))
    .sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true })).map(([id, nombre]) => id + ' ' + nombre);
}

// Lo que corre dentro del Flujo (wolkvox-auto.js, correrUnaVez) con las filas del mes ANTES de dejar solo LINEA DE
// ENTRADA. Devuelve el texto para el Historial, o null si no aplica.
function desdeFlujo(db, dest, { mes, dias, filas, quien }) {
  const x = flujoDesdeSkill1(dest, filas);
  if (x.error) return mes + ': líneas internas (Flujo WhatsApp de entrada): respuesta no esperada (' + String(x.error).slice(0, 120) + '), sin cambios';
  const w = escribirFlujo(db, { campana: dest.campana, dias, filas: x.filas, quien });
  const total = x.filas.reduce((a, f) => a + f.total, 0);
  const cod = codigosAreas(db, dest);
  return mes + ': líneas internas (Flujo WhatsApp de entrada): ' + w.insertadas + ' filas día-área (' + total + ' recibidos, ' + x.areas.length +
    ' áreas), reemplazó ' + w.borradas + ', con respaldo' + (cod.length ? ' · áreas en Wolkvox: ' + cod.join(', ') : '');
}

module.exports = { MODULO, ARCHIVO_FLUJO, enLista, esSkillArea, flujoDesdeSkill1, escribirFlujo, codigosAreas, desdeFlujo };
