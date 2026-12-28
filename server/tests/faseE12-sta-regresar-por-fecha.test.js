// faseE12-sta-regresar-por-fecha.test.js — Fase E12 (Edwin, reunión 03/12/2026), Gestión STA › Gestionados › «Regresar
// a disponibles»: además de la codificación y el servicio, un rango de FECHA DE GESTIÓN (desde/hasta, cada uno opcional)
// para regresar solo los gestionados en esos días (p. ej. no los que se llamaron ayer), con el conteo antes de confirmar.
// Datos INVENTADOS.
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
const GEN = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
const TIPI = 'No contesta';
let sup, tA;
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)`)
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n, serv) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD E12', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS E12', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: serv });
const estado = (n) => db.prepare("SELECT estado FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n).estado;
// Gestión de cada caso: E12-1 y E12-2 el 01/12, E12-3 el 02/12 («ayer»), E12-4 el 02/12 en otro servicio.
const FG = { 'E12-1': '2026-12-01 09:00:00', 'E12-2': '2026-12-01 15:30:00', 'E12-3': '2026-12-02 10:00:00', 'E12-4': '2026-12-02 11:00:00' };

before(async () => {
  crear('e12_sup', 'Líder Inventada E12', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  const idA = crear('e12_a', 'Asesora Inventada E12', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA] = await Promise.all(['e12_sup', 'e12_a'].map((u) => tokenFor(u, 'Clave#2026x')));
  const filas = [fila('E12-1', 'AUDIOLOGIA'), fila('E12-2', 'AUDIOLOGIA'), fila('E12-3', 'AUDIOLOGIA'), fila('E12-4', 'OTORRINO')];
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base-e12.xlsx', columnas: STA.CAMPOS, filas })).status, 200);
  for (const n of Object.keys(FG)) {
    db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = ?").run(idA, n);
    const r = await request(app).post(B + '/casos/' + n + '/codificar').set(H(tA)).send({ tipi: TIPI, obs: 'Llamada inventada E12' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    db.prepare("UPDATE sta_casos SET fg = ? WHERE campana = 'ORLANT' AND numero = ?").run(FG[n], n);
  }
});

test('E12 servidor: fechas inválidas, invertidas o sin codificación → 400 y nada cambia', async () => {
  for (const body of [{ tipi: TIPI, desde: '01/12/2026' }, { tipi: TIPI, hasta: '2026-12-1' }, { tipi: TIPI, desde: '2026-12-02', hasta: '2026-12-01' },
    { numeros: ['E12-1'], desde: '2026-12-01' }, { tipi: TIPI, desde: 20261201 }]) {
    const r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send(body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(Object.keys(FG).map(estado), ['gestionado', 'gestionado', 'gestionado', 'gestionado']);
});

test('E12 servidor: solo los gestionados en el rango (sin los de ayer); con servicio, los dos filtros', async () => {
  let r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, servicio: 'OTORRINO', hasta: '2026-12-01' });
  assert.equal(r.body.regresados, 0, 'el de OTORRINO es del 02/12');
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, desde: '2026-12-01', hasta: '2026-12-01' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.regresados, 2);
  assert.deepEqual(Object.keys(FG).map(estado), ['pendiente', 'pendiente', 'gestionado', 'gestionado'], 'los gestionados el 02/12 se quedan');
  const h = db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_REGRESAR' ORDER BY id DESC").get();
  assert.match(h.detalle, /2 gestionados regresados a disponibles · codificación «No contesta» gestionados desde 2026-12-01 hasta 2026-12-01/);
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, servicio: 'OTORRINO', desde: '2026-12-02' });
  assert.equal(r.body.regresados, 1);
  assert.equal(estado('E12-3'), 'gestionado');
  r = await request(app).post(B + '/gestionados/regresar').set(H(tA)).send({ tipi: TIPI, desde: '2026-12-02' });
  assert.equal(r.status, 403, 'una asesora no regresa casos');
});

test('E12 pantalla: fechas desde/hasta junto al servicio, conteo antes de confirmar y las fechas van al servidor', () => {
  for (const id of ['gsRegD', 'gsRegH']) assert.ok(APP.includes('<input type=\\"date\\" class=\\"inp\\" id=\\"' + id + '\\"'), id);
  assert.ok(APP.includes('>Gestión desde<input type=\\"date\\" class=\\"inp\\" id=\\"gsRegD\\"'));
  assert.ok(APP.includes('id=\\"gsRegInfo\\" role=\\"status\\" aria-live=\\"polite\\"'), 'el conteo se anuncia');
  assert.ok(APP.includes('data-onchange=\\"STAapp.pintarRegTiOpciones()\\"'), 'las cantidades siguen a las fechas y al servicio');
  assert.ok(APP.includes("const cuerpo=Object.assign({tipi:t},sv?{servicio:sv}:{},rg.d?{desde:rg.d}:{},rg.h?{hasta:rg.h}:{},") && APP.includes('API.regresar(cuerpo)')); // Fase E13: + CUPS y asesor
  assert.match(APP, /info\.textContent= mal\? 'La fecha «desde» es posterior a «hasta»\.' : !t\? '' : textoRegresar\(t,l,a\);/); // Fase E13: el texto («Se regresan N a disponibles») vive en textoRegresar
  assert.ok(GEN.includes('function rangoRegresar(){'), 'el cambio vive en el generador');
  // El filtro del navegador es el mismo del servidor: fecha de gestión (los 10 primeros caracteres), cada lado opcional.
  const enRango = new Function(APP.match(/function enRangoRegresar\(c,rg\)\{[^\n]*\}/)[0] + '; return enRangoRegresar;')();
  const c = { _fg: '2026-12-02 10:00:00' };
  assert.equal(enRango(c, { d: '', h: '' }), true);
  assert.equal(enRango(c, { d: '2026-12-01', h: '2026-12-01' }), false);
  assert.equal(enRango(c, { d: '2026-12-02', h: '' }), true);
  assert.equal(enRango({ _fg: '' }, { d: '2026-12-01', h: '' }), false);
});
