// b4-b5-b6-wolkvox-rutas-14dic.test.js — revisión del 11/12/2026 (B4, B5 y B6), rutas de Wolkvox:
//  - B4: si lo apagado es el módulo (no el interruptor), «Ejecutar ahora» dice «El módulo X está apagado». Antes se
//    comparaba con la réplica de MOBILIZE (borrada) y el aviso siempre culpaba al interruptor.
//  - B5: una corrida que termina sin ninguna consulta (apagada, ocupada…) no deja corriendo la espera de 10 min:
//    vuelve la marca anterior. Vale para «Ejecutar ahora» y para el hueco de julio del MOBILIZE real.
//  - B6a: cada consulta cuenta en el tope del día con la hora real en que se hace (una corrida que pasa la medianoche
//    anota en el día nuevo las consultas de después de las 00:00).
//  - B6b: «Probar» y los diagnósticos que consultan Wolkvox responden «Ya hay una corrida en curso» mientras corre el
//    programador o un «Ejecutar ahora». El «Diagnóstico de red» no consulta Wolkvox y sigue.
// Wolkvox FALSO (siempre «0 records», así no se escribe nada) y datos INVENTADOS.
'use strict';
const { test, mock, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const rutaWv = require('../routes/wolkvox');
const auto = require('../wolkvox-auto');
const wv = require('../wolkvox');
const { fechaLimitesHoyColombia } = require('../fecha-limites');

const TOKEN = 'TOKEN-FALSO-B456-no-es-real-0123456789';
const SERVIDOR = 'servidorfalsob456';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: TOKEN, WOLKVOX_ORLANT_SERVIDOR: SERVIDOR };
process.env.WOLKVOX_ORLANT_TOKEN = TOKEN;
process.env.WOLKVOX_ORLANT_SERVIDOR = SERVIDOR;
const H = (t) => ({ Authorization: 'Bearer ' + t });
const vacio = () => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '0 records were found', data: [] }) });
// Un mes ya cerrado (el anterior al de hoy): «Ejecutar ahora» del ORLANT real solo acepta meses cerrados.
const MES = (() => { const [y, m] = fechaLimitesHoyColombia().slice(0, 7).split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); })();

let pedidos = [];
let interruptor = true;
let lista = 'flujo';
app.locals.wolkvoxInterruptor = async () => interruptor;
app.locals.wolkvoxValor = async () => lista;
app.locals.wolkvoxDormir = async () => {};
app.locals.wolkvoxFetch = (url) => { pedidos.push(new URL(url).searchParams.get('api')); return vacio(); };
auto.asegurarTablas(db);
beforeEach(() => { rutaWv._reiniciarEspera(); pedidos = []; interruptor = true; lista = 'flujo'; });

const ejecutar = (t, extra) => request(app).post('/api/wolkvox/auto/ejecutar').set(H(t)).send(Object.assign({ campana: 'ORLANT', mes: MES }, extra || {}));
function diferido() { let ok; const promesa = new Promise((r) => { ok = r; }); return { promesa, ok }; }
// Un «Ejecutar ahora» que se queda esperando su interruptor: el candado queda tomado hasta soltarlo (sin consultar).
function corridaRetenida() {
  const d = diferido();
  const corrida = auto.ejecutarAhora({ db, destino: 'orlant_real', env: ENV, leerInterruptor: () => d.promesa });
  return { soltar: async () => { d.ok(false); return corrida; } };
}

test('B4: con el interruptor en 1 y el módulo fuera de la lista, el aviso dice que el módulo está apagado', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  lista = 'flujo'; // sin «cdr» ni «whatsapp»
  const r = await ejecutar(admin, { modulo: 'cdr' });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.codigo, 'apagada');
  assert.equal(r.body.error, 'El módulo cdr está apagado (no está «cdr» en WOLKVOX_ORLANT_AUTO_MODULOS en SSM)');
  // La ocupación de WhatsApp no tiene interruptor propio: va con «whatsapp» (la misma descarga de chat_1).
  rutaWv._reiniciarEspera();
  const r2 = await ejecutar(admin, { modulo: 'ocupacion_whatsapp' });
  assert.equal(r2.status, 409, JSON.stringify(r2.body));
  assert.equal(r2.body.error, 'El módulo ocupacion_whatsapp está apagado (no está «whatsapp» en WOLKVOX_ORLANT_AUTO_MODULOS en SSM)');
  assert.deepEqual(pedidos, [], 'no consultó Wolkvox');
});

test('B4: con el interruptor apagado el aviso sigue culpando al interruptor, y con el Flujo fuera de la lista, al Flujo', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  interruptor = false;
  const r = await ejecutar(admin, { modulo: 'cdr' });
  assert.equal(r.status, 409, JSON.stringify(r.body));
  assert.equal(r.body.error, 'La consulta automática está apagada (WOLKVOX_ORLANT_AUTO_ACTIVO no es 1 en SSM)');
  rutaWv._reiniciarEspera();
  interruptor = true;
  lista = 'cdr';
  const r2 = await ejecutar(admin); // el Flujo suelto
  assert.equal(r2.status, 409, JSON.stringify(r2.body));
  assert.equal(r2.body.error, 'El Flujo está apagado (no está «flujo» en WOLKVOX_ORLANT_AUTO_MODULOS en SSM)');
  assert.deepEqual(pedidos, []);
});

test('B5: «Ejecutar ahora» que no consultó nada (apagada u ocupada) no deja la espera de 10 min; si consultó, sí', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  interruptor = false;
  const r1 = await ejecutar(admin);
  assert.equal(r1.status, 409, JSON.stringify(r1.body));
  assert.equal(r1.body.codigo, 'apagada');
  interruptor = true;
  lista = 'cdr';
  const r2 = await ejecutar(admin); // enseguida, sin esperar 10 min
  assert.equal(r2.status, 409, 'no 429: ' + JSON.stringify(r2.body));
  assert.equal(r2.body.codigo, 'apagada');
  const ret = corridaRetenida();
  let r3;
  try { r3 = await ejecutar(admin); } finally { await ret.soltar(); }
  assert.equal(r3.status, 409, JSON.stringify(r3.body));
  assert.equal(r3.body.codigo, 'ocupada');
  // Ahora sí corre una tanda de 2 días: consultó, así que la espera de 10 min queda.
  lista = 'flujo';
  const tanda = { desde: MES + '-01', hasta: MES + '-02' };
  const r4 = await ejecutar(admin, tanda);
  assert.equal(r4.status, 200, JSON.stringify(r4.body));
  assert.equal(r4.body.consultas, 2);
  assert.deepEqual(pedidos, ['skill_1', 'skill_1']);
  const r5 = await ejecutar(admin, tanda);
  assert.equal(r5.status, 429, JSON.stringify(r5.body));
  assert.equal(r5.body.codigo, 'espera');
  assert.equal(pedidos.length, 2);
});

test('B5: el hueco de julio del MOBILIZE real que no consultó nada tampoco deja la espera', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  interruptor = false;
  const hueco = () => request(app).post('/api/wolkvox/real/hueco').set(H(admin)).send({ mes: '2026-07' });
  const r1 = await hueco();
  assert.equal(r1.status, 409, JSON.stringify(r1.body));
  assert.equal(r1.body.codigo, 'apagada');
  const r2 = await hueco();
  assert.equal(r2.status, 409, 'no 429: ' + JSON.stringify(r2.body));
  assert.equal(r2.body.codigo, 'apagada');
  assert.deepEqual(pedidos, []);
});

test('B6a: un «Ejecutar ahora» que pasa la medianoche anota cada consulta en el día en que se hizo (Flujo y módulo)', async () => {
  const ANTES = Date.parse('2027-01-01T04:59:50Z'); // 31/12/2026, 23:59:50 en Colombia
  const DESPUES = Date.parse('2027-01-01T05:00:10Z'); // 01/01/2027, 00:00:10 en Colombia
  const uso = (ms) => wv.usoDelDia(db, 'ORLANT', new Date(ms));
  for (const modulo of ['flujo', 'cdr']) {
    const u31 = uso(ANTES);
    const u01 = uso(DESPUES);
    const pedidas = [];
    let r;
    mock.timers.enable({ apis: ['Date'], now: ANTES });
    try {
      r = await auto.ejecutarAhora({
        db, env: ENV, destino: 'orlant_real', modulo, mes: '2026-11', desde: '2026-11-29', hasta: '2026-11-30',
        leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr', dormir: async () => {},
        fetchImpl: (url) => { pedidas.push(new URL(url).searchParams.get('api')); if (pedidas.length === 1) mock.timers.setTime(DESPUES); return vacio(); },
      });
    } finally { mock.timers.reset(); }
    assert.equal(r.estado, 'ok', modulo + ': ' + JSON.stringify(r));
    assert.equal(r.consultas, 2, modulo);
    assert.equal(pedidas.length, 2, modulo);
    assert.equal(uso(ANTES) - u31, 1, modulo + ': la primera consulta, el 31/12');
    assert.equal(uso(DESPUES) - u01, 1, modulo + ': la segunda, el 01/01 (antes quedaban las dos en el 31/12)');
  }
});

test('B6a: el programador también anota cada consulta con su reloj en el momento de consultar', async () => {
  const reloj = { ahora: new Date('2026-12-20T12:00:00Z') }; // 20/12, 7:00 de Colombia
  const DIA2 = new Date('2026-12-21T12:00:00Z');
  const uso20 = wv.usoDelDia(db, 'ORLANT', reloj.ahora);
  const uso21 = wv.usoDelDia(db, 'ORLANT', DIA2);
  const pedidas = [];
  const p = auto.iniciar(db, {
    reloj: () => reloj.ahora, cadaMs: 3600 * 1000, env: ENV, dormir: async () => {}, logEvent: () => {},
    leerInterruptor: async (_env, nombre) => nombre === 'WOLKVOX_ORLANT_AUTO_ACTIVO',
    leerValor: async () => 'flujo,cdr',
    fetchImpl: (url) => { pedidas.push(new URL(url).searchParams.get('api')); reloj.ahora = DIA2; return vacio(); },
  });
  try { await p.tick(); } finally { p.detener(); }
  assert.deepEqual(pedidas, ['skill_1', 'cdr_1'], 'el ORLANT real: Flujo y CDR del día anterior');
  assert.equal(wv.usoDelDia(db, 'ORLANT', new Date('2026-12-20T12:00:00Z')) - uso20, 1, 'skill_1 con la hora de su consulta');
  assert.equal(wv.usoDelDia(db, 'ORLANT', DIA2) - uso21, 1, 'cdr_1 con la hora de su consulta (no la del inicio de la corrida)');
});

test('B6b: con una corrida en curso, «Probar» y el diagnóstico de la ocupación responden «Ya hay una corrida en curso»', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const ret = corridaRetenida();
  let p, o;
  try {
    p = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: 'ORLANT' });
    o = await request(app).post('/api/wolkvox/diagnostico-ocupacion').set(H(admin)).send({ campana: 'ORLANT', mes: MES });
  } finally { await ret.soltar(); }
  assert.equal(p.status, 409, JSON.stringify(p.body));
  assert.equal(p.body.codigo, 'ocupada');
  assert.equal(p.body.error, 'Ya hay una corrida en curso');
  assert.equal(o.status, 409, JSON.stringify(o.body));
  assert.equal(o.body.codigo, 'ocupada');
  assert.equal(o.body.error, 'Ya hay una corrida en curso');
  assert.deepEqual(pedidos, [], 'no consultó Wolkvox');
  // Libre otra vez: «Probar» consulta, y la respuesta «ocupada» no le gastó su espera de 30 s.
  const p2 = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: 'ORLANT' });
  assert.equal(p2.status, 200, JSON.stringify(p2.body));
  assert.deepEqual(pedidos, ['skill_1']);
});

test('B6b: con el programador corriendo, «Probar» también espera; el «Diagnóstico de red» (sin Wolkvox) sigue', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const d = diferido();
  const prog = auto.iniciar(db, { reloj: () => new Date('2026-11-03T12:01:00Z'), cadaMs: 3600 * 1000, env: ENV, leerInterruptor: () => d.promesa, fetchImpl: () => { throw new Error('no debe consultar'); } });
  app.locals.wolkvoxRed = { lookup: async () => [{ address: '192.0.2.10', family: 4 }], tcp: async () => {}, tls: async () => ({ protocolo: 'TLSv1.3' }) };
  let p, red;
  try {
    const enCurso = prog.tick();
    await new Promise((ok) => setImmediate(ok));
    p = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: 'ORLANT' });
    red = await request(app).post('/api/wolkvox/diagnostico-red').set(H(admin)).send({ campana: 'ORLANT' });
    d.ok(false);
    await enCurso;
  } finally { prog.detener(); delete app.locals.wolkvoxRed; }
  assert.equal(p.status, 409, JSON.stringify(p.body));
  assert.equal(p.body.codigo, 'ocupada');
  assert.equal(red.status, 200, JSON.stringify(red.body));
  assert.deepEqual(pedidos, []);
});
