// orlant-correo-22dic.test.js — «Gestión correo» de ORLANT (pedido de Edwin, 22/12/2026): reglas y accesos del servidor.
//  - entra el gestor (administrador completo y supervisor de ORLANT) y la asesora que él activó, que ve solo lo suyo; nadie más;
//  - reglas del HTML: cantidad entera desde 1; solo valores de la lista; la fecha la pone el servidor; la asesora elimina solo lo
//    suyo de hoy; quitar un campo o una opción no toca lo registrado, y cambiarle el texto a una opción sí lo cambia;
//  - dos personas a la vez no se pisan (409), y el mismo envío dos veces es un solo registro;
//  - los totales para el cliente (F4) son solo números, y el Historial guarda solo ids y conteos.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const CORREO = require('../orlant-correo');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/correo';
let admin, sup, sup2, supOtro, cli, ger, tA, tB, tOtra, idA, idB, idOtra;

function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const falla = (r, status, que) => { assert.equal(r.status, status, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body.error; };
const post = (t, u, cuerpo) => request(app).post(B + u).set(H(t)).send(cuerpo || {});
const borrar = (t, id) => request(app).delete(B + '/registros/' + id).set(H(t));
const estado = async (t, q = 'meses=todos') => ok(await request(app).get(B + '/estado?' + q).set(H(t)), 'estado');
const campos = async () => (await estado(sup)).config;
// Un cambio de campos con la versión actual.
const cambiar = async (cuerpo, t = sup) => post(t, '/campos', { version: (await campos()).version, ...cuerpo });
// Un registro que cumple todo: la primera opción de cada campo.
const lleno = (cfg, mas) => ({ cantidad: 1, valores: Object.fromEntries(cfg.campos.filter((c) => c.opciones.length).map((c) => [c.id, c.opciones[0]])), obs: '', ...mas });
const enSeguida = (id, nombre, mas, fecha) => CORREO.registrar(db, { id, nombre, etiqueta: 'prueba' }, lleno(CORREO.config(db), mas), fecha && new Date(fecha));

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const orl = { campana_ORLANT: true, cliente_ORLANT: true };
  crear('cor_sup', 'Líder Inventada Uno', 'SUPERVISOR', orl);
  crear('cor_sup2', 'Líder Inventada Dos', 'SUPERVISOR', orl);
  crear('cor_sup_otra', 'Líder Inventada Otra', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('cor_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('cor_ger', 'Gerencia Inventada', 'GERENCIA', orl);
  idA = crear('cor_a', 'Asesora Inventada A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('cor_b', 'Asesora Inventada B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idOtra = crear('cor_otra', 'Asesora Inventada Otra', 'ASESOR', { campana_MOBILIZE: true }, 'MOBILIZE');
  [sup, sup2, supOtro, cli, ger, tA, tB, tOtra] = await Promise.all(['cor_sup', 'cor_sup2', 'cor_sup_otra', 'cor_cli', 'cor_ger', 'cor_a', 'cor_b', 'cor_otra'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('accesos: solo el gestor de ORLANT y la asesora activa; cliente, gerencia y otras campañas reciben 403', async () => {
  const rutas = [['get', '/acceso'], ['get', '/estado?meses=todos'], ['post', '/registros'], ['delete', '/registros/1'], ['post', '/asesores'], ['post', '/campos']];
  for (const [m, u] of rutas) {
    assert.equal((await request(app)[m](B + u).send({})).status, 401, 'sin sesión ' + u);
    for (const [quien, t] of [['cliente', cli], ['gerencia', ger], ['supervisor de otra campaña', supOtro], ['asesora de otra campaña', tOtra]]) {
      assert.equal((await request(app)[m](B + u).set(H(t)).send({})).status, 403, `${quien}: ${m} ${u}`);
    }
  }
  for (const t of [admin, sup]) assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(t))), { rol: 'supervisor', activo: true });
  // La asesora de ORLANT que nadie ha activado no entra.
  assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(tA))), { rol: 'asesor', activo: false });
  for (const r of [await request(app).get(B + '/estado?meses=todos').set(H(tA)), await post(tA, '/registros', {}), await borrar(tA, 1)]) assert.match(falla(r, 403), /No estás activo en Gestión correo/);
  // Solo se activa a una asesora de ORLANT, y solo el gestor.
  assert.equal((await post(tA, '/asesores', { id: idA, activo: true })).status, 403);
  assert.match(falla(await post(sup, '/asesores', { id: idOtra, activo: true }), 404), /no es un asesor activo de ORLANT/);
  falla(await post(sup, '/asesores', { id: idA }), 400);
  assert.deepEqual((await estado(sup)).porActivar.map((a) => a.id), [idA, idB]);
  assert.deepEqual(ok(await post(sup, '/asesores', { id: idA, activo: true })), { id: idA, activo: true, cambio: true });
  assert.deepEqual(ok(await post(sup, '/asesores', { id: idA, activo: true })), { id: idA, activo: true, cambio: false }, 'otra vez no cambia nada');
  ok(await post(admin, '/asesores', { id: idB, activo: true }));
  assert.deepEqual(ok(await request(app).get(B + '/acceso').set(H(tA))), { rol: 'asesor', activo: true });
  const r = await request(app).get(B + '/estado?meses=todos').set(H(tA));
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal(ok(r).vista, 'asesor');
  // Activa y todo, no toca lo del supervisor; y el supervisor no registra.
  for (const [u, c] of [['/asesores', { id: idB, activo: false }], ['/campos', { version: 1, accion: 'crearCampo', nombre: 'Canal' }]]) assert.equal((await post(tA, u, c)).status, 403, u);
  assert.match(falla(await post(sup, '/registros', lleno(await campos())), 403), /Solo los asesores de ORLANT registran correos/);
});

test('los campos con los que arranca son los del HTML: cuatro, obligatorios, sin opciones repetidas', async () => {
  const c = await campos();
  assert.deepEqual(c.campos.map((x) => [x.nombre, x.obligatorio, x.opciones.length]), [['Codificación', true, 7], ['Tipo de correo', true, 8], ['Entidad', true, 23], ['Examen', true, 123]]);
  for (const x of c.campos) {
    assert.equal(new Set(x.opciones.map((o) => o.toLocaleLowerCase('es'))).size, x.opciones.length, x.nombre);
    for (const o of x.opciones) assert.doesNotMatch(o, /\d{6,}|@/, 'ni documentos ni correos');
  }
});

test('registrar: cantidad entera desde 1, solo valores de la lista y la fecha la pone el servidor', async () => {
  const cfg = await campos(), [cod, tipo] = cfg.campos;
  const no = async (mas, re) => assert.match(falla(await post(tA, '/registros', lleno(cfg, mas)), 400, JSON.stringify(mas)), re);
  for (const cantidad of [0, -1, 1.5, '2', null, undefined, NaN]) await no({ cantidad }, /número entero, mínimo 1/);
  await no({ cantidad: 100001 }, /demasiado grande/);
  await no({ valores: { ...lleno(cfg).valores, [cod.id]: '' } }, /Completa el campo Codificación/);
  await no({ valores: { ...lleno(cfg).valores, [tipo.id]: 'Un tipo inventado' } }, /Elige una opción de la lista de Tipo de correo/);
  await no({ valores: { ...lleno(cfg).valores, [tipo.id]: ['PQR'] } }, /Elige una opción/);
  await no({ valores: { ...lleno(cfg).valores, F999: 'x' } }, /campo que no existe/);
  await no({ obs: 'x'.repeat(2001) }, /observación es muy larga/);
  await no({ clave: 'corta' }, /Envío inválido/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM correo_registros').get().n, 0, 'nada de eso quedó guardado');

  // Lo que mande la pantalla sobre fecha, asesora o id no cuenta.
  const envio = lleno(cfg, { cantidad: 3, obs: '  Observación inventada  ', clave: 'envio-inventado-1', fecha: '2020-01-01 00:00:00', asesorId: idB, id: 999 });
  const r = ok(await post(tA, '/registros', envio));
  const fila = db.prepare('SELECT * FROM correo_registros WHERE id = ?').get(r.id);
  assert.deepEqual([fila.asesorId, fila.cantidad, fila.obs, JSON.parse(fila.valores)], [idA, 3, 'Observación inventada', envio.valores]);
  const bogota = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' });
  assert.ok([0, 60000].some((ms) => fila.fecha.startsWith(bogota.format(new Date(Date.now() - ms)))), fila.fecha + ' es hoy en Colombia');
  // El mismo envío otra vez (la red falló y se repitió): no se cuenta dos veces. La misma clave de otra asesora es otro envío.
  assert.deepEqual(ok(await post(tA, '/registros', envio)), { ...r, repetido: true });
  assert.equal(ok(await post(tB, '/registros', envio)).repetido, false);
  const varios = await Promise.all([1, 2, 3].map(() => post(tB, '/registros', lleno(cfg, { clave: 'envio-inventado-2' }))));
  assert.equal(new Set(varios.map((x) => ok(x).id)).size, 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM correo_registros').get().n, 3);
});

test('cada asesora ve solo lo suyo y elimina solo lo suyo de hoy; el supervisor ve y elimina todo', async () => {
  const ayer = enSeguida(idA, 'Asesora Inventada A', { cantidad: 4, obs: 'De ayer' }, Date.now() - 86400000);
  const A = await estado(tA), S = await estado(sup);
  assert.equal(A.registros.length, 2);
  assert.ok(A.registros.every((r) => r.asesor === idA && !('obs' in r)));
  for (const k of ['asesores', 'porActivar']) assert.ok(!(k in A), 'la asesora no recibe ' + k);
  assert.doesNotMatch(JSON.stringify(A), /Inventada B|Observación inventada/);
  assert.equal(S.registros.length, 4);
  assert.ok(S.registros.some((r) => r.obs === 'Observación inventada'));
  assert.deepEqual(S.asesores.map((a) => [a.nombre, a.activo, a.correos, a.registros]), [['Asesora Inventada A', true, 7, 2], ['Asesora Inventada B', true, 4, 2]]);

  const deB = S.registros.find((r) => r.asesor === idB).id, deHoy = A.registros.find((r) => r.id !== ayer.id).id;
  assert.match(falla(await borrar(tA, deB), 404), /ya no existe/);
  assert.match(falla(await borrar(tA, ayer.id), 403), /Solo puedes eliminar los registros de hoy/);
  falla(await borrar(tA, 'abc'), 400);
  ok(await borrar(tA, deHoy));
  falla(await borrar(tA, deHoy), 404, 'otra vez');
  assert.match(falla(await post(tA, '/registros', lleno(await campos(), { clave: 'envio-inventado-1' })), 409), /ya se eliminó/, 'un envío viejo no lo revive');
  ok(await borrar(sup, ayer.id));
  const fila = db.prepare('SELECT borradoAt, borradoPor FROM correo_registros WHERE id = ?').get(ayer.id);
  assert.ok(fila.borradoAt && /cor_sup|Líder/.test(fila.borradoPor), 'la fila sigue, con quién y cuándo');
  assert.equal((await estado(tA)).registros.length, 0);
  assert.equal((await estado(sup)).asesores[0].correos, 0);
});

test('campos y opciones: crear, renombrar, mover, quitar; lo registrado no se pierde', async () => {
  const nuevo = ok(await cambiar({ accion: 'crearCampo', nombre: '  Canal   de entrada ' }));
  const id = nuevo.campo, campo = async () => (await campos()).campos.find((c) => c.id === id);
  assert.deepEqual(await campo(), { id, nombre: 'Canal de entrada', obligatorio: true, opciones: [] });
  // Recién creado no tiene opciones: todavía no se le pide a nadie.
  ok(await post(tA, '/registros', lleno(await campos())));
  for (const [cuerpo, re] of [[{ nombre: 'canal de ENTRADA' }, /Ya existe un campo/], [{ nombre: ' ' }, /Escribe el nombre/], [{ nombre: 'Fecha' }, /ya lo usa el registro/], [{ nombre: 'x'.repeat(61) }, /muy largo/]]) {
    assert.match(falla(await cambiar({ accion: 'crearCampo', ...cuerpo }), 400), re);
  }
  for (const opcion of ['Web', 'Buzón', 'Área comercial']) ok(await cambiar({ accion: 'agregarOpcion', campo: id, opcion }));
  assert.deepEqual((await campo()).opciones, ['Área comercial', 'Buzón', 'Web'], 'en orden alfabético, con tildes');
  assert.match(falla(await cambiar({ accion: 'agregarOpcion', campo: id, opcion: ' web ' }), 400), /ya existe/);
  assert.match(falla(await post(tA, '/registros', lleno(await campos(), { valores: { ...lleno(await campos()).valores, [id]: '' } })), 400), /Completa el campo Canal de entrada/);
  const r = ok(await post(tA, '/registros', lleno(await campos(), { cantidad: 2 })));
  const valor = () => JSON.parse(db.prepare('SELECT valores FROM correo_registros WHERE id = ?').get(r.id).valores)[id];
  assert.equal(valor(), 'Área comercial');
  // Cambiarle el texto a una opción la cambia en lo ya registrado; quitarla, no.
  const editada = ok(await cambiar({ accion: 'editarOpcion', campo: id, opcion: 'Área comercial', nueva: 'Ventas' }));
  assert.deepEqual([editada.registros, valor(), (await campo()).opciones], [1, 'Ventas', ['Ventas', 'Buzón', 'Web']]);
  ok(await cambiar({ accion: 'eliminarOpcion', campo: id, opcion: 'Ventas' }));
  assert.equal(valor(), 'Ventas');
  falla(await cambiar({ accion: 'eliminarOpcion', campo: id, opcion: 'Ventas' }), 404);
  // Orden y obligatorio.
  ok(await cambiar({ accion: 'moverCampo', campo: id, paso: -1 }));
  assert.equal((await campos()).campos.findIndex((c) => c.id === id), 3);
  assert.equal(ok(await cambiar({ accion: 'moverCampo', campo: (await campos()).campos[0].id, paso: -1 })).cambio, false, 'el primero no sube más');
  ok(await cambiar({ accion: 'obligatorio', campo: id, obligatorio: false }));
  ok(await cambiar({ accion: 'renombrarCampo', campo: id, nombre: 'Canal' }));
  assert.deepEqual([(await campo()).nombre, (await campo()).obligatorio], ['Canal', false]);
  ok(await post(tA, '/registros', lleno(await campos(), { valores: { ...lleno(await campos()).valores, [id]: '' } })), 'opcional: se puede dejar vacío');
  // Quitar el campo: deja de pedirse y de mostrarse, y el registro conserva su valor.
  ok(await cambiar({ accion: 'eliminarCampo', campo: id }));
  assert.equal(await campo(), undefined);
  assert.ok((await estado(sup)).registros.every((x) => !(id in x.valores)));
  assert.equal(valor(), 'Ventas');
  falla(await cambiar({ accion: 'renombrarCampo', campo: id, nombre: 'Otro' }), 404);
  falla(await cambiar({ accion: 'constructor' }), 400); falla(await post(sup, '/campos', { accion: 'crearCampo', nombre: 'X' }), 400, 'sin versión');
});

test('dos personas a la vez: el segundo cambio de campos recibe 409, y a la asesora no se le guarda con campos viejos', async () => {
  const cfg = await campos(), antes = cfg.campos.length;
  const dos = await Promise.all([post(sup, '/campos', { version: cfg.version, accion: 'crearCampo', nombre: 'Sede' }), post(sup2, '/campos', { version: cfg.version, accion: 'crearCampo', nombre: 'Prioridad' })]);
  assert.deepEqual(dos.map((r) => r.status).sort(), [200, 409]);
  assert.match(dos.find((r) => r.status === 409).body.error, /Otra persona cambió los campos/);
  const ahora = await campos();
  assert.equal(ahora.campos.length, antes + 1);
  const id = ahora.campos[antes].id;
  // La asesora tenía el formulario abierto con los campos de antes: el nuevo todavía no se pide, así que se guarda.
  ok(await post(tA, '/registros', lleno(cfg, { version: cfg.version })));
  // Con opciones ya es obligatorio: 409 (no 400), para que la pantalla recargue los campos sin perder lo escrito.
  ok(await cambiar({ accion: 'agregarOpcion', campo: id, opcion: 'Una' }));
  assert.match(falla(await post(tA, '/registros', lleno(cfg, { version: cfg.version })), 409), /cambió los campos del formulario/);
  ok(await cambiar({ accion: 'eliminarCampo', campo: id }));
});

test('la lectura por partes: solo los meses pedidos, y si nada cambió, solo los que faltan', async () => {
  enSeguida(idA, 'Asesora Inventada A', { cantidad: 5 }, '2026-10-05T15:00:00Z');
  enSeguida(idB, 'Asesora Inventada B', { cantidad: 6 }, '2026-11-05T15:00:00Z');
  const uno = await estado(sup, 'meses=2026-11');
  assert.deepEqual([uno.traidos, uno.registros.length, uno.igual], [['2026-11'], 1, false]);
  assert.ok(uno.meses.some((m) => m.mes === '2026-10' && m.correos === 5), 'pero sabe qué meses hay y cuánto suman');
  const dos = await estado(sup, `meses=2026-10,2026-11&tengo=2026-11&rev=${uno.rev}`);
  assert.deepEqual([dos.igual, dos.traidos, dos.registros.map((r) => r.cantidad), dos.config], [true, ['2026-10'], [5], undefined]);
  // Lo que hace otra asesora no obliga a la primera a releer; lo suyo y los campos, sí.
  const A = await estado(tA);
  ok(await post(tB, '/registros', lleno(await campos())));
  assert.equal((await estado(tA, 'meses=todos&rev=' + A.rev)).igual, true);
  assert.equal((await estado(sup, 'meses=todos&rev=' + dos.rev)).igual, false);
  ok(await cambiar({ accion: 'crearCampo', nombre: 'Pasajero' }));
  assert.equal((await estado(tA, 'meses=todos&rev=' + A.rev)).igual, false);
  for (const q of ['meses=2026-13', 'meses=x', "meses=2026-11'--"]) falla(await request(app).get(B + '/estado?' + q).set(H(sup)), 400, q);
});

test('desactivada, deja de entrar; sus registros quedan', async () => {
  ok(await post(sup, '/asesores', { id: idB, activo: false }));
  falla(await request(app).get(B + '/estado?meses=todos').set(H(tB)), 403);
  falla(await post(tB, '/registros', lleno(await campos())), 403);
  const b = (await estado(sup)).asesores.find((a) => a.id === idB);
  assert.ok(!b.activo && b.registros > 0 && b.enOrlant);
  assert.deepEqual((await estado(sup)).porActivar, [], 'ya está en la lista: se vuelve a activar desde ahí');
});

test('los totales para el cliente: solo números y fechas, con el promedio por día hábil', () => {
  // Noviembre: 6 correos el jueves 5. Se agregan 9 el domingo 8. Hábiles: 21 − 2 festivos (2 y 16) = 19, y el domingo con registros.
  enSeguida(idA, 'Asesora Inventada A', { cantidad: 9 }, '2026-11-08T15:00:00Z');
  const t = CORREO.totales(db, { meses: ['2026-11'], d: new Date('2026-12-15T15:00:00Z') });
  assert.deepEqual([t.correos, t.registros, t.dias, t.promedioDia, t.asesores], [15, 2, 20, 0.8, 2]);
  assert.deepEqual(t.mejorDia, { dia: '2026-11-08', correos: 9 });
  assert.ok(!t.porDia.some((x) => ['2026-11-02', '2026-11-16', '2026-11-07'].includes(x.clave)), 'ni festivos ni sábados');
  assert.deepEqual(t.porMes, [{ clave: '2026-11', correos: 15, registros: 2 }]);
  assert.equal(t.porSemana.reduce((a, x) => a + x.correos, 0), 15);
  const claves = new Set(); JSON.stringify(t, (k, v) => { if (k && !/^\d+$/.test(k)) claves.add(k); return v; });
  assert.deepEqual([...claves].sort(), ['asesores', 'clave', 'correos', 'dia', 'dias', 'mejorDia', 'mes', 'meses', 'porDia', 'porMes', 'porSemana', 'promedioDia', 'promedioMes', 'promedioSemana', 'registros']);
  assert.doesNotMatch(JSON.stringify(t), /Inventada|Observación|[A-ZÁÉÍÓÚÑ]{4,}/);
  const vacio = CORREO.totales(db, { meses: ['2020-01'], d: new Date('2026-12-15T15:00:00Z') });
  assert.deepEqual([vacio.correos, vacio.asesores, vacio.mejorDia, vacio.promedioDia], [0, 0, null, 0]);
});

test('el Historial y la auditoría llevan solo ids y conteos; las tablas no vacían la caché de los tableros', () => {
  const filas = db.prepare("SELECT * FROM historial WHERE accion LIKE 'CORREO_%'").all();
  assert.deepEqual([...new Set(filas.map((f) => f.accion))].sort(), ['CORREO_ACTIVAR', 'CORREO_CAMPOS', 'CORREO_DESACTIVAR', 'CORREO_ELIMINAR']);
  const cambios = db.prepare('SELECT * FROM correo_cambios').all();
  assert.ok(cambios.some((c) => c.accion === 'registrar'), 'los registros quedan en su propia auditoría');
  for (const t of [filas.map((f) => f.detalle).join('\n'), cambios.map((c) => c.detalle).join('\n')]) assert.doesNotMatch(t, /Asesora Inventada|Observación|Ventas|Buzón|Canal|Agendado/);
  const { TABLAS_SIN_VERSION_DATOS } = require('../db');
  for (const t of CORREO.TABLAS) assert.ok(TABLAS_SIN_VERSION_DATOS.includes(t), t);
});
