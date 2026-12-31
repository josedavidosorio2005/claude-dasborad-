// inventario-sistemas.js — docs/plan-gh-sistemas-desde-cero.md (07/12/2026): «Inventario de sistemas» (ADMIN y
// SISTEMAS, P4) abre el Inventario de activos tecnológicos de Edwin dentro de SinCo, tal cual su HTML. La app vive en public/gestion-humana/ (GENERADA por
// scripts/gestion-humana/generar-inventario.js; no se edita a mano) y corre en un iframe del mismo origen, como
// «Talento humano». Guarda en el servidor (/api/inv/estado, por inventario-api.js dentro del iframe).
'use strict';

// Ruta de la app, con la versión del build para no quedarse con una copia vieja en caché.
function inventarioSistemasUrl(buildId) {
  return 'gestion-humana/inventario.html' + (buildId ? '?v=' + encodeURIComponent(buildId) : '');
}

// Lo que lo abrió: al cerrarlo, el foco vuelve ahí y no al comienzo de la página (24/12/2026).
var inventarioSistemasVolver = null;

// `seccion` (opcional, 31/12/2026): en qué parte abre; la campana la usa para «Actas».
function inventarioSistemasAbrir(seccion) {
  var fr = document.getElementById('is-frame');
  if (!fr) return;
  if (document.activeElement !== fr) inventarioSistemasVolver = document.activeElement;
  if (!fr.getAttribute('src')) fr.setAttribute('src', inventarioSistemasUrl(typeof window !== 'undefined' && window.__BUILD_ID__) + (seccion ? '#' + seccion : ''));
  else if (seccion) { try { fr.contentWindow.go(seccion); } catch (e) { /* todavía está abriendo */ } }
  openModal('is-overlay');
  try { fr.focus(); } catch (e) { /* nada */ }
}

// «Cerrar» de SinCo, «⌂ Menú principal» de la app, salir de sesión y «Ver como» (cerrar-ventanas.js). Primero sale lo
// pendiente y luego el iframe se descarga: al salir no quedan datos en memoria, y al volver a abrir se lee lo último.
function inventarioSistemasCerrar() {
  closeModal('is-overlay');
  if (inventarioSistemasVolver) inventarioSistemasVolver.focus({ preventScroll: true });
  inventarioSistemasVolver = null;
  var fr = document.getElementById('is-frame');
  if (!fr) return;
  // Desde ya queda otro iframe en su lugar, por si la vuelven a abrir mientras se guarda.
  var nuevo = fr.cloneNode(false);
  nuevo.removeAttribute('src');
  fr.id = '';
  fr.style.display = 'none';
  fr.parentNode.insertBefore(nuevo, fr);
  var almacen = null, envio = null;
  try {
    almacen = fr.contentWindow && fr.contentWindow.INV_STORE; envio = almacen && almacen.vaciar();
    // 24/12/2026: si estaba subiendo soportes, termina (y guarda lo que anota en el Historial) antes de descargarse.
    var sop = envio && fr.contentWindow.INV_SOP;
    if (sop) envio = Promise.resolve(envio).then(sop.listo).then(almacen.vaciar);
  } catch (e) { envio = null; }
  Promise.resolve(envio).then(function () {
    if (almacen && almacen.hayPendientes() && typeof showToast === 'function') showToast('No se pudo guardar lo último del Inventario. Ábrelo y revísalo.');
  }).catch(function () { /* nada */ }).then(function () { if (fr.parentNode) fr.parentNode.removeChild(fr); });
}

if (typeof module !== 'undefined' && module.exports) module.exports = { inventarioSistemasUrl: inventarioSistemasUrl };
