// lentitud2-04dic-hay-equidad-sta.test.js — Lentitud 04/12, parte 2 (punto 5): al abrir ORLANT, Equidad y STA
// ya no descargan todos sus datos solo para decidir si se muestra la pestaña. /hay responde solo sí o no, con el
// mismo permiso que /estado (Equidad) y /resumen (STA), y coincide con «total > 0». Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const EQ = '/api/orlant/equidad';
const ST = '/api/orlant/sta';
function crear(user, rol, perms) {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Prueba ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString());
}
const tok = (u) => tokenFor(u, 'Clave#2026x');
let admin, sup, cli, cliOtro;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  crear('lt2_sup', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('lt2_cli', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('lt2_cliotro', 'CLIENTES_DASH', { ClientesDash: true, cliente_MOBILIZE: true });
  [sup, cli, cliOtro] = await Promise.all(['lt2_sup', 'lt2_cli', 'lt2_cliotro'].map(tok));
});

test('Equidad /hay: sí o no igual que «total > 0» de /estado, mismo permiso, sin citas en la respuesta', async () => {
  const antes = await request(app).get(EQ + '/hay').set(H(admin));
  assert.equal(antes.status, 200);
  assert.deepEqual(Object.keys(antes.body), ['hay']);
  assert.equal(antes.body.hay, (await request(app).get(EQ + '/estado').set(H(admin))).body.total > 0);
  await request(app).post(EQ + '/cargas/polizas').set(H(admin)).send({ mes: '2031-02', filas: [{ sede: 'S', esp: 'E', prof: 'DR INVENTADO', fecha: '2031-02-01', ent: 'ENT' }] });
  const r = await request(app).get(EQ + '/hay').set(H(sup));
  assert.deepEqual([r.status, r.body], [200, { hay: true }]);
  assert.equal(r.headers['cache-control'], 'no-store');
  // El cliente de ORLANT no la ve mientras la opción esté apagada: /estado 403 y /hay { hay: false } (10/12: sin el
  // 403 en la consola, y sin decir que hay citas); otro cliente, 403.
  assert.equal((await request(app).get(EQ + '/estado').set(H(cli))).status, 403);
  const rc = await request(app).get(EQ + '/hay').set(H(cli));
  assert.deepEqual([rc.status, rc.body], [200, { hay: false }]);
  assert.equal((await request(app).get(EQ + '/hay').set(H(cliOtro))).status, 403);
  assert.equal((await request(app).get(EQ + '/hay')).status, 401);
});

test('STA /hay: sí o no igual que «total > 0» de /resumen, mismo permiso', async () => {
  assert.equal((await request(app).get(ST + '/hay').set(H(admin))).body.hay, (await request(app).get(ST + '/resumen').set(H(admin))).body.total > 0);
  const fila = { 'Fecha Ingreso Sta': '2026-11-02 08:00:00', Entidad: 'ENTIDAD FICTICIA', 'Numero Autorizacion': 'LT2-1', Estado: 'En proceso', 'Descripcion Cups': 'CUPS FICTICIO', 'Fecha Autorizacion': '2026-10-01 00:00:00', 'Fecha Expiracion': '2027-01-01 00:00:00', Servicio: 'SERVICIO X' };
  const c = await subirCarga(ST + '/cargas', H(sup), { archivo: 'base-ficticia.xlsx', columnas: STA.CAMPOS.slice(), filas: [fila] });
  assert.equal(c.status, 200);
  for (const t of [admin, sup, cli]) {
    const r = await request(app).get(ST + '/hay').set(H(t));
    assert.deepEqual([r.status, r.body], [200, { hay: true }]);
  }
  assert.equal((await request(app).get(ST + '/hay').set(H(cliOtro))).status, 403);
  assert.equal((await request(app).get(ST + '/hay')).status, 401);
  assert.equal(STA.hayCasos(db), STA.resumen(db).total > 0);
});

test('El tablero decide la pestaña con /hay (no con /estado ni /resumen); el panel sigue pidiendo sus datos al pintarse', () => {
  const eq = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-equidad.js'), 'utf8');
  const sta = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-sta-dashboard.js'), 'utf8');
  const cuerpo = (src, fn) => src.slice(src.indexOf('function ' + fn), src.indexOf('\n}\n', src.indexOf('function ' + fn)));
  assert.match(cuerpo(eq, 'equidadDestapar'), /apiRequest\('GET', '\/orlant\/equidad\/hay'\)/);
  assert.doesNotMatch(cuerpo(eq, 'equidadDestapar'), /_eqCargarEstado|\/estado/);
  assert.match(cuerpo(sta, 'staResumenDestapar'), /Promise\.all\(\[pedir\('\/orlant\/sta\/hay'\), pedir\('\/orlant\/totales\/hay'\)\]\)/); // 22/12: también Inasistencia y 3P, solo «¿hay?»
  assert.doesNotMatch(cuerpo(sta, 'staResumenDestapar'), /_staResCargar|\/resumen/);
  // Al pintar la pestaña y al exportar, cada uno pide sus datos si aún no los tiene.
  assert.match(cuerpo(eq, '_equidadRenderPanel'), /if \(!datos\) \{ try \{ datos = await _eqCargarEstado\(\)/);
  assert.match(cuerpo(sta, '_gdExportarStaResumen'), /if \(!r\) \{ try \{ r = await _staResCargar\(\)/);
});
