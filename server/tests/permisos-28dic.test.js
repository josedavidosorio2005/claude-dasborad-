// permisos-28dic.test.js — Ocho ajustes de permisos (OK del usuario, 28/12/2026): una prueba por ajuste, y una última con lo que cada
// rol usa hoy, que sigue igual. Personas, números y campañas de prueba INVENTADOS.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD, cleanup, conVersion } = require('./helpers');
const { taparNumeroEnId } = require('../datos-paciente');
const { esCampanaInterna } = require('../clientes-registro');
const privacidad = require('../privacidad-cliente');

const PW = 'Clave#Prueba28', q = encodeURIComponent, AUR = 'CLINICA AURORA', MES = '2026-12', P = {};
const pide = (m, u, k, body) => {
  const c = (m === 'put' || m === 'delete') && /^\/users\/(\d+)(\/perms|\/active)?$/.exec(u); if (c) body = conVersion(Number(c[1]), body); // 2/1/2027: cambiar una cuenta pide la versión que se vio
  const r = request(app)[m]('/api' + u).set({ Authorization: 'Bearer ' + P[k].token }); return body === undefined ? r : r.send(body);
};
const get = (u, k) => pide('get', u, k);
const casillas = (pre, ...campanas) => Object.fromEntries(campanas.map((c) => [pre + c, true]));
const fila = (tabla, id) => db.prepare(`SELECT * FROM ${tabla} WHERE id = ?`).get(id);
async function cuenta(user, rol, perms, mas) {
  const r = await pide('post', '/users', 'admin', { nombre: 'Persona ' + user, user, password: PW, rol, perms, ...mas });
  assert.equal(r.status, 201, user + ': ' + JSON.stringify(r.body));
  db.prepare('UPDATE users SET perms = ?, debe_cambiar_password = 0 WHERE id = ?').run(JSON.stringify(perms), r.body.id); // tal cual
  P[user] = { id: r.body.id, rol, token: await tokenFor(user, PW) };
}
// Lo que se escribe en un monitoreo, un error y un comentario, y cómo lo leen GERENCIA y AUX_ADMIN.
const TEXTO = 'Paciente Inventada, CC 1.023.456.789, cel 300 123 4567, ana@correo.com (cita el 05/12/2026, llamada 123456789)';
const TAPADO = 'Paciente Inventada, CC •••, cel •••, ••• (cita el 05/12/2026, llamada 123456789)';
const ID = '123456789', EXTRAS = { motivo: TEXTO, causa: 'Sin números', idContacto: '93001234567', cedula: '1023456789', placa: 'ABC123', idAgente: '77' };

before(async () => {
  P.admin = { token: await tokenFor('admin', MASTER_PASSWORD), rol: 'ADMIN' };
  const dos = ['ORLANT', AUR];
  await cuenta('otroadmin', 'ADMIN', { isAdmin: true });
  await cuenta('auxiliar', 'AUX_ADMIN', { ClientesDash: true, crearUsuarios: true, editarUsuarios: true, cambiarPassword: true, role_ASESOR: true, role_CALIDAD: true });
  for (const [k, rol, mas] of [['auxcliente', 'AUX_ADMIN', {}], ['gerencia', 'GERENCIA', { Gerencia: true }]]) await cuenta(k, rol, { ...mas, Calidad: true, ClientesDash: true, campana_MOBILIZE: true, ...casillas('cliente_', ...dos, 'MOBILIZE') });
  await cuenta('supervisor', 'SUPERVISOR', { Calidad: true, ClientesDash: true, ...casillas('campana_', ...dos, 'MOBILIZE'), ...casillas('cliente_', ...dos, 'MOBILIZE') });
  await cuenta('suporlant', 'SUPERVISOR', { Calidad: true, ClientesDash: true, campana_ORLANT: true, cliente_ORLANT: true });
  await cuenta('calidad', 'CALIDAD', { Calidad: true, ...casillas('campana_', ...dos) });
  await cuenta('reportes', 'REPORTES', { Calidad: true, cargarDatos: true, campana_ORLANT: true, cliente_ORLANT: true });
  await cuenta('sistemas', 'SISTEMAS', { ClientesDash: true, ...casillas('cliente_', ...dos) });
  await cuenta('cliaurora', 'CLIENTES_DASH', { ClientesDash: true, ['cliente_' + AUR]: true });
  await cuenta('cliorlant', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  await cuenta('asesora', 'ASESOR', {}, { asesorCampana: 'ORLANT' });

  const mon = db.prepare(`INSERT INTO monitoreos (campana, asesor, asesorUserId, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, evaluadorUserId, answers, puntaje, clasificacion, fallos, observaciones, extras, encuestaConnId, createdAt)
    VALUES (?,'ASESORA INVENTADA',?,'2026-12-01',?,'LLAMADA',?,'3000000000','COD','Evaluadora Inventada',?,'{"1":"NO"}',60,'CRITICO',1,?,?,?,'x')`);
  for (const c of [...dos, 'MOBILIZE']) P['mon' + c] = Number(mon.run(c, c === 'ORLANT' ? P.asesora.id : null, MES, ID, P.calidad.id, TEXTO, JSON.stringify(EXTRAS), c === 'MOBILIZE' ? 'CONN-28' : null).lastInsertRowid);
  db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, connId, hora, telefono, archivoNombre, cargadoPorNombre, createdAt) VALUES ('MOBILIZE','2026-12-01','ASESORA INVENTADA','SK',1,1,2,1,?,'CONN-28','','','x','x','x')").run(TEXTO);
  P.err = Number(db.prepare("INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn) VALUES (?,?,'ASESORA UNO',2,?,'Supervisora Inventada','2026-12-02 10:00:00')").run(AUR, MES, TEXTO).lastInsertRowid);
  db.prepare("INSERT INTO errores_plan_accion (campana, mes, texto, actualizadoPorNombre, actualizadoEn) VALUES (?,?,?,'Supervisora Inventada','2026-12-04 10:00:00')").run(AUR, MES, TEXTO);
  const age = db.prepare(`INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (?,?,'SEDE','EX','ESP','PROF','2026-12-01',?,'ENT','','-','01/12/2026 08:00:00')`);
  for (const c of dos) for (const [a, l, n] of [['BEATRIZ INVENTADA', '3P', 3], ['ANA INVENTADA', 'GENERAL', 2], ['SIN ASESOR', '3P', 1]]) for (let i = 0; i < n; i++) age.run(c, a, l);
  const efe = db.prepare("INSERT INTO efectividad_agendamiento (campana, mes, asesor, gestiones, agendas, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,'','-','x')");
  for (const c of dos) { efe.run(c, MES, 'BEATRIZ INVENTADA', 10, 5); efe.run(c, MES, 'ANA INVENTADA', 10, 2); }
});
after(cleanup);

// ── 1 ──
test('nivel de servicio mensual: un registro se guarda solo en una campaña que la cuenta puede cargar', async () => {
  const id = Number(db.prepare("INSERT INTO calidad_nivel_servicio (campana, mes, contestadas20s, llamadasTotales, createdAt, updatedAt) VALUES ('ORLANT','2026-01',8,10,'x','x')").run().lastInsertRowid);
  const u = '/calidad/nivel-servicio/' + id, antes = fila('calidad_nivel_servicio', id);
  assert.equal((await pide('put', u, 'suporlant', { campana: 'MOBILIZE' })).status, 403);
  assert.deepEqual(fila('calidad_nivel_servicio', id), antes, 'no cambió nada');
  for (const cambio of [{ contestadas20s: 9 }, { mes: '2026-02' }, { campana: 'ORLANT', llamadasTotales: 12 }]) assert.equal((await pide('put', u, 'suporlant', cambio)).status, 200, JSON.stringify(cambio));
  assert.equal((await pide('put', u, 'supervisor', { campana: 'MOBILIZE' })).status, 200, 'quien tiene las dos sí la cambia');
  assert.equal((await pide('put', u, 'admin', { campana: 'ORLANT' })).status, 200);
});

// ── 2 ──
test('mapa de skills: una skill con tráfico guardado la asigna quien tiene las campañas de ese tráfico', async () => {
  const dia = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?,'2026-01-05',?,10,9,'x')");
  const de = (s) => db.prepare('SELECT campana FROM calidad_nivel_servicio_diario WHERE skillName = ? ORDER BY id').pluck().all(s), pon = (s, k, body) => pide('put', '/calidad/trafico/skills/' + q(s), k, body);
  dia.run('MOBILIZE', 'P28 OTRA'); dia.run('ORLANT', 'P28 MIA'); dia.run('(SIN ASIGNAR)', 'P28 LIBRE');
  for (const campana of ['ORLANT', null]) { const r = await pon('P28 OTRA', 'reportes', { campana }); assert.equal(r.status, 403); assert.match(r.body.error, /MOBILIZE/); }
  assert.deepEqual(de('P28 OTRA'), ['MOBILIZE']); assert.equal(db.prepare("SELECT COUNT(*) FROM trafico_skill_mapeo WHERE skillName = 'P28 OTRA'").pluck().get(), 0);
  // Lo de siempre: la suya, una sin asignar, una nueva, y cambiar la que ya está asignada a su campaña.
  for (const s of ['P28 MIA', 'P28 LIBRE']) { assert.equal((await pon(s, 'reportes', { campana: 'ORLANT' })).status, 200, s); assert.deepEqual(de(s), ['ORLANT']); }
  assert.equal((await pon('P28 NUEVA', 'reportes', { campana: 'ORLANT', nuevo: true })).status, 200);
  assert.equal((await pon('P28 MIA', 'reportes', { campana: null, campanaActual: 'ORLANT' })).status, 200);
  const a = await pon('P28 OTRA', 'admin', { campana: 'ORLANT' }); // el administrador, como siempre
  assert.equal(a.status, 200); assert.equal(a.body.movidas, 1); assert.deepEqual(de('P28 OTRA'), ['ORLANT']);
});

// ── 3 ──
const textosDe = async (k) => {
  const m = (c, l) => l.find((x) => x.id === P['mon' + c]), out = {}, ok = (r) => { assert.equal(r.status, 200, k + ' ' + JSON.stringify(r.body).slice(0, 90)); return r.body; };
  out.mon = m('ORLANT', ok(await get('/monitoreos?campana=ORLANT', k))); out.nuevo = m('ORLANT', ok(await get('/orlant/nuevo/calidad', k)).monitoreos);
  const e = ok(await get('/calidad/errores?campana=' + q(AUR), k)); out.error = e.porAsesor[MES][0].registros[0]; out.plan = e.planes[MES];
  if (k !== 'calidad') { out.enc = ok(await get('/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=resueltas', k)).filas[0].monitoreo; out.com = ok(await get('/calidad/encuestas/comentarios?campana=MOBILIZE', k))[0]; }
  return out;
};
test('GERENCIA y AUX_ADMIN leen los textos con los números tapados; los demás roles, completos, y lo guardado no cambia', async () => {
  const guardado = () => [fila('monitoreos', P.monORLANT), fila('errores_agendamiento', P.err), db.prepare("SELECT comentario FROM encuestas WHERE connId = 'CONN-28'").get()], antes = guardado();
  for (const k of ['admin', 'otroadmin', 'supervisor', 'calidad']) {
    const t = await textosDe(k);
    for (const m of [t.mon, t.nuevo]) { assert.equal(m.observaciones, TEXTO, k); assert.equal(m.idLlamada, ID); for (const x in EXTRAS) assert.equal(m.extras[x], EXTRAS[x], k + ' ' + x); }
    assert.deepEqual([t.error.observacion, t.plan.texto], [TEXTO, TEXTO], k); if (t.enc) assert.deepEqual([t.enc.observaciones, t.com.comentario], [TEXTO, TEXTO], k);
  }
  const suyo = await textosDe('supervisor');
  for (const k of ['gerencia', 'auxcliente']) {
    const t = await textosDe(k);
    for (const [m, s] of [[t.mon, suyo.mon], [t.nuevo, suyo.nuevo]]) {
      assert.equal(m.observaciones, TAPADO, k); assert.equal(m.idLlamada, ID, 'el ID normal se ve');
      assert.deepEqual([m.extras.motivo, m.extras.causa, m.extras.idContacto, m.extras.cedula, m.extras.placa, m.extras.idAgente], [TAPADO, 'Sin números', '•••', '•••', 'ABC123', '77'], k);
      const resto = ({ observaciones, extras, telefono, ...x }) => x; assert.deepEqual(resto(m), resto(s), k + ': lo demás, igual');
    }
    assert.equal(t.enc.observaciones, TAPADO, k);
    const sinId = TAPADO.replace(ID, '•••'); assert.deepEqual([t.error.observacion, t.plan.texto, t.com.comentario], [sinId, sinId, sinId], k + ': donde no hay un ID con qué comparar, también ese número');
  }
  assert.deepEqual(guardado(), antes);
});

test('de un ID se tapa solo lo que parece celular, fijo o cédula; uno normal se ve completo', () => {
  for (const v of ['123456789', '1234.5678.9012.1767000000.123456', '12345.6789.1767000000.12345', '1767000000.12345', '1767000000123456', '4321', 'ID 123456789', 'WP 12', 'usuario1234567@correo.com', '0000012345', '', null, 42]) assert.equal(taparNumeroEnId(v), v);
  for (const v of ['3001234567', '93001234567', '573001234567', '9091573001234567', '+57 300 123 4567', '30012345678', '6012345678', '1023456789', '1.023.456.789', '52123456', '0052123456']) assert.equal(taparNumeroEnId(v), '•••', v);
  const hora = '1234.5678.9012.1767000000.123456';
  const m = privacidad.monitoreoSinNumeros({ idLlamada: hora + ' 3001234567', observaciones: `Ver ${hora}, cel 3001234567 o 987654321` });
  assert.deepEqual([m.idLlamada, m.observaciones], [hora + ' •••', `Ver ${hora}, cel ••• o •••`], 'lo que se ve del ID, también en el texto que lo menciona');
  for (const [v, sale] of [[hora + ' 3001234567', hora + ' •••'], [hora + ' - 9573001234567', hora + ' - •••'], [hora + ' 957300123456', hora + ' •••'], [hora + ' cc 52123456', hora + ' cc •••'], ['CC 1.023.456.789', 'CC •••']]) assert.equal(taparNumeroEnId(v), sale);
});

// ── 4 ──
test('editar un usuario: la contraseña pide su permiso y queda en el Historial sin decir cuál es; la campaña del asesor, una de las propias', async () => {
  await cuenta('delegada', 'AUX_ADMIN', { crearUsuarios: true, editarUsuarios: true, role_ASESOR: true, campana_ORLANT: true });
  const u = '/users/' + P.asesora.id, NUEVA = 'Otra#Clave28', hash = () => fila('users', P.asesora.id).password_hash, antes = hash(), eventos = (a) => db.prepare("SELECT * FROM historial WHERE accion = ? AND username = 'asesora' ORDER BY id").all(a);
  const r = await pide('put', u, 'delegada', { nombre: 'Otro Nombre', password: NUEVA });
  assert.equal(r.status, 403); assert.match(r.body.error, /contraseñas/); assert.equal(hash(), antes); assert.equal(fila('users', P.asesora.id).nombre, 'Persona asesora');
  assert.equal((await pide('put', u, 'delegada', { nombre: 'Otro Nombre' })).status, 200, 'sin la contraseña guarda lo demás');
  assert.equal(eventos('PASSWORD').length, 0);
  for (const [k, quien] of [['auxiliar', /auxiliar/i], ['otroadmin', /otroadmin/i], ['admin', /admin/i]]) {
    const n = eventos('PASSWORD').length, previo = hash(); assert.equal((await pide('put', u, k, { password: NUEVA })).status, 200, k); assert.notEqual(hash(), previo, k);
    const e = eventos('PASSWORD'); assert.equal(e.length, n + 1, k); const x = e[n]; assert.match(x.actor, quien); assert.ok(x.ts && x.fecha, 'cuándo'); assert.equal(x.detalle, 'Contrasena cambiada');
  }
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM historial').all()).includes(NUEVA), 'el Historial nunca la guarda');
  P.asesora.token = await tokenFor('asesora', NUEVA);
  // La campaña del asesor.
  const nueva = (user, asesorCampana) => ({ nombre: 'Persona ' + user, user, password: PW, rol: 'ASESOR', perms: {}, asesorCampana });
  assert.equal((await pide('post', '/users', 'delegada', nueva('ase_mob', 'MOBILIZE'))).status, 403); assert.equal((await pide('put', u, 'delegada', { asesorCampana: 'MOBILIZE' })).status, 403);
  assert.equal(fila('users', P.asesora.id).asesorCampana, 'ORLANT');
  assert.equal((await pide('post', '/users', 'delegada', nueva('ase_orl', 'ORLANT'))).status, 201); assert.equal((await pide('put', u, 'delegada', { nombre: 'Persona asesora', asesorCampana: 'ORLANT' })).status, 200);
  assert.equal((await pide('post', '/users', 'auxiliar', nueva('ase_aux', 'MOBILIZE'))).status, 201, 'el auxiliar sin campañas marcadas asigna cualquiera, como siempre');
  assert.equal((await pide('put', '/users/' + P.delegada.id, 'admin', { asesorCampana: 'ORLANT' })).status, 200);
  for (const k of ['admin', 'otroadmin']) for (const c of ['MOBILIZE', 'ORLANT']) assert.equal((await pide('put', u, k, { asesorCampana: c })).status, 200, k);
});

// ── 5 ──
test('la lista de usuarios: la cuenta de un cliente recibe solo su propia fila', async () => {
  for (const [k, c] of [['cliaurora', AUR], ['cliorlant', 'ORLANT']]) {
    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify({ ClientesDash: true, ['cliente_' + c]: true, ['campana_' + c]: true }), P[k].id);
    assert.deepEqual((await get('/users', k)).body.map((u) => u.user), [k]);
  }
  assert.ok((await get('/users', 'calidad')).body.some((u) => u.id === P.asesora.id), 'el equipo sigue recibiendo los asesores de sus campañas');
});

// ── 6 ──
test('Agendas y Efectividad: el cliente de una campaña que oculta los nombres recibe «Asesor 1, 2…» con las mismas cifras', async () => {
  const A = '/calidad/agendas/', E = '/calidad/efectividad-agendamiento/', ver = async (k, c, u, mas = '') => { const r = await get(`${u}?campana=${q(c)}${mas}`, k); assert.equal(r.status, 200, k + ' ' + u); return r.body; };
  const nombres = ['BEATRIZ INVENTADA', 'ANA INVENTADA', 'SIN ASESOR'], alias = { 'BEATRIZ INVENTADA': 'Asesor 2', 'ANA INVENTADA': 'Asesor 1' };
  const suyo = await ver('cliaurora', AUR, A + 'ranking'), equipo = await ver('supervisor', AUR, A + 'ranking');
  assert.deepEqual(suyo.filas, equipo.filas.map((f) => ({ ...f, asesor: alias[f.asesor] || f.asesor })), 'las mismas filas, sin el nombre'); assert.equal(suyo.filas.length, 3);
  assert.deepEqual((await ver('cliaurora', AUR, A + 'opciones')).asesores, []); assert.equal((await ver('supervisor', AUR, A + 'opciones')).asesores.length, 3);
  for (const v of ['ranking', 'especialidad', 'mensual', 'linea']) {
    assert.deepEqual(await ver('cliaurora', AUR, A + v, '&asesor=' + q(nombres[0])), await ver('cliaurora', AUR, A + v), v + ': no filtra por una persona');
    assert.notDeepEqual(await ver('supervisor', AUR, A + v, '&asesor=' + q(nombres[0])), await ver('supervisor', AUR, A + v), v + ': el equipo sí');
  }
  const ef = await ver('cliaurora', AUR, E + 'ranking', '&mes=' + MES), efE = await ver('supervisor', AUR, E + 'ranking', '&mes=' + MES);
  assert.deepEqual(ef.filas, efE.filas.map((f) => ({ ...f, asesor: alias[f.asesor] }))); assert.equal(ef.filas.length, 2);
  // Donde el cliente sí los ve (ORLANT), nada cambia.
  for (const u of [A + 'opciones', A + 'ranking', E + 'ranking']) assert.deepEqual(await ver('cliorlant', 'ORLANT', u, '&mes=' + MES), await ver('supervisor', 'ORLANT', u, '&mes=' + MES), u);
});

// ── 7 ──
test('cada campaña lleva escrito si su cliente ve los nombres de los asesores', () => {
  const VE_SIN_ESCRIBIRLO = ['ORLANT']; // Edwin: su cliente los ve en Agendas y en Calidad, no en «Llamadas únicas» ni en la salida (fase 287)
  const dice = db.prepare('SELECT nombre, parametros FROM clientes_registro').all().filter((c) => !esCampanaInterna(db, c.nombre)).map((c) => [c.nombre, JSON.parse(c.parametros || '{}')]);
  assert.ok(dice.length >= 12);
  assert.deepEqual(dice.filter(([n, p]) => p.asesorVisibleCliente !== true && p.asesorOcultoCliente !== true && !VE_SIN_ESCRIBIRLO.includes(n)).map(([n]) => n), [], 'una campaña nueva tiene que decirlo');
  for (const n of ['CLINICA BIVETT', 'INFONDO', 'CONSULTORIO DR. JULIAN MOLANO', 'CONSULTORIO DR. ANDRES YEPES', 'SASCHA FITNESS', 'CARTERA', 'SURA', AUR]) assert.equal(dice.find(([x]) => x === n)[1].asesorOcultoCliente, true, n);
  assert.deepEqual(['ORLANT', 'MOBILIZE'].map((n) => { const p = dice.find(([x]) => x === n)[1]; return [p.asesorVisibleCliente, p.asesorOcultoCliente]; }), [[false, undefined], [true, undefined]], 'ORLANT y MOBILIZE no cambian');
});

// ── 8 ──
test('indicadores de Gerencia: los guarda quien puede cargar datos y tiene ese módulo', async () => {
  const kpi = { periodo: '2026-11', nombre: 'Indicador inventado', valor: 1 }, carga = { periodo: '2026-11', kpis: [{ nombre: 'Otro inventado', valor: 2 }] };
  const id = (await pide('post', '/gerencia/kpis', 'admin', kpi)).body.id; assert.ok(id);
  const intentos = (k) => [pide('post', '/gerencia/kpis', k, { ...kpi, nombre: 'De ' + k }), pide('put', '/gerencia/kpis/' + id, k, { valor: 5 }), pide('post', '/gerencia/carga', k, carga), pide('delete', '/gerencia/kpis/' + id, k)];
  for (const k of ['reportes', 'gerencia', 'calidad']) for (const r of intentos(k)) assert.equal((await r).status, 403, k);
  assert.equal((await get('/gerencia/kpis?periodo=2026-11', 'gerencia')).body.length, 1, 'no quedó nada de más, y GERENCIA los lee');
  await cuenta('cargagerencia', 'GERENCIA', { Gerencia: true, cargarDatos: true });
  for (const r of intentos('cargagerencia')) assert.ok((await r).status < 300);
});

// ── Lo de siempre ──
test('cada rol conserva lo que hoy usa: lee lo mismo que antes y guarda desde sus pantallas', async () => {
  // Leer: con la regla de los números y sin ella (el servidor de antes). Cambia solo para GERENCIA y AUX_ADMIN, y solo donde hay textos.
  const real = privacidad.sinNumeros, CON_TEXTOS = [...['ORLANT', AUR, 'MOBILIZE'].map((c) => '/monitoreos?campana=' + q(c)), ...['orlant', 'aurora', 'mobilize'].map((r) => `/${r}/nuevo/calidad`),
    '/calidad/errores?campana=' + q(AUR), '/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=todas', '/calidad/encuestas/comentarios?campana=MOBILIZE'];
  const urls = [...CON_TEXTOS, '/monitoreos/mios', '/users', '/gerencia/kpis', '/gerencia/resumen', '/calidad/trafico/skills', '/historial', ...['ORLANT', AUR].flatMap((c) => ['nivel-servicio', 'agendas/ranking', 'agendas/opciones', 'encuestas'].map((r) => `/calidad/${r}?campana=${q(c)}`))];
  const leer = async (k) => { const o = {}; for (const u of urls) { const r = await get(u, k); o[u] = [r.status, r.body]; } return o; }, abre = {};
  for (const k of ['admin', 'otroadmin', 'supervisor', 'calidad', 'reportes', 'sistemas', 'cliaurora', 'cliorlant', 'asesora', 'gerencia', 'auxcliente', 'auxiliar']) {
    const ahora = await leer(k); let antes;
    privacidad.sinNumeros = () => false; try { antes = await leer(k); } finally { privacidad.sinNumeros = real; }
    const distintas = urls.filter((u) => { try { assert.deepEqual(ahora[u], antes[u]); return false; } catch (e) { return true; } }), abiertas = urls.filter((u) => ahora[u][0] === 200);
    assert.ok(distintas.every((u) => ['gerencia', 'auxcliente'].includes(k) && CON_TEXTOS.includes(u)), k + ': ' + distintas); abre[k] = abiertas.length;
    assert.deepEqual(abiertas, urls.filter((u) => antes[u][0] === 200), k + ': abre lo mismo');
  }
  for (const [k, n] of Object.entries({ admin: 21, supervisor: 16, gerencia: 17, auxcliente: 15, calidad: 12, sistemas: 12, reportes: 8, cliaurora: 7, cliorlant: 7 })) assert.ok(abre[k] >= n, k + ' abre ' + abre[k]);
  // Guardar: lo que hace cada rol en sus pantallas, por las rutas que cambiaron y por las de los textos.
  const hace = async (k, ...lista) => { for (const [m, u, body, sale = 200] of lista) { const r = await pide(m, u, k, body); assert.equal(r.status, sale, `${k} ${m} ${u}: ${JSON.stringify(r.body).slice(0, 160)}`); } };
  const mes = (n) => ({ campana: 'ORLANT', mes: '2025-0' + n, contestadas20s: 8, llamadasTotales: 10 }), nuevo = (user, rol, perms, mas) => ({ nombre: 'Persona ' + user, user, password: PW, rol, perms, ...mas });
  const ns = () => db.prepare("SELECT id FROM calidad_nivel_servicio WHERE campana = 'ORLANT' ORDER BY id DESC").pluck().get(), m = '/monitoreos/' + P.monORLANT, otro = TEXTO + ' (corregido)';
  for (const [i, k] of ['admin', 'suporlant'].entries()) { await hace(k, ['post', '/calidad/nivel-servicio', mes(i + 1), 201]); await hace(k, ['put', '/calidad/nivel-servicio/' + ns(), { contestadas20s: 7 }], ['delete', '/calidad/nivel-servicio/' + ns()]); }
  db.prepare("UPDATE calidad_plantillas SET campos = '{}' WHERE campana = 'ORLANT'").run(); // con esta marca lo edita también quien lo calificó
  await hace('calidad', ['put', m, { observaciones: otro }]); assert.equal(fila('monitoreos', P.monORLANT).observaciones, otro, 'quien lo calificó guarda sus textos completos');
  await hace('reportes', ['put', m, { observaciones: TEXTO }], ['put', '/calidad/trafico/skills/P28%20REPORTES', { campana: 'ORLANT', nuevo: true }], ['put', '/calidad/trafico/skills/P28%20REPORTES', { campana: null, campanaActual: 'ORLANT' }]);
  await hace('supervisor', ['put', '/calidad/errores/' + P.err, { cantidad: 3, observacion: otro }]); assert.equal(fila('errores_agendamiento', P.err).observacion, otro);
  await hace('asesora', ['put', m + '/visto', {}]);
  await hace('auxiliar', ['post', '/users', nuevo('ase_uno', 'ASESOR', {}, { asesorCampana: AUR }), 201], ['put', '/users/' + P.asesora.id, { nombre: 'Persona asesora' }], ['put', '/users/' + P.asesora.id + '/password', { password: 'Clave#Nueva28' }]);
  await hace('admin', ['post', '/users', nuevo('cal_uno', 'CALIDAD', { Calidad: true, campana_ORLANT: true }), 201], ['put', '/users/' + P.calidad.id, { nombre: 'Persona calidad', password: 'Clave#Nueva28', perms: { Calidad: true, campana_ORLANT: true } }], ['post', '/gerencia/kpis', { periodo: '2026-10', nombre: 'Del admin', valor: 3 }, 201]);
});
