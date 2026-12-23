// orlant-modulos-23dic.test.js — los módulos STA, Inasistencia, Ordenamiento 3P y Gestión correo en el menú del ORLANT nuevo (pedido del
// usuario, 23/12/2026):
//  - las cifras del tablero son las del módulo con los mismos filtros. Se comparan corriendo las dos pantallas publicadas sobre las
//    mismas rutas: lo que dicen las tarjetas y los globos del módulo contra lo que recibe y pinta el tablero;
//  - por asesor, por examen, por médico y las gestiones de correo solo le llegan a quien gestiona (administrador y supervisor de ORLANT):
//    al cliente y a Gerencia, 403 del servidor, y en sus totales no aparece nada nuevo;
//  - nunca sale un paciente, y los documentos o teléfonos escritos en una observación salen tapados;
//  - los íconos: se revalidan siempre y todas las páginas piden el mismo archivo.
// Datos INVENTADOS. Lo que no debe salir lleva una marca propia (PRIV…).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { pagina } = require('./dom-minimo');
const STA = require('../orlant-sta'), INA = require('../orlant-inaord'), CORREO = require('../orlant-correo');
const L = require('../../public/js/orlant-nuevo-sta-logic.js');
const appSta = require('./sta-app-dom'), appIna = require('./inaord-app-dom');

const RAIZ = path.join(__dirname, '..', '..'), leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const T = '/api/orlant/totales', H = (t) => ({ Authorization: 'Bearer ' + t });
const q = (o) => { const s = new URLSearchParams(Object.entries(o).filter((x) => x[1])).toString(); return s ? '?' + s : ''; };
const pedir = (t, u) => request(app).get(T + u).set(H(t));
const ver = async (t, u) => { const r = await pedir(t, u); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
const MALO = '<img src=x onerror=alert(1)>', ENT = ['EPS UNO', 'EPS DOS', 'EPS TRES'], ESP = ['AUDIOLOGÍA', 'NUTRICIÓN'];
let admin, sup, cli, ger, tA, ids, noms;

before(async () => {
  const crear = (user, nombre, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
  const orl = { campana_ORLANT: true, cliente_ORLANT: true };
  crear('mod_sup', 'Líder Inventada', 'SUPERVISOR', orl);
  crear('mod_ger', 'Gerencia Inventada', 'GERENCIA', orl);
  crear('mod_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  noms = ['Asesora Uno PRIVASE', 'Asesor Dos PRIVASE', MALO + ' PRIVASE'];
  ids = noms.map((n, i) => crear('mod_a' + i, n, 'ASESOR', {}, 'ORLANT'));
  [admin, sup, ger, cli, tA] = await Promise.all([tokenFor('admin', MASTER_PASSWORD), ...['mod_sup', 'mod_ger', 'mod_cli', 'mod_a0'].map((u) => tokenFor(u, 'Clave#2026x'))]);
  // Un azar con semilla: siempre los mismos datos.
  let s = 7; const az = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor(s / 65536) % n; };
  const dia = () => new Date(Date.UTC(2026, 9, 1 + az(60), 13 + az(8)));
  const COLS = ['PACIDE', 'PACTID', 'NOMBRE_PACIENTE', 'CELULAR', 'FECHA_CITA', 'FECHA_SOL', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'MEDNOM', 'DX_NOM', 'NOMBRE_ENTIDAD', 'ESPNOM', 'CODIGO_SEDE'];
  for (const mod of ['ina', 'ord']) {
    // 90 registros de unos 45 pacientes: algunos con uno, otros con dos y otros con tres o más.
    const filas = Array.from({ length: 90 }, (_, i) => { const ex = az(14); return [String(91000000 + az(45)), 'CC', 'PRIVPACIENTE', '3990001122', '2026-' + (10 + az(2)) + '-' + String(1 + az(28)).padStart(2, '0') + ' 0' + az(9) + ':' + (10 + az(49)) + ':00',
      '2026-0' + (6 + az(3)) + '-05 08:00:00', 'EX' + ex, 'EXAMEN ' + ex, 'MÉDICO ' + az(13), 'DX ' + az(12), ENT[az(3)], ESP[az(2)], String(1 + az(3))]; });
    INA.cargar(db, mod, { archivo: 'inventada.xlsx', columnas: COLS, filas, por: 'prueba' });
    ids.forEach((id) => INA.habilitarAsesora(db, mod, id, 'prueba'));
    [30, 25, 15].forEach((n, i) => INA.asignar(db, mod, { agenteId: ids[i], cantidad: n }));
    const suyos = db.prepare("SELECT id FROM inaord_casos WHERE modulo = ? AND agenteId IS NOT NULL ORDER BY id").all(mod), de = db.prepare('SELECT agenteId, estado FROM inaord_casos WHERE id = ?');
    // Al codificar, los demás registros de esa cédula pasan a la misma persona: se mira de quién es en ese momento.
    suyos.filter((_, i) => i % 4).forEach((c) => { const citas = az(3), a = de.get(c.id).agenteId; INA.codificar(db, mod, a, c.id, citas ? { tipi: INA.MODULOS[mod].efectivas[0], obs: 'PRIVOBS', citas } : { tipi: 'No contesta', obs: 'PRIVOBS' }, dia()); });
    // Con la regla de una gestión por caso y mes (22/12/2026): unos regresados y otros vueltos a gestionar por otra persona, en el mismo mes o en otro.
    const hechos = db.prepare("SELECT id, fg FROM inaord_casos WHERE modulo = ? AND estado = 'gestionado' ORDER BY id").all(mod).filter((_, i) => i % 3 === 0);
    INA.regresar(db, mod, { ids: hechos.map((c) => c.id) });
    hechos.filter((_, i) => i % 2).forEach((c, i) => {
      db.prepare('UPDATE inaord_casos SET agenteId = ? WHERE id = ?').run(ids[i % 3], c.id);
      INA.codificar(db, mod, ids[i % 3], c.id, { tipi: INA.MODULOS[mod].efectivas[0], obs: 'PRIVOBS', citas: 1 }, new Date(c.fg.slice(0, 7) === '2026-10' && i % 2 ? '2026-10-31T20:00:00Z' : '2026-11-30T20:00:00Z'));
    });
  }
  const filas = Array.from({ length: 60 }, (_, i) => ({ 'Numero Autorizacion': 'MOD-' + (i + 1), Entidad: ENT[az(3)], Estado: 'En proceso', Servicio: 'SERVICIO ' + az(3), 'Descripcion Cups': 'CUPS ' + az(6), 'Fecha Ingreso Sta': '2026-10-0' + (1 + az(9)) + ' 08:00:00' }));
  STA.cargar(db, { archivo: 'sta.xlsx', columnas: STA.CAMPOS, filas, por: 'prueba' });
  ids.forEach((id) => STA.asignar(db, { agenteId: id, cantidad: 15 }));
  db.prepare("SELECT numero, agenteId FROM sta_casos WHERE agenteId IS NOT NULL ORDER BY numero").all().filter((_, i) => i % 3).forEach((c) => { const citas = az(3); STA.codificar(db, c.agenteId, c.numero, citas ? { tipi: 'Agendado', obs: 'PRIVOBS', citas } : { tipi: 'No contesta', obs: 'PRIVOBS' }, dia()); });
  // Gestión correo.
  ids.forEach((id) => CORREO.activar(db, { id, activo: true, por: 'prueba' }));
  const campos = CORREO.config(db).campos.filter((c) => c.opciones.length);
  for (let i = 0; i < 47; i++) CORREO.registrar(db, { id: ids[az(3)] }, { version: CORREO.config(db).version, cantidad: 1 + az(5), valores: Object.fromEntries(campos.map((c) => [c.id, c.opciones[az(Math.min(4, c.opciones.length))]])), obs: 'Correo ' + i + ' del documento 1020304050 y el celular 300 123 45 67' }, dia());
});

// ── Lo que dice el módulo, leído de su propia pantalla ──
const limpio = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const num = (t) => (/^[\d.]+(,\d+)?/.test(t) ? Number(t.match(/^[\d.]+(?:,\d+)?/)[0].replace(/\./g, '').replace(',', '.')) : null);
const tarjetas = (html) => Object.fromEntries([...html.matchAll(/<small>([^<]*)<\/small><b>([^<]*)<\/b>/g)].map((m) => [m[1], num(m[2])]));
// Los globos de una gráfica: { rótulo: { nombre del dato: número } }.
const globos = (html) => Object.fromEntries([...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => { const t = limpio(m[1]), k = /^<b>(.*?)<\/b><br>/.exec(t);
  return k && [limpio(k[1]), Object.fromEntries([...t.slice(k[0].length).replace(/<\/?(?:b|span)(?: [^>]*)?>/g, '').matchAll(/(?:^|<br>)(?:● )?([^:<]+): ([\d.,]+)/g)].map((x) => [x[1], num(x[2])]))]; }).filter(Boolean));
const FECHAS = [['', ''], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-10-10', '2026-11-12'], ['2026-08-01', '2026-08-31']];
const mapa = (l, v) => Object.fromEntries(l.map((x) => [x.nombre, v(x)]));

for (const mod of ['ina', 'ord']) {
  test(INA.MODULOS[mod].nombre + ': las tarjetas y las gráficas del tablero son las de «Gráficas» del módulo, con cualquier filtro', async () => {
    const P = appIna.montar(sup, mod); await P.inst.iniciar(); await P.app.tabSup('graficas');
    let vistos = 0;
    for (const [desde, hasta] of FECHAS) for (const ag of ['', String(ids[0]), String(ids[2])]) for (const ent of ['', ENT[1]]) for (const esp of ['', ESP[0]]) {
      const que = JSON.stringify({ desde, hasta, ag, ent, esp });
      for (const [id, v] of [['grAg', ag], ['grEnt', ent], ['grServ', esp], ['grD', desde], ['grH', hasta]]) P.$(id).value = v;
      P.app.grMesTodos(); // «Todos los meses»; el rango de fechas, si lo hay, manda
      const d = await ver(sup, '/' + mod + q({ asesor: ag, entidad: ent, especialidad: esp, desde, hasta, equipo: '1' })), E = d.equipo, I = E.indicadores;
      const k = tarjetas(P.$('grKpis').innerHTML), k2 = tarjetas(P.$('grKpis2').innerHTML);
      assert.deepEqual([d.resumen.gestiones, d.resumen.agendas, d.resumen.pendientes, d.resumen.sinAsignar], [k.Gestionados, k.Agendas, k['Pendientes en bandejas'], k['Sin asignar']], que);
      assert.deepEqual([I.asesores, I.promedioDia, I.mejorDia && I.mejorDia.gestiones, I.agendasPorAsesor], [k2['Asesores con gestiones'], k2['Promedio por día hábil'], k2['Día con más gestiones'], k2['Agendas por asesor']], que);
      const deAs = globos(P.$('grAgAs').innerHTML), deEx = globos(P.$('grAgEx').innerHTML);
      assert.deepEqual(mapa(E.porAsesor, (x) => x.agendas), Object.fromEntries(Object.entries(deAs).map(([n, x]) => [n, x.Agendas])), 'agendas por asesor ' + que);
      assert.deepEqual(mapa(E.porExamen, (x) => x.agendas), Object.fromEntries(Object.entries(deEx).map(([n, x]) => [n, x.Agendas])), 'agendas por examen ' + que);
      if (d.resumen.gestiones) assert.deepEqual(mapa(d.codificacion, (x) => x.gestiones), Object.fromEntries([...P.$('grDona').innerHTML.matchAll(/data-tip="([^"]*)"/g)].map((m) => limpio(m[1])).map((t) => [/<b>(.*?)<\/b>/.exec(t)[1], num(/<br>([\d.]+)/.exec(t)[1])])), 'codificación ' + que);
      // Toda la base, partida en gestionado, pendiente y sin asignar.
      const partes = (g) => Object.fromEntries(Object.entries(g).map(([n, x]) => [n, [x.Gestionado || 0, x.Pendiente || 0, x['Sin asignar'] || 0]]));
      for (const [id, l] of [['grCups', E.base.examen], ['grMed', E.base.medico]].concat(mod === 'ord' ? [['grAut', E.base.diagnostico]] : [])) {
        const del = partes(globos(P.$(id).innerHTML)), suma = (p) => p.reduce((a, b) => a + b, 0), ord = (o) => Object.values(o).map(suma).sort((a, b) => b - a);
        const mio = mapa(l, (x) => x.partes);
        assert.deepEqual(ord(mio), ord(del), id + ' ' + que); // los 10 con más: en un empate del puesto 10 puede entrar otro
        for (const n of Object.keys(mio)) if (del[n]) assert.deepEqual(mio[n], del[n], id + ' ' + n + ' ' + que);
      }
      vistos += d.resumen.gestiones ? 1 : 0;
    }
    assert.ok(vistos > 25, 'la comparación pasó por casos con gestiones: ' + vistos);
  });
}

test('Inasistencia y 3P: pacientes, fecha de cita y de solicitud cuentan toda la base, una vez cada registro', async () => {
  for (const mod of ['ina', 'ord']) {
    const casos = db.prepare('SELECT documento, datos FROM inaord_casos WHERE modulo = ?').all(mod).map((c) => Object.assign(JSON.parse(c.datos), { doc: c.documento }));
    const B = (await ver(admin, '/' + mod + '?equipo=1')).equipo.base, cuantas = {}, suma = (l) => l.reduce((t, x) => t + x.partes[0] + x.partes[1] + x.partes[2], 0);
    for (const c of casos) cuantas[c.doc] = (cuantas[c.doc] || 0) + 1;
    const v = Object.values(cuantas);
    assert.deepEqual(B.pacientes, [v.filter((n) => n === 1).length, v.filter((n) => n === 2).length, v.filter((n) => n >= 3).length], mod);
    assert.ok(B.pacientes.every((n) => n > 0));
    assert.equal(suma(B.cita), casos.length);
    assert.deepEqual(B.cita.map((x) => x.clave), [...new Set(casos.map((c) => c.FECHA_CITA.slice(0, 10)))].sort());
    if (mod === 'ina') assert.deepEqual([suma(B.solicitud), B.solicitud.map((x) => x.clave)], [casos.length, ['2026-06', '2026-07', '2026-08']]);
    else assert.equal(B.solicitud, undefined);
  }
});

test('STA: las tarjetas del tablero son las de «Gráficas» de Gestión STA, con cualquier filtro', async () => {
  const P = appSta.montar(sup); await P.inst.iniciar();
  const S = L.onStaPreparar((await request(app).get('/api/orlant/sta/estado?vista=cliente').set(H(cli))).body);
  let vistos = 0;
  for (const [desde, hasta] of FECHAS) for (const ag of ['', String(ids[0]), String(ids[1])]) for (const ent of ['', ENT[0]]) for (const serv of ['', 'SERVICIO 1']) {
    const f = { ag, ent, serv, desde, hasta }, que = JSON.stringify(f);
    for (const [id, v] of [['grAg', ag], ['grEnt', ent], ['grServ', serv], ['grD', desde], ['grH', hasta]]) P.$(id).value = v;
    P.app.pintarGraficas();
    const r = L.onStaResumen(S, f), k = tarjetas(P.$('grKpis').innerHTML);
    assert.deepEqual([r.gestiones, r.citas, r.pendientes, r.sinAsignar], [k.Gestionados, k.Agendas, k['Pendientes en bandejas'], k['Sin asignar']], que);
    if (r.gestiones) { vistos++; assert.ok(Math.abs(r.efectividad - k['Efectividad (citas ÷ gestiones)']) <= 0.051, que); }
  }
  assert.ok(vistos > 20, String(vistos));
});

test('Gestión correo: las tarjetas, por asesor y por campo son las del módulo, con mes y asesor', async () => {
  const P = appIna.montarCorreo(sup); await P.inst.iniciar(); await P.app.coMFTodos('g');
  // La pestaña se pinta en ceros mientras llegan sus datos: se espera a que traiga los 47 registros.
  for (let i = 0; i < 400 && tarjetas(P.$('coGKpis').innerHTML).Registros !== 47; i++) { P.app.coTab && await P.app.coTab('gestiones'); await new Promise((r) => setTimeout(r, 5)); }
  for (const meses of ['', '2026-10', '2026-11']) for (const ag of ['', String(ids[0]), String(ids[1])]) {
    P.app.coMF('g').sel = meses ? new Set([meses]) : null; P.$('coGAs').value = ag; P.app.coPintarGestiones();
    const k = tarjetas(P.$('coGKpis').innerHTML), d = await ver(sup, '/correo' + q({ meses, asesor: ag, equipo: '1' })), que = meses + ' ' + ag;
    assert.ok(d.correos > 0, que);
    assert.deepEqual([d.correos, d.registros, d.promedioDia, d.mejorDia.correos, d.asesores], [k['Correos (cantidad)'], k.Registros, k['Promedio por día hábil'], k['Día con más correos'], k['Asesores con registros']], que);
    const suma = (l) => l.reduce((t, x) => t + x.correos, 0);
    assert.equal(suma(d.equipo.porAsesor), d.correos, que);
    for (const a of d.equipo.porAsesor) assert.equal(suma(a.dias), a.correos, que);
    for (const c of d.equipo.porCampo) assert.equal(suma(c.filas), d.correos, c.nombre + ' ' + que);
    const porAs = {}, filas = db.prepare('SELECT asesorId, cantidad, fecha FROM correo_registros').all().filter((x) => (!meses || x.fecha.startsWith(meses)) && (!ag || String(x.asesorId) === ag));
    for (const x of filas) { const n = noms[ids.indexOf(x.asesorId)]; porAs[n] = (porAs[n] || 0) + x.cantidad; }
    assert.deepEqual(mapa(d.equipo.porAsesor, (x) => x.correos), porAs, que);
  }
});

test('Gestiones de correo: todas, una vez, de la más nueva a la más vieja; sin documentos ni teléfonos', async () => {
  const vistas = [];
  for (let p = 1, paginas = 1; p <= paginas; p++) { const r = await ver(sup, '/correo/gestiones?pagina=' + p); paginas = r.paginas; assert.ok(r.lista.length <= 20); assert.equal(r.total, 47); vistas.push(...r.lista); }
  assert.equal(new Set(vistas.map((x) => /Correo (\d+) /.exec(x.observacion)[1])).size, 47);
  assert.deepEqual(vistas.map((x) => x.fecha), vistas.map((x) => x.fecha).sort().reverse());
  assert.ok(!/1020304050|300 123 45 67/.test(JSON.stringify(vistas)), 'tapados');
  const una = await ver(admin, '/correo/gestiones?meses=2026-10&asesor=' + ids[0]), esp = db.prepare("SELECT COUNT(*) n FROM correo_registros WHERE asesorId = ? AND fecha LIKE '2026-10%'").get(ids[0]).n;
  assert.deepEqual([una.total, una.lista.every((x) => x.asesor === noms[0] && x.fecha.startsWith('2026-10') && x.valores.length === una.campos.length)], [esp, true]);
  assert.equal((await ver(sup, '/correo/gestiones?pagina=999')).pagina, 3, 'una página que no existe da la última');
  for (const mala of ['0', '-1', 'x', '1.5']) assert.equal((await pedir(sup, '/correo/gestiones?pagina=' + mala)).status, 400, mala);
});

test('permisos: el detalle del equipo solo para quien gestiona; el cliente y Gerencia siguen con sus totales, sin nada nuevo', async () => {
  const deEquipo = ['/ina?equipo=1', '/ord?equipo=1', '/correo?equipo=1', '/ina?asesor=' + 1, '/ord?asesor=', '/correo?asesor=1', '/ina?equipo=0', '/correo/gestiones', '/correo/gestiones?asesor=1'];
  for (const u of deEquipo) {
    assert.equal((await request(app).get(T + u)).status, 401, u);
    for (const [quien, t] of [['cliente', cli], ['gerencia', ger], ['asesora', tA]]) { const r = await pedir(t, u); assert.deepEqual([r.status, Object.keys(r.body)], [403, ['error']], quien + ' ' + u); }
    for (const t of [sup, admin]) assert.equal((await pedir(t, u)).status, 200, u);
  }
  for (const [t, gestor] of [[cli, undefined], [ger, undefined], [sup, true], [admin, true]]) assert.equal((await ver(t, '/hay')).gestor, gestor);
  for (const u of ['/ina', '/ord', '/correo']) {
    const deCli = await ver(cli, u), txt = JSON.stringify(deCli);
    assert.equal(deCli.equipo, undefined);
    assert.doesNotMatch(txt, /PRIV|MÉDICO|EXAMEN|DX \d|910000|399000/, u);
    assert.deepEqual(await ver(sup, u), deCli, 'sin pedir el detalle, quien gestiona recibe lo mismo');
  }
  // Ni a quien gestiona le sale un paciente en el tablero.
  for (const u of ['/ina?equipo=1', '/ord?equipo=1', '/correo?equipo=1', '/correo/gestiones']) assert.doesNotMatch(JSON.stringify(await ver(admin, u)), /PRIVPACIENTE|PRIVOBS|910000\d\d|399000/, u);
  for (const u of ['/ina?asesor=1%20OR%201', '/correo?asesor=x', '/ina?asesor=1&asesor=2']) assert.equal((await pedir(sup, u)).status, 400, u);
});

test('el detalle del equipo sigue a la base después de cada cambio', () => {
  const E = require('../orlant-inaord-equipo'), leerlo = () => E.detalle(db, 'ina', {}, INA.totales(db, 'ina', {}));
  const antes = leerlo(), c = db.prepare("SELECT id FROM inaord_casos WHERE modulo = 'ina' AND agenteId = ? AND estado = 'pendiente' LIMIT 1").get(ids[1]);
  INA.codificar(db, 'ina', ids[1], c.id, { tipi: INA.MODULOS.ina.efectivas[0], obs: 'x', citas: 2 }, new Date('2026-11-30T15:00:00Z'));
  const n = (d) => d.porAsesor.find((x) => x.nombre === noms[1]), ahora = leerlo();
  assert.deepEqual([n(ahora).gestiones - n(antes).gestiones, n(ahora).agendas - n(antes).agendas], [1, 2]);
  INA.regresar(db, 'ina', { ids: [c.id] });
  // Regla de Edwin (22/12/2026): regresarlo no quita su gestión; la de otro mes se suma y sigue siendo de quien la hizo.
  assert.equal(n(leerlo()).gestiones, n(antes).gestiones + 1);
  db.prepare('UPDATE inaord_casos SET agenteId = ? WHERE id = ?').run(ids[0], c.id);
  INA.codificar(db, 'ina', ids[0], c.id, { tipi: 'No contesta', obs: 'x' }, new Date('2026-12-01T15:00:00Z'));
  const de0 = (d) => d.porAsesor.find((x) => x.nombre === noms[0]).gestiones;
  assert.deepEqual([n(leerlo()).gestiones - n(antes).gestiones, de0(leerlo()) - de0(antes)], [1, 1]);
});

// ── La pantalla ──
const PAGINA = /const PAGINA = \[([^\]]+)\]/.exec(leer('server/tests/orlant-totales-pantalla-22dic.test.js'))[1].match(/[\w.-]+\.js/g);
async function abrir(token, k) {
  const d = pagina(), pedidos = [];
  const w = { console, setTimeout, clearTimeout, setImmediate, module: undefined, document: d, innerWidth: 1440, innerHeight: 900, addEventListener() {}, getComputedStyle: () => ({ getPropertyValue: () => '' }), ResizeObserver: class { observe() {} },
    apiRequest: async (m, u) => { pedidos.push(m + ' ' + u); const r = await request(app).get('/api' + u).set(H(token)); if (r.status !== 200) throw new Error(r.body.error); return r.body; } };
  w.window = w; vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer('public/js/' + f), w, { filename: f });
  w.fechaLimitesHoyColombia = () => '2026-11-30';
  const hay = await w.apiRequest('GET', '/orlant/totales/hay'), c = w.totCrear(k, hay.gestor === true);
  d.body.appendChild(c.el); c.mostrar();
  const listo = async () => { for (let i = 0; i < 600 && (c.el.hasAttribute('aria-busy') || c.el.querySelectorAll('.on-tot-ges[aria-busy]').length); i++) await new Promise((r) => setTimeout(r, 5)); };
  await listo();
  return { w, d, el: c.el, pedidos, listo, $: (s) => c.el.querySelector(s), $$: (s) => c.el.querySelectorAll(s) };
}

test('pantalla: quien gestiona ve el filtro de asesor y sus gráficas; el cliente, lo de antes. Los nombres salen como texto', async () => {
  for (const k of ['ina', 'ord']) {
    const P = await abrir(sup, k), h3 = [...P.$$('h3'), ...P.$$('h4')].map((x) => x.textContent), C = await abrir(cli, k);
    for (const t of ['Gestión de los asesores', 'Agendas por asesor', 'Efectividad por asesor', k === 'ina' ? 'Agendas por examen' : 'Agendas por orden', 'Por médico', k === 'ina' ? 'Registros por fecha de solicitud' : 'Por diagnóstico', k === 'ina' ? 'Registros por fecha de cita' : 'Registros por fecha de ordenamiento']) {
      assert.ok(h3.includes(t), k + ' ' + t + ' en ' + h3);
      assert.ok(!C.el.textContent.includes(t), 'el cliente no: ' + t);
    }
    assert.ok(!P.el.innerHTML.includes('<img') && P.el.textContent.includes(MALO), 'el nombre raro, como texto');
    assert.equal(C.$('[data-tot-f="ag"]'), null);
    assert.deepEqual(C.pedidos.filter((u) => /equipo|asesor/.test(u)), []);
    P.$('[data-tot-f="ag"]').elegir(String(ids[0])); await P.listo();
    assert.ok(P.pedidos.pop().includes('asesor=' + ids[0]));
    P.$('[data-tot-accion="limpiar"]').click(); await P.listo();
    assert.equal(P.$('[data-tot-f="ag"]').value, '', 'Limpiar también quita el asesor');
  }
});

test('pantalla de correo: total o por asesor, por campo y las gestiones por páginas; el cliente, solo sus totales', async () => {
  const P = await abrir(sup, 'correo');
  P.$('[data-tot-f="mes"]').elegir(''); await P.listo();
  assert.match(P.$('.on-tot-ges').textContent, /47 registros/);
  assert.equal(P.$$('.on-cor-ges tr').length, 21, 'encabezado y 20');
  P.$('[data-tot-pag="1"]').click(); await P.listo();
  assert.match(P.$('.on-sta-pag').textContent, /Página 2 de 3/);
  P.$('[data-tot-ase="asesor"]').click();
  assert.equal(P.$$('.on-tot-cuerpo .on-mpanel').length, 3, 'una gráfica por asesor');
  assert.ok(!P.el.innerHTML.includes('<img'));
  const C = await abrir(cli, 'correo');
  assert.deepEqual([C.$('.on-tot-ges'), C.$('[data-tot-f="ag"]'), C.$('[data-tot-ase]'), C.pedidos.filter((u) => /gestiones|equipo/.test(u)).length], [null, null, null, 0]);
});

test('el botón «Ir a…» cierra los dos tableros y abre el módulo por su subpestaña', () => {
  const pasos = [], w = { console, module: undefined, document: { getElementById: () => null, addEventListener() {} }, addEventListener() {} };
  w.window = w; vm.createContext(w);
  vm.runInContext(leer('public/js/orlant-inaord.js'), w);
  w.openOrlantSta = () => { pasos.push('abre'); return Promise.resolve(); };
  w.openOrlantGestion('ord');
  assert.deepEqual([pasos, vm.runInContext('_io.tab', w)], [['abre'], 'ord']);
  assert.match(leer('public/js/orlant-nuevo.js'), /function onIrAlModulo\(k\) \{\n {2}closeOrlantNuevo\(\);\n {2}if \(typeof closeGenericDashboard === 'function'\) closeGenericDashboard\(\);\n {2}return k === 'correo' \? openOrlantCorreo\(\) : openOrlantGestion\(k\);/);
});

test('íconos: todas las páginas piden el mismo archivo con versión, el servidor lo revalida, y las tarjetas del menú tienen el suyo', async () => {
  const usos = [];
  const recorrer = (dir) => { for (const f of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) { const r = dir + '/' + f.name; if (f.isDirectory()) { if (f.name !== 'vendor') recorrer(r); } else if (/\.(html|js|css)$/.test(f.name)) usos.push(...[...leer(r).matchAll(/lucide\.svg(\?v=\d+)?#i-([\w-]+)?/g)].map((m) => [r, m[1], m[2]])); } };
  recorrer('public');
  assert.ok(usos.length > 60);
  assert.deepEqual([...new Set(usos.map((u) => u[1]))], ['?v=2'], 'una sola dirección');
  const hay = new Set([...leer('public/img/iconos/lucide.svg').matchAll(/<symbol[^>]*id="i-([\w-]+)"/g)].map((m) => m[1]));
  assert.deepEqual(usos.filter((u) => u[2] && !hay.has(u[2])), [], 'ninguno falta en el archivo');
  // Las tarjetas del menú principal: cada una dice su ícono por el nombre, y todos están en el archivo.
  const deTarjetas = ['dashboards-core.js', 'dashboards-logic.js', 'orlant-tablero.js', 'talento-humano.js'].flatMap((f) => [...leer('public/js/' + f).matchAll(/icon: ?'i-([\w-]+)'/g)].map((m) => m[1]));
  assert.ok(deTarjetas.length >= 15 && deTarjetas.includes('mail'), 'Gestión correo lleva el de correo');
  assert.deepEqual(deTarjetas.filter((n) => !hay.has(n)), []);
  const r = await request(app).get('/img/iconos/lucide.svg?v=2');
  if (r.status !== 404) { // Express no sirve archivos desde una carpeta con punto (.claude)
    assert.equal(r.headers['cache-control'], 'no-cache');
    assert.equal((await request(app).get('/img/iconos/lucide.svg?v=2').set('If-None-Match', r.headers.etag)).status, 304);
  }
  assert.match(leer('server/server.js'), /rel\.startsWith\('img\/iconos\/'\)[\s\S]{0,320}'no-cache'/);
});
