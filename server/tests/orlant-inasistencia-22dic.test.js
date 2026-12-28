// orlant-inasistencia-22dic.test.js — «Inasistencia» de ORLANT (pedido de Edwin, 22/12/2026): reglas y accesos del servidor.
//  - entra el gestor (administrador completo y supervisor de ORLANT) y la asesora habilitada, que ve solo lo suyo; nadie más;
//  - reglas del HTML: duplicado = documento + fecha + código; asignar los más antiguos; tipificación y observación
//    obligatorias; las efectivas piden agendas; «Volver a llamar» pide fecha y hora futuras; al codificar, los demás
//    pendientes de la misma cédula pasan a esa asesora; regresar conserva la trazabilidad;
//  - dos personas a la vez no se pisan: gana la primera y la otra recibe un 409;
//  - el Historial guarda solo conteos y la Gestión STA no cambia.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const INA = require('../orlant-inaord');
const STA = require('../orlant-sta');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/gestion';
const FUTURO = '2099-03-01 10:00';
let admin, sup, sup2, supOtro, cli, ger, tA, tB, tC, tOtra, idA, idB, idC, idOtra, staAntes;

function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const falla = (r, status, que) => { assert.equal(r.status, status, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body.error; };
const post = (t, u, cuerpo) => request(app).post(B + '/ina' + u).set(H(t)).send(cuerpo || {});
const estado = async (t, q) => ok(await request(app).get(B + '/ina/estado' + (q || '')).set(H(t)), 'estado');

const COLS = ['PACIDE', 'PACTID', 'NOMBRE_PACIENTE', 'APELLIDO1', 'APELLIDO2', 'SEXO', 'CELULAR', 'FIJO', 'CORREO', 'DIRECCION', 'FECHA_NACIMIENTO', 'FECHA_CITA', 'FECHA_SOL',
  'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'ESPNOM', 'MEDNOM', 'NOMBRE_ENTIDAD', 'CODIGO_SEDE', 'HORA_CITA'];
const reg = (doc, ent, mas) => Object.assign({ PACIDE: doc, PACTID: 'CC', NOMBRE_PACIENTE: 'PACIENTE', APELLIDO1: 'INVENTADO', APELLIDO2: 'PRUEBA', SEXO: 'F', CELULAR: '3000000000',
  FIJO: '6040000000', CORREO: 'inventado@example.com', DIRECCION: 'CALLE INVENTADA 1', FECHA_NACIMIENTO: '1980-01-01 00:00:00', FECHA_CITA: '2026-12-01 00:00:00', FECHA_SOL: '2026-11-03 00:00:00',
  CODIGO_EXAMEN: '100', NOMBRE_EXAMEN: 'EXAMEN INVENTADO', ESPNOM: 'ESPECIALIDAD INVENTADA', MEDNOM: 'MEDICO INVENTADO', NOMBRE_ENTIDAD: ent, CODIGO_SEDE: '1', HORA_CITA: '2026-12-01 00:00:00' }, mas);
const enviar = (t, archivo, lista, columnas = COLS) => subirCarga(B + '/ina/cargas', H(t), { archivo, columnas, filas: lista.map((o) => columnas.map((c) => (o[c] === undefined ? '' : o[c]))) });
const cargar = async (archivo, lista) => ok(await enviar(sup, archivo, lista), archivo);
const asignar = async (id, cantidad, ent, t) => ok(await post(t || sup, '/asignar', { agenteId: id, cantidad, filtros: { ent: [ent] } }), 'asignar');
const codificar = (t, id, datos) => post(t, '/casos/' + id + '/codificar', datos);
const casosDe = (doc) => db.prepare("SELECT * FROM inaord_casos WHERE modulo = 'ina' AND documento = ? ORDER BY id").all(doc);
const gestiones = () => db.prepare('SELECT * FROM inaord_gestiones ORDER BY id').all();
const fotoSta = () => ['sta_casos', 'sta_gestiones', 'sta_cargas'].map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY id`).all());

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const orl = { campana_ORLANT: true, cliente_ORLANT: true };
  crear('ina_sup', 'Líder Inventada Uno', 'SUPERVISOR', orl);
  crear('ina_sup2', 'Líder Inventada Dos', 'SUPERVISOR', orl);
  crear('ina_sup_otra', 'Líder Inventada Otra', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('ina_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('ina_ger', 'Gerencia Inventada', 'GERENCIA', orl);
  idA = crear('ina_a', 'Asesora Inventada A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('ina_b', 'Asesora Inventada B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idC = crear('ina_c', 'Asesora Inventada C', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idOtra = crear('ina_otra', 'Asesora Inventada Otra', 'ASESOR', { campana_MOBILIZE: true }, 'MOBILIZE');
  [sup, sup2, supOtro, cli, ger, tA, tB, tC, tOtra] = await Promise.all(['ina_sup', 'ina_sup2', 'ina_sup_otra', 'ina_cli', 'ina_ger', 'ina_a', 'ina_b', 'ina_c', 'ina_otra'].map((u) => tokenFor(u, 'Clave#2026x')));
  // Dos casos de la STA: al final deben seguir idénticos.
  const caso = (n) => ({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD STA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO' });
  ok(await subirCarga('/api/orlant/sta/cargas', H(sup), { archivo: 'sta-inventada.xlsx', columnas: STA.CAMPOS, filas: [caso('STA-1'), caso('STA-2')] }), 'carga STA');
  staAntes = fotoSta();
});

test('accesos: solo el gestor de ORLANT y la asesora habilitada; cliente, gerencia y otras campañas reciben 403', async () => {
  const rutas = [['get', '/acceso'], ['get', '/ina/estado'], ['post', '/ina/cargas'], ['delete', '/ina/cargas/1'], ['post', '/ina/asesores'], ['delete', '/ina/asesores/1'], ['post', '/ina/asignar'],
    ['post', '/ina/devolver'], ['post', '/ina/pasar'], ['post', '/ina/regresar'], ['post', '/ina/tipificaciones'], ['post', '/ina/casos/1/codificar'], ['post', '/ina/casos/1/rellamada']];
  for (const [m, u] of rutas) {
    assert.equal((await request(app)[m](B + u).send({})).status, 401, 'sin sesión ' + u);
    for (const [quien, t] of [['cliente', cli], ['gerencia', ger], ['supervisor de otra campaña', supOtro], ['asesora de otra campaña', tOtra]]) {
      assert.equal((await request(app)[m](B + u).set(H(t)).send({})).status, 403, `${quien}: ${m} ${u}`);
    }
  }
  for (const t of [admin, sup]) assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(t))), { rol: 'supervisor', sta: true, modulos: Object.keys(INA.MODULOS), correo: true });
  assert.equal((await request(app).get(B + '/no-existe/estado').set(H(sup))).status, 404);
  // La asesora de ORLANT que nadie ha habilitado no entra.
  assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(tA))), { rol: 'asesor', sta: true, modulos: [], correo: false });
  assert.equal((await request(app).get(B + '/ina/estado').set(H(tA))).status, 403);
  assert.equal((await codificar(tA, 1, {})).status, 403);
  // Solo se habilita a una asesora activa de ORLANT.
  falla(await post(sup, '/asesores', { id: idOtra }), 400, 'asesora de otra campaña');
  assert.ok((await estado(sup)).candidatas.some((c) => c.id === String(idA)));
  ok(await post(sup, '/asesores', { id: idA })); ok(await post(sup, '/asesores', { id: idB }));
  assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(tA))).modulos, ['ina']);
  assert.equal((await estado(tA)).vista, 'asesor');
  // Habilitada, sigue sin poder hacer lo del supervisor; y el supervisor no codifica.
  for (const [m, u] of rutas.slice(2, 11)) assert.equal((await request(app)[m](B + u).set(H(tA)).send({})).status, 403, 'asesora: ' + u);
  assert.equal((await codificar(sup, 1, {})).status, 403);
});

test('carga: el duplicado es documento + fecha + código; un paciente repetido entra con su histórico', async () => {
  const e = 'ENT CARGA';
  const uno = await cargar('uno.xlsx', [reg('1001', e), reg('1001.0', e), reg('1001', e, { FECHA_CITA: '2026-12-02 00:00:00' }), reg('1001', e, { CODIGO_EXAMEN: '200' }), reg('', e), {}, reg('1002', e)]);
  assert.deepEqual([uno.leidas, uno.nuevos, uno.dup, uno.sinNum, uno.conHist], [6, 4, 1, 1, 0]);
  const dos = await cargar('dos.xlsx', [reg('1001', e), reg('1001', e, { FECHA_CITA: '2026-12-09 00:00:00' }), reg('1003', e)]);
  assert.deepEqual([dos.nuevos, dos.dup, dos.conHist], [2, 1, 1]);
  assert.equal(casosDe('1001').length, 4);
  // Una columna que no es de la base (o que el HTML oculta) no se guarda.
  assert.equal(JSON.parse(casosDe('1002')[0].datos).HORA_CITA, undefined);
  falla(await enviar(sup, 'sin-documento.xlsx', [reg('1', e)], COLS.slice(1)), 400, 'sin la columna del documento');
  falla(await enviar(sup, 'vacia.xlsx', []), 400, 'vacía');
});

test('asignar: los más antiguos primero, con filtros; dos supervisores a la vez no se llevan el mismo registro', async () => {
  const e = 'ENT ASIGNAR', dias = ['05', '02', '09', '01', '07', '03', '08', '04', '10', '06'];
  await cargar('asignar.xlsx', dias.map((d) => reg('20' + d, e, { FECHA_CITA: `2026-12-${d} 00:00:00` })));
  assert.deepEqual(await asignar(idA, 3, e), { pedidos: 3, disponibles: 10, asignados: 3 });
  assert.deepEqual(db.prepare("SELECT documento FROM inaord_casos WHERE agenteId = ? AND datos LIKE '%ENT ASIGNAR%' ORDER BY documento").all(idA).map((r) => r.documento), ['2001', '2002', '2003']);
  const [r1, r2] = await Promise.all([asignar(idA, 6, e, sup), asignar(idB, 6, e, sup2)]);
  assert.equal(r1.asignados + r2.asignados, 7, 'solo quedaban 7');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM inaord_casos WHERE agenteId IS NULL AND datos LIKE '%ENT ASIGNAR%'").get().n, 0);
  falla(await post(sup, '/asignar', { agenteId: idC, cantidad: 1 }), 400, 'asesora sin habilitar');
  for (const c of [0, -1, 1.5, 'x']) falla(await post(sup, '/asignar', { agenteId: idA, cantidad: c }), 400, 'cantidad ' + c);
  // Devolver y pasar: solo lo que sigue pendiente en esa bandeja.
  const deA = casosDe('2001')[0].id, deB = db.prepare("SELECT id FROM inaord_casos WHERE agenteId = ? AND datos LIKE '%ENT ASIGNAR%' LIMIT 1").get(idB).id;
  assert.equal(ok(await post(sup, '/devolver', { agenteId: idA, ids: [deA, deB] })).devueltos, 1);
  assert.equal(ok(await post(sup, '/pasar', { agenteId: idB, destinoId: idA, ids: [deB, deA] })).pasados, 1);
  falla(await post(sup, '/pasar', { agenteId: idA, destinoId: idC, ids: [deB] }), 400, 'destino sin habilitar');
});

test('codificar: tipificación y observación obligatorias, agendas en las efectivas y fecha futura en «Volver a llamar»', async () => {
  const e = 'ENT CODIFICAR';
  await cargar('codificar.xlsx', [reg('3001', e), reg('3002', e)]);
  await asignar(idA, 2, e);
  const id = casosDe('3001')[0].id;
  for (const [datos, que] of [[{ obs: 'x' }, 'sin tipificación'], [{ tipi: 'Inventada', obs: 'x' }, 'tipificación que no existe'], [{ tipi: 'No contesta', obs: '   ' }, 'sin observación'],
    [{ tipi: 'Reagendado', obs: 'x' }, 'efectiva sin agendas'], [{ tipi: 'Reagendado', obs: 'x', citas: 0 }, 'cero agendas'], [{ tipi: 'Reagendado', obs: 'x', citas: 1.5 }, 'agendas con decimales'],
    [{ tipi: 'Volver a llamar', obs: 'x' }, 'sin fecha'], [{ tipi: 'Volver a llamar', obs: 'x', cuando: '2099-03-01' }, 'sin hora'], [{ tipi: 'Volver a llamar', obs: 'x', cuando: '2020-01-01 10:00' }, 'fecha pasada']]) {
    falla(await codificar(tA, id, datos), 400, que);
  }
  assert.equal(casosDe('3001')[0].estado, 'pendiente', 'un intento inválido no cambia nada');
  assert.equal(ok(await codificar(tA, id, { tipi: 'Reagendado', obs: ' quedó para enero ', citas: 2, fg: '' })).agendas, 2);
  const c = casosDe('3001')[0];
  assert.deepEqual([c.estado, c.tipi, c.obs, c.citas, c.agenteId], ['gestionado', 'Reagendado', 'quedó para enero', 2, idA]);
  falla(await codificar(tA, id, { tipi: 'No contesta', obs: 'otra vez', fg: '' }), 409, 'ya gestionada');
  // Un registro de un paciente que no es suyo, no.
  falla(await codificar(tB, casosDe('3002')[0].id, { tipi: 'No contesta', obs: 'x' }), 409, 'de otra asesora');
});

test('misma cédula: al codificar, los demás pendientes pasan a esa asesora; si dos codifican a la vez, gana una', async () => {
  const e = 'ENT CEDULA';
  await cargar('cedula.xlsx', ['100', '200', '300'].map((x) => reg('4001', e, { CODIGO_EXAMEN: x })));
  await asignar(idA, 1, e); await asignar(idB, 1, e);
  const [a, b, libre] = casosDe('4001');
  assert.deepEqual([a.agenteId, b.agenteId, libre.agenteId], [idA, idB, null]);
  const r = await Promise.all([codificar(tA, a.id, { tipi: 'No contesta', obs: 'de A', fg: '' }), codificar(tB, a.id, { tipi: 'Ya tiene cita', obs: 'de B', fg: '' })]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  const gana = r[0].status === 200 ? idA : idB, pierde = gana === idA ? tB : tA;
  assert.deepEqual(casosDe('4001').map((c) => c.agenteId), [gana, gana, gana]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM inaord_gestiones WHERE documento = '4001'").get().n, 1, 'una sola gestión');
  assert.ok(!(await estado(pierde)).casos.some((c) => c.PACIDE === '4001'), 'a la otra ya no le sale');
  falla(await codificar(pierde, b.id, { tipi: 'No contesta', obs: 'x', fg: '' }), 409, 'ya no está en su bandeja');
});

test('«Volver a llamar»: recordar en 10 minutos, avisar y volver a codificar sin perder la gestión anterior', async () => {
  const e = 'ENT RELLAMADA';
  await cargar('rellamada.xlsx', [reg('5001', e)]);
  await asignar(idA, 1, e);
  const id = casosDe('5001')[0].id;
  ok(await codificar(tA, id, { tipi: 'Volver a llamar', obs: 'pide otra hora', cuando: FUTURO, fg: '' }));
  const primera = casosDe('5001')[0];
  assert.deepEqual(JSON.parse(primera.rell), { cuando: FUTURO + ':00', estado: 'pendiente', avisado: false });
  assert.ok(ok(await post(tA, '/casos/' + id + '/rellamada', { accion: 'pos' })).cuando);
  ok(await post(tA, '/casos/' + id + '/rellamada', { accion: 'ya' }));
  assert.equal(JSON.parse(casosDe('5001')[0].rell).avisado, true);
  falla(await post(tB, '/casos/' + id + '/rellamada', { accion: 'ya' }), 409, 'de otra asesora');
  falla(await post(tA, '/casos/' + id + '/rellamada', { accion: 'otra' }), 400, 'acción inválida');
  // Una ventana abierta antes de esa gestión no la pisa.
  falla(await codificar(tA, id, { tipi: 'No contesta', obs: 'vieja', fg: '' }), 409, 'ventana vieja');
  ok(await codificar(tA, id, { tipi: 'No contesta', obs: 'no respondió', fg: primera.fg }));
  const c = casosDe('5001')[0];
  assert.equal(JSON.parse(c.rell).estado, 'hecha');
  assert.deepEqual(JSON.parse(c.prev).map((p) => [p.tipi, p.obs, p.ag]), [['Volver a llamar', 'pide otra hora', idA]]);
});

test('regresar: vuelve a disponibles o a otra bandeja y conserva quién la gestionó', async () => {
  const e = 'ENT REGRESAR';
  await cargar('regresar.xlsx', [reg('6001', e), reg('6002', e), reg('6003', e)]);
  await asignar(idA, 2, e);
  const [x, y, z] = ['6001', '6002', '6003'].map((d) => casosDe(d)[0].id), antes = gestiones().length;
  ok(await codificar(tA, x, { tipi: 'Volver a llamar', obs: 'primera', cuando: FUTURO, fg: '' }));
  ok(await codificar(tA, y, { tipi: 'No contesta', obs: 'segunda', fg: '' }));
  assert.deepEqual(ok(await post(sup, '/regresar', { ids: [x, z] })), { regresados: 1, pedidos: 2 }, 'solo lo gestionado');
  const c = casosDe('6001')[0];
  assert.deepEqual([c.estado, c.tipi, c.agenteId, c.citas, JSON.parse(c.rell).estado], ['pendiente', '', null, 0, 'cancelada']);
  assert.deepEqual(JSON.parse(c.prev).map((p) => [p.tipi, p.obs, p.ag]), [['Volver a llamar', 'primera', idA]]);
  assert.equal(JSON.parse(c.regresado)[0].a, '');
  ok(await post(sup, '/regresar', { ids: [y], agenteId: idB }));
  const visto = (await estado(tB)).casos.find((q) => q.PACIDE === '6002');
  assert.deepEqual([visto._estado, visto._agente, visto._prev[0].obs, visto._regresado[0].a], ['pendiente', String(idB), 'segunda', String(idB)]);
  assert.ok((await estado(tB)).agentes.some((q) => q.id === String(idA)), 've quién la gestionó antes');
  assert.equal(gestiones().length, antes + 2, 'regresar no borra gestiones');
});

test('eliminar una carga: puede conservar lo gestionado y queda en el historial como eliminada', async () => {
  const e = 'ENT BORRAR';
  const r = await cargar('borrar.xlsx', [reg('7001', e), reg('7002', e), reg('7003', e)]);
  await asignar(idA, 1, e);
  ok(await codificar(tA, casosDe('7001')[0].id, { tipi: 'No contesta', obs: 'x', fg: '' }));
  const antes = gestiones().length;
  const borrar = (q) => request(app).delete(`${B}/ina/cargas/${r.cargaId}${q || ''}`).set(H(sup));
  assert.deepEqual(ok(await borrar('?conservar=1')), { eliminados: 2, conservados: 1 });
  falla(await borrar(), 409, 'segunda vez');
  assert.deepEqual([casosDe('7001').length, casosDe('7002').length, gestiones().length], [1, 0, antes]);
  const fila = (await estado(sup)).cargas.find((c) => c.id === String(r.cargaId));
  assert.ok(fila.eliminadaAt && fila.eliminadaPor);
  assert.equal((await cargar('otra-vez.xlsx', [reg('7001', e), reg('7002', e)])).nuevos, 1, 'lo eliminado se puede volver a cargar');
});

test('quitar una asesora: pierde el acceso, sus pendientes quedan libres y sus gestiones se conservan', async () => {
  const e = 'ENT QUITAR';
  ok(await post(sup, '/asesores', { id: idC }));
  await cargar('quitar.xlsx', [reg('8001', e), reg('8002', e)]);
  await asignar(idC, 2, e);
  ok(await codificar(tC, casosDe('8001')[0].id, { tipi: 'No contesta', obs: 'x', fg: '' }));
  assert.equal(ok(await request(app).delete(`${B}/ina/asesores/${idC}`).set(H(sup))).devueltos, 1);
  assert.equal((await request(app).get(B + '/ina/estado').set(H(tC))).status, 403);
  assert.deepEqual([casosDe('8001')[0].agenteId, casosDe('8002')[0].agenteId], [idC, null]);
  assert.equal((await estado(sup)).agentes.find((a) => a.id === String(idC)).activo, false);
  falla(await request(app).delete(`${B}/ina/asesores/${idC}`).set(H(sup)), 409, 'ya no está');
});

test('tipificaciones: un cambio a la vez, sin repetir; la que se quita ya no se puede usar', async () => {
  const cambiar = (cuerpo) => post(sup, '/tipificaciones', cuerpo);
  assert.ok(ok(await cambiar({ accion: 'crear', tipi: 'Inventada' })).tipis.includes('Inventada'));
  falla(await cambiar({ accion: 'crear', tipi: 'INVENTADA' }), 409, 'repetida');
  assert.ok(ok(await cambiar({ accion: 'efectiva', tipi: 'Inventada', valor: true })).efectivas.includes('Inventada'));
  const orden = ok(await cambiar({ accion: 'mover', tipi: 'Inventada', pasos: -1 })).tipis;
  assert.equal(orden.indexOf('Inventada'), orden.length - 2);
  const c = ok(await cambiar({ accion: 'quitar', tipi: 'Inventada' }));
  assert.ok(!c.tipis.includes('Inventada') && !c.efectivas.includes('Inventada'));
  falla(await cambiar({ accion: 'quitar', tipi: 'Inventada' }), 409, 'ya no existe');
  falla(await cambiar({ accion: 'otra', tipi: 'Reagendado' }), 400, 'acción inválida');
  assert.deepEqual(c.tipis, INA.MODULOS.ina.tipis);
});

test('lo que llega a cada pantalla: el supervisor sin datos de más, la asesora solo sus pacientes, y solo lo que cambió', async () => {
  const e = 'ENT PANTALLA';
  await cargar('pantalla.xlsx', [reg('9001', e), reg('9002', e)]);
  await asignar(idA, 1, e); await asignar(idB, 1, e);
  const s = await estado(sup), a = await estado(tA);
  for (const c of s.casos) for (const k of ['DIRECCION', 'CORREO', 'SEXO', 'FECHA_NACIMIENTO']) assert.equal(c[k], undefined, 'al supervisor no le llega ' + k);
  assert.ok(a.casos.some((c) => c.PACIDE === '9001' && c.DIRECCION) && !a.casos.some((c) => c.PACIDE === '9002'));
  assert.deepEqual([a.cargas, a.candidatas], [undefined, undefined]);
  // Con el número de la última lectura, solo lo que cambió.
  const desde = (r) => `?desde=${r.rev}&epoca=${r.epoca}`;
  const nada = await estado(sup, desde(s));
  assert.deepEqual([nada.parcial, nada.casos.length], [true, 0]);
  const id = casosDe('9001')[0].id;
  ok(await post(sup, '/pasar', { agenteId: idA, destinoId: idB, ids: [id] }));
  assert.deepEqual((await estado(sup, desde(s))).casos.map((c) => c._id), [String(id)]);
  const cambioA = await estado(tA, desde(a));
  assert.deepEqual([cambioA.parcial, cambioA.docs, cambioA.casos], [true, ['9001'], []], 'a la asesora le dice qué paciente quitar');
  assert.equal((await estado(sup, `?desde=${s.rev}&epoca=otra`)).parcial, undefined, 'con otra época va todo');
});

test('el Historial guarda solo conteos y la Gestión STA queda igual', () => {
  const filas = db.prepare("SELECT accion, detalle FROM historial WHERE accion LIKE 'GESTION\\_%' ESCAPE '\\'").all();
  assert.ok(filas.length > 10);
  const docs = [...new Set(db.prepare('SELECT documento FROM inaord_gestiones').all().map((r) => r.documento))];
  for (const f of filas) {
    assert.ok(!/INVENTAD|CALLE|example\.com|quedó para enero|primera|segunda/i.test(f.detalle.replace(/«[^»]*»/g, '')), f.accion + ' trae datos de un paciente: ' + f.detalle);
    for (const d of docs) assert.ok(!new RegExp('\\b' + d + '\\b').test(f.detalle), f.accion + ' trae un documento');
  }
  assert.deepEqual(fotoSta(), staAntes);
});
