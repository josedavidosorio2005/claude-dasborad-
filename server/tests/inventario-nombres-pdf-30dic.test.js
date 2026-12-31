// inventario-nombres-pdf-30dic.test.js — pedido del usuario (30/12/2026): en el PDF de un acta, los nombres salían cortados en «Datos del agente» (solo se dibujaba el primer renglón). Ahora salen completos:
// si no caben en un renglón van en dos más pequeños, en la misma fila, y el resto de la hoja no se mueve. Las actas guardadas no se tocan. La hoja vive en inventario-acta.js, que usan el navegador y el servidor
// (docs/pendientes.md, punto 68): al pasarla ahí se comparó con la de producción en 336 actas inventadas, letra por letra, y salió igual.
// Los archivos que se sirven, con una pantalla simulada (inventario-pantalla.js) y la librería de PDF de verdad. Personas y elementos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PUB, abrir: pantalla } = require('./inventario-pantalla.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');
const { jsPDF } = require('../../public/js/vendor/jspdf-4.2.1.umd.min.js');

const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
const CORTO = 'ANA INVENTADA RUIZ', LARGO = 'MARIA FERNANDA INVENTADA RESTREPO', MUY_LARGO = 'CARLOS ANDRES INVENTADO DEL NOMBRE MUY LARGO Y COMPUESTO', ANCHO = (215.9 - 32) / 2;
// La huella de la hoja de siempre (sin firma pedida ni hecha en SinCo), en los casos de abajo. Si la hoja cambia a propósito, se pone aquí la nueva.
const HUELLA = '36bf9e32bf2f8765800ecaa639db758bb8d47d10ae461926e992af3e304fd4fd';
const p = pantalla({ agentes: [], actas: [] });
p.run('download=()=>{}');
const it = (i) => ({ key: 'e' + i + ':equipo', comp: 'equipo', elem: 'Monitor', codigo: String(30001 + i), desc: 'MARCA MODELO ' + i, serial: 'SN' + (4410 + i), eqCode: String(30001 + i), dir: i % 2 ? 'recibe' : 'devuelve' });
const acta = (tipo, nombre, n = 2, mas) => ({ id: 'a', numero: 'ACT-2026-0040', tipo, fecha: '2026-12-30', agenteId: 'g', nombre, cedula: '900001', operacion: 'Infondo', sede: 'Jerico', entrega: 'Sistemas', tecnico: 'Taller', obs: 'Puesto 12', motivo: 'Se dañó', items: Array.from({ length: n }, (_, i) => it(i)), creada: '2026-12-30T08:00', generadaEn: '2026-12-30T08:01', firmada: null, ...mas });
// Lo que dibuja: cada texto (dónde, qué letra, qué renglones) y cada cuadro.
function hoja(a) {
  const T = [], C = []; let d = null;
  p.run('window').jspdf = { jsPDF: function (o) { d = new jsPDF(o); const { text, rect } = d; d.text = (t, x, y, ...z) => { T.push({ pag: d.getCurrentPageInfo().pageNumber, x, y, letra: d.getFontSize(), l: [].concat(t), ancho: Math.max(...[].concat(t).map((r) => d.getTextWidth(r))) }); return text.call(d, t, x, y, ...z); }; d.rect = (x, y, w, h, e) => { if (!e) C.push({ x, y, w, h }); return rect.call(d, x, y, w, h, e); }; return d; } };
  p.run('window').ACTA_X = a; p.run('pdfActa(ACTA_X)');
  const dato = (r) => { const i = T.findIndex((t) => t.l[0] === r); return { ...T[i + 1], rotulo: T[i], caja: C.find((c) => Math.abs(c.x + 3 - T[i].x) < 0.01 && c.y < T[i].y && c.y + c.h > T[i].y) }; };
  return { T, dato, hojas: d.getNumberOfPages(), pdf: Buffer.from(d.output('arraybuffer')).toString('latin1').replace(/\/CreationDate \([^)]*\)/, '').replace(/\/ID \[[^\]]*\]/, '') };
}
const TIPOS = ['entrega', 'devolucion', 'cambio', 'reparacion', 'retorno'], dentro = (x) => x.y - x.letra * 0.2535 >= x.caja.y + 0.5 && x.y + (x.l.length - 1) * x.letra * 0.4057 <= x.caja.y + x.caja.h - 0.5;

test('el nombre sale completo, dentro de su cuadro, en todos los tipos de acta', () => {
  for (const tipo of TIPOS) for (const n of [CORTO, LARGO, MUY_LARGO]) {
    const h = hoja(acta(tipo, n)), x = h.dato('NOMBRE'), c = h.dato('CÉDULA'); assert.equal(x.l.join(' '), n, tipo); assert.equal(x.l.length, n === CORTO ? 1 : 2); assert.equal(x.letra, n === CORTO ? 10 : 8.5);
    assert.ok(x.ancho <= ANCHO - 32, 'no se sale a lo ancho'); assert.ok(dentro(x), 'ni a lo alto'); assert.equal(x.caja.h, 8, 'la fila no crece'); assert.deepEqual([c.l, c.letra, c.caja.y, c.caja.h], [['900001'], 10, x.caja.y, 8]);
  }
});

test('la hoja de siempre no cambia: cada tipo de acta, con datos cortos y largos, una o varias hojas, y «Una sola acta con todo»', () => {
  const unica = { todo: true, cubre: ['z0', 'z1', 'z2', 'z3', 'z4'] }; p.run('window').Z = unica.cubre.map((id, i) => ({ id, tipo: 'entrega', numero: 'ACT-2026-004' + (i + 1), fecha: '2026-12-0' + (i + 1), items: [it(i)] })); p.run('DB.actas=Z');
  const H = crypto.createHash('sha256'), casos = TIPOS.flatMap((t) => [1, 5, 12].map((n) => [t, n])).concat([['malo', 1], ['baja', 2], ['entrega', 5, unica]]);
  for (const [tipo, n, mas] of casos) for (const nombre of tipo === 'malo' || tipo === 'baja' ? [''] : [CORTO, LARGO, MUY_LARGO]) H.update(hoja(acta(tipo, nombre, n, mas)).pdf);
  assert.equal(H.digest('hex'), HUELLA);
});

test('la operación y la sede también salen completas; con tres renglones o más la fila crece y nada se monta', () => {
  const op = 'OPERACION INVENTADA DE NOMBRE LARGO PARA PROBAR', sede = 'SEDE INVENTADA '.repeat(9).trim(), h = hoja(acta('entrega', MUY_LARGO + ' DE LA PRUEBA Y ' + MUY_LARGO, 2, { operacion: op, sede }));
  const n = h.dato('NOMBRE'), c = h.dato('CÉDULA'), o = h.dato('OPERACIÓN'), s = h.dato('SEDE'); assert.deepEqual([n, o, s].map((x) => x.l.join(' ')), [MUY_LARGO + ' DE LA PRUEBA Y ' + MUY_LARGO, op, sede]);
  for (const x of [n, c, o, s]) assert.ok(dentro(x) && x.ancho <= ANCHO - 32); assert.ok(n.l.length >= 3 && s.l.length >= 3 && n.caja.h > 8 && s.caja.h > 8);
  assert.deepEqual([c.caja.y, c.caja.h, s.caja.y, s.caja.h], [n.caja.y, n.caja.h, o.caja.y, o.caja.h], 'los dos cuadros de una fila, parejos'); assert.ok(Math.abs(o.caja.y - n.caja.y - n.caja.h) < 1e-6, 'la fila de abajo empieza donde termina la de arriba');
  assert.ok(h.T.find((t) => t.l[0] === '#').y > s.caja.y + s.caja.h + 6, 'y la tabla, después');
});

test('el cuadro «Reparación» usa el mismo dibujo: el técnico y el motivo también salen completos', () => {
  const tecnico = 'Taller inventado de reparación de equipos de cómputo', motivo = 'No enciende. Se probó con otro cable y otra fuente, y sigue igual.', a = acta('reparacion', CORTO, 2, { tecnico, motivo }), h = hoja(a);
  assert.deepEqual(['TÉCNICO', 'MOTIVO'].map((r) => h.dato(r).l.join(' ')), [tecnico, motivo]); assert.ok(dentro(h.dato('MOTIVO')) && dentro(h.dato('TÉCNICO'))); assert.equal(h.hojas, 2);
});

test('bajar el PDF no cambia el acta guardada: ni sus datos ni el estado', () => {
  for (const firmada of [null, { fileId: 'f1', fileName: 'firmada.pdf', size: 300, fecha: '2026-12-30T09:00' }]) { const a = acta('entrega', LARGO, 3, { firmada }), antes = JSON.stringify(a); p.run('window').Z = [a]; p.run('DB.actas=Z'); const db = p.run('JSON.stringify(DB)'); hoja(a); assert.equal(JSON.stringify(a), antes); assert.equal(p.run('JSON.stringify(DB)'), db); }
});

test('el generador deja la hoja en inventario-acta.js; si en otro HTML de Edwin cambia, avisa en vez de perder el cambio', () => {
  const app = lee('inventario-app.js'); for (const [, , , nuevo] of G.HOJA) assert.equal(app.split(nuevo).length, 2, nuevo.slice(0, 60));
  assert.throws(() => G.conHoja("const ACTA_T={entrega:{t:'Otra'}};\nconst actaSt=a=>a;"), /cambió la hoja de las actas/);
});
