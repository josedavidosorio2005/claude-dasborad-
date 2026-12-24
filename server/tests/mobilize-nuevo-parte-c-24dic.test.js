// mobilize-nuevo-parte-c-24dic.test.js — MOBILIZE nuevo, parte 3 (docs/plan-mobilize-nuevo.md): Tipificación (solo llamadas) y Encuesta, solo para el
// administrador. Con los mismos datos INVENTADOS corre el tablero de siempre y el nuevo (helpers/mobilize-comparar-c.js) y compara cada cifra por mes, con
// meses juntos y salteados y con cada filtro. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparadorC = require('./helpers/mobilize-comparar-c');
const { CONFIGS } = require('../dashboard-config-seed');
const { plano, num, texto } = comparadorC;

const C = 'MOBILIZE', LAYOUT = CONFIGS.find((c) => c.cliente === C).layout;
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
// Julio: solo salida. Octubre: tipificación sin encuestas. Diciembre: a medias.
const MESES = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], AS = ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'], SK = ['SKILL SAC', 'Skill Key Account'], TEL = '3009998877';
const dia = (m, d) => m + '-' + String(d).padStart(2, '0');
let admin, X;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body)); return r.body; };
async function cuenta(rol, perms) {
  const user = 'mob24c_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234');
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, unicaDia, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,'1',1,'x')");
  const E = db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, connId, hora, telefono, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'10:15',?,'','-','x')");
  MESES.forEach((m, j) => {
    const tope = m === '2026-12' ? 19 : 28;
    if (j) for (let k = 0; k < 83 + j * 11; k++) T.run(C, 'LLAMADAS', AS[(k + j) % 3], dia(m, 1 + (k * 3 + j) % tope), 'Motivo_inventado_' + ((k * k + j) % (j === 1 ? 7 : 23)), SK[k % 4 ? 0 : 1], 'inbound'); // agosto cabe en la torta; los demás traen «Otras»
    for (let k = 0; k < 37 + j * 5; k++) T.run(C, 'LLAMADAS', AS[k % 3], dia(m, 1 + (k * 5 + j) % tope), k % 3 ? 'Gestión_exitosa' : 'Cliente_no_contesta', k % 4 ? '-' : 'LLAMADAS DE SALIDA', 'outbound_ma');
    for (let k = 0; k < j; k++) T.run(C, 'LLAMADAS', AS[0], dia(m, 3 + k), 'Interna', '-', 'otro');
    T.run(C, 'WHATSAPP', AS[0], dia(m, 2), 'Chat_que_no_cuenta', SK[0], 'inbound'); // WhatsApp: no cuenta
    if (j && m !== '2026-10') for (let k = 0; k < 41 + j * 6; k++) {
      const nada = k % 5 === 0;
      E.run(C, dia(m, m === '2026-08' ? 19 + k % 12 : 1 + (k * 3) % tope), AS[(k + j) % 3], SK[k % 6 ? 0 : 1], nada ? null : (k * 7 + j) % 11, nada || k % 7 === 0 ? null : 1 + (k + j) % 5, nada || k % 4 === 0 ? null : 1 + k % 2, nada || k % 3 === 0 ? null : 1 + (k * 2) % 5, k % 4 === 1 ? 'Comentario inventado <b>' + m + '</b> n.º ' + k + ' & «más»' : '', k % 9 ? "'" + '1700' + j + k : '', TEL);
    }
  });
  E.run(C, '2026-11-04', 'PRUEBAS', SK[0], 10, 5, 1, 5, 'No debe salir', 'x1', TEL); // la cuenta «Pruebas»: no cuenta
  // Otra campaña: nunca sale.
  for (let k = 0; k < 9; k++) T.run('SURA', 'LLAMADAS', 'OTRA ASESORA', '2026-08-03', 'De otra campaña', SK[0], 'inbound'); E.run('SURA', '2026-08-20', 'OTRA ASESORA', SK[0], 0, 1, 2, 1, 'De otra campaña', 'x2', TEL);
  X = comparadorC({ pedir: (u) => get(u), periodos: MESES, panel: LAYOUT.tabs.find((t) => t.key === 'tipificacion').panels[0] });
});

// Todos, cada mes, dos seguidos, dos salteados, tres salteados y casi todos.
const ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-08', '2026-09'], ['2026-08', '2026-11'], ['2026-07', '2026-09', '2026-12'], MESES.slice(1)];
const que = (f) => JSON.stringify(f);

test('Tipificación: la torta, la «Distribución», las tres tarjetas y la hoja de Exportar son las de siempre, con cada mes y filtro', async () => {
  let n = 0, conOtras = 0, vacias = 0;
  for (const meses of ELEGIDOS) for (const agente of ['', AS[1]]) for (const skill of ['', SK[1], 'LLAMADAS DE SALIDA']) for (const tipo of ['', 'inbound', 'outbound_ma', 'otro']) {
    const f = { meses, agente, skill, tipo }, V = await X.viejaTipificacion(f), U = await X.nuevaTipificacion(f);
    assert.deepEqual(U.tarjetas, V.tarjetas, que(f)); assert.deepEqual(U.lista, V.lista, que(f)); assert.equal(U.total, V.total, que(f)); assert.deepEqual(U.hojas, V.hojas, que(f)); n++;
    if (/on-mot-otros"/.test(U.html)) conOtras++; if (!U.total) vacias++; else assert.equal(U.lista.reduce((s, x) => s + num(x[1]), 0), U.total, que(f));
    assert.doesNotMatch(U.html, /NaN|undefined|null|De otra campaña|Chat_que_no|Chat que no/, que(f));
  }
  assert.ok(n === 264 && conOtras > 20 && vacias > 10, [n, conOtras, vacias].join());
});

test('Encuesta: las cuatro preguntas, el NPS, los comentarios y las hojas de Exportar son los de siempre, con cada mes, skill y asesor', async () => {
  let n = 0, vacias = 0, sinMes = 0, conNps = 0;
  for (const meses of ELEGIDOS) for (const skill of ['', ...SK]) for (const agente of ['', AS[0]]) for (const vista of ['', 'nps']) {
    const f = { meses, skill, agente, vista }, V = await X.viejaEncuesta(f), U = await X.nuevaEncuesta(f);
    if (V.vacio) { assert.ok(U.vacio, que(f)); sinMes++; continue; }
    assert.deepEqual(U.comentarios, V.comentarios, que(f)); assert.deepEqual(U.hojas, V.hojas, que(f)); n++;
    if (!num(V.total)) { assert.equal(U.total, V.total); vacias++; continue; } // sin encuestas: el de siempre dibuja cuatro gráficas en 0; el nuevo solo lo dice
    assert.equal(num(U.total), num(V.total), que(f)); assert.deepEqual(U.preguntas, V.preguntas, que(f)); assert.equal(U.monitoreo, V.monitoreo); assert.equal(U.monitoreo, 4);
    for (const q of Object.values(U.preguntas)) if (!q.pct) assert.equal(Object.values(q.valores).reduce((s, x) => s + x, 0), num(q.pie.split('·')[0]), que(f));
    if (vista) { assert.match(U.preguntas.q1.nps, /^NPS \(promotores − detractores\) -?[\d,]+NPS = /); conNps++; } else assert.equal(U.preguntas.q1.nps, '');
    assert.doesNotMatch(U.html, /NaN|undefined|null|De otra campaña|No debe salir/, que(f)); assert.ok(!U.html.includes(TEL) && !JSON.stringify(U.hojas).includes(TEL), 'nunca el teléfono');
  }
  assert.ok(n > 80 && sinMes === 24 && conNps > 30, [n, vacias, sinMes, conNps].join());
});
