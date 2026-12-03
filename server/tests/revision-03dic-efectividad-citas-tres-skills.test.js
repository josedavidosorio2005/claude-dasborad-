// revision-03dic-efectividad-citas-tres-skills.test.js — Revisión del 03/12/2026: en ORLANT, «Efectividad de Citas»
// divide entre las llamadas contestadas de Tráfico de Llamadas. Desde la Fase E7 esa pestaña (y Total tráfico, Fase
// E8) cuenta solo CALL INBOUND ORLANT 3P, CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES; Efectividad seguía sumando
// también las otras skills de las bases manuales. No se borra nada. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, tokenFor, MASTER_PASSWORD, db } = require('./helpers');

const auth = (t) => ({ Authorization: `Bearer ${t}` });

test('ORLANT: Efectividad de Citas usa las contestadas de las 3 skills, igual que Tráfico de Llamadas y Total tráfico', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const fila = (fecha, linea) => ['ASESOR DEMO', 'SEDE DEMO', 'EX', 'ESP', 'PROF', fecha + ' 08:00:00', linea, 'EPS DEMO'];
  const c = await request(app).post('/api/calidad/agendas/carga').set(auth(admin))
    .send({ campana: 'ORLANT', filas: [fila('2026-05-04', 'GENERAL'), fila('2026-05-05', '3P'), fila('2026-05-06', '3P')] });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  const ts = '01/01/2026 00:00:00';
  const voz = db.prepare('INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?,?,?,?,?,?)');
  voz.run('ORLANT', '2026-05-04', 'CALL INBOUND ORLANT GENERAL', 12, 10, ts);
  voz.run('ORLANT', '2026-05-04', 'CALL INBOUND ORLANT 3P', 6, 5, ts);
  voz.run('ORLANT', '2026-05-05', 'REGIMEN ESPECIALES', 3, 3, ts);
  // Skills de las bases manuales que Tráfico de Llamadas ya no cuenta (Fase E7): tampoco suman aquí.
  voz.run('ORLANT', '2026-05-04', 'CONFIRMACIONES', 40, 30, ts);
  voz.run('ORLANT', '2026-05-05', 'CANCELACIONES Y REPROGRAMACION', 9, 8, ts);
  voz.run('ORLANT', '2026-05-06', 'ATENCION TUTELAS', 4, 2, ts);
  db.prepare('INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES (?,?,?,?,?,?,?)')
    .run('ORLANT', 'WHATSAPP ORLANT 3P', '2026-05-04', '2026-05-04', 7, 6, ts);

  const m = await request(app).get('/api/calidad/efectividad-citas/mensual?campana=ORLANT').set(auth(admin));
  assert.equal(m.status, 200);
  assert.deepEqual(m.body.find((f) => f.mes === '2026-05'), { mes: '2026-05', agendas: 3, llamadasContestadas: 18, whatsappContestados: 6, contactos: 24 });

  // La misma cifra de llamadas contestadas que Total tráfico y que Tráfico de Llamadas en ese mes.
  const tt = await request(app).get('/api/calidad/total-trafico/mensual?campana=ORLANT').set(auth(admin));
  assert.equal(tt.body.find((f) => f.mes === '2026-05').llamadasContestadas, 18);
  const d = await request(app).get('/api/calidad/nivel-servicio/diario?campana=ORLANT').set(auth(admin));
  assert.equal(d.body.filter((f) => String(f.fecha).startsWith('2026-05')).reduce((a, f) => a + f.contestadas, 0), 18);

  // No se borra nada: las otras skills siguen guardadas.
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND substr(fecha,1,7) = '2026-05'").get().n, 6);
});
