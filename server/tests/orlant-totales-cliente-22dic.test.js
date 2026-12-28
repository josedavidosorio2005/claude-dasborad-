// orlant-totales-cliente-22dic.test.js — lo que el CLIENTE de ORLANT ve de Inasistencia, Ordenamiento 3P y Gestión correo (pedido
// de Edwin, 22/12/2026): los totales, resueltos y validados en el servidor (server/routes/orlant-totales.js). «Ver gestiones», que el
// cliente abre desde el 23/12, va en ver-gestiones-cliente-23dic.
//  - lo ven el cliente y Gerencia con ORLANT y quienes gestionan; la asesora y las demás campañas, 403;
//  - las cifras son las de «Gráficas» del supervisor, con los mismos filtros;
//  - de un registro no sale nada personal: ni documento, nombre, contacto, observación, examen, diagnóstico, médico ni asesora.
// Datos INVENTADOS. Cada campo que no debe salir lleva una marca propia (PRIV…): si aparece en una respuesta, la prueba cae.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const INA = require('../orlant-inaord');
const CORREO = require('../orlant-correo');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const T = '/api/orlant/totales', G = '/api/orlant/gestion';
let admin, sup, supOtro, cli, cliOtro, ger, gerSin, tA, tB, idA, idB;

function crear(user, nombre, rol, perms, campana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
}
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const ver = async (u, t = cli) => ok(await request(app).get(T + u).set(H(t)), u);
const post = async (t, u, cuerpo) => ok(await (/\/cargas$/.test(u) ? subirCarga(G + u, H(t), cuerpo) : request(app).post(G + u).set(H(t)).send(cuerpo || {})), u);
const q = (o) => '?' + new URLSearchParams(o).toString();
const suma = (l, k) => l.reduce((t, x) => t + x[k], 0);

const COLS = ['PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'APELLIDO1', 'APELLIDO2', 'CELULAR', 'CORREO', 'DIRECCION', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'MEDNOM', 'DX_NOM', 'NOMBRE_ENTIDAD', 'ESPNOM', 'CODIGO_SEDE'];
const fila = (doc, dia, ent, esp, sede) => ['CC', String(doc), 'PRIVNOMBRE', 'PRIVAPELLIDO', 'PRIVSEGUNDO', '3990001122', 'privcorreo@example.com', 'PRIVDIRECCION', dia + ' 08:00:00', 'C' + doc, 'PRIVEXAMEN', 'PRIVMEDICO', 'PRIVDX', ent, esp, sede];
const BASE = [
  fila(99000001, '2026-12-01', 'EPS UNO', 'AUDIOLOGÍA', '1'), fila(99000002, '2026-12-02', 'EPS UNO', 'AUDIOLOGÍA', '1'), fila(99000003, '2026-12-03', 'EPS DOS', 'AUDIOLOGÍA', '2'),
  fila(99000004, '2026-12-04', 'EPS DOS', 'NUTRICIÓN', '2'), fila(99000005, '2026-12-05', 'EPS UNO', 'NUTRICIÓN', '2'), fila(99000006, '2026-12-06', '', '  ', ''),
  fila(99000007, '2026-12-07', 'EPS UNO', 'NUTRICIÓN', '1'), fila(99000008, '2026-12-08', 'EPS UNO', 'AUDIOLOGÍA', '1'),
];
const casoDe = (doc, mod = 'ina') => db.prepare('SELECT id FROM inaord_casos WHERE modulo = ? AND documento = ?').get(mod, String(doc)).id;
// Codificar con una fecha de gestión elegida: el mismo camino de la asesora, con otro reloj.
const codificar = (ag, doc, tipi, citas, fecha, mod = 'ina') => INA.codificar(db, mod, ag, casoDe(doc, mod), { tipi, obs: 'PRIVOBSERVACION', citas, cuando: tipi === 'Volver a llamar' ? '2027-03-01 09:00' : undefined }, new Date(fecha));

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const orl = { campana_ORLANT: true, cliente_ORLANT: true };
  crear('tot_sup', 'PRIVLIDER', 'SUPERVISOR', orl);
  crear('tot_sup_otra', 'Líder Inventada Otra', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('tot_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('tot_cli_otro', 'Cliente Inventado Otro', 'CLIENTES_DASH', { ClientesDash: true, cliente_MOBILIZE: true });
  crear('tot_ger', 'Gerencia Inventada', 'GERENCIA', orl);
  crear('tot_ger_sin', 'Gerencia Inventada Sin', 'GERENCIA', {});
  idA = crear('tot_a', 'PRIVASESORA A', 'ASESOR', {}, 'ORLANT');
  idB = crear('tot_b', 'PRIVASESORA B', 'ASESOR', {}, 'ORLANT');
  [sup, supOtro, cli, cliOtro, ger, gerSin, tA, tB] = await Promise.all(['tot_sup', 'tot_sup_otra', 'tot_cli', 'tot_cli_otro', 'tot_ger', 'tot_ger_sin', 'tot_a', 'tot_b'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('accesos: el cliente y Gerencia con ORLANT, y quienes gestionan; nadie más. Y el cliente sigue sin entrar a la gestión', async () => {
  for (const u of ['/hay', '/ina', '/ord', '/correo']) {
    assert.equal((await request(app).get(T + u)).status, 401, 'sin sesión ' + u);
    for (const [quien, t] of [['cliente', cli], ['gerencia', ger], ['supervisora', sup], ['administrador', admin]]) assert.equal((await request(app).get(T + u).set(H(t))).status, 200, quien + ' ' + u);
    for (const [quien, t] of [['asesora', tA], ['supervisor de otra campaña', supOtro], ['cliente de otra campaña', cliOtro], ['gerencia sin ORLANT', gerSin]]) {
      const r = await request(app).get(T + u).set(H(t));
      assert.deepEqual([r.status, Object.keys(r.body)], [403, ['error']], quien + ' ' + u);
    }
  }
  assert.equal((await request(app).get(T + '/hay').set(H(cli))).headers['cache-control'], 'no-store');
  for (const u of ['/api/orlant/gestion/acceso', '/api/orlant/gestion/ina/estado', '/api/orlant/gestion/ord/estado', '/api/orlant/correo/acceso', '/api/orlant/correo/estado?meses=todos']) {
    for (const t of [cli, ger]) assert.equal((await request(app).get(u).set(H(t))).status, 403, u);
  }
});

test('sin datos: no hay nada que mostrar y los totales están en cero', async () => {
  assert.deepEqual(await ver('/hay'), { ina: false, ord: false, correo: false, verGestiones: true });
  const v = await ver('/ina');
  assert.deepEqual([v.modulo, v.nombre, v.resumen, v.dias, v.codificacion, v.meses, v.entidades], ['ina', 'Inasistencia', { registros: 0, gestiones: 0, agendas: 0, pendientes: 0, sinAsignar: 0 }, [], [], [], []]);
  assert.match(v.hoy, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await ver('/ord')).nombre, 'Ordenamiento 3P');
  assert.equal((await ver('/correo')).correos, 0);
});

test('las cifras son las de «Gráficas» del supervisor, con y sin filtros', async () => {
  await post(sup, '/ina/cargas', { archivo: 'PRIVARCHIVO.xlsx', columnas: COLS, filas: BASE });
  for (const id of [idA, idB]) await post(sup, '/ina/asesores', { id });
  await post(sup, '/ina/asignar', { agenteId: idA, cantidad: 4 });
  await post(sup, '/ina/asignar', { agenteId: idB, cantidad: 3 });
  // Medianoche de Colombia = 05:00 UTC: la última gestión es del 30/11 a las 23:30 en Colombia.
  codificar(idA, 99000001, 'Reagendado', 2, '2026-12-10T15:00:00Z');
  codificar(idA, 99000002, 'No contesta', undefined, '2026-12-10T16:00:00Z');
  codificar(idA, 99000003, 'Reagendado', 1, '2026-12-11T15:00:00Z');
  codificar(idB, 99000005, 'Volver a llamar', undefined, '2026-12-12T15:00:00Z');
  codificar(idB, 99000006, 'No contesta', undefined, '2026-12-01T04:30:00Z');

  assert.deepEqual(await ver('/hay'), { ina: true, ord: false, correo: false, verGestiones: true });
  const casos = ok(await request(app).get(G + '/ina/estado').set(H(sup))).casos;
  const vacio = (x) => String(x || '').trim() || '(vacío)';
  // La misma cuenta de pintarGraficas (orlant-inaord-app.js), sobre los registros que recibe el supervisor.
  const esperado = (f) => {
    const base = casos.filter((c) => (!f.entidad || vacio(c.NOMBRE_ENTIDAD) === f.entidad) && (!f.especialidad || vacio(c.ESPNOM) === f.especialidad));
    const gs = base.filter((c) => c._estado === 'gestionado' && (!f.desde || c._fg.slice(0, 10) >= f.desde) && (!f.hasta || c._fg.slice(0, 10) <= f.hasta));
    const por = (l, k, v) => { const m = {}; for (const c of l) { const x = k(c); m[x] = (m[x] || 0) + v(c); } return m; };
    return {
      resumen: { registros: base.length, gestiones: gs.length, agendas: gs.reduce((t, c) => t + (c._citas || 0), 0), pendientes: base.filter((c) => c._agente && c._estado === 'pendiente').length, sinAsignar: base.filter((c) => !c._agente).length },
      dias: por(gs, (c) => c._fg.slice(0, 10), () => 1), tipis: por(gs, (c) => c._tipi, () => 1), agendasEsp: por(gs, (c) => vacio(c.ESPNOM), (c) => c._citas || 0), gestEnt: por(gs, (c) => vacio(c.NOMBRE_ENTIDAD), () => 1),
      sede: por(base, (c) => vacio(c.CODIGO_SEDE), () => 1),
    };
  };
  const mapa = (l, k, v) => Object.fromEntries(l.map((x) => [x[k], typeof v === 'function' ? v(x) : x[v]]));
  for (const f of [{}, { entidad: 'EPS UNO' }, { especialidad: 'AUDIOLOGÍA' }, { entidad: '(vacío)' }, { desde: '2026-12-01', hasta: '2026-12-31' }, { entidad: 'EPS UNO', especialidad: 'NUTRICIÓN', desde: '2026-12-11' }, { hasta: '2026-11-30' }, { entidad: 'NO EXISTE' }]) {
    const v = await ver('/ina' + q(f)), e = esperado(f), txt = JSON.stringify(f);
    assert.deepEqual(v.resumen, e.resumen, txt);
    assert.deepEqual(mapa(v.dias, 'dia', 'gestiones'), e.dias, txt);
    assert.deepEqual(mapa(v.codificacion, 'nombre', 'gestiones'), e.tipis, txt);
    assert.deepEqual(mapa(v.porEspecialidad, 'nombre', 'agendas'), e.agendasEsp, txt);
    assert.deepEqual(mapa(v.porEntidad, 'nombre', 'gestiones'), e.gestEnt, txt);
    assert.deepEqual(mapa(v.base.sede, 'nombre', (x) => x.partes.reduce((t, n) => t + n, 0)), e.sede, txt);
    // Cada desglose suma el total de arriba.
    for (const l of [v.dias, v.codificacion, v.porEspecialidad, v.porEntidad]) assert.deepEqual([suma(l, 'gestiones'), suma(l, 'agendas')], [v.resumen.gestiones, v.resumen.agendas], txt);
    for (const c of v.codificacion) assert.equal(suma(c.especialidades, 'gestiones'), c.gestiones, txt);
    for (const l of Object.values(v.base)) assert.deepEqual([0, 1, 2].map((i) => l.reduce((t, x) => t + x.partes[i], 0)).reduce((a, b) => a + b, 0), v.resumen.registros, txt);
    // Los filtros se arman con toda la base, no con lo filtrado.
    assert.deepEqual([v.entidades, v.especialidades, v.meses], [['(vacío)', 'EPS DOS', 'EPS UNO'], ['(vacío)', 'AUDIOLOGÍA', 'NUTRICIÓN'], [{ mes: '2026-12', gestiones: 4 }, { mes: '2026-11', gestiones: 1 }]], txt);
  }
  const v = await ver('/ina');
  assert.deepEqual(v.resumen, { registros: 8, gestiones: 5, agendas: 3, pendientes: 2, sinAsignar: 1 });
  assert.deepEqual(v.codificacion.map((c) => [c.nombre, c.gestiones, c.agendas]), [['No contesta', 2, 0], ['Reagendado', 2, 3], ['Volver a llamar', 1, 0]], 'de mayor a menor y, si empatan, por nombre');
  assert.deepEqual(v.dias.map((x) => x.dia), ['2026-11-30', '2026-12-10', '2026-12-11', '2026-12-12'], 'el día es el de Colombia');
});

// Regla de Edwin (22/12/2026): regresar un registro no quita su gestión, que sigue contando en su mes (antes dejaba de contar).
test('al regresar un registro a disponibles, el cliente lo sigue contando en su mes, como el supervisor, y sale sin asignar', async () => {
  const antes = (await ver('/ina')).resumen;
  await post(sup, '/ina/regresar', { ids: [casoDe(99000002)] });
  const despues = (await ver('/ina')).resumen;
  assert.deepEqual(despues, { registros: 8, gestiones: 5, agendas: 3, pendientes: 2, sinAsignar: 2 });
  assert.deepEqual(despues, { ...antes, sinAsignar: antes.sinAsignar + 1 });
});

test('Ordenamiento 3P y Gestión correo van aparte, cada uno con lo suyo', async () => {
  await post(sup, '/ord/cargas', { archivo: 'PRIVARCHIVO.xlsx', columnas: COLS, filas: BASE.slice(0, 3) });
  await post(sup, '/ord/asesores', { id: idA });
  await post(sup, '/ord/asignar', { agenteId: idA, cantidad: 1 });
  codificar(idA, 99000001, 'Agendado', 4, '2026-12-15T15:00:00Z', 'ord');
  assert.deepEqual((await ver('/ord')).resumen, { registros: 3, gestiones: 1, agendas: 4, pendientes: 0, sinAsignar: 2 });
  assert.equal((await ver('/ina')).resumen.registros, 8);

  CORREO.activar(db, { id: idA, activo: true, por: 'prueba' });
  const cfg = CORREO.config(db), valores = Object.fromEntries(cfg.campos.filter((c) => c.opciones.length).map((c) => [c.id, c.opciones[0]]));
  const uno = (cantidad, fecha) => CORREO.registrar(db, { id: idA, nombre: 'PRIVASESORA A', etiqueta: 'prueba' }, { cantidad, valores, obs: 'PRIVOBSERVACION' }, new Date(fecha));
  uno(3, '2026-12-10T15:00:00Z'); uno(2, '2026-12-10T16:00:00Z'); uno(4, '2026-11-20T15:00:00Z');
  assert.deepEqual(await ver('/hay'), { ina: true, ord: true, correo: true, verGestiones: true });
  const c = await ver('/correo'), dic = await ver('/correo?meses=2026-12');
  assert.deepEqual([c.correos, c.registros, c.asesores, c.mejorDia], [9, 3, 1, { dia: '2026-12-10', correos: 5 }]);
  assert.deepEqual([dic.correos, dic.registros, dic.meses.map((m) => m.mes)], [5, 2, ['2026-12', '2026-11']]);
});

test('nada personal: ni en las respuestas del cliente ni en la forma de lo que llega', async () => {
  const claves = new Set();
  const anotar = (x) => { if (Array.isArray(x)) x.forEach(anotar); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { claves.add(k); anotar(v); } };
  for (const u of ['/hay', '/ina', '/ord', '/correo', '/ina' + q({ entidad: 'EPS UNO' }), '/ord' + q({ especialidad: 'AUDIOLOGÍA' }), '/correo?meses=2026-12']) {
    const r = await request(app).get(T + u).set(H(cli)), txt = JSON.stringify(r.body);
    assert.equal(r.status, 200);
    assert.doesNotMatch(txt, /PRIV|990000|3990001122|@|"C99/i, u);
    anotar(r.body);
  }
  assert.deepEqual([...claves].sort(), ['agendas', 'asesores', 'base', 'clave', 'codificacion', 'correo', 'correos', 'dia', 'dias', 'entidad', 'entidades', 'especialidad', 'especialidades', 'festivos', 'gestiones', 'hoy', 'ina', 'mejorDia', 'mes', 'meses',
    'modulo', 'nombre', 'ord', 'partes', 'pendientes', 'porDia', 'porEntidad', 'porEspecialidad', 'porMes', 'porSemana', 'promedioDia', 'promedioMes', 'promedioSemana', 'registros', 'resumen', 'sede', 'sinAsignar', 'verGestiones'], 'una clave nueva se revisa antes de llegar al cliente');
  // La consulta de los totales solo nombra esos tres campos del registro.
  const fuente = INA.totales.toString() + require('fs').readFileSync(require.resolve('../orlant-inaord'), 'utf8').match(/function _filas[\s\S]*?\n}\n/)[0];
  assert.deepEqual([...fuente.matchAll(/campo\('([A-Z_]+)'\)/g)].map((m) => m[1]).sort(), ['CODIGO_SEDE', 'ESPNOM', 'NOMBRE_ENTIDAD']);
  assert.doesNotMatch(fuente, /JSON\.parse|SELECT \*|documento|\bobs\b/);
});

test('los totales se responden de memoria, pero siguen a la base después de cada cambio', () => {
  // La misma cuenta, hecha entera por la base de datos en una sola consulta. Las gestiones y las agendas salen del historial: de cada
  // registro, la última de cada mes.
  const deSuMes = (que) => `COALESCE((SELECT ${que} FROM inaord_gestiones g WHERE g.casoId = c.id AND NOT EXISTS (SELECT 1 FROM inaord_gestiones d WHERE d.casoId = g.casoId
    AND substr(d.fg, 1, 7) = substr(g.fg, 1, 7) AND (d.fg > g.fg OR (d.fg = g.fg AND d.id > g.id)))), 0)`;
  const V = (c) => "COALESCE(NULLIF(TRIM(json_extract(datos, '$." + c + "')), ''), '(vacío)')";
  const directo = (mod) => db.prepare("SELECT " + V('NOMBRE_ENTIDAD') + " || '/' || " + V('ESPNOM') + " || '/' || " + V('CODIGO_SEDE') + " k, SUM(estado = 'gestionado') g, SUM(estado <> 'gestionado' AND agenteId IS NOT NULL) p, SUM(estado <> 'gestionado' AND agenteId IS NULL) s, SUM(" + deSuMes('SUM(g.citas)') + ") a, SUM(" + deSuMes('COUNT(*)') + ") n FROM inaord_casos c WHERE modulo = ? GROUP BY 1 ORDER BY 1").all(mod);
  // Con los totales: cada combinación de entidad y especialidad, y sus sedes.
  const deMemoria = (mod) => {
    const T0 = INA.totales(db, mod, {}), out = [];
    for (const entidad of T0.entidades) for (const especialidad of T0.especialidades) {
      const t = INA.totales(db, mod, { entidad, especialidad });
      for (const s of t.base.sede) out.push({ k: entidad + '/' + especialidad + '/' + s.nombre, g: s.partes[0], p: s.partes[1], s: s.partes[2] });
      if (t.base.sede.length) Object.assign(out[out.length - 1], { a: t.resumen.agendas, n: t.resumen.gestiones }); // no van por sede: se comparan por combinación
    }
    return out;
  };
  const iguales = (que) => ['ina', 'ord'].forEach((mod) => {
    const d = directo(mod), m = deMemoria(mod), orden = (l) => l.map((x) => [x.k, x.g, x.p, x.s].join(' ')).sort();
    assert.deepEqual(orden(m), orden(d), que + ', ' + mod);
    for (const [k, nombre] of [['a', 'agendas'], ['n', 'gestiones']]) assert.equal(m.reduce((t, x) => t + (x[k] || 0), 0), d.reduce((t, x) => t + x[k], 0), que + ', ' + nombre + ' de ' + mod);
  });
  const id = (doc) => casoDe(doc, 'ord'), pendientes = () => INA.totales(db, 'ord', {}).resumen;
  iguales('al empezar');
  const c = INA.cargar(db, 'ord', { archivo: 'PRIVARCHIVO.xlsx', columnas: COLS, filas: [fila(99000011, '2026-12-01', 'EPS NUEVA', 'AUDIOLOGÍA', '9'), fila(99000012, '2026-12-02', 'EPS NUEVA', 'NUTRICIÓN', '9'), fila(99000013, '2026-12-03', 'EPS UNO', 'NUTRICIÓN', '1')], por: 'prueba' });
  iguales('una carga nueva');
  assert.ok(INA.totales(db, 'ord', {}).entidades.includes('EPS NUEVA'));
  INA.habilitarAsesora(db, 'ord', idB, 'prueba'); INA.asignar(db, 'ord', { agenteId: idB, cantidad: 9 }); iguales('asignar');
  INA.pasar(db, 'ord', { agenteId: idB, destinoId: idA, ids: [id(99000011), id(99000012)] }); iguales('pasar');
  INA.devolver(db, 'ord', { agenteId: idB, ids: [id(99000013)] }); iguales('devolver');
  codificar(idA, 99000011, 'Agendado', 3, '2026-12-16T15:00:00Z', 'ord'); iguales('codificar');
  const antes = pendientes();
  INA.regresar(db, 'ord', { ids: [id(99000011)], por: 'prueba' }); iguales('regresar');
  assert.deepEqual(pendientes(), { ...antes, sinAsignar: antes.sinAsignar + 1 }, 'su gestión sigue contando en el mes'); // regla de Edwin (22/12/2026)
  INA.asignar(db, 'ord', { agenteId: idA, cantidad: 9 }); codificar(idA, 99000011, 'No contesta', 0, '2026-12-17T15:00:00Z', 'ord'); iguales('gestionarlo otra vez');
  assert.deepEqual([pendientes().gestiones, pendientes().agendas], [antes.gestiones, antes.agendas - 3], 'en el mismo mes, la nueva reemplaza a la otra');
  INA.quitarAsesora(db, 'ord', idB, 'prueba'); iguales('quitar a una asesora');
  INA.borrarCarga(db, 'ord', c.cargaId, false, 'prueba'); iguales('eliminar la carga');
  assert.ok(!INA.totales(db, 'ord', {}).entidades.includes('EPS NUEVA'), 'lo eliminado deja de salir en los filtros');
  // Y un cambio que no pase por estas funciones también cuenta: lo numera la propia tabla.
  db.prepare("UPDATE inaord_casos SET agenteId = NULL, asignado = '' WHERE modulo = 'ord' AND estado = 'pendiente'").run(); iguales('un cambio directo');
  // Entidad, especialidad y sede se leen una sola vez porque «datos» no cambia después de la carga.
  assert.doesNotMatch(require('fs').readFileSync(require.resolve('../orlant-inaord'), 'utf8'), /UPDATE inaord_casos SET[^"']*\bdatos\b/);
  // Lo que sale es una copia: tocarlo no daña lo guardado.
  const t = INA.totales(db, 'ina', {}), foto = JSON.stringify(t); t.dias.length = 0; t.base.sede[0].partes[0] = 999; t.codificacion[0].especialidades.length = 0;
  assert.equal(JSON.stringify(INA.totales(db, 'ina', {})), foto);
});

test('lo que no es válido se rechaza: fechas, meses y módulos', async () => {
  for (const [u, status] of [['/ina?desde=ayer', 400], ['/ina?hasta=2026-1-1', 400], ['/ina?desde=2026-12-01&desde=2026-12-02', 400], ['/correo?meses=diciembre', 400], ['/otro', 404], ['/__proto__', 404], ['/constructor', 404]]) {
    const r = await request(app).get(T + u).set(H(cli));
    assert.deepEqual([r.status, Object.keys(r.body)], [status, ['error']], u);
  }
  for (const m of ['post', 'put', 'delete']) assert.ok([404, 405].includes((await request(app)[m](T + '/ina').set(H(admin)).send({})).status), m + ': solo lectura');
});
