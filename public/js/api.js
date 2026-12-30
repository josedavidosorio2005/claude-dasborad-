// api.js — InConexion Platform. Extraído de index.html (antes un único <script>).
// Se carga como <script src> global y en orden; todas las funciones son globales
// y se invocan desde manejadores del HTML. No cambiar el orden de carga.

// ═══════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════
// API — el backend (server.js) es la unica fuente de verdad.
// Ya no se usa localStorage para usuarios/contrasenas/historial.
// ═══════════════════════════════════════════════════════════
var API_BASE = '/api';
var authToken = null; // JWT de la sesion actual (en memoria, no en localStorage)
var PASSWORD_MIN = 8; // politica minima de contrasena (debe coincidir con el servidor)
// 05/12/2026: bcrypt solo usa los primeros 72 bytes (debe coincidir con el servidor).
var PASSWORD_MAX_BYTES = 72;
function contrasenaMuyLarga(p) {
  if (new TextEncoder().encode(String(p)).length <= PASSWORD_MAX_BYTES) return '';
  return 'La contraseña es demasiado larga: máximo ' + PASSWORD_MAX_BYTES + ' bytes (las letras con tilde, la ñ y los emojis cuentan como 2 o más)';
}

function apiHeaders(json){
  var h = {};
  if (json) h['Content-Type'] = 'application/json';
  if (authToken) h['Authorization'] = 'Bearer ' + authToken;
  return h;
}

// Traduce fallos técnicos a un mensaje que el usuario entienda.
// Si el servidor ya envió un texto claro en data.error, ese tiene prioridad.
function friendlyHttpError(status){
  if (status === 401) return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  if (status === 403) return 'No tienes permiso para realizar esta acción.';
  if (status === 404) return 'No se encontró el recurso solicitado.';
  if (status === 409) return 'El dato ya existe o esta en uso.';
  if (status === 429) return 'Demasiados intentos seguidos. Espera un momento e inténtalo de nuevo.';
  if (status >= 500) return 'El servidor tuvo un problema. Intentalo de nuevo en unos minutos.';
  return 'Error ' + status;
}

// 30/12/2026: cada petición es de la sesión que la hizo. Al cerrarla, y al entrar o salir de «Ver como», lo que siga en camino ya no le llega a
// nadie: no dibuja, no avisa ni se repite con la cuenta que entre después. Las lecturas se cortan, para dejarle libre la conexión a quien entra;
// lo que se estaba guardando no se corta (_apiGuardando: doLogout lo espera antes de recargar la página).
var _apiSesion = 0, _apiCorte = null, _apiGuardando = new Set();
function apiSesionNueva(){
  _apiSesion++;
  if (_apiCorte) _apiCorte.abort();
  _apiCorte = null;
}

async function apiRequest(method, path, body){
  var res, data, red, sesion = _apiSesion, lee = method === 'GET', nadie = function(){ return new Promise(function(){}); };
  if (lee && !_apiCorte && typeof AbortController === 'function') _apiCorte = new AbortController();
  var corte = lee && _apiCorte ? _apiCorte.signal : undefined, listo = function(){ _apiGuardando.delete(red); };
  // Fase 154: si el servidor ya tiene el tope de cargas simultaneas lleno,
  // la carga espera su turno y se reintenta sola (cargas-turno-logic.js).
  for (var intento = 0; ; intento++) {
    try {
      red = Promise.resolve(fetch(API_BASE + path, {
        method: method,
        headers: apiHeaders(!!body),
        body: body ? JSON.stringify(body) : undefined,
        signal: corte
      }));
      if (!lee) { _apiGuardando.add(red); red.then(listo, listo); }
      res = await red;
    } catch(e){
      if (sesion !== _apiSesion) return nadie();
      // fetch solo rechaza por fallo de red / CORS / servidor caído
      throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
    }
    data = null;
    try { data = await res.json(); } catch(e){}
    if (sesion !== _apiSesion) return nadie();
    var espera = (typeof cargasTurnoEspera === 'function') ? cargasTurnoEspera(res.status, data, intento, res.headers.get('Retry-After')) : null;
    if (espera === null) break;
    if (intento === 0 && typeof showToast === 'function') showToast(data.error);
    await new Promise(function(r){ setTimeout(r, espera); });
    if (sesion !== _apiSesion) return nadie();
  }
  if (!res.ok) {
    var msg = (data && data.error) ? data.error : friendlyHttpError(res.status);
    var err = new Error(msg);
    err.status = res.status;   // para que el llamador pueda distinguir 409, 403, etc.
    err.data = data;
    throw err;
  }
  return data;
}

// Fase 95 (tema D): "vX.Y.Z" discreto en el menu de usuario de cada
// pagina (.navbar-app-version). Unica fuente de verdad: package.json,
// expuesto por el servidor en GET /health (nunca se copia el numero a
// mano en el HTML, para que no se desactualice).
var _appVersion = null;
async function renderAppVersion(){
  if(_appVersion===null){
    try{
      var h = await apiRequest('GET','/health');
      _appVersion = (h && h.version) ? ('v'+h.version) : '';
    }catch(e){ _appVersion = ''; }
  }
  document.querySelectorAll('.navbar-app-version').forEach(function(el){ el.textContent = _appVersion; });
}
document.addEventListener('DOMContentLoaded', renderAppVersion);

// Fase 102 (seguridad): la guia de uso ya NO es un archivo estatico publico
// (antes cualquiera con la URL la veia sin iniciar sesion -- nombre del
// cliente y estructura de carga de cada base, ver server/routes/guia.js).
// Ahora se pide con el token de la sesion (igual que cualquier otro dato) y
// se abre en una pestaña nueva. La pestaña se abre ANTES del await (sincrono
// dentro del click) para que el bloqueador de ventanas emergentes no la
// frene -- si se abriera despues del await, la mayoria de navegadores la
// tratarian como un popup no solicitado por el usuario.
async function abrirGuiaUso(){
  var ventana = window.open('', '_blank');
  try{
    var res = await fetch(API_BASE + '/guia-uso', { headers: apiHeaders() });
    if(!res.ok) throw new Error(friendlyHttpError(res.status));
    var html = await res.text();
    if(ventana){
      ventana.document.open();
      ventana.document.write(html);
      ventana.document.close();
    }
  }catch(e){
    if(ventana) ventana.close();
    showToast('No se pudo abrir la guia de uso: ' + e.message);
  }
}
