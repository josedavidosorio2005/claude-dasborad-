// orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026): el tablero de Edwin
// (Plataforma_Llamadas_Orlant.html) dentro de la plataforma, con el diseño de la plataforma
// (paleta.css, logo, mismos componentes). Se abre con el botón «Nuevo» del tablero de ORLANT y lo ven
// los mismos que ven ORLANT (el servidor lo exige: /api/orlant/nuevo/datos). Cálculos en
// orlant-nuevo-logic.js. Solo datos reales: la API de las 7:00 y lo cargado a mano.
// Fase 2: el canal WhatsApp (como el HTML: «Llamadas / WhatsApp» arriba, cada canal con sus líneas).
'use strict';

var ON_SECCIONES = [
  { key: 'inbound', label: 'Tráfico inbound', icon: 'i-phone' },
];
var _on = {
  abierto: false, datos: null, error: null, seccion: 'inbound', canal: 'call', skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {},
  f: { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' },
  metrica: null, unidad: 'p', porLinea: false, motSub: 'all', talkMes: false, orden: { k: 'd', dir: 1 }, abiertos: {},
  rt: 'r3', simMes: false, sim: null, simClave: '', simError: null, simCargando: false,
};
// Textos que cambian con el canal (como el HTML).
var ON_TXT = {
  call: { nombre: 'Llamadas', rec: 'Llamadas recibidas', recS: 'Número de llamadas', flujo: 'Flujo de llamadas', ent: 'Entrantes', ate: 'Atendidas', aba: 'Abandonadas',
    unidad: 'Llamadas', volver: '← Ver flujo de llamadas', linea: 'Línea', lineas: 'Líneas', todas: 'Todas las líneas', excel: 'ORLANT_llamadas_entrada.xlsx', fuente: 'Flujo de llamadas' },
  wpp: { nombre: 'WhatsApp', rec: 'Chats recibidos', recS: 'Número de conversaciones', flujo: 'Flujo de WhatsApp', ent: 'Recibidos', ate: 'Atendidos', aba: 'Abandonados',
    unidad: 'Conversaciones', volver: '← Ver flujo de WhatsApp', linea: 'Cola', lineas: 'Colas', todas: 'Todas las colas', excel: 'ORLANT_whatsapp_entrada.xlsx', fuente: 'Tráfico de WhatsApp' },
};
function _onT() { return ON_TXT[_on.canal] || ON_TXT.call; }
function _onWa() { return _on.canal === 'wpp'; }
function _onFilas(d) { d = d || _on.datos || {}; return (_onWa() ? d.wpp : d.call) || []; }
function _onOrden(lista) { return _onWa() ? onOrdenColas(lista) : onOrdenSkills(lista); }

function _onEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function _onIcono(id) { return '<svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg#' + id + '"></use></svg>'; }
var ON_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
var ON_DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function onMesTxt(m) { return ON_MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4); }
function onDiaTxt(d) { var o = new Date(d + 'T12:00:00'); return ON_DIAS[o.getDay()] + ' ' + o.getDate() + '/' + (o.getMonth() + 1); }
function onFechaLarga(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }

// Colores: solo las series de paleta.css (charts.js las deja en PC y PC_EXTRA), una por línea. El semáforo nunca va
// en una serie: el estado (en meta, cumple) se dice con texto en las tarjetas y en las tablas.
function _onPaleta() { return (typeof PC !== 'undefined' && PC.length) ? PC.concat(typeof PC_EXTRA !== 'undefined' ? PC_EXTRA : []) : []; }
function onSerie(i) { var pc = _onPaleta(); return pc.length ? pc[i % pc.length] : undefined; }
function onColorSkill(s) {
  var l = onLineaDeSkill(s);
  return onSerie(l === '3P' ? 0 : l === 'GENERAL' ? 1 : l === 'REGIMEN' ? 3 : 4);
}
// Color de una línea del canal en pantalla: los skills por su línea; las colas de WhatsApp por su lugar fijo.
function onColorLinea(s) {
  if (!_onWa()) return onColorSkill(s);
  var i = ON_COLA_ORDEN.indexOf(_onNorm(s));
  return onSerie(i === -1 ? ON_COLA_ORDEN.length + Math.max(0, _on.skills.indexOf(s)) : i);
}

// ── Abrir / cerrar ──
async function openOrlantNuevo() {
  var overlay = document.getElementById('on-overlay');
  if (!overlay) return;
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _on.abierto = true;
  var host = document.getElementById('on-host');
  if (!host.dataset.eventos) { _onEventos(host); host.dataset.eventos = '1'; }
  await onCargar();
  var c = document.getElementById('on-cerrar-btn'); if (c) c.focus();
}
function closeOrlantNuevo() {
  _on.abierto = false;
  var d = document.getElementById('on-vermas-dlg'); if (d && d.open) d.close();
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  var overlay = document.getElementById('on-overlay');
  overlay.classList.remove('show');
  if (typeof motionCerrarDialogo === 'function') motionCerrarDialogo(overlay);
  // El tablero de ORLANT sigue abierto debajo: su modal mantiene el scroll bloqueado.
  var gd = document.getElementById('gd-overlay');
  document.body.style.overflow = gd && gd.classList.contains('show') ? 'hidden' : '';
  var b = document.getElementById('gd-nuevo-btn'); if (b && gd && gd.classList.contains('show')) b.focus();
}
function onPantallaCompleta() {
  var el = document.getElementById('on-overlay');
  if (document.fullscreenElement) { document.exitFullscreen().catch(function () {}); return; }
  if (el && el.requestFullscreen) el.requestFullscreen().catch(function () {});
}
// Botón «Nuevo» en la cabecera del tablero: solo en ORLANT (quien abre ORLANT ya tiene permiso; el servidor lo vuelve a exigir).
function onPintarBotonNuevo(cliente) {
  var b = document.getElementById('gd-nuevo-btn');
  if (b) b.classList.toggle('hidden', cliente !== 'ORLANT');
}
// Al cambiar el tema, se redibujan las gráficas con los colores nuevos (theme.js).
function onRenderSiAbierto() { if (_on.abierto && _on.datos) onRender(); }

var _onPedido = 0;
async function onCargar() {
  var mio = ++_onPedido;
  _on.datos = null; _on.error = null; onRender();
  var datos = null, error = null;
  try { datos = await apiRequest('GET', '/orlant/nuevo/datos'); } catch (e) { error = e; }
  if (mio !== _onPedido) return;
  _on.error = error;
  if (datos) onIniciar(datos);
  onRender();
}
// Estado inicial con los datos: todos los skills (o colas) del canal y el último año con datos.
function onIniciar(d) {
  _on.datos = d;
  var unicos = function (rows) { return Object.keys((rows || []).reduce(function (o, r) { o[r.s] = 1; return o; }, {})); };
  _on.skillsPor = { call: onOrdenSkills(unicos(d.call)), wpp: onOrdenColas(unicos(d.wpp)) };
  _on.skills = _on.skillsPor[_on.canal];
  if (!_on.f.lineas.length || _on.f.lineas.some(function (s) { return _on.skills.indexOf(s) === -1; })) _on.f.lineas = _on.skills.slice();
  _on.sim = null; _on.simClave = ''; _on.simError = null; _on.simCargando = false;
  _onAnioValido();
}
function _onAnioValido() {
  var anios = onAnios(_on.datos);
  if (!_on.f.anio || anios.indexOf(_on.f.anio) === -1) { _on.f.anio = anios[anios.length - 1] || String(new Date().getFullYear()); _on.f.meses = []; _on.f.dia = ''; }
}
function onAnios(d) {
  var s = {};
  _onFilas(d).forEach(function (r) { s[r.d.slice(0, 4)] = 1; });
  return Object.keys(s).sort();
}
function onMesesDisponibles() {
  var s = {};
  _onFilas().forEach(function (r) { if (r.d.slice(0, 4) === _on.f.anio) s[r.d.slice(0, 7)] = 1; });
  return Object.keys(s).sort();
}
// Llamadas / WhatsApp: cada canal recuerda sus líneas, y un indicador que no existe en el otro canal se cierra (como el HTML).
function onCambiarCanal(c) {
  if (c === _on.canal || !ON_TXT[c]) return;
  _on.lineasPor[_on.canal] = _on.f.lineas;
  _on.canal = c;
  _on.skills = _on.skillsPor[c] || [];
  var antes = (_on.lineasPor[c] || []).filter(function (s) { return _on.skills.indexOf(s) !== -1; });
  _on.f.lineas = antes.length ? antes : _on.skills.slice();
  var soloLlamadas = ['n20', 'aht', 'acw', 'talk'], soloWa = ['rt', 'tmow', 'sim'];
  if (_on.metrica === 'mot' || (c === 'wpp' && soloLlamadas.indexOf(_on.metrica) !== -1) || (c === 'call' && soloWa.indexOf(_on.metrica) !== -1)) _on.metrica = null;
  _on.motSub = 'all';
  if (_on.datos) _onAnioValido();
  onRender();
}

// ── Pintar ──
function onRender() {
  var host = document.getElementById('on-host');
  if (!host) return;
  var d = _on.datos;
  var nav = '<nav class="on-nav" aria-label="Secciones del tablero"><ul>' + ON_SECCIONES.map(function (x) {
    var on = x.key === _on.seccion;
    return '<li><button type="button" class="on-nav-btn' + (on ? ' on' : '') + '" data-on-seccion="' + x.key + '"' + (on ? ' aria-current="page"' : '') + '>' + _onIcono(x.icon) + '<span>' + _onEsc(x.label) + '</span></button></li>';
  }).join('') + '</ul></nav>';
  var cuerpo;
  if (!d && !_on.error) cuerpo = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando el tablero…</div>';
  else if (!d) cuerpo = '<div class="on-vacio" role="alert"><p>No se pudo cargar el tablero: ' + _onEsc(_on.error && _on.error.message) + '</p><button type="button" class="on-btn" data-on-accion="reintentar">Intentar de nuevo</button></div>';
  else if (!_on.skills.length) cuerpo = onCanalesHtml() + '<div class="on-vacio"><p>' + (_onWa() ? 'Todavía no hay Tráfico de WhatsApp de ORLANT por día.' : 'Todavía no hay Flujo de llamadas de entrada de ORLANT.') + '</p></div>';
  else cuerpo = onCanalesHtml() + onInboundHtml();
  host.innerHTML = '<div class="on-layout">' + nav + '<section class="on-main" aria-labelledby="on-h2"><h2 class="on-h2" id="on-h2">Tráfico inbound · ' + _onT().nombre + '</h2>' + cuerpo + '</section></div>';
  if (d && _on.skills.length) onDibujar();
}
// Selector de canal (como el HTML: «Llamadas» y «WhatsApp» arriba del tablero).
function onCanalesHtml() {
  return '<div class="on-canales" role="group" aria-label="Canal">' + [['call', 'Llamadas', 'i-phone'], ['wpp', 'WhatsApp', 'i-message-circle']].map(function (x) {
    var on = x[0] === _on.canal;
    return '<button type="button" class="on-canal' + (on ? ' on' : '') + '" data-on-canal="' + x[0] + '" aria-pressed="' + on + '">' + _onIcono(x[2]) + '<span>' + x[1] + '</span></button>';
  }).join('') + '</div>';
}

function onFiltrosHtml() {
  var f = _on.f, meses = onMesesDisponibles(), anios = onAnios(_on.datos);
  var todas = f.lineas.length === _on.skills.length, T0 = _onT();
  var lblLineas = todas ? T0.todas : !f.lineas.length ? 'Ninguna' : f.lineas.map(function (s) { return onNombreLinea(s, _on.canal); }).join(', ');
  var lineas = '<details class="on-dd" data-on-dd="lineas"' + (_on.abiertos.lineas ? ' open' : '') + '><summary>' + _onEsc(lblLineas) + '</summary><div class="on-dd-menu" role="group" aria-label="' + T0.lineas + '">' +
    '<label class="on-check"><input type="checkbox" data-on-linea="__todas"' + (todas ? ' checked' : '') + '> Seleccionar todas</label>' +
    _on.skills.map(function (s) {
      return '<label class="on-check"><input type="checkbox" data-on-linea="' + _onEsc(s) + '"' + (f.lineas.indexOf(s) !== -1 ? ' checked' : '') + '> <span class="on-punto" style="background:' + onColorLinea(s) + '"></span>' + _onEsc(onNombreLinea(s, _on.canal)) + '</label>';
    }).join('') + '</div></details>';
  var lblMeses = !f.meses.length ? 'Todos' : f.meses.length === 1 ? onMesTxt(f.meses[0]) : f.meses.length + ' meses';
  var mesesDd = '<details class="on-dd" data-on-dd="meses"' + (_on.abiertos.meses ? ' open' : '') + '><summary>' + _onEsc(lblMeses) + '</summary><div class="on-dd-menu" role="group" aria-label="Meses">' +
    '<label class="on-check"><input type="checkbox" data-on-mes="__todos"' + (!f.meses.length ? ' checked' : '') + '> Todos los meses</label>' +
    meses.map(function (m) { return '<label class="on-check"><input type="checkbox" data-on-mes="' + _onEsc(m) + '"' + (f.meses.indexOf(m) !== -1 ? ' checked' : '') + '> ' + _onEsc(onMesTxt(m)) + '</label>'; }).join('') + '</div></details>';
  var pool = _onFilas().filter(function (r) { return r.d.slice(0, 4) === f.anio && (!f.meses.length || f.meses.indexOf(r.d.slice(0, 7)) !== -1); });
  var opDias = f.meses.length === 1
    ? Object.keys(pool.reduce(function (o, r) { o[r.d] = 1; return o; }, {})).sort().map(function (x) { return [x, onDiaTxt(x)]; })
    : Object.keys(pool.reduce(function (o, r) { o[Number(r.d.slice(8))] = 1; return o; }, {})).map(Number).sort(function (a, b) { return a - b; }).map(function (x) { return [String(x), 'Día ' + x]; });
  var fechas = pool.map(function (r) { return r.d; }).sort();
  var min = fechas[0] || '', max = fechas[fechas.length - 1] || '';
  return '<div class="on-filtros" role="group" aria-label="Filtros">' +
    '<div class="on-campo"><span id="on-lbl-lineas">' + T0.linea + '</span>' + lineas + '</div>' +
    '<label class="on-campo"><span>Año</span><select id="on-anio">' + anios.slice().reverse().map(function (y) { return '<option value="' + _onEsc(y) + '"' + (y === f.anio ? ' selected' : '') + '>' + _onEsc(y) + '</option>'; }).join('') + '</select></label>' +
    '<div class="on-campo"><span>Mes</span>' + mesesDd + '</div>' +
    '<label class="on-campo"><span>Día</span><select id="on-dia"><option value="">Todos</option>' + opDias.map(function (x) { return '<option value="' + _onEsc(x[0]) + '"' + (x[0] === f.dia ? ' selected' : '') + '>' + _onEsc(x[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label class="on-campo"><span>Desde</span><input type="date" id="on-desde" value="' + _onEsc(f.desde) + '" min="' + _onEsc(min) + '" max="' + _onEsc(max) + '"></label>' +
    '<label class="on-campo"><span>Hasta</span><input type="date" id="on-hasta" value="' + _onEsc(f.hasta) + '" min="' + _onEsc(min) + '" max="' + _onEsc(max) + '"></label>' +
    '<button type="button" class="on-btn on-btn-sec" data-on-accion="limpiar">Limpiar</button>' +
    '</div>';
}
function onRapidosHtml() {
  if (_onWa()) return ''; // como el HTML: los botones rápidos son de las líneas de llamadas
  var g = onGrupoActivo(_on.f.lineas, _on.skills);
  var b = [['all', 'Todas', 'Todas las líneas'], ['3p', 'Línea 3P', 'Call Inbound Orlant 3P'], ['gen', 'Línea General', 'General + Regímenes Especiales']];
  return '<div class="on-rapidos" role="group" aria-label="Línea rápida">' + b.map(function (x) {
    return '<button type="button" class="on-rapido' + (g === x[0] ? ' on' : '') + '" aria-pressed="' + (g === x[0]) + '" data-on-grupo="' + x[0] + '"><b>' + x[1] + '</b><small>' + x[2] + '</small></button>';
  }).join('') + '</div>';
}

// Tarjetas (las 9 del HTML de Edwin, de cada canal).
function onKpis() {
  var k = _onWa() ? _onKpisWa() : _onKpisLlamadas();
  return '<div class="on-kpis">' + k.map(function (x) {
    var sel = x.k && _on.metrica === x.k;
    var cls = 'on-kpi' + (x.e ? ' on-kpi--' + x.e : '') + (x.na ? ' on-kpi--na' : '') + (sel ? ' sel' : '');
    var dentro = '<span class="on-kpi-valor">' + x.v + '</span><span class="on-kpi-label">' + _onEsc(x.n) + '</span><span class="on-kpi-nota">' + _onEsc(x.s) + '</span>';
    var tit = (x.t ? x.t + ' · ' : '') + 'Ver ' + x.n + ' por día';
    return x.k ? '<button type="button" class="' + cls + '" data-on-metrica="' + x.k + '" aria-pressed="' + !!sel + '" title="' + _onEsc(tit) + '">' + dentro + '</button>'
      : '<div class="' + cls + '"' + (x.t ? ' title="' + _onEsc(x.t) + '"' : '') + '>' + dentro + '</div>';
  }).join('') + '<button type="button" class="on-kpi on-kpi-mas" data-on-accion="vermas" aria-haspopup="dialog"><span class="on-kpi-valor" aria-hidden="true">+</span><span class="on-kpi-label">Ver más</span><span class="on-kpi-nota">Más indicadores</span></button></div>';
}
function _onCumple(ok, txt) { return txt + ' · ' + (ok ? 'Cumple' : 'No cumple'); }
function _onKpisWa() {
  var d = _on.datos, f = _on.f, rows = onFiltrarFlujo(d.wpp, f), A = onAgregar(rows);
  var W = onRespuesta(rows, d.wans), ag = onAgendasCdr(rows, d.motw, d.agendaCodigos), T = onTmoWa(rows, d.tmw), ase = onAsesoresWa(rows, d.motw, d.agw), O = onOcupacionWa(d.ocw, f);
  return [
    { k: 'i', v: onFmtN(A.i), n: 'Chats recibidos', s: 'Número de conversaciones' },
    W.n ? { k: 'rt', v: onFmtP(W.a / W.n * 100), n: 'Atendidas de 0 a 3 min', s: 'Tiempo de respuesta', t: onFmtN(W.a) + ' de ' + onFmtN(W.n) + ' chats atendidos con tiempo' }
      : { v: '—', n: 'Atendidas de 0 a 3 min', s: (d.wans || []).length ? 'Sin tiempos para la cola o el periodo' : 'Sin tiempos de respuesta', na: true },
    { k: 'pa', v: onFmtP(A.pa), n: 'Nivel de atención', s: 'Contestados ÷ recibidos' },
    ag != null && A.a ? { k: 'tag', v: onFmtP(ag / A.a * 100), n: 'Tasa de agenda', s: onFmtN(ag) + ' agendas ÷ ' + onFmtN(A.a) + ' atendidos' } : { v: '—', n: 'Tasa de agenda', s: 'Sin CDR de WhatsApp para la cola o el periodo', na: true },
    A.pb != null ? { k: 'pb', v: onFmtP(A.pb), n: 'Abandono', s: _onCumple(A.pb <= ON_METAS.pb, 'Meta máx. 5 %'), e: A.pb <= ON_METAS.pb ? 'ok' : 'mal' } : { v: '—', n: 'Abandono', s: 'Sin abandonados para la cola o el periodo', na: true },
    T && T.n ? { k: 'tmow', v: onFmtS(T.promedio), n: 'TMO / AHT', s: 'Tiempo del chat con el asesor', t: 'Promedio en ' + onFmtN(T.n) + ' chats de entrada' + (T.x ? ' · no incluye ' + onFmtN(T.x) + ' chats abiertos 24 h o más' : '') }
      : { v: '—', n: 'TMO / AHT', s: 'Sin CDR de WhatsApp para la cola o el periodo', na: true },
    A.asa != null ? { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta' } : { v: '—', n: 'ASA', s: 'Sin dato para el periodo', na: true },
    O ? { k: 'ocu', v: onFmtP(O.promedio), n: 'Ocupación', s: 'Chat abierto ÷ (conectado − auxiliares)', t: 'Tiempo con al menos un chat abierto (una sola vez aunque haya varios) ÷ (conectado − auxiliares)' }
      : { v: '—', n: 'Ocupación', s: 'Sin ocupación de WhatsApp para el periodo', na: true },
    ase != null ? { k: 'ase', v: onFmtN(ase), n: 'Número de asesores', s: 'Que tipificaron agendas (CDR)' } : { v: '—', n: 'Número de asesores', s: 'Sin CDR de WhatsApp para la cola o el periodo', na: true },
  ];
}
function _onKpisLlamadas() {
  var d = _on.datos, f = _on.f, rows = onFiltrarFlujo(d.call, f), A = onAgregar(rows);
  var ag = onAgendasCdr(rows, d.mot, d.agendaCodigos), ase = onAsesoresAgenda(rows, d.agd, f.lineas), O = onOcupacion(d.ocu, f);
  var cumple = _onCumple;
  var k = [
    { k: 'i', v: onFmtN(A.i), n: 'Llamadas recibidas', s: 'Número de llamadas' },
    { k: 'n20', v: onFmtP(A.n20), n: 'Nivel de servicio (20 s)', s: A.n20 == null ? 'Meta 80 %' : cumple(A.n20 >= ON_METAS.n20, 'Meta 80 %'), e: A.n20 == null ? null : A.n20 >= ON_METAS.n20 ? 'ok' : 'mal' },
    { k: 'pa', v: onFmtP(A.pa), n: 'Nivel de atención', s: 'Contestadas ÷ recibidas' },
    ag != null && A.a ? { k: 'tag', v: onFmtP(ag / A.a * 100), n: 'Tasa de agenda', s: onFmtN(ag) + ' agendas ÷ ' + onFmtN(A.a) + ' atendidas' } : { v: '—', n: 'Tasa de agenda', s: 'Sin CDR para la línea o el periodo', na: true },
    { k: 'pb', v: onFmtP(A.pb), n: 'Abandono', s: A.pb == null ? 'Meta máx. 5 %' : cumple(A.pb <= ON_METAS.pb, 'Meta máx. 5 %'), e: A.pb == null ? null : A.pb <= ON_METAS.pb ? 'ok' : 'mal' },
    A.aht != null ? { k: 'aht', v: onFmtM(A.aht), n: 'TMO / AHT (min)', s: 'Tiempo medio de operación' } : { v: '—', n: 'TMO / AHT (min)', s: 'Sin dato para el periodo', na: true },
    A.asa != null ? { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta' } : { v: '—', n: 'ASA', s: 'Sin dato para el periodo', na: true },
    O ? (function () {
      var e = onOcupacionEstado(O.promedio);
      return { k: 'ocu', v: onFmtP(O.promedio), n: 'Ocupación', s: 'Meta 75–85 % · ' + (e === 'meta' ? 'En meta' : e === 'bajo' ? 'Por debajo' : 'Por encima'), e: e === 'meta' ? 'ok' : 'alerta' };
    })() : { v: '—', n: 'Ocupación', s: 'Sin ocupación para el periodo', na: true },
    ase != null ? { k: 'ase', v: onFmtN(ase), n: 'Número de asesores', s: 'Que registraron agendas' } : { v: '—', n: 'Número de asesores', s: 'Sin agendas para la línea o el periodo', na: true },
  ];
  return k;
}

function onSeg(attr, opciones, actual, etiqueta) {
  return '<span class="on-seg" role="group" aria-label="' + _onEsc(etiqueta) + '">' + opciones.map(function (o) {
    return '<button type="button" ' + attr + '="' + _onEsc(o[0]) + '" class="' + (o[0] === actual ? 'on' : '') + '" aria-pressed="' + (o[0] === actual) + '">' + _onEsc(o[1]) + '</button>';
  }).join('') + '</span>';
}

// Tarjeta de la gráfica: flujo (por defecto) o el indicador elegido.
function onGraficaHtml() {
  var m = _on.metrica, d = _on.datos, f = _on.f, T0 = _onT(), wa = _onWa();
  var titulo = T0.flujo, sub = T0.ent + ' vs. ' + T0.ate.toLowerCase() + (wa ? ' · tiempo de respuesta en el detalle de cada día' : ' · nivel de servicio 20 s'), controles = '', cuerpo = '<div class="on-grafica-wrap"><canvas id="on-graf"></canvas></div>', pie = '';
  if (m === 'ocu' && wa) {
    var OW = onOcupacionWa(d.ocw, f);
    titulo = 'Ocupación WhatsApp por asesor'; sub = 'Tiempo con al menos un chat abierto ÷ (conectado − auxiliares) · todos los asesores, sin filtro de cola';
    if (!OW) cuerpo = '<p class="on-vacio">Sin ocupación de WhatsApp para el periodo.</p>';
    else {
      cuerpo = '<div class="on-grafica-wrap on-grafica-alta"><canvas id="on-graf"></canvas></div>';
      pie = onTabla(['Asesor', 'Ocupación', 'Días', 'Con chat abierto', 'Disponible'], OW.porAsesor.map(function (a) {
        return [_onEsc(a.agente), onFmtP(a.ocupacion), onFmtN(a.dias), onFmtHm(a.waSeg), onFmtHm(a.baseSeg)];
      }), 'Ocupación de WhatsApp por asesor') + '<p class="on-nota">Los chats que se cruzan cuentan una sola vez y nunca más que el tiempo disponible del día.</p>';
    }
  } else if (m === 'sim') {
    var r = onSimHtml(); titulo = r.titulo; sub = r.sub; controles = r.controles; cuerpo = r.cuerpo; pie = r.pie;
  } else if (m === 'ocu') {
    var O = onOcupacion(d.ocu, f);
    titulo = 'Ocupación por asesor'; sub = 'Σ ocupado ÷ Σ (conectado − auxiliares) · meta 75–85 % · todos los asesores, sin filtro de línea';
    if (!O) cuerpo = '<p class="on-vacio">Sin ocupación para el periodo.</p>';
    else {
      cuerpo = '<div class="on-grafica-wrap on-grafica-alta"><canvas id="on-graf"></canvas></div>';
      pie = onTabla(['Asesor', 'Ocupación', 'Estado', 'Días', 'Conectado', 'En llamada + ACW'], O.porAsesor.map(function (a) {
        var e = onOcupacionEstado(a.ocupacion);
        return [_onEsc(a.agente), onFmtP(a.ocupacion), '<span class="on-pill on-pill--' + (e === 'meta' ? 'ok' : 'alerta') + '">' + (e === 'meta' ? 'En meta' : e === 'bajo' ? 'Por debajo' : 'Por encima') + '</span>', onFmtN(a.dias), onFmtHm(a.loginSeg), onFmtHm(a.ocupadoSeg)];
      }), 'Ocupación por asesor');
    }
  } else if (m === 'acw') {
    var W = onAcw(d.ocu, f);
    titulo = 'ACW promedio por asesor'; sub = 'ACW ÷ llamadas (entrada y salida juntas) · todos los asesores, sin filtro de línea';
    if (!W) cuerpo = '<p class="on-vacio">Todavía no hay ACW guardado para este periodo. Se guarda desde el 10/12/2026 con la corrida de las 7:00 del día siguiente; los días anteriores no tienen este dato.</p>';
    else {
      cuerpo = '<div class="on-mini-kpis">' + [[onFmtSeg1(W.promedio), 'ACW promedio por llamada'], [onFmtHm(W.acwSeg), 'ACW total'], [onFmtN(W.llamadas), 'Llamadas (entrada + salida)'], [onFmtN(W.porAsesor.length), 'Asesores']].map(function (x) {
        return '<div><b>' + x[0] + '</b><span>' + _onEsc(x[1]) + '</span></div>'; }).join('') + '</div><div class="on-grafica-wrap on-grafica-alta"><canvas id="on-graf"></canvas></div>';
      pie = '<p class="on-nota">Con ACW guardado: ' + W.dias.length + (W.dias.length === 1 ? ' día' : ' días') + ' (' + onFechaLarga(W.dias[0]) + ' a ' + onFechaLarga(W.dias[W.dias.length - 1]) + '). Wolkvox no separa el ACW de entrada y de salida: el promedio incluye las dos.</p>';
    }
  } else if (m === 'talk') {
    var T = onTalk(d.mot, f, _on.talkMes);
    titulo = 'Talk promedio'; sub = 'CDR de llamadas de entrada (inbound y transferidas a la cola)';
    controles = onSeg('data-on-talk', [['dia', 'Por día'], ['mes', 'Por mes']], _on.talkMes ? 'mes' : 'dia', 'Agrupar');
    if (!T) cuerpo = '<p class="on-vacio">Sin CDR de llamadas para la línea o el periodo.</p>';
    else cuerpo = '<div class="on-mini-kpis"><div><b>' + onFmtM(T.promedio) + ' min</b><span>Talk promedio por llamada</span></div><div><b>' + onFmtN(T.llamadas) + '</b><span>Llamadas de entrada</span></div></div>' + cuerpo;
  } else if (m === 'mot') {
    titulo = wa ? 'Motivos de atención' : 'Motivo de llamadas';
    sub = wa ? 'Tipificación del CDR de WhatsApp de entrada (sin Confirmaciones) · los 10 primeros y «Otros»' : 'Tipificación del CDR de entrada · los 10 primeros y «Otros»';
    if (!wa && f.lineas.length > 1) controles = onSeg('data-on-motsub', [['all', 'Todo']].concat(f.lineas.map(function (s) { return [s, onNombreSkill(s).replace(/^Línea /, '')]; })), _on.motSub, 'Línea');
    var M = _onMotivosActuales();
    if (!M.total) cuerpo = '<p class="on-vacio">' + (wa ? 'No hay chats de entrada tipificados para los filtros elegidos (Confirmaciones no entra).' : 'No hay llamadas tipificadas para los filtros elegidos.') + '</p>';
    else {
      cuerpo = '<div class="on-mot"><div><div class="on-grafica-wrap on-grafica-dona"><canvas id="on-graf"></canvas></div></div><ul class="on-mot-lista">' + M.porciones.map(function (p, i) {
        var fila = '<span class="on-punto" style="background:' + onSerie(i) + '"></span><span class="on-mot-nombre">' + _onEsc(p.motivo) + '</span><b>' + onFmtN(p.n) + '</b><span class="on-mot-pct">' + onFmtP(p.pct) + '</span>';
        if (!p.otros) return '<li>' + fila + '</li>';
        return '<li><details><summary>' + fila + '</summary><ul class="on-mot-otros">' + p.otros.map(function (o) { return '<li><span class="on-mot-nombre">' + _onEsc(o.motivo) + '</span><b>' + onFmtN(o.n) + '</b><span class="on-mot-pct">' + onFmtP(o.n / M.total * 100) + '</span></li>'; }).join('') + '</ul></details></li>';
      }).join('') + '</ul></div><p class="on-nota">' + onFmtN(M.total) + (wa ? ' chats tipificados.' : ' llamadas tipificadas.') + '</p>';
    }
  } else if (m) {
    var key = m === 'rt' ? _on.rt : m;
    var X = onMetrica(key, _on.canal);
    titulo = (key === 'i' ? T0.rec : X.t) + ' por día'; sub = X.sub || '';
    if (m === 'rt') controles += onSeg('data-on-rt', [['r3', '0 a 3 min'], ['r35', '3 a 5 min'], ['r5', 'Más de 5 min']], _on.rt, 'Tiempo de respuesta');
    if (X.cant) controles += onSeg('data-on-unidad', [['p', '%'], ['n', 'Cantidad']], _on.unidad, 'Unidad');
    if (f.lineas.length > 1) controles += onSeg('data-on-vista', [['total', 'Total'], ['lineas', wa ? 'Por cola' : 'Por línea']], _on.porLinea ? 'lineas' : 'total', 'Vista');
    if (m === 'tmow') pie = _onNotaColas();
  }
  var volver = m ? '<button type="button" class="on-btn on-btn-sec" data-on-accion="volver">' + T0.volver + '</button>' : '';
  return '<div class="on-card on-grafica"><div class="on-card-head"><div><h3 class="on-h3">' + _onEsc(titulo) + '</h3><p class="on-sub">' + _onEsc(sub) + '</p></div><div class="on-card-ctrl">' + controles + volver + '</div></div>' + cuerpo + pie + '</div>';
}

// Motivos del canal (llamadas: la línea elegida en «Todo / 3P / …»; WhatsApp: las colas de entrada elegidas).
function _onMotivosActuales() {
  var d = _on.datos, f = _on.f;
  if (_onWa()) return onMotivos(d.motw, f, f.lineas);
  return onMotivos(d.mot, f, _on.motSub === 'all' || f.lineas.indexOf(_on.motSub) === -1 ? f.lineas : [_on.motSub]);
}
// Cuántos chats tienen su cola (TMO y chats abiertos al mismo tiempo cruzan el tramo de cada chat con su tipificación).
function _onNotaColas() {
  var c = _on.datos.chatsInfo;
  if (!c || !c.total) return '<p class="on-nota">Todavía no hay chats con el tiempo del asesor (sale de la misma descarga de la ocupación de WhatsApp).</p>';
  var con = c.total - c.sinCola;
  return '<p class="on-nota">Chats con la cola identificada: ' + onFmtN(con) + ' de ' + onFmtN(c.total) + ' (' + onFmtP(con / c.total * 100) + '). Los demás no tienen una tipificación del mismo asesor con la misma hora de cierre y no entran.</p>';
}
// «Chats abiertos al mismo tiempo» (Ver más de WhatsApp): se pide al servidor con las colas de entrada elegidas.
function _onColasSim() { return onOrdenColas(_on.f.lineas.filter(onColaEntrada)); }
var _onSimPedido = 0;
function _onPedirSim(colas) {
  var clave = colas.join('|'), mio = ++_onSimPedido;
  _on.simClave = clave; _on.sim = null; _on.simError = null; _on.simCargando = true;
  var listo = function () { if (_on.abierto && _on.metrica === 'sim') onRender(); };
  apiRequest('GET', '/orlant/nuevo/simultaneos?colas=' + encodeURIComponent(clave)).then(function (r) {
    if (mio !== _onSimPedido) return;
    _on.sim = r; _on.simCargando = false; listo();
  }, function (e) {
    if (mio !== _onSimPedido) return;
    _on.simError = e || new Error('Error'); _on.simCargando = false; listo();
  });
}
function onFmt1(v) { return v == null ? '—' : v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
function onSimHtml() {
  var colas = _onColasSim(), todas = _on.skills.filter(onColaEntrada);
  var r = { titulo: 'Chats abiertos al mismo tiempo', controles: onSeg('data-on-sim', [['dia', 'Por día'], ['mes', 'Por mes']], _on.simMes ? 'mes' : 'dia', 'Agrupar'), pie: '' };
  r.sub = (colas.length && colas.length === todas.length ? 'Todas las colas de entrada' : colas.map(onNombreCola).join(' + ') || 'Ninguna cola de entrada') + ' · CDR de WhatsApp';
  var clave = colas.join('|');
  if (!colas.length) { r.cuerpo = '<p class="on-vacio">Elige al menos una cola de entrada (Confirmaciones no entra).</p>'; return r; }
  if (_on.simClave !== clave) _onPedirSim(colas);
  if (_on.simCargando) { r.cuerpo = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Calculando…</div>'; return r; }
  if (_on.simError) { r.cuerpo = '<div class="on-vacio" role="alert"><p>No se pudo calcular: ' + _onEsc(_on.simError.message) + '</p><button type="button" class="on-btn" data-on-accion="sim-reintentar">Intentar de nuevo</button></div>'; return r; }
  var S = onSimultaneos(_on.sim, _on.f, _on.simMes);
  if (!S) { r.cuerpo = '<p class="on-vacio">No hay chats con tiempo de asesor para los filtros elegidos.</p>'; r.pie = _onNotaColas(); return r; }
  r.cuerpo = '<div class="on-mini-kpis">' + [[onFmt1(S.promedio), 'Promedio de chats abiertos al mismo tiempo'], [onFmtN(S.maximo), 'Máximo · ' + S.maxAsesor + ' (' + onFechaLarga(S.maxDia) + ')'], [onFmtN(S.porAsesor.length), 'Asesores'], [onFmtN(S.chats), 'Chats incluidos']].map(function (x) {
    return '<div><b>' + x[0] + '</b><span>' + _onEsc(x[1]) + '</span></div>'; }).join('') + '</div>' +
    '<h4 class="on-h4">Promedio ' + (_on.simMes ? 'por mes' : 'por día') + '</h4><div class="on-grafica-wrap"><canvas id="on-graf"></canvas></div>' +
    '<h4 class="on-h4">Por asesor <small>promedio (barra) y máximo (punto) en el periodo</small></h4><div class="on-grafica-wrap on-grafica-alta"><canvas id="on-graf2"></canvas></div>';
  r.pie = onTabla(['Asesor', 'Promedio', 'Máximo', 'Día del máximo', 'Tiempo con al menos 1 chat'], S.porAsesor.map(function (a) {
    return [_onEsc(a.agente), onFmt1(a.promedio), onFmtN(a.maximo), onFechaLarga(a.maxDia), onFmtHm(a.segundos)];
  }), 'Chats abiertos al mismo tiempo por asesor') +
    '<p class="on-nota">Se cuentan los chats abiertos a nombre del asesor, aunque no los esté atendiendo en ese momento. Promedio = mientras tiene al menos un chat abierto. No entran los chats abiertos 24 h o más.</p>' + _onNotaColas();
  return r;
}

function onTabla(cab, filas, etiqueta, extra) {
  return '<div class="on-tabla-wrap"><table class="on-tabla"' + (etiqueta ? ' aria-label="' + _onEsc(etiqueta) + '"' : '') + '><thead><tr>' + cab.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
    (filas.length ? filas.map(function (r) { return '<tr>' + r.map(function (c, i) { return i === 0 ? '<th scope="row">' + c + '</th>' : '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + cab.length + '">Sin datos</td></tr>') +
    '</tbody>' + (extra || '') + '</table></div>';
}

var ON_COLS = [['d', 'Fecha'], ['nombre', 'Línea'], ['i', 'Entrantes'], ['a', 'Atendidas'], ['b', 'Abandonadas'], ['pb', '% Aband.'], ['n10', 'NS 10 s'], ['n20', 'NS 20 s'], ['n30', 'NS 30 s'], ['asa', 'ASA'], ['ata', 'ATA'], ['aht', 'AHT']];
function _onCols() {
  var T0 = _onT();
  return ON_COLS.map(function (c) { return c[0] === 'nombre' ? [c[0], T0.linea] : c[0] === 'i' ? [c[0], T0.ent] : c[0] === 'a' ? [c[0], T0.ate] : c[0] === 'b' ? [c[0], T0.aba] : c; });
}
function onPill(v, ok) { return v == null ? '—' : '<span class="on-pill on-pill--' + (ok ? 'ok' : 'mal') + '">' + onFmtP(v) + '</span>'; }
function onCeldas(x) {
  return [onDiaTxt(x.d), '<span class="on-punto" style="background:' + onColorLinea(x.s) + '"></span>' + _onEsc(x.nombre), onFmtN(x.i), onFmtN(x.a), onFmtN(x.b),
    onPill(x.pb, x.pb != null && x.pb <= ON_METAS.pb), onFmtP(x.n10), onPill(x.n20, x.n20 != null && x.n20 >= ON_METAS.n20), onFmtP(x.n30),
    x.asa ? onFmtS(x.asa) : '—', x.ata ? onFmtM(x.ata) : '—', x.aht ? onFmtM(x.aht) : '—'];
}
function onDetalleHtml() {
  var rows = onFiltrarFlujo(_onFilas(), _on.f), o = _on.orden, cols = _onCols(), T0 = _onT();
  var filas = onDetalle(rows, o, _on.canal);
  var A = onAgregar(rows);
  var cab = cols.map(function (c) {
    var activo = o.k === c[0];
    return '<button type="button" class="on-orden" data-on-orden="' + c[0] + '" aria-label="Ordenar por ' + c[1] + '">' + c[1] + (activo ? (o.dir > 0 ? ' ▲' : ' ▼') : '') + '</button>';
  });
  var total = '<tfoot><tr><th scope="row">Total</th><td>' + _onEsc(A.dias + (A.dias === 1 ? ' día' : ' días')) + '</td><td>' + onFmtN(A.i) + '</td><td>' + onFmtN(A.a) + '</td><td>' + onFmtN(A.b) + '</td><td>' + onPill(A.pb, A.pb != null && A.pb <= ON_METAS.pb) + '</td><td>' + onFmtP(A.n10) + '</td><td>' + onPill(A.n20, A.n20 != null && A.n20 >= ON_METAS.n20) + '</td><td>' + onFmtP(A.n30) + '</td><td>' + onFmtS(A.asa) + '</td><td>' + onFmtM(A.ata) + '</td><td>' + onFmtM(A.aht) + '</td></tr></tfoot>';
  var thead = '<thead><tr>' + cab.map(function (c, i) { var k = cols[i][0]; return '<th scope="col"' + (o.k === k ? ' aria-sort="' + (o.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + c + '</th>'; }).join('') + '</tr></thead>';
  var body = '<tbody>' + (filas.length ? filas.map(function (x) { var c = onCeldas(x); return '<tr><th scope="row">' + c[0] + '</th>' + c.slice(1).map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + ON_COLS.length + '">Sin datos para los filtros elegidos.</td></tr>') + '</tbody>';
  return '<div class="on-card"><div class="on-card-head"><div><h3 class="on-h3">Detalle por día</h3><p class="on-sub">' + onFmtN(filas.length) + ' filas · una por día y ' + T0.linea.toLowerCase() + '</p></div><div class="on-card-ctrl"><button type="button" class="on-btn on-btn-sec" data-on-accion="excel">' + _onIcono('i-download') + ' Excel</button></div></div>' +
    '<div class="on-tabla-wrap"><table class="on-tabla on-tabla-detalle" aria-label="Detalle por día y ' + T0.linea.toLowerCase() + '">' + thead + body + total + '</table></div></div>';
}

function onInboundHtml() {
  var d = _on.datos, T0 = _onT();
  var hasta = _onFilas().reduce(function (m, r) { return r.d > m ? r.d : m; }, '');
  var soloMes = _onWa() && d.wppSoloMes && d.wppSoloMes.length ? ' ' + d.wppSoloMes.map(onMesTxt).join(', ') + (d.wppSoloMes.length === 1 ? ' solo tiene' : ' solo tienen') + ' el total del mes (carga manual): no se puede ver por día y no entra.' : '';
  var aviso = '<p class="on-nota">Datos del ' + T0.fuente + ' hasta el ' + _onEsc(onFechaLarga(hasta)) + '. Se actualiza solo con la corrida de las 7:00 (día anterior).' + _onEsc(soloMes) + (d.seudonimos ? ' Los asesores se muestran como «Asesor N».' : '') + '</p>';
  return aviso + onFiltrosHtml() + onRapidosHtml() + onKpis() + onGraficaHtml() + onDetalleHtml() + onVerMasDialogo();
}

// «Ver más»: los indicadores que no van en las tarjetas (como el HTML).
function onVerMasDialogo() {
  var d = _on.datos, f = _on.f, items;
  if (_onWa()) {
    var MW = onMotivos(d.motw, f, f.lineas);
    var S = _on.sim && _on.simClave === _onColasSim().join('|') ? onSimultaneos(_on.sim, f, false) : null;
    items = [
      ['mot', 'i-chart-column', 'Motivos de atención', MW.total ? onFmtN(MW.total) + ' chats de entrada tipificados' : 'Sin chats tipificados'],
      ['sim', 'i-message-circle', 'Chats abiertos al mismo tiempo', S ? onFmt1(S.promedio) + ' en promedio por asesor · máx. ' + onFmtN(S.maximo) : 'Promedio y máximo por asesor'],
    ];
  } else {
    var M = onMotivos(d.mot, f, f.lineas), W = onAcw(d.ocu, f), T = onTalk(d.mot, f, false);
    items = [
      ['mot', 'i-chart-column', 'Motivo de llamadas', M.total ? onFmtN(M.total) + ' llamadas tipificadas' : 'Sin llamadas tipificadas'],
      ['acw', 'i-gauge', 'ACW promedio', W ? onFmtSeg1(W.promedio) + ' por llamada (entrada + salida)' : 'Se guarda desde el 10/12/2026'],
      ['talk', 'i-history', 'Talk promedio', T ? onFmtM(T.promedio) + ' min por llamada de entrada' : 'Sin datos de talk'],
    ];
  }
  return '<dialog class="on-dlg" id="on-vermas-dlg" aria-labelledby="on-vermas-tit"><div class="on-dlg-head"><h3 id="on-vermas-tit">Más indicadores' + (_onWa() ? ' · WhatsApp' : '') + '</h3><button type="button" class="on-btn on-btn-sec" data-on-accion="cerrar-vermas" aria-label="Cerrar">✕</button></div>' +
    '<div class="on-dlg-items">' + items.map(function (x) {
      return '<button type="button" class="on-dlg-item" data-on-metrica="' + x[0] + '">' + _onIcono(x[1]) + '<span><b>' + _onEsc(x[2]) + '</b><small>' + _onEsc(x[3]) + '</small></span></button>';
    }).join('') + '</div></dialog>';
}

// ── Gráficas (Chart.js, como el resto de la plataforma) ──
function _onOpciones() {
  var o = (typeof lo === 'function') ? lo() : { responsive: true, maintainAspectRatio: false, plugins: {}, scales: { x: {}, y: {} } };
  o.maintainAspectRatio = false;
  if (o.plugins && o.plugins.datalabels) o.plugins.datalabels.display = false;
  return o;
}
function _onChart(cfg) {
  if (typeof _gdChart === 'function') _gdChart('on-graf', cfg);
  else if (typeof Chart !== 'undefined' && document.getElementById('on-graf')) new Chart(document.getElementById('on-graf'), cfg);
}
function onFmtTipo(tipo, v) { return v == null ? '—' : tipo === 'p' ? onFmtP(v) : tipo === 't' ? onFmtM(v) : onFmtN(v); }
function onDibujar() {
  if (!document.getElementById('on-graf')) return;
  var m = _on.metrica, d = _on.datos, f = _on.f, o = _onOpciones(), wa = _onWa(), T0 = _onT();
  var tick = (typeof CHART_TICK !== 'undefined') ? CHART_TICK : undefined;
  if (!m && wa) {
    // WhatsApp: recibidos y atendidos por día; el tiempo de respuesta y los abandonados, en el detalle de cada día.
    var rw = onFiltrarFlujo(d.wpp, f);
    var dw = Object.keys(rw.reduce(function (x, r) { x[r.d] = 1; return x; }, {})).sort();
    var pw = dw.map(function (x) { var del = rw.filter(function (r) { return r.d === x; }); return { A: onAgregar(del), W: onRespuesta(del, d.wans) }; });
    o.scales.y.beginAtZero = true; o.scales.y.title = { display: true, text: T0.unidad };
    o.plugins.tooltip = { callbacks: {
      label: function (c) { return c.dataset.label + ': ' + onFmtN(c.parsed.y); },
      afterBody: function (it) {
        var x = pw[it[0].dataIndex], l = [];
        if (x.A.b != null) l.push('Abandonados: ' + onFmtN(x.A.b));
        if (x.W.n) l.push('0 a 3 min: ' + onFmtP(x.W.a / x.W.n * 100) + ' · 3 a 5 min: ' + onFmtP(x.W.b / x.W.n * 100) + ' · más de 5 min: ' + onFmtP(x.W.c / x.W.n * 100));
        return l;
      },
    } };
    _onChart({ type: 'bar', data: { labels: dw.map(onDiaTxt), datasets: [
      { label: T0.ent, data: pw.map(function (x) { return x.A.i; }), backgroundColor: onSerie(0), maxBarThickness: 28 },
      { label: T0.ate, data: pw.map(function (x) { return x.A.a; }), backgroundColor: onSerie(1), maxBarThickness: 28 },
    ] }, options: o });
    return;
  }
  if (!m) {
    var rows = onFiltrarFlujo(d.call, f);
    var dias = Object.keys(rows.reduce(function (x, r) { x[r.d] = 1; return x; }, {})).sort();
    var por = dias.map(function (x) { return onAgregar(rows.filter(function (r) { return r.d === x; })); });
    o.scales.y.beginAtZero = true; o.scales.y.title = { display: true, text: 'Llamadas' };
    o.scales.y1 = { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false }, ticks: { color: tick, callback: function (v) { return v + ' %'; } }, title: { display: true, text: 'NS 20 s' } };
    o.plugins.tooltip = { callbacks: { label: function (c) { return c.dataset.label + ': ' + (c.dataset.yAxisID === 'y1' ? onFmtP(c.parsed.y) : onFmtN(c.parsed.y)); } } };
    var ds = [
      { type: 'bar', label: 'Entrantes', data: por.map(function (a) { return a.i; }), backgroundColor: onSerie(0), yAxisID: 'y', order: 2, maxBarThickness: 28 },
      { type: 'bar', label: 'Atendidas', data: por.map(function (a) { return a.a; }), backgroundColor: onSerie(1), yAxisID: 'y', order: 2, maxBarThickness: 28 },
      { type: 'line', label: 'NS 20 s', data: por.map(function (a) { return a.n20 == null ? null : Math.round(a.n20 * 10) / 10; }), borderColor: onSerie(2), backgroundColor: onSerie(2), yAxisID: 'y1', tension: 0.25, spanGaps: true, order: 1, pointRadius: 3 },
    ];
    if (typeof datasetMeta === 'function') ds.push(datasetMeta(ON_METAS.n20, 'Meta 80 %', dias.length, 'y1'));
    _onChart({ type: 'bar', data: { labels: dias.map(onDiaTxt), datasets: ds }, options: o });
    return;
  }
  if (m === 'sim') { _onDibujarSim(); return; }
  if (m === 'ocu' || m === 'acw') {
    var esOcu = m === 'ocu';
    var lista = esOcu ? ((wa ? onOcupacionWa(d.ocw, f) : onOcupacion(d.ocu, f)) || { porAsesor: [] }).porAsesor : (onAcw(d.ocu, f) || { porAsesor: [] }).porAsesor;
    var vals = lista.map(function (a) { return Math.round((esOcu ? a.ocupacion : a.promedio) * 10) / 10; });
    o.indexAxis = 'x'; o.scales.y.beginAtZero = true;
    o.scales.y.ticks = Object.assign({}, o.scales.y.ticks, { callback: function (v) { return esOcu ? v + ' %' : v + ' s'; } });
    o.plugins.legend = { display: false };
    o.plugins.tooltip = { callbacks: { label: function (c) { return esOcu ? (wa ? 'Ocupación WhatsApp: ' : 'Ocupación: ') + onFmtP(c.parsed.y) : 'ACW promedio: ' + onFmtSeg1(c.parsed.y); } } };
    var dsA = [{ type: 'bar', label: esOcu ? 'Ocupación' : 'ACW promedio', data: vals, backgroundColor: onSerie(esOcu ? 0 : 1), maxBarThickness: 36 }];
    if (esOcu && !wa && typeof datasetMeta === 'function') { dsA.push(datasetMeta(ON_METAS.ocuMin, 'Meta 75 %', vals.length)); dsA.push(datasetMeta(ON_METAS.ocuMax, 'Meta 85 %', vals.length)); }
    _onChart({ type: 'bar', data: { labels: lista.map(function (a) { return a.agente; }), datasets: dsA }, options: o });
    return;
  }
  if (m === 'talk') {
    var T = onTalk(d.mot, f, _on.talkMes);
    if (!T) return;
    o.scales.y.beginAtZero = true;
    o.scales.y.ticks = Object.assign({}, o.scales.y.ticks, { callback: function (v) { return onFmtM(v); } });
    o.plugins.legend = { display: false };
    o.plugins.tooltip = { callbacks: { label: function (c) { return 'Talk promedio: ' + onFmtM(c.parsed.y) + ' min'; } } };
    _onChart({ type: 'line', data: { labels: T.serie.map(function (x) { return _on.talkMes ? onMesTxt(x.periodo) : onDiaTxt(x.periodo); }), datasets: [{ label: 'Talk promedio', data: T.serie.map(function (x) { return x.promedio == null ? null : Math.round(x.promedio); }), borderColor: onSerie(0), backgroundColor: onSerie(0), tension: 0.25, spanGaps: true, pointRadius: 3 }] }, options: o });
    return;
  }
  if (m === 'mot') {
    var M = _onMotivosActuales();
    if (!M.total) return;
    var od = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, datalabels: { display: false }, tooltip: { callbacks: { label: function (c) { var p = M.porciones[c.dataIndex]; return p.motivo + ': ' + onFmtN(p.n) + ' (' + onFmtP(p.pct) + ')'; } } } } };
    _onChart({ type: 'doughnut', data: { labels: M.porciones.map(function (p) { return p.motivo; }), datasets: [{ data: M.porciones.map(function (p) { return p.n; }), backgroundColor: M.porciones.map(function (p, i) { return onSerie(i); }), borderWidth: 1 }] }, options: od });
    return;
  }
  var key = m === 'rt' ? _on.rt : m;
  var X = onMetrica(key, _on.canal);
  var unidad = X.cant ? _on.unidad : 'p';
  var S = onSerieMetrica(key, d, f, _on.porLinea && f.lineas.length > 1, unidad, _on.canal);
  var tipo = unidad === 'n' ? 'n' : X.tipo;
  o.scales.y.beginAtZero = true;
  o.scales.y.ticks = Object.assign({}, o.scales.y.ticks, { callback: function (v) { return onFmtTipo(tipo, v); } });
  o.plugins.tooltip = { callbacks: { label: function (c) { return c.dataset.label + ': ' + onFmtTipo(tipo, c.parsed.y); } } };
  // Por línea o cola: una que no tiene ningún dato del indicador (p. ej. Confirmaciones sin tiempos de respuesta) no se dibuja.
  var grupos = S.grupos.length > 1 ? S.grupos.filter(function (g) { return g.valores.some(function (v) { return v != null; }); }) : S.grupos;
  var dsM = grupos.map(function (g, i) {
    var color = g.clave === 'total' ? onSerie(0) : onColorLinea(g.clave);
    return { type: 'line', label: g.nombre, data: g.valores.map(function (v) { return v == null ? null : Math.round(v * 10) / 10; }), borderColor: color, backgroundColor: color, tension: 0.25, spanGaps: true, pointRadius: 3 };
  });
  if (X.meta && tipo === 'p' && typeof datasetMeta === 'function') dsM.push(datasetMeta(X.meta, (key === 'pb' ? 'Meta máx. ' : 'Meta ') + X.meta + ' %', S.dias.length));
  _onChart({ type: 'line', data: { labels: S.dias.map(onDiaTxt), datasets: dsM }, options: o });
}
// Las dos gráficas de «Chats abiertos al mismo tiempo»: promedio por día (o mes) y, por asesor, promedio y máximo.
function _onDibujarSim() {
  var S = onSimultaneos(_on.sim, _on.f, _on.simMes);
  if (!S) return;
  var o = _onOpciones();
  o.scales.y.beginAtZero = true;
  o.plugins.legend = { display: false };
  o.plugins.tooltip = { callbacks: { label: function (c) { var x = S.serie[c.dataIndex]; return ['Promedio al mismo tiempo: ' + onFmt1(x.promedio), 'Máximo: ' + onFmtN(x.maximo) + ' (' + x.maxAsesor + ')']; } } };
  _onChart({ type: 'line', data: { labels: S.serie.map(function (x) { return _on.simMes ? onMesTxt(x.periodo) : onDiaTxt(x.periodo); }), datasets: [{ label: 'Promedio de chats abiertos al mismo tiempo', data: S.serie.map(function (x) { return Math.round(x.promedio * 10) / 10; }), borderColor: onSerie(0), backgroundColor: onSerie(0), tension: 0.25, spanGaps: true, pointRadius: 3 }] }, options: o });
  var o2 = _onOpciones();
  o2.scales.y.beginAtZero = true;
  o2.plugins.tooltip = { callbacks: { label: function (c) { var a = S.porAsesor[c.dataIndex]; return c.datasetIndex === 0 ? 'Promedio: ' + onFmt1(a.promedio) : 'Máximo: ' + onFmtN(a.maximo) + ' (' + onFechaLarga(a.maxDia) + ')'; } } };
  var cfg2 = { type: 'bar', data: { labels: S.porAsesor.map(function (a) { return a.agente; }), datasets: [
    { type: 'bar', label: 'Promedio', data: S.porAsesor.map(function (a) { return Math.round(a.promedio * 10) / 10; }), backgroundColor: onSerie(0), maxBarThickness: 36, order: 2 },
    { type: 'line', label: 'Máximo', data: S.porAsesor.map(function (a) { return a.maximo; }), showLine: false, borderColor: onSerie(2), backgroundColor: onSerie(2), pointRadius: 5, pointHoverRadius: 7, order: 1 },
  ] }, options: o2 };
  if (typeof _gdChart === 'function') _gdChart('on-graf2', cfg2);
  else if (typeof Chart !== 'undefined' && document.getElementById('on-graf2')) new Chart(document.getElementById('on-graf2'), cfg2);
}

// ── Excel de la tabla de detalle ──
function onExcel() {
  if (!_on.datos || typeof XLSX === 'undefined') { if (typeof showToast === 'function') showToast('No se pudo generar el Excel'); return; }
  var r1 = function (v) { return v == null ? '' : Math.round(v * 10) / 10; };
  var T0 = _onT(), wa = _onWa();
  var filas = onDetalle(onFiltrarFlujo(_onFilas(), _on.f), _on.orden, _on.canal).map(function (x) {
    var o = { Fecha: x.d };
    o[T0.linea] = x.nombre; o[wa ? 'Cola de Wolkvox' : 'Skill'] = x.s; o[T0.ent] = x.i; o[T0.ate] = x.a; o[T0.aba] = x.b == null ? '' : x.b;
    o['% Abandono'] = r1(x.pb); o['NS 10 s (%)'] = r1(x.n10); o['NS 20 s (%)'] = r1(x.n20); o['NS 30 s (%)'] = r1(x.n30); o['ASA (s)'] = r1(x.asa); o['ATA (s)'] = r1(x.ata); o['AHT (s)'] = r1(x.aht);
    return o;
  });
  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas.length ? filas : [{ Aviso: 'Sin datos para los filtros elegidos' }]), 'Detalle por dia');
  XLSX.writeFile(wb, T0.excel);
}

// ── Eventos ──
function _onCambiarFiltro(fn) { fn(_on.f); onRender(); }
function _onEventos(host) {
  host.addEventListener('toggle', function (ev) {
    var t = ev.target; if (t && t.dataset && t.dataset.onDd) _on.abiertos[t.dataset.onDd] = t.open;
  }, true);
  host.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || !host.contains(b)) return;
    var ds = b.dataset;
    if (ds.onSeccion) { _on.seccion = ds.onSeccion; onRender(); return; }
    if (ds.onCanal) { onCambiarCanal(ds.onCanal); _onFocoDe(_onSel('data-on-canal', ds.onCanal)); return; }
    if (ds.onRt) { _on.rt = ds.onRt; onRender(); _onFocoDe(_onSel('data-on-rt', ds.onRt)); return; }
    if (ds.onSim) { _on.simMes = ds.onSim === 'mes'; onRender(); _onFocoDe(_onSel('data-on-sim', ds.onSim)); return; }
    if (ds.onGrupo) { _on.f.lineas = onSkillsDeGrupo(ds.onGrupo, _on.skills); _on.motSub = 'all'; onRender(); return; }
    if (ds.onMetrica) {
      var dlg = document.getElementById('on-vermas-dlg'); if (dlg && dlg.open) dlg.close();
      _on.metrica = _on.metrica === ds.onMetrica ? null : ds.onMetrica; onRender();
      var g = host.querySelector('.on-grafica'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (ds.onUnidad) { _on.unidad = ds.onUnidad; onRender(); return; }
    if (ds.onVista) { _on.porLinea = ds.onVista === 'lineas'; onRender(); return; }
    if (ds.onTalk) { _on.talkMes = ds.onTalk === 'mes'; onRender(); return; }
    if (ds.onMotsub) { _on.motSub = ds.onMotsub; onRender(); return; }
    if (ds.onOrden) { var k = ds.onOrden; _on.orden = { k: k, dir: _on.orden.k === k ? -_on.orden.dir : 1 }; onRender(); var nb = host.querySelector(_onSel('data-on-orden', k)); if (nb) nb.focus(); return; }
    switch (ds.onAccion) {
      case 'reintentar': onCargar(); break;
      case 'sim-reintentar': _on.simClave = ''; onRender(); break;
      case 'limpiar': _onCambiarFiltro(function (f) { f.lineas = _on.skills.slice(); f.meses = []; f.dia = ''; f.desde = ''; f.hasta = ''; }); break;
      case 'volver': _on.metrica = null; onRender(); break;
      case 'excel': onExcel(); break;
      case 'vermas': { var d = document.getElementById('on-vermas-dlg'); if (d && d.showModal) d.showModal(); break; }
      case 'cerrar-vermas': { var d2 = document.getElementById('on-vermas-dlg'); if (d2) d2.close(); break; }
      default: break;
    }
  });
  host.addEventListener('change', function (ev) {
    var t = ev.target, ds = t.dataset || {};
    if (ds.onLinea !== undefined) {
      _onCambiarFiltro(function (f) {
        if (ds.onLinea === '__todas') f.lineas = f.lineas.length === _on.skills.length ? [] : _on.skills.slice();
        else if (t.checked) f.lineas = _onOrden(f.lineas.concat([ds.onLinea])); else f.lineas = f.lineas.filter(function (s) { return s !== ds.onLinea; });
      });
      _onFocoDe(_onSel('data-on-linea', ds.onLinea));
      return;
    }
    if (ds.onMes !== undefined) {
      _onCambiarFiltro(function (f) {
        if (ds.onMes === '__todos') f.meses = []; else if (t.checked) f.meses = f.meses.concat([ds.onMes]).sort(); else f.meses = f.meses.filter(function (m) { return m !== ds.onMes; });
        f.dia = '';
      });
      _onFocoDe(_onSel('data-on-mes', ds.onMes));
      return;
    }
    if (t.id === 'on-anio') { _onCambiarFiltro(function (f) { f.anio = t.value; f.meses = []; f.dia = ''; f.desde = ''; f.hasta = ''; }); _onFocoDe('#on-anio'); }
    else if (t.id === 'on-dia') { _onCambiarFiltro(function (f) { f.dia = t.value; }); _onFocoDe('#on-dia'); }
    else if (t.id === 'on-desde') { _onCambiarFiltro(function (f) { f.desde = t.value; }); _onFocoDe('#on-desde'); }
    else if (t.id === 'on-hasta') { _onCambiarFiltro(function (f) { f.hasta = t.value; }); _onFocoDe('#on-hasta'); }
  });
}
// Selector de atributo con el valor escapado (los nombres de skill llegan de Wolkvox).
function _onSel(attr, v) { return '[' + attr + '="' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(v)) : String(v).replace(/["\\]/g, '\\$&')) + '"]'; }
// Después de volver a pintar, el foco vuelve al control que se usó (teclado y lector de pantalla).
function _onFocoDe(sel) { var el = document.querySelector('#on-host ' + sel); if (el) el.focus(); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { onPintarBotonNuevo: onPintarBotonNuevo, onMesTxt: onMesTxt, onDiaTxt: onDiaTxt, onSeg: onSeg, _onSel: _onSel, ON_TXT: ON_TXT };
}
