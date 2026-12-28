// sta-carga-segura-28dic.test.js — Que una base no vuelva a crear casos repetidos (pedido del usuario, 28/12/2026). STA, Inasistencia y Ordenamiento 3P,
// con datos INVENTADOS:
//  - el mismo número con los ceros de adelante o sin ellos es el mismo caso: dentro de un archivo, al subirlo dos veces y con dos personas a la vez;
//  - una carga se revisa sin escribir nada y se guarda solo con la firma de esa revisión; si la base cambió, no se guarda;
//  - un número que es el de más de un caso queda aparte: no se cambia ninguno.
// La parte del navegador corre las apps PUBLICADAS contra las rutas reales (sta-app-dom.js e inaord-app-dom.js).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const INA = require('../orlant-inaord');
const { SIN_REVISAR } = require('../routes/orlant-sta');
const pantallaSta = require('./sta-app-dom');
const pantallaIna = require('./inaord-app-dom');

const COL = 'Numero Autorizacion', COLS = ['PACIDE', 'FECHA_CITA', 'CODIGO_EXAMEN'];
const H = (t) => ({ Authorization: 'Bearer ' + t });
let sup, sup2;
const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD SEGURA', [COL]: n, Estado: 'En proceso', Servicio: 'SERVICIO INVENTADO' }, mas);
const cita = (doc, examen, dia = '2026-12-01') => [doc, dia + ' 00:00:00', examen];
// Las tres bases, con los mismos cuatro registros: uno con ceros, el mismo sin ellos, otro sin ceros y uno con letras.
const BASES = {
  sta: { url: '/api/orlant/sta/cargas', tabla: 'sta_casos', cuerpo: (l) => ({ archivo: 'inventada.xlsx', columnas: STA.CAMPOS, filas: l.map((n) => fila(n)) }) },
  ina: { url: '/api/orlant/gestion/ina/cargas', tabla: "inaord_casos WHERE modulo = 'ina'", cuerpo: (l) => ({ archivo: 'inventada.xlsx', columnas: COLS, filas: l.map((n) => cita(n, '890201')) }) },
  ord: { url: '/api/orlant/gestion/ord/cargas', tabla: "inaord_casos WHERE modulo = 'ord'", cuerpo: (l) => ({ archivo: 'inventada.xlsx', columnas: COLS, filas: l.map((n) => cita('91000001', n)) }) },
};
const cuantos = (b) => db.prepare('SELECT COUNT(*) n FROM ' + b.tabla).get().n;
const enviar = (t, b, l, mas) => request(app).post(b.url).set(H(t)).send(Object.assign(b.cuerpo(l), mas));
const cuentas = (r) => [r.status, r.body.nuevos, r.body.dup];
// Todo lo que una carga puede tocar, para probar que revisar no escribe nada.
const foto = () => JSON.stringify(['sta_casos', 'sta_cargas', 'sta_config', 'sta_cambios', 'sta_reactivaciones', 'inaord_casos', 'inaord_cargas', 'inaord_cambios', 'historial'].map((t) => db.prepare('SELECT * FROM ' + t).all()));
const suelto = (n, mas) => db.prepare("INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES ('ORLANT', ?, ?, 1, '2026-12-01 08:00:00', 'pendiente')").run(n, JSON.stringify(fila(n, mas))).lastInsertRowid;
const estado = (n) => JSON.parse(db.prepare('SELECT datos FROM sta_casos WHERE numero = ?').get(n).datos).Estado;

before(async () => {
  STA.asegurarTablas(db); INA.asegurarTablas(db);
  const crear = (user, nombre) => db.prepare("INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,'SUPERVISOR',1,?,?,?,0)")
    .run(nombre, user, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify({ campana_ORLANT: true, cliente_ORLANT: true }), new Date().toISOString());
  crear('seg_sup', 'Líder Inventada Uno'); crear('seg_sup2', 'Líder Inventada Dos');
  [sup, sup2] = await Promise.all(['seg_sup', 'seg_sup2'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('las tres bases: ni dentro del archivo, ni al subirlo dos veces, con los ceros o sin ellos, entra un repetido', async () => {
  for (const [nombre, b] of Object.entries(BASES)) {
    const n0 = cuantos(b);
    const r = await subirCarga(b.url, H(sup), b.cuerpo(['0008100001', '8100001', '8100002', 'A-0081'])); assert.deepEqual([...cuentas(r), r.body.repetidas], [200, 3, 1, 1], nombre);
    const otra = await subirCarga(b.url, H(sup), b.cuerpo(['0008100001', '8100001', '8100002', 'A-0081'])); assert.deepEqual([...cuentas(otra), otra.body.repetidas], [200, 0, 4, 1], nombre);
    // Al revés: el que estaba con ceros llega sin ellos, y el que estaba sin ceros los trae. «A-81» no es «A-0081»: solo cuentan los ceros de un número.
    const alReves = await subirCarga(b.url, H(sup2), b.cuerpo(['8100001', '0008100002', 'A-81'])); assert.deepEqual(cuentas(alReves), [200, 1, 2], nombre);
    assert.equal(cuantos(b), n0 + 4, nombre);
  }
  // En Inasistencia los ceros cuentan igual en el documento y en el examen; otro día u otro examen es otro registro.
  const b = BASES.ina, u = (filas) => subirCarga(b.url, H(sup), { archivo: 'x.xlsx', columnas: COLS, filas });
  assert.deepEqual(cuentas(await u([cita('0091000050', '019304'), cita('91000050', '19304')])), [200, 1, 1]);
  assert.deepEqual(cuentas(await u([cita(91000050, 19304), cita('91000050', '19304', '2026-12-02'), cita('91000050', '19305')])), [200, 2, 1]);
});

test('dos personas cargan a la vez el mismo archivo, una con los ceros y otra sin ellos: entra una sola vez', async () => {
  for (const [nombre, b] of Object.entries(BASES)) {
    const n0 = cuantos(b), l1 = ['0008200001', '0008200002'], l2 = ['8200001', '8200002'];
    const [v1, v2] = await Promise.all([enviar(sup, b, l1, { dryRun: true }), enviar(sup2, b, l2, { dryRun: true })]);
    assert.deepEqual([cuentas(v1), cuentas(v2)], [[200, 2, 0], [200, 2, 0]], nombre + ': las dos revisaron antes de que alguna guardara');
    const r = await Promise.all([enviar(sup, b, l1, { firma: v1.body.firma }), enviar(sup2, b, l2, { firma: v2.body.firma })]);
    assert.deepEqual(r.map((x) => x.status).sort(), [200, 409], nombre); assert.equal(cuantos(b), n0 + 2, nombre);
    assert.match(r.find((x) => x.status === 409).body.error, /La base cambió desde la revisión: no se guardó nada/);
    // Un doble clic en «Guardar» tampoco.
    const v = await enviar(sup, b, ['8200009'], { dryRun: true }), f = { firma: v.body.firma };
    const doble = await Promise.all([enviar(sup, b, ['8200009'], f), enviar(sup, b, ['8200009'], f)]);
    assert.equal(doble.filter((x) => x.status === 200).length, 1, nombre); assert.equal(cuantos(b), n0 + 3, nombre);
    // Dos archivos que no se cruzan entran los dos.
    const [a1, a2] = await Promise.all([enviar(sup, b, ['8200011'], { dryRun: true }), enviar(sup2, b, ['8200012'], { dryRun: true })]);
    assert.deepEqual([(await enviar(sup, b, ['8200011'], { firma: a1.body.firma })).status, (await enviar(sup2, b, ['8200012'], { firma: a2.body.firma })).status], [200, 200], nombre);
  }
});

test('revisar no escribe nada, dice lo mismo que guardar, y sin revisar no se guarda', async () => {
  const id = suelto('0008300003', { Estado: 'Agendada' }); db.prepare("UPDATE sta_casos SET estado = 'fuera', retiroId = 999 WHERE id = ?").run(id);
  suelto('8300004');
  const filas = [fila('8300001'), fila('8300002', { Estado: 'Facturado' }), fila('8300003'), fila('0008300004', { Estado: 'Agendada' }), fila('8300001'), fila(''), fila(12345678901234567)];
  const cuerpo = { archivo: 'mezcla.xlsx', columnas: STA.CAMPOS, filas }, manda = (mas) => request(app).post(BASES.sta.url).set(H(sup)).send(Object.assign({}, cuerpo, mas));
  const antes = foto(), v = await manda({ dryRun: true });
  assert.equal(foto(), antes, 'revisar no escribió nada');
  const que = (r) => [r.leidas, r.nuevos, r.nuevosFuera, r.dup, r.repetidas, r.actEst, r.reactivados, r.sinNum, r.redondeados, r.aparte];
  assert.deepEqual([v.status, v.body.dryRun, v.body.cargaId, ...que(v.body)], [200, true, undefined, 7, 2, 1, 2, 1, 1, 1, 1, 1, 0]); assert.match(v.body.mensaje, /^Revisión \(no se guardó nada\): /);
  for (const mal of [{}, { firma: null }, { firma: 7 }]) { const r = await manda(mal); assert.deepEqual([r.status, r.body.error], [409, SIN_REVISAR]); }
  // La firma es la de ese archivo: con otra fila, o si el caso cambió de situación, no vale.
  assert.equal((await manda({ firma: v.body.firma, filas: filas.concat(fila('8300009')) })).status, 409);
  assert.equal(foto(), antes, 'nada de eso escribió');
  const r = await manda({ firma: v.body.firma }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.deepEqual(que(r.body), que(v.body));
  assert.equal(r.body.reactivados, 1); assert.ok(r.body.cargaId);
  for (const m of ['ina', 'ord']) { const a = foto(), x = await enviar(sup, BASES[m], ['8300001'], { dryRun: true }); assert.equal(x.body.nuevos, 1); assert.equal(foto(), a, m); assert.equal((await enviar(sup, BASES[m], ['8300001'])).body.error, SIN_REVISAR); assert.equal(foto(), a, m); }
});

test('un número que es el de más de un caso queda aparte: no se cambia ninguno, y se dice', async () => {
  suelto('8400001'); suelto('0008400001'); const n0 = cuantos(BASES.sta);
  for (const viene of ['8400001', '0008400001', 8400001, '008400001']) {
    const r = await subirCarga(BASES.sta.url, H(sup), { archivo: 'aparte.xlsx', columnas: STA.CAMPOS, filas: [fila(viene, { Estado: 'Agendada' }), fila('8400002')] });
    assert.deepEqual([r.body.aparte, estado('8400001'), estado('0008400001')], [1, 'En proceso', 'En proceso'], String(viene));
    assert.equal(db.prepare('SELECT aparte FROM sta_cargas WHERE id = ?').get(r.body.cargaId).aparte, 1);
  }
  assert.equal(cuantos(BASES.sta), n0 + 1, 'solo entró el otro');
  assert.match(db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_CARGA' ORDER BY id DESC").get().detalle, /1 aparte \(el número es el de más de un caso\)$/);
  // Con uno de los dos retirado ya no hay duda.
  db.prepare("UPDATE sta_casos SET retiroId = 999 WHERE numero = '8400001'").run();
  const r = await subirCarga(BASES.sta.url, H(sup), { archivo: 'claro.xlsx', columnas: STA.CAMPOS, filas: [fila('8400001', { Estado: 'Agendada' })] });
  assert.deepEqual([r.body.aparte, r.body.reactivados, estado('8400001'), estado('0008400001')], [0, 0, 'En proceso', 'Agendada']);
  // Inasistencia: dos registros que entraron antes de esta regla.
  const meter = db.prepare("INSERT INTO inaord_casos (modulo, clave, documento, datos, cargaId, cargaFecha) VALUES ('ina', ?, ?, '{}', 1, '2026-12-01 08:00:00')");
  meter.run('8400005|2026-12-01|890201', '8400005'); meter.run('0008400005|2026-12-01|890201', '0008400005');
  const i0 = cuantos(BASES.ina), x = await subirCarga(BASES.ina.url, H(sup), BASES.ina.cuerpo(['8400005', '8400006'])); assert.deepEqual([x.body.aparte, x.body.nuevos, x.body.dup, cuantos(BASES.ina)], [1, 1, 0, i0 + 1]);
});

test('pantalla de la STA: muestra el resumen, guarda solo con «Guardar carga» y «Cancelar» no guarda', async () => {
  suelto('8500001'); suelto('0008500001'); suelto('8500002');
  const s = pantallaSta.montar(sup); await s.inst.iniciar();
  const cab = [COL, 'Estado', 'Entidad', 'Servicio', 'Descripcion Cups', 'Fecha Ingreso Sta', 'Fecha Autorizacion', 'Fecha Expiracion'];
  const libro = (l, nombre) => ({ name: nombre || 'base <b>.xlsx', datos: pantallaIna.libro([cab].concat(l.map(([n, e]) => [n, e || 'En proceso', 'ENT', 'SERV', 'CUPS', '', '', '']))) });
  const msg = () => s.$('cargaMsg').innerHTML, n0 = cuantos(BASES.sta), cargas0 = STA.cargas(db).length;
  await s.app.procesarCarga(libro([['8500010'], ['8500011'], ['0008500002', 'Agendada'], ['8500001'], ['8500010'], ['']]));
  assert.match(msg(), /Todavía no se ha guardado nada de «base &lt;b&gt;\.xlsx» \(6 filas\)/);
  for (const [t, n] of [['Casos nuevos', 2], ['Ya existen', 1], ['Se reactivan', 0], ['Se rechazan', 3]]) assert.ok(msg().includes(`<small>${t}</small><b>${n}</b>`), t);
  assert.match(msg(), /<b>1<\/b> sin Numero Autorizacion · <b>1<\/b> con un número que es el de más de un caso · <b>1<\/b> repetida en el mismo archivo/);
  assert.match(msg(), /<b>1<\/b> número queda aparte: es el de más de un caso de la base[\s\S]*8500001 \(casos (0008500001 y 8500001|8500001 y 0008500001)\)/); assert.match(msg(), /<b>1<\/b> cambia de Estado/);
  assert.match(msg(), /data-onclick="STAapp\.guardarCarga\(\)">Guardar carga/); assert.deepEqual([cuantos(BASES.sta), STA.cargas(db).length], [n0, cargas0], 'todavía no se guardó');
  s.app.cancelarCarga(); assert.match(msg(), /No se guardó nada/); await s.app.guardarCarga(); assert.equal(cuantos(BASES.sta), n0, 'cancelada, ya no se puede guardar');
  // Dos clics en «Guardar» son una sola carga.
  await s.app.procesarCarga(libro([['8500010'], ['8500011']])); const g0 = s.llamadas.length; await Promise.all([s.app.guardarCarga(), s.app.guardarCarga()]);
  assert.equal(s.llamadas.slice(g0).filter((x) => /^POST .*\/cargas$/.test(x)).length, 1);
  assert.match(msg(), /Entraron 2 casos nuevos/); assert.deepEqual([cuantos(BASES.sta), STA.cargas(db).length], [n0 + 2, cargas0 + 1]);
  // Otra persona carga mientras se mira el resumen: no se guarda y se dice.
  await s.app.procesarCarga(libro([['8500020']])); await subirCarga(BASES.sta.url, H(sup2), BASES.sta.cuerpo(['0008500020']));
  await s.app.guardarCarga(); assert.match(msg(), /La base cambió mientras revisabas: no se guardó nada\. Estas son las cifras de ahora/); assert.equal(cuantos(BASES.sta), n0 + 3);
  assert.ok(msg().includes('<small>Casos nuevos</small><b>0</b>') && msg().includes('<small>Ya existen</small><b>1</b>'), 'se revisa otra vez, sin volver a subir el archivo'); s.app.cancelarCarga();
  // Un archivo sin nada que guardar no ofrece el botón.
  await s.app.procesarCarga(libro([['8500001'], ['']])); assert.match(msg(), /No hay nada para guardar/); assert.ok(!msg().includes('guardarCarga('));
  // Dos archivos seguidos: manda el último que se eligió, aunque el primero tarde más en leerse o en revisarse.
  let turno = 0; const espera = [120, 0]; s.pagina.asegurarXLSX = () => new Promise((listo) => setTimeout(listo, espera[turno++] || 0));
  await Promise.all([s.app.procesarCarga(libro([['8500030']], 'primero.xlsx')), s.app.procesarCarga(libro([['8500031'], ['8500032']], 'segundo.xlsx'))]);
  assert.match(msg(), /segundo\.xlsx/); await s.app.guardarCarga(); assert.equal(cuantos(BASES.sta), n0 + 5);
  const crudo = s.pagina.XLSX.read; let lee = 0; s.pagina.XLSX.read = (...a) => { if (lee++ === 1) throw new Error('dañado'); return crudo(...a); };
  espera.push(200, 0); await Promise.all([s.app.procesarCarga(libro([['8500033']], 'malo.xlsx')), s.app.procesarCarga(libro([['8500034']], 'bueno.xlsx'))]); assert.match(msg(), /bueno\.xlsx/); s.app.cancelarCarga();
});

test('pantallas de Inasistencia y Ordenamiento 3P: el mismo resumen antes de guardar', async () => {
  for (const [mod, cab, nuevo] of [['ina', ['PACIDE', 'FECHA_CITA', 'CODIGO_EXAMEN'], (n) => ['91000070', '2026-12-05', n]], ['ord', null, null]]) {
    const P = pantallaIna.montar(sup, mod); await P.inst.iniciar(); const b = BASES[mod], n0 = cuantos(b), msg = () => P.$('cargaMsg').innerHTML;
    if (!cab) { assert.equal(typeof P.app.guardarCarga, 'function'); continue; } // la misma app: el módulo solo cambia los textos
    await P.app.procesarCarga({ name: 'citas.xlsx', datos: pantallaIna.libro([cab, nuevo('0100'), nuevo('100'), nuevo('200'), ['', '2026-12-05', '1']]) });
    for (const [t, n] of [['Registros nuevos', 2], ['Ya existen', 0], ['Se rechazan', 2]]) assert.ok(msg().includes(`<small>${t}</small><b>${n}</b>`), mod + ' ' + t);
    assert.equal(cuantos(b), n0); P.app.cancelarCarga(); await P.app.guardarCarga(); assert.equal(cuantos(b), n0);
    await P.app.procesarCarga({ name: 'citas.xlsx', datos: pantallaIna.libro([cab, nuevo('100'), nuevo('200')]) }); await P.app.guardarCarga();
    assert.match(msg(), /Se cargaron <b>2<\/b> registros nuevos/); assert.equal(cuantos(b), n0 + 2);
    await P.app.procesarCarga({ name: 'citas.xlsx', datos: pantallaIna.libro([cab, nuevo('0100')]) }); assert.match(msg(), /De ellos, <b>1<\/b> solo se diferencia en los ceros de adelante/);
  }
});
