// talento-humano-api.js — Fase GH2 (escrito a mano, NO lo genera el script): guardado de «Talento
// humano» en el servidor. La app de Edwin (talento-humano-app.js, generada) usa GH_STORE donde antes
// usaba localStorage. Este archivo:
//   - lee todo de GET /api/gh/estado antes de cargar la app (la app lee sincrónico al arrancar);
//   - guarda cada sección con PUT /api/gh/estado/:clave y su `version`. Si otra persona guardó antes
//     (409), esa sección deja de guardar y avisa que hay que volver a abrir: nunca pisa lo del otro;
//   - si falla la red, avisa y lo vuelve a intentar con el siguiente cambio o al cerrar (sin bucle);
//   - las marcas internas de la app (_init*, _impdemo, _lastcopy) siguen en el navegador;
//   - GH3: ghArchivos reemplaza el IndexedDB de los soportes (a S3 privado si está encendido).
//   - P3 (07/12/2026): lo que cada persona tiene en el Inventario de sistemas (que su código buscaba en el navegador)
//     llega de GET /api/gh/inventario, solo para leerlo. Se vuelve a leer antes de registrar un retiro.
// Las peticiones van por apiRequest de SinCo (window.parent, mismo origen): misma sesión y token.
'use strict';

var GH_CLAVES = ['inconexion_gh_empleados_v1', 'inconexion_gh_empleados_v1_vac', 'inconexion_gh_empleados_v1_nov',
  'inconexion_gh_empleados_v1_aus', 'inconexion_gh_empleados_v1_auscfg', 'inconexion_gh_empleados_v1_cfg'];

// La llave del Inventario, que su código solo lee (equiposSistemas).
var GH_INVENTARIO = 'inventario_activos_inconexion_v1';

var GH_TEXTOS = {
  conflicto: 'Otra persona guardó cambios en Talento humano mientras lo tenías abierto. Tus últimos cambios NO se guardaron: cierra y vuelve a abrir Talento humano para ver lo último.',
  error: 'No se pudo guardar en la plataforma. Se intentará de nuevo con tu próximo cambio o al cerrar. ',
  guardado: '',
  inventario: 'No se pudo consultar qué equipos tiene en Sistemas. Revisa tu conexión e inténtalo de nuevo.',
};

// opts: api(method, path, body) -> Promise (error con .status); local: almacén para lo que no es dato
// (localStorage); alAviso(tipo, texto); esperaMs: pausa antes de guardar (junta cambios seguidos).
function ghCrearAlmacen(opts) {
  var esperaMs = opts.esperaMs === undefined ? 600 : opts.esperaMs;
  var inventario = null;
  var datos = {}, versiones = {}, pendientes = {}, enVuelo = {}, bloqueadas = {}, fallo = {}, timers = {};
  var esDato = function (k) { return GH_CLAVES.indexOf(k) !== -1; };
  var tiene = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var aviso = function (tipo, texto) { if (typeof opts.alAviso === 'function') opts.alAviso(tipo, texto); };

  function cargar(claves) {
    Object.keys(claves || {}).forEach(function (k) {
      if (!esDato(k)) return;
      datos[k] = String(claves[k].valor);
      versiones[k] = Number(claves[k].version) || 0;
    });
  }
  function getItem(k) {
    k = String(k);
    if (k === GH_INVENTARIO) return inventario;
    if (!esDato(k)) { try { return opts.local ? opts.local.getItem(k) : null; } catch (e) { return null; } }
    return tiene(datos, k) ? datos[k] : null;
  }
  function setItem(k, v) {
    k = String(k); v = String(v);
    if (k === GH_INVENTARIO) return; // Gestión humana no escribe en el Inventario
    if (!esDato(k)) { try { if (opts.local) opts.local.setItem(k, v); } catch (e) { /* nada */ } return; }
    if (bloqueadas[k]) { aviso('conflicto', GH_TEXTOS.conflicto); return; }
    if (datos[k] === v && !tiene(pendientes, k)) return; // sin cambios: no gasta una versión
    datos[k] = v;
    pendientes[k] = v;
    programar(k);
  }
  function removeItem(k) {
    k = String(k);
    if (k === GH_INVENTARIO) return;
    if (!esDato(k)) { try { if (opts.local) opts.local.removeItem(k); } catch (e) { /* nada */ } }
  }
  function programar(k) {
    if (timers[k]) clearTimeout(timers[k]);
    timers[k] = setTimeout(function () { timers[k] = null; enviar(k); }, esperaMs);
  }
  function enviar(k) {
    if (enVuelo[k]) return enVuelo[k];
    if (bloqueadas[k] || !tiene(pendientes, k)) return Promise.resolve();
    var v = pendientes[k];
    delete pendientes[k];
    fallo[k] = false;
    enVuelo[k] = Promise.resolve()
      .then(function () { return opts.api('PUT', '/gh/estado/' + encodeURIComponent(k), { valor: v, version: versiones[k] || 0 }); })
      .then(function (r) {
        versiones[k] = r.version;
        if (!Object.keys(fallo).some(function (x) { return fallo[x]; }) && !Object.keys(bloqueadas).length) aviso('guardado', GH_TEXTOS.guardado);
      }, function (e) {
        if (e && e.status === 409) { bloqueadas[k] = true; aviso('conflicto', GH_TEXTOS.conflicto); return; }
        if (!tiene(pendientes, k)) pendientes[k] = v; // se reintenta con el próximo cambio o al cerrar
        fallo[k] = true;
        aviso('error', GH_TEXTOS.error + ((e && e.message) || ''));
      })
      .then(function () {
        enVuelo[k] = null;
        // Llegó otro cambio mientras guardaba (y este salió bien): se manda ese también.
        if (!fallo[k] && !bloqueadas[k] && tiene(pendientes, k) && !timers[k]) programar(k);
      });
    return enVuelo[k];
  }
  // Manda YA todo lo pendiente (al cerrar la ventana o salir). La petición sale antes de devolver.
  function vaciar() {
    var claves = Object.keys(timers).filter(function (k) { return timers[k]; });
    claves.forEach(function (k) { clearTimeout(timers[k]); timers[k] = null; });
    var todas = Object.keys(pendientes).concat(Object.keys(enVuelo).filter(function (k) { return enVuelo[k]; }));
    return Promise.all(todas.filter(function (k, i) { return todas.indexOf(k) === i; }).map(function (k) {
      return Promise.resolve(enVuelo[k]).then(function () { return enviar(k); });
    }));
  }
  function hayPendientes() {
    return Object.keys(pendientes).length > 0 || Object.keys(enVuelo).some(function (k) { return enVuelo[k]; });
  }
  // ¿Lo último de esa sección ya está en el servidor? (17/12/2026: la importación de empleados lo mira antes de decir «lista»)
  function guardado(k) { return !bloqueadas[k] && !tiene(pendientes, k) && !enVuelo[k]; }
  return { cargar: cargar, guardado: guardado, getItem: getItem, setItem: setItem, removeItem: removeItem, vaciar: vaciar, hayPendientes: hayPendientes,
    ponerInventario: function (d) { inventario = d ? JSON.stringify(d) : null; },
    _version: function (k) { return versiones[k] || 0; }, _bloqueada: function (k) { return !!bloqueadas[k]; } };
}

// P3: antes de abrir «Registrar retiro» se lee el Inventario otra vez. Si no se puede, no se abre: su aviso diría
// «sin elementos pendientes en Sistemas» sin saberlo, que es el error que tenía. abrir = su función `retirar`.
function ghRetirarConInventario(abrir, leer, avisar) {
  var leyendo = false;
  return function () {
    var yo = this, args = arguments;
    if (leyendo) return Promise.resolve();
    leyendo = true;
    return Promise.resolve().then(leer).then(function () { leyendo = false; abrir.apply(yo, args); }, function () { leyendo = false; avisar(GH_TEXTOS.inventario); });
  };
}

// ── Fase GH3: soportes adjuntos ──
// Reemplaza el IDB de la app (IndexedDB del navegador) con la misma forma: put({id,empId,name,type,
// size,blob}), get(id) → {id,empId,name,type,size,blob} | undefined, del(id).
// opts: api; local (el IDB original, IDB_LOCAL); activo (S3 encendido en el servidor);
// aBase64(blob) → Promise<string>; deBase64(b64, tipo) → Blob.
// Encendido: sube y trae del servidor (S3 privado). Si el servidor no lo tiene (404), busca en este
// navegador (soportes guardados antes de encender S3). Apagado: todo sigue en el navegador.
function ghCrearArchivos(opts) {
  var local = opts.local;
  function put(o) {
    if (!opts.activo) return local.put(o);
    return Promise.resolve(opts.aBase64(o.blob)).then(function (b64) {
      return opts.api('POST', '/gh/archivos', { id: String(o.id), empId: o.empId ? String(o.empId) : '', nombre: o.name, base64: b64 });
    });
  }
  function get(id) {
    if (!opts.activo) return local.get(id);
    return opts.api('GET', '/gh/archivos/' + encodeURIComponent(id)).then(function (r) {
      return { id: r.id, empId: r.empId, name: r.name, type: r.type, size: r.size, blob: opts.deBase64(r.base64, r.type) };
    }, function (e) {
      if (e && e.status === 404) return local.get(id);
      throw e;
    });
  }
  function del(id) {
    var enLocal = Promise.resolve().then(function () { return local.del(id); }).catch(function () { /* nada */ });
    if (!opts.activo) return enLocal;
    return opts.api('DELETE', '/gh/archivos/' + encodeURIComponent(id)).then(function () { return enLocal; });
  }
  return { put: put, get: get, del: del };
}
function _ghABase64(blob) {
  return new Promise(function (ok, ko) {
    var r = new FileReader();
    r.onload = function () { var s = String(r.result || ''); ok(s.slice(s.indexOf(',') + 1)); };
    r.onerror = function () { ko(r.error); };
    r.readAsDataURL(blob);
  });
}
function _ghDeBase64(b64, tipo) {
  var bin = atob(b64), u = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: tipo || 'application/octet-stream' });
}
// Pedido de Edwin (24/11): el encabezado ya no dice «Se guarda en la plataforma…». Solo queda el aviso
// cuando los soportes adjuntos NO se guardan en la plataforma (activos = sin texto, la barra se oculta).
var GH_AVISO_BARRA = {
  activos: '',
  apagados: 'Se guarda en la plataforma. Los soportes adjuntos, por ahora, quedan solo en este navegador.',
};

// ── En el navegador: leer del servidor y después cargar la app de Edwin ──
function _ghAviso(tipo, texto) {
  var el = document.getElementById('gh-aviso');
  if (!el) {
    el = document.createElement('div');
    el.id = 'gh-aviso';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;max-width:min(620px,calc(100vw - 32px));' +
      'background:var(--card-2);border:1px solid var(--red);color:var(--ink);padding:12px 16px;border-radius:12px;font-size:14px;line-height:1.45;box-shadow:var(--shadow)';
    document.body.appendChild(el);
  }
  el.textContent = texto || '';
  el.hidden = !texto;
}
function _ghMensajeInicio(texto) {
  var main = document.getElementById('main');
  if (main) main.innerHTML = '<div class="card" style="margin:24px;padding:24px" role="alert"></div>';
  var c = main && main.firstChild;
  if (c) c.textContent = texto;
}
function ghArrancar() {
  var padre = null;
  try { padre = window.parent !== window && typeof window.parent.apiRequest === 'function' ? window.parent : null; } catch (e) { padre = null; }
  if (!padre) { _ghMensajeInicio('Abre Talento humano desde SinCo (menú principal).'); return; }
  var api = function (m, p, b) { return padre.apiRequest(m, p, b); };
  var leerInventario = function () { return api('GET', '/gh/inventario').then(function (r) { return r.inventario; }); };
  Promise.all([api('GET', '/gh/estado'), leerInventario().catch(function () { return null; })]).then(function (rs) {
    var r = rs[0];
    var almacen = ghCrearAlmacen({ api: api, local: window.localStorage, alAviso: _ghAviso });
    almacen.cargar(r && r.claves);
    almacen.ponerInventario(rs[1]);
    window.GH_STORE = almacen;
    var activos = !!(r && r.soportesActivos);
    window.ghArchivos = function (idbLocal) {
      return ghCrearArchivos({ api: api, local: idbLocal, activo: activos, aBase64: _ghABase64, deBase64: _ghDeBase64 });
    };
    // 09/12 (Edwin): sin la barra de SinCo arriba; el aviso de los soportes va al pie del menú de la app.
    try {
      var texto = activos ? GH_AVISO_BARRA.activos : GH_AVISO_BARRA.apagados;
      var pie = document.querySelector('aside .foot');
      if (pie && texto) { var p = document.createElement('p'); p.className = 'foot-aviso'; p.textContent = texto; pie.appendChild(p); }
    } catch (e) { /* nada */ }
    var s = document.createElement('script');
    s.src = 'talento-humano-app.js' + (location.search || '');
    s.onload = function () {
      window.retirar = ghRetirarConInventario(window.retirar, function () { return leerInventario().then(almacen.ponerInventario); }, window.toast);
    };
    document.body.appendChild(s);
  }, function (e) {
    _ghMensajeInicio(e && e.status === 403 ? 'No tienes acceso a Talento humano.' : 'No se pudo abrir Talento humano: ' + ((e && e.message) || 'error de conexión') + '. Cierra y vuelve a intentarlo.');
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GH_CLAVES: GH_CLAVES, GH_INVENTARIO: GH_INVENTARIO, ghRetirarConInventario: ghRetirarConInventario, GH_TEXTOS: GH_TEXTOS, GH_AVISO_BARRA: GH_AVISO_BARRA, ghCrearAlmacen: ghCrearAlmacen, ghCrearArchivos: ghCrearArchivos };
} else if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  ghArrancar();
}
