// dom-minimo.js — Un DOM pequeño que entiende el HTML que arma la página: para probar en Node un componente con sus eventos, sus
// selectores y su foco, sin navegador. No es una prueba. Solo lo que usan los componentes que se prueban con él.
'use strict';

const SIN_CIERRE = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
const texto = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());

// «div.a[data-x="1"] b, .c» — etiqueta, #id, .clase, [atributo], [atributo="valor"], descendientes y comas.
function selector(s) {
  return s.split(',').map((x) => x.trim().match(/(?:\[[^\]]*\]|[^\s[])+/g).map((c) => {
    const at = [...c.matchAll(/\[([\w-]+)(?:="((?:\\.|[^"\\])*)")?\]/g)].map((m) => [m[1], m[2] === undefined ? undefined : m[2].replace(/\\(.)/g, '$1')]);
    const r = c.replace(/\[[^\]]*\]/g, '');
    return { tag: (/^[\w-]+/.exec(r) || [''])[0].toUpperCase(), id: (/#([\w-]+)/.exec(r) || [])[1], clases: [...r.matchAll(/\.([\w-]+)/g)].map((m) => m[1]), at };
  }));
}
const cumple = (n, c) => (!c.tag || n.tagName === c.tag) && (!c.id || n.atributos.id === c.id) && c.clases.every((x) => n.classList.contains(x)) &&
  c.at.every(([k, v]) => k in n.atributos && (v === undefined || n.atributos[k] === v));

class Nodo {
  constructor(tag, documento) { Object.assign(this, { tagName: tag.toUpperCase(), documento, atributos: {}, hijos: [], parentElement: null, oyentes: {}, style: {}, clientWidth: 0, offsetWidth: 0, offsetHeight: 0 }); }
  get className() { return this.atributos.class || ''; } set className(v) { this.atributos.class = v; }
  get id() { return this.atributos.id || ''; } set id(v) { this.atributos.id = v; }
  get hidden() { return 'hidden' in this.atributos; } set hidden(v) { if (v) this.atributos.hidden = ''; else delete this.atributos.hidden; }
  get dataset() { return Object.fromEntries(Object.entries(this.atributos).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [camel(k.slice(5)), v])); }
  get classList() {
    const l = () => this.className.split(/\s+/).filter(Boolean), poner = (x) => { this.className = x.join(' '); };
    return { contains: (c) => l().includes(c), add: (c) => poner([...new Set([...l(), c])]), remove: (c) => poner(l().filter((x) => x !== c)),
      toggle: (c, on) => { const x = on === undefined ? !l().includes(c) : on; poner(x ? [...new Set([...l(), c])] : l().filter((y) => y !== c)); } };
  }
  getAttribute(k) { return k in this.atributos ? this.atributos[k] : null; } setAttribute(k, v) { this.atributos[k] = String(v); }
  hasAttribute(k) { return k in this.atributos; } removeAttribute(k) { delete this.atributos[k]; }
  get elementos() { return this.hijos.filter((h) => h instanceof Nodo); }
  get firstElementChild() { return this.elementos[0] || null; }
  get parentNode() { return this.parentElement; }
  get isConnected() { for (let n = this; n; n = n.parentElement) if (n === this.documento.body) return true; return false; }
  get textContent() { return this.hijos.map((h) => (h instanceof Nodo ? h.textContent : h)).join(''); }
  set textContent(v) { this.hijos.forEach((h) => { if (h instanceof Nodo) h.parentElement = null; }); this.hijos = v === '' ? [] : [String(v)]; }
  // Como en el navegador: el valor de un <select> es el de la opción elegida, y uno que no está en la lista lo deja vacío.
  get value() {
    if (this.tagName !== 'SELECT') return this._v === undefined ? this.atributos.value || '' : this._v;
    const o = this.querySelectorAll('option'), sel = this._v === undefined ? o.find((x) => x.hasAttribute('selected')) || o[0] : o.find((x) => x.valor === this._v);
    return sel ? sel.valor : '';
  }
  set value(v) { this._v = String(v); }
  get valor() { return 'value' in this.atributos ? this.atributos.value : this.textContent; }
  get innerHTML() { return this._html || ''; }
  set innerHTML(html) {
    this.textContent = ''; this._html = String(html);
    let padre = this;
    for (const m of this._html.matchAll(/<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:.-]+(?:="[^"]*")?)*)\s*(\/?)>|[^<]+/g)) {
      if (m[1]) { let n = padre; while (n !== this && n.tagName !== m[1].toUpperCase()) n = n.parentElement; if (n !== this) padre = n.parentElement; continue; }
      if (!m[2]) { if (!m[0].startsWith('<!--')) padre.hijos.push(texto(m[0])); continue; }
      const n = new Nodo(m[2], this.documento);
      for (const a of m[3].matchAll(/([\w:.-]+)(?:="([^"]*)")?/g)) n.atributos[a[1]] = texto(a[2] || '');
      n.parentElement = padre; padre.hijos.push(n);
      if (!m[4] && !SIN_CIERRE.has(m[2].toLowerCase())) padre = n;
    }
  }
  appendChild(n) { if (n.parentElement) n.parentElement.hijos = n.parentElement.hijos.filter((x) => x !== n); n.parentElement = this; this.hijos.push(n); return n; }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false; }
  matches(s) {
    return selector(s).some((partes) => {
      if (!cumple(this, partes[partes.length - 1])) return false;
      let n = this.parentElement;
      for (let i = partes.length - 2; i >= 0; i--) { while (n && !cumple(n, partes[i])) n = n.parentElement; if (!n) return false; n = n.parentElement; }
      return true;
    });
  }
  closest(s) { for (let n = this; n; n = n.parentElement) if (n.matches(s)) return n; return null; }
  querySelectorAll(s) { const out = []; const ver = (n) => n.elementos.forEach((h) => { if (h.matches(s)) out.push(h); ver(h); }); ver(this); return out; }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  addEventListener(t, f) { (this.oyentes[t] = this.oyentes[t] || []).push(f); }
  // El evento sube desde el elemento hasta la página.
  lanzar(tipo, mas) { const ev = Object.assign({ type: tipo, target: this }, mas); for (let n = this; n; n = n.parentElement) (n.oyentes[tipo] || []).forEach((f) => f(ev)); return ev; }
  click() { return this.lanzar('click'); }
  elegir(v) { this.value = v; return this.lanzar('change'); }
  focus() { if (this.isConnected) this.documento.enfocado = this; }
}

// La página: `body`, para poner lo que se prueba, y lo que el código espera de `document`.
function pagina() {
  const d = { enfocado: null, createElement: (t) => new Nodo(t, d), addEventListener() {}, documentElement: { getAttribute: () => null, dataset: {} } };
  d.body = new Nodo('body', d);
  Object.defineProperty(d, 'activeElement', { get: () => (d.enfocado && d.enfocado.isConnected ? d.enfocado : d.body) });
  d.getElementById = (id) => d.body.querySelector('#' + id);
  d.querySelector = (s) => d.body.querySelector(s);
  d.querySelectorAll = (s) => d.body.querySelectorAll(s);
  return d;
}

module.exports = { pagina, Nodo };
