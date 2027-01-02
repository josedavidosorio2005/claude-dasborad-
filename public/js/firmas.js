// firmas.js — 31/12/2026 (docs/pendientes.md, punto 68): «Mis actas por firmar». La persona lee el documento completo, dice que lo leyó y firma con el
// dedo, un lápiz o el mouse; o dice que no está de acuerdo, y por qué. No sabe de actas ni del Inventario: pinta lo que manda el servidor
// (server/firmas.js), para usarla después en otro módulo. Las reglas son del servidor; cuándo sirve una firma dibujada, en firmas-logic.js.
//   - Se llega por la campana, por el menú o con el código QR del acta (?firma=…): el código solo dice cuál abrir, y siempre pide iniciar sesión.
//   - Lo dibujado vive en esta página y nada más: no se guarda en el navegador. Si se corta el internet sigue en la pantalla, y al tocar «Firmar» otra vez
//     va con el mismo `intento`: el servidor no firma dos veces.
//   - Con «Ver como» se lee, pero no se firma: el servidor tampoco deja.
// Una consulta pequeña cada 3 minutos dice si llegó algo. Un cliente no pregunta nada.
'use strict';

var FIRMAS_CADA_MS = 3 * 60 * 1000;
var FIRMAS_ESPERA_MS = 45 * 1000;       // sin respuesta en este tiempo cuenta como internet cortado
var FIRMAS_TINTA = 'rgb(15,30,70)';     // la misma del PDF (inventario-acta.js)
var _firEnlace = '';                    // el pedido del código QR, hasta que la persona inicie sesión
var _fir = _firNuevo();
function _firNuevo() { return { timer: null, porFirmar: 0, hay: false, abre: '', doc: null, trazos: [], puntero: null, lapiz: false, enviando: false, intento: '' }; }

function _firEl(id) { return document.getElementById('fir-' + id); }
function _firVer(id, si) { _firEl(id).classList.toggle('hidden', !si); }
function _firNodo(etiqueta, clase, texto) {
  var n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (texto) n.textContent = texto;
  if (etiqueta === 'button') n.type = 'button';
  return n;
}
function _firError(texto, donde) { var e = _firEl(donde || 'error'); e.textContent = texto || ''; e.classList.toggle('hidden', !texto); }
function _firAjeno() { return typeof verComoActivo === 'function' && verComoActivo(); }

// ── Al entrar y al salir (session.js, ver-como.js) ──
function firmasAlEntrar() {
  firmasAlSalir();
  var abrir = _firEnlace;
  _firEnlace = '';
  if (typeof currentUser !== 'undefined' && currentUser && currentUser.rol === 'CLIENTES_DASH') return; // el servidor le contesta 403
  if (typeof notifRegistrar === 'function') {
    notifRegistrar('firmas', { texto: firmasTexto, abrir: function () { firmasAbrir(); } });
    notifRegistrar('firmas_no', { texto: firmasTextoNo, abrir: function () { inventarioSistemasAbrir('actas'); } }); // hoy solo firma el Inventario
  }
  _firConsultar();
  if (abrir) firmasAbrir(abrir);
}
function firmasAlSalir() {
  clearTimeout(_fir.timer);
  _fir = _firNuevo();
  firmasPintarMenu();
  _firSinDoc();
  ['lista', 'firmadas', 'error'].forEach(function (id) { _firEl(id).textContent = ''; });
  var m = document.getElementById('modal-firmas');
  if (m.classList.contains('show')) closeModal('modal-firmas');
}

// ── Avisos ──
async function _firConsultar() {
  var yo = _fir;
  clearTimeout(yo.timer);
  try { _firAvisos(await apiRequest('GET', '/firmas/avisos')); } catch (e) { /* a la próxima */ }
  if (yo === _fir) { clearTimeout(yo.timer); yo.timer = setTimeout(_firConsultar, FIRMAS_CADA_MS); }
}
function _firAvisos(r) {
  if (typeof notifRecibir === 'function') {
    notifRecibir('firmas', { n: r.mias.n, ultimo: r.mias.ultimo, callada: true });
    if (r.sinAcuerdo) notifRecibir('firmas_no', { n: r.sinAcuerdo.n, ultimo: r.sinAcuerdo.ultimo, callada: true });
  }
  _fir.porFirmar = r.mias.n; _fir.hay = r.mias.n > 0 || r.firmadas > 0;
  firmasPintarMenu();
}
// Lo que contesta el servidor después de firmar o de abrir la lista también pone al día la campana.
function _firAlDia(r) { _firAvisos({ mias: firmasResumen(r.firmas), firmadas: r.firmadas.length }); }

// «Mis actas por firmar», en el menú de cada página y en las tarjetas del inicio (dashboards-core.js). Sale cuando hay alguna, por firmar o ya firmada.
function firmasPintarMenu() {
  var n = _fir.porFirmar;
  document.querySelectorAll('.fir-menu').forEach(function (x) { x.classList.toggle('hidden', !_fir.hay); });
  document.querySelectorAll('[data-fir-badge]').forEach(function (b) { b.textContent = n ? String(n) : ''; b.classList.toggle('hidden', !n); });
  document.querySelectorAll('[data-fir-sr]').forEach(function (x) { x.textContent = n ? ': ' + firmasTexto(n) : ''; });
}

// ── La ventana ──
function firmasAbrir(id) {
  if (typeof closeNavbarProfile === 'function') closeNavbarProfile();
  if (typeof closeSidebar === 'function') closeSidebar();
  _firSinDoc();
  _firVista('lista');
  _firEl('lista').textContent = 'Cargando…';
  _firVer('firmadas-caja', false);
  openModal('modal-firmas');
  return id ? _firAbrirDoc(id) : _firCargar();
}
function firmasCerrar() { closeModal('modal-firmas'); _firSinDoc(); }
function firmasVolver() { _firSinDoc(); _firVista('lista'); return _firCargar(); }
function _firVista(v) {
  ['lista', 'doc', 'no'].forEach(function (x) { _firVer('v-' + x, x === v); });
  _firError('');
  document.querySelector('#modal-firmas > .modal').scrollTop = 0;
}

// ── La lista ──
async function _firCargar(aviso) {
  try { _firPintarLista(await apiRequest('GET', '/firmas')); _firError(aviso); }
  catch (e) { _firEl('lista').textContent = ''; _firError(e.message || 'No se pudo cargar la lista'); }
}
function _firPintarLista(r) {
  var c = _firEl('lista'), f = _firEl('firmadas');
  c.textContent = ''; f.textContent = '';
  if (!r.firmas.length) c.appendChild(_firNodo('p', 'fir-vacio', 'No tienes actas por firmar.'));
  r.firmas.forEach(function (p) {
    var b = c.appendChild(_firNodo('button', 'fir-item')), t = b.appendChild(_firNodo('span', 'fir-item-txt'));
    t.appendChild(_firNodo('b', '', p.titulo));
    t.appendChild(_firNodo('span', 'fir-meta', _firPidio(p)));
    b.appendChild(_firNodo('span', 'fir-ver', 'Leer y firmar'));
    b.addEventListener('click', function () { _firAbrirDoc(p.id); });
  });
  _firVer('firmadas-caja', r.firmadas.length > 0);
  r.firmadas.forEach(function (p) {
    var li = f.appendChild(_firNodo('li', 'fir-item')), t = li.appendChild(_firNodo('span', 'fir-item-txt')), b;
    t.appendChild(_firNodo('b', '', p.titulo));
    t.appendChild(_firNodo('span', 'fir-meta', 'La firmaste el ' + ticketsFecha(p.cerradoAt)));
    b = li.appendChild(_firNodo('button', 'btn-cancel', 'Descargar'));
    b.setAttribute('aria-label', 'Descargar: ' + p.titulo);
    b.addEventListener('click', function () { _firBajar(p.id, b); });
  });
  _firAlDia(r);
}
function _firPidio(p) { return 'La pidió ' + String(p.pedidoPor || '').replace(/ \(@[^)]*\)$/, '') + ' el ' + ticketsFecha(p.pedidoAt); }

// ── Un documento ──
async function _firAbrirDoc(id) {
  var p, yo = _fir;
  _firError('');
  yo.abre = id; // con internet lento, si mientras llega se fue a otra parte, no se abre encima
  try { p = await apiRequest('GET', '/firmas/' + encodeURIComponent(id)); if (yo !== _fir || yo.abre !== id) return; }
  catch (e) {
    if (yo !== _fir || yo.abre !== id) return;
    // Con el código de otra persona, o uno viejo: se dice, y queda en lo suyo.
    return _firCargar(e.status === 404 ? 'Esa acta no es tuya o ya no está. Revisa que hayas entrado con tu usuario.' : e.message || 'No se pudo abrir el acta');
  }
  _firPintarDoc(p);
}
function _firSinDoc() {
  _fir.doc = null; _fir.abre = ''; _fir.intento = '';
  firmasBorrar();
  ['titulo', 'meta', 'estado', 'doc', 'casilla'].forEach(function (id) { _firEl(id).textContent = ''; });
  _firEl('leido').checked = false;
  _firEl('motivo').value = '';
  _firError('', 'form-error'); _firError('', 'no-error');
}
function _firPintarDoc(p) {
  _firSinDoc();
  _fir.doc = p; _fir.intento = _firIntento();
  _firEl('titulo').textContent = p.titulo;
  _firEl('meta').textContent = _firPidio(p);
  var puede = p.estado === 'pendiente', d = p.documento;
  _firEl('estado').className = 'fir-estado fir-estado-' + p.estado;
  _firEl('estado').textContent = p.estado === 'firmada' ? 'La firmaste el ' + ticketsFecha(p.cerradoAt) + ', y quedó guardada en SinCo.'
    : p.estado === 'desacuerdo' ? 'Dijiste que no estás de acuerdo: ' + p.motivo : p.estado === 'anulada' ? p.motivo
      : puede && _firAjeno() ? 'Estás viendo como otra persona: solo ella puede firmar.' : '';
  _firVer('estado', _firEl('estado').textContent !== '');
  _firVer('copia', p.estado === 'firmada');
  if (d) _firPintarContenido(d);
  _firEl('casilla').textContent = d ? d.casilla : '';
  _firVer('form', puede && !_firAjeno());
  _firVista('doc');
  _firAjustar();
  _firEl('titulo').focus({ preventScroll: true });
}
function _firPintarContenido(d) {
  var c = _firEl('doc'), dl = c.appendChild(_firNodo('dl', 'fir-datos'));
  d.datos.forEach(function (x) { var g = dl.appendChild(_firNodo('div')); g.appendChild(_firNodo('dt', '', x[0])); g.appendChild(_firNodo('dd', '', x[1])); });
  d.secciones.forEach(function (s) {
    c.appendChild(_firNodo('h5', 'fir-sub', s.titulo));
    if (s.nota) c.appendChild(_firNodo('p', 'fir-nota', s.nota));
    var ul = c.appendChild(_firNodo('ul', 'fir-filas'));
    s.filas.forEach(function (f) { var li = ul.appendChild(_firNodo('li')); li.appendChild(_firNodo('b', '', f.titulo)); if (f.detalle) li.appendChild(_firNodo('span', '', f.detalle)); });
  });
  c.appendChild(_firNodo('h5', 'fir-sub', 'Observaciones'));
  c.appendChild(_firNodo('p', 'fir-obs', d.observaciones));
  c.appendChild(_firNodo('p', 'fir-texto', d.texto));
}

// ── El espacio para firmar ── Un trazo a la vez: [x, y, x, y, …], en píxeles de la pantalla. Lo que se sale del espacio queda en el borde, como se ve.
function _firPunto(e) {
  var c = _firEl('lienzo'), r = c.getBoundingClientRect(), v = function (a, tope) { return Math.round(Math.max(0, Math.min(tope, a)) * 10) / 10; };
  return [v(e.clientX - r.left, r.width), v(e.clientY - r.top, r.height)];
}
function _firAbajo(e) {
  if (_fir.enviando || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  if (e.pointerType === 'pen' && !_fir.lapiz) { // con lápiz, la mano apoyada en la pantalla no dibuja
    _fir.lapiz = true;
    if (_fir.puntero !== null) { _fir.trazos.pop(); _fir.puntero = null; _firPintar(); }
  }
  if (_fir.puntero !== null || (_fir.lapiz && e.pointerType === 'touch')) return;
  _fir.puntero = e.pointerId;
  try { _firEl('lienzo').setPointerCapture(e.pointerId); } catch (x) { /* sin eso, dibuja igual mientras no se salga */ }
  _fir.trazos.push(_firPunto(e));
  _firTramo(_fir.trazos[_fir.trazos.length - 1], 0);
  _firError('', 'form-error');
  _firDecir();
}
function _firMueve(e) {
  if (e.pointerId !== _fir.puntero) return;
  var t = _fir.trazos[_fir.trazos.length - 1], desde = t.length, L = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  (L.length ? L : [e]).forEach(function (x) {
    var p = _firPunto(x), n = t.length;
    if (Math.hypot(p[0] - t[n - 2], p[1] - t[n - 1]) >= 1) t.push(p[0], p[1]);
  });
  if (t.length > desde) _firTramo(t, desde - 2);
}
function _firArriba(e) { if (e.pointerId === _fir.puntero) _fir.puntero = null; }
function _firDecir() { _firEl('lienzo').setAttribute('aria-label', _fir.trazos.length ? 'Espacio para firmar. Ya tiene una firma.' : 'Espacio para firmar. Está en blanco.'); }

function _firPincel() {
  var c = _firEl('lienzo'), x = c.getContext('2d'), k = c.width / (c.clientWidth || 1);
  x.setTransform(k, 0, 0, k, 0, 0);
  x.strokeStyle = x.fillStyle = FIRMAS_TINTA;
  x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round';
  return x;
}
function _firTramo(t, desde) {
  var x = _firPincel(), i;
  x.beginPath();
  if (t.length === 2) { x.arc(t[0], t[1], 1.6, 0, 2 * Math.PI); x.fill(); return; }
  x.moveTo(t[desde], t[desde + 1]);
  for (i = desde + 2; i < t.length; i += 2) x.lineTo(t[i], t[i + 1]);
  x.stroke();
}
function _firPintar() {
  var c = _firEl('lienzo');
  _firPincel().clearRect(0, 0, c.clientWidth, c.clientHeight);
  _fir.trazos.forEach(function (t) { _firTramo(t, 0); });
}
// Al abrir, al girar el celular o al cambiar el ancho de la ventana.
function _firAjustar() {
  var c = _firEl('lienzo'), w = c.clientWidth, h = c.clientHeight, k = Math.max(1, Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  if (!w || !h || (c.width === Math.round(w * k) && c.height === Math.round(h * k))) return;
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  if (_fir.puntero === null) _fir.trazos = firmaEncajar(_fir.trazos, w, h);
  _firPintar();
}
function firmasBorrar() {
  if (_fir.enviando) return;
  _fir.trazos = []; _fir.puntero = null; _fir.lapiz = false;
  _firPintar();
  _firDecir();
  _firError('', 'form-error');
}

// ── Firmar ──
// Un número al azar por cada vez que se abre el documento: con el mismo, tocar «Firmar» dos veces o reintentar es la misma firma.
function _firIntento() { return Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function _firOcupado(si) {
  _fir.enviando = si;
  ['firmar', 'borrar', 'desacuerdo', 'leido'].forEach(function (id) { _firEl(id).disabled = si; });
  _firEl('firmar').textContent = si ? 'Guardando tu firma…' : 'Firmar';
}
function _firFalta(texto, id) { _firError(texto, 'form-error'); _firEl(id).focus({ preventScroll: id === 'lienzo' }); }
function _firConTope(promesa) {
  var reloj, tope = new Promise(function (_, no) { reloj = setTimeout(function () { no(new Error('')); }, FIRMAS_ESPERA_MS); });
  return Promise.race([promesa, tope]).finally(function () { clearTimeout(reloj); });
}
async function _firFirmar(ev) {
  ev.preventDefault();
  var p = _fir.doc, yo = _fir;
  if (_fir.enviando || !p) return;
  _firError('', 'form-error');
  if (!_firEl('leido').checked) return _firFalta('Marca primero «' + p.documento.casilla + '».', 'leido');
  var no = firmaProblema(_fir.trazos);
  if (no) return _firFalta(no, 'lienzo');
  _firOcupado(true);
  try {
    var r = await _firConTope(apiRequest('POST', '/firmas/' + encodeURIComponent(p.id) + '/firmar', { leido: true, intento: _fir.intento, trazos: _fir.trazos }));
    if (yo !== _fir) return;
    _firOcupado(false);
    _firAlDia(r);
    showToast('Listo: quedó firmada', 'ok');
    var f = r.firmadas.find(function (x) { return x.id === p.id; });
    if (_fir.doc === p) _firPintarDoc(Object.assign({}, p, { estado: 'firmada', cerradoAt: f ? f.cerradoAt : new Date().toISOString() }));
  } catch (e) {
    if (yo !== _fir) return;
    _firOcupado(false);
    if (_fir.doc !== p) return showToast('Esa acta no quedó firmada. Ábrela y firma otra vez.', 'error');
    _firError(e.status ? e.message : 'Se cortó la conexión. Tu firma no se perdió: cuando vuelva el internet, toca «Firmar» otra vez.', 'form-error');
    if (e.status === 409) _firReleer(p);
  }
}
// El servidor no la recibió porque algo cambió: se muestra cómo está ahora. Si sigue pendiente, lo dibujado no se toca.
async function _firReleer(p) {
  try { var q = await apiRequest('GET', '/firmas/' + encodeURIComponent(p.id)); if (_fir.doc === p && q.estado !== 'pendiente') { _firPintarDoc(q); _firConsultar(); } } catch (e) { /* queda el mensaje */ }
}

// ── No estoy de acuerdo ──
function firmasNoDeAcuerdo() { if (_fir.enviando || !_fir.doc) return; _firVista('no'); _firEl('motivo').focus(); }
function firmasSeguir() { _firVista('doc'); _firAjustar(); _firEl('desacuerdo').focus(); } // vuelve al acta, con lo que ya tenía dibujado
async function _firMandarMotivo(ev) {
  ev.preventDefault();
  var p = _fir.doc, motivo = _firEl('motivo').value.trim();
  if (_fir.enviando || !p) return;
  _firError('', 'no-error');
  if (!motivo) { _firError('Escribe por qué no estás de acuerdo.', 'no-error'); _firEl('motivo').focus(); return; }
  _fir.enviando = true;
  try {
    var r = await withButtonLoading(_firEl('no-enviar'), 'Enviando…', function () { return _firConTope(apiRequest('POST', '/firmas/' + encodeURIComponent(p.id) + '/desacuerdo', { motivo: motivo })); });
    _fir.enviando = false;
    showToast('Le avisamos a Sistemas', 'ok');
    _firSinDoc(); _firVista('lista'); _firPintarLista(r);
  } catch (e) {
    _fir.enviando = false;
    _firError(e.status ? e.message : 'Se cortó la conexión. Lo que escribiste sigue aquí: intenta otra vez.', 'no-error');
    if (e.status === 409) _firReleer(p);
  }
}

// ── Su copia ──
async function _firBajar(id, boton) {
  _firError('');
  try {
    var r = await withButtonLoading(boton, 'Descargando…', function () { return apiRequest('GET', '/firmas/' + encodeURIComponent(id) + '/pdf'); });
    var bytes = Uint8Array.from(atob(r.base64), function (x) { return x.charCodeAt(0); }), url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = document.createElement('a');
    a.href = url; a.download = r.nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  } catch (e) { _firError(e.message || 'No se pudo descargar'); document.querySelector('#modal-firmas > .modal').scrollTop = 0; }
}
function firmasBajarCopia() { if (_fir.doc) _firBajar(_fir.doc.id, _firEl('copia')); }

if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.getElementById('modal-firmas')) {
  (function () {
    var c = _firEl('lienzo');
    c.addEventListener('pointerdown', _firAbajo);
    c.addEventListener('pointermove', _firMueve);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { c.addEventListener(t, _firArriba); });
    if (typeof ResizeObserver === 'function') new ResizeObserver(_firAjustar).observe(c); else window.addEventListener('resize', _firAjustar);
    _firEl('form').addEventListener('submit', _firFirmar);
    _firEl('no-form').addEventListener('submit', _firMandarMotivo);
    _firEl('leido').addEventListener('change', function () { _firError('', 'form-error'); }); // al corregirlo, el aviso se quita
    _firEl('motivo').addEventListener('input', function () { _firError('', 'no-error'); });
    // El código QR: se toma el número y se quita de la dirección (los tableros usan la suya, y no queda en el historial del navegador).
    var q = firmaDelEnlace(location.search);
    if (!q.id) return;
    _firEnlace = q.id;
    history.replaceState(history.state, '', location.pathname + q.resto + location.hash);
    document.getElementById('login-firma').classList.remove('hidden');
  })();
}
