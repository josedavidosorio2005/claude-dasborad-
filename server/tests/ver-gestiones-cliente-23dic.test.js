// ver-gestiones-cliente-23dic.test.js — «Ver gestiones» del ORLANT nuevo para el CLIENTE, y en Inasistencia y Ordenamiento 3P (pedido de
// Edwin, 23/12/2026; aprobado por escrito). Todo lo decide el servidor (server/orlant-ver-gestiones.js):
//  - el cliente recibe SOLO N.º de autorización (o de registro), fecha, servicio (o especialidad), codificación y observación;
//  - a él y a Gerencia, los documentos, teléfonos y correos de la observación les llegan como «•••», sin tapar fechas ni el N.º de
//    autorización; quien gestiona la lee completa, y lo guardado no cambia;
//  - solo consulta: ni regresa casos, ni asigna, ni descarga la base, ni ve otra campaña;
//  - hay un interruptor (del administrador completo) que se lo quita de inmediato en las tres pestañas.
// Datos INVENTADOS. Lo que no debe verse lleva una marca propia (PRIV…).
'use strict';
const { test, before, mock } = require('node:test');
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-23T15:00:00Z') }); // las gestiones inventadas son de diciembre: desde enero, el mes en curso salía vacío
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { pagina, Nodo } = require('./dom-minimo');
const STA = require('../orlant-sta');
const INA = require('../orlant-inaord');

const H = (t) => ({ Authorization: 'Bearer ' + t }), T = {};
const RUTAS = { sta: '/orlant/sta/casos-codificacion', ina: '/orlant/totales/ina/casos-codificacion', ord: '/orlant/totales/ord/casos-codificacion' };
const GRUPO = { sta: 'servicio', ina: 'especialidad', ord: 'especialidad' };
const cuerpo = (mod, mas) => Object.assign({ codificacion: 'No contesta', [GRUPO[mod]]: 'AUDIOLOGÍA' }, mas);
const pedir = (mod, t, b) => request(app).post('/api' + RUTAS[mod]).set(t ? H(t) : {}).send(b || cuerpo(mod));
const ver = async (mod, u, mas) => { const r = await pedir(mod, T[u], cuerpo(mod, mas)); assert.equal(r.status, 200, mod + ' ' + u + ' ' + JSON.stringify(r.body)); return r.body; };
const examenes = (mod, u, o) => request(app).get('/api/orlant/totales/' + mod + '/examenes?' + new URLSearchParams(Object.assign({ codificacion: 'No contesta', especialidad: 'AUDIOLOGÍA' }, o))).set(H(T[u]));
const interruptor = (u, abierto) => request(app).put('/api/orlant/sta/ver-gestiones-cliente').set(H(T[u])).send({ abierto });
const hay = async (u) => (await request(app).get('/api/orlant/totales/hay').set(H(T[u]))).body;
const AUT = '240001234567'; // el N.º de autorización del primer caso, tan largo como un documento
const OBS = 'Contesta la hija, CC 43.567.890, pide que la llamen al 300 123 4567 o a hija@correo.com el 15-10-2026';
const TAPADA = 'Contesta la hija, CC •••, pide que la llamen al ••• o a ••• el 15-10-2026';
const PRIVADO = /PRIV|43567890|43\.567|3001234567|300 123|3990001122|@/;
const COLS = ['PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'APELLIDO1', 'CELULAR', 'CORREO', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'MEDNOM', 'NOMBRE_ENTIDAD', 'ESPNOM', 'CODIGO_SEDE'];
const fila = (i, examen, ent) => ['CC', String(97000000 + i), 'PRIVNOMBRE', 'PRIVAPELLIDO', '3990001122', 'priv@correo.com', '2026-12-0' + (1 + i % 9) + ' 08:00:00', 'C' + i, examen, 'PRIVMEDICO', ent, 'AUDIOLOGÍA', '1'];
const idDe = (mod, i) => db.prepare('SELECT id FROM inaord_casos WHERE modulo = ? AND documento = ?').get(mod, String(97000000 + i)).id;
let idA, idB;

before(async () => {
  const crear = (user, nombre, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
  crear('vg_sup', 'Líder', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('vg_supo', 'Líder Otra', 'SUPERVISOR', { campana_MOBILIZE: true, cliente_MOBILIZE: true });
  crear('vg_ger', 'Gerencia', 'GERENCIA', { Gerencia: true, cliente_ORLANT: true });
  crear('vg_cli', 'Cliente', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('vg_clio', 'Cliente Otro', 'CLIENTES_DASH', { ClientesDash: true, cliente_MOBILIZE: true });
  idA = crear('vg_a', 'PRIVASESORA A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('vg_b', 'PRIVASESORA B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  for (const u of ['sup', 'supo', 'ger', 'cli', 'clio', 'a']) T[u] = await tokenFor('vg_' + u, 'Clave#2026x');
  T.admin = await tokenFor('admin', MASTER_PASSWORD);
  // STA: 23 casos sin contestar. El primero trae una observación con documento, teléfono y correo; el segundo, su propio N.º de autorización.
  const num = (i) => (i === 1 ? AUT : 'AUT-' + i), dia = (i) => new Date('2026-12-' + String(i % 20 + 1).padStart(2, '0') + 'T15:00:00Z');
  STA.cargar(db, { archivo: 'vg.xlsx', columnas: STA.CAMPOS.concat(['Nombre Paciente', 'Documento', 'Telefono']), por: 'prueba', filas: Array.from({ length: 23 }, (_, k) => ({ 'Numero Autorizacion': num(k + 1), Entidad: 'EPS UNO', Servicio: 'AUDIOLOGÍA', Estado: 'En proceso',
    'Descripcion Cups': k % 2 ? 'IMPEDANCIA' : 'AUDIOMETRIA', 'Fecha Ingreso Sta': '2026-10-01 08:00:' + String(k).padStart(2, '0'), 'Nombre Paciente': 'PRIVNOMBRE', Documento: '43567890', Telefono: '3001234567' })) });
  STA.asignar(db, { agenteId: idA, cantidad: 23 });
  for (let i = 1; i <= 23; i++) STA.codificar(db, idA, num(i), { tipi: 'No contesta', obs: i === 1 ? OBS + '. Aut ' + AUT : 'Intento ' + i }, dia(i));
  // Inasistencia y Ordenamiento 3P: 22 y 3 registros. El 1, con esa observación; el 2 se regresa y lo gestiona otra asesora.
  for (const [mod, n] of [['ina', 22], ['ord', 3]]) {
    INA.cargar(db, mod, { archivo: 'vg.xlsx', columnas: COLS, por: 'prueba', filas: Array.from({ length: n }, (_, k) => fila(k + 1, k % 2 ? 'IMPEDANCIA' : 'AUDIOMETRIA', k % 3 ? 'EPS UNO' : 'EPS DOS')) });
    for (const id of [idA, idB]) INA.habilitarAsesora(db, mod, id, 'prueba');
    INA.asignar(db, mod, { agenteId: idA, cantidad: n });
    for (let i = 1; i <= n; i++) INA.codificar(db, mod, idA, idDe(mod, i), { tipi: 'No contesta', obs: i === 1 ? OBS : 'Intento ' + i + (i === 3 ? ', buzón' : '') }, dia(i));
    INA.regresar(db, mod, { ids: [idDe(mod, 2)], por: 'prueba' }); INA.asignar(db, mod, { agenteId: idB, cantidad: 1 });
    INA.codificar(db, mod, idB, idDe(mod, 2), { tipi: 'No contesta', obs: 'Segunda vez' }, new Date('2026-12-22T15:00:00Z'));
  }
});

test('el cliente recibe solo sus cinco datos, en las tres pestañas y en todas las páginas', async () => {
  for (const mod of ['sta', 'ina', 'ord']) {
    const numeros = [];
    for (let p = 1, de = 1; p <= de; p++) {
      const r = await ver(mod, 'cli', { pagina: p }); de = r.paginas;
      assert.deepEqual(Object.keys(r).sort(), ['casos', 'desde', 'encontrados', 'gestiones', 'lista', 'pagina', 'paginas']);
      assert.doesNotMatch(JSON.stringify(r), PRIVADO, mod);
      for (const c of r.lista) {
        assert.deepEqual([Object.keys(c), c.servicio], [['numero', 'servicio', 'gestiones'], 'AUDIOLOGÍA'], mod);
        for (const g of c.gestiones) assert.deepEqual(Object.keys(g), ['fecha', 'codificacion', 'observacion', 'suma'], mod);
        numeros.push(c.numero);
      }
    }
    assert.deepEqual([numeros.length, new Set(numeros).size], Array(2).fill({ sta: 23, ina: 22, ord: 3 }[mod]), mod);
    if (mod !== 'sta') assert.deepEqual(numeros.map(Number).sort((a, b) => a - b), db.prepare('SELECT id FROM inaord_casos WHERE modulo = ? ORDER BY id').pluck().all(mod), 'el N.º de registro, con el que se busca en el módulo');
  }
});

test('la observación: tapada para el cliente y Gerencia, completa para quien gestiona, y lo guardado no cambia', async () => {
  for (const mod of ['sta', 'ina', 'ord']) {
    const fin = mod === 'sta' ? '. Aut ' + AUT : ''; // el N.º de autorización del propio caso no se tapa
    for (const [u, esperado] of [['cli', TAPADA], ['ger', TAPADA], ['sup', OBS], ['admin', OBS]]) {
      const r = await ver(mod, u, { buscar: 'la hija' });
      assert.deepEqual([r.encontrados, r.lista[0].gestiones[0].observacion], [1, esperado + fin], mod + ' ' + u);
    }
    // Quien la recibe tapada tampoco averigua nada buscando; quien gestiona sí encuentra el caso.
    for (const q of ['43.567.890', '43567890', '300 123 4567', 'hija@correo.com', 'PRIVNOMBRE', 'PRIVASESORA', '3990001122', 'impedancia', 'eps uno']) assert.equal((await ver(mod, 'cli', { buscar: q })).encontrados, 0, mod + ' ' + q);
    assert.equal((await ver(mod, 'sup', { buscar: '43.567.890' })).encontrados, 1);
  }
  assert.equal(db.prepare('SELECT obs FROM sta_casos WHERE numero = ?').get(AUT).obs, OBS + '. Aut ' + AUT);
  assert.equal(db.prepare("SELECT obs FROM inaord_gestiones WHERE casoId = ? ORDER BY id").get(idDe('ina', 1)).obs, OBS);
  // Por su número sí encuentra el caso.
  assert.deepEqual((await ver('sta', 'cli', { buscar: AUT })).lista.map((c) => c.numero), [AUT]);
  const tres = (await ver('ord', 'cli', { buscar: 'BUZON' })).lista[0].numero;
  assert.equal(tres, String(idDe('ord', 3)));
  assert.ok((await ver('ord', 'cli', { buscar: tres + ' buzon' })).lista.some((c) => c.numero === tres));
});

test('Inasistencia y 3P: los casos suman la cifra que se tocó, con cualquier filtro; los exámenes suman lo mismo', async () => {
  for (const mod of ['ina', 'ord']) for (const f of [{}, { entidad: 'EPS DOS' }, { desde: '2026-12-05', hasta: '2026-12-12' }, { entidad: 'EPS UNO', desde: '2026-12-03' }, { asesor: String(idB) }]) {
    const u = f.asesor ? 'sup' : 'cli', tot = (await request(app).get('/api/orlant/totales/' + mod + '?' + new URLSearchParams(Object.assign({}, f, u === 'sup' ? { equipo: '1' } : {}))).set(H(T[u]))).body;
    const cod = tot.codificacion.find((c) => c.nombre === 'No contesta'), n = cod ? cod.especialidades.find((e) => e.nombre === 'AUDIOLOGÍA').gestiones : 0;
    assert.equal((await ver(mod, u, f)).gestiones, n, mod + ' ' + JSON.stringify(f));
    const e = await examenes(mod, u, f);
    assert.deepEqual([e.status, e.body.gestiones, e.body.lista.reduce((t, x) => t + x.n, 0)], [200, n, n]);
    assert.ok(e.body.lista.every((x, i, l) => Object.keys(x).join() === 'nombre,n' && (!i || l[i - 1].n >= x.n)), 'solo nombres y cantidades, de mayor a menor');
  }
  assert.deepEqual((await examenes('ina', 'cli', {})).body.lista, [{ nombre: 'AUDIOMETRIA', n: 11 }, { nombre: 'IMPEDANCIA', n: 11 }]);
  // Un registro que se regresó y volvió a gestionarse: se leen las dos gestiones y se sabe cuál suma.
  const dos = (await ver('ina', 'sup', { buscar: 'segunda vez' })).lista[0];
  assert.deepEqual([dos.cups, dos.entidad, dos.gestiones.map((g) => [g.asesora, g.observacion, g.suma])], ['IMPEDANCIA', 'EPS UNO', [['PRIVASESORA A', 'Intento 2', false], ['PRIVASESORA B', 'Segunda vez', true]]]);
});

test('nadie más: ni sin sesión, ni la asesora, ni otra campaña; y lo que llega mal se rechaza', async () => {
  for (const mod of ['sta', 'ina', 'ord']) {
    assert.equal((await pedir(mod, null)).status, 401);
    for (const u of ['a', 'supo', 'clio']) { const r = await pedir(mod, T[u]); assert.deepEqual([r.status, Object.keys(r.body)], [403, ['error']], mod + ' ' + u); }
    for (const mal of [{ pagina: 0 }, { pagina: '1' }, { desde: 'ayer' }, { buscar: 'x'.repeat(101) }, { buscar: ['x'] }, { entidad: { a: 1 } }, { codificacion: undefined }, { [GRUPO[mod]]: undefined }]) assert.equal((await pedir(mod, T.cli, cuerpo(mod, mal))).status, 400, mod + ' ' + JSON.stringify(mal).slice(0, 60));
  }
  for (const u of ['a', 'supo', 'clio']) assert.equal((await examenes('ina', u, {})).status, 403, u);
  for (const mod of ['otro', '__proto__', 'constructor']) assert.equal((await request(app).post('/api/orlant/totales/' + mod + '/casos-codificacion').set(H(T.cli)).send(cuerpo('ina'))).status, 404, mod);
  // El detalle por asesora no es del cliente ni de Gerencia: tampoco se averigua con el filtro.
  for (const u of ['cli', 'ger']) for (const mod of ['ina', 'ord']) {
    assert.equal((await pedir(mod, T[u], cuerpo(mod, { asesor: String(idA) }))).status, 403, mod + ' ' + u);
    assert.equal((await examenes(mod, u, { asesor: String(idA) })).status, 403);
  }
  assert.equal((await pedir('ina', T.cli)).headers['cache-control'], 'no-store');
});

test('el cliente solo consulta: no regresa casos, no asigna, no codifica y no descarga ni carga la base', async () => {
  const antes = JSON.stringify([db.prepare('SELECT numero, estado, agenteId FROM sta_casos ORDER BY numero').all(), db.prepare('SELECT id, estado, agenteId FROM inaord_casos ORDER BY id').all()]);
  const G = '/api/orlant/gestion/', S = '/api/orlant/sta/', id = idDe('ina', 1), carga = db.prepare('SELECT MAX(id) FROM sta_cargas').pluck().get(), cargaIna = db.prepare("SELECT MAX(id) FROM inaord_cargas WHERE modulo = 'ina'").pluck().get();
  for (const [m, u, b] of [['post', S + 'regresar', { numeros: [AUT] }], ['post', S + 'asignar', { agenteId: idA, cantidad: 1 }], ['post', S + 'casos/' + AUT + '/codificar', { tipi: 'No contesta' }], ['post', S + 'cargas', { filas: [] }], ['get', S + 'cargas'], ['get', S + 'cargas/' + carga + '/archivo'], ['get', S + 'casos/' + AUT + '/gestiones'],
    ['get', G + 'ina/estado'], ['post', G + 'ina/regresar', { ids: [id] }], ['post', G + 'ina/asignar', { agenteId: idA, cantidad: 1 }], ['post', G + 'ina/cargas', { filas: [] }], ['get', G + 'ina/cargas/' + cargaIna + '/archivo'], ['put', S + 'ver-gestiones-cliente', { abierto: false }]]) {
    const r = await request(app)[m](u).set(H(T.cli)).send(b);
    assert.ok([403, 404].includes(r.status), u + ' ' + r.status);
    assert.doesNotMatch(JSON.stringify(r.body), PRIVADO);
  }
  assert.equal(JSON.stringify([db.prepare('SELECT numero, estado, agenteId FROM sta_casos ORDER BY numero').all(), db.prepare('SELECT id, estado, agenteId FROM inaord_casos ORDER BY id').all()]), antes);
});

test('el interruptor: apagado, el cliente deja de verlo al instante en las tres pestañas y los demás siguen igual', async () => {
  const historial = () => db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_VER_GESTIONES_CLIENTE' ORDER BY id").pluck().all(), estado = async (u) => (await request(app).get('/api/orlant/sta/estado?vista=cliente').set(H(T[u]))).body.verGestiones;
  for (const u of ['sup', 'ger', 'cli', 'a']) assert.equal((await interruptor(u, false)).status, 403, u);
  for (const mal of [undefined, 'no', 0, null]) assert.equal((await interruptor('admin', mal)).status, 400);
  assert.deepEqual([(await hay('admin')).clienteVeGestiones, (await hay('sup')).clienteVeGestiones, (await hay('cli')).clienteVeGestiones], [true, undefined, undefined], 'solo lo ve quien lo cambia; empieza encendido');
  assert.deepEqual((await interruptor('admin', false)).body, { abierto: false });
  await interruptor('admin', false);
  assert.equal(historial().length, 1, 'repetirlo no llena el Historial');
  for (const mod of ['sta', 'ina', 'ord']) {
    const r = await pedir(mod, T.cli);
    assert.deepEqual([r.status, Object.keys(r.body)], [403, ['error']], mod);
    for (const u of ['admin', 'sup', 'ger']) assert.equal((await pedir(mod, T[u])).status, 200, mod + ' ' + u);
  }
  assert.deepEqual([await estado('cli'), (await hay('cli')).verGestiones, await estado('ger'), (await hay('ger')).verGestiones, (await hay('admin')).clienteVeGestiones], [false, false, true, true, false]);
  assert.equal((await examenes('ina', 'cli', {})).status, 200, 'los exámenes son totales: siguen');
  await interruptor('admin', true);
  assert.deepEqual([(await pedir('sta', T.cli)).status, (await pedir('ord', T.cli)).status, await estado('cli'), (await hay('cli')).verGestiones], [200, 200, true, true]);
  assert.deepEqual(historial(), ['Apagado: el cliente ya no puede abrir «Ver gestiones»', 'Encendido: el cliente puede abrir «Ver gestiones»']);
});

// ── La pantalla: los archivos de la página con un DOM mínimo ──
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...p), 'utf8');
Nodo.prototype.showModal = function () { this.setAttribute('open', ''); this.open = true; };
Nodo.prototype.close = function () { this.open = false; this.removeAttribute('open'); this.lanzar('close'); };
async function abrir(u, pestana, portapapeles) {
  const d = pagina(), pedidos = [], avisos = [], esperas = [];
  const w = { console, module: undefined, document: d, innerWidth: 1440, innerHeight: 900, addEventListener() {}, clearTimeout() {}, setTimeout: (f, ms) => esperas.push({ f, ms }), setImmediate, navigator: portapapeles ? { clipboard: { writeText: portapapeles } } : {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }), ResizeObserver: class { observe() {} }, showToast: (t, tipo) => avisos.push([t, tipo]),
    apiRequest: async (m, r, b) => { pedidos.push([m, r.split('?')[0], b]); const x = await request(app)[m.toLowerCase()]('/api' + r).set(H(T[u])).send(b); if (x.status !== 200) throw new Error(x.body.error); return x.body; } };
  w.window = w; vm.createContext(w);
  for (const f of ['esc.js', 'fecha-limites-logic.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-totales.js', 'orlant-nuevo.js']) vm.runInContext(leer('js', f), w, { filename: f });
  w.fechaLimitesHoyColombia = () => '2026-12-23';
  d.body.innerHTML = '<div id="on-overlay"><div id="on-modal"></div><div id="on-host"></div></div>';
  w.onAjustarAncho = () => {};
  w._onEventos(d.getElementById('on-host'));
  const H0 = await hay(u);
  vm.runInContext('Object.assign(_on, { abierto: true, seccion: "proactivas", pestana: "' + pestana + '", datos: null }); _on.sta.hay = true; _on.tot.hay = ' + JSON.stringify(H0) + '; onRender();', w);
  const $$ = (s) => d.getElementById('on-host').querySelectorAll(s), hasta = async (f, que) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), que || String(f)); };
  return { w, d, pedidos, avisos, esperas, $$, hasta, dlg: () => d.getElementById('on-sta-dlg'), abrirCod: async () => {
    const attr = pestana === 'sta' ? 'data-on-stacod' : 'data-tot-cod'; await hasta(() => $$('[' + attr + ']').length, 'cargó');
    $$('[' + attr + ']').find((b) => b.getAttribute(attr) === 'No contesta').click();
  } };
}
const COLUMNAS = { sta: ['N.º de autorización', 'Fecha', 'Servicio', 'Codificación', 'Observación'], ina: ['N.º de registro', 'Fecha', 'Especialidad', 'Codificación', 'Observación'], ord: ['N.º de registro', 'Fecha', 'Especialidad', 'Codificación', 'Observación'] };

test('pantalla del cliente: los botones y la ventana, con sus cinco columnas, en las tres pestañas', async () => {
  for (const [mod, segundo] of [['sta', 'Descripción CUPS'], ['ina', 'Ver exámenes'], ['ord', 'Ver órdenes']]) {
    const P = await abrir('cli', mod); await P.abrirCod();
    assert.deepEqual(P.$$('[data-on-staver]').map((b) => b.textContent), ['Ver gestiones', segundo], mod);
    assert.equal(P.$$('[data-on-gescli]').length + P.$$('[data-on-modulo]').length, 0, 'ni el interruptor ni el botón al módulo');
    P.$$('[data-on-staver]')[0].click();
    const dlg = P.dlg(); await P.hasta(() => dlg.querySelectorAll('tbody').length > 0);
    assert.equal(dlg.querySelector('h2').textContent, 'Ver gestiones');
    assert.match(dlg.querySelector('.on-modal-ctx').textContent, /^No contesta en AUDIOLOGÍA · /);
    assert.deepEqual(dlg.querySelectorAll('thead th').map((x) => x.textContent), COLUMNAS[mod]);
    assert.equal(dlg.querySelectorAll('tbody th').length, 0, 'sin CUPS, entidad ni asesora');
    const celdas = dlg.querySelector('tbody tr').querySelectorAll('td').map((x) => x.textContent);
    assert.ok(celdas.length === 5 && celdas[0].endsWith('Copiar') && /^\d\d\/12\/2026 \d\d:\d\d$/.test(celdas[1]) && celdas[2] === 'AUDIOLOGÍA', celdas.join(' | '));
    dlg.querySelector('#on-sta-dlg-q').value = 'la hija'; dlg.querySelector('#on-sta-dlg-q').lanzar('input');
    P.esperas.filter((x) => x.ms === 300).pop().f(); await P.hasta(() => dlg.querySelectorAll('tbody').length === 1);
    assert.ok(dlg.textContent.includes(TAPADA) && dlg.textContent.endsWith('salen como •••.'), 'y dice por qué hay •••');
    assert.doesNotMatch(dlg.textContent, PRIVADO);
    dlg.close(); assert.equal(dlg.innerHTML, '');
    assert.equal(P.d.activeElement.dataset.onStaver, 'ges', 'el foco vuelve al botón');
    // Los exámenes (u órdenes): nombres y cantidades.
    P.$$('[data-on-staver]')[1].click(); await P.hasta(() => dlg.querySelector('.on-sta-cups-total'));
    assert.equal(dlg.querySelector('h2').textContent, { sta: 'Descripción CUPS', ina: 'Exámenes', ord: 'Órdenes' }[mod]);
    assert.match(dlg.querySelector('#on-sta-dlg-est').textContent, { sta: /^2 descripciones en \d+ gestiones$/, ina: /^2 exámenes en 22 gestiones$/, ord: /^2 órdenes en 3 gestiones$/ }[mod]);
    assert.equal(P.pedidos.filter((x) => x[0] !== 'GET' && !x[1].endsWith('/casos-codificacion')).length, 0, 'solo consulta');
  }
});

test('pantalla de quien gestiona: con asesora, examen y entidad, y sus filtros viajan', async () => {
  const P = await abrir('sup', 'ina'); await P.abrirCod();
  const sel = P.$$('[data-tot-f="ag"]')[0]; sel.elegir(String(idB)); await P.hasta(() => !P.$$('.on-totales')[0].hasAttribute('aria-busy'));
  P.$$('[data-on-staver]')[0].click();
  const dlg = P.dlg(); await P.hasta(() => dlg.querySelectorAll('tbody').length > 0);
  assert.deepEqual(dlg.querySelectorAll('thead th').map((x) => x.textContent), ['N.º de registro', 'Fecha', 'Asesor', 'Codificación', 'Observación']);
  assert.deepEqual(JSON.parse(JSON.stringify(P.pedidos.filter((x) => x[0] === 'POST').pop().slice(1))), ['/orlant/totales/ina/casos-codificacion', { buscar: '', pagina: 1, codificacion: 'No contesta', especialidad: 'AUDIOLOGÍA', entidad: '', desde: '2026-12-01', hasta: '2026-12-31', asesor: String(idB) }]);
  assert.match(dlg.querySelector('.on-modal-ctx').textContent, / · Diciembre 2026 · PRIVASESORA B$/);
  assert.deepEqual(dlg.querySelectorAll('tbody tr').map((x) => x.textContent), ['1. IMPEDANCIAEPS UNO · 2 gestiones', idDe('ina', 2) + 'Copiar03/12/2026 10:00PRIVASESORA ANo contestaIntento 2', '22/12/2026 10:00PRIVASESORA BNo contestaSuma en esta cifraSegunda vez']);
  assert.equal(P.$$('[data-on-gescli]').length, 0, 'el interruptor es del administrador');
});

test('copiar el número: queda en el portapapeles y lo dice; si el navegador no deja, avisa', async () => {
  const copiado = [], P = await abrir('cli', 'sta', async (t) => { copiado.push(t); }); await P.abrirCod(); P.$$('[data-on-staver]')[0].click();
  const dlg = P.dlg(), est = () => dlg.querySelector('#on-sta-dlg-est').textContent; await P.hasta(() => dlg.querySelectorAll('tbody').length === 20);
  const [a, b] = dlg.querySelectorAll('[data-on-gescopiar]'), texto = est(), vuelta = () => new Promise((r) => setImmediate(r));
  assert.equal(a.getAttribute('aria-label'), 'Copiar el N.º de autorización ' + a.dataset.onGescopiar);
  a.click(); await vuelta(); assert.deepEqual([copiado, a.textContent, est()], [[a.dataset.onGescopiar], 'Copiado', 'Copiado: ' + a.dataset.onGescopiar]);
  b.click(); await vuelta(); // otro antes de que el primero vuelva a decir «Copiar»
  P.esperas.filter((x) => x.ms === 2500).forEach((x) => x.f());
  assert.deepEqual([a.textContent, b.textContent, est()], ['Copiar', 'Copiar', texto]);
  const Q = await abrir('cli', 'sta'); await Q.abrirCod(); Q.$$('[data-on-staver]')[0].click();
  await Q.hasta(() => Q.dlg().querySelectorAll('tbody').length === 20);
  const c = Q.dlg().querySelector('[data-on-gescopiar]'); c.click();
  assert.equal(Q.dlg().querySelector('#on-sta-dlg-est').textContent, 'No se pudo copiar solo: el número ' + c.dataset.onGescopiar + ' quedó seleccionado para copiarlo.');
});

test('el interruptor en pantalla: solo al administrador, en las tres pestañas; si falla, vuelve a como estaba', async () => {
  const P = await abrir('admin', 'sta'), casilla = () => P.$$('[data-on-gescli]')[0], marcada = () => P.w._on.tot.hay.clienteVeGestiones;
  const vista = () => { const c = casilla(); return c.checked === undefined ? c.hasAttribute('checked') : c.checked; }; // recién pintada, manda el atributo
  const tocar = async (si) => { casilla().checked = si; casilla().lanzar('change'); const n = P.avisos.length; await P.hasta(() => P.avisos.length > n); await new Promise((r) => setImmediate(r)); };
  assert.ok(vista() && casilla().getAttribute('role') === 'switch');
  await tocar(false);
  assert.deepEqual([marcada(), vista(), P.avisos.pop()[0], (await pedir('ina', T.cli)).status], [false, false, 'Listo: el cliente ya no puede abrir «Ver gestiones»', 403]);
  for (const k of ['ina', 'ord']) { P.$$('[data-on-pestana="' + k + '"]')[0].click(); assert.ok(casilla() && !vista(), k + ': el mismo interruptor'); }
  P.$$('[data-on-pestana="correo"]')[0].click(); assert.equal(casilla(), undefined, 'Gestión correo no tiene «Ver gestiones»');
  P.$$('[data-on-pestana="sta"]')[0].click();
  // Con el interruptor apagado, el cliente no ve el botón y sí los exámenes.
  const C = await abrir('cli', 'ina'); await C.abrirCod();
  assert.deepEqual(C.$$('[data-on-staver]').map((b) => b.textContent), ['Ver exámenes']);
  const S = await abrir('cli', 'sta'); await S.abrirCod();
  assert.deepEqual(S.$$('[data-on-staver]').map((b) => b.textContent), ['Descripción CUPS']);
  const real = P.w.apiRequest; P.w.apiRequest = () => Promise.reject(new Error('Sin conexión'));
  await tocar(true);
  assert.deepEqual([marcada(), vista(), P.avisos.pop()], [false, false, ['No se pudo cambiar: Sin conexión', 'error']]);
  P.w.apiRequest = real; await tocar(true);
  assert.deepEqual([marcada(), vista(), (await pedir('ina', T.cli)).status], [true, true, 200]);
});
