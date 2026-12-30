// inventario-nombres-pdf-30dic.test.js — pedido del usuario (30/12/2026): en el PDF de un acta, los nombres salían cortados en «Datos del agente» (solo se dibujaba el primer renglón). Ahora salen completos:
// si no caben en un renglón van en dos más pequeños, en la misma fila, y el resto de la hoja no se mueve. Con datos cortos el PDF es idéntico al de antes. Las actas guardadas no se tocan.
// Los archivos que se sirven, con una pantalla simulada (inventario-pantalla.js) y la librería de PDF de verdad. Personas y elementos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PUB, abrir: pantalla } = require('./inventario-pantalla.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');
const { jsPDF } = require('../../public/js/vendor/jspdf-4.2.1.umd.min.js');

const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
const HOY = lee('inventario-app.js'), ANTES = G.DATOS_APP.slice().reverse().reduce((t, [a, b]) => t.replace(b, () => a), HOY);
const CORTO = 'ANA INVENTADA RUIZ', LARGO = 'MARIA FERNANDA INVENTADA RESTREPO', MUY_LARGO = 'CARLOS ANDRES INVENTADO DEL NOMBRE MUY LARGO Y COMPUESTO', ANCHO = (215.9 - 32) / 2;
// La pantalla, con el dibujo de hoy (pdfActa) y el de antes de este cambio (pdfAntes), sacado de los mismos reemplazos del generador.
const p = pantalla({ agentes: [], actas: [] });
p.run('download=()=>{}'); p.run(ANTES.slice(ANTES.indexOf('function pdfActa('), ANTES.indexOf('\nfunction dlActa(')).replace('pdfActa', 'pdfAntes'));
const it = (i) => ({ key: 'e' + i + ':equipo', comp: 'equipo', elem: 'Monitor', codigo: String(30001 + i), desc: 'MARCA MODELO ' + i, serial: 'SN' + (4410 + i), eqCode: String(30001 + i), dir: i % 2 ? 'recibe' : 'devuelve' });
const acta = (tipo, nombre, n = 2, mas) => ({ id: 'a', numero: 'ACT-2026-0040', tipo, fecha: '2026-12-30', agenteId: 'g', nombre, cedula: '900001', operacion: 'Infondo', sede: 'Jerico', entrega: 'Sistemas', tecnico: 'Taller', obs: 'Puesto 12', motivo: 'Se dañó', items: Array.from({ length: n }, (_, i) => it(i)), creada: '2026-12-30T08:00', generadaEn: '2026-12-30T08:01', firmada: null, ...mas });
// Lo que dibuja: cada texto (dónde, qué letra, qué renglones) y cada cuadro.
function hoja(a, con = 'pdfActa') {
  const T = [], C = []; let d = null;
  p.run('window').jspdf = { jsPDF: function (o) { d = new jsPDF(o); const { text, rect } = d; d.text = (t, x, y, ...z) => { T.push({ pag: d.getCurrentPageInfo().pageNumber, x, y, letra: d.getFontSize(), l: [].concat(t), ancho: Math.max(...[].concat(t).map((r) => d.getTextWidth(r))) }); return text.call(d, t, x, y, ...z); }; d.rect = (x, y, w, h, e) => { if (!e) C.push({ x, y, w, h }); return rect.call(d, x, y, w, h, e); }; return d; } };
  p.run('window').ACTA_X = a; p.run(con + '(ACTA_X)');
  const dato = (r) => { const i = T.findIndex((t) => t.l[0] === r); return { ...T[i + 1], rotulo: T[i], caja: C.find((c) => Math.abs(c.x + 3 - T[i].x) < 0.01 && c.y < T[i].y && c.y + c.h > T[i].y) }; };
  return { T, dato, hojas: d.getNumberOfPages(), pdf: Buffer.from(d.output('arraybuffer')).toString('latin1').replace(/\/CreationDate \([^)]*\)/, '').replace(/\/ID \[[^\]]*\]/, '') };
}
const TIPOS = ['entrega', 'devolucion', 'cambio', 'reparacion', 'retorno'], dentro = (x) => x.y - x.letra * 0.2535 >= x.caja.y + 0.5 && x.y + (x.l.length - 1) * x.letra * 0.4057 <= x.caja.y + x.caja.h - 0.5;

test('el nombre sale completo, dentro de su cuadro, en todos los tipos de acta', () => {
  for (const tipo of TIPOS) for (const n of [CORTO, LARGO, MUY_LARGO]) {
    const h = hoja(acta(tipo, n)), x = h.dato('NOMBRE'), c = h.dato('CÉDULA'); assert.equal(x.l.join(' '), n, tipo); assert.equal(x.l.length, n === CORTO ? 1 : 2); assert.equal(x.letra, n === CORTO ? 10 : 8.5);
    assert.ok(x.ancho <= ANCHO - 32, 'no se sale a lo ancho'); assert.ok(dentro(x), 'ni a lo alto'); assert.equal(x.caja.h, 8, 'la fila no crece'); assert.deepEqual([c.l, c.letra, c.caja.y, c.caja.h], [['900001'], 10, x.caja.y, 8]);
  }
  assert.equal(hoja(acta('entrega', LARGO), 'pdfAntes').dato('NOMBRE').l.join(' '), 'MARIA FERNANDA INVENTADA', 'antes se cortaba');
});

test('con datos cortos el PDF es idéntico al de antes; con un nombre largo solo cambia ese dato: mismas hojas y todo lo demás en su sitio', () => {
  const unica = { todo: true, cubre: ['z0', 'z1', 'z2', 'z3', 'z4'] }; p.run('window').Z = unica.cubre.map((id, i) => ({ id, tipo: 'entrega', numero: 'ACT-2026-004' + (i + 1), fecha: '2026-12-0' + (i + 1), items: [it(i)] })); p.run('DB.actas=Z');
  const casos = TIPOS.flatMap((t) => [1, 5, 12].map((n) => [t, n])).concat([['malo', 1], ['baja', 2], ['entrega', 5, unica]]);
  for (const [tipo, n, mas] of casos) {
    const sin = tipo === 'malo' || tipo === 'baja', corta = acta(tipo, sin ? '' : CORTO, n, mas); assert.ok(hoja(corta).pdf === hoja(corta, 'pdfAntes').pdf, `${tipo} ${n}`); if (sin) continue;
    for (const nombre of [LARGO, MUY_LARGO]) {
      const a = acta(tipo, nombre, n, mas), hoy = hoja(a), ayer = hoja(a, 'pdfAntes'), i = hoy.T.findIndex((t) => t.l[0] === 'NOMBRE') + 1; assert.equal(hoy.hojas, ayer.hojas, `${tipo} ${n}: las mismas hojas`);
      const resto = (h) => JSON.stringify(h.T.filter((_, k) => k !== i).map((t) => [t.pag, t.x.toFixed(3), t.y.toFixed(3), t.letra, t.l])); assert.ok(resto(hoy) === resto(ayer), `${tipo} ${n}: el resto de la hoja no se mueve`);
    }
  }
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
  assert.deepEqual(['TÉCNICO', 'MOTIVO'].map((r) => h.dato(r).l.join(' ')), [tecnico, motivo]); assert.ok(dentro(h.dato('MOTIVO')) && dentro(h.dato('TÉCNICO'))); assert.equal(h.hojas, hoja(a, 'pdfAntes').hojas);
});

test('bajar el PDF no cambia el acta guardada: ni sus datos ni el estado', () => {
  for (const firmada of [null, { fileId: 'f1', fileName: 'firmada.pdf', size: 300, fecha: '2026-12-30T09:00' }]) { const a = acta('entrega', LARGO, 3, { firmada }), antes = JSON.stringify(a); p.run('window').Z = [a]; p.run('DB.actas=Z'); const db = p.run('JSON.stringify(DB)'); hoja(a); assert.equal(JSON.stringify(a), antes); assert.equal(p.run('JSON.stringify(DB)'), db); }
});

test('el generador: cada cambio está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  let t = HOY; for (const [a, b] of G.DATOS_APP.slice().reverse()) { assert.equal(t.split(b).length, 2, b.slice(0, 80)); t = t.replace(b, () => a); }
  assert.ok(t === ANTES && G.conRevision(ANTES, G.DATOS_APP) === HOY);
});
