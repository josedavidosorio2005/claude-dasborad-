// faseE10-tipif-whatsapp-solo-colas.test.js — Fase E10 (Edwin, reunión 03/12/2026): en la Tipificación de WhatsApp de
// ORLANT, el selector de cola y las cifras muestran solo colas de WhatsApp (las que dicen WHATSAPP) y la salida (código
// de skill 0). Los chats que Wolkvox (chat_1) trae con una cola de LLAMADAS no salen en esa vista. Filtro de lectura: la
// base no cambia. Llamadas y los demás clientes, igual. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');

const ins = db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, tipificacion, skill, skillId, tipoInteraccion, createdAt)
  VALUES (?, ?, 'ASESORA FICTICIA E10', ?, ?, ?, ?, ?, '2026-12-03T00:00:00Z')`);
function sembrar(campana) {
  ins.run(campana, 'WHATSAPP', '2026-11-04', 'AGENDADA_FICTICIA', 'WHATSAPP GENERAL', '4327', null);
  ins.run(campana, 'WHATSAPP', '2026-11-04', 'AGENDADA_FICTICIA', 'WHATSAPP 3P', '4306', null);
  ins.run(campana, 'WHATSAPP', '2026-11-05', 'SALIDA_FICTICIA', 'WHATSAPP DE SALIDA', '0', 'outbound_ma');
  ins.run(campana, 'WHATSAPP', '2026-11-05', 'LLAMADA_EN_WA_FICTICIA', 'CALL INBOUND ORLANT GENERAL', '4000', null);
  ins.run(campana, 'WHATSAPP', '2026-11-06', 'LLAMADA_EN_WA_FICTICIA', 'ATENCION TUTELAS', '4362', null);
  ins.run(campana, 'WHATSAPP', '2026-11-06', 'LLAMADA_EN_WA_FICTICIA', 'CANCELACIONES Y REPROGRAMACION', '4070', null);
  ins.run(campana, 'WHATSAPP', '2026-10-06', 'LLAMADA_EN_WA_FICTICIA', 'CALL INBOUND ORLANT 3P', '4001', null);
  ins.run(campana, 'LLAMADAS', '2026-11-05', 'LLAMADA_FICTICIA', 'CALL INBOUND ORLANT GENERAL', '4000', 'inbound');
}
db.prepare("DELETE FROM tipificaciones WHERE campana IN ('ORLANT', 'HOSPITAL LA MARIA')").run();
sembrar('ORLANT');
sembrar('HOSPITAL LA MARIA'); // 04/12: Aurora ya tiene su propio filtro (pedido de Edwin), el «otro cliente» es HLM

let token;
const get = async (ruta) => {
  token = token || await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api' + ruta).set('Authorization', 'Bearer ' + token);
  assert.equal(r.status, 200, ruta + ' → ' + JSON.stringify(r.body));
  return r.body;
};

test('E10: el selector de cola de WhatsApp de ORLANT solo trae colas de WhatsApp (y la salida)', async () => {
  const op = await get('/calidad/tipificacion/opciones?campana=ORLANT&canal=WHATSAPP');
  assert.deepEqual(op.skills, ['WHATSAPP 3P', 'WHATSAPP DE SALIDA', 'WHATSAPP GENERAL']);
  assert.deepEqual(op.meses, ['2026-11'], 'un mes que solo tiene chats de colas de llamadas no aparece');
});

test('E10: las cifras de la vista de WhatsApp de ORLANT no cuentan los chats de colas de llamadas', async () => {
  const t = await get('/calidad/tipificacion/por-tipo?campana=ORLANT&canal=WHATSAPP&mes=2026-11');
  assert.equal(t.total, 3);
  assert.ok(!t.todas.some((x) => x.tipificacion === 'LLAMADA_EN_WA_FICTICIA'));
  const c = await get('/calidad/tipificacion/por-tipo?campana=ORLANT&canal=WHATSAPP&mes=2026-11&skill=' + encodeURIComponent('CALL INBOUND ORLANT GENERAL'));
  assert.equal(c.total, 0, 'ni pidiendo esa cola a mano');
  const tot = await get('/calidad/tipificacion/totales?campana=ORLANT&canal=WHATSAPP&mes=2026-11');
  assert.equal(tot.porTipo ? tot.porTipo.total : tot.total, 3);
});

test('E10: Llamadas de ORLANT y el WhatsApp de otro cliente siguen igual; la base no cambia', async () => {
  const ll = await get('/calidad/tipificacion/opciones?campana=ORLANT&canal=LLAMADAS');
  assert.ok(ll.skills.includes('CALL INBOUND ORLANT GENERAL'));
  const au = await get('/calidad/tipificacion/opciones?campana=' + encodeURIComponent('HOSPITAL LA MARIA') + '&canal=WHATSAPP');
  assert.ok(au.skills.includes('ATENCION TUTELAS'), 'el filtro es solo de ORLANT');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND canal = 'WHATSAPP'").get().n, 7, 'nada se borra');
});

test('E10: una cola sin mapear de una carga manual («Skill <código>») no se pierde', async () => {
  ins.run('ORLANT', 'WHATSAPP', '2026-09-02', 'GESTION_FICTICIA', 'Skill 4999', '4999', null);
  const op = await get('/calidad/tipificacion/opciones?campana=ORLANT&canal=WHATSAPP');
  assert.ok(op.skills.includes('Skill 4999'));
  assert.equal((await get('/calidad/tipificacion/por-tipo?campana=ORLANT&canal=WHATSAPP&mes=2026-09')).total, 1);
});
