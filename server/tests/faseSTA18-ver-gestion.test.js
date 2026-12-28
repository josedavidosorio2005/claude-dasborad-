// faseSTA18-ver-gestion.test.js — Fase STA18 (pedido de Edwin, 30/11/2026): «Última codificación» y el ojo «Ver
// gestión» en la bandeja de la asesora, en «Casos pendientes por agente» y en Gestionados. El estado trae en cada caso
// _ng (cuántas gestiones tiene en sta_gestiones) y _ult (la última); el ojo abre el historial con un resumen tipo
// «2 × No contesta». Todo por el generador (scripts/orlant/generar-sta.js), nunca el HTML de Edwin. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');

const RAIZ = path.join(__dirname, '..', '..');
const GEN = fs.readFileSync(path.join(RAIZ, 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
const APP = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let sup, tA, tB, idA, idB;
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)`)
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERV INVENTADO' });
const asignarA = (id, n) => db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = ?").run(id, n);
function funcionDe(src, nombre) {
  let i = src.indexOf('function ' + nombre + '(');
  assert.ok(i >= 0, nombre);
  if (src.slice(i - 6, i) === 'async ') i -= 6;
  return src.slice(i, src.indexOf('\n}', i) + 2);
}

before(async () => {
  crear('sta18_sup', 'Líder Inventada STA18', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('sta18_a', 'Asesora Inventada A18', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('sta18_b', 'Asesora Inventada B18', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA, tB] = await Promise.all(['sta18_sup', 'sta18_a', 'sta18_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base18.xlsx', columnas: STA.CAMPOS, filas: [fila('G18-1'), fila('G18-2')] })).status, 200);
});

test('el estado trae cuántas gestiones tiene cada caso y la última; la asesora, solo de sus casos', async () => {
  asignarA(idA, 'G18-1');
  assert.equal((await request(app).post(B + '/casos/G18-1/codificar').set(H(tA)).send({ tipi: 'No contesta', obs: 'Primera inventada' })).status, 200);
  assert.equal((await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ numeros: ['G18-1'] })).status, 200);
  asignarA(idB, 'G18-1'); // vuelve a la bandeja de otra asesora, pendiente, con su historial
  asignarA(idA, 'G18-2');

  const s = (await request(app).get(B + '/estado').set(H(sup))).body;
  const c1 = s.casos.find((c) => c._id === 'G18-1'), c2 = s.casos.find((c) => c._id === 'G18-2');
  assert.equal(c1._estado, 'pendiente');
  assert.equal(c1._ng, 1);
  assert.equal(c1._ult.tipi, 'No contesta');
  assert.match(c1._ult.fg, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.deepEqual([c2._ng, c2._ult], [0, null]);

  const b = (await request(app).get(B + '/estado').set(H(tB))).body;
  assert.equal(b.vista, 'asesor');
  const enB = b.casos.find((c) => c._id === 'G18-1');
  assert.deepEqual([enB._ng, enB._ult.tipi], [1, 'No contesta'], 'la asesora ve el historial del caso en su bandeja');
  assert.ok(!b.casos.some((c) => c._id === 'G18-2'), 'no ve casos de otra');
  // Y puede abrirlo (ruta de la Fase STA17): ve la gestión anterior, con la asesora que la hizo.
  const g = await request(app).get(B + '/casos/G18-1/gestiones').set(H(tB));
  assert.equal(g.status, 200);
  assert.deepEqual(g.body.gestiones.map((x) => [x.tipi, x.asesora]), [['No contesta', 'Asesora Inventada A18']]);
  assert.equal((await request(app).get(B + '/casos/G18-1/gestiones').set(H(tA))).status, 403, 'ya no es de su bandeja');
});

test('tablas: «Última codificación» en la bandeja y en pendientes por agente; «Ver gestión» en Gestionados', () => {
  assert.ok(APP.includes('<thead><tr><th></th><th>Última codificación</th>${S.columnas.map('), 'bandeja');
  assert.ok(APP.includes('Codificar</button></td><td>${ultimaCod(c)}</td>'), 'bandeja, fila');
  assert.ok(APP.includes('<th>Numero Autorizacion</th><th>Última codificación</th><th>Entidad</th>'), 'pendientes por agente');
  assert.ok(APP.includes("<td>${ultimaCod(c)}</td><td>${esc(c['Entidad'])}</td><td>${esc(c['Servicio'])}</td>"), 'pendientes, fila');
  assert.ok(APP.includes('<th>Agente</th><th>Ver gestión</th></tr></thead>'), 'gestionados');
  assert.ok(APP.includes('<td>${botonOjo(c)}</td></tr>'), 'gestionados, fila');
  assert.ok(APP.includes('onclick="STAapp.verGestion(${jsArg(id)})"'), 'el ojo pasa el número como texto JSON (jsArg)');
  assert.ok(GEN.includes('// 8l) Fase STA18'), 'el cambio vive en el generador');
});

test('ultimaCod y botonOjo: «—» sin gestiones; con gestiones, codificación, fecha y el ojo con el número', () => {
  const S = { efectivas: ['Agendado'] };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const jsArg = (v) => esc(JSON.stringify(String(v ?? '')));
  const verFecha = (s) => String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4);
  const src = ['tagTipi', 'botonOjo', 'ultimaCod'].map((n) => funcionDe(APP, n)).join('\n');
  const { ultimaCod, botonOjo } = new Function('S', 'esc', 'jsArg', 'verFecha', 'OJO', src + '\nreturn { ultimaCod, botonOjo };')(S, esc, jsArg, verFecha, '<svg></svg>');
  assert.match(ultimaCod({ _ng: 0, _ult: null }), /—/);
  const h = ultimaCod({ _id: 'X<1>', 'Numero Autorizacion': 'X<1>', _ng: 3, _ult: { tipi: 'No contesta', fg: '2026-11-28 09:15:00' } });
  assert.match(h, />No contesta</);
  assert.match(h, /28\/11\/2026/);
  assert.match(h, /<span>3<\/span>/);
  assert.ok(h.includes('verGestion(&quot;X&lt;1&gt;&quot;)'), 'el número va escapado');
  assert.ok(!h.includes('X<1>'), 'nada sin escapar');
  // Una gestión «virtual» del histórico (id «num#h0») abre el historial del caso real.
  assert.ok(botonOjo({ _id: 'N9#h0', 'Numero Autorizacion': 'N9', _ng: 2 }).includes('verGestion(&quot;N9&quot;)'));
  assert.equal(botonOjo({ _id: 'N9', _ng: 0 }), '');
});

test('verGestion: resumen «2 × No contesta», una fila por gestión, «sin dato» sin asesora', async () => {
  const el = { modal: { innerHTML: '' } };
  const S = { efectivas: ['Agendado'], casos: { 'N7': { 'Numero Autorizacion': 'N7' } } };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const API = { gestiones: async () => ({ gestiones: [
    { fg: '2026-11-20 08:00:00', asesora: '', tipi: 'No contesta', obs: 'inventada 1', citas: 0, origen: 'anterior' },
    { fg: '2026-11-25 00:00:00', asesora: 'Asesora Inventada', tipi: 'No contesta', obs: 'inventada 2', citas: 0, origen: 'historico' },
    { fg: '2026-11-28 10:30:00', asesora: 'Asesora Inventada', tipi: 'Agendado', obs: 'inventada 3', citas: 2, origen: 'asesora' },
  ] }) };
  const src = ['tagTipi', 'horaG', 'verGestion'].map((n) => funcionDe(APP, n)).join('\n');
  const verGestion = new Function('S', 'esc', 'API', '$', 'ROOT', 'toast', 'verFecha', src + '\nreturn verGestion;')(
    S, esc, API, (id) => el[id], { querySelector: () => null }, () => {}, (s) => String(s).slice(0, 10));
  await verGestion('N7');
  const h = el.modal.innerHTML;
  assert.match(h, /Historial del caso · N7/);
  assert.match(h, /<b>3<\/b> gestiones/);
  assert.match(h, /2 × No contesta/);
  assert.match(h, /1 × Agendado/);
  assert.equal((h.match(/<tr><td>\d+<\/td>/g) || []).length, 3);
  assert.match(h, /sin dato/);
  assert.match(h, /\(histórico\)/);
  assert.match(h, /10:30:00/);
});
