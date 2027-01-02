// inventario-pantalla.js — 24/12/2026. Ayuda de las pruebas de los soportes del Inventario (inventario-soportes-24dic y inventario-revision-soportes-24dic): corre
// los archivos que se sirven, con una pantalla simulada: cada selector es una caja que guarda lo que se escribe.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const API = require('../../public/gestion-humana/inventario-api.js');

const PUB = path.join(__dirname, '..', '..', 'public', 'gestion-humana');
const GUIONES = ['../js/qr.js', 'inventario-rangos.js', 'inventario-equipos.js', 'inventario-acta.js', 'inventario-acta-unica.js', 'inventario-app.js', 'inventario-gh.js', 'inventario-codigos.js', 'inventario-soportes.js', 'inventario-enlace.js', 'inventario-firma.js'].map((f) => new vm.Script(fs.readFileSync(path.join(PUB, f), 'utf8'), { filename: f }));
const espera = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
function caja(sel) {
  const clases = new Set(sel === '#modal' || sel === '#ask' ? ['hide'] : []), oye = {};
  const c = { sel, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, readOnly: false, dataset: {}, options: [], files: [], style: {}, junto: '', isConnected: true, oye,
    classList: { add: (x) => clases.add(x), remove: (x) => clases.delete(x), toggle: (x, si) => (si ? clases.add(x) : clases.delete(x)), contains: (x) => clases.has(x) }, querySelector: () => null, querySelectorAll: () => [], closest: () => caja('padre'),
    insertAdjacentHTML(_, h) { c.junto += h; }, appendChild() {}, prepend() {}, remove() {}, setAttribute() {}, removeAttribute() {}, dispatchEvent() {}, addEventListener: (t, f) => { (oye[t] = oye[t] || []).push(f); }, focus() {}, click() {} };
  return c;
}
// `red`: api(método, ruta, cuerpo) → Promise. `guarda`: lo que responde el almacén al guardar ya mismo. Lo que esté en `faltan` no está en la pantalla ($ da null). La sección «Soportes» y «Adjuntar
// soporte» están si lo último que se pintó en la ventana las trae (y dejan de estar cuando la ventana muestra otra cosa).
// `antes(ctx)`: lo que haya que poner antes de cargar los archivos (inventario-acta-descarga-29dic: el almacén de verdad).
function abrir(datos, red, guarda, antes) {
  const cajas = {}, avisos = [], faltan = new Set(['#sopNuevo .sop-form', '#sopTipo', '#i_fecharet', '#mbody input[name=stSel]', '#enFicha']), nada = () => {};
  const PUESTOS = { '#sopMov': 'id="sopMov"', '#sopSec': 'id="sopSec"' };
  const el = (sel) => {
    const v = cajas['#mbody'];
    if (PUESTOS[sel] && !(v && v.junto.includes(PUESTOS[sel]))) return null;
    return faltan.has(sel) ? null : (cajas[sel] = cajas[sel] || caja(sel));
  };
  let pintado = '';
  cajas['#mbody'] = Object.defineProperty(caja('#mbody'), 'innerHTML', { get: () => pintado, set: (h) => { pintado = h; cajas['#mbody'].junto = ''; for (const s of Object.keys(PUESTOS)) if (cajas[s]) { cajas[s].isConnected = false; delete cajas[s]; } } });
  const guardado = { inventario_activos_inconexion_v1: JSON.stringify({ v: 2, ...datos }) }, orden = [];
  const soportes = API.crearSoportes({ api: (m, r, c) => { orden.push(m + ' ' + r); return red(m, r, c); }, aBase64: async (b) => Buffer.from(await b.arrayBuffer()).toString('base64'), subida: (p) => p, guardarAhora: async () => { orden.push('guarda'); return guarda || { ok: true }; } });
  const ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout: nada, addEventListener: nada, dispatchEvent: nada, NodeFilter: {}, scrollTo: nada, print: nada, innerWidth: 1440, innerHeight: 900, Uint8Array, FileReader: class { readAsDataURL() { this.result = 'data:x'; this.onload(); } },
    Image: class { set src(v) { setImmediate(() => this.onerror()); } }, navigator: { userAgent: 'prueba', platform: 'Win32', maxTouchPoints: 0 }, location: { hash: '', href: 'http://localhost/' }, history: { replaceState: nada }, Blob, TextEncoder, URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x', revokeObjectURL: nada }), Event: class {},
    open: () => ({ close() { orden.push('cierra la pestaña'); } }),
    document: { createTreeWalker: () => ({ nextNode: () => false }), body: caja('body'), head: caja('head'), addEventListener: nada, getElementById: (id) => el('#' + id), querySelector: el, querySelectorAll: () => [], createElement: () => caja('nuevo') },
    INV_STORE: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
    SINCO_INV: { CONFIRMAR: {}, revisarCopia: nada, archivos: () => ({ put: async () => {}, get: async () => null, del: async () => {} }), soportes, codigos: { leer: async () => ({ rangos: [], cargas: [] }), guardarAhora: async () => ({ ok: true }) }, enlaces: { leer: async () => ({ personas: [], cuentas: [] }) }, firmas: { leer: async () => ({ firmas: {} }) } } });
  ctx.window = vm.runInContext('globalThis', ctx);
  if (antes) antes(ctx);
  for (const g of GUIONES) g.runInContext(ctx);
  const run = (js) => vm.runInContext(js, ctx);
  ctx.avisar = (m) => avisos.push(m); run('toast=(m)=>avisar(m)');
  return { run, el, avisos, orden, poner: (...s) => s.forEach((x) => faltan.delete(x)), quitar: (...s) => s.forEach((x) => faltan.add(x)), dato: () => JSON.parse(guardado.inventario_activos_inconexion_v1),
    // Abre «Adjuntar soporte» en la ventana que esté abierta y elige archivos.
    async elegir(...fs_) { el('#sopFile').onchange({ target: { files: fs_, value: 'x' } }); await espera(); } };
}
const archivo = (nombre, buf) => Object.assign(new Blob([buf]), { name: nombre });

module.exports = { PUB, espera, abrir, archivo };
