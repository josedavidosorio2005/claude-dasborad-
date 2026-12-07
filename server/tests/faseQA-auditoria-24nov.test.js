// faseQA-auditoria-24nov.test.js — Auditoría de diseño y bugs del 24/11 (local, datos inventados).
// Cada arreglo de prioridad alta o media tiene su prueba aquí.
'use strict';
process.env.TZ = 'UTC'; // como el servidor de producción (Docker en UTC)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const CSS = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'styles.css'), 'utf8');
const regla = (sel) => { const i = CSS.indexOf(sel + '{'); assert.ok(i >= 0, 'falta la regla ' + sel); return CSS.slice(i, CSS.indexOf('}', i)); };
// Contraste WCAG entre dos colores #rrggbb.
function contraste(a, b) {
  const l = (h) => { const [r, g, bl] = [1, 3, 5].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
}
// Valor de un token en claro (primer :root) y en oscuro (:root[data-theme="dark"]).
function token(nombre, oscuro) {
  const ini = oscuro ? CSS.indexOf(':root[data-theme="dark"]') : CSS.indexOf(':root');
  const bloque = CSS.slice(ini, CSS.indexOf('\n}', ini));
  const m = bloque.match(new RegExp('--' + nombre + ':\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b'));
  if (m) return '#' + (m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]).toLowerCase();
  assert.ok(oscuro, 'token ' + nombre);
  return token(nombre, false); // no cambia en oscuro
}

test('Malla del supervisor: entrada y salida de 44 px en el celular (como las pausas)', () => {
  assert.ok(CSS.includes('.ml-tabla-dia input[type="time"],.ml-tabla input[type="time"]{min-height:44px}')); // 26/11: el cuadro único
});

test('Calidad (Calificar y Calidad de encuestas): selectores de campaña y de mes de 44 px en el celular', () => {
  assert.ok(CSS.includes('@media (max-width:768px){#cal-campana-sel,#cal-mes-sel{min-height:44px}}'));
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'index.html'), 'utf8');
  for (const id of ['cal-campana-sel', 'cal-mes-sel']) assert.ok(!new RegExp('id="' + id + '"[^>]*style="[^"]*(height|min-height)\s*:').test(html), id + ' sin alto fijo en línea que gane al CSS');
});

test('Portal Asesor: la insignia de monitoreos nuevos pasa AA también en oscuro', () => {
  assert.ok(CSS.includes('[data-theme="dark"] .asesor-badge-nuevos{background:var(--c-danger-bg);color:var(--c-danger-dark);border:1px solid var(--c-danger-dark)}'));
  assert.ok(contraste(token('c-danger-dark', false), '#ffffff') >= 4.5, 'claro: blanco sobre rojo');
  assert.ok(contraste(token('c-danger-dark', true), token('c-danger-bg', true)) >= 4.5, 'oscuro: rojo claro sobre fondo rojo oscuro');
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'index.html'), 'utf8');
  assert.ok(!/id="asesor-menu-calidad-badge"[^>]*style=/.test(html), 'sin estilo en línea que gane al tema oscuro');
});
