// orlant-sta.js — Fase STA: abre «Gestión STA» de ORLANT (desde el 22/12, la primera subpestaña de «STA, Inasistencia y
// Ordenamiento 3P»; las otras dos, en orlant-inaord.js) (HTML de Edwin, generado en
// orlant-sta-app.js) en su overlay, dentro de un Shadow DOM, con el objeto API que habla con
// /api/orlant/sta (server/routes/orlant-sta.js). Qué ve cada quien lo decide el servidor:
// supervisor de ORLANT / ADMIN / GERENCIA → vista de supervisor; ASESOR de ORLANT → solo sus casos.
'use strict';

var _sta = { host: null, root: null, app: null, abierto: false };
var STA_BASE = '/orlant/sta';

// ArrayBuffer -> base64 sin armar un string gigante a mano (como Televentas).
function _staBase64(buf) {
  return new Promise(function (res, rej) {
    var fr = new FileReader();
    fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); };
    fr.onerror = function () { rej(fr.error || new Error('No se pudo leer el archivo')); };
    fr.readAsDataURL(new Blob([buf]));
  });
}

function _staApi(vista) {
  var caso = function (n) { return STA_BASE + '/casos/' + encodeURIComponent(n); };
  var num = function (x) { return Number(x); };
  return {
    // Pedido de Edwin (23/11): la pestaña del Dashboard pide la vista «cliente» (solo «Gráficas»).
    // 09/12/2026 (lentitud): «desde» y «epoca» = los de la última lectura; el servidor manda solo lo que cambió (supervisor).
    estado: function (desde, epoca) {
      var q = vista === 'cliente' ? '?vista=cliente' : (desde != null ? '?desde=' + encodeURIComponent(desde) + '&epoca=' + encodeURIComponent(epoca == null ? '' : epoca) : '');
      return apiRequest('GET', STA_BASE + '/estado' + q);
    },
    cargar: async function (file, columnas, filas) {
      var buf = await file.arrayBuffer();
      var b64 = await _staBase64(buf);
      return apiRequest('POST', STA_BASE + '/cargas', { archivo: file.name, columnas: columnas, filas: filas, archivoB64: b64 });
    },
    // Pedido de Edwin (25/11): «Actualizar estado» (Numero Autorizacion + Estado).
    estados: function (archivo, filas) { return apiRequest('POST', STA_BASE + '/estados', { archivo: archivo, filas: filas }); },
    // Pedido de Edwin (25/11, 2:45 p. m.): histórico con gestión; dryRun = revisar sin escribir.
    historico: function (archivo, filas, dryRun) { return apiRequest('POST', STA_BASE + '/historico', { archivo: archivo, filas: filas, dryRun: !!dryRun }); },
    borrarCarga: function (id, conservar) { return apiRequest('DELETE', STA_BASE + '/cargas/' + encodeURIComponent(id) + (conservar ? '?conservar=1' : '')); },
    // 22/12/2026 (pedido de Edwin): volver a retirar los casos que una carga reactivó. dryRun = revisar, sin escribir.
    revertirReactivados: function (id, dryRun) { return apiRequest('POST', STA_BASE + '/cargas/' + encodeURIComponent(id) + '/revertir-reactivados', { dryRun: !!dryRun }); },
    descargar: async function (id) {
      try {
        var r = await fetch(API_BASE + STA_BASE + '/cargas/' + encodeURIComponent(id) + '/archivo', { headers: apiHeaders(false) });
        if (!r.ok) return false;
        var cd = r.headers.get('Content-Disposition') || '';
        var m = cd.match(/filename\*=UTF-8''([^;]+)/i);
        var a = document.createElement('a');
        a.href = URL.createObjectURL(await r.blob());
        a.download = m ? decodeURIComponent(m[1]) : 'base_sta.xlsx';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        return true;
      } catch (e) { return false; }
    },
    asignar: function (agenteId, cantidad, filtros) { return apiRequest('POST', STA_BASE + '/asignar', { agenteId: num(agenteId), cantidad: cantidad, filtros: filtros }); },
    devolver: function (agenteId, numeros) { return apiRequest('POST', STA_BASE + '/devolver', { agenteId: num(agenteId), numeros: numeros }); },
    regresar: function (cuerpo) { return apiRequest('POST', STA_BASE + '/gestionados/regresar', cuerpo); }, // pedido de Edwin 23/11
    pasar: function (agenteId, destinoId, numeros) { return apiRequest('POST', STA_BASE + '/pasar', { agenteId: num(agenteId), destinoId: num(destinoId), numeros: numeros }); },
    tipis: function (tipis, efectivas) { return apiRequest('PUT', STA_BASE + '/config/tipis', { tipis: tipis, efectivas: efectivas }); },
    codificar: function (n, datos) { return apiRequest('POST', caso(n) + '/codificar', datos); },
    rellamada: function (n, accion) { return apiRequest('POST', caso(n) + '/rellamada', { accion: accion }); },
    gestiones: function (n) { return apiRequest('GET', caso(n) + '/gestiones'); }, // Fase STA18: «Ver gestión»
    gestionesTodas: function () { return apiRequest('GET', STA_BASE + '/gestiones'); }, // Fase STA19: Excel con historial
    // 16/12/2026 (pedido de Edwin): retirar autorizaciones con una marca reversible. dryRun = «Revisar», sin escribir.
    retiros: function () { return apiRequest('GET', STA_BASE + '/retiros'); },
    retirar: function (archivo, numeros, motivo, conservarGestionados, dryRun) {
      return apiRequest('POST', STA_BASE + '/retiros', { archivo: archivo, numeros: numeros, motivo: motivo, conservarGestionados: !!conservarGestionados, dryRun: !!dryRun });
    },
    devolverRetiro: function (id, dryRun) { return apiRequest('POST', STA_BASE + '/retiros/' + encodeURIComponent(id) + '/devolver', { dryRun: !!dryRun }); },
    // Fase STA19: el archivo original de una carga, para agregarle el historial antes de guardarlo.
    archivoCarga: async function (id) {
      try {
        var r = await fetch(API_BASE + STA_BASE + '/cargas/' + encodeURIComponent(id) + '/archivo', { headers: apiHeaders(false) });
        if (!r.ok) return null;
        var cd = r.headers.get('Content-Disposition') || '';
        var m = cd.match(/filename\*=UTF-8''([^;]+)/i);
        return { nombre: m ? decodeURIComponent(m[1]) : 'base_sta.xlsx', datos: await r.arrayBuffer() };
      } catch (e) { return null; }
    },
  };
}

// 16/12/2026: el aviso de versión nueva va abajo (version-nueva.css). Su alto entra al Shadow DOM por la variable
// --version-nueva-alto (se hereda; sin aviso vale 0): la ventana y el mensaje de la app terminan encima de él. Va aquí
// y no en orlant-sta-app.css, que lo genera scripts/orlant/generar-sta.js desde el HTML de Edwin.
var STA_CSS_AVISO_VERSION = '.modal-bg{bottom:var(--version-nueva-alto,0px)}' +
  '.modal{max-height:calc(92vh - var(--version-nueva-alto,0px))}' +
  '#toast{bottom:calc(22px + var(--version-nueva-alto,0px))}';

function _staHojaCss() {
  var v = (typeof window !== 'undefined' && window.__BUILD_ID__) ? '?v=' + encodeURIComponent(window.__BUILD_ID__) : '';
  return '<link rel="stylesheet" href="css/orlant-sta-app.css' + v + '"><style>' + STA_CSS_AVISO_VERSION + '</style>';
}

// Anfitriones de la app (el overlay y, desde el 23/11, la pestaña STA del Dashboard): todos siguen el tema.
var _staHosts = [];
var _staObsTema = null;
function _staSincronizarTema() {
  var t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  _staHosts = _staHosts.filter(function (h) { return h === _sta.host || document.body.contains(h); });
  _staHosts.forEach(function (h) { h.setAttribute('data-theme', t); });
}
function _staRegistrarHost(host, app) {
  if (_staHosts.indexOf(host) === -1) _staHosts.push(host);
  if (!_staObsTema) {
    _staObsTema = new MutationObserver(_staSincronizarTema);
    _staObsTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  // Los manejadores en línea del HTML de Edwin llaman a window.STAapp: la instancia que recibe el
  // clic, el foco o la tecla pasa a ser la activa (antes de que corra el manejador).
  ['pointerdown', 'focusin', 'keydown'].forEach(function (ev) { host.addEventListener(ev, function () { app.activar(); }, true); });
  _staSincronizarTema();
}

async function openOrlantSta() {
  var overlay = document.getElementById('sta-overlay');
  if (typeof closeClientsModal === 'function') closeClientsModal();
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _sta.abierto = true;
  document.getElementById('sta-sub').textContent = 'Cargando…';
  if (!_sta.host) {
    _sta.host = document.getElementById('sta-host');
    _sta.root = _sta.host.shadowRoot || _sta.host.attachShadow({ mode: 'open' });
    Acciones.escuchar(_sta.root); // S8: change y submit no salen de la sombra
  }
  if (!_sta.app) {
    _sta.root.innerHTML = _staHojaCss() + STA_MARKUP;
    if (typeof asegurarXLSX === 'function') asegurarXLSX().catch(function () {}); // Lentitud 04/12 (parte 2): SheetJS para subir y exportar
    _sta.app = staCrearApp(_sta.root, _staApi(), function () { return _sta.abierto; }, closeOrlantSta);
    _staRegistrarHost(_sta.host, _sta.app);
  }
  _staSincronizarTema();
  _sta.app.activar();
  if (typeof inaordAlAbrir === 'function') inaordAlAbrir(); // las otras dos subpestañas
  try {
    await _sta.app.iniciar();
    document.getElementById('sta-sub').textContent = _sta.app.vista() === 'supervisor'
      ? 'ORLANT · Base, asignación y tipificaciones'
      : 'ORLANT · Mis casos';
  } catch (e) {
    document.getElementById('sta-sub').textContent = '';
    if (typeof showToast === 'function') showToast('No se pudo abrir la STA: ' + e.message);
  }
}

function closeOrlantSta() {
  _sta.abierto = false;
  if (typeof inaordAlCerrar === 'function') inaordAlCerrar();
  var overlay = document.getElementById('sta-overlay');
  overlay.classList.remove('show');
  if (typeof motionCerrarDialogo === 'function') motionCerrarDialogo(overlay);
  document.body.style.overflow = '';
}

// Pedido de Edwin (23/11/2026): la pestaña STA del Dashboard de ORLANT muestra la MISMA visual de
// «Gráficas» del supervisor, de solo lectura (el servidor manda los casos recortados). Monta la app de
// Edwin en un Shadow DOM propio dentro de `contenedor` y devuelve la instancia.
async function staMontarCliente(contenedor) {
  var host = document.createElement('div');
  host.className = 'sta-cli-host';
  contenedor.innerHTML = '';
  contenedor.appendChild(host);
  var root = host.attachShadow({ mode: 'open' });
  Acciones.escuchar(root); // S8: change y submit no salen de la sombra
  root.innerHTML = _staHojaCss() + STA_MARKUP;
  if (typeof asegurarXLSX === 'function') asegurarXLSX().catch(function () {}); // Lentitud 04/12 (parte 2)
  var app = staCrearApp(root, _staApi('cliente'), function () { return document.body.contains(host); }, function () {});
  _staRegistrarHost(host, app);
  app.activar();
  await app.iniciar();
  return app;
}

// ¿Quién ve la tarjeta «STA, Inasistencia y Ordenamiento 3P»? (el servidor vuelve a revisar cada ruta)
// Supervisor con ORLANT, ADMIN y los ASESOR de ORLANT. Nunca el cliente ni (desde el 25/11) GERENCIA.
function staVeTarjeta(user, esFullAdmin) {
  if (esFullAdmin) return true;
  if (!user) return false;
  var p = user.perms || {};
  if (user.rol === 'SUPERVISOR') return p.campana_ORLANT === true || p.cliente_ORLANT === true || p.supervisa_ORLANT === true;
  if (user.rol === 'ASESOR') return user.asesorCampana === 'ORLANT';
  return false;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { staVeTarjeta: staVeTarjeta };
