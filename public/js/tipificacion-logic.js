// tipificacion-logic.js — InConexion Platform (Fase 77).
//
// Logica PURA (sin DOM) de "Tipificacion" de ORLANT: parseo de las hojas
// TIPIFICACION_LLAMADAS / TIPIFICACION_WHATSAPP del archivo real de Edwin
// (~15.000 filas/mes). Doble modo como agendas-logic.js: global en el
// navegador, require() en Node para las pruebas
// (server/tests/tipificacion-logic.test.js).
'use strict';

// fecha-limites-logic.js: global en el navegador, require() en Node --
// ver ese archivo para el criterio de "fecha futura".
// trafico-logic.js: global en el navegador (index.html lo carga antes), require() en Node.
var _tipificacionTraficoLogica = (typeof require === 'function') ? require('./trafico-logic.js') : (typeof window !== 'undefined' ? window : this);
var _tipificacionFechaLimites = (typeof require === 'function') ? require('./fecha-limites-logic.js') : (typeof window !== 'undefined' ? window : this);
// texto-formato-logic.js (Fase 87, tema C): mismo doble modo, para que
// tipificacionEtiqueta use la MISMA regla de mayuscula inicial/siglas que
// el resto del dashboard.
var _tipificacionTexto = (typeof require === 'function') ? require('./texto-formato-logic.js') : (typeof window !== 'undefined' ? window : this);
// duplicados-exactos-logic.js (Fase 88): mismo doble modo.
var _tipificacionDuplicadosExactos = (typeof require === 'function') ? require('./duplicados-exactos-logic.js') : (typeof window !== 'undefined' ? window : this);

// ── Columnas (AGENT_NAME, DATE, HORA, TIME_MIN, DESCRIPTION_COD_ACT,
// SKILL_NAME) -- MES es una formula de Excel del archivo de Edwin
// (=TEXT(B2,"MMMM")), se ignora a proposito: el mes sale de DATE.
// Fase 122 (export HistChat de WhatsApp de Wolkvox, formato NUEVO): ese
// archivo no trae SKILL_NAME, trae en su lugar "NOMBRE DE SKILL" -- mismo
// mecanismo de `labelAlt` que ya usa INASISTENCIA_COLUMNAS
// (inasistencia-logic.js) para ESPECIALIDAD/ESPECIALIDA. Este alias nunca
// cambia el contrato de guardado (sigue siendo la key `skill`, mismo
// payload compacto) ni el formato VIEJO (que sigue trayendo SKILL_NAME
// real): solo amplia que headers reconoce tipificacionColIndexMap.
// Fase 131 (Parte 3, Tipificacion CDR de Mobilize): 5 columnas NUEVAS,
// todas OPCIONALES -- el archivo real de ORLANT (TIPIFICACION_LLAMADAS/
// TIPIFICACION_WHATSAPP) nunca las trae, asi que para ORLANT el
// comportamiento queda EXACTAMENTE igual que siempre (map.xxx ===
// undefined, se guarda null). El CDR real de Mobilize (export completo de
// Wolkvox, hoja "HistCDR<fecha>") SI las trae:
//   - TIME_SEC (duracionSeg): igual que TIME_MIN pero en segundos -- NO es
//     un alias de duracionMin (la unidad es distinta), columna propia.
//   - COD_ACT (codAct): se guarda SIEMPRE como TEXTO -- el archivo real
//     trae casi siempre un numero (400, 401...) pero al menos una fila
//     real trae "TIMEOUTACW" (texto), asi que nunca se valida ni se
//     guarda como entero (ver tipificacionNormTexto mas abajo).
//   - TYPE_INTERACTION (tipoInteraccion): el archivo real solo trae
//     "inbound"/"outbound_ma" -- cualquier otro valor se normaliza a
//     "otro" con un aviso (nunca se inventa cual de los 2 conocidos es).
//   - HUNG_UP (hungUp): quien colgó ("agent"/"customer" en el archivo
//     real) -- se guarda tal cual, sin normalizar valores.
//   - SKILL_ID (skillId): identificador tecnico de la linea/skill, texto.
var TIPIFICACION_COLUMNAS = [
  { key: 'agente', label: 'AGENT_NAME', obligatoria: true },
  { key: 'fecha', label: 'DATE', obligatoria: true },
  { key: 'hora', label: 'HORA', obligatoria: false },
  { key: 'duracionMin', label: 'TIME_MIN', obligatoria: false },
  { key: 'tipificacion', label: 'DESCRIPTION_COD_ACT', obligatoria: true },
  { key: 'skill', label: 'SKILL_NAME', labelAlt: ['NOMBRE DE SKILL'], obligatoria: true },
  { key: 'duracionSeg', label: 'TIME_SEC', obligatoria: false },
  { key: 'codAct', label: 'COD_ACT', obligatoria: false },
  { key: 'tipoInteraccion', label: 'TYPE_INTERACTION', obligatoria: false },
  { key: 'hungUp', label: 'HUNG_UP', obligatoria: false },
  { key: 'skillId', label: 'SKILL_ID', obligatoria: false },
  // Fase 168: el export HistChat de WhatsApp (por SKILL_ID) trae CHANNEL
  // ("whatsapp"). Solo sirve para la plantilla; no se guarda (no esta en
  // TIPIFICACION_ORDEN_ARRAY).
  { key: 'canalChat', label: 'CHANNEL', obligatoria: false },
  // Fase 185 (Edwin, octubre: 9.036 en el archivo y 8.976 en el tablero):
  // Wolkvox arma el HistChat por FECHA DE CIERRE. Un chat abierto el 30/09 y
  // cerrado el 1/10 viene en el archivo de octubre; con DATE (apertura) se
  // iba a septiembre y, al reemplazar el rango 30/09..24/10, borraba el 30/09
  // del archivo de septiembre. En el HistChat el dia sale de DATE_CLOSE (si
  // viene; si una fila no lo trae, de DATE, con aviso).
  { key: 'fechaCierre', label: 'DATE_CLOSE', obligatoria: false },
];
var TIPIFICACION_COLUMNAS_OBLIGATORIAS = TIPIFICACION_COLUMNAS.filter(function (c) { return c.obligatoria; });
// Orden fijo del payload compacto (arrays, no objetos) -- ver
// tipificacionFilaComoArray. Mismo motivo que Agendas (Fase 78): a
// ~15.000-30.000 filas, un objeto con las claves repetidas por fila pesa
// bastante mas que un array posicional. Las 5 columnas nuevas de la Fase
// 131 van AL FINAL -- debe coincidir EXACTO, en este mismo orden, con
// CAMPOS_FILA (server/tipificaciones.js) y tipificacionFilaArraySchema
// (server/validation.js); cambiar el orden en uno sin los otros 2
// mezclaria columnas en silencio.
// Fase 191: 'unicaDia' (Llamadas Unicas de Mobilize, ver
// _tipificacionMarcarUnicasDia) va al final; null si no se marco.
var TIPIFICACION_ORDEN_ARRAY = ['agente', 'fecha', 'hora', 'duracionMin', 'tipificacion', 'skill', 'duracionSeg', 'codAct', 'tipoInteraccion', 'hungUp', 'skillId', 'unicaDia'];

// PRIVACIDAD (Fase 131, Parte 3): el CDR real de Mobilize/Wolkvox trae
// columnas con datos personales/comerciales que esta plataforma JAMAS lee
// ni guarda ni exporta -- TELEPHONE, CUSTOMER_ID, CONN_ID, AGENT_ID,
// DESTINY, COST, COMMENT (texto libre, lleno en todas las filas reales).
// Ninguna de esas 7 columnas aparece arriba en TIPIFICACION_COLUMNAS a
// proposito: tipificacionColIndexMap solo sabe buscar las columnas de esa
// lista, asi que estas 7 nunca se mapean, nunca llegan a `filas`, nunca
// llegan al servidor. COD_ACT_2/DESCRIPTION_COD_ACT_2 (siempre "-" en el
// archivo real) tampoco se leen -- no aportan nada, se ignoran igual que
// las de PII. Ver server/tests/fase131-tipificacion-cdr-privacidad.test.js
// (prueba que falla si alguna de estas 7 columnas llegara a mapearse).
var TIPIFICACION_CDR_COLUMNAS_PII_PROHIBIDAS = ['TELEPHONE', 'CUSTOMER_ID', 'CONN_ID', 'AGENT_ID', 'DESTINY', 'COST', 'COMMENT'];

// Fase 191 (Mobilize, Llamadas Unicas desde el CDR): con
// opciones.marcarUnicasDia, TELEPHONE se lee aparte (nunca por
// tipificacionColIndexMap) SOLO para marcar en memoria cada fila de ingreso
// como la primera de su (dia, telefono) -- unicaDia = 1 -- o una repeticion
// -- 0. Mismo criterio que llamadas-unicas-logic.js (Fase 138): el telefono
// vive en una propiedad NO enumerable de la fila (no entra al deduplicado de
// la Fase 88 ni a tipificacionFilaComoArray) y se borra al terminar; al
// servidor solo llega el 0/1. Ingreso = SKILL_NAME original distinto de "-"
// y que no quedo como salida (out_pre). Las de salida llevan 0.
function tipificacionIndiceTelefono(headerRow) {
  var idx = -1;
  (headerRow || []).forEach(function (h, i) { if (idx === -1 && tipificacionNorm(h) === 'telephone') idx = i; });
  return idx;
}
function _tipificacionMarcarUnicasDia(filas) {
  var vistos = {};
  var r = { ingreso: 0, unicas: 0, sinTelefono: 0 };
  filas.forEach(function (f) {
    if (f._skillGuion || f.skill === TIPIFICACION_SKILL_SALIDA_LLAMADAS) { f.unicaDia = 0; return; }
    r.ingreso++;
    // Sin telefono no hay con que juntarla: cuenta como una llamada (aviso aparte).
    if (!f._tel) { r.sinTelefono++; r.unicas++; f.unicaDia = 1; return; }
    var clave = f.fecha + '|' + f._tel;
    if (vistos[clave]) { f.unicaDia = 0; return; }
    vistos[clave] = true;
    r.unicas++;
    f.unicaDia = 1;
  });
  filas.forEach(function (f) { delete f._tel; delete f._skillGuion; });
  return r;
}

// Listas CONFIGURABLES (Fase 131, decision tomada con el usuario, pendiente
// de confirmar con Edwin -- nunca hardcodeadas mas adentro del parseo):
//   - Codificaciones que se EXCLUYEN de la carga (filas de prueba mezcladas
//     con datos reales, ej. DESCRIPTION_COD_ACT="PRUEBA"/COD_ACT=400).
//   - Codificaciones que, en una llamada SALIENTE (TYPE_INTERACTION=
//     outbound_ma), cuentan como "NO conectada" -- cualquier otra
//     codificacion en una saliente cuenta como "conectada" (Regla B,
//     confirmada contra el archivo real: 52 conectadas/15 no conectadas de
//     67 salientes -- la Regla A, TIME_SEC>0, se descarto por inutil: el
//     archivo real trae las 67 con TIME_SEC>0, sin poder de discriminacion).
var TIPIFICACION_CDR_EXCLUIR_POR_DEFECTO = ['PRUEBA'];
// Fase 174: es solo el valor por defecto (Mobilize). Cada cliente puede
// tener el suyo en el registro (parametros.salidaNoConectada, ver
// tipificacionNoConectadaDe); ORLANT usa NO_CONTESTAN y BUZON.
var TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO = ['Cliente_no_contesta'];
var TIPIFICACION_CDR_TIPO_INTERACCION_VALIDOS = ['inbound', 'outbound_ma'];
// Fase 174 (regla confirmada por Edwin): "out_pre" (llamada de salida
// preprogramada; en ORLANT llega con el skill 4070 CANCELACIONES Y
// REPROGRAMACION) tambien es una llamada de SALIDA. Se guarda como
// outbound_ma con el skill LLAMADAS DE SALIDA, asi no cuenta ademas como
// entrada de CANCELACIONES. Su SKILL_ID original (4070) se conserva.
var TIPIFICACION_CDR_TIPO_INTERACCION_SALIDA = ['outbound_ma', 'out_pre'];

// Fase 168 (reunion con Edwin del 23/10: ORLANT se actualiza con solo los 2
// CDR de Wolkvox, HistCDR y HistChat):
//   - Llamadas (HistCDR): SKILL_ID/SKILL_NAME = "-" es una llamada de SALIDA
//     (outbound_ma) y se guarda con el skill LLAMADAS DE SALIDA. Las
//     internalcall* y las filas sin tipo de interaccion NO cuentan como
//     salida (quedan con "-").
//   - WhatsApp (HistChat nuevo): trae SKILL_ID numerico y NO SKILL_NAME. El
//     nombre sale del mapa codigo -> nombre de WhatsApp de cada cliente
//     (tabla skills_whatsapp, server/skills-whatsapp.js), que el navegador
//     pasa en opciones.skillsWhatsapp. SKILL_ID 0 = WhatsApp de SALIDA (se
//     guarda como outbound_ma); los demas, de entrada (inbound). Un SKILL_ID
//     fuera del mapa se ignora con UN aviso agrupado.
var TIPIFICACION_SKILL_SALIDA_LLAMADAS = 'LLAMADAS DE SALIDA';
var TIPIFICACION_SKILL_ID_SALIDA_WHATSAPP = '0';
var TIPIFICACION_ETIQUETAS_SKILL = {
  'LLAMADAS DE SALIDA': 'Llamadas de salida',
  'WHATSAPP DE SALIDA': 'WhatsApp de salida',
};

// Fase 275 (pedido de Edwin, 06/11): nombre VISIBLE de los skills que el CDR
// de WhatsApp trae solo como numero (SKILL_ID fuera de skills_whatsapp, que
// se guardan como "Skill <ID>", Fase 183), por cliente. Solo cambia lo que se
// ve: lo guardado, el valor del filtro y los conteos siguen con "Skill <ID>".
// Para otro cliente (HLM...), agregar su entrada: { '<SKILL_ID>': 'Nombre' }.
// El SKILL_ID 0 no va aqui: ya se guarda como WHATSAPP DE SALIDA.
var TIPIFICACION_NOMBRES_SKILL_CLIENTE = {
  'CLINICA AURORA': {
    '4019': 'Whatsapp de entrada',
    '4062': 'Confirmaciones whatsapp',
    '4063': 'Recordaciones 3 dias',
  },
};

// Fase 313: mapa de areas de Aurora (LI_SKILLS). En el navegador es global (se carga
// despues, pero esto se llama al dibujar); en Node se pide con require().
function _tipificacionAreasAurora() {
  if (typeof LI_SKILLS !== 'undefined') return LI_SKILLS;
  if (typeof require === 'function') { try { return require('./lineas-internas-logic.js').LI_SKILLS; } catch (e) { return []; } }
  return [];
}

// Texto visible de un skill/cola: los de salida con su nombre fijo; un
// "Skill <ID>" con nombre en la tabla del cliente (campana), ese nombre; el
// resto con la regla de nombres de siempre (textoFormatoNombre).
function tipificacionEtiquetaSkill(skill, campana) {
  var v = String(skill == null ? '' : skill).trim();
  if (TIPIFICACION_ETIQUETAS_SKILL[v.toUpperCase()]) return TIPIFICACION_ETIQUETAS_SKILL[v.toUpperCase()];
  var tabla = campana ? TIPIFICACION_NOMBRES_SKILL_CLIENTE[String(campana).trim().toUpperCase()] : null;
  var id = /^skill\s+(\d+)$/i.exec(v);
  if (tabla && id && Object.prototype.hasOwnProperty.call(tabla, id[1])) return tabla[id[1]];
  // Fase 313 (supervisor, 10/11): en Aurora, los codigos de las areas (4166 Área
  // Programación, 4169 Área Patología...) toman su nombre del UNICO mapa de areas de
  // la clinica, LI_SKILLS (lineas-internas-logic.js), sin duplicarlo aqui. Solo el texto.
  if (id && String(campana || '').trim().toUpperCase() === 'CLINICA AURORA') {
    var area = _tipificacionAreasAurora().filter(function (s) { return s.codigo === id[1]; })[0];
    if (area) return area.nombre;
  }
  // Fase 298 (revision de Aurora/HLM, 09/11): un SKILL_ID sin nombre en la tabla (hoy 4166
  // y 4169 de Aurora, pendientes de Edwin) se lee 'Skill 4166 (nombre pendiente)' en vez
  // de un numero suelto. Solo el texto visible: el valor del filtro sigue igual.
  if (id) return 'Skill ' + id[1] + ' (nombre pendiente)';
  return _tipificacionTexto.textoFormatoNombre(v);
}

function tipificacionNorm(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

function tipificacionColIndexMap(headerRow) {
  var map = {};
  (headerRow || []).forEach(function (h, i) {
    var n = tipificacionNorm(h);
    var col = TIPIFICACION_COLUMNAS.filter(function (c) {
      if (tipificacionNorm(c.label) === n) return true;
      return (c.labelAlt || []).some(function (alt) { return tipificacionNorm(alt) === n; });
    })[0];
    if (col && map[col.key] === undefined) map[col.key] = i;
  });
  return map;
}

// Trim + colapsar espacios dobles -- mismo criterio que el resto de la
// plataforma (agendasNormTexto, traficoNorm...), sin forzar mayusculas ni
// cambiar ningun otro caracter. DESCRIPTION_COD_ACT se guarda con este
// mismo tratamiento (el valor ORIGINAL, incluido "-" tal cual) -- el
// reemplazo "_ -> espacio" / "- -> Sin tipificacion" es solo de
// PRESENTACION (ver tipificacionEtiqueta), nunca se aplica al guardar.
function tipificacionNormTexto(v) {
  return String(v == null ? '' : v).trim().replace(/\s+/g, ' ');
}

// ── DATE: texto "dd/mm/aaaa" o serial de Excel (fecha, sin hora) ────────
// Fase 174: tambien texto "aaaa-mm-dd hh:mm[:ss]" (fecha y hora juntas, como
// las puede entregar la API de Wolkvox); la hora se lee aparte.
var TIPIFICACION_FECHA_HORA_TEXTO_RE = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2}(?::\d{2})?)$/;
function tipificacionParseFecha(v) {
  if (typeof v === 'number') {
    var n = Math.floor(v); // DATE no trae hora -- por si algun archivo la trajera pegada, se descarta (HORA es columna aparte)
    var ms = Math.round((n - 25569) * 86400000);
    var d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    var y = d.getUTCFullYear();
    if (y < 1970 || y > 2200) return null;
    var pad2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return y + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  if (typeof v === 'string') {
    var t = v.trim();
    if (t === '') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    var fh = TIPIFICACION_FECHA_HORA_TEXTO_RE.exec(t);
    if (fh) return fh[1];
    // Fase 185: tambien "dd/mm/aaaa hh:mm[:ss]" (la hora se ignora aqui).
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?)?$/i.exec(t);
    if (!m) return null;
    var dd = parseInt(m[1], 10), mm = parseInt(m[2], 10), aaaa = parseInt(m[3], 10);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    var pad2b = function (x) { return (x < 10 ? '0' : '') + x; };
    return aaaa + '-' + pad2b(mm) + '-' + pad2b(dd);
  }
  return null;
}

// ── HORA: texto "H:MM:SS a. m./p. m." (con espacio normal O NO separable
//   antes de "m."), texto de 24h "HH:MM:SS", o serial de Excel
// (fraccion de dia) -- Edwin: hora LOCAL de Colombia, nunca se convierte a
// UTC. No bloquea la fila si no se puede leer (no se usa para filtrar
// hoy, solo se guarda para uso futuro) -- devuelve null en vez de fallar.
var TIPIFICACION_HORA_AMPM_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?$/i;
var TIPIFICACION_HORA_24H_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
function tipificacionParseHora(v) {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return null;
    var fraccion = v - Math.floor(v);
    var totalSeg = Math.round(fraccion * 86400);
    if (totalSeg < 0 || totalSeg >= 86400) return null;
    var hh0 = Math.floor(totalSeg / 3600), mm0 = Math.floor((totalSeg % 3600) / 60), ss0 = totalSeg % 60;
    var p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return p2(hh0) + ':' + p2(mm0) + ':' + p2(ss0);
  }
  if (typeof v !== 'string') return null;
  // Normaliza CUALQUIER espacio (incluido el espacio NO separable que
  // trae "p. m." en el archivo real de Edwin -- s de JS ya lo cubre) a
  // espacio comun antes de comparar contra los patrones -- sin esto,
  // "6:06:08 p. m." no calzaria contra un regex con espacio literal.
  var t = v.replace(/s+/g, ' ').trim();
  if (t === '') return null;
  var p2b = function (x) { return (x < 10 ? '0' : '') + x; };
  var mAmPm = TIPIFICACION_HORA_AMPM_RE.exec(t);
  if (mAmPm) {
    var hh = parseInt(mAmPm[1], 10);
    var mm = parseInt(mAmPm[2], 10);
    var ss = mAmPm[3] ? parseInt(mAmPm[3], 10) : 0;
    if (hh < 1 || hh > 12 || mm > 59 || ss > 59) return null;
    var esPM = /p/i.test(mAmPm[4]);
    if (esPM && hh !== 12) hh += 12;
    if (!esPM && hh === 12) hh = 0;
    return p2b(hh) + ':' + p2b(mm) + ':' + p2b(ss);
  }
  var m24 = TIPIFICACION_HORA_24H_RE.exec(t);
  if (m24) {
    var hh2 = parseInt(m24[1], 10), mm2 = parseInt(m24[2], 10), ss2 = m24[3] ? parseInt(m24[3], 10) : 0;
    if (hh2 > 23 || mm2 > 59 || ss2 > 59) return null;
    return p2b(hh2) + ':' + p2b(mm2) + ':' + p2b(ss2);
  }
  return null;
}

function tipificacionParseDuracion(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? Math.round(n) : null;
}

// Fase 116 (archivo real HistCDR de Edwin, export completo de Wolkvox): DATE
// ahi trae FECHA Y HORA juntas en una sola celda (serial de Excel con
// fraccion de dia), a diferencia del formato viejo "hoja DATA" (fecha sola,
// HORA en columna aparte). Ademas, con cellNF:true (necesario para que
// Trafico detecte el formato de % real, ver cargas.js) SheetJS convierte esa
// celda numerica a un objeto Date dentro de XLSX.utils.sheet_to_json(ws,
// {header:1}) -- mismo hallazgo exacto que WAIT_TIME/AHT en
// traficoValorCrudoSiFechaBoxeada (trafico-logic.js, Fase 115): esa
// conversion depende de la zona horaria LOCAL de quien sube el archivo (acá
// confirmado contra el archivo real: Bogota, -5h, boxea "18:06:08" local
// como "23:06:07.999Z"), asi que leer HORA desde el objeto Date boxeado con
// getters UTC daria la hora CORRIDA 5 horas. En vez de eso, se recupera el
// valor NUMERICO original directamente de la celda cruda (`ws`), que
// SheetJS nunca altera -- de ahi la aritmetica pura (Math.floor para la
// fecha, fraccion*86400 para la hora) queda sin ninguna dependencia de zona
// horaria. Mismos helpers duplicados a proposito (criterio ya establecido en
// este archivo "gemelo" de trafico-logic.js).
function tipificacionCeldaRef(fila0based, col0based) {
  var col = '';
  var n = col0based;
  do {
    col = String.fromCharCode(65 + (n % 26)) + col;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return col + (fila0based + 1);
}
function tipificacionValorCrudoSiFechaBoxeada(v, ws, fila0based, col0based) {
  if (!(v instanceof Date) || !ws) return v;
  var cell = ws[tipificacionCeldaRef(fila0based, col0based)];
  return (cell && cell.t === 'n' && typeof cell.v === 'number') ? cell.v : v;
}

// ── Presentacion (NUNCA se guarda asi, solo para mostrar): "_" -> espacio,
// y el valor COMPLETO "-" -> "Sin tipificacion". Cualquier otro valor con
// un "-" que no sea el marcador exacto de "sin tipificar" no se toca
// (ej. una tipificacion real que trajera un guion como parte del texto).
function tipificacionEtiqueta(valorOriginal) {
  var v = String(valorOriginal == null ? '' : valorOriginal);
  if (v.trim() === '-') return 'Sin tipificación';
  // Fase 87 (tema C): mayuscula inicial por palabra (siglas intactas, "_"
  // como espacio) -- mismo criterio que el resto de nombres que vienen de
  // los datos. El valor guardado/filtrado nunca cambia, solo esta etiqueta.
  return _tipificacionTexto.textoFormatoNombre(v);
}

// ── Parseo de filas (aoa = array-of-arrays, fila 0 = encabezados) ───────
// `ws` (Fase 116, opcional): worksheet CRUDO de SheetJS -- si viene, DATE se
// recupera sin el boxeo a Date (ver tipificacionValorCrudoSiFechaBoxeada) y,
// cuando el archivo NO trae columna HORA separada (export completo HistCDR),
// la hora se saca de la fraccion de dia de ESE MISMO valor de DATE. Sin `ws`
// (o con el formato viejo, que SI trae HORA aparte), el comportamiento es
// EXACTAMENTE igual al de siempre.
// `canal` (Fase 122, opcional): 'LLAMADAS' o 'WHATSAPP' -- SOLO decide si se
// aplica la eliminacion de duplicados exactos de la Fase 88 (ver mas abajo).
// Sin este parametro (o con 'LLAMADAS'), el comportamiento es EXACTAMENTE
// igual al de siempre.
// `opciones` (Fase 131, Parte 3, opcional): { codificacionesExcluidas }.
// Sin este parametro (el caso de ORLANT, que nunca lo pasa), ninguna fila
// se excluye -- comportamiento EXACTAMENTE igual al de siempre. Mobilize
// pasa `{ codificacionesExcluidas: TIPIFICACION_CDR_EXCLUIR_POR_DEFECTO }`
// (ver ese comentario arriba) desde su propio llamador.
function tipificacionParseFilas(aoa, ws, canal, opciones) {
  if (!aoa || !aoa.length) return { error: 'El archivo está vacío.' };
  var codificacionesExcluidas = (opciones && opciones.codificacionesExcluidas) || [];
  var map = tipificacionColIndexMap(aoa[0]);
  // Fase 168: HistChat de WhatsApp por SKILL_ID (sin SKILL_NAME).
  var porSkillId = canal === 'WHATSAPP' && map.skill === undefined && map.skillId !== undefined;
  var skillsWhatsapp = (opciones && opciones.skillsWhatsapp) || null;
  var faltantes = TIPIFICACION_COLUMNAS_OBLIGATORIAS.filter(function (c) { return map[c.key] === undefined && !(porSkillId && c.key === 'skill'); });
  if (faltantes.length) {
    return {
      error: 'Faltan columnas obligatorias: ' + faltantes.map(function (c) { return c.label; }).join(', ') + '.',
    };
  }
  if (porSkillId && !skillsWhatsapp) {
    return { error: 'Este archivo trae SKILL_ID y no SKILL_NAME: falta la tabla de skills de WhatsApp de este cliente (Cargar Datos, "Skills de WhatsApp").' };
  }
  // Fase 191: columna TELEPHONE solo con marcarUnicasDia (Llamadas); -1 = no se marca.
  var marcarUnicas = !!(opciones && opciones.marcarUnicasDia) && canal === 'LLAMADAS';
  var idxTel = marcarUnicas ? tipificacionIndiceTelefono(aoa[0]) : -1;
  // Fase 194 (Mobilize): cada fila con SKILL_NAME "-" es una llamada de
  // salida y se cuenta TODA -- ni la codificacion de prueba ni el
  // deduplicado exacto de la Fase 88 la quitan (antes se perdian: septiembre
  // 67 en el CDR y 64 en el tablero). Se avisa cuantas se conservaron.
  var conservarGuion = !!(opciones && opciones.conservarSalidaGuion) && canal === 'LLAMADAS';
  var guionPruebaConservadas = 0;
  var ignoradasPorSkill = {}; // Fase 168 -- {SKILL_ID: cantidad}, un solo aviso al final
  // Fase 185: ninguna fila se pierde en silencio -- conteo por causa, un
  // resumen al principio de los avisos.
  var omitidas = { faltaDato: 0, fecha: 0, futura: 0 };
  var filasLeidas = 0;
  var sinFechaCierre = 0;
  var sinNombrePorSkill = {}; // Fase 183 -- {SKILL_ID: cantidad} guardadas como "Skill <ID>"

  var filas = [];
  var avisos = [];
  var excluidasPorCodificacion = {}; // Fase 131, Parte 3 -- {codificacion: cantidad}
  var otroTipoInteraccionAvisado = false; // 1 solo aviso resumen, no uno por fila
  // Con filas en blanco en medio, la fila de `aoa` no es la de la hoja: sin esto se tomaba la fecha de OTRA fila.
  var pos = _tipificacionTraficoLogica.traficoPosicionCeldas(aoa, ws);
  for (var i = 1; i < aoa.length; i++) {
    var row = aoa[i];
    if (!row || row.every(function (v) { return v === '' || v === null || v === undefined; })) continue;
    filasLeidas++;
    var filaNum = (pos ? pos.fila(i) : i) + 1; // la fila que se ve en Excel

    var agente = tipificacionNormTexto(row[map.agente]);
    var tipificacion = tipificacionNormTexto(row[map.tipificacion]);
    var skill;
    var skillIdWpp = null;
    if (porSkillId) {
      skillIdWpp = tipificacionNormTexto(row[map.skillId]);
      skill = Object.prototype.hasOwnProperty.call(skillsWhatsapp, skillIdWpp) ? tipificacionNormTexto(skillsWhatsapp[skillIdWpp]) : '';
      // Fase 183 (pedido de Edwin): un SKILL_ID que no esta en la tabla ya no
      // se pierde: se guarda como "Skill <ID>" (un solo aviso al final). Sin
      // SKILL_ID, la fila se sigue ignorando.
      if (!skill && skillIdWpp) {
        sinNombrePorSkill[skillIdWpp] = (sinNombrePorSkill[skillIdWpp] || 0) + 1;
        skill = 'Skill ' + skillIdWpp;
      }
      if (!skill) {
        ignoradasPorSkill['(vacio)'] = (ignoradasPorSkill['(vacio)'] || 0) + 1;
        continue;
      }
    } else {
      skill = tipificacionNormTexto(row[map.skill]);
    }
    var colFecha = map.fecha;
    if (porSkillId && map.fechaCierre !== undefined) {
      var cierreCrudo = row[map.fechaCierre];
      if (cierreCrudo !== null && cierreCrudo !== undefined && String(cierreCrudo).trim() !== '' && String(cierreCrudo).trim() !== '-') colFecha = map.fechaCierre;
      else sinFechaCierre++;
    }
    var fechaCrudo = pos ? tipificacionValorCrudoSiFechaBoxeada(row[colFecha], ws, pos.fila(i), pos.col(colFecha)) : row[colFecha];
    var fecha = tipificacionParseFecha(fechaCrudo);
    // Sin columna HORA propia (export completo HistCDR, Fase 116): si DATE
    // trae fraccion de dia (hora real pegada a la fecha), se saca de ahi --
    // nunca si la fraccion es exactamente 0 (fecha sin hora, no se inventa
    // "00:00:00" como si fuera un dato real).
    var horaDesdeFecha = null;
    if (map.hora === undefined && typeof fechaCrudo === 'number') {
      var fraccionFecha = fechaCrudo - Math.floor(fechaCrudo);
      if (fraccionFecha > 1e-6) horaDesdeFecha = tipificacionParseHora(fechaCrudo);
    } else if (map.hora === undefined && typeof fechaCrudo === 'string') {
      var fhTexto = TIPIFICACION_FECHA_HORA_TEXTO_RE.exec(fechaCrudo.trim());
      if (fhTexto) horaDesdeFecha = tipificacionParseHora(fhTexto[2]);
    }
    var hora = map.hora !== undefined ? tipificacionParseHora(row[map.hora]) : horaDesdeFecha;
    var duracionMin = map.duracionMin !== undefined ? tipificacionParseDuracion(row[map.duracionMin]) : null;

    if (!agente || !tipificacion || !skill) {
      omitidas.faltaDato++;
      avisos.push('Fila ' + filaNum + ': falta un dato obligatorio (agente/tipificación/skill), se omitió.');
      continue;
    }
    if (!fecha) {
      omitidas.fecha++;
      avisos.push('Fila ' + filaNum + ': ' + (colFecha === map.fechaCierre ? 'DATE_CLOSE' : 'DATE') + ' inválida o vacía, se omitió.');
      continue;
    }
    // Fase 86 (tema 2): fecha futura -> se rechaza (nunca "posterior a
    // hoy": un dia cualquiera del mes en curso es valido); fecha anterior
    // a 2020 -> solo se advierte, no se omite.
    if (_tipificacionFechaLimites.fechaLimitesEsFutura(fecha)) {
      omitidas.futura++;
      avisos.push('Fila ' + filaNum + ' (' + agente + '): DATE ' + fecha + ' está en el futuro, se omitió.');
      continue;
    }
    if (_tipificacionFechaLimites.fechaLimitesEsSospechosaAntigua(fecha)) {
      avisos.push('Fila ' + filaNum + ' (' + agente + '): DATE ' + fecha + ' es anterior a 2020, revisa si está bien digitada (no se omitió).');
    }

    // Fase 131, Parte 3 (configurable, decision tomada con el usuario,
    // pendiente de confirmar con Edwin): filas de prueba mezcladas con
    // datos reales (ej. DESCRIPTION_COD_ACT="PRUEBA") se excluyen DESPUES
    // de validar que la fila es por lo demas valida -- nunca se cuentan
    // como "omitida por dato faltante", se cuentan aparte para que el
    // preview diga cuantas se excluyeron y por que.
    var guionOriginal = !porSkillId && tipificacionNormTexto(row[map.skill]) === '-';
    if (codificacionesExcluidas.indexOf(tipificacion) !== -1) {
      if (conservarGuion && guionOriginal) {
        guionPruebaConservadas++; // Fase 194: una fila "-" nunca se excluye
      } else {
        excluidasPorCodificacion[tipificacion] = (excluidasPorCodificacion[tipificacion] || 0) + 1;
        continue;
      }
    }

    // Fase 131, Parte 3: columnas nuevas del CDR de Mobilize, todas
    // opcionales -- ver el comentario de TIPIFICACION_COLUMNAS arriba.
    var duracionSeg = map.duracionSeg !== undefined ? tipificacionParseDuracion(row[map.duracionSeg]) : null;
    // COD_ACT SIEMPRE como texto (nunca Number()) -- al menos 1 fila real
    // trae "TIMEOUTACW".
    var codAct = map.codAct !== undefined && row[map.codAct] != null && String(row[map.codAct]).trim() !== ''
      ? String(row[map.codAct]).trim() : null;
    var tipoInteraccion = null;
    if (porSkillId) {
      tipoInteraccion = skillIdWpp === TIPIFICACION_SKILL_ID_SALIDA_WHATSAPP ? 'outbound_ma' : 'inbound';
    } else if (canal === 'WHATSAPP' && map.skillId !== undefined && tipificacionNormTexto(row[map.skillId]) === TIPIFICACION_SKILL_ID_SALIDA_WHATSAPP) {
      // Fase E4: con SKILL_NAME y SKILL_ID (la hoja que arma la API desde chat_1), el SKILL_ID 0 sigue siendo salida.
      tipoInteraccion = 'outbound_ma';
    } else if (map.tipoInteraccion !== undefined) {
      var tipoCrudo = tipificacionNormTexto(row[map.tipoInteraccion]).toLowerCase();
      if (tipoCrudo === '') {
        tipoInteraccion = null;
      } else if (TIPIFICACION_CDR_TIPO_INTERACCION_SALIDA.indexOf(tipoCrudo) !== -1) {
        tipoInteraccion = 'outbound_ma';
      } else if (TIPIFICACION_CDR_TIPO_INTERACCION_VALIDOS.indexOf(tipoCrudo) !== -1) {
        tipoInteraccion = tipoCrudo;
      } else {
        tipoInteraccion = 'otro';
        if (!otroTipoInteraccionAvisado) {
          avisos.push('Al menos una fila trae TYPE_INTERACTION con un valor no reconocido ("' + tipoCrudo + '", se esperaba "inbound" o "outbound_ma") -- se guardo como "otro", nunca se inventa cual de los 2 conocidos es.');
          otroTipoInteraccionAvisado = true;
        }
      }
    }
    var hungUp = map.hungUp !== undefined && row[map.hungUp] != null && String(row[map.hungUp]).trim() !== ''
      ? String(row[map.hungUp]).trim() : null;
    var skillId = map.skillId !== undefined && row[map.skillId] != null && String(row[map.skillId]).trim() !== ''
      ? String(row[map.skillId]).trim() : null;
    // Fase 168: "-" en Llamadas = salida. Fase 177: solo si el tipo es de
    // salida (outbound_ma u out_pre); inbound, internalcall*, sin tipo o un
    // tipo desconocido siguen con "-".
    if (!porSkillId && skill === '-' && map.tipoInteraccion !== undefined) {
      var tipoSalida = tipificacionNormTexto(row[map.tipoInteraccion]).toLowerCase();
      if (TIPIFICACION_CDR_TIPO_INTERACCION_SALIDA.indexOf(tipoSalida) !== -1) skill = TIPIFICACION_SKILL_SALIDA_LLAMADAS;
    }
    // Fase 174: out_pre es salida aunque traiga skill (ORLANT: CANCELACIONES Y REPROGRAMACION).
    if (!porSkillId && canal === 'LLAMADAS' && map.tipoInteraccion !== undefined && tipificacionNormTexto(row[map.tipoInteraccion]).toLowerCase() === 'out_pre') {
      skill = TIPIFICACION_SKILL_SALIDA_LLAMADAS;
    }

    var filaObj = {
      agente: agente, fecha: fecha, hora: hora, duracionMin: duracionMin, tipificacion: tipificacion, skill: skill,
      duracionSeg: duracionSeg, codAct: codAct, tipoInteraccion: tipoInteraccion, hungUp: hungUp, skillId: skillId,
    };
    if (idxTel !== -1) {
      Object.defineProperty(filaObj, '_tel', { value: String(row[idxTel] == null ? '' : row[idxTel]).replace(/[^0-9]/g, ''), configurable: true });
    }
    if (idxTel !== -1 || conservarGuion) {
      Object.defineProperty(filaObj, '_skillGuion', { value: guionOriginal, configurable: true });
    }
    filas.push(filaObj);
  }

  var totalOmitidas = omitidas.faltaDato + omitidas.fecha + omitidas.futura;
  // Con una sola omitida, su propio aviso ya dice cual y por que.
  if (totalOmitidas > 1) {
    var causas = [];
    if (omitidas.faltaDato) causas.push(omitidas.faltaDato + ' sin asesor, tipificación o skill');
    if (omitidas.fecha) causas.push(omitidas.fecha + ' con fecha inválida o vacía');
    if (omitidas.futura) causas.push(omitidas.futura + ' con fecha futura');
    avisos.unshift('De ' + filasLeidas + ' fila(s) del archivo se omitieron ' + totalOmitidas + ': ' + causas.join(', ') + ' (detalle fila por fila abajo).');
  }
  if (sinFechaCierre > 0) avisos.push(sinFechaCierre + ' fila(s) sin DATE_CLOSE: se tomó la fecha de DATE.');
  var totalIgnoradasSkill = Object.keys(ignoradasPorSkill).reduce(function (a, k) { return a + ignoradasPorSkill[k]; }, 0);
  if (totalIgnoradasSkill > 0) {
    avisos.push(totalIgnoradasSkill + ' fila(s) con un SKILL_ID que no está en la tabla de skills de WhatsApp de este cliente, se ignoraron: ' +
      Object.keys(ignoradasPorSkill).sort().map(function (k) { return k + ' (' + ignoradasPorSkill[k] + ')'; }).join(', ') +
      '. Si alguno es de WhatsApp, agréguelo en "Skills de WhatsApp".');
  }
  var totalSinNombre = Object.keys(sinNombrePorSkill).reduce(function (a, k) { return a + sinNombrePorSkill[k]; }, 0);
  if (totalSinNombre > 0) {
    avisos.push(totalSinNombre + ' fila(s) con un SKILL_ID que no está en la tabla de skills de WhatsApp de este cliente, se guardaron como "Skill <ID>": ' +
      Object.keys(sinNombrePorSkill).sort().map(function (k) { return k + ' (' + sinNombrePorSkill[k] + ')'; }).join(', ') +
      '. Para verlas con su nombre, agréguelo en "Skills de WhatsApp".');
  }
  var totalExcluidas = Object.keys(excluidasPorCodificacion).reduce(function (a, k) { return a + excluidasPorCodificacion[k]; }, 0);
  if (totalExcluidas > 0) {
    var detalleExclusion = Object.keys(excluidasPorCodificacion).map(function (k) {
      return tipificacionEtiqueta(k) + ' (' + excluidasPorCodificacion[k] + ')';
    }).join(', ');
    avisos.push('Se excluyeron ' + totalExcluidas + ' fila(s) por codificación de prueba (lista configurable): ' + detalleExclusion + '.');
  }

  if (!filas.length) {
    return { error: 'Ninguna fila válida (revisa los avisos anteriores).', avisos: avisos, excluidas: totalExcluidas, ignoradasPorSkill: totalIgnoradasSkill };
  }
  // Fase 88: solo filas EXACTAMENTE iguales en TODAS las columnas (mismo
  // agente/fecha/hora/duracionMin/tipificacion/skill) -- nunca "casi
  // iguales". Se avisa cuantas se quitaron para que la persona pueda
  // cancelar la carga si no esta de acuerdo.
  //
  // Fase 122 (hallazgo real, export HistChat de WhatsApp de Wolkvox): esta
  // regla NUNCA se aplica al canal WHATSAPP. En Wolkvox cada fila de
  // HistChat es un chat DISTINTO con su propio CONN_ID (que nunca se lee ni
  // se guarda, ver PRIVACIDAD en el encabezado de este archivo) -- un envio
  // masivo (ej. NO_CONTESTAN de 3P/CONFIRMACIONES) genera varios chats
  // reales en el mismo segundo, por el mismo asesor, con la MISMA
  // tipificacion: identicos en todas las columnas que SI se guardan, pero
  // NO duplicados. Confirmado contra el archivo real: 226 filas asi, 0
  // repetidas con la misma tupla agente+fecha+tipificacion+skill (serian
  // coincidencias reales, no defectos de carga). Llamadas y el formato
  // viejo de Tipificacion de WhatsApp (que SI trae SKILL_NAME, Fase 77)
  // siguen aplicando esta regla exactamente igual que siempre.
  // Fase 168: cuantas son de salida (outbound_ma), para la vista previa.
  var deSalida = function (lista) { return lista.filter(function (x) { return x.tipoInteraccion === 'outbound_ma'; }).length; };
  if (canal === 'WHATSAPP') {
    return { filas: filas, avisos: avisos, excluidas: totalExcluidas, ignoradasPorSkill: totalIgnoradasSkill, salida: deSalida(filas) };
  }
  // Fase 194: con conservarSalidaGuion, el deduplicado exacto solo mira las
  // filas que NO son "-" (el orden de las filas no cambia).
  var dedup;
  if (conservarGuion) {
    var noGuion = _tipificacionDuplicadosExactos.quitarDuplicadosExactos(filas.filter(function (f) { return !f._skillGuion; }));
    var quedan = new Set(noGuion.filas);
    dedup = { filas: filas.filter(function (f) { return f._skillGuion || quedan.has(f); }), quitadas: noGuion.quitadas };
  } else {
    dedup = _tipificacionDuplicadosExactos.quitarDuplicadosExactos(filas);
  }
  if (guionPruebaConservadas > 0) {
    avisos.push(guionPruebaConservadas + ' fila(s) de salida (SKILL_NAME "-") con codificación de prueba se conservaron: cada fila "-" cuenta como llamada de salida.');
  }
  if (dedup.quitadas > 0) {
    avisos.push(
      'Se encontraron ' + dedup.quitadas + ' fila(s) exactamente duplicada(s) ' +
      '(mismos valores en TODAS las columnas, incluida fecha y hora) -- se conservo solo 1 de cada una.'
    );
  }
  var unicasDia = null;
  if (marcarUnicas && idxTel === -1) {
    avisos.push('El archivo no trae TELEPHONE: no se pueden contar las llamadas únicas de ingreso de estas fechas (Tipificación se guarda igual).');
  } else if (idxTel !== -1) {
    unicasDia = _tipificacionMarcarUnicasDia(dedup.filas);
    if (unicasDia.sinTelefono) avisos.push(unicasDia.sinTelefono + ' fila(s) de ingreso sin TELEPHONE: cada una cuenta como una llamada única.');
  }
  dedup.filas.forEach(function (f) { delete f._tel; delete f._skillGuion; }); // marcas internas, nunca viajan
  return { filas: dedup.filas, avisos: avisos, excluidas: totalExcluidas, ignoradasPorSkill: totalIgnoradasSkill, salida: deSalida(dedup.filas), unicasDia: unicasDia };
}

// Fase 131, Parte 3: "conectada" para una llamada SALIENTE (outbound_ma) --
// Regla B (configurable, ver TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO
// arriba): conectada = su codificacion NO esta en la lista de "no
// conectada". Pura, reutilizable server-side para las tarjetas de salida
// (server/tipificaciones.js la reimplementa igual de simple sobre SQL, sin
// requerir este archivo -- el servidor nunca requiere public/js/*).
function tipificacionEsConectada(tipificacionValor, listaNoConectada) {
  var lista = listaNoConectada || TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO;
  return lista.indexOf(tipificacionValor) === -1;
}

// Fase 174: lista de "no conectada" del cliente (parametros del registro de
// clientes, salidaNoConectada); sin ese parametro, la de siempre.
function tipificacionNoConectadaDe(parametros) {
  var l = parametros && parametros.salidaNoConectada;
  return Array.isArray(l) && l.length ? l : TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO;
}

function tipificacionFilaComoArray(f) {
  return TIPIFICACION_ORDEN_ARRAY.map(function (k) { return f[k]; });
}

// Primera y ultima DATE entre las filas ya parseadas -- define el periodo
// (dia a dia, sin hora) que la carga va a REEMPLAZAR para este canal.
function tipificacionRangoFechas(filas) {
  if (!filas || !filas.length) return null;
  var min = filas[0].fecha, max = filas[0].fecha;
  filas.forEach(function (f) {
    if (f.fecha < min) min = f.fecha;
    if (f.fecha > max) max = f.fecha;
  });
  return { desde: min, hasta: max };
}

// Doble modo: global en el navegador, require() en Node para las pruebas.
// ── Fase 205 (pedido de Edwin): listado completo de tipificaciones ──
// Cuantas porciones caben legibles en la torta segun el ancho del contenedor
// (px): leyenda a la derecha en escritorio, abajo en el celular.
function tipificacionMaxPorciones(ancho) {
  var a = Number(ancho) || 0;
  if (a >= 900) return 20;
  if (a >= 600) return 15; // Fase 206: a 1440 px la torta va junto a la tabla (~660 px)
  return 10;
}
// Porciones de la torta a partir del listado COMPLETO (`todas`, cualquier
// orden): todas si caben; si no, las max-1 mas grandes + una "Otras (N
// tipificaciones)" con `incluye` (cuales son, de mayor a menor) para el
// tooltip. Nunca una "Otras" de una sola tipificacion (se muestra tal cual).
function tipificacionPorcionesTorta(todas, maxPorciones) {
  var ordenado = (todas || []).slice().sort(function (a, b) { return b.cantidad - a.cantidad; });
  var max = Math.max(2, Number(maxPorciones) || 2);
  if (ordenado.length <= max) return ordenado.map(function (r) { return { tipificacion: r.tipificacion, cantidad: r.cantidad }; });
  var visibles = ordenado.slice(0, max - 1);
  var resto = ordenado.slice(max - 1);
  return visibles.map(function (r) { return { tipificacion: r.tipificacion, cantidad: r.cantidad }; }).concat([{
    tipificacion: 'Otras (' + resto.length + ' tipificaciones)',
    cantidad: resto.reduce(function (a, r) { return a + r.cantidad; }, 0),
    esOtras: true,
    distintas: resto.length,
    incluye: resto.map(function (r) { return { tipificacion: r.tipificacion, cantidad: r.cantidad }; }),
  }]);
}
// Fase 206: reemplaza cada color repetido por el siguiente de `extra` que no
// se haya usado; los que no se repiten quedan igual (cada tipificacion
// conserva su color de siempre).
function tipificacionSinRepetirConExtra(colores, extra) {
  var usados = {};
  var libres = (extra || []).filter(function (c) { return (colores || []).indexOf(c) === -1; });
  return (colores || []).map(function (c) {
    if (usados[c] && libres.length) c = libres.shift();
    usados[c] = true;
    return c;
  });
}
// Fase 289 (revision del 07/11, #12): porcentaje con coma decimal, 2 decimales y
// espacio antes del % ("72,97 %"), igual que la tabla de Tipificacion. "" sin valor.
function tipificacionPctTexto(pct) {
  if (pct === null || pct === undefined || !isFinite(Number(pct))) return '';
  return Number(pct).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
}

// Las tres tarjetas de la salida: [cifra, nombre]. resumen: { total, conectadas, noConectadas } de /resumen-salida o /totales. Las dibujan la pestaña
// Tipificación (tipificacion.js) y el tablero nuevo de MOBILIZE (orlant-nuevo-mobilize-encuesta.js).
function tipificacionTarjetasSalida(resumen) {
  var pct = resumen.total ? Math.round((resumen.conectadas / resumen.total) * 10000) / 100 : null;
  return [[resumen.total, 'Llamadas de salida'], [resumen.conectadas, 'Conectadas' + (pct === null ? '' : ' (' + tipificacionPctTexto(pct) + ')')], [resumen.noConectadas, 'No conectadas']];
}

// "1.234 (12,34 %)" con coma decimal.
function tipificacionCantidadPct(cantidad, total) {
  var pct = total ? Math.round((cantidad / total) * 10000) / 100 : 0;
  return Number(cantidad || 0).toLocaleString('es-CO') + ' (' + pct.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %)';
}
// Lineas del tooltip de "Otras": cuales entran ahi, con su cantidad y %; si
// son muchas, las primeras `tope` y "y N mas (ver «Ver datos»)".
function tipificacionLineasOtras(porcion, total, etiquetar, tope) {
  var lista = (porcion && porcion.incluye) || [];
  var t = Math.max(1, Number(tope) || 15);
  var et = typeof etiquetar === 'function' ? etiquetar : function (x) { return x; };
  var lineas = lista.slice(0, t).map(function (r) { return '· ' + et(r.tipificacion) + ': ' + tipificacionCantidadPct(r.cantidad, total); });
  if (lista.length > t) lineas.push('… y ' + (lista.length - t) + ' más (ver «Ver datos»)');
  return lineas;
}

// Fase 232 (pedido de Edwin, 04/11, ORLANT): la pestaña sigue a MESES sin
// filtro propio. Con meses NO seguidos (Ago + Oct) un solo Desde/Hasta
// contaria septiembre: se parte en tramos de meses seguidos, cada uno con su
// Desde/Hasta, y se suman los resultados. Meses AAAA-MM, en cualquier orden.
function tipificacionTramosMeses(meses) {
  var l = (meses || []).filter(function (m) { return /^\d{4}-\d{2}$/.test(m); })
    .filter(function (m, i, a) { return a.indexOf(m) === i; }).sort();
  var sig = function (m) {
    var a = parseInt(m.slice(0, 4), 10), n = parseInt(m.slice(5, 7), 10) + 1;
    if (n === 13) { a += 1; n = 1; }
    return a + '-' + (n < 10 ? '0' + n : '' + n);
  };
  var fin = function (m) {
    var d = new Date(Date.UTC(parseInt(m.slice(0, 4), 10), parseInt(m.slice(5, 7), 10), 0)).getUTCDate();
    return m + '-' + (d < 10 ? '0' + d : '' + d);
  };
  var tramos = [];
  l.forEach(function (m) {
    var u = tramos[tramos.length - 1];
    if (u && sig(u.ultimo) === m) u.ultimo = m;
    else tramos.push({ primero: m, ultimo: m });
  });
  return tramos.map(function (t) { return { desde: t.primero + '-01', hasta: fin(t.ultimo) }; });
}
// Suma varias respuestas de /por-tipo (una por tramo): `todas` por
// tipificacion (de mayor a menor) y `total`. `datos` = `todas` (la torta y
// Exportar agrupan desde `todas`).
function tipificacionSumarPorTipo(partes) {
  var por = {};
  var orden = [];
  var total = 0;
  (partes || []).forEach(function (r) {
    if (!r) return;
    total += r.total || 0;
    (r.todas || r.datos || []).forEach(function (x) {
      if (x.esOtras) return;
      if (!(x.tipificacion in por)) { por[x.tipificacion] = 0; orden.push(x.tipificacion); }
      por[x.tipificacion] += x.cantidad || 0;
    });
  });
  var todas = orden.map(function (k) { return { tipificacion: k, cantidad: por[k] }; })
    .sort(function (a, b) { return b.cantidad - a.cantidad; });
  return { datos: todas, todas: todas, total: total };
}
// Suma campos numericos de varias respuestas (salida-por-linea).
function tipificacionSumarCampos(partes, campos) {
  var base = Object.assign({}, (partes || [])[0] || {});
  campos.forEach(function (c) {
    base[c] = (partes || []).reduce(function (a, r) { return a + ((r && r[c]) || 0); }, 0);
  });
  return base;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    tipificacionMaxPorciones: tipificacionMaxPorciones,
    tipificacionPorcionesTorta: tipificacionPorcionesTorta,
    tipificacionCantidadPct: tipificacionCantidadPct,
    tipificacionLineasOtras: tipificacionLineasOtras,
    tipificacionSinRepetirConExtra: tipificacionSinRepetirConExtra,
    TIPIFICACION_COLUMNAS: TIPIFICACION_COLUMNAS,
    TIPIFICACION_ORDEN_ARRAY: TIPIFICACION_ORDEN_ARRAY,
    tipificacionCeldaRef: tipificacionCeldaRef,
    tipificacionValorCrudoSiFechaBoxeada: tipificacionValorCrudoSiFechaBoxeada,
    tipificacionColIndexMap: tipificacionColIndexMap,
    tipificacionNormTexto: tipificacionNormTexto,
    tipificacionParseFecha: tipificacionParseFecha,
    tipificacionParseHora: tipificacionParseHora,
    tipificacionParseDuracion: tipificacionParseDuracion,
    tipificacionEtiqueta: tipificacionEtiqueta,
    tipificacionParseFilas: tipificacionParseFilas,
    tipificacionFilaComoArray: tipificacionFilaComoArray,
    tipificacionRangoFechas: tipificacionRangoFechas,
    tipificacionEsConectada: tipificacionEsConectada,
    tipificacionNoConectadaDe: tipificacionNoConectadaDe,
    TIPIFICACION_CDR_COLUMNAS_PII_PROHIBIDAS: TIPIFICACION_CDR_COLUMNAS_PII_PROHIBIDAS,
    TIPIFICACION_CDR_EXCLUIR_POR_DEFECTO: TIPIFICACION_CDR_EXCLUIR_POR_DEFECTO,
    TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO: TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO,
    TIPIFICACION_CDR_TIPO_INTERACCION_VALIDOS: TIPIFICACION_CDR_TIPO_INTERACCION_VALIDOS,
    TIPIFICACION_CDR_TIPO_INTERACCION_SALIDA: TIPIFICACION_CDR_TIPO_INTERACCION_SALIDA,
    TIPIFICACION_SKILL_SALIDA_LLAMADAS: TIPIFICACION_SKILL_SALIDA_LLAMADAS,
    TIPIFICACION_SKILL_ID_SALIDA_WHATSAPP: TIPIFICACION_SKILL_ID_SALIDA_WHATSAPP,
    tipificacionEtiquetaSkill: tipificacionEtiquetaSkill,
    tipificacionPctTexto: tipificacionPctTexto,
    TIPIFICACION_NOMBRES_SKILL_CLIENTE: TIPIFICACION_NOMBRES_SKILL_CLIENTE,
    tipificacionTramosMeses: tipificacionTramosMeses,
    tipificacionSumarPorTipo: tipificacionSumarPorTipo,
    tipificacionSumarCampos: tipificacionSumarCampos,
  };
}
