// notificaciones-sonido-29dic.test.js — pedido del usuario (29/12/2026): la campana y el sonido de las notificaciones. Datos INVENTADOS.
//  - suena solo lo que llega después de entrar: ni lo que ya estaba, ni lo ya leído, ni lo que crea uno mismo;
//  - varias juntas = un solo sonido; con varias pestañas del mismo usuario, suena en una;
//  - si el navegador no deja sonar, no hay error y suena la siguiente; cada usuario lo silencia y se le recuerda;
//  - no hay consultas nuevas: el número de la más nueva viaja en las dos respuestas que ya existían;
//  - el tono es un archivo propio y liviano, y la CSP no cambia; el chat podrá usarlo sin tocar notificaciones.js.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/notificaciones-logic.js');

const RAIZ = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });

// ── Reglas ──
test('la primera consulta solo es el punto de partida; después, suena lo que tiene un número mayor', () => {
  assert.deepEqual(L.notifEvaluar(null, 40), { conocido: 40, nueva: false }, 'lo que ya estaba al entrar no suena');
  assert.deepEqual(L.notifEvaluar(40, 41), { conocido: 41, nueva: true });
  assert.deepEqual(L.notifEvaluar(41, 41), { conocido: 41, nueva: false });
  assert.deepEqual(L.notifEvaluar(41, 38), { conocido: 41, nueva: false }, 'leyeron la más nueva: no suena');
  assert.deepEqual(L.notifEvaluar(0, 1), { conocido: 1, nueva: true }, 'no había ninguna y llegó la primera');
  for (const malo of [undefined, null, '', 'x', -1, NaN, {}]) assert.deepEqual(L.notifEvaluar(41, malo), { conocido: 41, nueva: false }, String(malo));
  assert.deepEqual(L.notifEvaluar(null, undefined), { conocido: null, nueva: false }, 'sin número sigue sin punto de partida');
});

test('una sola pestaña suena, varias juntas suenan una vez y en silencio queda anotado', () => {
  const M = (t, ya) => ({ t, ya }), ahora = 1000000;
  assert.deepEqual(L.notifDecidir(M(0, {}), 'tickets', 41, ahora, true), { suena: true, memoria: { t: ahora, ya: { tickets: 41 } } });
  assert.deepEqual(L.notifDecidir(M(5, { tickets: 41 }), 'tickets', 41, ahora, true), { suena: false, memoria: null }, 'ya sonó en otra pestaña');
  const junta = L.notifDecidir(M(ahora - 2000, { tickets: 41 }), 'monitoreos', 9, ahora, true);
  assert.deepEqual(junta, { suena: false, memoria: { t: ahora - 2000, ya: { tickets: 41, monitoreos: 9 } } }, 'llegaron juntas: un solo sonido');
  assert.equal(L.notifDecidir(M(ahora - L.NOTIF_SEPARACION_MS, { tickets: 41 }), 'tickets', 42, ahora, true).suena, true);
  assert.equal(L.notifDecidir(M(ahora + 60000, {}), 'tickets', 42, ahora, true).suena, true, 'si el reloj del equipo se atrasó, no queda callado');
  assert.deepEqual(L.notifDecidir(M(7, {}), 'tickets', 42, ahora, false), { suena: false, memoria: { t: 7, ya: { tickets: 42 } } });
  assert.equal(L.notifMemoriaAlEntrar(M(1, { tickets: 40 }), 'tickets', 42), null, 'nunca sube: callaría en otra pestaña algo que no ha sonado');
  assert.deepEqual(L.notifMemoriaAlEntrar(M(1, { tickets: 500, chat: 3 }), 'tickets', 42), { t: 1, ya: { tickets: 42, chat: 3 } });
  for (const malo of ['', '{', 'null', '7', '"x"', '{"ya":7}', '{"t":"x","ya":{"tickets":"x"}}']) assert.deepEqual(L.notifLeerMemoria(malo), { t: 0, ya: {} }, malo);
});

test('los textos solo llevan cantidades', () => {
  assert.equal(L.notifEtiqueta(0), 'Notificaciones: ninguna nueva'); assert.equal(L.notifEtiqueta(1), 'Notificaciones: 1 nueva'); assert.equal(L.notifEtiqueta(3), 'Notificaciones: 3 nuevas');
  assert.equal(L.notifCantidad(99), '99'); assert.equal(L.notifCantidad(120), '99+');
  assert.equal(L.notifTextoTickets(1), '1 ticket nuevo'); assert.equal(L.notifTextoTickets(4), '4 tickets nuevos');
  assert.equal(L.notifTextoMonitoreos(1), '1 monitoreo nuevo de calidad'); assert.equal(L.notifTextoMonitoreos(2), '2 monitoreos nuevos de calidad');
});

// ── Pestañas de mentira: el notificaciones.js real, con la memoria del navegador y el candado compartidos entre pestañas ──
function navegador() {
  const guardado = new Map(); let cola = Promise.resolve();
  return {
    guardado,
    localStorage: { getItem: (k) => (guardado.has(k) ? guardado.get(k) : null), setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) },
    locks: { request: (_, f) => { const r = cola.then(f); cola = r.catch(() => {}); return r; } },
  };
}
function pestana(nav, op) {
  const o = Object.assign({ id: 7, deja: () => true }, op), tocados = [];
  const ctx = { console, setTimeout, clearTimeout, localStorage: nav.localStorage, navigator: { locks: o.sinCandado ? undefined : nav.locks },
    Date: o.reloj ? class extends Date { static now() { return o.reloj(); } } : Date,
    authToken: 'x', currentUser: o.id === null ? null : { id: o.id }, verComoActivo: () => !!o.verComo,
    Audio: class { constructor(src) { this.src = src; } play() { if (!o.deja()) return Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); tocados.push(this.src); return Promise.resolve(); } pause() {} } };
  vm.createContext(ctx);
  vm.runInContext(leer('public/js/notificaciones-logic.js') + '\n' + leer('public/js/notificaciones.js'), ctx);
  return Object.assign(ctx, { tocados });
}
const T = (n, ultimo) => ({ n, ultimo });

test('de entrada activado: suena al llegar una nueva; no por las que ya estaban, ni por las leídas, ni otra vez por la misma', async () => {
  const p = pestana(navegador());
  assert.equal(p.notifSonidoActivo(), true);
  assert.equal(await p.notifRecibir('tickets', T(3, 40)), false); assert.equal(await p.notifRecibir('tickets', T(3, 40)), false);
  assert.equal(await p.notifRecibir('tickets', T(5, 42)), true, 'llegaron dos a la vez');
  assert.deepEqual(p.tocados, ['audio/aviso.wav'], 'un solo sonido');
  assert.equal(await p.notifRecibir('tickets', T(4, 41)), false); assert.equal(await p.notifRecibir('tickets', T(4, undefined)), false);
  assert.equal(await p.notifRecibir('otra', T(1, 1)), false, 'una fuente que nadie registró');
  assert.equal(p.tocados.length, 1);
});

test('dos fuentes a la vez: un sonido; más de 5 segundos después, vuelve a sonar', async () => {
  let ahora = 5e6; const p = pestana(navegador(), { reloj: () => ahora });
  await p.notifRecibir('tickets', T(0, 0)); await p.notifRecibir('monitoreos', T(0, 0));
  assert.deepEqual(await Promise.all([p.notifRecibir('tickets', T(1, 1)), p.notifRecibir('monitoreos', T(1, 90))]), [true, false]);
  ahora += 4000; assert.equal(await p.notifRecibir('tickets', T(2, 2)), false); ahora += 2000; assert.equal(await p.notifRecibir('tickets', T(3, 3)), true);
  assert.equal(p.tocados.length, 2);
});

test('varias pestañas del mismo usuario: suena en una, consulten a la vez o minutos después; otro usuario es aparte', async () => {
  for (const sinCandado of [false, true]) {
    const nav = navegador(); let ahora = 9e6; const op = { reloj: () => ahora, sinCandado }, a = pestana(nav, op), b = pestana(nav, op), c = pestana(nav, op), otra = pestana(nav, Object.assign({ id: 8 }, op));
    for (const p of [a, b, c, otra]) await p.notifRecibir('tickets', T(1, 40));
    assert.equal((await Promise.all([a, b].map((p) => p.notifRecibir('tickets', T(2, 41))))).filter(Boolean).length, 1, 'a la vez');
    ahora += 180000; assert.equal(await c.notifRecibir('tickets', T(2, 41)), false, 'la que consultó tres minutos después');
    assert.equal(await otra.notifRecibir('tickets', T(2, 41)), true, 'a la otra persona sí le suena la suya');
    // Una pestaña abierta después de que llegó: no le suena, y tampoco calla a la que todavía no la había visto.
    const nuevaPestana = pestana(nav, op); ahora += 60000; await nuevaPestana.notifRecibir('tickets', T(3, 42));
    assert.equal(await a.notifRecibir('tickets', T(3, 42)), true);
    assert.equal([a, b, c, nuevaPestana].reduce((t, p) => t + p.tocados.length, 0), 2);
  }
});

test('si el navegador no deja sonar: sin errores, suena la siguiente, y otra pestaña sí puede', async () => {
  const nav = navegador(); let ahora = 3e6, deja = false; const a = pestana(nav, { deja: () => deja, reloj: () => ahora }), b = pestana(nav, { reloj: () => ahora });
  await a.notifRecibir('tickets', T(0, 0)); await b.notifRecibir('tickets', T(0, 0));
  assert.equal(await a.notifRecibir('tickets', T(1, 1)), false); assert.equal(await b.notifRecibir('tickets', T(1, 1)), true, 'la otra pestaña no quedó callada');
  ahora += 60000; deja = true; assert.equal(await a.notifRecibir('tickets', T(1, 1)), false, 'la que se perdió no se repite'); assert.equal(await a.notifRecibir('tickets', T(2, 2)), true);
  const roto = pestana(navegador()); roto.Audio = class { constructor() { throw new Error('sin audio'); } };
  await roto.notifRecibir('tickets', T(0, 0)); assert.equal(await roto.notifRecibir('tickets', T(1, 1)), false);
  const sinMemoria = pestana({ localStorage: { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() {} }, locks: navegador().locks });
  await sinMemoria.notifRecibir('tickets', T(0, 0)); assert.equal(await sinMemoria.notifRecibir('tickets', T(1, 1)), true, 'sin memoria del navegador también suena');
});

test('cada usuario lo silencia y se le recuerda; al activarlo no suena lo que llegó en silencio; «Probar sonido» suena siempre', async () => {
  const nav = navegador(); let ahora = 2e6; const op = { reloj: () => ahora }, a = pestana(nav, op), b = pestana(nav, op);
  await a.notifRecibir('tickets', T(0, 0)); await b.notifRecibir('tickets', T(0, 0));
  a.notifCambiarSonido(); assert.equal(a.notifSonidoActivo(), false); assert.equal(b.notifSonidoActivo(), false, 'vale para sus otras pestañas');
  assert.equal(pestana(nav, op).notifSonidoActivo(), false, 'se recuerda al volver a entrar'); assert.equal(pestana(nav, { id: 8 }).notifSonidoActivo(), true, 'a otra persona no le cambia');
  assert.equal(await a.notifRecibir('tickets', T(1, 1)), false); assert.equal(await a.notifProbarSonido(null), true); assert.equal(a.tocados.length, 1);
  a.notifCambiarSonido(); ahora += 60000; assert.equal(await b.notifRecibir('tickets', T(1, 1)), false, 'llegó en silencio'); assert.equal(await b.notifRecibir('tickets', T(2, 2)), true);
});

test('lo que crea uno mismo no le suena; sin sesión o en «ver como» no hay nada; al salir se arranca de cero', async () => {
  const nav = navegador(), a = pestana(nav), b = pestana(nav);
  await a.notifRecibir('tickets', T(1, 40)); await b.notifRecibir('tickets', T(1, 40)); a.notifPropia('tickets', 41);
  assert.equal(await a.notifRecibir('tickets', T(2, 41)), false); assert.equal(await b.notifRecibir('tickets', T(2, 41)), false);
  a.notifAlSalir(); assert.equal(await a.notifRecibir('tickets', T(3, 60)), false, 'la persona que entra después arranca de cero');
  const v = pestana(nav, { verComo: true }); await v.notifRecibir('tickets', T(1, 70)); assert.equal(await v.notifRecibir('tickets', T(2, 71)), false);
  a.authToken = null; assert.equal(await a.notifRecibir('tickets', T(4, 61)), false); assert.equal(a.tocados.length + b.tocados.length + v.tocados.length, 0);
});

test('listo para el chat interno: se registra desde afuera, sin tocar notificaciones.js', async () => {
  const p = pestana(navegador()); let abierto = 0;
  p.notifRegistrar('chat', { texto: (n) => n + ' mensajes nuevos', abrir: () => { abierto++; } });
  await p.notifRecibir('chat', T(0, 0)); assert.equal(await p.notifRecibir('chat', T(2, 15)), true); p.notifPropia('chat', 16); assert.equal(await p.notifRecibir('chat', T(2, 16)), false);
  assert.equal(p.tocados.length, 1); assert.equal(abierto, 0);
});

// ── Servidor ──
const tk = {};
before(async () => {
  const crear = async (user, rol, campana) => { db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)').run('Persona Inventada ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), campana || null); return tokenFor(user, 'Clave#2026x'); };
  tk.admin = await tokenFor('admin', MASTER_PASSWORD); tk.rep = await crear('notif_rep', 'REPORTES'); tk.ase = await crear('notif_ase', 'ASESOR', 'MOBILIZE'); tk.otra = await crear('notif_otra', 'ASESOR', 'MOBILIZE');
});

test('las dos consultas de siempre traen el número de la más nueva sin ver; nada más', async () => {
  const contador = async (t) => (await request(app).get('/api/tickets/contador').set(H(t))).body, crear = async () => (await request(app).post('/api/tickets').set(H(tk.ase)).send({ tipo: 'PREGUNTA', campana: 'GENERAL', descripcion: 'Texto inventado' })).body.ticket.id;
  const antes = await contador(tk.admin); assert.deepEqual(Object.keys(antes).sort(), ['nuevos', 'ultimo']); const t1 = await crear(), t2 = await crear();
  assert.deepEqual(await contador(tk.rep), { nuevos: antes.nuevos + 2, ultimo: t2 });
  await request(app).put('/api/tickets/' + t2 + '/estado').set(H(tk.admin)).send({ estado: 'RESUELTO' }); assert.deepEqual(await contador(tk.admin), { nuevos: antes.nuevos + 1, ultimo: t1 });
  assert.equal((await request(app).get('/api/tickets/contador').set(H(tk.ase))).status, 403);

  const mios = async (t) => (await request(app).get('/api/monitoreos/mios/nuevos').set(H(t))).body; assert.deepEqual(await mios(tk.ase), { count: 0, ultimo: 0 });
  const id = db.prepare("SELECT id FROM users WHERE user = 'notif_ase'").get().id, m = db.prepare("INSERT INTO monitoreos (campana, asesor, asesorUserId, puntaje, fecha, mes, evaluador, answers, createdAt) VALUES ('MOBILIZE', 'Persona Inventada notif_ase', ?, 90, '2026-12-29', '2026-12', 'Evaluadora Inventada', '{}', '2026-12-29T10:00:00.000Z')");
  const m1 = Number(m.run(id).lastInsertRowid), m2 = Number(m.run(id).lastInsertRowid); assert.deepEqual(await mios(tk.ase), { count: 2, ultimo: m2 });
  await request(app).put('/api/monitoreos/' + m2 + '/visto').set(H(tk.ase)); assert.deepEqual(await mios(tk.ase), { count: 1, ultimo: m1 }); assert.deepEqual(await mios(tk.otra), { count: 0, ultimo: 0 }, 'cada asesora, lo suyo');
});

test('el tono: archivo propio, liviano, el que sale del generador; se sirve de aquí mismo y la CSP no cambia', async () => {
  const { generar } = require('../../scripts/sonido/generar-aviso.js'), wav = fs.readFileSync(path.join(RAIZ, 'public/audio/aviso.wav'));
  assert.ok(wav.equals(generar()), 'si se cambia el generador, hay que volver a correrlo'); assert.ok(wav.length < 25000, 'liviano: ' + wav.length); assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE');
  const muestras = Array.from({ length: (wav.length - 44) / 2 }, (_, i) => Math.abs(wav.readInt16LE(44 + i * 2))); assert.ok(Math.max(...muestras) < 0.35 * 32767, 'suave'); assert.ok(Math.max(...muestras.slice(-20)) < 10, 'termina en silencio');
  const r = await request(app).get('/audio/aviso.wav'); assert.equal(r.status, 200); assert.match(r.headers['content-type'], /^audio\//);
  const csp = r.headers['content-security-policy']; assert.match(csp, /default-src 'self'/); assert.doesNotMatch(csp, /media-src/); assert.doesNotMatch(csp.replace(/'self'|data:/g, ''), /https?:|blob:|\*/);
  assert.doesNotMatch(leer('public/js/notificaciones.js') + leer('public/js/notificaciones-logic.js'), /https?:\/\/|apiRequest|fetch\(|setInterval/, 'ni páginas externas ni consultas nuevas');
});

test('la página la carga y las consultas siguen al mismo ritmo de siempre', () => {
  const html = leer('public/index.html'); assert.match(html, /css\/notificaciones\.css/); assert.ok(html.indexOf('js/iconos.js') < html.indexOf('js/notificaciones-logic.js')); assert.ok(html.indexOf('js/notificaciones-logic.js') < html.indexOf('js/notificaciones.js'));
  assert.match(leer('public/js/tickets.js'), /TK_INTERVALO_CONTADOR_MS = 5 \* 60 \* 1000/); assert.equal(require('../../public/js/calidad-sondeo-logic.js').CAL_SONDEO_ASESOR_MS, 3 * 60 * 1000);
  for (const f of ['session', 'ver-como']) assert.match(leer('public/js/' + f + '.js'), /notifAlSalir\(\)/, f);
});
