// wolkvox.js — Fase W2 (docs/plan-api-wolkvox.md): cliente de la API de Wolkvox, SOLO en el
// servidor. Por operación (Fase N5): cada operación tiene su token, su servidor y su contador
// de consultas del día (el límite de 3000 es por token).
//
// Reglas:
//  - El token y el servidor salen de process.env (WOLKVOX_<OPERACION>_TOKEN y
//    WOLKVOX_<OPERACION>_SERVIDOR). En produccion los pone ahi bootstrap.js desde AWS SSM
//    (secrets.js). En local (NODE_ENV=development) se pueden leer de un archivo ignorado por git,
//    server/data/wolkvox.local.env. En pruebas (NODE_ENV=test) nunca se lee ese archivo y nunca
//    se llama a la red: hay que inyectar `fetchImpl` y las credenciales.
//  - El token va SOLO en el encabezado `wolkvox-token`. Nunca se registra la URL, el token, el
//    servidor ni el cuerpo de la respuesta; los errores son textos fijos.
//  - Tiempo maximo de espera por consulta, fechas AAAAMMDDHHMMSS dentro del MISMO mes (lo exige
//    la API), y un contador de consultas por dia (hora Colombia) con un tope propio menor que el
//    limite de la licencia (3000 por dia por token), para dejar margen a las pruebas de Postman.
'use strict';

const fs = require('fs');
const path = require('path');
const { fechaLimitesHoyColombia } = require('./fecha-limites');

const LIMITE_LICENCIA_DIA = 3000;
const TOPE_POR_DEFECTO = 2800;
const TIEMPO_MAXIMO_POR_DEFECTO_MS = 30000;
const ARCHIVO_LOCAL = path.join(__dirname, 'data', 'wolkvox.local.env');

// Reportes que el cliente sabe pedir (se agregan uno por uno en las fases W3+).
// Fase A1 (18/11): skill_1 (una fila por skill del rango pedido) para la consulta automatica del Flujo.
// Fase A5 (18/11): mas reportes SOLO para «Probar» (ver columnas y filas, nunca valores). El nombre
// de la API es <grupo>_<numero del reporte en Wolkvox Manager> (skill_1 = Skills 1, confirmado).
const REPORTES = {
  cdr_1: 'Detalle de las llamadas (CDR)',
  skill_1: 'Llamadas y nivel de servicio por skill (Flujo)',
  skill_4: 'Llamadas y nivel de servicio por hora',
  agent_1: 'Tiempos por estado de cada agente',
  agent_7: 'Tiempo de logueo (login y logout)',
  chat_1: 'Chats (detalle de cada chat)',
  skill_7: 'Llamadas y nivel de servicio por hora y día, todas las skills', // Fase A6
  cdr_5: 'Detalle de las llamadas no conectadas', // Fase A6 (nombre probable)
  // Fase A10 (candidatos para probar, nombres probables según la regla <grupo>_<número en Manager>):
  skill_9: 'Llamadas abandonadas por intervalo de espera',
  cdr_2: 'Detalle de las llamadas abandonadas (probable)',
  cdr_3: 'Detalle de llamadas (CDR 3, probable)',
  chat_13: 'Chats cerrados por canal',
  diagram_1: 'Detalle de llamadas de IVR (Diagram 1, probable)',
  ivr_1: 'Detalle de llamadas de IVR (probable)',
  diagram_5: 'Encuesta inteligente por agente (Diagram 5, probable)',
  diagram_4: 'Detalle de encuestas (HistIVR, Diagram 4, probable)', // Fase A10b
  cdr_4: 'Detalle de llamadas de salida / campaña (CDR 4, probable)', // Fase A10b
  skill_2: 'Detalle de llamadas abandonadas (Skills 2, probable)', // Fase A18
  skill_10: 'Detalle de llamadas contestadas (Skills 10; ANSWER_TIME)', // Fase N15: nivel de servicio de WhatsApp de ORLANT
};

// Campaña de la plataforma -> operacion de Wolkvox (de quien es el token). SOLO las réplicas
// internas: el MOBILIZE real y el ORLANT real nunca están aquí (no tienen «Probar» ni diagnóstico).
// Fase N5 (23/11/2026): + la réplica «ORLANT PRUEBAS API» (operación de ORLANT, servidor wv0034;
// token y servidor en WOLKVOX_ORLANT_TOKEN / WOLKVOX_ORLANT_SERVIDOR). Sin consulta automática.
// Fase AU1 (26/11/2026): + la réplica «CLINICA AURORA PRUEBAS API» (operación AURORA; token y servidor
// en WOLKVOX_AURORA_TOKEN / WOLKVOX_AURORA_SERVIDOR). Solo «Diagnóstico de red» y «Probar»; sin
// consulta automática. El Aurora real no tiene nada aquí.
// Fase W10 (26/11/2026, pedido del usuario): la réplica «MOBILIZE PRUEBAS API» se borró; su panel (estado, «Probar» y
// «Diagnóstico de red») pasa al MOBILIZE real (operación MOBILIZE, mismo token). El real no tiene «Ejecutar ahora».
// Fase N15 (Edwin, 01/12/2026): + el ORLANT real (la API va directo a la real; mismo token de ORLANT).
// Fase AUR1 (Edwin aprobó, transmitido por el usuario el 03/12/2026): + la Aurora real, misma operación que su réplica.
// HLM real (09/12/2026): las dos sedes de Hospital La María, operación HLM (WOLKVOX_HLM_TOKEN / WOLKVOX_HLM_SERVIDOR).
const OPERACION_DE_CAMPANA = Object.freeze({ MOBILIZE: 'MOBILIZE', 'ORLANT PRUEBAS API': 'ORLANT', 'CLINICA AURORA PRUEBAS API': 'AURORA', ORLANT: 'ORLANT', 'CLINICA AURORA': 'AURORA',
  'HOSPITAL LA MARIA - CASTILLA': 'HLM', 'HOSPITAL LA MARIA - SEDE 33': 'HLM',
  // Infondo y Bivett (OK del usuario, 21/12/2026): solo el panel (estado, «Diagnóstico de red» y «Probar»); sin destino en
  // wolkvox-destinos.js, así que ni el programador ni «Ejecutar ahora» las consultan y nada se guarda.
  INFONDO: 'INFONDO', 'CLINICA BIVETT': 'BIVETT',
  'CONSULTORIO DR. JULIAN MOLANO': 'MOLANO' }); // pedido del usuario, 21/12/2026: primero solo el panel, como empezaron ellas

class WolkvoxError extends Error {
  constructor(codigo, mensaje, httpStatus, causa) {
    super(mensaje);
    this.name = 'WolkvoxError';
    this.codigo = codigo;
    if (httpStatus) this.httpStatus = httpStatus;
    if (causa) this.causa = causa;
  }
}

// Fase W3 (17/11): el codigo de la causa de un error de red (UND_ERR_CONNECT_TIMEOUT, ENOTFOUND,
// EAI_AGAIN, ECONNREFUSED, ECONNRESET, CERT_HAS_EXPIRED...). SOLO el codigo, y solo si tiene forma
// de codigo (mayusculas, numeros y _): nunca el mensaje, que puede traer el servidor o la URL.
const _CODIGO_RED = /^[A-Z][A-Z0-9_]{1,48}$/;
function causaDeRed(e) {
  const vistos = new Set();
  const pila = [e];
  while (pila.length) {
    const x = pila.shift();
    if (!x || typeof x !== 'object' || vistos.has(x)) continue;
    vistos.add(x);
    if (typeof x.code === 'string' && _CODIGO_RED.test(x.code)) return x.code;
    if (x.cause) pila.push(x.cause);
    if (Array.isArray(x.errors)) pila.push(...x.errors);
  }
  if (e && e.name === 'AbortError') return 'ABORTADO';
  return 'DESCONOCIDO';
}

// ── Credenciales (nunca salen de este modulo) ──
let _archivoLocalLeido = false;
function _cargarArchivoLocal(env) {
  if (_archivoLocalLeido) return;
  _archivoLocalLeido = true;
  if ((env.NODE_ENV || 'development') !== 'development') return;
  let texto;
  try { texto = fs.readFileSync(ARCHIVO_LOCAL, 'utf8'); } catch (e) { return; }
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(/^\s*(WOLKVOX_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const valor = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (valor && (env[m[1]] === undefined || env[m[1]] === '')) env[m[1]] = valor;
  }
}

function _operacionValida(op) { return typeof op === 'string' && /^[A-Z0-9_]{1,40}$/.test(op); }

// { token, servidor } o null. `servidor` es solo el nombre corto (letras, numeros y guiones):
// nunca una URL, para que nadie pueda desviar la consulta a otro dominio.
// Fase W2 (diagnostico): los espacios y saltos de linea al principio o al final (los que quedan al
// pegar en la consola de AWS o en un archivo) se quitan; nunca son parte de un token ni de un servidor.
function _leer(env, operacion, sufijo) {
  const v = env['WOLKVOX_' + operacion + '_' + sufijo];
  return typeof v === 'string' ? v.trim() : '';
}
const _SERVIDOR_VALIDO = /^[a-z0-9-]{1,40}$/i;
function credenciales(operacion, env) {
  env = env || process.env;
  if (!_operacionValida(operacion)) return null;
  _cargarArchivoLocal(env);
  const token = _leer(env, operacion, 'TOKEN');
  const servidor = _leer(env, operacion, 'SERVIDOR');
  if (!token || !servidor) return null;
  if (!_SERVIDOR_VALIDO.test(servidor)) return null;
  if (/[\r\n]/.test(token)) return null;
  return { token, servidor };
}
function estaConfigurado(operacion, env) { return credenciales(operacion, env) !== null; }
// Fase N5: solo el servidor (nombre corto validado), sin exigir el token. Lo usa el «Diagnóstico
// de red», que no manda token ni petición HTTP: así se puede comprobar el firewall de Wolkvox
// antes de cargar el token en SSM. null si falta o no tiene formato de nombre corto.
function servidorDe(operacion, env) {
  env = env || process.env;
  if (!_operacionValida(operacion)) return null;
  _cargarArchivoLocal(env);
  const servidor = _leer(env, operacion, 'SERVIDOR');
  return servidor && _SERVIDOR_VALIDO.test(servidor) ? servidor : null;
}
// Solo si/no, nunca un valor ni un largo: para que el administrador sepa que revisar en SSM.
function diagnostico(operacion, env) {
  env = env || process.env;
  if (!_operacionValida(operacion)) return { tokenEncontrado: false, servidorEncontrado: false, servidorFormatoValido: false };
  _cargarArchivoLocal(env);
  const servidor = _leer(env, operacion, 'SERVIDOR');
  return {
    tokenEncontrado: _leer(env, operacion, 'TOKEN') !== '',
    servidorEncontrado: servidor !== '',
    servidorFormatoValido: servidor !== '' && _SERVIDOR_VALIDO.test(servidor),
  };
}

// ── Fechas: AAAAMMDDHHMMSS, 24 h, dentro del mismo mes ──
function _parteFecha(s) {
  if (typeof s !== 'string' || !/^\d{14}$/.test(s)) return null;
  const y = +s.slice(0, 4), mo = +s.slice(4, 6), d = +s.slice(6, 8), h = +s.slice(8, 10), mi = +s.slice(10, 12), se = +s.slice(12, 14);
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || se > 59) return null;
  const diasMes = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (d > diasMes) return null;
  return { y, mo };
}
// null si el rango sirve; si no, el motivo (texto para el administrador, sin datos).
function errorRango(dateIni, dateEnd) {
  const a = _parteFecha(dateIni), b = _parteFecha(dateEnd);
  if (!a || !b) return 'Las fechas deben ir como AAAAMMDDHHMMSS (24 horas) y ser fechas reales';
  if (dateIni > dateEnd) return 'La fecha inicial es posterior a la final';
  if (a.y !== b.y || a.mo !== b.mo) return 'La fecha inicial y la final deben estar en el mismo mes (lo exige Wolkvox)';
  return null;
}
// AAAA-MM-DD + HH:MM:SS -> AAAAMMDDHHMMSS
function fechaWolkvox(dia, hora) { return String(dia).replace(/-/g, '') + String(hora || '00:00:00').replace(/:/g, ''); }

// ── Contador de consultas por dia (hora Colombia) ──
function asegurarTablas(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_uso (
    operacion TEXT NOT NULL,
    dia TEXT NOT NULL,              -- AAAA-MM-DD, hora Colombia
    consultas INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (operacion, dia)
  )`);
}
function topeDiario(env) {
  env = env || process.env;
  const n = Number(env.WOLKVOX_MAX_CONSULTAS_DIA);
  const tope = Number.isInteger(n) && n > 0 ? n : TOPE_POR_DEFECTO;
  return Math.min(tope, LIMITE_LICENCIA_DIA);
}
function usoDelDia(db, operacion, ahora) {
  asegurarTablas(db);
  const r = db.prepare('SELECT consultas FROM wolkvox_uso WHERE operacion = ? AND dia = ?').get(operacion, fechaLimitesHoyColombia(ahora));
  return r ? r.consultas : 0;
}
// Cuenta la consulta ANTES de hacerla (si Wolkvox la recibe, gasta del limite aunque falle).
// false si ya se llego al tope del dia.
function reservarConsulta(db, operacion, ahora, env) {
  asegurarTablas(db);
  const dia = fechaLimitesHoyColombia(ahora);
  const tope = topeDiario(env);
  return db.transaction(() => {
    const r = db.prepare('SELECT consultas FROM wolkvox_uso WHERE operacion = ? AND dia = ?').get(operacion, dia);
    const n = r ? r.consultas : 0;
    if (n >= tope) return false;
    db.prepare(`INSERT INTO wolkvox_uso (operacion, dia, consultas) VALUES (?, ?, 1)
      ON CONFLICT(operacion, dia) DO UPDATE SET consultas = consultas + 1`).run(operacion, dia);
    return true;
  })();
}

// ── Consulta ──
function _fetchPorDefecto(env) {
  if ((env.NODE_ENV || 'development') === 'test') {
    return () => { throw new WolkvoxError('red', 'En pruebas no se llama a Wolkvox (falta inyectar fetchImpl)'); };
  }
  return (url, opts) => fetch(url, opts);
}

// Fase AU8 (30/11/2026, OK del usuario): cómo es una respuesta de Wolkvox que NO es JSON, para diagnosticar (solo
// «Probar» lo muestra). Solo: tipo de contenido, tamaño en bytes y los primeros 120 caracteres con el token, el
// servidor, las URL y las cadenas largas ocultos y TODOS los dígitos como «#». Nunca datos, token ni URL.
const DIAG_CARACTERES = 120;
function _ocultar(s, cred) {
  let t = String(s == null ? '' : s);
  for (const secreto of [cred && cred.token, cred && cred.servidor]) {
    if (!secreto) continue;
    // Sin distinguir mayúsculas y sin armar una expresión regular con el secreto.
    const bajo = String(secreto).toLowerCase();
    let k;
    while ((k = t.toLowerCase().indexOf(bajo)) !== -1) t = t.slice(0, k) + '[oculto]' + t.slice(k + bajo.length);
  }
  return t.replace(/https?:\/\/\S*/gi, '[url]').replace(/[A-Za-z0-9_\-]{20,}/g, '[…]').replace(/\d/g, '#');
}
function diagnosticoNoJson(resp, texto, cred) {
  let tipo = null;
  try { tipo = resp && resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get('content-type') : null; } catch (e) { tipo = null; }
  const crudo = typeof texto === 'string' ? texto : null;
  const inicio = crudo === null ? null : _ocultar(crudo.slice(0, 1000).replace(/[\u0000-\u001f\u007f]+/g, ' '), cred).replace(/\s+/g, ' ').trim().slice(0, DIAG_CARACTERES);
  return {
    tipo: tipo ? _ocultar(String(tipo), cred).slice(0, 80) : null,
    bytes: crudo === null ? null : Buffer.byteLength(crudo, 'utf8'),
    vacio: crudo === null ? null : crudo.trim() === '',
    inicio,
  };
}

// Devuelve { httpStatus, cuerpo, duracionMs }. Lanza WolkvoxError con un codigo y un texto fijo.
async function consultarReporte(opts) {
  const { db, operacion, api, dateIni, dateEnd } = opts;
  const env = opts.env || process.env;
  const ahora = opts.ahora || new Date();
  if (!Object.prototype.hasOwnProperty.call(REPORTES, api)) throw new WolkvoxError('reporte', 'Ese reporte de Wolkvox no está habilitado');
  const eR = errorRango(dateIni, dateEnd);
  if (eR) throw new WolkvoxError('rango', eR);
  const cred = opts.credenciales || credenciales(operacion, env);
  if (!cred) throw new WolkvoxError('sin_configurar', 'Falta configurar el token o el servidor de Wolkvox de esta operación');
  if (!reservarConsulta(db, operacion, ahora, env)) throw new WolkvoxError('tope', 'Se llegó al tope de consultas a Wolkvox de hoy; se puede volver a probar mañana');

  const url = new URL('https://' + cred.servidor + '.wolkvox.com/api/v2/reports_manager.php');
  url.searchParams.set('api', api);
  url.searchParams.set('date_ini', dateIni);
  url.searchParams.set('date_end', dateEnd);
  const timeoutMs = opts.timeoutMs || Number(env.WOLKVOX_TIEMPO_MAXIMO_MS) || TIEMPO_MAXIMO_POR_DEFECTO_MS;
  const fetchImpl = opts.fetchImpl || _fetchPorDefecto(env);
  const t0 = Date.now();
  // Tiempo maximo para TODA la consulta (conexion + cuerpo). Temporizador propio (no
  // AbortSignal.timeout, que no mantiene vivo el proceso) y se limpia siempre al terminar.
  const ctrl = new AbortController();
  let agotado = false;
  const timer = setTimeout(() => { agotado = true; ctrl.abort(); }, timeoutMs);
  const errAgotado = () => new WolkvoxError('tiempo_agotado', 'Wolkvox no respondió a tiempo (' + Math.round(timeoutMs / 1000) + ' s)');
  try {
    let resp;
    try {
      resp = await fetchImpl(url.toString(), {
        method: 'GET',
        // Fase A2: solo el encabezado del token, igual que la consulta que funcionó desde el PC.
        headers: { 'wolkvox-token': cred.token },
        signal: ctrl.signal,
        redirect: 'error',
      });
    } catch (e) {
      // Nunca se reenvia e.message: puede traer la URL o el nombre del servidor. Fase W3: si el
      // log y el error llevan el codigo de la causa (solo el codigo, ver causaDeRed).
      if (e instanceof WolkvoxError) throw e;
      const causa = causaDeRed(e);
      _log(operacion, api, (agotado ? 'tiempo agotado' : 'sin conexión') + ' (' + causa + ')', null, Date.now() - t0);
      if (agotado) { const ea = errAgotado(); ea.causa = causa; throw ea; }
      throw new WolkvoxError('red', 'No se pudo conectar con Wolkvox (' + causa + ')', undefined, causa);
    }
    const st = resp.status;
    if (st === 401 || st === 403) {
      _log(operacion, api, st, null, Date.now() - t0);
      throw new WolkvoxError('autorizacion', 'Wolkvox rechazó el token (' + st + '): revisa que el token esté vigente', st);
    }
    if (st === 429) {
      _log(operacion, api, st, null, Date.now() - t0);
      throw new WolkvoxError('limite_wolkvox', 'Wolkvox dice que se pasó el límite de consultas (429)', 429);
    }
    if (st < 200 || st >= 300) {
      _log(operacion, api, st, null, Date.now() - t0);
      // Fase A2: Wolkvox suele explicar el error en el JSON ({ code, msg }). Solo esos dos, limpios
      // y recortados (resumenSinValores): nunca `data`, la URL ni el token.
      let det = null;
      try { det = resumenSinValores(await resp.json()); } catch (e) { det = null; }
      // Si el msg pudiera traer el token, el servidor o algo con forma de clave, no se muestra.
      if (det && det.msg && (det.msg.includes(cred.token) || det.msg.toLowerCase().includes(cred.servidor.toLowerCase()) || /[A-Za-z0-9_-]{20,}/.test(det.msg))) det.msg = null;
      const err = new WolkvoxError('http', 'Wolkvox respondió ' + st + (det && (det.code || det.msg) ? ' (code ' + (det.code || '—') + (det.msg ? ': ' + det.msg : '') + ')' : ''), st);
      if (det) { err.wolkvoxCode = det.code; err.wolkvoxMsg = det.msg; }
      throw err;
    }
    // Fase AU8 (30/11/2026, OK del usuario): se lee como texto para poder describir una respuesta que no es JSON
    // (diagnosticoNoJson). Sin `text()` (algunos fetch falsos de las pruebas), como antes.
    let cuerpo, texto = null;
    if (typeof resp.text === 'function') {
      try { texto = await resp.text(); } catch (e) { texto = null; }
      try { cuerpo = texto === null ? undefined : JSON.parse(texto); } catch (e) { cuerpo = undefined; }
    } else {
      try { cuerpo = await resp.json(); } catch (e) { cuerpo = undefined; }
    }
    const duracionMs = Date.now() - t0;
    if (agotado) { _log(operacion, api, 'tiempo agotado', null, duracionMs); throw errAgotado(); }
    if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) {
      _log(operacion, api, st, null, duracionMs);
      const err = new WolkvoxError('respuesta_invalida', 'Wolkvox respondió algo que no es el JSON esperado', st);
      err.diagnostico = diagnosticoNoJson(resp, texto, cred);
      throw err;
    }
    _log(operacion, api, st, Array.isArray(cuerpo.data) ? cuerpo.data.length : null, duracionMs);
    return { httpStatus: st, cuerpo, duracionMs };
  } finally {
    clearTimeout(timer);
  }
}

function _log(operacion, api, estado, filas, ms) {
  // Solo operacion, reporte, estado, filas y tiempo: nunca URL, token, servidor ni cuerpo.
  console.log('[wolkvox] ' + operacion + ' ' + api + ' ' + estado + (filas === null ? '' : ' ' + filas + ' filas') + ' ' + (ms / 1000).toFixed(1) + ' s');
}

// Lo unico que sale hacia el navegador de una respuesta: code, msg, cuantas filas y los NOMBRES
// de los campos. Nunca un valor de `data` (trae telefonos y nombres).
function resumenSinValores(cuerpo) {
  const data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
  const campos = new Set();
  for (const fila of data) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    for (const k of Object.keys(fila)) if (/^[A-Za-z0-9_]{1,64}$/.test(k)) campos.add(k);
  }
  const code = cuerpo && (typeof cuerpo.code === 'number' || typeof cuerpo.code === 'string') && /^[A-Za-z0-9_-]{1,12}$/.test(String(cuerpo.code)) ? String(cuerpo.code) : null;
  // msg: texto corto de Wolkvox («N records were found»); se recorta y se limpia de cualquier cosa
  // que no sea letras, numeros y puntuacion simple.
  const msg = cuerpo && typeof cuerpo.msg === 'string' ? cuerpo.msg.replace(/[^\p{L}\p{N} .,:;()%_-]/gu, '').slice(0, 120) : null;
  return { code, msg, filas: data.length, campos: [...campos].sort() };
}

// Fase A18: cuantas filas trae cada dia (solo la fecha AAAA-MM-DD, nunca la hora ni otro valor),
// para comparar un reporte con la carga manual por dia. Toma el primer campo de fecha de la fila
// (date, fecha, *_date, date_*) cuyo valor empiece con AAAA-MM-DD. Tope de 62 dias.
function filasPorDia(cuerpo) {
  const data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
  const out = {};
  for (const fila of data) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    const k = Object.keys(fila).find((c) => /^(date|fecha|date_[a-z_]+|[a-z_]+_date)$/i.test(c) && typeof fila[c] === 'string' && /^\d{4}-\d{2}-\d{2}/.test(fila[c]));
    if (!k) continue;
    const d = fila[k].slice(0, 10);
    if (!(d in out) && Object.keys(out).length >= 62) continue;
    out[d] = (out[d] || 0) + 1;
  }
  return Object.fromEntries(Object.keys(out).sort().map((d) => [d, out[d]]));
}

// Fase A2: nombres de skill de una respuesta de skill_1 (no son datos personales): unicos,
// ordenados, limpios y con tope. Nada mas de la fila.
function nombresDeSkill(cuerpo) {
  const data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
  const nombres = new Set();
  for (const fila of data) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    const v = fila.skill_name;
    if (typeof v !== 'string') continue;
    const n = v.replace(/[^\p{L}\p{N} .,:;()_&/-]/gu, '').trim().slice(0, 80);
    if (n) nombres.add(n);
    if (nombres.size >= 50) break;
  }
  return [...nombres].sort();
}
// Diagnóstico (pedido del usuario, 09/12/2026: el ASA de HLM Castilla del 07/12 llegó vacío): la FORMA de los tiempos
// de cada skill (asa, ata), con cada dígito tapado como «9» y cualquier letra como «x». Nunca el valor. Máximo 50 filas.
function formasDeTiempos(cuerpo) {
  const data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
  const out = [];
  for (const fila of data.slice(0, 50)) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue;
    const formas = {};
    for (const k of Object.keys(fila)) {
      if (!/^(asa|ata)$/i.test(k)) continue;
      const v = fila[k];
      formas[k.toLowerCase()] = v === null ? 'null' : typeof v === 'number' ? 'número' : typeof v === 'string'
        ? (v.trim() === '' ? 'texto vacío' : 'texto «' + v.slice(0, 24).replace(/\d/g, '9').replace(/[^9 .,:;%-]/g, 'x') + '»') : typeof v;
    }
    if (!('asa' in formas)) formas.asa = 'no viene';
    const id = fila.skill_id === undefined || fila.skill_id === null ? '' : String(fila.skill_id).replace(/[^0-9]/g, '').slice(0, 10);
    out.push({ skillId: id || null, formas });
  }
  return out;
}
// Fase N22 (revisión de Edwin, 01/12/2026): «ID · nombre» de cada skill (skill_id y skill_name, nada más de la fila),
// para ver si hay otra skill con el mismo nombre o un ID que no estamos sumando. Únicos, ordenados, con tope.
function skillsConId(cuerpo) {
  const data = Array.isArray(cuerpo && cuerpo.data) ? cuerpo.data : [];
  const out = new Set();
  for (const fila of data) {
    if (!fila || typeof fila !== 'object' || Array.isArray(fila) || typeof fila.skill_name !== 'string') continue;
    const n = fila.skill_name.replace(/[^\p{L}\p{N} .,:;()_&/-]/gu, '').trim().slice(0, 80);
    const id = String(fila.skill_id === undefined || fila.skill_id === null ? '' : fila.skill_id).replace(/[^0-9A-Za-z_-]/g, '').slice(0, 20);
    if (n) out.add((id || '?') + ' · ' + n);
    if (out.size >= 50) break;
  }
  return [...out].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
}

// ── Fase W3 (17/11): «Diagnóstico de red» ──
// Desde el servidor, hacia <servidor>.wolkvox.com: resolver el nombre (DNS), abrir una conexion
// TCP al 443 por IPv4 y por IPv6 (si hay direccion de esa familia) y hacer solo el saludo TLS.
// NO se envia ninguna peticion HTTP, ni el token, ni se gasta una consulta del dia. Un control
// (www.google.com:443 por IPv4) dice si el servidor sale a internet en general. Lo que vuelve:
// solo si/no, tiempos, cuantas direcciones por familia y codigos; nunca el nombre del servidor
// ni una IP.
const DIAG_TIEMPO_MS = 5000;
const DIAG_CONTROL = 'www.google.com';

function _redPorDefecto(env) {
  if ((env.NODE_ENV || 'development') === 'test') {
    const no = () => Promise.reject(Object.assign(new Error('En pruebas no se usa la red'), { code: 'SIN_RED_EN_PRUEBAS' }));
    return { lookup: no, tcp: no, tls: no };
  }
  const dns = require('dns');
  const net = require('net');
  const tls = require('tls');
  return {
    lookup: (host) => dns.promises.lookup(host, { all: true, verbatim: true }),
    // Abre y cierra: no escribe nada en el socket.
    tcp: (address, family, ms) => new Promise((ok, mal) => {
      const s = net.connect({ host: address, port: 443, family });
      const t = setTimeout(() => { s.destroy(); mal(Object.assign(new Error('timeout'), { code: 'TIEMPO_AGOTADO' })); }, ms);
      s.once('connect', () => { clearTimeout(t); s.destroy(); ok(); });
      s.once('error', (e) => { clearTimeout(t); s.destroy(); mal(e); });
    }),
    // Solo el saludo TLS (ClientHello/ServerHello y el certificado); nada de HTTP.
    tls: (address, family, servername, ms) => new Promise((ok, mal) => {
      const s = tls.connect({ host: address, port: 443, family, servername, rejectUnauthorized: true });
      const t = setTimeout(() => { s.destroy(); mal(Object.assign(new Error('timeout'), { code: 'TIEMPO_AGOTADO' })); }, ms);
      s.once('secureConnect', () => { clearTimeout(t); const p = s.getProtocol(); s.destroy(); ok({ protocolo: p }); });
      s.once('error', (e) => { clearTimeout(t); s.destroy(); mal(e); });
    }),
  };
}

function _conLimite(promesa, ms) {
  let t;
  return Promise.race([
    promesa,
    new Promise((_, mal) => { t = setTimeout(() => mal(Object.assign(new Error('timeout'), { code: 'TIEMPO_AGOTADO' })), ms); }),
  ]).finally(() => clearTimeout(t));
}

async function _medir(fn) {
  const t0 = Date.now();
  try { const r = await fn(); return Object.assign({ ok: true, ms: Date.now() - t0 }, r || {}); }
  catch (e) { return { ok: false, ms: Date.now() - t0, codigo: causaDeRed(e) }; }
}

async function _probarHost(red, host, familias, ms) {
  const out = { dns: null, ipv4: null, ipv6: null };
  let direcciones = [];
  out.dns = await _medir(async () => {
    direcciones = (await _conLimite(red.lookup(host), ms)) || [];
    return { ipv4: direcciones.filter((d) => d.family === 4).length, ipv6: direcciones.filter((d) => d.family === 6).length };
  });
  for (const fam of familias) {
    const clave = fam === 4 ? 'ipv4' : 'ipv6';
    const d = direcciones.find((x) => x.family === fam);
    if (!d) { out[clave] = { omitido: out.dns.ok ? 'sin dirección' : 'sin DNS' }; continue; }
    const tcp = await _medir(() => red.tcp(d.address, fam, ms));
    const tlsR = tcp.ok ? await _medir(() => red.tls(d.address, fam, host, ms)) : null;
    out[clave] = { tcp, tls: tlsR };
  }
  return out;
}

async function diagnosticarRed(opts) {
  const env = opts.env || process.env;
  // Fase N5: basta el servidor (el token no se usa aquí).
  const servidor = (opts.credenciales && opts.credenciales.servidor) || servidorDe(opts.operacion, env);
  if (!servidor) throw new WolkvoxError('sin_configurar', 'Falta configurar el servidor de Wolkvox de esta operación');
  const red = opts.red || _redPorDefecto(env);
  const ms = opts.tiempoMs || DIAG_TIEMPO_MS;
  const wolkvox = await _probarHost(red, servidor + '.wolkvox.com', [4, 6], ms);
  const control = await _probarHost(red, DIAG_CONTROL, [4], ms);
  return { wolkvox, control: { dns: control.dns, ipv4: control.ipv4 }, tiempoMaximoMs: ms };
}

// Resumen de una linea para el log/Historial: solo codigos y si/no.
function resumenDiagnostico(d) {
  const p = (x) => (!x ? '-' : x.omitido ? x.omitido : (x.tcp.ok ? 'tcp ok' : 'tcp ' + x.tcp.codigo) + (x.tls ? (x.tls.ok ? ', tls ok' : ', tls ' + x.tls.codigo) : ''));
  const w = d.wolkvox;
  return 'dns ' + (w.dns.ok ? 'ok (' + w.dns.ipv4 + ' v4, ' + w.dns.ipv6 + ' v6)' : w.dns.codigo) + ' · ipv4 ' + p(w.ipv4) + ' · ipv6 ' + p(w.ipv6) +
    ' · control ' + (d.control.dns.ok ? p(d.control.ipv4) : 'dns ' + d.control.dns.codigo);
}

function operacionDeCampana(campana) {
  return Object.prototype.hasOwnProperty.call(OPERACION_DE_CAMPANA, campana) ? OPERACION_DE_CAMPANA[campana] : null;
}

module.exports = {
  diagnosticoNoJson, // Fase AU8
  LIMITE_LICENCIA_DIA,
  TOPE_POR_DEFECTO,
  REPORTES,
  filasPorDia,
  OPERACION_DE_CAMPANA,
  ARCHIVO_LOCAL,
  WolkvoxError,
  credenciales,
  estaConfigurado,
  servidorDe, // Fase N5
  diagnostico,
  errorRango,
  fechaWolkvox,
  asegurarTablas,
  topeDiario,
  usoDelDia,
  reservarConsulta,
  consultarReporte,
  resumenSinValores,
  nombresDeSkill, // Fase A2
  skillsConId, // Fase N22
  formasDeTiempos, // 09/12/2026: forma del ASA/ATA (sin valores)
  operacionDeCampana,
  causaDeRed, diagnosticarRed, resumenDiagnostico, DIAG_TIEMPO_MS, // Fase W3
  _reiniciarArchivoLocal: () => { _archivoLocalLeido = false; }, // solo pruebas
};
