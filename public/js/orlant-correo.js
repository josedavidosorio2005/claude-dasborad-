// orlant-correo.js — «Gestión correo» de ORLANT (pedido de Edwin, 22/12/2026): lo que su HTML (orlant-correo-app.js) usa para hablar con
// /api/orlant/correo (server/routes/orlant-correo.js). Desde el 23/12 es la cuarta pestaña de «STA y gestiones proactivas»
// (orlant-inaord.js): ya no tiene tarjeta ni ventana aparte. Qué ve cada quien lo decide el servidor: el supervisor de ORLANT y el
// administrador, todo; la asesora, solo lo suyo y si la activaron.
'use strict';

var CORREO_BASE = '/orlant/correo';

function correoApi(sinAcceso) {
  var e = encodeURIComponent;
  return {
    excel: function () { return asegurarXLSX(); },
    sinAcceso: sinAcceso,
    // La marca de un envío: si se repite, el servidor no lo cuenta dos veces.
    clave: function () { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); },
    estado: function (meses, tengo, rev) { return apiRequest('GET', CORREO_BASE + '/estado?meses=' + e(meses) + '&tengo=' + e(tengo) + '&rev=' + e(rev)); },
    registrar: function (cuerpo) { return apiRequest('POST', CORREO_BASE + '/registros', cuerpo); },
    borrar: function (id) { return apiRequest('DELETE', CORREO_BASE + '/registros/' + e(id)); },
    activar: function (id, activo) { return apiRequest('POST', CORREO_BASE + '/asesores', { id: Number(id), activo: activo }); },
    campos: function (cuerpo) { return apiRequest('POST', CORREO_BASE + '/campos', cuerpo); },
  };
}

// El enlace de cuando tenía su propia ventana: sigue sirviendo y abre su pestaña.
function openOrlantCorreo() { return openOrlantSta('correo'); }

if (typeof module !== 'undefined' && module.exports) module.exports = { correoApi: correoApi };
