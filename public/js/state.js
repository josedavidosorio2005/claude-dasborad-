// state.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// ═══════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════
var users=[], historial=[], nextId=10, currentUser=null, currentRole=null;
// 25/11/2026: el Historial ya no se descarga al iniciar sesión. Al abrir su pestaña llegan las 1.000
// filas más recientes que cumplan el tipo y las fechas (filtros del servidor). historialInfo trae los
// totales; historialTotal es solo el número de la tarjeta «Eventos».
var historialInfo = { total: 0, totalFiltrado: 0, limite: 1000, recortado: false }, historialTotal = null;

// ═══════════════════════════════════════════════════════════
// PERMISSIONS
// ═══════════════════════════════════════════════════════════
function buildPerms(rol, clientChecks, campaignChecks) {
  if (rol === 'ADMIN') return {isAdmin: true};
  if (rol === 'AUX_ADMIN') {
    var p = {};
    ADMIN_ACTIONS.forEach(function(a){ p[a.key] = false; });
    REGULAR_ROLES.forEach(function(r){ p['role_' + r.key] = false; });
    return p;
  }
  var defMod = ROLE_DEFAULT[rol];
  p = {}; // Fase 239: sin "var" repetido (la de arriba ya la declara; ESLint no-redeclare)
  DASH_MODULES.forEach(function(m){ p[m.key] = (m.key === defMod); });
  // 25/11/2026 (pedido de Edwin, usuario de Jairo): GERENCIA ya no recibe Calidad a la fuerza y elige sus clientes.
  if (rol === 'CLIENTES_DASH' || rol === 'SUPERVISOR' || rol === 'GERENCIA' || rol === 'SISTEMAS') { // 24/12: SISTEMAS, por cuenta
    CLIENTES_LIST.forEach(function(c){
      p['cliente_' + c] = clientChecks ? (clientChecks[c] === true) : false; // Fase 222: sin casillas, ninguno
    });
  }
  if (rol === 'CALIDAD' || rol === 'REPORTES' || rol === 'SUPERVISOR' || rol === 'GERENCIA') {
    CAMPANAS_CALIDAD.forEach(function(c){
      p['campana_' + c] = campaignChecks ? (campaignChecks[c] === true) : false;
    });
  }
  return p;
}

function ensurePerms(u) {
  if (!u.perms) { u.perms = buildPerms(u.rol); return; }
  if (u.rol === 'ADMIN') { u.perms.isAdmin = true; return; }
  if (u.rol === 'AUX_ADMIN') {
    ADMIN_ACTIONS.forEach(function(a){ if(u.perms[a.key]===undefined) u.perms[a.key]=false; });
    REGULAR_ROLES.forEach(function(r){ if(u.perms['role_'+r.key]===undefined) u.perms['role_'+r.key]=false; });
    return;
  }
  var defMod = ROLE_DEFAULT[u.rol];
  DASH_MODULES.forEach(function(m){ if(u.perms[m.key]===undefined) u.perms[m.key]=(m.key===defMod); });
  if (u.rol==='CLIENTES_DASH' || u.rol==='SUPERVISOR' || u.rol==='GERENCIA' || u.rol==='SISTEMAS') { // 25/11: GERENCIA sin Calidad forzada, con clientes; 24/12: SISTEMAS
    CLIENTES_LIST.forEach(function(c){ if(u.perms['cliente_'+c]===undefined) u.perms['cliente_'+c]=false; });
  }
  if (u.rol==='CALIDAD' || u.rol==='REPORTES' || u.rol==='SUPERVISOR') {
    CAMPANAS_CALIDAD.forEach(function(c){ if(u.perms['campana_'+c]===undefined) u.perms['campana_'+c]=false; });
  }
  if (u.rol==='GERENCIA') {
    CAMPANAS_CALIDAD.forEach(function(c){ if(u.perms['campana_'+c]===undefined) u.perms['campana_'+c]=false; });
  }
}

// ═══════════════════════════════════════════════════════════
// PERSISTENCE
// ═══════════════════════════════════════════════════════════
// saveData() ya no existe como "guardar todo el arreglo": cada accion
// (crear, editar, cambiar password, etc.) llama a su propio endpoint.
// Esta funcion solo se deja como recordatorio visual ("Guardado") y para
// no romper llamadas antiguas que pudieran quedar sueltas en la UI.
function saveData() {
  var el=document.getElementById('save-flash');
  if(!el) return;
  el.classList.add('show'); clearTimeout(el._t);
  el._t=setTimeout(function(){el.classList.remove('show');},1600);
}

function saveHist() { /* el historial se guarda en el servidor al momento de cada accion */ }

async function loadData() {
  try {
    var rows = await apiRequest('GET', '/users');
    users = rows || [];
    nextId = users.reduce(function(m,u){return Math.max(m,u.id+1);}, 10);
    users.forEach(function(u){ ensurePerms(u); });
  } catch(e){
    users = [];
    showToast('No se pudo conectar con el servidor: ' + e.message);
  }
}

async function loadHist() {
  var v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
  try {
    var r = await apiRequest('GET', histConsulta(v('hist-filter'), v('hist-desde'), v('hist-hasta')));
    historial = (r && r.filas) || [];
    historialInfo = { total: r.total || 0, totalFiltrado: r.totalFiltrado || 0, limite: r.limite || 1000, recortado: !!r.recortado };
    historialTotal = historialInfo.total;
  } catch(e){ historial = []; historialInfo = { total: 0, totalFiltrado: 0, limite: 1000, recortado: false }; if (e && e.message) showToast(e.message, 'error'); }
}
// Solo el número de eventos (tarjeta «Eventos» del panel): una cuenta, sin descargar filas.
async function loadHistTotal() {
  try { historialTotal = (await apiRequest('GET', '/historial/total')).total; } catch(e){ historialTotal = null; }
}

// ═══════════════════════════════════════════════════════════
// DATOS DE DEMOSTRACION — banner "esto no es real" (ver seed-demo.js)
// ═══════════════════════════════════════════════════════════
var seedDemoActivo = false;

async function loadSeedDemoEstado() {
  try {
    var r = await apiRequest('GET', '/seed-demo/estado');
    seedDemoActivo = !!(r && r.activo);
  } catch (e) {
    seedDemoActivo = false; // si falla el chequeo, no se muestra un aviso a medias
  }
  renderSeedDemoBanner();
}

function ensureSeedDemoBannerEl() {
  var el = document.getElementById('seed-demo-banner');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'seed-demo-banner';
  el.className = 'hidden';
  // position:sticky (no fixed) para que empuje el contenido en flujo normal,
  // pero con z-index por encima de CUALQUIER overlay/modal de la app (el mas
  // alto existente es .toast en 3000) para que tambien se vea con un
  // dashboard abierto. Se inserta como PRIMER hijo de <body>, antes que
  // login-page/admin-page/user-page/... asi aparece encima de la que este
  // visible sin tocar el markup de cada pantalla.
  el.style.cssText =
    'position:sticky;top:0;left:0;right:0;z-index:4000;background:#92400e;color:#fff;' +
    'text-align:center;padding:8px 14px;font-size:0.85rem;font-weight:700;' +
    'letter-spacing:.2px;box-shadow:0 2px 10px rgba(0,0,0,.25)';
  el.textContent = '⚠ DATOS DE DEMOSTRACIÓN — la información mostrada es de prueba y no corresponde a la operación real.';
  document.body.insertBefore(el, document.body.firstChild);
  return el;
}

// Fase 133 (hallazgo real, 412px): el offset de abajo estaba fijo en
// "34px" (la altura del banner en una sola linea) -- a 412px de ancho la
// frase completa del banner NO entra en una linea y el texto hace wrap a
// 2, con una altura real mas cerca de 56-60px. Con el offset fijo en 34,
// el banner (z-index 4000) tapaba la parte de arriba del navbar/cabecera
// del dashboard en movil -- nunca en escritorio/tablet, donde una linea
// alcanza. Medir la altura REAL del banner (getBoundingClientRect) en vez
// de asumir un numero fijo corrige esto en cualquier ancho, incluido un
// cambio de orientacion o de tamano de ventana en caliente.
//
// Fase 133 (2do hallazgo real, mas grave, encontrado auditando el primer
// arreglo): correr el header con top:Xpx (position:sticky) NO le reserva
// espacio extra en el flujo normal a sus hermanos -- #gd-tabs (la fila de
// pestanas, justo despues de .aurora-header en el HTML) seguia calculando
// su posicion como si el header NUNCA se hubiera corrido, asi que con un
// header movil mas alto (varias filas por el wrap de la Parte 1) + un
// offset real de hasta 68px, el header "stuck" invadia visualmente la
// fila de pestanas (tapandola por su z-index mas alto, aunque el DOM
// siguiera ahi -- confirmado con Playwright: el click a la 1ra pestana
// agarraba el boton Exportar en su lugar). La cabecera de .navbar (fuera
// de un modal) no tiene este problema porque el contenido de abajo ya
// trae suficiente padding propio para absorber el offset -- este
// problema es especifico de #gd-modal, que SI depende de que su propio
// contenido (incluidas las pestanas) quede exactamente debajo del header.
// Arreglo: en vez de correr el header, se le da el espacio al MODAL
// completo (margin-top), para que el header (sticky top:0 real, sin
// offset) y sus hermanos queden en el mismo marco de referencia -- cero
// invasion posible, sea cual sea la altura real del header o el banner.
function aplicarOffsetSeedDemoBanner() {
  var el = document.getElementById('seed-demo-banner');
  var alto = (seedDemoActivo && el) ? Math.ceil(el.getBoundingClientRect().height) : 0;
  var topPx = alto ? alto + 'px' : '';
  document.querySelectorAll('.navbar').forEach(function (nb) { nb.style.top = topPx; });
  // margin-top EMPUJA el modal hacia abajo -- height se reduce en la misma
  // medida para que el borde de abajo no quede fuera del viewport (el
  // modal ya tiene overflow-y:auto, con margin-top solo y SIN este ajuste
  // de height su contenido de mas abajo quedaria inalcanzable).
  // Auditoría 24/11 (bajo): las 13 ventanas de módulo en pantalla completa (styles.css, Fase 364) fijan
  // margin y height con !important, así que el ajuste va con 'important' en TODAS (antes solo Talento
  // humano): sin esto la franja tapaba la barra con «Cerrar» del Inventario, Malla, Cargas, etc.
  // 16/12/2026: también descuenta el aviso de versión nueva, que va abajo (version-nueva.css; sin aviso vale 0).
  document.querySelectorAll(SEED_DEMO_MODALES_PANTALLA_COMPLETA).forEach(function (m) {
    if (alto) {
      m.style.setProperty('margin-top', topPx, 'important');
      m.style.setProperty('height', 'calc(100dvh - ' + alto + 'px - var(--version-nueva-alto, 0px))', 'important');
    } else {
      m.style.removeProperty('margin-top');
      m.style.removeProperty('height');
    }
  });
}
// Misma lista que la regla «ventanas de módulo en pantalla completa» de styles.css (una prueba las compara).
var SEED_DEMO_MODALES_PANTALLA_COMPLETA = '#calidad-modal,#gd-modal,#stv-modal,#gerencia-modal,#inventario-modal,' +
  '#modal-malla > .modal,#modal-tickets > .modal,#modal-firmas > .modal,#cargas-modal,#centro-modal,#dashcfg-modal,#supervisar-lider-modal,' +
  '#th-overlay > .modal,#is-overlay > .modal';

function renderSeedDemoBanner() {
  var el = ensureSeedDemoBannerEl();
  el.classList.toggle('hidden', !seedDemoActivo);
  aplicarOffsetSeedDemoBanner();
}

// Un cambio de ancho de viewport (redimensionar la ventana o rotar el
// telefono) puede cambiar cuantas lineas ocupa el banner -- se reaplica el
// offset real cada vez, sin volver a golpear el servidor.
window.addEventListener('resize', function () {
  if (seedDemoActivo) aplicarOffsetSeedDemoBanner();
});

function resetData() {
  showToast('El restablecimiento de datos de ejemplo ahora se hace desde el servidor (ver README), para no borrar datos reales por accidente.');
}

// ═══════════════════════════════════════════════════════════
