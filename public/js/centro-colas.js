// centro-colas.js — 29/12/2026 (pedido del usuario): el aviso de Cargar datos con las colas y skills de Wolkvox que ningún tablero muestra. Solo el
// administrador completo (lo exige el servidor: GET /wolkvox/colas-nuevas). «Ya lo revisé, no cuenta» se puede deshacer y queda en el Historial.
// Reglas y de dónde sale: server/wolkvox-colas-nuevas.js.
'use strict';
var _ccol = { datos: null, abierto: false, revisadas: false, visible: true, ocupado: false };
var CCOL_TIPOS = [['recibidos', 'recibido', 'recibidos'], ['llamadas', 'llamada', 'llamadas'], ['chats', 'chat', 'chats']];

function _ccolFecha(d) { return d ? String(d).slice(8, 10) + '/' + String(d).slice(5, 7) + '/' + String(d).slice(0, 4) : '—'; }
function _ccolNum(n) { return Number(n).toLocaleString('es-CO', { useGrouping: 'always' }); }
// { chats: 81, recibidos: 129 } → «129 recibidos · 81 chats». Puro.
function ccColasCantidad(c) {
  return CCOL_TIPOS.filter(function (t) { return c && c[t[0]] > 0; }).map(function (t) { return _ccolNum(c[t[0]]) + ' ' + (c[t[0]] === 1 ? t[1] : t[2]); }).join(' · ') || '—';
}
function ccColasTitulo(n) { return n === 1 ? '1 cola de Wolkvox no sale en ningún tablero' : n + ' colas de Wolkvox no salen en ningún tablero'; }

function _ccolFila(c, i, revisada) {
  var nombre = c.nombre || 'Sin nombre', quien = 'la cola ' + [c.codigo, nombre, 'de ' + c.campana].filter(Boolean).join(' ');
  var celda = function (t, h) { return '<td data-l="' + t + '">' + h + '</td>'; };
  return '<tr>' + celda('Campaña', esc(c.campana)) + celda('Código', esc(c.codigo || '—')) +
    celda('Nombre', '<span><b>' + esc(nombre) + '</b>' + (c.tambien && c.tambien.length ? '<small>Ese código también se ha llamado ' + esc(c.tambien.join(', ')) + '</small>' : '') + '</span>') +
    celda('Primer día', _ccolFecha(c.desde)) + celda('Último día', _ccolFecha(c.hasta)) + celda('Cantidad', esc(ccColasCantidad(c.cantidades))) +
    (revisada ? celda('Revisada', '<span>' + esc(c.motivo || (c.revisadaPor + ', ' + centroFechaCorta(c.revisadaEn))) + '</span>') : '') +
    '<td class="cc-colas-accion"><button type="button" class="btn-cancel cc-btn" data-onclick="ccColasMarcar(' + i + ',' + !revisada + ')" aria-label="' + esc((revisada ? 'Deshacer la revisión de ' : 'Ya revisé, no cuenta: ') + quien) + '"' + (_ccol.ocupado ? ' disabled' : '') + '>' +
    (revisada ? iconoSvg('rotate-ccw') + ' Deshacer' : iconoSvg('circle-check') + ' Ya lo revisé, no cuenta') + '</button></td></tr>';
}
function _ccolTabla(lista, revisada) {
  return '<div class="cc-colas-caja"><table class="cc-colas-tabla"><caption class="sr-only">' + (revisada ? 'Colas ya revisadas' : 'Colas sin tablero') + '</caption><thead><tr>' +
    ['Campaña', 'Código', 'Nombre', 'Primer día', 'Último día', 'Cantidad'].concat(revisada ? ['Revisada'] : []).map(function (t) { return '<th scope="col">' + t + '</th>'; }).join('') + '<th scope="col"><span class="sr-only">Acción</span></th></tr></thead><tbody>' +
    lista.map(function (c, i) { return _ccolFila(c, i, revisada); }).join('') + '</tbody></table></div>';
}
function ccColasHtml(d, est) {
  var n = d.pendientes.length, r = d.revisadas.length;
  if (!n && !r) return '';
  var h = '<section class="cc-colas' + (n ? ' cc-colas-hay' : '') + '" aria-label="Colas de Wolkvox sin tablero"><button type="button" class="cc-colas-cab" id="cc-colas-cab" aria-expanded="' + !!est.abierto + '" aria-controls="cc-colas-cuerpo" data-onclick="ccColasAbrir()">' +
    iconoSvg(n ? 'triangle-alert' : 'circle-check') + '<span>' + (n ? esc(ccColasTitulo(n)) : 'Sin colas nuevas de Wolkvox por revisar') + '</span><em>' + (est.abierto ? 'Ocultar' : 'Ver') + '</em></button>';
  if (!est.abierto) return h + '</section>';
  h += '<div id="cc-colas-cuerpo" class="cc-colas-cuerpo">';
  if (n) h += '<p class="cc-colas-nota">Llegaron de Wolkvox, pero ningún tablero las muestra. Si alguna debe contar, hay que agregarla a su tablero.</p>' + _ccolTabla(d.pendientes, false) +
    '<p class="cc-colas-nota">«Recibidos» sale del reporte de tráfico; «llamadas» y «chats», del detalle. Pueden no coincidir.</p>';
  if (r) h += '<button type="button" class="cc-colas-ver" id="cc-colas-ver" aria-expanded="' + !!est.revisadas + '" data-onclick="ccColasVerRevisadas()">' + (est.revisadas ? 'Ocultar las ya revisadas' : 'Ya revisadas') + ' (' + r + ')</button>' + (est.revisadas ? _ccolTabla(d.revisadas, true) : '');
  return h + '</div></section>';
}

function _ccolPintar(foco) {
  var el = document.getElementById('cc-colas'); if (!el) return;
  el.innerHTML = _ccol.datos ? ccColasHtml(_ccol.datos, _ccol) : '';
  el.hidden = !_ccol.visible || !el.innerHTML;
  var f = foco && document.getElementById(foco); if (f) f.focus();
}
// Al abrir Cargar datos. A quien no es administrador no se le pide ni se le pinta nada.
async function ccColasCargar() {
  if (typeof isFullAdmin !== 'function' || !isFullAdmin()) { _ccol.datos = null; _ccolPintar(); return; }
  try { _ccol.datos = await apiRequest('GET', '/wolkvox/colas-nuevas'); } catch (e) { _ccol.datos = null; } // el aviso no puede impedir cargar datos
  _ccolPintar();
}
function ccColasMostrar(visible) { _ccol.visible = !!visible; _ccolPintar(); } // solo en la primera pantalla, no dentro de un módulo
function ccColasAbrir() { _ccol.abierto = !_ccol.abierto; _ccolPintar('cc-colas-cab'); }
function ccColasVerRevisadas() { _ccol.revisadas = !_ccol.revisadas; _ccolPintar('cc-colas-ver'); }
async function ccColasMarcar(i, revisada) {
  var c = _ccol.datos && _ccol.datos[revisada ? 'pendientes' : 'revisadas'][i];
  if (!c || _ccol.ocupado) return;
  _ccol.ocupado = true; _ccolPintar();
  try {
    _ccol.datos = await apiRequest('POST', '/wolkvox/colas-nuevas/revisar', { campana: c.campana, codigo: c.codigo, nombre: c.nombre, revisada: revisada });
    showToast(revisada ? 'Listo: esa cola ya no avisa. Se puede deshacer en «Ya revisadas».' : 'Listo: esa cola vuelve a avisar.', 'success');
  } catch (e) {
    showToast(e.message, 'error');
    try { _ccol.datos = await apiRequest('GET', '/wolkvox/colas-nuevas'); } catch (e2) { /* queda la lista de antes */ }
  }
  _ccol.ocupado = false; _ccolPintar('cc-colas-cab');
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ccColasCantidad: ccColasCantidad, ccColasTitulo: ccColasTitulo, ccColasHtml: ccColasHtml };
