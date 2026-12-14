// sesion-viva.js — Fase CAL1 (bug de Calidad, 01/12/2026): que un monitoreo no se pierda cuando vence la sesión.
//  1. Sesión viva: con el formulario de monitoreo abierto y con actividad, el token se renueva antes de vencer
//     (POST /auth/renovar), revisando cada minuto.
//  2. Borrador local: cada 5 s (y al escribir) el formulario se guarda en este navegador (localStorage; nada sale del
//     equipo). Al volver a abrir el formulario se recupera. Se borra al guardar o al pulsar «Limpiar».
//  3. Si igual vence: al guardar, una ventana encima pide la contraseña (misma cuenta), sin salir de la página, y se
//     reintenta el guardado con lo que ya estaba lleno.
// Lógica pura en sesion-viva-logic.js.

var _sv = { ultimaActividad: 0, ultimoBorrador: '', renovando: false, base: {}, tokenEnTope: null };

function _svFormularioAbierto() {
  var f = document.getElementById('cf2');
  return !!(f && f.offsetParent !== null && typeof _cc2 !== 'undefined' && _cc2.plantilla && document.getElementById('cc2-guardar'));
}
function _svUsuario() { return (typeof currentUser !== 'undefined' && currentUser) ? 'u' + currentUser.id : 'admin'; }
function _svClave() {
  if (typeof _cc2 === 'undefined' || !_cc2.plantilla) return null;
  return svClaveBorrador(_svUsuario(), typeof _ccampana !== 'undefined' ? _ccampana : '', _cc2.plantilla.id, _cc2.editId);
}

// ── 1. Sesión viva ──
['input', 'change', 'click', 'keydown'].forEach(function (ev) {
  document.addEventListener(ev, function (e) {
    if (e.target && e.target.closest && e.target.closest('#cf2')) { _sv.ultimaActividad = Date.now(); if (ev !== 'click') svBorradorGuardar(); }
  }, true);
});
async function svRenovarSiHaceFalta() {
  if (_sv.renovando || !authToken || !_svFormularioAbierto() || authToken === _sv.tokenEnTope) return; // S5: tope de la sesión
  if (!svDebeRenovar(svTokenExp(authToken), Date.now(), _sv.ultimaActividad)) return;
  _sv.renovando = true;
  try { var r = await apiRequest('POST', '/auth/renovar'); if (r && r.token) authToken = r.token; } catch (e) { /* si falla, el guardado pedirá iniciar sesión */ if (e && e.data && e.data.codigo === 'SESION_MAXIMA') _sv.tokenEnTope = authToken; } finally { _sv.renovando = false; }
}
setInterval(function () { svRenovarSiHaceFalta(); svBorradorGuardar(); }, 5000);

// ── 2. Borrador local ──
function _svLeerFormulario() {
  var campos = {};
  Array.prototype.forEach.call(document.querySelectorAll('#cf2 [id^="cc2-f-"]'), function (el) {
    if (el.id === 'cc2-f-motivo' || el.id === 'cc2-f-evaluador') return; // se calculan solos
    campos[el.id.slice(6)] = el.value;
  });
  return { answers: Object.assign({}, _cc2.answers), campos: campos };
}
// Lo que trae el formulario recién abierto (fecha de hoy, canal, o lo guardado al editar): no cuenta como borrador.
function svBorradorBase() { _sv.base = _svFormularioAbierto() || document.getElementById('cc2-guardar') ? _svLeerFormulario().campos : {}; }
function _svSoloCambios(d) { var c = {}; Object.keys(d.campos).forEach(function (k) { if (String(d.campos[k]) !== String(_sv.base[k] == null ? '' : _sv.base[k])) c[k] = d.campos[k]; }); return { answers: d.answers, campos: c }; }
function svBorradorGuardar() {
  if (!_svFormularioAbierto()) return;
  var k = _svClave(); if (!k) return;
  var d = _svSoloCambios(_svLeerFormulario());
  if (_cc2.editId) { d.answers = Object.assign({}, _cc2.answers); }
  var txt = JSON.stringify(d);
  if (txt === _sv.ultimoBorrador) return;
  _sv.ultimoBorrador = txt;
  d.guardadoEn = Date.now();
  if (!svBorradorUtil(d, d.guardadoEn)) { try { localStorage.removeItem(k); } catch (e) {} return; }
  try { localStorage.setItem(k, JSON.stringify(d)); } catch (e) { /* sin espacio o bloqueado: no pasa nada */ }
}
function svBorradorBorrar() {
  var k = _svClave(); _sv.ultimoBorrador = '';
  if (k) try { localStorage.removeItem(k); } catch (e) {}
}
// Recupera el borrador de este formulario (si hay uno útil). Devuelve true si recuperó.
function svBorradorRecuperar() {
  var k = _svClave(); if (!k) return false;
  var b = null;
  try { b = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { b = null; }
  if (!svBorradorUtil(b, Date.now())) return false;
  _cc2.answers = {};
  Object.keys(b.answers || {}).forEach(function (n) { if (b.answers[n]) _cc2.answers[n] = b.answers[n]; });
  Object.keys(b.campos || {}).forEach(function (c) { var el = document.getElementById('cc2-f-' + c); if (el && b.campos[c] != null) el.value = b.campos[c]; });
  if (typeof _cc2AsesorElegido === 'function' && b.campos && b.campos.asesor) { try { _cc2AsesorElegido(true); } catch (e) {} }
  if (typeof cc2ActualizarContadores === 'function') cc2ActualizarContadores();
  if (typeof cc2Pintar === 'function') cc2Pintar();
  _sv.ultimoBorrador = JSON.stringify(_svSoloCambios(_svLeerFormulario()));
  var h = new Date(b.guardadoEn);
  if (typeof showToast === 'function') showToast('Se recuperó el monitoreo sin guardar (' + String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0') + '). «Limpiar» lo descarta.');
  return true;
}

// ── 3. Iniciar sesión otra vez sin salir de la página ──
function svReautenticar() {
  return new Promise(function (resolver) {
    var viejo = document.getElementById('sv-ov'); if (viejo) viejo.remove();
    var usuario = (typeof _loginDatos !== 'undefined' && _loginDatos && _loginDatos.user && _loginDatos.user.user) || (typeof currentUser !== 'undefined' && currentUser ? currentUser.user : '');
    var ov = document.createElement('div');
    ov.className = 'cc2-ov'; ov.id = 'sv-ov';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'sv-t');
    ov.innerHTML = '<form class="cc2-dlg" id="sv-form" autocomplete="on">' +
      '<h3 id="sv-t">Tu sesión venció</h3>' +
      '<p>Inicia sesión otra vez para guardar. Lo que llenaste sigue aquí y se guarda apenas entres.</p>' +
      '<div class="cc2-f sv-campo"><label for="sv-user">Usuario</label><input id="sv-user" name="username" autocomplete="username" readonly></div>' +
      '<div class="cc2-f sv-campo"><label for="sv-pass">Contraseña</label><input id="sv-pass" name="password" type="password" autocomplete="current-password" required></div>' +
      '<p class="sv-err" id="sv-err" role="alert" hidden></p>' +
      '<div class="modal-btns"><button type="button" class="btn-cancel" id="sv-cancelar">Cancelar</button><button type="submit" class="btn-primary" id="sv-entrar">Iniciar sesión y guardar</button></div>' +
      '</form>';
    document.body.appendChild(ov);
    document.getElementById('sv-user').value = usuario;
    var pass = document.getElementById('sv-pass'); pass.focus();
    var cerrar = function (ok) { ov.remove(); resolver(ok); };
    document.getElementById('sv-cancelar').onclick = function () { cerrar(false); };
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrar(false); });
    document.getElementById('sv-form').onsubmit = async function (e) {
      e.preventDefault();
      var err = document.getElementById('sv-err'); err.hidden = true;
      var btn = document.getElementById('sv-entrar'); btn.disabled = true;
      try {
        var data = await apiRequest('POST', '/auth/login', { user: usuario, password: pass.value });
        var mismo = (typeof currentUser !== 'undefined' && currentUser) ? (data.user && data.user.id === currentUser.id) : !!(data.user && data.user.isMasterAdmin);
        if (!mismo || (data.user && data.user.debeCambiarPassword)) throw new Error('Entra con la misma cuenta con la que estabas calificando.');
        authToken = data.token;
        if (typeof _loginDatos !== 'undefined') _loginDatos = data;
        cerrar(true);
      } catch (x) {
        err.textContent = x.message || 'No se pudo iniciar sesión'; err.hidden = false; btn.disabled = false; pass.select();
      }
    };
  });
}
