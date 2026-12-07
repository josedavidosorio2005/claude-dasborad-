// inventario-sistemas.js — P1 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): abre el Inventario de activos
// tecnológicos de Edwin dentro de SinCo, tal cual su HTML. La app vive en public/gestion-humana/ (GENERADA por
// scripts/gestion-humana/generar-inventario.js; no se edita a mano) y corre en un iframe del mismo origen, como
// «Talento humano». P1: en prueba, solo el administrador completo («Inventario (nuevo)») y sin guardar.
'use strict';

// Ruta de la app, con la versión del build para no quedarse con una copia vieja en caché.
function inventarioSistemasUrl(buildId) {
  return 'gestion-humana/inventario.html' + (buildId ? '?v=' + encodeURIComponent(buildId) : '');
}

function inventarioSistemasAbrir() {
  var fr = document.getElementById('is-frame');
  if (!fr) return;
  if (!fr.getAttribute('src')) fr.setAttribute('src', inventarioSistemasUrl(typeof window !== 'undefined' && window.__BUILD_ID__));
  openModal('is-overlay');
  try { fr.focus(); } catch (e) { /* nada */ }
}

// «Cerrar» de SinCo, «⌂ Menú principal» de la app, salir de sesión y «Ver como» (cerrar-ventanas.js). El iframe se
// descarga: al salir no quedan datos en memoria, y al volver a abrir se lee lo último.
function inventarioSistemasCerrar() {
  closeModal('is-overlay');
  var fr = document.getElementById('is-frame');
  if (!fr) return;
  var nuevo = fr.cloneNode(false);
  nuevo.removeAttribute('src');
  fr.parentNode.replaceChild(nuevo, fr);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { inventarioSistemasUrl: inventarioSistemasUrl };
