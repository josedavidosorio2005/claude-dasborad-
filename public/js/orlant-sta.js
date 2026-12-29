// orlant-sta.js — Fase STA: abre la ventana «STA y gestiones proactivas» de ORLANT (con ese nombre desde el 23/12/2026) y arma su primera
// pestaña, la STA: el HTML de Edwin (generado en orlant-sta-app.js) dentro de un Shadow DOM, con el objeto API que habla con
// /api/orlant/sta (server/routes/orlant-sta.js). Las otras pestañas (Inasistencia, Ordenamiento 3P y Gestión correo) y la barra, en
// orlant-inaord.js. Qué ve cada quien lo decide el servidor: supervisor de ORLANT y administrador → vista de supervisor; ASESOR de
// ORLANT → solo sus casos.
'use strict';

// alDia: la STA ya se leyó en esta apertura de la ventana; abriendo: la lectura que va en camino.
var _sta = { host: null, root: null, app: null, abierto: false, alDia: false, abriendo: null };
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
    // 28/12/2026: primero se revisa (dryRun, no guarda nada) y se guarda con la firma de esa revisión.
    // op = lo que se eligió en la revisión: { reactivar, sacar }.
    revisarCarga: function (file, columnas, filas, op) { return apiRequest('POST', STA_BASE + '/cargas', { archivo: file.name, columnas: columnas, filas: filas, dryRun: true, reactivar: op.reactivar, sacar: op.sacar }); },
    cargar: async function (file, columnas, filas, firma, op) {
      var buf = await file.arrayBuffer();
      var b64 = await _staBase64(buf);
      return apiRequest('POST', STA_BASE + '/cargas', { archivo: file.name, columnas: columnas, filas: filas, archivoB64: b64, firma: firma, reactivar: op.reactivar, sacar: op.sacar });
    },
    // Pedido de Edwin (25/11): «Actualizar estado» (Numero Autorizacion + Estado).
    estados: function (archivo, filas) { return apiRequest('POST', STA_BASE + '/estados', { archivo: archivo, filas: filas }); },
    // Pedido de Edwin (25/11, 2:45 p. m.): histórico con gestión; dryRun = revisar sin escribir.
    historico: function (archivo, filas, dryRun) { return apiRequest('POST', STA_BASE + '/historico', { archivo: archivo, filas: filas, dryRun: !!dryRun }); },
    // 28/12/2026: eliminar se revisa antes (no elimina nada) y se elimina con la firma de esa revisión.
    revisarEliminar: function (id, conservar) { return apiRequest('POST', STA_BASE + '/cargas/' + encodeURIComponent(id) + '/revisar-eliminar', { conservar: !!conservar }); },
    borrarCarga: function (id, conservar, firma) { return apiRequest('DELETE', STA_BASE + '/cargas/' + encodeURIComponent(id) + '?firma=' + encodeURIComponent(firma) + (conservar ? '&conservar=1' : '')); },
    movimientos: function (filtros) { return apiRequest('POST', STA_BASE + '/movimientos', filtros); }, // 28/12/2026: solo lee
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
    // 24/12/2026 (pedido de Edwin): corregir números que entraron sin los ceros de adelante. dryRun = «Revisar», sin escribir; «firma» es la de
    // esa revisión: el servidor solo corrige lo mismo que se revisó.
    correcciones: function () { return apiRequest('GET', STA_BASE + '/correcciones'); },
    corregir: function (archivo, pares, motivo, dryRun, firma) {
      return apiRequest('POST', STA_BASE + '/correcciones', { archivo: archivo, pares: pares, motivo: motivo, dryRun: !!dryRun, firma: firma });
    },
    revertirCorreccion: function (id, dryRun) { return apiRequest('POST', STA_BASE + '/correcciones/' + encodeURIComponent(id) + '/revertir', { dryRun: !!dryRun }); },
    // 29/12/2026 (decisión de Edwin): unir la misma autorización que está en dos casos, y cambiar la entidad de un caso. Igual: revisar y firma.
    uniones: function () { return apiRequest('GET', STA_BASE + '/uniones'); },
    unir: function (seVa, queda, motivo, dryRun, firma) { return apiRequest('POST', STA_BASE + '/uniones', { seVa: seVa, queda: queda, motivo: motivo, dryRun: !!dryRun, firma: firma }); },
    revertirUnion: function (id, dryRun) { return apiRequest('POST', STA_BASE + '/uniones/' + encodeURIComponent(id) + '/revertir', { dryRun: !!dryRun }); },
    corregirEntidad: function (numero, entidad, motivo, dryRun, firma) {
      return apiRequest('POST', STA_BASE + '/correcciones/entidad', { numero: numero, entidad: entidad, motivo: motivo, dryRun: !!dryRun, firma: firma });
    },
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

// Abre la ventana en `tab` ('sta', 'ina', 'ord' o 'correo'); sin ella, en la última pestaña que vio.
async function openOrlantSta(tab) {
  var overlay = document.getElementById('sta-overlay');
  if (typeof closeClientsModal === 'function') closeClientsModal();
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _sta.abierto = true; _sta.alDia = false; _sta.abriendo = null;
  return inaordAlAbrir(tab);
}
// La pestaña STA: su base se lee la primera vez que se ve en cada apertura (la asesora, siempre, por sus «Volver a llamar»). Así, quien
// abre directo en otra pestaña no espera la base de la STA, que es la más grande.
function staAbrirApp() {
  if (!_sta.host) {
    _sta.host = document.getElementById('sta-host');
    _sta.root = _sta.host.shadowRoot || _sta.host.attachShadow({ mode: 'open' });
    Acciones.escuchar(_sta.root); // S8: change y submit no salen de la sombra
  }
  if (!_sta.app) {
    _sta.root.innerHTML = _staHojaCss() + STA_MARKUP;
    if (typeof asegurarXLSX === 'function') asegurarXLSX().catch(function () {}); // Lentitud 04/12 (parte 2): SheetJS para subir y exportar
    var app = _sta.app = staCrearApp(_sta.root, _staApi(), function () { return _sta.abierto && _sta.app === app; }, closeOrlantSta);
    _staRegistrarHost(_sta.host, app);
  }
  _staSincronizarTema();
  _sta.app.activar();
  if (_sta.alDia) return Promise.resolve();
  if (_sta.abriendo) return _sta.abriendo;
  // Si entretanto se cerró y se volvió a abrir, manda la lectura de la última apertura.
  var mia = _sta.abriendo = _sta.app.iniciar().then(function () { return true; }, function (e) {
    if (_sta.abriendo === mia) showToast('No se pudo abrir la STA: ' + e.message);
    return false;
  }).then(function (leyo) {
    if (_sta.abriendo !== mia) return;
    _sta.abriendo = null; _sta.alDia = leyo;
    ioSubtitulo();
  });
  ioSubtitulo();
  return mia;
}
// Al salir de la sesión, o al entrar o salir de «Ver como» (inaordAlSalir): un anfitrión nuevo, sin los casos de la persona anterior.
function staAlSalir() {
  if (!_sta.app) return;
  _sta.app.silenciar();
  var host = document.getElementById('sta-host');
  host.replaceWith(host.cloneNode(false));
  _sta.host = _sta.root = _sta.app = _sta.abriendo = null;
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

// ¿Quién ve la tarjeta «STA y gestiones proactivas»? (el servidor vuelve a revisar cada ruta) Es la entrada de las cuatro pestañas: el
// servidor le da Inasistencia, 3P y correo solo a personas de esta misma lista.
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
