// wolkvox-auto.js — Plan A de Wolkvox, fase A1 (18/11/2026): CONSULTA AUTOMATICA desde el
// [HOY (09/12/2026): corren el MOBILIZE real (00:05, 7:00 y 13:00, WOLKVOX_REAL_ACTIVO y WOLKVOX_REAL_MODULOS), el
// ORLANT real y la Aurora real (7:00, día anterior) y la réplica de Aurora si su interruptor lo pide; cada destino con
// SU interruptor (wolkvox-destinos.js). La réplica «MOBILIZE PRUEBAS API» se borró en la Fase W10 y su código salió
// el 09/12/2026; WOLKVOX_AUTO_ACTIVO y WOLKVOX_AUTO_MODULOS ya no los lee nadie. Lo de abajo es la historia de la A1.]
// servidor. Dos veces al dia (7:00 a.m. y 1:00 p.m., hora Colombia) pide `skill_1` un dia por
// consulta, del dia 1 del mes en curso hasta ayer (y, los dias 1 a 3, todo el mes anterior), y
// reemplaza el Flujo de ese mes en la replica oculta «MOBILIZE PRUEBAS API». SOLO esa replica y
// SOLO Flujo (autorizacion escrita del usuario, 18/11, ver CLAUDE.md). AHT y espera NO vienen en
// skill_1: se conservan los del archivo manual (reemplazarMesFlujo con `conservar`).
//
// Reglas:
//  - APAGADA por defecto. Antes de cada corrida se lee el interruptor WOLKVOX_AUTO_ACTIVO en SSM
//    (fresco, no el del arranque): solo con el valor «1» corre. Asi se apaga sin redesplegar.
//    Sin SSM (local) se lee de process.env. Si SSM no responde, NO corre.
//  - Tope: usa el contador diario de wolkvox.js (2.800 por defecto). Si lo que hay que pedir no
//    cabe en lo que queda del dia, no empieza (nunca deja un mes a medias).
//  - Todo o nada por mes: si un dia falla, ese mes NO se reemplaza. Antes de reemplazar, respaldo
//    del mes (Deshacer del Centro de cargas) y la misma validacion de la ingesta del agente.
//  - Si Wolkvox no responde (tiempo agotado, sin conexion, 401/403, 429...), se detiene la
//    corrida en la PRIMERA falla, lo anota y NO reintenta: la proxima oportunidad es la siguiente
//    franja (7:00 o 13:00).
//  - Logs e Historial: solo mes, dias, conteos, codigos y tiempos. Nunca token, servidor, URL,
//    cuerpo de la respuesta ni nombres de skills.
'use strict';

const wv = require('./wolkvox');
const ing = require('./wolkvox-ingesta');
const { fechaLimitesHoyColombia } = require('./fecha-limites');
const D = require('./wolkvox-destinos'); // Fase A24: lista cerrada de destinos (real y réplicas)

const OPERACION = 'MOBILIZE';
const API = 'skill_1';
// Fase A9 (pedido de Edwin 18/11): además 00:05, para cerrar el día anterior (el plan pide hasta
// «ayer», que a esa hora es el día que acaba de terminar).
const HORAS_COLOMBIA = [0, 7, 13];
// Fase N12 (OK escrito del usuario, 30/11/2026): la réplica de ORLANT corre cada 2 horas (00:05, 2:00, …, 22:00).
const HORAS_CADA_2H = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const MINUTO_MEDIANOCHE = 5;
const ARCHIVO = 'API Wolkvox (consulta automática)';
const QUIEN = 'Consulta automática Wolkvox';
const ACCION_HISTORIAL = 'WOLKVOX_AUTO';
const CN = require('./wolkvox-colas-nuevas');
const CONSERVAR = ['ahtSegundos', 'waitTimeSegundos'];
const MAX_CONSULTAS_POR_CORRIDA = 70; // 31 + 31 y margen: nunca mas, pase lo que pase

// ── Fechas (Colombia = UTC-5 fijo, como fecha-limites.js) ──
function horaColombia(ahora) {
  const d = ahora instanceof Date ? ahora : new Date();
  return new Date(d.getTime() - 5 * 3600 * 1000).getUTCHours();
}
// 'AAAA-MM-DD 07' si ahora cae en una franja de consulta (la hora completa), si no null.
function franjaActual(ahora, horas) {
  const h = horaColombia(ahora);
  if (!(horas || HORAS_COLOMBIA).includes(h)) return null;
  if (h === 0 && new Date((ahora || new Date()).getTime() - 5 * 3600 * 1000).getUTCMinutes() < MINUTO_MEDIANOCHE) return null;
  return fechaLimitesHoyColombia(ahora) + ' ' + String(h).padStart(2, '0');
}
function _mesAnterior(mes) {
  let [y, m] = mes.split('-').map(Number);
  m -= 1; if (m === 0) { m = 12; y -= 1; }
  return y + '-' + String(m).padStart(2, '0');
}
function _diasDe(mes, hastaDia) {
  const out = [];
  for (let d = 1; d <= hastaDia; d++) out.push(mes + '-' + String(d).padStart(2, '0'));
  return out;
}
// [{ mes, dias }]: primero el mes anterior (solo los dias 1 a 3), despues el mes en curso hasta
// AYER (el dia de hoy esta incompleto). El dia 1 el mes en curso no tiene dias que pedir.
function plan(ahora) {
  const hoy = fechaLimitesHoyColombia(ahora);
  const mes = hoy.slice(0, 7);
  const dia = Number(hoy.slice(8, 10));
  const out = [];
  if (dia <= 3) {
    const ant = _mesAnterior(mes);
    out.push({ mes: ant, dias: _diasDe(ant, Number(ing.ultimoDiaDelMes(ant).slice(8, 10))) });
  }
  if (dia > 1) out.push({ mes, dias: _diasDe(mes, dia - 1) });
  return out;
}

// Fase N12: el día de la corrida. A las 00:05 (hora 0) se cierra AYER; en las demás, HOY (incompleto: se
// reemplaza en cada corrida). [{ mes, dias: [d], desde: d, hasta: d }]: solo ese día se escribe.
// Fase N22: `diaAnterior` (ORLANT real, 7:00) = siempre AYER completo.
function planDia(ahora, diaAnterior) {
  const hoy = fechaLimitesHoyColombia(ahora);
  let d = hoy;
  if (diaAnterior || horaColombia(ahora) === 0) {
    const t = new Date(hoy + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 1); d = t.toISOString().slice(0, 10);
  }
  return [{ mes: d.slice(0, 7), dias: [d], desde: d, hasta: d }];
}
// Rango que escribe una entrada del plan: sus días (día por día) o el mes completo.
function rangoEscritura(entrada) {
  return entrada.desde ? { desde: entrada.desde, hasta: entrada.hasta } : { desde: entrada.mes + '-01', hasta: ing.ultimoDiaDelMes(entrada.mes) };
}

// Fase A20 (19/11): un mes pasado COMPLETO, pedido a mano con «Ejecutar ahora» (solo la réplica).
// Solo meses ya cerrados y como mucho MESES_ATRAS_MAX hacia atrás. Devuelve el plan o null si no vale.
const MESES_ATRAS_MAX = 12;
function planMes(mes, ahora) {
  if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return null;
  const actual = fechaLimitesHoyColombia(ahora).slice(0, 7);
  if (mes >= actual) return null;
  let m = actual;
  for (let i = 0; i < MESES_ATRAS_MAX; i++) { m = _mesAnterior(m); if (m === mes) return [{ mes, dias: _diasDe(mes, Number(ing.ultimoDiaDelMes(mes).slice(8, 10))) }]; }
  return null;
}
// Fase N15: una tanda de días (desde..hasta) de un mes cerrado, para «Ejecutar ahora» del ORLANT real. null si no vale.
function planTanda(mes, desde, hasta, ahora) {
  const p = planMes(mes, ahora);
  if (!p) return null;
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(String(desde)) || !re.test(String(hasta)) || desde > hasta || desde.slice(0, 7) !== mes || hasta.slice(0, 7) !== mes) return null;
  const dias = p[0].dias.filter((d) => d >= desde && d <= hasta);
  return dias.length ? [{ mes, dias, desde: dias[0], hasta: dias[dias.length - 1] }] : null;
}
// El plan de una corrida: el mes pedido (opts.mes) o el normal (mes en curso hasta ayer).
// Fase A24: recortado al corte del destino (el MOBILIZE real: solo desde 2026-11, Fase A29).
// HLM (decisión del usuario, 09/12/2026): plan de UN día del mes en curso, hasta ayer, para la prueba con «Ejecutar
// ahora» (solo destinos con `pruebaDia`, respetando su corte). null si no vale. El candado (el parámetro de SSM con ese
// mismo día) lo revisa ejecutarAhora.
function planDiaPrueba(dest, dia, ahora) {
  const d = D.destino(dest);
  if (!d.pruebaDia || typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const t = new Date(dia + 'T12:00:00Z');
  if (isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== dia) return null;
  const hoy = fechaLimitesHoyColombia(ahora);
  if (dia >= hoy || dia.slice(0, 7) !== hoy.slice(0, 7)) return null;
  const p = D.recortarPlan(d, [{ mes: dia.slice(0, 7), dias: [dia], desde: dia, hasta: dia }]);
  return p.length ? p : null;
}
function planDe(opts) {
  // Backfill (autorización escrita del usuario, 14/12/2026): un mes de la lista cerrada D.BACKFILL, completo, sin el
  // corte del destino (es un mes anterior). Solo si (destino, mes, módulo) está en la lista.
  if (opts && opts.backfill) {
    if (!D.backfillPermitido(opts.destino, opts.mes, opts.backfill)) return [];
    return planMes(opts.mes, opts.ahora) || [];
  }
  // Fase A30: hueco del real (lista cerrada HUECOS_REAL): el mes pedido completo, solo para el real y
  // solo si (mes, pestaña) está en la lista. No pasa por el corte de 2026-11 (es un mes anterior).
  if (opts && opts.huecoReal) {
    if (D.destino(opts.destino).clave !== 'real' || !D.huecoPermitido(opts.mes, opts.huecoReal)) return [];
    return planMes(opts.mes, opts.ahora) || [];
  }
  // HLM (09/12/2026): la prueba de un día del mes en curso (desde = hasta, destino con `pruebaDia`).
  if (opts && opts.mes && opts.desde && opts.desde === opts.hasta && opts.destino && D.destino(opts.destino).pruebaDia) {
    const p = planDiaPrueba(opts.destino, opts.desde, opts.ahora);
    if (p && p[0].mes === opts.mes) return p;
  }
  // Fase N15: tanda de días de un mes cerrado («Ejecutar ahora» por tandas).
  if (opts && opts.mes && (opts.desde || opts.hasta)) return D.recortarPlan(opts.destino, planTanda(opts.mes, opts.desde, opts.hasta, opts.ahora) || []);
  // Fase N12: destino día por día (réplica de ORLANT), corrida programada: solo un día, con su rango de escritura.
  if (opts && opts.programada && !opts.mes && opts.destino && D.destino(opts.destino).porDia) return D.recortarPlan(opts.destino, planDia(opts.ahora, D.destino(opts.destino).diaAnterior));
  const base = opts && opts.mes ? (planMes(opts.mes, opts.ahora) || []) : plan(opts && opts.ahora);
  return D.recortarPlan(opts && opts.destino, base);
}

// ── Conversion de una fila de skill_1 a una fila del Flujo ──
// Los nombres de campo se buscan sin importar mayusculas, con alternativas (Wolkvox no publica
// el esquema de skill_1; B0 vio estos nombres en skill_3). Si falta skill, total o contestadas,
// la respuesta no sirve y el mes no se toca.
const CAMPOS = {
  skillName: ['skill_name', 'skill', 'name_skill', 'skillname', 'skill_description'],
  totalLlamadas: ['inbound_calls', 'calls_inbound', 'received_calls', 'total_calls', 'calls'],
  contestadas: ['answer_calls', 'answered_calls', 'calls_answered', 'attended_calls'],
  llamadasAbandonadas: ['abandon_calls', 'abandoned_calls', 'calls_abandon', 'calls_abandoned'],
  serviceLevel10secPct: ['service_level_10seg', 'service_level_10sec', 'service_level_10'], // Fase A4
  serviceLevel20secPct: ['service_level_20seg', 'service_level_20sec', 'service_level_20', 'service_level'],
  serviceLevel30secPct: ['service_level_30seg', 'service_level_30sec', 'service_level_30'], // Fase A4
  abandonPct: ['abandon', 'abandon_pct', 'abandon_percentage', 'abandonment'],
  asaSegundos: ['asa'],
  ataSegundos: ['ata'],
};
function _valor(fila, claves) {
  const porMinuscula = {};
  for (const k of Object.keys(fila)) porMinuscula[k.toLowerCase()] = fila[k];
  for (const c of claves) if (porMinuscula[c] !== undefined && porMinuscula[c] !== null && porMinuscula[c] !== '') return porMinuscula[c];
  return undefined;
}
function aEntero(v) {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : NaN;
  if (typeof v !== 'string' || !/^\s*\d{1,9}\s*$/.test(v)) return NaN;
  return Number(v);
}
// «75.3 %», «75,3%», 75.3 -> 75.3
function aPorcentaje(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  const m = v.trim().match(/^(\d{1,3}(?:[.,]\d+)?)\s*%?$/);
  return m ? Number(m[1].replace(',', '.')) : NaN;
}
// «0:1:5», «00:01:05», 65 -> segundos. 10/12/2026 (HLM Castilla, «Probar» del 07/12): Wolkvox manda los tiempos de
// 1.000 s o más con coma de miles («1,234.56»); solo esa forma exacta (grupos de 3 dígitos), nunca una coma decimal.
function aSegundos(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  const m = s.match(/^(\d{1,4}):(\d{1,2}):(\d{1,2})$/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
}
// -> { fila } | { omitida: true } (fila de total, sin skill) | { error }
function convertirFila(r, dia) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { error: 'fila que no es un objeto' };
  const nombre = _valor(r, CAMPOS.skillName);
  const skillName = typeof nombre === 'string' ? nombre.trim() : nombre === undefined ? '' : String(nombre).trim();
  if (!skillName) return { omitida: true };
  const fila = { fecha: dia, skillName };
  const total = aEntero(_valor(r, CAMPOS.totalLlamadas));
  const cont = aEntero(_valor(r, CAMPOS.contestadas));
  if (Number.isNaN(total) || Number.isNaN(cont)) return { error: 'sin llamadas recibidas o contestadas' };
  fila.totalLlamadas = total;
  fila.contestadas = cont;
  const opc = [
    ['llamadasAbandonadas', aEntero], ['serviceLevel10secPct', aPorcentaje], ['serviceLevel20secPct', aPorcentaje], ['serviceLevel30secPct', aPorcentaje], ['abandonPct', aPorcentaje],
    ['asaSegundos', aSegundos], ['ataSegundos', aSegundos],
  ];
  for (const [campo, conv] of opc) {
    const v = _valor(r, CAMPOS[campo]);
    if (v === undefined) continue;
    const n = conv(v);
    if (!Number.isNaN(n)) fila[campo] = n; // un valor ilegible queda vacio (como en el Excel), nunca inventado
  }
  return { fila };
}

// Fase N15: una fila del Flujo (skill_1) de una cola de WhatsApp -> fila de Tráfico de WhatsApp (mismo reporte 3 que
// la carga manual). El 5 min y el AHT no vienen en skill_1: quedan vacíos (nunca inventados).
function filaTraficoWhatsapp(f) {
  const n = (v) => (v === undefined ? null : v);
  return {
    colaWhatsapp: f.skillName, fechaInicio: f.fecha, fechaFin: f.fecha, totalWhatsapp: f.totalLlamadas, contestados: f.contestadas,
    abandonados: n(f.llamadasAbandonadas), serviceLevel10secPct: n(f.serviceLevel10secPct), serviceLevel20secPct: n(f.serviceLevel20secPct),
    serviceLevel30secPct: n(f.serviceLevel30secPct), serviceLevel5minPct: null, asaSegundos: n(f.asaSegundos), ataSegundos: n(f.ataSegundos), ahtSegundos: null,
  };
}

// 31/12/2026 (OK del usuario): lo que dice el Historial del MOBILIZE real cuando el mes en curso todavía no tiene ninguna llamada (empieza en festivo o fin de semana).
const AUN_SIN_DATOS = 'todavía no hay datos: el mes no tiene llamadas';
const _filasFlujoMes = (db, campana, mes) => db.prepare('SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND substr(fecha, 1, 7) = ?').get(campana, mes).n;
// Mensaje de Wolkvox que dice «sin registros» (en 200 sin `data`, o en un 404).
const SIN_REGISTROS = /no\s+(records|data|results)|0\s+records|sin\s+(registros|datos)/i;
// Respuesta de un dia -> { filas, omitidas, sinLlamadas } o lanza WolkvoxError('respuesta_invalida').
// Fase A4 (decision del usuario, 18/11): las filas con 0 llamadas se descartan (no se excluye
// ninguna skill por nombre: si una empieza a recibir llamadas, aparece sola).
function filasDelDia(cuerpo, dia) {
  let data = cuerpo && cuerpo.data;
  if (data === undefined || data === null || data === '') {
    // Dia sin llamadas: Wolkvox puede no mandar `data`. Solo se acepta si lo dice el mensaje.
    const msg = cuerpo && typeof cuerpo.msg === 'string' ? cuerpo.msg : '';
    if (SIN_REGISTROS.test(msg)) data = [];
  }
  if (!Array.isArray(data)) throw new wv.WolkvoxError('respuesta_invalida', 'Wolkvox respondió sin la lista de datos');
  const filas = [];
  let omitidas = 0, sinLlamadas = 0;
  for (const r of data) {
    const c = convertirFila(r, dia);
    if (c.error) {
      const e = new wv.WolkvoxError('respuesta_invalida', 'Una fila de Wolkvox no trae los campos esperados (' + c.error + ')');
      e.campos = wv.resumenSinValores(cuerpo).campos; // solo NOMBRES de campos, para ajustar el lector
      throw e;
    }
    if (c.omitida) omitidas++;
    else if (c.fila.totalLlamadas === 0) sinLlamadas++;
    else filas.push(c.fila);
  }
  return { filas, omitidas, sinLlamadas };
}

// ── Registro de corridas ──
function asegurarTablas(db) {
  wv.asegurarTablas(db);
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_auto_corridas (
    franja TEXT PRIMARY KEY,       -- 'AAAA-MM-DD HH' hora Colombia, o 'manual <ts>'
    inicio TEXT NOT NULL,
    fin TEXT,
    estado TEXT NOT NULL,          -- corriendo | ok | error | parcial | omitida
    consultas INTEGER NOT NULL DEFAULT 0,
    detalle TEXT
  )`);
}
function franjaYaCorrida(db, franja) {
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM wolkvox_auto_corridas WHERE franja = ?').get(franja);
}
function ultimaCorrida(db) {
  asegurarTablas(db);
  return db.prepare('SELECT franja, inicio, fin, estado, consultas, detalle FROM wolkvox_auto_corridas ORDER BY inicio DESC LIMIT 1').get() || null;
}

// ── Interruptor ──
function _activo(valor) { return typeof valor === 'string' && valor.trim() === '1'; }
// Lee fresco de SSM el interruptor de un destino (mismo camino y permiso que bootstrap: por prefijo).
// Sin SSM_PARAM_PREFIX (local), de process.env. Lanza si SSM falla: quien llama NO corre.
// 09/12/2026: el nombre es obligatorio. Antes, sin nombre, leía WOLKVOX_AUTO_ACTIVO, el de la réplica de MOBILIZE
// (borrada); sin nombre ahora da «apagado».
async function leerInterruptor(env, nombre) {
  if (!nombre) return false;
  return _activo(await leerValor(env, nombre));
}
// Valor de un parámetro WOLKVOX_* leído fresco de SSM (o de process.env sin SSM). Lanza si SSM falla.
async function leerValor(env, nombre) {
  env = env || process.env;
  if (!/^WOLKVOX_[A-Z_]{1,40}$/.test(String(nombre))) return undefined;
  const prefix = env.SSM_PARAM_PREFIX;
  if (!prefix) return env[nombre];
  const { SSMClient, GetParametersByPathCommand } = require('@aws-sdk/client-ssm');
  const client = new SSMClient({ region: env.AWS_REGION || env.AWS_DEFAULT_REGION || 'us-east-1' });
  const conBarra = prefix.endsWith('/') ? prefix : prefix + '/';
  let siguiente, valor;
  do {
    const out = await client.send(new GetParametersByPathCommand({ Path: conBarra, WithDecryption: true, Recursive: false, MaxResults: 10, NextToken: siguiente }));
    for (const p of out.Parameters || []) if (p.Name === conBarra + nombre) valor = p.Value;
    siguiente = out.NextToken;
  } while (siguiente);
  return valor;
}

// ── Una corrida ──
function _logHistorial(logEvent, detalle, actor) {
  console.log('[wolkvox-auto] ' + detalle);
  if (typeof logEvent === 'function') {
    try { logEvent(ACCION_HISTORIAL, null, actor || QUIEN, detalle); } catch (e) { console.error('[wolkvox-auto] no se pudo escribir en el Historial'); }
  }
}

// Revisión B2 (14/12/2026): una corrida o un módulo que se cae con un error que no es de Wolkvox ya no queda en
// «corriendo» para siempre: la fila pasa a «error» con su detalle (campaña y código del error, nunca datos ni el
// mensaje) y queda en el Historial; el error se sigue lanzando. Si ni eso se puede (la base no responde), la cierra
// cerrarHuerfanas al arrancar.
function _codigoError(e) { return e && (e.code || e.name) ? String(e.code || e.name).slice(0, 60) : 'error'; }
function cerrarCorridaCaida(db, franja, e, o) {
  try {
    const detalle = (o.etiqueta ? o.etiqueta + ' · ' : '') + (o.campana ? o.campana + ' · ' : '') + o.prefijo + ' · error interno (' + _codigoError(e) + '): la corrida se cortó, sin reintento';
    const n = db.prepare("UPDATE wolkvox_auto_corridas SET fin = ?, estado = 'error', detalle = ? WHERE franja = ? AND estado = 'corriendo'").run(new Date().toISOString(), detalle, franja).changes;
    console.error('[wolkvox-auto] ' + detalle);
    if (n && typeof o.logEvent === 'function') {
      try { o.logEvent(o.accion || ACCION_HISTORIAL, null, o.actor || QUIEN, detalle); } catch (e2) { console.error('[wolkvox-auto] no se pudo escribir en el Historial'); }
    }
  } catch (e3) {
    console.error('[wolkvox-auto] no se pudo cerrar la corrida caída; se cierra al reiniciar');
  }
}
// La campaña de una franja por su sufijo (« … orlant real», « … real cdr»): el más largo que aparezca. Una franja
// «manual …» no lo tiene (null).
function campanaDeFranja(franja) {
  const f = ' ' + String(franja) + ' ';
  let mejor = null;
  for (const d of Object.values(D.DESTINOS)) {
    if (d && d.sufijoFranja && f.includes(d.sufijoFranja + ' ') && (!mejor || d.sufijoFranja.length > mejor.sufijoFranja.length)) mejor = d;
  }
  return mejor ? mejor.campana : null;
}
// Al arrancar el programador: lo que quedó «corriendo» es de un proceso anterior (un reinicio por deploy a mitad de
// corrida). Se cierra en «error» y queda en el Historial. Nunca si en este proceso hay una corrida en curso.
function cerrarHuerfanas(db, logEvent) {
  if (_enCurso) return 0;
  try {
    asegurarTablas(db);
    const filas = db.prepare("SELECT franja FROM wolkvox_auto_corridas WHERE estado = 'corriendo'").all();
    const upd = db.prepare("UPDATE wolkvox_auto_corridas SET fin = ?, estado = 'error', detalle = ? WHERE franja = ? AND estado = 'corriendo'");
    for (const { franja } of filas) {
      const campana = campanaDeFranja(franja);
      const detalle = (campana ? campana + ' · ' : '') + 'corrida cortada: el servidor se reinició mientras corría (franja ' + franja + '), sin reintento';
      if (upd.run(new Date().toISOString(), detalle, franja).changes) _logHistorial(logEvent, detalle);
    }
    return filas.length;
  } catch (e) {
    console.error('[wolkvox-auto] no se pudieron revisar las corridas abiertas (' + _codigoError(e) + ')');
    return 0;
  }
}

// Revisión B6a (14/12/2026): el reloj de las consultas. Cada consulta cuenta en el tope del día con la hora en que se
// hace, no con la del inicio de la corrida: una corrida que pasa la medianoche anota en el día nuevo lo que pidió
// después de las 00:00. El programador pasa su reloj; sin reloj, la hora real (o el `ahora` fijo de una prueba). El
// plan (qué días se piden) sigue saliendo de `ahora`, como antes.
function relojDe(opts) {
  if (opts && typeof opts.reloj === 'function') return opts.reloj;
  if (opts && opts.ahora) { const fija = opts.ahora; return () => fija; }
  return () => new Date();
}

// opts: { db, env, ahora, reloj, fetchImpl, logEvent, franja, credenciales (pruebas) }
// Devuelve { estado, consultas, meses: [{ mes, estado, ... }], error? }.
async function correrUnaVez(opts) {
  const franja = opts.franja || 'manual ' + new Date().toISOString();
  const ctx = {};
  try {
    return await _correrUnaVez(Object.assign({}, opts, { franja }), ctx);
  } catch (e) {
    if (ctx.abierta) cerrarCorridaCaida(opts.db, franja, e, { campana: ctx.campana, prefijo: API, etiqueta: opts.etiqueta, logEvent: opts.logEvent, actor: opts.actor, accion: ACCION_HISTORIAL });
    throw e;
  }
}
async function _correrUnaVez(opts, ctx) {
  const { db } = opts;
  const dest = D.destino(opts.destino); // Fase A24: lanza si no es de la lista cerrada
  const CAMPANA = dest.campana;
  const env = opts.env || process.env;
  const ahora = opts.ahora || new Date();
  const reloj = relojDe(opts); // B6a: la hora de cada consulta, para el tope del día
  const franja = opts.franja || 'manual ' + new Date().toISOString();
  asegurarTablas(db);
  const iniciar = db.prepare('INSERT OR IGNORE INTO wolkvox_auto_corridas (franja, inicio, estado) VALUES (?, ?, ?)');
  if (iniciar.run(franja, new Date().toISOString(), 'corriendo').changes === 0) return { estado: 'ya_corrida', consultas: 0, meses: [] };
  ctx.abierta = true; ctx.campana = CAMPANA; // B2
  const t0 = Date.now();
  const res = { estado: 'ok', consultas: 0, meses: [] };
  const partes = [];

  const colas = []; // 29/12/2026: colas nuevas sin tablero, al final del renglón del Historial
  const terminar = () => {
    partes.push(...colas);
    const seg = ((Date.now() - t0) / 1000).toFixed(1);
    const detalle = (opts.etiqueta ? opts.etiqueta + ' · ' : '') + CAMPANA + ' · ' + API + ' · ' + (partes.join(' · ') || 'nada que pedir') + ' · ' + res.consultas + ' consultas · ' + seg + ' s';
    db.prepare('UPDATE wolkvox_auto_corridas SET fin = ?, estado = ?, consultas = ?, detalle = ? WHERE franja = ?').run(new Date().toISOString(), res.estado, res.consultas, detalle, franja);
    _logHistorial(opts.logEvent, detalle, opts.actor);
    res.detalle = detalle;
    return res;
  };

  if (!D.campanaLista(db, dest)) { res.estado = 'omitida'; partes.push(dest.interna ? 'la réplica no existe' : 'la campaña no existe o es interna'); return terminar(); }
  const OPERACION = dest.operacion; // Fase N5: del destino (hoy MOBILIZE en los dos)
  const cred = opts.credenciales || wv.credenciales(OPERACION, env);
  if (!cred) { res.estado = 'omitida'; partes.push('falta el token o el servidor de Wolkvox'); return terminar(); }

  const meses = planDe({ mes: opts.mes, desde: opts.desde, hasta: opts.hasta, ahora, destino: dest, huecoReal: opts.huecoReal, backfill: opts.backfill, programada: opts.programada });
  const necesarias = meses.reduce((n, m) => n + m.dias.length, 0);
  if (!necesarias) { res.estado = 'omitida'; return terminar(); }
  const maximo = Math.min(MAX_CONSULTAS_POR_CORRIDA, Number.isInteger(opts.maxConsultas) && opts.maxConsultas > 0 ? opts.maxConsultas : MAX_CONSULTAS_POR_CORRIDA);
  if (necesarias > maximo) { res.estado = 'omitida'; partes.push('demasiadas consultas (' + necesarias + ')'); return terminar(); }
  const usadas = wv.usoDelDia(db, OPERACION, ahora);
  const tope = wv.topeDiario(env);
  if (usadas + necesarias > tope) {
    res.estado = 'omitida';
    partes.push('no alcanza el tope del día (' + usadas + ' de ' + tope + ' usadas, faltan ' + necesarias + ')');
    return terminar();
  }

  const esperaMs = Number(dest.esperaEntreConsultasMs) || 0; // Fase N12: 5 s entre consultas (ORLANT)
  const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  for (const entrada of meses) {
    const { mes, dias } = entrada;
    const filas = [];
    let omitidas = 0, sinLlamadas = 0;
    try {
      for (const dia of dias) {
        if (esperaMs && res.consultas) await dormir(esperaMs);
        res.consultas++;
        let cuerpo;
        try {
          cuerpo = (await wv.consultarReporte({
            db, operacion: OPERACION, api: API, env, ahora: reloj(), fetchImpl: opts.fetchImpl, credenciales: cred,
            dateIni: wv.fechaWolkvox(dia, '00:00:00'), dateEnd: wv.fechaWolkvox(dia, '23:59:59'),
          })).cuerpo;
        } catch (e) {
          // Fase A2: un 404 cuyo mensaje dice «sin registros» es un dia sin llamadas, no una falla.
          if (e instanceof wv.WolkvoxError && e.httpStatus === 404 && SIN_REGISTROS.test(e.wolkvoxMsg || '')) cuerpo = { data: [] };
          else throw e;
        }
        const d = filasDelDia(cuerpo, dia);
        // Fase AU2: en Aurora, el mapa skill_id → nombre de la operación (chat_1 solo trae skill_id).
        if (dest.filtros || dest.sedeHlm) require('./wolkvox-agentes').registrarSkills(db, OPERACION, cuerpo && cuerpo.data); // HLM (09/12): + mapa de HLM
        // 29/12/2026: las colas que ningún tablero muestra, con esta misma descarga (wolkvox-colas-nuevas.js).
        const nueva = CN.anotar(db, dest, 'skill_1', () => CN.filasSkill1((cuerpo && cuerpo.data) || [], dia, (r) => { const f = convertirFila(r, dia).fila; return f ? f.totalLlamadas : 0; }), [dia]);
        if (nueva) colas.push(nueva);
        omitidas += d.omitidas;
        sinLlamadas += d.sinLlamadas;
        filas.push(...d.filas);
      }
    } catch (e) {
      if (!(e instanceof wv.WolkvoxError)) throw e;
      // Primera falla: se detiene TODO (no se sigue con otros dias ni meses) y no se reintenta.
      res.estado = res.meses.some((m) => m.estado === 'ok') ? 'parcial' : 'error';
      res.error = e.codigo;
      res.meses.push({ mes, estado: 'error', codigo: e.codigo });
      partes.push(mes + ': error ' + e.codigo + (e.causa ? ' (' + e.causa + ')' : '') + (e.httpStatus ? ' ' + e.httpStatus : '') +
        (e.campos ? ' campos: ' + e.campos.join(',').slice(0, 300) : '') + ', mes sin cambios, sin reintento');
      return terminar();
    }
    // Pedido de Edwin (04/12/2026): «Gestión líneas internas» de la Aurora real con esta MISMA descarga (sin consultas
    // nuevas): las skills «AREA», un registro por día y por área, antes de dejar solo LINEA DE ENTRADA.
    if (opts.lineasInternas && dest.lineasInternas) partes.push(require('./wolkvox-lineas-internas').desdeFlujo(db, dest, { mes, dias, filas, quien: QUIEN }));
    // Fase AU2 (mapeo de Edwin, 26/11): en Aurora solo entran las skills del Flujo de la lista (LINEA DE ENTRADA).
    let filasWa = null;
    // Fase N15 (Edwin, 01/12/2026): ORLANT real. Flujo = solo las skills de llamadas de Edwin (por nombre contenido);
    // las filas de CONFIRMACIONES y de los skills que dicen WHATSAPP son el Tráfico de WhatsApp (el mismo reporte 3).
    let traficoWa = null;
    let soloSkillHlm = null;
    if (dest.sedeHlm) {
      // HLM real (09/12/2026): solo las skills de la sede (por skill_id; 4032 Castilla, 4316 Sede 33). El Tráfico de
      // WhatsApp sale de las colas de WhatsApp de la sede, que arrancan vacías (pendiente de Edwin): sin colas, nada.
      const H = require('./wolkvox-hlm');
      const AG = require('./wolkvox-agentes');
      const vistos = filas.map((f) => f.skillName);
      const deLlamadas = H.nombresSkills(db, dest, 'llamadas', vistos);
      const deWa = H.nombresSkills(db, dest, 'whatsapp', vistos);
      if (deWa.size) traficoWa = filas.filter((f) => deWa.has(AG.norm(f.skillName))).map(filaTraficoWhatsapp);
      const antes = filas.length;
      for (let i = filas.length - 1; i >= 0; i--) if (!deLlamadas.has(AG.norm(filas[i].skillName))) filas.splice(i, 1);
      if (antes !== filas.length) partes.push(mes + ': ' + (antes - filas.length) + ' filas de otras skills fuera');
      soloSkillHlm = (n) => deLlamadas.has(AG.norm(n));
    } else if (dest.skillFlujo) {
      if (dest.colaTraficoWa) traficoWa = filas.filter((f) => dest.colaTraficoWa(f.skillName)).map(filaTraficoWhatsapp);
      const antes = filas.length;
      for (let i = filas.length - 1; i >= 0; i--) if (!dest.skillFlujo(filas[i].skillName)) filas.splice(i, 1);
      if (antes !== filas.length) partes.push(mes + ': ' + (antes - filas.length) + ' filas de otras skills fuera');
    } else if (dest.filtros && dest.filtros.flujoSkills) {
      const AG = require('./wolkvox-agentes');
      // Fase AU5: antes de descartarlas, las filas de las skills de WhatsApp dan sus abandonadas y su ATA.
      if (dest.filtros.waSkills) filasWa = require('./wolkvox-wa-skill1').filasWhatsapp(filas, dest.filtros.waSkills);
      const antes = filas.length;
      for (let i = filas.length - 1; i >= 0; i--) if (!AG.enLista(dest.filtros.flujoSkills, filas[i].skillName)) filas.splice(i, 1);
      if (antes !== filas.length) partes.push(mes + ': ' + (antes - filas.length) + ' filas de otras skills fuera');
    }
    // Fase A24: en el real solo entran las skills que el mapeo ya tiene a nombre de MOBILIZE (sin tocarlo).
    let sinMapeo = 0;
    if (dest.clave === 'real') {
      const mapeadas = D.skillsMapeadas(db, CAMPANA);
      const antes = filas.length;
      for (let i = filas.length - 1; i >= 0; i--) if (!mapeadas.has(filas[i].skillName)) filas.splice(i, 1);
      sinMapeo = antes - filas.length;
    }
    // 21/12/2026 (OK del usuario): el WhatsApp de skill_1 se guarda aunque el día no tenga llamadas. Antes la corrida salía
    // en «sin filas con llamadas» y el WhatsApp de los domingos se perdía (ORLANT, 6, 13 y 20/12). HLM: sin colas, nada.
    const guardarWa = () => {
      if (filasWa) { // Fase AU5: abandonadas y ATA del WhatsApp (solo esos dos números), y completa el Tráfico ya cargado
        const g = require('./wolkvox-wa-skill1').guardarDelFlujo(db, CAMPANA, mes, filasWa, entrada.desde ? rangoEscritura(entrada) : null);
        partes.push(mes + ': WhatsApp de skill_1: ' + g.guardadas + ' filas día-skill (abandonadas y ATA), ' + g.actualizadas + ' filas de Tráfico de WhatsApp completadas');
      }
      if (traficoWa && traficoWa.length) { // Fase N15: Tráfico de WhatsApp de ORLANT (reemplaza solo los días que trae)
        const wt = require('./trafico-whatsapp').cargarTraficoWhatsapp(db, { campana: CAMPANA, archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas: traficoWa });
        partes.push(mes + ': Tráfico de WhatsApp: ' + traficoWa.length + ' filas día-cola (' + traficoWa.reduce((a, t) => a + t.totalWhatsapp, 0) + ' recibidos), con respaldo' + (wt && wt.borradas ? ', reemplazó ' + wt.borradas : ''));
      }
      // Fase N15: el «resumen» de ORLANT sigue al Tráfico (como en la carga manual).
      if (CAMPANA === 'ORLANT') require('./resumen-orlant-trafico').recalcularResumenOrlantDesdeTrafico(db, mes);
    };
    const v = ing.validarCuerpo({ reporte: 'flujo', mes, filas });
    if (v.error) {
      const soloWa = !filas.length && !opts.huecoReal && !opts.backfill && !!((filasWa && filasWa.length) || (traficoWa && traficoWa.length)); // 21/12
      // 31/12/2026: MOBILIZE pide el mes entero. ¿El mes en curso vino bien, sin una sola llamada (tampoco en skills sin mapear) y sin nada guardado? Lo usa correrReal.
      const aunSinDatos = dest.clave === 'real' && !filas.length && !sinMapeo && mes === fechaLimitesHoyColombia(ahora).slice(0, 7) && !_filasFlujoMes(db, CAMPANA, mes);
      res.meses.push({ mes, estado: filas.length ? 'invalido' : 'sin_filas', ...(aunSinDatos ? { aunSinDatos } : {}) });
      partes.push(mes + ': ' + (filas.length ? 'no pasó la validación (' + v.error + ')' : (aunSinDatos ? AUN_SIN_DATOS : 'Wolkvox no trajo filas con llamadas') + (sinLlamadas ? ' (' + sinLlamadas + ' en cero)' : '') + (sinMapeo ? ' de skills mapeadas (' + sinMapeo + ' filas de skills sin mapear fuera)' : '')) + ', ' + (soloWa ? 'Flujo' : 'mes') + ' sin cambios');
      if (filas.length) res.estado = 'error';
      else if (soloWa) guardarWa();
      continue;
    }
    // Fase A30: en un hueco, se vuelve a mirar JUSTO antes de escribir (sin await de por medio): si
    // alguien cargó algo en el mes mientras se consultaba, no se toca.
    if (opts.huecoReal) {
      const ya = D.filasEnHueco(db, mes, 'flujo');
      if (ya) { res.meses.push({ mes, estado: 'con_datos' }); partes.push(mes + ': ya tiene ' + ya + ' filas (carga), no se toca'); continue; }
    }
    if (opts.backfill) { // Backfill (14/12/2026): lo mismo, solo con filas cargadas a mano
      const ya = D.filasEnBackfill(db, dest, mes, 'flujo', { soloManual: true });
      if (ya) { res.meses.push({ mes, estado: 'con_datos' }); partes.push(mes + ': ya tiene ' + ya + ' filas cargadas a mano, no se toca'); continue; }
    }
    // Fase AU11 (usuario, 30/11/2026): en la réplica de Aurora la espera es el ASA de skill_1 sin decimales (truncado),
    // como la Aurora real (114 de 114 días iguales en jul–nov). Sin ASA, la espera queda como estaba (nunca inventada).
    if (dest.esperaDesdeAsa) for (const f of v.filas) if (Number.isFinite(f.asaSegundos)) f.waitTimeSegundos = Math.floor(f.asaSegundos);
    // Fase N16: en el ORLANT real solo se reemplazan las filas de las skills de Edwin (las demás quedan como estaban).
    const w = ing.reemplazarMesFlujo(db, Object.assign({ mes, filas: v.filas, cargadoPorNombre: QUIEN, archivoNombre: ARCHIVO, conservar: CONSERVAR, campana: CAMPANA }, entrada.desde ? rangoEscritura(entrada) : {}, (soloSkillHlm || dest.skillFlujo || dest.soloSkillFlujo) ? { soloSkill: soloSkillHlm || dest.skillFlujo || dest.soloSkillFlujo } : {})); // Fase AU16: + réplica de Aurora; HLM: solo su sede
    // Backfill: el WhatsApp de skill_1 completa el Tráfico de WhatsApp; con Tráfico cargado a mano, no se toca.
    if (filasWa && opts.backfill && D.filasEnBackfill(db, dest, mes, 'whatsapp', { soloManual: true })) { filasWa = null; partes.push(mes + ': WhatsApp de skill_1 sin guardar (el Tráfico de WhatsApp tiene carga manual)'); }
    guardarWa();
    res.meses.push({ mes, estado: 'ok', dias: dias.length, sinLlamadas, filas: w.filas, skills: w.skills, reemplazadas: w.reemplazadas, conservados: w.conservados });
    partes.push(mes + ': ' + (entrada.desde ? 'día ' + entrada.desde + ', ' : dias.length + ' días, ') + w.filas + ' filas, ' + w.skills + ' skills, reemplazó ' + w.reemplazadas +
      (w.conservados ? ', ' + w.conservados + ' AHT/espera del archivo' : '') + (omitidas ? ', ' + omitidas + ' filas de total omitidas' : '') + (sinLlamadas ? ', ' + sinLlamadas + ' filas sin llamadas descartadas' : '') + (sinMapeo ? ', ' + sinMapeo + ' filas de skills sin mapear fuera' : '') + ', con respaldo');
    // Fase N24 (OK del usuario, 07/12/2026): un día nuevo del Flujo sin AHT toma el AHT del CDR ya guardado (ORLANT real).
    // Pasó el 01/12: el `cdr` de noviembre corrió antes que el Flujo del 24 al 30 y esos días quedaron sin AHT.
    if (dest.ahtDesdeCdrGuardado) {
      const c = require('./wolkvox-modulos').completarAhtDesdeCdrGuardado(db, dest, rangoEscritura(entrada));
      res.meses[res.meses.length - 1].ahtCdrGuardado = c.completadas;
      if (c.completadas) partes.push(mes + ': AHT de ' + c.completadas + (c.completadas === 1 ? ' fila nueva' : ' filas nuevas') + ' desde el CDR ya guardado (sin las llamadas sin tipificación), con respaldo');
      // Solo con el Flujo suelto («Ejecutar ahora»): a las 7:00 y en «todos», el `cdr` corre justo después y pone el AHT.
      if (c.sinCdr && opts.avisarAhtPendiente) partes.push(mes + ': ' + c.sinCdr + (c.sinCdr === 1 ? ' fila queda' : ' filas quedan') + ' sin AHT: el CDR de esos días no está guardado (corre «cdr» para ese rango)');
    }
  }
  return terminar();
}

// Fase W10 (26/11/2026): el login de agentes por API (agent_7, Fase 363, interruptor WOLKVOX_LOGIN_ACTIVO) era
// solo de la réplica de MOBILIZE y se retiró con ella. La puntualidad por ARCHIVO (SURA) sigue en puntualidad.js.

// Candado comun: el programador y «Ejecutar ahora» nunca corren a la vez.
let _enCurso = false;
// Revisión B6b (14/12/2026): «Probar» y los diagnósticos que consultan Wolkvox miran el candado y no consultan mientras
// corre el programador o un «Ejecutar ahora» (dos consultas a la vez, sin los 5 s entre ellas).
function enCurso() { return _enCurso; }

// ── Fase A3 (18/11): «Ejecutar ahora» (solo admin, desde la ruta) ──
// Misma corrida que la programada (mismo plan, tope, validacion, respaldo y sin reintentos), pero
// cuando la pide el administrador. Exige el interruptor encendido (leido fresco) y respeta el
// candado. `maxConsultas`: tope de ESTA corrida (si el plan necesita mas, no empieza).
// Devuelve el resultado de correrUnaVez, o { estado: 'ocupada' | 'apagada' | 'sin_interruptor' }.
async function ejecutarAhora(opts) {
  if (_enCurso) return { estado: 'ocupada' };
  _enCurso = true;
  try {
    const env = opts.env || process.env;
    // Fase N6: el destino interno (una réplica: ORLANT o Aurora desde la Fase W10). Nunca un real.
    // Fase W10: sin destino ya no hay réplica por defecto: D.destino lanza.
    const dest = D.destino(opts.destino);
    if (!dest.interna && !dest.ejecutarAhora) return { estado: 'no_permitido' }; // Fase N15: + ORLANT real
    if (dest.pararEn403 && hubo403Hoy(opts.db, dest, opts.ahora)) return { estado: 'bloqueada_403' };
    let activo = false;
    if (opts.diaPrueba) {
      // HLM (decisión del usuario, 09/12/2026): la prueba de un día no usa el interruptor; exige que el parámetro del
      // destino (WOLKVOX_HLM_PRUEBA_DIA, leído fresco de SSM) traiga ESE MISMO día.
      if (!planDiaPrueba(dest, opts.diaPrueba, opts.ahora) || opts.mes !== opts.diaPrueba.slice(0, 7) || opts.desde !== opts.diaPrueba || opts.hasta !== opts.diaPrueba) return { estado: 'no_permitido' };
      let v;
      try { v = await (opts.leerValor || leerValor)(env, dest.pruebaDia); } catch (e) { return { estado: 'sin_interruptor' }; }
      if (String(v == null ? '' : v).trim() !== opts.diaPrueba) return { estado: 'sin_prueba_dia' };
      activo = true;
    } else {
      // Cada réplica exige SU interruptor para todo (también para un módulo suelto).
      try { activo = await (opts.leerInterruptor || leerInterruptor)(env, dest.interruptor); } catch (e) { return { estado: 'sin_interruptor' }; }
    }
    if (!activo) return { estado: 'apagada' };
    if (opts.modulo && opts.modulo !== 'todos' && !D.moduloPermitido(dest, opts.modulo)) return { estado: 'no_permitido' };
    // Fase A20: `mes` (AAAA-MM, un mes pasado completo) cambia el plan; la etiqueta lo dice.
    // Revisión 02/12/2026: la tanda dice sus días REALES (planTanda), no lo que se pidió («2026-09-31» no existe).
    const tanda = opts.mes && (opts.desde || opts.hasta) ? planTanda(opts.mes, opts.desde, opts.hasta, opts.ahora) : null;
    const etiqueta = opts.diaPrueba ? 'Ejecutar ahora (prueba de un día, ' + opts.diaPrueba + ')' : 'Ejecutar ahora' + (opts.mes ? ' (mes ' + opts.mes + (tanda ? ', ' + tanda[0].desde + ' a ' + tanda[0].hasta : opts.desde ? ', ' + opts.desde + ' a ' + opts.hasta : '') + ')' : '');
    const correrFlujo = (extra) => correrUnaVez(Object.assign({
      db: opts.db, env, ahora: opts.ahora, reloj: opts.reloj, fetchImpl: opts.fetchImpl, logEvent: opts.logEvent,
      franja: 'manual ' + new Date().toISOString() + dest.sufijoFranja, etiqueta, actor: opts.actor, maxConsultas: opts.maxConsultas, mes: opts.mes, desde: opts.desde, hasta: opts.hasta, destino: dest, dormir: opts.dormir,
    }, extra || {}));
    const LIA = require('./wolkvox-lineas-internas'); // Pedido de Edwin (04/12/2026): «lineas_internas» en la lista
    if (opts.modulo === 'todos') {
      // Fase A20: el Flujo y luego cada módulo encendido, en el orden de MODULOS (flujo_hora completa
      // el AHT del Flujo, por eso va después). Lo apagado se salta. La primera falla detiene el resto.
      const M = require('./wolkvox-modulos');
      let lista, valorLista;
      try { valorLista = await (opts.leerValor || leerValor)(env, dest.modulos); lista = M.modulosDe(valorLista); } catch (e) { return { estado: 'sin_interruptor' }; }
      const out = { estado: 'ok', consultas: 0, meses: [], partes: [] };
      // Fase N3b: en ORLANT el Flujo también necesita «flujo» en la lista.
      const pasos = [['flujo', activo && D.flujoEnLista(dest, valorLista)]].concat(Object.keys(M.MODULOS).filter((n) => D.moduloPermitido(dest, n)).map((n) => [n, lista.includes(n)]));
      let previo = false;
      for (const [nombre, encendido] of pasos) {
        if (!encendido) { out.partes.push({ modulo: nombre, estado: 'apagado' }); continue; }
        if (previo && dest.esperaEntreConsultasMs) await (opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms))))(dest.esperaEntreConsultasMs); // Fase N15
        previo = true;
        const li = LIA.enLista(dest, valorLista);
        const r = nombre === 'flujo' ? await correrFlujo({ lineasInternas: li })
          : await M.correrModulo(nombre, { lineasInternas: li, db: opts.db, env, ahora: opts.ahora, reloj: opts.reloj, mes: opts.mes, fetchImpl: opts.fetchImpl, logEvent: opts.logEvent, etiqueta, actor: opts.actor, destino: dest, dormir: opts.dormir, desde: opts.desde, hasta: opts.hasta });
        out.consultas += r.consultas || 0;
        out.partes.push({ modulo: nombre, estado: r.estado, consultas: r.consultas || 0, meses: r.meses, error: r.error || null, detalle: r.detalle });
        if (r.estado !== 'ok') { out.estado = out.partes.some((p) => p.estado === 'ok') ? 'parcial' : r.estado; out.error = r.error || r.estado; break; }
      }
      out.detalle = out.partes.map((p) => p.modulo + ': ' + p.estado).join(' · ');
      return out;
    }
    if (opts.modulo && opts.modulo !== 'flujo') {
      // Un módulo suelto: tiene que estar en la lista de módulos de la réplica.
      const M = require('./wolkvox-modulos');
      let lista, valorMod;
      try { valorMod = await (opts.leerValor || leerValor)(env, dest.modulos); lista = M.modulosDe(valorMod); } catch (e) { return { estado: 'sin_interruptor' }; }
      // Ocupación de WhatsApp (07/12/2026): sin interruptor propio; vale si está encendido el módulo que baja su reporte.
      const requerido = (M.MODULOS[opts.modulo] && M.MODULOS[opts.modulo].conModulo) || opts.modulo;
      // Revisión B4 (14/12/2026): lo apagado es el módulo (el interruptor está en 1); la ruta lo dice así.
      if (!lista.includes(requerido)) return { estado: 'apagada', porModulo: requerido };
      return await M.correrModulo(opts.modulo, { lineasInternas: LIA.enLista(dest, valorMod), db: opts.db, env, ahora: opts.ahora, reloj: opts.reloj, mes: opts.mes, fetchImpl: opts.fetchImpl, logEvent: opts.logEvent, etiqueta, actor: opts.actor, destino: dest, dormir: opts.dormir, desde: opts.desde, hasta: opts.hasta });
    }
    if (!activo) return { estado: 'apagada' };
    if (dest.flujoPorModulos) {
      // Fase N3b: en la réplica de ORLANT el Flujo suelto también exige «flujo» en su lista.
      let valorLista;
      try { valorLista = await (opts.leerValor || leerValor)(env, dest.modulos); } catch (e) { return { estado: 'sin_interruptor' }; }
      if (!D.flujoEnLista(dest, valorLista)) return { estado: 'apagada', porLista: true };
      // Fase N24: el Flujo suelto avisa en el Historial si deja días sin AHT (no hay `cdr` después en esta corrida).
      return await correrFlujo({ lineasInternas: LIA.enLista(dest, valorLista), avisarAhtPendiente: true });
    }
    return await correrFlujo();
  } finally {
    _enCurso = false;
  }
}

// ── Programador: revisa cada minuto si toca una franja ──
// deps (pruebas): { reloj, leerInterruptor, fetchImpl, logEvent, env, cadaMs }
function iniciar(db, deps) {
  deps = deps || {};
  cerrarHuerfanas(db, deps.logEvent); // B2: lo que quedó «corriendo» de un proceso anterior
  const env = deps.env || process.env;
  const reloj = deps.reloj || (() => new Date());
  const leer = deps.leerInterruptor || leerInterruptor;
  const revisadas = new Set();
  // Revisión B3 (14/12/2026): la franja que llega mientras corre un «Ejecutar ahora» (o un hueco) ya no se pierde sin
  // rastro. Queda pendiente (una por reloj) y corre al liberarse, si sigue siendo el mismo día de Colombia (el plan es
  // el mismo: «ayer» no cambia), con aviso en el Historial. Si ya cambió el día, o ya empezó otra franja del mismo
  // reloj, queda «saltada» en el Historial.
  const pendientes = { base: null, orl: null };
  async function tick() {
    const ahora = reloj();
    // Fase N12: dos relojes. El de siempre (00:05, 7:00, 13:00) para el MOBILIZE real y Aurora; el del ORLANT real
    // aparte. Fase N22 (Edwin, 01/12/2026): el del ORLANT real es solo las 7:00 (`horasProgramadas`), con el día
    // anterior completo. Cada uno se revisa una sola vez por franja.
    const orl = D.DESTINOS.orlant_real;
    let fb = franjaActual(ahora);
    let f2 = franjaActual(ahora, orl.horasProgramadas || HORAS_CADA_2H);
    let tocaBase = !!fb && !revisadas.has(fb);
    let toca2h = !!f2 && !revisadas.has('2h ' + f2);
    if (_enCurso) {
      if (tocaBase) pendientes.base = fb; // B3
      if (toca2h) pendientes.orl = f2;
      return null;
    }
    const recuperadas = {};
    for (const k of ['base', 'orl']) {
      const pend = pendientes[k];
      if (!pend) continue;
      pendientes[k] = null;
      const actual = k === 'base' ? (tocaBase ? fb : null) : (toca2h ? f2 : null);
      if (actual === pend || revisadas.has(k === 'base' ? pend : '2h ' + pend)) continue;
      if (actual || pend.slice(0, 10) !== fechaLimitesHoyColombia(ahora)) {
        _logHistorial(deps.logEvent, 'Programador · franja ' + pend + ' saltada: llegó con un «Ejecutar ahora» en curso y ' + (actual ? 'ya empezó la franja ' + actual : 'ya cambió el día') + '; no se recupera');
        continue;
      }
      recuperadas[k] = pend;
      if (k === 'base') { fb = pend; tocaBase = true; } else { f2 = pend; toca2h = true; }
      _logHistorial(deps.logEvent, 'Programador · franja ' + pend + ' corrida tarde: a su hora había un «Ejecutar ahora» en curso');
    }
    if (!tocaBase && !toca2h) return null;
    if (tocaBase) revisadas.add(fb); // una sola revision por franja, este o no encendida
    if (toca2h) revisadas.add('2h ' + f2);
    while (revisadas.size > 40) revisadas.delete(revisadas.values().next().value);
    // Deuda técnica (05/12/2026): esta lectura de la base estaba fuera del try de abajo; si fallaba (p. ej. la base
    // ocupada), la promesa quedaba rechazada sin capturar y Node 24 cerraba el servidor. Ahora se anota y la franja se
    // vuelve a revisar al minuto siguiente (aún no se consultó nada a Wolkvox, y la franja sigue corriendo una vez).
    let corrBase;
    try {
      corrBase = tocaBase && !franjaYaCorrida(db, fb);
    } catch (e) {
      if (tocaBase) revisadas.delete(fb);
      if (toca2h) revisadas.delete('2h ' + f2);
      if (recuperadas.base) pendientes.base = recuperadas.base; // B3: una franja recuperada se vuelve a intentar
      if (recuperadas.orl) pendientes.orl = recuperadas.orl;
      console.error('[wolkvox-auto] no se pudo revisar la franja (' + (e && e.name ? String(e.name).slice(0, 60) : 'error') + '); se reintenta en el próximo minuto');
      return null;
    }
    // Fase N22: una vez al día; si la franja ya quedó (reinicio por deploy dentro de la hora), cada reporte responde
    // «ya_corrida» sin consultar (INSERT OR IGNORE de su franja).
    const corrOrl = toca2h;
    if (!corrBase && !corrOrl) return null;
    _enCurso = true;
    try {
      let r = null;
      // Revisión B1 (14/12/2026): cada destino en su propio try. Un error que no es de Wolkvox (la base ocupada, el
      // disco lleno, un fallo del código) en uno ya no cancela los que siguen: se anota en el Historial (sin datos)
      // y se sigue. Los errores de Wolkvox no llegan aquí (cada corrida los maneja y para sin insistir).
      const paso = async (clave, fn) => {
        try {
          return await fn();
        } catch (e) {
          const cod = e && (e.code || e.name) ? String(e.code || e.name).slice(0, 60) : 'error';
          const dest = D.DESTINOS[clave];
          _logHistorial(deps.logEvent, 'Programador · ' + (dest ? dest.campana : clave) + ' · error interno (' + cod + '): no se completó; se siguió con los siguientes destinos');
          return null;
        }
      };
      // Fase W10: ya no hay réplica de MOBILIZE (ni su interruptor WOLKVOX_AUTO_ACTIVO, ni su lista
      // WOLKVOX_AUTO_MODULOS, ni el login por agent_7). Cada destino lee SU interruptor; apagado: no deja rastro.
      // Fase A24: el MOBILIZE real, con su propio interruptor.
      // B6a: `reloj` va hasta cada consulta (el tope del día con la hora en que se hace); `ahora` sigue para el plan.
      if (corrBase) r = await paso('real', () => correrReal({ db, env, ahora, reloj, franja: fb, deps, leer }));
      // Fase N6 / N12: la réplica de ORLANT, cada 2 horas, con SU interruptor (apagada: no deja rastro).
      // Fase N15 (Edwin, 01/12/2026): el ORLANT REAL (ya no la réplica), con el mismo interruptor y lista.
      if (corrOrl) await paso('orlant_real', () => correrReplicaInterna('orlant_real', { db, env, ahora, reloj, franja: f2, deps, leer }));
      // Fase AUR1: la Aurora REAL, con el reloj del ORLANT real (7:00, día anterior) y SU interruptor (apagada: no deja
      // rastro). Va después del ORLANT real y antes de la réplica de Aurora: nunca dos consultas a la vez.
      if (corrOrl) await paso('aurora_real', () => correrReplicaInterna('aurora_real', { db, env, ahora, reloj, franja: f2, deps, leer }));
      // HLM real (09/12/2026): después del ORLANT real y de la Aurora real, una sede detrás de la otra, con SU interruptor
      // (WOLKVOX_HLM_REAL_ACTIVO; apagado: no deja rastro). Un 403 en Castilla también para la Sede 33 ese día.
      if (corrOrl) await paso('hlm_castilla', () => correrReplicaInterna('hlm_castilla', { db, env, ahora, reloj, franja: f2, deps, leer }));
      if (corrOrl) await paso('hlm_sede33', () => correrReplicaInterna('hlm_sede33', { db, env, ahora, reloj, franja: f2, deps, leer }));
      // Infondo, Clínica Bivett y Consultorio Dr. Julián Molano (21/12/2026): después de HLM, cada una con SU token, interruptor y lista (apagada: sin rastro).
      if (corrOrl) await paso('infondo_real', () => correrReplicaInterna('infondo_real', { db, env, ahora, reloj, franja: f2, deps, leer }));
      if (corrOrl) await paso('bivett_real', () => correrReplicaInterna('bivett_real', { db, env, ahora, reloj, franja: f2, deps, leer }));
      if (corrOrl) await paso('molano_real', () => correrReplicaInterna('molano_real', { db, env, ahora, reloj, franja: f2, deps, leer }));
      // Fase AU2: la réplica de Aurora, con SU interruptor y SU lista (apagada: no deja rastro).
      if (corrBase) await paso('aurora_replica', () => correrReplicaInterna('aurora_replica', { db, env, ahora, reloj, franja: fb, deps, leer }));
      return r;
    } catch (e) {
      console.error('[wolkvox-auto] error inesperado en la corrida (' + (e && e.name ? String(e.name).slice(0, 60) : 'error') + ')');
      return null;
    } finally {
      _enCurso = false;
    }
  }
  // Nunca una promesa rechazada sin capturar (en Node 24 cierra el servidor): cualquier error se anota.
  const t = setInterval(() => {
    tick().catch((e) => console.error('[wolkvox-auto] error al revisar la franja (' + (e && e.name ? String(e.name).slice(0, 60) : 'error') + ')'));
  }, deps.cadaMs || 60 * 1000);
  t.unref();
  return { detener: () => clearInterval(t), tick };
}

// ── Fase A24 (20/11/2026): el MOBILIZE real ──
// Solo desde el programador (nunca «Ejecutar ahora»). Antes del corte (2026-11, Fase A29) no hay nada que pedir:
// no lee SSM ni deja rastro. Después: SOLO si WOLKVOX_REAL_ACTIVO es exactamente «1» (leído fresco);
// sin el parámetro, con otro valor o si SSM falla, no corre ni deja rastro. Primero el Flujo y después
// los módulos de WOLKVOX_REAL_MODULOS, en el orden de MODULOS (flujo_hora completa el AHT del Flujo).
async function correrReal({ db, env, ahora, reloj, franja, deps, leer }) {
  const real = D.DESTINOS.real;
  if (!planDe({ ahora, destino: real }).length) return null;
  let activo = false;
  try { activo = (await leer(env, real.interruptor)) === true; } catch (e) { activo = false; }
  if (!activo) return null;
  const fr = franja + real.sufijoFranja;
  const r = await correrUnaVez({ db, env, ahora, reloj, franja: fr, destino: real, fetchImpl: deps.fetchImpl, logEvent: deps.logEvent });
  const M = require('./wolkvox-modulos');
  const nuevo = (r.meses || []).find((m) => m.aunSinDatos); // 31/12/2026: el mes en curso, todavía sin llamadas (_pedir, wolkvox-modulos.js)
  let mods = [];
  try { mods = M.modulosDe(await (deps.leerValor || leerValor)(env, real.modulos)); } catch (e) { mods = []; }
  for (const m of Object.keys(M.MODULOS).filter((n) => mods.includes(n))) {
    await M.correrModulo(m, { db, env, ahora, reloj, franja: fr, destino: real, fetchImpl: deps.fetchImpl, logEvent: deps.logEvent, mesSinDatos: nuevo ? nuevo.mes : null });
  }
  return r;
}

// ── Fase N6 (autorización escrita del usuario, 23/11/2026): la réplica «ORLANT PRUEBAS API» ──
// Mismas franjas que MOBILIZE. SOLO si WOLKVOX_ORLANT_AUTO_ACTIVO es exactamente «1» (leído fresco);
// sin el parámetro, con otro valor o si SSM falla, no corre ni deja rastro. Primero el Flujo y después
// los módulos de WOLKVOX_ORLANT_AUTO_MODULOS que estén autorizados para ORLANT, en el orden de MODULOS.
// Su propio token y su propio contador del día (operación ORLANT). Nunca el ORLANT real.
async function correrReplicaOrlant(args) { return correrReplicaInterna('orlant_replica', args); }
// Fase AU2: lo mismo para cualquier réplica interna con interruptor y lista propios (ORLANT y Aurora).
async function correrReplicaInterna(clave, { db, env, ahora, reloj, franja, deps, leer }) {
  const dest = D.DESTINOS[clave];
  // Fase N15: al primer 403 (o 401/429) del día, no se vuelve a consultar hasta mañana (sin insistir).
  if (dest.pararEn403 && hubo403Hoy(db, dest, ahora)) return null;
  let activo = false;
  try { activo = (await leer(env, dest.interruptor)) === true; } catch (e) { activo = false; }
  if (!activo) return null;
  const fr = franja + dest.sufijoFranja;
  const M = require('./wolkvox-modulos');
  // Fase N3b: el Flujo (skill_1) también va por la lista: solo con «flujo» en WOLKVOX_ORLANT_AUTO_MODULOS.
  // Si la lista no se puede leer, no corre nada (ni el Flujo).
  let valor, leida = true;
  try { valor = await (deps.leerValor || leerValor)(env, dest.modulos); } catch (e) { leida = false; }
  if (!leida) return null;
  const mods = M.modulosDe(valor);
  const lineasInternas = require('./wolkvox-lineas-internas').enLista(dest, valor); // Pedido de Edwin (04/12/2026)
  let r = null;
  const espera = Number(dest.esperaEntreConsultasMs) || 0; // Fase N12: 5 s también entre un reporte y el siguiente
  const dormir = deps.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  let antes = false;
  const bloqueo = (x) => dest.pararEn403 && x && ERRORES_PARAR.includes(x.error); // Fase N15
  if (D.flujoEnLista(dest, valor)) { r = await correrUnaVez({ lineasInternas, db, env, ahora, reloj, franja: fr, destino: dest, fetchImpl: deps.fetchImpl, logEvent: deps.logEvent, dormir: deps.dormir, programada: true }); antes = true; if (bloqueo(r)) return r; }
  for (const m of Object.keys(M.MODULOS).filter((n) => mods.includes(n) && D.moduloPermitido(dest, n))) {
    if (espera && antes) await dormir(espera);
    const rm = await M.correrModulo(m, { lineasInternas, db, env, ahora, reloj, franja: fr, destino: dest, fetchImpl: deps.fetchImpl, logEvent: deps.logEvent, dormir: deps.dormir, programada: true });
    antes = true;
    if (bloqueo(rm)) break;
  }
  return r;
}

// Fase N15 (regla de Edwin, 01/12/2026): al primer 403 se para sin insistir. 401/403 = «autorizacion», 429 =
// «limite_wolkvox». Un destino con `pararEn403` no vuelve a consultar en el resto del día (hora Colombia).
const ERRORES_PARAR = ['autorizacion', 'limite_wolkvox'];
function hubo403Hoy(db, dest, ahora) {
  asegurarTablas(db);
  const hoy = fechaLimitesHoyColombia(ahora);
  const inicioDia = hoy + 'T05:00:00.000Z'; // 00:00 de Colombia en UTC
  // Programadas: la franja empieza con el día de Colombia. «Ejecutar ahora»: franja «manual …», por la hora de inicio.
  return !!db.prepare("SELECT 1 FROM wolkvox_auto_corridas WHERE franja LIKE ? AND (franja LIKE ? OR (franja LIKE 'manual %' AND inicio >= ?)) AND (detalle LIKE '%error autorizacion%' OR detalle LIKE '%error limite_wolkvox%') LIMIT 1").get('%' + (dest.sufijo403 || dest.sufijoFranja) + '%', hoy + ' %', inicioDia); // HLM: las dos sedes comparten el token
}

// ── Fase A30 (20/11/2026): llenar a mano un HUECO del MOBILIZE real ──
// Autorización escrita del usuario (20/11/2026, CLAUDE.md). Solo (mes, pestaña) de D.HUECOS_REAL; solo
// si la pestaña del real no tiene ninguna fila en ese mes (antes de consultar y justo antes de escribir);
// una sola vez por pestaña (franja «hueco real AAAA-MM <pestaña>»); exige WOLKVOX_REAL_ACTIVO=1 leído
// fresco; mismo candado que el programador y «Ejecutar ahora». Orden: Flujo y después los módulos en el
// orden de MODULOS (flujo_hora completa el AHT solo si el Flujo del mes vino entero de la API). La primera
// falla detiene el resto. Respaldo, cuenta de pruebas fuera y skills mapeadas: los de siempre.
async function rellenarHuecoReal(opts) {
  if (_enCurso) return { estado: 'ocupada' };
  _enCurso = true;
  try {
    const { db, mes } = opts;
    const env = opts.env || process.env;
    const real = D.DESTINOS.real;
    const lista = Object.prototype.hasOwnProperty.call(D.HUECOS_REAL, mes) ? D.HUECOS_REAL[mes] : null;
    if (!lista) return { estado: 'no_permitido' };
    let activo = false;
    try { activo = (await (opts.leerInterruptor || leerInterruptor)(env, real.interruptor)) === true; } catch (e) { return { estado: 'sin_interruptor' }; }
    if (!activo) return { estado: 'apagada' };
    const M = require('./wolkvox-modulos');
    const orden = ['flujo'].concat(Object.keys(M.MODULOS)).filter((n) => lista.includes(n));
    const etiqueta = 'Hueco del real (mes ' + mes + ')';
    const franja = 'hueco real ' + mes;
    const out = { estado: 'ok', consultas: 0, partes: [] };
    for (const nombre of orden) {
      const ya = D.filasEnHueco(db, mes, nombre);
      if (ya) {
        out.partes.push({ modulo: nombre, estado: 'con_datos', consultas: 0, filas: ya });
        _logHistorial(opts.logEvent, etiqueta + ' · ' + real.campana + ' · ' + nombre + ' · ya tiene ' + ya + ' filas, no se toca · 0 consultas', opts.actor);
        continue;
      }
      const base = { db, env, ahora: opts.ahora, reloj: opts.reloj, mes, fetchImpl: opts.fetchImpl, logEvent: opts.logEvent, etiqueta, actor: opts.actor, destino: real, huecoReal: nombre };
      const r = nombre === 'flujo'
        ? await correrUnaVez(Object.assign({ franja: franja + ' flujo' }, base))
        : await M.correrModulo(nombre, Object.assign({ franja }, base));
      out.consultas += r.consultas || 0;
      out.partes.push({ modulo: nombre, estado: r.estado, consultas: r.consultas || 0, meses: r.meses, error: r.error || null, detalle: r.detalle });
      if (r.estado !== 'ok' && r.estado !== 'ya_corrida') { out.estado = out.partes.some((p) => p.estado === 'ok') ? 'parcial' : r.estado; out.error = r.error || r.estado; break; }
    }
    out.detalle = out.partes.map((p) => p.modulo + ': ' + p.estado).join(' · ');
    return out;
  } finally {
    _enCurso = false;
  }
}

// ── Backfill de meses anteriores al corte (autorización escrita del usuario, 14/12/2026) ──
// Solo «Ejecutar ahora» de un administrador, solo (destino, mes, módulo) de la lista cerrada D.BACKFILL, y solo las
// pestañas SIN ninguna fila de ese mes al empezar (foto inicial); justo antes de escribir se vuelve a mirar que nadie
// haya cargado algo a mano. Exige el interruptor del destino y que el módulo esté en su lista de SSM (como «Ejecutar
// ahora»). Una vez por día y módulo (franja «backfill AAAA-MM <hoy> …»). 5 s entre consultas, al primer error se para,
// respaldo, datos sensibles descartados en memoria y tope del día: los de siempre. Sin líneas internas.
async function rellenarBackfill(opts) {
  if (_enCurso) return { estado: 'ocupada' };
  _enCurso = true;
  try {
    const { db, mes } = opts;
    const env = opts.env || process.env;
    const dest = D.destino(opts.destino);
    if (!D.backfillPermitido(dest, mes) || !planMes(mes, opts.ahora)) return { estado: 'no_permitido' };
    const todos = D.modulosBackfill(dest, mes);
    const pedidos = !opts.modulo || opts.modulo === 'todos' ? todos : todos.includes(opts.modulo) ? [opts.modulo] : null;
    if (!pedidos) return { estado: 'no_permitido' };
    if (dest.pararEn403 && hubo403Hoy(db, dest, opts.ahora)) return { estado: 'bloqueada_403' };
    let activo = false, valor;
    try { activo = (await (opts.leerInterruptor || leerInterruptor)(env, dest.interruptor)) === true; } catch (e) { return { estado: 'sin_interruptor' }; }
    if (!activo) return { estado: 'apagada' };
    try { valor = await (opts.leerValor || leerValor)(env, dest.modulos); } catch (e) { return { estado: 'sin_interruptor' }; }
    const M = require('./wolkvox-modulos');
    const lista = M.modulosDe(valor);
    const encendido = (n) => (n === 'flujo' ? D.flujoEnLista(dest, valor) : lista.includes((M.MODULOS[n] && M.MODULOS[n].conModulo) || n));
    const orden = ['flujo'].concat(Object.keys(M.MODULOS)).filter((n) => pedidos.includes(n));
    const conDatos = {};
    for (const n of orden) conDatos[n] = D.filasEnBackfill(db, dest, mes, n); // foto inicial: con cualquier fila, no se toca
    // Infondo y Clínica Bivett (28/12/2026): un mes con su entrada ya guardada se vuelve a pedir una vez, y solo pidiendo `cdr`, para agregarle la salida.
    const recargaSalida = opts.modulo === 'cdr' && conDatos.cdr > 0 && D.faltaSalida(db, dest, mes);
    const etiqueta = 'Backfill (mes ' + mes + ')';
    const franja = 'backfill ' + mes + ' ' + fechaLimitesHoyColombia(opts.ahora) + dest.sufijoFranja;
    const dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
    const out = { estado: 'ok', consultas: 0, partes: [] };
    let previo = false;
    for (const nombre of orden) {
      const agrega = nombre === 'cdr' && recargaSalida;
      if (conDatos[nombre] && !agrega) {
        out.partes.push({ modulo: nombre, estado: 'con_datos', consultas: 0, filas: conDatos[nombre] });
        _logHistorial(opts.logEvent, etiqueta + ' · ' + dest.campana + ' · ' + nombre + ' · ya tiene ' + conDatos[nombre] + ' filas de ' + mes + ', no se toca · 0 consultas', opts.actor);
        continue;
      }
      if (!encendido(nombre)) { out.partes.push({ modulo: nombre, estado: 'apagado', consultas: 0 }); continue; }
      if (previo && dest.esperaEntreConsultasMs) await dormir(dest.esperaEntreConsultasMs);
      previo = true;
      const base = { db, env, ahora: opts.ahora, reloj: opts.reloj, mes, fetchImpl: opts.fetchImpl, logEvent: opts.logEvent, etiqueta: agrega ? 'Salida (mes ' + mes + ')' : etiqueta, actor: opts.actor, destino: dest, backfill: nombre, recargaSalida: agrega, dormir: opts.dormir };
      const r = nombre === 'flujo'
        ? await correrUnaVez(Object.assign({ franja: franja + ' flujo' }, base))
        : await M.correrModulo(nombre, Object.assign({ franja }, base));
      out.consultas += r.consultas || 0;
      out.partes.push({ modulo: nombre, estado: r.estado, consultas: r.consultas || 0, meses: r.meses, error: r.error || null, detalle: r.detalle });
      if (r.estado !== 'ok' && r.estado !== 'ya_corrida') { out.estado = out.partes.some((p) => p.estado === 'ok') ? 'parcial' : r.estado; out.error = r.error || r.estado; break; }
    }
    out.detalle = out.partes.map((p) => p.modulo + ': ' + p.estado).join(' · ');
    return out;
  } finally {
    _enCurso = false;
  }
}

// ── Recuperar colas que la carga dejaba fuera (autorizaciones escritas del usuario, 29/12/2026) ──
// Solo D.RECUPERAR_COLA (lista cerrada). Común a las dos: exige el interruptor, 5 s entre consultas, nunca más de las autorizadas, sin reintentos (a la
// primera falla se para) y una vez por día. Guarda ÚNICAMENTE las filas de esas colas; las demás, y las llamadas, no se tocan.
const _propia = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);
async function _recuperar(opts, cual, { paso, etiqueta, antes, hacer }) {
  if (_enCurso) return { estado: 'ocupada' };
  _enCurso = true;
  try {
    const { db } = opts, env = opts.env || process.env, dest = D.destino(opts.destino);
    const r = _propia(_propia(D.RECUPERAR_COLA, dest.clave), cual);
    if (!r) return { estado: 'no_permitido' };
    if (hubo403Hoy(db, dest, opts.ahora)) return { estado: 'bloqueada_403' };
    let activo = false;
    try { activo = (await (opts.leerInterruptor || leerInterruptor)(env, dest.interruptor)) === true; } catch (e) { return { estado: 'sin_interruptor' }; }
    if (!activo) return { estado: 'apagada' };
    const no = antes(db, dest, r);
    if (no) return Object.assign({ consultas: 0 }, no);
    const reloj = opts.reloj || (() => opts.ahora || new Date()), dormir = opts.dormir || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
    // Una vez por día, haya salido bien o mal. «manual»: un 403 aquí también para lo demás del día (hubo403Hoy).
    const franja = 'manual recuperar ' + cual + (paso ? ' ' + paso : '') + ' ' + fechaLimitesHoyColombia(opts.ahora) + dest.sufijoFranja;
    if (db.prepare('INSERT OR IGNORE INTO wolkvox_auto_corridas (franja, inicio, estado) VALUES (?, ?, ?)').run(franja, new Date().toISOString(), 'corriendo').changes === 0) return { estado: 'ya_corrida', consultas: 0 };
    const out = { estado: 'ok', consultas: 0, partes: [], error: null };
    const pedir = async (api, d1, d2) => {
      if (out.consultas >= r.maxConsultas) throw new wv.WolkvoxError('tope', 'No se piden más consultas de las autorizadas');
      if (out.consultas) await dormir(5000);
      out.consultas++;
      try {
        return (await wv.consultarReporte({ db, operacion: dest.operacion, api, env, ahora: reloj(), fetchImpl: opts.fetchImpl, dateIni: wv.fechaWolkvox(d1, '00:00:00'), dateEnd: wv.fechaWolkvox(d2, '23:59:59') })).cuerpo;
      } catch (e) {
        if (e instanceof wv.WolkvoxError && e.httpStatus === 404 && SIN_REGISTROS.test(e.wolkvoxMsg || '')) return { data: [] };
        throw e;
      }
    };
    try {
      await hacer({ db, dest, r, out, pedir });
    } catch (e) {
      const deWolkvox = e instanceof wv.WolkvoxError;
      if (!deWolkvox) console.error('[wolkvox-auto] recuperar ' + cual + ':', e && e.message);
      out.estado = out.partes.length ? 'parcial' : 'error'; out.error = deWolkvox ? e.codigo : 'interno';
      out.partes.push('error ' + out.error + (e && e.httpStatus ? ' ' + e.httpStatus : '') + ', sin reintento');
    }
    out.detalle = etiqueta(r) + ' · ' + dest.campana + ' · ' + out.partes.join(' · ') + ' · ' + out.consultas + ' consultas';
    db.prepare('UPDATE wolkvox_auto_corridas SET fin = ?, estado = ?, consultas = ?, detalle = ? WHERE franja = ?').run(new Date().toISOString(), out.estado, out.consultas, out.detalle, franja);
    _logHistorial(opts.logEvent, out.detalle, opts.actor);
    return out;
  } finally {
    _enCurso = false;
  }
}
const _sumas = (filas) => ({ filas: filas.length, recibidos: filas.reduce((a, f) => a + f.totalWhatsapp, 0), contestados: filas.reduce((a, f) => a + f.contestados, 0), abandonados: filas.reduce((a, f) => a + (f.abandonados || 0), 0) });
const _guardarTraficoWa = (db, dest, filas) => require('./trafico-whatsapp').cargarTraficoWhatsapp(db, { campana: dest.campana, archivoNombre: ARCHIVO, cargadoPorNombre: QUIEN, filas }); // con respaldo; el resumen de ORLANT lo rehace él
const _guardarTiemposWa = (db, dest, r, filas, soloSkill) => require('./whatsapp-tiempos').cargarWhatsappTiempos(db, { campana: dest.campana, archivoNombre: 'API Wolkvox (skill_10)', cargadoPorNombre: QUIEN, filas, desde: r.desde, hasta: r.hasta, soloSkill });

// «PACIENTES PARTICULARES» (4324), del 23 al 28/12: 7 consultas. El Tráfico se guarda cuando llegan los seis días.
async function recuperarCola(opts) {
  const C = require('./orlant-colas');
  return _recuperar(opts, 'particulares', {
    etiqueta: (r) => 'Recuperar cola ' + C.PARTICULARES.codigo + ' (' + r.desde + ' a ' + r.hasta + ')',
    antes: (db, dest, r) => {
      const ya = db.prepare('SELECT COUNT(*) AS n FROM trafico_whatsapp WHERE campana = ? AND colaWhatsapp = ? AND fechaInicio >= ? AND fechaInicio <= ?').get(dest.campana, C.PARTICULARES.nombre, r.desde, r.hasta).n;
      return ya ? { estado: 'con_datos', filas: ya } : null;
    },
    hacer: async ({ db, dest, r, out, pedir }) => {
      const filas = [];
      for (const dia of _diasDe(r.mes, Number(r.hasta.slice(8))).filter((d) => d >= r.desde)) for (const f of filasDelDia(await pedir('skill_1', dia, dia), dia).filas) if (C.esParticulares(f.skillName)) filas.push(filaTraficoWhatsapp(f));
      if (filas.length) _guardarTraficoWa(db, dest, filas);
      out.trafico = _sumas(filas);
      out.partes.push('Tráfico de WhatsApp: ' + filas.length + ' filas día-cola (' + out.trafico.recibidos + ' recibidos)');
      const cuerpo = await pedir('skill_10', r.desde, r.hasta);
      const t = require('./wolkvox-modulos').tiemposNivelWhatsapp(Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [], C.esParticulares).filas.filter((f) => f[1] >= r.desde && f[1] <= r.hasta);
      if (t.length) _guardarTiemposWa(db, dest, r, t, C.esParticulares);
      out.tiempos = t.length;
      out.partes.push('Nivel de servicio de WhatsApp: ' + t.length + ' contestadas');
    },
  });
}

// Julio de 2026 de Vestibular (4346) y Tinnitus (4345), que llegaron como «LIBRE»: SIEMPRE por su código. Paso «prueba»: un solo día, que se guarda solo si
// se parece a los chats de la Tipificación y si las demás colas de ese día siguen iguales a las guardadas (así no son chats que ya estén contados en otra).
// Paso «resto»: los demás días con chats de esas colas y, si no falla ninguno, el skill_10 del mes. Si un día falla, quedan guardados los que ya llegaron.
const _codigoCola = (x) => { const v = x && typeof x === 'object' ? _valor(x, ['skill_id']) : undefined; return v === undefined ? '' : String(v).trim(); };
const _conCola = (x, cola) => Object.fromEntries(Object.entries(x).filter(([k]) => k.toLowerCase() !== 'skill_name').concat([['skill_name', cola]])); // la fila, con el nombre de su cola
async function recuperarJulio(opts) {
  const COD = new Map(Object.entries(require('./orlant-colas').LIBRE.codigos)), nombres = [...COD.values()], enLista = nombres.map(() => '?').join(', ');
  const paso = opts.paso === 'resto' ? 'resto' : 'prueba';
  const cargadas = (db, dest, r) => db.prepare(`SELECT colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, serviceLevel5minPct, asaSegundos, ataSegundos, ahtSegundos
    FROM trafico_whatsapp WHERE campana = ? AND colaWhatsapp IN (${enLista}) AND fechaInicio >= ? AND fechaInicio <= ?`).all(dest.campana, ...nombres, r.desde, r.hasta);
  const chatsPorDia = (db, dest, r) => { // día -> { código: chats de la Tipificación }
    const m = new Map();
    for (const x of db.prepare(`SELECT substr(fecha, 1, 10) AS dia, TRIM(skillId) AS codigo, COUNT(*) AS n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' AND TRIM(skillId) IN (${enLista}) AND fecha >= ? AND fecha <= ? GROUP BY 1, 2 ORDER BY 1`)
      .all(dest.campana, ...COD.keys(), r.desde, r.hasta)) m.set(x.dia, Object.assign(m.get(x.dia) || {}, { [x.codigo]: x.n }));
    return m;
  };
  const deLasColas = (cuerpo, dia) => { // skill_1 de un día -> las filas de Tráfico de esos dos códigos, con el nombre de su cola
    filasDelDia(cuerpo, dia); // valida la respuesta
    const m = new Map();
    for (const x of Array.isArray(cuerpo.data) ? cuerpo.data : []) {
      const cola = COD.get(_codigoCola(x)), c = cola ? convertirFila(_conCola(x, cola), dia) : null;
      if (!c || !c.fila || !c.fila.totalLlamadas) continue;
      const f = filaTraficoWhatsapp(c.fila), a = m.get(cola);
      // Dos filas del mismo código en un día: se suman; sus porcentajes no se pueden sumar y quedan sin dato.
      m.set(cola, a ? Object.assign(filaTraficoWhatsapp({ skillName: cola, fecha: dia, totalLlamadas: a.totalWhatsapp + f.totalWhatsapp, contestadas: a.contestados + f.contestados }), { abandonados: (a.abandonados || 0) + (f.abandonados || 0) }) : f);
    }
    return [...m.values()];
  };
  return _recuperar(opts, 'julio', {
    paso,
    etiqueta: () => 'Recuperar julio de 2026 de ' + [...COD.keys()].join(' y ') + ' (' + paso + ')',
    antes: (db, dest, r) => {
      const dias = [...chatsPorDia(db, dest, r).keys()];
      if (!dias.includes(r.diaPrueba) || dias.length > r.maxDias) return { estado: 'no_permitido' };
      const ya = cargadas(db, dest, r);
      if (paso === 'prueba') return ya.length ? { estado: 'con_datos', filas: ya.length } : null;
      if (!ya.some((f) => f.fechaInicio === r.diaPrueba)) return { estado: 'sin_prueba' };
      return dias.every((d) => ya.some((f) => f.fechaInicio === d)) ? { estado: 'con_datos', filas: ya.length } : null;
    },
    hacer: async ({ db, dest, r, out, pedir }) => {
      const chats = chatsPorDia(db, dest, r), fmt = (d) => d.slice(8) + '/' + d.slice(5, 7);
      const dia = (d, filas) => ({ dia: d, colas: [...COD].map(([codigo, cola]) => { const f = filas.find((x) => x.colaWhatsapp === cola); return { cola, recibidos: f ? f.totalWhatsapp : 0, contestados: f ? f.contestados : 0, abandonados: f ? f.abandonados || 0 : 0, chats: chats.get(d)[codigo] || 0 }; }) });
      if (paso === 'prueba') {
        const cuerpo = await pedir('skill_1', r.diaPrueba, r.diaPrueba), filas = deLasColas(cuerpo, r.diaPrueba), x = dia(r.diaPrueba, filas);
        const guardadas = new Map(db.prepare('SELECT colaWhatsapp AS c, totalWhatsapp AS t, contestados AS k FROM trafico_whatsapp WHERE campana = ? AND fechaInicio = ? AND fechaFin = ?').all(dest.campana, r.diaPrueba, r.diaPrueba).map((f) => [f.c, f.t + '/' + f.k]));
        const ahora = new Map(filasDelDia({ data: (cuerpo.data || []).filter((f) => !COD.has(_codigoCola(f))) }, r.diaPrueba).filas.filter((f) => dest.colaTraficoWa(f.skillName)).map(filaTraficoWhatsapp).map((f) => [f.colaWhatsapp, f.totalWhatsapp + '/' + f.contestados]));
        const todas = [...new Set([...guardadas.keys(), ...ahora.keys()])], distintas = todas.filter((c) => guardadas.get(c) !== ahora.get(c));
        const parecido = x.colas.every((c) => c.recibidos > 0 && Math.abs(c.contestados - c.chats) <= Math.max(4, c.chats * 0.25));
        out.prueba = Object.assign(x, { parecido, otrasColas: todas.length, otrasDistintas: distintas.map((c) => ({ cola: c, guardada: guardadas.get(c) || null, ahora: ahora.get(c) || null })) });
        const texto = 'prueba del ' + fmt(r.diaPrueba) + ': ' + x.colas.map((c) => c.cola + ' ' + c.recibidos + ' recibidos, ' + c.contestados + ' contestados y ' + c.chats + ' chats en la Tipificación').join('; ');
        if (!parecido || distintas.length) { out.estado = 'no_coherente'; out.partes.push(texto + (distintas.length ? '; ' + distintas.length + ' colas de ese día no coinciden con lo guardado' : '') + '; no se guardó nada'); return; }
        _guardarTraficoWa(db, dest, filas);
        out.trafico = _sumas(filas);
        out.partes.push(texto + '; las otras ' + todas.length + ' colas de ese día, iguales a lo guardado; se guardó');
        return;
      }
      const ya = cargadas(db, dest, r), faltan = [...chats.keys()].filter((d) => !ya.some((f) => f.fechaInicio === d)), nuevas = [];
      out.dias = [];
      let falla = null;
      for (const d of faltan) {
        try { const f = deLasColas(await pedir('skill_1', d, d), d); nuevas.push(...f); out.dias.push(dia(d, f)); } catch (e) { falla = e; break; }
      }
      // Con las que ya estaban: cargarTraficoWhatsapp reemplaza todo el rango de cada cola que trae.
      if (nuevas.length) _guardarTraficoWa(db, dest, ya.concat(nuevas));
      out.trafico = _sumas(nuevas);
      out.partes.push('Tráfico de WhatsApp: ' + out.dias.length + ' de ' + faltan.length + ' días, ' + nuevas.length + ' filas día-cola (' + out.trafico.recibidos + ' recibidos)');
      if (falla) { out.pendientes = faltan.slice(out.dias.length); out.partes.push('faltan ' + out.pendientes.map(fmt).join(', ')); throw falla; }
      const cuerpo = await pedir('skill_10', r.desde, r.hasta), data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
      const t = require('./wolkvox-modulos').tiemposNivelWhatsapp(data.filter((x) => COD.has(_codigoCola(x))).map((x) => _conCola(x, COD.get(_codigoCola(x)))), (n) => nombres.includes(n)).filas.filter((f) => f[1] >= r.desde && f[1] <= r.hasta);
      out.tiempos = t.length;
      out.tiemposPorCola = nombres.map((n) => ({ cola: n, contestadas: t.filter((f) => f[0] === n).length }));
      if (!t.length) { // sin el código no se puede saber de qué cola es cada una: no se guarda (se dicen solo los nombres de los campos)
        out.estado = 'parcial'; out.error = 'sin_codigo'; out.campos = data.length ? Object.keys(data[0]).slice(0, 40) : [];
        out.partes.push('Nivel de servicio de WhatsApp: ninguna contestada con esos códigos, no se guardó'); return;
      }
      _guardarTiemposWa(db, dest, r, t, (n) => nombres.includes(n));
      out.partes.push('Nivel de servicio de WhatsApp: ' + out.tiemposPorCola.map((x) => x.cola + ' ' + x.contestadas).join(', ') + ' contestadas');
    },
  });
}

// Para /wolkvox/estado (solo admin): horarios, interruptor al arrancar y la última corrida DEL DESTINO.
// Fase W10: siempre de un destino (el MOBILIZE real o una réplica); sin destino, D.destino lanza.
function estado(db, env, destino) {
  env = env || process.env;
  const d = D.destino(destino);
  asegurarTablas(db);
  // «%MOBILIZE · %» no coincide con «… PRUEBAS API · …»: cada destino ve solo SUS corridas.
  const ultima = db.prepare('SELECT franja, inicio, fin, estado, consultas, detalle FROM wolkvox_auto_corridas WHERE detalle LIKE ? ORDER BY inicio DESC LIMIT 1').get('%' + d.campana + ' · %') || null;
  return {
    horariosColombia: (d.horasProgramadas || (d.cadaDosHoras ? HORAS_CADA_2H : HORAS_COLOMBIA)).map((h) => String(h).padStart(2, '0') + (h === 0 ? ':0' + MINUTO_MEDIANOCHE : ':00')),
    reporte: API, campana: d.campana, interruptor: d.interruptor, listaModulos: d.modulos,
    modulosPermitidos: d.modulosPermitidos ? d.modulosPermitidos.slice() : null,
    desdeMes: d.desdeMes || null,
    activoAlArrancar: _activo(env[d.interruptor]), ultimaCorrida: ultima,
  };
}

module.exports = {
  OPERACION, API, HORAS_COLOMBIA, HORAS_CADA_2H, planDia, planTanda, planDiaPrueba, hubo403Hoy, filaTraficoWhatsapp, rangoEscritura, ARCHIVO, QUIEN, ACCION_HISTORIAL, MAX_CONSULTAS_POR_CORRIDA,
  horaColombia, franjaActual, plan, convertirFila, filasDelDia, aPorcentaje, aSegundos, aEntero,
  asegurarTablas, franjaYaCorrida, ultimaCorrida, planMes, planDe, MESES_ATRAS_MAX, leerInterruptor, correrUnaVez, iniciar, estado, ejecutarAhora,
  leerValor, SIN_REGISTROS, AUN_SIN_DATOS, correrReal, rellenarHuecoReal, rellenarBackfill, recuperarCola, recuperarJulio, correrReplicaOrlant, correrReplicaInterna,
  cerrarCorridaCaida, cerrarHuerfanas, campanaDeFranja, // B2 (14/12/2026)
  relojDe, enCurso, // B6a y B6b (14/12/2026)
};
