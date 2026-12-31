// inventario-api.js — docs/plan-gh-sistemas-desde-cero.md (P1 y P2, 07/12/2026). Escrito a mano (NO lo genera el
// script): lo que el Inventario de Edwin (inventario-app.js e inventario-gh.js, generados) necesita de SinCo.
//   - INV_STORE: lo que su código guardaba en localStorage va al servidor (/api/inv/estado), por secciones con versión;
//   - P3: las personas de Gestión humana, que su código leía de localStorage, llegan con el Inventario (solo lectura);
//   - SINCO_INV.archivos(): lo que guardaba en IndexedDB (los PDF firmados) va a S3 privado (/api/inv/archivos);
//   - SINCO_INV.soportes: los archivos de cada equipo (24/12/2026, inventario-soportes.js), también en S3 privado;
//   - SINCO_INV.descarga: lo último que eligió esta cuenta en «Descargar el acta al guardar» (29/12/2026), también en el servidor;
//   - SINCO_INV.revisarCopia(): antes de «Restaurar», que los códigos internos de la copia .json sean códigos;
//   - SINCO_INV.CONFIRMAR: la confirmación de más de «Restaurar» y «Reemplazar todo» (Edwin, 07/12/2026).
// Dos personas a la vez: si la otra guardó antes (409), se juntan los cambios registro por registro y se vuelve a
// guardar. Solo si las dos cambiaron lo mismo gana la que guardó primero, y a la otra se le avisa.
// El servidor usa de aquí las secciones y revisarCopia (inv-estado.js): la regla es una sola.
// Va dentro de una función: el código de Edwin usa muchos nombres globales (inv…, INV…) y no se pueden repetir.
(function () {
  'use strict';

  // 23/12/2026: el código de cada activo lo pone el servidor (inventario-rangos.js, inventario-codigos.js).
  var R = typeof module !== 'undefined' && module.exports ? require('./inventario-rangos.js') : window.INV_RANGOS;

  var LLAVE = 'inventario_activos_inconexion_v1';
  var PREFERENCIA = LLAVE + '_navc'; // secciones del menú plegadas: es de cada navegador
  var DE_GH = { inconexion_gh_empleados_v1: 'empleados', inconexion_gh_empleados_v1_vac: 'vac', inconexion_gh_empleados_v1_nov: 'nov' };

  var CONFIRMAR = {
    copia: '<b>Confirma otra vez.</b> Se cambia el Inventario completo para <b>todas</b> las personas de Sistemas, también el historial y las actas, y no se puede deshacer. ¿Restaurar la copia?',
    plantilla: '<b>Confirma otra vez.</b> En SinCo la plantilla está vacía: se borran los elementos, los agentes, las actas y el historial, para <b>todas</b> las personas de Sistemas, y no se puede deshacer. ¿Restaurar?',
    excel: '<b>Confirma otra vez.</b> Se borra el inventario actual para <b>todas</b> las personas de Sistemas y queda solo lo que trae el Excel. No se puede deshacer. ¿Reemplazar todo?',
  };
  var TEXTOS = {
    error: 'No se pudo guardar en SinCo. Se intentará de nuevo con tu próximo cambio o al cerrar. ',
    choque: 'Otra persona de Sistemas cambió lo mismo que tú y guardó primero. Tu último cambio no se guardó: ya ves lo que guardó la otra persona. Revísalo y hazlo de nuevo si hace falta. Si acabas de generar un acta, no la uses.',
    codigo: 'No se guardó tu último cambio: ',
    carga: 'Se cortó la conexión con SinCo antes de confirmar la carga. Cuando vuelva, abre «Rangos de códigos»: si el archivo no sale en «Cargas de Excel», súbelo otra vez.',
    cargaNo: 'No quedó nada cargado: ',
  };

  // ── Las secciones del documento de Edwin que van al servidor ──
  // `user` (el nombre que cada quien escribe en Ajustes) y `lastBackup` son de cada persona: quedan en su navegador.
  var LISTAS = ['portatil', 'torre', 'monitor', 'diadema', 'teclado', 'mouse', 'tipos', 'admin', 'actas', 'firmas', 'agentes', 'asig', 'log'];
  var OBJETOS = ['extra', 'baseMods', 'lists'];
  var TIPO_PROPIO = /^t[a-z0-9]{1,20}$/; // los tipos de tecnología que crean las personas
  function esObjeto(k) { return OBJETOS.indexOf(k) !== -1; }
  function esSeccion(k) { return LISTAS.indexOf(k) !== -1 || esObjeto(k) || TIPO_PROPIO.test(k); }
  function vacio(k) { return esObjeto(k) ? '{}' : '[]'; }
  function tiene(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // Su código pinta sin esc() los códigos internos (los crea él mismo). Una copia .json alterada podría traer ahí código
  // que se ejecute: si un código no es de letras, números y _ . : -, la copia no se restaura.
  var CODIGO = /^[\w.:-]{0,80}$/;
  var ES_CODIGO = ['id', 'key', 'k', 'o', 't', 'sk', 'agenteId', 'equipoId', 'itemKey', 'fileId', 'actaId', 'ghId', 'comp', 'icon', 'dir', 'gen'];
  function codigosMalos(v, nombre) {
    if (Array.isArray(v)) return v.some(function (x) { return codigosMalos(x, nombre); });
    if (v && typeof v === 'object') return Object.keys(v).some(function (k) { return !CODIGO.test(k) || codigosMalos(v[k], k); });
    return ES_CODIGO.indexOf(nombre) !== -1 && v !== null && v !== undefined && !CODIGO.test(String(v));
  }
  function revisarCopia(d) {
    if (codigosMalos(d, '')) throw new Error('la copia tiene códigos internos que no son válidos.');
  }

  // «data:…;base64,…» (los PDF firmados de una copia .json) → archivo. Siempre PDF: así un archivo de la copia que
  // diga ser una página web no se abre como página, con la sesión de SinCo.
  // `tipo`: el de un soporte, si es uno de los que se aceptan.
  function dataABlob(d, tipo) {
    var s = String(d), coma = s.indexOf(',');
    if (s.slice(0, 5) !== 'data:' || coma < 0 || !/;base64$/.test(s.slice(0, coma))) return Promise.reject(new Error('archivo no válido'));
    var bin = atob(s.slice(coma + 1)), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return Promise.resolve(new Blob([u], { type: ['image/jpeg', 'image/png'].indexOf(tipo) !== -1 ? tipo : 'application/pdf' }));
  }

  // ── Dos personas a la vez ──
  // Los registros de una sección: código → texto. null si alguno no tiene código o está repetido.
  function indice(texto) {
    var v = JSON.parse(texto), m = new Map();
    if (!Array.isArray(v)) { Object.keys(v).forEach(function (k) { m.set(k, JSON.stringify(v[k])); }); return m; }
    for (var i = 0; i < v.length; i++) {
      var id = v[i] && typeof v[i] === 'object' ? v[i].id || v[i].key : null;
      if (!id || m.has(id)) return null;
      m.set(id, JSON.stringify(v[i]));
    }
    return m;
  }
  // Junta lo mío (base → mio) con lo de otra persona (base → suyo). null: las dos cambiaron lo mismo.
  function unir(base, mio, suyo) {
    if (suyo === base || mio === suyo) return mio;
    if (mio === base) return suyo;
    var B = indice(base), M = indice(mio), S = indice(suyo);
    if (!B || !M || !S) return null;
    var choque = false, quedan = [], ini = [], fin = [], yaHubo = false;
    S.forEach(function (s, id) {
      if (!B.has(id)) { quedan.push([id, s]); return; } // nuevo de la otra persona
      var b = B.get(id), m = M.get(id);
      if (m === undefined) { if (s !== b) choque = true; return; } // yo lo quité
      if (m !== b && s !== b && m !== s) choque = true;
      quedan.push([id, s === b ? m : s]);
    });
    B.forEach(function (b, id) { if (!S.has(id) && M.has(id) && M.get(id) !== b) choque = true; }); // lo quitó y yo lo cambié
    if (choque) return null;
    // Los míos nuevos, al inicio o al final, como estaban (su historial y sus actas van de lo más nuevo a lo más viejo).
    M.forEach(function (m, id) {
      if (B.has(id)) yaHubo = true;
      else if (!S.has(id)) (yaHubo ? fin : ini).push([id, m]);
    });
    var todo = ini.concat(quedan, fin);
    if (Array.isArray(JSON.parse(suyo))) return '[' + todo.map(function (x) { return x[1]; }).join(',') + ']';
    return '{' + todo.map(function (x) { return JSON.stringify(x[0]) + ':' + x[1]; }).join(',') + '}';
  }

  // ── INV_STORE: misma forma que localStorage ──
  // opts: api(método, ruta, cuerpo) → Promise (error con .status y .data); local: el localStorage del navegador;
  //   yo: la cuenta de SinCo; pintar(texto): la app toma ese documento (lo que su código hacía cuando otra pestaña
  //   guardaba); ocupada(): hay una ventana abierta o alguien está escribiendo; alAviso(tipo, texto); esperaMs;
  //   codigos({ id: código }): los que puso el servidor, para cambiarlos en la pantalla.
  function crearAlmacen(opts) {
    var esperaMs = opts.esperaMs === undefined ? 500 : opts.esperaMs;
    // Por sección, en texto JSON: srv = lo último que se sabe del servidor; app = lo que tiene la app en pantalla;
    // ahora = lo que debe quedar guardado (lo de la app y lo que guardaron otras personas).
    var srv = {}, app = {}, ahora = {}, gh = {}, revGH = 0;
    var timer = null, enVuelo = null, fallo = false, choques = 0, subiendo = 0, revisado = 0;
    var carga = null, cargaHecha = null, perdido = false, error = null; // una carga de Excel va con su guardado, para poder revertirla
    var copia = false; // se restauró una copia: el servidor deja cada código como venía (inv-codigos.js)
    var llavePersona = LLAVE + '_persona_' + (opts.yo || ''), persona = { user: '', lastBackup: '' };
    function aviso(tipo, texto) { if (opts.alAviso) opts.alAviso(tipo, texto || ''); }
    function ocupada() { return subiendo > 0 || !!(opts.ocupada && opts.ocupada()); }
    function de(o, k) { return tiene(o, k) ? o[k] : vacio(k); }
    function guardadoDe(k) { return tiene(srv, k) ? srv[k].valor : vacio(k); }

    function leerLocal(k) { try { return opts.local.getItem(k); } catch (e) { return null; } }
    function ponerLocal(k, v) { try { opts.local.setItem(k, v); } catch (e) { /* navegador sin permiso: nada */ } }
    function ponerPersona(d) { persona = { user: String((d && d.user) || ''), lastBackup: String((d && d.lastBackup) || '') }; }
    try { ponerPersona(JSON.parse(leerLocal(llavePersona))); } catch (e) { /* nada */ }

    function cargar(secciones, deGH) {
      if (deGH) {
        revGH = deGH.rev;
        Object.keys(DE_GH).forEach(function (k) { gh[k] = JSON.stringify(deGH[DE_GH[k]] || []); });
      }
      srv = {}; app = {}; ahora = {}; choques = 0; fallo = false; carga = null; copia = false;
      Object.keys(secciones || {}).filter(esSeccion).forEach(function (k) {
        srv[k] = { valor: String(secciones[k].valor), version: Number(secciones[k].version) || 0 };
        app[k] = ahora[k] = srv[k].valor;
      });
    }
    // El documento de Edwin, armado con las secciones.
    function documento() {
      var ks = Object.keys(app);
      if (!ks.length && !persona.user && !persona.lastBackup) return null;
      return '{"v":2' + ks.map(function (k) { return ',' + JSON.stringify(k) + ':' + app[k]; }).join('') +
        ',"user":' + JSON.stringify(persona.user) + ',"lastBackup":' + JSON.stringify(persona.lastBackup) + '}';
    }
    function getItem(k) {
      if (k === LLAVE) return documento();
      if (tiene(gh, k)) return gh[k];
      return k === PREFERENCIA ? leerLocal(k) : null;
    }
    function setItem(k, v) {
      if (k === PREFERENCIA) { ponerLocal(k, v); return; }
      if (k !== LLAVE) return; // nada más: el Inventario no escribe en Gestión humana
      var d = JSON.parse(v), choque = false;
      ponerPersona(d);
      ponerLocal(llavePersona, JSON.stringify(persona));
      // Las que trae y las que ya no trae (un tipo de tecnología que se eliminó: queda vacía).
      Object.keys(d).filter(esSeccion).concat(Object.keys(app).filter(function (x) { return !tiene(d, x); })).forEach(function (x) {
        var antes = de(app, x), nuevo = tiene(d, x) ? JSON.stringify(d[x]) : vacio(x);
        if (nuevo === antes) return;
        var u = unir(antes, nuevo, de(ahora, x));
        if (u === null) choque = true;
        else ahora[x] = u;
        app[x] = nuevo;
      });
      if (choque) { Promise.resolve(enVuelo).then(function () { return perder(); }); return; }
      if (pendiente()) programar(esperaMs);
    }

    function pendiente() { return Object.keys(ahora).some(function (k) { return ahora[k] !== guardadoDe(k); }); }
    function programar(ms) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { timer = null; enviar(); }, ms);
    }
    // Manda todo lo que falta por guardar, en una sola petición que sale ya (al cerrar la sesión el token sigue vigente).
    function enviar() {
      if (enVuelo) return enVuelo;
      var cambios = {}, pedido;
      Object.keys(ahora).forEach(function (k) {
        if (ahora[k] !== guardadoDe(k)) cambios[k] = { valor: ahora[k], version: tiene(srv, k) ? srv[k].version : 0 };
      });
      if (!Object.keys(cambios).length) return Promise.resolve();
      fallo = false;
      var cuerpo = { cambios: cambios };
      if (carga) cuerpo.carga = carga;
      if (copia) cuerpo.copia = true;
      try { pedido = Promise.resolve(opts.api('PUT', '/inv/estado', cuerpo)); } catch (e) { pedido = Promise.reject(e); }
      enVuelo = pedido.then(function (r) {
        choques = 0;
        var cod = r.codigos || {};
        Object.keys(cambios).forEach(function (k) { srv[k] = { valor: R.ponerCodigos(cambios[k].valor, cod, true), version: r.versiones[k] }; });
        if (cuerpo.carga) { cargaHecha = r.carga; carga = null; }
        if (cuerpo.copia) copia = false;
        if (Object.keys(cod).length) {
          [ahora, app].forEach(function (o) { Object.keys(o).forEach(function (k) { o[k] = R.ponerCodigos(o[k], cod, true); }); });
          if (opts.codigos) opts.codigos(cod);
        }
        aviso('guardado');
      }).catch(function (e) {
        if (e && e.status === 409 && e.data && e.data.secciones) return juntar(e.data.secciones);
        if (e && e.status === 422) return perder(TEXTOS.codigo + e.message);
        fallo = true; error = e; // se reintenta con el próximo cambio, al volver a la ventana o al cerrar: sin bucle
        aviso('error', TEXTOS.error + ((e && e.message) || ''));
      }).then(function () {
        enVuelo = null;
        if (!fallo && pendiente() && !timer) programar(choques ? 0 : esperaMs);
        ponerAlDia();
      });
      return enVuelo;
    }
    // Otra persona guardó antes: se junta con lo mío y se vuelve a guardar.
    function juntar(secciones) {
      var u = {}, ks = Object.keys(secciones).filter(esSeccion);
      choques += 1;
      ks.forEach(function (k) { u[k] = unir(guardadoDe(k), de(ahora, k), String(secciones[k].valor)); });
      if (choques > 5 || !ks.length || ks.some(function (k) { return u[k] === null; })) return perder();
      ks.forEach(function (k) { srv[k] = { valor: String(secciones[k].valor), version: Number(secciones[k].version) || 0 }; ahora[k] = u[k]; });
    }
    // Las dos cambiamos lo mismo: queda lo de la otra persona, completo (lo mío se guardaba todo junto).
    function perder(motivo) {
      perdido = true;
      if (timer) { clearTimeout(timer); timer = null; }
      return Promise.resolve(opts.api('GET', '/inv/estado')).then(function (r) {
        cargar(r.secciones, r.gh);
        opts.pintar(documento());
        aviso(motivo ? 'codigo' : 'choque', motivo || TEXTOS.choque);
      }, function (e) {
        fallo = true; error = e;
        aviso('error', TEXTOS.error + ((e && e.message) || ''));
      });
    }
    // Lleva a la pantalla lo que guardaron otras personas, cuando no interrumpe a quien trabaja. Puede esperar: lo que
    // esta persona cambie mientras tanto se junta igual.
    function ponerAlDia() {
      var falta = Object.keys(ahora).some(function (k) { return ahora[k] !== de(app, k); });
      if (!falta || ocupada()) return;
      Object.keys(ahora).forEach(function (k) { app[k] = ahora[k]; });
      opts.pintar(documento());
    }
    // Al volver a la ventana: lo que faltó por guardar, o lo nuevo de otras personas.
    function revisar() {
      if (enVuelo || timer) return Promise.resolve();
      if (pendiente()) return enviar();
      if (ocupada() || Date.now() - revisado < 15000) return Promise.resolve();
      revisado = Date.now();
      var rev = Object.keys(srv).reduce(function (n, k) { return n + srv[k].version; }, 0);
      return Promise.resolve(opts.api('GET', '/inv/estado?rev=' + rev + '.' + revGH)).then(function (r) {
        if (r.igual || enVuelo || pendiente() || ocupada()) return;
        cargar(r.secciones, r.gh);
        opts.pintar(documento());
      }).catch(function () { /* sin red: se vuelve a mirar después */ });
    }
    // Manda YA lo pendiente (al cerrar la ventana o salir).
    function vaciar() {
      if (timer) { clearTimeout(timer); timer = null; }
      return enVuelo ? enVuelo.then(function () { if (timer) { clearTimeout(timer); timer = null; } return enviar(); }) : enviar();
    }
    // Guarda ya y dice cómo quedó: { ok } guardado; { perdido } no se pudo y se dejó lo del servidor; ninguno: sin red.
    function guardarAhora(c, deCopia) {
      if (c) { carga = c; cargaHecha = null; }
      if (deCopia) copia = true;
      perdido = false;
      var vuelta = function (n) {
        return vaciar().then(function () {
          if (!fallo && !perdido && n < 8 && (enVuelo || pendiente())) return vuelta(n + 1);
          if (fallo && c) deshacer();
          return { ok: !fallo && !perdido && !pendiente(), perdido: perdido, carga: cargaHecha };
        });
      };
      return vuelta(0);
    }
    // Una carga de Excel que no se pudo guardar no queda a medias (así siempre se puede revertir): la pantalla vuelve a lo último guardado.
    // Sin respuesta (o con un error del servidor) puede que sí la haya guardado: por eso se le pide mirar antes de subirla otra vez.
    function deshacer() {
      carga = null; fallo = false; perdido = true;
      Object.keys(ahora).concat(Object.keys(app)).forEach(function (k) { app[k] = ahora[k] = guardadoDe(k); });
      opts.pintar(documento());
      aviso('guardado');
      aviso('codigo', error && error.status >= 400 && error.status < 500 ? TEXTOS.cargaNo + error.message : TEXTOS.carga);
    }
    // Vuelve a leer todo (después de revertir una carga).
    function recargar() {
      return Promise.resolve(opts.api('GET', '/inv/estado')).then(function (r) { cargar(r.secciones, r.gh); opts.pintar(documento()); });
    }
    // Mientras sube un PDF no se cambia el documento debajo de su código: sigue con el acta cuando termina de subir.
    function subida(promesa) {
      subiendo += 1;
      var listo = function () { setTimeout(function () { subiendo -= 1; }, 0); };
      promesa.then(listo, listo);
      return promesa;
    }
    return { cargar: cargar, getItem: getItem, setItem: setItem, vaciar: vaciar, guardarAhora: guardarAhora, recargar: recargar, revisar: revisar, subida: subida,
      hayPendientes: function () { return !!enVuelo || !!timer || pendiente(); } };
  }

  // ── Las actas firmadas: misma forma que su IDB ──
  // put(id, archivo), get(id) → archivo PDF | undefined, del(id). opts: api; aBase64(archivo) → Promise<texto>.
  function crearArchivos(opts) {
    var ruta = function (id) { return '/inv/archivos/' + encodeURIComponent(id); };
    return {
      put: function (id, b) {
        var p = Promise.resolve(opts.aBase64(b)).then(function (b64) { return opts.api('POST', '/inv/archivos', { id: String(id), nombre: b.name || '', base64: b64 }); });
        return opts.subida ? opts.subida(p) : p;
      },
      get: function (id) {
        return opts.api('GET', ruta(id)).then(function (r) { return dataABlob('data:application/pdf;base64,' + r.base64); },
          function (e) { if (e && e.status === 404) return undefined; throw e; });
      },
      del: function (id) { return opts.api('DELETE', ruta(id)); },
    };
  }

  // ── Los soportes de cada equipo (24/12/2026): inventario-soportes.js ──
  // opts: api, aBase64 y subida, como arriba; guardarAhora: la del almacén.
  function crearSoportes(opts) {
    var ruta = '/inv/soportes', de = function (id) { return ruta + '/' + encodeURIComponent(id); };
    return {
      guardarAhora: opts.guardarAhora,
      leer: function () { return opts.api('GET', ruta); },
      // s: { id, equipoId, tipo, fecha, observacion, nombre }. El tipo del archivo lo mira el servidor en el contenido.
      subir: function (s, archivo) {
        return opts.subida(Promise.resolve(opts.aBase64(archivo)).then(function (b64) { return opts.api('POST', ruta, Object.assign({}, s, { base64: b64 })); }));
      },
      traer: function (id) { return opts.api('GET', de(id)).then(function (r) { return dataABlob('data:;base64,' + r.base64, r.mime); }); },
      borrar: function (id) { return opts.api('DELETE', de(id)); },
    };
  }

  // ── En el navegador: leer del servidor y después cargar la app de Edwin, en orden ──
  function aBase64(blob) {
    return new Promise(function (ok, ko) {
      var r = new FileReader();
      r.onload = function () { var s = String(r.result || ''); ok(s.slice(s.indexOf(',') + 1)); };
      r.onerror = function () { ko(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function mensaje(texto) {
    var v = document.getElementById('view');
    if (!v) return;
    v.innerHTML = '<div class="card" style="padding:24px" role="alert"></div>';
    v.firstChild.textContent = texto;
  }
  function alAviso(tipo, texto) {
    if ((tipo === 'choque' || tipo === 'codigo') && typeof window.modal === 'function') {
      window.modal(tipo === 'codigo' ? 'No se guardó' : 'Otra persona guardó primero', '<p style="margin:0" role="alert"></p>', '<button class="btn pri" data-act="closeModal">Entendido</button>', true);
      document.querySelector('#mbody p').textContent = texto;
      return;
    }
    var el = document.getElementById('inv-aviso');
    if (!el) {
      if (!texto) return;
      el = document.createElement('div');
      el.id = 'inv-aviso';
      el.setAttribute('role', 'alert');
      el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;width:max-content;max-width:min(620px,calc(100vw - 32px));' +
        'background:var(--card2);border:1px solid var(--bad);color:var(--ink);padding:12px 16px;border-radius:12px;font-size:14px;line-height:1.45';
      document.body.appendChild(el);
    }
    el.textContent = texto;
    el.hidden = !texto;
  }
  function ocupada() {
    var abierta = function (id) { var e = document.getElementById(id); return !!e && !e.classList.contains('hide'); };
    return abierta('modal') || abierta('ask') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  }
  function cargarApp(nombres) {
    return nombres.reduce(function (antes, n) {
      return antes.then(function () {
        return new Promise(function (ok, ko) {
          var s = document.createElement('script');
          s.src = n + (location.search || '');
          s.onload = ok;
          s.onerror = function () { ko(new Error('no se pudo cargar ' + n)); };
          document.body.appendChild(s);
        });
      });
    }, Promise.resolve());
  }
  function arrancar() {
    var padre = null;
    try { padre = window.parent !== window && typeof window.parent.apiRequest === 'function' ? window.parent : null; } catch (e) { padre = null; }
    if (!padre) { mensaje('Abre el Inventario desde SinCo (menú principal).'); return Promise.resolve(); }
    var api = function (m, p, b) { return padre.apiRequest(m, p, b); };
    return api('GET', '/inv/estado').then(function (r) {
      var almacen = crearAlmacen({ api: api, local: window.localStorage, yo: r.yo, alAviso: alAviso, ocupada: ocupada,
        codigos: function (c) { window.INV_COD.tomar(c); },
        // Su código ya sabe tomar el documento que guardó «otra pestaña»: aquí, otra persona.
        pintar: function (doc) { window.dispatchEvent(new StorageEvent('storage', { key: LLAVE, newValue: doc || '{"v":2}' })); } });
      almacen.cargar(r.secciones, r.gh);
      window.INV_STORE = almacen;
      window.SINCO_INV = { CONFIRMAR: CONFIRMAR, revisarCopia: revisarCopia, dataABlob: dataABlob,
        archivos: function () { return crearArchivos({ api: api, aBase64: aBase64, subida: almacen.subida }); },
        soportes: crearSoportes({ api: api, aBase64: aBase64, subida: almacen.subida, guardarAhora: almacen.guardarAhora }),
        codigos: { leer: function () { return api('GET', '/inv/codigos'); }, // 23/12/2026: ver inventario-codigos.js
          revisar: function (piezas, modo) { return api('POST', '/inv/codigos/revisar', { piezas: piezas, modo: modo }); },
          revertir: function (id) { return api('POST', '/inv/cargas/' + encodeURIComponent(id) + '/revertir', {}); },
          guardarAhora: almacen.guardarAhora, recargar: almacen.recargar },
        enlaces: { leer: function () { return almacen.guardarAhora().then(function () { return api('GET', '/inv/enlaces'); }); }, // 30/12/2026: ver inventario-enlace.js
          confirmar: function (id, cuentaId) { return api('PUT', '/inv/enlaces/' + encodeURIComponent(id), { cuentaId: cuentaId }); },
          quitar: function (id, motivo) { return api('POST', '/inv/enlaces/' + encodeURIComponent(id) + '/quitar', { motivo: motivo }); } },
        firmas: { leer: function () { return api('GET', '/inv/firmas'); }, // 30/12/2026: ver inventario-firma.js
          pedir: function (id) { return almacen.guardarAhora().then(function () { return api('POST', '/inv/actas/' + encodeURIComponent(id) + '/firma', {}); }); },
          anular: function (id, motivo) { return api('POST', '/inv/actas/' + encodeURIComponent(id) + '/firma/anular', { motivo: motivo }); },
          traer: function () { return almacen.guardarAhora().then(almacen.recargar); } }, // alguien firmó: el acta ya cambió en el servidor
        descarga: { si: r.descargarActa !== false, guardar: function (si) { return api('PUT', '/inv/preferencias', { descargarActa: si }); } } };
      window.addEventListener('focus', almacen.revisar);
      window.addEventListener('beforeunload', function (e) { if (almacen.hayPendientes()) { almacen.vaciar(); e.preventDefault(); e.returnValue = ''; } });
      return cargarApp(['inventario-equipos.js', 'inventario-acta.js', 'inventario-acta-unica.js', 'inventario-app.js', 'inventario-gh.js', 'inventario-codigos.js', 'inventario-soportes.js', 'inventario-enlace.js', '../js/qr.js', 'inventario-firma.js', 'inventario-teclado.js']);
    }).catch(function (e) {
      mensaje(e && e.status === 403 ? 'No tienes acceso al Inventario.' : 'No se pudo abrir el Inventario: ' + ((e && e.message) || 'error de conexión') + '. Cierra y vuelve a intentarlo.');
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LLAVE: LLAVE, PREFERENCIA: PREFERENCIA, CONFIRMAR: CONFIRMAR, TEXTOS: TEXTOS, LISTAS: LISTAS, OBJETOS: OBJETOS, esSeccion: esSeccion, esObjeto: esObjeto, vacio: vacio,
      revisarCopia: revisarCopia, dataABlob: dataABlob, unir: unir, crearAlmacen: crearAlmacen, crearArchivos: crearArchivos, crearSoportes: crearSoportes };
  } else {
    arrancar();
  }
})();
