// soporte-correo-31dic.test.js — 31/12/2026 (pedido del usuario): los avisos de Soporte por correo con Amazon SES, APAGADOS por defecto. Todo INVENTADO y sin red: el cliente
// de SES es el de verdad, pero su salida a internet es una función de esta prueba (así se revisa el correo tal como saldría).
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { SESv2Client } = require('@aws-sdk/client-sesv2');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const C = require('../soporte-correo');
const L = require('../../public/js/tickets-soporte-logic.js');
const { logEvent } = require('../routes/shared');

const SIS = 'sistemas@ejemplo.test', DE = 'avisos@ejemplo.test', ANA = 'ana.inventada@ejemplo.test';
const ON = { SOPORTE_CORREO_ACTIVO: '1', SOPORTE_CORREO_REMITENTE: DE, SOPORTE_CORREO_SISTEMAS: SIS };
const ids = {}, tk = {}, R = '/api/tickets/soporte', H = (u) => ({ Authorization: 'Bearer ' + tk[u] });
before(async () => {
  for (const [u, nombre, rol] of [['ana', 'Ana Inventada Prueba', 'ASESOR'], ['luz', 'Luz Inventada Prueba', 'CALIDAD'], ['sis', 'Simón Inventado Paz', 'SISTEMAS']]) {
    ids[u] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)')
      .run(nombre, 'cor_' + u, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), rol === 'ASESOR' ? 'MOBILIZE' : null).lastInsertRowid);
    tk[u] = await tokenFor('cor_' + u, 'Clave#2026x');
  }
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
const AG = [{ id: 'a1', cedula: '1000000001', nombre: 'Ana Inventada Prueba', ghId: 'e1' }], EMP = { id: 'e1', nombre: 'Ana Inventada Prueba', numId: '1000000001', estado: 'Activo', celular: '3000000001', correo: ' ' + ANA + ' ' };
const agentes = (v) => db.prepare("INSERT OR REPLACE INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES ('agentes',?,1,'prueba','x')").run(JSON.stringify(v));
const empleados = (v) => db.prepare("INSERT OR REPLACE INTO gh_estado (clave, valor, version, actualizadoPor, actualizadoAt) VALUES ('inconexion_gh_empleados_v1',?,1,'prueba','x')").run(JSON.stringify(v));
const confirma = async () => { const r = await request(app).put('/api/inv/enlaces/a1').set(H('sis')).send({ cuentaId: ids.ana }); assert.ok(r.status < 300, r.status + ' ' + JSON.stringify(r.body)); };
beforeEach(async () => {
  db.exec("DELETE FROM soporte_correos; DELETE FROM tickets_soporte_eventos; DELETE FROM tickets_soporte; DELETE FROM tickets_respuestas; DELETE FROM tickets; DELETE FROM inv_enlaces; DELETE FROM historial WHERE accion = 'SOPORTE_CORREO'");
  agentes(AG); empleados([EMP]); await C.refrescar(async () => ON);
});
const PRIVADO = 'El paciente Pedro Privado, cédula 1098765432, celular 3109876543, no abre su historia';
let n = 0;
const pide = async (u, x) => { const r = await request(app).post(R).set(H(u)).send({ problema: 'MONITOR', puede: 'NO', varios: false, descripcion: PRIVADO + ' ' + ++n, ...x }); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.ticket.id; };
const cambia = async (u, id, x) => { const version = db.prepare('SELECT version FROM tickets_soporte WHERE ticketId = ?').get(id).version, r = await request(app).put(R + '/' + id).set(H(u)).send({ version, ...x }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
const lista = () => db.prepare('SELECT ticketId, destino, estado, intentos, error FROM soporte_correos ORDER BY id').all();
const historial = () => db.prepare("SELECT nombre, detalle FROM historial WHERE accion = 'SOPORTE_CORREO' ORDER BY rowid").all();

// El SES de mentira: el cliente de verdad, con la salida cambiada. `contesta(n)` devuelve { status, tipo } o lanza.
function ses(contesta) {
  const salio = [];
  const cliente = new SESv2Client({ region: 'us-east-1', maxAttempts: 1, credentials: { accessKeyId: 'FALSA', secretAccessKey: 'FALSA' }, requestHandler: {
    handle: async (req) => {
      const cuerpo = Buffer.from(req.body).toString('utf8'); salio.push({ host: req.hostname, metodo: req.method, ruta: req.path, crudo: cuerpo, ...JSON.parse(cuerpo) });
      const r = (contesta && (await contesta(salio.length))) || { status: 200 };
      const ok = r.status === 200, b = JSON.stringify(ok ? { MessageId: 'm' + salio.length } : { message: 'texto con ' + SIS });
      return { response: { statusCode: r.status, headers: { 'content-type': 'application/json', ...(ok ? {} : { 'x-amzn-errortype': r.tipo || 'BadRequestException' }) }, body: new Blob([b]).stream() } };
    }, destroy() {}, metadata: { handlerProtocol: 'http/1.1' }, updateHttpClientConfig() {}, httpHandlerConfigs: () => ({}),
  } });
  return { cliente, salio };
}
const vuelta = (s, o) => C.procesar(db, { cliente: s.cliente, leer: async () => ON, logEvent, ...o });
const texto = (m) => m.Content.Simple.Body.Text.Data, asunto = (m) => m.Content.Simple.Subject.Data;

test('apagado por defecto: sin configuración no anota ni envía; con el interruptor y sin alguna dirección, tampoco', async () => {
  const s = ses();
  for (const v of [{}, { ...ON, SOPORTE_CORREO_ACTIVO: '0' }, { ...ON, SOPORTE_CORREO_ACTIVO: undefined }, { ...ON, SOPORTE_CORREO_ACTIVO: 'true' }, { ...ON, SOPORTE_CORREO_REMITENTE: '' }, { ...ON, SOPORTE_CORREO_SISTEMAS: undefined },
    { ...ON, SOPORTE_CORREO_SISTEMAS: SIS + ', otro@ejemplo.test' }, { ...ON, SOPORTE_CORREO_SISTEMAS: 'sin arroba' }, { ...ON, SOPORTE_CORREO_REMITENTE: DE + '\r\nBcc: otro@ejemplo.test' }]) {
    await C.refrescar(async () => v); assert.equal(C.activo(), false, JSON.stringify(v));
    const id = await pide('luz'); await cambia('sis', id, { estado: 'EN_PROCESO' });
    await vuelta(s, { leer: async () => v });
  }
  assert.deepEqual([lista().length, s.salio.length], [0, 0]);
  assert.equal(require('../secrets').SSM_KEYS.some((k) => /CORREO/.test(k)), false, 'se lee aparte, cada minuto');
});

test('una solicitud nueva: un correo a Sistemas, con el número, la falla, la prioridad y el enlace, y nada más', async () => {
  const s = ses(), id = await pide('ana');
  assert.deepEqual(await vuelta(s), { enviados: 1, fallidos: 0, porReintentar: 0, omitidos: 0 });
  assert.equal(s.salio.length, 1); const m = s.salio[0];
  assert.deepEqual([m.metodo, m.ruta, m.host, m.FromEmailAddress, m.Destination], ['POST', '/v2/email/outbound-emails', 'email.us-east-1.amazonaws.com', DE, { ToAddresses: [SIS] }]);
  assert.equal(asunto(m), `Soporte n.º ${id}: Monitor (Urgente)`);
  assert.equal(texto(m), ['Hay una solicitud de soporte nueva.', '', 'Número: ' + id, 'Falla: Monitor', 'Prioridad: Urgente', '', 'Ábrela en SinCo, en «Sugerencias / Tickets» › «Soporte»:', 'https://sinco.inconexion.com.co/', '', 'Es un aviso automático: no respondas este correo.'].join('\n'));
  assert.deepEqual(lista(), [{ ticketId: id, destino: 'SISTEMAS', estado: 'ENVIADO', intentos: 1, error: null }]);
  await vuelta(s); await vuelta(s); assert.equal(s.salio.length, 1, 'no sale otra vez');
});

test('ningún correo lleva la descripción, los comentarios, el motivo, la foto, el equipo, nombres, teléfonos ni cédulas', async () => {
  const s = ses(); await confirma();
  const id = await pide('ana');
  await request(app).post(R + '/' + id + '/comentarios').set(H('sis')).send({ texto: 'Comentario privado 3151112233' });
  await cambia('sis', id, { estado: 'ESPERANDO', responsable: 'YO', prioridad: 'BAJA', motivo: 'Motivo privado 52111222' }); await cambia('sis', id, { estado: 'RESUELTO' });
  await vuelta(s); assert.equal(s.salio.length, 3);
  for (const m of s.salio) {
    for (const x of ['Pedro', 'Privado', 'privado', 'paciente', 'Ana', 'Simón', 'Inventad', '1098765432', '3109876543', '3151112233', '52111222', '1000000001', '3000000001', 'foto', 'MOBILIZE', 'Attachments']) assert.ok(!m.crudo.replace(ANA, '').includes(x), x);
    assert.ok(!/\d{6,}/.test(asunto(m) + texto(m)), 'ningún número largo');
  }
  for (const p of L.SOPORTE_PROBLEMAS) for (const e of L.SOPORTE_ESTADOS) for (const d of ['SISTEMAS', 'PERSONA']) assert.ok(!/undefined|null|[A-Z]_[A-Z]/.test(JSON.stringify(C.armar({ ticketId: 7, destino: d, problema: p.valor, prioridad: 'ALTA', despues: e.valor }))));
});

test('a quien la pidió: cuando otra persona cambia el estado o la resuelve; no por comentarios, prioridad, falla o responsable', async () => {
  const s = ses(); await confirma(); const id = await pide('ana'); await vuelta(s); s.salio.length = 0;
  await request(app).post(R + '/' + id + '/comentarios').set(H('sis')).send({ texto: 'hola' });
  await cambia('sis', id, { prioridad: 'BAJA', motivo: 'x' }); await cambia('sis', id, { problema: 'INTERNET' }); await cambia('sis', id, { responsable: ids.sis });
  await vuelta(s); assert.equal(s.salio.length, 0);
  await cambia('sis', id, { estado: 'ESPERANDO' }); await vuelta(s);
  assert.deepEqual(s.salio[0].Destination, { ToAddresses: [ANA] }); assert.equal(asunto(s.salio[0]), `Tu solicitud de soporte n.º ${id}: Esperando a la persona`);
  assert.match(texto(s.salio[0]), /Falla: Internet\nPrioridad: Baja\nEstado: Esperando a la persona\n\nSistemas espera una respuesta tuya\./);
  await request(app).post(R + '/' + id + '/comentarios').set(H('ana')).send({ texto: 'ya' }); // ella misma lo pasa a «En proceso»
  await vuelta(s); assert.equal(s.salio.length, 1, 'lo que hace ella no le llega');
  await cambia('sis', id, { estado: 'RESUELTO' }); await vuelta(s);
  assert.equal(s.salio.length, 2); assert.match(texto(s.salio[1]), /Estado: Resuelto\n\nSi no quedó bien, la puedes reabrir/);
});

test('sin correo registrado no se anota ni sale: sin enlace confirmado, aunque el nombre sea igual; sin correo, mal escrito, o retirada', async () => {
  const s = ses(), prueba = async (que) => { const id = await pide('ana'); await cambia('sis', id, { estado: 'RESUELTO' }); assert.equal(lista().filter((x) => x.destino === 'PERSONA').length, 0, que); };
  await prueba('sin enlace');
  await confirma();
  for (const [que, e] of [['sin correo', { ...EMP, correo: '' }], ['sin el campo', { ...EMP, correo: undefined }], ['mal escrito', { ...EMP, correo: 'ana arroba ejemplo' }], ['dos', { ...EMP, correo: ANA + ';x@ejemplo.test' }], ['retirada', { ...EMP, estado: 'Retirado' }], ['otra ficha', { ...EMP, id: 'e9' }]]) { empleados([e]); await prueba(que); }
  empleados([EMP]); agentes([{ ...AG[0], ghId: undefined }]); await prueba('sin ficha en Talento humano');
  agentes(AG); db.prepare("UPDATE users SET nombre = 'Otra Persona Distinta' WHERE id = ?").run(ids.ana); await prueba('la cuenta pasó a otra persona'); db.prepare("UPDATE users SET nombre = 'Ana Inventada Prueba' WHERE id = ?").run(ids.ana);
  assert.equal(C.correoDe(db, 'u' + ids.ana), ANA); assert.equal(C.correoDe(db, 'm:admin'), null);
  // Lo perdió después de anotado y antes de salir.
  const id = await pide('ana'); await cambia('sis', id, { estado: 'RESUELTO' }); empleados([{ ...EMP, correo: '' }]); await vuelta(s);
  assert.equal(lista().find((x) => x.destino === 'PERSONA' && x.ticketId === id).error, 'sin_correo'); assert.ok(s.salio.every((m) => m.Destination.ToAddresses[0] === SIS));
});

test('si el correo falla, la solicitud queda guardada y el error, anotado, sin la dirección', async () => {
  const s = ses(() => ({ status: 403, tipo: 'AccessDeniedException' })), id = await pide('luz'), dicho = [], err = console.error;
  console.error = (...a) => dicho.push(a.join(' '));
  try { assert.equal((await vuelta(s)).fallidos, 1); } finally { console.error = err; }
  assert.deepEqual(lista(), [{ ticketId: id, destino: 'SISTEMAS', estado: 'ERROR', intentos: 1, error: 'AccessDeniedException 403' }]);
  assert.deepEqual(historial(), [{ nombre: 'Ticket #' + id, detalle: 'el aviso por correo a Sistemas no salió (AccessDeniedException 403). La solicitud está guardada' }]);
  assert.ok(!(dicho.join() + JSON.stringify(historial()) + JSON.stringify(db.prepare('SELECT * FROM soporte_correos').all())).includes('@'), 'ninguna dirección');
  assert.equal((await request(app).get(R + '/' + id).set(H('luz'))).status, 200);
  await vuelta(s); assert.equal(s.salio.length, 1, 'un rechazo no se repite');
  // Ni siquiera si no se puede anotar en la lista.
  db.exec('ALTER TABLE soporte_correos RENAME TO soporte_correos_x'); console.error = () => {};
  try { const otro = await pide('luz'); await cambia('sis', otro, { estado: 'EN_PROCESO' }); assert.equal((await request(app).get(R + '/' + otro).set(H('luz'))).body.ticket.estado, 'EN_PROCESO'); } finally { console.error = err; db.exec('ALTER TABLE soporte_correos_x RENAME TO soporte_correos'); }
});

test('no sale dos veces: lo que quizá salió no se repite, ni tras un reinicio, ni con dos vueltas a la vez', async () => {
  const err = console.error; console.error = () => {};
  try {
    for (const falla of [() => { throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }); }, () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); }, () => ({ status: 500, tipo: 'InternalServiceErrorException' })]) {
      db.exec('DELETE FROM soporte_correos'); const s = ses(falla); await pide('luz'); await vuelta(s); await vuelta(s, { reloj: () => new Date(Date.now() + 5 * 3600000) });
      assert.equal(s.salio.length, 1); assert.equal(lista()[0].estado, 'INCIERTO');
    }
    assert.match(historial()[0].detalle, /quizá no salió; no se repite/);
  } finally { console.error = err; }
  // Se detuvo el servidor mientras salía.
  db.exec('DELETE FROM soporte_correos'); const s = ses(); await pide('luz'); db.exec("UPDATE soporte_correos SET estado = 'ENVIANDO'");
  assert.equal(C.recuperar(db), 1); await vuelta(s); assert.equal(s.salio.length, 0); assert.deepEqual([lista()[0].estado, lista()[0].error], ['INCIERTO', 'reinicio']);
  // Dos vueltas a la vez, y ya está marcado cuando sale.
  db.exec('DELETE FROM soporte_correos'); await pide('luz'); let marcado; const d = ses(() => { marcado = lista()[0].estado; });
  const r = await Promise.all([vuelta(d), vuelta(d)]); assert.equal(d.salio.length, 1); assert.ok(r.includes(null)); assert.equal(marcado, 'ENVIANDO');
  // El mismo movimiento no se anota dos veces; un pedido repetido (reintento del navegador) no crea otro aviso.
  const ev = db.prepare('SELECT id, ticketId FROM tickets_soporte_eventos ORDER BY id DESC').get(); C.encolar(db, { ...ev, tipo: 'CREADO', autorClave: 'u1' }, new Date().toISOString()); assert.equal(lista().length, 1);
  const x = { problema: 'MONITOR', puede: 'SI', varios: false, descripcion: 'el mismo' }; await request(app).post(R).set(H('luz')).send(x); await request(app).post(R).set(H('luz')).send(x); assert.equal(lista().length, 2);
});

test('lo que con seguridad no salió se reintenta, cada vez más espaciado, y al final queda el error', async () => {
  const err = console.error; console.error = () => {};
  try {
    let t = Date.now(); const s = ses((k) => (k % 2 ? { status: 429, tipo: 'TooManyRequestsException' } : (() => { throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); })())), reloj = () => new Date(t);
    await pide('luz'); t = Date.now() + 1000; await vuelta(s, { reloj }); assert.deepEqual([lista()[0].estado, s.salio.length], ['PENDIENTE', 1]);
    await vuelta(s, { reloj }); assert.equal(s.salio.length, 1, 'todavía no le toca');
    for (const min of C.ESPERAS_MIN) { t += min * 60000 - 1000; await vuelta(s, { reloj }); const antes = s.salio.length; t += 2000; await vuelta(s, { reloj }); assert.equal(s.salio.length, antes + 1, 'a los ' + min + ' min'); }
    assert.deepEqual([lista()[0].estado, lista()[0].intentos, historial().length], ['ERROR', 5, 1]);
    db.exec('DELETE FROM soporte_correos'); t = Date.now() + 1000; const b = ses((k) => (k === 1 ? { status: 429, tipo: 'TooManyRequestsException' } : null)); await pide('luz'); t = Date.now() + 1000; await vuelta(b, { reloj }); t += 61000; await vuelta(b, { reloj });
    assert.deepEqual([lista()[0].estado, lista()[0].error, b.salio.length], ['ENVIADO', null, 2]);
  } finally { console.error = err; }
});

test('al apagarlo deja de enviar, y lo que esperaba no sale cuando se vuelva a encender; si no se puede leer la configuración, espera', async () => {
  const s = ses(); await pide('luz');
  await vuelta(s, { leer: async () => { throw new Error('SSM'); } }); assert.deepEqual([s.salio.length, lista()[0].estado], [0, 'PENDIENTE']);
  await vuelta(s, { leer: async () => ({ ...ON, SOPORTE_CORREO_ACTIVO: '0' }) }); assert.deepEqual([s.salio.length, lista()[0].estado, lista()[0].error], [0, 'OMITIDO', 'apagado']);
  await vuelta(s); assert.equal(s.salio.length, 0); await pide('luz'); await vuelta(s); assert.equal(s.salio.length, 1, 'encendido otra vez: solo lo nuevo');
});

test('un máximo por día; se avisa una sola vez en el Historial', async () => {
  const err = console.error; console.error = () => {};
  try {
    const s = ses(), id = await pide('luz'), pon = db.prepare("INSERT INTO soporte_correos (ticketId, eventoId, destino, estado, proximo, createdAt, ultimoAt) VALUES (?,?,'SISTEMAS','ENVIADO','x','x',?)");
    for (let i = 0; i < C.TOPE_DIA; i++) pon.run(id, 1e6 + i, new Date().toISOString());
    await pide('luz'); await vuelta(s); assert.equal(s.salio.length, 0); assert.equal(historial().length, 1);
    db.prepare("UPDATE soporte_correos SET ultimoAt = ?").run(new Date(Date.now() - 25 * 3600000).toISOString()); await pide('luz'); await vuelta(s); assert.equal(s.salio.length, 1, 'al día siguiente sí');
  } finally { console.error = err; }
});

test('borrar el pedido borra sus avisos; en pruebas nunca se usa el SES de verdad; el repo no trae ninguna dirección', async () => {
  const id = await pide('luz'); assert.equal((await request(app).delete('/api/tickets/' + id).set(H('maestro'))).status, 200); assert.equal(lista().length, 0);
  const err = console.error; console.error = () => {};
  assert.throws(() => C.clienteSes({ NODE_ENV: 'test' }), /En pruebas no se envían correos/);
  assert.equal(process.env.NODE_ENV, 'test'); // si no, la línea que sigue podría salir a internet
  try { await pide('luz'); await C.procesar(db, { leer: async () => ON, logEvent }); assert.deepEqual([lista()[0].estado, lista()[0].error], ['INCIERTO', 'Error']); } finally { console.error = err; }
  assert.ok(!/[\w.]@[\w-]+\.\w/.test(fs.readFileSync(path.join(__dirname, '..', 'soporte-correo.js'), 'utf8')), 'ninguna dirección en el código');
  assert.ok(!JSON.stringify((await request(app).get(R).set(H('sis'))).body).includes('orreo":'), 'no sale al navegador');
});

test('el programador: al arrancar cierra lo que quedó a medias, envía solo y se detiene; el servidor lo arranca y lo detiene', async () => {
  const s = ses(), espera = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f()); };
  await pide('luz'); db.exec("UPDATE soporte_correos SET estado = 'ENVIANDO'"); await pide('luz');
  const p = C.iniciar(db, { cliente: s.cliente, leer: async () => ON, logEvent, cadaMs: 30 });
  try {
    await espera(() => s.salio.length === 1); assert.deepEqual(lista().map((x) => x.estado).slice(0, 1), ['INCIERTO']);
    await pide('luz'); await espera(() => s.salio.length === 2);
  } finally { p.detener(); }
  await new Promise((r) => setTimeout(r, 80)); await pide('luz'); await new Promise((r) => setTimeout(r, 120)); assert.equal(s.salio.length, 2, 'detenido no envía');
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(srv, /config\.isTest \? null : require\('\.\/soporte-correo'\)\.iniciar\(/); assert.match(srv, /correoSoporte\.detener\(\)/);
});
