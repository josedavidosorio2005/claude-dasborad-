// sgsi-s8-acciones-21dic.test.js — revisión del SGSI, S8 (CSP), 21/12/2026.
// public/js/acciones.js atiende los data-onclick=, data-onchange=… que reemplazan a los manejadores en línea, sin eval
// ni new Function: solo llamadas a funciones de la app con valores simples. Aquí se prueba en una VM (sin navegador).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const CODIGO = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'acciones.js'), 'utf8');

// Una ventana mínima: lo que acciones.js usa (addEventListener) y lo que se quiere ver (las llamadas).
function ventana() {
  const oyentes = {};
  const llamadas = [];
  const w = {
    addEventListener: (t, f, captura) => { oyentes[t] = { f, captura }; },
    console: { error: (e) => llamadas.push(['ERROR', String(e && e.message)]) },
    llamadas,
    oyentes,
  };
  w.window = w;
  vm.createContext(w);
  vm.runInContext(CODIGO, w);
  // Funciones "de la app" (definidas en la VM, no nativas).
  vm.runInContext(`
    function abrir() { llamadas.push(['abrir', Array.prototype.slice.call(arguments)]); return false; }
    function guardar(a, b) { llamadas.push(['guardar', a, b]); }
    var STAapp = { cerrar: function () { llamadas.push(['STAapp.cerrar', this === STAapp]); } };
  `, w);
  return w;
}

// Lo que viene de la VM (otro «realm») se compara como JSON.
const plano = (v) => JSON.parse(JSON.stringify(v));

function elemento(attrs, extra) {
  return Object.assign({ nodeType: 1, hasAttribute: (k) => k in attrs, getAttribute: (k) => attrs[k] }, extra);
}
function evento(tipo, ruta, extra) {
  const ev = Object.assign({
    type: tipo, bubbles: true, defaultPrevented: false, detenido: false,
    composedPath: () => ruta, target: ruta[0],
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.detenido = true; },
  }, extra);
  return ev;
}

test('S8 acciones: escucha click, change, input, keydown y submit en window, en fase de captura', () => {
  const w = ventana();
  assert.deepEqual(Object.keys(w.oyentes).sort(), ['change', 'click', 'input', 'keydown', 'submit']);
  for (const o of Object.values(w.oyentes)) assert.equal(o.captura, true);
});

test('S8 acciones: llama a la función de la app con texto, números, this, this.value y event', () => {
  const w = ventana();
  const boton = elemento({ 'data-onclick': "abrir('a\\'b', 3, -1.5, true, null, this, this.value, +this.dataset.id, event)" }, { value: 'v', dataset: { id: '7' } });
  const ev = evento('click', [boton]);
  w.oyentes.click.f(ev);
  const [nombre, args] = w.llamadas[0];
  assert.equal(nombre, 'abrir');
  assert.deepEqual(Array.from(args.slice(0, 5)), ["a'b", 3, -1.5, true, null]);
  assert.equal(args[5], boton);
  assert.equal(args[6], 'v');
  assert.equal(args[7], 7);
  assert.equal(args[8], ev);
  assert.equal(ev.defaultPrevented, false, 'devolver false desde la función no es «return false»');
});

test('S8 acciones: sube por los ancestros (también por un Shadow DOM) y para con event.stopPropagation()', () => {
  const w = ventana();
  const fila = elemento({ 'data-onclick': "guardar('fila')" });
  const raizSombra = { nodeType: 11 };
  const anfitrion = elemento({ 'data-onclick': "guardar('anfitrion')" });
  const boton = elemento({ 'data-onclick': "guardar('boton')" });
  const doc = { nodeType: 9 };
  w.oyentes.click.f(evento('click', [boton, fila, raizSombra, anfitrion, doc]));
  assert.deepEqual(w.llamadas.map((l) => l[1]), ['boton', 'fila', 'anfitrion']);
  w.llamadas.length = 0;
  const parar = elemento({ 'data-onclick': "event.stopPropagation(); guardar('solo este')" });
  const ev = evento('click', [parar, fila, doc]);
  w.oyentes.click.f(ev);
  assert.deepEqual(w.llamadas.map((l) => l[1]), ['solo este']);
  assert.equal(ev.detenido, true);
});

test('S8 acciones: return false y event.preventDefault() cancelan; un evento que no burbujea no sube', () => {
  const w = ventana();
  const form = elemento({ 'data-onsubmit': "guardar('f'); return false; guardar('nunca')" });
  const ev = evento('submit', [form]);
  w.oyentes.submit.f(ev);
  assert.equal(ev.defaultPrevented, true);
  assert.deepEqual(w.llamadas.map((l) => l[1]), ['f']);
  w.llamadas.length = 0;
  const padre = elemento({ 'data-onchange': "guardar('padre')" });
  w.oyentes.change.f(evento('change', [elemento({}), padre], { bubbles: false }));
  assert.equal(w.llamadas.length, 0);
});

test('S8 acciones: if con event.key y event.target === this', () => {
  const w = ventana();
  const el = elemento({ 'data-onkeydown': "if(event.key==='Enter'||event.key===' '){event.preventDefault();guardar(this.dataset.a)}" }, { dataset: { a: 'x' } });
  const ev1 = evento('keydown', [el], { key: 'Tab' });
  w.oyentes.keydown.f(ev1);
  assert.equal(w.llamadas.length, 0);
  const ev2 = evento('keydown', [el], { key: ' ' });
  w.oyentes.keydown.f(ev2);
  assert.deepEqual(plano(w.llamadas), [['guardar', 'x', null]]);
  assert.equal(ev2.defaultPrevented, true);
  w.llamadas.length = 0;
  const modal = elemento({ 'data-onclick': 'if(event.target===this)STAapp.cerrar()' });
  const dentro = elemento({});
  w.oyentes.click.f(evento('click', [dentro, modal], { target: 'anfitrión de la sombra' }));
  assert.equal(w.llamadas.length, 0, 'clic dentro del modal: no cierra');
  w.oyentes.click.f(evento('click', [modal], { target: 'anfitrión de la sombra' }));
  assert.deepEqual(plano(w.llamadas), [['STAapp.cerrar', true]], 'event.target es el elemento tocado de verdad; this del método, su objeto');
});

test('S8 acciones: un botón deshabilitado no corre su acción', () => {
  const w = ventana();
  w.oyentes.click.f(evento('click', [elemento({ 'data-onclick': "guardar('x')" }, { disabled: true })]));
  assert.equal(w.llamadas.length, 0);
});

test('S8 acciones: nada de código propio — asignaciones, eval, nativas, constructor y métodos de this quedan fuera', () => {
  const w = ventana();
  const A = w.Acciones;
  for (const malo of [
    "x=1", "a.b='c'", "abrir(eval)", "abrir(window)", "abrir(document.cookie)", "abrir(`x`)",
    "this.remove()", "event.target.click()", "abrir().x()", "abrir(guardar())", "constructor.constructor('x')()",
    "abrir.__proto__()", "abrir(this.x.constructor)", "abrir(1)abrir(2)", "abrir('sin cerrar)", "if(x)abrir()",
    "abrir(1) && abrir(2)", "new abrir()", "abrir(...this)", "delete abrir", "abrir(1);;x", "(abrir)()",
    // Lecturas fuera de la lista cerrada (revisión de seguridad): nada de cadenas hacia el documento o la ventana.
    "abrir(this.ownerDocument)", "abrir(this.value.length)", "abrir(event.view)", "abrir(event.target.value)",
    "abrir(this.dataset)", "abrir(this.files.item)", "abrir(this.parentNode)", "if(event.view===1)abrir()",
  ]) {
    assert.throws(() => A.analizar(malo), (e) => typeof e.message === 'string' && e.message.length > 0, malo);
  }
  // Se entienden, pero al ejecutar solo pasan funciones de la app: las del navegador no.
  for (const nativa of ["eval('1')", "setTimeout('x')", "fetch('/api/x')", "open('x')", 'alert(1)', "localStorage.clear()", "Function('x')"]) {
    w.llamadas.length = 0;
    // Nativas de verdad (de Math), puestas con los nombres del navegador.
    w.eval = Math.sign; w.alert = Math.max; w.open = Math.min; w.localStorage = { clear: Math.abs }; w.Function = Math.round; w.setTimeout = Math.floor; w.fetch = Math.ceil;
    A.ejecutar(nativa, elemento({}), evento('click', []));
    assert.equal(w.llamadas.length, 1, nativa);
    assert.equal(w.llamadas[0][0], 'ERROR');
    assert.match(w.llamadas[0][1], /es del navegador/);
  }
  w.llamadas.length = 0;
  A.ejecutar('noExiste()', elemento({}), evento('click', []));
  assert.match(w.llamadas[0][1], /no es una función/);
});

test('S8 acciones: escArg (esc.js) deja un valor con comillas como un solo argumento de texto', () => {
  const { escArg } = require(path.join(RAIZ, 'public', 'js', 'esc.js'));
  const w = ventana();
  const valor = `O'Brien "x" \\ </b>`;
  // Así queda el atributo en el HTML, y así lo lee el navegador (decodifica &quot; &#39; &lt;…).
  const html = 'guardar(' + escArg(valor) + ', 2)';
  assert.ok(!/['"<>]/.test(html.replace(/^guardar\(|, 2\)$/g, '')), 'en el HTML no queda ni una comilla ni < sin escapar');
  const decodificado = html.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  w.Acciones.ejecutar(decodificado, elemento({}), evento('click', []));
  assert.deepEqual(plano(w.llamadas), [['guardar', valor, 2]]);
});

test('S8 acciones: window.print() sí, como antes', () => {
  const w = ventana();
  let imprimio = 0;
  w.print = Math.max.bind(null); // una nativa cualquiera, en el lugar de print
  const original = w.print;
  w.print = new Proxy(original, { apply() { imprimio++; } });
  w.Acciones.ejecutar('window.print()', elemento({}), evento('click', []));
  assert.equal(imprimio, 1);
});

// ── El HTML y el JS de la plataforma ya no traen manejadores en línea, y cada data-on* lo entiende acciones.js ──
const A = require(path.join(RAIZ, 'public', 'js', 'acciones.js'));
// También las apps de Edwin (STA, Equidad, SURA, Talento humano e Inventario): sus generadores los pasan a data-on….
const deCarpeta = (d, re) => fs.readdirSync(path.join(RAIZ, 'public', d)).filter((f) => re.test(f)).map((f) => d + '/' + f);
const archivosPlataforma = () => ['index.html'].concat(deCarpeta('js', /\.js$/), deCarpeta('gestion-humana', /\.(js|html)$/));
const sinComentarios = (s) => s.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
const ent = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

test('S8 acciones: index.html y public/js no traen ningún on<evento>= en línea', () => {
  const quedan = [];
  for (const f of archivosPlataforma()) {
    const s = sinComentarios(fs.readFileSync(path.join(RAIZ, 'public', f), 'utf8'));
    for (const m of s.matchAll(/(^|[\s"'`])on[a-z]+\s*=\s*\\?["']/g)) quedan.push(f + ': ' + m[0].trim());
  }
  assert.deepEqual(quedan, []);
});

test('S8 acciones: cada página carga acciones.js antes que cualquier otro script', () => {
  for (const [pagina, src] of [['index.html', 'js/acciones.js'], ['gestion-humana/talento-humano.html', '../js/acciones.js'], ['gestion-humana/inventario.html', '../js/acciones.js']]) {
    const html = fs.readFileSync(path.join(RAIZ, 'public', pagina), 'utf8');
    assert.equal(html.match(/<script src="([^"]+)"/)[1], src, pagina);
    assert.ok(html.indexOf(src) < html.indexOf('</head>'), pagina);
  }
});

// Talento humano: los manejadores que asignaban variables (FIL.page--, TAB='…') son ahora funciones con nombre. Cada una
// se llama desde la app y existe una sola vez; ninguna quedó sin usar.
test('S8 acciones: las funciones nuevas de Talento humano e Inventario existen una vez y se usan', () => {
  const { CSP_FUNCIONES } = require('../../scripts/gestion-humana/th-acciones-csp');
  const app = fs.readFileSync(path.join(RAIZ, 'public', 'gestion-humana', 'talento-humano-app.js'), 'utf8');
  const nombres = [...CSP_FUNCIONES.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]);
  assert.ok(nombres.length >= 20, String(nombres.length));
  assert.ok(app.endsWith(CSP_FUNCIONES.trim() + '\n'));
  for (const n of nombres) {
    assert.equal(app.split('function ' + n + '(').length - 1, 1, n);
    assert.match(app, new RegExp('data-on[a-z]+="[^"]*\\b' + n + '\\('), n + ' no la llama nadie');
  }
  const gh = fs.readFileSync(path.join(RAIZ, 'public', 'gestion-humana', 'inventario-gh.js'), 'utf8');
  assert.equal(gh.split('window.invActasModo=function').length - 1, 1);
  assert.deepEqual([...gh.matchAll(/data-onclick="invActasModo\('(\w+)'\)"/g)].map((m) => m[1]).sort(), ['firm', 'gh', 'pend']);
});

test('S8 acciones: cada data-on* de la plataforma lo entiende el intérprete (los huecos de JS, rellenados)', () => {
  const mal = [];
  let vistos = 0;
  for (const f of archivosPlataforma().filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(RAIZ, 'public', f), 'utf8');
    for (const m of html.matchAll(/\sdata-on(?:click|change|input|keydown|submit)="([^"]*)"/g)) {
      vistos++;
      try { A.analizar(ent(m[1])); } catch (e) { mal.push(f + ': ' + m[1] + ' ← ' + e.message); }
    }
  }
  for (const f of archivosPlataforma().filter((x) => x.endsWith('.js') && x !== 'js/acciones.js' /* su comentario trae ejemplos */)) {
    const src = sinComentarios(fs.readFileSync(path.join(RAIZ, 'public', f), 'utf8'))
      .replace(/\$\{JSON\.stringify\(\w+\)\.replace\(\/"\/g,\s*'&quot;'\)\}/g, '&quot;X&quot;'); // un texto como JSON
    for (const m of src.matchAll(/[\s`]data-on(?:click|change|input|keydown|submit)=(\\?")(.*?)\1/g)) {
      vistos++;
      // Un nombre de función armado en JS ('+t.accion+'()) se ve solo en la página: aquí no se puede leer.
      if (/^'\s*\+/.test(m[2])) continue;
      const v = m[2].replace(/'\s*\+\s*(?:[^'+]|'[^']*')+?\s*\+\s*'/g, '__P__').replace(/\$\{[^}]*\}/g, '__P__')
        .replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/'__P__'/g, "'X'").replace(/__P__/g, '1');
      try { A.analizar(ent(v)); } catch (e) { mal.push(f + ': ' + m[2].slice(0, 100) + ' ← ' + e.message); }
    }
  }
  assert.ok(vistos > 500, 'se revisaron ' + vistos);
  assert.deepEqual(mal, []);
});

test('S8 acciones: revisar() dice si cada función existe y es de la app, sin ejecutar nada', () => {
  const w = ventana();
  const R = w.Acciones.revisar;
  assert.equal(R("guardar('a'); if(event.key==='x')STAapp.cerrar()"), null);
  assert.match(R('noExiste()'), /no es una función/);
  w.fetch = Math.ceil;
  assert.match(R("fetch('x')"), /es del navegador/);
  assert.match(R('x=1'), /no permitido/);
  assert.equal(w.llamadas.length, 0, 'nada se ejecutó');
});

// 1.385.1: change y submit no son `composed`: nacidos dentro de un Shadow DOM no llegan a la ventana, y los desplegables de
// STA, Equidad y Televentas quedaban mudos.
test('S8 acciones: en un Shadow DOM, change y submit se atienden en la sombra; click e input, solo en la ventana (una vez)', () => {
  const w = ventana();
  const oy = {}; let puestos = 0;
  const sombra = { nodeType: 11, addEventListener: (t, f, captura) => { puestos++; oy[t] = { f, captura }; } };
  w.Acciones.escuchar(sombra); w.Acciones.escuchar(sombra);
  assert.equal(puestos, 5, 'no se registra dos veces');
  assert.ok(Object.values(oy).every((o) => o.captura === true));
  const sel = elemento({ 'data-onchange': "guardar('mes')", 'data-onclick': "guardar('clic')" });
  oy.change.f(evento('change', [sel, sombra], { composed: false }));
  assert.deepEqual(w.llamadas.map((l) => l[1]), ['mes']);
  const clic = evento('click', [sel, sombra], { composed: true });
  oy.click.f(clic); w.oyentes.click.f(clic);
  assert.deepEqual(w.llamadas.map((l) => l[1]), ['mes', 'clic']);
});

test('S8 acciones: todo Shadow DOM de la plataforma queda con Acciones.escuchar', () => {
  const dir = path.join(RAIZ, 'public', 'js');
  let n = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const lineas = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lineas.forEach((l, i) => {
      if (!l.includes('.attachShadow(')) return;
      n++;
      assert.match(lineas[i + 1], /^\s*Acciones\.escuchar\(/, `${f}:${i + 1}: falta Acciones.escuchar en la línea siguiente`);
    });
  }
  assert.ok(n >= 6);
});
