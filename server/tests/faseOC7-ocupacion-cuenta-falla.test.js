// faseOC7-ocupacion-cuenta-falla.test.js — Fase OC7 (usuario, 03/12/2026): una cuenta de respaldo de Wolkvox con el
// sufijo «_falla» se suma a la cuenta del mismo nombre sin el sufijo (misma persona) en la ocupación. La base no cambia.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/trafico-logic.js');
const OC = require('../ocupacion');

test('OC7: nombreAsesor quita el sufijo «_falla» (mayúsculas o espacios) y deja los demás nombres igual', () => {
  assert.equal(OC.nombreAsesor('ASESORA FICTICIA OC7_falla'), 'ASESORA FICTICIA OC7');
  assert.equal(OC.nombreAsesor('ASESORA FICTICIA OC7 _FALLA '), 'ASESORA FICTICIA OC7');
  assert.equal(OC.nombreAsesor('ASESORA FALLAS OC7'), 'ASESORA FALLAS OC7');
  assert.equal(OC.nombreAsesor('ASESORA FICTICIA OC7'), 'ASESORA FICTICIA OC7');
});

test('OC7: los días de la cuenta «_falla» se suman a la principal (Σ ocupado ÷ Σ base), sin borrar nada', async () => {
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-08-05', filas: [{ agenteId: '71', agente: 'ASESORA FICTICIA OC7', ocupacion: 50, loginSeg: 3600, ocupadoSeg: 1000, baseSeg: 2000 }] });
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-08-06', filas: [{ agenteId: '72', agente: 'ASESORA FICTICIA OC7_falla', ocupacion: 25, loginSeg: 3600, ocupadoSeg: 1000, baseSeg: 4000 }] });
  const mias = OC.listar(db, 'ORLANT').filter((f) => /FICTICIA OC7/.test(f.agente));
  assert.deepEqual(mias.map((f) => f.agente), ['ASESORA FICTICIA OC7', 'ASESORA FICTICIA OC7']);
  const a = L.ocupacionAgregar(mias, { meses: ['2026-08'], granularidad: 'mes' });
  assert.deepEqual(a.porAsesor.map((x) => [x.agente, x.promedio]), [['ASESORA FICTICIA OC7', 33.3]], '(1000 + 1000) ÷ (2000 + 4000)');
  const t = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/calidad/ocupacion?campana=ORLANT').set('Authorization', 'Bearer ' + t);
  assert.ok(!r.body.some((f) => /_falla$/i.test(f.agente)), 'la API ya no muestra la cuenta «_falla»');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion WHERE agente = 'ASESORA FICTICIA OC7_falla'").get().n, 1, 'la base no cambia');
});
