// faseE5-sta-descargas-servicio.test.js — Fase E5 (Edwin, reunión 02/12/2026), «Gestión STA» de ORLANT:
//  (a) en el Historial de cargas, «Descargar bases» con filtro desde/hasta por fecha de carga y por servicio;
//  (b) en la tarjeta «Sin asignar», «Ver listado» de los casos disponibles con filtro por servicio y Exportar;
//  (c) en Gestionados, «Regresar a disponibles por codificación» con filtro por servicio y la columna Servicio.
// Todo va por el generador (el HTML de Edwin no se toca). Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');

const APP = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let sup, tA, idA;
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)`)
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n, serv) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD E5', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS E5', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: serv });
const estado = (n) => db.prepare('SELECT estado FROM sta_casos WHERE campana = ? AND numero = ?').get('ORLANT', n).estado;
const asignarA = (id, n) => db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = ?").run(id, n);

before(async () => {
  crear('e5_sup', 'Líder Inventada E5', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('e5_a', 'Asesora Inventada E5', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA] = await Promise.all(['e5_sup', 'e5_a'].map((u) => tokenFor(u, 'Clave#2026x')));
  const filas = [fila('E5-1', 'AUDIOLOGIA'), fila('E5-2', 'AUDIOLOGIA'), fila('E5-3', 'OTORRINO'), fila('E5-4', 'OTORRINO')];
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base-e5.xlsx', columnas: STA.CAMPOS, filas })).status, 200);
  for (const n of ['E5-1', 'E5-2', 'E5-3']) {
    asignarA(idA, n);
    const r = await request(app).post(B + '/casos/' + n + '/codificar').set(H(tA)).send({ tipi: 'No contesta', obs: 'Llamada inventada E5' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
});

test('(c) servidor: «No contesta» solo del servicio elegido vuelve a disponibles; el otro servicio no se toca', async () => {
  const r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: 'No contesta', servicio: 'OTORRINO' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.regresados, 1);
  assert.equal(estado('E5-3'), 'pendiente');
  assert.equal(estado('E5-1'), 'gestionado');
  assert.equal(estado('E5-2'), 'gestionado');
});

test('(c) servidor: el servicio solo vale con una codificación y con texto válido; sin servicio, como antes', async () => {
  let r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ numeros: ['E5-1'], servicio: 'AUDIOLOGIA' });
  assert.equal(r.status, 400);
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: 'No contesta', servicio: 'x'.repeat(201) });
  assert.equal(r.status, 400);
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: 'No contesta', servicio: 'AUDIOLOGIA' });
  assert.equal(r.body.regresados, 2);
  r = await request(app).post(B + '/gestionados/regresar').set(H(tA)).send({ tipi: 'No contesta', servicio: 'AUDIOLOGIA' });
  assert.equal(r.status, 403, 'una asesora no regresa casos');
});

test('(c) pantalla: selector de servicio junto a la codificación y columna Servicio en Gestionados', () => {
  assert.ok(APP.includes('id=\\"gsRegServ\\"'), 'select de servicio');
  assert.ok(APP.includes('<th>Numero Autorizacion</th><th>Servicio</th><th>Codificación</th>'), 'columna Servicio');
  assert.ok(APP.includes('const cuerpo=Object.assign({tipi:t},sv?{servicio:sv}:{},' /* Fase E12/E13: + fechas, CUPS y asesor */), 'manda el servicio al servidor');
  assert.ok(APP.includes('function gestParaRegresar(t)'), 'cuenta por codificación y servicio');
});

test('(a) pantalla: «Descargar bases» con desde/hasta por fecha de carga y servicio, en el Historial de cargas', () => {
  for (const id of ['dbDesde', 'dbHasta', 'dbServ']) assert.ok(APP.includes('id=\\"' + id + '\\"'), id);
  assert.ok(APP.includes('STAapp.descargarBases()'), 'botón');
  const f = APP.slice(APP.indexOf('function descargarBases()'), APP.indexOf('function descargarBases()') + 900);
  assert.ok(f.includes("(!d||f>=d)&&(!h||f<=h)") && f.includes("String(c['Servicio']||'').trim()===sv"), 'filtra por fecha de carga y servicio');
  assert.ok(f.includes('XLSX.writeFile'), 'descarga un Excel');
});

test('(b) pantalla: «Ver listado» en la tarjeta Sin asignar, con filtro por servicio y Exportar', () => {
  assert.ok(APP.includes('STAapp.verSinAsignar()'), 'botón en la tarjeta');
  assert.ok(APP.includes("c=>!c._agente&&c._estado==='pendiente'"), 'solo los disponibles');
  assert.ok(APP.includes('id="saServ"') && APP.includes('STAapp.pintarSinAsignar()'), 'filtro por servicio');
  assert.ok(APP.includes('STAapp.exportarSinAsignar()'), 'exportar');
  assert.ok(APP.includes('aria-labelledby="saTit"') && APP.includes('aria-label="Cerrar"'), 'diálogo accesible');
});

test('el HTML de Edwin no se tocó: el generador lo lee tal cual', () => {
  const g = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
  assert.ok(g.includes("docs', 'orlant', 'sta', 'Gestion_STA.html'"));
  assert.ok(g.includes('Fase E5 (Edwin, reunión 02/12/2026)'));
});
