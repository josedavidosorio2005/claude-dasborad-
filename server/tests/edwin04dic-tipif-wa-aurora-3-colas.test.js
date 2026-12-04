// edwin04dic-tipif-wa-aurora-3-colas.test.js — Pedido de Edwin (reunión 04/12/2026), igual que la Fase E10 de ORLANT:
// en la Tipificación de WhatsApp de la Aurora real («CLINICA AURORA») solo salen las 3 colas del Tráfico de WhatsApp
// (Confirmaciones, Recordaciones 3 días y WhatsApp: por nombre, sin distinguir mayúsculas ni tildes, o por su código) y
// la salida. Las demás colas (por ejemplo las de líneas internas o una de llamadas) no salen ni en el selector ni en las
// cifras. Filtro de lectura: la base no cambia. Llamadas, ORLANT y los demás clientes, igual. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { waSoloColasSql } = require('../tipificaciones');

const AU = 'CLINICA AURORA';
const ins = db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, tipificacion, skill, skillId, tipoInteraccion, createdAt)
  VALUES (?, ?, 'ASESORA FICTICIA AU04', ?, ?, ?, ?, ?, '2026-12-04T00:00:00Z')`);
function sembrar(campana) {
  // Las 3 colas (por nombre de la API, por nombre con tildes y minúsculas, por código sin nombre y por nombre sin código).
  ins.run(campana, 'WHATSAPP', '2026-12-01', 'AGENDADA_FICTICIA', 'WHATSAPP', '4019', null);
  ins.run(campana, 'WHATSAPP', '2026-12-01', 'CONFIRMADA_FICTICIA', 'CONFIRMACIONES WHATSAPP', '4062', null);
  ins.run(campana, 'WHATSAPP', '2026-12-02', 'RECORDADA_FICTICIA', 'Recordaciones 3 Días', '4063', null);
  ins.run(campana, 'WHATSAPP', '2026-11-20', 'AGENDADA_FICTICIA', 'Skill 4019', '4019', null); // carga manual sin mapear
  ins.run(campana, 'WHATSAPP', '2026-11-21', 'AGENDADA_FICTICIA', 'whatsapp', null, null); // solo el nombre
  // La salida (código 0), como en ORLANT.
  ins.run(campana, 'WHATSAPP', '2026-12-02', 'SALIDA_FICTICIA', 'WHATSAPP DE SALIDA', '0', 'outbound_ma');
  // Otras colas: no salen.
  ins.run(campana, 'WHATSAPP', '2026-12-02', 'OTRA_COLA_FICTICIA', 'AREA COLA FICTICIA', '4900', null);
  ins.run(campana, 'WHATSAPP', '2026-12-03', 'OTRA_COLA_FICTICIA', 'Skill 4901', '4901', null);
  ins.run(campana, 'WHATSAPP', '2026-12-03', 'OTRA_COLA_FICTICIA', 'LINEA DE ENTRADA', '4009', null);
  ins.run(campana, 'WHATSAPP', '2026-10-10', 'OTRA_COLA_FICTICIA', 'AREA COLA FICTICIA', '4900', null); // mes solo con otra cola
  // Llamadas: sin cambios.
  ins.run(campana, 'LLAMADAS', '2026-12-02', 'LLAMADA_FICTICIA', 'LINEA DE ENTRADA', '4009', 'inbound');
}
db.prepare("DELETE FROM tipificaciones WHERE campana IN ('CLINICA AURORA', 'HOSPITAL LA MARIA')").run();
sembrar(AU);
sembrar('HOSPITAL LA MARIA');

let token;
const get = async (ruta) => {
  token = token || await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api' + ruta).set('Authorization', 'Bearer ' + token);
  assert.equal(r.status, 200, ruta + ' → ' + JSON.stringify(r.body));
  return r.body;
};
const q = encodeURIComponent;

test('Aurora real: el selector de cola de WhatsApp solo trae las 3 colas del Tráfico de WhatsApp y la salida', async () => {
  const op = await get('/calidad/tipificacion/opciones?campana=' + q(AU) + '&canal=WHATSAPP');
  assert.deepEqual(op.skills.slice().sort(), ['CONFIRMACIONES WHATSAPP', 'Recordaciones 3 Días', 'Skill 4019', 'WHATSAPP', 'WHATSAPP DE SALIDA', 'whatsapp'].sort());
  assert.deepEqual(op.meses, ['2026-11', '2026-12'], 'un mes que solo tiene otras colas no aparece');
});

test('Aurora real: las cifras de WhatsApp no cuentan las otras colas, ni pidiéndolas a mano', async () => {
  const dic = await get('/calidad/tipificacion/por-tipo?campana=' + q(AU) + '&canal=WHATSAPP&mes=2026-12');
  assert.equal(dic.total, 4, '3 colas + la salida');
  assert.ok(!dic.todas.some((x) => x.tipificacion === 'OTRA_COLA_FICTICIA'));
  assert.equal((await get('/calidad/tipificacion/por-tipo?campana=' + q(AU) + '&canal=WHATSAPP&mes=2026-11')).total, 2, 'código sin nombre y nombre sin código');
  const otra = await get('/calidad/tipificacion/por-tipo?campana=' + q(AU) + '&canal=WHATSAPP&mes=2026-12&skill=' + q('AREA COLA FICTICIA'));
  assert.equal(otra.total, 0);
  const tot = await get('/calidad/tipificacion/totales?campana=' + q(AU) + '&canal=WHATSAPP&mes=2026-12');
  assert.equal(tot.porTipo ? tot.porTipo.total : tot.total, 4);
});

test('Aurora real: Llamadas sigue igual, otro cliente sigue igual y la base no cambia', async () => {
  const ll = await get('/calidad/tipificacion/opciones?campana=' + q(AU) + '&canal=LLAMADAS');
  assert.ok(ll.skills.includes('LINEA DE ENTRADA'));
  const hlm = await get('/calidad/tipificacion/opciones?campana=' + q('HOSPITAL LA MARIA') + '&canal=WHATSAPP');
  assert.ok(hlm.skills.includes('AREA COLA FICTICIA'), 'el filtro es solo de la Aurora real');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP'").get(AU).n, 10, 'nada se borra');
  assert.equal(waSoloColasSql(AU, 'LLAMADAS'), '');
  assert.equal(waSoloColasSql('HOSPITAL LA MARIA', 'WHATSAPP'), '');
  assert.notEqual(waSoloColasSql('ORLANT', 'WHATSAPP'), '', 'el de ORLANT (E10) sigue');
});
