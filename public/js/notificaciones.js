// notificaciones.js — 29/12/2026 (pedido del usuario): la campana de la barra de arriba y el sonido de las notificaciones.
// Las reglas de cuándo suena están en notificaciones-logic.js.
//
// No pregunta nada al servidor: usa las consultas que ya existían (tickets.js, cada 5 minutos; mis-resultados.js, cada 3
// minutos con la pestaña a la vista). El tono es un archivo propio (audio/aviso.wav, 19 KB; scripts/sonido/generar-aviso.js)
// que se baja la primera vez que suena, del mismo sitio: la CSP no cambia (default-src 'self').
//
// La campana solo sale a quien le llega alguna notificación. Muestra cantidades, nunca datos de pacientes ni de clientes.
// El sonido se activa o se silencia por usuario y se recuerda en ese navegador, como el tema claro u oscuro. Mientras un
// administrador «ve como» otra persona no hay campana ni sonido: esas notificaciones son de ella.
//
// Para otra fuente (el chat interno, cuando exista) no hay que tocar este archivo:
//   notifRegistrar('chat', { texto: function (n) { return n + ' mensajes nuevos'; }, abrir: chatAbrir });
//   notifRecibir('chat', { n: sinLeer, ultimo: idDelMensajeMasNuevoSinLeer });   // en cada consulta que ya haga el chat
//   notifPropia('chat', idDelMensaje);                                           // lo que escribe uno mismo no le suena
// `ultimo` tiene que ser un número que crece (el id de la fila) y `texto` no puede llevar nombres ni contenido.
'use strict';

var NOTIF_AUDIO = 'audio/aviso.wav';
var NOTIF_TOPE_MS = 4000; // si el navegador no contesta en este tiempo, cuenta como que no sonó
var NOTIF_FUENTES = {
  tickets: { texto: notifTextoTickets, abrir: function () { ticketsAbrir(); } },
  monitoreos: { texto: notifTextoMonitoreos, abrir: function () { asesorVerAlertaNuevos(); } },
};
var _notif = { fuentes: {}, audio: null };

function notifRegistrar(clave, fuente) { NOTIF_FUENTES[clave] = fuente; }

function _notifConSesion() {
  return typeof authToken !== 'undefined' && !!authToken && !(typeof verComoActivo === 'function' && verComoActivo());
}
function _notifUsuario() { return (typeof currentUser !== 'undefined' && currentUser) ? 'u' + currentUser.id : 'admin'; }
function _notifLeer(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }
function _notifGuardar(clave, valor) {
  try { if (valor === null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch (e) { /* navegador sin memoria: suena igual */ }
}
function _notifClaveMemoria() { return 'inco_notif_memoria_' + _notifUsuario(); }
function _notifClaveSonido() { return 'inco_notif_sonido_' + _notifUsuario(); }

// De entrada va activado: solo está en silencio quien lo silenció.
function notifSonidoActivo() { return _notifLeer(_notifClaveSonido()) !== '0'; }
function notifCambiarSonido() {
  _notifGuardar(_notifClaveSonido(), notifSonidoActivo() ? '0' : '1');
  notifPintar();
}

// ── Lo que llega de cada consulta ──
// datos = { n: cuántas hay sin ver, ultimo: el número de la más nueva }. Devuelve una promesa: true si sonó aquí.
function notifRecibir(clave, datos) {
  if (!NOTIF_FUENTES[clave] || !_notifConSesion()) return Promise.resolve(false);
  var f = _notif.fuentes[clave] || (_notif.fuentes[clave] = { n: 0, conocido: null });
  var d = datos || {}, primera = f.conocido === null, e = notifEvaluar(f.conocido, d.ultimo);
  f.n = Math.max(0, Math.floor(Number(d.n) || 0));
  f.sale = f.sale || f.n > 0 || !d.callada; // 31/12/2026: `callada` = sin campana hasta que haya algo; lo primero que llegue sí suena
  f.conocido = e.conocido;
  notifPintar();
  if (primera) {
    var baja = notifMemoriaAlEntrar(notifLeerMemoria(_notifLeer(_notifClaveMemoria())), clave, f.conocido);
    if (baja) _notifGuardar(_notifClaveMemoria(), JSON.stringify(baja));
  }
  return e.nueva ? _notifSonar(clave, f.conocido) : Promise.resolve(false);
}

// Lo que hizo la misma persona (por ejemplo, crear un ticket) no le suena en ninguna de sus pestañas.
function notifPropia(clave, id) {
  var f = _notif.fuentes[clave], u = notifNumero(id);
  if (!f || f.conocido === null || u === null) return;
  f.conocido = Math.max(f.conocido, u);
  var m = notifLeerMemoria(_notifLeer(_notifClaveMemoria()));
  m.ya[clave] = Math.max(m.ya[clave] || 0, u);
  _notifGuardar(_notifClaveMemoria(), JSON.stringify(m));
}

// Al cerrar sesión o al cambiar de usuario: la siguiente persona arranca de cero.
function notifAlSalir() {
  _notif.fuentes = {};
  notifCerrarPanel();
  notifPintar();
}

// ── Sonido ──
// Una pestaña a la vez (Web Locks, con la app en https o en localhost). Sin esa función del navegador, la memoria compartida
// alcanza: cada pestaña consulta en su propio momento.
function _notifConCandado(hacer) {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request('inco-notificaciones', hacer).catch(function () { return false; });
  }
  return Promise.resolve().then(hacer).catch(function () { return false; });
}
function _notifSonar(clave, ultimo) {
  return _notifConCandado(function () {
    var donde = _notifClaveMemoria(), antes = _notifLeer(donde);
    var d = notifDecidir(notifLeerMemoria(antes), clave, ultimo, Date.now(), notifSonidoActivo());
    if (d.memoria) _notifGuardar(donde, JSON.stringify(d.memoria));
    if (!d.suena) return false;
    return notifTocar().then(function (sono) {
      if (!sono) _notifGuardar(donde, antes); // aquí no se pudo: otra pestaña todavía puede
      return sono;
    });
  });
}

// Toca el tono. Nunca lanza un error: si el navegador no deja (todavía no hubo un clic en la página) o el archivo no llega,
// devuelve false y la siguiente notificación lo vuelve a intentar.
function notifTocar() {
  var a, p;
  try {
    a = _notif.audio || (_notif.audio = new Audio(NOTIF_AUDIO));
    a.currentTime = 0;
    p = a.play();
  } catch (e) { _notif.audio = null; return Promise.resolve(false); }
  if (!p || typeof p.then !== 'function') return Promise.resolve(true);
  var tope = new Promise(function (listo) { setTimeout(function () { listo(false); }, NOTIF_TOPE_MS); });
  return Promise.race([p.then(function () { return true; }), tope]).catch(function () { return false; }).then(function (sono) {
    if (!sono) {
      try { a.pause(); } catch (e) { /* nada que parar */ }
      _notif.audio = null;
      if (typeof document !== 'undefined') document.addEventListener('click', _notifAlistarAudio, { once: true });
    }
    return sono;
  });
}

// Después de un bloqueo, el siguiente clic en la página deja listo el archivo. En Chrome basta con el clic; Safari pide además
// que el archivo se cargue dentro de él.
function _notifAlistarAudio() {
  if (_notif.audio) return;
  try { _notif.audio = new Audio(NOTIF_AUDIO); _notif.audio.load(); } catch (e) { _notif.audio = null; }
}

function notifProbarSonido(panel) {
  var estado = panel && panel.querySelector('.notif-estado');
  return notifTocar().then(function (sono) {
    if (estado) {
      estado.textContent = !sono ? 'El navegador no dejó sonar. Revisa que esta pestaña no esté silenciada y prueba otra vez.'
        : '¿Lo oíste? Si no, sube el volumen del equipo.' + (notifSonidoActivo() ? '' : ' Las notificaciones siguen en silencio.');
    }
    return sono;
  });
}

// ── Campana ──
function _notifNodo(etiqueta, clase, texto) {
  var n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  if (etiqueta === 'button') n.type = 'button';
  return n;
}

// Una campana en la barra de cada página, al lado del botón del tema.
function notifMontar() {
  Array.prototype.forEach.call(document.querySelectorAll('.navbar .navbar-right'), function (barra, i) {
    if (barra.querySelector('.notif')) return;
    var caja = _notifNodo('div', 'notif hidden');
    var boton = _notifNodo('button', 'notif-btn');
    boton.innerHTML = iconoSvg('bell');
    boton.title = 'Notificaciones';
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', 'notif-panel-' + i);
    boton.appendChild(_notifNodo('span', 'notif-num hidden')).setAttribute('aria-hidden', 'true');
    var panel = _notifNodo('div', 'notif-panel');
    panel.id = 'notif-panel-' + i;
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Notificaciones');
    panel.appendChild(_notifNodo('p', 'notif-titulo', 'Notificaciones'));
    panel.appendChild(_notifNodo('div', 'notif-lista'));
    var sonido = panel.appendChild(_notifNodo('div', 'notif-sonido'));
    sonido.appendChild(_notifNodo('span', 'notif-sonido-texto'));
    sonido.appendChild(_notifNodo('button', 'btn-sm btn-edit notif-cambiar')).addEventListener('click', notifCambiarSonido);
    sonido.appendChild(_notifNodo('button', 'btn-sm btn-edit notif-probar', 'Probar sonido')).addEventListener('click', function () { notifProbarSonido(panel); });
    panel.appendChild(_notifNodo('p', 'notif-estado')).setAttribute('role', 'status');
    boton.addEventListener('click', function () { notifAlternarPanel(boton, panel); });
    caja.appendChild(boton);
    caja.appendChild(panel);
    barra.insertBefore(caja, barra.querySelector('.navbar-profile-toggle'));
  });
  notifPintar();
}

function notifPintar() {
  if (typeof document === 'undefined') return;
  var claves = Object.keys(_notif.fuentes), activo = notifSonidoActivo();
  var total = claves.reduce(function (t, k) { return t + _notif.fuentes[k].n; }, 0);
  Array.prototype.forEach.call(document.querySelectorAll('.notif'), function (caja) {
    caja.classList.toggle('hidden', !claves.some(function (k) { return _notif.fuentes[k].sale; }));
    caja.querySelector('.notif-btn').setAttribute('aria-label', notifEtiqueta(total));
    var num = caja.querySelector('.notif-num');
    num.textContent = total ? notifCantidad(total) : '';
    num.classList.toggle('hidden', !total);
    _notifPintarLista(caja.querySelector('.notif-lista'), claves);
    var texto = caja.querySelector('.notif-sonido-texto');
    texto.innerHTML = iconoSvg(activo ? 'volume-2' : 'volume-x');
    texto.appendChild(document.createTextNode(activo ? ' Sonido activado' : ' Sonido en silencio'));
    caja.querySelector('.notif-cambiar').textContent = activo ? 'Silenciar' : 'Activar';
  });
}
function _notifPintarLista(lista, claves) {
  var conNuevas = claves.filter(function (k) { return _notif.fuentes[k].n > 0; });
  var firma = conNuevas.map(function (k) { return k + _notif.fuentes[k].n; }).join() || '-';
  if (lista.dataset.firma === firma) return; // sin cambios: no se le quita el foco a quien esté en la lista
  lista.dataset.firma = firma;
  lista.textContent = '';
  if (!conNuevas.length) { lista.appendChild(_notifNodo('p', 'notif-vacia', 'No tienes notificaciones nuevas.')); return; }
  conNuevas.forEach(function (k) {
    var b = lista.appendChild(_notifNodo('button', 'notif-item'));
    b.appendChild(_notifNodo('span', '', NOTIF_FUENTES[k].texto(_notif.fuentes[k].n)));
    b.appendChild(_notifNodo('span', 'notif-ver', 'Ver'));
    b.addEventListener('click', function () { notifCerrarPanel(); NOTIF_FUENTES[k].abrir(); });
  });
}

function notifAlternarPanel(boton, panel) {
  var abrir = panel.hidden;
  notifCerrarPanel();
  if (!abrir) return;
  if (typeof closeNavbarProfile === 'function') closeNavbarProfile();
  if (typeof closeSidebar === 'function') closeSidebar();
  panel.querySelector('.notif-estado').textContent = '';
  panel.hidden = false;
  _notifUbicar(panel);
  boton.setAttribute('aria-expanded', 'true');
}
// 31/12/2026: con el celular acostado o la ventana angosta, la barra va llena y la campana queda hacia la izquierda: el panel se corre lo justo para no salirse.
function _notifUbicar(panel) {
  panel.style.setProperty('--notif-corre', Math.min(0, panel.parentNode.getBoundingClientRect().right - panel.offsetWidth - 12) + 'px');
}
// Cierra el panel abierto. Con devolverFoco (Escape), el foco vuelve a la campana.
function notifCerrarPanel(devolverFoco) {
  if (typeof document === 'undefined') return;
  Array.prototype.forEach.call(document.querySelectorAll('.notif-panel'), function (panel) {
    if (panel.hidden) return;
    panel.hidden = true;
    var boton = panel.parentNode.querySelector('.notif-btn');
    boton.setAttribute('aria-expanded', 'false');
    if (devolverFoco === true) boton.focus();
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.querySelectorAll) {
  notifMontar();
  document.addEventListener('click', function (e) { if (!(e.target.closest && e.target.closest('.notif'))) notifCerrarPanel(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') notifCerrarPanel(true); });
  window.addEventListener('resize', function () { Array.prototype.forEach.call(document.querySelectorAll('.notif-panel'), function (p) { if (!p.hidden) _notifUbicar(p); }); });
  // Silenciar en una pestaña vale para las demás del mismo usuario.
  window.addEventListener('storage', function (e) { if (e.key === _notifClaveSonido()) notifPintar(); });
}
