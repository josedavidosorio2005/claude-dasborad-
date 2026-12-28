// faseSTA19-excel-historial.test.js — Fase STA19 (pedido de Edwin, 30/11/2026): al final de cada fila del Excel de
// Gestionados y del de «Descargar» (Historial de cargas) va el historial del caso: «Total gestiones» y, por cada
// gestión en orden, fecha, codificación, asesora y hora (de sta_gestiones). GET /orlant/sta/gestiones solo para el
// gestor. Todo por el generador (scripts/orlant/generar-sta.js), nunca el HTML de Edwin. Datos INVENTADOS.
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
const XLSX = require(path.join(RAIZ, 'public', 'js', 'vendor', 'xlsx-0.20.3.full.min.js'));
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let sup, tA, idA;
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)`)
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERV INVENTADO' });
function funcionDe(src, nombre) {
  let i = src.indexOf('function ' + nombre + '(');
  assert.ok(i >= 0, nombre);
  if (src.slice(i - 6, i) === 'async ') i -= 6;
  return src.slice(i, src.indexOf('\n}', i) + 2);
}
function una(src, nombre) { // funciones de una sola línea
  const i = src.indexOf('function ' + nombre + '(');
  assert.ok(i >= 0, nombre);
  return src.slice(i, src.indexOf('\n', i));
}
const esc = (s) => String(s ?? '');
const normHeader = (h) => String(h ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const normClave = (v) => String(v == null ? '' : v).trim().replace(/\.0+$/, '');
const verFecha = (s) => String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4);
const horaG = (fg) => { const h = String(fg || '').slice(11, 19); return h === '00:00:00' ? '' : h; };
const funcs = () => new Function('XLSX', 'normHeader', 'normClave', 'verFecha', 'horaG', 'esc', 'S',
  ['sinCeros', 'colsHistorial', 'celdasHistorial', 'maxHistorial'].map((n) => una(APP, n)).concat(['hojaConHistorial', 'filasConHistorial'].map((n) => funcionDe(APP, n))).join('\n')
  + '\nreturn { colsHistorial, celdasHistorial, hojaConHistorial, filasConHistorial };')(XLSX, normHeader, normClave, verFecha, horaG, esc, { casos: {} });
const G = (fg, tipi, asesora) => ({ numero: 'x', fg, tipi, asesora });

before(async () => {
  crear('sta19_sup', 'Líder Inventada STA19', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('sta19_a', 'Asesora Inventada A19', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA] = await Promise.all(['sta19_sup', 'sta19_a'].map((u) => tokenFor(u, 'Clave#2026x')));
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base19.xlsx', columnas: STA.CAMPOS, filas: [fila('G19-1')] })).status, 200);
});

test('GET /orlant/sta/gestiones: el gestor ve todas, en orden; la asesora no', async () => {
  db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = 'G19-1'").run(idA);
  assert.equal((await request(app).post(B + '/casos/G19-1/codificar').set(H(tA)).send({ tipi: 'No contesta', obs: 'inventada' })).status, 200);
  const r = await request(app).get(B + '/gestiones').set(H(sup));
  assert.equal(r.status, 200);
  const mias = r.body.gestiones.filter((g) => g.numero === 'G19-1');
  assert.deepEqual(mias.map((g) => [g.tipi, g.asesora]), [['No contesta', 'Asesora Inventada A19']]);
  assert.deepEqual(Object.keys(mias[0]).sort(), ['asesora', 'fg', 'numero', 'tipi'], 'sin observaciones ni nada más');
  assert.equal((await request(app).get(B + '/gestiones').set(H(tA))).status, 403);
});

const COLS = (n) => { const h = ['Total gestiones']; for (let i = 1; i <= n; i++) h.push('Gestión ' + i + ' · Fecha', 'Gestión ' + i + ' · Codificación', 'Gestión ' + i + ' · Asesora', 'Gestión ' + i + ' · Hora'); return h; };
const VACIAS = (n) => new Array(n * 4).fill('');
test('Excel de Gestionados: «Total gestiones» y fecha, codificación, asesora, hora de cada gestión, en orden', () => {
  const { hojaConHistorial } = funcs();
  const ws = hojaConHistorial([{ 'Numero Autorizacion': 'A1', 'Codificación': 'Agendado' }, { 'Numero Autorizacion': 'A2', 'Codificación': 'No contesta' }],
    [[G('2026-11-20 08:10:00', 'No contesta', ''), G('2026-11-28 10:30:00', 'Agendado', 'Asesora Inventada')], [G('2026-11-25 00:00:00', 'No contesta', 'Otra Inventada')]]);
  const a = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  // Pedido de Edwin (01/12/2026): la trazabilidad siempre llega a 10 gestiones (columnas vacías si hay menos).
  assert.deepEqual(a[0], ['Numero Autorizacion', 'Codificación'].concat(COLS(10)));
  assert.deepEqual(a[1], ['A1', 'Agendado', 2, '20/11/2026', 'No contesta', 'sin dato', '08:10:00', '28/11/2026', 'Agendado', 'Asesora Inventada', '10:30:00'].concat(VACIAS(8)));
  assert.deepEqual(a[2], ['A2', 'No contesta', 1, '25/11/2026', 'No contesta', 'Otra Inventada', '', '', '', '', ''].concat(VACIAS(8)));
});

test('«Descargar»: el archivo de la carga con el historial al final de cada fila; sin la columna, nada', () => {
  const { filasConHistorial } = funcs();
  const Hm = new Map([['12345', [G('2026-11-28 09:15:00', 'No contesta', 'Asesora Inventada')]]]);
  const filas = [['Reporte inventado'], ['Entidad', 'Numero Autorizacion', 'Estado'], ['ENT', 12345, 'En proceso'], ['', '', ''], ['ENT', 'SIN-GESTION']];
  const out = filasConHistorial(filas, Hm);
  assert.deepEqual(out[0], ['Reporte inventado'], 'lo de arriba del encabezado no cambia');
  assert.deepEqual(out[1], ['Entidad', 'Numero Autorizacion', 'Estado'].concat(COLS(10)));
  assert.deepEqual(out[2], ['ENT', 12345, 'En proceso', 1, '28/11/2026', 'No contesta', 'Asesora Inventada', '09:15:00'].concat(VACIAS(9)), 'número leído como número');
  assert.deepEqual(out[3], ['', '', ''], 'fila vacía sin tocar');
  assert.deepEqual(out[4], ['ENT', 'SIN-GESTION', '', 0].concat(VACIAS(10)), 'fila corta se completa antes del historial');
  assert.equal(filasConHistorial([['Otra cosa']], Hm), null);
});

test('el cambio vive en el generador; exportar y descargar usan el historial; si falla, el original', () => {
  assert.ok(GEN.includes('// 8m) Fase STA19'));
  assert.match(funcionDe(APP, 'exportarGestionados'), /await historialPorCaso\(\)[\s\S]*hojaConHistorial\(/);
  const d = funcionDe(APP, 'descargarCarga');
  assert.match(d, /API\.archivoCarga\(id\)/);
  assert.match(d, /filasConHistorial\(/);
  assert.match(d, /catch\(e\)\{[\s\S]*en\.download=a\.nombre/, 'si no se puede, el archivo original');
});

// Pedido de Edwin (01/12/2026): sin el botón «Cargar histórico» en la vista del supervisor (la ruta del servidor sigue).
test('sin «Cargar histórico»: ni la tarjeta ni su archivo en la vista; el generador lo quita', () => {
  for (const x of ['sta-historico', 'Cargar histórico (con gestión)', 'archivoHist', 'dropHist']) assert.ok(!APP.includes(x), x);
  assert.ok(GEN.includes('sin el botón «Cargar histórico»'));
});
