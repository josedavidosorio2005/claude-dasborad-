// faseAU4-aurora-espera-2min.test.js — Fase AU4 (autorización escrita del usuario, 26/11/2026): «Ejecutar ahora» de
// la réplica «CLINICA AURORA PRUEBAS API» espera 2 min entre una y otra (para cargar su histórico de 2026). Las demás
// (ORLANT réplica; el hueco del real) siguen con 10 min. Una consulta detrás de otra: el candado sigue igual.
// Wolkvox FALSO; nunca sale a la red.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
// Retiro del 04/12/2026: la réplica quedó oculta para todos (`activo = 0` en su fila del registro). Esta prueba es de
// su panel: la vuelve a mostrar con ese único valor, como lo haría la migración que la devuelva.
require('./helpers').db.prepare("UPDATE clientes_registro SET activo = 1 WHERE nombre = 'CLINICA AURORA PRUEBAS API'").run();
const D = require('../wolkvox-destinos');
const rutaWv = require('../routes/wolkvox');

const H = (t) => ({ Authorization: 'Bearer ' + t });
// Revisión B5 (14/12/2026): la espera solo corre si la corrida consultó algo; sin token la corrida no consulta. Tokens
// falsos para que cada «Ejecutar ahora» haga su consulta al Wolkvox falso (que responde «0 records»: no escribe nada).
process.env.WOLKVOX_AURORA_TOKEN = 'TOKEN-FALSO-AU4-no-es-real-0123456789';
process.env.WOLKVOX_AURORA_SERVIDOR = 'servidorfalsoau4';
process.env.WOLKVOX_ORLANT_TOKEN = 'TOKEN-FALSO-AU4-no-es-real-9876543210';
process.env.WOLKVOX_ORLANT_SERVIDOR = 'servidorfalsoau4o';
app.locals.wolkvoxDormir = async () => {};
app.locals.wolkvoxInterruptor = async () => true;
app.locals.wolkvoxValor = async () => 'flujo,cdr,whatsapp';
app.locals.wolkvoxFetch = () => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '0 records were found', data: [] }) });
let admin;
before(async () => { admin = await tokenFor('admin', MASTER_PASSWORD); });

test('destinos: solo la réplica de Aurora espera 2 min; las demás, la de siempre', () => {
  assert.equal(D.DESTINOS.aurora_replica.esperaEjecutarMs, 2 * 60 * 1000);
  for (const [k, d] of Object.entries(D.DESTINOS)) if (k !== 'aurora_replica') assert.equal(d.esperaEjecutarMs, undefined, k);
});

test('ruta: Aurora pide esperar 2 min; ORLANT réplica, 10 min', async () => {
  rutaWv._reiniciarEspera();
  const ej = (campana) => request(app).post('/api/wolkvox/auto/ejecutar').set(H(admin)).send({ campana, modulo: 'whatsapp', mes: '2026-10' });
  const a1 = await ej('CLINICA AURORA PRUEBAS API');
  assert.equal(a1.status, 200, JSON.stringify(a1.body));
  const a2 = await ej('CLINICA AURORA PRUEBAS API');
  assert.equal(a2.status, 429);
  assert.match(a2.body.error, /^Espera 2 min/);
  const o1 = await ej('ORLANT PRUEBAS API');
  assert.equal(o1.status, 200, JSON.stringify(o1.body));
  const o2 = await ej('ORLANT PRUEBAS API');
  assert.equal(o2.status, 429);
  assert.match(o2.body.error, /^Espera 10 min/);
  // Fase AUR1: antes 404; la Aurora real sí tiene «Ejecutar ahora», pero sin la espera corta de la réplica (comparten la
  // operación AURORA, así que espera los 10 min de siempre).
  const real = await ej('CLINICA AURORA');
  assert.equal(real.status, 429);
  assert.match(real.body.error, /^Espera 10 min/);
  rutaWv._reiniciarEspera();
});
