// inventario-teclado.js — 24/12/2026. Escrito a mano (NO lo genera el script): se carga de último. Lo que le faltaba al HTML de Edwin para
// usarse con el teclado y con un lector de pantalla. No cambia ninguna regla ni lo que hace cada clic:
//   - las filas, las tarjetas, los títulos que ordenan una tabla y el recuadro para adjuntar el acta firmada reciben el foco y se abren con
//     Enter o la barra espaciadora. Las barras de las gráficas no: son un atajo de los filtros, que ya se usan con el teclado;
//   - al abrir el menú, una ventana o una pregunta, el foco entra y Tab no se sale; al cerrarla, vuelve a donde estaba;
//   - el menú cerrado no recibe el foco, cada campo queda unido a su título y los avisos se leen.
/* global $, $$ */
(function () {
  'use strict';
  const NATIVO = 'button,a[href],select,input,textarea,summary', PARADA = NATIVO + ',[tabindex="0"]';
  const seVe = (e) => !e.disabled && e.getClientRects().length > 0;
  // Lo que se abre encima, de abajo hacia arriba: qué es, si está abierto y dónde entra el foco.
  const CAPAS = [
    { e: $('#side'), abierta: () => document.body.classList.contains('menuopen'), entra: $('#togBtn') },
    ...['#modal', '#ask'].map((s) => ({ e: $(s), abierta: () => !$(s).classList.contains('hide'), entra: $(s + ' .box') })),
  ];
  const deArriba = () => CAPAS.filter((c) => c.abierta()).pop();
  let ultimo = null, teclas = false, sigue = 0; // lo último que tuvo el foco; si se está usando el teclado

  // ── Lo que solo atendía el clic, y los campos sin título ──
  function marcar(zona) {
    $$('tr,th,[data-act],.ghdrop', zona).forEach((e) => {
      const celda = /^T[RH]$/.test(e.tagName);
      if (e.matches(PARADA) || (celda ? !e.onclick || e.matches('.act') : !e.click || $$(NATIVO, e).some((x) => !x.hasAttribute('hidden')))) return; // una tarjeta con su botón ya se abre con él
      e.tabIndex = 0;
      if (!celda) e.setAttribute('role', 'button');
    });
    $$('input:not([type=hidden]):not([hidden]),select,textarea', zona).forEach((c) => {
      if (c.labels.length || c.hasAttribute('aria-label')) return;
      const caja = c.closest('.f,.ghlock'), t = caja && caja.querySelector('label'), celda = c.closest('td'), tarjeta = c.closest('.card');
      if (t && !t.htmlFor) { c.id = c.id || 'campo' + (sigue += 1); t.htmlFor = c.id; return; }
      // Sin título propio: el de su columna (o lo que dice su fila) o el de su tarjeta.
      const de = [celda && $$('thead th', celda.closest('table'))[celda.cellIndex], celda && celda.parentNode, tarjeta && $('h3', tarjeta)].map((x) => (x ? x.textContent.trim().replace(/\s+/g, ' ') : '')).find(Boolean);
      if (de) c.setAttribute('aria-label', de);
    });
  }

  // ── El foco ──
  // El mismo elemento o, si la lista se volvió a pintar, el que quedó en su lugar: el botón, o al menos su fila.
  function igual(e) {
    if (!e || e.isConnected) return e && e !== document.body && seVe(e) ? e : null;
    const clave = (x) => [x.tagName, x.id, ...['act', 'a', 'id', 's', 'sk', 'ac', 'aid'].map((k) => x.dataset[k])].join('|');
    const hay = $$(PARADA).filter(seVe), busca = (x) => x && hay.find((y) => clave(y) === clave(x));
    return busca(e) || busca(e.closest('tr')) || null;
  }
  // Con el mouse o el dedo no se mueve la pantalla ni se vuelve a un campo de texto (en el celular abriría el teclado).
  const enfocar = (e) => { if (e && (teclas || !e.matches('input,select,textarea'))) e.focus({ preventScroll: !teclas }); };
  function alPintar(cambios) {
    marcar($('#view')); marcar($('#mbody'));
    let cerrada = null;
    for (const c of CAPAS) {
      if (c.abierta()) { if (!('volver' in c)) c.volver = ultimo; } else if ('volver' in c) { cerrada = { volver: c.volver }; delete c.volver; if (c === CAPAS[0] && cambios.some((x) => x.target.id === 'view')) cerrada.volver = $('#view'); } // eligió algo del menú: sigue en lo que abrió
    }
    const c = deArriba(), a = document.activeElement, suelto = !a || a === document.body;
    if (c ? c.e.contains(a) : !cerrada && !(suelto && teclas)) return;
    const b = cerrada && cerrada.volver === $('#view') ? $('#view') : igual(cerrada ? cerrada.volver : ultimo);
    enfocar(c ? (b && c.e.contains(b) ? b : c.entra) : b || (teclas ? $('#view') : null));
  }
  document.addEventListener('focusin', (e) => { ultimo = e.target; });
  document.addEventListener('pointerdown', () => { teclas = false; }, true);
  document.addEventListener('keydown', (e) => {
    teclas = true;
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[tabindex="0"]')) { e.preventDefault(); if (!e.repeat) e.target.click(); return; }
    const c = e.key === 'Tab' && deArriba();
    if (!c) return;
    const L = $$(PARADA, c.e).filter(seVe), a = document.activeElement, i = L.indexOf(a);
    if (!L.length || (c.e.contains(a) && (e.shiftKey ? i !== 0 && a !== c.entra : i !== L.length - 1))) return;
    e.preventDefault(); L[e.shiftKey ? L.length - 1 : 0].focus();
  }, true);

  // ── Las ventanas, el aviso y el menú ──
  const pone = (s, x) => { for (const k of Object.keys(x)) $(s).setAttribute(k, x[k]); };
  pone('#ask h2', { id: 'atitle' });
  pone('#mbox', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mtitle', tabindex: '-1' });
  pone('#ask .box', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'atitle', 'aria-describedby': 'abody', tabindex: '-1' });
  pone('#modal .x', { 'aria-label': 'Cerrar' }); pone('#ask .x', { 'aria-label': 'Cerrar' });
  pone('#toast', { role: 'status' });
  pone('#view', { tabindex: '-1' });
  document.head.insertAdjacentHTML('beforeend', `<style>
.box:focus,#view:focus{outline:none}
tr[tabindex]:focus-visible,th[tabindex]:focus-visible,[role=button]:focus-visible{outline:2px solid var(--sky);outline-offset:-2px}
body:not(.menuopen) #side{visibility:hidden;transition:transform .25s ease,visibility 0s .25s}
</style>`);
  const ojo = new MutationObserver(alPintar);
  for (const s of ['#view', '#mbody', '#mfoot', '#menu']) ojo.observe($(s), { childList: true, subtree: true });
  for (const s of ['body', '#modal', '#ask']) ojo.observe($(s), { attributes: true, attributeFilter: ['class'] });
  alPintar([]);
})();
