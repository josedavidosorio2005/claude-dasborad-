// wolkvox-lineas-internas.js — Pedidos de Edwin (reunión del 04/12/2026, Aurora real), con autorización escrita del
// usuario: «Gestión líneas internas» de la Clínica Aurora con la API de Wolkvox, SIN consultas nuevas: se reutilizan
// las descargas que la Aurora real ya hace para sus otras pestañas.
//  - Flujo WhatsApp de entrada: de la misma respuesta de skill_1 («3. Llamadas y nivel de servicio por día») del Flujo,
//    las filas de las skills cuyo nombre empieza por «AREA» (sin distinguir mayúsculas ni tildes), un registro por día y
//    por área. Se leen con el MISMO lector de la carga manual (public/js/lineas-internas-logic.js, liFlujoParse), así
//    cada área queda con la misma clave que una carga manual y sus botones siguen funcionando.
//  - CDR llamadas y CDR WhatsApp: de las mismas respuestas de cdr_1 (módulo cdr) y chat_1 (módulo whatsapp), SOLO las
//    filas cuyo AGENT_NAME esté en la lista de líneas internas (sin distinguir mayúsculas ni tildes, nombre completo); lo
//    demás se omite. La lista se guarda en la BASE (wolkvox_lineas_internas, editable en el panel de Wolkvox del
//    administrador), nunca en el código. Se leen con liCdrParse / liWhatsappParse (los de la carga manual), por día.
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

// ── CDR llamadas y CDR WhatsApp de líneas internas (punto 3 de Edwin, 04/12/2026) ──
const NOMBRES_MAX = 100;
const TABLAS_TIPIF = Object.freeze({ cdr: 'aurora_li_cdr', whatsapp: 'aurora_li_whatsapp' });
const ARCHIVO_TIPIF = Object.freeze({ cdr: 'API Wolkvox (cdr_1)', whatsapp: 'API Wolkvox (chat_1)' });

// Tablas: la lista de líneas internas y la columna `fecha` del CDR y del WhatsApp de líneas internas (la API reemplaza
// día por día; las filas de una carga manual, por mes, quedan con `fecha` NULL). Idempotente: no borra nada.
function asegurarTablas(db) {
  require('./aurora-bases').crearTablasLineasInternas(db);
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_lineas_internas (
    campana TEXT NOT NULL,
    nombre TEXT NOT NULL,
    cambiadoEn TEXT,
    cambiadoPor TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (campana, nombre)
  )`);
  for (const t of Object.values(TABLAS_TIPIF)) {
    if (!db.prepare('SELECT name FROM pragma_table_info(?)').all(t).some((c) => c.name === 'fecha')) db.exec(`ALTER TABLE ${t} ADD COLUMN fecha TEXT`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${t}_campana_fecha ON ${t}(campana, fecha)`);
  }
}

// La lista de líneas internas de la campaña (nombres como se guardaron).
function listar(db, campana) {
  asegurarTablas(db);
  return db.prepare('SELECT nombre FROM wolkvox_lineas_internas WHERE campana = ? ORDER BY nombre COLLATE NOCASE').all(campana).map((r) => r.nombre);
}
// Reemplaza la lista. `nombres`: hasta NOMBRES_MAX, cada uno de hasta 120 caracteres; los repetidos (sin mayúsculas ni
// tildes) quedan una vez. Devuelve la lista guardada o lanza un Error con mensaje claro.
function guardar(db, campana, nombres, quien) {
  asegurarTablas(db);
  if (!Array.isArray(nombres) || nombres.length > NOMBRES_MAX) throw new Error('nombres debe ser una lista de hasta ' + NOMBRES_MAX + ' líneas');
  const unicos = new Map();
  for (const n of nombres) {
    const l = AG.nombreLimpio(n);
    if (!l) throw new Error('Hay un nombre vacío o de más de ' + AG.NOMBRE_MAX + ' caracteres');
    if (!unicos.has(AG.norm(l))) unicos.set(AG.norm(l), l);
  }
  const ahora = new Date().toISOString();
  db.transaction(() => {
    db.prepare('DELETE FROM wolkvox_lineas_internas WHERE campana = ?').run(campana);
    const ins = db.prepare('INSERT INTO wolkvox_lineas_internas (campana, nombre, cambiadoEn, cambiadoPor) VALUES (?, ?, ?, ?)');
    for (const l of unicos.values()) ins.run(campana, l, ahora, String(quien || '').slice(0, 120));
  })();
  return listar(db, campana);
}

function _campo(r, k) {
  if (!r || typeof r !== 'object') return undefined;
  for (const x of Object.keys(r)) if (x.toLowerCase() === k) return r[x];
  return undefined;
}
const _texto = (v) => (v === undefined || v === null ? '' : v);
const _vacio = (v) => v === undefined || v === null || String(v).trim() === '';

// Filas de cdr_1 o chat_1 -> filas por día para aurora_li_cdr / aurora_li_whatsapp, SOLO de las líneas de la lista.
// Arma la misma hoja que el HistCDR / HistChat manual (solo esas columnas: nada de teléfonos, clientes ni comentarios) y
// la lee con el lector de la carga manual, por día. `tiposSalida`: TYPE_INTERACTION de las llamadas de salida (su skill
// vacía va como «-», como en el export manual). -> { filas, registros, omitidas, avisos, error }
function tipifDesdeApi(canal, data, lineas, tiposSalida) {
  const deLineas = (data || []).filter((r) => lineas.has(AG.norm(_campo(r, 'agent_name'))));
  const omitidas = (data || []).length - deLineas.length;
  let aoa;
  if (canal === 'cdr') {
    aoa = [['AGENT_NAME', 'DATE', 'DESCRIPTION_COD_ACT', 'SKILL_NAME', 'SKILL_ID']].concat(deLineas.map((r) => {
      const salida = (tiposSalida || []).includes(String(_campo(r, 'type_interaction') || '').trim().toLowerCase());
      const sn = _campo(r, 'skill_name'), si = _campo(r, 'skill_id');
      return [_texto(_campo(r, 'agent_name')), _texto(_campo(r, 'date')), _texto(_campo(r, 'description_cod_act')),
        salida && _vacio(sn) ? '-' : _texto(sn), salida && _vacio(si) ? '-' : _texto(si)];
    }));
  } else {
    // El día de un chat es el de su cierre (DATE_CLOSE), como la carga manual; sin cierre, el de DATE (como la
    // Tipificación de WhatsApp).
    aoa = [['AGENT_NAME', 'DATE_CLOSE', 'DESCRIPTION_COD_ACT', 'SKILL_ID']].concat(deLineas.map((r) => {
      const cierre = _campo(r, 'date_close');
      return [_texto(_campo(r, 'agent_name')), _vacio(cierre) ? _texto(_campo(r, 'date')) : cierre, _texto(_campo(r, 'description_cod_act')), _texto(_campo(r, 'skill_id'))];
    }));
  }
  if (!deLineas.length) return { filas: [], registros: 0, omitidas, avisos: [] };
  const hojas = [{ nombre: canal === 'cdr' ? 'cdr_1' : 'chat_1', aoa }];
  const p = canal === 'cdr' ? LI.liCdrParse(hojas, ARCHIVO_TIPIF.cdr, { porDia: true }) : LI.liWhatsappParse(hojas, ARCHIVO_TIPIF.whatsapp, { porDia: true });
  if (p.error) return { error: p.error, filas: [], registros: 0, omitidas, avisos: [] };
  return { filas: p.filas, registros: p.registros, excluidas: p.excluidas || 0, omitidas, avisos: p.avisos || [] };
}

// Reemplaza en aurora_li_cdr / aurora_li_whatsapp los `dias` que trajo la descarga, con respaldo del mes. Un mes con una
// carga MANUAL (filas sin `fecha`, por mes) no se toca: sumar días encima la duplicaría (lo dice el Historial).
function escribirTipif(db, canal, { campana, dias, filas, quien }) {
  asegurarTablas(db);
  const tabla = TABLAS_TIPIF[canal];
  const todos = [...new Set(dias || [])].sort();
  const manuales = [...new Set(todos.map((d) => d.slice(0, 7)))].filter((mes) =>
    db.prepare(`SELECT 1 FROM ${tabla} WHERE campana = ? AND mes = ? AND fecha IS NULL LIMIT 1`).get(campana, mes));
  const lista = todos.filter((d) => !manuales.includes(d.slice(0, 7)));
  const out = { borradas: 0, insertadas: 0, registros: 0, mesesManuales: manuales };
  if (!lista.length) return out;
  const meses = [...new Set(lista.map((d) => d.slice(0, 7)))];
  const del = db.prepare(`DELETE FROM ${tabla} WHERE campana = ? AND fecha = ?`);
  const ins = db.prepare(`INSERT INTO ${tabla} (campana, mes, fecha, agente, skill, tipo, tipificacion, n, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (@campana, @mes, @fecha, @agente, @skill, @tipo, @tipificacion, @n, @archivoNombre, @cargadoPorNombre, @createdAt)`);
  const ts = _ahora();
  db.transaction(() => {
    respaldarAntesDeCambiar(db, tabla, { campana, meses, guardadoPorNombre: quien });
    for (const d of lista) out.borradas += del.run(campana, d).changes;
    for (const f of filas || []) {
      if (!lista.includes(f.fecha)) continue;
      ins.run({ campana, mes: f.mes, fecha: f.fecha, agente: f.agente, skill: f.skill, tipo: f.tipo, tipificacion: f.tipificacion, n: f.n,
        archivoNombre: ARCHIVO_TIPIF[canal], cargadoPorNombre: quien || '-', createdAt: ts });
      out.insertadas++; out.registros += f.n;
    }
  })();
  return out;
}

// Lo que corre dentro del módulo cdr (canal 'cdr') o whatsapp (canal 'whatsapp') de la Aurora real con TODAS las filas
// de la descarga (antes de dejar solo los agentes de Inconexión). Devuelve el texto para el Historial.
function desdeDescarga(db, dest, canal, { mes, dias, data, quien, tiposSalida }) {
  const nombre = canal === 'cdr' ? 'CDR llamadas' : 'CDR WhatsApp';
  const lineas = new Set(listar(db, dest.campana).map(AG.norm));
  if (!lineas.size) return mes + ': líneas internas (' + nombre + '): la lista de líneas internas está vacía (llénala en el panel de Wolkvox), sin escribir';
  const x = tipifDesdeApi(canal, data, lineas, tiposSalida);
  if (x.error) return mes + ': líneas internas (' + nombre + '): respuesta no esperada (' + String(x.error).slice(0, 120) + '), sin cambios';
  const w = escribirTipif(db, canal, { campana: dest.campana, dias, filas: x.filas, quien });
  const fuera = x.filas.filter((f) => !(dias || []).includes(f.fecha)).reduce((a, f) => a + f.n, 0);
  return mes + ': líneas internas (' + nombre + '): ' + w.registros + ' registros de ' + lineas.size + ' líneas en ' + w.insertadas + ' filas, reemplazó ' + w.borradas +
    ', con respaldo; ' + x.omitidas + ' de otros agentes omitidas' + (x.excluidas ? ', ' + x.excluidas + ' de prueba fuera' : '') + (fuera ? ', ' + fuera + ' de otro día fuera' : '') +
    (w.mesesManuales.length ? '; ' + w.mesesManuales.join(', ') + ' tiene carga manual: no se toca' : '');
}

module.exports = {
  MODULO, ARCHIVO_FLUJO, ARCHIVO_TIPIF, TABLAS_TIPIF, NOMBRES_MAX, enLista, esSkillArea, flujoDesdeSkill1, escribirFlujo, codigosAreas, desdeFlujo,
  asegurarTablas, listar, guardar, tipifDesdeApi, escribirTipif, desdeDescarga,
};
