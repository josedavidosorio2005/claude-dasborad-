// orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026): el tablero de Edwin
// (Plataforma_Llamadas_Orlant.html, fuera del repo) dentro de la plataforma, con nuestro diseño y
// SOLO con datos reales que ya tenemos (la API de las 7:00 y lo cargado a mano). Nada nuevo se
// consulta a Wolkvox desde aquí: todo es lectura de tablas que ya existen.
//
// Fase 1 (llamadas de entrada):
//   - call: Flujo diario (calidad_nivel_servicio_diario), SOLO los 3 skills de entrada de ORLANT
//     (tablero-campanas.js: 3P, General y Régimen especiales), como Tráfico de llamadas (Fase E7).
//   - mot:  CDR de llamadas (tipificaciones, canal LLAMADAS) de esos 3 skills, agrupado por skill, día y
//     tipificación. La entrada es TODO lo que no es salida: `inbound` + «otro» (internalcall), nunca
//     solo `inbound` (docs/plan-orlant-entrantes.md § 2.2).
//   - ocu:  ocupación por asesor y día (agent_1, wolkvox_ocupacion), con el ACW y las llamadas desde el
//     10/12/2026 (antes no se guardaban: sin dato, nunca 0).
//   - agd:  agendas (base de citas cargada a mano), por día, línea y asesor (para «Número de asesores»).
//
// Fase 2 (WhatsApp de entrada):
//   - wpp:  Tráfico de WhatsApp por cola y día (trafico_whatsapp; la API trae una fila por cola y día). Una fila
//     con un periodo de varios días (carga manual por rango) no se puede repartir por día: no entra, y sus meses
//     van en `wppSoloMes` para decirlo en pantalla.
//   - wans: tiempo hasta contestar (whatsapp_tiempos, ANSWER_TIME de skill_10) por cola y día: 0–3 min, 3–5 min y
//     más de 5 min.
//   - motw: CDR de WhatsApp (tipificaciones, canal WHATSAPP) de las colas de entrada (las que dicen WHATSAPP, sin
//     Confirmaciones ni la salida), por cola, día y tipificación. agw: de ese CDR, las agendas por cola, día y asesor.
//   - tmw:  TMO de WhatsApp por cola y día: el tiempo de cada chat con el asesor (TIME_ON_AGENT de chat_1, el tramo
//     que ya guarda la ocupación de WhatsApp) con la cola de su tipificación (mismo asesor y misma hora: ver chatsConCola;
//     las dos tablas salen de la misma descarga diaria de chat_1). Sin consultas nuevas.
//   - Una misma cola llega con dos nombres («WHATSAPP ORLANT 3P» en el Tráfico y «WHATSAPP 3P» en el CDR): nombreDeCola los
//     iguala. El ASA que no llegó se calcula con el tiempo hasta contestar de cada chat (revisión final, 10/12/2026).
//   - ocw:  ocupación de WhatsApp por asesor y día (la de la plataforma, decisión del usuario del 07/12/2026).
//   - «Chats abiertos al mismo tiempo» se calcula aparte (simultaneos), con las colas que elija el usuario.
//
// Fase 3 (Agendas, Inasistencia y Citas asistidas):
//   - agx:  agendas por año, línea y sede / especialidad / entidad (la entidad ya viene agrupada por privacidad desde la
//     carga: «PARTICULAR / OTRA» si tiene menos de 5 citas). Por día y asesor ya están en `agd`.
//   - Asesor, línea y sede: los mismos que la pestaña Agendas del tablero (AGENDAS_FUENTE de agendas.js, revisión del
//     10/12/2026). En la base cruda el asesor sale del usuario (Administrativo › Usuarios) y la línea del código de
//     entidad (Administrativo › Entidades; sin código en la lista, 3P); en el formato anterior, los del archivo (con alias).
//   - ina:  inasistencia por mes de la cita (la base se carga agregada por mes, sede, especialidad y entidad, sin línea):
//     atendidas (T), inasistencia (I), pendiente (P) y canceladas (C). Como el HTML: programadas = T + I + P.
//
// Fase 4 (Calidad): los monitoreos de Calidad de ORLANT que ya se califican en la plataforma (tabla monitoreos) y sus
// plantillas, aparte (calidad), para no hacer más pesada la carga del tablero. Mismas reglas que la pestaña Calidad del
// tablero (GET /monitoreos): el rol CALIDAD ve solo lo que calificó (Fase 334) y el teléfono nunca sale.
//
// Privacidad: la cuenta de cliente (CLIENTES_DASH) ve el nombre real de los asesores en todas las secciones (cambio
// del usuario, 10/12/2026; antes «Asesor N»). El ORLANT de siempre no cambia. En Calidad, el cliente sigue sin
// evaluador, observaciones, motivo escrito por el equipo ni nada de `extras` que no sea el tipo de llamada (ni el ID de
// agente ni la cédula), y nadie recibe el teléfono. SISTEMAS (24/12/2026), lo de un rol interno sin los textos libres.
// Desde el 24/12/2026, las campañas que copian su tablero de siempre (`comoSiempre`, hoy en piloto) siguen en Calidad las reglas de ese
// tablero: Clínica Aurora y Hospital La María le ocultan al cliente los nombres («Asesor 1, 2…»), y el rol CALIDAD ve toda su campaña.
'use strict';

const { CAMPANA_ORLANT } = require('./wolkvox-destinos');
const { ficha } = require('./tablero-campanas'); // qué skills y colas cuentan en cada campaña (21/12/2026)
const { traficoAbandonadasDe } = require('../public/js/trafico-logic.js');
const OC = require('./ocupacion');
const priv = require('./privacidad-cliente');
const clientesRegistro = require('./clientes-registro');
const { claveNombre } = require('./enlace-asesor');
const calidadSedes = require('./calidad-sedes'); // 23/12/2026: los monitoreos de una sede de Hospital La María están en el padre
const { aplicarAliasAFilas } = require('./alias-asesores');
const { opcionesConCache, opcionGuardada } = require('./cache-opciones');
const { eficaciaPorDia } = require('./eficacia');
const { encuestasFcrPorDia } = require('./encuestas');

// «Servicio Inbound» (pedido del usuario, 18/12/2026; docs/plan-orlant-servicio-inbound.md): el recontacto en 24 h ya se
// calcula (wolkvox-recontacto.js, solo conteos por día), pero sale en el tablero SOLO con esta bandera encendida, cuando
// Jhojan defina el indicador. Apagada, `datos` ni siquiera lo trae y la sección dice «Pendiente».
const BANDERAS = { recontacto: false };

const DIA_SEG = 86400;

const _norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const _num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const _dia = (seg) => new Date(seg * 1000).toISOString().slice(0, 10);

// -> función que da el nombre de la cola como sale en el Tráfico (el más reciente); si no está ahí, el que trae.
function nombreDeCola(db, campana) {
  const m = new Map(), { claveCola } = ficha(campana);
  for (const r of db.prepare('SELECT colaWhatsapp AS s, MAX(fechaInicio) AS f FROM trafico_whatsapp WHERE campana = ? GROUP BY colaWhatsapp ORDER BY f').all(campana)) m.set(claveCola(r.s), r.s);
  return (s) => m.get(claveCola(s)) || s;
}

// Clínica Aurora (`comoSiempre`): un día sin la columna de abandonadas va sin dato, como en su tablero de siempre; en los demás se calcula.
function flujo(db, campana) {
  const sinCalcular = ficha(campana).comoSiempre === true;
  return db.prepare('SELECT fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos FROM calidad_nivel_servicio_diario WHERE campana = ? ORDER BY fecha, skillName')
    .all(campana)
    .filter((r) => ficha(campana).skillEntrada(r.skillName))
    .map((r) => ({
      s: r.skillName, d: String(r.fecha).slice(0, 10),
      i: Number(r.totalLlamadas) || 0, a: Number(r.contestadas) || 0, b: sinCalcular && r.llamadasAbandonadas == null ? null : traficoAbandonadasDe(r),
      n10: _num(r.serviceLevel10secPct), n20: _num(r.serviceLevel20secPct), n30: _num(r.serviceLevel30secPct),
      asa: _num(r.asaSegundos), ata: _num(r.ataSegundos), aht: _num(r.ahtSegundos),
    }));
}

// CDR de llamadas de entrada: [skill, día, tipificación, llamadas, llamadas con duración, segundos].
// Fuera solo la salida (outbound_ma); `inbound` y «otro» cuentan las dos.
function cdrEntrada(db, campana) {
  const filas = db.prepare(`SELECT skill, substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN 1 ELSE 0 END) AS tn,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN duracionSeg ELSE 0 END) AS ts
    FROM tipificaciones
    WHERE campana = ? AND canal = 'LLAMADAS' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')
    GROUP BY skill, d, t ORDER BY d, skill, t`).all(campana);
  return filas.filter((r) => ficha(campana).skillEntrada(r.skill)).map((r) => [r.skill, r.d, r.t, r.n, r.tn, r.ts]);
}

// ── Tráfico Outbound (15/12/2026, HTML de Edwin del 15/12) ──
// Llamadas de salida del CDR, por día y tipificación: [día, tipificación, manuales, de campaña, segundos]. Son las que
// cdrEntrada deja por fuera (tipoInteraccion 'outbound_ma'): ninguna llamada cuenta en las dos pestañas.
// El lector guarda las de campaña (TYPE_INTERACTION out_pre) también como 'outbound_ma', con el SKILL_ID de su campaña
// (4070…); la marcación manual llega sin skill («-» o 0). Así se separan, como en la Tipificación (Fase 183).
const _CAMPANIA_SQL = "TRIM(COALESCE(skillId, '')) NOT IN ('', '-', '0')";
function salidaLlamadas(db, campana) {
  return db.prepare(`SELECT substr(fecha,1,10) AS d, tipificacion AS t,
      SUM(CASE WHEN ${_CAMPANIA_SQL} THEN 0 ELSE 1 END) AS m, SUM(CASE WHEN ${_CAMPANIA_SQL} THEN 1 ELSE 0 END) AS c,
      SUM(CASE WHEN duracionSeg > 0 THEN duracionSeg ELSE 0 END) AS seg
    FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND tipoInteraccion = 'outbound_ma'
    GROUP BY d, t ORDER BY d, t`).all(campana).map((r) => [r.d, r.t, r.m, r.c, r.seg]);
}
// Chats de salida (sin skill: SKILL_ID 0, la regla de salida de la Tipificación): [día, tipificación, chats].
function salidaWhatsapp(db, campana) {
  const { condSalidaWhatsappSql } = require('./tipificaciones'); // al usarlo: evita un require circular
  return db.prepare(`SELECT substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n FROM tipificaciones
    WHERE campana = ? AND canal = 'WHATSAPP' AND ${condSalidaWhatsappSql(campana)}
    GROUP BY d, t ORDER BY d, t`).all(campana).map((r) => [r.d, r.t, r.n]);
}
// tmo: [día, chats con tiempo, segundos, chats de 24 h o más (no entran)]. sim: «al mismo tiempo», solo chats de salida.
function salida(db, campana, chats) {
  const por = new Map(), deSalida = chats.filter((c) => c.sal);
  for (const c of deSalida) {
    const o = por.get(c.d) || por.set(c.d, [c.d, 0, 0, 0]).get(c.d), dur = c.fin - c.ini;
    if (c.largo) o[3]++;
    else if (dur > 0) { o[1]++; o[2] += dur; }
  }
  return { call: salidaLlamadas(db, campana), wpp: salidaWhatsapp(db, campana), tmo: [...por.values()].sort((x, y) => (x[0] < y[0] ? -1 : 1)), sim: _alMismoTiempo(deSalida) };
}

// No conectadas (15/12/2026): llamadas de salida que no conectaron (cdr_5), con su resultado y sus segundos de timbre.
// a: asesores; r: [día, índice del asesor, resultado o null, llamadas, segundos de timbre, llamadas con timbre guardado];
// t: las canceladas con timbre, por tramo de segundos (NC_TRAMOS): [día, cantidades]. Lo guardado antes del 15/12 no tiene
// resultado ni timbre: queda sin dato (null), nunca en 0.
const NC_TRAMOS = [0, 5, 10, 15, 20, 30, 40, 50, 59]; // hasta 0 s, 5, 10…, 59; el último tramo es 60 s o más
function noConectadas(db, campana) {
  const a = [], idx = new Map(), t = new Map();
  const r = db.prepare(`SELECT substr(fecha,1,10) AS d, agente AS a, resultado AS res, COUNT(*) AS n, SUM(COALESCE(timbreSeg, 0)) AS seg, COUNT(timbreSeg) AS nt
    FROM llamadas_no_conectadas WHERE campana = ? GROUP BY d, a, res ORDER BY d, a, res`).all(campana).map((x) => {
    if (!idx.has(x.a)) { idx.set(x.a, a.length); a.push(x.a); }
    return [x.d, idx.get(x.a), x.res, x.n, x.seg, x.nt];
  });
  for (const x of db.prepare(`SELECT substr(fecha,1,10) AS d, timbreSeg AS s, COUNT(*) AS n FROM llamadas_no_conectadas
    WHERE campana = ? AND resultado = 'CANCEL' AND timbreSeg IS NOT NULL GROUP BY d, s ORDER BY d`).all(campana)) {
    const l = t.get(x.d) || t.set(x.d, new Array(NC_TRAMOS.length + 1).fill(0)).get(x.d), i = NC_TRAMOS.findIndex((h) => x.s <= h);
    l[i === -1 ? NC_TRAMOS.length : i] += x.n;
  }
  return { a, r, t: [...t] };
}

// La fuente traducida (asesor, línea y sede efectivos) con sus parámetros, como la pestaña Agendas del tablero.
function _agendasFuente(db, campana) {
  const AG = require('./agendas');
  const { where, params } = AG.agendasWhereClausulas({ campana }, false, db);
  return { from: AG.AGENDAS_FUENTE, where, params };
}
// ── Agendas e inasistencia (fase 3) ──
// Agendas en UNA pasada (15/12/2026): el asesor, la línea y la sede efectivos se calculan fila por fila (subconsultas de la
// fuente), y antes se leía la fuente 4 veces (una por agrupado). Ahora se lee una vez, agrupada por todo lo que se usa
// (tabla temporal: CTE materializada), y de ahí salen los 4 agrupados de antes, con los mismos conteos y el mismo orden:
//   agd: [día, línea, asesor, agendas]  ·  agx.sede / agx.esp / agx.ent: [mes, línea, sede / especialidad / entidad, agendas]
//   (por mes desde el 21/12/2026, pedido de Edwin: el filtro de mes de Agendas; antes, por año).
// La línea se agrupa por su valor guardado y después se muestra GENERAL o 3P, como antes (prueba orlant-nuevo-cache-15dic).
const _AGD_PARTES = ['agd', 'sede', 'esp', 'ent'];
function agendasTodas(db, campana) {
  const F = _agendasFuente(db, campana);
  const filas = db.prepare(`WITH f AS MATERIALIZED (
      SELECT substr(fechaSolicitud,1,10) AS d, tipoLinea AS l, asesor AS a, sede AS s, especialidad AS e, entidad AS t, COUNT(*) AS n
      FROM ${F.from} WHERE ${F.where} GROUP BY d, l, a, s, e, t)
    SELECT 0 AS k, d AS x, l, a AS v, SUM(n) AS n FROM f GROUP BY d, l, a
    UNION ALL SELECT 1, substr(d,1,7), l, s, SUM(n) FROM f GROUP BY substr(d,1,7), l, s
    UNION ALL SELECT 2, substr(d,1,7), l, e, SUM(n) FROM f GROUP BY substr(d,1,7), l, e
    UNION ALL SELECT 3, substr(d,1,7), l, t, SUM(n) FROM f GROUP BY substr(d,1,7), l, t
    ORDER BY 1, 2, 3, 4`).all(F.params);
  const out = { agd: [], sede: [], esp: [], ent: [] };
  for (const r of filas) out[_AGD_PARTES[r.k]].push([r.x, r.l === 'GENERAL' ? 'GENERAL' : '3P', r.v, r.n]);
  return out;
}
// [mes, valor, T, I, P, C] del mes (valor vacío) o por sede, especialidad o entidad.
const _INA_COL = Object.freeze({ mes: null, sede: 'sede', esp: 'especialidad', ent: 'entidad' });
function inasistenciaPor(db, campana, clave) {
  if (!Object.prototype.hasOwnProperty.call(_INA_COL, clave)) throw new Error('Columna de inasistencia no válida');
  const col = _INA_COL[clave];
  return db.prepare(`SELECT mes, ${col || "''"} AS v, SUM(atendidas) AS t, SUM(inasistencia) AS i, SUM(pendiente) AS p, SUM(cancelada) AS c
    FROM inasistencias WHERE campana = ? GROUP BY mes${col ? ', v' : ''} ORDER BY mes${col ? ', v' : ''}`).all(campana)
    .map((r) => [r.mes, r.v, r.t || 0, r.i || 0, r.p || 0, r.c || 0]);
}

function ocupacion(db, campana) {
  return OC.listar(db, campana).map((f) => ({
    d: f.fecha, n: f.agente, oc: f.ocupacion, lg: f.loginSeg, busy: f.ocupadoSeg, base: f.baseSeg,
    acw: f.acwSeg == null ? null : f.acwSeg, c: f.llamadas == null ? null : f.llamadas,
  }));
}

// ── WhatsApp (fase 2) ──
// Tráfico por cola y día. Las filas de un periodo de varios días no entran (sus meses, en `soloMes`).
// ASA: el de skill_1. Hasta el 10/12/2026, uno de 1.000 s o más llegaba con coma de miles y no se leía (v1.347.3): el día quedaba
// vacío y el promedio salía solo de los días rápidos. Sin ASA, es el promedio del tiempo hasta contestar de los chats de esa cola y
// ese día (whatsapp_tiempos, ANSWER_TIME de skill_10): el mismo dato (comprobado en las 115 filas que traen los dos).
// Clínica Aurora (`comoSiempre`): un día sin ASA va sin dato, como en su tablero de siempre.
function whatsappFlujo(db, campana) {
  const espera = new Map(), { claveCola, comoSiempre } = ficha(campana);
  if (!comoSiempre) for (const t of db.prepare('SELECT skill, substr(fecha,1,10) AS d, AVG(segundos) AS s FROM whatsapp_tiempos WHERE campana = ? GROUP BY skill, d').all(campana)) espera.set(claveCola(t.skill) + '|' + t.d, t.s);
  const filas = db.prepare(`SELECT colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel10secPct,
      serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos
    FROM trafico_whatsapp WHERE campana = ? ORDER BY fechaInicio, colaWhatsapp`).all(campana);
  const dias = [], conDia = new Set(), deRango = new Set();
  for (const r of filas) {
    const ini = String(r.fechaInicio).slice(0, 10), fin = String(r.fechaFin || r.fechaInicio).slice(0, 10);
    if (ini !== fin) { deRango.add(ini.slice(0, 7)); continue; }
    conDia.add(ini.slice(0, 7));
    const asa = _num(r.asaSegundos), esp = espera.get(claveCola(r.colaWhatsapp) + '|' + ini);
    dias.push({
      s: r.colaWhatsapp, d: ini, i: Number(r.totalWhatsapp) || 0, a: Number(r.contestados) || 0, b: _num(r.abandonados),
      n10: _num(r.serviceLevel10secPct), n20: _num(r.serviceLevel20secPct), n30: _num(r.serviceLevel30secPct),
      asa: asa == null && esp != null ? Math.round(esp * 100) / 100 : asa, ata: _num(r.ataSegundos), aht: _num(r.ahtSegundos),
    });
  }
  return { dias, soloMes: [...deRango].filter((m) => !conDia.has(m)).sort() };
}

// Tiempo hasta contestar por cola y día: [cola, día, 0–3 min, 3–5 min, más de 5 min] (como el HTML: ≤ 180 s, ≤ 300 s).
function whatsappRespuesta(db, campana, nombre) {
  return db.prepare(`SELECT skill, fecha AS d,
      SUM(CASE WHEN segundos <= 180 THEN 1 ELSE 0 END) AS a,
      SUM(CASE WHEN segundos > 180 AND segundos <= 300 THEN 1 ELSE 0 END) AS b,
      SUM(CASE WHEN segundos > 300 THEN 1 ELSE 0 END) AS c
    FROM whatsapp_tiempos WHERE campana = ? GROUP BY skill, fecha ORDER BY fecha, skill`).all(campana)
    .map((r) => [nombre(r.skill), String(r.d).slice(0, 10), r.a, r.b, r.c]);
}

// Clínica Aurora (23/12/2026): los cinco rangos de su tablero de siempre (whatsapp-tiempos.js: menos de 3, 5, 8 y 10 minutos, y el resto),
// por cola y día: [cola, día, y las conversaciones de cada rango].
function whatsappRangos(db, campana, nombre) {
  const { RANGOS, CASE_RANGO } = require('./whatsapp-tiempos');
  const por = new Map();
  for (const r of db.prepare(`SELECT skill, substr(fecha,1,10) AS d, ${CASE_RANGO} AS rango, COUNT(*) AS n FROM whatsapp_tiempos WHERE campana = ? GROUP BY skill, d, rango ORDER BY d, skill`).all(campana)) {
    const s = nombre(r.skill), k = s + '|' + r.d, f = por.get(k) || por.set(k, [s, r.d].concat(RANGOS.map(() => 0))).get(k);
    f[2 + RANGOS.findIndex((x) => x.key === r.rango)] += r.n;
  }
  return [...por.values()];
}
// Clínica Aurora: la salida de cada mes, la misma de su pestaña de siempre (salida-cdr.js: el CDR manda; si no, el archivo mensual), sin
// asesores: [mes, llamadas, fuente, chats, fuente].
function salidaPorMes(db, campana) {
  const total = (f, c) => (f[c + '3p'] || 0) + (f[c + 'General'] || 0) + (f[c + 'SinAsignar'] || 0);
  const S = require('./salida-cdr'), partes = S.partesWhatsappSalida(db, campana); // Aurora: lo que suma su WhatsApp de salida; un mes del archivo mensual no lo trae
  return S.salidaCombinadaPorMes(db, campana).map((f) => [f.mes, total(f, 'llamadas'), f.fuenteLlamadas, total(f, 'wpp'), f.fuenteWpp].concat(f.fuenteWpp === 'cdr' && partes[f.mes] || []));
}

const _WA_ENTRADA_SQL = "campana = ? AND canal = 'WHATSAPP' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')";
// CDR de WhatsApp de entrada: [cola, día, tipificación, chats].
function cdrWhatsapp(db, campana, nombre) {
  return db.prepare(`SELECT skill, substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n FROM tipificaciones
    WHERE ${_WA_ENTRADA_SQL} GROUP BY skill, d, t ORDER BY d, skill, t`).all(campana)
    .filter((r) => ficha(campana).colaEntrada(r.skill)).map((r) => [nombre(r.skill), r.d, r.t, r.n]);
}
// Agendas del CDR de WhatsApp por cola, día y asesor: [cola, día, asesor, agendas] (sin asesor «---» ni vacío).
function agendasWhatsapp(db, campana, nombre) {
  const codigos = ficha(campana).agendaCodigos;
  return db.prepare(`SELECT skill, substr(fecha,1,10) AS d, agente AS a, COUNT(*) AS n FROM tipificaciones
    WHERE ${_WA_ENTRADA_SQL} AND UPPER(TRIM(tipificacion)) IN (${codigos.map(() => '?').join(',')})
      AND TRIM(COALESCE(agente, '')) NOT IN ('', '---')
    GROUP BY skill, d, a ORDER BY d, skill, a`).all(campana, ...codigos)
    .filter((r) => ficha(campana).colaEntrada(r.skill)).map((r) => [nombre(r.skill), r.d, r.a, r.n]);
}

// «AAAA-MM-DD» + «HH:MM:SS» -> segundos (hora de Colombia leída como UTC, igual que wolkvox_ocupacion_chats).
function _segDe(d, hora) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')), h = /^(\d{1,2}):(\d{2}):(\d{2})/.exec(String(hora || '').trim());
  return m && h ? Date.UTC(+m[1], +m[2] - 1, +m[3], +h[1], +h[2], +h[3]) / 1000 : null;
}
// Chats de chat_1 con su cola: el tramo con el asesor (wolkvox_ocupacion_chats) + la cola de su tipificación (mismo asesor y
// misma hora, ±1 s; cada tipificación se usa una vez). La hora de la tipificación es la de APERTURA del chat cuando la trajo la
// API (archivo «API Wolkvox…») y la de cierre cuando se cargó a mano (HistChat): la de la API solo se enlaza por la apertura
// (`abre`, guardada desde el 11/12/2026: corrida de las 7:00 del 12/12, la primera con v1.350.0), nunca por el cierre, donde solo coincidía por casualidad (2 de cada 100 chats, y con
// el TMO de otro chat: revisión final, 10/12/2026). Un chat guardado sin `abre` queda sin cola hasta que se vuelva a descargar.
// El chat cuenta en el día en que se ABRIÓ, como su tipificación y como el HTML (15/12/2026; antes, en el del cierre); sin
// `abre`, en el del cierre. `largo`: abierto 24 h o más de la apertura al cierre (Wolkvox corta ahí el tiempo del asesor).
// -> { chats: [{ s, sal (es de salida), d, a, ini, fin, largo }], total, sinCola }. Se guarda el último cálculo mientras no cambien los datos:
// la clave (filas e id máximo de las dos tablas) cambia con cada carga, porque las dos usan AUTOINCREMENT (un id nunca se repite
// al borrar y volver a cargar un día) y nadie las modifica con UPDATE. Los alias sí se editan: entran enteros (son pocos).
let _memoChats = null;
function chatsConCola(db, campana) {
  OC.asegurarTabla(db);
  const marca = (sql) => Object.values(db.prepare(sql).get(campana)).join(':');
  const clave = [campana,
    marca('SELECT COUNT(*) n, MAX(id) m FROM wolkvox_ocupacion_chats WHERE campana = ?'),
    marca("SELECT COUNT(*) n, MAX(id) m FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP'"),
    marca("SELECT group_concat(alias || '>' || canonico, '|') m FROM alias_asesores WHERE campana = ?")].join('|');
  if (_memoChats && _memoChats.db === db && _memoChats.clave === clave) return _memoChats.r;
  const porHora = new Map();
  // Todas las tipificaciones (también la salida), para que un chat de salida no tome la cola de otro; la salida se marca.
  for (const t of db.prepare("SELECT agente, substr(fecha,1,10) AS d, hora, skill, skillId, tipoInteraccion, archivoNombre FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP'").iterate(campana)) {
    const seg = _segDe(t.d, t.hora);
    if (seg == null) continue;
    const k = _norm(t.agente) + '|' + seg, v = { s: t.skill, sal: t.tipoInteraccion === 'outbound_ma' || String(t.skillId == null ? '' : t.skillId).trim() === '0', api: /^API Wolkvox/i.test(t.archivoNombre || '') };
    const l = porHora.get(k);
    if (l) l.push(v); else porHora.set(k, [v]);
  }
  const tomar = (agente, seg, sirve) => {
    for (const s of [seg, seg - 1, seg + 1]) {
      const l = porHora.get(agente + '|' + s), i = l ? l.findIndex(sirve) : -1;
      if (i !== -1) return l.splice(i, 1)[0];
    }
    return null;
  };
  // El nombre del asesor, con el alias con el que se guardó la Tipificación (alias-asesores.js).
  const filas = aplicarAliasAFilas(db, campana, db.prepare('SELECT cierre, agente, ini, fin, abre FROM wolkvox_ocupacion_chats WHERE campana = ? ORDER BY fin, id').all(campana), 'agente').filas;
  const cola = filas.map((c) => (c.abre == null ? null : tomar(_norm(c.agente), c.abre, () => true)));
  filas.forEach((c, i) => { if (!cola[i]) cola[i] = tomar(_norm(c.agente), c.fin, (v) => !v.api); });
  const chats = [];
  filas.forEach((c, i) => { if (cola[i]) chats.push({ s: cola[i].s, sal: cola[i].sal, d: c.abre == null ? c.cierre : _dia(c.abre), a: c.agente, ini: c.ini, fin: c.fin, largo: c.fin - Math.min(c.ini, c.abre == null ? c.ini : c.abre) >= DIA_SEG }); });
  const r = { chats, total: filas.length, sinCola: filas.length - chats.length };
  _memoChats = { db, clave, r };
  return r;
}
// TMO de WhatsApp por cola y día: [cola, día, chats con tiempo, segundos, chats de 24 h o más (no entran)].
function tmoWhatsapp(campana, chats, nombre) {
  const { colaEntrada } = ficha(campana);
  const por = new Map();
  for (const c of chats) {
    if (c.sal || !colaEntrada(c.s)) continue;
    const s = nombre(c.s), k = s + '|' + c.d;
    const o = por.get(k) || por.set(k, [s, c.d, 0, 0, 0]).get(k);
    const dur = c.fin - c.ini;
    if (c.largo) o[4]++;
    else if (dur > 0) { o[2]++; o[3] += dur; }
  }
  return [...por.values()].sort((x, y) => (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : x[0] < y[0] ? -1 : 1));
}
function ocupacionWhatsapp(db, campana) {
  return OC.listarWhatsapp(db, campana).map((f) => ({ d: f.fecha, n: f.agente, wa: f.waSeg, base: f.baseSeg }));
}

// «Chats abiertos al mismo tiempo» (como el HTML): por asesor, mientras tiene al menos un chat de entrada abierto de las
// colas elegidas, cuántos tiene a la vez. Cada tramo se reparte en los días que toca (corte a medianoche); fuera los de
// 24 h o más. -> { filas: [[día, asesor, Σ chats × segundos, segundos con al menos 1, máximo]], chats: [[día, n]] }.
function simultaneos(db, campana, colas) {
  const { claveCola, colaEntrada } = ficha(campana), sel = new Set((colas || []).map(claveCola));
  return _alMismoTiempo(chatsConCola(db, campana).chats.filter((c) => !c.sal && colaEntrada(c.s) && sel.has(claveCola(c.s))));
}
function _alMismoTiempo(lista) {
  const porA = new Map(), nDia = new Map();
  for (const c of lista) {
    const dur = c.fin - c.ini;
    if (!(dur > 0) || c.largo) continue;
    const l = porA.get(c.a);
    if (l) l.push(c); else porA.set(c.a, [c]);
    nDia.set(c.d, (nDia.get(c.d) || 0) + 1);
  }
  const filas = [];
  for (const [a, lista] of porA) {
    const ev = [];
    for (const c of lista) ev.push([c.ini, 1], [c.fin, -1]);
    ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]); // en el mismo segundo, primero el que cierra
    const porDia = new Map();
    const sumar = (t0, t1, n) => {
      while (t0 < t1) {
        const fin = Math.min(t1, (Math.floor(t0 / DIA_SEG) + 1) * DIA_SEG), k = _dia(t0);
        const o = porDia.get(k) || porDia.set(k, { acc: 0, tot: 0, mx: 0 }).get(k);
        o.acc += n * (fin - t0); o.tot += fin - t0; if (n > o.mx) o.mx = n;
        t0 = fin;
      }
    };
    let n = 0, antes = null;
    for (const [t, delta] of ev) { if (antes != null && n > 0 && t > antes) sumar(antes, t, n); n += delta; antes = t; }
    for (const [d, o] of porDia) filas.push([d, a, o.acc, o.tot, o.mx]);
  }
  filas.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : String(x[1]).localeCompare(String(y[1]), 'es')));
  return { filas, chats: [...nDia].sort((x, y) => (x[0] < y[0] ? -1 : 1)) };
}
// Colas de entrada que tienen chats con tiempo, con el nombre del Tráfico (para validar lo que pide la pantalla).
function colasConChats(db, campana) {
  const nombre = nombreDeCola(db, campana);
  return [...new Set(chatsConCola(db, campana).chats.filter((c) => !c.sal && ficha(campana).colaEntrada(c.s)).map((c) => nombre(c.s)))].sort();
}

// ── Calidad (fase 4) ──
const _json = (s, def) => { if (s == null || s === '') return def; try { return JSON.parse(s); } catch (e) { return def; } };
// En ORLANT, como en la Fase 334: el rol CALIDAD ve solo lo que calificó; el supervisor y los demás, el consolidado de la pestaña
// Calidad del tablero; el administrador, todo. En las `comoSiempre` (24/12/2026), como GET /monitoreos hoy (veTodaLaCampana,
// routes/calidad.js, decisión del 18/12/2026): el rol CALIDAD ve todos los de su campaña.
function _calSoloPropios(actor, campana) {
  // auth.js abre la base (db.js): se carga aquí, al usarlo, para que el hilo del precalentado (solo lectura, sin db.js)
  // pueda cargar este archivo (15/12/2026).
  const { isFullAdmin, canEvaluateCampaign } = require('./auth');
  if (!actor || actor.isMasterAdmin || isFullAdmin(actor) || actor.rol !== 'CALIDAD') return false;
  return !(ficha(campana).comoSiempre && canEvaluateCampaign(actor, campana));
}
// ¿Esta persona ve los nombres de los asesores en Calidad? El equipo, siempre. La cuenta del cliente: en ORLANT sí (10/12/2026); en las
// `comoSiempre`, la regla de su pestaña de siempre (_cmpVeAsesores, calidad-panel.js): solo si el registro lo permite, y nunca si la campaña
// los oculta. En una sede también manda el padre, como en GET /monitoreos.
function _calVeAsesores(db, actor, campana) {
  if (!priv.esCuentaCliente(actor)) return true;
  if ([campana, calidadSedes.padreDe(db, campana)].some((c) => !!c && priv.ocultaAsesores(db, actor, c))) return false;
  return !ficha(campana).comoSiempre || clientesRegistro.asesorVisibleCliente(db, campana);
}
const _CAL_COLS = 'id, campana, asesor, fecha, mes, idLlamada, codificacion, canalAuditado, answers, puntaje, fallos, plantillaId, extras, evaluador, observaciones';
const _CAL_PROPIOS = ' AND (evaluadorUserId = @uid OR (evaluadorUserId IS NULL AND nombre_clave(evaluador) = @nombre))';
// Solo lo que pinta la sección (nunca el teléfono ni quién lo vio). Interno: también evaluador, observaciones y extras
// (SISTEMAS, sin los textos libres; GERENCIA y AUX_ADMIN, con sus números tapados: privacidad-cliente.js).
function _monitoreoNuevo(r, actor) {
  const ex = _json(r.extras, null);
  const m = {
    id: r.id, campana: r.campana, asesor: r.asesor, fecha: r.fecha, mes: r.mes,
    idLlamada: r.idLlamada || '', codificacion: r.codificacion || '', canalAuditado: r.canalAuditado || null,
    answers: _json(r.answers, {}), puntaje: r.puntaje, fallos: r.fallos, plantillaId: r.plantillaId || null,
  };
  if (priv.esCuentaCliente(actor)) { m.extras = ex && ex.tipoLlamada ? { tipoLlamada: ex.tipoLlamada } : null; return m; }
  Object.assign(m, { evaluador: r.evaluador || '', observaciones: r.observaciones || '', extras: ex });
  if (priv.sinTextosLibres(actor)) return priv.monitoreoSistemas(m);
  return priv.sinNumeros(actor) ? priv.monitoreoSinNumeros(m) : m;
}
function monitoreosCalidad(db, actor, campana) {
  const propios = _calSoloPropios(actor, campana);
  const cond = calidadSedes.condicionMonitoreos(db, campana); // la misma regla de GET /monitoreos; sin sedes, `campana = @campana`
  const lista = db.prepare('SELECT ' + _CAL_COLS + ' FROM monitoreos WHERE ' + cond.sql + (propios ? _CAL_PROPIOS : '') + ' ORDER BY id DESC')
    .all({ ...cond.params, campana, uid: (actor && actor.id) || 0, nombre: claveNombre((actor && actor.nombre) || '') })
    .map((r) => _monitoreoNuevo(r, actor));
  if (_calVeAsesores(db, actor, campana)) return lista;
  const alias = priv.seudonimos(lista.map((m) => m.asesor)); // los mismos «Asesor N» de GET /monitoreos: son las mismas filas
  return lista.map((m) => Object.assign(m, { asesor: alias(m.asesor) }));
}
// Plantillas de la campaña (también las versiones viejas, con las que se calificaron monitoreos de antes).
// En una sede, también las del padre que son de esa sede (nunca las de la otra).
function plantillasCalidad(db, campana) {
  const padre = calidadSedes.padreDe(db, campana), sedeDe = padre ? calidadSedes.sedeDePlantilla(db) : null;
  return db.prepare('SELECT id, nombre, version, campana, engine, items, principal, activo FROM calidad_plantillas WHERE campana IN (?, ?) ORDER BY principal DESC, id').all(campana, padre || campana)
    .filter((r) => r.campana === campana || sedeDe(r) === campana)
    .map((r) => ({
      id: r.id, nombre: r.nombre || r.campana, version: r.version || 1, campana: r.campana, engine: r.engine, items: _json(r.items, []),
      principal: r.principal === undefined ? true : !!r.principal, activo: r.activo === undefined ? true : !!r.activo,
    }));
}
// Todo lo que pinta el tablero: lo mismo para todos los que lo ven (también el cliente, con los nombres reales).
function datos(db, actor, campana) {
  campana = campana || CAMPANA_ORLANT;
  // Tablero básico (Infondo y Clínica Bivett, 21/12/2026): solo el Flujo de entrada. Ni la salida ni los nombres de los
  // asesores viajan: ese tablero no los muestra.
  const F = ficha(campana);
  if (F.basico) {
    const out = { campana, call: flujo(db, campana) };
    if (F.whatsapp) { // Clínica Aurora (23/12/2026)
      const w = whatsappFlujo(db, campana);
      Object.assign(out, { wpp: w.dias, wppSoloMes: w.soloMes, wrg: whatsappRangos(db, campana, nombreDeCola(db, campana)) });
    }
    if (F.salidaMensual) out.salm = salidaPorMes(db, campana);
    // MOBILIZE (24/12/2026): solo conteos por día, sin asesores ni datos de la llamada o de la encuesta.
    if (F.eficacia) { const e = eficaciaPorDia(db, campana); Object.assign(out, { ef: e.dias, efCodigos: e.codigos }); }
    if (F.primerContacto) out.fcr = encuestasFcrPorDia(db, campana);
    return out;
  }
  const wa = whatsappFlujo(db, campana);
  const cc = chatsConCola(db, campana);
  const nombre = nombreDeCola(db, campana);
  const ag = agendasTodas(db, campana);
  const out = {
    campana,
    call: flujo(db, campana),
    mot: cdrEntrada(db, campana),
    ocu: ocupacion(db, campana),
    agd: ag.agd,
    wpp: wa.dias,
    wppSoloMes: wa.soloMes,
    wans: whatsappRespuesta(db, campana, nombre),
    motw: cdrWhatsapp(db, campana, nombre),
    agw: agendasWhatsapp(db, campana, nombre),
    tmw: tmoWhatsapp(campana, cc.chats, nombre),
    chatsInfo: { total: cc.total, sinCola: cc.sinCola },
    ocw: ocupacionWhatsapp(db, campana),
    agx: { sede: ag.sede, esp: ag.esp, ent: ag.ent },
    ina: { mes: inasistenciaPor(db, campana, 'mes'), sede: inasistenciaPor(db, campana, 'sede'), esp: inasistenciaPor(db, campana, 'esp'), ent: inasistenciaPor(db, campana, 'ent') },
    agendaCodigos: ficha(campana).agendaCodigos.slice(),
    salida: Object.assign(salida(db, campana, cc.chats), { nc: noConectadas(db, campana) }),
  };
  if (BANDERAS.recontacto) out.rec = require('./wolkvox-recontacto').porDia(db, campana); // [día, llamadas, recontactos, ventana completa]
  // «Servicio Inbound» (18/12/2026, definición de Jhojan): IVR de llamadas desde diagram_1, solo conteos por día.
  const ivr = require('./wolkvox-ivr').datosTablero(db, campana);
  out.ivr = ivr.dias; // [día, total, ok, colgadas]
  out.ivrOp = ivr.opciones; // [día, opción del menú, llamadas, ok, colgadas, con dn_transfer, y de esas OK y hungup] (null: sin dato por opción)
  return out;
}

// Caché (15/12/2026): GET /orlant/nuevo/datos tardaba de 1 a 6 s en producción porque se armaba entero en cada apertura, y
// mientras tanto el único hilo del servidor no atendía nada más. La respuesta es la misma para todos los que pueden ver ORLANT
// (datos() no depende de quién la pide; el permiso se revisa antes, en la ruta), así que se guarda YA EN TEXTO en la caché de
// opciones (cache-opciones.js):
//   - se borra sola con cualquier cambio de datos (datos_version: cargas, borrados, deshacer, alias...);
//   - el precalentado la llena en el hilo aparte después del arranque y de cada carga (opciones-precalentar.js, misma clave);
//   - la respuesta sigue saliendo con «private, no-store»: la copia vive solo en la memoria del servidor.
const claveDatos = (campana) => JSON.stringify(['orlant-nuevo-datos', campana]);
function datosTexto(db, campana) {
  return JSON.stringify(datos(db, null, campana));
}
function datosConCache(db, campana) {
  return opcionesConCache(db, claveDatos(campana), () => datosTexto(db, campana));
}
// Arranque (v1.359.3, 15/12/2026, pedido del usuario): justo después de un deploy la caché está vacía y la primera apertura
// armaba la respuesta en el hilo principal (8,2 s el 15/12; mientras tanto el servidor no atendía a nadie). Ahora, si no
// está en la caché, se espera lo que trae el hilo aparte (opciones-precalentar.js: el ORLANT nuevo va primero y se entrega
// apenas está), sin frenar a nadie. Si el hilo no la va a traer (un cambio de datos reciente que todavía no se queda
// quieto, sin hilo, o si falla), se arma aquí, como antes. `timeoutMs` solo para las pruebas (el tope si el hilo se traba).
async function datosSinBloquear(db, campana, { timeoutMs } = {}) {
  const clave = claveDatos(campana);
  const guardada = opcionGuardada(db, clave);
  if (guardada !== undefined) return guardada;
  const delHilo = await require('./opciones-precalentar').esperarDelHilo(db, clave, timeoutMs == null ? {} : { timeoutMs });
  if (typeof delHilo === 'string') return delHilo;
  return datosConCache(db, campana);
}

// «Chats abiertos al mismo tiempo» de las colas elegidas (lo mismo para todos los que ven el tablero).
function datosSimultaneos(db, actor, campana, colas) {
  return simultaneos(db, campana || CAMPANA_ORLANT, colas);
}

// Calidad (fase 4): los monitoreos y las plantillas de la campaña. propios = solo lo que calificó (rol CALIDAD en ORLANT); evaluador = si
// la respuesta trae evaluador y observaciones; asesores = si trae los nombres (si no, «Asesor N», y la pantalla no dibuja nada por asesor).
function datosCalidad(db, actor, campana) {
  campana = campana || CAMPANA_ORLANT;
  const cliente = priv.esCuentaCliente(actor);
  return { campana, monitoreos: monitoreosCalidad(db, actor, campana), plantillas: plantillasCalidad(db, campana), propios: _calSoloPropios(actor, campana), evaluador: !cliente, asesores: _calVeAsesores(db, actor, campana) };
}

module.exports = { BANDERAS,
  datos, datosTexto, datosConCache, datosSinBloquear, claveDatos, agendasTodas, datosSimultaneos, datosCalidad, simultaneos, colasConChats, chatsConCola,
};
