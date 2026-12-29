// orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026): el tablero de Edwin
// (Plataforma_Llamadas_Orlant.html) dentro de la plataforma. Se abre con el botón «Nuevo» del tablero de ORLANT y lo
// ven los mismos que ven ORLANT (el servidor lo exige: /api/orlant/nuevo/datos). Cálculos en orlant-nuevo-logic.js.
// Solo datos reales: la API de las 7:00 y lo cargado a mano.
// Fase 2: el canal WhatsApp. Fase 3: la sección «Agendas» y, en «Ver más» de llamadas, Inasistencia y Citas asistidas.
// Fase 4: la sección «Calidad» (la pestaña Calidad de ORLANT). El HTML de Edwin no la tiene; se queda al final del menú por
// pedido del usuario (10/12/2026), con las mismas gráficas de su HTML.
// Revisión visual de Edwin (10/12/2026, «la visual no se respeta»): se ve TAL CUAL su HTML — el mismo orden (canal,
// filtros, botones de línea, 9 tarjetas y «Ver más», una sola tarjeta de gráfica y nada debajo), las mismas gráficas
// (SVG de orlant-nuevo-svg.js, con sus ejes y escalas) y la misma ventana «Más indicadores». De la plataforma quedan
// el logo y la paleta. El tablero abre en el último mes con datos: con todos los meses la gráfica por día se volvía
// una franja «infinita» (su HTML trae un solo mes).
// Desde el 10/12 (cambio del usuario) el cliente ve el nombre real de los asesores en todas las secciones.
'use strict';

var ON_SECCIONES = [
  { key: 'inbound', label: 'Tráfico Inbound', ico: '📞' },
  // 18/12/2026 (pedido del usuario, para el 21/12): «Servicio Inbound» (onServicioHtml). Aproximados con la tipificación;
  // contención y recontacto en 24 h, «Pendiente» hasta que Jhojan los defina (docs/plan-orlant-servicio-inbound.md).
  { key: 'servicio', label: 'Servicio Inbound', ico: '🛎️' },
  // 24/12/2026: Llamadas únicas, la salida y el Flujo por hora de MOBILIZE (orlant-nuevo-mobilize-mas.js), con sus propios datos.
  { key: 'unicas', label: 'Llamadas únicas', ico: '1️⃣' },
  { key: 'salidas', label: 'Tráfico Outbound', ico: '📤' },
  { key: 'horas', label: 'Flujo por hora', ico: '🕒' },
  // Su Tipificación (solo llamadas) y su Encuesta de satisfacción (orlant-nuevo-mobilize-encuesta.js).
  { key: 'tipllam', label: 'Tipificación', ico: '🏷️' },
  { key: 'encuesta', label: 'Encuesta', ico: '⭐' },
  { key: 'tipcdr', label: 'Tipificación', ico: '🏷️' }, // la de Infondo y Clínica Bivett (28/12/2026, orlant-nuevo-basico.js)
  // 15/12 (Edwin): llamadas y chats de salida (orlant-nuevo-salida.js), entre Inbound y Agendas como en su HTML.
  { key: 'outbound', label: 'Tráfico Outbound', ico: '📤' },
  // 23/12/2026: las de Clínica Aurora, con sus propios datos (orlant-nuevo-aurora.js y orlant-nuevo-aurora-mas.js), en el orden de su tablero.
  { key: 'ttrafico', label: 'Total tráfico', ico: '📊' },
  { key: 'agendas', label: 'Agendas', ico: '📅' },
  { key: 'agbases', label: 'Agendas', ico: '📅' },
  { key: 'tipif', label: 'Tipificación', ico: '🏷️' },
  { key: 'inaesp', label: 'Inasistencia', ico: '🚫' },
  { key: 'encuestas', label: 'Encuestas', ico: '⭐' },
  { key: 'calidad', label: 'Calidad', ico: '✅' },
  { key: 'errores', label: 'Errores', ico: '⚠️' },
  { key: 'lineasint', label: 'Gestión líneas internas', ico: '☎️' },
  // 23/12 (Edwin): una sola entrada con cuatro pestañas arriba (ON_MODULOS): la STA (11/12, orlant-nuevo-sta.js), Inasistencia,
  // Ordenamiento 3P y Gestión correo (22/12, orlant-totales.js). Cada pestaña sale para quien tiene permiso, aunque no tenga datos («Aún no
  // hay base cargada»).
  { key: 'proactivas', label: 'STA y gestiones proactivas', ico: '📋' },
  // 14/12 (reunión con Edwin): «Equidad profesionales», la misma vista de la pestaña del ORLANT de siempre (eqCrearApp,
  // orlant-equidad-app.js), con los mismos datos y permisos. Como STA, solo aparece si /orlant/equidad/hay dice que hay
  // citas y acceso (403 o { hay: false } a quien no la tiene). No se quita del ORLANT de siempre.
  { key: 'equidad', label: 'Equidad profesionales', ico: '⚖️' },
];
// Secciones que se muestran: las de la ficha de la campaña (orlant-nuevo-logic.js). «STA y gestiones proactivas», además, solo si esta
// persona puede ver alguna de sus pestañas; Equidad, si puede verla y tiene datos.
function onSeccionesVisibles(staHay, eqHay, tot) {
  var suyas = onFicha().secciones, hay = { proactivas: onPestanas(staHay, tot).length > 0, equidad: eqHay === true };
  return ON_SECCIONES.filter(function (x) { return suyas.indexOf(x.key) !== -1 && hay[x.key] !== false && ((x.key !== 'calidad' && x.key !== 'tipcdr') || _onVeCalidad()); });
}
// Calidad y Tipificación en un tablero básico: solo con acceso a la campaña, como lo exige el servidor (Gerencia entra por su rol y ve
// los indicadores, no los monitoreos ni los nombres de los asesores). En ORLANT, siempre: quien abre su tablero tiene ese acceso.
function _onVeCalidad() {
  if (!onFicha().basico || (typeof isFullAdmin === 'function' && isFullAdmin())) return true;
  var p = (typeof currentUser !== 'undefined' && currentUser && currentUser.perms) || {}, c = onCampanaActual();
  return p['cliente_' + c] === true || p['campana_' + c] === true;
}
// Estado con el que abre el tablero de una campaña: al pasar de una a otra se empieza de cero (nada de la anterior se ve).
function _onEstadoInicial() {
  return {
    abierto: false, datos: null, error: null, seccion: 'inbound', canal: 'call', skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {},
    f: { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' },
    // porLinea: «Por línea» (como el HTML, la vista que abre); el tiempo de respuesta de WhatsApp abre en «Total».
    metrica: null, unidad: 'p', porLinea: true, rtPorLinea: false, flujoPorLinea: false, motSub: 'all', abiertos: {},
    // Inbound (15/12): «Por día / Por mes» de las gráficas por periodo (flujo, indicadores, Talk, chats al mismo tiempo y no
    // conectadas), el mismo selector de Outbound. Uno solo para toda la sección, como `sal.mes` en Outbound.
    mes: false,
    // Tráfico Outbound (15/12): indicador abierto (null = flujo de salida) y si va por mes. Comparte canal y fechas con Inbound.
    sal: { met: null, mes: false },
    rt: 'r3', sim: null, simClave: '', simError: null, simCargando: false,
    // agd.mes: null = automático (por mes cuando el año trae más de 62 días, para que la línea no quede apretada).
    si: { met: 'i', porLinea: false }, // Servicio Inbound: la tarjeta abierta y si va por línea
    // agd.meses: los meses elegidos en el filtro de Agendas ([] = todo el año).
    agd: { mes: null, meses: [], cats: {}, unidad: { dia: 'n', ase: 'n' } }, inaOrden: 'n',
    // Calidad (fase 4): meses null = el mes por defecto ([] = todos); asesores null = todos.
    cal: { datos: null, error: null, cargando: false, vista: null, plId: null, meses: null, asesores: null, q: '', verTodas: false, dlg: null, dlgFoco: null },
    // STA (11/12): hay = respuesta de /orlant/sta/hay; f = filtros; cod = la codificación abierta por servicio (21/12).
    sta: { hay: null, datos: null, cargando: false, error: null, f: null, met: 'n', porMes: null, cod: null, verGestiones: false }, // orlant-nuevo-sta.js
    // Inasistencia, 3P y Gestión correo (22/12, orlant-totales.js): hay = respuesta de /orlant/totales/hay; apps = los componentes ya
    // armados (uno por módulo y por apertura).
    tot: { hay: null, apps: {} },
    pestana: 'sta', // la elegida en «STA y gestiones proactivas»
    propias: {}, // Agendas e Inasistencia de Clínica Aurora ya creadas (orlant-nuevo-aurora.js)
    // Equidad (14/12): hay = respuesta de /orlant/equidad/hay; el = la app montada (una vez por apertura, en un Shadow DOM).
    eq: { hay: null, el: null, error: false },
    // Menú lateral plegado (14/12, Edwin): se lee de la preferencia guardada cada vez que se abre el tablero.
    menuPlegado: false,
  };
}
var _on = _onEstadoInicial();
// Textos que cambian con el canal (los del HTML).
var ON_TXT = {
  call: { nombre: 'Llamadas', rec: 'Llamadas recibidas', recS: 'Número de llamadas', flujo: 'Flujo de llamadas', ent: 'Entrantes', ate: 'Atendidas', aba: 'Abandonadas',
    unidad: 'LLAMADAS', volver: '← Ver flujo de llamadas', linea: 'Línea', lineas: 'Líneas', todas: 'Todas las líneas', atencion: 'Contestadas / recibidas' },
  wpp: { nombre: 'WhatsApp', rec: 'Chats recibidos', recS: 'Número de conversaciones', flujo: 'Flujo de WhatsApp', ent: 'Recibidos', ate: 'Atendidos', aba: 'Abandonados',
    unidad: 'CONVERSACIONES', volver: '← Ver flujo de WhatsApp', linea: 'Cola', lineas: 'Colas', todas: 'Todas las colas', atencion: 'Contestados / recibidos' },
};
// El tablero básico dice «Recibidas» y «Contestadas» también en la gráfica, como sus tarjetas (21/12/2026).
var ON_TXT_BASICO = Object.assign({}, ON_TXT.call, { ent: 'Recibidas', ate: 'Contestadas' });
var ON_TXT_BASICO_WA = Object.assign({}, ON_TXT.wpp, { ate: 'Contestados' }); // Clínica Aurora (23/12/2026)
function _onT() { var F = onFicha(); return !F.basico ? ON_TXT[_on.canal] || ON_TXT.call : _onWa() ? ON_TXT_BASICO_WA : F.textos ? Object.assign({}, ON_TXT_BASICO, F.textos) : ON_TXT_BASICO; }
function _onWa() { return _on.canal === 'wpp'; }
function _onFilas(d) { d = d || _on.datos || {}; return _on.seccion === 'outbound' ? onSalDias(d) : (_onWa() ? d.wpp : d.call) || []; }
// Las filas de las que salen los años, los meses y los días de los filtros. En Clínica Aurora (23/12/2026), también los días que solo tienen
// tiempos de respuesta (son otra base que el Tráfico) y, en la salida, sus meses.
function _onFilasFiltro(d) {
  d = d || _on.datos || {};
  if (_on.seccion === 'outbound' && onFicha().salidaMensual) return (d.salm || []).map(function (r) { return { d: r[0] + '-01' }; });
  var l = _onFilas(d);
  return _on.seccion !== 'outbound' && _onWa() && d.wrg ? l.concat(d.wrg.map(function (w) { return { s: w[0], d: w[1] }; })) : l;
}
function _onOrden(lista) { return _onWa() ? onOrdenColas(lista) : onOrdenSkills(lista); }

function _onEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var ON_MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
var ON_DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
function onMesTxt(m) { return ON_MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4); }
function onDiaTxt(d) { var o = new Date(d + 'T12:00:00'); return ON_DIAS[o.getDay()] + ' ' + o.getDate() + '/' + (o.getMonth() + 1); }
function onFechaLarga(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
// Etiquetas del eje X: el día como el HTML («mar 3/11») o corto («3/11») si no cabe; el mes, «Noviembre 2026» o «nov 26».
function _onEtqDia(d, largo) { return largo ? onDiaTxt(d) : Number(d.slice(8, 10)) + '/' + Number(d.slice(5, 7)); }
function _onEtqMes(m, largo) { return largo ? onMesTxt(m) : ON_MESES[Number(m.slice(5, 7)) - 1].slice(0, 3).toLowerCase() + ' ' + m.slice(2, 4); }

// Colores: solo las series de paleta.css (charts.js las deja en PC y PC_EXTRA), una por línea. El semáforo (cumple,
// por debajo, por encima) va solo en lo que se compara con una meta, y siempre con su texto en la leyenda o la tarjeta.
function _onComun() { return typeof ocHay === 'function' && ocHay(); } // lo común del tablero de siempre de Clínica Aurora (orlant-nuevo-comun.js)
function _onPaleta() { return (typeof PC !== 'undefined' && PC.length) ? PC.concat(typeof PC_EXTRA !== 'undefined' ? PC_EXTRA : []) : []; }
function onSerie(i) { var pc = _onPaleta(); return pc.length ? pc[i % pc.length] : 'var(--serie-' + ((i % 20) + 1) + ')'; }
// Tono de TEXTO de la serie i (paleta.css: --serie-texto-1 a -6, ≥ 4,5:1).
function _onTxtSerie(i) { return 'var(--serie-texto-' + ((i % 6) + 1) + ')'; }
function onColorSkill(s) {
  return onSerie(_onSerieLinea(s));
}
function _onSerieLinea(s) { var l = onLineaFicha(onLineaDeSkill(s)); return l ? l.serie : 4; }
// Color de una línea del canal en pantalla: los skills por su línea; las colas de WhatsApp por su lugar fijo.
function onColorLinea(s) {
  if (!_onWa()) return onColorSkill(s);
  var i = onLugarCola(s), fijas = onFicha().colas, deSiempre = function (x) { var k = onLugarCola(x); return k === -1 || fijas[k].orden == null; };
  // Una cola agregada después (`orden`) no le cambia el color a las que no tienen lugar fijo.
  return onSerie(i === -1 ? fijas.filter(function (q) { return q.orden == null; }).length + Math.max(0, _on.skills.filter(deSiempre).indexOf(s)) : i);
}
// Texto sobre una porción de la torta: oscuro o blanco según el contraste con ESA porción (como las tortas de la plataforma).
function _onTxtSobre(c) {
  if (typeof contrasteTextoSobreRelleno !== 'function' || !/^#/.test(String(c))) return { color: '#ffffff', halo: '#0a1e25' };
  return contrasteTextoSobreRelleno(c, typeof CHART_DL_OSCURO !== 'undefined' ? CHART_DL_OSCURO : '#0a1e25', '#ffffff');
}

// ── Abrir / cerrar ──
// `campana`: una con ficha (ON_CAMPANAS). Sin ella, la del botón «Nuevo» del tablero abierto. Los básicos se abren también
// directo desde la tarjeta de la campaña (openClientByEl, dashboards-core.js).
async function openOrlantNuevo(campana) {
  var overlay = document.getElementById('on-overlay');
  if (!overlay) return;
  if (onUsarCampana(campana || _onBotonCampana)) Object.assign(_on, _onEstadoInicial());
  if (_on.seccion === 'calidad' && !_onVeCalidad()) _on.seccion = 'inbound'; // la dejó abierta otra persona («Ver como»)
  onPintarCabecera();
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _on.abierto = true;
  _on.menuPlegado = _onMenuPlegadoGuardado();
  var host = document.getElementById('on-host');
  if (!host.dataset.eventos) { _onEventos(host); host.dataset.eventos = '1'; }
  await onCargar();
  var c = document.getElementById('on-cerrar-btn'); if (c) c.focus();
}
// Revisión del 10/12/2026: un desplegable (Línea, Mes, Meses y Asesor de Calidad) que quedó abierto no debe seguir
// abierto al volver a abrir el tablero, al cambiar de sección ni al tocar fuera de él. Abierto, sí se queda mientras se
// marcan varias casillas (el tablero se vuelve a pintar con cada una).
function onCerrarDesplegables(excepto) {
  Object.keys(_on.abiertos).forEach(function (k) { if (k !== excepto) _on.abiertos[k] = false; });
  if (typeof document === 'undefined') return;
  var host = document.getElementById('on-host');
  if (host) Array.prototype.forEach.call(host.querySelectorAll('details.on-dd[open]'), function (d) { if (d.dataset.onDd !== excepto) d.open = false; });
}
function closeOrlantNuevo() {
  _on.abierto = false;
  onCerrarDesplegables();
  _onOcultarTip();
  var d = document.getElementById('on-vermas-dlg'); if (d && d.open) d.close();
  var dc = document.getElementById('on-cal-dlg'); if (dc && dc.open) dc.close();
  var ds = document.getElementById('on-sta-dlg'); if (ds && ds.open) ds.close();
  if (_onComun()) { ocCerrarMenu(false); if (typeof erroresCerrar === 'function') erroresCerrar(); }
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
// Botón «Nuevo» en la cabecera del tablero: solo en las campañas con ficha. En ORLANT, quien abre el tablero de la campaña ya
// tiene permiso; en los demás, solo a quien el servidor le dijo que puede (TABLEROS_PILOTO en los que copian su tablero de siempre;
// TABLEROS_DIRECTOS en Infondo y Bivett). El servidor lo vuelve a exigir.
var _onBotonCampana = 'ORLANT';
function onPintarBotonNuevo(cliente) {
  var F = onTieneTablero(cliente) ? ON_CAMPANAS[cliente] : null, en = function (l) { return l.indexOf(cliente) !== -1; };
  var hay = !!F && (F.comoSiempre ? typeof TABLEROS_PILOTO !== 'undefined' && en(TABLEROS_PILOTO) : !F.basico || (typeof TABLEROS_DIRECTOS !== 'undefined' && en(TABLEROS_DIRECTOS)));
  if (hay) _onBotonCampana = cliente;
  var b = document.getElementById('gd-nuevo-btn');
  if (b) b.classList.toggle('hidden', !hay);
}
// Encabezado: el logo y el nombre de la ficha. index.html ya trae los de ORLANT. Sin logo, se ve el nombre (con logo queda solo
// para lectores de pantalla). En los básicos, que se abren sin pasar por el tablero de siempre, también va el botón de
// Wolkvox del administrador completo («Probar conexión»).
function onPintarCabecera() {
  var F = onFicha(), img = document.getElementById('on-cliente-logo'), t = document.getElementById('on-title'), w = document.getElementById('on-wolkvox-btn');
  var sede = document.getElementById('on-sede'), cambiar = document.getElementById('on-cambiar-sede-btn');
  if (t) { t.textContent = F.titulo || F.nombre; t.classList.toggle('sr-only', !!F.logo); }
  if (sede) { sede.textContent = F.sede || ''; sede.classList.toggle('hidden', !F.sede); }
  if (cambiar) cambiar.classList.toggle('hidden', !F.padre);
  if (typeof ocPintarCabecera === 'function') ocPintarCabecera();
  if (w) w.classList.toggle('hidden', !(F.basico && typeof wvPruebaVisible === 'function' && wvPruebaVisible(onCampanaActual())));
  if (img) img.hidden = !F.logo;
  if (!img || !F.logo || img.getAttribute('src') === F.logo.src) return;
  img.setAttribute('srcset', F.logo.src + ' 1x, ' + F.logo.src2 + ' 2x');
  img.setAttribute('src', F.logo.src);
  img.alt = F.logo.alt; img.width = F.logo.ancho; img.height = F.logo.alto;
  img.style.setProperty('--gd-logo-alto', F.logo.alto + 'px'); img.style.setProperty('--gd-logo-alto-movil', F.logo.altoMovil + 'px');
}
// «Cambiar sede» (Hospital La María): cierra los dos tableros y vuelve a la pantalla de elegir la sede (selector-sede.js).
function onCambiarSede() {
  var padre = onFicha().padre;
  if (!padre) return;
  closeOrlantNuevo();
  closeGenericDashboard();
  gdAbrirSelectorSede(padre);
}
// La ventana de Wolkvox va fuera del tablero: en pantalla completa no se vería, así que primero se sale de ella.
function onProbarConexion() {
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  if (typeof wvPruebaAbrir === 'function') wvPruebaAbrir(onCampanaActual());
}
// Al cambiar el tema, se redibujan las gráficas con los colores nuevos (theme.js).
function onRenderSiAbierto() { if (_on.abierto && _on.datos) onRender(); }

var _onPedido = 0;
async function onCargar(conservar) { // conservar: las secciones de Clínica Aurora siguen con sus filtros
  var mio = ++_onPedido;
  _on.datos = null; _on.error = null;
  // Calidad se vuelve a pedir al abrir el tablero (o al entrar a su sección): un pedido viejo ya no cuenta.
  _onCalPedido++; _on.cal.datos = null; _on.cal.error = null; _on.cal.cargando = false; _on.cal.dlg = null;
  _on.tot.apps = {}; // igual los totales de Inasistencia, 3P y Gestión correo
  if (conservar !== true) _on.propias = {}; // y las de Clínica Aurora
  else Object.keys(_on.propias).forEach(function (k) { oaRenovar(_on.propias[k].estado); });
  onRender();
  // 15/12/2026: cada respuesta se pinta apenas llega (antes se esperaba a las 4 y el menú quedaba con 3 secciones): la
  // «Última actualización», el menú con STA y Equidad y, al final, el tablero, que mientras tanto muestra su esqueleto.
  // Una respuesta de una apertura anterior (mio !== _onPedido) ya no pinta nada.
  var vigente = function () { return mio === _onPedido; };
  // 11/12 (Edwin): «Última actualización», la misma del tablero de siempre (misma ruta y mismo permiso), a la par.
  var ua = apiRequest('GET', '/dashboard/ultima-actualizacion?campana=' + encodeURIComponent(onCampanaActual())).catch(function () { return null; })
    .then(function (uaR) { if (vigente()) onPintarUltimaAct(uaR); });
  // STA: se vuelve a preguntar en cada apertura y los datos se leen de nuevo al entrar a la sección.
  onStaReiniciar();
  var suyas = onFicha().secciones, no = Promise.resolve(false); // sin la sección en la ficha, ni se pregunta
  var sta = (suyas.indexOf('proactivas') === -1 ? no : apiRequest('GET', '/orlant/sta/hay').then(function (r) { return r && r.hay === true ? true : 'vacia'; }, function () { return false; }))
    .then(function (staHay) {
      if (!vigente()) return;
      _on.sta.hay = staHay; _onTrasHay('sta');
    });
  // Inasistencia, Ordenamiento 3P y Gestión correo (22/12): qué tiene datos; sus totales se piden al entrar a cada pestaña.
  var tot = (suyas.indexOf('proactivas') === -1 ? no : apiRequest('GET', '/orlant/totales/hay').catch(function () { return null; }))
    .then(function (hay) {
      if (!vigente()) return;
      _on.tot.hay = hay || {}; _onTrasHay('tot');
    });
  // Equidad (14/12): igual que STA, con la ruta y los permisos de la pestaña del ORLANT de siempre.
  _on.eq.el = null; _on.eq.error = false;
  var eq = (suyas.indexOf('equidad') === -1 ? no : apiRequest('GET', '/orlant/equidad/hay').then(function (r) { return !!(r && r.hay === true); }, function () { return false; }))
    .then(function (eqHay) {
      if (!vigente()) return;
      _on.eq.hay = eqHay; _onTrasHay('eq');
    });
  // Clínica Aurora: sus metas (tabla de Umbrales) las traía el tablero de siempre; se piden aquí, para que salgan aunque ese no se haya abierto antes.
  var metas = onFicha().filtrosDeSiempre && typeof _gdCargarUmbrales === 'function' ? _gdCargarUmbrales() : null;
  var datos = null, error = null;
  try { datos = await apiRequest('GET', onFicha().ruta + '/datos'); await metas; } catch (e) { error = e; }
  if (vigente()) {
    _on.error = error;
    if (datos) onIniciar(datos);
    onRender();
  }
  await Promise.all([ua, sta, tot, eq]);
}
// Llegó la respuesta de una de esas rutas: se actualiza el menú. Si la sección abierta ya no tiene datos (o permiso), se vuelve a
// Tráfico Inbound. «STA y gestiones proactivas» depende de dos rutas (una dice si ve la STA y la otra, las demás pestañas y si gestiona): se
// pinta con cada una y solo se cierra cuando ya respondieron las dos.
function _onTrasHay(ruta) {
  var antes = _on.seccion, de = { proactivas: ['sta', 'tot'], equidad: ['eq'] }[antes] || [];
  if (de.indexOf(ruta) === -1) return onPintarMenu();
  if (!de.some(function (r) { return _on[r].hay === null; }) && !_onVisibles().some(function (x) { return x.key === antes; })) _on.seccion = 'inbound';
  if (_on.seccion !== antes || antes === 'proactivas') onRender(); else onPintarMenu();
}
function _onVisibles() { return onSeccionesVisibles(_on.sta.hay, _on.eq.hay, _on.tot.hay); }
// «Última actualización» en el encabezado: larga en escritorio y corta («Act. dd/mm hh:mm») en el teléfono, como el
// tablero de siempre (gdUltimaActTexto). Sin fecha (sin cargas) no se muestra nada: nunca se inventa una.
function onUltimaActHtml(r) {
  var f = r && r.fechaColombia;
  if (!f || typeof gdUltimaActTexto !== 'function') return '';
  return '<span class="gd-ua-largo">' + _onEsc(gdUltimaActTexto(f, false)) + '</span>' +
    '<span class="gd-ua-corto"><abbr title="Última actualización">Act.</abbr> ' + _onEsc(gdUltimaActTexto(f, true)) + '</span>' +
    (typeof gdConsultadoHtml === 'function' ? gdConsultadoHtml(r) : '');
}
function onPintarUltimaAct(r) {
  var el = document.getElementById('on-ultima-act'); if (!el) return;
  var html = onUltimaActHtml(r);
  el.innerHTML = html;
  el.hidden = !html;
}
// Estado inicial con los datos: todos los skills (o colas) del canal, el último año y el último mes con datos.
function onIniciar(d) {
  _on.datos = d;
  var unicos = function (rows) { return Object.keys((rows || []).reduce(function (o, r) { o[r.s] = 1; return o; }, {})); };
  _on.skillsPor = { call: onOrdenSkills(unicos(d.call)), wpp: onOrdenColas(unicos((d.wpp || []).concat((d.wrg || []).map(function (w) { return { s: w[0] }; })))) };
  _on.skills = _on.skillsPor[_on.canal];
  if (!_on.f.lineas.length || _on.f.lineas.some(function (s) { return _on.skills.indexOf(s) === -1; })) _on.f.lineas = _on.skills.slice();
  _on.sim = null; _on.simClave = ''; _on.simError = null; _on.simCargando = false;
  _onAnioValido();
}
function _onAnioValido() {
  var anios = onAnios(_on.datos);
  if (!anios.length && _on.f.anio && _onPendiente()) return; // una parte pendiente, sin datos: el mes elegido sigue al volver
  if (_on.f.anio === 'todos' && _onVariosAnios()) return _onMesesValidos();
  if (_on.f.anio === 'todos' && anios.length) _on.f.anio = anios[0]; // el otro canal solo tiene un año
  if (!_on.f.anio || anios.indexOf(_on.f.anio) === -1) {
    _on.f.anio = anios[anios.length - 1] || String(new Date().getFullYear());
    _on.f.dia = ''; _on.f.desde = ''; _on.f.hasta = '';
    _on.f.meses = _onMesPorDefecto();
  } else _onMesesValidos();
  if (_on.f.dia && !_onFilasFiltro().some(function (r) { return onFechaOk(r.d, _on.f); })) _on.f.dia = ''; // ese día no está en este canal o sección
}
// Revisión de Edwin (10/12/2026): con todos los meses, la gráfica por día era una franja sin fin. El tablero abre en el
// último mes con datos del año (el mes en curso); «Todos los meses» sigue en el filtro Mes.
function _onMesPorDefecto() { var m = onMesesDisponibles(); return m.length ? [m[m.length - 1]] : []; }
// Un mes elegido que no existe en el otro canal (o año) vuelve al último mes con datos.
function _onMesesValidos() {
  if (!_on.f.meses.length) return;
  var disp = onMesesDisponibles(), quedan = _on.f.meses.filter(function (m) { return disp.indexOf(m) !== -1; });
  if (quedan.length === _on.f.meses.length) return;
  if (!quedan.length) _onQuitarRango(_on.f); // el rango era de un mes que aquí no está
  _on.f.meses = quedan.length ? quedan : _onMesPorDefecto(); _on.f.dia = '';
}
// Con datos de varios años, «Año» trae también «Todos» (28/12/2026): hace falta para un rango que cruza diciembre y enero.
function _onVariosAnios() { return !!onFicha().fechasLibres && onAnios(_on.datos).length > 1; }
function onAnios(d) {
  var s = {};
  _onFilasFiltro(d).forEach(function (r) { s[r.d.slice(0, 4)] = 1; });
  return Object.keys(s).sort();
}
// Una fecha en «Desde» o «Hasta»: manda lo último que se eligió (`fechasLibres`, 28/12/2026). Si la fecha es de otro mes o de otro año, esos filtros se
// abren; y si quedó al revés de la otra, la otra se quita. Así un rango nunca deja el tablero sin datos, o con parte de ellos, por lo que ya estaba elegido.
function _onPonerFecha(f, k, v) {
  f[k] = v;
  if (!v || !onFicha().fechasLibres) return;
  f.dia = '';
  if (f.desde && f.hasta && f.desde > f.hasta) f[k === 'desde' ? 'hasta' : 'desde'] = '';
  if (f.meses.length && f.meses.indexOf(v.slice(0, 7)) === -1) f.meses = [];
  if (onAnioElegido(f) && v.slice(0, 4) !== f.anio && _onVariosAnios()) f.anio = 'todos';
}
function _onQuitarRango(f) { if (onFicha().fechasLibres) { f.desde = ''; f.hasta = ''; } } // al elegir un mes o un día
function onMesesDisponibles() {
  var s = {};
  _onFilasFiltro().forEach(function (r) { if (!onAnioElegido(_on.f) || r.d.slice(0, 4) === _on.f.anio) s[r.d.slice(0, 7)] = 1; });
  return Object.keys(s).sort();
}
// Llamadas / WhatsApp: cada canal recuerda sus líneas, y un indicador que no existe en el otro canal se cierra (como el HTML).
function onCambiarCanal(c, sinPintar) {
  if (c === _on.canal || !ON_TXT[c]) return;
  _on.lineasPor[_on.canal] = _on.f.lineas;
  _on.canal = c;
  _on.skills = _on.skillsPor[c] || [];
  var antes = (_on.lineasPor[c] || []).filter(function (s) { return _on.skills.indexOf(s) !== -1; });
  _on.f.lineas = antes.length ? antes : _on.skills.slice();
  var soloLlamadas = ['n20', 'aht', 'acw', 'talk', 'ina', 'asi', 'nc'], soloWa = ['rt', 'tmow', 'sim'];
  if (onFicha().comoSiempre) soloLlamadas = ['aht']; // Clínica Aurora: su WhatsApp también tiene el nivel de servicio a 20 s
  if (_on.metrica === 'mot' || (c === 'wpp' && soloLlamadas.indexOf(_on.metrica) !== -1) || (c === 'call' && soloWa.indexOf(_on.metrica) !== -1)) _on.metrica = null;
  _on.motSub = 'all';
  if (_on.datos) _onAnioValido();
  if (!sinPintar) onRender();
}

// ── Pintar ──
// Ancho (px) de la tarjeta de la gráfica en esta pantalla, con las medidas de orlant-nuevo.css: en tabletas y celulares la
// gráfica se dibuja a esa medida (orlant-nuevo-svg.js), para que sus letras se lean.
function _onAnchoGrafica() {
  var host = document.getElementById('on-host'), w = host ? host.clientWidth : 0;
  if (!w) return 0;
  if (window.innerWidth <= 600) return w - 46;
  if (window.innerWidth <= 900) return w - 70;
  // Desde 901 px el menú es una columna: 230 px abierto, o lo que mida plegado (14/12). Sin pintar todavía, se estima.
  var nav = host.querySelector('.on-nav'), menu = nav && nav.offsetWidth ? nav.offsetWidth : (_on.menuPlegado ? ON_MENU_PLEGADO_ANCHO : 230);
  return Math.min(1520, w - menu) - 102;
}
// Al girar la tableta o cambiar el tamaño de la ventana, se vuelve a dibujar (con una ventana del tablero abierta, al cerrarla).
function onAjustarAncho() {
  if (!_on.abierto || document.querySelector('#on-host dialog[open]')) return;
  if (svAnchoDe(_onAnchoGrafica()) !== _onAnchoPintado) onRender();
}
var _onAnchoPintado = 0;
// Un botón del menú de secciones (lo usan onRender y onPintarMenu).
function _onMenuItemHtml(x) {
  var on = x.key === _on.seccion;
  return '<li><button type="button" class="on-nav-btn' + (on ? ' on' : '') + '" data-on-seccion="' + x.key + '"' + (on ? ' aria-current="page"' : '') + '><span class="on-nav-ico" aria-hidden="true">' + x.ico + '</span><span>' + _onEsc(x.label) + '</span></button></li>';
}
// Solo el menú (15/12/2026): STA y Equidad aparecen apenas responde su ruta, sin esperar los datos del tablero ni volver a
// pintar el cuerpo (el esqueleto o la sección abierta siguen igual). Si el foco estaba en un botón del menú, vuelve a él.
function onPintarMenu() {
  var ul = document.getElementById('on-nav-lista');
  if (!ul) return;
  var act = document.activeElement;
  var foco = act && ul.contains(act) && act.getAttribute ? act.getAttribute('data-on-seccion') : null;
  ul.innerHTML = _onVisibles().map(_onMenuItemHtml).join('');
  if (foco) { var b = ul.querySelector('[data-on-seccion="' + foco + '"]'); if (b) b.focus(); }
}
// Esqueleto (15/12/2026): mientras llegan los datos, la forma del tablero (canales, indicadores y dos gráficas) en gris
// suave, en vez de un cuadro casi vacío. Es decorativo (aria-hidden); el aviso para lectores de pantalla es el de antes.
function onEsqueletoHtml() {
  var kpis = '', basico = onFicha().basico, siempre = onFicha().comoSiempre;
  for (var i = 0; i < (siempre ? 9 : basico ? 8 : 10); i++) kpis += '<span class="on-sk on-sk-kpi"></span>';
  var graf = '<div class="on-card on-sk-graf"><span class="on-sk on-sk-titulo"></span><span class="on-sk on-sk-area"></span></div>';
  return '<div class="on-esqueleto">' +
    '<div class="loading-state on-sk-aviso" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando el tablero…</div>' +
    '<div class="on-sk-cuerpo" aria-hidden="true">' + (basico && !onFicha().whatsapp ? '' : '<div class="on-sk-fila"><span class="on-sk on-sk-chip"></span><span class="on-sk on-sk-chip"></span></div>') +
    '<div class="on-kpis on-sk-kpis' + (siempre ? ' on-kpis--siempre' : basico ? ' on-kpis--ocho' : '') + '">' + kpis + '</div>' + graf + graf + '</div></div>';
}
// Las secciones con sus propios datos (Clínica Aurora, 23/12/2026): las dibujan orlant-nuevo-aurora.js, orlant-nuevo-aurora-mas.js y orlant-nuevo-aurora-gestion.js.
// Las de MOBILIZE (24/12/2026), orlant-nuevo-mobilize-mas.js y orlant-nuevo-mobilize-encuesta.js. La de Infondo y Bivett, orlant-nuevo-basico.js.
var ON_PROPIAS = {
  unicas: { nombre: 'Llamadas únicas', ruta: '/calidad/llamadas-unicas', vacia: 'Cuando se cargue el CDR de llamadas o el reporte de abandonadas, aquí se verán las llamadas únicas de ingreso por mes.' },
  salidas: { nombre: 'Tráfico outbound', ruta: '/calidad/llamadas-salida', vacia: 'Cuando se cargue el CDR de llamadas o el reporte de no conectadas, aquí se verán las llamadas de salida por mes, por asesor y por día.' },
  horas: { nombre: 'Flujo por hora', ruta: '/calidad/flujo-hora', vacia: 'Cuando se cargue el reporte por hora de Wolkvox, aquí se verán las llamadas de cada hora y día del mes.' },
  tipllam: { nombre: 'Tipificación', ruta: '/calidad/tipificacion', vacia: 'Cuando se cargue el CDR de llamadas, aquí se verá cómo tipificaron los asesores cada llamada.' },
  tipcdr: { nombre: 'Tipificación', ruta: '/calidad/tipificacion', vacia: 'Cuando se cargue el CDR de llamadas, aquí se verá cómo tipificaron los asesores cada llamada.' },
  encuesta: { nombre: 'Encuesta', ruta: '/calidad/encuestas', vacia: 'Cuando se cargue la encuesta de satisfacción, aquí se verán las respuestas de cada pregunta y los comentarios.' },
  ttrafico: { nombre: 'Total tráfico', ruta: '/calidad/total-trafico/mensual', vacia: 'Cuando haya llamadas o WhatsApp, de entrada o de salida, aquí se verá el total por mes.' },
  agbases: { nombre: 'Agendas', ruta: '/calidad/agendas-usuaria/datos', vacia: 'Cuando se carguen las bases de citas, aquí se verán las agendas.' },
  tipif: { nombre: 'Tipificación', ruta: '/calidad/tipificacion', vacia: 'Cuando se carguen el CDR de llamadas o el de WhatsApp, aquí se verán sus tipificaciones.' },
  inaesp: { nombre: 'Inasistencia', ruta: '/calidad/aurora-inasistencia/datos', vacia: 'Cuando se cargue la base de inasistencias, aquí se verá el porcentaje por mes y por especialidad.' },
  encuestas: { nombre: 'Encuestas', ruta: '/calidad/aurora-encuestas/datos', vacia: 'Cuando se cargue el compilado de encuestas, aquí se verán por mes, por entidad y por día.' },
  errores: { nombre: 'Errores', ruta: '/calidad/errores', vacia: '' },
  lineasint: { nombre: 'Gestión líneas internas', ruta: '/calidad/aurora-li-flujo', vacia: 'Cuando se carguen las bases de las líneas internas, aquí se verán sus indicadores.' },
};
function onRender() {
  var host = document.getElementById('on-host');
  if (!host) return;
  _onAnchoPintado = svPonerAncho(_onAnchoGrafica());
  _onOcultarTip();
  var d = _on.datos;
  var nav = '<nav class="on-nav" aria-label="Secciones del tablero"><div class="on-nav-in">' + onMenuTogHtml(_on.menuPlegado) + '<ul id="on-nav-lista">' + _onVisibles().map(_onMenuItemHtml).join('') + '</ul></div></nav>';
  var cuerpo, cal = _on.seccion === 'calidad', mod = onPestanaAbierta(), propia = ON_PROPIAS[_on.seccion], eqS = _on.seccion === 'equidad';
  if (cal) cuerpo = onCalidadHtml(); // Calidad se pide aparte: no espera a los datos del resto del tablero
  else if (mod) cuerpo = onPestanasHtml(mod); // STA y gestiones proactivas
  else if (eqS) cuerpo = onEquidadHtml();
  else if (propia) cuerpo = oaHuecoHtml(); // Clínica Aurora: se piden aparte, como Calidad
  else if (!d && !_on.error) cuerpo = onEsqueletoHtml();
  else if (!d) cuerpo = '<div class="on-vacio" role="alert"><p>No se pudo cargar el tablero: ' + _onEsc(_on.error && _on.error.message) + '</p><button type="button" class="on-btn" data-on-accion="reintentar">Intentar de nuevo</button></div>';
  else if (_on.seccion === 'agendas') cuerpo = onRapidosHtml(true) + onAgendasHtml();
  else if (_on.seccion === 'outbound' && onFicha().salidaMensual) cuerpo = !(d.salm || []).length && _onPendiente() || onSalMesHtml(); // Clínica Aurora (orlant-nuevo-siempre.js)
  else if (_on.seccion === 'outbound') cuerpo = onCanalesHtml() + onSalidaHtml();
  else if (!_on.skills.length) cuerpo = onCanalesHtml() + (_onPendiente() || '<div class="on-card on-empty">' + (_onWa() ? 'Todavía no hay Tráfico de WhatsApp de ' + onFicha().nombre + ' por día.' : 'Todavía no hay Flujo de llamadas de entrada de ' + onFicha().nombre + '.') + '</div>');
  else if (_on.seccion === 'servicio') cuerpo = onServicioHtml(); // solo llamadas (Edwin, 21/12/2026)
  else cuerpo = onCanalesHtml() + onInboundHtml();
  var h2 = _on.seccion === 'agendas' ? 'Agendas' : _on.seccion === 'servicio' ? 'Servicio inbound' : cal ? 'Calidad' : mod ? 'STA y gestiones proactivas' : propia ? propia.nombre : eqS ? 'Equidad profesionales' : _on.seccion === 'outbound' && onFicha().salidaMensual ? 'Tráfico outbound' : (_on.seccion === 'outbound' ? 'Tráfico outbound · ' : 'Tráfico inbound · ') + _onT().nombre;
  var menu = document.getElementById('on-nav-lista'), corrido = menu ? menu.scrollLeft : 0; // en tableta el menú se corre de lado: sigue donde estaba
  host.innerHTML = '<div class="on-layout' + (_on.menuPlegado ? ' on-menu-plegado' : '') + '">' + nav + '<section class="on-main" aria-labelledby="on-h2"><h2 class="sr-only" id="on-h2">' + h2 + '</h2>' + cuerpo + '</section></div>' +
    '<div class="on-tip" id="on-tip" role="tooltip" hidden></div>';
  menu = document.getElementById('on-nav-lista'); if (menu) menu.scrollLeft = corrido;
  if (eqS) onEquidadEnganchar();
  if (document.getElementById('on-tot')) onTotEnganchar(mod);
  if (propia) oaEnganchar(_on.seccion);
  if (_onComun()) ocPonerVerDatos(host);
  var cab = document.querySelector('#on-modal .aurora-header');
  if (cab) host.style.setProperty('--on-cab', cab.offsetHeight + 'px');
}
// ── STA y gestiones proactivas ── Desde el 23/12/2026 (pedido de Edwin), una sola sección con una pestaña por módulo, en el mismo orden y con
// los mismos nombres que la ventana del menú principal (orlant-inaord.js). Cada una la ve quien ya tenía permiso, aunque todavía no haya datos:
// entonces dice «Aún no hay base cargada». Cargar, asignar y gestionar sigue en esa ventana: quien gestiona (lo dice el servidor: hay.gestor)
// tiene el botón para ir.
var ON_MODULOS = { sta: 'STA', ina: 'Inasistencia', ord: 'Ordenamiento 3P', correo: 'Gestión correo' };
// Las pestañas de esta persona. staHay: true, 'vacia' (puede verla y no hay base), false (sin permiso) o null (no ha respondido); tot: lo que
// respondió /orlant/totales/hay ({} sin permiso).
function onPestanas(staHay, tot) {
  return Object.keys(ON_MODULOS).filter(function (k) { return k === 'sta' ? staHay === true || staHay === 'vacia' : !!tot && typeof tot[k] === 'boolean'; });
}
// La que se está viendo (null en las demás secciones): la elegida o, si el servidor ya dijo que no puede verla, la primera que sí (si falta
// saber de las otras, una de ellas: dice «Cargando»).
function onPestanaAbierta() {
  if (_on.seccion !== 'proactivas') return null;
  var ve = onPestanas(_on.sta.hay, _on.tot.hay), k = _on.pestana;
  return ve.indexOf(k) !== -1 || (k === 'sta' ? _on.sta.hay : _on.tot.hay) === null ? k : ve[0] || (_on.tot.hay === null ? 'ina' : 'sta');
}
function onPestanasHtml(abierta) {
  return '<div class="on-chbar on-pest" role="tablist" aria-label="STA y gestiones proactivas">' + onPestanas(_on.sta.hay, _on.tot.hay).map(function (k) {
    var on = k === abierta;
    return '<button type="button" role="tab" class="on-pest-btn' + (on ? ' on' : '') + '" id="on-pest-' + k + '" data-on-pestana="' + k + '" aria-selected="' + on + '" aria-controls="on-pest-panel">' + ON_MODULOS[k] + '</button>';
  }).join('') + '</div><div id="on-pest-panel" role="tabpanel" aria-labelledby="on-pest-' + abierta + '">' + onModuloHtml(abierta) + '</div>';
}
function onModuloHay(k) { return k === 'sta' ? _on.sta.hay : _on.tot.hay ? _on.tot.hay[k] === true : null; } // null: el servidor no ha respondido
function onModuloHtml(k) {
  var correo = k === 'correo', hay = onModuloHay(k), gestor = !!_on.tot.hay && _on.tot.hay.gestor === true;
  return (!gestor ? '' : '<div class="on-modulo">' + (correo ? '' : onGesInterruptorHtml()) + '<p>' + (correo ? 'Los correos se registran en su módulo.' : 'Las bases se cargan, se asignan y se gestionan en su módulo.') + '</p>' +
    '<button type="button" class="on-btn on-btn-sec" data-on-modulo="' + k + '">Ir a ' + ON_MODULOS[k] + '</button></div>') +
    (hay === null && k !== 'sta' ? '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando…</div>'
      : hay === 'vacia' || hay === false ? '<div class="on-card on-empty on-sin-base" role="status"><h3>Aún no hay base cargada</h3><p>' +
      (correo ? 'Cuando los asesores registren correos, aquí se verán sus indicadores.' : 'Cuando se cargue la base de ' + ON_MODULOS[k] + ', aquí se verán sus indicadores.') + '</p></div>'
      : k === 'sta' ? onStaHtml() : onTotHuecoHtml());
}
// Se cierran los dos tableros: la ventana se abre sobre el menú principal, como desde su tarjeta, en esa misma pestaña.
function onIrAlModulo(k) {
  closeOrlantNuevo();
  if (typeof closeGenericDashboard === 'function') closeGenericDashboard();
  return openOrlantGestion(k);
}
// La STA (11/12, Edwin), desde el 21/12/2026 con el diseño de este tablero: orlant-nuevo-sta.js. Las otras tres: orlant-totales.js.
// ── Equidad profesionales (14/12, Edwin) ── La misma vista de la pestaña del ORLANT de siempre (orlant-equidad.js:
// eqCrearApp + EQ_MARKUP en un Shadow DOM propio, datos de GET /orlant/equidad/estado). Aquí solo se le da un lugar que
// no se borre al volver a pintar, como a STA.
function onEquidadHtml() {
  if (_on.eq.error) return '<div class="on-card on-empty" role="alert">No se pudo abrir Equidad profesionales.</div>';
  return '<div class="on-eq" id="on-eq"></div>';
}
function onEquidadEnganchar() {
  var cont = document.getElementById('on-eq'); if (!cont) return;
  if (!_on.eq.el) {
    if (typeof eqCrearApp !== 'function' || typeof EQ_MARKUP === 'undefined' || typeof _eqCargarEstado !== 'function' || typeof _eqHojaCss !== 'function') {
      _on.eq.error = true; cont.outerHTML = onEquidadHtml(); return;
    }
    var el = document.createElement('div');
    el.className = 'eq-en-pestana on-eq-app';
    _on.eq.el = el;
    cont.appendChild(el);
    var root = el.attachShadow({ mode: 'open' });
    Acciones.escuchar(root); // S8: change y submit no salen de la sombra
    root.innerHTML = _eqHojaCss() + EQ_MARKUP;
    var app = eqCrearApp(root, { estado: _eqCargarEstado });
    Promise.resolve().then(function () { return app.iniciar(); }).catch(function () {
      if (_on.eq.el !== el) return; // ya se cerró o se volvió a abrir el tablero
      _on.eq.el = null; _on.eq.error = true;
      if (_on.abierto && _on.seccion === 'equidad') onRender();
    });
    return;
  }
  cont.appendChild(_on.eq.el);
}
// ── Menú lateral plegable (14/12, Edwin) ── Como el de los otros tableros (gd-menu-lateral.js): un botón arriba del menú
// lo oculta («) o lo muestra (» Menú), con la MISMA preferencia guardada (gd-menu-plegado): si se plegó allá, aquí abre
// plegado, y al revés. Solo desde 901 px; en 900 px o menos el menú va arriba, como siempre (orlant-nuevo.css).
var ON_MENU_CLAVE = 'gd-menu-plegado';
var ON_MENU_PLEGADO_ANCHO = 96; // estimado del menú plegado antes de pintarlo (después se mide)
function _onMenuPlegadoGuardado() { try { return localStorage.getItem(ON_MENU_CLAVE) === '1'; } catch (e) { return false; } }
function _onMenuGuardar(v) { try { localStorage.setItem(ON_MENU_CLAVE, v ? '1' : '0'); } catch (e) { /* sin almacenamiento: no se recuerda */ } }
function onMenuTogHtml(plegado) {
  return '<button type="button" class="on-nav-tog" data-on-accion="menu" aria-controls="on-nav-lista" aria-expanded="' + (plegado ? 'false' : 'true') +
    '" aria-label="' + (plegado ? 'Mostrar el menú' : 'Ocultar el menú') + '">' +
    (plegado ? '<span aria-hidden="true">»</span> <span class="on-nav-tog-txt">Menú</span>' : '<span aria-hidden="true">«</span>') + '</button>';
}
// Una parte del tablero que falta definir (ficha.pendiente, Hospital La María): su aviso, o '' si no lo está. Quien la llama ya sabe que no hay datos.
function onPendienteHtml(k, que) {
  var p = (onFicha().pendiente || {})[k];
  return p ? '<div class="on-card on-empty on-sin-base" role="status"><h3>' + _onEsc(que) + ': pendiente</h3><p>' + _onEsc(p) + '</p></div>' : '';
}
function _onPendiente() { return _on.seccion === 'outbound' ? onPendienteHtml('salida', 'Tráfico Outbound') : _onWa() ? onPendienteHtml('wpp', 'WhatsApp de esta sede') : ''; }
// Selector de canal (como el HTML: «Llamadas» y «WhatsApp» arriba del tablero). El básico es solo de llamadas: no lo lleva (Clínica Aurora sí).
function onCanalesHtml() {
  if (onFicha().basico && !onFicha().whatsapp) return '';
  return '<div class="on-chbar" role="group" aria-label="Canal">' + [['call', 'Llamadas', '📞'], ['wpp', 'WhatsApp', '💬']].map(function (x) {
    var on = x[0] === _on.canal;
    return '<button type="button" class="' + (on ? 'on' : '') + '" data-on-canal="' + x[0] + '" aria-pressed="' + on + '"><span class="on-ci" aria-hidden="true">' + x[2] + '</span>' + x[1] + '</button>';
  }).join('') + '</div>';
}

var ON_DD_FLECHA = '<svg class="on-dd-flecha" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function onFiltrosHtml() {
  var f = _on.f, meses = onMesesDisponibles(), anios = onAnios(_on.datos);
  var todas = f.lineas.length === _on.skills.length, T0 = _onT();
  var lblLineas = todas ? _onT().todas : !f.lineas.length ? 'Ninguna' : f.lineas.map(function (s) { return onNombreLinea(s, _on.canal); }).join(', ');
  var flecha = ON_DD_FLECHA;
  var lineas = '<details class="on-dd" data-on-dd="lineas"' + (_on.abiertos.lineas ? ' open' : '') + '><summary><span>' + _onEsc(lblLineas) + '</span>' + flecha + '</summary><div class="on-dd-menu" role="group" aria-label="' + T0.lineas + '">' +
    '<label class="on-check on-check-todas"><input type="checkbox" data-on-linea="__todas"' + (todas ? ' checked' : '') + '> Seleccionar todas</label><div class="on-dd-sep"></div>' +
    _on.skills.map(function (s) {
      return '<label class="on-check"><input type="checkbox" data-on-linea="' + _onEsc(s) + '"' + (f.lineas.indexOf(s) !== -1 ? ' checked' : '') + '> ' + _onEsc(onNombreLinea(s, _on.canal)) + '<span class="on-punto" style="background:' + onColorLinea(s) + '"></span></label>';
    }).join('') + '</div></details>';
  var lblMeses = !f.meses.length ? 'Todos' : f.meses.length === 1 ? onMesTxt(f.meses[0]) : f.meses.length + ' meses';
  var mesesDd = '<details class="on-dd" data-on-dd="meses"' + (_on.abiertos.meses ? ' open' : '') + '><summary><span>' + _onEsc(lblMeses) + '</span>' + flecha + '</summary><div class="on-dd-menu" role="group" aria-label="Meses">' +
    '<label class="on-check on-check-todas"><input type="checkbox" data-on-mes="__todos"' + (!f.meses.length ? ' checked' : '') + '> Todos los meses</label><div class="on-dd-sep"></div>' +
    meses.map(function (m) { return '<label class="on-check"><input type="checkbox" data-on-mes="' + _onEsc(m) + '"' + (f.meses.indexOf(m) !== -1 ? ' checked' : '') + '> ' + _onEsc(onMesTxt(m)) + '</label>'; }).join('') + '</div></details>';
  var pool = _onFilasFiltro().filter(function (r) { return (!onAnioElegido(f) || r.d.slice(0, 4) === f.anio) && (!f.meses.length || f.meses.indexOf(r.d.slice(0, 7)) !== -1); });
  var opDias = f.meses.length === 1
    ? Object.keys(pool.reduce(function (o, r) { o[r.d] = 1; return o; }, {})).sort().map(function (x) { return [x, onDiaTxt(x)]; })
    : Object.keys(pool.reduce(function (o, r) { o[Number(r.d.slice(8))] = 1; return o; }, {})).map(Number).sort(function (a, b) { return a - b; }).map(function (x) { return [String(x), 'Día ' + x]; });
  var fechas = (onFicha().fechasLibres ? _onFilasFiltro() : pool).map(function (r) { return r.d; }).sort(); // el calendario deja elegir cualquier día con datos
  var min = fechas[0] || '', max = fechas[fechas.length - 1] || '';
  // Outbound no tiene filtro de línea (como el HTML): la salida no entra por ningún skill. El básico, con una sola línea, tampoco.
  var porMes = _on.seccion === 'outbound' && !!onFicha().salidaMensual; // por mes: sin Día, Desde ni Hasta
  var sinLinea = _on.seccion === 'outbound' || (onFicha().basico && _on.skills.length < 2);
  return '<div class="on-card on-filtros on-filtros--flujo' + (sinLinea ? ' on-filtros--sin-linea' : '') + (porMes ? ' on-filtros--mes' : '') + '" role="group" aria-label="Filtros">' +
    (sinLinea ? '' : '<div class="on-campo"><span id="on-lbl-lineas">' + (T0.filtro || 'Línea / Canal') + '</span>' + lineas + '</div>') +
    '<label class="on-campo"><span>Año</span><select id="on-anio">' + anios.slice().reverse().concat(_onVariosAnios() ? ['todos'] : []).map(function (y) { return '<option value="' + _onEsc(y) + '"' + (y === f.anio ? ' selected' : '') + '>' + (y === 'todos' ? 'Todos' : _onEsc(y)) + '</option>'; }).join('') + '</select></label>' +
    '<div class="on-campo"><span>Mes</span>' + mesesDd + '</div>' +
    (porMes ? '' : '<label class="on-campo"><span>Día</span><select id="on-dia"><option value="">Todos</option>' + opDias.map(function (x) { return '<option value="' + _onEsc(x[0]) + '"' + (x[0] === f.dia ? ' selected' : '') + '>' + _onEsc(x[1]) + '</option>'; }).join('') + '</select></label>' +
    '<label class="on-campo"><span>Desde</span><input type="date" id="on-desde" value="' + _onEsc(f.desde) + '" min="' + _onEsc(min) + '" max="' + _onEsc(max) + '"></label>' +
    '<label class="on-campo"><span>Hasta</span><input type="date" id="on-hasta" value="' + _onEsc(f.hasta) + '" min="' + _onEsc(min) + '" max="' + _onEsc(max) + '"></label>') +
    '<div class="on-campo"><button type="button" class="on-limpiar" data-on-accion="limpiar">Limpiar</button></div>' +
    '</div>';
}
// Botones rápidos de línea (los del HTML); en Agendas, las líneas de las citas. En WhatsApp (29/12/2026, Edwin), los de sus colas, solo si están las
// dos que suma el grupo.
function onRapidosHtml(agendas) {
  var wa = _onWa() && !agendas, canal = wa ? 'wpp' : 'call', skills = agendas ? _on.skillsPor.call : _on.skills;
  var grupos = onGrupos(canal).filter(function (x) { return !x.colas || onSkillsDeGrupo(x.k, skills, canal).length === x.colas.length; });
  if (!skills.length || !grupos.length) return '';
  var g = onGrupoActivo(_on.f.lineas, skills, canal);
  var b = [['all', 'Todas', wa ? 'Todas las colas' : 'Todas las líneas', 'var(--c-text-muted)']].concat(grupos.map(function (x) { return [x.k, x.nombre, x.detalle, x.colas ? onColorLinea(x.colas[0]) : onColorSkill(x.lineas[0])]; }));
  return '<div class="on-quick" role="group" aria-label="Línea">' + b.map(function (x) {
    var on = g === x[0];
    return '<button type="button" class="on-qbtn' + (on ? ' on' : '') + '" style="--qc:' + x[3] + '" aria-pressed="' + on + '" data-on-grupo="' + x[0] + '"><span class="on-dot" style="background:' + x[3] + '"></span><span>' + x[1] + '<small>' + x[2] + '</small></span></button>';
  }).join('') + '</div>';
}

// Tarjetas (las 9 del HTML de Edwin, de cada canal) y «Ver más». En el básico, 8 y sin «Ver más».
function onKpis() {
  var basico = onFicha().basico, siempre = onFicha().comoSiempre, k = siempre ? (_onWa() ? _onKpisSiempreWa() : _onKpisSiempre()) : basico ? _onKpisBasico() : _onWa() ? _onKpisWa() : _onKpisLlamadas();
  var C = _onComun() ? ocInbound() : null; // la variación contra el mes anterior, como siempre
  var solo = !!onFicha().soloTitulos; // MOBILIZE: solo la cifra y el título; la meta y la variación no se escriben (el lector de pantalla sí las dice)
  return (C ? ocParcialHtml(C.parcial) : '') + '<div class="on-kpis' + (siempre ? (k.length === 8 ? ' on-kpis--ocho' : k.length === 11 ? ' on-kpis--once' : ' on-kpis--siempre') : basico ? ' on-kpis--ocho' : k.length > 9 ? ' on-kpis--10' : '') + '">' + k.map(function (x) {
    var sel = x.k && _on.metrica === x.k;
    var cls = 'on-card on-kpi' + (x.e ? ' on-kpi--' + x.e : '') + (x.na ? ' on-kpi--na' : '') + (sel ? ' sel' : '');
    // «1 h 58 min» no cabe con la letra de las cifras cortas.
    var dentro = '<span class="on-kpi-val' + (String(x.v).length > 8 ? ' on-kpi-val--largo' : '') + '">' + x.v + '</span><span class="on-kpi-lbl">' + _onEsc(x.n) + '</span>' + (!solo ? '<span class="on-kpi-hint">' + _onEsc(x.s) + '</span>' + (C && C.de ? ocVariacionHtml(C.de(x.k)) : '') :
      (x.aviso ? '<span class="on-kpi-hint">' + _onEsc(x.aviso) + '</span>' : '') + (x.e || x.v === '—' ? '<span class="sr-only"> · ' + _onEsc(x.s) + '</span>' : ''));
    var tit = x.t ? x.t + ' · clic para ver el detalle' : 'Ver ' + x.n + ' por día';
    if (solo && x.e) tit = x.s + ' · ' + tit;
    return x.k ? '<button type="button" class="' + cls + '" data-on-metrica="' + x.k + '" aria-pressed="' + !!sel + '" title="' + _onEsc(tit) + '">' + dentro + '</button>'
      : '<div class="' + cls + '" title="' + _onEsc(x.t || 'Este dato no viene para el periodo elegido') + '">' + dentro + '</div>';
  }).join('') + (basico ? '' : '<button type="button" class="on-mas" data-on-accion="vermas" aria-haspopup="dialog" title="Más indicadores"><span aria-hidden="true">+</span>Ver más</button>') + '</div>';
}
var ON_ESTADO_TXT = { good: 'Cumple', warn: 'Cerca', bad: 'No cumple' };
function _onMeta(v, meta, cerca, menor, txt) { var e = onEstadoMeta(v, meta, cerca, menor); return { s: txt + ' ' + meta + ' %' + (e ? ' · ' + ON_ESTADO_TXT[e] : ''), e: e }; }
// Lo que va debajo de la cifra y su semáforo, con las metas de la ficha. Sin meta: `sinMeta` y sin semáforo.
function _onMetaN20(v) {
  var M = onFicha().metas;
  return M.n20 == null ? { s: 'Contestadas en 20 s o menos', e: null } : _onMeta(v, M.n20, M.n20Cerca, false, 'Meta');
}
function _onMetaPb(v) {
  var M = onFicha().metas;
  return M.pb == null ? { s: 'Abandonos ÷ recibidos', e: null } : _onMeta(v, M.pb, M.pbCerca, true, 'Meta máx.');
}
// Tablero básico (pedido del usuario, 21/12/2026): los indicadores de Hospital La María, en el orden del pedido. Solo el Flujo de
// entrada. Un indicador sin dato en el periodo dice «—», nunca 0; una meta que Edwin no ha dado dice «Meta sin definir».
// La última (28/12/2026, reunión con Edwin) abre la tabla «Detalle por día».
function _onKpisBasico() {
  var rows = onFiltrarFlujo(_on.datos.call, _on.f), A = onAgregar(rows), M = onFicha().metas, sinMeta = { s: 'Meta sin definir', e: null };
  var P = M.pb == null ? sinMeta : _onMetaPb(A.pb), N = M.n20 == null ? sinMeta : _onMetaN20(A.n20);
  return [
    { k: 'i', v: onFmtN(A.i), n: 'Llamadas recibidas', s: 'Número de llamadas' },
    { k: 'a', v: onFmtN(A.a), n: 'Llamadas contestadas', s: A.pa == null ? 'Número de llamadas' : onFmtP(A.pa) + ' de las recibidas' },
    { k: 'b', v: onFmtN(A.b), n: 'Llamadas abandonadas', s: 'Colgaron en la espera', d: A.b },
    { k: 'pb', v: onFmtP(A.pb), n: '% de abandono', s: P.s, e: P.e, t: 'Abandonadas ÷ recibidas', d: A.pb },
    { k: 'n20', v: onFmtP(A.n20), n: 'Nivel de servicio (20 s)', s: N.s, e: N.e, t: 'Contestadas en 20 s o menos', d: A.n20 },
    { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta', d: A.asa },
    { k: 'aht', v: onFmtM(A.aht), n: 'TMO / AHT (min)', s: 'Tiempo medio de operación', d: A.aht },
  ].concat(onFicha().detalleTarjeta ? [_onKpiDetalle(rows)] : []).map(function (x) { return x.d === null ? { v: '—', n: x.n, s: 'Sin dato para el periodo', na: true } : x; });
}
// Clínica Aurora (22/12/2026): los nueve indicadores de «Tráfico de Llamadas» de su tablero de siempre, con sus fórmulas y sus metas.
function _onKpisSiempre() {
  // El color del abandono sale de la cifra con un decimal, la que se ve en la tarjeta (como en el tablero de siempre).
  var A = onAgregar(onFiltrarFlujo(_on.datos.call, _on.f)), P = _onMetaPb(A.pb == null ? null : Math.round(A.pb * 10) / 10), N = _onMetaN20(A.n20), T0 = _onT();
  var l = [
    { k: 'i', v: onFmtN(A.i), n: T0.rec, s: 'Número de llamadas' },
    { k: 'a', v: onFmtN(A.a), n: 'Llamadas contestadas', s: 'Número de llamadas' },
    { k: 'b', v: onFmtN(A.b), n: 'Llamadas abandonadas', s: 'Colgaron en la espera', d: A.b },
    { k: 'n20', v: _onPct2(A.n20), n: 'Nivel de servicio (20 s)', s: N.s, e: N.e, t: 'Promedio simple de los días, sin ponderar por llamadas: contestadas en los primeros 20 segundos', d: A.n20 },
    { k: 'pa', v: onFmtP(A.pa), n: 'Nivel de atención', s: T0.atencion, d: A.pa },
    { k: 'pb', v: onFmtP(A.pb), n: 'Tasa de abandono', s: P.s, e: P.e, t: 'Abandonadas ÷ ' + T0.ent.toLowerCase(), d: A.pb },
    { k: 'aht', v: onFmtM(A.aht), n: 'AHT (min)', s: 'Tiempo medio de operación', d: A.aht },
    { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta', d: A.asa },
    { k: 'ata', v: onFmtS(A.ata), n: 'ATA', s: 'Espera de quien colgó', d: A.ata },
  ].map(function (x) { return x.d === null ? { v: '—', n: x.n, s: 'Sin dato para el periodo', na: true } : x; });
  // MOBILIZE: Eficacia y Solución en primer contacto, después de la tasa de abandono, como en su fila de siempre.
  return onFicha().eficacia ? l.slice(0, 6).concat(omTarjetas(), l.slice(6)) : l;
}
// Los ocho de su «Tráfico de WhatsApp» (23/12/2026). El nivel de servicio, ponderado por los recibidos y sin meta, como allá. Los otros dos
// («% contestado en 0 a 3 minutos» y «Conversaciones contestadas») salen de otra base y van con sus rangos (orlant-nuevo-siempre.js).
function _onKpisSiempreWa() {
  var rows = onFiltrarFlujo(_on.datos.wpp, _on.f), A = onAgregar(rows, 'wpp'), hay = rows.length > 0;
  var pct = function (n) { return n == null || !A.i ? null : Math.round(n / A.i * 1000) / 10; }, pa = pct(A.a), pb = pct(A.b), P = _onMetaPb(pb); // un decimal, como la tarjeta de siempre
  return [
    { k: 'i', v: onFmtN(A.i), n: 'Chats recibidos', s: 'Número de chats', d: hay ? A.i : null },
    { k: 'a', v: onFmtN(A.a), n: 'Chats contestados', s: 'Número de chats', d: hay ? A.a : null },
    { k: 'b', v: onFmtN(A.b), n: 'Chats abandonados', s: 'Se fueron en la espera', d: A.b },
    { k: 'n20', v: _onPct2(A.n20), n: 'Nivel de servicio (20 s)', s: 'Contestados en 20 s o menos', t: 'Ponderado por los chats recibidos', d: A.n20 },
    { k: 'pa', v: onFmtP(pa), n: 'Nivel de atención', s: ON_TXT.wpp.atencion, d: pa },
    { k: 'pb', v: onFmtP(pb), n: 'Tasa de abandono', s: P.s, e: P.e, t: 'Abandonados ÷ recibidos', d: pb },
    { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta', d: A.asa },
    { k: 'ata', v: onFmtS(A.ata), n: 'ATA', s: 'Espera de quien abandonó', d: A.ata },
  ].map(function (x) { return x.d === null ? { v: '—', n: x.n, s: 'Sin dato para el periodo', na: true } : x; });
}
function _onPct2(v) { return v == null ? '—' : v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' %'; }
// Debajo de la gráfica: los 7 indicadores por día o por mes (el mismo «Por día / Por mes») y el total del periodo elegido. En Infondo y Clínica
// Bivett la tabla va en el lugar de la gráfica, al pulsar su tarjeta.
function _onKpiDetalle(rows) {
  var n = onPorPeriodo(rows, false, 'call').filter(function (A) { return A.i > 0; }).length;
  return { k: 'det', v: onFmtN(n), n: 'Detalle por día', s: n === 1 ? 'Día con llamadas' : 'Días con llamadas', t: 'Los indicadores de cada día o de cada mes', d: n || null };
}
function _onVistaDetalle() { return { titulo: 'Detalle por ' + (_on.mes ? 'mes' : 'día'), sub: _onPeriodoTxt(), controles: onPerSeg(), cuerpo: _onTablaPerHtml() || _onVacio('Sin datos') }; }
function onTablaBasicaHtml() {
  var t = _onTablaPerHtml();
  return t && '<div class="on-card"><div class="on-cardh"><h3>Detalle por ' + (_on.mes ? 'mes' : 'día') + '</h3> <small>' + _onEsc(_onPeriodoTxt()) + '</small></div>' + t + '</div>';
}
function _onTablaPerHtml() {
  var wa = _onWa(), rows = onFiltrarFlujo(_onFilas(), _on.f), filas = onPorPeriodo(rows, _on.mes, _on.canal), que = _on.mes ? 'mes' : 'día';
  if (!filas.length) return '';
  var cols = [[_onT().ent, 'i', onFmtN], ['Contestadas', 'a', onFmtN], ['Abandonadas', 'b', onFmtN], ['% de abandono', 'pb', onFmtP], ['Nivel de servicio (20 s)', 'n20', onFmtP], ['ASA', 'asa', onFmtS], ['TMO / AHT (min)', 'aht', onFmtM]];
  if (onFicha().comoSiempre) cols = cols.slice(0, 3).concat([['Nivel de servicio (20\u00a0s)', 'n20', onFmtP], ['Nivel de atención', 'pa', onFmtP], ['Tasa de abandono', 'pb', onFmtP], ['AHT (min)', 'aht', onFmtM], cols[5], ['ATA', 'ata', onFmtS]]); // el orden de sus tarjetas
  if (wa) cols = [['Recibidos', 'i', onFmtN], ['Contestados', 'a', onFmtN], ['Abandonados', 'b', onFmtN]].concat(cols.slice(3).filter(function (c) { return c[1] !== 'aht'; })); // su WhatsApp no trae AHT
  var fila = function (t, A) { return '<tr><th scope="row">' + _onEsc(t) + '</th>' + cols.map(function (c) { return '<td data-l="' + c[0] + '">' + c[2](A[c[1]]) + '</td>'; }).join('') + '</tr>'; };
  return '<div class="on-tabla-wrap on-per-wrap" tabindex="0" role="region" aria-label="Detalle por ' + que + '"><table class="on-tabla on-per-tabla' + (onFicha().comoSiempre ? ' on-per-tabla--9' : '') + '"><thead><tr><th scope="col">' + (_on.mes ? 'Mes' : 'Día') + '</th>' + cols.map(function (c) { return '<th scope="col">' + c[0] + '</th>'; }).join('') + '</tr></thead>' +
    '<tbody>' + filas.map(function (A) { return fila((_on.mes ? onMesTxt : onDiaTxt)(A.k), A); }).join('') + '</tbody><tfoot>' + fila('Total', onAgregar(rows, _on.canal)) + '</tfoot></table></div>';
}
// Cada chat se enlaza con la cola de su tipificación por la hora en que se abrió, y esa hora se guarda desde el 11/12/2026
// (v1.350.0, desplegada el 11/12: la primera corrida que la guarda es la de las 7:00 del 12/12): de ahí salen el TMO y los
// chats al mismo tiempo de WhatsApp.
var ON_WA_ENLACE = 'La hora que enlaza cada chat con su cola se guarda desde el 11/12/2026 (corrida de las 7:00 del día siguiente)';
function _onKpisWa() {
  var d = _on.datos, f = _on.f, rows = onFiltrarFlujo(d.wpp, f), A = onAgregar(rows);
  var W = onRespuesta(rows, d.wans), ag = onAgendasCdr(rows, d.motw, d.agendaCodigos), T = onTmoWa(rows, d.tmw), ase = onAsesoresWa(rows, d.motw, d.agw), O = onOcupacionWa(d.ocw, f);
  var at = onAtendidasTasa(rows, 'wpp'); // los de las colas de entrada: Confirmaciones no tiene CDR
  return [
    { k: 'i', v: onFmtN(A.i), n: 'Chats recibidos', s: 'Número de conversaciones' },
    W.n ? { k: 'rt', v: onFmtP(W.a / W.n * 100), n: 'Atendidas de 0 a 3 min', s: 'Tiempo de respuesta', t: onFmtN(W.a) + ' de ' + onFmtN(W.n) + ' chats atendidos con tiempo' }
      : { v: '—', n: 'Atendidas de 0 a 3 min', s: (d.wans || []).length ? 'Sin tiempos para la cola o el periodo' : 'Sin tiempos de respuesta', na: true },
    { k: 'pa', v: onFmtP(A.pa), n: 'Nivel de atención', s: ON_TXT.wpp.atencion },
    ag != null && at ? { k: 'tag', v: onFmtP(ag / at * 100), n: 'Tasa de agenda', s: onFmtN(ag) + ' agendas / ' + onFmtN(at) + ' atendidos', t: at < A.a ? 'Sin los chats de Confirmaciones, que no tienen CDR de entrada' : '' } : { v: '—', n: 'Tasa de agenda', s: 'Sin CDR de WhatsApp para la cola o el periodo', na: true },
    A.pb != null ? { k: 'pb', v: onFmtP(A.pb), n: 'Abandono', s: _onMetaPb(A.pb).s, e: _onMetaPb(A.pb).e } : { v: '—', n: 'Abandono', s: 'Sin abandonados para la cola o el periodo', na: true },
    // Con pocos chats enlazados con su cola (ON_WA_ENLACE), se dice con cuántos sale el promedio.
    T && T.n ? { k: 'tmow', v: onFmtS(T.promedio), n: 'TMO / AHT', s: T.n < at * 0.9 ? 'Con ' + onFmtN(T.n) + ' de ' + onFmtN(at) + ' chats atendidos' : 'Tiempo del chat con el asesor (CDR)', t: 'Promedio en ' + onFmtN(T.n) + ' chats de entrada' + (T.x ? ' · no incluye ' + onFmtN(T.x) + ' chats abiertos 24 h o más' : '') }
      : { v: '—', n: 'TMO / AHT', s: at ? 'Se guarda desde el 11/12/2026' : 'Sin CDR de WhatsApp para la cola o el periodo', t: at ? ON_WA_ENLACE : '', na: true },
    A.asa != null ? { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta' } : { v: '—', n: 'ASA', s: 'Sin dato para el periodo', na: true },
    O ? { k: 'ocu', v: onFmtP(O.promedio), n: 'Ocupación', s: 'Chat abierto ÷ (conectado − auxiliares)', t: 'Tiempo con al menos un chat abierto (una sola vez aunque haya varios) ÷ (conectado − auxiliares)' }
      : { v: '—', n: 'Ocupación', s: 'Sin ocupación de WhatsApp para el periodo', na: true },
    ase != null ? { k: 'ase', v: onFmtN(ase), n: 'Número de asesores', s: 'Que tipificaron agendas (CDR)' } : { v: '—', n: 'Número de asesores', s: 'Sin CDR de WhatsApp para la cola o el periodo', na: true },
  ];
}
function _onKpisLlamadas() {
  var d = _on.datos, f = _on.f, rows = onFiltrarFlujo(d.call, f), A = onAgregar(rows);
  var ag = onAgendasCdr(rows, d.mot, d.agendaCodigos), ase = onAsesoresAgenda(rows, d.agd, f.lineas), O = onOcupacion(d.ocu, f);
  return [
    { k: 'i', v: onFmtN(A.i), n: 'Llamadas recibidas', s: 'Número de llamadas' },
    { k: 'n20', v: onFmtP(A.n20), n: 'Nivel de servicio (20 s)', s: _onMetaN20(A.n20).s, e: _onMetaN20(A.n20).e },
    { k: 'pa', v: onFmtP(A.pa), n: 'Nivel de atención', s: ON_TXT.call.atencion },
    ag != null && A.a ? { k: 'tag', v: onFmtP(ag / A.a * 100), n: 'Tasa de agenda', s: onFmtN(ag) + ' agendas / ' + onFmtN(A.a) + ' atendidas' } : { v: '—', n: 'Tasa de agenda', s: 'Sin CDR para la línea o el periodo', na: true },
    { k: 'pb', v: onFmtP(A.pb), n: 'Abandono', s: _onMetaPb(A.pb).s, e: _onMetaPb(A.pb).e },
    A.aht != null ? { k: 'aht', v: onFmtM(A.aht), n: 'TMO / AHT (min)', s: 'Tiempo medio de operación' } : { v: '—', n: 'TMO / AHT (min)', s: 'Sin dato para el periodo', na: true },
    A.asa != null ? { k: 'asa', v: onFmtS(A.asa), n: 'ASA', s: 'Velocidad media de respuesta' } : { v: '—', n: 'ASA', s: 'Sin dato para el periodo', na: true },
    O ? (function () {
      var e = onOcupacionEstado(O.promedio);
      if (!e) return { k: 'ocu', v: onFmtP(O.promedio), n: 'Ocupación', s: 'Ocupado ÷ (conectado − auxiliares)' };
      return { k: 'ocu', v: onFmtP(O.promedio), n: 'Ocupación', s: 'Meta ' + onMetaOcu() + ' · ' + (e === 'meta' ? 'Cumple' : e === 'bajo' ? 'Por debajo' : 'Por encima'), e: e === 'meta' ? 'good' : e === 'bajo' ? 'warn' : 'bad' };
    })() : { v: '—', n: 'Ocupación', s: 'Sin ocupación para el periodo', na: true },
    ase != null ? { k: 'ase', v: onFmtN(ase), n: 'Número de asesores', s: 'Que registraron agendas' } : { v: '—', n: 'Número de asesores', s: 'Sin agendas para la línea o el periodo', na: true },
  ].concat(typeof onNcKpiInbound === 'function' ? onNcKpiInbound() : []); // 15/12 (Edwin): no conectadas y el tiempo invertido en ellas (orlant-nuevo-salida.js)
}

// Botones de opciones (los «seg» del HTML).
function onSeg(attr, opciones, actual, etiqueta, clase) {
  return '<span class="on-seg' + (clase ? ' ' + clase : '') + '" role="group" aria-label="' + _onEsc(etiqueta) + '">' + opciones.map(function (o) {
    return '<button type="button" ' + attr + '="' + _onEsc(o[0]) + '" class="' + (o[0] === actual ? 'on' : '') + '" aria-pressed="' + (o[0] === actual) + '">' + _onEsc(o[1]) + '</button>';
  }).join('') + '</span>';
}
// «Por día / Por mes» de Inbound (15/12): los mismos botones de Outbound («Agrupar»).
function onPerSeg() { return onSeg('data-on-per', [['dia', 'Por día'], ['mes', 'Por mes']], _on.mes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v'); }
function _onPerTxt() { return _on.mes ? 'por mes' : 'por día'; }
function _onPeriodo(d) { return _on.mes ? d.slice(0, 7) : d; }
// Periodo elegido en palabras (la «ctx» del HTML): «Diciembre 2026», «Día 3 de Noviembre», «desde 01/11/2026 …».
function _onPeriodoTxt() {
  var f = _on.f, MS = f.meses.slice().sort(), per = 'Todo el periodo' + (onAnioElegido(f) ? ' (' + f.anio + ')' : '');
  if (f.dia) per = String(f.dia).length > 2 ? onDiaTxt(f.dia) : 'Día ' + f.dia + (MS.length ? ' de ' + MS.map(function (m) { return ON_MESES[Number(m.slice(5)) - 1]; }).join(', ') : '');
  else if (MS.length) per = MS.map(onMesTxt).join(', ');
  if ((f.desde || f.hasta) && !f.dia && !MS.length && onFicha().fechasLibres) return (f.desde ? 'Desde ' + onFechaLarga(f.desde) + (f.hasta ? ' hasta ' : '') : 'Hasta ') + onFechaLarga(f.hasta); // solo el rango
  if (f.desde || f.hasta) per += ' · ' + (f.desde ? 'desde ' + onFechaLarga(f.desde) : '') + (f.desde && f.hasta ? ' ' : '') + (f.hasta ? 'hasta ' + onFechaLarga(f.hasta) : '');
  return per;
}
// «de Diciembre 2026», «para Diciembre 2026»; y un rango solo, sin preposición: «desde 10/09/2026 hasta 05/10/2026».
function _onDelPeriodo(prep, per) { return /^(Desde|Hasta) /.test(per) ? ' ' + per.charAt(0).toLowerCase() + per.slice(1) : prep + per; }
function _onLineasTxt() {
  var f = _on.f;
  if (f.lineas.length === _on.skills.length) return _onT().todas;
  return f.lineas.map(function (s) { return onNombreLinea(s, _on.canal); }).join(' + ') || 'Ninguna';
}
// Los periodos (días, o meses con «Por mes») de las filas, en orden.
function _onPeriodos(rows) { return Object.keys(rows.reduce(function (x, r) { x[_onPeriodo(r.d)] = 1; return x; }, {})).sort(); }
function _onVacio(t) { return '<div class="on-empty">' + _onEsc(t) + '</div>'; }
function _onCifras(l) { return svCifras(l); }

// ── La tarjeta de la gráfica (una sola, como el HTML): el flujo o el indicador elegido ──
function onGraficaHtml() {
  var m = _on.metrica, T0 = _onT();
  var r = !m ? _onVistaFlujo() : m === 'ocu' && _onWa() ? _onVistaOcuWa() : m === 'ocu' ? _onVistaOcu() : m === 'acw' ? _onVistaAcw() : m === 'talk' ? _onVistaTalk()
    : m === 'nc' ? onNcVista() : m === 'det' ? _onVistaDetalle() : m === 'ef' || m === 'fcr' ? omVista(m) : m === 'mot' ? _onVistaMot() : m === 'sim' ? onSimHtml() : m === 'ina' || m === 'asi' ? onInaHtml(m === 'asi') : _onVistaMetrica(m);
  var volver = m ? '<button type="button" class="on-back" data-on-accion="volver">' + T0.volver + '</button>' : '';
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + _onEsc(r.titulo) + '</h3> <small>' + (r.subHtml || _onEsc(r.sub || '')) + '</small>' + (r.controles || '') + volver + '</div>' +
    r.cuerpo + (r.leyenda || '') + '</div>';
}

// Flujo por día o por mes (renderVol del HTML): franja del nivel de servicio arriba y barras de entrantes y atendidas abajo.
function _onVistaFlujo() {
  var d = _on.datos, wa = _onWa(), T0 = _onT();
  var rows = onFiltrarFlujo(_onFilas(), _on.f), lbl = _on.mes ? _onEtqMes : _onEtqDia;
  var dias = _onPeriodos(rows), na = !!onFicha().comoSiempre, franja = na ? 'Nivel de atención' : 'Nivel de servicio 20 s', meta = na ? null : onFicha().metas.n20;
  var ns = !wa || na; // la franja de arriba: en el WhatsApp de ORLANT no va
  var r = { titulo: T0.flujo, sub: T0.ent + ' vs. ' + T0.ate.toLowerCase() + ' · ' + _onPerTxt() + (ns ? ' · ' + franja.toLowerCase() : ''), controles: onPerSeg() };
  if (!dias.length) { r.controles = ''; r.cuerpo = _onVacio('Sin datos'); return r; }
  var c = { ent: onSerie(0), ate: onSerie(1), ns: onSerie(2) };
  // Una gráfica del total o, en Clínica Aurora, también una por línea o cola («Por línea», 23/12/2026).
  var grupos = na ? _on.f.lineas.map(function (s) { return { s: s, rows: rows.filter(function (q) { return q.s === s; }) }; }).filter(function (g) { return g.rows.length; }) : [];
  if (grupos.length > 1) r.controles += onSeg('data-on-vista', [['lineas', 'Por línea'], ['total', 'Total']], _on.flujoPorLinea ? 'lineas' : 'total', 'Vista', 'on-seg-v');
  if (grupos.length < 2 || !_on.flujoPorLinea) r.cuerpo = _onFlujoSvg(rows, dias, lbl, c, ns, T0.flujo);
  else r.cuerpo = grupos.map(function (g) { var n = onNombreLinea(g.s, _on.canal); return '<div class="on-mpanel"><h4 class="on-flujo-cola">' + _onEsc(n) + '</h4>' + _onFlujoSvg(g.rows, dias, lbl, c, ns, T0.flujo + ' · ' + n) + '</div>'; }).join('');
  r.leyenda = svLeyenda([{ t: T0.ent, c: c.ent }, { t: T0.ate, c: c.ate }].concat(!ns ? [] : [{ t: franja, c: c.ns, forma: 'punto' }].concat(meta == null ? [] : [{ t: 'Cumple meta', cls: 'on-ley-ok', forma: 'punto' }, { t: 'No cumple', cls: 'on-ley-mal', forma: 'punto' }])));
  return r;
}
function _onFlujoSvg(rows, dias, lbl, c, ns, titulo) {
  var d = _on.datos, wa = _onWa(), T0 = _onT(), na = !!onFicha().comoSiempre, franja = na ? 'Nivel de atención' : 'Nivel de servicio 20 s', meta = na ? null : onFicha().metas.n20;
  var filas = dias.map(function (x) { var del = rows.filter(function (q) { return _onPeriodo(q.d) === x; }); var A = onAgregar(del, _on.canal); A.W = wa && d.wans ? onRespuesta(del, d.wans) : null; return A; });
  var tips = filas.map(function (A, j) {
    var t = '<b>' + svEsc(lbl(dias[j], true)) + '</b><br><span style="color:' + c.ent + '">●</span> ' + T0.ent + ': ' + onFmtN(A.i) + '<br><span style="color:' + c.ate + '">●</span> ' + T0.ate + ': ' + onFmtN(A.a) +
      '<br>' + T0.aba + ': ' + (A.b == null ? '—' : onFmtN(A.b));
    if (ns) return t + '<br><span style="color:' + c.ns + '">●</span> ' + (na ? franja : 'NS 20 s') + ': <b>' + onFmtP(na ? A.pa : A.n20) + '</b>';
    var W = A.W;
    return W && W.n ? t + '<br>Tiempo de respuesta<br>0 a 3 min: <b>' + onFmtP(W.a / W.n * 100) + '</b> · 3 a 5 min: <b>' + onFmtP(W.b / W.n * 100) + '</b> · más de 5 min: <b>' + onFmtP(W.c / W.n * 100) + '</b>' : t;
  });
  return svFlujo({ dias: dias, filas: filas, ns: ns, campo: na ? 'pa' : 'n20', franja: franja, meta: meta, unidad: T0.unidad, c: c, ct: { ent: _onTxtSerie(0), ate: _onTxtSerie(1) }, etq: lbl, tips: tips, titulo: titulo + ' ' + _onPerTxt() });
}

// Indicador por día o por mes (renderMetric del HTML): una gráfica por línea («Por línea») o el total, con la meta.
function _onFormato(tipo, key) { return tipo === 'p' ? svPct : tipo === 'n' ? svNumero : key === 'aht' ? onFmtM : onFmtS; }
function _onVistaMetrica(m) {
  var d = _on.datos, f = _on.f, wa = _onWa(), T0 = _onT();
  var key = m === 'rt' ? _on.rt : m, X = onMetrica(key, _on.canal);
  var cant = !!X.cant && _on.unidad === 'n', unidad = cant ? 'n' : 'p';
  var tipo = cant ? 'n' : X.tipo;
  var M = { kind: tipo, f: _onFormato(tipo, key), goal: cant ? null : X.meta || null };
  var per = _onPerTxt(), lbl = _on.mes ? _onEtqMes : _onEtqDia;
  var r = { titulo: (key === 'i' ? T0.rec : X.t) + ' ' + per, sub: cant ? X.cantT + ' ' + per : key === 'i' ? 'Número de ' + (wa ? 'chats' : 'llamadas') + ' ' + per : X.sub || '', controles: onPerSeg() };
  if (X.cant) r.controles += onSeg('data-on-unidad', [['p', '%'], ['n', 'Cantidad']], _on.unidad, 'Unidad', 'on-seg-v');
  var rows = onFiltrarFlujo(_onFilas(), f);
  // Las líneas con datos del indicador (una cola sin tiempos de respuesta no sale «Por línea»).
  var S = onSerieMetrica(key, d, f, true, unidad, _on.canal, _on.mes);
  var conDato = S.grupos.filter(function (g) { return g.valores.some(function (v) { return v != null; }); });
  var porLinea = m === 'rt' ? _on.rtPorLinea : _on.porLinea;
  if (conDato.length > 1 && key !== 'ase') r.controles += onSeg('data-on-vista', [['lineas', 'Por línea'], ['total', 'Total']], porLinea ? 'lineas' : 'total', 'Vista', 'on-seg-v');
  // Como el HTML: «% / Cantidad» y «Por línea / Total» primero; el tiempo de respuesta va después, junto a «← Ver flujo».
  if (m === 'rt') r.controles += onSeg('data-on-rt', [['r3', '0 a 3 min'], ['r35', '3 a 5 min'], ['r5', 'Más de 5 min']], _on.rt, 'Tiempo de respuesta', 'on-seg-v');
  if (!S.dias.length) { r.controles = ''; r.cuerpo = _onVacio('Sin datos'); return r; }
  if (conDato.length > 1 && porLinea && key !== 'ase') {
    r.cuerpo = conDato.map(function (g, j) {
      var ultimo = j === conDato.length - 1;
      var del = rows.filter(function (q) { return q.s === g.clave; });
      var v = onValorDia(key, del, d, [g.clave], unidad, _on.canal);
      return '<div class="on-mpanel">' + svPanel(M, S.dias, g.valores, onColorLinea(g.clave), g.nombre, { H: ultimo ? 230 : 200, showX: ultimo, title: true,
        summary: 'Periodo · ' + (cant ? X.cantT : X.t) + ': ' + (v == null ? '—' : M.f(v)), etq: lbl }) + '</div>';
    }).join('');
    r.leyenda = M.goal ? svLeyenda([{ t: 'Meta', forma: 'raya', cls: 'on-ley-meta' }]) : '';
    return r;
  }
  var T = onSerieMetrica(key, d, f, false, unidad, _on.canal, _on.mes);
  var una = conDato.length === 1 ? conDato[0] : null;
  var nombre = una ? una.nombre : 'Total', color = una ? onColorLinea(una.clave) : onSerie(0);
  r.cuerpo = svPanel(M, T.dias, T.grupos[0].valores, color, nombre, { H: 360, showX: true, etq: lbl });
  r.leyenda = svLeyenda([{ t: nombre, c: color, forma: 'punto' }].concat(M.goal ? [{ t: 'Meta', forma: 'raya', cls: 'on-ley-meta' }] : []));
  return r;
}

// Ocupación por asesor (renderOcu del HTML): línea de mayor a menor, la franja de la meta 75–85 % y cada punto en su estado.
function _onVistaOcu() {
  var O = onOcupacion(_on.datos.ocu, _on.f);
  var meta = onMetaOcu(), M = onFicha().metas;
  var r = { titulo: 'Ocupación por asesor', sub: _onPeriodoTxt() + (meta ? ' · meta ' + meta : '') };
  if (!O || !O.porAsesor.length) { r.cuerpo = _onVacio('Sin ocupación por asesor para el periodo.'); return r; }
  var est = { meta: ['on-sv-ok', 'En meta'], bajo: ['on-sv-alerta', 'Por debajo'], alto: ['on-sv-mal', 'Por encima'] };
  var items = O.porAsesor.map(function (a) {
    var e = est[onOcupacionEstado(a.ocupacion)] || [null, ''];
    return { n: a.agente, v: a.ocupacion, cls: e[0], tip: '<b>' + svEsc(a.agente) + '</b><br>Ocupación: <b>' + onFmtP(a.ocupacion) + '</b>' + (e[1] ? ' · ' + e[1] : '') + '<br>Días: ' + onFmtN(a.dias) + '<br>Conectado: ' + onFmtHm(a.loginSeg) + '<br>En llamada + ACW: ' + onFmtHm(a.ocupadoSeg) };
  });
  var top = Math.max.apply(null, items.map(function (x) { return x.v; }));
  r.cuerpo = svPorAsesor({ items: items, c: onSerie(0), max: Math.max(100, Math.ceil(top / 10) * 10), ejeTxt: function (v) { return Math.round(v) + '%'; }, valTxt: svPct, banda: meta ? [M.ocuMin, M.ocuMax, 'Meta ' + meta] : null, titulo: 'Ocupación por asesor' });
  r.leyenda = !meta ? '' : svLeyenda([{ t: 'En meta (' + meta + ')', cls: 'on-ley-ok', forma: 'punto' }, { t: 'Por debajo', cls: 'on-ley-alerta', forma: 'punto' }, { t: 'Por encima', cls: 'on-ley-mal', forma: 'punto' }]);
  return r;
}
// Ocupación de WhatsApp por asesor (renderOcuW del HTML).
function _onVistaOcuWa() {
  var O = onOcupacionWa(_on.datos.ocw, _on.f);
  var r = { titulo: 'Ocupación WhatsApp por asesor', sub: _onPeriodoTxt() + ' · tiempo con al menos un chat abierto ÷ (conectado − auxiliares) · todos los asesores, sin filtro de cola' };
  if (!O || !O.porAsesor.length) { r.cuerpo = _onVacio('Sin ocupación de WhatsApp para el periodo.'); return r; }
  var c = onSerie(3);
  var wa = O.porAsesor.reduce(function (t, a) { return t + (a.waSeg || 0); }, 0), base = O.porAsesor.reduce(function (t, a) { return t + (a.baseSeg || 0); }, 0);
  var items = O.porAsesor.map(function (a) {
    return { n: a.agente, v: a.ocupacion, tip: '<b>' + svEsc(a.agente) + '</b><br>Ocupación WhatsApp: <b>' + onFmtP(a.ocupacion) + '</b><br><br>Tiempo con al menos un chat abierto: ' + onFmtHm(a.waSeg) + '<br>Disponible: <b>' + onFmtHm(a.baseSeg) + '</b><br>Días: ' + onFmtN(a.dias) };
  });
  var top = Math.max.apply(null, items.map(function (x) { return x.v; }).concat([100]));
  r.cuerpo = _onCifras([[onFmtP(O.promedio), 'Ocupación WhatsApp', _onTxtSerie(3)], [onFmtHm(wa), 'Tiempo con al menos un chat abierto'], [onFmtHm(base), 'Tiempo disponible (conectado − auxiliares)'], [onFmtN(O.porAsesor.length), 'Asesores con chats']]) +
    svPorAsesor({ items: items, c: c, max: svPaso(top * 1.1 / 4) * 4, ejeTxt: function (v) { return Math.round(v) + '%'; }, valTxt: function (v) { return Math.round(v) + '%'; }, linea100: true, titulo: 'Ocupación WhatsApp por asesor' }) +
    '<p class="on-note">Los chats que se cruzan cuentan una sola vez y nunca más que el tiempo disponible del día.</p>';
  r.leyenda = svLeyenda([{ t: 'Ocupación WhatsApp', c: c, forma: 'punto' }, { t: '100 %', forma: 'raya', cls: 'on-ley-meta' }]);
  return r;
}
// ACW promedio por asesor (renderAcw del HTML).
function _onVistaAcw() {
  var W = onAcw(_on.datos.ocu, _on.f);
  var r = { titulo: 'ACW promedio por asesor', sub: _onPeriodoTxt() + ' · ACW ÷ llamadas (entrada y salida juntas) · todos los asesores, sin filtro de línea' };
  if (!W || !W.porAsesor.length) { r.cuerpo = _onVacio('Todavía no hay ACW guardado para este periodo. Se guarda desde el 10/12/2026 con la corrida de las 7:00 del día siguiente; los días anteriores no tienen este dato.'); return r; }
  var c = onSerie(1);
  var items = W.porAsesor.map(function (a) { return { n: a.agente, v: a.promedio, tip: '<b>' + svEsc(a.agente) + '</b><br>ACW promedio: <b>' + onFmtSeg1(a.promedio) + '</b> por llamada<br>ACW total: ' + onFmtHm(a.acwSeg) + '<br>Llamadas: ' + onFmtN(a.llamadas) }; });
  var top = Math.max.apply(null, items.map(function (x) { return x.v; }).concat([1]));
  r.cuerpo = _onCifras([[onFmtSeg1(W.promedio), 'ACW promedio por llamada', _onTxtSerie(1)], [onFmtHm(W.acwSeg), 'ACW total'], [onFmtN(W.llamadas), 'Llamadas (entrada + salida)'], [onFmtN(W.porAsesor.length), 'Asesores']]) +
    svPorAsesor({ items: items, c: c, max: svPaso(top * 1.15 / 4) * 4, pad: { l: 64, r: 24, t: 30, b: 104 }, ejeTxt: onFmtSeg1, valTxt: onFmtSeg1, ref: { v: W.promedio, txt: 'Promedio ' + onFmtSeg1(W.promedio) }, titulo: 'ACW promedio por asesor' }) +
    '<p class="on-note">Wolkvox no separa el ACW de entrada y de salida: este promedio incluye las dos. Con ACW guardado: ' + W.dias.length + (W.dias.length === 1 ? ' día' : ' días') + ' (' + onFechaLarga(W.dias[0]) + ' a ' + onFechaLarga(W.dias[W.dias.length - 1]) + '); no cambia con el filtro de línea.</p>';
  r.leyenda = svLeyenda([{ t: 'ACW promedio por asesor', c: c, forma: 'punto' }, { t: 'Promedio general', forma: 'raya', cls: 'on-ley-prom' }]);
  return r;
}
// Talk promedio por día o mes (renderTalk del HTML). Desde el 15/12 con «Por día / Por mes» (antes un interruptor).
function _onVistaTalk() {
  var T = onTalk(_on.datos.mot, _on.f, _on.mes);
  var r = { titulo: 'Talk promedio', sub: _onLineasTxt() + ' · CDR, llamadas inbound · ' + _onPerTxt(), controles: onPerSeg() };
  if (!T) { r.controles = ''; r.cuerpo = _onVacio('No hay datos de talk para los filtros elegidos.'); return r; }
  var c = onSerie(0), lbl = _on.mes ? _onEtqMes : _onEtqDia;
  var pts = T.serie.filter(function (x) { return x.promedio != null; }).map(function (x) { return { k: x.periodo, v: x.promedio, n: x.llamadas }; });
  r.cuerpo = _onCifras([[onFmtM(T.promedio) + ' min', 'Talk promedio del periodo'], [onFmtN(T.llamadas), 'Llamadas inbound con duración'], [onFmtHm(T.promedio * T.llamadas), 'Tiempo total en conversación']]) +
    svTalk(pts, { c: c, avg: T.promedio, fmtM: onFmtM, lbl: lbl, tip: function (x) { return '<b>' + svEsc(lbl(x.k, true)) + '</b><br>Talk promedio: <b>' + onFmtM(x.v) + ' min</b><br>Llamadas inbound: ' + onFmtN(x.n); } });
  r.leyenda = svLeyenda([{ t: 'Talk promedio', c: c, forma: 'punto' }, { t: 'Promedio del periodo', forma: 'raya', cls: 'on-ley-prom' }]);
  return r;
}
// Motivos (renderMot del HTML): torta de los 10 primeros y «Otros», cifras y la «Distribución» con su total.
function _onMotivosActuales() {
  var d = _on.datos, f = _on.f;
  if (_onWa()) return onMotivos(d.motw, f, f.lineas);
  return onMotivos(d.mot, f, _on.motSub === 'all' || f.lineas.indexOf(_on.motSub) === -1 ? f.lineas : [_on.motSub]);
}
function _onVistaMot() {
  var wa = _onWa(), f = _on.f;
  var r = { titulo: wa ? 'Motivos de atención' : 'Motivo de llamadas', controles: '' };
  // Como el HTML: «Todo / General / Regímenes» solo con la Línea General (sus dos skills) elegida.
  var gen = !wa && f.lineas.length === 2 && onGrupoActivo(f.lineas, _on.skills) === 'gen';
  if (!gen) _on.motSub = 'all';
  else r.controles = onSeg('data-on-motsub', [['all', 'Todo']].concat(f.lineas.map(function (s) { return [s, onNombreSkill(s).replace(/^Línea /, '')]; })), _on.motSub, 'Línea', 'on-seg-v');
  var colas = wa ? f.lineas.filter(onColaEntrada) : [];
  r.sub = wa ? (colas.length === _on.skills.filter(onColaEntrada).length ? 'Todas las colas de entrada' : colas.map(onNombreCola).join(' + ') || 'Ninguna cola de entrada') + ' · sin Confirmaciones' : _onLineasTxt();
  var M = _onMotivosActuales();
  if (!M.total) { r.cuerpo = _onVacio(wa ? 'No hay chats de entrada tipificados para los filtros elegidos (Confirmaciones no entra).' : 'No hay llamadas tipificadas para los filtros elegidos.'); return r; }
  r.cuerpo = _onMotCuerpo(M, wa ? 'chats' : 'llamadas', wa ? 'Chats tipificados' : 'Llamadas tipificadas');
  return r;
}
// Cifras, torta y «Distribución» de unos motivos (onMotivos): Inbound y Outbound. `o`: los textos de la Tipificación de Clínica Aurora, que
// son otros (orlant-nuevo-aurora-mas.js): { cifras, distintos, principal, otros, agrupa, titulo, pct }.
var _ON_MOT_TXT = { cifras: [], distintos: 'Motivos distintos', principal: 'Motivo principal', otros: 'otros', agrupa: 'Ver los motivos agrupados en Otros', titulo: '', pct: null };
function _onMotCuerpo(M, unidad, txtTotal, o) {
  o = Object.assign({}, _ON_MOT_TXT, o);
  var pct = o.pct || onFmtP;
  var distintos = M.porciones.reduce(function (t, p) { return t + (p.otros ? p.otros.length : 1); }, 0);
  var slices = M.porciones.map(function (p, i) { return { name: p.motivo, n: p.n, c: p.otros ? null : onSerie(i), otros: !!p.otros }; });
  var filas = M.porciones.map(function (p, i) {
    var punto = '<i' + (p.otros ? ' class="on-mot-otros-c"' : ' style="background:' + onSerie(i) + '"') + '></i>';
    var celdas = '<span class="on-mot-n">' + onFmtN(p.n) + '</span><span class="on-mot-p">' + pct(p.pct) + '</span>';
    if (!p.otros) return '<div class="on-mot-row" data-on-pi="' + i + '">' + punto + '<span>' + _onEsc(p.motivo) + '</span>' + celdas + '</div>';
    return '<details class="on-mot-otros"><summary class="on-mot-row" data-on-pi="' + i + '" title="' + o.agrupa + '">' + punto + '<span>' + _onEsc(p.motivo) + ' <b class="on-chev"><span class="on-chev-ver">Ver detalle ▾</span><span class="on-chev-ocultar">Ocultar ▴</span></b></span>' + celdas + '</summary>' +
      '<div class="on-otros-list">' + p.otros.map(function (x) { return '<div class="on-mot-row on-mot-sub"><i></i><span>' + _onEsc(x.motivo) + '</span><span class="on-mot-n">' + onFmtN(x.n) + '</span><span class="on-mot-p">' + pct(x.n / M.total * 100) + '</span></div>'; }).join('') + '</div></details>';
  }).join('');
  var hayOtros = M.porciones.some(function (p) { return p.otros; });
  return _onCifras(o.cifras.concat([[onFmtN(M.total), txtTotal], [onFmtN(distintos), o.distintos], [M.porciones[0].motivo, o.principal + ' · ' + pct(M.porciones[0].pct), null, 'on-cifra-txt']])) +
    '<div class="on-mot-grid"><div class="on-card on-card2 on-mot-torta">' + svTorta(slices, M.total, unidad, _onTxtSobre, o.titulo, o.pct) + '</div>' +
    '<div class="on-card on-card2"><div class="on-cardh"><h4>Distribución</h4> <small>Top ' + (M.porciones.length - (hayOtros ? 1 : 0)) + (hayOtros ? ' + ' + o.otros : '') + '</small></div><div class="on-mot-leg">' + filas +
    '<div class="on-mot-row on-mot-total"><i></i><span>Total</span><span class="on-mot-n">' + onFmtN(M.total) + '</span><span class="on-mot-p">' + pct(100) + '</span></div></div></div></div>';
}

// «Chats abiertos al mismo tiempo» (renderSim del HTML): se pide al servidor con las colas de entrada elegidas.
function _onNotaColas() {
  var c = _on.datos.chatsInfo;
  if (!c || !c.total) return '';
  var con = c.total - c.sinCola;
  return ' Chats con la cola identificada: ' + onFmtN(con) + ' de ' + onFmtN(c.total) + ' (' + onFmtP(con / c.total * 100) + '). ' + ON_WA_ENLACE + '.';
}
function _onColasSim() { return onOrdenColas(_on.f.lineas.filter(onColaEntrada)); }
var _onSimPedido = 0;
function _onPedirSim(colas) {
  var clave = colas.join('|'), mio = ++_onSimPedido;
  _on.simClave = clave; _on.sim = null; _on.simError = null; _on.simCargando = true;
  var listo = function () { if (_on.abierto && _on.metrica === 'sim') onRender(); };
  apiRequest('GET', onFicha().ruta + '/simultaneos?colas=' + encodeURIComponent(clave)).then(function (r) {
    if (mio !== _onSimPedido) return;
    _on.sim = r; _on.simCargando = false; listo();
  }, function (e) {
    if (mio !== _onSimPedido) return;
    _on.simError = e || new Error('Error'); _on.simCargando = false; listo();
  });
}
function onFmt1(v) { return v == null ? '—' : v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
function _onH4(t, s, x) { return '<div class="on-ina-h"><h4>' + _onEsc(t) + '</h4><small>' + _onEsc(s) + '</small>' + (x || '') + '</div>'; }
function onSimHtml() {
  var colas = _onColasSim(), todas = _on.skills.filter(onColaEntrada);
  var r = { titulo: 'Chats abiertos al mismo tiempo' };
  r.sub = (colas.length && colas.length === todas.length ? 'Todas las colas de entrada' : colas.map(onNombreCola).join(' + ') || 'Ninguna cola de entrada') + ' · CDR de WhatsApp';
  var clave = colas.join('|');
  if (!colas.length) { r.cuerpo = _onVacio('Elige al menos una cola de entrada (Confirmaciones no entra).'); return r; }
  if (_on.simClave !== clave) _onPedirSim(colas);
  if (_on.simCargando) { r.cuerpo = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Calculando…</div>'; return r; }
  if (_on.simError) { r.cuerpo = '<div class="on-vacio" role="alert"><p>No se pudo calcular: ' + _onEsc(_on.simError.message) + '</p><button type="button" class="on-btn" data-on-accion="sim-reintentar">Intentar de nuevo</button></div>'; return r; }
  var S = onSimultaneos(_on.sim, _on.f, _on.mes);
  if (!S) { r.cuerpo = _onVacio('No hay chats con la cola identificada para los filtros elegidos. ' + ON_WA_ENLACE + '.'); return r; }
  r.controles = onPerSeg();
  r.cuerpo = _onSimCuerpo(S, _on.mes, '', _onNotaColas());
  return r;
}
// Cifras, gráficas y nota de «al mismo tiempo» (onSimultaneos): Inbound y Outbound.
function _onSimCuerpo(S, porMes, controles, nota) {
  var c = onSerie(3), lbl = porMes ? _onEtqMes : _onEtqDia;
  var L1 = svLineaPeriodo(S.serie.map(function (x) { return { k: x.periodo, v: x.promedio, x: x }; }), { c: c, avg: S.promedio, fmt: onFmt1, fmtAvg: onFmt1, lbl: lbl, titulo: 'Promedio de chats abiertos al mismo tiempo',
    tip: function (p) { return '<b>' + svEsc(lbl(p.k, true)) + '</b><br>Promedio de chats abiertos al mismo tiempo: <b>' + onFmt1(p.v) + '</b><br>Máximo: <b>' + onFmtN(p.x.maximo) + '</b> (' + svEsc(p.x.maxAsesor) + ')'; } });
  var L2 = svSimAsesor(S.porAsesor.map(function (a) {
    return { n: a.agente, avg: a.promedio, mx: a.maximo, tip: '<b>' + svEsc(a.agente) + '</b><br>Promedio al mismo tiempo: <b>' + onFmt1(a.promedio) + '</b><br>Máximo: <b>' + onFmtN(a.maximo) + '</b> (' + onFechaLarga(a.maxDia) + ')<br>Horas con al menos 1 chat abierto: ' + onFmtHm(a.segundos) };
  }), c, onFmt1, 'Chats abiertos al mismo tiempo por asesor');
  return _onCifras([[onFmt1(S.promedio), 'Promedio de chats abiertos al mismo tiempo', _onTxtSerie(3)], [onFmtN(S.maximo), 'Máximo · ' + S.maxAsesor + ' (' + onFechaLarga(S.maxDia) + ')'], [onFmtN(S.porAsesor.length), 'Asesores'], [onFmtN(S.chats), 'Chats incluidos']]) +
    '<div class="on-ina-grid"><div class="on-card on-card2 on-ina-full">' + _onH4('Promedio de chats abiertos al mismo tiempo', porMes ? 'por mes' : 'por día', controles) + L1 + '</div>' +
    '<div class="on-card on-card2 on-ina-full">' + _onH4('Por asesor', 'promedio (línea) y máximo (punto) en el periodo') + L2 + '</div></div>' +
    '<p class="on-note">Se cuentan los chats abiertos a nombre del asesor, aunque no los esté atendiendo en ese momento. Promedio = mientras tiene al menos un chat abierto. No entran los chats abiertos 24 h o más.' + nota + '</p>';
}

// ── Inasistencia y Citas asistidas (fase 3, «Ver más» de llamadas; renderIna y renderAsi del HTML) ──
// La base de inasistencia es por mes de la cita: la gráfica va por mes (el HTML también la tiene por día).
function _onPorMesTxt() { var a = onAnioElegido(_on.f); return 'por mes' + (a ? ' de ' + a : ''); }
function onInaHtml(asi) {
  var I = onInasistencia(_on.datos.ina, _on.f);
  var r = { titulo: asi ? 'Citas asistidas' : 'Inasistencia de citas', sub: 'Todas las líneas · por mes de la cita' + (I && I.parcial ? ' (el día o las fechas elegidas toman el mes completo)' : '') };
  if (!I || (asi ? !I.A.t : !I.A.prog)) { r.cuerpo = _onVacio('No hay citas' + (asi ? ' asistidas' : '') + _onDelPeriodo(' de ', _onPeriodoTxt()) + ' en la base de inasistencia (se carga por mes). Elige otro mes en el filtro Mes.'); return r; }
  var A = I.A, c = onSerie(asi ? 0 : 2);
  var conDato = function (x) { return asi ? x.t > 0 : x.prog > 0; };
  var serie = I.serie.filter(conDato);
  // La base es por mes: la línea muestra los meses del año (con un solo mes elegido sería un punto suelto) y el periodo
  // elegido va con el punto lleno. Las cifras, las barras y el promedio son del periodo elegido.
  var Y = onInasistencia(_on.datos.ina, { anio: _on.f.anio, meses: [], dia: '', desde: '', hasta: '' }) || I;
  var serieY = Y.serie.filter(conDato), selM = serie.map(function (x) { return x.mes; });
  var pts = serieY.map(function (x) { return { k: x.mes, v: asi ? x.t : x.pct, a: x }; });
  var marca = selM.length < serieY.length ? ' · punto lleno = periodo elegido' : '';
  if (asi) {
    var prom = A.t / (serie.length || 1);
    var items = function (arr) {
      return arr.filter(function (x) { return x.t > 0; }).sort(function (a, b) { return b.t - a.t || String(a.valor).localeCompare(String(b.valor), 'es'); })
        .map(function (x) { return { label: x.valor || 'Sin dato', n: x.t, c: c }; });
    };
    var ents = items(I.ent);
    var hb = function (l) { return svHbars(l, A.t, { fmtN: onFmtN, fmtP: onFmtP }); };
    r.cuerpo = _onCifras([[onFmtN(A.t), 'Citas asistidas', _onTxtSerie(0)], [onFmtN(Math.round(prom)), 'Promedio por mes'], [onFmtN(A.prog), 'Citas programadas (sin canceladas)'], [onFmtP(A.asis), 'Asistencia (asistidas / programadas)']]) +
      '<div class="on-ina-grid"><div class="on-card on-card2 on-ina-full">' + _onH4('Citas asistidas', 'Estado T · ' + _onPorMesTxt() + marca) +
      svLineaPeriodo(pts, { c: c, avg: prom, fmtAvg: function (v) { return onFmtN(Math.round(v)) + ' por mes (periodo)'; }, fmt: onFmtN, sel: selM, lbl: _onEtqMes, titulo: 'Citas asistidas por mes', tip: function (p) { return '<b>' + svEsc(onMesTxt(p.k)) + '</b><br>Citas asistidas: <b>' + onFmtN(p.v) + '</b><br>' + (selM.indexOf(p.k) !== -1 ? onFmtP(p.v / A.t * 100) + ' del total del periodo' : 'Fuera del periodo elegido'); } }) + '</div>' +
      '<div class="on-card on-card2">' + _onH4('Asistidas por sede', 'cantidad · % del total') + hb(items(I.sede)) + '</div>' +
      '<div class="on-card on-card2">' + _onH4('Asistidas por especialidad', 'cantidad · % del total') + '<div class="on-scroll">' + hb(items(I.esp)) + '</div></div>' +
      '<div class="on-card on-card2 on-ina-full">' + _onH4('Asistidas por entidad', onFmtN(ents.length) + ' entidades · menos de 5 citas = PARTICULAR / OTRA') + '<div class="on-scroll on-dos-col">' + hb(ents) + '</div></div></div>';
    return r;
  }
  var barras = function (arr, orden) {
    return arr.filter(function (x) { return x.prog > 0; }).sort(function (a, b) {
      return orden === 'n' ? (b.ina - a.ina || b.pct - a.pct) : (b.pct - a.pct || b.ina - a.ina);
    }).map(function (x) { return { label: x.valor || 'Sin dato', v: x.pct, ina: x.ina, prog: x.prog, c: c }; });
  };
  var o = { fmtP1: onFmtP, fmtN: onFmtN };
  var entsI = barras(I.ent, _on.inaOrden);
  r.cuerpo = _onCifras([[onFmtP(A.pct), 'Inasistencia de citas', _onTxtSerie(2)], [onFmtN(A.ina), 'Citas con inasistencia (I + P)'], [onFmtN(A.prog), 'Citas programadas (sin canceladas)'], [onFmtN(A.c), 'Canceladas (no cuentan)']]) +
    '<div class="on-ina-grid"><div class="on-card on-card2 on-ina-full">' + _onH4('Inasistencia de citas (%)', 'Inasistencias / citas programadas · ' + _onPorMesTxt() + marca) +
    svLineaPeriodo(pts, { c: c, avg: A.pct, fmtAvg: function (v) { return onFmtP(v) + ' (periodo)'; }, sel: selM, lbl: _onEtqMes, titulo: 'Inasistencia de citas por mes', tip: function (p) {
      return '<b>' + svEsc(onMesTxt(p.k)) + '</b><br>Inasistencia: <b>' + onFmtP(p.v) + '</b> (' + onFmtN(p.a.ina) + ' citas)<br>Citas programadas: ' + onFmtN(p.a.prog) + '<br>Atendidas ' + onFmtN(p.a.t) + ' · Inasistencias ' + onFmtN(p.a.ina);
    } }) + '</div>' +
    '<div class="on-card on-card2">' + _onH4('Inasistencia por sede (%)', '% · inasistencias / programadas') + svInaBars(barras(I.sede, 'p'), o) + '</div>' +
    '<div class="on-card on-card2">' + _onH4('Inasistencia por especialidad (%)', '% · inasistencias / programadas') + '<div class="on-scroll">' + svInaBars(barras(I.esp, 'p'), o) + '</div></div>' +
    '<div class="on-card on-card2 on-ina-full">' + _onH4('Inasistencia por entidad (%)', onFmtN(entsI.length) + ' entidades · menos de 5 citas = PARTICULAR / OTRA', onSeg('data-on-inaord', [['n', 'Más inasistencias'], ['p', 'Mayor %']], _on.inaOrden, 'Ordenar entidades')) +
    '<div class="on-scroll">' + svInaBars(entsI, o, true) + '</div></div></div>';
  return r;
}

// ── Agendas (fase 3; la página «Agendas» del HTML: los botones de línea y una tarjeta con todo) ──
function _onAgdLineas() { return _on.skillsPor.call.length ? onAgdDisponibles(_on.f.lineas) : onFicha().agenda.map(function (c) { return c.k; }); }
function _onAgdCats(panel) {
  var disp = _onAgdLineas(), sel = (_on.agd.cats[panel] || disp).filter(function (c) { return disp.indexOf(c) !== -1; });
  return sel.length ? sel : disp;
}
function _onAgdNombre(k) { return k === 'GENERAL' ? 'General' : '3P'; }
function _onAgdColor(k) { return onSerie(k === 'GENERAL' ? 1 : 0); }
// Botones 3P / General de cada gráfica o lista (los «chips» del HTML; solo si las dos líneas están elegidas arriba).
function _onChipsHtml(panel, chico) {
  var disp = _onAgdLineas();
  if (disp.length < 2) return '';
  var sel = _onAgdCats(panel);
  return '<span class="on-chips' + (chico ? ' on-chips-sm' : '') + '" role="group" aria-label="Líneas">' + disp.map(function (k) {
    var on = sel.indexOf(k) !== -1;
    return '<button type="button" class="' + (on ? 'on' : '') + '" style="--cc:' + _onAgdColor(k) + '" aria-pressed="' + on + '" data-on-agdcat="' + panel + '|' + k + '">' + _onAgdNombre(k) + '</button>';
  }).join('') + '</span>';
}
function _onPanelAgd(panel, titulo, chicoTxt, arr) {
  var cats = _onAgdCats(panel), items = onAgendasPor(arr, _onAgdPer(), cats);
  var tot = items.reduce(function (t, x) { return t + x.n; }, 0);
  var filas = items.map(function (x) {
    var tag = '', sub = '';
    if (panel === 'ent') {
      var k = x['3P'] && x.GENERAL ? null : x.GENERAL ? 'GENERAL' : '3P';
      if (k) tag = '<em class="on-ltag" style="--lc:' + _onTxtSerie(k === 'GENERAL' ? 1 : 0) + '">' + _onAgdNombre(k) + '</em>';
      else sub = '3P ' + onFmtN(x['3P']) + ' · General ' + onFmtN(x.GENERAL);
    }
    return { label: x.valor || 'Sin dato', sub: sub, tag: tag, n: x.n, c: cats.length === 1 ? _onAgdColor(cats[0]) : onSerie(0) };
  });
  var lista = filas.length ? svHbars(filas, tot, { fmtN: onFmtN, fmtP: onFmtP }) : _onVacio('Sin datos para la selección.');
  return '<div class="on-card on-card2' + (panel === 'sede' ? ' on-span2' : '') + '"><div class="on-cardh"><h4>' + _onEsc(titulo) + '</h4> <small>' + _onEsc(onFmtN(items.length) + ' ' + chicoTxt) + '</small>' + _onChipsHtml(panel, true) + '</div>' +
    '<div class="' + (panel === 'sede' ? 'on-sede-grid' : 'on-scroll') + '">' + lista + '</div></div>';
}
// El periodo de Agendas: los meses elegidos o, sin ninguno, el año. Un mes que ya no está en los datos no filtra nada.
// 29/12/2026: el Año es el de Tráfico Inbound, que aquí no se ve. En enero, con tráfico del año nuevo y la base de agendas (que se carga a mano)
// todavía sin él, la sección quedaba vacía: si ese año no tiene agendas, va el último que sí.
function _onAgdAnio() { var a = onAnioElegido(_on.f), hay = onAniosAgendas(_on.datos); return !a || !hay.length || hay.indexOf(a) !== -1 ? a : hay[hay.length - 1]; }
function _onAgdMeses() { var hay = onMesesAgendas(_on.datos); return _on.agd.meses.filter(function (m) { return hay.indexOf(m) !== -1; }); }
function _onAgdPer() { var m = _onAgdMeses(); return m.length ? m : _onAgdAnio(); }
function _onAgdPerTxt() { var m = _onAgdMeses(); return m.length ? m.map(onMesTxt).join(', ') : _onAgdAnio() || 'todos los meses'; }
// Filtro de mes de Agendas (pedido de Edwin, 21/12/2026): el mismo desplegable de Tráfico Inbound; filtra toda la sección.
function _onAgdFiltroHtml() {
  var sel = _onAgdMeses(), lbl = !sel.length ? 'Todos' : sel.length === 1 ? onMesTxt(sel[0]) : sel.length + ' meses';
  return '<div class="on-card on-filtros on-filtros--agd" role="group" aria-label="Filtros de Agendas"><div class="on-campo"><span>Mes</span>' +
    '<details class="on-dd" data-on-dd="agdmeses"' + (_on.abiertos.agdmeses ? ' open' : '') + '><summary><span>' + _onEsc(lbl) + '</span>' + ON_DD_FLECHA + '</summary><div class="on-dd-menu" role="group" aria-label="Meses de Agendas">' +
    '<label class="on-check on-check-todas"><input type="checkbox" data-on-agdm="__todos"' + (!sel.length ? ' checked' : '') + '> Todos los meses</label><div class="on-dd-sep"></div>' +
    onMesesAgendas(_on.datos).map(function (m) { return '<label class="on-check"><input type="checkbox" data-on-agdm="' + _onEsc(m) + '"' + (sel.indexOf(m) !== -1 ? ' checked' : '') + '> ' + _onEsc(onMesTxt(m)) + '</label>'; }).join('') + '</div></details></div>' +
    '<div class="on-campo"><button type="button" class="on-limpiar" data-on-accion="agd-limpiar">Limpiar</button></div></div>';
}
function onAgendasHtml() {
  var d = _on.datos, f = _on.f, lin = _onAgdLineas(), per = _onAgdPer(), perTxt = _onAgdPerTxt();
  var anios = onAniosAgendas(d);
  var lbl = lin.length === onFicha().agenda.length ? 'Todas las líneas' : lin.length ? lin.map(function (k) { return 'Línea ' + _onAgdNombre(k); }).join(' + ') : 'Ninguna línea';
  var cab = '<div class="on-cardh"><h3>Agendas</h3> <small>' + _onEsc(lbl + ' · ' + perTxt + ' · línea según la base de agendas (TIPO DE LINEA)') + '</small></div>';
  if (!anios.length) return '<div class="on-card on-agd">' + cab + _onVacio('Todavía no hay agendas de ' + onFicha().nombre + ' cargadas.') + '</div>';
  var filtro = _onAgdFiltroHtml();
  var A = lin.length ? onAgendas(d.agd, per, lin, _onAgdCats('dia'), !!_on.agd.mes) : null;
  // «Por mes» del HTML: de entrada, encendido si hay más de 62 días (con más de dos meses, la línea por día queda apretada).
  var porMes = _on.agd.mes == null ? !!(A && A.dias > 62) : _on.agd.mes;
  if (A && porMes && !_on.agd.mes) A = onAgendas(d.agd, per, lin, _onAgdCats('dia'), true);
  if (!A) return filtro + '<div class="on-card on-agd">' + cab + _onVacio(lin.length ? 'No hay citas agendadas para ' + (perTxt || 'el periodo') + ' en la línea elegida.' : 'Elige al menos una línea.') + '</div>';
  var cifras = _onCifras([[onFmtN(A.total), 'Citas agendadas'], [onFmtN(A.porDia), 'Promedio por día (' + onFmtN(A.dias) + ' días)'], [onFmtN(A.asesores), 'Asesores que agendan']]);
  var unidad = function (panel) { return onSeg('data-on-agdunidad', [[panel + '|n', 'Cantidad'], [panel + '|p', '%']], panel + '|' + _on.agd.unidad[panel], 'Unidad', 'on-seg-v'); };
  // Agendas por día (o mes): el total de lo elegido.
  var c1 = _onAgdCats('dia'), tot1 = A.totalCats || 0, u1 = _on.agd.unidad.dia;
  var val1 = function (v) { return u1 === 'p' ? (tot1 ? v / tot1 * 100 : 0) : v; };
  var fmt1 = function (v) { return u1 === 'p' ? (Math.round(v * 10) / 10).toLocaleString('es-CO') + '%' : onFmtN(v); };
  var lbl1 = porMes ? _onEtqMes : _onEtqDia;
  var g1 = svAgdDia(A.serie.map(function (x) {
    return { k: x.periodo, v: val1(x.t), tip: '<b>' + svEsc(lbl1(x.periodo, true)) + '</b><br>' + c1.map(function (k) { return '<span style="color:' + _onAgdColor(k) + '">●</span> ' + _onAgdNombre(k) + ': ' + onFmtN(x[k]); }).join('<br>') + '<br>Total: <b>' + onFmtN(x.t) + '</b> (' + onFmtP(tot1 ? x.t / tot1 * 100 : 0) + ')' };
  }), { c: onSerie(0), ct: _onTxtSerie(0), fmt: fmt1, lbl: lbl1, titulo: 'Agendas por ' + (porMes ? 'mes' : 'día') });
  var nombre1 = 'Total ' + c1.map(_onAgdNombre).join(' + ');
  var card1 = '<div class="on-card on-card2"><div class="on-cardh"><h4>Agendas por ' + (porMes ? 'mes' : 'día') + '</h4> <small>Fecha en que se asignó la cita</small>' + _onChipsHtml('dia') + unidad('dia') +
    onSeg('data-on-agdper', [['dia', 'Por día'], ['mes', 'Por mes']], porMes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v') + '</div>' + g1 + svLeyenda([{ t: nombre1, c: onSerie(0), forma: 'punto' }]) + '</div>';
  // Agendas por asesor: la suma de lo elegido, de mayor a menor.
  var c2 = _onAgdCats('ase'), A2 = onAgendas(d.agd, per, lin, c2, false), u2 = _on.agd.unidad.ase;
  var lista2 = (A2 ? A2.porAsesor : []).filter(function (a) { return a.n > 0; }), tot2 = A2 ? A2.totalCats || 0 : 0;
  var val2 = function (v) { return u2 === 'p' ? (tot2 ? v / tot2 * 100 : 0) : v; };
  var fmt2 = function (v) { return u2 === 'p' ? (Math.round(v * 10) / 10).toLocaleString('es-CO') + '%' : onFmtN(v); };
  var g2 = lista2.length ? svPorAsesor({ items: lista2.map(function (a) {
    return { n: a.agente, v: val2(a.n), tip: '<b>' + svEsc(a.agente) + '</b><br>' + c2.map(function (k) { return '<span style="color:' + _onAgdColor(k) + '">●</span> ' + _onAgdNombre(k) + ': ' + onFmtN(a[k]); }).join('<br>') + '<br>Total: <b>' + onFmtN(a.n) + '</b> (' + onFmtP(tot2 ? a.n / tot2 * 100 : 0) + ')' };
  }), c: onSerie(0), max: svPaso(Math.max.apply(null, lista2.map(function (a) { return val2(a.n); }).concat([1])) * 1.15 / 4) * 4, H: 380, pad: { l: 96, r: 24, t: 26, b: 100 },
    ejeTxt: fmt2, valTxt: fmt2, valColor: _onTxtSerie(0), titulo: 'Agendas por asesor' }) : _onVacio('No hay agendas para la selección');
  var card2 = '<div class="on-card on-card2"><div class="on-cardh"><h4>Agendas por asesor</h4> <small>Suma de lo seleccionado</small>' + _onChipsHtml('ase') + unidad('ase') + '</div>' + g2 +
    svLeyenda([{ t: 'Total ' + c2.map(_onAgdNombre).join(' + '), c: onSerie(0), forma: 'punto' }]) + '</div>';
  var agx = d.agx || {};
  var grid = '<div class="on-agd-grid">' + _onPanelAgd('esp', 'Por especialidad', 'especialidades · desliza para ver todas', agx.esp) + _onPanelAgd('ent', 'Entidades', 'entidades · menos de 5 citas = PARTICULAR / OTRA', agx.ent) + _onPanelAgd('sede', 'Por sede', 'sedes', agx.sede) + '</div>';
  return filtro + '<div class="on-card on-agd">' + cab + cifras + card1 + card2 + grid + '</div>';
}

// ── Calidad (fase 4): la pestaña Calidad de ORLANT («Resultado de los monitoreos», calidad-panel.js) con las gráficas del HTML ──
// Se pide aparte (GET /orlant/nuevo/calidad) la primera vez que se abre la sección. Los cálculos son los de la pestaña
// (onCalVista, con calidad-equipo-logic.js); el detalle de un monitoreo y el Diccionario, los del Módulo de Calidad.
var ON_CAL_LIMITE = 10, _ON_CAL_OBS_TH = '<th scope="col" class="on-cal-obs-c">Observación</th>';
function _onHoyMes() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
// Nombre para mostrar («Invalid Date» guardado = «Sin asesor», Fase 333).
function _onCalNombre(n) { return typeof textoFormatoNombre === 'function' ? textoFormatoNombre(n) : n; }
function _onCalEstadoClase(k) { return k === 'ok' ? 'ok' : k === 'warn' ? 'alerta' : k === 'bad' ? 'mal' : null; }
function _onCalPill(cl) { var e = _onCalEstadoClase(cl && cl.k); return e ? '<span class="on-pill on-pill--' + e + '">' + _onEsc(cl.t) + '</span>' : _onEsc((cl && cl.t) || '—'); }
// Nota de un monitoreo: el % con el color de su clasificación y su nombre (visible al pasar el mouse y para el lector).
function _onCalNota(p) {
  if (p === null || p === undefined || p === '') return '<span class="on-pill on-pill--na">Incompleto</span>';
  var cl = ON_CE.ceClase(Number(p));
  return '<span class="on-pill on-pill--' + _onCalEstadoClase(cl.k) + '" title="' + _onEsc(cl.t) + '">' + onFmtP(Number(p)) + '<span class="sr-only"> · ' + _onEsc(cl.t) + '</span></span>';
}
// La torta por clasificación usa el semáforo (Sobresaliente / No crítico / Crítico), siempre con su texto en la leyenda: es la
// excepción documentada de la Fase 152, la misma de la pestaña Calidad (calidad-panel.js). Las demás series, la paleta.
function _onCalColorClase(k) { return k === 'ok' ? CG : k === 'warn' ? CO : CR; }
// El punto de cada asesor en la gráfica, con el mismo semáforo (verde, naranja, rojo).
function _onCalPunto(p) { return { ok: 'on-sv-ok', warn: 'on-sv-alerta', bad: 'on-sv-mal' }[ON_CE.ceClase(p).k] || ''; }
// ¿El servidor mandó los nombres de los asesores? (24/12/2026, `asesores` de datosCalidad). Al cliente de Clínica Aurora le llegan «Asesor 1,
// 2…»: como en su tablero de siempre, no se dibuja nada por asesor (ni filtro, ni columnas, ni hojas de Exportar).
function _onCalVe() { return !_on.cal.datos || _on.cal.datos.asesores !== false; }
var _onCalPedido = 0;
function _onPedirCal() {
  var c = _on.cal, mio = ++_onCalPedido;
  c.cargando = true; c.error = null;
  var listo = function () { if (_on.abierto && _on.seccion === 'calidad') onRender(); };
  apiRequest('GET', onFicha().ruta + '/calidad').then(function (r) {
    if (mio !== _onCalPedido) return;
    c.datos = r || { monitoreos: [], plantillas: [] }; c.cargando = false; listo();
  }, function (e) {
    if (mio !== _onCalPedido) return;
    c.error = e || new Error('Error'); c.cargando = false; listo();
  });
}
function onCalidadHtml() {
  var c = _on.cal;
  c.vista = null;
  if (!c.datos) {
    if (c.error) return '<div class="on-vacio" role="alert"><p>No se pudieron cargar los monitoreos de Calidad: ' + _onEsc(c.error.message) + '</p><button type="button" class="on-btn" data-on-accion="cal-reintentar">Intentar de nuevo</button></div>';
    if (!c.cargando) _onPedirCal();
    return '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando los monitoreos de Calidad…</div>';
  }
  if (!ON_CE) return '<div class="on-vacio" role="alert"><p>No se pudo abrir Calidad en esta página. Recarga la página e intenta de nuevo.</p></div>';
  var cal = c.datos;
  // La misma tarjeta de la página «Agendas» del HTML: título, cifras y sus gráficas debajo.
  var cab = '<div class="on-cardh"><h3>Calidad</h3> <small>Monitoreos de ' + _onEsc(onFicha().nombre) + ' calificados en la plataforma' + (cal.propios ? ' · ves solo los que calificaste' : '') + '</small></div>';
  if (!(cal.monitoreos || []).length) return '<div class="on-card on-agd">' + cab + _onVacio('Todavía no hay monitoreos de Calidad de ' + onFicha().nombre + '.') + '</div>';
  var V = onCalVista(cal, { plId: c.plId, meses: c.meses, asesores: c.asesores }, _onHoyMes());
  c.vista = V;
  return _onCalFiltrosHtml(V) + '<div class="on-card on-agd on-cal">' + cab + _onCalKpisHtml(V) + _onCalGraficasHtml(V) + _onCalTablasHtml(V) + _onCalFallasHtml(V) +
    '<p class="on-note">Solo aparecen los asesores con monitoreos en los meses elegidos: si un asesor no se monitorea en un mes, sale de la vista y de los promedios de ese mes. Solo cuentan los monitoreos con todos los ítems calificados. Escala: 0–69 % Crítico · 70–89 % No crítico · 90–100 % Sobresaliente.</p></div>' +
    '<dialog class="on-dlg on-dlg-ancho" id="on-cal-dlg" aria-labelledby="on-cal-dlg-tit"><div class="on-dlg-head"><h3 id="on-cal-dlg-tit">Calidad</h3><button type="button" class="on-btn on-btn-sec" data-on-accion="cal-cerrar" aria-label="Cerrar">✕</button></div><div class="on-cal-dlg-cuerpo" id="on-cal-dlg-cuerpo"></div></dialog>';
}
function _onCalFiltrosHtml(V) {
  var c = _on.cal, as = c.asesores, q = String(c.q || '').trim().toLowerCase();
  var pl = V.plantillas.length > 1 ? '<label class="on-campo"><span>Plantilla</span><select id="on-cal-pl">' + V.plantillas.map(function (p) {
    return '<option value="' + _onEsc(p.id) + '"' + (V.pl && p.id === V.pl.id ? ' selected' : '') + '>' + _onEsc(onCalPlantillaNombre(p, V.plantillas)) + '</option>';
  }).join('') + '</select></label>' : '';
  var meses = '<details class="on-dd" data-on-dd="calmeses"' + (_on.abiertos.calmeses ? ' open' : '') + '><summary>' + _onEsc(V.mesDesc) + '</summary><div class="on-dd-menu" role="group" aria-label="Meses">' +
    '<label class="on-check"><input type="checkbox" data-on-calmes="__todos"' + (!V.meses.length ? ' checked' : '') + '> Todos los meses</label>' +
    V.opMeses.map(function (o) {
      return '<label class="on-check"><input type="checkbox" data-on-calmes="' + _onEsc(o.mes) + '"' + (o.on ? ' checked' : '') + '> ' + _onEsc(onMesTxt(o.mes)) + (o.sinDatos ? ' <small class="on-check-nota">sin monitoreos</small>' : '') + '</label>';
    }).join('') + '</div></details>';
  var asDesc = as === null ? 'Todos' : !as.length ? 'Ninguno' : as.length === 1 ? _onCalNombre(as[0]) : as.length + ' asesores';
  var asesores = '<details class="on-dd" data-on-dd="calases"' + (_on.abiertos.calases ? ' open' : '') + '><summary>' + _onEsc(asDesc) + '</summary><div class="on-dd-menu" role="group" aria-label="Asesores">' +
    '<input type="search" class="on-dd-buscar" data-on-calq placeholder="Buscar asesor" aria-label="Buscar asesor" value="' + _onEsc(c.q) + '">' +
    '<label class="on-check"><input type="checkbox" data-on-calas="__todos"' + (as === null ? ' checked' : '') + '> Seleccionar todos</label>' +
    V.asesores.map(function (a) {
      var nom = String(_onCalNombre(a));
      return '<label class="on-check"' + (q && nom.toLowerCase().indexOf(q) === -1 ? ' hidden' : '') + '><input type="checkbox" data-on-calas="' + _onEsc(a) + '"' + (as === null || as.indexOf(a) !== -1 ? ' checked' : '') + '> ' + _onEsc(nom) + '</label>';
    }).join('') + (V.asesores.length ? '' : '<p class="on-sub">Sin asesores para los meses elegidos.</p>') + '</div></details>';
  var dicc = onCalPlantillaDicc(c.datos, V.pl);
  return '<div class="on-filtros" role="group" aria-label="Filtros de Calidad">' + pl +
    '<div class="on-campo"><span>Mes</span>' + meses + '</div>' + (_onCalVe() ? '<div class="on-campo"><span>Asesor</span>' + asesores + '</div>' : '') +
    '<button type="button" class="on-btn on-btn-sec" data-on-accion="cal-detalle" aria-haspopup="dialog">Detalle por mes</button>' +
    (_onCalVe() ? '<button type="button" class="on-btn on-btn-sec" data-on-accion="cal-resumen" aria-haspopup="dialog">Resumen por asesor</button>' : '') +
    (dicc ? '<button type="button" class="on-btn on-btn-sec" data-on-accion="cal-dicc" aria-haspopup="dialog">Diccionario</button>' : '') + '</div>';
}
function _onCalKpisHtml(V) {
  var k = V.v.kpis;
  var items = [
    { v: onFmtN(k.total), n: 'Monitoreos calificados', s: 'Con todos los ítems calificados' },
    k.promedio == null ? { v: '—', n: 'Promedio general', s: 'Sin monitoreos calificados', na: true } : { v: onFmtP(k.promedio), n: 'Promedio general', s: k.clase.t, e: _onCalEstadoClase(k.clase.k) },
    { v: onFmtN(k.critico), n: k.criticoLabel, s: V.v.modelo === 'weighted' ? 'Al menos un ítem crítico en NO' : 'Monitoreos con nota 0 %' },
    { v: onFmtN(k.asesores), n: 'Asesores evaluados', s: 'Con monitoreos en el periodo' },
  ];
  return '<div class="on-kpis on-cal-kpis">' + items.map(function (x) {
    return '<div class="on-kpi' + (x.e ? ' on-kpi--' + x.e : '') + (x.na ? ' on-kpi--na' : '') + '"><span class="on-kpi-valor">' + x.v + '</span><span class="on-kpi-label">' + _onEsc(x.n) + '</span><span class="on-kpi-nota">' + _onEsc(x.s) + '</span></div>';
  }).join('') + '</div>';
}
// Las gráficas de Calidad, con las del HTML de Edwin (orlant-nuevo-svg.js): por mes (línea del año con el periodo elegido
// en puntos llenos, como Inasistencia), por asesor (de mayor a menor, como Ocupación) y por clasificación (la torta con
// su «Distribución», como Motivos).
function _onCalGraficasHtml(V) {
  var v = V.v, as = _on.cal.asesores;
  var periodo = V.mesDesc === 'Todos' ? 'Todos los meses con monitoreos' : V.mesDesc;
  var card = function (titulo, sub, cuerpo) { return '<div class="on-card on-card2"><div class="on-cardh"><h4>' + titulo + '</h4> <small>' + _onEsc(sub) + '</small></div>' + cuerpo + '</div>'; };
  var tip = function (nombre, avg, n) { return '<b>' + svEsc(nombre) + '</b><br>Calificación definitiva: <b>' + onFmtP(avg) + '</b> · ' + svEsc(ON_CE.ceClase(avg).t) + '<br>Monitoreos: ' + onFmtN(n); };
  var T = onCalVista(_on.cal.datos, { plId: V.pl && V.pl.id, meses: [], asesores: as }, _onHoyMes()).v;
  var quien = as === null ? 'Todo el equipo' : as.length === 1 ? _onCalNombre(as[0]) : as.length + ' asesores';
  var prom = v.kpis.promedio == null ? T.kpis.promedio : v.kpis.promedio;
  var g1 = card('Calificación definitiva por mes', quien + ' · todos los meses; los puntos llenos son el periodo elegido', T.porMes.length
    ? svLineaPeriodo(T.porMes.map(function (x) { return { k: x.mes, v: x.avg, n: x.monitoreos }; }), { c: onSerie(0), avg: prom, max: 100, h: 300, sel: V.mesesEf && V.mesesEf.length ? V.mesesEf : T.porMes.map(function (x) { return x.mes; }),
      lbl: _onEtqMes, tip: function (x) { return tip(onMesTxt(x.k), x.v, x.n); }, titulo: 'Calificación definitiva por mes' }) +
      svLeyenda([{ t: 'Calificación definitiva', c: onSerie(0), forma: 'punto' }, { t: 'Promedio del periodo', forma: 'raya', cls: 'on-ley-prom' }])
    : _onVacio('Sin monitoreos calificados.'));
  var g2 = !_onCalVe() ? '' : card('Calificación definitiva por asesor', periodo + ' · promedio de sus monitoreos', v.porAsesor.length
    ? svPorAsesor({ items: v.porAsesor.map(function (a) { return { n: _onCalNombre(a.name), v: a.avg, cls: _onCalPunto(a.avg), tip: tip(_onCalNombre(a.name), a.avg, a.cnt) }; }), c: onSerie(0), max: 100,
      ejeTxt: function (x) { return Math.round(x) + '%'; }, valTxt: svPct, banda: [90, 100, 'Sobresaliente 90–100 %'], ref: { v: 70, txt: 'Crítico: menos de 70 %', izq: true }, titulo: 'Calificación definitiva por asesor' }) +
      svLeyenda([{ t: 'Sobresaliente (90–100 %)', cls: 'on-ley-ok', forma: 'punto' }, { t: 'No crítico (70–89 %)', cls: 'on-ley-alerta', forma: 'punto' }, { t: 'Crítico (0–69 %)', cls: 'on-ley-mal', forma: 'punto' }])
    : _onVacio('Sin monitoreos calificados en el periodo elegido.'));
  var con = v.torta.filter(function (x) { return x.n > 0; });
  var slices = con.map(function (x) { return { name: x.t + ' (' + x.rango + ')', n: x.n, c: _onCalColorClase(x.k) }; });
  var g3 = !v.total ? '' : '<div class="on-mot-grid on-cal-bloque"><div class="on-card on-card2 on-mot-torta">' + svTorta(slices, v.total, 'monitoreos', _onTxtSobre, 'Monitoreos por clasificación') + '</div>' +
    '<div class="on-card on-card2"><div class="on-cardh"><h4>Monitoreos por clasificación</h4> <small>' + _onEsc(periodo) + '</small></div><div class="on-mot-leg">' + v.torta.map(function (x) {
      var k = con.indexOf(x);
      return '<div class="on-mot-row"' + (k !== -1 ? ' data-on-pi="' + k + '"' : '') + '><i style="background:' + _onCalColorClase(x.k) + '"></i><span>' + _onEsc(x.t) + ' <small class="on-cal-rango">' + _onEsc(x.rango) + '</small></span><span class="on-mot-n">' + onFmtN(x.n) + '</span><span class="on-mot-p">' + onFmtP(x.pct) + '</span></div>';
    }).join('') + '<div class="on-mot-row on-mot-total"><i></i><span>Total</span><span class="on-mot-n">' + onFmtN(v.total) + '</span><span class="on-mot-p">100,0 %</span></div></div></div></div>';
  return g1 + g2 + g3;
}
function _onCalTablasHtml(V) {
  var v = V.v, eq = V.vsEq, pl = V.pl, periodo = V.mesDesc === 'Todos' ? 'Todos los meses' : V.mesDesc, ve = _onCalVe();
  var nota = eq.equipo == null ? '' : '<p class="on-sub on-cal-equipo">Promedio del equipo: <b>' + onFmtP(eq.equipo) + '</b> · ▲ ' + onFmtN(eq.encima) + ' igual o por encima · ▼ ' + onFmtN(eq.debajo) + ' por debajo</p>';
  var filas = v.porAsesor.map(function (a, i) {
    var vs = eq.equipo == null || a.sinAsesor ? '' : a.avg >= eq.equipo
      ? ' <span class="on-cal-vs" title="Igual o por encima del promedio del equipo" aria-hidden="true">▲</span><span class="sr-only"> (igual o por encima del promedio del equipo)</span>'
      : ' <span class="on-cal-vs" title="Por debajo del promedio del equipo" aria-hidden="true">▼</span><span class="sr-only"> (por debajo del promedio del equipo)</span>';
    return '<tr><td class="on-cal-num">' + (i + 1) + '</td><th scope="row">' + _onEsc(_onCalNombre(a.name)) + '</th><td data-l="Monitoreos">' + onFmtN(a.cnt) + '</td><td data-l="Calif. definitiva"><span>' + onFmtP(a.avg) + vs + '</span></td><td data-l="Clasificación">' + _onCalPill(a.clase) + '</td><td data-l="' + _onEsc(v.columnaFinal) + '">' + onFmtN(a.final) + '</td></tr>';
  }).join('');
  var tabla = !ve ? '' : '<div class="on-card on-card2"><div class="on-cardh"><h4>Resultado por asesor</h4> <small>' + _onEsc(periodo) + ' · de mayor a menor</small></div>' + nota +
    '<div class="on-tabla-wrap on-hb-scroll"><table class="on-tabla on-cal-tabla" aria-label="Resultado por asesor"><thead><tr><th scope="col">#</th><th scope="col">Asesor</th><th scope="col">Monit.</th><th scope="col">Calif. definitiva</th><th scope="col">Clasificación</th><th scope="col">' + _onEsc(v.columnaFinal) + '</th></tr></thead><tbody>' +
    (filas || '<tr><td colspan="6">No hay monitoreos completos en el periodo elegido.</td></tr>') + '</tbody></table></div></div>';
  var items = v.total && pl && (pl.items || []).length ? '<ul class="on-cal-items">' + v.items.map(function (x) {
    var fila = '<span class="on-hb-l">' + _onEsc(x.it.n + '. ' + x.it.label) + (x.it.critico ? '<small>⚠ Ítem crítico</small>' : '') + '</span>' +
      '<span class="on-hb-barra" aria-hidden="true"><i style="width:' + (x.c ? Math.max(1.5, x.pct) : 0).toFixed(1) + '%;background:' + onSerie(0) + '"></i></span>' +
      '<b class="on-hb-n">' + onFmtN(x.c) + '</b><span class="on-hb-p">' + onFmtP(x.pct) + '</span>';
    if (!x.c || !ve) return '<li class="on-hb-fila">' + fila + '</li>';
    return '<li><details><summary class="on-hb-fila">' + fila + '</summary><ul class="on-cal-quienes" aria-label="Asesores con este ítem en NO">' + x.asesores.map(function (a) {
      return '<li>' + _onEsc(_onCalNombre(a.asesor)) + ' <span>(' + onFmtN(a.veces) + ')</span></li>';
    }).join('') + '</ul></details></li>';
  }).join('') + '</ul>' : '<p class="on-empty">Sin datos en el periodo elegido.</p>';
  var cardItems = '<div class="on-card on-card2"><div class="on-cardh"><h4>Ítems más afectados</h4> <small>Monitoreos con el ítem en NO · % del total' + (ve ? ' · toca un ítem para ver los asesores' : '') + '</small></div><div class="on-hb-scroll">' + items + '</div></div>';
  return '<div class="' + (ve ? 'on-agd-grid ' : '') + 'on-cal-bloque">' + tabla + cardItems + '</div>';
}
// «Observación» (23/12/2026, Clínica Aurora): la columna de su Calidad de siempre, que sale solo si algún monitoreo de la lista la trae. Se
// lee en el mismo diálogo de Calidad. Al cliente el servidor no se la manda (datosCalidad).
function _onCalObsTxt(m) { return String((m && m.observaciones) || '').trim(); }
function _onCalHayObs(lista) { return !!onFicha().comoSiempre && lista.some(_onCalObsTxt); }
function _onCalObsTd(m, volver) {
  return '<td class="on-cal-obs-c" data-l="Observación">' + (!_onCalObsTxt(m) ? '—' : '<button type="button" class="on-link" data-on-calobs="' + m.id + '"' + (volver ? ' data-on-calvolver="1"' : '') + ' aria-label="Ver la observación del monitoreo del ' + _onEsc(onFechaLarga(m.fecha)) + ' de ' + _onEsc(_onCalNombre(m.asesor)) + '">Ver observación</button>') + '</td>';
}
function _onCalFallasHtml(V) {
  var c = _on.cal, f = V.fallas, todas = !!c.verTodas, obs = _onCalHayObs(f), ve = _onCalVe();
  var cab = '<div class="on-cardh"><h4>Llamadas con fallas (' + onFmtN(f.length) + ')</h4> <small>Algún ítem en NO · las más recientes primero · toca la fecha para ver el monitoreo</small></div>';
  if (!f.length) return '<div class="on-card on-card2">' + cab + '<p class="on-empty">Ninguna llamada con fallas en el periodo elegido.</p></div>';
  var filas = (todas ? f : f.slice(0, ON_CAL_LIMITE)).map(function (m) {
    return '<tr><th scope="row"><button type="button" class="on-link" data-on-calver="' + m.id + '" aria-label="Ver el monitoreo del ' + _onEsc(onFechaLarga(m.fecha)) + (ve ? ' de ' + _onEsc(_onCalNombre(m.asesor)) : '') + '">' + _onEsc(onFechaLarga(m.fecha)) + '</button></th>' +
      (ve ? '<td data-l="Asesor">' + _onEsc(_onCalNombre(m.asesor)) + '</td>' : '') + '<td data-l="ID llamada">' + _onEsc(m.idLlamada || '—') + '</td><td data-l="Nota">' + _onCalNota(m.puntaje) + '</td><td class="on-cal-motivo" data-l="Motivo de afectación">' + _onEsc(onCalMotivo(m, V.pl) || '—') + '</td>' + (obs ? _onCalObsTd(m) : '') + '</tr>';
  }).join('');
  return '<div class="on-card on-card2">' + cab + '<div class="on-tabla-wrap"><table class="on-tabla on-cal-tabla" aria-label="Llamadas con fallas"><thead><tr><th scope="col">Fecha</th>' + (ve ? '<th scope="col">Asesor</th>' : '') + '<th scope="col">ID llamada</th><th scope="col">Nota</th><th scope="col" class="on-cal-motivo">Motivo de afectación</th>' + (obs ? _ON_CAL_OBS_TH : '') + '</tr></thead><tbody>' + filas + '</tbody></table></div>' +
    (f.length > ON_CAL_LIMITE ? '<button type="button" class="on-btn on-btn-sec on-cal-vermas" data-on-accion="cal-vertodas" aria-expanded="' + todas + '">' + (todas ? 'Ver menos' : 'Ver más (' + onFmtN(f.length - ON_CAL_LIMITE) + ')') + '</button>' : '') + '</div>';
}

// Diálogo de Calidad: «Detalle por mes», «Resumen por asesor», «Diccionario» y el detalle de un monitoreo. Lo de adentro se
// vuelve a pintar solo (sin redibujar el tablero), así el foco se queda en el control que se usó.
function _onCalAbrir(vista, extra) {
  var c = _on.cal, V = c.vista, dlg = document.getElementById('on-cal-dlg');
  if (!V || !dlg || (vista === 'resumen' && !_onCalVe())) return;
  extra = extra || {};
  var hoy = _onHoyMes();
  if (vista === 'detalle') c.dlg = { vista: 'detalle', mes: extra.mes || onCalMesDialogo(ON_CE.ceMesesDetalle(V.arr), hoy), q: extra.q || '', exacto: extra.exacto || null };
  else if (vista === 'resumen') c.dlg = { vista: 'resumen', mes: onCalMesDialogo(ON_CE.ceMesesConDatos(V.arr), hoy), q: '' };
  else if (vista === 'ver' || vista === 'obs') c.dlg = { vista: vista, id: extra.id, volver: extra.volver || null };
  else c.dlg = { vista: 'dicc' };
  if (!dlg.open) { c.dlgFoco = document.activeElement; if (dlg.showModal) dlg.showModal(); }
  _onCalPintarDlg();
  var x = dlg.querySelector('[data-on-accion="cal-cerrar"]'); if (x && !extra.sinFoco) x.focus();
}
function _onCalMesSelect(meses, actual) {
  return '<label class="on-campo"><span>Mes</span><select id="on-cal-dlg-mes">' + meses.map(function (m) {
    return '<option value="' + _onEsc(m) + '"' + (m === actual ? ' selected' : '') + '>' + _onEsc(onMesTxt(m)) + '</option>';
  }).join('') + '<option value="all"' + (actual === 'all' ? ' selected' : '') + '>Todos los meses</option></select></label>';
}
function _onCalBuscar(q) { return '<label class="on-campo"><span>Asesor</span><input type="search" id="on-cal-dlg-q" placeholder="Buscar asesor" value="' + _onEsc(q) + '"></label>'; }
function _onCalMiniKpis(l) { return '<div class="on-mini-kpis">' + l.map(function (x) { return '<div><b>' + x[0] + '</b><span>' + _onEsc(x[1]) + '</span></div>'; }).join('') + '</div>'; }
function _onCalDetalleHtml(V, D) {
  var ev = !!_on.cal.datos.evaluador, ve = _onCalVe();
  // Desde «Resumen por asesor» se ven los de ESE asesor (exacto: «Ana Pérez» no trae también a «Ana Pérez Gómez»).
  var base = D.exacto ? V.arr.filter(function (m) { return ON_CE.ceKey(m.asesor) === ON_CE.ceKey(D.exacto); }) : V.arr;
  var d = ON_CE.ceDetalleMes(base, D.mes, D.exacto ? '' : D.q), obs = _onCalHayObs(d.lista);
  var filas = d.lista.map(function (m) {
    var sinNota = m.puntaje === null || m.puntaje === undefined || m.puntaje === '';
    return '<tr><th scope="row"><button type="button" class="on-link" data-on-calver="' + m.id + '" data-on-calvolver="1" aria-label="Ver el monitoreo del ' + _onEsc(onFechaLarga(m.fecha)) + '">' + _onEsc(onFechaLarga(m.fecha)) + '</button></th>' +
      (ve ? '<td data-l="Asesor">' + _onEsc(_onCalNombre(m.asesor)) + '</td>' : '') + '<td data-l="ID llamada">' + _onEsc(m.idLlamada || '—') + '</td><td data-l="Código de gestión">' + _onEsc(m.codificacion || '—') + '</td>' + (ev ? '<td data-l="Evaluador">' + _onEsc(m.evaluador || '—') + '</td>' : '') +
      '<td data-l="Calificación">' + _onCalNota(m.puntaje) + '</td><td class="on-cal-motivo" data-l="Motivo de afectación">' + _onEsc(onCalMotivo(m, V.pl) || (sinNota ? '' : 'Sin afectaciones')) + '</td>' + (obs ? _onCalObsTd(m, true) : '') + '</tr>';
  }).join('');
  return '<div class="on-filtros on-cal-dlg-filtros">' + _onCalMesSelect(ON_CE.ceMesesDetalle(V.arr), D.mes) + (ve ? _onCalBuscar(D.q) : '') + '</div>' +
    _onCalMiniKpis([[onFmtN(d.total), 'Monitoreos'], [onFmtP(d.promedio), 'Calificación definitiva'], [d.promedio == null ? '—' : _onEsc(d.clase.t), 'Clasificación'], [onFmtN(d.incompletos), 'Incompletos']]) +
    '<p class="on-sub">' + _onEsc(onMesTxtTodos(D.mes)) + (D.exacto ? ' · ' + _onEsc(_onCalNombre(D.exacto)) : D.q ? ' · «' + _onEsc(D.q.trim()) + '»' : '') + ' · toca la fecha para ver la plantilla completa</p>' +
    '<div class="on-tabla-wrap"><table class="on-tabla on-cal-tabla on-cal-tabla--ancha" aria-label="Detalle por mes"><thead><tr><th scope="col">Fecha</th>' + (ve ? '<th scope="col">Asesor</th>' : '') + '<th scope="col">ID llamada</th><th scope="col">Código de gestión</th>' + (ev ? '<th scope="col">Evaluador</th>' : '') + '<th scope="col">Calificación</th><th scope="col" class="on-cal-motivo">Motivo de afectación</th>' + (obs ? _ON_CAL_OBS_TH : '') + '</tr></thead><tbody>' +
    (filas || '<tr><td colspan="' + (5 + (ev ? 1 : 0) + (ve ? 1 : 0)) + '">' + (D.q || D.exacto ? 'Ningún monitoreo de ese asesor en este mes.' : 'Sin monitoreos en este mes.') + '</td></tr>') + '</tbody></table></div>';
}
function onMesTxtTodos(m) { return m === 'all' ? 'Todos los meses' : onMesTxt(m); }
function _onCalResumenHtml(V, D) {
  var filas = ON_CE.ceResumenAsesores(V.arr, D.mes, D.q, V.pl && V.pl.items), w = V.v.modelo === 'weighted';
  var cuerpo = filas.map(function (a, i) {
    return '<tr><td class="on-cal-num">' + (i + 1) + '</td><th scope="row"><button type="button" class="on-link" data-on-calresumen="' + _onEsc(a.name) + '" aria-label="Ver los monitoreos de ' + _onEsc(_onCalNombre(a.name)) + '">' + _onEsc(_onCalNombre(a.name)) + '</button></th>' +
      '<td data-l="Monitoreos">' + onFmtN(a.cnt) + '</td><td data-l="Prom. puntaje">' + onFmtP(a.avg) + '</td><td data-l="Clasificación">' + _onCalPill(a.clase) + '</td>' + (w ? '<td data-l="Alerta críticos">' + _onCalPill(a.alerta) + '</td><td data-l="Total fallos críticos">' + onFmtN(a.fallos) + '</td>' : '') + '</tr>';
  }).join('');
  return '<div class="on-filtros on-cal-dlg-filtros">' + _onCalMesSelect(ON_CE.ceMesesConDatos(V.arr), D.mes) + _onCalBuscar(D.q) + '</div>' +
    '<p class="on-sub">' + onFmtN(filas.length) + (filas.length === 1 ? ' asesor' : ' asesores') + ' · ' + _onEsc(onMesTxtTodos(D.mes)) + '</p>' +
    '<div class="on-tabla-wrap"><table class="on-tabla on-cal-tabla on-cal-tabla--ancha" aria-label="Resumen por asesor"><thead><tr><th scope="col">#</th><th scope="col">Asesor</th><th scope="col"># Monitoreos</th><th scope="col">Prom. puntaje</th><th scope="col">Clasificación</th>' + (w ? '<th scope="col">Alerta críticos</th><th scope="col">Total fallos críticos</th>' : '') + '</tr></thead><tbody>' +
    (cuerpo || '<tr><td colspan="' + (w ? 7 : 5) + '">' + (D.q ? 'Ningún asesor coincide con la búsqueda.' : 'Sin monitoreos completos en este periodo.') + '</td></tr>') + '</tbody></table></div>' +
    '<p class="on-nota">Con los monitoreos completos de la plantilla.' + (w ? ' Alerta críticos: 0 fallos = sin fallos · 1 = alerta · 2 o más = crítico frecuente.' : '') + ' Toca un asesor para ver sus monitoreos.</p>';
}
function _onCalPintarDlg(enfocar) {
  var c = _on.cal, V = c.vista, D = c.dlg;
  var tit = document.getElementById('on-cal-dlg-tit'), cuerpo = document.getElementById('on-cal-dlg-cuerpo');
  if (!V || !D || !tit || !cuerpo) return;
  var html = '';
  if (D.vista === 'detalle') { tit.textContent = 'Detalle por mes'; html = _onCalDetalleHtml(V, D); }
  else if (D.vista === 'resumen') { tit.textContent = 'Resumen por asesor' + (V.pl ? ' · ' + V.pl.nombre : ''); html = _onCalResumenHtml(V, D); }
  else if (D.vista === 'ver' || D.vista === 'obs') {
    var m = (c.datos.monitoreos || []).filter(function (x) { return x.id === D.id; })[0], cual = m ? 'Monitoreo del ' + onFechaLarga(m.fecha) : 'Monitoreo', soloObs = D.vista === 'obs';
    tit.textContent = soloObs ? 'Observación' : cual;
    html = (D.volver ? '<button type="button" class="on-btn on-btn-sec on-cal-volver" data-on-accion="cal-volver">← Volver a la lista</button>' : '') +
      (!m ? '<p class="on-vacio">Este monitoreo ya no está en la lista.</p>' : soloObs ? '<p class="on-sub">' + _onEsc(cual + ' · ' + _onCalNombre(m.asesor)) + '</p><p class="on-cal-obs">' + _onEsc(_onCalObsTxt(m)) + '</p>' : typeof caDetalleHtml === 'function' ? caDetalleHtml(m, _onCaPlantillaDe(m, c.datos.plantillas || [])) : '');
  } else {
    var p = onCalPlantillaDicc(c.datos, V.pl);
    tit.textContent = 'Diccionario de criterios' + (p ? ' · ' + p.nombre : '');
    html = typeof cmpDiccionarioHtml === 'function' ? cmpDiccionarioHtml(p) : '';
  }
  cuerpo.innerHTML = html;
  if (enfocar) { var el = cuerpo.querySelector(enfocar); if (el) { el.focus(); if (el.type === 'search') el.setSelectionRange(el.value.length, el.value.length); } }
}
// Tráfico inbound, en el orden del HTML: filtros, botones de línea, tarjetas y la tarjeta de la gráfica. Nada debajo.
function onInboundHtml() {
  if (onFicha().comoSiempre && !onFiltrarFlujo(_onFilas(), _on.f).length) return onFiltrosHtml() + ocInboundVacioHtml() + (_onWa() ? onRangosHtml() : '');
  if (onFicha().basico) return onFiltrosHtml() + onKpis() + onGraficaHtml() + (onFicha().detalleTarjeta ? '' : onTablaBasicaHtml()) + (_onWa() ? onRangosHtml() : ''); // los rangos: Clínica Aurora
  return onFiltrosHtml() + onRapidosHtml() + onKpis() + onGraficaHtml() + onVerMasDialogo();
}

// ── «Servicio Inbound» (definición de Jhojan, 18/12/2026; pedidos de Edwin, 21/12/2026) ──
// Solo llamadas. Seis tarjetas; cada una abre su gráfica (por día o por mes, el total o por línea). Abre en «Número de
// llamadas». El uso del menú en %, por línea y por opción, son dos tarjetas más (28/12/2026, reunión con Edwin): solo se ven al
// pulsarlas. Todo sale de los mismos filtros (onSiSerie, onSiPorLinea y onSiOpciones).
var ON_SI_APROX = 'Aproximado · según la tipificación del asesor';
var ON_SI_MENU = { linea: 'Uso del menú por línea', opcion: 'Uso del menú por opción' };
function _onSiTodas() { return _on.f.lineas.length === _on.skills.length; }
// Con solo Regímenes Especiales, el menú no se puede separar: ninguna opción la nombra.
function _onSiSoloRegimen() { return _on.f.lineas.length > 0 && _on.f.lineas.every(function (s) { return onLineaDeSkill(s) === 'REGIMEN'; }); }
// Por qué un indicador del IVR no tiene dato con los filtros elegidos.
function _onSiSinIvr(key) {
  if (_onSiTodas()) return key !== 'ivr' && onSiSerie('ivr', _on.datos, _on.f, { todas: true }).total ? 'Falta el resultado del IVR de esos días' : 'Sin datos del IVR para el periodo';
  if (!_on.f.lineas.length) return 'Elige al menos una línea';
  if (_onSiSoloRegimen()) return 'El menú del IVR no separa Regímenes Especiales';
  return key !== 'ivr' && onSiSerie('ivr', _on.datos, _on.f, {}).total ? 'Falta el resultado del IVR de esos días' : 'Sin datos del IVR para la línea o el periodo';
}
function onServicioKpis() {
  var d = _on.datos, f = _on.f, todas = _onSiTodas();
  return '<div class="on-kpis on-kpis--ocho">' + Object.keys(ON_SI).map(function (k) {
    var X = ON_SI[k], T = onSiSerie(k, d, f, { todas: todas }).total, na = !T || T.v == null, s;
    if (na) s = X.ivr ? _onSiSinIvr(k) : k === 'i' ? 'Sin llamadas para la línea o el periodo' : 'Sin llamadas tipificadas para la línea o el periodo';
    else s = k === 'i' ? 'Llamadas que ingresaron' : k === 'ivr' ? (todas ? 'Llamadas que entraron al menú' : 'Eligieron una opción de la línea') : k === 'info' ? 'De ' + onFmtN(T.den) + ' llamadas tipificadas'
      : k === 'transf' ? onFmtN(T.num) + ' de ' + onFmtN(T.den) + ' tipificadas' : onFmtN(T.num) + (k === 'ab' ? ' colgaron de ' : ' pasaron a un skill de ') + onFmtN(T.den);
    var sel = _on.si.met === k;
    return '<button type="button" class="on-card on-kpi' + (na ? ' on-kpi--na' : '') + (sel ? ' sel' : '') + '" data-on-si="' + k + '" aria-pressed="' + sel + '" title="' + _onEsc((k === 'transf' ? ON_SI_APROX + ' · ' : '') + 'Ver ' + X.t + ' por día o por mes') + '">' +
      '<span class="on-kpi-val">' + _onEsc(na ? '—' : X.tipo === 'n' ? onFmtN(T.num) : onFmtP(T.v)) + '</span><span class="on-kpi-lbl">' + _onEsc(X.t) + (k === 'transf' ? ' <span class="on-si-aprox">(aprox.)</span>' : '') + '</span><span class="on-kpi-hint">' + _onEsc(s) + '</span></button>';
  }).join('') + Object.keys(ON_SI_MENU).map(_onSiMenuKpi).join('') + '</div>';
}
// Las dos del menú: la línea y la opción que más se usan. «PULSE» no es una opción que alguien elija.
function _onSiMenuKpi(k) {
  var M = _onSiMenuDatos(k), l = M.filas.filter(function (x) { return k === 'linea' || !onOpcionPulse(x.opcion); }), x = l.reduce(function (a, b) { return !a || b.n > a.n ? b : a; }, null), sel = _on.si.met === k;
  return '<button type="button" class="on-card on-kpi' + (x ? '' : ' on-kpi--na') + (sel ? ' sel' : '') + '" data-on-si="' + k + '" aria-pressed="' + sel + '" title="' + _onEsc('Ver ' + ON_SI_MENU[k]) + '">' +
    '<span class="on-kpi-val">' + (x ? onFmtP(x.pct) : '—') + '</span><span class="on-kpi-lbl">' + ON_SI_MENU[k] + '</span><span class="on-kpi-hint">' + _onEsc(!x ? M.vacio : (l.length > 1 ? 'Más usada: ' : '') + x.nombre) + '</span></button>';
}
function _onSiMenuDatos(k) {
  var todas = _onSiTodas(), M = k === 'linea' ? onSiPorLinea(_on.datos.call, _on.f, _on.skills) : onSiOpciones(_on.datos.ivrOp, _on.f, todas);
  M.vacio = k === 'linea' ? 'Sin llamadas para la línea o el periodo' : todas || !M.total ? 'Sin datos del IVR para el periodo' : _onSiSinIvr('ivr');
  return M;
}
// La gráfica de la tarjeta elegida: la misma línea de tiempo de los indicadores de Tráfico Inbound.
var ON_SI_SUB = {
  i: 'Recibidas en las líneas elegidas (Flujo)', info: 'Tipificadas con un código INFORMACION… (CDR)', transf: 'Transferidas ÷ llamadas de entrada tipificadas · aproximada, según la tipificación del asesor',
  ab: 'Colgaron en el IVR ÷ llamadas que entraron al IVR, sin PULSE · colgar en «Conocer sede» o, en 3P, en «Agendar citas por WhatsApp» no es abandono',
  ok: 'Pasaron a un skill ÷ llamadas que entraron al IVR, sin «Conocer sede» ni, en 3P, «Agendar citas por WhatsApp»', ivr: 'Detalle del IVR de Wolkvox',
};
function onServicioGraficaHtml() {
  if (ON_SI_MENU[_on.si.met]) return onServicioMenuHtml(_on.si.met);
  var d = _on.datos, f = _on.f, k = _on.si.met, X = ON_SI[k], todas = _onSiTodas(), lbl = _on.mes ? _onEtqMes : _onEtqDia;
  var L = onSiSerie(k, d, f, { todas: todas, porMes: _on.mes, porLinea: true }), varias = L.grupos.length > 1;
  var S = varias && _on.si.porLinea ? L : onSiSerie(k, d, f, { todas: todas, porMes: _on.mes });
  var hay = !!S.periodos.length && !!S.total;
  var M = { kind: X.tipo, f: X.tipo === 'p' ? svPct : svNumero };
  var cuerpo, ley = '';
  if (!hay) cuerpo = _onVacio(X.ivr ? _onSiSinIvr(k) : 'Sin datos para la línea o el periodo elegido.');
  else {
    cuerpo = S.grupos.map(function (g, j) {
      var solo = S.grupos.length === 1, ultimo = j === S.grupos.length - 1;
      var una = g.clave === null && f.lineas.length === 1 ? f.lineas[0] : null; // el total de una sola línea lleva su nombre y su color
      var nombre = una ? onNombreSkill(una) : g.nombre, color = g.clave || una ? onColorSkill(g.clave || una) : onSerie(0);
      if (solo) ley = svLeyenda([{ t: nombre, c: color, forma: 'punto' }]);
      return (solo ? '' : '<div class="on-mpanel">') + svPanel(M, S.periodos, g.valores.map(function (v) { return v ? v.v : null; }), color, nombre, {
        H: solo ? 360 : ultimo ? 230 : 200, showX: ultimo, title: !solo, etq: lbl, summary: solo ? '' : 'Periodo: ' + (g.total && g.total.v != null ? M.f(g.total.v) : '—'),
        tip: function (i) { var v = g.valores[i]; return !v || !X.den ? '' : '<br>' + (X.tipo === 'p' ? X.num + ': ' + onFmtN(v.num) + '<br>' : '') + X.den + ': ' + onFmtN(v.den); },
      }) + (solo ? '' : '</div>');
    }).join('');
  }
  var ctl = hay ? onPerSeg() + (varias ? onSeg('data-on-sivista', [['total', 'Total'], ['lineas', 'Por línea']], _on.si.porLinea ? 'lineas' : 'total', 'Vista', 'on-seg-v') : '') : '';
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + _onEsc(X.t + ' ' + _onPerTxt()) + '</h3> <small>' + _onEsc(ON_SI_SUB[k]) + '</small>' + ctl + '</div>' + cuerpo + ley + '</div>';
}
// Uso del menú en %: por cuál línea entran (torta) o qué opción eligen (barras), según la tarjeta pulsada.
function onServicioMenuHtml(k) {
  var M = _onSiMenuDatos(k), sub = k === 'linea' ? 'Por cuál línea ingresan · % de las ' + onFmtN(M.total) + ' llamadas del periodo' : 'Última opción elegida · % de las ' + onFmtN(M.total) + ' llamadas que pasaron por el IVR';
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + ON_SI_MENU[k] + '</h3> <small>' + sub + '</small></div>' + (!M.filas.length ? _onVacio(M.vacio + '.') : k === 'linea' ? _onSiLineasHtml(M) : _onSiOpcionesHtml(M)) + '</div>';
}
function _onSiLineasHtml(P) {
  var partes = P.filas.map(function (x) { return { name: x.nombre, n: x.n, pct: x.pct, c: onColorSkill(x.clave) }; }).concat(P.otras ? [{ name: 'Otras líneas', n: P.otras, pct: P.pctOtras, otros: true }] : []);
  return '<div class="on-si-torta">' + svTorta(partes, P.total, 'llamadas', _onTxtSobre, 'Uso del menú por línea') + '<div class="on-si-partes">' + partes.map(function (x, i) {
      return '<div class="on-mot-row" data-on-pi="' + i + '"><i' + (x.otros ? ' class="on-mot-otros-c"' : ' style="background:' + x.c + '"') + '></i><span>' + _onEsc(x.name) + '</span><span class="on-mot-n">' + onFmtN(x.n) + '</span><span class="on-mot-p">' + onFmtP(x.pct) + '</span></div>';
    }).join('') + '</div></div>';
}
function _onSiOpcionesHtml(O) {
  return svHbars(O.filas.map(function (x) {
    return { label: x.nombre, full: x.opcion, n: x.n, c: x.linea ? onColorSkill(x.linea) : 'var(--c-text-muted)', tag: x.linea ? '<em class="on-ltag" style="--lc:' + _onTxtSerie(_onSerieLinea(x.linea)) + '">' + (x.linea === '3P' ? '3P' : x.linea === 'GENERAL' ? 'General' : 'Régimen') + '</em>' : '' };
  }), O.total, { fmtN: onFmtN, fmtP: onFmtP });
}
function onServicioHtml() {
  return onFiltrosHtml() + onRapidosHtml() + onServicioKpis() + onServicioGraficaHtml() +
    '<p class="on-nota">La tasa de transferencia es aproximada, según la tipificación del asesor (' + _onEsc(ON_SI_TRANSFERENCIA.join(', ')) + ' ÷ llamadas de entrada tipificadas). ' +
    'El IVR se guarda desde el 01/12/2026. Con una línea elegida, cuenta las opciones del menú de esa línea: las que no dicen la línea, como «PULSE», solo cuentan en «Todas». «PULSE» es quien no alcanzó a elegir, o una parte del IVR que no muestra la opción en el reporte: no se cuenta en el abandono.</p>';
}

// «Ver más» (la ventana «Más indicadores» del HTML), con los filtros aplicados arriba.
var ON_ICONO_TORTA = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z" fill="currentColor"/></svg>';
var ON_ICONO_PRONTO = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
function onVerMasDialogo() {
  var d = _on.datos, f = _on.f, items;
  if (_onWa()) {
    var MW = onMotivos(d.motw, f, f.lineas);
    var S = _on.sim && _on.simClave === _onColasSim().join('|') ? onSimultaneos(_on.sim, f, false) : null;
    items = [
      ['mot', ON_ICONO_TORTA, 'Motivos de atención', MW.total ? onFmtN(MW.total) + ' chats de entrada tipificados' : 'Sin chats tipificados', 'Ver gráfica →'],
      ['sim', '💬', 'Chats abiertos al mismo tiempo', S ? onFmt1(S.promedio) + ' en promedio por asesor · máx. ' + onFmtN(S.maximo) : 'Promedio y máximo por asesor', 'Ver gráficas →'],
    ];
  } else {
    var M = onMotivos(d.mot, f, f.lineas), W = onAcw(d.ocu, f), T = onTalk(d.mot, f, false), I = onInasistencia(d.ina, f);
    items = [
      ['mot', ON_ICONO_TORTA, 'Motivo de llamadas', M.total ? onFmtN(M.total) + ' llamadas tipificadas' : 'Sin llamadas tipificadas', 'Ver gráfica →'],
      ['acw', '📝', 'ACW promedio', W ? onFmtSeg1(W.promedio) + ' por llamada (entrada + salida)' : 'Se guarda desde el 10/12/2026', 'Ver gráfica →'],
      ['talk', '🎧', 'Talk promedio', T ? onFmtM(T.promedio) + ' min por llamada inbound' : 'Sin datos de talk', 'Ver gráfica →'],
      ['ina', '🚫', 'Inasistencia', I && I.A.prog ? onFmtP(I.A.pct) + ' de inasistencia · ' + onFmtN(I.A.ina) + ' citas' : 'Sin datos de inasistencia', 'Ver gráficas →'],
      ['asi', '✅', 'Citas asistidas', I && I.A.t ? onFmtN(I.A.t) + ' citas asistidas' : 'Sin datos de citas', 'Ver gráficas →'],
    ];
  }
  return '<dialog class="on-dlg on-modal" id="on-vermas-dlg" aria-labelledby="on-vermas-tit"><div class="on-modal-head"><h2 id="on-vermas-tit">Más indicadores' + (_onWa() ? ' · WhatsApp' : '') + '</h2>' +
    '<button type="button" class="on-modal-x" data-on-accion="cerrar-vermas" aria-label="Cerrar">✕</button></div>' +
    '<p class="on-modal-ctx">Filtros aplicados: <b>' + _onEsc(_onLineasTxt()) + '</b> · <b>' + _onEsc(_onPeriodoTxt()) + '</b></p>' +
    '<div class="on-mcards">' + items.map(function (x) {
      return '<button type="button" class="on-mcard" data-on-metrica="' + x[0] + '"><span class="on-mcard-ic" aria-hidden="true">' + x[1] + '</span><span class="on-mcard-t">' + _onEsc(x[2]) + '</span>' +
        '<span class="on-mcard-p">' + _onEsc(x[3]) + '</span><span class="on-mcard-go" aria-hidden="true">' + x[4] + '</span></button>';
    }).join('') +
    '<div class="on-mcard on-mcard-soon"><span class="on-mcard-ic" aria-hidden="true">' + ON_ICONO_PRONTO + '</span><span class="on-mcard-t">Próximamente</span><span class="on-mcard-p">Espacio para el siguiente indicador</span></div></div></dialog>';
}

// ── El globo de las gráficas (el «tip» del HTML) y la torta que se resalta con su fila ──
var _onTipUlt = null, _onPiUlt = null, _onPiDe = null;
function _onMostrarTip(ev, html) {
  var tip = document.getElementById('on-tip'); if (!tip) return;
  if (_onTipUlt !== html) { tip.innerHTML = html; _onTipUlt = html; }
  onPonerTip(tip, ev);
}
// El globo junto al puntero, sin salirse de la pantalla (también el de orlant-totales.js en el ORLANT de siempre).
function onPonerTip(tip, ev) {
  tip.hidden = false;
  var w = tip.offsetWidth, h = tip.offsetHeight, x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > window.innerWidth - 10) x = ev.clientX - w - 14;
  if (y + h > window.innerHeight - 10) y = ev.clientY - h - 14;
  tip.style.left = Math.max(4, x) + 'px'; tip.style.top = Math.max(4, y) + 'px';
}
function _onOcultarTip() {
  _onTipUlt = null;
  if (typeof document === 'undefined') return;
  var tip = document.getElementById('on-tip'); if (tip) tip.hidden = true;
}
// `pi`: la porción o la fila donde está el puntero. Se resalta con la suya: la Tipificación de Clínica Aurora tiene dos tortas.
function _onResaltar(pi) {
  var i = pi ? pi.getAttribute('data-on-pi') : null, de = pi ? pi.closest('.on-mot-grid') : null;
  if (_onPiUlt === i && _onPiDe === de) return;
  _onPiUlt = i; _onPiDe = de;
  var host = document.getElementById('on-host'); if (!host) return;
  Array.prototype.forEach.call(host.querySelectorAll('[data-on-pi]'), function (el) { el.classList.toggle('on-hl', i !== null && el.getAttribute('data-on-pi') === i && el.closest('.on-mot-grid') === de); });
}

// ── Eventos ──
function _onCambiarFiltro(fn) { fn(_on.f); onRender(); }
function _onEventos(host) {
  var espera = null;
  window.addEventListener('resize', function () { clearTimeout(espera); espera = setTimeout(onAjustarAncho, 150); });
  host.addEventListener('close', onAjustarAncho, true);
  if (typeof onFechasEscritas === 'function') onFechasEscritas(host); // orlant-nuevo-siempre.js
  host.addEventListener('toggle', function (ev) {
    var t = ev.target; if (t && t.dataset && t.dataset.onDd) _on.abiertos[t.dataset.onDd] = t.open;
  }, true);
  // Tocar fuera de un desplegable lo cierra (dentro, se puede marcar varias casillas).
  host.addEventListener('click', function (ev) {
    var dd = ev.target && ev.target.closest ? ev.target.closest('details.on-dd') : null;
    onCerrarDesplegables(dd ? dd.dataset.onDd : undefined);
  }, true);
  // El globo con el detalle de cada día (o asesor) al pasar el mouse por la gráfica.
  host.addEventListener('mousemove', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null;
    var el = t ? t.closest('[data-tip]') : null;
    if (el && host.contains(el)) _onMostrarTip(ev, el.getAttribute('data-tip')); else _onOcultarTip();
    var pi = t ? t.closest('[data-on-pi]') : null;
    _onResaltar(pi && host.contains(pi) ? pi : null);
  });
  host.addEventListener('mouseleave', function () { _onOcultarTip(); _onResaltar(null); });
  // Tab dentro de una ventana del tablero (Calidad, «Más indicadores»): da la vuelta dentro de ella. El atajo global
  // (motion-helpers.js) da la vuelta en el tablero entero, que queda detrás e inerte mientras la ventana está abierta.
  host.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Tab') return;
    var dlg = ev.target && ev.target.closest ? ev.target.closest('dialog.on-dlg[open]') : null;
    if (!dlg) return;
    ev.stopPropagation();
    var l = Array.prototype.filter.call(dlg.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'),
      function (el) { return el.getClientRects().length > 0; });
    if (!l.length) { ev.preventDefault(); return; }
    var i = l.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); l[l.length - 1].focus(); }
    else if (!ev.shiftKey && i === l.length - 1) { ev.preventDefault(); l[0].focus(); }
  });
  // Al cerrar el diálogo de Calidad (✕, Escape o el tablero), el foco vuelve a quien lo abrió.
  host.addEventListener('close', function (ev) {
    if (!ev.target || ev.target.id !== 'on-cal-dlg') return;
    var f = _on.cal.dlgFoco;
    _on.cal.dlg = null; _on.cal.dlgFoco = null;
    if (_on.abierto && f && f.isConnected && f.focus) f.focus();
  }, true);
  // Buscadores de Calidad: el del filtro Asesor solo oculta opciones (no cambia lo elegido); el del diálogo filtra la lista.
  host.addEventListener('input', function (ev) {
    var t = ev.target; if (!t || !t.hasAttribute) return;
    if (t.hasAttribute('data-on-calq')) {
      _on.cal.q = t.value;
      var q = t.value.trim().toLowerCase(), menu = t.closest('.on-dd-menu');
      if (menu) Array.prototype.forEach.call(menu.querySelectorAll('label.on-check'), function (l) {
        var inp = l.querySelector('input');
        if (inp && inp.getAttribute('data-on-calas') !== '__todos') l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) === -1;
      });
      return;
    }
    if (t.id === 'on-cal-dlg-q' && _on.cal.dlg) { _on.cal.dlg.q = t.value; _on.cal.dlg.exacto = null; _onCalPintarDlg('#on-cal-dlg-q'); }
  });
  host.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    var enSta = onPestanaAbierta() === 'sta';
    if (!b && enSta && onStaPorcion(ev.target)) return;
    if (!b || !host.contains(b)) return;
    if (_onComun() && ocClic(b)) return;
    var ds = b.dataset;
    if (ds.onSeccion) {
      onCerrarDesplegables();
      _on.seccion = ds.onSeccion;
      if ((_on.seccion === 'agendas' || _on.seccion === 'servicio') && _on.canal !== 'call') onCambiarCanal('call', true); // Agendas usa las líneas de llamadas (como el HTML) y Servicio es solo de llamadas
      else if ((_on.seccion === 'inbound' || _on.seccion === 'outbound' || _on.seccion === 'servicio') && _on.datos) { // el año elegido en Agendas puede no tener Flujo
        _onAnioValido();
      }
      onRender(); _onFocoDe(_onSel('data-on-seccion', ds.onSeccion)); return;
    }
    if (onSalClic(ds)) return; // Tráfico Outbound
    if (enSta && onStaClic(ds)) return;
    if (ds.onPestana) { _on.pestana = ds.onPestana; onRender(); _onFocoDe(_onSel('data-on-pestana', ds.onPestana)); return; }
    if (ds.onModulo) { onIrAlModulo(ds.onModulo); return; }
    if (ds.onAgdcat) {
      var pc = ds.onAgdcat.split('|'), sel = _onAgdCats(pc[0]).slice(), i = sel.indexOf(pc[1]);
      if (i !== -1) { if (sel.length === 1) return; sel.splice(i, 1); } else sel.push(pc[1]);
      _on.agd.cats[pc[0]] = sel; onRender(); _onFocoDe(_onSel('data-on-agdcat', ds.onAgdcat)); return;
    }
    if (ds.onAgdper) { _on.agd.mes = ds.onAgdper === 'mes'; onRender(); _onFocoDe(_onSel('data-on-agdper', ds.onAgdper)); return; } // «Por día / Por mes» de Agendas
    if (ds.onAgdunidad) { var pu = ds.onAgdunidad.split('|'); _on.agd.unidad[pu[0]] = pu[1]; onRender(); _onFocoDe(_onSel('data-on-agdunidad', ds.onAgdunidad)); return; }
    if (ds.onInaord) { _on.inaOrden = ds.onInaord; onRender(); _onFocoDe(_onSel('data-on-inaord', ds.onInaord)); return; }
    if (ds.onCanal) { onCambiarCanal(ds.onCanal); _onFocoDe(_onSel('data-on-canal', ds.onCanal)); return; }
    if (ds.onRt) { _on.rt = ds.onRt; onRender(); _onFocoDe(_onSel('data-on-rt', ds.onRt)); return; }
    if (ds.onPer) { _on.mes = ds.onPer === 'mes'; onRender(); _onFocoDe(_onSel('data-on-per', ds.onPer)); return; } // «Por día / Por mes» de Inbound
    if (ds.onGrupo) { _on.f.lineas = onSkillsDeGrupo(ds.onGrupo, _on.skills, _onWa() && _on.seccion !== 'agendas' ? 'wpp' : 'call'); _on.motSub = 'all'; onRender(); _onFocoDe(_onSel('data-on-grupo', ds.onGrupo)); return; }
    if (ds.onMetrica) {
      var dlg = document.getElementById('on-vermas-dlg'), desdeVentana = !!(dlg && dlg.open);
      if (desdeVentana) dlg.close();
      // Las tarjetas abren y cierran su gráfica; «Más indicadores» siempre la abre (como el HTML).
      _on.metrica = !desdeVentana && _on.metrica === ds.onMetrica ? null : ds.onMetrica; onRender();
      if (!desdeVentana) _onFocoDe(_onSel('data-on-metrica', ds.onMetrica)); // con el teclado se sigue en la misma tarjeta
      var g = host.querySelector('.on-chart-card'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (ds.onSi) { // Servicio Inbound: la tarjeta abre su gráfica (siempre hay una abierta)
      _on.si.met = ds.onSi; onRender(); _onFocoDe(_onSel('data-on-si', ds.onSi));
      var gs = host.querySelector('.on-chart-card'); if (gs && gs.scrollIntoView) gs.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (ds.onSivista) { _on.si.porLinea = ds.onSivista === 'lineas'; onRender(); _onFocoDe(_onSel('data-on-sivista', ds.onSivista)); return; }
    if (ds.onUnidad) { _on.unidad = ds.onUnidad; onRender(); _onFocoDe(_onSel('data-on-unidad', ds.onUnidad)); return; }
    if (ds.onVista) { if (_on.metrica === 'rt') _on.rtPorLinea = ds.onVista === 'lineas'; else if (!_on.metrica) _on.flujoPorLinea = ds.onVista === 'lineas'; else _on.porLinea = ds.onVista === 'lineas'; onRender(); _onFocoDe(_onSel('data-on-vista', ds.onVista)); return; }
    if (ds.onMotsub) { _on.motSub = ds.onMotsub; onRender(); _onFocoDe(_onSel('data-on-motsub', ds.onMotsub)); return; }
    // Calidad: ver un monitoreo (desde «Detalle por mes», con «Volver a la lista») y, desde «Resumen por asesor», sus monitoreos.
    if (ds.onCalver || ds.onCalobs) {
      var c0 = _on.cal;
      var volver = ds.onCalvolver && c0.dlg && c0.dlg.vista === 'detalle' ? { mes: c0.dlg.mes, q: c0.dlg.q, exacto: c0.dlg.exacto } : null;
      _onCalAbrir(ds.onCalver ? 'ver' : 'obs', { id: Number(ds.onCalver || ds.onCalobs), volver: volver });
      return;
    }
    if (ds.onCalresumen !== undefined) { _onCalAbrir('detalle', { mes: _on.cal.dlg && _on.cal.dlg.mes, exacto: ds.onCalresumen }); return; }
    switch (ds.onAccion) {
      case 'cal-reintentar': _on.cal.error = null; onRender(); break;
      case 'cal-detalle': _onCalAbrir('detalle'); break;
      case 'cal-resumen': _onCalAbrir('resumen'); break;
      case 'cal-dicc': _onCalAbrir('dicc'); break;
      case 'cal-cerrar': { var dc = document.getElementById('on-cal-dlg'); if (dc && dc.open) dc.close(); break; }
      case 'cal-volver': { var vv = _on.cal.dlg && _on.cal.dlg.volver; if (vv) _onCalAbrir('detalle', vv); break; }
      case 'cal-vertodas': _on.cal.verTodas = !_on.cal.verTodas; onRender(); _onFocoDe('[data-on-accion="cal-vertodas"]'); break;
      case 'reintentar': onCargar(); break;
      case 'menu': { // 14/12: plegar o desplegar el menú lateral; la clase va antes de pintar para medir el ancho nuevo
        _on.menuPlegado = !_on.menuPlegado; _onMenuGuardar(_on.menuPlegado);
        var lay = host.querySelector('.on-layout'); if (lay) lay.classList.toggle('on-menu-plegado', _on.menuPlegado);
        onRender(); _onFocoDe('[data-on-accion="menu"]'); break;
      }
      case 'agd-limpiar': _on.agd.meses = []; _on.agd.mes = null; onRender(); _onFocoDe('[data-on-accion="agd-limpiar"]'); break;
      case 'sim-reintentar': _on.simClave = ''; onRender(); break;
      // Como el HTML: Limpiar vuelve a todas las líneas, al periodo inicial (el último mes) y al flujo.
      case 'limpiar': _on.metrica = null; _on.si.met = 'i'; _on.si.porLinea = false; _on.sal.met = null; _on.unidad = 'p'; _on.porLinea = true; _on.motSub = 'all';
        _onCambiarFiltro(function (f) { f.lineas = _on.skills.slice(); f.dia = ''; f.desde = ''; f.hasta = ''; f.anio = onAnios().pop() || f.anio; f.meses = _onMesPorDefecto(); }); _onFocoDe('[data-on-accion="limpiar"]'); break;
      // El básico no tiene «Ver más»: el foco vuelve a la tarjeta que abrió la gráfica.
      case 'volver': { var mv = _on.metrica; _on.metrica = null; onRender(); _onFocoDe(onFicha().basico ? _onSel('data-on-metrica', mv) : '[data-on-accion="vermas"]'); break; }
      case 'vermas': { var d = document.getElementById('on-vermas-dlg'); if (d && d.showModal) d.showModal(); break; }
      case 'cerrar-vermas': { var d2 = document.getElementById('on-vermas-dlg'); if (d2) d2.close(); break; }
      default: break;
    }
  });
  host.addEventListener('change', function (ev) {
    var t = ev.target, ds = t.dataset || {};
    if (onFicha().fechasLibres && t.type === 'date' && t.value && t.value < '2000') return; // el año a medio escribir (0002, 0020…): pintar ahora borraría lo escrito
    if (onStaCambio(t)) return; // filtros de STA
    if (ds.onGescli !== undefined) { onGesInterruptor(t); return; } // el cliente y «Ver gestiones»
    // Filtro de mes de Agendas: al cambiarlo, la gráfica vuelve a elegir sola entre día y mes.
    if (ds.onAgdm !== undefined) {
      var ms = _onAgdMeses().filter(function (m) { return m !== ds.onAgdm; });
      _on.agd.meses = ds.onAgdm === '__todos' ? [] : t.checked ? ms.concat([ds.onAgdm]).sort() : ms;
      _on.agd.mes = null; onRender(); _onFocoDe(_onSel('data-on-agdm', ds.onAgdm)); return;
    }
    // Calidad: plantilla, meses (ninguno marcado = todos, como la pestaña) y asesores (todos = null).
    if (t.id === 'on-cal-pl') { _on.cal.plId = Number(t.value) || null; _on.cal.verTodas = false; onRender(); _onFocoDe('#on-cal-pl'); return; }
    if (ds.onCalmes !== undefined) {
      var V0 = _on.cal.vista; if (!V0) return;
      if (ds.onCalmes === '__todos') _on.cal.meses = V0.meses.length ? [] : null;
      else {
        var sel = V0.meses.slice(), k = sel.indexOf(ds.onCalmes);
        if (t.checked && k === -1) sel.push(ds.onCalmes); else if (!t.checked && k !== -1) sel.splice(k, 1);
        _on.cal.meses = sel.sort();
      }
      _on.cal.verTodas = false; onRender(); _onFocoDe(_onSel('data-on-calmes', ds.onCalmes));
      return;
    }
    if (ds.onCalas !== undefined) {
      var V1 = _on.cal.vista; if (!V1) return;
      if (ds.onCalas === '__todos') _on.cal.asesores = _on.cal.asesores === null ? [] : null;
      else {
        var base = _on.cal.asesores === null ? V1.asesores.slice() : _on.cal.asesores.slice(), j = base.indexOf(ds.onCalas);
        if (t.checked && j === -1) base.push(ds.onCalas); else if (!t.checked && j !== -1) base.splice(j, 1);
        _on.cal.asesores = V1.asesores.every(function (a) { return base.indexOf(a) !== -1; }) ? null : base;
      }
      _on.cal.verTodas = false; onRender(); _onFocoDe(_onSel('data-on-calas', ds.onCalas));
      return;
    }
    if (t.id === 'on-cal-dlg-mes') { if (_on.cal.dlg) { _on.cal.dlg.mes = t.value; _onCalPintarDlg('#on-cal-dlg-mes'); } return; }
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
        f.dia = ''; _onQuitarRango(f);
      });
      _onFocoDe(_onSel('data-on-mes', ds.onMes));
      return;
    }
    if (t.id === 'on-anio') { _onCambiarFiltro(function (f) { f.anio = t.value; f.dia = ''; f.desde = ''; f.hasta = ''; f.meses = f.anio === 'todos' ? [] : _onMesPorDefecto(); }); _onFocoDe('#on-anio'); }
    else if (t.id === 'on-dia') { _onCambiarFiltro(function (f) { f.dia = t.value; if (f.dia) _onQuitarRango(f); }); _onFocoDe('#on-dia'); }
    else if (t.id === 'on-desde') { _onCambiarFiltro(function (f) { _onPonerFecha(f, 'desde', t.value); }); _onFocoDe('#on-desde'); }
    else if (t.id === 'on-hasta') { _onCambiarFiltro(function (f) { _onPonerFecha(f, 'hasta', t.value); }); _onFocoDe('#on-hasta'); }
  });
}
// Selector de atributo con el valor escapado (los nombres de skill llegan de Wolkvox).
function _onSel(attr, v) { return '[' + attr + '="' + (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(v)) : String(v).replace(/["\\]/g, '\\$&')) + '"]'; }
// Después de volver a pintar, el foco vuelve al control que se usó (teclado y lector de pantalla).
function _onFocoDe(sel) { var el = document.querySelector('#on-host ' + sel); if (el) el.focus(); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { onPestanas: onPestanas, onPestanaAbierta: onPestanaAbierta, onPestanasHtml: onPestanasHtml, onCargar: onCargar, onEsqueletoHtml: onEsqueletoHtml, onPintarMenu: onPintarMenu, onSeccionesVisibles: onSeccionesVisibles, onEquidadHtml: onEquidadHtml, onMenuTogHtml: onMenuTogHtml, _onMenuPlegadoGuardado: _onMenuPlegadoGuardado, _onMenuGuardar: _onMenuGuardar, onUltimaActHtml: onUltimaActHtml, onPintarBotonNuevo: onPintarBotonNuevo, onPintarCabecera: onPintarCabecera, openOrlantNuevo: openOrlantNuevo, onRapidosHtml: onRapidosHtml, onCerrarDesplegables: onCerrarDesplegables, _on: _on, closeOrlantNuevo: closeOrlantNuevo, onMesTxt: onMesTxt, onDiaTxt: onDiaTxt, onSeg: onSeg, _onSel: _onSel, ON_TXT: ON_TXT, ON_SECCIONES: ON_SECCIONES,
    _onCalNota: _onCalNota, _onCalPill: _onCalPill, onIniciar: onIniciar, onCambiarCanal: onCambiarCanal, _onPeriodoTxt: _onPeriodoTxt, onKpis: onKpis, onGraficaHtml: onGraficaHtml, onInboundHtml: onInboundHtml, onTablaBasicaHtml: onTablaBasicaHtml, onCanalesHtml: onCanalesHtml, onFiltrosHtml: onFiltrosHtml, onProbarConexion: onProbarConexion, onAgendasHtml: onAgendasHtml, onCalidadHtml: onCalidadHtml, onServicioKpis: onServicioKpis, onServicioGraficaHtml: onServicioGraficaHtml, onServicioHtml: onServicioHtml, onServicioMenuHtml: onServicioMenuHtml };
}
