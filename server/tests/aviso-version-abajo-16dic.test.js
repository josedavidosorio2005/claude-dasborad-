// aviso-version-abajo-16dic.test.js — 16/12/2026 (pedido del usuario): el aviso de versión nueva va ABAJO de la
// pantalla, en todos los módulos. Arriba tapaba la X de cerrar de la Malla (66 px de alto en escritorio y 127 px a
// 375 px, prueba en producción del 16/12) y los botones de arriba. Abajo tampoco puede tapar nada: version-nueva.js
// pone su alto en --version-nueva-alto (en <html>, con la clase version-nueva-visible) y version-nueva.css hace que
// cada capa fija de pantalla completa termine encima del aviso. Estas pruebas leen las hojas reales: una capa nueva
// que se quede por fuera de la lista falla aquí (como la lista de la franja de demostración, faseQA-bajos-24nov).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const sinComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const AVISO = sinComentarios(leer('css/version-nueva.css'));
const VAR = 'var(--version-nueva-alto,0px)';

// Reglas «selector{cuerpo}» de una hoja (también las de dentro de un @media), con sus selectores ya separados.
function reglas(css) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(sinComentarios(css)))) {
    out.push({ selectores: m[1].split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean), cuerpo: m[2] });
  }
  return out;
}
function declaraciones(cuerpo) {
  const d = {};
  for (const parte of cuerpo.split(';')) {
    const i = parte.indexOf(':');
    if (i > 0) d[parte.slice(0, i).trim()] = parte.slice(i + 1).trim();
  }
  return d;
}
// El borde de abajo de una regla: «bottom» o, si no hay, el tercer valor de «inset» (o el primero, con 1 o 2 valores).
function abajo(cuerpo) {
  const d = declaraciones(cuerpo);
  if (d.bottom !== undefined) return d.bottom;
  if (d.inset === undefined) return null;
  const v = d.inset.split(/\s+/);
  return v.length <= 2 ? v[0] : v[2];
}
// Los selectores de version-nueva.css que llevan cierta declaración (abre los :is(...) del principio).
function selectoresDelAviso(prueba) {
  const out = new Set();
  for (const r of reglas(AVISO)) {
    if (!prueba(r.cuerpo)) continue;
    const texto = r.selectores.join(',');
    const is = texto.match(/^html\.version-nueva-visible :is\(([\s\S]*)\)$/);
    const lista = is ? is[1].split(',') : r.selectores.map((s) => s.replace(/^html\.version-nueva-visible /, ''));
    lista.forEach((s) => out.add(s.trim().replace(/\s+/g, ' ')));
  }
  return out;
}
const HOJAS = ['css/styles.css', 'css/orlant-nuevo.css', 'css/malla-calendario.css'];
// <dialog> abiertos con showModal(): quedan en la capa superior, por encima del aviso (lo tapan mientras están
// abiertos, nunca al revés), así que no necesitan espacio.
const CAPA_SUPERIOR = new Set(['.on-dlg', '.ml-panel']);

test('el aviso va fijo ABAJO, de lado a lado, con borde arriba y el espacio del iPhone', () => {
  const r = reglas(AVISO).find((x) => x.selectores.join(',') === '.version-nueva-aviso');
  assert.ok(r, 'regla del aviso');
  const d = declaraciones(r.cuerpo);
  assert.equal(d.position, 'fixed');
  assert.equal(d.bottom, '0');
  assert.equal(d.top, undefined, 'nunca arriba: tapaba la X de cerrar y los botones de arriba');
  assert.equal(d['z-index'], 'var(--z-toast)');
  assert.ok(d['border-top'] && !d['border-bottom']);
  assert.match(d.padding, /env\(safe-area-inset-bottom, 0px\)/);
});

test('cada capa fija de pantalla completa termina encima del aviso', () => {
  const listadas = selectoresDelAviso((c) => declaraciones(c).bottom === VAR);
  const faltan = [];
  for (const hoja of HOJAS) {
    for (const r of reglas(leer(hoja))) {
      if (declaraciones(r.cuerpo).position !== 'fixed' || !/^0(px)?$/.test(abajo(r.cuerpo) || '')) continue;
      for (const s of r.selectores) if (!listadas.has(s) && !CAPA_SUPERIOR.has(s)) faltan.push(hoja + ': ' + s);
    }
  }
  assert.deepEqual(faltan, [], 'agregar a version-nueva.css (o a CAPA_SUPERIOR si es un <dialog> con showModal)');
  for (const s of ['.modal-overlay', '#gd-overlay', '#on-overlay', '.sidebar', '.sidebar-overlay']) assert.ok(listadas.has(s), s);
});

test('las ventanas que miden el alto de la pantalla le descuentan el aviso', () => {
  const listadas = selectoresDelAviso((c) => declaraciones(c).height === 'calc(100dvh - ' + VAR + ') !important');
  const faltan = [];
  for (const hoja of HOJAS) {
    for (const r of reglas(leer(hoja))) {
      if (!/^100dvh( !important)?$/.test(declaraciones(r.cuerpo).height || '')) continue;
      for (const s of r.selectores) if (!listadas.has(s)) faltan.push(hoja + ': ' + s);
    }
  }
  assert.deepEqual(faltan, []);
  // La lista de la Fase 364 (ventanas de módulo) es la misma de la franja de demostración (state.js).
  const js = leer('js/state.js');
  const m = js.match(/SEED_DEMO_MODALES_PANTALLA_COMPLETA = ((?:'[^']*'\s*\+?\s*)+);/);
  const deJs = m[1].replace(/'\s*\+\s*'/g, '').replace(/'/g, '').split(',').map((s) => s.trim());
  for (const s of deJs) assert.ok(listadas.has(s), s);
});

test('los diálogos centrados y los menús laterales le descuentan el aviso a su alto máximo', () => {
  const pantallaCompleta = selectoresDelAviso((c) => /^calc\(100dvh/.test(declaraciones(c).height || ''));
  const faltan = [];
  for (const r of reglas(leer('css/styles.css'))) {
    const mh = (declaraciones(r.cuerpo)['max-height'] || '').match(/^(\d+)vh$/);
    if (!mh) continue;
    for (const s of r.selectores) {
      if (!/modal|dlg/.test(s) || pantallaCompleta.has(s)) continue; // las de pantalla completa van sin tope (Fase 364)
      const esperado = 'calc(' + mh[1] + 'vh - ' + VAR + ')';
      if (!selectoresDelAviso((c) => declaraciones(c)['max-height'] === esperado).has(s)) faltan.push(s + ' → ' + esperado);
    }
  }
  assert.deepEqual(faltan, []);
  assert.match(AVISO, /#gd-modal\.gd-menu-lateral > #gd-tabs\{max-height:calc\(100dvh - var\(--gd-header-h,0px\) - 80px - var\(--version-nueva-alto,0px\)\)\}/);
  assert.match(AVISO, /\.on-layout\{min-height:calc\(100dvh - var\(--on-cab,76px\) - var\(--version-nueva-alto,0px\)\)\}/);
});

test('lo que ya iba abajo sube encima del aviso, y la página gana ese espacio al final', () => {
  assert.match(AVISO, /html\.version-nueva-visible body\{padding-bottom:var\(--version-nueva-alto,0px\)\}/);
  assert.match(AVISO, /html\.version-nueva-visible \.toast\{bottom:calc\(24px \+ var\(--version-nueva-alto,0px\)\)\}/);
  assert.match(AVISO, /html\.version-nueva-visible \.ver-como-banner\{bottom:calc\(16px \+ var\(--version-nueva-alto,0px\)\)\}/);
  assert.match(AVISO, /html\.version-nueva-visible\.ver-como-activo body\{padding-bottom:calc\(84px \+ var\(--version-nueva-alto,0px\)\)\}/);
  const celular = AVISO.slice(AVISO.indexOf('@media (max-width:600px)'));
  assert.match(celular, /\.ver-como-banner\{bottom:var\(--version-nueva-alto,0px\)\}/);
  assert.match(celular, /\.ver-como-activo body\{padding-bottom:calc\(64px \+ var\(--version-nueva-alto,0px\)\)\}/);
  // Los valores de siempre (styles.css) que estas reglas suben.
  const estilos = leer('css/styles.css');
  assert.match(estilos, /\.toast\{position:fixed;bottom:24px;/);
  assert.match(estilos, /\.ver-como-banner\{position:fixed;left:0;right:0;bottom:16px;/);
  assert.match(estilos, /html\.ver-como-activo body\{padding-bottom:84px\}/);
  assert.match(estilos, /html\.ver-como-activo body\{padding-bottom:64px\}/);
});

// Apps con Shadow DOM (HTML de Edwin): su hoja la generan scripts/... y no se toca; el ajuste va en un <style> DESPUÉS
// de esa hoja (mismo selector, gana el último), con la variable de <html>, que se hereda (sin aviso vale 0).
test('STA, Equidad y Televentas: sus capas fijas de abajo también terminan encima del aviso', () => {
  const apps = [
    { js: 'js/orlant-sta.js', css: 'css/orlant-sta-app.css', constante: 'STA_CSS_AVISO_VERSION', hoja: '_staHojaCss' },
    { js: 'js/orlant-equidad.js', css: 'css/orlant-equidad-app.css', constante: 'EQ_CSS_AVISO_VERSION', hoja: '_eqHojaCss' },
    { js: 'js/sura-televentas.js', css: 'css/sura-televentas-app.css', constante: 'STV_CSS_AVISO_VERSION', hoja: '_stvHojaCss' },
  ];
  for (const a of apps) {
    const src = leer(a.js);
    const m = src.match(new RegExp('var ' + a.constante + ' = ([\\s\\S]*?);\\n'));
    assert.ok(m, a.constante);
    const ajuste = vm.runInNewContext(m[1]);
    const ajustadas = new Map();
    for (const r of reglas(ajuste)) for (const s of r.selectores) ajustadas.set(s, r.cuerpo);
    for (const r of reglas(leer(a.css))) {
      if (declaraciones(r.cuerpo).position !== 'fixed') continue;
      const b = abajo(r.cuerpo);
      if (b === null || b === 'auto') continue; // tooltips y avisos de arriba
      for (const s of r.selectores) {
        assert.ok(ajustadas.has(s), a.css + ': ' + s + ' no termina encima del aviso');
        assert.ok(ajustadas.get(s).includes(VAR), s);
      }
    }
    // La hoja del Shadow DOM: el ajuste va después del <link> de la app.
    const ini = src.indexOf('function ' + a.hoja + '(');
    const fn = src.slice(ini, src.indexOf('\n}', ini) + 2);
    const ctx = { window: {}, STV_CSS_CARGANDO: '', [a.constante]: ajuste };
    const hoja = vm.runInNewContext(fn + '\n' + a.hoja + '()', ctx);
    assert.ok(hoja.indexOf('<style>' + ajuste + '</style>') > hoja.indexOf('<link'), a.hoja);
  }
});

// version-nueva.js con un DOM de mentira: mide el aviso, deja la variable ANTES que la clase (sin la variable, el
// bottom de las capas quedaría sin valor un instante) y vuelve a medir si el aviso cambia de alto.
function correrAviso({ conResizeObserver }) {
  const orden = [];
  const props = {};
  const clases = new Set();
  const enBody = [];
  const resize = [];
  let alto = 66.4;
  let observado = null;
  let alCambiar = null;
  const crear = () => ({
    setAttribute() {}, appendChild() {}, addEventListener() {},
    getBoundingClientRect: () => ({ height: alto }),
  });
  const document = {
    documentElement: {
      style: { setProperty: (k, v) => { orden.push('variable'); props[k] = v; } },
      classList: { add: (c) => { orden.push('clase'); clases.add(c); } },
    },
    body: { appendChild: (n) => enBody.push(n) },
    getElementById: (id) => enBody.find((n) => n.id === id) || null,
    createElement: crear,
    addEventListener() {},
  };
  const ctx = {
    document, setInterval() {}, module: { exports: {} },
    window: { addEventListener: (t, f) => { if (t === 'resize') resize.push(f); } },
  };
  if (conResizeObserver) ctx.ResizeObserver = class { constructor(cb) { alCambiar = cb; } observe(n) { observado = n; } };
  vm.createContext(ctx);
  vm.runInContext(leer('js/version-nueva.js'), ctx);
  ctx.versionNuevaAviso('1.363.3');
  return {
    orden, props, clases, enBody, resize,
    observado: () => observado,
    cambiarAlto: (h) => { alto = h; (alCambiar || resize[0])(); },
    otraVez: () => ctx.versionNuevaAviso('1.363.3'),
  };
}

test('version-nueva.js: reserva el alto real del aviso y lo sigue si cambia', () => {
  const r = correrAviso({ conResizeObserver: true });
  assert.equal(r.enBody.length, 1);
  assert.equal(r.enBody[0].className, 'version-nueva-aviso');
  assert.equal(r.props['--version-nueva-alto'], '67px', 'redondea hacia arriba');
  assert.ok(r.clases.has('version-nueva-visible'));
  assert.deepEqual(r.orden, ['variable', 'clase'], 'la variable va antes que la clase');
  assert.equal(r.observado(), r.enBody[0], 'observa el aviso');
  r.cambiarAlto(127.2); // 375 px: el texto pasa a varias líneas
  assert.equal(r.props['--version-nueva-alto'], '128px');
  r.otraVez();
  assert.equal(r.enBody.length, 1, 'un solo aviso');
});

test('version-nueva.js: sin ResizeObserver, vuelve a medir al cambiar el tamaño de la ventana', () => {
  const r = correrAviso({ conResizeObserver: false });
  assert.equal(r.props['--version-nueva-alto'], '67px');
  assert.equal(r.resize.length, 1);
  r.cambiarAlto(90);
  assert.equal(r.props['--version-nueva-alto'], '90px');
});
