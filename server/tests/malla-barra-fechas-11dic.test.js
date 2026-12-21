// malla-barra-fechas-11dic.test.js — pedido de Edwin (11/12/2026): los filtros de fecha de la Malla de turnos confundían
// («‹ Semana del… ›», «Ir al mes», «Semana del mes», «Copiar esta semana a» y «Festivos»). Queda una barra simple:
// Campaña + «‹ semana ›» + «Hoy» + una sola fecha. «Nuevo grupo», «Copiar a la semana siguiente» y «Festivos» quedan
// aparte, más discretos. Nada cambia en el servidor ni en los datos.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const idx = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(PUB, 'js', 'malla.js'), 'utf8');
const css = fs.readFileSync(path.join(PUB, 'css', 'styles.css'), 'utf8');
const L = require('../../public/js/malla-logic.js');
const malla = idx.slice(idx.indexOf('id="modal-malla"'), idx.indexOf('id="ml-puntualidad"')).replace(/<!--[\s\S]*?-->/g, ''); // sin comentarios
const barra = idx.slice(idx.indexOf('<div class="ml-barra">'), idx.indexOf('id="ml-vistas"'));
const acciones = idx.slice(idx.indexOf('id="ml-acciones"'), idx.indexOf('id="ml-festivos-admin"'));

test('la barra: Campaña, ‹ semana ›, Hoy y una sola fecha, en ese orden; sin «Ir al mes» ni «Semana del mes»', () => {
  const orden = ['id="ml-campana"', 'mallaMoverSemana(-1)', 'id="ml-semana-txt"', 'mallaMoverSemana(1)', 'id="ml-hoy-btn" data-onclick="mallaIrHoy()">Hoy</button>',
    '<label for="ml-fecha">Ir a la fecha</label><input type="date" id="ml-fecha" data-onchange="mallaIrAFecha()">'].map((x) => barra.indexOf(x));
  assert.ok(orden.every((i, k) => i > 0 && (k === 0 || i > orden[k - 1])), JSON.stringify(orden));
  for (const viejo of ['id="ml-mes"', 'id="ml-sem-sel"', 'id="ml-semanas-mes"', 'type="month"', 'Ir al mes', 'Semana del mes']) assert.ok(!malla.includes(viejo), viejo);
  for (const f of ['mallaElegirMes', 'mallaPintarSemanasMes', 'mallaElegirSemanaMes']) assert.ok(!js.includes(f), f);
});

test('las acciones van aparte y discretas: Nuevo grupo, Copiar a la semana siguiente y Festivos', () => {
  assert.match(acciones, /role="group" aria-label="Acciones de la semana"/);
  assert.equal((acciones.match(/class="ml-accion( hidden)?"/g) || []).length, 3);
  const orden = ['>+ Nuevo grupo</button>', '>Copiar a la semana siguiente</button>', '>Festivos</button>'].map((x) => acciones.indexOf(x));
  assert.ok(orden[0] > 0 && orden[0] < orden[1] && orden[1] < orden[2]);
  assert.ok(!idx.includes('id="ml-copiar-a"') && !idx.includes('Copiar esta semana a'), 'sin la lista de semanas para copiar');
  assert.match(css, /\.ml-accion\{min-height:32px;[^}]*background:var\(--btn-suave-bg\);color:var\(--btn-suave-fg\)/);
  assert.match(css, /\.ml-tab,\.ml-accion,\.ml-grupo-btns button\{min-height:44px\}/, 'en el celular, 44 px');
});

test('copiar siempre va a la semana siguiente de la que se ve, y el botón lo dice', () => {
  assert.match(js, /var hasta = mallaSumarSemanas\(_ml\.semana, 1\);/);
  assert.match(js, /'Copiar los grupos de esta semana a la ' \+ sig/);
  assert.equal(L.mallaSumarSemanas('2026-12-28', 1), '2027-01-04');
});

test('la fecha abre la semana de ese día y sigue a la semana que se ve', () => {
  global.mallaLunesDe = L.mallaLunesDe;
  const UI = require('../../public/js/malla.js');
  assert.equal(UI.mallaFechaDeSemana('2026-12-10', '2026-12-07'), '2026-12-10', 'el día elegido se queda si está en la semana');
  assert.equal(UI.mallaFechaDeSemana('2026-12-10', '2026-12-14'), '2026-12-14', 'con las flechas, el lunes de la nueva semana');
  assert.equal(UI.mallaFechaDeSemana('', '2026-12-07'), '2026-12-07');
  assert.equal(L.mallaLunesDe('2027-01-14'), '2027-01-11');
  assert.match(js, /function mallaIrAFecha\(\) \{\s*var lunes = mallaLunesDe\(/);
  assert.match(js, /function mallaIrHoy\(\) \{ if \(_ml\.actual && _ml\.semana !== _ml\.actual\)/);
});
