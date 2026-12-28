// permisos-id-llamada-28dic.test.js — El ID de una llamada, según quién lo lee (respuestas del usuario, 28/12/2026): SISTEMAS, sin el
// celular ni la cédula de la persona; GERENCIA y AUX_ADMIN, además sin su correo (SASCHA FITNESS lo usa como ID). La asesora, el cliente y
// los demás roles, completo. Cambia lo que se envía, nunca lo guardado. Personas, números y correos de prueba INVENTADOS.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const { taparCorreoEnId } = require('../datos-paciente');
const { idPara } = require('../privacidad-cliente');

const PW = 'Clave#Prueba28', q = encodeURIComponent, SAS = 'SASCHA FITNESS', TODAS = ['ORLANT', SAS, 'MOBILIZE'], P = {}, MON = [];
const pide = (m, u, k, body) => { const r = request(app)[m]('/api' + u).set({ Authorization: 'Bearer ' + P[k].token }); return body === undefined ? r : r.send(body); };
const get = async (u, k) => { const r = await pide('get', u, k); assert.equal(r.status, 200, `${k} ${u}: ${JSON.stringify(r.body).slice(0, 120)}`); return r.body; };
const casillas = (pre, campanas) => Object.fromEntries(campanas.map((c) => [pre + c, true]));
async function cuenta(user, rol, perms, mas) {
  const r = await pide('post', '/users', 'admin', { nombre: 'Persona ' + user, user, password: PW, rol, perms, ...mas });
  assert.equal(r.status, 201, user + ': ' + JSON.stringify(r.body));
  db.prepare('UPDATE users SET perms = ?, debe_cambiar_password = 0 WHERE id = ?').run(JSON.stringify(perms), r.body.id); // tal cual
  P[user] = { id: r.body.id, token: await tokenFor(user, PW) };
}
// [campaña, el ID guardado, cómo lo lee SISTEMAS, cómo lo leen GERENCIA y AUX_ADMIN]
const HORA = '1234.5678.9012.1767000000.123456';
const IDS = [
  ['ORLANT', HORA, HORA, HORA], ['ORLANT', '123456789', '123456789', '123456789'],
  ['ORLANT', HORA + ' 3001234567', HORA + ' •••', HORA + ' •••'], ['ORLANT', '93001234567', '•••', '•••'], ['ORLANT', 'CC 1023456789', 'CC •••', 'CC •••'],
  [SAS, 'ana.inventada@correo.com', 'ana.inventada@correo.com', '•••'], [SAS, '3001234567@correo.com', '•••@correo.com', '•••'],
  [SAS, 'usuaria_inventada', 'usuaria_inventada', 'usuaria_inventada'], [SAS, 'PED-2026-15', 'PED-2026-15', 'PED-2026-15'],
];
const CONN = HORA + ' 3009876543', CONN_TAPADO = HORA + ' •••'; // el de una encuesta

before(async () => {
  P.admin = { token: await tokenFor('admin', MASTER_PASSWORD) };
  const interno = { Calidad: true, ClientesDash: true, ...casillas('campana_', TODAS), ...casillas('cliente_', TODAS) };
  await cuenta('otroadmin', 'ADMIN', { isAdmin: true });
  for (const [k, rol] of [['sistemas', 'SISTEMAS'], ['gerencia', 'GERENCIA'], ['auxiliar', 'AUX_ADMIN'], ['supervisor', 'SUPERVISOR'], ['calidad', 'CALIDAD'], ['reportes', 'REPORTES']]) await cuenta(k, rol, interno);
  await cuenta('cliente', 'CLIENTES_DASH', { ClientesDash: true, ...casillas('cliente_', TODAS) });
  await cuenta('asesora', 'ASESOR', {}, { asesorCampana: 'ORLANT' });
  const mon = db.prepare(`INSERT INTO monitoreos (campana, asesor, asesorUserId, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, evaluadorUserId, answers, puntaje, clasificacion, fallos, observaciones, extras, origen, encuestaConnId, createdAt)
    VALUES (?,'ASESORA INVENTADA',?,'2026-12-01','2026-12','LLAMADA',?,'','COD','Evaluadora Inventada',?,'{"1":"SI"}',100,'NO CRITICO',0,'Sin números',NULL,?,?,'x')`);
  for (const [c, id] of IDS) MON.push(Number(mon.run(c, c === 'ORLANT' ? P.asesora.id : null, id, P.calidad.id, 'manual', null).lastInsertRowid));
  P.deEncuesta = Number(mon.run('MOBILIZE', null, '123456789', P.calidad.id, 'encuesta', CONN).lastInsertRowid);
  db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, connId, hora, telefono, archivoNombre, cargadoPorNombre, createdAt) VALUES ('MOBILIZE','2026-11-28','ASESORA INVENTADA','SK',1,1,2,1,'Todo bien',?,'','','x','x','x')").run(CONN);
});
after(cleanup);

test('monitoreos: SISTEMAS sin el celular ni la cédula del ID; GERENCIA y AUX_ADMIN, además sin el correo; los demás, completo', async () => {
  const guardado = () => db.prepare('SELECT * FROM monitoreos ORDER BY id').all(), antes = guardado();
  const lee = { sistemas: 2, gerencia: 3, auxiliar: 3, admin: 1, otroadmin: 1, supervisor: 1, calidad: 1, reportes: 1, cliente: 1 }; // la columna de IDS que le toca
  for (const [k, col] of Object.entries(lee)) {
    const lista = [...await get('/monitoreos?campana=ORLANT', k), ...await get('/monitoreos?campana=' + q(SAS), k)];
    IDS.forEach((f, i) => assert.equal(lista.find((m) => m.id === MON[i]).idLlamada, f[col], `${k}: ${f[1]}`));
    const nuevo = (await get('/orlant/nuevo/calidad', k)).monitoreos;
    IDS.forEach((f, i) => { if (f[0] === 'ORLANT') assert.equal(nuevo.find((m) => m.id === MON[i]).idLlamada, f[col], `${k}, tablero nuevo: ${f[1]}`); });
  }
  const suyos = await get('/monitoreos/mios', 'asesora');
  IDS.forEach((f, i) => { if (f[0] === 'ORLANT') assert.equal(suyos.find((m) => m.id === MON[i]).idLlamada, f[1], 'la asesora lee el suyo completo'); });
  assert.deepEqual(guardado(), antes, 'lo guardado no cambia');
});

test('el ID de la encuesta, igual en las tres listas, y la fecha de la llamada sigue saliendo', async () => {
  for (const [k, sale] of Object.entries({ sistemas: CONN_TAPADO, gerencia: CONN_TAPADO, auxiliar: CONN_TAPADO, admin: CONN, supervisor: CONN, calidad: CONN, reportes: CONN, cliente: CONN })) {
    const m = (await get('/monitoreos?campana=MOBILIZE', k)).find((x) => x.id === P.deEncuesta);
    assert.deepEqual([m.encuestaConnId, m.fechaLlamada, m.idLlamada], [sale, '2026-11-28', '123456789'], k);
    assert.equal((await get('/calidad/encuestas/comentarios?campana=MOBILIZE', k))[0].connId, sale, k + ', comentarios');
    if (k !== 'cliente') { const f = (await get('/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=todas', k)).filas; assert.deepEqual(f.map((x) => [x.connId, x.estado, x.monitoreo.id]), [[sale, 'resuelta', P.deEncuesta]], k + ', Calidad de encuestas'); }
  }
  assert.equal(db.prepare('SELECT connId FROM encuestas').pluck().get(), CONN);
});

test('quien lee un ID tapado no lo puede guardar: ni edita ni califica', async () => {
  for (const k of ['sistemas', 'gerencia', 'auxiliar']) {
    assert.equal((await pide('put', '/monitoreos/' + MON[3], k, { idLlamada: '•••' })).status, 403, k);
    assert.equal((await pide('post', '/calidad/encuestas/monitoreo/bloqueo', k, { campana: 'MOBILIZE', connId: CONN })).status, 403, k);
  }
  assert.equal(db.prepare('SELECT idLlamada FROM monitoreos WHERE id = ?').pluck().get(MON[3]), '93001234567');
});

test('del correo se tapa solo el correo; un código, un usuario o un ID vacío se quedan igual', () => {
  for (const v of ['usuaria_inventada', '@usuaria.inventada', 'PED-2026-15', HORA, '', null, 42]) { assert.equal(taparCorreoEnId(v), v); assert.equal(idPara({ rol: 'GERENCIA' }, v), v); }
  assert.equal(taparCorreoEnId('ana@correo.com PED-15'), '••• PED-15');
  assert.equal(idPara(null, 'ana@correo.com'), 'ana@correo.com'); assert.equal(idPara({ rol: 'GERENCIA', isMasterAdmin: true }, '3001234567'), '3001234567');
});
