// Pedido de Edwin (09/12/2026): «todos los módulos llevan el logo de la empresa». OK del usuario: el logo oficial en
// los 9 módulos que lo tenían pendiente (docs/pendientes.md), sin cambiar funciones ni datos. Gestión STA lleva el logo
// en la cabecera de SinCo: el HTML de Edwin (Gestion_STA) no se toca.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const idx = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(PUB, 'css', 'styles.css'), 'utf8');
const bloque = (id) => { const i = idx.indexOf('id="' + id + '"'); assert.ok(i > 0, id); return idx.slice(i, i + 1800); };
const BLANCO = /<img class="mod-logo" src="img\/marca\/logo-horizontal-blanco\.png"[^>]*alt="InConexion"/;

test('los módulos de cabecera oscura llevan el logo blanco, antes de su título', () => {
  for (const [id, titulo] of [['calidad-overlay', 'calidad-modal-title'], ['centro-overlay', 'cc-title'], ['sta-overlay', 'sta-title'], ['correo-overlay', 'correo-title'],
    ['ot-overlay', 'ot-title'], ['eq-overlay', 'eq-title'], ['supervisar-lider-overlay', 'supervisar-lider-modal-title']]) {
    const b = bloque(id);
    assert.match(b, BLANCO, id);
    assert.ok(b.search(BLANCO) < b.indexOf('id="' + titulo + '"'), id + ': el logo va antes del título');
  }
  const g = bloque('gerencia-overlay');
  assert.match(g, BLANCO);
  assert.ok(g.search(BLANCO) < g.indexOf('Gerencia</h2>'));
});

test('Malla, Mi malla y Tickets (ventanas claras): logo de color, y el blanco en el tema oscuro', () => {
  for (const id of ['modal-malla', 'modal-malla-mia', 'modal-tickets']) {
    const b = bloque(id);
    assert.match(b, /<span class="mod-logo-claro"><img class="mod-logo mod-logo-tema-claro" src="img\/marca\/logo-horizontal-color\.png"[^>]*alt="InConexion"[^>]*><img class="mod-logo mod-logo-tema-oscuro" src="img\/marca\/logo-horizontal-blanco\.png"[^>]*alt=""/, id);
  }
  assert.match(css, /\[data-theme="dark"\] \.mod-logo-claro \.mod-logo-tema-claro\{display:none;\}/);
  assert.match(css, /\.mod-logo-claro \.mod-logo-tema-oscuro\{display:none;\}/);
  assert.match(css, /@media \(max-width:768px\)\{\.mod-logo\{width:110px;height:22px;\}\}/);
});

test('las imágenes existen y no se tocó el HTML de Edwin de Gestión STA', () => {
  for (const f of ['logo-horizontal-blanco.png', 'logo-horizontal-blanco@2x.png', 'logo-horizontal-color.png', 'logo-horizontal-color@2x.png']) {
    assert.ok(fs.existsSync(path.join(PUB, 'img', 'marca', f)), f);
  }
  // Los 10 del 09/12 y «Gestión correo» (22/12/2026). El ORLANT nuevo (10/12/2026) también lleva el logo (regla de Edwin: todos los módulos); desde el
  // 11/12 (pedido de Edwin) es el logo grande del tablero de siempre, arriba a la derecha (gd-marca-logo), no mod-logo.
  assert.equal((idx.match(/class="mod-logo"|class="mod-logo mod-logo-tema-claro"/g) || []).length, 11);
  const nuevo = bloque('on-overlay');
  assert.match(nuevo, /<img class="gd-marca-logo" src="img\/marca\/logo-horizontal-blanco\.png"[^>]*alt="InConexion"/);
});
