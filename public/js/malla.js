// malla.js — Fase 358 (pedido de Edwin, 17/11): «Malla de turnos» (interfaz). La ventana para el
// supervisor, ADMIN y Reportes (solo lectura), y «Mi malla» en el Portal Asesor. El servidor
// decide los permisos (server/malla.js). Todo texto se escapa (esc) o va por textContent.
'use strict';

var _ml = { campanas: [], campana: null, semana: null, actual: null, hoy: null, datos: null };

function _mlEl(id) { return document.getElementById(id); }
function _mlError(msg) { var e = _mlEl('ml-error'); e.textContent = msg || ''; e.classList.toggle('hidden', !msg); }
function _mlNota(msg) { _mlEl('ml-nota').textContent = msg || ''; }

async function mallaAbrir() {
  _mlError(''); _mlNota('');
  try {
    var r = await apiRequest('GET', '/malla/campanas');
    _ml.campanas = r.campanas || [];
    _ml.actual = r.semanaActual;
    _ml.hoy = r.hoy || null; // 11/12: para marcar «Hoy» en el calendario
    if (!_ml.semana) _ml.semana = r.semanaActual;
  } catch (e) { showToast('No se pudo abrir la malla: ' + (e.message || ''), 'error'); return; }
  if (!_ml.campanas.length) { showToast('No tienes campañas con malla de turnos.'); return; }
  if (!_ml.campana || !_ml.campanas.some(function (c) { return c.nombre === _ml.campana; })) _ml.campana = _ml.campanas[0].nombre;
  _mlEl('ml-campana').innerHTML = _ml.campanas.map(function (c) {
    return '<option value="' + esc(c.nombre) + '"' + (c.nombre === _ml.campana ? ' selected' : '') + '>' + esc(c.nombre) + '</option>';
  }).join('');
  openModal('modal-malla');
  if (typeof mallaCalEventos === 'function') mallaCalEventos(); // 11/12: calendario y panel (malla-cal.js)
  await mallaCargar();
  setTimeout(function () { var s = _mlEl('ml-campana'); if (s) s.focus(); }, 60);
}
function mallaCerrar() {
  if (typeof _mcCerrarPanel === 'function' && !_mcCerrarPanel(false)) return; // 11/12: cambios sin guardar en el panel
  closeModal('modal-malla'); mallaCancelarCopia();
}
// 15/12: al cerrar sesión o vencer «Ver como» (cerrar-ventanas.js) no se pregunta nada. El panel de un día es un <dialog>
// modal: si quedaba abierto dentro de la ventana ya oculta, el navegador bloqueaba toda la página.
function mallaCerrarSinPreguntar() {
  if (typeof _mcCerrarPanel === 'function') _mcCerrarPanel(true);
  closeModal('modal-malla'); mallaCancelarCopia();
}

function mallaMoverSemana(n) { _ml.semana = mallaSumarSemanas(_ml.semana, n); mallaCargar(); }
// 11/12 (Edwin): para moverse por las semanas quedan las flechas, «Hoy» (la semana actual) y una sola fecha: cualquier
// día, también futuro, abre su semana (de lunes a domingo). Salieron «Ir al mes» y «Semana del mes» (Fase 366), que
// repetían lo mismo, y «Hoy» vuelve (lo había quitado la Fase 373) porque ahora es la única forma rápida de volver.
function mallaIrHoy() { if (_ml.actual && _ml.semana !== _ml.actual) { _ml.semana = _ml.actual; mallaCargar(); } }
function mallaIrAFecha() {
  var lunes = mallaLunesDe((_mlEl('ml-fecha') || {}).value || '');
  // 15/12: al escribir el año con el teclado, Chrome avisa en cada dígito («0002», «0020»…): solo cuenta el año completo.
  if (mallaEsLunes(lunes) && lunes !== _ml.semana) { _ml.semana = lunes; mallaCargar(); }
}
// La fecha del selector sigue a la semana que se ve: si el día elegido ya está en ella se queda; si no, su lunes.
function mallaFechaDeSemana(actual, lunes) { return actual && mallaLunesDe(actual) === lunes ? actual : lunes; }

async function mallaCargar() {
  _ml.campana = _mlEl('ml-campana').value || _ml.campana;
  _mlError(''); mallaCancelarCopia();
  _mlEl('ml-semana-txt').textContent = mallaSemanaTexto(_ml.semana) + (_ml.semana === _ml.actual ? ' (esta semana)' : '');
  var fe = _mlEl('ml-fecha'); if (fe) fe.value = mallaFechaDeSemana(fe.value, _ml.semana);
  var hoy = _mlEl('ml-hoy-btn'); if (hoy) hoy.setAttribute('aria-pressed', _ml.semana === _ml.actual ? 'true' : 'false');
  _mlEl('ml-grupos').innerHTML = '<p class="vis-vacio">Cargando…</p>';
  // 15/12: si se cambia de semana o de campaña antes de que responda el servidor, vale solo la última petición. Una
  // respuesta atrasada pintaba una semana con el título de otra, y al guardar se editaba la que no era.
  var pedido = _ml.pedido = (_ml.pedido || 0) + 1;
  try {
    var datos = await apiRequest('GET', '/malla?campana=' + encodeURIComponent(_ml.campana) + '&semana=' + encodeURIComponent(_ml.semana));
    if (pedido !== _ml.pedido) return;
    _ml.datos = datos;
  } catch (e) {
    if (pedido !== _ml.pedido) return;
    _ml.datos = null; _mlEl('ml-grupos').innerHTML = '';
    ['ml-novedades', 'ml-festivos'].forEach(function (id) { var x = _mlEl(id); if (x) x.classList.add('hidden'); }); // eran de la semana anterior
    _mlError(e.message || 'No se pudo cargar la malla'); return;
  }
  _mlEl('ml-acciones').classList.toggle('hidden', !_ml.datos.puedeEditar);
  var cb = _mlEl('ml-copiar-btn');
  if (cb) { var sig = mallaSemanaTexto(mallaSumarSemanas(_ml.semana, 1)).toLowerCase(); cb.title = 'Copiar los grupos de esta semana a la ' + sig; cb.setAttribute('aria-label', 'Copiar los grupos de esta semana a la ' + sig); }
  _mlPintar();
  if (typeof mpTrasCargar === 'function') mpTrasCargar(); // Fase 363: pestaña «Puntualidad»
}

// Fase M1 (B): aviso con los festivos de la semana. Puro.
function mallaFestivosSemanaTexto(lista) {
  if (!lista || !lista.length) return '';
  return 'Festivo' + (lista.length > 1 ? 's' : '') + ' esta semana: ' + lista.map(function (f) { return _mlDiaTexto(f.fecha) + ' (' + f.nombre + ')'; }).join(' · ') +
    '. Los grupos sin horario de festivo descansan ese día.';
}
function _mlPintar() {
  var d = _ml.datos;
  _mlEl('ml-novedades').classList.add('hidden');
  var fs = _mlEl('ml-festivos'), ftxt = mallaFestivosSemanaTexto(d.festivos);
  if (fs) { fs.textContent = ftxt; fs.classList.toggle('hidden', !ftxt); }
  var fb = _mlEl('ml-festivos-btn');
  if (fb) fb.classList.toggle('hidden', !d.puedeAdministrarFestivos);
  var fa = _mlEl('ml-festivos-admin');
  if (fa && !fa.classList.contains('hidden') && d.puedeAdministrarFestivos) mallaFestivosCargar();
  // 11/12 (rediseño): la semana como calendario (malla-cal.js). Antes, un cuadro de 7 filas × 9 campos por grupo.
  mallaCalPintar();
  if (d.grupos.length) _mlNovedadesSemana();
}

// 11/12 (rediseño): «Nuevo grupo» abre el panel del grupo (nombre, personas y festivos); el horario se ajusta después
// en el calendario, día por día o con los atajos.
function mallaNuevoGrupo() {
  if (!_ml.datos || !_ml.datos.puedeEditar) return;
  mallaAbrirGrupo(null, _mlEl('ml-nuevo-btn'));
}

// 11/12 (rediseño): antes de copiar se pregunta (antes copiaba al primer clic). Si la semana siguiente ya tiene
// malla, el servidor responde 409 y se pide confirmar el reemplazo, como siempre.
function mallaCopiarPedir() {
  _mlError(''); _mlNota('');
  var d = _ml.datos || { grupos: [] }, sig = mallaSemanaTexto(mallaSumarSemanas(_ml.semana, 1)).toLowerCase();
  if (!d.grupos.length) { _mlError('Esta semana no tiene grupos para copiar.'); return; }
  var personas = d.grupos.reduce(function (n, g) { return n + (g.asesoras || []).length; }, 0);
  _mlEl('ml-confirmar-txt').textContent = '¿Copiar ' + d.grupos.length + (d.grupos.length === 1 ? ' grupo' : ' grupos') + ' (horarios y ' + personas + (personas === 1 ? ' persona' : ' personas') + ') a la ' + sig + '?';
  _mlEl('ml-copiar-si').classList.remove('hidden');
  _mlEl('ml-reemplazar-btn').classList.add('hidden');
  _mlEl('ml-confirmar').classList.remove('hidden');
  _mlEl('ml-copiar-si').focus();
}
async function mallaCopiar(reemplazar) {
  _mlError(''); _mlNota('');
  var hasta = mallaSumarSemanas(_ml.semana, 1); // 11/12 (Edwin): siempre a la semana siguiente
  try {
    var r = await apiRequest('POST', '/malla/copiar', { campana: _ml.campana, desde: _ml.semana, hasta: hasta, reemplazar: reemplazar === true });
    mallaCancelarCopia();
    _mlNota('Se copiaron ' + r.grupos + ' grupo(s) y ' + r.asesoras + ' asignación(es) a la ' + mallaSemanaTexto(hasta).toLowerCase() + '.');
    showToast('Semana copiada', 'ok');
  } catch (e) {
    if (e.data && e.data.codigo === 'DESTINO_CON_MALLA') {
      _mlEl('ml-confirmar-txt').textContent = 'La ' + mallaSemanaTexto(hasta).toLowerCase() + ' ya tiene ' + e.data.grupos + ' grupo(s). ¿Reemplazarla con esta semana?';
      _mlEl('ml-copiar-si').classList.add('hidden');
      _mlEl('ml-reemplazar-btn').classList.remove('hidden');
      _mlEl('ml-confirmar').classList.remove('hidden');
      _mlEl('ml-reemplazar-btn').focus();
      return;
    }
    _mlError(e.message || 'No se pudo copiar');
  }
}
function mallaCancelarCopia() { var c = _mlEl('ml-confirmar'); if (c) c.classList.add('hidden'); }

// ── Fase 373 (Edwin 19/11): novedades por asesora y horario especial de una asesora ──
function _mlDiaTexto(fecha) {
  if (!fecha) return 'Toda la semana';
  var d = MALLA_DIAS.find(function (x) { return mallaFechaDelDia(mallaLunesDe(fecha), x.n) === fecha; });
  return (d ? d.largo + ' ' : '') + fecha.slice(8, 10) + '/' + fecha.slice(5, 7);
}
function _mlFechaHora(iso) { try { return new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
// Historial de «Novedades de la semana»: todas, también las quitadas (tachadas), con quién y cuándo.
function mallaNovedadesSemanaHtml(lista) {
  var h = '<h4 class="aurora-card-title" id="ml-novedades-tit">Novedades de la semana</h4>';
  if (!lista || !lista.length) return h + '<p class="vis-vacio">Sin novedades esta semana.</p>';
  return h + '<ul class="ml-hist-nov">' + lista.map(function (n) {
    return '<li' + (n.quitada ? ' class="ml-nov-quitada"' : '') + '><strong>' + esc(n.asesorNombre || '') + '</strong> · ' + esc(_mlDiaTexto(n.fecha)) + ': ' +
      (n.quitada ? '<s>' + esc(n.texto) + '</s>' : esc(n.texto)) +
      '<span class="ml-nov-meta">' + esc(n.creadoPor || '') + ' · ' + esc(_mlFechaHora(n.createdAt)) + (n.quitada ? ' · quitada por ' + esc(n.quitada.por) + ' · ' + esc(_mlFechaHora(n.quitada.en)) : '') + '</span></li>';
  }).join('') + '</ul>';
}
function _mlNovedadesSemana() {
  var c = _mlEl('ml-novedades');
  if (!c || !_ml.datos) return;
  c.innerHTML = mallaNovedadesSemanaHtml(_ml.datos.novedades);
  c.classList.remove('hidden');
}
// «Mi malla»: las novedades de la asesora en esa semana.
function mallaMisNovedadesHtml(lista) {
  if (!lista || !lista.length) return '';
  return '<div class="ml-mis-nov"><h5 class="ml-mis-nov-tit">Novedades de la semana</h5><ul>' + lista.map(function (n) {
    return '<li><strong>' + esc(_mlDiaTexto(n.fecha)) + ':</strong> ' + esc(n.texto) + '</li>';
  }).join('') + '</ul></div>';
}

// ── Fase M1 (B): festivos del año (solo el ADMIN agrega o quita; el resto, de ley). ──
function mallaFestivosHtml(r) {
  var filas = (r.festivos || []).map(function (f) {
    var txt = _mlDiaTexto(f.fecha) + '/' + f.fecha.slice(0, 4) + ' · ' + f.nombre + (f.origen === 'manual' ? ' (agregado)' : '');
    return '<li' + (f.quitado ? ' class="ml-fest-quitado"' : '') + '>' + (f.quitado ? '<s>' + esc(txt) + '</s> <span class="ml-otro">(quitado)</span>' : esc(txt)) +
      (r.puedeAdministrar ? (f.quitado
        ? ' <button type="button" class="btn-cancel ml-btn" data-onclick="mallaFestivoPoner(' + escArg(f.fecha) + ')">Volver a poner</button>'
        : ' <button type="button" class="btn-cancel ml-btn" data-onclick="mallaFestivoQuitar(' + escArg(f.fecha) + ')" aria-label="Quitar el festivo del ' + esc(_mlDiaTexto(f.fecha)) + '">Quitar</button>') : '') + '</li>';
  }).join('');
  return '<h4 class="aurora-card-title" id="ml-festivos-tit">Festivos de ' + esc(String(r.anio)) + '</h4>' +
    '<p class="vis-ayuda">Calendario de Colombia (Ley Emiliani). Quitar o agregar un festivo cambia la malla y la puntualidad de todas las campañas.</p>' +
    '<ul class="ml-fest-lista">' + filas + '</ul>' +
    (r.puedeAdministrar ? '<form class="ml-form-caso" data-onsubmit="mallaFestivoAgregar(event)"><div class="ig"><label for="ml-fest-fecha">Fecha</label><input type="date" id="ml-fest-fecha" required></div>' +
      '<div class="ig ml-form-texto"><label for="ml-fest-nombre">Nombre</label><input type="text" id="ml-fest-nombre" maxlength="60" placeholder="Ej.: Día cívico"></div>' +
      '<div class="modal-btns"><button type="submit" class="btn-primary">Agregar festivo</button></div></form>' : '');
}
async function mallaFestivosCargar() {
  var c = _mlEl('ml-festivos-admin');
  c.innerHTML = '<p class="vis-vacio">Cargando…</p>';
  try { c.innerHTML = mallaFestivosHtml(await apiRequest('GET', '/malla/festivos?anio=' + encodeURIComponent(mallaFechaDelDia(_ml.semana, 4).slice(0, 4)))); }
  catch (e) { c.innerHTML = '<p class="vis-vacio">' + esc(e.message || 'No se pudieron cargar los festivos') + '</p>'; }
}
function mallaFestivosAbrir() {
  var c = _mlEl('ml-festivos-admin'), b = _mlEl('ml-festivos-btn');
  var abrir = c.classList.contains('hidden');
  c.classList.toggle('hidden', !abrir);
  b.setAttribute('aria-expanded', String(abrir));
  if (abrir) mallaFestivosCargar(); else c.innerHTML = '';
}
async function mallaFestivoAgregar(ev) {
  ev.preventDefault();
  _mlError(''); _mlNota('');
  try { await apiRequest('POST', '/malla/festivos', { fecha: _mlEl('ml-fest-fecha').value, nombre: _mlEl('ml-fest-nombre').value }); showToast('Festivo agregado', 'ok'); await mallaCargar(); _mlNota('Festivo agregado.'); }
  catch (e) { _mlError(e.message || 'No se pudo agregar el festivo'); }
}
async function mallaFestivoQuitar(fecha) {
  if (!window.confirm('¿Quitar el festivo del ' + _mlDiaTexto(fecha) + '? Ese día vuelve a ser un día normal en la malla y la puntualidad.')) return;
  try { await apiRequest('DELETE', '/malla/festivos/' + encodeURIComponent(fecha)); showToast('Festivo quitado', 'ok'); await mallaCargar(); }
  catch (e) { _mlError(e.message || 'No se pudo quitar el festivo'); }
}
async function mallaFestivoPoner(fecha) {
  try { await apiRequest('POST', '/malla/festivos', { fecha: fecha }); showToast('Festivo de nuevo', 'ok'); await mallaCargar(); }
  catch (e) { _mlError(e.message || 'No se pudo volver a poner el festivo'); }
}

// ── Portal Asesor: «Mi malla» ──
function mallaMiaHtml(r) {
  if (!r || !r.semanas || !r.semanas.length) return '<p class="vis-vacio">No tienes malla asignada.</p>';
  return r.semanas.map(function (s, i) {
    var titulo = (i === 0 ? 'Esta semana' : 'Semana siguiente') + ' · ' + mallaSemanaTexto(s.semana).replace(/^Semana /, '');
    var nov = mallaMisNovedadesHtml(s.novedades); // Fase 373
    if (!s.turno) return '<section class="aurora-card"><div class="aurora-card-title">' + esc(titulo) + '</div><p class="vis-vacio">Todavía no tienes turno asignado.</p>' + nov + '</section>';
    var esp = s.turno.especiales || [];
    var cols = typeof mallaColsPausaSemana === 'function' ? mallaColsPausaSemana(s.turno.horario) : []; // pedido de Edwin (27/11): una columna por pausa
    var filas = MALLA_DIAS.map(function (d) {
      var t = s.turno.horario[d.n] || s.turno.horario[String(d.n)] || null;
      var f = mallaFechaDelDia(s.semana, d.n);
      var especial = esp.indexOf(d.n) !== -1 ? ' <span class="vis-pill vis-amarillo ml-especial">Horario especial</span>' : '';
      var fest = s.turno.festivos && (s.turno.festivos[d.n] || s.turno.festivos[String(d.n)]); // Fase M1 (B)
      if (fest) especial = ' <span class="vis-pill vis-gris ml-festivo">Festivo: ' + esc(fest) + '</span>' + especial;
      // Pedido de Edwin (27/11): Horario | Pausa 1 | Almuerzo | Pausa 2, cada una en su columna (vacías en descanso).
      var pz = {}; (typeof mallaPausasPartes === 'function' ? mallaPausasPartes(t) : []).forEach(function (x) { pz[x.k] = x.txt; });
      return '<tr data-fecha="' + esc(f) + '"' + (t ? '' : ' class="ml-descanso"') + '><th scope="row">' + d.largo + ' ' + esc(f.slice(8, 10) + '/' + f.slice(5, 7)) + '</th><td>' + esc(mallaTurnoTexto(t)) + especial + '</td>' +
        cols.map(function (c) { return '<td class="ml-mia-pz' + (pz[c.k] ? '' : ' ml-mia-pz-vacia') + '" data-etq="' + esc(c.etq) + '">' + esc(pz[c.k] || '') + '</td>'; }).join('') +
        '<td class="ml-punt-celda"></td></tr>'; // Fase 368: celda de puntualidad
    }).join('');
    // Pedido de Edwin (17/12): solo lo programado; el festivo trabajado (7,5 h) no se suma.
    var hs = mallaHorasSemanaFestivos(s.turno.horario, s.turno.festivos, null);
    return '<section class="aurora-card ml-mia ml-color-' + (s.turno.color || 1) + '"><div class="aurora-card-title">' + esc(titulo) + '</div><p class="ml-nota"><span class="ml-punto" aria-hidden="true"></span>Grupo: <strong>' + esc(s.turno.grupo) + '</strong></p>' +
      '<div class="table-wrap"><table class="ml-tabla ml-tabla-mia"><thead><tr><th scope="col">Día</th><th scope="col">Horario</th>' + cols.map(function (c) { return '<th scope="col" class="ml-mia-pz">' + esc(c.etq) + '</th>'; }).join('') + '<th scope="col"><span class="sr-only">Puntualidad</span></th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
      // El total solo con el horario del grupo: un horario especial no trae almuerzo y daría otra cuenta.
      (esp.length ? '' : '<p class="ml-mia-total">Horas de la semana: <strong>' + mallaHorasTexto(hs.minutos) + '</strong></p>') + nov + '</section>';
  }).join('');
}
// 09/12: la persona de Calidad abre «Mi malla» desde su tarjeta (la misma vista que la asesora, en una ventana).
async function mallaMiaAbrir() {
  openModal('modal-malla-mia');
  await mallaMiaRender('malla-mia-calidad');
}
async function mallaMiaRender(idContenedor) {
  var c = _mlEl(idContenedor || 'malla-mia');
  if (!c) return;
  var yo = currentUser, html;
  c.innerHTML = '<p class="vis-vacio">Cargando…</p>';
  try { html = mallaMiaHtml(await apiRequest('GET', '/malla/mia')); }
  catch (e) { // 30/12/2026: con «Reintentar»
    html = '<div class="gd-aviso-error" role="alert"><span>' + esc(e.message || 'No se pudo cargar tu malla') + '</span><button type="button" class="btn-sm gd-reintentar" data-onclick="mallaMiaRender(' +
      (idContenedor ? "'" + idContenedor + "'" : '') + ')">Reintentar</button></div>';
  }
  if (yo !== currentUser) return; // entró otra persona antes de que llegara
  c.innerHTML = html;
  if (!idContenedor && typeof mpMiaRender === 'function') mpMiaRender(); // Fase 363: «Mi puntualidad» (solo la asesora)
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { mallaFechaDeSemana: mallaFechaDeSemana, mallaFestivosHtml: mallaFestivosHtml, mallaFestivosSemanaTexto: mallaFestivosSemanaTexto, mallaMiaHtml: mallaMiaHtml, mallaNovedadesSemanaHtml: mallaNovedadesSemanaHtml, mallaMisNovedadesHtml: mallaMisNovedadesHtml };
}
