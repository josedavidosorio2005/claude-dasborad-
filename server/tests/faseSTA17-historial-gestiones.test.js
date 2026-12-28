// faseSTA17-historial-gestiones.test.js — Fase STA17 (pedido de Edwin, 30/11/2026): el historial de gestiones del STA
// NUNCA se pierde. Cada gestión queda en sta_gestiones (solo de agregar) con fecha y hora, asesora y codificación;
// regresar a disponibles no la toca; «volver a llamar» ahora guarda la asesora en «Gestiones anteriores»; la migración
// pasa lo que ya existía sin inventar asesoras; GET /orlant/sta/casos/:numero/gestiones (gestor; asesora solo lo suyo).
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let sup, tA, tB, idA, idB;
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)`)
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERV INVENTADO' });
const gest = (n) => db.prepare('SELECT fg, agenteId, asesora, tipi, origen FROM sta_gestiones WHERE campana = ? AND numero = ? ORDER BY fg, id').all('ORLANT', n);
const caso = (n) => db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND numero = ?').get('ORLANT', n);
const asignarA = (id, n) => db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = ?").run(id, n);
const futura = () => { const d = new Date(Date.now() + 3 * 86400000); return d.toISOString().slice(0, 10) + ' 10:00:00'; };

before(async () => {
  crear('sta17_sup', 'Líder Inventada STA17', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('sta17_a', 'Asesora Inventada A17', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('sta17_b', 'Asesora Inventada B17', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA, tB] = await Promise.all(['sta17_sup', 'sta17_a', 'sta17_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base17.xlsx', columnas: STA.CAMPOS, filas: [fila('G17-1'), fila('G17-2')] })).status, 200);
});

test('cada gestión queda con asesora; regresar a disponibles no borra nada y la siguiente gestión se suma', async () => {
  asignarA(idA, 'G17-1');
  let r = await request(app).post(B + '/casos/G17-1/codificar').set(H(tA)).send({ tipi: 'No contesta', obs: 'Primera llamada inventada' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ numeros: ['G17-1'] })).status, 200);
  assert.equal(gest('G17-1').length, 1, 'regresar no borra el historial');
  asignarA(idB, 'G17-1');
  r = await request(app).post(B + '/casos/G17-1/codificar').set(H(tB)).send({ tipi: 'No contesta', obs: 'Segunda llamada inventada' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const g = gest('G17-1');
  assert.deepEqual(g.map((x) => [x.tipi, x.asesora, x.origen]), [['No contesta', 'Asesora Inventada A17', 'asesora'], ['No contesta', 'Asesora Inventada B17', 'asesora']]);
  assert.ok(g.every((x) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(x.fg)), 'fecha y hora');
  // La gestión regresada sigue también en «Gestiones anteriores» (prev), como antes.
  assert.equal(JSON.parse(caso('G17-1').prev).length, 1);
});

test('«volver a llamar»: al cerrarla, la gestión anterior guarda la asesora (antes no la guardaba)', async () => {
  asignarA(idA, 'G17-2');
  let r = await request(app).post(B + '/casos/G17-2/codificar').set(H(tA)).send({ tipi: 'Volver a llamar', obs: 'Pide que la llamen inventado', cuando: futura() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await request(app).post(B + '/casos/G17-2/codificar').set(H(tA)).send({ tipi: 'Agendado', obs: 'Se agendó inventado', citas: 1 });
  if (r.status !== 200) {
    // «Agendado» solo exige citas si es efectiva; si no lo es, se reintenta sin citas.
    r = await request(app).post(B + '/casos/G17-2/codificar').set(H(tA)).send({ tipi: 'Agendado', obs: 'Se agendó inventado' });
  }
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const prev = JSON.parse(caso('G17-2').prev);
  assert.equal(prev.length, 1);
  assert.equal(prev[0].agente, idA, 'la gestión anterior a la rellamada lleva la asesora');
  assert.deepEqual(gest('G17-2').map((x) => x.tipi), ['Volver a llamar', 'Agendado']);
});

test('ruta: el gestor ve el historial; la asesora solo el de su caso; otros no', async () => {
  let r = await request(app).get(B + '/casos/G17-1/gestiones').set(H(sup));
  assert.equal(r.status, 200);
  assert.equal(r.body.gestiones.length, 2);
  assert.deepEqual(Object.keys(r.body.gestiones[0]).sort(), ['agenteId', 'asesora', 'citas', 'fg', 'obs', 'origen', 'tipi']);
  r = await request(app).get(B + '/casos/G17-1/gestiones').set(H(tB)); // hoy es de B
  assert.equal(r.status, 200);
  r = await request(app).get(B + '/casos/G17-1/gestiones').set(H(tA)); // ya no es de A
  assert.equal(r.status, 403);
});

test('migración: pasa «Gestiones anteriores» y la actual sin inventar asesoras; correrla de nuevo no duplica', () => {
  const prev = JSON.stringify([
    { tipi: 'No contesta', obs: 'inventada 1', fg: '2026-10-01 09:00:00', citas: 0, agente: idA, regresado: '2026-10-02 08:00:00' },
    { tipi: 'No contesta', obs: 'inventada 2', fg: '2026-10-05 10:00:00', citas: 0, rell: '2026-10-05 15:00:00' }, // sin asesora (como antes de STA17)
    { tipi: 'Agenda InConexion', obs: 'inventada 3', fg: '2026-09-20 00:00:00', citas: 1, agente: idB, historico: true },
  ]);
  db.prepare("INSERT INTO sta_casos (campana, numero, datos, estado, agenteId, tipi, obs, fg, citas, prev) VALUES ('ORLANT', 'G17-MIG', ?, 'gestionado', ?, 'Rechaza', 'actual inventada', '2026-10-09 11:00:00', 0, ?)")
    .run(JSON.stringify(fila('G17-MIG')), idA, prev);
  const r1 = STA.migrarGestiones(db);
  const g = gest('G17-MIG');
  assert.deepEqual(g.map((x) => [x.fg, x.tipi, x.asesora, x.origen]), [
    ['2026-09-20 00:00:00', 'Agenda InConexion', 'Asesora Inventada B17', 'historico'],
    ['2026-10-01 09:00:00', 'No contesta', 'Asesora Inventada A17', 'anterior'],
    ['2026-10-05 10:00:00', 'No contesta', '', 'anterior'], // sin dato: no se inventa
    ['2026-10-09 11:00:00', 'Rechaza', 'Asesora Inventada A17', 'asesora'],
  ]);
  assert.ok(r1.sinAsesora >= 1);
  const total = db.prepare('SELECT COUNT(*) n FROM sta_gestiones').get().n;
  const r2 = STA.migrarGestiones(db);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_gestiones').get().n, total, 'idempotente');
  assert.equal(r2.desdeAnteriores + r2.actuales, 0);
  assert.equal(JSON.parse(db.prepare("SELECT prev FROM sta_casos WHERE numero = 'G17-MIG'").get().prev).length, 3, 'no cambia sta_casos');
});

test('la tabla es solo de agregar: ningún UPDATE ni DELETE sobre sta_gestiones en el código', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'orlant-sta.js'), 'utf8');
  assert.ok(!/UPDATE\s+sta_gestiones/i.test(src) && !/DELETE\s+FROM\s+sta_gestiones/i.test(src));
});

test('dos gestiones iguales el mismo día son dos gestiones (no se juntan); solo la migración evita duplicar', () => {
  const g = { numero: 'G17-DOS', fg: '2026-10-20 00:00:00', agenteId: idA, tipi: 'No contesta', obs: 'inventada', citas: 0, origen: 'historico' };
  assert.equal(STA.registrarGestion(db, g), true);
  assert.equal(STA.registrarGestion(db, g), true);
  assert.equal(gest('G17-DOS').length, 2);
  assert.equal(STA.registrarGestion(db, g, true), false, 'con soloSiNoExiste (migración) no se duplica');
  assert.equal(gest('G17-DOS').length, 2);
});

