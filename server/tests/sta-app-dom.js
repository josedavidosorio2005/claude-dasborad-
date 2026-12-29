// sta-app-dom.js — La app PUBLICADA de Gestión STA (public/js/orlant-sta-app.js) corriendo completa, con un DOM mínimo, contra
// la ruta real. La usan sta-retirar-autorizaciones.test.js y sta-reactivar-retirados-22dic.test.js (no es una prueba).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { request, app } = require('./helpers');

const REPO = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(REPO, r), 'utf8');
const APP = leer('public/js/orlant-sta-app.js');
const XLSX = require(path.join(REPO, 'public', 'js', 'vendor', 'xlsx-0.20.3.full.min.js'));
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';

function elemento(id) {
  const clases = new Set();
  return { id, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, style: {}, dataset: {}, scrollTop: 0, scrollLeft: 0, clientWidth: 900,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle: (c, on) => { const x = on === undefined ? !clases.has(c) : on; if (x) clases.add(c); else clases.delete(c); } },
    addEventListener() {}, focus() {}, select() {}, remove() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector: () => elemento('x'), querySelectorAll: () => [] };
}
function montar(token) {
  const els = new Map(), $ = (id) => { if (!els.has(id)) els.set(id, elemento(id)); return els.get(id); };
  // La tabla de la bandeja: al repintarla, su desplazamiento vuelve a 0, como en el navegador.
  const bandeja = $('agTabla'); let html = '', tw = null, pintadas = 0;
  Object.defineProperty(bandeja, 'innerHTML', { get: () => html, set: (v) => { html = v; pintadas++; tw = v.includes('class="tw"') ? elemento('tw') : null; } });
  const raiz = { getElementById: $, addEventListener() {}, querySelectorAll: () => [],
    querySelector: (s) => (s === '#agTabla .tw' ? tw : s === '#alertaRell' ? null : $('sel:' + s)) };
  const teclas = [], excel = [], llamadas = [];
  const pedir = async (metodo, u, cuerpo) => {
    llamadas.push(metodo + ' ' + u);
    const r = await request(app)[metodo.toLowerCase()]('/api' + u).set(H(token)).send(cuerpo);
    if (r.status >= 400) throw Object.assign(new Error(r.body.error || 'error ' + r.status), { status: r.status });
    return r.body;
  };
  // El envoltorio de la plataforma (public/js/orlant-sta.js) con su API real; solo la descarga del archivo va aparte.
  const env = { module: { exports: {} }, apiRequest: pedir, encodeURIComponent };
  vm.runInNewContext(leer('public/js/orlant-sta.js') + '\nmodule.exports.api = _staApi;', env);
  const api = Object.assign({}, env.module.exports.api());
  api.archivoCarga = async (id) => { const r = await request(app).get(B + '/cargas/' + id + '/archivo').set(H(token)).responseType('blob'); return r.status === 200 ? { nombre: 'base.xlsx', datos: r.body } : null; };
  api.cargar = (f, columnas, filas, firma, op) => pedir('POST', '/orlant/sta/cargas', { archivo: f.name, columnas, filas, firma, reactivar: op.reactivar, sacar: op.sacar, archivoB64: Buffer.from(f.datos).toString('base64') });
  const descargas = [];
  const ventana = {};
  const ctx = { window: ventana, console, XLSX: Object.assign({}, XLSX, { writeFile: (wb, nombre) => excel.push({ wb, nombre }) }), URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, innerWidth: 1200, innerHeight: 800,
    FileReader: class { readAsArrayBuffer(f) { this.result = f.datos; this.onload({ target: { result: f.datos } }); } },
    document: { title: 'x', addEventListener: (t, f) => teclas.push(f), removeEventListener() {}, body: { appendChild() {} }, createElement: () => Object.assign(elemento('a'), { click() { descargas.push(this.download); } }) } };
  vm.createContext(ctx);
  vm.runInContext(leer('public/js/orlant-dias-habiles.js'), ctx); // como en la página: antes que la app
  vm.runInContext(APP + '\nthis.crear = staCrearApp;', ctx);
  const inst = ctx.crear(raiz, api, () => true, () => {});
  return { inst, app: ventana.STAapp, pagina: ctx, $, excel, descargas, llamadas, tw: () => tw, pintadas: () => pintadas, aceptar: () => teclas.pop()({ key: 'Enter' }), cancelar: () => teclas.pop()({ key: 'Escape' }),
    // Espera a que la app abra su ventana de confirmación y devuelve el texto.
    ventana: async () => { for (let i = 0; i < 400 && !teclas.length; i++) await new Promise((r) => setTimeout(r, 5)); if (!teclas.length) throw new Error('no se abrió la ventana'); return $('dlg').innerHTML; } };
}

module.exports = { montar, leer, APP, XLSX };
