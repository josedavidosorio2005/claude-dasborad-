// acciones.js — revisión del SGSI, S8 (CSP), 21/12/2026.
//
// La CSP estricta (script-src-attr 'none') no deja correr los manejadores en línea (onclick=, onchange=, oninput=,
// onkeydown=, onsubmit=). El HTML los lleva ahora como data-onclick="…", con el MISMO texto de antes, y este archivo
// los atiende SIN eval ni new Function: un intérprete pequeño que solo entiende
//   - llamadas a funciones de la app: una global (f(…)) o el método de un objeto global (STAapp.f(…)); nunca una
//     función nativa del navegador (eval, fetch, setTimeout, open…), salvo window.print();
//   - argumentos: texto ('…' o "…"), números, true, false, null, +<argumento> (a número) y, de lista cerrada,
//     this, this.value, this.checked, this.files[n], this.dataset.<x>, event, event.key y event.target;
//   - event.preventDefault(), event.stopPropagation() y `return false` (como preventDefault);
//   - if (<a> === <b> || …) <sentencia> o { <sentencias> }, con ===, ==, !== y != entre esos mismos valores.
// Lo que no entiende no se ejecuta y queda en la consola, para arreglarlo.
//
// Escucha en window, en fase de captura, para ver el evento aunque otro código pare su propagación, y recorre desde el
// elemento tocado hacia arriba (también dentro de un Shadow DOM, como Gestión STA), igual que el navegador con los
// atributos: `this` es el elemento que tiene el atributo y `event` el evento.
(function (raiz) {
  'use strict';

  var ATRIBUTOS = { click: 'data-onclick', change: 'data-onchange', input: 'data-oninput', keydown: 'data-onkeydown', submit: 'data-onsubmit' };
  var PROHIBIDAS = { __proto__: 1, prototype: 1, constructor: 1, __defineGetter__: 1, __defineSetter__: 1, __lookupGetter__: 1, __lookupSetter__: 1 };
  var NATIVAS_PERMITIDAS = { 'window.print': 1, print: 1 };

  // ── Lectura del texto ────────────────────────────────────────────────────────────────────────────────────────────
  function fichas(txt) {
    var out = [], i = 0, n = txt.length, m;
    while (i < n) {
      var c = txt[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "'" || c === '"') {
        var j = i + 1, s = '';
        for (; j < n && txt[j] !== c; j++) {
          if (txt[j] === '\\') {
            j++;
            var e = txt[j];
            if (e === 'n') s += '\n'; else if (e === 't') s += '\t'; else if (e === 'r') s += '\r';
            else if (e === 'u' && /^[0-9a-fA-F]{4}$/.test(txt.substr(j + 1, 4))) { s += String.fromCharCode(parseInt(txt.substr(j + 1, 4), 16)); j += 4; }
            else if (e === undefined) throw new Error('texto sin cerrar');
            else s += e;
          } else s += txt[j];
        }
        if (j >= n) throw new Error('texto sin cerrar');
        out.push({ t: 'txt', v: s }); i = j + 1; continue;
      }
      if ((m = /^(?:\d+\.\d+|\d+|\.\d+)/.exec(txt.slice(i)))) { out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue; }
      if ((m = /^[A-Za-z_$][\w$]*/.exec(txt.slice(i)))) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue; }
      if ((m = /^(?:===|!==|==|!=|\|\||[().,;{}[\]+-])/.exec(txt.slice(i)))) { out.push({ t: 'p', v: m[0] }); i += m[0].length; continue; }
      throw new Error('carácter no permitido: ' + c);
    }
    return out;
  }

  // Lo único que se puede leer del elemento o del evento (revisión de seguridad, 21/12/2026): nada de cadenas como
  // this.ownerDocument… o event.view…, que un HTML inyectado podría pasar a una función de la app.
  function refPermitida(r) {
    if (r.length === 1) return true; // this o event
    if (r[0] === 'event') return r.length === 2 && (r[1] === 'key' || r[1] === 'target');
    if (r.length === 2) return r[1] === 'value' || r[1] === 'checked' || r[1] === 'files';
    if (r.length === 3 && r[1] === 'files') return typeof r[2] === 'number';
    if (r.length === 3 && r[1] === 'dataset') return typeof r[2] === 'string' && /^[a-z][A-Za-z0-9]*$/.test(r[2]);
    return false;
  }

  function analizar(txt) {
    var f = fichas(String(txt)), k = 0;
    var ver = function (v) { return f[k] && f[k].t === 'p' && f[k].v === v; };
    var tomar = function (v) { if (!ver(v)) throw new Error('se esperaba «' + v + '»'); k++; };
    var nombre = function () {
      var t = f[k];
      if (!t || t.t !== 'id' || PROHIBIDAS[t.v]) throw new Error('nombre no permitido');
      k++; return t.v;
    };
    function ruta() { // a.b.c[0]
      var r = [nombre()];
      for (;;) {
        if (ver('.')) { k++; r.push(nombre()); }
        else if (ver('[') && f[k + 1] && f[k + 1].t === 'num' && f[k + 2] && f[k + 2].t === 'p' && f[k + 2].v === ']') { r.push(f[k + 1].v); k += 3; }
        else return r;
      }
    }
    function valor() {
      var t = f[k];
      if (!t) throw new Error('falta un valor');
      if (ver('+')) { k++; return { t: 'mas', v: valor() }; }
      if (ver('-') && f[k + 1] && f[k + 1].t === 'num') { k += 2; return { t: 'lit', v: -f[k - 1].v }; }
      if (t.t === 'txt' || t.t === 'num') { k++; return { t: 'lit', v: t.v }; }
      if (t.t === 'id' && (t.v === 'true' || t.v === 'false' || t.v === 'null')) { k++; return { t: 'lit', v: t.v === 'null' ? null : t.v === 'true' }; }
      if (t.t === 'id' && (t.v === 'this' || t.v === 'event')) {
        var r = ruta();
        if (ver('(')) throw new Error('llamada dentro de un argumento');
        if (!refPermitida(r)) throw new Error('no se lee ' + r.join('.'));
        return { t: 'ref', r: r };
      }
      throw new Error('valor no permitido');
    }
    function condicion() {
      var o = [];
      do {
        var a = valor(), op = f[k];
        if (!op || op.t !== 'p' || !/^(===|!==|==|!=)$/.test(op.v)) throw new Error('se esperaba una comparación');
        k++;
        o.push({ a: a, op: op.v, b: valor() });
      } while (ver('||') && ++k);
      return o;
    }
    function sentencias(fin) {
      var lista = [];
      while (k < f.length && !(fin && ver(fin))) {
        if (ver(';')) { k++; continue; }
        lista.push(sentencia());
        if (k < f.length && !ver(';') && !(fin && ver(fin))) throw new Error('se esperaba «;»');
      }
      return lista;
    }
    function sentencia() {
      var t = f[k];
      if (t.t === 'id' && t.v === 'return') {
        k++;
        if (!(f[k] && f[k].t === 'id' && f[k].v === 'false')) throw new Error('solo «return false»');
        k++; return { t: 'ret' };
      }
      if (t.t === 'id' && t.v === 'if') {
        k++; tomar('(');
        var c = condicion();
        tomar(')');
        var cuerpo;
        if (ver('{')) { k++; cuerpo = sentencias('}'); tomar('}'); } else cuerpo = [sentencia()];
        return { t: 'si', c: c, s: cuerpo };
      }
      var r = ruta();
      tomar('(');
      var args = [];
      if (!ver(')')) { do { args.push(valor()); } while (ver(',') && ++k); }
      tomar(')');
      if (r[0] === 'this') throw new Error('no se llaman métodos de this');
      if (r[0] === 'event' && !(r.length === 2 && (r[1] === 'preventDefault' || r[1] === 'stopPropagation'))) throw new Error('solo event.preventDefault() y event.stopPropagation()');
      return { t: 'llamar', r: r, a: args };
    }
    var prog = sentencias(null);
    if (k !== f.length) throw new Error('texto de más');
    return prog;
  }

  // ── Ejecución ────────────────────────────────────────────────────────────────────────────────────────────────────
  var esNativa = function (fn) {
    try { return /\{\s*\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(fn)); } catch (_) { return true; }
  };

  function leer(nodo, ctx) {
    if (nodo.t === 'lit') return nodo.v;
    if (nodo.t === 'mas') return +leer(nodo.v, ctx);
    var r = nodo.r, v = r[0] === 'this' ? ctx.el : ctx.ev;
    for (var i = 1; i < r.length; i++) {
      if (v == null) return undefined;
      // event.target: el elemento tocado de verdad (dentro de un Shadow DOM, no su anfitrión).
      v = r[0] === 'event' && i === 1 && r[1] === 'target' ? ctx.origen : v[r[i]];
    }
    return v;
  }

  function cumple(c, ctx) {
    for (var i = 0; i < c.length; i++) {
      var a = leer(c[i].a, ctx), b = leer(c[i].b, ctx), op = c[i].op;
      /* eslint-disable eqeqeq */
      if (op === '===' ? a === b : op === '!==' ? a !== b : op === '==' ? a == b : a != b) return true;
      /* eslint-enable eqeqeq */
    }
    return false;
  }

  // La función que llamaría una sentencia (y su dueño), o un error si no es una función de la app.
  function resolver(r) {
    var nombreCompleto = r.join('.');
    var dueno = raiz, fn = raiz, i = r[0] === 'window' && r.length > 1 ? 1 : 0;
    for (; i < r.length; i++) {
      if (typeof r[i] !== 'string') throw new Error('índice en una llamada');
      dueno = fn;
      fn = fn == null ? undefined : fn[r[i]];
    }
    if (typeof fn !== 'function') throw new Error(nombreCompleto + ' no es una función');
    if (esNativa(fn) && !NATIVAS_PERMITIDAS[nombreCompleto]) throw new Error(nombreCompleto + ' es del navegador');
    return { fn: fn, dueno: dueno };
  }

  function llamar(s, ctx) {
    var r = s.r;
    if (r[0] === 'event') { ctx.ev[r[1]](); if (r[1] === 'stopPropagation') ctx.parar = true; return; }
    var f = resolver(r);
    var args = s.a.map(function (a) { return leer(a, ctx); });
    f.fn.apply(f.dueno, args);
  }

  // Sin ejecutar nada: null si el texto se entiende y cada función que llamaría existe y es de la app; si no, el motivo.
  // (Para las revisiones: recorrer cada data-on* de una pantalla abierta.)
  function revisar(txt) {
    try {
      (function ver(lista) {
        lista.forEach(function (s) {
          if (s.t === 'si') ver(s.s);
          else if (s.t === 'llamar' && s.r[0] !== 'event') resolver(s.r);
        });
      })(programa(txt));
      return null;
    } catch (err) {
      return err && err.message ? err.message : String(err);
    }
  }

  function correr(lista, ctx) {
    for (var i = 0; i < lista.length && !ctx.fin; i++) {
      var s = lista[i];
      if (s.t === 'ret') { ctx.ev.preventDefault(); ctx.fin = true; }
      else if (s.t === 'si') { if (cumple(s.c, ctx)) correr(s.s, ctx); }
      else llamar(s, ctx);
    }
  }

  var cache = new Map();
  function programa(txt) {
    var p = cache.get(txt);
    if (!p) {
      p = analizar(txt);
      if (cache.size > 3000) cache.clear();
      cache.set(txt, p);
    }
    return p;
  }

  function avisar(err, txt) {
    var e = err instanceof Error ? err : new Error(String(err));
    try { e.message = 'acciones.js: ' + e.message + ' — «' + String(txt).slice(0, 120) + '»'; } catch (_) { /* nada */ }
    if (typeof raiz.reportError === 'function') raiz.reportError(e); else if (raiz.console) raiz.console.error(e);
  }

  // Corre el atributo de un elemento. Devuelve true si pidió parar la propagación.
  function ejecutar(txt, el, ev, origen) {
    var ctx = { el: el, ev: ev, origen: origen || el, parar: false, fin: false };
    try { correr(programa(txt), ctx); } catch (err) { avisar(err, txt); }
    return ctx.parar;
  }

  function atender(ev) {
    var attr = ATRIBUTOS[ev.type];
    if (!attr) return;
    var ruta = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
    if (!ruta.length) for (var n = ev.target; n; n = n.parentNode || n.host) ruta.push(n);
    var origen = ruta[0];
    for (var i = 0; i < ruta.length; i++) {
      var el = ruta[i];
      if (!el || el.nodeType !== 1) { if (el && el.nodeType === 9) break; continue; }
      if (el.hasAttribute(attr) && !(ev.type === 'click' && el.disabled === true)) {
        if (ejecutar(el.getAttribute(attr), el, ev, origen)) break;
      }
      if (!ev.bubbles) break;
    }
  }

  // Un evento que no sale del Shadow DOM (`composed` falso: change y submit) nunca llega a la ventana. Por eso cada app
  // montada en una sombra (STA, Equidad, Televentas) llama a Acciones.escuchar(sombra). Los demás (click, input, teclado)
  // siguen llegando a la ventana y aquí se dejan pasar: ninguno corre dos veces.
  function atenderSombra(ev) { if (!ev.composed) atender(ev); }
  function escuchar(sombra) {
    if (sombra.__accionesListas) return;
    sombra.__accionesListas = true;
    Object.keys(ATRIBUTOS).forEach(function (t) { sombra.addEventListener(t, atenderSombra, true); });
  }

  if (typeof raiz.addEventListener === 'function' && !raiz.__accionesListas) {
    raiz.__accionesListas = true;
    Object.keys(ATRIBUTOS).forEach(function (t) { raiz.addEventListener(t, atender, true); });
  }

  var api = { escuchar: escuchar, analizar: analizar, ejecutar: ejecutar, revisar: revisar, ATRIBUTOS: ATRIBUTOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Acciones = api;
})(typeof window !== 'undefined' ? window : globalThis);
