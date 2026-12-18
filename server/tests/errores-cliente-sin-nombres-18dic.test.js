// errores-cliente-sin-nombres-18dic.test.js — auditoría del 18/12/2026 (#1, pedido del usuario): la cuenta del cliente de
// Aurora veía en «Errores» los nombres de las asesoras y de quien registró. Ahora, como en Calidad: «Asesor 1, 2…» si la
// campaña oculta los nombres (Fase 287; salvo que `errores` esté en asesorVisibleClienteModulos) y quien registró, editó
// o actualizó el plan sale «InConexión». El supervisor y el administrador siguen viendo los nombres. Todo INVENTADO.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const reg = require('../clientes-registro');

const AURORA = 'CLINICA AURORA';
const MES = '2031-01';
const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
const NOMBRES = /Asesora Inventada|Supervisora Inventada|Editora Inventada/;
let admin, cliente, sup, paramsAntes;

async function cuenta(rol, perms) {
  const user = 'e18_' + Math.random().toString(36).slice(2, 8);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Sintética ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return tokenFor(user, CLAVE);
}
const leer = async (tok) => (await request(app).get('/api/calidad/errores').query({ campana: AURORA }).set(H(tok))).body;
const ponerParams = (p) => db.prepare('UPDATE clientes_registro SET parametros = ? WHERE nombre = ?').run(JSON.stringify(p), AURORA);

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  cliente = await cuenta('CLIENTES_DASH', { ClientesDash: true, ['cliente_' + AURORA]: true });
  sup = await cuenta('SUPERVISOR', { Calidad: true, ['supervisa_' + AURORA]: true });
  paramsAntes = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(AURORA).parametros;
  const p = JSON.parse(paramsAntes || '{}');
  ponerParams({ ...p, asesorOcultoCliente: true, asesorVisibleClienteModulos: (p.asesorVisibleClienteModulos || []).filter((m) => m !== 'errores') });
  const ins = db.prepare(`INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPor, creadoPorNombre, creadoEn, editadoPorNombre, editadoEn)
    VALUES (?, ?, ?, ?, 'Observación inventada', NULL, 'Supervisora Inventada', '2031-01-05 10:00:00', ?, ?)`);
  ins.run(AURORA, MES, 'Asesora Inventada Uno', 2, null, null);
  ins.run(AURORA, MES, 'Asesora Inventada Uno', 1, 'Editora Inventada', '2031-01-06 10:00:00');
  ins.run(AURORA, MES, 'Asesora Inventada Dos', 4, null, null);
  db.prepare(`INSERT INTO errores_plan_accion (campana, mes, texto, actualizadoPorNombre, actualizadoEn) VALUES (?, ?, 'Plan inventado', 'Supervisora Inventada', '2031-01-07 10:00:00')`).run(AURORA, MES);
});
after(() => {
  db.prepare('DELETE FROM errores_agendamiento WHERE campana = ? AND mes = ?').run(AURORA, MES);
  db.prepare('DELETE FROM errores_plan_accion WHERE campana = ? AND mes = ?').run(AURORA, MES);
  db.prepare('UPDATE clientes_registro SET parametros = ? WHERE nombre = ?').run(paramsAntes, AURORA);
});

test('el cliente no ve nombres: «Asesor N» para las asesoras e «InConexión» para quien registró; las cifras no cambian', async () => {
  assert.equal(reg.asesorOcultoCliente(db, AURORA), true);
  const c = await leer(cliente), a = await leer(admin);
  assert.doesNotMatch(JSON.stringify(c), NOMBRES);
  const lista = c.porAsesor[MES];
  assert.deepEqual(lista.map((x) => [x.asesor, x.errores]), a.porAsesor[MES].map((x, i) => [lista[i].asesor, x.errores]), 'mismas cantidades y orden');
  for (const x of lista) {
    assert.match(x.asesor, /^Asesor \d+$/);
    for (const f of x.registros) {
      assert.equal(f.asesor, x.asesor);
      assert.equal(f.creadoPorNombre, 'InConexión');
      if (f.editadoEn) assert.equal(f.editadoPorNombre, 'InConexión');
    }
  }
  assert.equal(new Set(lista.map((x) => x.asesor)).size, 2, 'una asesora = un seudónimo');
  assert.equal(c.planes[MES].actualizadoPorNombre, 'InConexión');
  assert.equal(c.planes[MES].texto, 'Plan inventado', 'el plan se sigue viendo');
  assert.deepEqual(c.porMes, a.porMes);
});

test('el supervisor y el administrador siguen viendo los nombres', async () => {
  for (const tok of [sup, admin]) {
    const r = await leer(tok);
    const nombres = r.porAsesor[MES].map((x) => x.asesor).sort();
    assert.deepEqual(nombres, ['Asesora Inventada Dos', 'Asesora Inventada Uno']);
    assert.equal(r.planes[MES].actualizadoPorNombre, 'Supervisora Inventada');
  }
});

test('con `errores` en asesorVisibleClienteModulos el cliente ve las asesoras, nunca a quien registró', async () => {
  const p = JSON.parse(db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(AURORA).parametros);
  ponerParams({ ...p, asesorVisibleClienteModulos: [...(p.asesorVisibleClienteModulos || []), 'errores'] });
  try {
    const c = await leer(cliente);
    assert.deepEqual(c.porAsesor[MES].map((x) => x.asesor).sort(), ['Asesora Inventada Dos', 'Asesora Inventada Uno']);
    assert.doesNotMatch(JSON.stringify(c), /Supervisora Inventada|Editora Inventada/);
  } finally { ponerParams(p); }
});
