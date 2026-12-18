// errores-asesora-de-la-lista-18dic.test.js — auditoría del 18/12/2026 (#12, pedido del usuario): «Errores» por API
// aceptaba cualquier nombre de asesora aunque la pantalla usa un desplegable. Ahora crear, editar y «Guardar» exigen una
// asesora de la lista del formulario (alias, usuarios ASESOR de la campaña y las que ya tienen errores). Todo INVENTADO.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const AURORA = 'CLINICA AURORA';
const MES = '2031-02';
const H = (t) => ({ Authorization: 'Bearer ' + t });
let admin, sup;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const user = 'e12_' + Math.random().toString(36).slice(2, 8);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Sintética', user, password: 'ClavePrueba1234', rol: 'SUPERVISOR', perms: { ['supervisa_' + AURORA]: true } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  sup = await tokenFor(user, 'ClavePrueba1234');
  db.prepare("INSERT INTO alias_asesores (campana, alias, canonico, createdAt) VALUES (?, 'usr7712', 'Asesora Lista Inventada', '2031-12-18')").run(AURORA);
  db.prepare("INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn) VALUES (?, '2030-01', 'Asesora Antigua Inventada', 1, '', '-', '2030-01-02 10:00:00')").run(AURORA);
});
after(() => {
  db.prepare("DELETE FROM alias_asesores WHERE campana = ? AND createdAt = '2031-12-18'").run(AURORA);
  db.prepare("DELETE FROM errores_agendamiento WHERE campana = ? AND (mes = ? OR asesor = 'Asesora Antigua Inventada')").run(AURORA, MES);
});
const contar = () => db.prepare('SELECT COUNT(*) n FROM errores_agendamiento WHERE campana = ? AND mes = ?').get(AURORA, MES).n;

test('un nombre que no está en la lista: 400 al crear y al «Guardar», y no se escribe nada', async () => {
  for (const tok of [sup, admin]) {
    const c = await request(app).post('/api/calidad/errores').set(H(tok)).send({ campana: AURORA, mes: MES, asesor: 'Nombre Libre Inventado', cantidad: 1 });
    assert.equal(c.status, 400); assert.equal(c.body.error, 'Elige una asesora de la lista');
    const g = await request(app).post('/api/calidad/errores/guardar').set(H(tok)).send({ campana: AURORA, mes: MES, error: { asesor: 'Nombre Libre Inventado' }, plan: 'Plan inventado' });
    assert.equal(g.status, 400, 'o los dos o ninguno: tampoco se guarda el plan');
  }
  assert.equal(contar(), 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM errores_plan_accion WHERE campana = ? AND mes = ?').get(AURORA, MES).n, 0);
});

test('los de la lista sí: el alias (se guarda el nombre real, sin mayúsculas exactas) y la que ya tenía errores', async () => {
  const lista = (await request(app).get('/api/calidad/errores/asesoras').query({ campana: AURORA }).set(H(sup))).body.asesoras;
  assert.ok(lista.includes('Asesora Lista Inventada') && lista.includes('Asesora Antigua Inventada'));
  const a = await request(app).post('/api/calidad/errores').set(H(sup)).send({ campana: AURORA, mes: MES, asesor: 'usr7712' });
  assert.equal(a.status, 201, JSON.stringify(a.body)); assert.equal(a.body.asesor, 'Asesora Lista Inventada');
  const b = await request(app).post('/api/calidad/errores').set(H(sup)).send({ campana: AURORA, mes: MES, asesor: '  asesora antigua inventada ' });
  assert.equal(b.status, 201, JSON.stringify(b.body));
  assert.equal(contar(), 2);
});

test('editar: cambiar a un nombre fuera de la lista da 400 y no cambia nada; sin tocar la asesora, se edita', async () => {
  const id = db.prepare("SELECT id FROM errores_agendamiento WHERE campana = ? AND mes = ? AND asesor = 'Asesora Lista Inventada'").get(AURORA, MES).id;
  const e = await request(app).put('/api/calidad/errores/' + id).set(H(sup)).send({ asesor: 'Nombre Libre Inventado' });
  assert.equal(e.status, 400);
  const g = await request(app).post('/api/calidad/errores/guardar').set(H(sup)).send({ campana: AURORA, mes: MES, error: { id, asesor: 'Nombre Libre Inventado' } });
  assert.equal(g.status, 400);
  assert.equal(db.prepare('SELECT asesor FROM errores_agendamiento WHERE id = ?').get(id).asesor, 'Asesora Lista Inventada');
  const ok = await request(app).put('/api/calidad/errores/' + id).set(H(sup)).send({ cantidad: 3 });
  assert.equal(ok.status, 200); assert.equal(ok.body.cantidad, 3);
  const ok2 = await request(app).post('/api/calidad/errores/guardar').set(H(sup)).send({ campana: AURORA, mes: MES, error: { id, asesor: 'Asesora Lista Inventada', cantidad: 4 } });
  assert.equal(ok2.status, 200, JSON.stringify(ok2.body));
});
