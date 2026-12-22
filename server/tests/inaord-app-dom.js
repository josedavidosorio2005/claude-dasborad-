// inaord-app-dom.js — Las apps PUBLICADAS de gestión de ORLANT (orlant-inaord-app.js: «Inasistencia» y «Ordenamiento 3P»;
// orlant-correo-app.js: «Gestión correo») corriendo completas, con un DOM mínimo, contra las rutas reales y con el API real de su
// ventana (orlant-inaord.js y orlant-correo.js). No es una prueba: la usan las de pantalla de cada módulo.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(REPO, r), 'utf8');
const APP = leer('public/js/orlant-inaord-app.js');
const XLSX = require(path.join(REPO, 'public', 'js', 'vendor', 'xlsx-0.20.3.full.min.js'));

// Un elemento de mentira: guarda lo que la app le pone y devuelve siempre el mismo hijo para el mismo selector.
function elemento(id) {
  const clases = new Set(), hijos = new Map(), atributos = {};
  return { id, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, style: {}, dataset: {}, scrollTop: 0, scrollLeft: 0, clientWidth: 900, isConnected: true, atributos,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle: (c, on) => { const x = on === undefined ? !clases.has(c) : !!on; if (x) clases.add(c); else clases.delete(c); } },
    setAttribute: (k, v) => { atributos[k] = String(v); }, removeAttribute: (k) => { delete atributos[k]; },
    addEventListener() {}, focus() {}, select() {}, remove() {}, appendChild() {},
    querySelector(s) { if (!hijos.has(s)) hijos.set(s, elemento(id + ' ' + s)); return hijos.get(s); }, querySelectorAll: () => [] };
}

// Los campos de un formulario recién pintado, con el valor que les dejaría el navegador.
function campos(html) {
  const at = (t, k) => { const m = new RegExp('(?:^|\\s)' + k + '="([^"]*)"').exec(t); return m ? texto(m[1]) : null; };
  const texto = (t) => t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [...html.matchAll(/<(input|select|textarea|button)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?/g)].map(([, que, t, dentro]) => {
    const ops = que === 'select' ? [...dentro.matchAll(/<option\b([^>]*)>([^<]*)/g)].map((o) => ({ v: at(o[1], 'value') === null ? texto(o[2]) : at(o[1], 'value'), sel: /\bselected\b/.test(o[1]) })) : [];
    return { id: at(t, 'id'), clase: at(t, 'class') || '', dataset: { c: at(t, 'data-c') }, checked: /\schecked\b/.test(t), disabled: /\sdisabled\b/.test(t),
      value: que === 'textarea' ? texto(dentro || '') : que === 'select' ? (ops.find((o) => o.sel) || ops[0] || { v: '' }).v : at(t, 'value') || '' };
  });
}
function conCampos(e, $) {
  let html = '';
  e.campos = [];
  return Object.defineProperty(e, 'innerHTML', { get: () => html, set: (v) => { html = String(v); e.campos = campos(html).map((x) => Object.assign(x.id ? $(x.id) : elemento(''), x)); } });
}

// La app abierta por esa persona. `fallar(texto)` hace fallar la siguiente petición, como una red caída.
// o: { codigo, crear, global, ventana, abrir, lee: [contenedores cuyos campos lee la app después de pintarlos] }
function montarApp(token, o) {
  const els = new Map(), $ = (id) => { if (!els.has(id)) els.set(id, (o.lee || []).includes(id) ? conCampos(elemento(id), $) : elemento(id)); return els.get(id); };
  const llamadas = [], excel = [], avisosSistema = [], esperas = [];
  let alerta = null, sinAcceso = 0, falla = null;
  const botones = ['no', 'si'].map((r) => Object.assign(elemento('dlg ' + r), { dataset: { r } }));
  $('dlg').querySelectorAll = (s) => (s === '[data-r]' && $('dlg').innerHTML ? botones : []);
  const caja = elemento('caja');
  caja.appendChild = (b) => { alerta = b; b.remove = () => { alerta = null; }; };
  const raiz = { activeElement: null, getElementById: $, addEventListener() {},
    querySelectorAll: (s) => { const m = /^#(\w+) (?:\.(\w+)|select)$/.exec(s); return m && (o.lee || []).includes(m[1]) ? $(m[1]).campos.filter((x) => !m[2] || x.clase.split(' ').includes(m[2])) : []; },
    querySelector: (s) => (s === '#alertaRell' ? alerta : s === '.ina-app' ? caja : s === '#modal .modal' ? ($('modal').innerHTML ? elemento('modal') : null) : $('sel:' + s)) };
  const pedir = async (metodo, u, cuerpo) => {
    llamadas.push(metodo + ' ' + u);
    if (falla) { const t = falla; falla = null; throw new Error(t); }
    const { request, app } = require('./helpers'); // aquí: leer un Excel en otro proceso no levanta el servidor
    const r = await request(app)[metodo.toLowerCase()]('/api' + u).set({ Authorization: 'Bearer ' + token }).send(cuerpo);
    if (r.status >= 400) throw Object.assign(new Error(r.body.error || 'error ' + r.status), { status: r.status });
    return r.body;
  };
  const env = { module: { exports: {} }, window: {}, apiRequest: pedir, asegurarXLSX: async () => XLSX, encodeURIComponent };
  vm.runInNewContext(leer(o.ventana), env);
  const documento = { title: 'InConexion', createElement: () => elemento('nuevo') };
  const ventana = { Notification: class { constructor(titulo, o) { avisosSistema.push(titulo + ' ' + (o && o.body)); } } };
  ventana.Notification.permission = 'granted';
  const ctx = { Date /* el mismo de SheetJS, como en el navegador */, window: ventana, Notification: ventana.Notification, console, document: documento, addEventListener() {}, innerWidth: 1200, innerHeight: 800,
    XLSX: Object.assign({}, XLSX, { writeFile: (wb, nombre) => excel.push({ wb, nombre }) }),
    setTimeout: (f, ms) => { esperas.push({ f, ms }); return esperas.length; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    FileReader: class { readAsArrayBuffer(f) { this.onload({ target: { result: f.datos } }); } } };
  vm.createContext(ctx);
  vm.runInContext(leer('public/js/orlant-dias-habiles.js'), ctx); // como en la página: antes que las apps
  vm.runInContext(o.codigo + '\nthis.crear = ' + o.crear + ';', ctx);
  const inst = o.abrir(ctx.crear, raiz, env.module.exports, () => { sinAcceso++; });
  return { inst, app: ventana[o.global], $, llamadas, excel, avisosSistema, documento,
    aviso: () => $('toast').textContent, alerta: () => alerta, sinAcceso: () => sinAcceso, fallar: (t) => { falla = t; },
    // La confirmación de la app: espera a que se abra, devuelve su texto y la responde.
    responder: async (r, escribe) => { for (let i = 0; i < 400 && !$('dlg').innerHTML; i++) await new Promise((s) => setTimeout(s, 5)); const t = $('dlg').innerHTML; if (!t) throw new Error('no se abrió la confirmación'); if (escribe !== undefined) $('dlgIn').value = escribe; botones[r === 'si' ? 1 : 0].onclick(); return t; },
    // Lo que la app dejó para dentro de un momento (la siguiente gestión de la misma cédula).
    correrEspera: (ms) => { const i = esperas.findIndex((e) => e.ms === ms); if (i < 0) return false; esperas.splice(i, 1)[0].f(); return true; } };
}
const montar = (token, modulo) => montarApp(token, { codigo: APP, crear: 'inaordCrearApp', global: 'IOapp', ventana: 'public/js/orlant-inaord.js',
  abrir: (crear, raiz, v, sinAcceso) => crear(raiz, v._ioApi(modulo, sinAcceso), modulo, () => true) });
const montarCorreo = (token) => montarApp(token, { codigo: leer('public/js/orlant-correo-app.js'), crear: 'correoCrearApp', global: 'COapp', ventana: 'public/js/orlant-correo.js', lee: ['coForm', 'coFCampos', 'dlg'],
  abrir: (crear, raiz, v, sinAcceso) => { const inst = crear(raiz, Object.assign(v._corApi(), { sinAcceso: () => { sinAcceso(); inst.apagar(); } }), () => true); return inst; } });
// Un Excel como el que guarda Excel: las fechas son números con formato de fecha.
function libro(filas) {
  const ws = XLSX.utils.aoa_to_sheet(filas.map((f) => f.map((v) => (v && v.fecha ? null : v))));
  filas.forEach((f, r) => f.forEach((v, c) => { if (v && v.fecha) ws[XLSX.utils.encode_cell({ r, c })] = { t: 'n', v: v.fecha, z: 'dd/mm/yyyy' }; }));
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: filas.length - 1, c: Math.max(...filas.map((f) => f.length)) - 1 } });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Base');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
// El número que Excel le da a un día.
const serie = (iso) => ({ fecha: Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000) + 25569 });

module.exports = { montar, montarCorreo, leer, libro, serie, APP, XLSX, REPO };
