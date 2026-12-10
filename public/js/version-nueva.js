// version-nueva.js — 10/12/2026 (Edwin no veía el botón «Nuevo» de ORLANT): una pestaña abierta desde ANTES de un
// deploy sigue corriendo el JS viejo hasta que se recarga (el index.html no se guarda en caché y cada .js/.css lleva el
// ?v= del deploy, pero eso solo cuenta al recargar). Aquí se compara el BUILD_ID con el que se cargó la página
// (window.__BUILD_ID__, server.js) contra el de GET /api/health: si cambió, un aviso fijo que no se puede cerrar pide
// recargar. No se recarga sola porque la sesión vive en memoria (recargar pide iniciar sesión otra vez) y se perdería
// lo que se esté haciendo. Se revisa al abrir un tablero, cada 5 minutos y al volver a la pestaña.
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
  p.textContent = 'Hay una versión nueva de la plataforma' + (version ? ' (v' + version + ')' : '') +
    '. Guarda lo que estés haciendo y recarga la página para verla (vas a tener que iniciar sesión otra vez).';
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'version-nueva-btn';
  b.textContent = 'Recargar ahora';
  b.addEventListener('click', function () { window.location.reload(); });
  d.appendChild(p); d.appendChild(b);
  document.body.appendChild(d);
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  setInterval(versionNuevaRevisar, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') versionNuevaRevisar(); });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { versionNuevaEsVieja: versionNuevaEsVieja };
