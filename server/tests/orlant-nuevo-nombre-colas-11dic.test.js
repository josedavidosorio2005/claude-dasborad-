// orlant-nuevo-nombre-colas-11dic.test.js — auditoría del ORLANT nuevo (11/12/2026): tres colas de WhatsApp sin nombre
// fijo salían como «Whatsapp Pautas», «Whatsapp Tinnitus» y «Whatsapp Vestibular», y las demás como «WhatsApp …». Ahora
// todas dicen «WhatsApp». Solo cambia lo que se muestra: el filtro sigue usando el nombre guardado de la cola.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../../public/js/orlant-nuevo-logic.js');

test('las colas sin nombre fijo dicen «WhatsApp», no «Whatsapp»', () => {
  assert.equal(L.onNombreCola('WHATSAPP PAUTAS'), 'WhatsApp Pautas');
  assert.equal(L.onNombreCola('WHATSAPP TINNITUS'), 'WhatsApp Tinnitus');
  assert.equal(L.onNombreCola('Whatsapp Vestibular'), 'WhatsApp Vestibular');
  assert.equal(L.onNombreLinea('whatsapp vestibular', 'wpp'), 'WhatsApp Vestibular');
});

test('las colas con nombre fijo, las que no son de WhatsApp y las vacías no cambian', () => {
  assert.equal(L.onNombreCola('WHATSAPP ORLANT 3P'), 'WhatsApp 3P');
  assert.equal(L.onNombreCola('WHATSAPP AUDIFONOS'), 'WhatsApp Audífonos');
  assert.equal(L.onNombreCola('CONFIRMACIONES'), 'Confirmaciones');
  assert.equal(L.onNombreCola('COLA NUEVA'), 'Cola Nueva');
  assert.equal(L.onNombreCola('WHATSAPPX OTRO'), 'Whatsappx Otro', 'solo la palabra completa');
  assert.equal(L.onNombreCola(null), '');
});

test('el filtro de colas sigue con el nombre guardado (solo cambia el texto que se ve)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-nuevo.js'), 'utf8');
  assert.match(src, /data-on-linea="' \+ _onEsc\(s\) \+ '"/);
  assert.match(src, /_onEsc\(onNombreLinea\(s, _on\.canal\)\)/);
});
