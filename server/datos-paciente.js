// datos-paciente.js — Fase 287 (revision del 07/11, hallazgo #5): la regla que rechaza un
// texto libre con un numero de documento o de telefono de pacientes.
//
// Hoy la usan el «Plan de acción» de Errores (errores.js) y los monitoreos de Calidad de SURA
// (routes/calidad.js, revisaDatoPaciente). La observación de un error dejó de revisarse en la
// Fase 347 (12/11/2026) y los monitoreos de las demás campañas, el 16/12/2026 (pedido del
// usuario: Calidad necesita escribir la cédula o el teléfono del paciente; Edwin dejó SURA
// con la revisión de siempre porque es delicado).
//
// Fase 288 (hallazgo #11): una FECHA no es un dato de paciente. «15-10-2026»,
// «2026-10-15», «15 10 2026» o «15.10.2026» (con o sin hora) ya no se rechazan, y el
// mensaje dice cual numero se rechazo.
'use strict';

// Un numero de 8 o mas cifras, con o sin espacios, puntos o guiones en medio.
const RE_DATO_PACIENTE = /\d[\d .-]{6,}\d/g;
// Fechas que se quitan antes de buscar: D-M-AAAA / AAAA-M-D con -, espacio o punto,
// y una hora opcional (10:30 o 10:30:15) pegada.
const RE_FECHAS = [
  /(^|[^\d])(\d{1,2})[-. ](\d{1,2})[-. ](\d{4})(?![\d])/g,
  /(^|[^\d])(\d{4})[-. ](\d{1,2})[-. ](\d{1,2})(?![\d])/g,
];

function _esFecha(a, b, c, anioPrimero) {
  const anio = Number(anioPrimero ? a : c);
  const x = Number(b);
  const y = Number(anioPrimero ? c : a);
  if (anio < 1900 || anio > 2100) return false;
  // Dia y mes en cualquier orden (D-M o M-D), los dos validos.
  const dia = (n) => n >= 1 && n <= 31;
  const mes = (n) => n >= 1 && n <= 12;
  return (dia(y) && mes(x)) || (mes(y) && dia(x));
}

// El texto sin las fechas (se cambian por espacios del mismo largo).
function _sinFechas(texto) {
  let t = String(texto || '');
  RE_FECHAS.forEach((re, k) => {
    t = t.replace(re, (todo, pre, a, b, c) => (_esFecha(a, b, c, k === 1) ? pre + ' '.repeat(todo.length - pre.length) : todo));
  });
  return t;
}

// El primer numero que parece un documento o telefono (tal como se escribio), o null.
function datoPacienteEncontrado(texto) {
  const original = String(texto || '');
  const limpio = _sinFechas(original);
  RE_DATO_PACIENTE.lastIndex = 0;
  const m = RE_DATO_PACIENTE.exec(limpio);
  RE_DATO_PACIENTE.lastIndex = 0;
  return m ? original.substr(m.index, m[0].length).trim() : null;
}

// Texto con un posible dato de paciente (documento, telefono).
function pareceDatoPaciente(texto) { return datoPacienteEncontrado(texto) !== null; }

// Mensaje para quien escribio: que campo y que numero se rechazo.
function mensajeDatoPaciente(campo, texto) {
  const n = datoPacienteEncontrado(texto);
  return campo + ' tiene «' + n + '», que parece un documento o teléfono (datos de pacientes). Escríbelo sin ese número; las fechas sí se pueden escribir.';
}

// 22 y 23/12/2026 («Ver gestiones» de ORLANT): el texto con los documentos, teléfonos y correos tapados («•••»), para quien puede leer la
// observación pero no debe ver esos datos del paciente. `propio`: el N.º de autorización del caso, que se queda. Ante la duda, tapa: 7 cifras o más sin una letra en medio, las separe lo que
// las separe (espacios, puntos, paréntesis, barras, saltos de línea…), y desde 5 si justo antes dice que es un documento o un
// teléfono (cédulas viejas). Las fechas, las horas y los códigos CUPS se quedan. Un nombre, o un número en letras, no se reconoce.
const RE_CORREO = /[^\s@<>()]{1,64}@[^\s@<>()]{1,200}\.[^\s@<>()]{2,}/g; // con topes: un texto largo sin espacios no lo pone lento
const RE_HORA = /(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])/g;
const RE_CUPS = /(?<=\bcups[^\p{L}\p{N}]{0,4})\d{6}(?!\d)/giu;
const RE_FECHA_SUELTA = /(?<!\d[-./ ]?)(\d{1,4})([-./ ])(\d{1,2})\2(\d{1,4})(?!\d|\2\d)/g; // con más cifras pegadas es un número, no una fecha
const RE_NUMERO = /(?<=(?<![\p{L}\p{N}])(?:c\.? ?c|t\.? ?i|r\.? ?c|c\.? ?e|doc|documento|c[eé]dula|identificaci[oó]n|tel|tel[eé]fono|cel|celular|m[oó]vil|fijo)(?!\p{L})[^\p{N}\n]{0,12})\p{Nd}(?:[^\p{L}\p{N}]*\p{Nd}){4,}|\p{Nd}(?:[^\p{L}\p{N}]*\p{Nd}){6,}/giu;
function _fechaSuelta(a, sep, b, c) {
  if (a.length === 4) return c.length <= 2 && _esFecha(a, b, c, true);
  if (a.length > 2) return false;
  return c.length === 4 ? _esFecha(a, b, c, false) : c.length === 2 && sep !== ' ' && c >= '20' && c <= '39' && _esFecha(a, b, '20' + c, false);
}
const TAPADO = '•••';
// Ese número tal cual o con separadores en medio, si es tan largo que se taparía. Con más cifras justo antes no: sería el final de un teléfono.
function _rePropio(propio) {
  const n = String(propio || '').trim();
  return n.replace(/\D/g, '').length < 7 ? null : new RegExp('(?<!\\p{N}[ .-]?)' + [...n].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[ .-]?') + '(?!\\p{N})', 'giu');
}
function taparNumeros(texto, propio) {
  const t = String(texto || '').replace(RE_CORREO, TAPADO), x = (m) => 'x'.repeat(m.length), re = _rePropio(propio);
  const visto = (re ? t.replace(re, x) : t).replace(RE_HORA, x).replace(RE_CUPS, x).replace(RE_FECHA_SUELTA, (m, a, sep, b, c) => (_fechaSuelta(a, sep, b, c) ? x(m) : m)); // del mismo largo
  let out = '', i = 0;
  for (const m of visto.matchAll(RE_NUMERO)) { out += t.slice(i, m.index) + TAPADO; i = m.index + m[0].length; }
  return out + t.slice(i);
}

// 28/12/2026 (pedido del usuario): un ID (el de contacto o el de la llamada) con el número de la persona tapado. En un ID las cifras largas
// son lo normal (9 cifras, o grupos como 4-4-4-10-6), así que se tapa solo lo que tiene una de estas formas y el resto se queda, porque
// sirve para ubicar la llamada:
//  - un celular (10 cifras que empiezan por 3, o una o dos de más) o un fijo (60 y 8 más), con o sin prefijo de marcación (57, 0057, 9,
//    957, 90957…): el ID completo o una de sus partes;
//  - una cédula (de 6 a 8 cifras, o 10 que empiezan por 10 a 14, con o sin ceros adelante) si es el ID completo o si el ID dice que lo es
//    («CC 1023456789»);
//  - el número que algunos ID llevan al final, después de la hora. La hora también tiene 10 cifras, pero empieza por 15 o más.
const RE_TELEFONO_ID = /^(?:(?:9\d{0,3}|00|\d)?(?:57)?(?:3\d{9}|60[1-8]\d{7})|3\d{10,11})$/;
const RE_CEDULA_ID = /^0{0,4}(?:1[0-4]\d{8}|[1-9]\d{5,7})$/;
const RE_CON_MILES = /^\d{1,3}(?:[ .,]\d{3}){1,3}$/; // 1.023.456.789
const RE_DICE_CEDULA = /(?<=\b(?:c\.?c|t\.?i|c\.?e|c[eé]dula|doc(?:umento)?|identificaci[oó]n)\W{0,3})(?:1[0-4]\d{8}|[1-9]\d{5,7}|\d{1,3}(?:[.,]\d{3}){1,3})(?!\d)/gi;
const RE_TRAS_LA_HORA = /(?<=(?<!\d)1[5-9]\d{8}\D{1,3}\d{1,7}\D{1,3})\d{7,}/g;
function taparNumeroEnId(id) {
  const s = String(id == null ? '' : id), t = s.trim();
  if (RE_TELEFONO_ID.test(t.replace(/[\s.()+-]/g, '')) || RE_CEDULA_ID.test(RE_CON_MILES.test(t) ? t.replace(/\D/g, '') : t)) return TAPADO;
  const out = s.replace(RE_DICE_CEDULA, TAPADO).replace(RE_TRAS_LA_HORA, TAPADO).replace(/\d+/g, (g) => (RE_TELEFONO_ID.test(g) ? TAPADO : g));
  return out === s ? id : out;
}
// El correo dentro de un ID: SASCHA FITNESS lo usa como ID de la conversación. Un código o un nombre de usuario se queda.
function taparCorreoEnId(id) {
  const s = String(id == null ? '' : id), out = s.replace(RE_CORREO, TAPADO);
  return out === s ? id : out;
}

module.exports = { pareceDatoPaciente, datoPacienteEncontrado, mensajeDatoPaciente, taparNumeros, taparNumeroEnId, taparCorreoEnId, TAPADO };
