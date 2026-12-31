// sesion-pase.js — 31/12/2026 (pedido del usuario): «Recargar ahora» (version-nueva.js) no hace escribir la contraseña otra vez.
//  - La sesión sigue solo en la memoria de la página: NUNCA se guarda en el navegador. Antes de recargar, la página pide un pase (server/pase-recarga.js),
//    un número al azar que sirve una vez y por 30 segundos. Es lo único que cruza, en sessionStorage: solo lo ve esta pestaña y se borra al cerrarla.
//  - La página nueva lo lee, lo borra de una vez y lo cambia por la misma sesión, con su misma hora de vencimiento. Este archivo va arriba en la página,
//    antes que los demás, para usarlo apenas llega.
//  - Equipos compartidos: solo vale si la página se recargó. Al volver a abrir una pestaña cerrada, el navegador le repone lo guardado: ahí se borra sin
//    usarlo. Con F5, en otra pestaña o al abrir la página de cualquier otra forma no hay pase, y se pide la contraseña.
'use strict';

var SESION_PASE = 'sinco_pase', SESION_PASE_ESPERA_MS = 10000;

function sesionPaseBorrar() { try { sessionStorage.removeItem(SESION_PASE); } catch (e) { /* sin almacenamiento no hay pase */ } }

// Antes de recargar. Si el navegador no deja guardar nada, se recarga sin pase y la página nueva pide la contraseña.
async function sesionPaseGuardar() {
  var r = await apiRequest('POST', '/auth/pase');
  try { sessionStorage.setItem(SESION_PASE, r.pase); } catch (e) { return; }
  setTimeout(sesionPaseBorrar, r.segundos * 1000); // por si al final no se recargó (hay ventanas que preguntan antes de salir)
}

// Al abrir la página. Sirva o no, el pase no queda guardado.
function _sesionPaseTomar() {
  var pase = null, nav = performance.getEntriesByType('navigation')[0];
  try { pase = sessionStorage.getItem(SESION_PASE); } catch (e) { return null; }
  sesionPaseBorrar();
  return nav && nav.type === 'reload' ? pase : null;
}

// Lo mismo que contesta el inicio de sesión ({ token, user }), o null si hay que pedir la contraseña.
async function _sesionPaseUsar(pase) {
  var corte = new AbortController(), reloj = setTimeout(function () { corte.abort(); }, SESION_PASE_ESPERA_MS);
  try {
    var r = await fetch('/api/auth/retomar', { method: 'POST', headers: { Authorization: 'Pase ' + pase }, signal: corte.signal });
    var data = await r.json();
    return r.ok ? data : null;
  } catch (e) { return null; } finally { clearTimeout(reloj); }
}

// La sesión que viene en camino (la recibe session.js), o null si la página no viene de «Recargar ahora».
var _sesionRetomando = (function () {
  var pase = _sesionPaseTomar();
  if (!pase) return null;
  document.documentElement.classList.add('sesion-retomando'); // «Volviendo a tu sesión…» en vez del ingreso (version-nueva.css)
  return _sesionPaseUsar(pase);
})();
