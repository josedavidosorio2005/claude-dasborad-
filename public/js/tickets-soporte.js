// tickets-soporte.js — 30/12/2026 (pedido del usuario): la pestaña «Soporte» de la ventana de Tickets (tickets.js). La persona pide soporte y ve
// los suyos; Sistemas y el administrador ven la bandeja. Las reglas están en el servidor (server/tickets-soporte.js); los textos y el HTML
// escapado, en tickets-soporte-logic.js. Un cliente no la ve, y el servidor le contesta 403.
//
// Consultas: al entrar, ninguna nueva (viene con /tickets/campanas). Después, una pequeña cada 2 minutos solo a quien atiende, y cada 5 a quien
// tenga un pedido abierto. Los demás no preguntan nada.
'use strict';

var TKS_BANDEJA_MS = 2 * 60 * 1000;
var TKS_MIOS_MS = 5 * 60 * 1000;
var _tks = { ve: false, atiende: false, n: 0, ultimo: -1, timer: null, detalle: null, para: null, equipos: null, foto: null, buscar: null, borrar: false, mios: false, tablero: null };

function _tksEl(id) { return document.getElementById('tks-' + id); }
function _tksVer(id, si) { _tksEl(id).classList.toggle('hidden', !si); }
function _tksRadio(nombre) { var r = document.querySelector('input[name="tks-' + nombre + '"]:checked'); return r ? r.value : ''; }

// ── Avisos ──
function soportePendientes() { return _tks.n; }
function soporteAlEntrar(r) {
  _tks.ve = !!(r && r.soporte);
  _tks.atiende = !!(r && r.atiende);
  if (!_tks.ve) return;
  if (typeof notifRegistrar === 'function') {
    notifRegistrar('soporte', { texto: soporteTextoBandeja, abrir: soporteAbrir });
    notifRegistrar('soporte_mios', { texto: soporteTextoMios, abrir: soporteAbrir });
  }
  _tksAvisos(r.avisos);
}
function soporteAlSalir() {
  clearTimeout(_tks.timer);
  clearTimeout(_tks.buscar);
  _tks = { ve: false, atiende: false, n: 0, ultimo: -1, timer: null, detalle: null, para: null, equipos: null, foto: null, buscar: null, borrar: false, mios: false, tablero: null };
  if (!_tksEl('form')) return;
  _tksFormLimpio();
  ['lista', 'tablero', 't-mes'].forEach(function (id) { _tksEl(id).textContent = ''; });
  ['det-titulo', 'det-pills', 'det-meta', 'det-desc', 'det-pide', 'g-responsable', 'hilo', 'historial'].forEach(function (id) { _tksEl(id).textContent = ''; });
  _tksSinFoto();
  _tksEl('resp').value = '';
}
function _tksAvisos(a) {
  a = a || {};
  var b = a.bandeja, m = a.mios || { n: 0, ultimo: 0, abiertos: 0 }, llego = !!b && _tks.ultimo >= 0 && b.ultimo > _tks.ultimo;
  _tks.n = (b ? b.n : 0) + m.n;
  if (b) _tks.ultimo = b.ultimo;
  if (typeof notifRecibir === 'function') {
    if (b) notifRecibir('soporte', b);
    // La campana de quien no atiende sale cuando tiene pedidos; desde ahí se pone al día siempre, también al quedar en cero.
    if (m.n || m.abiertos || _tks.mios) { _tks.mios = true; notifRecibir('soporte_mios', m); }
  }
  if (typeof _tkPintarContador === 'function') _tkPintarContador();
  clearTimeout(_tks.timer);
  var cada = b ? TKS_BANDEJA_MS : (m.abiertos ? TKS_MIOS_MS : 0);
  if (cada) _tks.timer = setTimeout(_tksConsultar, cada);
  // La bandeja abierta se pone al día sola.
  if (llego && _tksEnLista()) _tksCargar(true);
}
async function _tksConsultar() {
  try { _tksAvisos(await apiRequest('GET', '/tickets/soporte/avisos')); }
  catch (e) { clearTimeout(_tks.timer); if (_tks.ve) _tks.timer = setTimeout(_tksConsultar, TKS_MIOS_MS); }
}
function _tksEnLista() { var m = document.getElementById('modal-tickets'); return !!m && m.classList.contains('show') && _tk.tab === 'soporte' && !_tksEl('v-lista').classList.contains('hidden'); }

// ── Vistas ──
function soporteAbrir() { return ticketsAbrir('soporte'); }
function _tksVista(v) {
  ['lista', 'tablero', 'form', 'detalle'].forEach(function (x) { _tksVer('v-' + x, x === v); });
  _tkError('');
}
function soporteMostrar() {
  _tks.detalle = null;
  _tksSinFoto();
  _tksEl('f-estado').innerHTML = soporteOpciones([{ valor: 'ABIERTOS', etiqueta: 'Abiertos' }].concat(SOPORTE_ESTADOS, [{ valor: 'TODOS', etiqueta: 'Todos' }]), _tksEl('f-estado').value || 'ABIERTOS');
  _tksEl('f-problema').innerHTML = soporteOpciones(SOPORTE_PROBLEMAS, _tksEl('f-problema').value, 'Todas');
  _tksEl('f-prioridad').innerHTML = soporteOpciones(SOPORTE_PRIORIDADES, _tksEl('f-prioridad').value, 'Todas');
  _tksEl('f-responsable').innerHTML = soporteOpciones([{ valor: 'NADIE', etiqueta: 'Sin responsable' }, { valor: 'YO', etiqueta: 'Los míos' }], _tksEl('f-responsable').value, 'Todos');
  _tksVer('filtros', _tks.atiende);
  _tksVer('ver-tablero', _tks.atiende);
  _tksEl('intro').textContent = _tks.atiende ? 'Primero los urgentes y, en cada prioridad, el más antiguo.' : 'Aquí ves lo que le has pedido a Sistemas.';
  _tksVista('lista');
  _tksCargar();
}
async function _tksCargar(callada) {
  var c = _tksEl('lista'), q = [];
  if (!callada) c.innerHTML = '<p class="tk-vacio">Cargando…</p>';
  if (_tks.atiende) ['estado', 'problema', 'prioridad', 'responsable'].forEach(function (k) { var v = _tksEl('f-' + k).value; if (v) q.push(k + '=' + encodeURIComponent(v)); });
  try {
    var r = await apiRequest('GET', '/tickets/soporte' + (q.length ? '?' + q.join('&') : ''));
    c.innerHTML = soporteListaHtml(r.tickets, r.atiende);
    // Quien todavía no ha pedido nada llega directo al formulario, sin una lista a la cual volver.
    _tksVer('form-volver', r.atiende || r.tickets.length > 0);
    if (!r.atiende && !r.tickets.length && _tksEnLista()) soportePedir();
  } catch (e) {
    if (callada) return;
    c.innerHTML = '';
    _tkError(e.message || 'No se pudo cargar la lista');
  }
}
function soporteVolver() { soporteMostrar(); }

// ── Tablero (31/12/2026) ── Solo Sistemas y el administrador. Se pide cada vez que se abre; elegir otro mes no pregunta nada.
async function soporteTablero() {
  _tks.tablero = null;
  _tksEl('t-mes').innerHTML = '';
  _tksEl('tablero').innerHTML = '<p class="tk-vacio">Cargando…</p>';
  _tksVista('tablero');
  _tksEl('t-titulo').focus();
  try {
    var r = await apiRequest('GET', '/tickets/soporte/tablero');
    _tks.tablero = r;
    _tksEl('t-mes').innerHTML = soporteOpciones(soporteMeses(r.filas, r.actual).reverse().map(function (m) { return { valor: m, etiqueta: soporteMesLbl(m) }; }), '', 'Todos');
    _tksPintarTablero();
  } catch (e) { _tksEl('tablero').innerHTML = ''; _tkError(e.message || 'No se pudo cargar el tablero'); }
}
function _tksPintarTablero() {
  var c = _tksEl('tablero');
  if (!_tks.tablero) return;
  c.innerHTML = soporteTableroHtml(_tks.tablero.filas, _tks.tablero.actual, _tksEl('t-mes').value);
  c.querySelectorAll('[data-tks-alto]').forEach(function (e) { e.style.height = e.dataset.tksAlto + '%'; });
  c.querySelectorAll('[data-tks-ancho]').forEach(function (e) { e.style.width = e.dataset.tksAncho + '%'; });
}
// Pulsar la columna de un mes lo elige; otra vez, vuelve a todos.
function _tksElegirMes(mes) {
  _tksEl('t-mes').value = _tksEl('t-mes').value === mes ? '' : mes;
  _tksPintarTablero();
  var b = _tksEl('tablero').querySelector('[data-tks-mes="' + mes + '"]');
  if (b) b.focus();
}

// ── Pedir soporte ──
function _tksFormLimpio() {
  _tksEl('form').reset();
  _tks.para = null;
  _tksEl('problema').innerHTML = soporteOpciones(SOPORTE_PROBLEMAS, null, 'Elige qué pasa');
  _tksEl('equipo').innerHTML = '';
  _tksEl('personas').textContent = '';
  _tksPara();
  _tksContador();
}
function soportePedir() {
  _tksFormLimpio();
  _tksEl('aviso').textContent = SOPORTE_AVISO;
  _tksVista('form');
  setTimeout(function () { var s = _tksEl('problema'); if (s.offsetParent !== null) s.focus(); }, 60);
  _tksEquipos();
}
// Los equipos que esa persona tiene en el Inventario. Si no tiene, o no se pudo saber, la pregunta no sale y el pedido va igual.
async function _tksEquipos() {
  if (!_tks.equipos) { try { _tks.equipos = (await apiRequest('GET', '/tickets/soporte/equipos')).equipos || []; } catch (e) { return; } }
  _tksEl('equipo').innerHTML = soporteOpciones(_tks.equipos.map(function (x) { return { valor: x, etiqueta: x }; }), null, 'Ninguno, o no sé');
  _tksPara();
}
// Las preguntas hablan de quien tiene el problema.
function _tksPara() {
  var otro = _tksRadio('para') === 'otro';
  _tksVer('buscar-caja', otro && !_tks.para);
  _tksVer('elegido', otro && !!_tks.para);
  _tksEl('elegido-nombre').textContent = _tks.para ? _tks.para.nombre : '';
  _tksVer('equipo-caja', !otro && !!(_tks.equipos && _tks.equipos.length));
  _tksEl('puede-lbl').textContent = otro ? '¿Puede seguir trabajando?' : '¿Puedes seguir trabajando?';
}
function _tksContador() { _tksEl('desc-cont').textContent = ticketsContador(_tksEl('desc').value).texto + ' caracteres'; }
function _tksBuscar() {
  clearTimeout(_tks.buscar);
  var q = _tksEl('buscar').value.trim(), c = _tksEl('personas');
  if (soporteNormal(q).replace(/ /g, '').length < 3) { c.textContent = ''; return; }
  _tks.buscar = setTimeout(async function () {
    try {
      var r = await apiRequest('GET', '/tickets/soporte/personas?q=' + encodeURIComponent(q));
      if (_tksEl('buscar').value.trim() !== q) return; // siguió escribiendo
      c.textContent = '';
      if (!r.personas.length) { c.textContent = 'Nadie con ese nombre. Revisa cómo está escrito.'; return; }
      r.personas.forEach(function (p) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tks-persona';
        b.textContent = p.nombre + (p.campana ? ' · ' + p.campana : '');
        b.addEventListener('click', function () { _tks.para = { id: p.id, nombre: p.nombre }; _tkError(''); _tksPara(); _tksEl('cambiar').focus(); });
        c.appendChild(b);
      });
    } catch (e) { c.textContent = 'No se pudo buscar. Inténtalo otra vez.'; }
  }, 350);
}
function soporteCambiarPersona() {
  _tks.para = null;
  _tksEl('buscar').value = '';
  _tksEl('personas').textContent = '';
  _tksPara();
  _tksEl('buscar').focus();
}
function _tksFalta(texto, id) { _tkError(texto); var n = id && document.getElementById(id); if (n) n.focus(); }
async function _tksEnviar(ev) {
  ev.preventDefault();
  _tkError('');
  var b = { problema: _tksEl('problema').value, puede: _tksRadio('puede'), varios: _tksRadio('varios') === 'si', descripcion: _tksEl('desc').value }, otro = _tksRadio('para') === 'otro';
  if (otro && !_tks.para) return _tksFalta('Busca a tu compañero y elígelo de la lista', 'tks-buscar');
  if (!b.problema) return _tksFalta('Elige qué pasa', 'tks-problema');
  if (!b.puede) return _tksFalta(otro ? 'Contesta si puede seguir trabajando' : 'Contesta si puedes seguir trabajando', 'tks-puede-SI');
  if (!_tksRadio('varios')) return _tksFalta('Contesta si le pasa a más personas', 'tks-varios-no');
  if (!ticketsTextoValido(b.descripcion)) return _tksFalta('Cuenta qué pasa (hasta 2.000 caracteres)', 'tks-desc');
  if (otro) b.paraId = _tks.para.id;
  else if (_tksEl('equipo').value) b.equipo = _tksEl('equipo').value;
  try {
    var foto = null, sinFoto = '', r = await withButtonLoading(_tksEl('enviar'), 'Enviando…', async function () {
      // La foto se prepara antes: si no sirve, se dice aquí y no se pierde nada de lo escrito.
      if (_tksEl('foto').files[0]) foto = await _tksAchicar(_tksEl('foto').files[0]);
      var x = await apiRequest('POST', '/tickets/soporte', b);
      // El pedido ya le llegó a Sistemas; si la foto no pasa, se agrega después desde el pedido.
      if (foto && !x.ticket.foto) { _tksEl('enviar').textContent = 'Enviando la foto…'; try { await _tksMandarFoto(x.ticket.id, foto); } catch (e) { sinFoto = e.message || 'error'; } }
      return x;
    });
    showToast((r.repetido ? 'Ese pedido ya estaba: es el #' : 'Pedido #') + r.ticket.id + (r.repetido ? '' : ' enviado a Sistemas · Prioridad ' + soportePrioridadLbl(r.ticket.prioridad)), 'ok');
    _tksFormLimpio();
    _tksConsultar();
    await soporteAbrirDetalle(r.ticket.id);
    if (sinFoto) _tkError('El pedido le llegó a Sistemas, pero la foto no: ' + sinFoto + ' Agrégala aquí abajo.');
  } catch (e) { _tkError(e.message || 'No se pudo enviar'); }
}

// ── La foto ──
// Se achica en el navegador: sube rápido con internet lento y se va sin los datos que guarda la cámara (dónde y cuándo se tomó).
async function _tksAchicar(f) {
  var lista = f;
  try {
    var img = await createImageBitmap(f), m = soporteFotoMedidas(img.width, img.height), c = document.createElement('canvas');
    c.width = m.ancho; c.height = m.alto;
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, m.ancho, m.alto); x.drawImage(img, 0, 0, m.ancho, m.alto);
    lista = (await new Promise(function (ok) { c.toBlob(ok, 'image/jpeg', 0.85); })) || f;
  } catch (e) { /* no se pudo leer como imagen: se revisa el archivo como viene */ }
  var malo = soporteFotoError(lista);
  if (malo) throw new Error(malo);
  return { nombre: f.name || 'foto', datos: await _tkLeerBase64(lista) };
}
function _tksMandarFoto(id, foto) { return apiRequest('POST', '/tickets/soporte/' + id + '/foto', foto); }
function _tksSinFoto() { var i = _tksEl('foto-img'); i.classList.add('hidden'); i.removeAttribute('src'); _tks.foto = null; }
async function _tksTraerFoto(id) {
  var res = await fetch(API_BASE + '/tickets/soporte/' + id + '/foto', { headers: apiHeaders(false) });
  if (!res.ok) { var d = null; try { d = await res.json(); } catch (e) { /* sin cuerpo */ } throw new Error((d && d.error) || friendlyHttpError(res.status)); }
  return res.blob();
}
async function _tksPintarFoto(t) {
  var agrega = !t.foto && t.suyo && t.estado !== 'CERRADO';
  _tksVer('det-foto', t.foto || agrega);
  _tksVer('foto-bajar', t.foto);
  _tksVer('foto-agregar', agrega);
  _tksEl('foto-estado').textContent = t.foto ? 'Cargando la foto…' : '';
  if (_tks.foto && _tks.foto.id === t.id) { _tksEl('foto-estado').textContent = ''; return; } // ya se ve
  _tksSinFoto();
  if (!t.foto) return;
  try {
    var b = await _tksTraerFoto(t.id), d = await _tkLeerBase64(b);
    if (!_tks.detalle || _tks.detalle.id !== t.id || !/^image\/(png|jpeg|webp)$/.test(b.type)) return; // ya abrió otro
    _tks.foto = { id: t.id, blob: b };
    _tksEl('foto-img').src = 'data:' + b.type + ';base64,' + d; // data: y no blob: por la CSP
    _tksVer('foto-img', true);
    _tksEl('foto-estado').textContent = '';
  } catch (e) { if (_tks.detalle && _tks.detalle.id === t.id) _tksEl('foto-estado').textContent = 'No se pudo mostrar la foto.'; }
}
async function soporteBajarFoto() {
  var t = _tks.detalle;
  try {
    var b = _tks.foto && _tks.foto.id === t.id ? _tks.foto.blob : await _tksTraerFoto(t.id), url = URL.createObjectURL(b), a = document.createElement('a');
    a.href = url; a.download = 'soporte-' + t.id + '.' + b.type.split('/')[1].replace('jpeg', 'jpg');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  } catch (e) { _tkError(e.message || 'No se pudo descargar la foto'); }
}
async function _tksAgregarFoto(ev) {
  var f = ev.target.files[0], id = _tks.detalle.id;
  ev.target.value = '';
  if (!f) return;
  _tkError('');
  _tksEl('foto-estado').textContent = 'Enviando la foto…';
  try { _tksPintar(await _tksMandarFoto(id, await _tksAchicar(f))); showToast('Foto enviada', 'ok'); }
  catch (e) { _tksEl('foto-estado').textContent = ''; _tkError(e.message || 'No se pudo enviar la foto'); }
}

// ── Un pedido ──
async function soporteAbrirDetalle(id) {
  _tkError('');
  try {
    _tksPintar(await apiRequest('GET', '/tickets/soporte/' + encodeURIComponent(id)));
    _tksVista('detalle');
    _tksEl('det-titulo').focus();
    if (_tks.n) _tksConsultar(); // ya lo vio: se apaga su aviso
  } catch (e) { _tkError(e.message || 'No se pudo abrir el pedido'); }
}
function _tksPintar(r) {
  var t = r.ticket, terminado = SOPORTE_ABIERTOS.indexOf(t.estado) < 0;
  if (!_tks.detalle || _tks.detalle.id !== t.id) _tksEl('resp').value = ''; // en el mismo pedido se conserva lo que se está escribiendo
  _tks.detalle = t;
  _tksEl('det-titulo').textContent = 'Pedido #' + t.id + ' · ' + soporteProblemaLbl(t.problema);
  _tksEl('det-pills').innerHTML = soportePill(t.prioridad) + ' ' + soporteEstadoPill(t.estado);
  _tksEl('det-meta').textContent = soporteDeQuien(t) + ' · ' + ticketsFecha(t.createdAt) + ' · ' + (t.responsable ? 'Lo tiene ' + t.responsable : 'Sin responsable todavía');
  _tksEl('det-desc').textContent = t.descripcion;
  _tksPintarFoto(t);
  _tksEl('det-pide').textContent = (t.equipo ? 'Equipo: ' + t.equipo + ' · ' : '') + 'Puede seguir trabajando: ' + soportePuedeLbl(t.puede).toLowerCase() + ' · Les pasa a más personas: ' + (t.varios ? 'sí' : 'no');
  // Sistemas
  _tksVer('gestion', r.atiende);
  if (r.atiende) {
    _tksVer('tomar', !t.respMio && !terminado);
    _tksEl('g-estado').innerHTML = soporteOpciones(SOPORTE_ESTADOS, t.estado);
    var resp = (r.responsables || []).map(function (x) { return { valor: String(x.id), etiqueta: x.nombre }; }), actual = '';
    (r.responsables || []).forEach(function (x) { if (x.nombre === t.responsable) actual = String(x.id); });
    // Quien no tiene cuenta propia (el administrador maestro) no está en la lista: se muestra igual.
    if (t.responsable && !actual) { resp.unshift({ valor: '=', etiqueta: t.responsable }); actual = '='; }
    _tksEl('g-responsable').innerHTML = soporteOpciones(resp, actual, 'Sin responsable');
    _tksEl('g-responsable').dataset.antes = actual;
    _tksEl('g-prioridad').innerHTML = soporteOpciones(SOPORTE_PRIORIDADES, t.prioridad);
    _tksEl('g-problema').innerHTML = soporteOpciones(SOPORTE_PROBLEMAS.concat(SOPORTE_PROBLEMAS_ANTES.filter(function (x) { return x.valor === t.problema; })), t.problema);
    _tksEl('g-motivo').value = '';
    _tksMotivo();
    _tksEl('historial').innerHTML = soporteHistorialHtml(r.historial, ticketsFecha);
  }
  _tksVer('historial-caja', r.atiende);
  // Comentarios
  _tksEl('hilo').innerHTML = r.comentarios.length ? ticketsHiloHtml(r.comentarios) : '<p class="tk-vacio">Todavía no hay comentarios.</p>';
  var reabre = terminado && t.suyo;
  _tksVer('comentar', t.estado !== 'CERRADO');
  _tksVer('reabrir', reabre);
  _tksVer('resp-caja', t.estado !== 'CERRADO' || reabre);
  _tksEl('resp-lbl').textContent = reabre ? '¿No quedó bien? Cuenta qué sigue fallando' : 'Escribir un comentario';
  _tksEl('aviso-resp').textContent = SOPORTE_AVISO;
  _tks.borrar = false;
  _tksVer('borrar', !!r.puedeBorrar);
  _tksEl('borrar').textContent = 'Borrar pedido';
}
function _tksMotivo() { _tksVer('motivo-caja', !!_tks.detalle && _tksEl('g-prioridad').value !== _tks.detalle.prioridad); }
async function _tksHacer(boton, texto, metodo, ruta, cuerpo, listo) {
  _tkError('');
  var id = _tks.detalle.id;
  try {
    var r = await withButtonLoading(_tksEl(boton), texto, function () { return apiRequest(metodo, '/tickets/soporte/' + id + ruta, cuerpo); });
    if (cuerpo.texto) _tksEl('resp').value = ''; // ya se envió
    _tksPintar(r);
    showToast(listo, 'ok');
    _tksConsultar();
  } catch (e) {
    // Alguien lo cambió mientras estaba abierto: se muestra lo último, con el aviso encima.
    if (e.status === 409) { try { _tksPintar(await apiRequest('GET', '/tickets/soporte/' + id)); } catch (x) { /* queda como estaba */ } }
    _tkError(e.message || 'No se pudo guardar');
  }
}
function soporteTomar() { return _tksHacer('tomar', 'Guardando…', 'PUT', '', { version: _tks.detalle.version, responsable: 'YO' }, 'Lo tienes tú'); }
function soporteGuardar() {
  var t = _tks.detalle, b = { version: t.version }, r = _tksEl('g-responsable'), estado = _tksEl('g-estado').value, prioridad = _tksEl('g-prioridad').value;
  if (estado !== t.estado) b.estado = estado;
  if (_tksEl('g-problema').value !== t.problema) b.problema = _tksEl('g-problema').value;
  if (r.value !== r.dataset.antes) b.responsable = r.value ? Number(r.value) : null;
  if (prioridad !== t.prioridad) {
    b.prioridad = prioridad;
    b.motivo = _tksEl('g-motivo').value.trim();
    if (!b.motivo) return _tksFalta('Escribe por qué cambias la prioridad', 'tks-g-motivo');
  }
  if (Object.keys(b).length === 1) return _tkError('No has cambiado nada');
  return _tksHacer('guardar', 'Guardando…', 'PUT', '', b, 'Guardado');
}
function _tksTexto() {
  var v = _tksEl('resp').value;
  if (ticketsTextoValido(v)) return v;
  _tksFalta('Escribe el comentario (hasta 2.000 caracteres)', 'tks-resp');
  return '';
}
function soporteComentar() { var v = _tksTexto(); if (v) return _tksHacer('comentar', 'Enviando…', 'POST', '/comentarios', { texto: v }, 'Comentario enviado'); }
function soporteReabrir() { var v = _tksTexto(); if (v) return _tksHacer('reabrir', 'Enviando…', 'POST', '/reabrir', { texto: v }, 'Pedido reabierto'); }
async function soporteBorrar() {
  if (!_tks.borrar) { _tks.borrar = true; _tksEl('borrar').textContent = '¿Seguro? Borrar definitivamente'; return; }
  var id = _tks.detalle.id;
  try {
    await withButtonLoading(_tksEl('borrar'), 'Borrando…', function () { return apiRequest('DELETE', '/tickets/' + id); });
    showToast('Pedido #' + id + ' borrado', 'ok');
    _tksConsultar();
    soporteVolver();
  } catch (e) { _tkError(e.message || 'No se pudo borrar'); }
}

// ── Eventos ──
(function () {
  if (typeof document === 'undefined' || !document.getElementById || !_tksEl('form')) return;
  _tksEl('form').addEventListener('submit', _tksEnviar);
  _tksEl('form').addEventListener('change', function (e) { _tkError(''); if (e.target.name === 'tks-para') _tksPara(); });
  _tksEl('desc').addEventListener('input', function () { _tkError(''); _tksContador(); });
  _tksEl('resp').addEventListener('input', function () { _tkError(''); });
  _tksEl('buscar').addEventListener('input', _tksBuscar);
  _tksEl('g-prioridad').addEventListener('change', _tksMotivo);
  _tksEl('foto2').addEventListener('change', _tksAgregarFoto);
  ['estado', 'problema', 'prioridad', 'responsable'].forEach(function (k) { _tksEl('f-' + k).addEventListener('change', function () { _tksCargar(); }); });
  _tksEl('lista').addEventListener('click', function (e) { var b = e.target.closest('[data-tks-id]'); if (b) soporteAbrirDetalle(b.dataset.tksId); });
  _tksEl('t-mes').addEventListener('change', _tksPintarTablero);
  _tksEl('tablero').addEventListener('click', function (e) { var b = e.target.closest('[data-tks-mes]'); if (b) _tksElegirMes(b.dataset.tksMes); });
})();
