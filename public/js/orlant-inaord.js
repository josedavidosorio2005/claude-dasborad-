// orlant-inaord.js — la ventana «STA y gestiones proactivas» de ORLANT (pedido de Edwin, 22/12/2026; con ese nombre y con «Gestión
// correo» adentro, desde el 23/12). Aquí está la barra de pestañas (STA, Inasistencia, Ordenamiento 3P y Gestión correo), que muestra una a
// la vez, y las apps de las tres últimas: cada una es el HTML de Edwin en su propio Shadow DOM (orlant-inaord-app.js y
// orlant-correo-app.js) y habla con su API (/api/orlant/gestion y /api/orlant/correo). La de la STA sigue en orlant-sta.js. Qué pestañas ve
// cada quien lo decide el servidor (GET /orlant/gestion/acceso): el supervisor de ORLANT y el administrador, las cuatro; la asesora, la STA
// y las que le habilitaron. Quien solo puede ver una, ve solo esa.
'use strict';

var INAORD_BASE = '/orlant/gestion';
var INAORD_NOMBRES = { sta: 'STA', ina: 'Inasistencia', ord: 'Ordenamiento 3P', correo: 'Gestión correo' };
// quien: la persona de la sesión que abrió esto; acceso: lo que dijo el servidor; apps: { ina: { app, root, lista } }; tab: la pestaña que se ve.
var _io = { quien: null, acceso: null, apps: {}, tab: 'sta', pedido: 0, vigilaSta: false, titulo: typeof document === 'undefined' ? '' : document.title };

function inaordPestanas(acceso) {
  return Object.keys(INAORD_NOMBRES).filter(function (t) {
    return !!acceso && (t === 'sta' || t === 'correo' ? acceso[t] === true : acceso.modulos.indexOf(t) !== -1);
  });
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
    // 28/12/2026: primero se revisa (dryRun, no guarda nada) y se guarda con la firma de esa revisión.
    revisarCarga: function (archivo, columnas, filas) { return post('/cargas', { archivo: archivo, columnas: columnas, filas: filas, dryRun: true }); },
    cargar: function (archivo, columnas, filas, firma) { return post('/cargas', { archivo: archivo, columnas: columnas, filas: filas, firma: firma }); },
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
  if (visibles.indexOf(_io.tab) === -1) _io.tab = visibles[0] || 'sta';
  // Con la STA sola no hace falta la barra, como siempre. Si lo único que ve es otra, sí: dice cuál es.
  document.getElementById('io-tabs').classList.toggle('hidden', visibles.length < 2 && _io.tab === 'sta');
  Object.keys(INAORD_NOMBRES).forEach(function (t) {
    var b = document.getElementById('io-tab-' + t);
    b.classList.toggle('hidden', visibles.indexOf(t) === -1);
    b.classList.toggle('on', t === _io.tab);
    document.getElementById(t + '-host').classList.toggle('hidden', t !== _io.tab);
    _ioMarcar(t);
  });
  ioSubtitulo();
}
// Debajo del título: qué se hace en la pestaña que se ve. La STA avisa mientras lee su base (orlant-sta.js).
function ioSubtitulo() {
  var asesora = !!_io.acceso && _io.acceso.rol === 'asesor';
  document.getElementById('sta-sub').textContent = !_io.acceso || (_io.tab === 'sta' && _sta.abriendo) ? 'Cargando…'
    : 'ORLANT · ' + (_io.tab === 'correo' ? (asesora ? 'Mis correos' : 'Asesores, campos y registros') : asesora ? 'Mis casos' : 'Base, asignación y tipificaciones');
}
// La hora de volver a llamar llegó en una pestaña que no se está viendo: su botón lo dice (la app ya suena sola). En correo no hay llamadas.
function _ioMarcar(t) {
  if (t === 'correo') return;
  var root = t === 'sta' ? _sta.root : _io.apps[t] && _io.apps[t].root;
  var llamar = !!root && t !== _io.tab && !!root.querySelector('#alertaRell');
  document.querySelector('#io-tab-' + t + ' .io-tab-aviso').classList.toggle('hidden', !llamar);
}
function _ioVigilar(t, root) {
  new MutationObserver(function () { _ioMarcar(t); }).observe(root, { childList: true, subtree: true });
}

// ── Las apps ──
// La sombra de una app con los estilos de orlant-gestion-app.css.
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
  var correo = mod === 'correo', host = document.getElementById(mod + '-host'), root = gestionSombra(host, correo ? CORREO_MARKUP : INAORD_MARKUP);
  var x = { root: root, lista: false };
  var vigente = function () { return _io.apps[mod] === x; };
  var sinAcceso = function () { if (vigente()) _ioQuitarAcceso(mod); };
  // Al cambiar el tamaño, correo se vuelve a dibujar a la medida de la pantalla: solo si es la pestaña que se ve.
  x.app = correo ? correoCrearApp(root, correoApi(sinAcceso), function () { return _sta.abierto && vigente() && _io.tab === mod; })
    : inaordCrearApp(root, _ioApi(mod, sinAcceso), mod, function () { return _sta.abierto && vigente(); });
  _io.apps[mod] = x;
  if (correo) return x;
  // Los manejadores del HTML llaman a window.IOapp: la app que recibe el clic, el foco o la tecla pasa a ser la activa.
  ['pointerdown', 'focusin', 'keydown'].forEach(function (ev) { host.addEventListener(ev, function () { x.app.activar(); }, true); });
  if (_io.acceso.rol === 'asesor') _ioVigilar(mod, root);
  return x;
}
async function _ioAbrirApp(mod) {
  if (mod === 'sta') return staAbrirApp();
  var x = _io.apps[mod] || _ioMontar(mod);
  if (x.lista) return x.app.alMostrar();
  if (x.abriendo) return x.abriendo;
  var aviso = x.root.getElementById(mod === 'correo' ? 'coCargando' : 'inaCargando');
  aviso.textContent = 'Cargando…';
  x.abriendo = x.app.iniciar().then(function () { x.lista = true; }, function (e) {
    if (_io.apps[mod] !== x) return;
    if (e.status === 403) return _ioQuitarAcceso(mod);
    aviso.innerHTML = '<p>No se pudo abrir ' + INAORD_NOMBRES[mod] + ': ' + esc(e.message) + '</p><button type="button" class="btn" data-onclick="inaordMostrar(\'' + mod + '\')">Reintentar</button>';
  });
  await x.abriendo;
  x.abriendo = null;
}
// Lo que puede ver ahora. Lo que ya no, se borra de la página.
function _ioPonerAcceso(acceso) {
  var ve = inaordPestanas(acceso);
  _io.acceso = acceso;
  Object.keys(_io.apps).forEach(function (m) { if (ve.indexOf(m) === -1) _ioBorrarApp(m); });
}
// Le quitaron el acceso con la ventana abierta: a la asesora, el de esa pestaña; a quien gestiona, el de todas menos la STA, que ya lo dice
// ella misma. Pasa a la primera que sí ve; si no le queda ninguna, se cierra.
function _ioQuitarAcceso(mod) {
  var a = _io.acceso, estaba = _io.tab, queda = function (m) { return a.rol === 'asesor' && m !== mod; };
  _ioPonerAcceso({ rol: a.rol, sta: a.sta, modulos: a.modulos.filter(queda), correo: a.correo && queda('correo') });
  showToast('Ya no tienes acceso a ' + INAORD_NOMBRES[mod]);
  if (!_sta.abierto) return;
  if (!inaordPestanas(_io.acceso).length) return closeOrlantSta();
  _ioPintarBarra();
  if (_io.tab !== estaba) _ioAbrirApp(_io.tab);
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
  await _ioAbrirApp(_io.tab);
}

// Abre la ventana directo en una pestaña ('sta', 'ina', 'ord' o 'correo'): los botones «Ir a…» del ORLANT nuevo (23/12/2026). Si esa persona
// no puede verla, queda en la primera que sí (_ioPintarBarra).
function openOrlantGestion(mod) { return openOrlantSta(mod); }

// ── Enganches de la ventana (orlant-sta.js) y de la sesión (session.js y ver-como.js) ──
// tab: la pestaña que se pidió; sin ella, la última que vio.
async function inaordAlAbrir(tab) {
  var quien = currentUser ? currentUser.id + '|' + currentUser.rol : '';
  if (_io.quien !== quien) { inaordAlSalir(); _io.quien = quien; }
  var pedido = ++_io.pedido, pidio = tab || _io.tab, primera = null, abierta = null, acceso;
  // A quien gestiona le tocan las cuatro: se abren de una vez y el servidor lo confirma. La asesora, la primera vez, espera a que le diga cuáles.
  if (!_io.acceso && (isFullAdmin() || currentUser.rol !== 'ASESOR')) _io.acceso = { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true };
  _io.tab = pidio;
  _ioPintarBarra();
  if (_io.acceso) { primera = _io.tab; abierta = _ioAbrirApp(primera); }
  try { acceso = await apiRequest('GET', INAORD_BASE + '/acceso'); } catch (e) {
    if (_io.pedido !== pedido || !_sta.abierto) return;
    if (e.status === 403) {
      _ioPonerAcceso(null);
      showToast('Ya no tienes acceso a STA y gestiones proactivas');
      return closeOrlantSta();
    }
    showToast('No se pudo revisar qué pestañas puedes ver: ' + e.message);
    acceso = _io.acceso || { rol: 'asesor', sta: true, modulos: [], correo: false };
  }
  if (_io.pedido !== pedido || !_sta.abierto) return;
  _ioPonerAcceso(acceso);
  // La que pidió, si al abrir todavía no se sabía que podía verla y entretanto no tocó otra.
  if (!primera || _io.tab === primera) _io.tab = pidio;
  _ioPintarBarra();
  if (_io.tab !== primera) abierta = _ioAbrirApp(_io.tab);
  var suyas = inaordPestanas(acceso);
  if (acceso.rol === 'asesor' && suyas.length > 1) {
    // Todas sus bandejas, aunque mire otra: los avisos de «Volver a llamar» no esperan a que abra la pestaña.
    suyas.forEach(function (t) { if (t !== 'correo' && t !== _io.tab) _ioAbrirApp(t); });
    if (acceso.sta && !_io.vigilaSta) { _io.vigilaSta = true; _ioVigilar('sta', _sta.root); }
  }
  return abierta;
}
function inaordAlCerrar() {
  _io.pedido++;
  Object.keys(_io.apps).forEach(function (m) { if (_io.apps[m].app.silenciar) _io.apps[m].app.silenciar(); });
}
// Al salir de la sesión, o al entrar o salir de «Ver como»: no queda nada de la persona anterior, tampoco en la STA.
function inaordAlSalir() {
  _io.pedido++;
  Object.keys(_io.apps).forEach(_ioBorrarApp);
  staAlSalir();
  _io.quien = null; _io.acceso = null; _io.tab = 'sta'; _io.vigilaSta = false;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { inaordPestanas: inaordPestanas, _ioApi: _ioApi, INAORD_NOMBRES: INAORD_NOMBRES };
