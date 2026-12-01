// sesion-viva-logic.js — Fase CAL1 (bug de Calidad, 01/12/2026): lógica PURA (sin DOM) para que un monitoreo no se pierda
// cuando vence la sesión. La usa sesion-viva.js en el navegador y la prueban las pruebas de Node.
//  - Mantener la sesión viva: renovar el token antes de que venza, solo con el formulario abierto y con actividad reciente.
//  - Borrador local: clave por usuario, campaña, plantilla y monitoreo; vence a los 7 días.
//  - Guardar con reintento: si el servidor responde 401 (sesión vencida), se pide iniciar sesión otra vez y se reintenta
//    con lo mismo que ya estaba lleno.

var SV_RENOVAR_ANTES_MS = 15 * 60 * 1000; // renovar si faltan menos de 15 min
var SV_ACTIVIDAD_MS = 20 * 60 * 1000; // «con actividad»: alguien tocó el formulario en los últimos 20 min
var SV_BORRADOR_MAX_MS = 7 * 24 * 3600 * 1000;

// `exp` (segundos) del JWT, o null. Solo lee la parte pública del token (nunca lo guarda ni lo muestra).
function svTokenExp(token) {
  if (typeof token !== 'string') return null;
  var partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    var b64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var txt = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf8');
    var p = JSON.parse(txt);
    return typeof p.exp === 'number' ? p.exp : null;
  } catch (e) { return null; }
}

// ¿Hay que renovar ya? Solo si vence pronto (o ya venció hace nada no: vencido no se puede renovar) y hubo actividad.
function svDebeRenovar(expSeg, ahoraMs, ultimaActividadMs) {
  if (typeof expSeg !== 'number' || !Number.isFinite(ahoraMs)) return false;
  var queda = expSeg * 1000 - ahoraMs;
  if (queda <= 0 || queda > SV_RENOVAR_ANTES_MS) return false;
  return Number.isFinite(ultimaActividadMs) && ahoraMs - ultimaActividadMs <= SV_ACTIVIDAD_MS;
}

function svClaveBorrador(usuario, campana, plantillaId, editId) {
  return 'cc2-borrador|' + String(usuario || 'admin') + '|' + String(campana || '') + '|' + String(plantillaId == null ? '' : plantillaId) + '|' + (editId ? 'm' + editId : 'nuevo');
}

// ¿Tiene algo que recuperar? (al menos una respuesta o un campo escrito) y no está vencido.
function svBorradorUtil(b, ahoraMs) {
  if (!b || typeof b !== 'object' || !Number.isFinite(b.guardadoEn)) return false;
  if (ahoraMs - b.guardadoEn > SV_BORRADOR_MAX_MS) return false;
  var resp = b.answers && Object.keys(b.answers).some(function (k) { return !!b.answers[k]; });
  var campos = b.campos && Object.keys(b.campos).some(function (k) { return String(b.campos[k] || '').trim() !== ''; });
  return !!(resp || campos);
}

// Guarda con reintento: `enviar()` devuelve una promesa; si falla con 401, `reautenticar()` (promesa de true/false) pide
// iniciar sesión otra vez y, si se pudo, se reintenta UNA vez con lo mismo. Cualquier otro error sube tal cual.
async function svGuardarConReintento(enviar, reautenticar) {
  try {
    return await enviar();
  } catch (e) {
    if (!e || e.status !== 401 || typeof reautenticar !== 'function') throw e;
    var ok = await reautenticar();
    if (!ok) throw e;
    return enviar();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { svTokenExp: svTokenExp, svDebeRenovar: svDebeRenovar, svClaveBorrador: svClaveBorrador, svBorradorUtil: svBorradorUtil, svGuardarConReintento: svGuardarConReintento, SV_RENOVAR_ANTES_MS: SV_RENOVAR_ANTES_MS, SV_ACTIVIDAD_MS: SV_ACTIVIDAD_MS };
}
