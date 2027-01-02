// motion-helpers.js — Fase 136 (PR 4), base de movimiento.
//
// Orquesta la transicion de ENTRADA/SALIDA de elementos que hoy se
// muestran/ocultan con display:none (modales, overlays) -- CSS solo no
// puede animar ESE cambio porque display no es una propiedad animable.
//
// No depende de ninguna libreria externa a proposito: la auditoria de la
// Fase 135 estimo "motion" (sucesor JS-plano de Framer Motion) en 22 KB
// gzip (v11.15.0); medido de nuevo en esta fase con la ultima version
// estable publicada hace >=14 dias (v13.4.2, unico build autoalojable
// sin bundler), el peso real es 49 KB gzip -- mas del doble. Los 2 casos
// de uso reales de esta fase (salida de modales, transicion entre
// pestañas) no necesitan fisica de resortes ni scroll-linked animation
// -- se resuelven igual con esto, sin añadir ningun peso. Ver
// docs/auditoria-ui-fase135.md (Paso 1) y docs/sistema-de-diseno.md.
//
// Patron: el elemento ya tiene una transition CSS normal (opacity/
// transform) sobre una clase de estado (la convencion de este archivo es
// '.motion-show', pero el caller puede usar la que ya tenga el
// componente). motionExit() quita esa clase (dispara la transicion de
// salida) y espera 'transitionend' antes de llamar onDone (donde el
// caller pone display:none/oculta el elemento) -- con
// prefers-reduced-motion o data-motion="off" activos, la regla global ya
// existente deja la transicion en ~0.01ms, asi que 'transitionend' sigue
// disparando casi al instante: el modal se sigue cerrando bien, solo sin
// movimiento visible.
function motionExit(el, onDone, claseShow) {
  claseShow = claseShow || 'motion-show';
  if (!el) { if (onDone) onDone(); return; }
  var listo = false;
  function terminar() {
    if (listo) return;
    listo = true;
    el.removeEventListener('transitionend', alTerminarTransicion);
    if (onDone) onDone();
  }
  function alTerminarTransicion(e) {
    if (e.target !== el) return;
    terminar();
  }
  el.addEventListener('transitionend', alTerminarTransicion);
  // Salvavidas: si transitionend no dispara por lo que sea (ej. el
  // elemento no tenia ninguna propiedad realmente animada en ese
  // momento), no dejar el modal atascado -- 400ms cubre --dur-slow
  // (320ms, la mas lenta de la especificacion) con margen.
  setTimeout(terminar, 400);
  el.classList.remove(claseShow);
}

// Entrada: agrega la clase en el frame SIGUIENTE a que el elemento ya
// sea visible (display != none) -- si se hace en el mismo frame que se
// cambia display, el navegador no tiene un estado "antes" que animar y
// el elemento aparece de golpe.
function motionEnter(el, claseShow) {
  claseShow = claseShow || 'motion-show';
  if (!el) return;
  el.classList.remove(claseShow);
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      el.classList.add(claseShow);
    });
  });
}

// Fase 136 (PR 8, F04): los 6 modales/overlays que comparten el mismo
// toggle display:none/flex (.show en el overlay, ver styles.css) usan
// este mismo par -- mantiene la LOGICA de abrir/cerrar de cada
// open*/close* exactamente igual (nunca se toca el .classList.add/
// remove('show') del overlay en si, ni el orden de lo que cada funcion
// ya hacia antes/despues), solo envuelve el momento en que el modal
// se vuelve visible/invisible con la clase .motion-modal-hidden en su
// HIJO real (#calidad-modal, etc.).
//
// Ajustado tras "OK modales" (2 condiciones del usuario, 2026-10-09):
// NO se reutiliza motionEnter/motionExit (esas asumen que el estado BASE
// -- sin la clase -- es invisible; aqui el estado base de un modal es
// VISIBLE a proposito -- ver styles.css -- para que un modal real nunca
// dependa de que este script cargue para no quedar invisible).
// .motion-modal-hidden es el estado transitorio, en las 2 direcciones:
// agregarla dispara la transicion DE visible A oculto (usada tanto al
// EMPEZAR a entrar como al terminar de salir), quitarla dispara la
// transicion DE oculto A visible (entrada).
//
// Pila de overlays REALMENTE abiertos, en el orden en que se abrieron --
// hallazgo real probando este PR: Calidad puede abrir "Supervisar Lider"
// ENCIMA de si misma sin cerrarse primero (calidad-overlay se queda con
// .show mientras supervisar-lider-overlay tambien lo tiene) -- un
// anidamiento real que ya existia antes de este PR, no algo nuevo. Sin
// esta pila, Escape no podria saber cual de los 2 overlays visibles es
// el de ARRIBA (el que el usuario espera cerrar primero).
var MOTION_OVERLAY_STACK = [];
function _motionOverlayDe(modal) {
  return (modal && modal.parentElement && modal.parentElement.id) ? modal.parentElement.id : null;
}
// motionAbrirModal: llamar DESPUES de overlay.classList.add('show') --
// el orden dentro de cada open*() no importa, mientras la clase 'show'
// ya este puesta (si no, el modal esta en display:none y la transicion
// no se ve).
//
// modal._motionGen (contador de generacion, en el propio elemento):
// hallazgo real al probar el "OK modales" -- si el modal se vuelve a
// abrir MIENTRAS una salida anterior todavia esta esperando su
// transitionend/el salvavidas de motionCerrarModal, esa salida vieja no
// debe ocultar el modal que el usuario acaba de volver a abrir.
// Incrementar la generacion aqui y comparar en motionCerrarModal (mas
// abajo) es como esa salida vieja se reconoce a si misma como obsoleta.
function motionAbrirModal(modalId) {
  var modal = document.getElementById(modalId);
  if (!modal) return;
  // Fase 144 (A3): recordar QUE control abrio el dialogo (para devolverle
  // el foco al cerrar) -- solo si el foco estaba FUERA de este dialogo.
  var activo = document.activeElement;
  if (activo && activo !== document.body && modal.parentElement && typeof modal.parentElement.contains === 'function' && !modal.parentElement.contains(activo)) modal._motionDisparador = activo;
  modal._motionGen = (modal._motionGen || 0) + 1;
  modal.classList.add('motion-modal-hidden');
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      modal.classList.remove('motion-modal-hidden');
    });
  });
  var overlayId = _motionOverlayDe(modal);
  if (overlayId) {
    var i = MOTION_OVERLAY_STACK.indexOf(overlayId);
    if (i > -1) MOTION_OVERLAY_STACK.splice(i, 1);
    MOTION_OVERLAY_STACK.push(overlayId);
  }
  // Fase 144 (A3): fondo inerte y foco DENTRO del dialogo.
  _motionAplicarInert();
  _motionEnfocar(modal, true);
}
// motionCerrarModal: reemplaza el closeX() completo -- hace la
// transicion de salida del modal y SOLO DESPUES llama a cerrarReal()
// (la funcion que el caller pasa, con el overlay.classList.remove
// ('show') y cualquier otra cosa que el close* original ya hiciera,
// en el mismo orden de siempre). Si el modal no existe en el DOM,
// cerrarReal() se llama de inmediato (nunca deja algo a medias).
function motionCerrarModal(modalId, cerrarReal) {
  var modal = document.getElementById(modalId);
  if (!modal) { cerrarReal(); return; }
  var genAlCerrar = modal._motionGen || 0;
  var listo = false;
  function terminar() {
    if (listo) return;
    listo = true;
    modal.removeEventListener('transitionend', alTerminarTransicion);
    // Si motionAbrirModal se llamo de nuevo despues de esta (la
    // generacion ya no es la misma), esta salida quedo obsoleta: el
    // modal se volvio a abrir mientras tanto y NO se debe ocultar.
    if ((modal._motionGen || 0) !== genAlCerrar) return;
    var overlayId = _motionOverlayDe(modal);
    if (overlayId) {
      var i = MOTION_OVERLAY_STACK.indexOf(overlayId);
      if (i > -1) MOTION_OVERLAY_STACK.splice(i, 1);
    }
    cerrarReal();
    // Fase 144 (A3): se libera el fondo y el foco vuelve al control que
    // abrio el dialogo (si sigue en pantalla); si no, al dialogo que quede
    // abierto debajo (ej. Calidad bajo "Supervisar Lider").
    _motionAplicarInert();
    _motionDevolverFoco(modal);
  }
  function alTerminarTransicion(e) {
    if (e.target !== modal) return;
    terminar();
  }
  modal.addEventListener('transitionend', alTerminarTransicion);
  // Mismo salvavidas de 400ms que motionExit (--dur-slow con margen) --
  // si transitionend no dispara por lo que sea, no deja el cierre
  // atascado.
  setTimeout(terminar, 400);
  modal.classList.add('motion-modal-hidden');
}

// Fase 136 (PR 8): Escape cierra el modal/overlay de MAS ARRIBA (el
// ultimo abierto que sigue abierto, via MOTION_OVERLAY_STACK) --
// hallazgo real al armar el checklist de prueba de este PR (abrir/
// cerrar/guardar/cancelar/Esc/clic fuera): NINGUNO de los 6 modales
// tenia un atajo de teclado para cerrar, solo el boton "X Cerrar" y el
// clic fuera (ya existian, sin tocar). Siempre el mismo close*() de
// siempre -- nunca un camino nuevo de cierre, solo un disparador nuevo.
// Si el foco esta en un <input>/<select>/<textarea> dentro del modal,
// Escape lo cierra igual (es el comportamiento esperado de un dialogo)
// -- la UNICA excepcion es si hay un <input type="date"> con su propio
// calendario nativo abierto, que el navegador ya intercepta con su
// propio Escape antes de que llegue aqui.
var MOTION_MODALES_ESC = {
  'calidad-overlay': function () { if (typeof closeCalidad === 'function') closeCalidad(); },
  'detalle-monitoreo-overlay': function () { if (typeof closeDetalleMonitoreo === 'function') closeDetalleMonitoreo(); },
  'supervisar-lider-overlay': function () { if (typeof closeSupervisionLider === 'function') closeSupervisionLider(); },
  'cargas-overlay': function () { if (typeof closeCargas === 'function') closeCargas(); },
  'dashcfg-overlay': function () { if (typeof closeDashCfgModal === 'function') closeDashCfgModal(); },
  'gd-overlay': function () { if (typeof closeGenericDashboard === 'function') closeGenericDashboard(); },
  // Equidad profesionales (ORLANT, 26/11): la pantalla que abre su tarjeta del menú.
  'eq-overlay': function () { if (typeof closeOrlantEquidad === 'function') closeOrlantEquidad(); },
};
// Fase 144 (A3b): Escape tambien cierra los 9 dialogos sin animacion
// (MOTION_DIALOGOS_SIMPLES, mas abajo) -- se agregan al cargar el archivo.

// Fase 137 (Parte C, bug real encontrado al investigar un hallazgo de
// produccion): un popup interno ad-hoc (hoy el unico es #gd-export-menu
// del boton "Exportar", dashboard-generic.js -- un <div> simple con
// document.body.appendChild, NUNCA parte de MOTION_OVERLAY_STACK) no
// tenia forma de "avisarle" al Escape global que acababa de cerrarse --
// asi que un Escape sin relacion (ej. el que scripts/produccion/
// revision-final.js presiona por costumbre despues de exportar, de
// cuando Escape todavia no hacia nada) terminaba cerrando el dashboard
// ENTERO. Reproducido localmente: en el commit justo antes del PR #377
// (F04), ese Escape nunca tocaba #gd-overlay; en el commit de ahi en
// adelante, #gd-overlay pierde la clase "show" ~360ms despues de ese
// mismo Escape -- confirmado que #gd-export-menu YA no existia en el
// DOM en el momento exacto del Escape (el propio boton "Excel" ya lo
// habia cerrado con su toggle), asi que un popup NO tiene que seguir
// abierto para que este bug ocurra.
//
// Arreglo con 2 partes, igual que un <select> nativo (Escape cierra el
// desplegable abierto, nunca el dialogo que lo contiene):
//   1) Si hay un popup interno TODAVIA abierto (registrado via
//      motionRegistrarPopupInterno), Escape lo cierra a EL y nada mas.
//   2) Si un popup interno se cerro hace MUY poco (<400ms, por click,
//      clic afuera, o por el Escape del punto 1) -- el caso real de
//      arriba, donde ya no queda nada registrado para el punto 1 -- ese
//      Escape se da por "ya gastado" en vez de cascadear al overlay.
//      400ms cubre con margen la secuencia sincronica de un clic que
//      cierra el popup seguido de un Escape de costumbre, sin ser tan
//      largo como para tragarse un Escape genuino y deliberado del
//      usuario unos segundos despues.
var MOTION_POPUPS_INTERNOS = [];
var MOTION_POPUP_CERRADO_HACE = 0;
var MOTION_GRACIA_POPUP_MS = 400;
function motionRegistrarPopupInterno(id, cerrarFn) {
  motionDesregistrarPopupInterno(id, false);
  MOTION_POPUPS_INTERNOS.push({ id: id, cerrar: cerrarFn });
}
function motionDesregistrarPopupInterno(id, marcarCierre) {
  var i = -1;
  for (var k = 0; k < MOTION_POPUPS_INTERNOS.length; k++) { if (MOTION_POPUPS_INTERNOS[k].id === id) { i = k; break; } }
  if (i > -1) MOTION_POPUPS_INTERNOS.splice(i, 1);
  if (marcarCierre !== false) MOTION_POPUP_CERRADO_HACE = Date.now();
}

// ── Fase 144 (A3, hallazgo D04 de la Fase 143): foco de los dialogos ──
// Antes el foco se quedaba DETRAS del dialogo abierto (31 de 45 Tab
// recorrian la tabla de Usuarios oculta bajo el tablero) y al cerrar caia
// en <body>. Ahora, con el patron "Dialog (Modal)" de la WAI-ARIA APG
// (consultado en Context7, /w3c/wai-aria-practices):
//  - los 6 overlays llevan role="dialog" aria-modal="true" aria-labelledby
//    (index.html);
//  - al abrir: el resto de la pagina queda `inert` (sin foco ni clics) y el
//    foco entra al dialogo;
//  - Tab / Shift+Tab dan la vuelta DENTRO del dialogo de mas arriba;
//  - al cerrar: se libera el fondo y el foco vuelve al control que lo abrio.
// Solo se marca/desmarca `inert` en elementos que este codigo marco
// (data-motion-inert): nunca toca un `inert` puesto por otra parte.
var MOTION_SEL_ENFOCABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function _motionOverlayArriba() {
  for (var i = MOTION_OVERLAY_STACK.length - 1; i >= 0; i--) {
    var ov = document.getElementById(MOTION_OVERLAY_STACK[i]);
    if (ov && ov.classList.contains('show')) return ov;
  }
  return null;
}
// Las pruebas de Node (Fases 136/137) ejecutan esta logica con elementos
// simulados minimos (sin focus/hasAttribute/querySelectorAll): todo lo de
// foco/inert se salta si el DOM no lo ofrece, igual que el resto del archivo.
function _motionEnfocar(el, comoContenedor) {
  if (!el || typeof el.focus !== 'function') return;
  if (comoContenedor && typeof el.hasAttribute === 'function' && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
}
function _motionAplicarInert() {
  if (typeof document === 'undefined' || !document.body || typeof document.querySelectorAll !== 'function') return;
  Array.prototype.forEach.call(document.querySelectorAll('[data-motion-inert]'), function (el) {
    el.removeAttribute('inert');
    el.removeAttribute('data-motion-inert');
  });
  var arriba = _motionOverlayArriba();
  if (!arriba) return;
  // Desde el dialogo hasta <body>: en cada nivel, los HERMANOS quedan
  // inertes (el dialogo puede estar anidado, ej. #dashcfg-overlay vive
  // dentro de #admin-page). El aviso #toast nunca: debe seguir oyendose. Ni el de versión nueva (15/12): si salía antes
  // de abrir la ventana, «Recargar ahora» no respondía.
  var nodo = arriba;
  while (nodo && nodo !== document.body && nodo.parentElement) {
    Array.prototype.forEach.call(nodo.parentElement.children, function (h) {
      if (h === nodo || h.tagName === 'SCRIPT' || h.id === 'toast' || h.id === 'version-nueva-aviso' || h.hasAttribute('inert')) return;
      h.setAttribute('inert', '');
      h.setAttribute('data-motion-inert', '1');
    });
    nodo = nodo.parentElement;
  }
}
function _motionEnfocables(raiz) {
  return Array.prototype.filter.call(raiz.querySelectorAll(MOTION_SEL_ENFOCABLE), function (el) {
    return el.getClientRects().length > 0 && !el.closest('[inert]');
  });
}
function _motionDevolverFoco(modal) {
  var d = modal._motionDisparador;
  modal._motionDisparador = null;
  if (d && d.isConnected && typeof d.getClientRects === 'function' && d.getClientRects().length && !d.closest('[inert]')) {
    _motionEnfocar(d, false);
    return;
  }
  var arriba = _motionOverlayArriba();
  if (arriba) _motionEnfocar(arriba.firstElementChild, true);
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var arriba = _motionOverlayArriba();
    if (!arriba) return;
    var lista = _motionEnfocables(arriba);
    if (!lista.length) { e.preventDefault(); return; }
    var primero = lista[0], ultimo = lista[lista.length - 1], a = document.activeElement;
    if (!arriba.contains(a)) { e.preventDefault(); primero.focus(); return; }
    if (e.shiftKey && (a === primero || a === arriba.firstElementChild)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && a === ultimo) { e.preventDefault(); primero.focus(); }
  });
}

// ── Fase 144 (A3b): los 9 dialogos que no pasan por motionAbrirModal ──
// Clientes, Usuario/Contrasena/Eliminar, Inventario (item y movimiento),
// Gestion Humana, Gerencia (KPI) y "Cambiar mi contrasena" se abren y
// cierran con classList.add/remove('show') desde varios archivos y sin
// animacion. Mismo trato que A3 (pila, fondo inerte, foco adentro, Tab que
// da la vuelta, Escape, foco de vuelta al cerrar), SIN agregarles animacion:
// un MutationObserver sobre su clase `show` cubre todos los caminos de
// apertura/cierre (boton, clic en el fondo, guardar) sin tocar cada open/close.
var MOTION_DIALOGOS_SIMPLES = {
  'clients-modal-overlay': function () { if (typeof closeClientsModal === 'function') closeClientsModal(); },
  // Fase 354: elegir la sede (Hospital La Maria).
  'sede-modal-overlay': function () { if (typeof closeSelectorSede === 'function') closeSelectorSede(); },
  'modal-user': function () { if (typeof closeUserModal === 'function') closeUserModal(); },
  'modal-pass': function () { if (typeof closeModal === 'function') closeModal('modal-pass'); },
  'modal-delete': function () { if (typeof closeModal === 'function') closeModal('modal-delete'); },
  'inv-item-modal': function () { if (typeof closeInvItemModal === 'function') closeInvItemModal(); },
  'inv-mov-modal': function () { if (typeof closeInvMovModal === 'function') closeInvMovModal(); },
  'ger-kpi-modal': function () { if (typeof closeGerKpiModal === 'function') closeGerKpiModal(); },
  // Fase 151: en modo obligatorio (primer ingreso) Escape no lo cierra.
  'modal-change-own-password': function () { if (typeof cerrarCambiarPasswordModal === 'function') cerrarCambiarPasswordModal(); },
  // Fase 147 (Parte B): textos de la encuesta de Mobilize.
  'modal-encuesta-preguntas': function () { if (typeof _encuestaCerrarPreguntas === 'function') _encuestaCerrarPreguntas(); },
  // Fase 331 (PR 4): "Monitoreo" de una pregunta de la Encuesta.
  'modal-encuesta-monitoreo': function () { if (typeof encMonCerrar === 'function') encMonCerrar(); },
  // Fase 152 (B9): "Ver datos" de una grafica.
  'modal-ver-datos': function () { if (typeof cerrarVerDatos === 'function') cerrarVerDatos(); },
  // Fase 186: "Clasificación de asesores" de Tipificacion.
  'modal-clasif-asesores': function () { if (typeof tipifCerrarClasificacion === 'function') tipifCerrarClasificacion(); },
  // Fase 210: Clasificación de usuarios / de líneas de Agendamiento.
  'modal-agendas-clasif': function () { if (typeof agendasCerrarClasificacion === 'function') agendasCerrarClasificacion(); },
  // Fase W2: «Probar conexión» con Wolkvox (se abre encima del tablero de la réplica).
  'modal-wolkvox': function () { if (typeof wvPruebaCerrar === 'function') wvPruebaCerrar(); },
  // Fase 355: «Exportar PDF» del mes (Hospital La María).
  'modal-reporte-pdf': function () { if (typeof reportePdfCerrar === 'function') reportePdfCerrar(); },
  // Fase 356: «Sugerencias / Tickets».
  'modal-tickets': function () { if (typeof ticketsCerrar === 'function') ticketsCerrar(); },
  // 31/12/2026: «Mis actas por firmar».
  'modal-firmas': function () { if (typeof firmasCerrar === 'function') firmasCerrar(); },
  // Fase 358: «Malla de turnos».
  'modal-malla': function () { if (typeof mallaCerrar === 'function') mallaCerrar(); },
  // 15/12: «Mi malla» se abre desde dentro de Calidad, que deja inerte el resto de la página. Sin estar aquí salía
  // encima pero inerte: no bajaba, la X no respondía y Escape no la cerraba.
  'modal-malla-mia': function () { if (typeof closeModal === 'function') closeModal('modal-malla-mia'); },
};
// overlay = el elemento con .show (role="dialog"); su primer hijo (.modal /
// .clients-modal) es el contenedor que recibe el foco, como en A3.
function motionAbrirDialogo(overlay) {
  var caja = overlay && overlay.firstElementChild;
  if (!caja) return;
  var activo = document.activeElement;
  if (activo && activo !== document.body && !overlay.contains(activo)) caja._motionDisparador = activo;
  var i = MOTION_OVERLAY_STACK.indexOf(overlay.id);
  if (i > -1) MOTION_OVERLAY_STACK.splice(i, 1);
  MOTION_OVERLAY_STACK.push(overlay.id);
  _motionAplicarInert();
  _motionEnfocar(caja, true);
}
function motionCerrarDialogo(overlay) {
  var i = MOTION_OVERLAY_STACK.indexOf(overlay.id);
  if (i > -1) MOTION_OVERLAY_STACK.splice(i, 1);
  _motionAplicarInert();
  if (overlay.firstElementChild) _motionDevolverFoco(overlay.firstElementChild);
}
Object.keys(MOTION_DIALOGOS_SIMPLES).forEach(function (id) { MOTION_MODALES_ESC[id] = MOTION_DIALOGOS_SIMPLES[id]; });
if (typeof document !== 'undefined' && typeof document.getElementById === 'function' && typeof MutationObserver === 'function') {
  Object.keys(MOTION_DIALOGOS_SIMPLES).forEach(function (id) {
    var ov = document.getElementById(id);
    if (!ov) return;
    var abierto = ov.classList.contains('show');
    new MutationObserver(function () {
      var ahora = ov.classList.contains('show');
      if (ahora === abierto) return;
      abierto = ahora;
      if (ahora) motionAbrirDialogo(ov); else motionCerrarDialogo(ov);
    }).observe(ov, { attributes: true, attributeFilter: ['class'] });
  });
}

// typeof document !== 'undefined': mismo patron dual navegador/Node que
// el resto del archivo -- Node (server/tests/fase136-pr4-base-
// movimiento.test.js hace require() directo de este archivo) no tiene
// `document` global, y un addEventListener de nivel de modulo (no
// dentro de una funcion) se ejecutaria apenas se cargue el archivo.
// Fase 364 (pedido de Edwin 18/11, B3): las ventanas de MÓDULO (Calidad, Malla, Inventario...) van
// en pantalla completa y solo se cierran con su botón «Cerrar»: ni Escape ni un clic afuera las
// cierran. Los diálogos chicos encima de ellas (confirmaciones, formularios) siguen igual. Al salir
// de sesión y con «Ver como» se siguen cerrando todas (cerrar-ventanas.js).
var VENTANAS_MODULO = ['calidad-overlay', 'gd-overlay', 'stv-overlay', 'gerencia-overlay', 'inventario-overlay',
  'modal-malla', 'modal-tickets', 'modal-firmas', 'cargas-overlay', 'centro-overlay', 'dashcfg-overlay', 'supervisar-lider-overlay', 'is-overlay', 'th-overlay']; // + GH1, + P1
function esVentanaModulo(id) { return VENTANAS_MODULO.indexOf(id) !== -1; }
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  // En captura: el clic directo sobre el fondo de una ventana de módulo no llega a sus propios
  // «cerrar al hacer clic afuera».
  document.addEventListener('click', function (e) {
    if (e.target && esVentanaModulo(e.target.id)) e.stopPropagation();
  }, true);
}
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (MOTION_POPUPS_INTERNOS.length) {
      var popup = MOTION_POPUPS_INTERNOS[MOTION_POPUPS_INTERNOS.length - 1];
      popup.cerrar();
      return; // consumido por el popup -- nunca cierra el overlay en el mismo Escape
    }
    if (Date.now() - MOTION_POPUP_CERRADO_HACE < MOTION_GRACIA_POPUP_MS) return;
    // De atras hacia adelante: el ultimo de la pila es el de mas arriba.
    // Si por lo que sea quedo un id en la pila cuyo overlay YA no tiene
    // .show (ej. se cerro por otro camino sin pasar por motionCerrarModal),
    // se descarta y se sigue probando el siguiente -- nunca se queda
    // atascado en una entrada vieja.
    while (MOTION_OVERLAY_STACK.length) {
      var overlayId = MOTION_OVERLAY_STACK[MOTION_OVERLAY_STACK.length - 1];
      var ov = document.getElementById(overlayId);
      if (ov && ov.classList.contains('show')) {
        if (esVentanaModulo(overlayId)) return; // Fase 364: solo con su botón «Cerrar»
        var cerrar = MOTION_MODALES_ESC[overlayId];
        if (cerrar) cerrar();
        return;
      }
      MOTION_OVERLAY_STACK.pop();
    }
  });
}

// Doble modo: global en el navegador (los modulos se cargan por
// <script>), y require() en Node para pruebas de regresion.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    motionExit: motionExit, motionEnter: motionEnter, motionAbrirModal: motionAbrirModal, motionCerrarModal: motionCerrarModal,
    motionAbrirDialogo: motionAbrirDialogo, motionCerrarDialogo: motionCerrarDialogo, MOTION_DIALOGOS_SIMPLES: MOTION_DIALOGOS_SIMPLES,
    VENTANAS_MODULO: VENTANAS_MODULO, esVentanaModulo: esVentanaModulo, // Fase 364
    _modalesEsc: function () { return MOTION_MODALES_ESC; },
    motionRegistrarPopupInterno: motionRegistrarPopupInterno, motionDesregistrarPopupInterno: motionDesregistrarPopupInterno,
    _popupsInternos: function () { return MOTION_POPUPS_INTERNOS; },
    _popupCerradoHace: function () { return MOTION_POPUP_CERRADO_HACE; },
  };
}
