// trafico-logic.js — InConexion Platform.
//
// Logica PURA (sin DOM) del modulo de Trafico de Llamadas: parseo del export
// de Volvox (hoja DATA) y agregacion por dia/mes/anio para la grafica y los
// KPIs. Doble modo como esc.js: global en el navegador (se carga por
// <script>) y require() en Node para las pruebas
// (server/tests/trafico-logic.test.js), que corren esta MISMA logica contra
// el fixture real server/tests/fixtures/EJEMPLO.xlsx — nunca una version
// inventada.
//
// El servidor NUNCA abre el Excel: esto se ejecuta en el navegador (o en el
// proceso de test que simula el navegador), y el servidor solo recibe las
// filas ya parseadas como JSON (mismo patron que cargas.js / metas.js NSD).
'use strict';

// fecha-limites-logic.js: global en el navegador (se carga antes por
// <script>), require() en Node para las pruebas -- ver ese archivo para
// el criterio de "fecha futura" (fin del mes en curso, hora Colombia).
var _traficoFechaLimites = (typeof require === 'function') ? require('./fecha-limites-logic.js') : (typeof window !== 'undefined' ? window : this);
var _traficoMesGlobal = (typeof require === 'function') ? require('./mes-global-logic.js') : (typeof window !== 'undefined' ? window : this);

// ── Columnas del export de Volvox (hoja DATA) ───────────────────────────
// El emparejamiento es por NOMBRE de columna (normalizado), nunca por
// posicion: si Volvox reordena o agrega columnas, esto sigue funcionando.
// Solo 4 son obligatorias; el resto, si faltan, la metrica queda NULL (no
// en 0 — 0% es un dato real, "sin dato" es otra cosa).
// `aliases` (opcional, Fase 131 Parte 2): nombres alternativos de la MISMA
// columna que trae otro cliente con su propio export -- Mobilize (Volvox
// tambien, pero con sus propios encabezados) usa "TIPO DE LINEA"/"DÍA"/
// "LLAMADAS INGRESADAS"/"NIVEL DE SERVICIO 80 - 20"/"% ABANDONO" en vez de
// los nombres de ORLANT. `label` sigue siendo el nombre principal (el que
// aparece en los mensajes de error) -- agregar un alias nunca cambia el
// comportamiento para un archivo que solo trae el nombre de siempre.
var TRAFICO_COLUMNAS = [
  { key: 'skillName', label: 'SKILL_NAME', aliases: ['TIPO DE LINEA'], obligatoria: true },
  { key: 'fecha', label: 'DATE', aliases: ['DÍA', 'DIA'], obligatoria: true },
  // Fase 159: INBOUND_CALLS / ANSWER_CALLS / ABANDON_CALLS son los nombres
  // del reporte nativo de la cola de Wolkvox (hoja "HistQueue<fecha>"),
  // mismo dato (verificado contra la estructura del archivo real de agosto
  // de Mobilize: en todas sus filas INBOUND = ANSWER + ABANDON).
  { key: 'totalLlamadas', label: 'TOTAL LLAMADAS', aliases: ['LLAMADAS INGRESADAS', 'INBOUND_CALLS'], obligatoria: true },
  { key: 'contestadas', label: 'LLAMADAS CONTESTADAS', aliases: ['ANSWER_CALLS'], obligatoria: true },
  { key: 'llamadasAbandonadas', label: 'LLAMADAS ABANDONADAS', aliases: ['ABANDON_CALLS'] },
  { key: 'serviceLevel10secPct', label: 'SERVICE_LEVEL_10SEC' },
  { key: 'serviceLevel20secPct', label: 'SERVICE_LEVEL_20SEC', aliases: ['NIVEL DE SERVICIO 80 - 20'] },
  { key: 'serviceLevel30secPct', label: 'SERVICE_LEVEL_30SEC' },
  // ABANDON (columna propia de Volvox) se dejo de leer en la Fase 45: no se
  // graficaba ni se exportaba en ningun lado -- tasaAbandonoPct (mas abajo)
  // ya cubre ese dato, recalculado EXACTO desde abandonadas/total en vez de
  // depender del % que reporta Volvox. El campo sigue existiendo en la
  // columna calidad_nivel_servicio_diario.abandonPct de la base (cargas
  // viejas lo conservan); solo se retiro de este parseo hacia adelante.
  // Mobilize tambien trae esta misma columna de Volvox (mismo criterio:
  // no se lee) ademas de su propia "% ABANDONO" (alias de tasaAbandonoPct).
  // Fase 155 (reunion con Edwin, 19/10): vuelve a la lista, en su posicion
  // del reporte nativo de Wolkvox, SOLO para que la plantilla tenga las
  // mismas columnas en el mismo orden que el reporte (se pega sin tocarlo).
  // `ignorada`: el lector la reconoce pero nunca lee su valor.
  { key: 'abandonWolkvox', label: 'ABANDON', ignorada: true },
  { key: 'asaSegundos', label: 'ASA' },
  { key: 'ataSegundos', label: 'ATA' },
  { key: 'waitTimeSegundos', label: 'WAIT_TIME' },
  { key: 'ahtSegundos', label: 'AHT' },
  // Fase 155 (pedido de Edwin, 19/10): NIVEL DE ATENCION y TASA DE ABNDONO
  // los calcula el sistema (traficoPctAtencionAbandono) -- si el archivo las
  // trae, se reconocen pero su valor se IGNORA (`ignorada`), para que Edwin
  // suba el reporte de Wolkvox tal cual sin calcularlas a mano.
  { key: 'nivelAtencionPct', label: 'NIVEL DE ATENCION', ignorada: true },
  { key: 'tasaAbandonoPct', label: 'TASA DE ABNDONO', aliases: ['% ABANDONO'], ignorada: true }, // sic: asi viene de Volvox, no "corregir"
];
var TRAFICO_COLUMNAS_OBLIGATORIAS = TRAFICO_COLUMNAS.filter(function (c) { return c.obligatoria; });

// Fase 155: nivel de atencion y tasa de abandono SIEMPRE calculados por el
// sistema (nunca leidos del archivo): suma de contestadas / suma de
// ingresadas, y abandonadas / ingresadas. Si no vinieron abandonadas, se
// usan ingresadas - contestadas. Ingresadas = 0 -> null (sin dato, nunca
// 100 % ni 0 %). Recibe sumas (un dia o un periodo ya sumado).
function traficoPctAtencionAbandono(total, contestadas, abandonadas) {
  var t = Number(total) || 0;
  if (t <= 0) return { nivelAtencionPct: null, tasaAbandonoPct: null };
  var c = Number(contestadas) || 0;
  var a = abandonadas == null ? Math.max(0, t - c) : Number(abandonadas) || 0;
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  return { nivelAtencionPct: r2((c / t) * 100), tasaAbandonoPct: r2((a / t) * 100) };
}

// Abandonadas de UNA fila: las del archivo, o ingresadas - contestadas si no vinieron.
function traficoAbandonadasDe(f) {
  if (f.llamadasAbandonadas != null) return Number(f.llamadasAbandonadas) || 0;
  return Math.max(0, (Number(f.totalLlamadas) || 0) - (Number(f.contestadas) || 0));
}

// Fase 159: resumen de lo que trae una carga de Flujo de Llamadas para la
// vista previa (antes de guardar). Abandonadas como en el resto del sistema
// (traficoAbandonadasDe: si la columna no vino, ingresadas - contestadas).
function traficoResumenCarga(filas) {
  var fechas = {}, skills = {}, o = { ingresadas: 0, contestadas: 0, abandonadas: 0 };
  (filas || []).forEach(function (f) {
    fechas[f.fecha] = true; skills[f.skillName] = true;
    o.ingresadas += Number(f.totalLlamadas) || 0;
    o.contestadas += Number(f.contestadas) || 0;
    o.abandonadas += traficoAbandonadasDe(f);
  });
  var lista = Object.keys(fechas).sort();
  o.desde = lista[0] || null; o.hasta = lista[lista.length - 1] || null; o.dias = lista.length;
  o.skills = Object.keys(skills).sort();
  return o;
}

function traficoNorm(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

// Fase 75: la pantalla vieja "Metas Calidad -> Trafico/Wolkvox" (trafico.js,
// procesarArchivoTrafico) solo leia la hoja "DATA" -- la plantilla unificada
// (Fase 66, ORLANT) trae la hoja "LLAMADAS" en su lugar, con las MISMAS
// columnas (traficoColIndexMap empareja por nombre, no por posicion), asi
// que basta con preferirla si el archivo la trae. Los archivos viejos (hoja
// "DATA", o cualquier otro nombre) siguen cayendo exactamente en el mismo
// comportamiento de siempre.
function traficoElegirHoja(sheetNames) {
  var nombres = sheetNames || [];
  if (nombres.indexOf('LLAMADAS') !== -1) return 'LLAMADAS';
  if (nombres.indexOf('DATA') !== -1) return 'DATA';
  return nombres[0];
}

// Point 10 del pedido de Edwin: nunca confiar en una fila TOTAL/resumen de
// la base como si fuera una linea real — Volvox (o quien la genere) a veces
// deja una fila de cierre con SKILL_NAME tipo "TOTAL", "TOTAL GENERAL",
// "TOTALES", etc. Si esa fila tuviera ademas una fecha valida, se sumaria
// como una skill mas y duplicaria el conteo. Deteccion por palabra completa
// (no substring) para no descartar una skill real que solo contenga "total"
// como parte de un nombre mas largo por casualidad.
var TRAFICO_SKILL_TOTAL_RE = /^(gran\s+)?total(es)?(\s+general(es)?)?$/i;
function traficoEsFilaTotal(skillName) {
  return TRAFICO_SKILL_TOTAL_RE.test(String(skillName == null ? '' : skillName).trim());
}

function traficoColIndexMap(headerRow) {
  var map = {};
  (headerRow || []).forEach(function (h, i) {
    var n = traficoNorm(h);
    var col = TRAFICO_COLUMNAS.filter(function (c) {
      if (traficoNorm(c.label) === n) return true;
      return (c.aliases || []).some(function (a) { return traficoNorm(a) === n; });
    })[0];
    if (col && map[col.key] === undefined) map[col.key] = i;
  });
  return map;
}

// ── Conversiones puras (cada una testeada por separado) ─────────────────

// Serial de Excel (dias desde 1899-12-30, incluye el bug del "29-feb-1900"
// que Excel replica a proposito) -> 'YYYY-MM-DD'. Aritmetica directa sobre
// UTC (25569 = serial de 1970-01-01): NUNCA se usa Date+cellDates de
// SheetJS para esto, porque en algunos entornos esa via interpreta el
// serial con la zona horaria local y puede desplazar el dia calendario.
function traficoFechaDesdeSerial(serial) {
  var n = Number(serial);
  if (!Number.isFinite(n)) return null;
  var d = new Date(Math.round((n - 25569) * 86400000));
  if (isNaN(d.getTime())) return null;
  var y = d.getUTCFullYear();
  if (y < 1970 || y > 2200) return null;
  var m = d.getUTCMonth() + 1, day = d.getUTCDate();
  return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

// DATE: normalmente serial numerico (fecha nativa de Excel). Defensivamente
// tambien acepta texto ya formateado, por si algun export viene distinto.
//
// Fase 90 (tema B, hallazgo real: texto "dd/mm/aaaa" -- formato colombiano
// -- caia en `new Date(t)`, que en V8 asume MM/DD/AAAA (locale en-US). Con
// dia <= 12 esto NO fallaba: daba una fecha VALIDA pero CORRIDA en
// silencio (ej. "03/04/2026", 3 de abril, se leia como 4 de marzo -- mes Y
// dia cambiados, sin ningun aviso). Con dia > 12 si fallaba (null, fila
// descartada con aviso) -- inconsistente y peligroso justo en el caso mas
// comun. Ahora usa el MISMO parseo manual dd/mm/aaaa (nunca `new
// Date(texto)`) que ya usan tipificacion-logic.js/agendas-logic.js -- el
// fallback generico de `new Date(t)` se mantiene SOLO para el resto de
// formatos de texto no numericos/no dd-mm-aaaa que pudiera traer un
// export distinto.
var TRAFICO_FECHA_TEXTO_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
function traficoParseFecha(v) {
  if (typeof v === 'number') return traficoFechaDesdeSerial(v);
  if (v instanceof Date && !isNaN(v)) {
    return v.getUTCFullYear() + '-' + String(v.getUTCMonth() + 1).padStart(2, '0') + '-' + String(v.getUTCDate()).padStart(2, '0');
  }
  if (typeof v === 'string') {
    var t = v.trim();
    if (t === '') return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    if (/^\d+(\.\d+)?$/.test(t)) return traficoFechaDesdeSerial(Number(t));
    var mDmy = TRAFICO_FECHA_TEXTO_RE.exec(t);
    if (mDmy) {
      var dd = parseInt(mDmy[1], 10), mm = parseInt(mDmy[2], 10), aaaa = parseInt(mDmy[3], 10);
      if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
      var pad2 = function (x) { return (x < 10 ? '0' : '') + x; };
      return aaaa + '-' + pad2(mm) + '-' + pad2(dd);
    }
    // Fase 223 (H3): fecha con hora sin pasar por UTC (antes `new Date(t)`,
    // que desde las 7 p. m. daba el dia siguiente).
    return _traficoMesGlobal.gdFechaTextoAIso(t);
  }
  return null;
}

// WAIT_TIME / AHT: hora nativa de Excel = fraccion de dia (0.002488... ->
// 3:35 -> 215s). Vacio -> null (no 0 segundos, que seria un dato real).
// Fase 156 (B2): como ASA/ATA, tambien texto "H:MM:SS"/"MM:SS" y segundos:
// un numero >= 1 no puede ser hora de Excel (seria una espera de 24 h o
// mas), asi que son segundos.
function traficoSegundosDesdeFraccionDia(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && TRAFICO_TIEMPO_TEXTO_RE.test(v.trim())) return traficoSegundosDesdeTextoOTexto(v);
  var n = typeof v === 'number' ? v : traficoTextoANumero(v);
  if (!Number.isFinite(n)) return null;
  return n >= 1 ? Math.round(n) : Math.round(n * 86400);
}

// Fase 88: referencia de celda ('A1', 'B2', ...) sin depender de la
// libreria XLSX (este archivo es "puro", sin ninguna dependencia externa)
// -- para leer ws[ref] del worksheet crudo de SheetJS (t/z de cada celda),
// que SI llega desde cargas.js (que ya tiene XLSX cargado).
function traficoCeldaRef(fila0based, col0based) {
  var col = '';
  var n = col0based;
  do {
    col = String.fromCharCode(65 + (n % 26)) + col;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return col + (fila0based + 1);
}

// Clasifica la celda NUMERICA de una columna de porcentaje segun su
// formato REAL de Excel (nunca segun su valor): 'porcentaje' si la celda
// es numerica (t:'n') y su formato (z) contiene "%" (Excel guarda la
// FRACCION, 0.8649, y la muestra como "86.49%"); 'numero' si es numerica
// pero SIN formato de porcentaje (se toma tal cual, igual que siempre);
// null si no hay informacion de formato disponible (ws ausente, celda de
// texto, o celda vacia) -- en null, el llamador cae al comportamiento de
// SIEMPRE (nunca se adivina por el valor solo).
function traficoClasificarCeldaNumerica(ws, fila0based, col0based) {
  if (!ws) return null;
  var cell = ws[traficoCeldaRef(fila0based, col0based)];
  if (!cell || cell.t !== 'n') return null;
  return (cell.z && cell.z.indexOf('%') !== -1) ? 'porcentaje' : 'numero';
}

// Fase 115 (hallazgo real, archivo de ORLANT ago-sep/2026): WAIT_TIME/AHT
// vienen en Excel con formato de HORA real ("h:mm:ss") -- SheetJS, al leer
// con cellNF:true (necesario para la clasificacion de % de arriba), convierte
// esas celdas numericas a un objeto Date dentro de
// XLSX.utils.sheet_to_json(ws,{header:1}) (nunca en el worksheet crudo `ws`,
// que SIEMPRE conserva el numero original). Esa conversion depende de la
// ZONA HORARIA del navegador: verificado que con TZ=UTC el Date resultante
// es exacto, pero con America/Bogota (la zona del equipo que sube el
// archivo, la misma de Edwin) el motor de V8 le aplica la hora solar media
// historica de Bogota (-4:56:16, vigente en Colombia antes de 1914, que
// Node/Chrome todavia aplican para fechas de 1899) -- el Date queda
// corrido por ese desfase y WAIT_TIME/AHT se leian como null en vez del
// segundo real. En vez de intentar deshacer esa conversion (dependeria de
// la zona horaria de quien suba el archivo, fragil), se recupera el valor
// NUMERICO original directamente de la celda cruda (`ws`), que SheetJS
// nunca altera -- mismo patron que traficoClasificarCeldaNumerica.
// Sin `ws` (o si la celda cruda no es numerica), se devuelve `v` tal cual.
function traficoValorCrudoSiFechaBoxeada(v, ws, fila0based, col0based) {
  if (!(v instanceof Date) || !ws) return v;
  var cell = ws[traficoCeldaRef(fila0based, col0based)];
  return (cell && cell.t === 'n' && typeof cell.v === 'number') ? cell.v : v;
}

// Revision del 07/12/2026: fila y columna REALES de la hoja para cada fila de
// `aoa`. sheet_to_json se lee con blankrows:false (salta las filas vacias) y
// arranca donde empiezan los datos; contar desde `aoa` apuntaba a la celda de
// OTRA fila y, con una fila vacia en medio, el AHT de un dia quedaba en el
// siguiente. Devuelve { fila(i), col(c) }, o null si no se puede saber (ahi no
// se usa el formato de la celda: mejor sin dato que con el de otra fila).
function traficoPosicionCeldas(aoa, ws) {
  if (!ws) return null;
  var m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(String(ws['!ref'] || '').replace(/\$/g, ''));
  if (!m) return { fila: function (i) { return i; }, col: function (c) { return c; } }; // hoja armada a mano, sin rango
  var num = function (letras) { return letras.split('').reduce(function (n, x) { return n * 26 + x.charCodeAt(0) - 64; }, 0) - 1; };
  var c0 = num(m[1]), c1 = m[3] ? num(m[3]) : c0, r0 = Number(m[2]) - 1, r1 = m[4] ? Number(m[4]) - 1 : r0;
  var col = function (c) { return c0 + c; };
  if (r1 - r0 + 1 === aoa.length) return { fila: function (i) { return r0 + i; }, col: col };
  var reales = [];
  for (var r = r0; r <= r1; r++) {
    for (var c = c0; c <= c1; c++) {
      var cell = ws[traficoCeldaRef(r, c)];
      if (cell && cell.t !== 'z' && cell.t !== 'e' && cell.v !== undefined && cell.v !== null) { reales.push(r); break; }
    }
  }
  return reales.length === aoa.length ? { fila: function (i) { return reales[i]; }, col: col } : null;
}

// Revision del 07/12/2026: un TIEMPO (ASA, ATA, espera, AHT) escrito con formato
// de hora de Excel -> segundos, sin depender de la zona horaria. Cualquier otro
// valor se devuelve tal cual. Una fecha de calendario en una columna de tiempo
// (31 dias o mas) no es un tiempo: null.
function traficoTiempoDeCelda(v, ws, fila0based, col0based) {
  if (!(v instanceof Date)) return v;
  var crudo = traficoValorCrudoSiFechaBoxeada(v, ws, fila0based, col0based);
  return typeof crudo === 'number' && crudo >= 0 && crudo < 31 ? Math.round(crudo * 86400) : null;
}

// Fase 88: si TODOS los valores numericos de una columna SERVICE_LEVEL_* que
// llegan SIN formato de porcentaje son <=1, es ambiguo (fraccion o ya 0-100):
// se avisa UNA vez por columna; el valor leido no cambia. La usan Llamadas y
// los dos formatos de WhatsApp.
function traficoAvisosPctAmbiguo(aoa, ws, pos, map, columnas) {
  var avisos = [];
  if (!ws || !pos) return avisos;
  columnas.forEach(function (col) {
    if (!/^serviceLevel.*Pct$/.test(col.key) || map[col.key] === undefined) return;
    var valoresSinFormato = [];
    for (var r = 1; r < aoa.length; r++) {
      var raw = aoa[r] ? aoa[r][map[col.key]] : undefined;
      if (typeof raw !== 'number') continue;
      if (traficoClasificarCeldaNumerica(ws, pos.fila(r), pos.col(map[col.key])) === 'numero') valoresSinFormato.push(raw);
    }
    if (valoresSinFormato.length && valoresSinFormato.every(function (v) { return v <= 1; })) {
      avisos.push(
        'La columna "' + col.label + '" trae valores numericos <= 1 sin formato de porcentaje en Excel ' +
        '(ej. 0.56) -- no se adivino si son fracciones (x100) o ya estan en escala 0-100. Revisa esta columna antes de confirmar.'
      );
    }
  });
  return avisos;
}

// Valor de una columna opcional de Trafico ya interpretado (Llamadas y WhatsApp):
// los tiempos (clave terminada en "Segundos") con formato de hora, a segundos; los
// porcentajes, segun el formato real de la celda.
function traficoLeerOpcional(row, i, map, key, parse, ws, pos) {
  var f = pos ? pos.fila(i) : 0, c = pos ? pos.col(map[key]) : 0;
  var hoja = pos ? ws : null;
  var v = row[map[key]];
  if (/Segundos$/.test(key)) v = traficoTiempoDeCelda(v, hoja, f, c);
  return parse(v, hoja ? traficoClasificarCeldaNumerica(hoja, f, c) : null);
}

// SERVICE_LEVEL_10/20/30SEC: texto "86.49 %" / "1.62%" (con o sin espacio
// antes del %, ambos formatos aparecen en el mismo archivo real de Edwin
// -- ese camino NO CAMBIA con la Fase 88, sigue igual).
//
// `clasificacion` (Fase 88, opcional): resultado de
// traficoClasificarCeldaNumerica para ESTA celda. Solo importa cuando `v`
// es un NUMERO (celda numerica real de Excel, no texto escrito a mano):
// - 'porcentaje': la celda tiene formato de porcentaje real -> el valor
//   guardado es la FRACCION (0.8649 -> se convierte a 86.49).
// - 'numero' / null / undefined: SIN formato de porcentaje o sin
//   informacion de formato -- se toma tal cual, exactamente el mismo
//   comportamiento que antes de la Fase 88 (nunca se adivina "si es <=1
//   es fraccion", porque un 0.56% real escrito como numero terminaria
//   multiplicado por error). La columna se marca aparte como ambigua si
//   TODOS sus valores numericos sin formato son <=1 (ver traficoParseFilas).
function traficoPctDesdeTexto(v, clasificacion) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && clasificacion === 'porcentaje') {
    return Number.isFinite(v) ? Math.round(v * 10000) / 100 : null;
  }
  var s = String(v).trim();
  if (s === '') return null;
  var m = s.match(/^(-?\d+(?:[.,]\d+)?)\s*%?$/);
  if (!m) return null;
  var n = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

// NIVEL DE ATENCION / TASA DE ABNDONO: fraccion decimal (0.9838 -> 98.38).
function traficoPctDesdeFraccion(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100 * 100) / 100;
}

// Fase 163 (archivo real de Hospital La Maria): un numero en texto puede
// traer separador de miles, en formato de EE. UU. ("1,871.35") o de
// Colombia ("1.871,35"). Con los dos signos, el ultimo es el decimal y el
// otro el de miles; con un solo signo repetido ("1,234,567"), es de miles;
// con uno solo una vez ("5,5" / "884.99"), es el decimal (como siempre en
// voz). `comaSolaEsMiles`: WhatsApp siempre leyo una coma sola como de miles
// ("9,230"), y asi sigue.
function traficoTextoANumero(s, comaSolaEsMiles) {
  var t = String(s).trim().replace(/\s+/g, '');
  var coma = t.lastIndexOf(','), punto = t.lastIndexOf('.');
  if (coma !== -1 && punto !== -1) {
    t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (coma !== -1) {
    t = comaSolaEsMiles || t.indexOf(',') !== coma ? t.replace(/,/g, '') : t.replace(',', '.');
  } else if (punto !== -1 && t.indexOf('.') !== punto) {
    t = t.replace(/\./g, '');
  }
  return t === '' ? NaN : Number(t);
}

// ASA / ATA / TOTAL LLAMADAS / etc.: numero, venga como numero o como texto.
function traficoNumero(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = typeof v === 'number' ? v : traficoTextoANumero(v);
  return Number.isFinite(n) ? n : null;
}

// ASA/ATA de Mobilize vienen como TEXTO (a diferencia de ORLANT, donde ya
// son numericos) -- intenta primero traficoNumero tal cual (texto numerico
// plano, "5" -> 5, o un numero real: nunca cambia el comportamiento de
// ORLANT) y, solo si eso falla, interpreta el texto como "H:MM:SS" o
// "MM:SS" (formato de reloj) y lo convierte a segundos. Cualquier otro
// texto que no calce ninguno de los dos -> null (sin dato), nunca un
// numero inventado.
var TRAFICO_TIEMPO_TEXTO_RE = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/;
function traficoSegundosDesdeTextoOTexto(v) {
  var n = traficoNumero(v);
  if (n !== null) return n;
  if (typeof v !== 'string') return null;
  var m = TRAFICO_TIEMPO_TEXTO_RE.exec(v.trim());
  if (!m) return null;
  var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
  if (m[3] !== undefined) return a * 3600 + b * 60 + parseInt(m[3], 10); // H:MM:SS
  return a * 60 + b; // MM:SS
}

// ── Parseo de filas (aoa = array-of-arrays, como devuelve
// XLSX.utils.sheet_to_json(ws, {header:1}), fila 0 = encabezados) ───────
//
// Devuelve { error } si falta una columna obligatoria (no procesa nada), o
// { filas, avisos, skills, meses } con las filas validas + un aviso por
// cada fila descartada y por que (mismo patron que cargas.js / NSD).
//
// `ws` (Fase 88, opcional): worksheet CRUDO de SheetJS (con `cellNF:true`
// al leer el workbook) -- si viene, SERVICE_LEVEL_10/20/30SEC usan el
// FORMATO real de cada celda (ver traficoClasificarCeldaNumerica) en vez
// de adivinar por el valor. Sin `ws` (o con una version vieja de SheetJS
// sin cellNF), el comportamiento es EXACTAMENTE igual al de antes.
function traficoParseFilas(aoa, ws) {
  if (!aoa || !aoa.length) return { error: 'El archivo esta vacio.' };
  var map = traficoColIndexMap(aoa[0]);
  var faltantes = TRAFICO_COLUMNAS_OBLIGATORIAS.filter(function (c) { return map[c.key] === undefined; });
  if (faltantes.length) {
    return {
      error: 'Faltan columnas obligatorias: ' + faltantes.map(function (c) { return c.label; }).join(', ') +
        '. Sube el reporte tal cual lo descargas de Wolkvox, sin recortar columnas.',
    };
  }

  var filas = [];
  var avisos = [];
  var skillsSet = {};
  var mesesSet = {};

  var pos = traficoPosicionCeldas(aoa, ws);
  avisos = traficoAvisosPctAmbiguo(aoa, ws, pos, map, TRAFICO_COLUMNAS);

  for (var i = 1; i < aoa.length; i++) {
    var row = aoa[i];
    if (!row || row.every(function (v) { return v === '' || v == null; })) continue;
    var filaNum = (pos ? pos.fila(i) : i) + 1; // la fila que se ve en Excel

    var fecha = traficoParseFecha(row[map.fecha]);
    var skillName = row[map.skillName] == null ? '' : String(row[map.skillName]).trim();
    var totalLlamadas = traficoNumero(row[map.totalLlamadas]);
    var contestadas = traficoNumero(row[map.contestadas]);

    // MES/AÑO son redundantes con DATE y no alcanzan para reconstruir un
    // dia completo (no hay dia-del-mes en ellas) — si DATE no es valida, la
    // fila se descarta explicando por que, en vez de inventar un dia.
    if (!fecha) { avisos.push('Fila ' + filaNum + ': DATE invalida o vacia (MES/AÑO no bastan para reconstruir el dia), se omitio.'); continue; }
    if (!skillName) { avisos.push('Fila ' + filaNum + ' (' + fecha + '): SKILL_NAME vacio, se omitio.'); continue; }
    if (traficoEsFilaTotal(skillName)) { avisos.push('Fila ' + filaNum + ' (' + fecha + '): SKILL_NAME "' + skillName + '" parece una fila TOTAL/resumen de la base, se omitio (nunca se suma como si fuera una linea real).'); continue; }
    if (totalLlamadas === null || totalLlamadas < 0) { avisos.push('Fila ' + filaNum + ' (' + fecha + ', ' + skillName + '): TOTAL LLAMADAS invalido, se omitio.'); continue; }
    if (contestadas === null || contestadas < 0) { avisos.push('Fila ' + filaNum + ' (' + fecha + ', ' + skillName + '): LLAMADAS CONTESTADAS invalido, se omitio.'); continue; }
    if (contestadas > totalLlamadas) { avisos.push('Fila ' + filaNum + ' (' + fecha + ', ' + skillName + '): contestadas (' + contestadas + ') supera el total (' + totalLlamadas + '), se omitio.'); continue; }
    // Fase 86 (tema 2, hallazgo real Fase 85): una fecha mal digitada (ej.
    // "2030" en vez de "2026") corre la ventana por defecto del panel a un
    // mes casi vacio -- se rechaza, nunca "posterior a hoy" (un dia
    // cualquiera del mes en curso es valido).
    if (_traficoFechaLimites.fechaLimitesEsFutura(fecha)) { avisos.push('Fila ' + filaNum + ' (' + skillName + '): DATE ' + fecha + ' esta en el futuro, se omitio.'); continue; }
    if (_traficoFechaLimites.fechaLimitesEsSospechosaAntigua(fecha)) { avisos.push('Fila ' + filaNum + ' (' + skillName + '): DATE ' + fecha + ' es anterior a 2020, revisa si esta bien digitada (no se omitio).'); }

    var fila = {
      fecha: fecha,
      skillName: skillName,
      totalLlamadas: Math.round(totalLlamadas),
      contestadas: Math.round(contestadas),
    };
    var opcionales = [
      ['llamadasAbandonadas', traficoNumero, Math.round],
      ['serviceLevel10secPct', traficoPctDesdeTexto, null],
      ['serviceLevel20secPct', traficoPctDesdeTexto, null],
      ['serviceLevel30secPct', traficoPctDesdeTexto, null],
      ['asaSegundos', traficoSegundosDesdeTextoOTexto, null],
      ['ataSegundos', traficoSegundosDesdeTextoOTexto, null],
      ['waitTimeSegundos', traficoSegundosDesdeFraccionDia, null],
      ['ahtSegundos', traficoSegundosDesdeFraccionDia, null],
    ];
    opcionales.forEach(function (spec) {
      var key = spec[0], parse = spec[1], post = spec[2];
      if (map[key] === undefined) return; // columna no vino en el archivo -> no se toca (queda ausente, no null explicito)
      var val = traficoLeerOpcional(row, i, map, key, parse, ws, pos);
      if (val !== null) fila[key] = post ? post(val) : val;
    });

    var pcts = traficoPctAtencionAbandono(fila.totalLlamadas, fila.contestadas, fila.llamadasAbandonadas);
    if (pcts.nivelAtencionPct !== null) fila.nivelAtencionPct = pcts.nivelAtencionPct;
    if (pcts.tasaAbandonoPct !== null) fila.tasaAbandonoPct = pcts.tasaAbandonoPct;

    filas.push(fila);
    skillsSet[skillName] = true;
    mesesSet[fecha.slice(0, 7)] = true;
  }


  if (filas.length === 0) return { error: 'El archivo no tiene filas de datos validas.' };
  return {
    filas: filas,
    avisos: avisos,
    skills: Object.keys(skillsSet).sort(),
    meses: Object.keys(mesesSet).sort(),
  };
}

// Ventana movil de 12 meses (pedido explicito de Edwin, llamada 2026-09-15):
// el panel de trafico, al abrirse SIN un filtro de fechas explicito, nunca
// debe acumular años indefinidamente — siempre muestra los ultimos 12 meses
// CALENDARIO con datos, y al aparecer un mes nuevo se cae automaticamente el
// mas antiguo (ej. al llegar datos de enero-2027, se deja de ver enero-2026).
// Devuelve el primer dia ('YYYY-MM-DD') del mes que abre esa ventana de 12
// meses terminando en el mes de `maxDispFecha` — o `minDispFecha` si hay
// menos de 12 meses de historia disponible (nunca antes del primer dato
// real). El filtro de fechas explicito (Desde/Hasta en el panel) sigue
// existiendo aparte y SIEMPRE tiene prioridad: esto solo calcula el valor
// por defecto cuando el usuario no eligio nada.
function traficoVentana12Meses(maxDispFecha, minDispFecha) {
  if (!maxDispFecha) return minDispFecha || null;
  var y = Number(maxDispFecha.slice(0, 4));
  var m = Number(maxDispFecha.slice(5, 7));
  // Date.UTC maneja el "underflow" de mes (ej. mes -2) corriendo el año
  // hacia atras solo, sin aritmetica manual propensa a errores.
  var d = new Date(Date.UTC(y, m - 1 - 11, 1));
  var desde = d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-01';
  if (minDispFecha && minDispFecha > desde) return minDispFecha;
  return desde;
}

// Fase 144 (A1, hallazgo D03 de la Fase 143): decide QUE rango muestra un
// panel de trafico (Llamadas, WhatsApp, Flujo de Mobilize) en CADA dibujo.
// Antes, el selector MES solo fijaba el rango la primera vez (Fase 86): el
// rango quedaba en memoria pero el siguiente dibujo (clic en la misma
// pestaña, ir y volver, cerrar y reabrir) volvia a leer la URL -- sin fechas
// -- y caia al rango por defecto de TODOS los datos, sin aviso, debajo de un
// encabezado que seguia diciendo el mes elegido.
//
// Reglas (en este orden):
//  1. Si el mes global cambio desde la ultima sincronizacion -> ventana de
//     12 meses que TERMINA en ese mes (Fase 86). Si ese mes no tiene datos,
//     `sinDatosMes` = true (el panel muestra el aviso con "Ver <ultimo mes>").
//  2. Si no cambio y ya hay un estado en memoria (`estadoPrevio`) -> se
//     reusa TAL CUAL: sea el rango del mes, el aviso, o un rango que el
//     usuario puso a mano con "Aplicar filtros" (Fase 77, siempre se respeta).
//  3. Primer dibujo sin mes global: estado de la URL; lo que falte, con la
//     ventana por defecto (ultimos 12 meses con datos).
//
// `opts`: { mesSel ('YYYY-MM'|null), mesSincronizado, estadoPrevio,
// sinDatosPrevio, estadoURL, minDisp, maxDisp, tieneDatosMes (bool, lo
// calcula quien llama: cada canal define "tiene datos de ese mes" distinto) }.
// Devuelve { estado (copia nueva), sinDatosMes, sincronizar, origen }.
function traficoFinDeMes(mes) {
  var y = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  var d = new Date(Date.UTC(y, m, 0));
  return mes + '-' + String(d.getUTCDate()).padStart(2, '0');
}
// Fase 203: con `opts.meses` (meses de MESES, gdMesesTarjetas) y `opts.todos`
// (MESES = "Todos"), la regla 1 usa los meses en vez del mes global: Todos =
// todo lo cargado (minDisp → fin del mes de maxDisp, asi la tarjeta FCR cuenta las
// encuestas de todo ese mes); si no, del 1 del primer mes marcado al fin del
// ultimo. La clave sincronizada es 'todos' o la lista de meses.
function traficoClaveMeses(meses, todos) { return todos ? 'todos' : (meses || []).slice().sort().join(','); }
function traficoDecidirRango(opts) {
  var base = opts.estadoPrevio || opts.estadoURL || {};
  var estado = Object.assign({}, base);
  if (opts.meses) {
    var clave = traficoClaveMeses(opts.meses, opts.todos);
    if (opts.mesSincronizado !== clave) {
      var l = opts.meses.slice().sort();
      estado.desde = opts.todos || !l.length ? opts.minDisp : l[0] + '-01';
      estado.hasta = opts.todos || !l.length ? traficoFinDeMes(String(opts.maxDisp).slice(0, 7)) : traficoFinDeMes(l[l.length - 1]);
      return { estado: estado, sinDatosMes: !opts.todos && !opts.tieneDatosMes, sincronizar: true, origen: 'meses', clave: clave };
    }
    if (opts.estadoPrevio) return { estado: estado, sinDatosMes: !!opts.sinDatosPrevio, sincronizar: false, origen: 'previo' };
  }
  if (opts.mesSel && opts.mesSincronizado !== opts.mesSel) {
    estado.hasta = traficoFinDeMes(opts.mesSel);
    estado.desde = traficoVentana12Meses(estado.hasta, opts.minDisp);
    return { estado: estado, sinDatosMes: !opts.tieneDatosMes, sincronizar: true, origen: 'mes' };
  }
  if (opts.estadoPrevio) {
    return { estado: estado, sinDatosMes: !!opts.sinDatosPrevio, sincronizar: false, origen: 'previo' };
  }
  var origen = estado.desde || estado.hasta ? 'url' : 'defecto';
  if (!estado.desde) estado.desde = traficoVentana12Meses(opts.maxDisp, opts.minDisp);
  if (!estado.hasta) estado.hasta = opts.maxDisp;
  return { estado: estado, sinDatosMes: false, sincronizar: false, origen: origen };
}

// Texto del rango que se esta mostrando, para el subtitulo del panel
// ("Mostrando: 01/04/2026 – 30/09/2026"). Fechas 'YYYY-MM-DD' -> dd/mm/aaaa,
// el mismo formato que ya ven en los campos Desde/Hasta.
function traficoRangoTexto(desde, hasta) {
  // Fase 147 (pedido de Edwin): el mes en letras ('1 abr 2026'), no dd/mm/aaaa.
  var f = function (s) {
    if (!(s && /^\d{4}-\d{2}-\d{2}$/.test(s))) return '—';
    var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    return parseInt(s.slice(8, 10), 10) + ' ' + MESES[parseInt(s.slice(5, 7), 10) - 1] + ' ' + s.slice(0, 4);
  };
  return 'Mostrando: ' + f(desde) + ' – ' + f(hasta);
}

// ── Agregacion por granularidad (dia/mes/anio) + combinar/separar skills ──
//
// SIEMPRE suma los volumenes primero y recalcula los % desde esa suma —
// nunca promedia los % diarios. `nivelAtencionPct` y `tasaAbandonoPct` (las
// dos que importan para la grafica principal y sus KPIs) se recalculan de
// forma EXACTA como contestadas/total y abandonadas/total del periodo ya
// agregado. Los demas % que reporta Volvox (SERVICE_LEVEL_*) no
// tienen un numerador propio disponible aqui, asi que se agregan como
// promedio PONDERADO por TOTAL LLAMADAS del periodo (mejor aproximacion
// posible sin inventar datos; sigue sin ser un promedio simple de %).
function traficoPeriodoDe(fecha, granularidad) {
  if (granularidad === 'anio') return fecha.slice(0, 4);
  if (granularidad === 'mes') return fecha.slice(0, 7);
  return fecha;
}

function traficoFiltrarFilas(filas, opts) {
  opts = opts || {};
  var skills = opts.skills && opts.skills.length ? opts.skills : null;
  return filas.filter(function (f) {
    if (skills && skills.indexOf(f.skillName) === -1) return false;
    if (opts.sede && f.sede !== opts.sede) return false;
    if (opts.desde && f.fecha < opts.desde) return false;
    if (opts.hasta && f.fecha > opts.hasta) return false;
    return true;
  });
}

function traficoAgregar(filas, opts) {
  opts = opts || {};
  var granularidad = opts.granularidad || 'dia';
  var combinar = opts.combinar !== false;

  var buckets = {};
  var orden = [];
  // Fase 163 (pedido de Edwin, 21/10): el nivel de servicio (SERVICE_LEVEL_
  // 10/20/30SEC del reporte de Wolkvox) es el PROMEDIO SIMPLE de las filas
  // (skill-dia) del grupo: por dia y skill, el valor del reporte; en el mes,
  // el promedio de esas filas. Las filas sin dato no cuentan; las de 0 % si.
  // Ya no se pondera por llamadas (asi daba igual al nivel de atencion). El
  // nivel de atencion (contestadas / ingresadas) no cambia.
  var PCT_PROMEDIO_SIMPLE = ['serviceLevel10secPct', 'serviceLevel20secPct', 'serviceLevel30secPct'];
  // Fase 77 (hallazgo real de Edwin, 25/09): NO todos los numeros de tiempo
  // se ponderan por lo mismo. SL sigue por TOTAL (esta bien: el nivel de
  // servicio se mide sobre todas las llamadas que entraron). AHT/ASA son
  // tiempo por llamada CONTESTADA (Average Handle Time / Average Speed of
  // Answer) -- una llamada abandonada nunca la atiende un agente, no tiene
  // AHT ni ASA, asi que no debe pesar en su promedio. WAIT_TIME queda
  // ponderado por total (su definicion no depende de si la llamada se
  // contesto).
  // Fase 120 (verificacion contra el archivo real de ago-sep/2026, pedido
  // explicito de confirmar si el 0.0 de ATA en ~91% de las filas se estaba
  // tratando bien): ATA (Average Time to Abandon) es un tiempo por llamada
  // ABANDONADA, igual que AHT/ASA lo son por CONTESTADA -- una llamada que
  // se contesto nunca abandona, no tiene ATA. Ponderarlo por TOTAL (como
  // quedo en la Fase 77, "sin evidencia de que este mal") diluye el
  // promedio con dias de mucho volumen y pocos o ningun abandono: contra el
  // archivo real, el promedio de agosto quedaba en 350.92s ponderado por
  // total vs 625.13s ponderado por abandonadas (el numero correcto) --
  // practicamente la mitad del valor real. Ahora ATA pondera por
  // llamadasAbandonadas, igual que AHT/ASA ponderan por contestadas.
  var PONDERADOS_POR_TOTAL = ['waitTimeSegundos'];
  var PONDERADOS_POR_CONTESTADAS = ['asaSegundos', 'ahtSegundos'];
  var PONDERADOS_POR_ABANDONADAS = ['ataSegundos'];
  var NUM_PONDERADOS = PONDERADOS_POR_TOTAL.concat(PONDERADOS_POR_CONTESTADAS).concat(PONDERADOS_POR_ABANDONADAS);

  filas.forEach(function (f) {
    var periodo = traficoPeriodoDe(f.fecha, granularidad);
    var clave = combinar ? periodo : periodo + ' ' + f.skillName;
    if (!buckets[clave]) {
      var b0 = {
        periodo: periodo, skillName: combinar ? null : f.skillName,
        totalLlamadas: 0, contestadas: 0, llamadasAbandonadas: 0, _tieneAbandonadas: false, _abandonadasCalculo: 0,
      };
      PCT_PROMEDIO_SIMPLE.concat(NUM_PONDERADOS).forEach(function (k) { b0['_suma_' + k] = 0; b0['_peso_' + k] = 0; });
      buckets[clave] = b0;
      orden.push(clave);
    }
    var b = buckets[clave];
    var pesoTotal = Number(f.totalLlamadas) || 0;
    var pesoContestadas = Number(f.contestadas) || 0;
    var pesoAbandonadas = Number(f.llamadasAbandonadas) || 0;
    b.totalLlamadas += pesoTotal;
    b.contestadas += pesoContestadas;
    if (f.llamadasAbandonadas != null) { b.llamadasAbandonadas += f.llamadasAbandonadas; b._tieneAbandonadas = true; }
    b._abandonadasCalculo += traficoAbandonadasDe(f);
    if (f.ataSegundos != null) { b._ataReportado = true; if (Number(f.ataSegundos) !== 0) b._ataDistintoDeCero = true; }
    PCT_PROMEDIO_SIMPLE.forEach(function (k) {
      if (f[k] != null) { b['_suma_' + k] += Number(f[k]); b['_peso_' + k] += 1; }
    });
    PONDERADOS_POR_TOTAL.forEach(function (k) {
      if (f[k] != null && pesoTotal > 0) { b['_suma_' + k] += f[k] * pesoTotal; b['_peso_' + k] += pesoTotal; }
    });
    PONDERADOS_POR_ABANDONADAS.forEach(function (k) {
      if (f[k] != null && pesoAbandonadas > 0) { b['_suma_' + k] += f[k] * pesoAbandonadas; b['_peso_' + k] += pesoAbandonadas; }
    });
    PONDERADOS_POR_CONTESTADAS.forEach(function (k) {
      if (f[k] != null && pesoContestadas > 0) { b['_suma_' + k] += f[k] * pesoContestadas; b['_peso_' + k] += pesoContestadas; }
    });
  });

  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var promedioPonderado = function (b, k) { return b['_peso_' + k] > 0 ? r2(b['_suma_' + k] / b['_peso_' + k]) : null; };

  return orden.map(function (clave) {
    var b = buckets[clave];
    var out = {
      periodo: b.periodo,
      skillName: b.skillName,
      totalLlamadas: b.totalLlamadas,
      contestadas: b.contestadas,
      llamadasAbandonadas: b._tieneAbandonadas ? b.llamadasAbandonadas : null,
    };
    var pcts = traficoPctAtencionAbandono(b.totalLlamadas, b.contestadas, b._abandonadasCalculo);
    out.nivelAtencionPct = pcts.nivelAtencionPct;
    out.tasaAbandonoPct = pcts.tasaAbandonoPct;
    PCT_PROMEDIO_SIMPLE.concat(NUM_PONDERADOS).forEach(function (k) { out[k] = promedioPonderado(b, k); });
    // Fase 146 (decision de Edwin): con datos pero 0 abandonos, ATA = 0
    // (0:00), no "sin dato" -- ver traficoAtaCeroSinAbandonos.
    if (out.ataSegundos === null && traficoAtaCeroSinAbandonos({
      total: b.totalLlamadas, abandonadas: b._tieneAbandonadas ? b.llamadasAbandonadas : null,
      ataReportado: !!b._ataReportado, ataDistintoDeCero: !!b._ataDistintoDeCero,
    })) out.ataSegundos = 0;
    return out;
  }).sort(function (a, b) {
    if (a.periodo !== b.periodo) return a.periodo < b.periodo ? -1 : 1;
    return (a.skillName || '').localeCompare(b.skillName || '');
  });
}

// Fase 146 (decision de Edwin, 14/10/2026): ATA es el tiempo promedio hasta
// abandonar, ponderado por llamadas ABANDONADAS. Si en el periodo (o en el
// punto de la grafica) HAY datos pero 0 abandonos, el promedio no se puede
// calcular -- Edwin pidio verlo como 0:00 en vez de "—". Solo aplica si:
//   - hay datos (total > 0), y
//   - las abandonadas vienen reportadas y suman 0, o, si la columna de
//     abandonadas no vino, el ATA reportado es 0 en todas las filas (nunca
//     se inventa un 0 encima de un ATA real).
// Sin datos del periodo no aplica: sigue el aviso de "sin datos" de siempre.
function traficoAtaCeroSinAbandonos(o) {
  if (!o || !(Number(o.total) > 0)) return false;
  if (o.abandonadas != null) return Number(o.abandonadas) === 0;
  return !!o.ataReportado && !o.ataDistintoDeCero;
}

// ATA de un conjunto de filas YA filtradas, colapsado a un solo numero (la
// tarjeta "ATA promedio del periodo"): mismo ponderado por abandonadas que
// traficoAgregar y la misma regla de 0 abandonos -> 0. null = sin datos.
function traficoAtaPromedioPeriodo(filas) {
  var suma = 0, peso = 0, total = 0, abandonadas = 0, tieneAbandonadas = false, ataReportado = false, ataDistintoDeCero = false;
  (filas || []).forEach(function (f) {
    total += Number(f.totalLlamadas) || 0;
    if (f.llamadasAbandonadas != null) { abandonadas += Number(f.llamadasAbandonadas) || 0; tieneAbandonadas = true; }
    if (f.ataSegundos != null) { ataReportado = true; if (Number(f.ataSegundos) !== 0) ataDistintoDeCero = true; }
    var w = Number(f.llamadasAbandonadas) || 0;
    if (f.ataSegundos != null && w > 0) { suma += f.ataSegundos * w; peso += w; }
  });
  if (peso > 0) return Math.round((suma / peso) * 100) / 100;
  return traficoAtaCeroSinAbandonos({ total: total, abandonadas: tieneAbandonadas ? abandonadas : null, ataReportado: ataReportado, ataDistintoDeCero: ataDistintoDeCero }) ? 0 : null;
}

// AHT promedio de un conjunto de filas YA filtradas (skill/fecha/sede),
// colapsado a UN solo numero en vez de una serie por periodo -- misma
// formula EXACTA que usa traficoAgregar para ahtSegundos (promedio
// ponderado por LLAMADAS CONTESTADAS de cada fila, nunca un promedio
// simple de promedios diarios), asi que un numero calculado con esta
// funcion SIEMPRE coincide con lo que se ve en la sub-pestaña "AHT" de
// Trafico de Llamadas para el mismo conjunto de filas (Fase 65: conecta la
// tarjeta "AHT Promedio" de la franja global de 6 clientes a este mismo
// calculo, en vez de un dato manual de Gestion de base que puede
// desincronizarse).
//
// Fase 77 (hallazgo real de Edwin, reunion 25/09): el peso ANTES era
// `totalLlamadas` -- incorrecto. El AHT es tiempo por llamada ATENDIDA
// (Average Handle Time); una llamada abandonada nunca llega a un agente,
// asi que no tiene AHT y no deberia pesar en el promedio. Con datos reales
// de ORLANT/agosto-2026 el cambio corrige el total de las 2 lineas de 4:33
// a 4:26 (GENERAL de 5:20 a 5:18; 3P no cambia, 3:44, porque ahi
// contestadas y total casi coinciden). Mismo criterio para ASA (tiempo
// hasta que SE CONTESTA la llamada -- tampoco existe si nunca se contesto)
// -- ver traficoAgregar, mas abajo, que comparte esta misma regla.
function traficoAhtPromedioPeriodo(filas) {
  var suma = 0, peso = 0;
  (filas || []).forEach(function (f) {
    var w = Number(f.contestadas) || 0;
    if (f.ahtSegundos != null && w > 0) { suma += f.ahtSegundos * w; peso += w; }
  });
  return peso > 0 ? Math.round((suma / peso) * 100) / 100 : null;
}

// Fase 87 (tema A, nota del jefe: "siempre tener visible el nivel de
// servicio, en Resumen"): colapsa un conjunto de filas YA filtradas (el
// mismo `filtradas` que ya usa la tarjeta "Resumen" para Total/Contestadas/
// Nivel de Atencion) a UN solo numero. Fase 163 (pedido de Edwin): el
// PROMEDIO SIMPLE de las filas (skill-dia) que traen el dato -- el mismo
// criterio que traficoAgregar usa para serviceLevel10/20/30secPct; las
// filas sin dato no cuentan y las de 0 % si. Generica en `campo` (20s hoy;
// WhatsApp usa su propia version, trafico-whatsapp-logic.js). Si ninguna
// fila trae el campo, devuelve null (nunca 0 ni un numero inventado) -- la
// tarjeta debe mostrar "—", no un dato que no existe.
function traficoServiceLevelPromedioPeriodo(filas, campo) {
  var suma = 0, n = 0;
  (filas || []).forEach(function (f) {
    if (f[campo] != null) { suma += Number(f[campo]); n++; }
  });
  return n > 0 ? Math.round((suma / n) * 100) / 100 : null;
}

// ── Filtro "Skill": desplegable principal + comparador (Fase 60/65) ─────
// Fase 60 introdujo el desplegable "Skill" (una sola linea o "Todas") mas
// un listbox secundario "Comparar varias lineas" para 2+. Bug real de la
// Fase 64: el listbox del comparador podia quedar con una seleccion vieja
// de 2+ lineas (ej. cargada desde una URL compartida) y, si el usuario
// cambiaba el desplegable principal a otra linea SIN tocar el comparador,
// "Aplicar filtros" seguia usando la seleccion vieja del comparador --
// ignoraba la eleccion nueva del usuario. Esta funcion es la fuente unica
// de verdad de "quien manda": el comparador gana SOLO si tiene 2+
// seleccionadas; el resto de las veces manda el desplegable principal. El
// arreglo real (trafico.js) es que el desplegable principal, al cambiar,
// limpia la seleccion del comparador -- asi el comparador NUNCA puede
// "sobrevivir" a una eleccion nueva del usuario en el desplegable. Esta
// funcion pura queda igual de todos modos como ultima linea de defensa y
// para poder probarse sin DOM.
function traficoResolverSkillsControles(seleccionComparador, valorPrincipal) {
  var seleccion = seleccionComparador || [];
  if (seleccion.length >= 2) {
    return { skills: seleccion.slice(), modo: 'multi', skillUna: null };
  }
  if (valorPrincipal && valorPrincipal !== '__multi__') {
    return { skills: [valorPrincipal], modo: 'una', skillUna: valorPrincipal };
  }
  return { skills: [], modo: 'todas', skillUna: null };
}

// Que debe mostrar el desplegable/comparador dado el `estado.skills` YA
// resuelto (post-aplicar-filtros o al cargar desde una URL compartida).
// Misma logica que ya usaba _traficoRenderPanel (Fase 60), factorizada
// para reusarse tambien al re-dibujar la barra de filtros despues de
// aplicar (Fase 65) -- sin esto, el desplegable principal se quedaba
// mostrando una opcion vieja despues de usar el comparador en vivo
// (segundo hallazgo real de la Fase 64).
function traficoModoDisplaySkills(datosSkills, estadoSkills) {
  var todas = estadoSkills.length === datosSkills.length;
  var una = estadoSkills.length === 1 ? estadoSkills[0] : null;
  var subsetParcial = estadoSkills.length > 1 && !todas;
  return { todas: todas, una: una, subsetParcial: subsetParcial };
}

// ── Formulario "Registrar skill nuevo" (mapeo manual Wolkvox -> campana,
// hallazgo de la auditoria del flujo de carga, Fase 30/32) ──────────────
// Valida ANTES de llamar al backend -- reutiliza el mismo PUT que ya usan
// las filas existentes de la tabla de mapeo (`/calidad/trafico/skills/
// :skillName`, un upsert), asi que la unica responsabilidad de esta
// funcion es rechazar con un mensaje claro los casos que ni deberian
// llegar al servidor.
// `mapeosExistentes`: filas que YA existen en trafico_skill_mapeo (el
// ultimo GET, ya en el navegador, { skillName, campana }). Fase 163: la
// skill es por cliente, asi que solo se rechaza la misma skill en el MISMO
// cliente (esa se edita en la tabla de abajo); el mismo nombre en otro
// cliente es valido y se registra aparte (PUT con nuevo:true, nunca mueve
// el mapeo del otro cliente).
function traficoValidarNuevoMapeo(input) {
  var skillName = String((input && input.skillName) == null ? '' : input.skillName).trim();
  if (!skillName) return { error: 'Escribe el SKILL_NAME real de Wolkvox.' };
  var campana = (input && input.campana) || '';
  if (!campana) return { error: 'Selecciona la campana a la que pertenece este skill.' };
  var sedesDisponibles = (input && input.sedesDisponibles) || [];
  var sede = (input && input.sede) || '';
  if (sedesDisponibles.length && !sede) {
    return { error: 'Esta campana tiene mas de una sede: elige cual sede corresponde a este skill.' };
  }
  var mapeosExistentes = (input && input.mapeosExistentes) || [];
  if (mapeosExistentes.some(function (m) { return m.skillName === skillName && m.campana === campana; })) {
    return { error: 'El skill "' + skillName + '" ya existe para ' + campana + ' en la tabla de abajo — editalo ahi en vez de registrarlo de nuevo.' };
  }
  return { ok: true, skillName: skillName, campana: campana, sede: sedesDisponibles.length ? sede : null };
}

// Fase 227: orden de las tarjetas del resumen de Flujo de Llamadas. Sin
// `orden` del panel, el de siempre; con orden, las claves conocidas en ese
// orden y las que falten al final (ninguna tarjeta se pierde por un error de
// configuracion). "eficacia" solo cuenta si el panel la pide.
var TRAFICO_ORDEN_TARJETAS = ['total', 'contestadas', 'abandonadas', 'nivelAtencion', 'tasaAbandono', 'nivelServicio'];
// Fase 246 (pedido de Edwin, 04/11): en Trafico de Llamadas > Flujo de
// Llamadas, Nivel de servicio (20 s) va antes de Nivel de atencion. Es el
// orden de los paneles de Llamadas SIN `resumenOrden` propio (ORLANT, Aurora,
// HLM); Mobilize tiene el suyo (Fase 227) y no cambia. Trafico de WhatsApp
// sigue con TRAFICO_ORDEN_TARJETAS.
// Fase 248: Trafico de WhatsApp (todos los clientes) tambien pasa este orden,
// y el `resumenOrden` de Mobilize es este mismo + 'eficacia' al final.
var TRAFICO_ORDEN_TARJETAS_LLAMADAS = ['total', 'contestadas', 'abandonadas', 'nivelServicio', 'nivelAtencion', 'tasaAbandono'];
// Fase 244: etiqueta de cada barra de Abandono: [cantidad, "% abandono"]
// (2 lineas). Sin dato: ''. Formato es-CO (miles con punto, coma decimal).
var TRAFICO_ABANDONO_ETIQUETAS_MAX = 12;
function traficoAbandonoEtiquetaBarra(agregado) {
  var fmtN = function (n) { return Math.round(n).toLocaleString('es-CO'); };
  var fmtP = function (n) { return (Math.round(n * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' %'; };
  return function (idx) {
    var a = (agregado || [])[idx];
    if (!a || a.llamadasAbandonadas === null || a.llamadasAbandonadas === undefined) return '';
    var linea1 = fmtN(a.llamadasAbandonadas);
    return (a.tasaAbandonoPct === null || a.tasaAbandonoPct === undefined) ? linea1 : [linea1, fmtP(a.tasaAbandonoPct)];
  };
}

// Fase 263 (pedido del 05/11): en Abandono la linea morada del % se montaba
// sobre las etiquetas de cantidad y % de las barras. Se separan en bandas sin
// quitar ninguna etiqueta: las barras llegan como mucho a BARRAS_ALTO de la
// altura (sus etiquetas de 2 lineas quedan justo encima) y el eje derecho se
// escala para que la linea (y la meta, si hay) viva en la franja de arriba
// [LINEA_DESDE, LINEA_HASTA]. Devuelve { yMax, y2Min, y2Max } o null sin datos.
var TRAFICO_ABANDONO_BARRAS_ALTO = 0.55;
var TRAFICO_ABANDONO_LINEA_DESDE = 0.74;
var TRAFICO_ABANDONO_LINEA_HASTA = 0.96;
function traficoAbandonoEscalas(agregado, metaPct) {
  var barras = (agregado || []).map(function (a) { return Number(a && a.llamadasAbandonadas); }).filter(function (v) { return isFinite(v); });
  var pcts = (agregado || []).map(function (a) { return a ? a.tasaAbandonoPct : null; }).filter(function (v) { return v !== null && v !== undefined && isFinite(Number(v)); }).map(Number);
  if (metaPct !== null && metaPct !== undefined && isFinite(Number(metaPct))) pcts.push(Number(metaPct));
  if (!barras.length && !pcts.length) return null;
  var maxB = barras.length ? Math.max.apply(null, barras) : 0;
  var yMax = maxB > 0 ? maxB / TRAFICO_ABANDONO_BARRAS_ALTO : 1;
  var minP = pcts.length ? Math.min.apply(null, pcts) : 0;
  var maxP = pcts.length ? Math.max.apply(null, pcts) : 1;
  if (maxP - minP < 0.5) { var c = (maxP + minP) / 2; minP = c - 0.25; maxP = c + 0.25; } // linea casi plana: no exagerar
  var banda = TRAFICO_ABANDONO_LINEA_HASTA - TRAFICO_ABANDONO_LINEA_DESDE;
  var span = (maxP - minP) / banda;
  var y2Min = minP - TRAFICO_ABANDONO_LINEA_DESDE * span;
  return { yMax: yMax, y2Min: y2Min, y2Max: y2Min + span };
}

function traficoOrdenTarjetas(orden, conEficacia) {
  var base = TRAFICO_ORDEN_TARJETAS.concat(conEficacia ? ['eficacia'] : []);
  if (!Array.isArray(orden) || !orden.length) return base;
  var out = [];
  orden.forEach(function (k) { if (base.indexOf(k) !== -1 && out.indexOf(k) === -1) out.push(k); });
  base.forEach(function (k) { if (out.indexOf(k) === -1) out.push(k); });
  return out;
}

// Doble modo: global en el navegador, require() en Node para las pruebas.
// Fase OC2 (OK del usuario, 02/12/2026): un asesor-día cuenta solo si estuvo conectado (tiempo de conexión > 0; sin el
// dato, cuenta) y nunca la cuenta de pruebas («Pruebas»): Wolkvox devuelve una fila con 0 % los días sin conexión.
var OCUPACION_CUENTAS_PRUEBA = /^\s*pruebas?\s*$/i;
// Fase OC4/OC5: los usuarios de Wolkvox que no son asesores de ORLANT los quita el servidor (OCUPACION_EXCLUIDOS en
// configuración, server/ocupacion.js); aquí no hay nombres.
function ocupacionCuenta(f) {
  if (!f || OCUPACION_CUENTAS_PRUEBA.test(String(f.agente || ''))) return false;
  return f.loginSeg == null || Number(f.loginSeg) > 0;
}
// ── Fase OC1 (Edwin, 02/12/2026): ocupación de llamadas (agent_1 de Wolkvox), una fila por asesor y día ──
// filas: [{ fecha, agente, ocupacion (0–100) }]. opts: { desde, hasta, meses (lista AAAA-MM o vacío = todos),
// granularidad: 'dia' | 'mes' | 'anio' }. Fase OC3 (validado contra el informe de Wolkvox de noviembre, 20 asesores):
// como Wolkvox, la ocupación de un período es Σ (entrante + saliente + ACW) ÷ Σ (conectado − auxiliares) de sus días.
// Un día sin esos dos tiempos (cargado antes de la Fase OC3) pesa por su tiempo conectado (o 1 si tampoco lo tiene).
// -> { serie: [{ periodo, promedio, n }], porAsesor: [{ agente, dias, promedio }], promedio, n }
function ocupacionAgregar(filas, opts) {
  opts = opts || {};
  var meses = opts.meses && opts.meses.length ? opts.meses : null;
  var dentro = (filas || []).filter(function (f) {
    var d = String(f.fecha || '').slice(0, 10);
    if (!d || typeof f.ocupacion !== 'number' || !isFinite(f.ocupacion)) return false;
    if (!ocupacionCuenta(f)) return false; // Fase OC2: solo días conectados y sin la cuenta de pruebas
    if (opts.desde && d < opts.desde) return false;
    if (opts.hasta && d > opts.hasta) return false;
    return !meses || meses.indexOf(d.slice(0, 7)) !== -1;
  });
  var red = function (x) { return Math.round(x * 10) / 10; };
  // Peso de cada asesor-día: su base (conectado − aux) si la tiene; si no, su tiempo conectado; si no, 1.
  var peso = function (f) { var b = Number(f.baseSeg), l = Number(f.loginSeg); return f.baseSeg != null && b > 0 ? b : (f.loginSeg != null && l > 0 ? l : 1); };
  var sumar = function (o, f) { var w = peso(f); o.s += f.ocupacion * w; o.w += w; o.n++; };
  var porPer = {}, porAs = {}, total = { s: 0, w: 0, n: 0 };
  dentro.forEach(function (f) {
    var per = traficoPeriodoDe(String(f.fecha).slice(0, 10), opts.granularidad || 'dia');
    sumar(porPer[per] = porPer[per] || { s: 0, w: 0, n: 0 }, f);
    var a = String(f.agente || '');
    sumar(porAs[a] = porAs[a] || { s: 0, w: 0, n: 0, dias: {} }, f); porAs[a].dias[String(f.fecha).slice(0, 10)] = 1;
    sumar(total, f);
  });
  return {
    serie: Object.keys(porPer).sort().map(function (k) { return { periodo: k, promedio: red(porPer[k].s / porPer[k].w), n: porPer[k].n }; }),
    porAsesor: Object.keys(porAs).sort(function (a, b) { return a.localeCompare(b, 'es'); }).map(function (k) { return { agente: k, dias: Object.keys(porAs[k].dias).length, promedio: red(porAs[k].s / porAs[k].w) }; }),
    promedio: dentro.length ? red(total.s / total.w) : null,
    n: dentro.length,
  };
}

// ── Ocupación de WhatsApp (pedido de Edwin, 07/12/2026) ──
// filas: [{ fecha, agente, waSeg, baseSeg }] -> Σ tiempo con al menos un chat abierto ÷ Σ tiempo disponible (conectado −
// auxiliares) de todos los asesores. El servidor ya topa cada día en el disponible: no pasa de 100 %.
function ocupacionWhatsappAgregar(filas, opts) {
  opts = opts || {};
  var meses = opts.meses && opts.meses.length ? opts.meses : null;
  var dentro = (filas || []).filter(function (f) {
    var d = String(f && f.fecha || '').slice(0, 10);
    if (!d || OCUPACION_CUENTAS_PRUEBA.test(String(f.agente || ''))) return false;
    if (opts.desde && d < opts.desde) return false;
    if (opts.hasta && d > opts.hasta) return false;
    return !meses || meses.indexOf(d.slice(0, 7)) !== -1;
  });
  var red = function (x) { return Math.round(x * 10) / 10; };
  // Suma por asesor y deja solo los que tienen tiempo disponible.
  var deUnGrupo = function (fs) {
    var por = {};
    fs.forEach(function (f) {
      var a = por[f.agente] = por[f.agente] || { agente: String(f.agente || ''), wa: 0, base: 0, dias: {} };
      a.wa += Number(f.waSeg) || 0; a.base += Number(f.baseSeg) || 0; a.dias[String(f.fecha).slice(0, 10)] = 1;
    });
    var l = Object.keys(por).map(function (k) { return por[k]; }).filter(function (a) { return a.base > 0; });
    var wa = l.reduce(function (t, a) { return t + a.wa; }, 0), base = l.reduce(function (t, a) { return t + a.base; }, 0);
    return { asesores: l, promedio: base > 0 ? red(wa / base * 100) : null, n: l.length };
  };
  var porPer = {};
  dentro.forEach(function (f) { var k = String(f.fecha).slice(0, 7); (porPer[k] = porPer[k] || []).push(f); });
  var total = deUnGrupo(dentro);
  return {
    serie: Object.keys(porPer).sort().map(function (k) { var g = deUnGrupo(porPer[k]); return { periodo: k, promedio: g.promedio, n: g.n }; }).filter(function (s) { return s.promedio !== null; }),
    porAsesor: total.asesores.sort(function (a, b) { return a.agente.localeCompare(b.agente, 'es'); }).map(function (a) { return { agente: a.agente, dias: Object.keys(a.dias).length, promedio: red(a.wa / a.base * 100) }; }),
    promedio: total.promedio,
    n: total.n,
  };
}
// «Total ocupación» de Total tráfico: por mes, ocupación de llamadas % + ocupación de WhatsApp % (SUMA, no promedio;
// pedido de Edwin). Un mes sin una de las dos no sale: medio total se leería como una caída.
function ocupacionTotalPorMes(filasLlamadas, filasWhatsapp, meses) {
  var wpp = {};
  ocupacionWhatsappAgregar(filasWhatsapp, { meses: meses }).serie.forEach(function (s) { wpp[s.periodo] = s.promedio; });
  return ocupacionAgregar(filasLlamadas, { meses: meses, granularidad: 'mes' }).serie.filter(function (s) { return wpp[s.periodo] !== undefined; }).map(function (s) {
    return { mes: s.periodo, llamadas: s.promedio, whatsapp: wpp[s.periodo], total: Math.round((s.promedio + wpp[s.periodo]) * 10) / 10 };
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ocupacionWhatsappAgregar: ocupacionWhatsappAgregar, ocupacionTotalPorMes: ocupacionTotalPorMes,
    traficoAbandonoEtiquetaBarra: traficoAbandonoEtiquetaBarra,
    traficoAbandonoEscalas: traficoAbandonoEscalas,
    TRAFICO_ABANDONO_BARRAS_ALTO: TRAFICO_ABANDONO_BARRAS_ALTO, TRAFICO_ABANDONO_LINEA_DESDE: TRAFICO_ABANDONO_LINEA_DESDE, TRAFICO_ABANDONO_LINEA_HASTA: TRAFICO_ABANDONO_LINEA_HASTA,
    TRAFICO_ABANDONO_ETIQUETAS_MAX: TRAFICO_ABANDONO_ETIQUETAS_MAX,
    traficoOrdenTarjetas: traficoOrdenTarjetas,
    TRAFICO_ORDEN_TARJETAS: TRAFICO_ORDEN_TARJETAS,
    TRAFICO_ORDEN_TARJETAS_LLAMADAS: TRAFICO_ORDEN_TARJETAS_LLAMADAS,
    traficoAtaCeroSinAbandonos: traficoAtaCeroSinAbandonos,
    traficoPctAtencionAbandono: traficoPctAtencionAbandono,
    traficoAbandonadasDe: traficoAbandonadasDe,
    traficoResumenCarga: traficoResumenCarga,
    traficoAtaPromedioPeriodo: traficoAtaPromedioPeriodo,
    TRAFICO_COLUMNAS: TRAFICO_COLUMNAS,
    TRAFICO_COLUMNAS_OBLIGATORIAS: TRAFICO_COLUMNAS_OBLIGATORIAS,
    traficoColIndexMap: traficoColIndexMap,
    traficoEsFilaTotal: traficoEsFilaTotal,
    traficoElegirHoja: traficoElegirHoja,
    traficoFechaDesdeSerial: traficoFechaDesdeSerial,
    traficoParseFecha: traficoParseFecha,
    traficoSegundosDesdeFraccionDia: traficoSegundosDesdeFraccionDia,
    traficoPctDesdeTexto: traficoPctDesdeTexto,
    traficoPctDesdeFraccion: traficoPctDesdeFraccion,
    traficoNumero: traficoNumero,
    traficoTextoANumero: traficoTextoANumero,
    traficoSegundosDesdeTextoOTexto: traficoSegundosDesdeTextoOTexto,
    traficoCeldaRef: traficoCeldaRef,
    traficoClasificarCeldaNumerica: traficoClasificarCeldaNumerica,
    traficoValorCrudoSiFechaBoxeada: traficoValorCrudoSiFechaBoxeada,
    traficoPosicionCeldas: traficoPosicionCeldas,
    traficoTiempoDeCelda: traficoTiempoDeCelda,
    traficoAvisosPctAmbiguo: traficoAvisosPctAmbiguo,
    traficoLeerOpcional: traficoLeerOpcional,
    traficoParseFilas: traficoParseFilas,
    traficoVentana12Meses: traficoVentana12Meses,
    traficoFinDeMes: traficoFinDeMes,
    traficoDecidirRango: traficoDecidirRango,
    traficoClaveMeses: traficoClaveMeses,
    traficoRangoTexto: traficoRangoTexto,
    traficoPeriodoDe: traficoPeriodoDe,
    traficoFiltrarFilas: traficoFiltrarFilas,
    traficoAgregar: traficoAgregar,
    traficoAhtPromedioPeriodo: traficoAhtPromedioPeriodo,
    traficoServiceLevelPromedioPeriodo: traficoServiceLevelPromedioPeriodo,
    traficoResolverSkillsControles: traficoResolverSkillsControles,
    traficoModoDisplaySkills: traficoModoDisplaySkills,
    traficoValidarNuevoMapeo: traficoValidarNuevoMapeo,
    ocupacionAgregar: ocupacionAgregar,
    ocupacionCuenta: ocupacionCuenta,
  };
}
