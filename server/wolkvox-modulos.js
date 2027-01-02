// wolkvox-modulos.js — los módulos de la consulta automática de Wolkvox (plan del 18/11/2026,
// docs/plan-api-wolkvox.md 10.5). Nació para la réplica «MOBILIZE PRUEBAS API» (borrada en la Fase W10; su código salió
// el 09/12/2026). Hoy escribe en los destinos de wolkvox-destinos.js (MOBILIZE, ORLANT y Aurora reales, y la réplica de
// Aurora), cada uno con su autorización escrita (CLAUDE.md); Calidad fuera.
//
// Reglas comunes (las mismas del Flujo, wolkvox-auto.js):
//  - cada módulo se enciende aparte en la lista de SU destino en SSM (p. ej. WOLKVOX_REAL_MODULOS), separada por comas
//    (p. ej. «flujo_hora,cdr»), leída fresca antes de cada franja; sin la palabra, apagado;
//  - el reporte se convierte a las MISMAS columnas del Excel y pasa por el MISMO lector
//    (public/js/*-logic.js); se escribe con la campaña de la réplica y SIN tocar el mapeo de skills;
//  - todo o nada por mes; respaldo antes de reemplazar; sin reintentos; tope diario de consultas;
//  - filas sin llamadas fuera (decisión del usuario 18/11);
//  - Historial: solo mes, conteos y códigos. Nunca token, servidor, URL, cuerpo ni nombres.
'use strict';

const wv = require('./wolkvox');
const ing = require('./wolkvox-ingesta');
const { respaldarAntesDeCambiar } = require('./cargas-versiones');
const FH = require('../public/js/flujo-hora-logic.js');
const D = require('./wolkvox-destinos'); // Fase A24: réplica o MOBILIZE real (lista cerrada)
const C = require('./chats-cierre'); // 28/12/2026: chats que se abren un día y se cierran otro

// Fase N5: la operación de Wolkvox sale del destino (D.operacionDe), ya no de una constante.
const QUIEN = 'Consulta automática Wolkvox';

// ── Fase A26 (20/11/2026, pedido de Edwin): cuentas de PRUEBA de Wolkvox ──
// Fuera de todas las pestañas que traen asesor (Tipificación + Eficacia + únicas + salida conectada
// por cdr_1, no conectadas por cdr_5 y Encuesta por diagram_4), en la réplica y en el MOBILIZE real.
// Flujo, Flujo por hora y Abandonadas vienen por skill, sin asesor: no se pueden separar.
// Sin nombres en el repo: la cuenta se reconoce por su agent_id de Wolkvox (PRUEBA_IDS, cuando se
// conozca) o por la huella sha256 de su nombre normalizado (mayúsculas, sin tildes, espacios simples;
// el mismo criterio de los alias). Cada corrida anota en el Historial los agent_id que vio en esas
// filas (solo el id), para poder pasar a PRUEBA_IDS.
const crypto = require('crypto');
const { aliasNorm } = require('./alias-asesores');
const PRUEBA_HUELLAS = ['69301a2cd94b184d5f9b12040fe61126d6cbbdb9ae094ea454e355fa7861370e'];
// Fase A27 (20/11): agent_id de la cuenta de pruebas, visto en la corrida de octubre (Historial). La
// huella se queda como respaldo por si Wolkvox la recrea con otro id.
const PRUEBA_IDS = ['12319'];
let _pruebaHuellas = PRUEBA_HUELLAS, _pruebaIds = PRUEBA_IDS;
const _huella = (nombre) => crypto.createHash('sha256').update(aliasNorm(nombre), 'utf8').digest('hex');
function esCuentaPrueba(fila) {
  if (!fila || typeof fila !== 'object') return false;
  const id = _v(fila, 'agent_id');
  if (id !== undefined && id !== null && _pruebaIds.includes(String(id).trim())) return true;
  const nombre = _v(fila, 'agent_name');
  return !!(nombre && String(nombre).trim() && _pruebaHuellas.includes(_huella(nombre)));
}
// -> { data (sin las filas de prueba), quitadas, ids (agent_id vistos en esas filas, solo [A-Za-z0-9_.-]) }
function quitarCuentasPrueba(data, dest) {
  // Fase N6: la cuenta de pruebas es de MOBILIZE (su agent_id puede ser otra persona en ORLANT).
  if (dest !== undefined && !D.destino(dest).cuentasPrueba) return { data, quitadas: 0, ids: [] };
  const out = [];
  const ids = new Set();
  let quitadas = 0;
  for (const r of data) {
    if (!esCuentaPrueba(r)) { out.push(r); continue; }
    quitadas++;
    const id = String(_v(r, 'agent_id') == null ? '' : _v(r, 'agent_id')).trim();
    if (/^[A-Za-z0-9_.-]{1,40}$/.test(id)) ids.add(id);
  }
  return { data: out, quitadas, ids: [...ids].sort() };
}
const _textoPrueba = (pr) => (pr.quitadas ? ', ' + pr.quitadas + ' de la cuenta de prueba fuera' + (pr.ids.length ? ' (agent_id ' + pr.ids.slice(0, 5).join(', ') + ')' : '') : '');
// Un mes en el que Wolkvox solo trajo filas de la cuenta de prueba: se vacía (con respaldo) para que
// no queden las de antes. Los escritores de la carga no aceptan una lista vacía.
const _VACIAR = {
  tipificaciones: { filtro: { canal: 'LLAMADAS' }, extra: " AND canal = 'LLAMADAS'" },
  encuestas: { filtro: null, extra: '' },
  llamadas_no_conectadas: { filtro: null, extra: '' },
};
function vaciarMes(db, tabla, campana, mes, rango) {
  const cfg = _VACIAR[tabla];
  if (!cfg) throw new Error('Tabla no permitida');
  const c = _campanaPermitida(campana);
  const desde = rango ? rango.desde : mes + '-01', hasta = rango ? rango.hasta : ing.ultimoDiaDelMes(mes); // Fase N12
  let n = 0;
  db.transaction(() => {
    respaldarAntesDeCambiar(db, tabla, Object.assign({ campana: c, desde, hasta, guardadoPorNombre: QUIEN }, cfg.filtro ? { filtro: cfg.filtro } : {}));
    n = db.prepare('DELETE FROM ' + tabla + ' WHERE campana = ? AND fecha >= ? AND fecha <= ?' + cfg.extra).run(c, desde, hasta).changes;
  })();
  return n;
}
function _soloPrueba(opts, partes, res, tabla, mes, pr, rango) {
  const n = vaciarMes(opts.db, tabla, opts.campana, mes, rango);
  res.meses.push({ mes, filas: 0, reemplazadas: n, prueba: pr.quitadas });
  partes.push(mes + ': solo filas de la cuenta de prueba' + _textoPrueba(pr) + ', mes vaciado (borró ' + n + '), con respaldo');
}

function _auto() { return require('./wolkvox-auto'); } // carga perezosa (wolkvox-auto también nos carga)

// Fase A30: en un hueco del real, se vuelve a mirar JUSTO antes de escribir (sin await de por medio). Si
// la pestaña ya tiene filas en el mes (alguien cargó algo mientras se consultaba), no se toca.
function _huecoOcupado(opts, mes, partes, res) {
  if (opts.backfill) { // Backfill (14/12/2026): no se toca si alguien cargó algo a mano en ese mes mientras se consultaba
    const yaB = D.filasEnBackfill(opts.db, opts.destino, mes, opts.backfill, { soloManual: true });
    if (!yaB) return false;
    res.meses.push({ mes, estado: 'con_datos' });
    partes.push(mes + ': ya tiene ' + yaB + ' filas cargadas a mano, no se toca');
    return true;
  }
  if (!opts.huecoReal) return false;
  const ya = D.filasEnHueco(opts.db, mes, opts.huecoReal);
  if (!ya) return false;
  res.meses.push({ mes, estado: 'con_datos' });
  partes.push(mes + ': ya tiene ' + ya + ' filas (carga), no se toca');
  return true;
}

// Valor de una fila sin importar mayúsculas.
function _v(fila, clave) {
  for (const k of Object.keys(fila)) if (k.toLowerCase() === clave) return fila[k];
  return undefined;
}

// Fase N12: ¿el Flujo guardado de ese día no tiene llamadas (o no tiene filas)?
function diaSinLlamadas(db, campana, dia, dest) {
  return llamadasEnRango(db, dest || { campana }, dia, dia) === 0;
}
// 09/12/2026 (revisión del día): el 08/12 (festivo) cdr_5 y skill_10 de ese día respondieron 404 en el ORLANT real y en
// la Aurora real. Ese día hubo llamadas pero NINGUNA contestada (ORLANT 5, Aurora 3) y ningún WhatsApp contestado: no había
// nada que traer. ¿El día tiene llamadas en las skills del Flujo y ninguna contestada, y el Tráfico de WhatsApp guardado
// de ese día tiene 0 contestados? Las skills manuales (Cancelaciones…) no cuentan.
const _404_DIA_SIN_CONTESTADAS = ['cdr_5', 'skill_10'];
function diaSinContestadas(db, dest, dia) {
  const propia = typeof dest.skillFlujo === 'function' ? dest.skillFlujo : typeof dest.soloSkillFlujo === 'function' ? dest.soloSkillFlujo : null;
  const filas = db.prepare('SELECT skillName, totalLlamadas, contestadas FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ?').all(dest.campana, dia).filter((r) => !propia || propia(r.skillName));
  if (!filas.length) return false;
  const llamadas = filas.reduce((a, r) => a + (Number(r.totalLlamadas) || 0), 0);
  const contestadas = filas.reduce((a, r) => a + (Number(r.contestadas) || 0), 0);
  const wa = db.prepare('SELECT COALESCE(SUM(contestados), 0) AS n FROM trafico_whatsapp WHERE campana = ? AND fechaInicio <= ? AND fechaFin >= ?').get(dest.campana, dia, dia).n;
  return llamadas > 0 && contestadas === 0 && Number(wa) === 0;
}
// Fase N18 (OK del usuario, 01/12/2026): llamadas del Flujo guardado en esos días. En el ORLANT real solo cuentan las
// skills de Edwin (las manuales, como Cancelaciones o Tutelas, no deciden si un 404 de Wolkvox es «sin registros»).
function llamadasEnRango(db, dest, desde, hasta) {
  const filas = db.prepare('SELECT skillName, totalLlamadas FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha >= ? AND fecha <= ?').all(dest.campana, desde, hasta);
  return filas.filter((r) => typeof dest.skillFlujo !== 'function' || dest.skillFlujo(r.skillName)).reduce((a, r) => a + (Number(r.totalLlamadas) || 0), 0);
}
// Texto del Historial para el 404 de un día sin nada contestado (09/12/2026).
function _textoSinContestadas(dia) {
  return 'día ' + String(dia).slice(8, 10) + ' sin llamadas ni WhatsApp contestados (festivo o sin atención): Wolkvox respondió 404, sin cambios';
}
// 31/12/2026 (OK del usuario): el MOBILIZE real pide el mes entero. Mientras el mes en curso no tenga ninguna llamada (empieza en festivo o fin de semana), Wolkvox puede
// responder 404 a los reportes de ese mes, y Cargar datos decía «la última consulta falló» sin que nada fallara. `mesSinDatos` lo pone correrReal: el Flujo de ESTA MISMA
// corrida acaba de traer ese mes bien y en cero, con la misma clave y la misma conexión. Solo cambia el 404 de ese mes: la clave, la conexión, el límite, otro error, un mes
// cerrado o un mes que ya tiene llamadas siguen saliendo como falla. No se pierde nada: la siguiente corrida vuelve a pedir el mes completo.
const _aunSinDatos = (opts, mes) => !!opts.mesSinDatos && opts.mesSinDatos === mes;
// El renglón del Historial de un mes del que Wolkvox no trajo nada.
const _sinNada = (opts, mes, que) => mes + ': ' + (_aunSinDatos(opts, mes) ? _auto().AUN_SIN_DATOS : 'Wolkvox no trajo ' + que) + ', sin cambios';
// Una consulta de un tramo (dentro de un mes). Devuelve la lista `data` o lanza WolkvoxError.
// Fase A22 (19/11, OK del usuario): skill_2 responde 404 en un mes SIN abandonadas (septiembre: 0 en el
// Flujo) con un mensaje que SIN_REGISTROS no reconoce. Para skill_2, todo 404 = «sin registros».
const _404_ES_VACIO = ['skill_2'];
async function _pedir(opts, api, desde, hasta) {
  let cuerpo;
  try {
    cuerpo = (await wv.consultarReporte({
      // Revisión B6a (14/12/2026): el tope del día con la hora de ESTA consulta (el reloj de la corrida), no la del inicio.
      db: opts.db, operacion: D.operacionDe(opts.destino), api, env: opts.env, ahora: typeof opts.reloj === 'function' ? opts.reloj() : opts.ahora, fetchImpl: opts.fetchImpl, credenciales: opts.cred,
      dateIni: wv.fechaWolkvox(desde, '00:00:00'), dateEnd: wv.fechaWolkvox(hasta, '23:59:59'),
    })).cuerpo;
  } catch (e) {
    if (e instanceof wv.WolkvoxError && e.httpStatus === 404 && (_404_ES_VACIO.includes(api) || _auto().SIN_REGISTROS.test(e.wolkvoxMsg || '') || _aunSinDatos(opts, desde.slice(0, 7)))) return { data: [], cuerpo: { data: [] } };
    // Fase N12: día por día (réplica de ORLANT), un 404 de un día SIN llamadas en el Flujo ya guardado (la corrida
    // de las 2:00, un domingo…) cuenta como «sin registros». Con llamadas en el Flujo, sigue siendo error.
    if (e instanceof wv.WolkvoxError && e.httpStatus === 404 && D.destino(opts.destino).porDia && desde === hasta && diaSinLlamadas(opts.db, D.destino(opts.destino).campana, desde, D.destino(opts.destino))) return { data: [], cuerpo: { data: [] } };
    // 09/12/2026: cdr_5 y skill_10 de UN día sin nada contestado (festivo): el 404 cuenta como «sin registros». Esos dos
    // módulos no escriben nada con la lista vacía. Con alguna llamada o WhatsApp contestado, el 404 sigue siendo error.
    if (e instanceof wv.WolkvoxError && e.httpStatus === 404 && _404_DIA_SIN_CONTESTADAS.includes(api) && D.destino(opts.destino).porDia && desde === hasta && diaSinContestadas(opts.db, D.destino(opts.destino), desde)) return { data: [], cuerpo: { data: [] }, sinContestadas: true };
    throw e;
  }
  let data = cuerpo && cuerpo.data;
  if ((data === undefined || data === null || data === '') && _auto().SIN_REGISTROS.test(String((cuerpo && cuerpo.msg) || ''))) data = [];
  if (!Array.isArray(data)) throw Object.assign(new wv.WolkvoxError('respuesta_invalida', 'Wolkvox respondió sin la lista de datos'), { campos: wv.resumenSinValores(cuerpo).campos });
  return { data, cuerpo };
}

// ── Paso 1: skill_7 → Flujo por hora + AHT y espera del Flujo diario ──
// skill_7 trae una fila por día, hora y skill: date (AAAAMMDD), hour (0–23), skill_name,
// inbound_calls, answer_calls, abandon_calls, wait_time, aht, … Se arma la «hoja» del Excel por hora
// (DATE, HOUR, SKILL_NAME, INBOUND_CALLS, ANSWER_CALLS, ABANDON_CALLS) y pasa por flujoHoraParseFilas.
const COL_FH = ['DATE', 'HOUR', 'SKILL_NAME', 'INBOUND_CALLS', 'ANSWER_CALLS', 'ABANDON_CALLS'];
function hojaFlujoHora(data) {
  return [COL_FH].concat(data.map((r) => COL_FH.map((c) => {
    const v = _v(r || {}, c.toLowerCase());
    return v === undefined || v === null ? '' : v;
  })));
}
// AHT y espera de un día y skill a partir de sus horas: promedio ponderado (AHT por contestadas,
// espera por ingresadas). Solo horas con dato legible. -> Map('fecha|skill' -> { aht, espera })
function ahtEsperaDiarios(data) {
  const acc = new Map();
  const seg = _auto().aSegundos;
  for (const r of data) {
    if (!r || typeof r !== 'object') continue;
    const fecha = FH.flujoHoraParseFecha(_v(r, 'date'));
    const skill = String(_v(r, 'skill_name') == null ? '' : _v(r, 'skill_name')).trim().replace(/\s+/g, ' ');
    if (!fecha || !skill) continue;
    const k = fecha + '|' + skill;
    const a = acc.get(k) || { ahtSum: 0, ahtPeso: 0, espSum: 0, espPeso: 0 };
    const cont = Number(_v(r, 'answer_calls')) || 0;
    const ing2 = Number(_v(r, 'inbound_calls')) || 0;
    const aht = seg(_v(r, 'aht'));
    const esp = seg(_v(r, 'wait_time'));
    if (cont > 0 && Number.isFinite(aht)) { a.ahtSum += aht * cont; a.ahtPeso += cont; }
    if (ing2 > 0 && Number.isFinite(esp)) { a.espSum += esp * ing2; a.espPeso += ing2; }
    acc.set(k, a);
  }
  const out = new Map();
  for (const [k, a] of acc) {
    out.set(k, { aht: a.ahtPeso ? Math.round(a.ahtSum / a.ahtPeso) : null, espera: a.espPeso ? Math.round(a.espSum / a.espPeso) : null });
  }
  return out;
}

// Fase A24: `campana` solo de la lista cerrada de wolkvox-destinos.js. Fase W10: obligatoria (antes, sin ella,
// era la réplica de MOBILIZE, que se borró).
function _campanaPermitida(campana) {
  const c = campana;
  if (!D.CAMPANAS_PERMITIDAS.includes(c)) throw new Error('Campaña no permitida para Wolkvox');
  return c;
}
function reemplazarMesFlujoHora(db, mes, filas, campana) {
  const CAMPANA = _campanaPermitida(campana);
  const desde = mes + '-01', hasta = ing.ultimoDiaDelMes(mes);
  let borradas = 0;
  db.transaction(() => {
    respaldarAntesDeCambiar(db, 'flujo_hora', { campana: CAMPANA, desde, hasta, guardadoPorNombre: QUIEN });
    borradas = db.prepare('DELETE FROM flujo_hora WHERE campana = ? AND fecha BETWEEN ? AND ?').run(CAMPANA, desde, hasta).changes;
    const ins = db.prepare(`INSERT INTO flujo_hora (campana, fecha, hora, skill, ingresadas, contestadas, abandonadas, archivoNombre, cargadoPorNombre, createdAt)
                            VALUES (?,?,?,?,?,?,?,?,?,?)`);
    const ts = new Date().toISOString();
    for (const f of filas) ins.run(CAMPANA, f[0], f[1], f[2], f[3], f[4], f[5], 'API Wolkvox (skill_7)', QUIEN, ts);
  })();
  return borradas;
}

// Pone AHT y espera en las filas del Flujo diario de la réplica que ya existen (las escribe skill_1).
// Con respaldo del mes antes de cambiar. -> cuántas filas se actualizaron.
function actualizarAhtEspera(db, mes, porDia, campana, soloAht) {
  const CAMPANA = _campanaPermitida(campana);
  const desde = mes + '-01', hasta = ing.ultimoDiaDelMes(mes);
  let n = 0;
  db.transaction(() => {
    respaldarAntesDeCambiar(db, 'calidad_nivel_servicio_diario', { campana: CAMPANA, desde, hasta, guardadoPorNombre: QUIEN });
    // Fase AU11: `soloAht` (réplica de Aurora): la espera sale del ASA de skill_1, skill_7 solo pone el AHT.
    const up = soloAht
      ? db.prepare('UPDATE calidad_nivel_servicio_diario SET ahtSegundos = ? WHERE campana = ? AND fecha = ? AND skillName = ?')
      : db.prepare('UPDATE calidad_nivel_servicio_diario SET ahtSegundos = ?, waitTimeSegundos = ? WHERE campana = ? AND fecha = ? AND skillName = ?');
    for (const [k, v] of porDia) {
      const [fecha, skill] = k.split('|');
      if (fecha < desde || fecha > hasta) continue;
      n += (soloAht ? up.run(v.aht, CAMPANA, fecha, skill) : up.run(v.aht, v.espera, CAMPANA, fecha, skill)).changes;
    }
  })();
  return n;
}

async function correrFlujoHora(opts, partes, res) {
  const meses = _auto().planDe(opts);
  const dest = D.destino(opts.destino);
  for (const { mes, dias } of meses) {
    let data, cuerpo;
    if (dest.skill7PorDia) {
      // Fase AU9 (ampliación escrita de la AU7-autorización, 30/11/2026): en la operación de Aurora, skill_7 de más
      // de un día responde algo que no es JSON (mes y semana); un día responde bien. Se pide un día por consulta (como
      // skill_1), se junta en memoria y el mes se escribe una sola vez: si un día falla, el mes queda sin cambios.
      // Un 404 de un día sin llamadas en el Flujo cuenta como «sin registros» (la misma regla de la Fase AU6).
      data = [];
      let sinLlamadas = 0;
      // Fase AU10 (30/11/2026): espera entre consultas de días seguidos (`skill7EsperaMs`); seguidas sin pausa, Wolkvox
      // respondía algo que no es JSON a partir del 5.º día. `opts.dormir` se reemplaza en las pruebas.
      const espera = Number(dest.skill7EsperaMs) || 0;
      const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
      // Fase AU10b (usuario, 30/11/2026, dentro de la AU7-autorización): si un día responde algo que no es JSON, se
      // reintenta hasta 3 veces (5 s, 15 s, 30 s). Si sigue igual, ese día queda «sin dato skill_7» (su AHT y su espera
      // no se tocan: nunca se inventan) y el mes se guarda con los demás días; el Historial dice qué días faltan.
      const reintentos = Array.isArray(dest.skill7ReintentosMs) ? dest.skill7ReintentosMs : [];
      const sinDato = [];
      for (const d of dias) {
        if (espera && d !== dias[0]) await dormir(espera);
        let r = null;
        for (let intento = 0; ; intento++) {
          res.consultas++;
          try {
            r = await _pedir(opts, 'skill_7', d, d);
            break;
          } catch (e) {
            if (tramoCdrSinLlamadas(opts.db, dest, mes, [d], e)) { sinLlamadas++; r = null; break; }
            const noJson = e instanceof wv.WolkvoxError && e.codigo === 'respuesta_invalida';
            if (!noJson || !reintentos.length) throw e;
            if (intento >= reintentos.length) { sinDato.push(d); r = null; break; }
            await dormir(reintentos[intento]);
          }
        }
        if (!r) continue;
        for (const x of r.data) data.push(x);
        if (r.data.length && !cuerpo) cuerpo = r.cuerpo;
      }
      if (!cuerpo) cuerpo = { data: [] };
      if (sinLlamadas) partes.push(mes + ': ' + sinLlamadas + ' días sin llamadas en el Flujo (404 de Wolkvox = sin registros)');
      if (sinDato.length) {
        res.diasSinDato = (res.diasSinDato || []).concat(sinDato);
        if (res.estado === 'ok') res.estado = 'parcial';
        partes.push(mes + ': sin dato skill_7 en ' + sinDato.length + ' días (' + sinDato.map((x) => x.slice(8, 10)).join(', ') + '; no es JSON tras ' + reintentos.length + ' reintentos; su AHT y espera no se tocan)');
      }
    } else {
      res.consultas++;
      ({ data, cuerpo } = await _pedir(opts, 'skill_7', dias[0], dias[dias.length - 1]));
    }
    if (!data.length) { partes.push(_sinNada(opts, mes, 'filas')); continue; }
    // Fase AU7 (AU7-autorización, 30/11/2026): en la réplica de Aurora, skill_7 solo completa el AHT y la espera del
    // Flujo diario: solo las skills del Flujo de Edwin y SIN escribir la tabla de flujo por hora.
    if (dest.flujoHoraSoloAht) {
      const AG = require('./wolkvox-agentes');
      const skills = (dest.filtros && dest.filtros.flujoSkills) || [];
      const antes = data.length;
      data = data.filter((r) => r && typeof r === 'object' && AG.enLista(skills, String(_v(r, 'skill_name') == null ? '' : _v(r, 'skill_name'))));
      const fueraSk = antes - data.length;
      if (!data.length) { partes.push(mes + ': ' + fueraSk + ' filas de otras skills fuera; ninguna del Flujo, sin cambios'); continue; }
      const p0 = FH.flujoHoraParseFilas(hojaFlujoHora(data));
      if (p0.error || (p0.avisos && p0.avisos.length)) {
        res.estado = 'error'; res.error = 'respuesta_invalida';
        partes.push(mes + ': respuesta no esperada (' + (p0.avisos && p0.avisos.length ? p0.avisos.length + ' filas inválidas' : 'faltan columnas') + '; campos: ' + wv.resumenSinValores(cuerpo).campos.join(',').slice(0, 300) + '), sin cambios');
        return;
      }
      const fuera0 = p0.filas.filter((f) => f[0].slice(0, 7) !== mes || f[0] > dias[dias.length - 1]);
      if (fuera0.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera0.length + ' filas fuera del rango pedido, sin cambios'); return; }
      const ahtN = actualizarAhtEspera(opts.db, mes, ahtEsperaDiarios(data), opts.campana, !!dest.esperaDesdeAsa);
      res.meses.push({ mes, filas: data.length, ahtEspera: ahtN });
      partes.push(mes + ': ' + data.length + ' filas día-hora de la skill del Flujo (' + fueraSk + ' de otras skills fuera), ' + (dest.esperaDesdeAsa ? 'AHT' : 'AHT/espera') + ' en ' + ahtN + ' filas del Flujo, sin flujo por hora, con respaldo');
      continue;
    }
    const p = FH.flujoHoraParseFilas(hojaFlujoHora(data));
    if (p.error || (p.avisos && p.avisos.length)) {
      res.estado = 'error'; res.error = 'respuesta_invalida';
      partes.push(mes + ': respuesta no esperada (' + (p.avisos && p.avisos.length ? p.avisos.length + ' filas inválidas' : 'faltan columnas') + '; campos: ' + wv.resumenSinValores(cuerpo).campos.join(',').slice(0, 300) + '), sin cambios');
      return;
    }
    const fuera = p.filas.filter((f) => f[0].slice(0, 7) !== mes || f[0] > dias[dias.length - 1]);
    if (fuera.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera.length + ' filas fuera del rango pedido, sin cambios'); return; }
    const conLlamadas = p.filas.filter((f) => f[3] || f[4] || f[5]);
    if (!conLlamadas.length) { partes.push(mes + ': sin llamadas, sin cambios'); continue; }
    if (_huecoOcupado(opts, mes, partes, res)) continue;
    const reemplazadas = reemplazarMesFlujoHora(opts.db, mes, conLlamadas, opts.campana);
    // Fase A30: en un hueco, el AHT/espera del Flujo solo se completa si TODO el Flujo del mes vino de la
    // API (nunca se toca un Flujo cargado a mano).
    const ahtN = opts.huecoReal && D.flujoConCargaManual(opts.db, mes, _auto().ARCHIVO) ? 0 : actualizarAhtEspera(opts.db, mes, ahtEsperaDiarios(data), opts.campana);
    res.meses.push({ mes, filas: conLlamadas.length, sinLlamadas: p.filas.length - conLlamadas.length, reemplazadas, ahtEspera: ahtN });
    partes.push(mes + ': ' + conLlamadas.length + ' filas día-hora-skill (' + (p.filas.length - conLlamadas.length) + ' en cero fuera), reemplazó ' + reemplazadas + ', AHT/espera en ' + ahtN + ' filas del Flujo, con respaldo');
  }
}

// ── Paso 2: cdr_1 → Tipificación (canal Llamadas), de donde salen Eficacia, las contestadas únicas
// y las conectadas de salida ──
// Se arma la hoja del Excel del CDR SOLO con las columnas que la plataforma lee; los datos sensibles
// (cliente, comentarios, conn_id, destino, costo, ids) NUNCA entran. TELEPHONE entra solo para que el
// lector marque en memoria la primera llamada de cada número por día (unicaDia) y nunca se guarda.
// Mismas opciones que la carga manual de MOBILIZE (public/js/cargas.js): excluir «PRUEBA», marcar
// únicas del día y conservar toda fila de salida («-»). Una consulta por mes (Fase A9).
const T = require('../public/js/tipificacion-logic.js');
const CDR_COLUMNAS = [ // [columna de la API, columna del Excel]
  ['agent_name', 'AGENT_NAME'], ['date', 'DATE'], ['description_cod_act', 'DESCRIPTION_COD_ACT'], ['skill_name', 'SKILL_NAME'],
  ['time_min', 'TIME_MIN'], ['time_seg', 'TIME_SEC'], ['cod_act', 'COD_ACT'], ['type_interaction', 'TYPE_INTERACTION'],
  ['hang_up', 'HUNG_UP'], ['skill_id', 'SKILL_ID'], ['telephone', 'TELEPHONE'],
];
const CDR_DESCARTADAS = ['agent_id', 'campaign_id', 'cod_act_2', 'comment', 'conn_id', 'cost', 'customer_id', 'description_cod_act_2', 'destiny'];
// Fase A14 (19/11): en la API, las llamadas de salida (outbound_ma / out_pre) llegan SIN skill; en el
// export manual traen «-», que el lector ya convierte en «Llamadas de salida». Sin skill, el lector las
// omitía como «falta un dato» (corrida del 19/11: 47 de 93 filas). Se completa con «-» SOLO si es de salida.
const _SALIDA = ['outbound_ma', 'out_pre'];
const CN = require('./wolkvox-colas-nuevas');
// Fase A16 (19/11): una llamada puede llegar SIN tipificación (corrida del 19/11: 1 de 93, entrada del 04/11
// que el manual trae como «Otros_motivos»). El lector la omitía y faltaba en Eficacia y únicas. Se completa
// con «-», el marcador del export manual que la plataforma muestra como «Sin tipificación».
// Fase A22 (19/11, OK del usuario): comparación jul–oct con el MOBILIZE real: el real cuenta como
// «Otros_motivos» lo que la API trae SIN tipificación y lo que trae como TIMEOUTACW (el asesor no tipificó
// a tiempo). Se agrupan igual (antes, A16, «-»). Eficacia y únicas no cambian (no es un código positivo).
const TIPIFICACION_OTROS = 'Otros_motivos';
const _COMO_OTROS = ['timeoutacw'];
const _vacio = (v) => v === undefined || v === null || String(v).trim() === '';
function hojaCdr(data, perfil) {
  const pf = perfil || PERFILES_CDR.mobilize;
  const cols = pf.telefono ? CDR_COLUMNAS : CDR_COLUMNAS.filter((c) => c[0] !== 'telephone'); // N6: ORLANT ni lo lee
  return [cols.map((c) => c[1])].concat(data.map((r) => {
    const salida = _SALIDA.includes(String(_v(r || {}, 'type_interaction') || '').trim().toLowerCase());
    return cols.map(([api]) => {
      const v = _v(r || {}, api);
      if (salida && (api === 'skill_name' || api === 'skill_id') && (pf.salidaSinSkill || _vacio(v))) return '-';
      if (pf.sinTipificar && api === 'description_cod_act' && _vacio(v)) return pf.sinTipificar;
      if (pf.otros && api === 'description_cod_act' && (_vacio(v) || _COMO_OTROS.includes(String(v).trim().toLowerCase()))) return TIPIFICACION_OTROS;
      return v === undefined || v === null ? '' : v;
    });
  }));
}
// Fase A12 (19/11): conteos SIN valores de lo que trae cdr_1, para saber por qué no entran llamadas de
// salida sin gastar consultas: por tipo de interacción (solo nombres del sistema, [a-z_], hasta 6) y
// cuántas filas no traen asesor o tipificación (el lector las omite) o traen la skill «-».
// Fase A13 (19/11): por tipo de interacción, cuántas filas llegan SIN skill (el lector las omite como
// «falta un dato») y la FORMA de la fecha (dígitos → 9, letras → a; nunca el valor), para saber por
// qué la salida no entra sin gastar consultas. Solo inbound y salida (outbound_ma/out_pre).
function formaCdr(data) {
  const por = {};
  for (const r of data) {
    const t = String(_v(r || {}, 'type_interaction') || '').trim().toLowerCase();
    if (!['inbound', 'outbound_ma', 'out_pre'].includes(t)) continue;
    const x = por[t] || (por[t] = { sinSkill: 0, formas: {} });
    if (!String(_v(r || {}, 'skill_name') == null ? '' : _v(r || {}, 'skill_name')).trim()) x.sinSkill++;
    const d = _v(r || {}, 'date');
    const f = d === null || d === undefined || d === '' ? 'vacía' : typeof d === 'number' ? 'número' : String(d).slice(0, 25).replace(/[0-9]/g, '9').replace(/[A-Za-z]/g, 'a');
    x.formas[f] = (x.formas[f] || 0) + 1;
  }
  const partes = Object.keys(por).sort().map((t) => t + ': sin skill ' + por[t].sinSkill + ', fecha ' +
    Object.entries(por[t].formas).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f, n]) => '«' + f + '» ' + n).join(' / '));
  return partes.length ? ' · ' + partes.join('; ') : '';
}
function conteoCdr(data) {
  const tipos = {};
  let sinAgente = 0, sinTip = 0, guion = 0, sinTipConCod = 0, sinTipConCod2 = 0;
  for (const r of data) {
    const t = String(_v(r || {}, 'type_interaction') || '').trim().toLowerCase();
    const k = /^[a-z_]{1,24}$/.test(t) ? t : (t ? 'otro' : 'vacio');
    tipos[k] = (tipos[k] || 0) + 1;
    if (!String(_v(r || {}, 'agent_name') || '').trim()) sinAgente++;
    if (!String(_v(r || {}, 'description_cod_act') || '').trim()) {
      sinTip++;
      // Fase A16: solo si traen otro código (nunca el valor), para saber de dónde sacar la tipificación.
      if (!_vacio(_v(r || {}, 'cod_act'))) sinTipConCod++;
      if (!_vacio(_v(r || {}, 'description_cod_act_2'))) sinTipConCod2++;
    }
    if (String(_v(r || {}, 'skill_name') || '').trim() === '-') guion++;
  }
  const lista = Object.entries(tipos).sort((a, b) => b[1] - a[1]);
  const extra = lista.length > 6 ? lista.slice(6).reduce((n, x) => n + x[1], 0) : 0;
  return 'API ' + data.length + ' filas: ' + lista.slice(0, 6).map(([k, n]) => k + ' ' + n).join(', ') + (extra ? ', otros ' + extra : '') +
    '; sin asesor ' + sinAgente + ', sin tipificación ' + sinTip + (sinTip ? ' (con COD_ACT ' + sinTipConCod + ', con otra descripción ' + sinTipConCod2 + ')' : '') + ', skill «-» ' + guion + formaCdr(data);
}
function opcionesCdrMobilize() {
  return { codificacionesExcluidas: T.TIPIFICACION_CDR_EXCLUIR_POR_DEFECTO, marcarUnicasDia: true, conservarSalidaGuion: true };
}
// Fase N6: el CDR de cada destino se lee como la carga manual de su cliente (public/js/cargas.js).
// ORLANT: sin opciones (no excluye «PRUEBA», no marca únicas, no lee el teléfono) y sin agrupar
// «sin tipificación»/TIMEOUTACW como «Otros_motivos» (eso fue una decisión de MOBILIZE, Fase A22).
const PERFILES_CDR = {
  mobilize: { opciones: opcionesCdrMobilize, otros: true, telefono: true },
  orlant: { opciones: () => undefined, otros: false, telefono: false },
  // Infondo y Clínica Bivett (28/12/2026): como ORLANT, pero toda la salida va con «-» y la llamada sin tipificar no se pierde: entra con «-», como en el
  // Excel de Wolkvox («Sin tipificación»). Así el total es el mismo que se ve allá.
  salida: { opciones: () => undefined, otros: false, telefono: false, salidaSinSkill: true, sinTipificar: '-' },
};
function perfilCdr(dest) { return PERFILES_CDR[D.destino(dest).perfilCdr] || PERFILES_CDR.mobilize; }

// Fase AU2 (mapeo de Edwin, 26/11): en la réplica de Aurora el CDR solo deja la skill de entrada y «-» (la salida,
// que cdr_1 trae sin skill) y solo los agentes de Inconexión elegidos en la lista editable. Los agentes vistos (solo
// el nombre) quedan anotados para elegirlos. Sin agentes elegidos no se escribe nada (lo dice el Historial).
function _skillCdr(r) {
  const salida = _SALIDA.includes(String(_v(r, 'type_interaction') || '').trim().toLowerCase());
  const s = _v(r, 'skill_name');
  return salida && _vacio(s) ? '-' : (s == null ? '' : String(s));
}
function filtrarCdrAurora(db, dest, data) {
  const AG = require('./wolkvox-agentes');
  const f = dest.filtros;
  const enSkill = data.filter((r) => AG.enLista(f.cdrSkills, _skillCdr(r || {})));
  const otrasSkills = data.length - enSkill.length;
  const vistos = AG.registrarVistos(db, dest.campana, enSkill.map((r) => _v(r || {}, 'agent_name')));
  const elegidos = AG.incluidos(db, dest.campana);
  if (!elegidos.size) return { data: [], otrasSkills, otrosAgentes: 0, aviso: otrasSkills + ' de otras skills fuera; ' + vistos + ' agentes vistos y ninguno elegido como de Inconexión (elígelos en «Agentes de Inconexión»)' };
  const out = enSkill.filter((r) => elegidos.has(AG.norm(_v(r || {}, 'agent_name'))));
  return { data: out, otrasSkills, otrosAgentes: enSkill.length - out.length, aviso: out.length ? null : otrasSkills + ' de otras skills y ' + (enSkill.length - out.length) + ' de otros agentes fuera; ninguna de los agentes elegidos' };
}

// ¿La fila llegó sin skill? Vacío, «-» o el código 0: así llega siempre la salida.
function _sinSkill(r) {
  const n = _v(r, 'skill_name'), id = _v(r, 'skill_id');
  return (_vacio(n) || String(n).trim() === '-') && (_vacio(id) || ['-', '0'].includes(String(id).trim()));
}
// HLM real (09/12/2026): las llamadas de entrada de la skill de la sede (por skill_id o por el nombre que anotó el
// Flujo). La salida queda fuera (pendiente de Edwin), menos en Infondo y Clínica Bivett (28/12/2026, `salida`). Solo
// cuenta filas; nada de los datos crudos se guarda aquí.
function filtrarCdrHlm(db, dest, data) {
  const H = require('./wolkvox-hlm');
  const codigos = H.codigos(dest, 'llamadas');
  const nombres = H.nombresSkills(db, dest, 'llamadas', data.map((r) => _v(r || {}, 'skill_name')).filter((n) => n != null));
  const conSalida = !!dest.sedeHlm.salida;
  let salida = 0, otras = 0, suya = 0;
  const out = [];
  for (const r of data) {
    const esSuya = H.filaDeSede(r, codigos, nombres);
    if (_SALIDA.includes(String(_v(r || {}, 'type_interaction') || '').trim().toLowerCase())) {
      if (conSalida && (esSuya || _sinSkill(r))) { out.push(r); suya++; } else salida++;
      continue;
    }
    if (esSuya) out.push(r); else otras++;
  }
  if (conSalida) {
    const t = (out.length - suya) + ' llamadas de entrada de su skill y ' + suya + ' de salida (fuera: ' + otras + ' de otras skills y ' + salida + ' de salida con otra skill)';
    return { data: out, texto: out.length ? t : t + ', sin cambios' };
  }
  const texto = out.length + ' llamadas de entrada de ' + (dest.operacion === 'HLM' ? 'la sede' : 'su skill') + ' (' + otras + ' de otras skills y ' + salida + ' de salida fuera: la salida espera la regla de Edwin)';
  return { data: out, texto: out.length ? texto : texto + ', sin cambios' };
}

// Los días en que lo nuevo trae menos llamadas de entrada que lo guardado (un día que Wolkvox rechazó no se escribe: no cuenta).
function diasConMenosEntrada(db, campana, mes, nuevas, saltados) {
  const n = new Map();
  for (const f of nuevas) if (f.tipoInteraccion !== 'outbound_ma') n.set(f.fecha, (n.get(f.fecha) || 0) + 1);
  return db.prepare("SELECT fecha, COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND substr(fecha, 1, 7) = ? AND COALESCE(tipoInteraccion, '') <> 'outbound_ma' GROUP BY fecha ORDER BY fecha").all(campana, mes)
    .filter((x) => !(saltados || []).includes(x.fecha) && (n.get(x.fecha) || 0) < x.n).map((x) => x.fecha);
}

// Fase AU3: los días del mes en tramos de `n` días seguidos (sin `n`: el mes completo en uno).
function tramosCdr(dias, n) {
  if (!n || !(n > 0)) return [dias];
  const out = [];
  for (let i = 0; i < dias.length; i += n) out.push(dias.slice(i, i + n));
  return out;
}
// Consultas de cdr_1 que gasta un mes de 31 días en ese destino (para el tope del día).
function consultasCdrPorMes(dest) {
  return tramosCdr(new Array(31).fill(0), dest && dest.cdrDiasPorConsulta).length;
}
// Fase AU6: ¿este 404 de cdr_1 es un tramo sin llamadas? Solo destinos por tramos (cdrDiasPorConsulta), solo
// 404, solo si el Flujo de la campaña tiene filas en ese mes (la carga del Flujo corrió) y ninguna llamada en los
// días del tramo. `tramo`: días AAAA-MM-DD.
// Fase N20: ¿saltar este día del CDR? Solo destinos con `saltarDiaValidate`, solo un día, solo 404 «Validate dates entered».
function saltarDiaCdr(dest, tramo, e) {
  return !!(dest && dest.saltarDiaValidate && Array.isArray(tramo) && tramo.length === 1 && e instanceof wv.WolkvoxError && e.httpStatus === 404 && /validate dates entered/i.test(String(e.wolkvoxMsg || '')));
}
// Fase N20: el rango {desde, hasta} partido en tramos que no incluyen los días dados.
function segmentosSin(rg, dias) {
  const fuera = new Set(dias || []);
  if (!fuera.size) return [rg];
  const out = [];
  let ini = null, ant = null;
  for (let d = new Date(rg.desde + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= rg.hasta; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = d.toISOString().slice(0, 10);
    if (fuera.has(k)) { if (ini) out.push({ desde: ini, hasta: ant }); ini = null; continue; }
    if (!ini) ini = k;
    ant = k;
  }
  if (ini) out.push({ desde: ini, hasta: ant });
  return out;
}
function tramoCdrSinLlamadas(db, dest, mes, tramo, e) {
  if (!dest || !dest.cdrDiasPorConsulta) return false;
  if (!(e instanceof wv.WolkvoxError) || e.httpStatus !== 404) return false;
  if (!Array.isArray(tramo) || !tramo.length) return false;
  const enMes = db.prepare('SELECT COUNT(*) AS n FROM calidad_nivel_servicio_diario WHERE campana = ? AND substr(fecha,1,7) = ?').get(dest.campana, mes).n;
  if (!enMes) return false;
  return llamadasEnRango(db, dest, tramo[0], tramo[tramo.length - 1]) === 0; // Fase N18: en el ORLANT real, solo sus skills
}
async function correrCdr(opts, partes, res) {
  const { cargarTipificaciones } = require('./tipificaciones');
  const meses = _auto().planDe(opts);
  for (const entrada of meses) {
    const { mes, dias } = entrada;
    const rg = _auto().rangoEscritura(entrada); // Fase N12: el día (día por día) o el mes
    let data = [];
    let campos = [];
    // Fase A9 (18/11): cdr_1 acepta el mes completo (prueba autorizada: 1–17/11 en una consulta,
    // 80 filas): una sola consulta por mes, del 1 a ayer.
    // Fase AU3 (26/11): si el destino lo pide (Aurora, cdrDiasPorConsulta), el mes va por tramos de N días;
    // las filas se juntan en memoria y el mes se escribe una sola vez: si un tramo falla, el mes queda sin cambios.
    const dest = D.destino(opts.destino);
    const tramosSinLlamadas = [];
    const diasSaltados = []; // Fase N20: días que Wolkvox rechaza («Validate dates entered»); se quedan como estaban
    // Fase AU12 (pedido del usuario: mínimo 5 s entre consultas): `cdrEsperaMs` entre tramos (réplica de Aurora).
    const esperaCdr = Number(dest.cdrEsperaMs) || 0;
    const dormirCdr = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
    let primerTramo = true;
    for (const tramo of tramosCdr(dias, dest.cdrDiasPorConsulta)) {
      if (esperaCdr && !primerTramo) await dormirCdr(esperaCdr);
      primerTramo = false;
      res.consultas++;
      let r;
      try {
        r = await _pedir(opts, 'cdr_1', tramo[0], tramo[tramo.length - 1]);
      } catch (e) {
        // Fase AU6 (30/11/2026, OK del usuario): Wolkvox responde 404 a un tramo sin registros (p. ej. solo el
        // domingo 29/11) con un mensaje que SIN_REGISTROS no reconoce, y el mes entero quedaba sin cambios.
        // SOLO en ese caso: destino por tramos + 404 + el Flujo del mes tiene datos + ninguna llamada en el
        // Flujo de esos días → el tramo cuenta como «sin registros». Cualquier otro error sigue siendo error.
        // Fase N20 (OK del usuario, 01/12/2026): en el ORLANT real, el 404 «Validate dates entered» del CDR de UN día
        // (pasó en festivos: 12/10 y 02/11) salta ese día; su tipificación y su AHT se quedan como estaban (manual).
        if (saltarDiaCdr(dest, tramo, e)) { diasSaltados.push(tramo[0]); continue; }
        // Fase AU16: en un destino por tramos de varios días (réplica de Aurora), ese mismo 404 parte el tramo en días:
        // cada día se pide solo (con la espera entre consultas) y solo el día con «Validate dates entered» se salta.
        if (saltarDiaCdr(dest, [tramo[0]], e) && tramo.length > 1) {
          for (const dia of tramo) {
            if (esperaCdr) await dormirCdr(esperaCdr);
            res.consultas++;
            let rd;
            try { rd = await _pedir(opts, 'cdr_1', dia, dia); } catch (e2) { if (saltarDiaCdr(dest, [dia], e2)) { diasSaltados.push(dia); continue; } if (tramoCdrSinLlamadas(opts.db, dest, mes, [dia], e2)) { tramosSinLlamadas.push(dia.slice(8)); continue; } throw e2; }
            for (const x of rd.data) data.push(x);
            if (rd.data.length && !campos.length) campos = wv.resumenSinValores(rd.cuerpo).campos;
          }
          continue;
        }
        if (!tramoCdrSinLlamadas(opts.db, dest, mes, tramo, e)) throw e;
        tramosSinLlamadas.push(tramo.length === 1 ? tramo[0].slice(8) : tramo[0].slice(8) + '–' + tramo[tramo.length - 1].slice(8));
        continue;
      }
      for (const x of r.data) data.push(x);
      if (r.data.length && !campos.length) campos = wv.resumenSinValores(r.cuerpo).campos;
    }
    if (diasSaltados.length) partes.push(mes + ': ' + (diasSaltados.length === 1 ? 'día ' : 'días ') + diasSaltados.map((d) => d.slice(8)).join(', ') + ' saltados (Wolkvox: «Validate dates entered»), se quedan como estaban');
    if (tramosSinLlamadas.length) partes.push(mes + ': ' + (tramosSinLlamadas.length === 1 ? 'tramo ' : 'tramos ') + tramosSinLlamadas.join(', ') + ' sin llamadas en el Flujo (404 de Wolkvox = sin registros)');
    if (!data.length) { partes.push(_sinNada(opts, mes, 'llamadas')); continue; }
    const prC = quitarCuentasPrueba(data, opts.destino); // Fase A26 (N6: solo MOBILIZE)
    data = prC.data;
    if (!data.length) { if (opts.huecoReal) { partes.push(mes + ': solo filas de la cuenta de prueba' + _textoPrueba(prC) + ', sin cambios'); continue; } _soloPrueba(opts, partes, res, 'tipificaciones', mes, prC, rg); continue; }
    // 29/12/2026: las colas que ningún tablero muestra, con esta misma descarga y antes de dejarlas por fuera (wolkvox-colas-nuevas.js).
    const diasCdr = dias.filter((d) => !diasSaltados.includes(d)), nuevaCdr = CN.anotar(opts.db, dest, 'cdr_1', () => CN.filasCdr(data, diasCdr), diasCdr);
    if (nuevaCdr) (res.colas = res.colas || []).push(nuevaCdr);
    // HLM real (09/12/2026, decisión del usuario): en cada sede solo las llamadas de ENTRADA de su skill (todos los
    // agentes, como ORLANT). La salida no se asigna a ninguna sede hasta que Edwin diga cómo.
    if (dest.sedeHlm) {
      const f = filtrarCdrHlm(opts.db, dest, data);
      data = f.data;
      partes.push(mes + ': ' + f.texto);
      if (!data.length) continue;
    }
    // Pedido de Edwin (04/12/2026): «Gestión líneas internas» › CDR llamadas de la Aurora real con esta MISMA descarga (sin
    // consultas nuevas), antes del filtro de agentes de Inconexión: solo las líneas internas de la lista de la base. Los
    // días que Wolkvox rechazó («Validate dates entered») se quedan como estaban.
    if (opts.lineasInternas && dest.lineasInternas) {
      partes.push(require('./wolkvox-lineas-internas').desdeDescarga(opts.db, dest, 'cdr', { mes, dias: dias.filter((d) => !diasSaltados.includes(d)), data, quien: QUIEN, tiposSalida: _SALIDA }));
    }
    // Fase AU12 (decisión escrita del usuario, 30/11/2026): en la réplica de Aurora el AHT del Flujo sale de este
    // mismo cdr_1 (promedio de time_seg de las de entrada contestadas, todas las del día, sin sumar constantes),
    // antes del filtro de agentes. Solo números; el resto de los datos crudos no se guarda.
    // Backfill (14/12/2026): el AHT nunca se escribe sobre un Flujo cargado a mano.
    if (opts.recargaSalida) partes.push(mes + ': solo se agrega la salida, el AHT no se toca');
    else if (dest.ahtDesdeCdr && opts.backfill && D.flujoManualEn(opts.db, opts.campana, mes)) partes.push(mes + ': AHT sin cambios (el Flujo del mes tiene carga manual)');
    else if (dest.ahtDesdeCdr) {
      const skillsF = (dest.filtros && dest.filtros.flujoSkills) || [];
      // Fase N12: ORLANT (ahtPorSkill), el promedio de cada día y skill va a la fila de esa skill en el Flujo.
      const ax = dest.ahtPorSkill ? ahtDesdeCdr(data, mes, null, true) : ahtDesdeCdr(data, mes, skillsF);
      // Fase N16: en el ORLANT real el AHT solo va a las skills de Edwin (Cancelaciones y demás conservan el del archivo).
      if (dest.skillFlujo) for (const k of [...ax.porDia.keys()]) if (!dest.skillFlujo(k.split('|').slice(1).join('|'))) ax.porDia.delete(k);
      const nAht = actualizarAhtDesdeCdr(opts.db, mes, ax.porDia, opts.campana, dest.ahtPorSkill ? null : skillsF, rg);
      const llam = [...ax.porDia.values()].reduce((t, a) => t + a.n, 0);
      res.ahtCdr = (res.ahtCdr || 0) + nAht;
      const nDias = diasDeAht(ax.porDia);
      partes.push(mes + ': AHT desde el detalle de llamadas en ' + nAht + ' filas del Flujo (' + llam + ' llamadas de entrada contestadas, ' + nDias + (nDias === 1 ? ' día' : ' días') + '), con respaldo');
    }
    let filtroAu = null;
    if (D.destino(opts.destino).filtros && D.destino(opts.destino).filtros.agentes) { // Fase AU2: Aurora (N15: ORLANT, todos los agentes y skills)
      filtroAu = filtrarCdrAurora(opts.db, D.destino(opts.destino), data);
      data = filtroAu.data;
      if (filtroAu.aviso) { partes.push(mes + ': ' + filtroAu.aviso + ', sin cambios'); continue; }
    }
    // Recontacto en 24 h (autorización escrita del usuario, 18/12/2026): solo el ORLANT real. El teléfono se usa en memoria
    // dentro de wolkvox-recontacto.contar y se guardan SOLO conteos por día; nunca el número, ni una huella, ni en el Historial.
    if (dest.recontactoCdr) {
      const R = require('./wolkvox-recontacto');
      const diasRec = dias.filter((d) => !diasSaltados.includes(d) && d >= rg.desde && d <= rg.hasta);
      const g = R.guardar(opts.db, opts.campana, R.contar(data, diasRec, dest.skillFlujo), opts.ahora);
      partes.push(mes + ': recontacto en 24 h, ' + g.dias + (g.dias === 1 ? ' día' : ' días') + ' (' + g.llamadas + ' llamadas de entrada con teléfono, ' + g.recontactos + ' recontactos; solo conteos)');
    }
    const conteo = conteoCdr(data); // Fase A12: solo números
    const pf = perfilCdr(opts.destino); // Fase N6
    let p = T.tipificacionParseFilas(hojaCdr(data, pf), null, 'LLAMADAS', pf.opciones());
    data = null; // los teléfonos y demás datos crudos no se guardan ni se quedan en memoria
    if (p.error) {
      res.estado = 'error'; res.error = 'respuesta_invalida';
      partes.push(mes + ': respuesta no esperada (' + String(p.error).slice(0, 120) + '; campos: ' + campos.join(',').slice(0, 300) + '), sin cambios');
      return;
    }
    let filas = p.filas.map(T.tipificacionFilaComoArray);
    const fuera = filas.filter((f) => String(f[1]).slice(0, 7) !== mes);
    // Fase N12: día por día, solo entran las llamadas del día que se reemplaza (nunca filas fuera del rango).
    if (entrada.desde && !fuera.length) { const k = filas.length; filas = filas.filter((f) => String(f[1]).slice(0, 10) >= rg.desde && String(f[1]).slice(0, 10) <= rg.hasta); if (k !== filas.length) partes.push(mes + ': ' + (k - filas.length) + ' llamadas de otro día fuera'); }
    if (fuera.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera.length + ' llamadas fuera del mes, sin cambios'); return; }
    if (!filas.length) { partes.push(mes + ': ninguna llamada válida, sin cambios'); continue; }
    if (_huecoOcupado(opts, mes, partes, res)) continue;
    // Al volver a pedir un mes para agregarle la salida (28/12/2026), la entrada no puede quedar con menos llamadas que las guardadas.
    if (opts.recargaSalida) {
      const menos = diasConMenosEntrada(opts.db, opts.campana, mes, p.filas, diasSaltados);
      if (menos.length) { res.estado = 'error'; res.error = 'entrada_distinta'; partes.push(mes + ': ' + menos.length + (menos.length === 1 ? ' día trae' : ' días traen') + ' menos llamadas de entrada que las guardadas (' + menos.map((d) => d.slice(8)).join(', ') + '), sin cambios'); return; }
    }
    // Fase N20: con días saltados, se escribe por tramos SIN esos días (su tipificación manual no se borra).
    const w = { insertadas: 0, borradas: 0 };
    for (const seg of segmentosSin(rg, diasSaltados)) {
      const fs_ = filas.filter((f) => String(f[1]).slice(0, 10) >= seg.desde && String(f[1]).slice(0, 10) <= seg.hasta);
      if (!fs_.length) continue;
      const x = cargarTipificaciones(opts.db, {
        campana: opts.campana, canal: 'LLAMADAS', archivoNombre: 'API Wolkvox (cdr_1)', cargadoPorNombre: QUIEN, filas: fs_,
        desde: seg.desde, hasta: seg.hasta,
      });
      w.insertadas += x.insertadas; w.borradas += x.borradas;
    }
    const unicas = p.unicasDia ? p.unicasDia.unicas : null;
    res.meses.push({ mes, filas: w.insertadas, reemplazadas: w.borradas, excluidas: p.excluidas || 0, unicas, salida: p.salida || 0, prueba: prC.quitadas });
    partes.push(mes + ': ' + w.insertadas + ' llamadas (' + (p.salida || 0) + ' de salida' + (unicas !== null ? ', ' + unicas + ' únicas de ingreso' : '') + (p.excluidas ? ', ' + p.excluidas + ' de prueba fuera' : '') + _textoPrueba(prC) +
      (filtroAu ? ', ' + filtroAu.otrasSkills + ' de otras skills y ' + filtroAu.otrosAgentes + ' de otros agentes fuera' : '') + '), reemplazó ' + w.borradas + ', con respaldo · ' + conteo);
    p = null;
  }
}

// ── Paso 3 (Fase A11): diagram_4 → Encuesta (la hoja «HistIVR» del manual, mismas 25 columnas) ──
// Solo entran asesor, skill, fecha y hora, y Q01–Q04. NUNCA el teléfono (ANI), AGENT_DNI, CUSTOMER_ID,
// el comentario (VOICE_MESSAGE) ni el CONN_ID: en la réplica Calidad de encuestas queda sin teléfono ni
// comentarios (pedido del usuario, 18/11: los datos sensibles nunca se guardan). Una consulta por mes.
// Fase A33 (autorización escrita del usuario, 24/11/2026): en el MOBILIZE REAL (destino con `encuestaConnId`)
// también entra el CONN_ID, SOLO el ID de la llamada, para que Calidad de encuestas enlace las mal calificadas
// con sus monitoreos. El teléfono (ANI), los comentarios y lo demás se siguen descartando. La réplica, igual que antes.
const EN = require('../public/js/encuesta-logic.js');
const ENCUESTA_COLUMNAS_API = [['agent_name', 'AGENT_NAME'], ['skill_name', 'SKILL_NAME'], ['q01', 'Q01'], ['q02', 'Q02'], ['q03', 'Q03'], ['q04', 'Q04']];
const ENCUESTA_DESCARTADAS = ['ani', 'agent_dni', 'agent_id', 'customer_id', 'conn_id', 'voice_message', 'voice_message_duration', 'feeling', 'result', 'skill_id', 'type_interaction', 'q05', 'q06', 'q07', 'q08', 'q09', 'q10'];
function hojaEncuesta(data, conConnId) {
  const cab = ['AGENT_NAME', 'SKILL_NAME', 'DATE', 'Q01', 'Q02', 'Q03', 'Q04'].concat(conConnId ? ['CONN_ID'] : []);
  return [cab].concat(data.map((r) => {
    const g = (k) => { const v = _v(r || {}, k); return v === undefined || v === null ? '' : v; };
    let fecha = String(g('date')).trim();
    const hora = String(g('time')).trim();
    if (fecha && !fecha.includes(':') && /^\d{1,2}:\d{2}/.test(hora)) fecha += ' ' + hora;
    return [g('agent_name'), g('skill_name'), fecha, g('q01'), g('q02'), g('q03'), g('q04')].concat(conConnId ? [String(g('conn_id')).trim()] : []);
  }));
}

async function correrEncuesta(opts, partes, res) {
  const { cargarEncuestas } = require('./encuestas');
  const conConnId = require('./wolkvox-destinos').destino(opts.destino).encuestaConnId === true; // Fase A33: solo el real
  for (const { mes, dias } of _auto().planDe(opts)) {
    res.consultas++;
    let { data, cuerpo } = await _pedir(opts, 'diagram_4', dias[0], dias[dias.length - 1]);
    if (!data.length) { partes.push(_sinNada(opts, mes, 'encuestas')); continue; }
    const prE = quitarCuentasPrueba(data); // Fase A26
    data = prE.data;
    if (!data.length) { cuerpo = null; _soloPrueba(opts, partes, res, 'encuestas', mes, prE); continue; }
    const campos = wv.resumenSinValores(cuerpo).campos;
    let p = EN.encuestaParseFilas(hojaEncuesta(data, conConnId));
    data = null; cuerpo = null; // lo crudo (teléfonos, comentarios) no se queda en memoria
    if (p.error) {
      res.estado = 'error'; res.error = 'respuesta_invalida';
      partes.push(mes + ': respuesta no esperada (' + String(p.error).slice(0, 120) + '; campos: ' + campos.join(',').slice(0, 300) + '), sin cambios');
      return;
    }
    const filas = p.filas.map((f) => { const x = f.slice(); x[7] = ''; if (!conConnId) x[8] = ''; x[10] = ''; return x; }); // sin comentario ni teléfono; conn_id solo en el real (A33)
    const fuera = filas.filter((f) => String(f[0]).slice(0, 7) !== mes);
    if (fuera.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera.length + ' encuestas fuera del mes, sin cambios'); return; }
    if (!filas.length) { partes.push(mes + ': ninguna encuesta válida, sin cambios'); continue; }
    const w = cargarEncuestas(opts.db, { campana: opts.campana, archivoNombre: 'API Wolkvox (diagram_4)', cargadoPorNombre: QUIEN, filas, desde: mes + '-01', hasta: ing.ultimoDiaDelMes(mes) });
    res.meses.push({ mes, filas: w.insertadas, reemplazadas: w.borradas, prueba: prE.quitadas });
    partes.push(mes + ': ' + w.insertadas + ' encuestas (' + (p.avisos.length ? p.avisos.length + ' avisos, ' : '') + 'reemplazó ' + w.borradas + _textoPrueba(prE) + ', con respaldo)');
    p = null;
  }
}

// ── Fase A15 (19/11): cdr_5 → Llamadas de salida, NO conectadas (el reporte «5. Detalle de las llamadas no
// conectadas» del Manager que hoy se sube a mano). Coincide con el manual (04/11: 2, 10/11: 7). Solo entran
// fecha y asesor (en ORLANT, desde el 15/12/2026, también resultado y segundos de timbre); NUNCA el teléfono, el destino, el cliente ni el conn_id. Una consulta por mes.
const LS = require('../public/js/llamadas-salida-logic.js');
const NC_DESCARTADAS = ['telephone', 'destiny', 'customer_id', 'conn_id', 'campaign_id', 'agent_id', 'type_interaction'];
function hojaNoConectadas(data) {
  return [['AGENT_NAME', 'DATE', 'RING_TIME', 'RESULT']].concat(data.map((r) => ['agent_name', 'date', 'ring_time', 'result'].map((k) => {
    const v = _v(r || {}, k);
    return v === undefined || v === null ? '' : v;
  })));
}
async function correrNoConectadas(opts, partes, res) {
  const { cargarLlamadasNoConectadas, marcarNoConectadasConsultado } = require('./llamadas-salida');
  // Fase A32: la consulta del mes terminó bien -> el mes queda «consultado» (0 si no dejó filas).
  const marcar = (mes, filas) => marcarNoConectadasConsultado(opts.db, { campana: opts.campana, mes, filas, archivoNombre: 'API Wolkvox (cdr_5)' });
  for (const entrada of _auto().planDe(opts)) {
    const { mes, dias } = entrada;
    const rg = _auto().rangoEscritura(entrada); // Fase N12
    // Fase N12: día por día, el mes queda «consultado» con lo que tiene guardado (no con lo de un solo día).
    const marcarMes = (n) => marcar(mes, entrada.desde ? opts.db.prepare("SELECT COUNT(*) AS n FROM llamadas_no_conectadas WHERE campana = ? AND substr(fecha,1,7) = ?").get(opts.campana, mes).n : n);
    if (_huecoOcupado(opts, mes, partes, res)) continue; // Fase A32: hueco del real (julio de 2026)
    res.consultas++;
    const q = await _pedir(opts, 'cdr_5', dias[0], dias[dias.length - 1]);
    let data = q.data;
    if (!data.length) { marcarMes(0); partes.push(q.sinContestadas ? mes + ': ' + _textoSinContestadas(dias[0]) : _sinNada(opts, mes, 'no conectadas') + ' (mes consultado: 0)'); continue; }
    const prN = quitarCuentasPrueba(data, opts.destino); // Fase A26 (N6: solo MOBILIZE)
    data = prN.data;
    // 15/12/2026 (HTML de Edwin): en ORLANT no cuentan las llamadas con destino «pruebas». El destino solo se mira aquí, no se guarda.
    if (opts.campana === 'ORLANT') {
      const antes = data.length;
      data = data.filter((r) => !/^pruebas?$/i.test(String(_v(r || {}, 'destiny') || '').trim()));
      prN.quitadas += antes - data.length;
    }
    if (!data.length) {
      if (_huecoOcupado(opts, mes, partes, res)) continue;
      // En un hueco (vacío por definición) no hay nada que vaciar: solo se anota el mes, como cdr.
      if (opts.huecoReal) { res.meses.push({ mes, filas: 0, reemplazadas: 0, prueba: prN.quitadas }); partes.push(mes + ': solo filas de la cuenta de prueba' + _textoPrueba(prN) + ', mes consultado: 0 no conectadas'); }
      else _soloPrueba(opts, partes, res, 'llamadas_no_conectadas', mes, prN, rg);
      marcarMes(0); continue;
    }
    let p = LS.llamadasNoConectadasParseFilas(hojaNoConectadas(data));
    data = null; // teléfonos y demás datos crudos no se guardan ni se quedan en memoria
    if (p.error) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': respuesta no esperada (' + String(p.error).slice(0, 120) + '), sin cambios'); return; }
    const fuera = p.filas.filter((f) => String(f[0]).slice(0, 7) !== mes);
    if (fuera.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera.length + ' llamadas fuera del mes, sin cambios'); return; }
    if (entrada.desde) p.filas = p.filas.filter((f) => String(f[0]).slice(0, 10) >= rg.desde && String(f[0]).slice(0, 10) <= rg.hasta); // Fase N12
    if (!p.filas.length) { marcarMes(0); partes.push(mes + ': ninguna no conectada del día, sin cambios'); continue; }
    if (_huecoOcupado(opts, mes, partes, res)) continue; // Fase A32: se vuelve a mirar justo antes de escribir
    const w = cargarLlamadasNoConectadas(opts.db, { campana: opts.campana, archivoNombre: 'API Wolkvox (cdr_5)', cargadoPorNombre: QUIEN, filas: p.filas, desde: rg.desde, hasta: rg.hasta });
    marcarMes(w.insertadas);
    res.meses.push({ mes, filas: w.insertadas, reemplazadas: w.borradas, prueba: prN.quitadas });
    partes.push(mes + ': ' + w.insertadas + ' no conectadas (reemplazó ' + w.borradas + _textoPrueba(prN) + ', con respaldo)');
    p = null;
  }
}

// ── Fase A19: skill_2 → Llamadas únicas: abandonadas ──
// skill_2 = Manager «Skills & Servicios › 2. Detalle de llamadas abandonadas» (mismas columnas del
// Excel: date, ani, skill_name, result, type_interaction, conn_id, customer_id, skill_id,
// abandon_time). Pasa por llamadasAbandonadasParseFilas, el lector de la carga manual: el teléfono
// (ANI) se usa SOLO en memoria para la clave día+teléfono y nunca se guarda; conn_id, customer_id,
// skill_id y abandon_time ni siquiera entran a la hoja.
const LU = require('../public/js/llamadas-unicas-logic.js');
const AB_COLUMNAS = [['date', 'DATE'], ['ani', 'ANI'], ['skill_name', 'SKILL_NAME'], ['result', 'RESULT'], ['type_interaction', 'TYPE_INTERACTION']];
const AB_DESCARTADAS = ['conn_id', 'customer_id', 'skill_id', 'abandon_time'];
function hojaAbandonadas(data) {
  return [AB_COLUMNAS.map((c) => c[1])].concat(data.map((r) => AB_COLUMNAS.map(([k]) => {
    const v = _v(r || {}, k);
    return v === undefined || v === null ? '' : v;
  })));
}
async function correrAbandonadas(opts, partes, res) {
  const { cargarLlamadasAbandonadas } = require('./llamadas-unicas');
  for (const { mes, dias } of _auto().planDe(opts)) {
    res.consultas++;
    let { data } = await _pedir(opts, 'skill_2', dias[0], dias[dias.length - 1]);
    if (!data.length) { partes.push(_sinNada(opts, mes, 'abandonadas')); continue; }
    const llegaron = data.length;
    let p = LU.llamadasAbandonadasParseFilas(hojaAbandonadas(data));
    data = null; // teléfonos y demás datos crudos no se guardan ni se quedan en memoria
    if (p.error) {
      // Ninguna fila válida (p. ej. todas con RESULT distinto de ABANDON): el mes no cambia, sin error.
      if (/^Ninguna llamada abandonada/.test(p.error)) { partes.push(mes + ': ' + llegaron + ' filas, 0 abandonadas válidas (' + (p.avisos || []).length + ' avisos), sin cambios'); continue; }
      res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': respuesta no esperada (' + String(p.error).slice(0, 120) + '), sin cambios'); return;
    }
    const fuera = p.filas.filter((f) => String(f[0]).slice(0, 7) !== mes);
    if (fuera.length) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera.length + ' llamadas fuera del mes, sin cambios'); return; }
    if (_huecoOcupado(opts, mes, partes, res)) continue;
    const w = cargarLlamadasAbandonadas(opts.db, { campana: opts.campana, archivoNombre: 'API Wolkvox (skill_2)', cargadoPorNombre: QUIEN, filas: p.filas, desde: mes + '-01', hasta: ing.ultimoDiaDelMes(mes) });
    res.meses.push({ mes, filas: w.insertadas, reemplazadas: w.borradas, repetidas: p.duplicadosQuitados });
    partes.push(mes + ': ' + llegaron + ' filas → ' + w.insertadas + ' abandonadas únicas (' + p.duplicadosQuitados + ' repetidas día+teléfono, ' + p.avisos.length + ' avisos; reemplazó ' + w.borradas + ', con respaldo)');
    p = null;
  }
}

// ── Fase N3 (autorización escrita del usuario, 24/11/2026): chat_1 → WhatsApp de ENTRADA, solo la réplica de ORLANT ──
// chat_1 = una fila por chat atendido por personas (32 columnas; sondeo del 24/11: 624 chats el 23/11 y 8.180
// del 1 al 23/11 en UNA consulta). Los datos del cliente (WA_DESCARTADAS) se descartan EN MEMORIA y nunca se
// guardan. Se arma, por día y cola (skill_id → nombre con el mapa «Skills de WhatsApp»; 0 = salida, fuera):
//  - trafico_whatsapp: recibidos, contestados (con asesor) y ASA (promedio de first_response_time de los
//    contestados). Abandonados: NULL — ¿Edwin? (chat_1 no trae la columna; NUNCA recibidos − contestados).
//  - whatsapp_tiempos: una fila por chat contestado con su first_response_time (rangos 0–3 / 3–5 / >5 min).
// Reemplaza el mes (respaldo antes, todo o nada: las dos tablas en una transacción).
const WA_DESCARTADAS = ['customer_name', 'customer_email', 'customer_phone', 'comment', 'comments', 'extra_field'];
const WA_SKILL_SALIDA = '0';
// Segundos desde un número, «123.4» o «HH:MM:SS»; null si no se entiende (¿Edwin?: unidad por confirmar con datos).
function _waSegundos(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  const h = s.match(/^(\d{1,3}):(\d{2}):(\d{2})$/);
  return h ? Number(h[1]) * 3600 + Number(h[2]) * 60 + Number(h[3]) : null;
}
// «2026-11-23 08:15:02», «2026-11-23T08:15:02» o «20261123081502» → { fecha, hora } (hora local de Wolkvox).
function _waFechaHora(v) {
  const s = String(v == null ? '' : v).trim();
  const m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})(?:[ T]?(\d{2}):?(\d{2}))?/);
  if (!m) return null;
  const fecha = m[1] + '-' + m[2] + '-' + m[3];
  const d = new Date(fecha + 'T00:00:00Z');
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) return null; // fecha real
  const hora = m[4] !== undefined ? Number(m[4]) : 0;
  return hora <= 23 ? { fecha, hora } : null;
}
const _waConAsesor = (f) => { const a = String(_v(f, 'agent_id') == null ? '' : _v(f, 'agent_id')).trim(); const n = String(_v(f, 'agent_name') == null ? '' : _v(f, 'agent_name')).trim(); return (a !== '' && a !== '0') || n !== ''; };
// Puro (se prueba): data cruda → { trafico, tiempos, salida, sinFecha, sinTiempo }. No guarda nada crudo.
function hojaWhatsapp(data, mapaSkills) {
  const nombre = (id) => (mapaSkills && mapaSkills.get(id)) || ('Skill ' + id);
  const grupos = new Map(); const tiempos = [];
  let salida = 0, sinFecha = 0, sinTiempo = 0;
  for (const fila of data) {
    for (const k of Object.keys(fila)) if (WA_DESCARTADAS.includes(k.toLowerCase())) delete fila[k]; // en memoria
    const skill = String(_v(fila, 'skill_id') == null ? '' : _v(fila, 'skill_id')).trim();
    if (skill === WA_SKILL_SALIDA) { salida++; continue; }
    const fh = _waFechaHora(_v(fila, 'date'));
    if (!fh) { sinFecha++; continue; }
    const cola = nombre(skill || '?');
    const k = fh.fecha + '|' + cola;
    if (!grupos.has(k)) grupos.set(k, { colaWhatsapp: cola, fecha: fh.fecha, recibidos: 0, contestados: 0, asaN: 0, asaD: 0 });
    const g = grupos.get(k);
    g.recibidos++;
    if (!_waConAsesor(fila)) continue;
    g.contestados++;
    const seg = _waSegundos(_v(fila, 'first_response_time'));
    if (seg === null) { sinTiempo++; continue; }
    g.asaN += seg; g.asaD++;
    tiempos.push([cola, fh.fecha, fh.hora, seg]);
  }
  const trafico = [...grupos.values()].sort((a, b) => (a.fecha + a.colaWhatsapp).localeCompare(b.fecha + b.colaWhatsapp)).map((g) => ({
    colaWhatsapp: g.colaWhatsapp, fechaInicio: g.fecha, fechaFin: g.fecha, totalWhatsapp: g.recibidos, contestados: g.contestados,
    abandonados: null, // ¿Edwin?: chat_1 no trae el abandono
    serviceLevel10secPct: null, serviceLevel20secPct: null, serviceLevel30secPct: null, serviceLevel5minPct: null,
    asaSegundos: g.asaD ? Math.round((g.asaN / g.asaD) * 10) / 10 : null, ataSegundos: null, ahtSegundos: null,
  }));
  return { trafico, tiempos, salida, sinFecha, sinTiempo };
}
// 21/12/2026 (OK del usuario): Aurora, un día en que chat_1 no trae chats de entrada (domingo sin asesores) pero skill_1 sí
// vio WhatsApp: esas filas día-cola (recibidos, contestados, abandonadas y ATA, de skill_1) entran al Tráfico, como ya
// hacía AU17 cuando chat_1 traía algo. Devuelve cuántas escribió.
function _traficoSoloSkill1(opts, dest, mes, rango, archivo, partes, res) {
  if (!dest.filtros || !dest.filtros.waSkills || opts.backfill || opts.huecoReal) return 0;
  const filas = [];
  require('./wolkvox-wa-skill1').completarTrafico(opts.db, opts.campana, mes, filas, rango);
  if (!filas.length) return 0;
  require('./trafico-whatsapp').cargarTraficoWhatsapp(opts.db, { campana: opts.campana, archivoNombre: archivo, cargadoPorNombre: QUIEN, filas });
  res.meses.push({ mes, filas: filas.length, tiempos: 0 });
  partes.push(mes + ': sin chats de entrada en chat_1; ' + filas.length + ' filas día-cola de skill_1 (' + filas.reduce((a, t) => a + t.totalWhatsapp, 0) + ' recibidos), con respaldo');
  return filas.length;
}
async function correrWhatsapp(opts, partes, res) {
  const { cargarTraficoWhatsapp } = require('./trafico-whatsapp');
  const { cargarWhatsappTiempos } = require('./whatsapp-tiempos');
  const { listarSkillsWhatsapp } = require('./skills-whatsapp');
  const base = require('./clientes-registro').replicaDe(opts.db, opts.campana) || opts.campana; // el mapa es del cliente original
  const mapa = new Map(listarSkillsWhatsapp(opts.db, base).map((s) => [String(s.codigo), s.nombre]));
  const dest = D.destino(opts.destino);
  // Fase AU2: en Aurora el nombre de cada skill_id sale también de las respuestas de skill_1 (Flujo) de la operación.
  if (dest.filtros) for (const [id, n] of require('./wolkvox-agentes').mapaSkills(opts.db, dest.operacion)) if (!mapa.has(id)) mapa.set(id, n);
  const ARCHIVO = 'API Wolkvox (chat_1)';
  // HLM real (09/12/2026): sin colas de WhatsApp de la sede (pendiente de Edwin) no se consulta nada.
  if (dest.sedeHlm && !require('./wolkvox-hlm').hayColasWhatsapp(dest)) { partes.push(require('./wolkvox-hlm').TEXTO_SIN_COLAS_WA); return; }
  for (const entrada of _auto().planDe(opts)) {
    const { mes, dias } = entrada;
    const rg = _auto().rangoEscritura(entrada); // Fase N12
    res.consultas++;
    let { data } = await _pedir(opts, 'chat_1', dias[0], dias[dias.length - 1]);
    if (!data.length && _traficoSoloSkill1(opts, dest, mes, entrada.desde ? rg : null, ARCHIVO, partes, res)) continue;
    if (!data.length) { partes.push(mes + ': Wolkvox no trajo chats, sin cambios'); continue; }
    const nuevaWa = CN.anotar(opts.db, dest, 'chat_1', () => CN.filasChat(data, dias, mapa), dias); // 29/12/2026: colas que ningún tablero muestra
    if (nuevaWa) (res.colas = res.colas || []).push(nuevaWa);
    // Pedido de Edwin (04/12/2026): «Gestión líneas internas» › CDR WhatsApp de la Aurora real con esta MISMA descarga de
    // chat_1 (sin consultas nuevas), antes de dejar solo las 3 colas y los agentes de Inconexión: solo las líneas internas.
    if (opts.lineasInternas && dest.lineasInternas) partes.push(require('./wolkvox-lineas-internas').desdeDescarga(opts.db, dest, 'whatsapp', { mes, dias, data, quien: QUIEN }));
    if (dest.modulosPermitidos && dest.modulosPermitidos.includes('ocupacion_whatsapp') && !opts.backfill) partes.push(guardarOcupacionWhatsapp(opts, data, mes, rg).texto); // ORLANT real: con esta MISMA descarga
    if (dest.sedeHlm) { // HLM real (09/12/2026): solo los chats de las colas de WhatsApp de la sede (por skill_id)
      const H = require('./wolkvox-hlm');
      const cod = H.codigos(dest, 'whatsapp');
      const k = data.length;
      data = data.filter((r) => { const id = _v(r || {}, 'skill_id'); return id != null && cod.includes(String(id).trim()); });
      partes.push(mes + ': ' + data.length + ' chats de las colas de la sede (' + (k - data.length) + ' de otras colas fuera)');
      if (!data.length) { partes.push(mes + ': sin chats de la sede, sin cambios'); continue; }
    }
    if (dest.chatSoloTipificacion) { // Fase N15: ORLANT real, chat_1 = solo la Tipificación de WhatsApp (todos los agentes)
      const r = tipificacionChatsOrlant(opts, data, mapa, mes, rg, ARCHIVO, dest);
      data = null;
      if (r.error) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': tipificación de WhatsApp no esperada (' + String(r.error).slice(0, 120) + '), sin cambios'); return; }
      res.meses.push({ mes, filas: r.insertadas });
      partes.push(mes + ': Tipificación de WhatsApp: ' + r.llegaron + ' chats → ' + r.insertadas + ' filas' + (r.fuera ? ' (' + r.fuera + ' de otro día o mes fuera)' : '') + (r.texto || '') + ' (reemplazó ' + r.borradas + ', con respaldo)');
      continue;
    }
    const llegaron = data.length;
    let tipAu = null;
    if (dest.filtros) { // Fase AU2: solo los 3 skills de WhatsApp; la Tipificación además solo con los agentes elegidos
      const f = filtrarChatsAurora(opts.db, dest, data, mapa);
      if (f.aviso) { partes.push(mes + ': ' + f.aviso + ', sin cambios'); continue; }
      data = f.data;
      tipAu = f.tipificacion;
    }
    // 28/12/2026 (chats-cierre.js): Aurora real, la Tipificación también lleva a su día los chats que se abrieron antes y se cerraron en
    // los días pedidos, haya o no Tráfico que escribir (un festivo en que solo se cerró lo del día anterior).
    const conCierre = tipAu && sumaCierres(opts, dest) ? chatsConCierre(tipAu.hoja) : null;
    if (conCierre && conCierre.error) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': tipificación de WhatsApp no esperada (' + String(conCierre.error).slice(0, 120) + '), sin cambios'); return; }
    const cierranAqui = !!conCierre && data.some((r) => { const c = _waFechaHora(_v(r || {}, 'date_close')); return !!c && c.fecha >= rg.desde && c.fecha <= rg.hasta; });
    const cargarConCierre = () => C.cargarChats(opts.db, { campana: opts.campana, archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas: conCierre.filas, desde: rg.desde, hasta: rg.hasta, desdeMes: dest.desdeMes });
    const soloTipificacion = () => {
      if (!conCierre || !conCierre.filas.length) return;
      const w = cargarConCierre();
      if (w.insertadas + w.totalSumadas) partes.push(mes + ': Tipificación de WhatsApp: ' + w.insertadas + ' chats' + C.texto(w) + '; con respaldo');
    };
    let h = hojaWhatsapp(data, mapa);
    data = null; // datos del cliente y demás datos crudos no se guardan ni se quedan en memoria
    // Fase AU16: en la réplica de Aurora los tiempos del Nivel de servicio salen de skill_10 (módulo whatsapp_nivel), no de chat_1.
    if (dest.tiemposDesdeSkill10) h.tiempos = [];
    // Fase AU3 (26/11, OK del usuario): Wolkvox puede traer chats que empezaron en otro mes (octubre de Aurora trajo 3
    // grupos día-cola de otro mes, p. ej. abiertos el 30/09 y cerrados en octubre). Esos chats se descartan y se dicen;
    // el mes solo se rechaza si NINGÚN chat cae en el mes pedido (28/12/2026: ni se cerró en los días pedidos).
    const enMes = h.trafico.filter((t) => t.fechaInicio.slice(0, 7) === mes);
    const fuera = h.trafico.length - enMes.length;
    const chatsFuera = h.trafico.filter((t) => t.fechaInicio.slice(0, 7) !== mes).reduce((a, t) => a + t.totalWhatsapp, 0);
    if (fuera && !enMes.length && !cierranAqui) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': ' + fuera + ' grupos de chats fuera del mes y ninguno dentro, sin cambios'); return; }
    if (fuera) { h.trafico = enMes; h.tiempos = h.tiempos.filter((t) => String(t[1]).slice(0, 7) === mes); }
    if (entrada.desde) { // Fase N12: día por día, solo los chats del día
      const dentro = (f) => String(f).slice(0, 10) >= rg.desde && String(f).slice(0, 10) <= rg.hasta;
      h.trafico = h.trafico.filter((t) => dentro(t.fechaInicio)); h.tiempos = h.tiempos.filter((t) => dentro(t[1]));
    }
    if (!h.trafico.length && _traficoSoloSkill1(opts, dest, mes, entrada.desde ? rg : null, ARCHIVO, partes, res)) { soloTipificacion(); continue; }
    if (!h.trafico.length) { partes.push(mes + ': ' + llegaron + ' chats, ninguno de entrada con fecha (' + h.salida + ' de salida, ' + h.sinFecha + ' sin fecha), sin cambios'); soloTipificacion(); continue; }
    if (_huecoOcupado(opts, mes, partes, res)) continue; // Backfill (14/12/2026)
    let wT = { insertadas: 0, borradas: 0 }, wTi = { insertadas: 0, borradas: 0 }, wTip = null;
    const tipFilas = tipAu && !conCierre ? tipificacionChatsMes(tipAu.hoja, mes) : null;
    if (tipFilas && tipFilas.error) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': tipificación de WhatsApp no esperada (' + String(tipFilas.error).slice(0, 120) + '), sin cambios'); return; }
    if (tipFilas) { // 17/12/2026: solo los días pedidos, como ORLANT. Un chat abierto el día anterior (chat_1 lo trae por su cierre)
      const n = tipFilas.filas.length; // hacía que cargarTipificaciones borrara ese día, ya completo, y dejara solo esos chats.
      tipFilas.filas = tipFilas.filas.filter((f) => String(f[1]).slice(0, 10) >= rg.desde && String(f[1]).slice(0, 10) <= rg.hasta);
      tipFilas.otroDia = n - tipFilas.filas.length;
    }
    // Fase AU5: en Aurora, abandonadas y ATA de cada día-cola salen de skill_1 (lo guardó el Flujo), nunca de una resta.
    const completadas = dest.filtros && dest.filtros.waSkills ? require('./wolkvox-wa-skill1').completarTrafico(opts.db, opts.campana, mes, h.trafico, entrada.desde ? rg : null) : null;
    opts.db.transaction(() => {
      wT = cargarTraficoWhatsapp(opts.db, { campana: opts.campana, archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas: h.trafico });
      if (h.tiempos.length) wTi = cargarWhatsappTiempos(opts.db, { campana: opts.campana, archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas: h.tiempos });
      if (conCierre && conCierre.filas.length) wTip = cargarConCierre();
      if (tipFilas && tipFilas.filas.length) {
        wTip = require('./tipificaciones').cargarTipificaciones(opts.db, { campana: opts.campana, canal: 'WHATSAPP', archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas: tipFilas.filas, desde: rg.desde, hasta: rg.hasta });
      }
    })();
    const recibidos = h.trafico.reduce((a, t) => a + t.totalWhatsapp, 0), contestados = h.trafico.reduce((a, t) => a + t.contestados, 0);
    res.meses.push({ mes, filas: h.trafico.length, tiempos: h.tiempos.length });
    if (completadas !== null) partes.push(mes + ': abandonadas y ATA de skill_1 en ' + completadas + ' de ' + h.trafico.length + ' filas día-cola' + (completadas ? '' : ' (corre el Flujo del mes para traerlas)'));
    partes.push(mes + ': ' + llegaron + ' chats → ' + recibidos + ' de entrada (' + contestados + ' con asesor) en ' + h.trafico.length + ' filas día-cola, ' + h.tiempos.length + ' tiempos de primera respuesta; ' + h.salida + ' de salida y ' + h.sinFecha + ' sin fecha fuera, ' + h.sinTiempo + ' sin tiempo' + (chatsFuera ? ', ' + chatsFuera + ' chats de otro mes fuera' : '') + (completadas ? '' : '; abandono sin dato (¿Edwin?)') +
      (tipAu ? '; ' + tipAu.otrasSkills + ' de otras skills fuera; tipificación: ' + (tipAu.sinAgentes ? tipAu.vistos + ' agentes vistos y ninguno elegido, sin escribir' : (wTip ? wTip.insertadas : 0) + ' chats de ' + tipAu.agentesElegidos + ' agentes (' + tipAu.otrosAgentes + ' de otros agentes fuera' + (tipFilas && tipFilas.fuera ? ', ' + tipFilas.fuera + ' de otro mes' : '') + (tipFilas && tipFilas.otroDia ? ', ' + tipFilas.otroDia + ' de otro día' : '') + (conCierre && wTip && wTip.fuera ? ', ' + wTip.fuera + ' de otro día' : '') + ')' + (conCierre && wTip ? C.texto(wTip) : '')) : '') + '; con respaldo');
    h = null;
  }
}

// Fase AU2 (mapeo de Edwin, 26/11): chats de la réplica de Aurora. Tráfico y tiempos: solo los 3 skills de WhatsApp,
// SIN filtro de agente. Tipificación de WhatsApp: esos 3 skills y solo los agentes de Inconexión elegidos (los vistos
// quedan anotados). Si no se conoce ningún skill_id de esos 3 (el mapa sale del Flujo, skill_1), no se escribe nada.
const CHAT_TIPIF_COLUMNAS = [['agent_name', 'AGENT_NAME'], ['date', 'DATE'], ['date_close', 'DATE_CLOSE'], ['description_cod_act', 'DESCRIPTION_COD_ACT'], ['skill_name', 'SKILL_NAME'], ['cod_act', 'COD_ACT'], ['skill_id', 'SKILL_ID'], ['channel', 'CHANNEL']];
function filtrarChatsAurora(db, dest, data, mapa) {
  const AG = require('./wolkvox-agentes');
  const f = dest.filtros;
  const ids = new Set([...mapa].filter(([, n]) => AG.enLista(f.waSkills, n)).map(([id]) => id));
  if (!ids.size) return { aviso: 'no se conoce el skill_id de ' + f.waSkills.join(', ') + ' (enciende «flujo» para que skill_1 los traiga, o llena «Skills de WhatsApp»)' };
  const enSkill = data.filter((r) => ids.has(String(_v(r || {}, 'skill_id') == null ? '' : _v(r || {}, 'skill_id')).trim()));
  const otrasSkills = data.length - enSkill.length;
  const conAgente = enSkill.filter((r) => !_vacio(_v(r || {}, 'agent_name')));
  const vistos = AG.registrarVistos(db, dest.campana, conAgente.map((r) => _v(r, 'agent_name')));
  const elegidos = AG.incluidos(db, dest.campana);
  // Fase AU17 (Edwin, 02/12/2026): la Tipificación también lleva los chats de SALIDA (código de skill 0) de los agentes de
  // Inconexión, para que el WhatsApp de salida aparezca (antes se descartaban como «otras skills»). El Tráfico no cambia.
  const salidaConAgente = data.filter((r) => String(_v(r || {}, 'skill_id') == null ? '' : _v(r || {}, 'skill_id')).trim() === '0' && !_vacio(_v(r || {}, 'agent_name')));
  // Revisión del 04/12/2026: «de otros agentes fuera» se cuenta sobre estos mismos chats (entrada + salida). Antes se
  // restaba solo de los de entrada y el Historial decía «-188». Solo cambia el texto: la hoja es la misma.
  const candidatos = conAgente.concat(salidaConAgente);
  const deInconexion = elegidos.size ? candidatos.filter((r) => elegidos.has(AG.norm(_v(r, 'agent_name')))) : [];
  // La hoja de Tipificación lleva SOLO estas columnas (ni cliente, ni teléfono, ni comentarios).
  const hoja = [CHAT_TIPIF_COLUMNAS.map((c) => c[1])].concat(deInconexion.map((r) => CHAT_TIPIF_COLUMNAS.map(([api]) => {
    if (api === 'skill_name') { const id = String(_v(r, 'skill_id')).trim(); return mapa.get(id) || (id === '0' ? 'WHATSAPP DE SALIDA' : ''); }
    const v = _v(r, api);
    return v === undefined || v === null ? '' : v;
  })));
  return {
    data: enSkill,
    tipificacion: { hoja, otrasSkills, vistos, sinAgentes: !elegidos.size, agentesElegidos: elegidos.size, otrosAgentes: candidatos.length - deInconexion.length },
  };
}
// OK del usuario (17/12/2026): recuperar la Tipificación de WhatsApp de la Aurora real con «Ejecutar ahora», 1 consulta de
// chat_1. Escribe SOLO esa pestaña: ni Tráfico de WhatsApp, ni líneas internas, ni Nivel de servicio. No va en la lista de
// SSM ni en el programador: basta con que «whatsapp» esté encendido (`conModulo`).
async function correrTipificacionWhatsapp(opts, partes, res) {
  const dest = D.destino(opts.destino);
  const mapa = require('./wolkvox-agentes').mapaSkills(opts.db, dest.operacion);
  for (const entrada of _auto().planDe(opts)) {
    const { mes, dias } = entrada;
    res.consultas++;
    const { data } = await _pedir(opts, 'chat_1', dias[0], dias[dias.length - 1]);
    if (!data.length) { partes.push(mes + ': Wolkvox no trajo chats, sin cambios'); continue; }
    const f = filtrarChatsAurora(opts.db, dest, data, mapa);
    if (f.aviso) { partes.push(mes + ': ' + f.aviso + ', sin cambios'); continue; }
    const t = chatsConCierre(f.tipificacion.hoja); // 28/12/2026: los que se abrieron antes, a su día (chats-cierre.js)
    if (t.error) { res.estado = 'error'; res.error = 'respuesta_invalida'; partes.push(mes + ': tipificación de WhatsApp no esperada (' + String(t.error).slice(0, 120) + '), sin cambios'); return; }
    const w = C.cargarChats(opts.db, { campana: opts.campana, archivoNombre: 'API Wolkvox (chat_1)', cargadoPorNombre: QUIEN, filas: t.filas, desde: dias[0], hasta: dias[dias.length - 1], desdeMes: dest.desdeMes });
    if (!w.insertadas && !w.totalSumadas) { partes.push(mes + ': ningún chat de los ' + f.tipificacion.agentesElegidos + ' agentes elegidos, sin cambios'); continue; }
    res.meses.push({ mes, filas: w.insertadas });
    partes.push(mes + ': solo Tipificación de WhatsApp, ' + dias[0] + ' a ' + dias[dias.length - 1] + ': ' + data.length + ' chats → ' + w.insertadas + ' de ' + f.tipificacion.agentesElegidos + ' agentes (' + f.tipificacion.otrosAgentes + ' de otros agentes y ' + w.fuera + ' de otros días fuera; reemplazó ' + w.borradas + ', con respaldo)' + C.texto(w));
  }
}
// Fase N15 (Edwin, 01/12/2026): ORLANT real. La Tipificación de WhatsApp sale de chat_1 («1. Chats»), todos los chats y
// todos los agentes (en ORLANT todos son de Inconexión), solo con las columnas de la hoja (ni cliente, ni teléfono, ni
// comentarios). Reemplaza solo los días pedidos (`rg`).
function tipificacionChatsOrlant(opts, data, mapa, mes, rg, archivo, dest) {
  const llegaron = data.length;
  const hoja = [CHAT_TIPIF_COLUMNAS.map((c) => c[1])].concat(data.map((r) => CHAT_TIPIF_COLUMNAS.map(([api]) => {
    if (api === 'skill_name') { const sn = _v(r || {}, 'skill_name'); return !_vacio(sn) ? sn : (mapa.get(String(_v(r || {}, 'skill_id') == null ? '' : _v(r || {}, 'skill_id')).trim()) || ''); }
    const v = _v(r || {}, api);
    return v === undefined || v === null ? '' : v;
  })));
  if (dest && sumaCierres(opts, dest)) { // 28/12/2026: los que se abrieron antes, a su día (chats-cierre.js)
    const c = chatsConCierre(hoja);
    if (c.error) return { error: c.error };
    const w = C.cargarChats(opts.db, { campana: opts.campana, archivoNombre: archivo, cargadoPorNombre: QUIEN, filas: c.filas, desde: rg.desde, hasta: rg.hasta, desdeMes: dest.desdeMes });
    return { llegaron, insertadas: w.insertadas, borradas: w.borradas, fuera: w.fuera, texto: C.texto(w) };
  }
  const t = tipificacionChatsMes(hoja, mes);
  if (t.error) return { error: t.error };
  const filas = t.filas.filter((f) => String(f[1]).slice(0, 10) >= rg.desde && String(f[1]).slice(0, 10) <= rg.hasta);
  const fuera = t.fuera + (t.filas.length - filas.length);
  if (!filas.length) return { llegaron, insertadas: 0, borradas: 0, fuera };
  const w = require('./tipificaciones').cargarTipificaciones(opts.db, { campana: opts.campana, canal: 'WHATSAPP', archivoNombre: archivo, cargadoPorNombre: QUIEN, filas, desde: rg.desde, hasta: rg.hasta });
  return { llegaron, insertadas: w.insertadas, borradas: w.borradas, fuera };
}

// Fase N15 (Edwin, 01/12/2026): Nivel de servicio de WhatsApp de ORLANT (pestaña aparte, por rangos de minutos) desde
// skill_10 («10. Detalle de llamadas contestadas»): cada fila contestada de un skill que diga WHATSAPP (sin
// Confirmaciones) → [cola, fecha, hora, ANSWER_TIME en segundos] en whatsapp_tiempos. Solo esos cuatro datos.
function _segundosRespuesta(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : null;
  const t = String(v).trim();
  const m = /^(\d+):(\d{1,2}):(\d{1,2})$/.exec(t);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
function tiemposNivelWhatsapp(data, esCola) {
  const filas = []; let otras = 0, sinDato = 0;
  for (const r of data) {
    if (!r || typeof r !== 'object') { sinDato++; continue; }
    const cola = String(_v(r, 'skill_name') == null ? '' : _v(r, 'skill_name')).trim();
    if (!cola || !esCola(cola)) { otras++; continue; }
    const fh = _waFechaHora(_v(r, 'date') !== undefined ? _v(r, 'date') : _v(r, 'date_ini'));
    const seg = _segundosRespuesta(_v(r, 'answer_time'));
    if (!fh || seg === null) { sinDato++; continue; }
    filas.push([cola, fh.fecha, fh.hora, seg]);
  }
  return { filas, otras, sinDato };
}
async function correrWhatsappNivel(opts, partes, res) {
  const dest = D.destino(opts.destino);
  // HLM real (09/12/2026): solo las colas de WhatsApp de la sede; sin colas (pendiente de Edwin), no se consulta nada.
  let colaHlm = null;
  if (dest.sedeHlm) {
    const H = require('./wolkvox-hlm');
    if (!H.hayColasWhatsapp(dest)) { partes.push(H.TEXTO_SIN_COLAS_WA); return; }
    const nombres = H.nombresSkills(opts.db, dest, 'whatsapp');
    if (!nombres.size) { partes.push('no se conoce el nombre de las colas de WhatsApp de la sede (enciende «flujo» para que skill_1 lo traiga), no se consultó'); return; }
    colaHlm = (n) => nombres.has(require('./wolkvox-agentes').norm(n));
  }
  if (!dest.colaNivelWa && !colaHlm) { partes.push('sin colas de nivel de servicio para esta campaña'); return; }
  const { cargarWhatsappTiempos } = require('./whatsapp-tiempos');
  for (const entrada of _auto().planDe(opts)) {
    const { mes, dias } = entrada;
    const rg = _auto().rangoEscritura(entrada);
    res.consultas++;
    const q = await _pedir(opts, 'skill_10', dias[0], dias[dias.length - 1]);
    let data = q.data;
    if (!data.length) { partes.push(mes + ': ' + (q.sinContestadas ? _textoSinContestadas(dias[0]) : 'Wolkvox no trajo contestadas, sin cambios')); continue; }
    const t = tiemposNivelWhatsapp(data, colaHlm || dest.colaNivelWa);
    data = null;
    const filas = t.filas.filter((f) => f[1] >= rg.desde && f[1] <= rg.hasta);
    const fuera = t.filas.length - filas.length;
    if (!filas.length) { partes.push(mes + ': ninguna contestada de WhatsApp (' + t.otras + ' de otros skills, ' + t.sinDato + ' sin fecha o ANSWER_TIME), sin cambios'); continue; }
    if (_huecoOcupado(opts, mes, partes, res)) continue; // Backfill (14/12/2026)
    // Fase N16: solo se reemplazan las colas de nivel de servicio (WHATSAPP sin Confirmaciones); las demás, intactas.
    const w = cargarWhatsappTiempos(opts.db, { campana: opts.campana, archivoNombre: 'API Wolkvox (skill_10)', cargadoPorNombre: QUIEN, filas, desde: rg.desde, hasta: rg.hasta, soloSkill: colaHlm || dest.colasPropiasWa || dest.colaNivelWa }); // Fase AU16: Aurora, sus 3 colas; HLM: las de la sede
    res.meses.push({ mes, filas: w.insertadas, reemplazadas: w.borradas });
    partes.push(mes + ': Nivel de servicio de WhatsApp: ' + w.insertadas + ' contestadas (' + t.otras + ' de otros skills fuera' + (fuera ? ', ' + fuera + ' de otro día' : '') + (t.sinDato ? ', ' + t.sinDato + ' sin dato' : '') + '; reemplazó ' + w.borradas + ', con respaldo)');
  }
}

// ── Ocupación de WhatsApp del ORLANT real (decisión del usuario, 07/12/2026): cuándo tuvo cada asesor un chat abierto ──
// Corre sola dentro del módulo «whatsapp» (la descarga de chat_1 de cada día), sin consultas nuevas. Un problema aquí no
// daña la Tipificación: solo se anota en el Historial.
function guardarOcupacionWhatsapp(opts, data, mes, rg) {
  const OC = require('./ocupacion');
  const c = OC.chatsAbiertos(data, rg);
  if (c.error || !c.filas.length) {
    // Llegaron chats y ninguno sirvió: se anota solo la FORMA de los dos campos (9 = cifra, a = letra), nunca su valor.
    const forma = (k) => { const v = _v(data.find((r) => r && !_vacio(_v(r, k))) || {}, k); return k + ' ' + (v === undefined ? 'vacío' : '«' + String(v).replace(/\d/g, '9').replace(/\p{L}/gu, 'a').slice(0, 20) + '»'); };
    const motivo = c.error || 'ningún chat con asesor y tiempo' + (data.length ? ': ' + data.length + ' chats, ' + forma('date_close') + ', ' + forma('time_on_agent') : '');
    return { insertadas: 0, error: c.error || data.length ? 'respuesta_invalida' : null, texto: mes + ': ocupación de WhatsApp sin cambios (' + motivo + ')' };
  }
  let w;
  try {
    w = OC.cargarChats(opts.db, { campana: opts.campana, desde: rg.desde, hasta: rg.hasta, filas: c.filas, archivoNombre: 'API Wolkvox (chat_1)' });
  } catch (e) {
    console.error('[wolkvox-modulos] ocupación de WhatsApp sin guardar:', e && e.code ? e.code : 'error');
    return { insertadas: 0, error: 'no_guardado', texto: mes + ': ocupación de WhatsApp sin cambios (no se pudo guardar en la base)' };
  }
  return { insertadas: w.insertadas, texto: mes + ': ocupación de WhatsApp: ' + w.insertadas + ' chats' + (c.sinDato ? ', ' + c.sinDato + ' sin dato' : '') + (c.fuera ? ', ' + c.fuera + ' de otro día o canal' : '') + ' (reemplazó ' + w.borradas + ', con respaldo)' };
}
// Para el histórico, con «Ejecutar ahora»: chat_1 del mes (1 consulta) SOLO para la ocupación, sin tocar la Tipificación ya
// cargada. No va en la lista de SSM ni en el programador: basta con que «whatsapp» esté encendido (`conModulo`).
async function correrOcupacionWhatsapp(opts, partes, res) {
  for (const entrada of _auto().planDe(opts)) {
    const { mes, dias } = entrada;
    res.consultas++;
    const { data } = await _pedir(opts, 'chat_1', dias[0], dias[dias.length - 1]);
    if (_huecoOcupado(opts, mes, partes, res)) continue; // Backfill (14/12/2026)
    const g = guardarOcupacionWhatsapp(opts, data, mes, _auto().rangoEscritura(entrada));
    partes.push(g.texto);
    if (g.error) { res.estado = 'error'; res.error = g.error; return; }
    res.meses.push({ mes, filas: g.insertadas });
  }
}

// 28/12/2026 (chats-cierre.js): la misma hoja, con el día en que se cerró cada chat. Solo ORLANT y Aurora reales; el backfill de un
// mes vacío sigue escribiendo solo ese mes.
const sumaCierres = (opts, dest) => !!dest.sumarCierres && !opts.backfill;
function chatsConCierre(hoja) {
  if (hoja.length < 2) return { filas: [] };
  const i = hoja[0].indexOf('DATE_CLOSE');
  const conDia = hoja.map((f, n) => (n ? f.map((v, c) => (c === i ? (_waFechaHora(v) || { fecha: '' }).fecha : v)) : f));
  const p = T.tipificacionParseFilas(conDia, null, 'WHATSAPP', { conCierre: true });
  return p.error ? { error: p.error } : { filas: p.filas.map((f) => ({ fila: T.tipificacionFilaComoArray(f), cierre: f._cierre || null })) };
}
// Hoja de chats → filas de Tipificación del mes (las de otro mes quedan fuera y se cuentan).
function tipificacionChatsMes(hoja, mes) {
  if (hoja.length < 2) return { filas: [], fuera: 0 };
  const p = T.tipificacionParseFilas(hoja, null, 'WHATSAPP');
  if (p.error) return { error: p.error };
  const todas = p.filas.map(T.tipificacionFilaComoArray);
  const filas = todas.filter((f) => String(f[1]).slice(0, 7) === mes);
  return { filas, fuera: todas.length - filas.length };
}

// ── Fase OC1 (Edwin, 02/12/2026, autorizado por escrito): agent_1 → ocupación de llamadas por asesor y día ──
// agent_1 no trae la fecha por fila: UNA consulta por día, 5 s entre consultas, al primer error se para (sin reintentos).
// Solo se guarda fecha, asesor, % de ocupación y tiempo logueado (ocupacion.js); la cédula se descarta en memoria.
async function correrOcupacion(opts, partes, res) {
  const OC = require('./ocupacion');
  const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const espera = D.destino(opts.destino).esperaEntreConsultasMs || 5000;
  let consultas = 0;
  for (const entrada of _auto().planDe(opts)) {
    const rg = _auto().rangoEscritura(entrada);
    const dias = entrada.dias.filter((d) => d >= rg.desde && d <= rg.hasta);
    let filasMes = 0, diasConDatos = 0, sinDato = 0, formato = '';
    for (const dia of dias) {
      if (consultas) await dormir(espera);
      consultas++; res.consultas++;
      const { data } = await _pedir(opts, 'agent_1', dia, dia);
      const p = OC.filasDeAgent1(data);
      if (p.error) { res.estado = res.meses.length || diasConDatos ? 'parcial' : 'error'; res.error = 'respuesta_invalida'; partes.push(dia + ': ocupación no esperada (' + p.error + '), se para'); return; }
      sinDato += p.sinDato; formato = p.formato;
      if (!p.filas.length) continue; // un día sin asesores (domingo, festivo) no borra nada
      const w = OC.cargarDia(opts.db, { campana: opts.campana, fecha: dia, filas: p.filas, archivoNombre: 'API Wolkvox (agent_1)' });
      filasMes += w.insertadas; diasConDatos++;
    }
    res.meses.push({ mes: entrada.mes, filas: filasMes });
    partes.push(entrada.mes + ': ocupación de ' + diasConDatos + ' de ' + dias.length + ' días, ' + filasMes + ' filas asesor-día' + (sinDato ? ', ' + sinDato + ' sin dato' : '') + (formato ? ' (formato: ' + formato + ')' : '') + ', con respaldo');
  }
}

// ── IVR del ORLANT real (autorización escrita del usuario, 18/12/2026; definición de Jhojan) ──
// diagram_1 de UN día por consulta (5 s entre consultas, al primer error se para, sin reintentos). Solo se guardan conteos
// por día (wolkvox-ivr.js): total, OK, hungup y, por opción del menú, también cuántas pasaron a un skill. Nada más se lee.
async function correrIvr(opts, partes, res) {
  const IVR = require('./wolkvox-ivr');
  const dest = D.destino(opts.destino);
  if (!dest.ivrDiagram) { res.estado = 'omitida'; partes.push('el IVR solo está autorizado para el ORLANT real'); return; }
  const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const espera = dest.esperaEntreConsultasMs || 5000;
  let consultas = 0;
  for (const entrada of _auto().planDe(opts)) {
    const rg = _auto().rangoEscritura(entrada);
    const dias = entrada.dias.filter((d) => d >= rg.desde && d <= rg.hasta);
    let conDatos = 0, total = 0, ok = 0, colgadas = 0, otros = 0, conSkill = 0;
    for (const dia of dias) {
      if (consultas) await dormir(espera);
      consultas++; res.consultas++;
      let { data } = await _pedir(opts, 'diagram_1', dia, dia);
      const r = IVR.resumirDia(data);
      data = null; // las filas crudas no salen de aquí
      if (r.error) { res.estado = res.meses.length || conDatos ? 'parcial' : 'error'; res.error = 'respuesta_invalida'; partes.push(dia + ': IVR no esperado (' + r.error + '), se para'); return; }
      if (!r.total) continue; // un día sin llamadas al IVR no borra nada
      IVR.guardarDia(opts.db, opts.campana, dia, r, opts.ahora);
      conDatos++; total += r.total; ok += r.ok; colgadas += r.colgadas; otros += r.otros; conSkill = r.conSkill == null || conSkill == null ? null : conSkill + r.conSkill;
    }
    res.meses.push({ mes: entrada.mes, filas: conDatos });
    partes.push(entrada.mes + ': IVR de ' + conDatos + ' de ' + dias.length + ' días, ' + total + ' entradas (OK ' + ok + ', hungup ' + colgadas + ', otro resultado ' + otros + '; pasaron a un skill ' + (conSkill == null ? 'sin dato' : conSkill) + '); solo conteos, con respaldo');
  }
}

const MODULOS = {
  flujo_hora: { api: 'skill_7', descripcion: 'Flujo por hora + AHT y espera', correr: correrFlujoHora },
  cdr: { api: 'cdr_1', descripcion: 'Tipificación, Eficacia, únicas contestadas y conectadas de salida', correr: correrCdr },
  encuesta: { api: 'diagram_4', descripcion: 'Encuesta (HistIVR) sin teléfono ni comentarios', correr: correrEncuesta }, // Fase A11
  no_conectadas: { api: 'cdr_5', descripcion: 'Llamadas de salida no conectadas (sin teléfono)', correr: correrNoConectadas }, // Fase A15
  abandonadas: { api: 'skill_2', descripcion: 'Llamadas únicas: abandonadas (sin teléfono)', correr: correrAbandonadas }, // Fase A19
  whatsapp_nivel: { api: 'skill_10', descripcion: 'Nivel de servicio de WhatsApp por cola (ANSWER_TIME): ORLANT real y réplica de Aurora (AU16)', correr: correrWhatsappNivel }, // Fase N15
  whatsapp: { api: 'chat_1', descripcion: 'WhatsApp de entrada (tráfico por cola y primera respuesta) sin datos del cliente', correr: correrWhatsapp }, // Fase N3: réplica de ORLANT; Fase AU2: + réplica de Aurora (también Tipificación de WhatsApp)
  ocupacion: { api: 'agent_1', descripcion: 'Ocupación de llamadas por asesor y día (sin la cédula): solo ORLANT real', correr: correrOcupacion, consultasPorMes: 31 }, // Fase OC1
  ocupacion_whatsapp: { api: 'chat_1', descripcion: 'Ocupación de WhatsApp (histórico): solo ORLANT real', correr: correrOcupacionWhatsapp, conModulo: 'whatsapp' }, // 07/12/2026
  ivr: { api: 'diagram_1', descripcion: 'IVR por día (entradas, OK, colgadas y opción del menú; solo conteos): solo ORLANT real', correr: correrIvr, consultasPorMes: 31 }, // 18/12/2026
  tipificacion_whatsapp: { api: 'chat_1', descripcion: 'Solo la Tipificación de WhatsApp (recuperar días): solo Aurora real', correr: correrTipificacionWhatsapp, conModulo: 'whatsapp' }, // 17/12/2026
};
function modulosDe(valor) {
  return String(valor == null ? '' : valor).split(',').map((s) => s.trim().toLowerCase()).filter((s) => Object.prototype.hasOwnProperty.call(MODULOS, s) && !MODULOS[s].conModulo);
}

// Una corrida de un módulo (programada o «Ejecutar ahora»). Registro en wolkvox_auto_corridas y
// Historial WOLKVOX_MODULO. Devuelve { estado, consultas, meses, detalle, error? }.
// Revisión B2 (14/12/2026): si se cae con un error que no es de Wolkvox, su fila queda en «error» (no «corriendo»)
// y en el Historial (cerrarCorridaCaida), y el error se sigue lanzando.
async function correrModulo(nombre, opts) {
  const ctx = {};
  try {
    return await _correrModulo(nombre, opts, ctx);
  } catch (e) {
    if (ctx.franja) _auto().cerrarCorridaCaida(opts.db, ctx.franja, e, { campana: ctx.campana, prefijo: nombre + ' (' + MODULOS[nombre].api + ')', etiqueta: opts.etiqueta, logEvent: opts.logEvent, actor: opts.actor, accion: 'WOLKVOX_MODULO' });
    throw e;
  }
}
async function _correrModulo(nombre, opts, ctx) {
  const mod = MODULOS[nombre];
  const { db } = opts;
  const dest = D.destino(opts.destino); // Fase A24: lanza si no es de la lista cerrada
  const CAMPANA = dest.campana;
  const env = opts.env || process.env;
  const ahora = opts.ahora || new Date();
  const A = _auto();
  A.asegurarTablas(db);
  const franja = (opts.franja || 'manual ' + new Date().toISOString()) + ' ' + nombre;
  if (db.prepare('INSERT OR IGNORE INTO wolkvox_auto_corridas (franja, inicio, estado) VALUES (?, ?, ?)').run(franja, new Date().toISOString(), 'corriendo').changes === 0) return { estado: 'ya_corrida', consultas: 0, meses: [] };
  ctx.franja = franja; ctx.campana = CAMPANA; // B2
  const t0 = Date.now();
  const res = { estado: 'ok', consultas: 0, meses: [] };
  const partes = [];
  const terminar = () => {
    if (res.colas) { partes.push(...res.colas); delete res.colas; } // 29/12/2026: colas nuevas sin tablero, al final
    const detalle = (opts.etiqueta ? opts.etiqueta + ' · ' : '') + CAMPANA + ' · ' + nombre + ' (' + mod.api + ') · ' + (partes.join(' · ') || 'nada que pedir') + ' · ' + res.consultas + ' consultas · ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s';
    db.prepare('UPDATE wolkvox_auto_corridas SET fin = ?, estado = ?, consultas = ?, detalle = ? WHERE franja = ?').run(new Date().toISOString(), res.estado, res.consultas, detalle, franja);
    console.log('[wolkvox-modulos] ' + detalle);
    if (typeof opts.logEvent === 'function') { try { opts.logEvent('WOLKVOX_MODULO', null, opts.actor || QUIEN, detalle); } catch (e) { console.error('[wolkvox-modulos] no se pudo escribir en el Historial'); } }
    res.detalle = detalle;
    return res;
  };
  if (!D.campanaLista(db, dest)) { res.estado = 'omitida'; partes.push(dest.interna ? 'la réplica no existe' : 'la campaña no existe o es interna'); return terminar(); }
  // Fase N6: cada destino solo corre sus módulos autorizados (ORLANT: flujo_hora, cdr, no_conectadas).
  if (!D.moduloPermitido(dest, nombre)) { res.estado = 'omitida'; partes.push('módulo no autorizado para esta campaña'); return terminar(); }
  const OPERACION = dest.operacion; // Fase N5: del destino
  const cred = opts.credenciales || wv.credenciales(OPERACION, env);
  if (!cred) { res.estado = 'omitida'; partes.push('falta el token o el servidor de Wolkvox'); return terminar(); }
  const meses = A.planDe({ mes: opts.mes, desde: opts.desde, hasta: opts.hasta, ahora, destino: dest, huecoReal: opts.huecoReal, backfill: opts.backfill, programada: opts.programada });
  if (!meses.length) { res.estado = 'omitida'; partes.push(opts.mes ? 'mes no válido (' + String(opts.mes).slice(0, 7) + ')' : 'nada que pedir'); return terminar(); }
  // Fase AU9: en Aurora, flujo_hora pide un día por consulta (hasta 31 por mes).
  const porMes = nombre === 'cdr' ? consultasCdrPorMes(dest) : nombre === 'flujo_hora' && dest.skill7PorDia ? 31 * (1 + ((dest.skill7ReintentosMs || []).length)) : (mod.consultasPorMes || 1);
  if (wv.usoDelDia(db, OPERACION, ahora) + meses.length * porMes > wv.topeDiario(env)) { res.estado = 'omitida'; partes.push('no alcanza el tope del día'); return terminar(); }
  try {
    await mod.correr({ db, env, ahora, reloj: A.relojDe(opts), mes: opts.mes, desde: opts.desde, hasta: opts.hasta, fetchImpl: opts.fetchImpl, cred, destino: dest, campana: CAMPANA, huecoReal: opts.huecoReal, backfill: opts.backfill, recargaSalida: opts.recargaSalida, dormir: opts.dormir, programada: opts.programada, lineasInternas: opts.lineasInternas, mesSinDatos: opts.mesSinDatos }, partes, res); // B6a: + reloj
  } catch (e) {
    if (!(e instanceof wv.WolkvoxError)) throw e;
    res.estado = res.meses.length ? 'parcial' : 'error';
    res.error = e.codigo;
    partes.push('error ' + e.codigo + (e.causa ? ' (' + e.causa + ')' : '') + (e.httpStatus ? ' ' + e.httpStatus : '') + (e.campos ? ' campos: ' + e.campos.join(',').slice(0, 300) : '') + ', sin cambios, sin reintento');
  }
  return terminar();
}

// Fase AU11 (autorización escrita del usuario, 30/11/2026): diagnóstico del AHT con cdr_1, SOLO de la réplica de Aurora
// (`diagnosticoAhtCdr`). Pide cdr_1 del mes cerrado por tramos (como la Tipificación), con 5 s entre consultas, y
// calcula EN MEMORIA, por día, el promedio de time_seg de las llamadas de ENTRADA contestadas (skill del Flujo, con
// agente y time_seg > 0). No guarda nada: solo devuelve días, cantidad de llamadas y promedios en segundos.
// Fase AU12 (decisión escrita del usuario, 30/11/2026): AHT por día desde cdr_1, sin sumar constantes. Llamadas de
// ENTRADA contestadas: skill del Flujo, con agente, time_seg > 0, del mes. Todas las del día (sin el filtro de agentes
// de Inconexión: el AHT es de la línea). -> { porDia: Map(dia -> { n, s }), fuera }. Solo números, en memoria.
function ahtDesdeCdr(data, mes, skills, porSkill) {
  const AG = require('./wolkvox-agentes');
  const porDia = new Map();
  let fuera = 0;
  for (const r of data) {
    if (!r || typeof r !== 'object') { fuera++; continue; }
    const salida = _SALIDA.includes(String(_v(r, 'type_interaction') || '').trim().toLowerCase());
    const skill = String(_v(r, 'skill_name') == null ? '' : _v(r, 'skill_name'));
    const agente = String(_v(r, 'agent_name') == null ? '' : _v(r, 'agent_name')).trim();
    const seg = Number(_v(r, 'time_seg'));
    const dia = String(_v(r, 'date') || '').slice(0, 10);
    if (salida || !agente || !(seg > 0) || (!porSkill && !AG.enLista(skills, skill)) || !skill.trim() || dia.slice(0, 7) !== mes) { fuera++; continue; }
    const k = porSkill ? dia + '|' + skill : dia; // Fase N12: ORLANT, por día y skill
    const a = porDia.get(k) || { n: 0, s: 0 };
    a.n++; a.s += seg;
    porDia.set(k, a);
  }
  return { porDia, fuera };
}
// Días distintos de un porDia de ahtDesdeCdr. En ORLANT (por skill) la clave es «día|skill»: contar las claves daba
// «3 días» para un día con 3 skills en el Historial (deuda técnica, 05/12/2026).
function diasDeAht(porDia) {
  return new Set([...porDia.keys()].map((k) => String(k).split('|')[0])).size;
}
// Pone el AHT (promedio redondeado) en las filas del Flujo diario de esa campaña cuya skill es del Flujo de Edwin.
// Con respaldo del mes. Un día sin llamadas en el CDR no se toca (nunca se inventa). -> filas actualizadas.
function actualizarAhtDesdeCdr(db, mes, porDia, campana, skills, rango) {
  const CAMPANA = _campanaPermitida(campana);
  const AG = require('./wolkvox-agentes');
  const desde = rango ? rango.desde : mes + '-01', hasta = rango ? rango.hasta : ing.ultimoDiaDelMes(mes); // Fase N12
  const porSkill = skills === null; // Fase N12: claves «día|skill»
  let n = 0;
  db.transaction(() => {
    respaldarAntesDeCambiar(db, 'calidad_nivel_servicio_diario', { campana: CAMPANA, desde, hasta, guardadoPorNombre: QUIEN });
    const up = db.prepare('UPDATE calidad_nivel_servicio_diario SET ahtSegundos = ? WHERE id = ?');
    for (const f of db.prepare('SELECT id, fecha, skillName FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha BETWEEN ? AND ?').all(CAMPANA, desde, hasta)) {
      const a = porDia.get(porSkill ? f.fecha + '|' + f.skillName : f.fecha);
      if (!a || !a.n || (!porSkill && !AG.enLista(skills, f.skillName))) continue;
      n += up.run(Math.round(a.s / a.n), f.id).changes;
    }
  })();
  return n;
}

// Fase N24 (OK del usuario, 07/12/2026): el AHT de las filas que el Flujo acaba de crear SIN AHT, con el CDR que YA está
// guardado (Tipificación de llamadas). Pasó el 01/12: el `cdr` de noviembre corrió antes que el Flujo del 24 al 30, y
// como el AHT solo se escribe en filas que ya existen, esos 6 días quedaron sin AHT aunque su CDR estaba guardado.
// Misma regla que ahtDesdeCdr: llamadas de entrada (la salida no cuenta) con asesor y duración > 0, por día y skill.
// Diferencia: lo guardado no tiene las llamadas sin tipificación (el lector del ORLANT las descarta), así que puede
// salir unos segundos distinto; el próximo `cdr` de esos días lo cambia por el de la API.
// Nunca toca un AHT que ya está (de la API o del archivo), ni un día con 0 contestadas, ni otras skills. Solo destinos
// con `ahtDesdeCdrGuardado` (el ORLANT real). -> { completadas, sinCdr } (filas del Flujo).
function completarAhtDesdeCdrGuardado(db, destino, rango) {
  const dest = D.destino(destino);
  if (!dest.ahtDesdeCdrGuardado || typeof dest.skillFlujo !== 'function' || !rango) return { completadas: 0, sinCdr: 0 };
  const CAMPANA = _campanaPermitida(dest.campana);
  const clave = (dia, skill) => dia + '|' + String(skill == null ? '' : skill).trim();
  const pendientes = new Map(); // «día|skill» (sin espacios de más) -> «día|skillName» tal cual está en el Flujo
  for (const f of db.prepare('SELECT fecha, skillName FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha >= ? AND fecha <= ? AND ahtSegundos IS NULL AND contestadas > 0').all(CAMPANA, rango.desde, rango.hasta)) {
    if (dest.skillFlujo(f.skillName)) pendientes.set(clave(f.fecha, f.skillName), f.fecha + '|' + f.skillName);
  }
  if (!pendientes.size) return { completadas: 0, sinCdr: 0 };
  const porDia = new Map();
  const filas = db.prepare(`SELECT fecha, skill, COUNT(*) AS n, SUM(duracionSeg) AS s FROM tipificaciones
    WHERE campana = ? AND canal = 'LLAMADAS' AND fecha >= ? AND fecha <= ? AND duracionSeg > 0 AND TRIM(agente) <> ''
      AND COALESCE(tipoInteraccion, '') <> 'outbound_ma'
    GROUP BY fecha, skill`).all(CAMPANA, rango.desde, rango.hasta);
  for (const r of filas) {
    const k = pendientes.get(clave(r.fecha, r.skill));
    if (!k || !(r.n > 0)) continue;
    const a = porDia.get(k) || { n: 0, s: 0 };
    a.n += r.n; a.s += r.s;
    porDia.set(k, a);
  }
  const completadas = porDia.size ? actualizarAhtDesdeCdr(db, rango.desde.slice(0, 7), porDia, CAMPANA, null, rango) : 0;
  return { completadas, sinCdr: pendientes.size - completadas };
}

async function diagnosticoAhtCdr(opts) {
  const db = opts.db;
  const dest = D.destino(opts.destino);
  if (!dest.diagnosticoAhtCdr) throw new wv.WolkvoxError('reporte', 'El diagnóstico del AHT solo es para la réplica de Aurora');
  const plan = _auto().planMes(opts.mes, opts.ahora);
  if (!plan) throw new wv.WolkvoxError('rango', 'mes debe ser AAAA-MM, un mes ya cerrado de los últimos ' + _auto().MESES_ATRAS_MAX);
  const { mes, dias } = plan[0];
  const env = opts.env || process.env;
  const tramos = tramosCdr(dias, dest.cdrDiasPorConsulta);
  if (wv.usoDelDia(db, dest.operacion, opts.ahora) + tramos.length > wv.topeDiario(env)) throw new wv.WolkvoxError('tope', 'No alcanza el tope de consultas de hoy');
  const cred = opts.credenciales || wv.credenciales(dest.operacion, env);
  if (!cred) throw new wv.WolkvoxError('sin_configurar', 'Falta el token o el servidor de Wolkvox de esta operación');
  const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  const skills = (dest.filtros && dest.filtros.flujoSkills) || [];
  const acc = new Map();
  let consultas = 0, filas = 0, fuera = 0;
  const o = { db, env, ahora: opts.ahora, fetchImpl: opts.fetchImpl, cred, destino: dest.clave };
  for (const t of tramos) {
    if (consultas) await dormir(5000);
    consultas++;
    let data;
    try { data = (await _pedir(o, 'cdr_1', t[0], t[t.length - 1])).data; }
    catch (e) { if (tramoCdrSinLlamadas(db, dest, mes, t, e)) continue; e.consultas = consultas; throw e; }
    filas += data.length;
    const x = ahtDesdeCdr(data, mes, skills);
    fuera += x.fuera;
    for (const [dia, a] of x.porDia) { const b = acc.get(dia) || { n: 0, s: 0 }; b.n += a.n; b.s += a.s; acc.set(dia, b); }
  }
  const porDia = [...acc.keys()].sort().map((d) => ({ dia: d, llamadas: acc.get(d).n, promedioSeg: Math.round(acc.get(d).s / acc.get(d).n) }));
  const tot = porDia.reduce((x, d) => ({ n: x.n + d.llamadas, s: x.s + acc.get(d.dia).s }), { n: 0, s: 0 });
  return { mes, consultas, filas, fuera, porDia, llamadas: tot.n, promedioMesSeg: tot.n ? Math.round(tot.s / tot.n) : null };
}

module.exports = {
  tiemposNivelWhatsapp, tipificacionChatsOrlant, // Fase N15
  segmentosSin, saltarDiaCdr, // Fase N20
  diagnosticoAhtCdr, // Fase AU11
  ahtDesdeCdr, actualizarAhtDesdeCdr, // Fase AU12
  completarAhtDesdeCdrGuardado, // Fase N24
  diasDeAht, // deuda técnica 05/12/2026
  tramosCdr, consultasCdrPorMes, // Fase AU3
  tramoCdrSinLlamadas, // Fase AU6
  hojaWhatsapp, WA_DESCARTADAS, // Fase N3
  // Fase A26: cuentas de prueba (las listas solo se cambian en pruebas)
  esCuentaPrueba, quitarCuentasPrueba, vaciarMes, PRUEBA_HUELLAS, PRUEBA_IDS,
  _configurarPruebaParaPruebas: (huellas, ids) => { _pruebaHuellas = huellas || PRUEBA_HUELLAS; _pruebaIds = ids || PRUEBA_IDS; },
  _huellaParaPruebas: _huella,
  conteoCdr, MODULOS, modulosDe, correrModulo, perfilCdr, PERFILES_CDR, hojaFlujoHora, ahtEsperaDiarios, reemplazarMesFlujoHora, actualizarAhtEspera, hojaCdr, CDR_COLUMNAS, CDR_DESCARTADAS, opcionesCdrMobilize, hojaEncuesta, ENCUESTA_DESCARTADAS, hojaNoConectadas, NC_DESCARTADAS, hojaAbandonadas, AB_DESCARTADAS };
