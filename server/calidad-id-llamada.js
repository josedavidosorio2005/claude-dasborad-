// calidad-id-llamada.js — 19/12/2026 (pendiente #8 de la auditoría del 17–18/12, decisión del usuario): el «ID de la
// llamada» de un monitoreo de Calidad no lleva letras (en HLM, el monitoreo 1265 tenía el nombre de un asesor en ese
// campo, y la cuenta del cliente lo veía). Solo números y separadores (puntos, guiones, guion bajo, espacios…).
// Excepción: SASCHA FITNESS, que usa correos y códigos con letras en ese campo (134 monitoreos en producción, 19/12).
// Lo ya guardado no se toca: al editar, solo se revisa si el ID cambia.
'use strict';

const CAMPANAS_CON_LETRAS = new Set(['SASCHA FITNESS']);
const MENSAJE = 'El ID de la llamada no puede llevar letras: solo números (con puntos, guiones o espacios si hace falta).';

function admiteLetras(campana) {
  return CAMPANAS_CON_LETRAS.has(String(campana || '').trim().toUpperCase());
}
function tieneLetras(valor) {
  return /\p{L}/u.test(String(valor == null ? '' : valor));
}
// Mensaje de error, o null si el ID sirve (vacío también sirve: el campo es opcional).
function errorIdLlamada(campana, valor) {
  if (admiteLetras(campana)) return null;
  return tieneLetras(valor) ? MENSAJE : null;
}

module.exports = { errorIdLlamada, tieneLetras, admiteLetras, MENSAJE, CAMPANAS_CON_LETRAS };
