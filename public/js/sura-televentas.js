// sura-televentas.js — Fase 215: abre el tablero "Televentas" de SURA dentro
// de la plataforma (login, encabezado, tema claro/oscuro). La logica del
// tablero (calculos y graficas del HTML de Edwin) vive en
// sura-televentas-app.js, dentro de un Shadow DOM para que sus ids y estilos
// no choquen con los de la plataforma. Aqui solo:
//   - el overlay y el encabezado de la plataforma;
//   - el objeto API que reemplaza a IndexedDB (rutas /api/sura-televentas);
//   - las pestanas que ve cada rol (las decide el servidor: el cliente no ve
//     "Cargar informacion" ni botones para cambiar datos; Fase 218);
//   - el tema: copia data-theme del documento al Shadow DOM.
// Fase 218: la misma app se monta una segunda vez en el Centro de cargas
// («Cargar Datos»), solo con «Cargar información» (stvMontarCarga).

var _stv = { cliente: null, host: null, root: null, app: null, abierto: false, observador: null, listo: false };
var _stvCarga = { cliente: null, host: null, root: null, app: null, abierto: false, listo: false };

// Cliente con este tablero (registro de clientes: parametros.especificos).
function stvEsTeleventas(cliente) {
  var reg = (typeof REGISTRO_CLIENTES !== 'undefined' && REGISTRO_CLIENTES) || [];
  return reg.some(function (c) {
    var esp = (c.parametros && c.parametros.especificos) || [];
    return c.nombre === cliente && esp.indexOf('sura_televentas') !== -1;
  });
}

// ArrayBuffer -> base64 sin armar un string gigante a mano.
function _stvBase64(buf) {
  return new Promise(function (res, rej) {
    var fr = new FileReader();
    fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); };
    fr.onerror = function () { rej(fr.error || new Error('No se pudo leer el archivo')); };
    fr.readAsDataURL(new Blob([buf]));
  });
}

// 30/12/2026 (internet lento): hace algo contra el servidor y, si se cae la conexión, deja un aviso con «Reintentar» y espera: ni el archivo
// elegido ni lo escrito se pierden. Si el servidor responde que no (400, 403…), falla como siempre.
async function _stvInsistir(root, clave, haciendo, fallo, hacer) {
  for (;;) {
    var reloj = setTimeout(function () { _stvAviso(root, clave, haciendo); }, 400); // si es rápido, ni se alcanza a ver
    try { return await hacer(); } catch (e) {
      if (e.status && e.status < 500 && e.status !== 408 && e.status !== 429) throw e;
      clearTimeout(reloj);
      await new Promise(function (otraVez) { _stvAviso(root, clave, fallo + ' ' + e.message, otraVez); });
    } finally { clearTimeout(reloj); _stvAviso(root, clave, null); }
  }
}

function _stvApi(cliente, root) {
  var base = '/sura-televentas/' + encodeURIComponent(cliente);
  // Al cerrar sesión (stvAlSalir) esto se acaba: lo que siga andando ya no pide ni guarda nada con la cuenta que entre después.
  var fin = new AbortController();
  function pedir(metodo, camino, cuerpo) {
    return fin.signal.aborted ? Promise.reject(new Error('Se cerró la sesión.')) : apiRequest(metodo, camino, cuerpo);
  }
  var cargadas = {}; // tipo/mes -> cuándo se cargó la base que ya se conoce
  var cola = {}, cambios = 0; // configuración: lo último que se cambió de cada clave
  var esperaExcel = null;
  function ruta(tipo, mes) { return base + '/bases/' + tipo + '/' + mes; }
  // Mientras se lee o se sube un Excel no se puede elegir otro: una base, una sola carga.
  function quieto(si) { root.querySelectorAll('#months,#emonths,#imonths').forEach(function (x) { x.inert = si; }); }
  // El lector de Excel (SheetJS). Quien lo pida mientras se está esperando, espera lo mismo.
  function excel() {
    esperaExcel = esperaExcel || _stvInsistir(root, 'excel', 'Cargando el lector de Excel…', 'No se pudo cargar el lector de Excel.', async function () {
      try { if (typeof asegurarXLSX === 'function') await asegurarXLSX(); } catch (e) { throw new Error('Revisa tu conexión e inténtalo de nuevo.'); }
    }).finally(function () { esperaExcel = null; });
    return esperaExcel;
  }
  return {
    fin: fin.signal, // también suelta las dos escuchas del teclado que la app deja en el documento
    cerrar: function () { fin.abort(); },
    // Lo que se cambió mientras llegaba la respuesta, o que sigue sin guardarse, manda sobre lo que trae.
    resumen: async function () {
      var desde = cambios, r = await pedir('GET', base + '/resumen');
      (r.bases || []).forEach(function (b) { cargadas[b.tipo + '/' + b.mes] = b.cargadoEn; });
      Object.keys(cola).forEach(function (k) { if (cola[k].abiertos || cola[k].n > desde) (r.config = r.config || {})[k] = cola[k].valor; });
      return r;
    },
    livianas: function () { return pedir('GET', base + '/ventas-livianas'); },
    base: function (tipo, mes) { return pedir('GET', ruta(tipo, mes)); },
    // El lector (SheetJS) tiene que estar antes de leer: con internet lento salía «XLSX is not defined».
    excel: excel,
    leer: async function (f) {
      quieto(true);
      try { await excel(); return await f.arrayBuffer(); } finally { quieto(false); }
    },
    guardar: async function (tipo, mes, nombre, buf, datos) {
      var id = tipo + '/' + mes, archivo = null, vez = 0;
      var msg = root.querySelector({ ventas: '#msg', inicial: '#imsg', estrategias: '#emsg' }[tipo]);
      try {
        return await _stvInsistir(root, 'subir-' + tipo, 'Guardando ' + nombre + '… Con internet lento puede tardar unos minutos.', 'No se guardó ' + nombre + '.', async function () {
          quieto(true);
          msg.textContent = 'Guardando ' + nombre + ' en la plataforma…';
          try {
            // La respuesta pudo perderse con la base ya guardada: se mira antes de volver a mandarla.
            var ya = vez++ ? (await pedir('GET', base + '/resumen')).bases.find(function (b) { return b.tipo === tipo && b.mes === mes; }) : null;
            if (!ya || ya.archivoNombre !== nombre || ya.cargadoEn === cargadas[id]) {
              archivo = archivo || await _stvBase64(buf);
              ya = await pedir('POST', ruta(tipo, mes), { archivoNombre: nombre, datos: datos, archivo: archivo });
            }
            cargadas[id] = ya.cargadoEn;
            return ya;
          } catch (e) { msg.textContent = 'No se guardó ' + nombre + '. El archivo sigue elegido: usa «Reintentar».'; throw e; } finally { quieto(false); }
        });
      } catch (e) { e.guardando = true; throw e; }
    },
    // Pide confirmacion antes (el HTML ya lo hace); devuelve true si se borro.
    eliminar: async function (tipo, mes, msgEl) {
      try { await pedir('DELETE', ruta(tipo, mes)); return true; } catch (e) {
        if (msgEl) msgEl.textContent = 'No se pudo eliminar: ' + e.message;
        return false;
      }
    },
    // Excel original para "Descargar" (solo administrador): { name, buf }, o null si no está guardado. Si se cae la conexión, «Reintentar»
    // (30/12/2026: antes decía que no estaba guardado).
    archivo: function (tipo, mes) {
      return _stvInsistir(root, 'bajar-' + tipo + mes, 'Descargando el Excel original…', 'No se descargó el Excel original.', async function () {
        var r;
        try {
          r = await fetch(API_BASE + ruta(tipo, mes) + '/archivo', { headers: apiHeaders(false), signal: fin.signal });
          if (r.ok) {
            var cd = r.headers.get('Content-Disposition') || '';
            var m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
            return { name: m ? decodeURIComponent(m[1]) : (tipo + '_' + mes + '.xlsx'), buf: await r.arrayBuffer() };
          }
        } catch (e) { r = null; }
        if (r && r.status < 500) return null;
        throw new Error('Revisa tu conexión e inténtalo de nuevo.');
      });
    },
    // De a un guardado por clave y siempre con lo último escrito: dos seguidos podían llegar cruzados y perder uno.
    config: function (clave, valor) {
      var q = cola[clave] = cola[clave] || { turno: Promise.resolve(), abiertos: 0, guardado: 0 };
      var mio = q.n = ++cambios;
      q.valor = valor;
      q.abiertos++;
      q.turno = q.turno.catch(function () {}).then(function () {
        if (q.guardado >= mio) return null; // ya se fue con uno más nuevo
        return _stvInsistir(root, 'config-' + clave, 'Guardando…', 'No se ha guardado lo último que cambiaste.', async function () {
          var va = q.n;
          await pedir('PUT', base + '/config/' + clave, { valor: q.valor });
          q.guardado = va;
        });
      }).catch(function (e) {
        if (typeof showToast === 'function' && !fin.signal.aborted) showToast('No se pudo guardar: ' + e.message);
        throw e;
      }).finally(function () { q.abiertos--; });
      return q.turno;
    }
  };
}

// Fase 273 (punto 5 de Edwin, 06/11): mientras llega el primer resumen, el
// marcado del HTML de Edwin trae «Cargar información» (p1) como pestaña
// activa, y se veia ~2 s antes del tablero. Ahora, hasta aplicar los permisos,
// la .wrap lleva .stv-cargando: todo oculto salvo un indicador de carga. Va en
// un <style> en linea (no en el .css, que llega por <link> y puede tardar mas
// que el propio marcado).
var STV_CSS_CARGANDO =
  '.stv-cargando-ind{display:none}' +
  '.wrap.stv-cargando>*:not(.stv-cargando-ind){display:none!important}' +
  '.wrap.stv-cargando>.stv-cargando-ind{display:flex;align-items:center;justify-content:center;gap:10px;min-height:220px;padding:40px 16px;' +
    'color:var(--c-text-muted,#5b6b73);font-family:inherit;font-size:0.95rem;text-align:center}' +
  '.stv-cargando-ind .stv-spin{width:20px;height:20px;flex:none;border:2.5px solid var(--c-border,#d6dee2);border-top-color:var(--c-primary-mid,#0f6f8a);border-radius:50%;animation:stv-giro .8s linear infinite}' +
  '.stv-cargando-ind.stv-error .stv-spin{display:none}' +
  '@keyframes stv-giro{to{transform:rotate(360deg)}}' +
  '@media (prefers-reduced-motion:reduce){.stv-cargando-ind .stv-spin{animation:none}}' +
  ':host-context([data-motion="off"]) .stv-cargando-ind .stv-spin{animation:none}' +
  // 30/12/2026 (internet lento): mientras faltan bases (.stv-parcial), Detalle ventas, Estrategias y Bases dicen que están cargando: nunca
  // vacías ni en cero. Los avisos (.stv-avisos) van abajo, siempre a la vista, y no mueven el tablero.
  '.wrap.stv-parcial>:is(#p3,#p7,#p10)>*{display:none!important}' +
  '.wrap.stv-parcial>:is(#p3,#p7,#p10)::before{content:"Cargando esta pestaña…";display:block;padding:72px 16px;text-align:center;color:var(--c-text-muted,#5b6b73)}' +
  '.wrap.stv-parcial.stv-fallo>:is(#p3,#p7,#p10)::before{content:"Esta pestaña no alcanzó a cargar. Usa «Reintentar»."}' +
  ':is(#months,#emonths,#imonths,#dicbox,#tipbox)[inert]{opacity:.55}' +
  '.stv-avisos{position:sticky;bottom:12px;z-index:60;display:grid;gap:8px;justify-items:center;padding:0 12px;pointer-events:none}' +
  '.stv-aviso{pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 12px;max-width:min(720px,100%);box-sizing:border-box;padding:10px 16px;' +
    'border:1px solid var(--c-border,#d6dee2);border-radius:var(--r-md,12px);background:var(--c-surface,#fff);color:var(--c-text,#16232a);box-shadow:0 6px 24px rgba(0,0,0,.18);font-size:0.9rem;text-align:center;overflow-wrap:anywhere}' +
  '.stv-aviso .stv-spin{width:16px;height:16px;flex:none;border:2.5px solid var(--c-border,#d6dee2);border-top-color:var(--c-primary-mid,#0f6f8a);border-radius:50%;animation:stv-giro .8s linear infinite}' +
  '.stv-aviso.stv-error{background:var(--c-danger-bg,#fdecea);color:var(--c-danger-text,#8f1d14);border-color:transparent}' +
  '.stv-aviso.stv-error .stv-spin{display:none}' +
  '.stv-reintentar{min-height:44px;padding:0 16px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}' +
  '.stv-cargando-ind.stv-error{flex-wrap:wrap}' +
  '@media (prefers-reduced-motion:reduce){.stv-aviso .stv-spin{animation:none}}' +
  ':host-context([data-motion="off"]) .stv-aviso .stv-spin{animation:none}';

// 16/12/2026: el aviso de versión nueva va abajo (version-nueva.css). Su alto entra al Shadow DOM por la variable
// --version-nueva-alto (se hereda; sin aviso vale 0): la ventana y el menú lateral del tablero terminan encima de él.
// Va aquí y no en sura-televentas-app.css, que lo genera scripts/sura/generar-televentas.js; después de esa hoja, para
// ganarle con el mismo selector.
var STV_CSS_AVISO_VERSION = '.mdl{bottom:var(--version-nueva-alto,0px)}' +
  '@media(min-width:901px){.tabs{max-height:calc(100dvh - var(--stv-header-h,96px) - var(--version-nueva-alto,0px))}}';

// Hoja del Shadow DOM con la version del build (como los ?v= de index.html).
function _stvHojaCss() {
  var v = (typeof window !== 'undefined' && window.__BUILD_ID__) ? '?v=' + encodeURIComponent(window.__BUILD_ID__) : '';
  // Fase 345: la paleta de la plataforma se aplica DESPUES de la hoja del tablero (sin tocarla).
  var paleta = typeof stvPaletaCss === 'function' ? '<style data-paleta="plataforma">' + stvPaletaCss() + '</style>' : '';
  return '<style>' + STV_CSS_CARGANDO + '</style><link rel="stylesheet" href="css/sura-televentas-app.css' + v + '">' + paleta +
    '<style>' + STV_CSS_AVISO_VERSION + '</style>';
}

function _stvBotonReintentar(alPulsar) {
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'stv-reintentar';
  b.textContent = 'Reintentar';
  b.addEventListener('click', function () { alPulsar(); });
  return b;
}

// 30/12/2026 (internet lento): aviso fijo abajo del tablero, uno por `clave`: qué se está haciendo o, con `reintentar`, qué falló y el botón.
// Sin texto, se quita. `cuenta` («5 de 16») no la lee en voz alta el lector de pantalla cada vez que cambia.
function _stvAviso(root, clave, texto, reintentar, cuenta) {
  var caja = root.querySelector('.stv-avisos');
  var a = caja && caja.querySelector('[data-aviso="' + clave + '"]');
  if (!texto) { if (a) a.remove(); return; }
  if (!caja) {
    caja = document.createElement('div');
    caja.className = 'stv-avisos';
    root.appendChild(caja);
  }
  if (!a) {
    a = document.createElement('div');
    a.className = 'stv-aviso';
    a.setAttribute('data-aviso', clave);
    a.innerHTML = '<span class="stv-spin" aria-hidden="true"></span><span></span><span aria-hidden="true"></span>';
    caja.appendChild(a);
  }
  a.classList.toggle('stv-error', !!reintentar);
  a.setAttribute('role', reintentar ? 'alert' : 'status');
  if (a.children[1].textContent !== texto) a.children[1].textContent = texto;
  a.children[2].textContent = cuenta || '';
  a.children[2].hidden = !cuenta;
  if (a.children[3]) a.children[3].remove();
  if (reintentar) a.appendChild(_stvBotonReintentar(reintentar));
}

// Fase 273: estado de carga del tablero. estado: 'cargando' (indicador),
// 'error' (mensaje y «Reintentar», sin pestañas: nunca «Cargar información») o null (tablero).
// 30/12/2026: cuándo llega (o falla) la hoja de estilos del tablero. Es parte de la carga: con los datos y sin ella, salía sin diseño.
// (`l.sheet` no sirve para saberlo: si falla, el navegador deja una vacía.)
function _stvHoja(root) {
  var l = root.querySelector('link');
  if (!l) return Promise.resolve();
  if (!l.stvLlega) {
    l.stvLlega = new Promise(function (si, no) {
      l.addEventListener('load', si);
      l.addEventListener('error', function () { no(new Error('No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.')); });
    });
    l.stvLlega.catch(function () {}); // se mira al esperarla
  }
  return l.stvLlega;
}

function _stvEstadoCarga(root, estado, texto, reintentar) {
  var wrap = root && root.querySelector('.wrap');
  if (!wrap) return;
  var ind = wrap.querySelector('.stv-cargando-ind');
  if (!ind) {
    ind = document.createElement('div');
    ind.className = 'stv-cargando-ind';
    ind.setAttribute('role', 'status');
    ind.setAttribute('aria-live', 'polite');
    wrap.insertBefore(ind, wrap.firstChild);
  }
  wrap.classList.toggle('stv-cargando', !!estado);
  ind.classList.toggle('stv-error', estado === 'error');
  ind.innerHTML = estado ? '<span class="stv-spin" aria-hidden="true"></span><span></span>' : '';
  if (estado) ind.lastChild.textContent = texto || 'Cargando el tablero…';
  if (reintentar) ind.appendChild(_stvBotonReintentar(reintentar));
}

function _stvSincronizarTema() {
  var tema = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  [_stv.host, _stvCarga.host].forEach(function (h) { if (h) h.setAttribute('data-theme', tema); });
}

// Shadow DOM con la hoja y el marcado del tablero, y el tema al dia (un solo
// observador para los dos lugares donde se monta).
function _stvPrepararHost(host) {
  var root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  Acciones.escuchar(root); // S8: change y submit no salen de la sombra
  root.innerHTML = _stvHojaCss() + STV_MARKUP;
  if (!_stv.observador) {
    _stv.observador = new MutationObserver(_stvSincronizarTema);
    _stv.observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  return root;
}

function _stvCrearHost() {
  var host = document.getElementById('stv-host');
  var root = _stvPrepararHost(host);
  _stv.host = host;
  _stv.root = root;
  _stvSincronizarTema();
  var modal = document.getElementById('stv-modal');
  var head = modal.querySelector('.aurora-header');
  var fijar = function () { if (_stv.host) _stv.host.style.setProperty('--stv-header-h', head.offsetHeight + 'px'); };
  fijar();
  if (typeof ResizeObserver === 'function' && !_stv.medidor) (_stv.medidor = new ResizeObserver(fijar)).observe(head); // uno solo: tras stvAlSalir el host es otro
}

// Pestanas y botones segun lo que devuelve el servidor (PERM.pestanas,
// PERM.puedeEditar). La primera pestana permitida queda abierta.
// Fase 242 (pedido de Edwin, 04/11): «Cargar información» (p1) sale del
// tablero para TODOS (también el administrador): esa carga queda solo en
// Cargar datos (stvMontarCarga, que la muestra por CSS con .stv-solo-carga).
var STV_PESTANAS_SOLO_CENTRO = ['p1'];
function _stvAplicarPermisos(perm) {
  var root = _stv.root;
  var permitidas = (perm.pestanas || []).filter(function (p) { return STV_PESTANAS_SOLO_CENTRO.indexOf(p) === -1; });
  // «Calidad» tiene su propio permiso (_stvCalidadPermiso): aquí no se esconde, para no sacar de ella a quien ya la está mirando.
  root.querySelectorAll('.tab').forEach(function (t) { if (t.dataset.p !== 'pcal') t.hidden = permitidas.indexOf(t.dataset.p) === -1; });
  root.querySelector('.wrap').classList.toggle('stv-lectura', !perm.puedeEditar);
  var actual = root.querySelector('.tab.on');
  if (!actual || actual.hidden) {
    var primera = root.querySelector('.tab:not([hidden])');
    if (primera) primera.click();
  }
}

// ── Fase 335: pestaña «Calidad» de Televentas ─────────────────────────────
// Se agrega DESDE AFUERA de la app de Edwin (sura-televentas-app.js no se toca, asi no se
// pierde si se regenera el HTML): un boton mas en su menu (misma clase .tab) y una seccion
// con un <slot>. El contenido va en el DOM normal del host (slot="stv-calidad"), donde el bloque
// «Resultado de los monitoreos» (calidad-panel.js) encuentra sus elementos y los estilos de la
// plataforma; se ve con el mismo tema. Plantilla de descuento, filtro Mes propio; el filtro
// Campaña de Televentas no aplica (los monitoreos no traen ese dato). La tabla por asesor la
// decide el registro (asesorVisibleCliente), igual que en las demas campañas; el cliente
// nunca recibe evaluador ni observaciones (servidor).
var STV_CAL_NOTA = 'Resultado de los monitoreos de Calidad con la plantilla «Televentas SURA». Usa su propio filtro de mes; el filtro de campaña de las otras pestañas (Odontológico / Salud para ti) no aplica aquí, porque los monitoreos no traen la campaña.';
var STV_CAL_I = 'stvcal'; // sufijo de los ids del bloque (gd-pstvcal, cmp-c-...-stvcal)

function _stvCalidadMontar(root, cliente) {
  var tabs = root.querySelector('.tabs');
  var wrap = root.querySelector('.wrap');
  if (!tabs || !wrap || root.querySelector('.tab[data-p="pcal"]')) return;
  var btn = document.createElement('button');
  btn.className = 'tab'; btn.type = 'button'; btn.dataset.p = 'pcal'; btn.hidden = true;
  btn.innerHTML = '<svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-circle-check"></use></svg>Calidad';
  tabs.appendChild(btn);
  var sec = document.createElement('section');
  sec.id = 'pcal'; sec.hidden = true;
  sec.innerHTML = '<div class="card"><h2>✅ Calidad</h2><div class="msg" style="margin:0">' + esc(STV_CAL_NOTA) + '</div></div><slot name="stv-calidad"></slot>';
  wrap.appendChild(sec);
  btn.addEventListener('click', function () { _stvCalidadAbrir(root, cliente); });
  // Otra pestaña de Televentas: su propio manejador muestra su seccion; aqui se esconde Calidad.
  tabs.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.tab');
    if (t && t.dataset.p !== 'pcal') sec.hidden = true;
  });
}

// La pestaña se ve si quien mira tiene acceso a los monitoreos de la campaña (admin, supervisor
// y cliente de SURA): el servidor responde la lista; sin acceso, 403 y la pestaña no sale.
async function _stvCalidadPermiso(root, cliente) {
  var btn = root.querySelector('.tab[data-p="pcal"]');
  if (!btn) return;
  var ok = false;
  try { await apiRequest('GET', '/monitoreos/total?campana=' + encodeURIComponent(cliente)); ok = true; } catch (e) { ok = false; }
  btn.hidden = !ok;
}

async function _stvCalidadAbrir(root, cliente) {
  root.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('on', x.dataset.p === 'pcal'); });
  root.querySelectorAll('.wrap > section').forEach(function (s) { s.hidden = s.id !== 'pcal'; });
  ['gfbar', 'dhbar'].forEach(function (id) { var el = root.getElementById ? root.getElementById(id) : root.querySelector('#' + id); if (el) el.hidden = true; });
  var luz = _stvCalidadLuz();
  var cont = document.getElementById('gd-p' + STV_CAL_I);
  cont.innerHTML = '<div class="aurora-card"><p class="ca-vacio">Cargando…</p></div>';
  try {
    if (typeof loadCalData === 'function') await loadCalData(cliente);
  } catch (e) { /* sin datos: el bloque lo dice */ }
  var hay = typeof CAL_DB !== 'undefined' && CAL_DB[cliente] && (CAL_DB[cliente].monitoreos || []).length;
  if (!hay) { cont.style.display = ''; cont.innerHTML = '<div class="aurora-card"><p class="ca-vacio">Todavía no hay monitoreos de Calidad para ' + esc(cliente) + '.</p></div>'; return; }
  if (typeof _cmpRender === 'function') _cmpRender({ tipo: 'calidad_monitoreos_panel', campana: cliente, mesesPropios: true }, STV_CAL_I);
  luz.hidden = false;
}

// Contenedor en el DOM normal del host (se proyecta en el <slot> de la seccion).
function _stvCalidadLuz() {
  var host = _stv.host;
  var luz = host.querySelector('[slot="stv-calidad"]');
  if (!luz) {
    luz = document.createElement('div');
    luz.setAttribute('slot', 'stv-calidad');
    luz.className = 'stv-cal-luz';
    luz.innerHTML = '<div id="gd-p' + STV_CAL_I + '"></div>';
    host.appendChild(luz);
  }
  return luz;
}

async function openSuraTeleventas(cliente) {
  var overlay = document.getElementById('stv-overlay');
  // El selector de clientes deja el resto de la pagina `inert`: se cierra
  // antes, y el tablero entra a la pila de dialogos (fondo inerte, foco
  // adentro, Tab que da la vuelta). Sin funcion de cierre en Escape: igual
  // que el tablero de cliente, Escape no lo cierra (motion-helpers.js).
  if (typeof closeClientsModal === 'function') closeClientsModal();
  overlay.classList.add('show');
  if (typeof motionAbrirDialogo === 'function') motionAbrirDialogo(overlay);
  document.body.style.overflow = 'hidden';
  _stv.abierto = true;
  document.getElementById('stv-title').textContent = 'Televentas ' + cliente;
  document.getElementById('stv-sub').textContent = 'Cargando…';
  if (!_stv.host) _stvCrearHost();
  if (_stv.cliente !== cliente) { _stv.cliente = cliente; _stv.listo = false; }
  await _stvCargarTablero();
}

// 30/12/2026 (internet lento): carga, o vuelve a cargar, el tablero abierto.
//  - Primera vez: solo el indicador (Fase 273) hasta tener las ventas livianas; con ellas ya se usan Cumplimiento, Agentes y Tipificaciones,
//    y las otras tres pestañas dicen que están cargando hasta tener todas las bases.
//  - Al volver a abrir: sigue a la vista lo de antes, completo, hasta que lo nuevo esté completo.
//  - Si falla: aviso con «Reintentar», nunca una pantalla vacía ni cifras a medias. Si la conexión se queda quieta no llega ningún error: al
//    minuto sin que llegue nada también lo ofrece, sin cortar lo que venga bajando.
var STV_QUIETA_MS = 60000;
async function _stvCargarTablero() {
  // Mientras no se haya visto nada, se arma de cero, también al reintentar: la hoja de estilos y los íconos que no llegaron no se vuelven a pedir solos.
  if (!_stv.listo) {
    if (_stv.api) _stv.api.cerrar();
    _stv.root.innerHTML = _stvHojaCss() + STV_MARKUP;
    // 30/12/2026: SheetJS (290 KB) ya no se pide al abrir: aquí solo hace falta al exportar, y ahí se espera (API.excel).
    _stv.api = _stvApi(_stv.cliente, _stv.root);
    _stv.app = stvCrearApp(_stv.root, _stv.api, function () { return _stv.abierto; });
  }
  var root = _stv.root, app = _stv.app, cliente = _stv.cliente;
  var wrap = root.querySelector('.wrap'), sub = document.getElementById('stv-sub');
  var turno = _stv.turno = (_stv.turno || 0) + 1, puesto = false, reloj = null; // si se vuelve a abrir antes de terminar, vale la última vez
  var parcial = function () { return wrap.classList.contains('stv-parcial'); };
  var vigilar = function () {
    clearTimeout(reloj);
    reloj = setTimeout(function () {
      var t = 'La conexión está muy lenta o se cortó.';
      if (turno !== _stv.turno) return;
      if (_stv.listo) _stvAviso(root, 'carga', t + (parcial() ? ' Faltan Detalle ventas, Estrategias y Bases.' : ' Ves los datos de la última vez que cargaron.'), _stvCargarTablero);
      else _stvEstadoCarga(root, 'error', t, _stvCargarTablero);
    }, STV_QUIETA_MS);
  };
  var avisar = function (cuenta) {
    vigilar();
    _stvAviso(root, 'carga', parcial() ? 'Cargando las demás pestañas…' : 'Actualizando los datos…', null, cuenta);
  };
  var poner = function (perm) {
    _stvCalidadMontar(_stv.root, cliente); // Fase 335: pestaña Calidad (antes de elegir la primera)
    if (typeof stvTodosMontar === 'function') stvTodosMontar(_stv.root); // Fase 348 (F): «Quitar todos / Agregar todos» en Mes y Validación
    _stvAplicarPermisos(perm);
    // Fase 359: año (por defecto el más reciente con datos) en el encabezado.
    if (typeof stvAnioPreparar === 'function') stvAnioPreparar(_stv.app, document.getElementById('stv-anio'), document.getElementById('stv-anio-wrap'));
    _stvCalidadPermiso(root, cliente); // sin esperarla: esa pestaña sale cuando el servidor responde
    _stv.listo = puesto = true;
    _stvEstadoCarga(root, null);
    sub.textContent = _stv.sub = perm.puedeEditar ? 'Ventas, metas y estrategias por mes' : 'Ventas por mes';
  };
  wrap.classList.remove('stv-fallo');
  if (_stv.listo) avisar(); else { vigilar(); _stvEstadoCarga(root, 'cargando'); }
  var hoja = _stvHoja(root);
  try {
    var perm = (await Promise.all([app.cargar({
      primero: _stv.listo ? null : function (p) { hoja.then(function () { if (turno === _stv.turno) { wrap.classList.add('stv-parcial'); poner(p); avisar(); } }, function () {}); },
      avance: function (n, total) { if (turno === _stv.turno && _stv.listo) avisar(n + ' de ' + total); }
    }), hoja]))[0];
    if (!perm || turno !== _stv.turno) return;
    wrap.classList.remove('stv-parcial');
    if (!puesto) poner(perm);
    _stvAviso(root, 'carga', null);
  } catch (e) {
    if (turno !== _stv.turno) return;
    sub.textContent = _stv.sub || '';
    if (!_stv.listo) { _stvEstadoCarga(root, 'error', 'No se pudo cargar el tablero. ' + e.message, _stvCargarTablero); return; }
    wrap.classList.toggle('stv-fallo', parcial());
    _stvAviso(root, 'carga', (parcial() ? 'No se pudieron cargar Detalle ventas, Estrategias y Bases. ' : 'No se pudieron actualizar los datos: ves los de la última vez que cargaron. ') + e.message, _stvCargarTablero);
  } finally { clearTimeout(reloj); }
}

// Fase 359: cambiar el año del tablero (todas las pestañas lo usan).
function stvCambiarAnio(v) {
  if (_stv.app && typeof _stv.app.anio === 'function') _stv.app.anio(v);
}

// Fase 218: «Cargar información» de SURA dentro del Centro de cargas. Es la
// misma app (stvCrearApp, misma API y mismo CSS) con la clase stv-solo-carga,
// que deja solo ese panel. Se crea una vez y en cada apertura vuelve a leer
// del servidor; devuelve el resumen (puedeEditar dice si es administrador).
async function stvMontarCarga(host, cliente, avance) {
  _stvCarga.abierto = true;
  if (_stvCarga.host !== host) {
    _stvCarga.host = host;
    _stvCarga.root = _stvPrepararHost(host);
    _stvCarga.listo = false;
    _stvSincronizarTema();
  }
  if (!_stvCarga.listo || _stvCarga.cliente !== cliente) { // de cero hasta que cargue una vez, como en _stvCargarTablero
    if (_stvCarga.api) _stvCarga.api.cerrar();
    _stvCarga.listo = false;
    _stvCarga.root.innerHTML = _stvHojaCss() + STV_MARKUP;
    _stvCarga.root.querySelector('.wrap').classList.add('stv-solo-carga');
    _stvCarga.cliente = cliente;
    if (typeof asegurarXLSX === 'function') asegurarXLSX().catch(function () {}); // Lentitud 04/12 (parte 2)
    _stvCarga.api = _stvApi(cliente, _stvCarga.root);
    _stvCarga.app = stvCrearApp(_stvCarga.root, _stvCarga.api, function () { return _stvCarga.abierto; });
  }
  var app = _stvCarga.app, r = (await Promise.all([app.cargar({ avance: avance }), _stvHoja(_stvCarga.root)]))[0];
  if (!r || app !== _stvCarga.app) return null; // se volvió a abrir (vale la última) o se cerró la sesión
  _stvCarga.listo = true;
  // Fase 359: en el Centro de cargas también se elige el año de los meses a montar.
  var wrap = _stvAnioCargaWrap(host);
  if (typeof stvAnioPreparar === 'function') stvAnioPreparar(_stvCarga.app, wrap.querySelector('select'), wrap);
  return r;
}

// Fase 359: selector de año justo encima del panel de carga (fuera del Shadow DOM).
function _stvAnioCargaWrap(host) {
  var w = host.previousElementSibling;
  if (w && w.classList && w.classList.contains('stv-anio-carga')) return w;
  w = document.createElement('div');
  w.className = 'stv-anio stv-anio-carga hidden';
  w.innerHTML = '<label for="stv-anio-carga">Año de los meses</label><select id="stv-anio-carga"></select>';
  w.querySelector('select').addEventListener('change', function () { if (_stvCarga.app) _stvCarga.app.anio(this.value); });
  host.parentNode.insertBefore(w, host);
  return w;
}

function stvDesmontarCarga() {
  _stvCarga.abierto = false;
}

function closeSuraTeleventas() {
  _stv.abierto = false;
  var overlay = document.getElementById('stv-overlay');
  overlay.classList.remove('show');
  if (typeof motionCerrarDialogo === 'function') motionCerrarDialogo(overlay);
  document.body.style.overflow = '';
}

// 30/12/2026: cerrar sesión no recarga la página. El tablero y el de Cargar datos se desarman, y quien entre después los arma de cero, con lo
// suyo y sin los filtros, avisos ni ventanas de quien salió. Lo que estuviera en camino termina en una sombra que ya no está en la página.
function stvAlSalir() {
  _stv.turno = (_stv.turno || 0) + 1;
  [_stv, _stvCarga].forEach(function (t) {
    if (t.api) t.api.cerrar();
    if (t.host) t.host.replaceWith(t.host.cloneNode(false));
    t.host = t.root = t.app = t.api = t.cliente = null;
    t.listo = false;
  });
  _stv.sub = '';
  document.querySelectorAll('.stv-anio select').forEach(function (s) { s.innerHTML = ''; }); // el año vuelve al más reciente
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { stvEsTeleventas: stvEsTeleventas };
}
