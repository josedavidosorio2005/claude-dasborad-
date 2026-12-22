// orlant-correo.js — 22/12/2026 (pedido de Edwin): la ventana «Gestión correo» de ORLANT. Adentro corre el HTML de Edwin
// (orlant-correo-app.js) en su propio Shadow DOM, y habla con /api/orlant/correo (server/routes/orlant-correo.js). En su HTML es una
// entrada aparte de los otros sistemas: por eso tiene su tarjeta y no va en las subpestañas de la STA. Qué ve cada quien lo
// decide el servidor: el supervisor de ORLANT y el administrador, todo; la asesora, solo lo suyo y si la activaron.
'use strict';

var CORREO_BASE = '/orlant/correo';
// quien: la persona de la sesión que la abrió; lista: ya se leyó y se pintó una vez.
var _cor = { quien: null, app: null, root: null, lista: false, abriendo: null, abierto: false };

// ¿Quién ve la tarjeta? Los mismos de la tarjeta de la STA, menos la asesora (ella entra por su portal: correoPortal).
function correoVeTarjeta(user, esFullAdmin) {
  if (!esFullAdmin && !!user && user.rol === 'ASESOR') return false;
  return staVeTarjeta(user, esFullAdmin);
}

function _corApi() {
  var e = encodeURIComponent;
  return {
    excel: function () { return asegurarXLSX(); },
    sinAcceso: _corSinAcceso,
    // La marca de un envío: si se repite, el servidor no lo cuenta dos veces.
    clave: function () { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); },
    estado: function (meses, tengo, rev) { return apiRequest('GET', CORREO_BASE + '/estado?meses=' + e(meses) + '&tengo=' + e(tengo) + '&rev=' + e(rev)); },
    registrar: function (cuerpo) { return apiRequest('POST', CORREO_BASE + '/registros', cuerpo); },
    borrar: function (id) { return apiRequest('DELETE', CORREO_BASE + '/registros/' + e(id)); },
    activar: function (id, activo) { return apiRequest('POST', CORREO_BASE + '/asesores', { id: Number(id), activo: activo }); },
    campos: function (cuerpo) { return apiRequest('POST', CORREO_BASE + '/campos', cuerpo); },
  };
}

async function openOrlantCorreo() {
  var overlay = document.getElementById('correo-overlay'), quien = currentUser ? currentUser.id + '|' + currentUser.rol : '';
  if (typeof closeClientsModal === 'function') closeClientsModal();
  if (_cor.quien !== quien) { correoAlSalir(); _cor.quien = quien; }
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _cor.abierto = true;
  if (!_cor.app) {
    _cor.root = gestionSombra(document.getElementById('correo-host'), CORREO_MARKUP);
    var app = correoCrearApp(_cor.root, _corApi(), function () { return _cor.abierto && _cor.app === app; });
    _cor.app = app;
  }
  if (_cor.lista) return _cor.app.alMostrar();
  return _corIniciar();
}
function _corIniciar() {
  if (_cor.abriendo) return _cor.abriendo;
  var app = _cor.app, aviso = _cor.root.getElementById('coCargando');
  aviso.textContent = 'Cargando…';
  var p = app.iniciar().then(function () {
    if (_cor.app !== app) return;
    _cor.lista = true;
    document.getElementById('correo-sub').textContent = app.vista() === 'supervisor' ? 'ORLANT · Asesores, campos y registros' : 'ORLANT · Mis correos';
  }, function (e) {
    if (_cor.app !== app) return;
    if (e.status === 403) return _corSinAcceso();
    aviso.innerHTML = '<p>No se pudo abrir Gestión correo: ' + esc(e.message) + '</p><button type="button" class="btn" data-onclick="_corIniciar()">Reintentar</button>';
  }).then(function () { if (_cor.abriendo === p) _cor.abriendo = null; });
  _cor.abriendo = p;
  return p;
}

function closeOrlantCorreo() {
  _cor.abierto = false;
  var overlay = document.getElementById('correo-overlay');
  overlay.classList.remove('show');
  if (typeof motionCerrarDialogo === 'function') motionCerrarDialogo(overlay);
  document.body.style.overflow = '';
}

// Le quitaron el acceso con la ventana abierta: se borra lo que tenía en pantalla y se cierra.
function _corSinAcceso() {
  if (_cor.abierto) closeOrlantCorreo();
  correoAlSalir();
  correoPortal();
  showToast('Ya no tienes acceso a Gestión correo');
}
// Al salir de la sesión, o al entrar o salir de «Ver como»: no queda nada de la persona anterior en la página.
function correoAlSalir() {
  if (_cor.app) {
    _cor.app.apagar();
    var host = document.getElementById('correo-host');
    host.replaceWith(host.cloneNode(false));
    document.getElementById('correo-sub').textContent = '';
  }
  _cor.quien = null; _cor.app = null; _cor.root = null; _cor.lista = false; _cor.abriendo = null;
}

// El botón del portal de la asesora: solo si el supervisor la activó (el servidor lo revisa otra vez en cada ruta).
async function correoPortal() {
  var li = document.getElementById('asesor-menu-correo-li'), quien = currentUser;
  if (!li) return;
  li.classList.add('hidden');
  if (!quien || quien.rol !== 'ASESOR' || quien.asesorCampana !== 'ORLANT') return;
  try {
    var acceso = await apiRequest('GET', CORREO_BASE + '/acceso');
    if (currentUser === quien) li.classList.toggle('hidden', !acceso.activo);
  } catch (e) { /* sin respuesta no se muestra; al volver a entrar se pregunta otra vez */ }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { correoVeTarjeta: correoVeTarjeta, _corApi: _corApi };
