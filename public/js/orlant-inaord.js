// orlant-inaord.js — 22/12/2026 (pedido de Edwin): las subpestañas «Inasistencia» y «Ordenamiento 3P» de la ventana de la
// STA de ORLANT. Cada una es el HTML de Edwin (orlant-inaord-app.js) en su propio Shadow DOM y habla con /api/orlant/gestion
// (server/routes/orlant-inaord.js). La STA sigue igual, en su sitio de siempre (orlant-sta.js): aquí solo está la barra que
// muestra una a la vez. Qué ve cada quien lo decide el servidor: el supervisor de ORLANT y el administrador, las tres; la
// asesora, la STA y los módulos en los que la habilitaron (si no hay ninguno, no sale la barra y todo queda como antes).
'use strict';

var INAORD_BASE = '/orlant/gestion';
var INAORD_NOMBRES = { ina: 'Inasistencia', ord: 'Ordenamiento 3P' };
// quien: la persona de la sesión que abrió esto; apps: { ina: { app, root, lista } }; tab: la última subpestaña vista.
var _io = { quien: null, acceso: null, apps: {}, tab: 'sta', pedido: 0, vigilaSta: false, titulo: typeof document === 'undefined' ? '' : document.title };

function inaordPestanas(acceso) {
  return ['sta'].concat(['ina', 'ord'].filter(function (m) { return !!acceso && acceso.modulos.indexOf(m) !== -1; }));
}

function _ioApi(mod, sinAcceso) {
  var B = INAORD_BASE + '/' + mod, e = encodeURIComponent, num = Number;
  var post = function (ruta, cuerpo) { return apiRequest('POST', B + ruta, cuerpo); };
  return {
    titulo: _io.titulo,
    excel: function () { return asegurarXLSX(); },
    sinAcceso: sinAcceso,
    // «desde» y «epoca» = los de la última lectura: el servidor manda solo lo que cambió.
    estado: function (desde, epoca) { return apiRequest('GET', B + '/estado' + (desde == null ? '' : '?desde=' + e(desde) + '&epoca=' + e(epoca))); },
    cargar: function (archivo, columnas, filas) { return post('/cargas', { archivo: archivo, columnas: columnas, filas: filas }); },
    borrarCarga: function (id, conservar) { return apiRequest('DELETE', B + '/cargas/' + e(id) + (conservar ? '?conservar=1' : '')); },
    habilitar: function (id) { return post('/asesores', { id: num(id) }); },
    quitar: function (id) { return apiRequest('DELETE', B + '/asesores/' + e(id)); },
    asignar: function (agenteId, cantidad, filtros) { return post('/asignar', { agenteId: num(agenteId), cantidad: cantidad, filtros: filtros }); },
    devolver: function (agenteId, ids) { return post('/devolver', { agenteId: num(agenteId), ids: ids }); },
    pasar: function (agenteId, destinoId, ids) { return post('/pasar', { agenteId: num(agenteId), destinoId: num(destinoId), ids: ids }); },
    regresar: function (ids, agenteId) { return post('/regresar', { ids: ids, agenteId: agenteId == null ? null : num(agenteId) }); },
    tipificacion: function (cuerpo) { return post('/tipificaciones', cuerpo); },
    codificar: function (id, datos) { return post('/casos/' + e(id) + '/codificar', datos); },
    rellamada: function (id, accion) { return post('/casos/' + e(id) + '/rellamada', { accion: accion }); },
  };
}

// ── La barra ──
function _ioPintarBarra() {
  var visibles = inaordPestanas(_io.acceso);
  if (visibles.indexOf(_io.tab) === -1) _io.tab = 'sta';
  document.getElementById('io-tabs').classList.toggle('hidden', visibles.length < 2);
  ['sta', 'ina', 'ord'].forEach(function (t) {
    var b = document.getElementById('io-tab-' + t);
    b.classList.toggle('hidden', visibles.indexOf(t) === -1);
    b.classList.toggle('on', t === _io.tab);
    document.getElementById(t + '-host').classList.toggle('hidden', t !== _io.tab);
    _ioMarcar(t);
  });
}
// La hora de volver a llamar llegó en una subpestaña que no se está viendo: su botón lo dice (la app ya suena sola).
function _ioMarcar(t) {
  var root = t === 'sta' ? _sta.root : _io.apps[t] && _io.apps[t].root;
  var llamar = !!root && t !== _io.tab && !!root.querySelector('#alertaRell');
  document.querySelector('#io-tab-' + t + ' .io-tab-aviso').classList.toggle('hidden', !llamar);
}
function _ioVigilar(t, root) {
  new MutationObserver(function () { _ioMarcar(t); }).observe(root, { childList: true, subtree: true });
}

// ── Las apps ──
// La sombra de una app con los estilos de orlant-gestion-app.css (también la usa «Gestión correo», orlant-correo.js).
function gestionSombra(host, markup) {
  var root = host.attachShadow({ mode: 'open' });
  Acciones.escuchar(root); // S8: change y submit no salen de la sombra
  var v = window.__BUILD_ID__ ? '?v=' + encodeURIComponent(window.__BUILD_ID__) : '';
  root.innerHTML = '<link rel="stylesheet" href="css/orlant-gestion-app.css' + v + '">' + markup;
  // Hasta que lleguen los estilos no se muestra nada (se verían las dos pantallas en crudo).
  var hoja = root.querySelector('link'), mostrar = function () { host.style.visibility = ''; };
  host.style.visibility = 'hidden';
  hoja.addEventListener('load', mostrar); hoja.addEventListener('error', mostrar);
  return root;
}
function _ioMontar(mod) {
  var host = document.getElementById(mod + '-host'), root = gestionSombra(host, INAORD_MARKUP);
  var x = { root: root, lista: false };
  var vigente = function () { return _io.apps[mod] === x; };
  x.app = inaordCrearApp(root, _ioApi(mod, function () { if (vigente()) _ioQuitarAcceso(mod); }), mod, function () { return _sta.abierto && vigente(); });
  // Los manejadores del HTML llaman a window.IOapp: la app que recibe el clic, el foco o la tecla pasa a ser la activa.
  ['pointerdown', 'focusin', 'keydown'].forEach(function (ev) { host.addEventListener(ev, function () { x.app.activar(); }, true); });
  _io.apps[mod] = x;
  if (_io.acceso.rol === 'asesor') _ioVigilar(mod, root);
  return x;
}
async function _ioAbrirApp(mod) {
  var x = _io.apps[mod] || _ioMontar(mod);
  if (x.lista) return x.app.alMostrar();
  if (x.abriendo) return x.abriendo;
  var aviso = x.root.getElementById('inaCargando');
  aviso.textContent = 'Cargando…';
  x.abriendo = x.app.iniciar().then(function () { x.lista = true; }, function (e) {
    if (_io.apps[mod] !== x) return;
    if (e.status === 403) return _ioQuitarAcceso(mod);
    aviso.innerHTML = '<p>No se pudo abrir ' + INAORD_NOMBRES[mod] + ': ' + esc(e.message) + '</p><button type="button" class="btn" data-onclick="inaordMostrar(\'' + mod + '\')">Reintentar</button>';
  });
  await x.abriendo;
  x.abriendo = null;
}
// Le quitaron el acceso con la ventana abierta: se borra lo que tenía en pantalla y vuelve a la STA.
function _ioQuitarAcceso(mod) {
  _ioBorrarApp(mod);
  _io.acceso = Object.assign({}, _io.acceso, { modulos: _io.acceso.modulos.filter(function (m) { return m !== mod; }) });
  if (_io.acceso.rol !== 'asesor') _io.acceso = null;
  _ioPintarBarra();
  showToast('Ya no tienes acceso a ' + INAORD_NOMBRES[mod]);
}
// Un anfitrión nuevo, sin sombra: no quedan en la página datos de pacientes ni manejadores de la app anterior.
function _ioBorrarApp(mod) {
  var x = _io.apps[mod]; if (!x) return;
  delete _io.apps[mod];
  x.app.apagar();
  var host = document.getElementById(mod + '-host');
  host.replaceWith(host.cloneNode(false));
}

async function inaordMostrar(t) {
  var cambia = t !== _io.tab;
  _io.tab = t;
  _ioPintarBarra();
  if (cambia) document.getElementById('sta-modal').scrollTop = 0;
  if (_io.tab !== 'sta') await _ioAbrirApp(_io.tab);
}

// Abre la ventana directo en un módulo ('sta', 'ina' u 'ord'): el botón del ORLANT nuevo (23/12/2026). La subpestaña se elige antes de que
// responda /acceso; si esa persona no entra a ese módulo, queda la STA, como siempre (_ioPintarBarra).
function openOrlantGestion(mod) {
  var p = openOrlantSta();
  _io.tab = mod;
  return p;
}

// ── Enganches de la ventana (orlant-sta.js) y de la sesión (session.js y ver-como.js) ──
async function inaordAlAbrir() {
  var quien = currentUser ? currentUser.id + '|' + currentUser.rol : '';
  if (_io.quien !== quien) { inaordAlSalir(); _io.quien = quien; }
  var pedido = ++_io.pedido, acceso;
  _ioPintarBarra();
  try { acceso = await apiRequest('GET', INAORD_BASE + '/acceso'); } catch (e) {
    if (e.status !== 403 && _io.pedido === pedido) showToast('No se pudo abrir Inasistencia ni Ordenamiento 3P: ' + e.message);
    return;
  }
  if (_io.pedido !== pedido || !_sta.abierto) return;
  _io.acceso = acceso;
  Object.keys(_io.apps).forEach(function (m) { if (acceso.modulos.indexOf(m) === -1) _ioBorrarApp(m); });
  if (acceso.rol === 'asesor' && acceso.modulos.length) {
    if (!_io.vigilaSta) { _io.vigilaSta = true; _ioVigilar('sta', _sta.root); }
    // Todas sus bandejas, aunque mire otra: los avisos de «Volver a llamar» no esperan a que abra la subpestaña.
    acceso.modulos.forEach(function (m) { if (m !== _io.tab) _ioAbrirApp(m); });
  }
  await inaordMostrar(_io.tab);
}
function inaordAlCerrar() {
  _io.pedido++;
  Object.keys(_io.apps).forEach(function (m) { _io.apps[m].app.silenciar(); });
}
// Al salir de la sesión, o al entrar o salir de «Ver como»: no queda nada de la persona anterior.
function inaordAlSalir() {
  _io.pedido++;
  Object.keys(_io.apps).forEach(_ioBorrarApp);
  _io.quien = null; _io.acceso = null; _io.tab = 'sta';
}

if (typeof module !== 'undefined' && module.exports) module.exports = { inaordPestanas: inaordPestanas, _ioApi: _ioApi, INAORD_NOMBRES: INAORD_NOMBRES };
