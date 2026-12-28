// sistemas-sin-observaciones-24dic.test.js — A una cuenta SISTEMAS no le llegan las observaciones de Calidad ni las de «Errores» de Clínica
// Aurora (pedido del usuario, 24/12/2026): son texto libre y pueden traer datos de un paciente. Con textos INVENTADOS (un centinela en cada
// campo libre de un monitoreo y de un error):
//  - ninguna ruta GET del servidor se los devuelve, tampoco a una cuenta SISTEMAS con todos los permisos marcados;
//  - el administrador sí los recibe, y solo por las rutas de esta lista: una ruta nueva que los devuelva hace fallar la prueba;
//  - los demás roles reciben EXACTAMENTE lo mismo que antes (el cliente, sin los del monitoreo y con los de «Errores», como siempre);
//  - en la pantalla no queda una columna vacía: no se pinta, y «Errores» dice por qué.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const privacidad = require('../privacidad-cliente');

const PW = 'Clave#2026obs', q = encodeURIComponent, AUR = 'CLINICA AURORA', MES = '2026-12';
const TEXTO = /CENTINELA/, C = (que) => `CENTINELA ${que}: Paciente Inventada 1.000.000`;
const CLIENTES = db.prepare('SELECT nombre FROM clientes_registro WHERE activo = 1').all().map((r) => r.nombre).filter((c) => !require('../clientes-registro').esCampanaInterna(db, c));
const get = (u, quien) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + quien.token });
const LIBRES = ['motivo', 'motivoTexto', 'causa', 'estrategia', 'tipificacionSistema', 'idContacto', 'cedula'];
const EXTRAS = { ...Object.fromEntries(LIBRES.map((k) => [k, C(k)])), placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: '77' };
// Las rutas que devuelven algún texto libre de un monitoreo o de un error (al administrador, con permiso para todo).
const RUTAS = ['/monitoreos', '/calidad/errores', '/calidad/encuestas/monitoreo', ...['orlant', 'infondo', 'bivett', 'aurora', 'hlm-castilla', 'hlm-sede33', 'mobilize'].map((r) => `/${r}/nuevo/calidad`)];
const P = {}; // las cuentas, por nombre

before(async () => {
  P.admin = { token: await tokenFor('admin', MASTER_PASSWORD), rol: 'ADMIN' };
  const crear = async (user, rol, perms, mas) => {
    const r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + P.admin.token }).send({ nombre: 'Persona ' + user, user, password: PW, rol, perms, ...mas });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify(perms), r.body.id); // tal cual, también lo que la pantalla no ofrece
    P[user] = { id: r.body.id, rol, token: await tokenFor(user, PW) };
  };
  const todas = (...pre) => Object.fromEntries(CLIENTES.flatMap((c) => pre.map((p) => [p + c, true])));
  await crear('sis', 'SISTEMAS', { ClientesDash: true, ...todas('cliente_') });
  // Con todo marcado (y un monitoreo a su nombre, como si antes hubiera sido asesor): la regla es del rol.
  await crear('sistodo', 'SISTEMAS', { ...Object.fromEntries(['ClientesDash', 'Calidad', 'Gerencia', 'Inventario', 'PortalAsesor', 'cargarDatos', 'verHistorial', 'gestionPermisos'].map((k) => [k, true])), ...todas('cliente_', 'campana_', 'supervisa_') });
  await crear('superv', 'SUPERVISOR', { Calidad: true, ClientesDash: true, ...todas('cliente_', 'campana_') });
  await crear('calid', 'CALIDAD', { Calidad: true, ...todas('campana_') });
  await crear('repor', 'REPORTES', { Calidad: true, cargarDatos: true, ...todas('campana_', 'cliente_') });
  await crear('geren', 'GERENCIA', { Gerencia: true, ClientesDash: true, Calidad: true, ...todas('cliente_', 'campana_') });
  await crear('clien', 'CLIENTES_DASH', { ClientesDash: true, ...todas('cliente_') });
  await crear('aseso', 'ASESOR', {}, { asesorCampana: 'ORLANT' });
  await crear('auxil', 'AUX_ADMIN', { ClientesDash: true, ...todas('cliente_') });
  await crear('otroa', 'ADMIN', { isAdmin: true });
  const mon = db.prepare(`INSERT INTO monitoreos (campana, asesor, asesorUserId, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, evaluadorUserId, answers, puntaje, clasificacion, fallos, observaciones, extras, encuestaConnId, createdAt)
    VALUES (?,'ASESORA INVENTADA',?,'2026-12-01',?,'LLAMADA','L1','3000000000','COD','Evaluadora Inventada',?,'{"1":"NO"}',60,'CRITICO',1,?,?,?,'x')`);
  for (const c of [...CLIENTES, 'HOSPITAL LA MARIA']) mon.run(c, null, MES, P.calid.id, C('observacion'), JSON.stringify(EXTRAS), c === 'MOBILIZE' ? 'CONN-1' : null);
  // En una sede cuentan los del padre con la plantilla de esa sede.
  for (const c of CLIENTES.filter((x) => x.startsWith('HOSPITAL LA MARIA - '))) {
    const pl = db.prepare('SELECT id FROM calidad_plantillas').pluck().all().find((id) => require('../calidad-sedes').sedeDePlantilla(db)(db.prepare('SELECT * FROM calidad_plantillas WHERE id = ?').get(id)) === c);
    if (pl) db.prepare('UPDATE monitoreos SET plantillaId = ? WHERE id = ?').run(pl, Number(mon.run('HOSPITAL LA MARIA', null, MES, P.calid.id, C('sede'), JSON.stringify(EXTRAS), null).lastInsertRowid));
  }
  for (const k of ['sistodo', 'aseso']) P[k].suyo = Number(mon.run('ORLANT', P[k].id, MES, P.calid.id, C('mios'), JSON.stringify(EXTRAS), null).lastInsertRowid);
  db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, connId, hora, telefono, archivoNombre, cargadoPorNombre, createdAt) VALUES ('MOBILIZE','2026-12-01','ASESORA INVENTADA','SK',1,1,2,1,'Comentario inventado','CONN-1','','','x','x','x')").run();
  const err = db.prepare("INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn, editadoPorNombre, editadoEn) VALUES (?,?,?,?,?,'Supervisora Inventada','2026-12-02 10:00:00',?,?)");
  P.err = Number(err.run(AUR, MES, 'ASESORA UNO', 2, C('error'), null, null).lastInsertRowid);
  err.run(AUR, MES, 'ASESORA DOS', 1, C('error'), 'Editora Inventada', '2026-12-03 10:00:00'); err.run(AUR, '2026-11', 'ASESORA UNO', 3, '', null, null);
  db.prepare("INSERT INTO errores_plan_accion (campana, mes, texto, actualizadoPorNombre, actualizadoEn) VALUES (?,?,?,'Supervisora Inventada','2026-12-04 10:00:00')").run(AUR, MES, C('plan'));
});

// Todas las rutas GET del servidor, como en fase118-matriz-acceso.test.js. Las de Wolkvox no leen ninguna de estas tablas.
function rutasGet() {
  const out = new Set(), andar = (pila) => pila.forEach((l) => {
    if (l.route) { if (l.route.methods.get && typeof l.route.path === 'string') out.add(l.route.path); } else if (l.handle && l.handle.stack) andar(l.handle.stack);
  });
  andar((app.router || app._router).stack); return [...out].filter((r) => !/^\/(wolkvox\/|index\.html|\{\*splat\})|^\/$/.test(r));
}
const DE_CAMPANA = ['ORLANT', 'MOBILIZE', AUR, 'SURA'];
// -> { rutas que devuelven un texto, respuestas 200 }
async function recorrer(quien) {
  const con = new Set(); let ok = 0;
  for (const r of rutasGet()) for (const c of DE_CAMPANA) {
    const id = /tickets|archivos|respaldos/.test(r) ? 1 : P.err;
    const u = r.replace(/:cliente\b/g, q(c)).replace(':modulo', 'inasistencia').replace(':tipo', 'ventas').replace(':carga', 'flujo').replace(':mes', MES).replace(/:[a-zA-Z]+/g, String(id));
    const x = await get(`${u}?campana=${q(c)}&cliente=${q(c)}` + (/encuestas\/monitoreo$/.test(r) ? '&estado=todas' : ''), quien);
    if (x.status === 200) ok++;
    if (TEXTO.test(x.text || '')) con.add(r);
  }
  return { con: [...con].sort(), ok };
}

test('ninguna ruta le devuelve un texto libre a SISTEMAS, y el administrador los recibe solo por las rutas de la lista', async () => {
  assert.ok(rutasGet().length > 150, 'recorre las rutas GET (' + rutasGet().length + ')');
  assert.deepEqual((await recorrer(P.admin)).con, RUTAS.slice().sort(), 'el inventario de rutas');
  for (const k of ['sis', 'sistodo']) {
    const r = await recorrer(P[k]);
    assert.deepEqual(r.con, [], k); assert.ok(r.ok > 200, k + ' abre los tableros (' + r.ok + ' respuestas)');
  }
  // Lo suyo de cuando era asesor, y al marcarlo visto: tampoco.
  assert.equal((await get('/monitoreos/mios', P.sistodo)).body.length, 1);
  const v = await request(app).put(`/api/monitoreos/${P.sistodo.suyo}/visto`).set({ Authorization: 'Bearer ' + P.sistodo.token });
  assert.equal(v.status, 200); assert.doesNotMatch(v.text, TEXTO);
});

test('SISTEMAS sigue viendo lo demás: notas, asesor, evaluador, cantidades y los campos que no son texto libre', async () => {
  const sinTexto = ({ observaciones, extras, telefono, ...m }) => m, permitidos = { placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: '77' };
  for (const c of CLIENTES) {
    const mio = (await get('/monitoreos?campana=' + q(c), P.sis)).body, suyo = (await get('/monitoreos?campana=' + q(c), P.admin)).body;
    assert.ok(mio.length, c); assert.deepEqual(mio.map(sinTexto), suyo.map(sinTexto), c);
    for (const m of mio) { assert.ok(!('observaciones' in m) && !('telefono' in m), c); assert.deepEqual(m.extras, permitidos); assert.equal(m.evaluador, 'Evaluadora Inventada'); }
  }
  for (const r of ['orlant', 'infondo', 'bivett']) {
    const { monitoreos: mio, ...resto } = (await get(`/${r}/nuevo/calidad`, P.sis)).body, { monitoreos: suyo, ...suResto } = (await get(`/${r}/nuevo/calidad`, P.admin)).body;
    assert.deepEqual(resto, suResto, r); assert.equal(resto.evaluador, true); assert.deepEqual(mio.map(sinTexto), suyo.map(sinTexto), r);
    for (const m of mio) { assert.ok(!('observaciones' in m)); assert.deepEqual(m.extras, permitidos); }
  }
  const e = (await get('/calidad/errores?campana=' + q(AUR), P.sis)).body, a = (await get('/calidad/errores?campana=' + q(AUR), P.admin)).body;
  assert.deepEqual([e.meses, e.porMes, e.sinTextos, e.planes, e.puedeEditar, e.puedeBorrar], [a.meses, a.porMes, true, {}, false, false]);
  assert.deepEqual(e.porAsesor, Object.fromEntries(Object.entries(a.porAsesor).map(([mes, l]) => [mes, l.map((x) => ({ ...x, registros: x.registros.map(({ observacion, ...f }) => f) }))])));
  const enc = (await get('/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=resueltas', P.sistodo)).body;
  assert.equal(enc.sinTextos, true); assert.deepEqual([enc.filas.length, enc.filas[0].monitoreo.puntaje, enc.filas[0].monitoreo.evaluador, 'observaciones' in enc.filas[0].monitoreo], [1, 60, 'Evaluadora Inventada', false]);
});

test('los demás roles reciben exactamente lo mismo que antes', async () => {
  const urls = [...CLIENTES.map((c) => '/monitoreos?campana=' + q(c)), '/monitoreos/mios', '/calidad/errores?campana=' + q(AUR), '/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=todas', '/calidad/encuestas/comentarios?campana=MOBILIZE', ...RUTAS.filter((r) => /nuevo/.test(r))];
  const pedir = async (k) => { const out = {}; for (const u of urls) { const r = await get(u, P[k]); out[u] = [r.status, r.body]; } return out; };
  const real = privacidad.sinTextosLibres, otros = Object.keys(P).filter((k) => P[k].token && P[k].rol !== 'SISTEMAS');
  assert.equal(new Set(otros.map((k) => P[k].rol)).size, 8);
  for (const k of [...otros, 'sis']) {
    const ahora = await pedir(k); let antes;
    privacidad.sinTextosLibres = () => false; // el servidor de antes: nadie más que el cliente tenía filtro
    try { antes = await pedir(k); } finally { privacidad.sinTextosLibres = real; }
    (k === 'sis' ? assert.notDeepEqual : assert.deepEqual)(ahora, antes, k);
    P[k].r = ahora;
  }
  // Y lo que cada uno recibe es lo de siempre: el equipo, todo; el cliente, los errores con su texto y los monitoreos sin él; el asesor, lo suyo.
  // Desde el 28/12/2026, GERENCIA y AUX_ADMIN leen esos textos con los números tapados (permisos-28dic.test.js).
  const llega = (k, l) => (['geren', 'auxil'].includes(k) && l !== 'idContacto' ? EXTRAS[l].replace('1.000.000', '•••') : EXTRAS[l]);
  const mon = (k, c = 'ORLANT') => P[k].r['/monitoreos?campana=' + q(c)], err = (k) => P[k].r['/calidad/errores?campana=' + q(AUR)];
  for (const k of ['admin', 'otroa', 'superv', 'calid', 'repor', 'geren', 'auxil']) for (const c of CLIENTES) {
    assert.equal(mon(k, c)[0], 200, k + ' ' + c);
    assert.ok(mon(k, c)[1].every((m) => TEXTO.test(m.observaciones) && LIBRES.every((l) => m.extras[l] === llega(k, l))), k + ' ' + c);
  }
  for (const k of ['admin', 'otroa', 'superv', 'calid', 'repor', 'geren', 'auxil', 'clien']) {
    const e = err(k)[1]; assert.equal(err(k)[0], 200, k); assert.ok(!('sinTextos' in e), k); assert.match(e.planes[MES].texto, TEXTO, k);
    assert.ok(e.porAsesor[MES].every((a) => a.registros.every((r) => TEXTO.test(r.observacion))), k);
  }
  for (const c of CLIENTES) assert.ok(mon('clien', c)[1].length && mon('clien', c)[1].every((m) => !('observaciones' in m) && !('evaluador' in m)), 'cliente ' + c);
  assert.deepEqual(P.aseso.r['/monitoreos/mios'][1].map((m) => [m.observaciones, m.extras]), [[C('mios'), { motivo: C('motivo'), motivoTexto: C('motivoTexto'), causa: C('causa') }]]);
  const enc = P.superv.r['/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=todas'][1]; assert.ok(!('sinTextos' in enc)); assert.match(enc.filas[0].monitoreo.observaciones, TEXTO);
});

// ── La pantalla: con lo que recibe SISTEMAS no hay columna «Observación» y se dice por qué; con lo de los demás, todo sigue igual ──
const JS = path.join(__dirname, '..', '..', 'public', 'js'), e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (x) => `&#${x.charCodeAt(0)};`), nada = () => {};
function pagina(guiones, mas) {
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {}, classList: { add: nada, remove: nada, contains: () => false }, addEventListener: nada, setAttribute: nada, querySelector: () => null, querySelectorAll: () => [] });
  const w = { console, setTimeout, clearTimeout, module: undefined, esc: e, currentUser: { rol: 'SISTEMAS' }, document: { getElementById: el, addEventListener: nada, querySelector: () => null, querySelectorAll: () => [] }, ...mas };
  w.window = w; vm.createContext(w); w.el = el;
  for (const f of guiones) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), w, { filename: f });
  return w;
}
// Los títulos de las columnas de la primera tabla.
const cab = (html) => [...html.slice(html.indexOf('<table')).match(/<tr>.*?<\/tr>/)[0].matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''));

test('«Errores», en el tablero de siempre y en el nuevo: sin la columna, y el lugar del plan dice por qué', async () => {
  const w = pagina(['mes-nombre-logic.js', 'texto-formato-logic.js', 'errores.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora-gestion.js'], {
    OA_TIPOS: {}, _onEsc: e, _onVacio: (t) => '<p>' + t + '</p>', onMesTxt: (m) => m, onFmtN: String, svEsc: e, onSerie: () => '', _oaMesesTxt: () => '', _oaMesHtml: () => '', _onEtqMes: nada, svLineaPeriodo: () => '' });
  for (const [k, ve] of [['sis', false], ['admin', true], ['clien', true]]) {
    const d = (await get('/calidad/errores?campana=' + q(AUR), P[k])).body, porque = w.ERR_SIN_TEXTOS;
    w._errDatos[AUR] = d; w._errCtx[AUR] = { i: 1 }; delete w._errEstado[AUR]; w._erroresPintar(AUR);
    for (const html of [w.el('gd-p1').innerHTML, w.oaErroresHtml({ filas: d, f: { meses: [] }, clave: '', mes: MES })]) {
      assert.deepEqual(cab(html), ve ? ['Asesora', 'Errores', 'Observación'] : ['Asesora', 'Errores'], k);
      assert.equal(/Ver observación/.test(html), ve, k); assert.equal(html.includes(porque), !ve, k); assert.equal(TEXTO.test(html), ve, k + ': el plan');
      assert.doesNotMatch(html, /Sin plan de acción/);
      if (k !== 'clien') assert.match(html, /Asesora Uno/, 'las asesoras y sus cantidades siguen');
    }
  }
  assert.match(w.ERR_SIN_TEXTOS, /no se muestran a las cuentas de Sistemas/);
});

test('las listas de Calidad de encuestas: sin la columna para SISTEMAS; los demás, igual', async () => {
  const w = pagina(['texto-formato-logic.js', 'calidad-encuestas-logic.js', 'ver-observacion.js', 'encuesta-monitoreo.js', 'calidad-encuestas.js'], {
    calEstadoHtml: e, clRegistrar: nada, clBuscaTelefono: () => false, clBuscar: (i, l) => l, clBuscadorHtml: () => '', clBotonPantallaHtml: () => '', clCortar: (i, l) => ({ filas: l, pg: {} }), clPieHtml: () => '', clCamposEncuesta: [] });
  for (const [k, ve] of [['sistodo', false], ['superv', true]]) {
    const d = (await get('/calidad/encuestas/monitoreo?campana=MOBILIZE&estado=resueltas', P[k])).body;
    w._cen.datos = d; w._cen.estado = 'resueltas'; w._cenPintarLista();
    for (const html of [w.encMonContenidoHtml(d, 'q1'), w.el('cen-contenido').innerHTML]) {
      assert.equal(cab(html).includes('Observación'), ve, k); assert.equal(/Ver observación/.test(html), ve, k);
      assert.equal((html.match(/<tbody><tr>.*?<\/tr>/)[0].match(/<td/g) || []).length, cab(html).length, k + ': una celda por columna');
    }
  }
});
