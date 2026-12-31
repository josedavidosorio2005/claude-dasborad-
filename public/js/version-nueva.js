// version-nueva.js — 10/12/2026 (Edwin no veía el botón «Nuevo» de ORLANT): una pestaña abierta desde ANTES de un
// deploy sigue corriendo el JS viejo hasta que se recarga (el index.html no se guarda en caché y cada .js/.css lleva el
// ?v= del deploy, pero eso solo cuenta al recargar). Aquí se compara el BUILD_ID con el que se cargó la página
// (window.__BUILD_ID__, server.js) contra el de GET /api/health: si cambió, un aviso fijo que no se puede cerrar pide
// recargar. No se recarga sola porque se perdería lo que se esté haciendo. Se revisa al abrir un tablero, cada 5 minutos
// y al volver a la pestaña. Desde el 16/12 el aviso va abajo, con su espacio reservado (versionNuevaReservarEspacio).
// Desde el 31/12 su botón conserva la sesión (versionNuevaRecargar); recargar de otra forma pide la contraseña.
'use strict';

// Puro: ¿la página corre un deploy viejo? Sin dato de alguno de los dos, no (nunca un falso aviso).
function versionNuevaEsVieja(local, servidor) {
  return typeof local === 'string' && !!local && typeof servidor === 'string' && !!servidor && local !== servidor;
}

var _vnRevisando = false;
async function versionNuevaRevisar() {
  if (_vnRevisando || typeof window === 'undefined' || typeof fetch !== 'function') return false;
  _vnRevisando = true;
  try {
    var r = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '/api') + '/health', { cache: 'no-store' });
    var h = await r.json();
    var vieja = versionNuevaEsVieja(window.__BUILD_ID__, h && h.buildId);
    if (vieja) versionNuevaAviso(h && h.version);
    return vieja;
  } catch (e) { return false; } finally { _vnRevisando = false; }
}

function versionNuevaAviso(version) {
  if (document.getElementById('version-nueva-aviso')) return;
  var d = document.createElement('div');
  d.id = 'version-nueva-aviso';
  d.className = 'version-nueva-aviso';
  d.setAttribute('role', 'alert');
  var p = document.createElement('p');
  var conSesion = typeof authToken !== 'undefined' && !!authToken; // en la pantalla de ingreso no hay ninguna que conservar
  p.textContent = 'Hay una versión nueva de la plataforma' + (version ? ' (v' + version + ')' : '') + (conSesion
    ? '. Guarda lo que estés haciendo y pulsa «Recargar ahora»: tu sesión sigue abierta (con F5 se cierra).'
    : '. Recarga la página para verla.');
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'version-nueva-btn';
  b.textContent = 'Recargar ahora';
  b.addEventListener('click', function () { versionNuevaRecargar(b, p); });
  d.appendChild(p); d.appendChild(b);
  document.body.appendChild(d);
  versionNuevaReservarEspacio(d);
}

// 31/12/2026 (pedido del usuario): recarga sin cerrar la sesión (sesion-pase.js). Sin conexión no recarga: se perderían
// la página y la sesión, y quedaría la pantalla de error del navegador.
async function versionNuevaRecargar(boton, texto) {
  var recarga = true;
  boton.disabled = true;
  boton.textContent = 'Recargando…';
  try {
    if (verComoActivo()) await verComoVolver(); // se conserva la sesión del administrador, no la vista de otro usuario
    // Lo que se estaba guardando termina antes, como al cerrar sesión (session.js).
    await Promise.race([Promise.allSettled(Array.from(_apiGuardando)), new Promise(function (r) { setTimeout(r, SALIR_GUARDANDO_MS); })]);
    if (authToken) await sesionPaseGuardar();
  } catch (e) { recarga = !!e.status && e.status < 500; } // con otro error la sesión ya no vale: la página nueva pide la contraseña
  if (recarga) window.location.reload();
  else texto.textContent = 'No se pudo recargar: no hay conexión con la plataforma. Tu sesión sigue abierta; inténtalo otra vez en un momento.';
  // Si la recarga no llega a pasar (hay ventanas que preguntan antes de salir), el botón vuelve a servir.
  setTimeout(function () { boton.disabled = false; boton.textContent = 'Recargar ahora'; }, recarga ? 5000 : 0);
}

// 16/12/2026 (pedido del usuario): el aviso va ABAJO (arriba tapaba la X de cerrar de la Malla y los botones de arriba
// de los módulos). Para que abajo tampoco tape nada, su alto real queda en --version-nueva-alto, en <html>, con la
// clase version-nueva-visible: version-nueva.css hace que cada capa de pantalla completa termine encima del aviso. El
// alto se vuelve a medir si cambia (girar el celular, otro ancho de ventana); la variable va antes que la clase.
function versionNuevaReservarEspacio(aviso) {
  var raiz = document.documentElement;
  var medir = function () {
    raiz.style.setProperty('--version-nueva-alto', Math.ceil(aviso.getBoundingClientRect().height) + 'px');
  };
  medir();
  raiz.classList.add('version-nueva-visible');
  if (typeof ResizeObserver === 'function') new ResizeObserver(medir).observe(aviso);
  else window.addEventListener('resize', medir);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  setInterval(versionNuevaRevisar, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') versionNuevaRevisar(); });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { versionNuevaEsVieja: versionNuevaEsVieja };
