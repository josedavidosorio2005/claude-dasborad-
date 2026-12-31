// inventario-enlace-30dic.test.js — 30/12/2026 (decisión del usuario): qué cuenta de SinCo es de cada persona del Inventario. Datos INVENTADOS.
//  - lo confirma Sistemas o el administrador; los demás, 403; nadie confirma ni quita la suya;
//  - nunca sale del nombre: llamarse igual no enlaza a nadie, y sin enlace no se ofrece ningún equipo;
//  - una persona, una cuenta; una cuenta, una persona; solo cuentas activas de empleados;
//  - si cambia de quién es la cuenta o el documento de la persona, deja de valer hasta confirmarlo otra vez;
//  - confirmar y quitar (con motivo) quedan en el Historial, sin el documento;
//  - en pantalla, ninguna cuenta sale elegida y se pregunta antes de confirmar.
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { espera, abrir } = require('./inventario-pantalla.js');
const EN = require('../inv-enlace');
const S = require('../tickets-soporte');

const H = (t) => ({ Authorization: 'Bearer ' + t }), ids = {}, tk = {};
function cuenta(user, nombre, rol, active) {
  ids[user] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,?,?,?,?,0,?)')
    .run(nombre, 'en_' + user, rol, active === 0 ? 0 : 1, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), rol === 'ASESOR' ? 'MOBILIZE' : null).lastInsertRowid);
}
const PERSONAS = [{ id: 'a1', cedula: '1.000.000.001', nombre: 'PEREZ PRUEBA ANA' }, { id: 'a2', cedula: '1000000002', nombre: 'Beatriz Gómez Prueba' }, { id: 'a3', cedula: '1000000003', nombre: 'Simón Inventado Paz' }, { id: 'a4', cedula: '', nombre: 'Carlos Sin Documento' }];
const pon = (seccion, valor) => db.prepare('INSERT OR REPLACE INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,?,?)').run(seccion, JSON.stringify(valor), 'prueba', '2026-12-30T00:00:00Z');
before(async () => {
  cuenta('ana', 'Ana Pérez Prueba', 'ASESOR'); cuenta('bea', 'Beatriz Gómez Prueba', 'CALIDAD'); cuenta('sis', 'Simón Inventado Paz', 'SISTEMAS'); cuenta('sis2', 'Silvia Inventada Mar', 'SISTEMAS'); cuenta('adm', 'Ada Inventada Admin', 'ADMIN');
  cuenta('cli', 'Ana Pérez Prueba', 'CLIENTES_DASH'); cuenta('baja', 'Ana Pérez Prueba', 'ASESOR', 0); cuenta('car', 'Carlos Sin Documento', 'SUPERVISOR');
  for (const [u, r] of [['gh', 'GESTION_HUMANA'], ['ger', 'GERENCIA'], ['aux', 'AUX_ADMIN'], ['rep', 'REPORTES'], ['inv', 'INVENTARIO']]) cuenta(u, 'Persona ' + u, r);
  for (const u of Object.keys(ids)) if (u !== 'baja') tk[u] = await tokenFor('en_' + u, 'Clave#2026x');
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
beforeEach(() => {
  db.exec("DELETE FROM inv_enlaces; DELETE FROM inv_estado; DELETE FROM historial WHERE accion = 'INVENTARIO_ENLACE'");
  pon('agentes', PERSONAS); pon('portatil', [{ id: 'p1', codigo: '10001', agenteId: 'a1' }, { id: 'p2', codigo: '10002', agenteId: 'a2' }]); pon('diadema', [{ id: 'd1', codigodiadema: '40001', agenteId: 'a1' }]);
});
const lee = (u) => request(app).get('/api/inv/enlaces').set(H(tk[u]));
const confirma = (u, persona, cual) => request(app).put('/api/inv/enlaces/' + persona).set(H(tk[u])).send({ cuentaId: typeof cual === 'string' ? ids[cual] : cual });
const quita = (u, persona, motivo) => request(app).post('/api/inv/enlaces/' + persona + '/quitar').set(H(tk[u])).send(motivo === undefined ? {} : { motivo });
const de = (u) => EN.personaDe(db, db.prepare('SELECT * FROM users WHERE id = ?').get(ids[u]));
const equipos = async (u) => (await request(app).get('/api/tickets/soporte/equipos').set(H(tk[u]))).body.equipos;
const historial = () => db.prepare("SELECT username, actor, detalle FROM historial WHERE accion = 'INVENTARIO_ENLACE' ORDER BY rowid").all();

test('permisos: solo Sistemas y el administrador; los demás, 403; sin sesión, 401; con «Ver como» no se confirma', async () => {
  for (const u of ['ana', 'bea', 'car', 'cli', 'gh', 'ger', 'aux', 'rep', 'inv']) {
    assert.equal((await lee(u)).status, 403, u); assert.equal((await confirma(u, 'a1', 'ana')).status, 403, u); assert.equal((await quita(u, 'a1', 'porque sí')).status, 403, u);
    assert.equal((await request(app).put('/api/inv/enlaces/a1').set(H(tk[u])).send({ cualquiera: 1 })).status, 403, u + ': el permiso va antes que los datos');
  }
  for (const [m, r] of [['get', ''], ['put', '/a1'], ['post', '/a1/quitar']]) assert.equal((await request(app)[m]('/api/inv/enlaces' + r).send(m === 'get' ? undefined : {})).status, 401);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inv_enlaces').get().n, 0);
  const como = (await request(app).post('/api/admin/ver-como/' + ids.sis2).set(H(tk.maestro)).send({})).body.token;
  assert.ok(como); assert.equal((await request(app).get('/api/inv/enlaces').set(H(como))).status, 200);
  assert.equal((await request(app).put('/api/inv/enlaces/a1').set(H(como)).send({ cuentaId: ids.ana })).status, 403);
  for (const u of ['sis', 'adm', 'maestro']) assert.equal((await lee(u)).status, 200, u);
});

test('nunca por el nombre: llamarse igual solo lo sugiere; con la confirmación, esa cuenta es esa persona', async () => {
  const antes = (await lee('sis')).body, a1 = antes.personas.find((p) => p.id === 'a1');
  assert.deepEqual([a1.enlace, a1.elementos, a1.parecidas], [null, 2, [ids.ana]], 'ni la de un cliente ni la inactiva, aunque se llamen igual');
  assert.deepEqual([de('ana'), await equipos('ana')], [null, []]);
  const r = await confirma('sis', 'a1', 'ana'); assert.equal(r.status, 201);
  const e = r.body.personas.find((p) => p.id === 'a1').enlace;
  assert.deepEqual([e.usuario, e.vale, e.activa, e.por], ['en_ana', true, true, 'Simón Inventado Paz (@en_sis)']); assert.ok(e.cuando);
  assert.ok(!r.body.cuentas.some((c) => c.id === ids.ana), 'ya no se ofrece para otra persona');
  assert.deepEqual([de('ana'), de('bea'), await equipos('ana'), await equipos('bea')], ['a1', null, ['Portátil 10001', 'Diadema 40001'], []], 'el mismo enlace le sirve a Soporte');
  // Un segundo clic no hace nada más.
  assert.equal((await confirma('sis2', 'a1', 'ana')).status, 200); assert.equal(db.prepare('SELECT confirmadoPor p FROM inv_enlaces').get().p, 'Simón Inventado Paz (@en_sis)');
  assert.deepEqual(historial().map((h) => [h.username, h.actor, h.detalle]), [['en_ana', 'Simón Inventado Paz (@en_sis)', 'Inventario: esta cuenta es de «PEREZ PRUEBA ANA»']]);
  assert.ok(!JSON.stringify(historial()).includes('1000000001') && !JSON.stringify(historial()).includes('1.000.000.001'));
});

test('una persona, una cuenta; una cuenta, una persona; solo cuentas activas de empleados', async () => {
  assert.equal((await confirma('sis', 'a1', 'ana')).status, 201);
  assert.match((await confirma('sis', 'a1', 'bea')).body.error, /ya tiene su usuario/); assert.match((await confirma('sis', 'a2', 'ana')).body.error, /ya es de otra persona: PEREZ PRUEBA ANA/);
  assert.deepEqual([(await confirma('sis', 'a1', 'bea')).status, (await confirma('sis', 'a2', 'ana')).status], [409, 409]);
  for (const c of ['cli', 'baja', 999999]) assert.deepEqual([(await confirma('sis', 'a2', c)).status, (await confirma('sis', 'a2', c)).body.error], [400, 'Elige la cuenta activa de un empleado'], String(c));
  assert.equal((await confirma('sis', 'no-existe', 'bea')).status, 404);
  for (const x of [{}, { cuentaId: '7' }, { cuentaId: 1.5 }, { cuentaId: ids.bea, otra: 1 }]) assert.equal((await request(app).put('/api/inv/enlaces/a2').set(H(tk.sis)).send(x)).status, 400, JSON.stringify(x));
  assert.deepEqual([de('ana'), de('bea')], ['a1', null]); assert.equal(historial().length, 1);
});

test('nadie confirma ni quita la suya: lo hace otra persona de Sistemas o el administrador', async () => {
  assert.equal((await confirma('sis', 'a3', 'sis')).status, 403); assert.equal((await confirma('sis', 'a2', 'sis')).status, 403, 'tampoco con otra persona, para firmar por ella');
  assert.equal(de('sis'), null); assert.equal((await confirma('sis2', 'a3', 'sis')).status, 201); assert.equal(de('sis'), 'a3');
  assert.equal((await quita('sis', 'a3', 'me equivoqué')).status, 403); assert.equal(de('sis'), 'a3');
  // Tampoco si el suyo ya no vale: reemplazarlo es cambiarlo.
  db.prepare("UPDATE users SET nombre = 'Simón Otro Apellido' WHERE id = ?").run(ids.sis);
  try {
    const r = await confirma('sis', 'a3', 'ana'); assert.deepEqual([r.status, r.body.error], [403, 'El tuyo lo cambia otra persona de Sistemas o el administrador']); assert.equal(de('ana'), null);
    assert.equal((await confirma('sis2', 'a3', 'ana')).status, 201); assert.match(historial().at(-1).detalle, /esta cuenta es de «Simón Inventado Paz»\. Reemplaza a @en_sis$/);
  } finally { db.prepare("UPDATE users SET nombre = 'Simón Inventado Paz' WHERE id = ?").run(ids.sis); }
  assert.equal((await confirma('maestro', 'a2', 'adm')).status, 201); assert.equal((await quita('adm', 'a2', 'x')).status, 403); assert.equal((await quita('maestro', 'a2', 'Era de otra persona')).status, 200);
  assert.equal(EN.personaDe(db, { id: null, isMasterAdmin: true, rol: 'ADMIN' }), null, 'el administrador maestro no tiene cuenta');
});

test('si cambia de quién es la cuenta, o el documento de la persona, deja de valer hasta confirmarlo otra vez', async () => {
  const nombre = (u, n) => db.prepare('UPDATE users SET nombre = ? WHERE id = ?').run(n, ids[u]);
  assert.equal((await confirma('sis', 'a1', 'ana')).status, 201);
  try {
    nombre('ana', '  perez   PRUEBA ána '); assert.equal(de('ana'), 'a1', 'tildes, mayúsculas, espacios y orden: la misma persona');
    nombre('ana', 'Beatriz Gómez Prueba'); assert.deepEqual([de('ana'), await equipos('ana')], [null, []], 'la cuenta pasó a otra persona: no hereda nada');
    const p = (await lee('sis')).body.personas.find((x) => x.id === 'a1'); assert.deepEqual([p.enlace.vale, p.enlace.activa], [false, true]);
    // Confirmar la cuenta para su dueña de ahora suelta el enlace que ya no valía, y queda escrito.
    assert.equal((await confirma('sis', 'a2', 'ana')).status, 201); assert.equal(de('ana'), 'a2'); assert.deepEqual(db.prepare('SELECT personaId FROM inv_enlaces').all(), [{ personaId: 'a2' }]);
    assert.match(historial().at(-1).detalle, /esta cuenta es de «Beatriz Gómez Prueba» \(antes, de «PEREZ PRUEBA ANA»\)/);
  } finally { nombre('ana', 'Ana Pérez Prueba'); }
  db.exec('DELETE FROM inv_enlaces'); assert.equal((await confirma('sis', 'a1', 'ana')).status, 201);
  pon('agentes', PERSONAS.map((x) => (x.id === 'a1' ? { ...x, nombre: 'Ana Perez P.', cedula: '1000000001' } : x))); assert.equal(de('ana'), 'a1', 'el nombre corregido o el documento con puntos: la misma persona');
  pon('agentes', PERSONAS.map((x) => (x.id === 'a1' ? { ...x, cedula: '1000000009' } : x))); assert.equal(de('ana'), null, 'otro documento: otra persona');
  assert.equal((await confirma('sis', 'a1', 'ana')).status, 201, 'se confirma otra vez'); assert.equal(de('ana'), 'a1');
  pon('agentes', PERSONAS.filter((x) => x.id !== 'a1')); assert.equal(de('ana'), null, 'ya no está en el Inventario');
  // Sin documento, la persona es su nombre.
  assert.equal((await confirma('sis', 'a4', 'car')).status, 201); pon('agentes', [{ id: 'a4', cedula: '', nombre: 'Otra Persona Distinta' }]); assert.equal(de('car'), null);
});

test('quitar: con motivo, y queda en el Historial; una cuenta apagada o borrada no es nadie', async () => {
  assert.equal((await confirma('sis', 'a1', 'ana')).status, 201);
  for (const m of [undefined, '', '   ', 'x'.repeat(301)]) assert.equal((await quita('sis', 'a1', m)).status, 400);
  assert.equal((await quita('sis', 'a2', 'nada')).status, 404); assert.equal(de('ana'), 'a1');
  const r = await quita('sis2', 'a1', ' Era de su hermana '); assert.equal(r.status, 200); assert.equal(r.body.personas.find((p) => p.id === 'a1').enlace, null);
  assert.deepEqual([de('ana'), await equipos('ana')], [null, []]);
  assert.deepEqual([historial().at(-1).actor, historial().at(-1).detalle], ['Silvia Inventada Mar (@en_sis2)', 'Inventario: esta cuenta ya no es de «PEREZ PRUEBA ANA». Motivo: Era de su hermana']);
  assert.equal((await confirma('sis', 'a1', 'ana')).status, 201);
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(ids.ana); assert.equal(de('ana'), null); assert.equal((await lee('sis')).body.personas.find((p) => p.id === 'a1').enlace.activa, false); db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(ids.ana); assert.equal(de('ana'), 'a1');
  db.prepare("UPDATE users SET rol = 'CLIENTES_DASH' WHERE id = ?").run(ids.ana); assert.equal(de('ana'), null, 'un cliente nunca'); db.prepare("UPDATE users SET rol = 'ASESOR' WHERE id = ?").run(ids.ana);
  cuenta('tmp', 'Temporal Inventada', 'ASESOR'); assert.equal((await confirma('sis', 'a2', 'tmp')).status, 201); db.prepare('DELETE FROM users WHERE id = ?').run(ids.tmp); assert.equal(db.prepare("SELECT COUNT(*) n FROM inv_enlaces WHERE personaId = 'a2'").get().n, 0); assert.equal((await lee('sis')).status, 200);
});

test('no toca el Inventario, y los roles de empleados son los mismos de Soporte', async () => {
  const foto = () => JSON.stringify(db.prepare('SELECT * FROM inv_estado ORDER BY seccion').all()), antes = foto();
  await confirma('sis', 'a1', 'ana'); await lee('sis'); await quita('sis', 'a1', 'prueba'); assert.equal(foto(), antes);
  assert.equal(S.EMPLEADOS, require('../empleados')); assert.ok(!S.EMPLEADOS.has('CLIENTES_DASH')); assert.equal(S.EMPLEADOS.size, 10);
  assert.equal((await lee('sis')).headers['cache-control'], 'no-store');
});

// ── En pantalla: el archivo que se sirve, con una página simulada ──
const XSS = '<img src=x onerror=alert(1)>';
function pagina() {
  const pedidos = [], R = {
    personas: [{ id: 'g1', nombre: 'Ana ' + XSS, cedula: '900001', elementos: 2, parecidas: [7], enlace: null }, { id: 'g2', nombre: 'Beto Inventado', cedula: '900002', elementos: 0, parecidas: [], enlace: null },
      { id: 'g3', nombre: 'Carla Inventada', cedula: '900003', elementos: 1, parecidas: [], enlace: { cuentaId: 9, usuario: 'carla', nombre: 'Carla Inventada', vale: true, activa: true, por: 'Simón (@sis)', cuando: '2026-12-30T21:05:00.000Z', mia: false } }],
    cuentas: [{ id: 7, usuario: 'ana', nombre: 'Ana Inventada', rol: 'ASESOR', campana: 'MOBILIZE', mia: false }, { id: 8, usuario: 'yo', nombre: 'Yo Inventado', rol: 'SISTEMAS', campana: '', mia: true }],
  };
  let suelta; const p = abrir({ agentes: R.personas.map((x) => ({ id: x.id, nombre: x.nombre, cedula: x.cedula, estado: x.id === 'g2' ? 'Retirado' : 'Activo' })) }, async () => ({}), null, (ctx) => {
    ctx.SINCO_INV.enlaces = { leer: async () => { pedidos.push('lee'); return R; }, confirmar: (id, c) => { pedidos.push('confirma ' + id + ' ' + c); return new Promise((ok) => { suelta = () => ok(R); }); }, quitar: async (id, m) => { pedidos.push('quita ' + id + ' ' + m); return R; } };
  });
  return { ...p, pedidos, soltar: () => suelta(), corre: async (js) => { const x = p.run(js); await espera(); return x; } };
}

test('pantalla: la lista escapa los nombres, no muestra a los retirados sin usuario y dice quién confirmó, en hora de Colombia', async () => {
  const p = pagina(); await p.corre('ACT.enlaces()');
  assert.match(p.el('#mbody').innerHTML, /Sin confirmar \(1\).*Confirmados \(1\).*Todos \(2\)/s);
  assert.ok(p.el('#enL').innerHTML.includes('Ana &lt;img src=x onerror=alert(1)&gt;') && !p.el('#enL').innerHTML.includes('<img')); assert.ok(!p.el('#enL').innerHTML.includes('Beto'));
  p.el('#enVer').onchange({ target: { value: 'si' } }); assert.match(p.el('#enL').innerHTML, /Carla Inventada \(@carla\) · Lo confirmó Simón \(@sis\) el 30\/12\/2026 16:05/);
});

test('pantalla: ninguna cuenta sale elegida, la propia no se puede; se pregunta antes y el doble clic manda una sola', async () => {
  const p = pagina(); await p.corre('ACT.enlaces()'); await p.corre("ACT.enlaceElegir('g1')");
  const h = p.el('#mbody').innerHTML; assert.ok(h.includes('<optgroup label="Se parecen por el nombre"><option value="7" >Ana Inventada (@ana) · Asesor · MOBILIZE</option>')); assert.ok(!/<option[^>]*selected/.test(h)); assert.match(h, /<option value="8" disabled>/);
  await p.corre("ACT.enlaceConfirmar('g1')"); assert.equal(p.avisos.at(-1), 'Seleccione la cuenta.');
  p.el('#enCta').value = '7'; let q = p.run("ACT.enlaceConfirmar('g1')"); await espera(); assert.match(p.el('#abody').innerHTML, /¿El usuario <b>Ana Inventada \(@ana\)<\/b> es de/); p.el('#ano').onclick(); await q; assert.deepEqual(p.pedidos, ['lee'], 'dijo que no: no se manda nada');
  q = p.run("ACT.enlaceConfirmar('g1')"); await espera(); p.el('#ayes').onclick(); await espera(); const q2 = p.run("ACT.enlaceConfirmar('g1')"); await espera(); p.el('#ayes').onclick(); await espera(); await q2; p.soltar(); await q;
  assert.deepEqual(p.pedidos.filter((x) => x !== 'lee'), ['confirma g1 7']);
});

test('pantalla: la ficha muestra el usuario, y quitarlo pide el motivo', async () => {
  const p = pagina(); await p.corre("ACT.openAgDetail('g3')");
  assert.match(p.el('#mbody .agdat').junto, /Usuario de SinCo<\/b> <span class="pill g">Confirmado.*data-act="enlaceQuitar" data-a="g3"/s);
  await p.corre("ACT.enlaceQuitar('g3')"); p.el('#enMot').value = '  '; await p.corre("ACT.enlaceQuitarYa('g3')"); assert.equal(p.avisos.at(-1), 'Escriba por qué se quita.');
  p.el('#enMot').value = 'Era otra Carla'; await p.corre("ACT.enlaceQuitarYa('g3')"); assert.deepEqual(p.pedidos.filter((x) => x !== 'lee'), ['quita g3 Era otra Carla']);
});

test('pantalla, con internet lento: dice «Abriendo…» y «Guardando…», y no abre nada encima de lo que la persona haga mientras tanto', async () => {
  const p = pagina(), modal = p.el('#modal').classList, B = p.el('#enBoton'), ok = p.run('SINCO_INV.enlaces.leer'); let llega; const lenta = () => { p.run('SINCO_INV.enlaces').leer = () => new Promise((si, no) => { llega = { si: () => ok().then(si), no }; }); };
  lenta(); let q = p.run('ACT.enlaces()'); await espera(); assert.deepEqual([B.disabled, B.textContent, modal.contains('hide')], [true, 'Abriendo…', true]);
  llega.si(); await q; assert.deepEqual([B.disabled, B.textContent, modal.contains('hide')], [false, 'Usuarios de SinCo · 1 sin confirmar', false]); assert.match(p.el('#mtitle').textContent, /^Usuarios de SinCo$/);
  // Si mientras tanto «Agentes» se volvió a pintar, abre igual.
  p.run('closeModal()'); q = p.run('ACT.enlaces()'); await espera(); B.isConnected = false; llega.si(); await q; assert.ok(!modal.contains('hide')); B.isConnected = true;
  // Mientras llegaba, abrió otra ventana: no se la cambia. Si falla, se dice y el botón vuelve.
  p.run('closeModal()'); q = p.run('ACT.enlaces()'); await espera(); p.run("modal('Otra ventana','','')"); llega.si(); await q; assert.equal(p.el('#mtitle').textContent, 'Otra ventana');
  p.run('closeModal()'); q = p.run('ACT.enlaces()'); await espera(); llega.no(new Error('Sin conexión')); await q; assert.deepEqual([p.avisos.at(-1), B.disabled, modal.contains('hide')], ['Sin conexión', false, true]);
  // Guardar: el botón queda apagado; si cierra la ventana, el aviso sale igual y no se le abre otra vez.
  p.run('SINCO_INV.enlaces').leer = ok; await p.corre('ACT.enlaces()'); await p.corre("ACT.enlaceElegir('g1')"); p.el('#enCta').value = '7'; q = p.run("ACT.enlaceConfirmar('g1')"); await espera(); p.el('#ayes').onclick(); await espera();
  const G = p.el('#mfoot [data-act=enlaceConfirmar]'); assert.deepEqual([G.disabled, G.textContent], [true, 'Guardando…']); p.run('closeModal()'); p.soltar(); await q; assert.deepEqual([p.avisos.at(-1), modal.contains('hide')], ['Listo: Ana Inventada (@ana) es de Ana ' + XSS + '.', true]);
});
