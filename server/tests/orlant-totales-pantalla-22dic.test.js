// orlant-totales-pantalla-22dic.test.js — lo que el CLIENTE ve de Inasistencia, Ordenamiento 3P y Gestión correo de ORLANT (pedido
// de Edwin, 22/12/2026), en los dos tableros. Los archivos de la página corren completos, con un DOM mínimo, contra las rutas reales:
//  - en el ORLANT nuevo, una sola entrada del menú, «STA y gestiones proactivas», con una pestaña por módulo (pedido de Edwin, 23/12);
//  - en el de siempre, la pestaña de la STA lleva ese nombre y una subpestaña por cada módulo con datos; sin datos todo se ve como antes;
//  - las cifras son las del servidor, y en la página no aparece ningún paciente, médico, observación ni asesora;
//  - una respuesta que llega tarde no pisa a la última, y un fallo se puede reintentar.
// Datos INVENTADOS. Lo que no debe verse lleva una marca propia (PRIV…).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { pagina } = require('./dom-minimo');
const INA = require('../orlant-inaord');
const CORREO = require('../orlant-correo');

const PUB = path.join(__dirname, '..', '..', 'public'), leer = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');
const PAGINA = ['esc.js', 'fecha-limites-logic.js', 'gd-menu-lateral.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-totales.js', 'orlant-nuevo.js', 'orlant-sta-dashboard.js'];
const MALO = '<img src=x onerror=alert(1)>';
const vuelta = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
let cli, idA;

// La página con sus archivos. `pedir(ruta)`: lo que responde cada petición. «Hoy» es siempre el 22/12/2026.
function abrir(pedir) {
  const d = pagina(), pedidos = [], observados = [];
  const w = { console, setTimeout, clearTimeout, setImmediate, module: undefined, document: d, innerWidth: 1440, innerHeight: 900, addEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }), ResizeObserver: class { constructor(f) { observados.push(f); } observe() {} },
    apiRequest: (m, u) => { pedidos.push(m + ' ' + u); return pedir(u); } };
  w.window = w;
  vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer('js', f), w, { filename: f });
  w.fechaLimitesHoyColombia = () => '2026-12-22';
  return { w, d, pedidos, observados };
}
// Con el servidor de verdad, como el cliente.
const real = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + cli }); if (r.status !== 200) throw new Error(r.body.error); return r.body; };
// Un módulo ya puesto en la página, con su primera respuesta.
async function montar(mod, pedir = real) {
  const P = abrir(pedir), app1 = P.w.totCrear(mod);
  P.d.body.appendChild(app1.el); app1.mostrar();
  const listo = async () => { for (let i = 0; i < 400 && app1.el.hasAttribute('aria-busy'); i++) await new Promise((r) => setTimeout(r, 5)); };
  await listo();
  return Object.assign(P, { app1, el: app1.el, listo, $: (s) => app1.el.querySelector(s), kpis: () => app1.el.querySelectorAll('.on-kpi').map((k) => k.textContent) });
}
const numero = (t) => Number(t.replace(/[^\d,]/g, '').replace(',', '.'));

const COLS = ['PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'APELLIDO1', 'CELULAR', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'MEDNOM', 'NOMBRE_ENTIDAD', 'ESPNOM', 'CODIGO_SEDE'];
const fila = (n, ent, esp, sede) => ['CC', String(98000000 + n), 'PRIVNOMBRE', 'PRIVAPELLIDO', '3990001122', '2026-12-0' + (1 + n % 9) + ' 08:00:00', 'C' + n, 'PRIVEXAMEN', 'PRIVMEDICO', ent, esp, sede];
const casoDe = (n, mod) => db.prepare('SELECT id FROM inaord_casos WHERE modulo = ? AND documento = ?').get(mod, String(98000000 + n)).id;
const codificar = (mod, n, tipi, citas, fecha) => INA.codificar(db, mod, idA, casoDe(n, mod), { tipi, obs: 'PRIVOBSERVACION', citas }, new Date(fecha));

before(async () => {
  const crear = (user, nombre, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
  crear('totp_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  idA = crear('totp_a', 'PRIVASESORA', 'ASESOR', {}, 'ORLANT');
  cli = await tokenFor('totp_cli', 'Clave#2026x');
});

// Una respuesta como la del servidor, para mirar solo la pantalla.
const D = (mas) => Object.assign({ modulo: 'ina', nombre: 'Inasistencia', hoy: '2026-12-22', festivos: ['2026-12-08'], entidades: ['EPS UNO', MALO], especialidades: ['AUDIOLOGÍA'], meses: [{ mes: '2026-12', gestiones: 6 }, { mes: '2026-11', gestiones: 1 }],
  resumen: { registros: 20, gestiones: 6, agendas: 3, pendientes: 4, sinAsignar: 10 }, dias: [{ dia: '2026-12-03', gestiones: 2, agendas: 1 }, { dia: '2026-12-05', gestiones: 1, agendas: 0 }, { dia: '2026-12-09', gestiones: 3, agendas: 2 }],
  codificacion: [{ nombre: 'No contesta', gestiones: 4, agendas: 0, especialidades: [{ nombre: 'AUDIOLOGÍA', gestiones: 4 }] }, { nombre: 'Reagendado', gestiones: 2, agendas: 3, especialidades: [{ nombre: 'AUDIOLOGÍA', gestiones: 2 }] }],
  porEspecialidad: [{ nombre: 'AUDIOLOGÍA', gestiones: 6, agendas: 3 }], porEntidad: [{ nombre: 'EPS UNO', gestiones: 5, agendas: 3 }, { nombre: MALO, gestiones: 1, agendas: 0 }],
  base: { especialidad: [{ nombre: 'AUDIOLOGÍA', partes: [6, 4, 10] }], entidad: [{ nombre: 'EPS UNO', partes: [6, 4, 10] }], sede: [{ nombre: '1', partes: [6, 4, 5] }, { nombre: '(vacío)', partes: [0, 0, 5] }] } }, mas);

const NOMBRE = 'STA y gestiones proactivas'; // el nombre que pidió Edwin el 23/12
test('ORLANT de siempre: cada subpestaña sale cuando su módulo tiene datos; con alguna, el nombre nuevo', () => {
  const { w } = abrir(() => new Promise(() => {}));
  const ver = (sta, hay) => { const l = w.totSubpestanas(sta, hay); return [l.map((x) => x[0]).join(','), w.totNombre(l, 'STA')]; };
  assert.deepEqual(ver(true, { ina: true, ord: true, correo: true }), ['sta,ina,ord', NOMBRE]);
  assert.deepEqual(ver(true, { ina: true, ord: false }), ['sta,ina', NOMBRE]);
  assert.deepEqual(ver(true, { ina: false, ord: true }), ['sta,ord', NOMBRE]);
  assert.deepEqual(ver(false, { ina: true }), ['ina', NOMBRE]);
  for (const nada of [null, {}, { ina: false, ord: false, correo: true }]) assert.deepEqual(ver(true, nada), ['sta', 'STA'], 'sin datos, el nombre de siempre');
  assert.deepEqual(ver(null, null), ['', 'STA'], 'mientras no responde');
});

test('ORLANT nuevo: una sola entrada del menú y una pestaña por módulo, por permiso y no por datos; el botón al módulo, solo para quien gestiona', () => {
  const { w } = abrir(() => new Promise(() => {}));
  const menu = () => [...vm.runInContext('_onVisibles().map(_onMenuItemHtml).join("")', w).matchAll(/data-on-seccion="(\w+)"[^>]*>.*?<span>([^<]*)<\/span><\/button>/g)].map((m) => m[1] + ':' + m[2]).slice(5);
  const poner = (sta, tot, pestana = 'sta') => vm.runInContext('Object.assign(_on, { seccion: "proactivas", pestana: ' + JSON.stringify(pestana) + ' }); _on.sta.hay = ' + JSON.stringify(sta) + '; _on.tot.hay = ' + JSON.stringify(tot) + ';', w);
  const pestanas = () => [...w.onPestanasHtml(w.onPestanaAbierta()).matchAll(/data-on-pestana="(\w+)" aria-selected="(\w+)"[^>]*>([^<]*)</g)].map((m) => m[1] + ':' + m[3] + (m[2] === 'true' ? '*' : ''));
  const html = (k) => w.onModuloHtml(k), VACIA = 'Aún no hay base cargada', UNA = ['proactivas:' + NOMBRE], CUATRO = ['sta:STA*', 'ina:Inasistencia', 'ord:Ordenamiento 3P', 'correo:Gestión correo'];
  poner(true, { ina: true, ord: true, correo: true });
  assert.deepEqual([menu(), pestanas()], [UNA, CUATRO]);
  assert.equal(html('sta'), w.onStaHtml(), 'la STA de siempre');
  for (const k of ['ina', 'ord', 'correo']) assert.equal(html(k), '<div id="on-tot"></div>', 'el cliente: sus totales, sin botón');
  poner('vacia', { ina: false, ord: false, correo: false, gestor: true });
  assert.deepEqual([menu(), pestanas()], [UNA, CUATRO], 'sin datos también salen');
  for (const [k, n] of [['sta', 'STA'], ['ina', 'Inasistencia'], ['ord', 'Ordenamiento 3P'], ['correo', 'Gestión correo']]) {
    assert.ok(html(k).includes('<h3>' + VACIA + '</h3>') && !html(k).includes('on-tot"'), k);
    assert.ok(html(k).includes('data-on-modulo="' + k + '">Ir a ' + n + '</button>'), 'el botón de quien gestiona');
  }
  // Cada quien ve sus pestañas; si no puede ver la elegida, queda en la primera que sí.
  poner(true, {}, 'correo');
  assert.deepEqual([menu(), pestanas()], [UNA, ['sta:STA*']], 'solo la STA');
  poner(false, { correo: true });
  assert.deepEqual([menu(), pestanas()], [UNA, ['correo:Gestión correo*']], 'solo correo');
  poner(null, null);
  assert.deepEqual(menu(), [], 'mientras no responde');
  for (const k of ['sta', 'ina', 'ord', 'correo']) assert.ok(/Cargando/.test(html(k)) && !html(k).includes(VACIA), 'ni dice que no hay base');
  poner(false, {});
  assert.deepEqual(menu(), [], 'sin permiso (403)');
  // Los tableros básicos (Infondo, Clínica Bivett) no la piden ni la muestran.
  assert.equal(vm.runInContext('Object.keys(ON_CAMPANAS).filter(function (c) { return ON_CAMPANAS[c].secciones.indexOf("proactivas") !== -1; }).join()', w), 'ORLANT');
});

test('ORLANT nuevo: al tocar una pestaña se ve su módulo, con el foco en ella; volver a una no la pide otra vez', async () => {
  const P = abrir((u) => Promise.resolve(u.startsWith('/orlant/totales/correo') ? new Promise(() => {}) : D(u.includes('/ord') ? { nombre: 'Ordenamiento 3P' } : {})));
  P.d.body.innerHTML = '<div id="on-overlay"><div id="on-modal"></div><div id="on-host"></div></div>';
  const $ = (s) => P.d.querySelector(s), panel = () => $('#on-pest-panel');
  P.w._onEventos(P.d.getElementById('on-host'));
  vm.runInContext('Object.assign(_on, { abierto: true, seccion: "proactivas", datos: null }); _on.sta.hay = "vacia"; _on.tot.hay = { ina: true, ord: true, correo: true }; onRender();', P.w);
  assert.ok($('#on-h2').textContent === NOMBRE && panel().textContent.includes('Aún no hay base cargada'));
  for (const k of ['ina', 'ord', 'correo', 'ina']) {
    const b = $('[data-on-pestana="' + k + '"]'); b.focus(); b.click(); await vuelta();
    const abierta = $('.on-pest [aria-selected="true"]');
    assert.deepEqual([abierta.dataset.onPestana, P.d.activeElement === abierta, abierta.getAttribute('aria-controls'), panel().getAttribute('role'), panel().getAttribute('aria-labelledby')], [k, true, panel().id, 'tabpanel', abierta.id]);
    assert.equal(panel().querySelectorAll('.on-totales').length, 1, 'un módulo a la vez');
  }
  assert.deepEqual(P.pedidos.map((x) => x.split('/totales/')[1].split('?')[0]), ['ina', 'ord', 'correo']);
  assert.deepEqual(P.d.querySelectorAll('.on-pest button').map((b) => b.textContent), ['STA', 'Inasistencia', 'Ordenamiento 3P', 'Gestión correo']);
});

test('ORLANT de siempre: la pestaña toma el nombre nuevo con su ícono de siempre, y sale aunque la STA esté vacía', async () => {
  const destapar = async (sta, tot) => {
    const { w } = abrir((u) => Promise.resolve(u === '/orlant/sta/hay' ? { hay: sta } : tot));
    const tabs = [{ key: 'inasistencia', label: 'Inasistencia' }, { key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true }];
    await w.staResumenDestapar(tabs);
    return [tabs[1].oculta, tabs[1].label, w.gdMenuIcono(tabs[1].label), tabs[0].label];
  };
  assert.deepEqual(await destapar(true, { ina: true, ord: true, correo: true }), [false, NOMBRE, 'i-punto', 'Inasistencia']);
  assert.deepEqual(await destapar(true, { ina: false, ord: false, correo: true }), [false, 'Gestión de la base STA', 'i-punto', 'Inasistencia'], 'Gestión correo no va en esta pestaña');
  assert.deepEqual(await destapar(false, { ina: false, ord: true, correo: false }), [false, NOMBRE, 'i-punto', 'Inasistencia']);
  assert.deepEqual(await destapar(false, { ina: false, ord: false, correo: true }), [true, 'Gestión de la base STA', 'i-punto', 'Inasistencia'], 'sigue oculta');
  assert.equal(abrir(() => 0).w.gdMenuIcono('Inasistencia'), 'i-ban', 'la otra pestaña conserva el suyo');
});

test('ORLANT de siempre: una subpestaña a la vez; la STA se monta una sola vez y las otras conservan lo que se eligió', async () => {
  const P = abrir((u) => Promise.resolve(u === '/orlant/sta/hay' ? { hay: true } : u === '/orlant/totales/hay' ? { ina: true, ord: true } : D(u.includes('/ord') ? { nombre: 'Ordenamiento 3P' } : {})));
  let montadas = 0; P.w.staCrearApp = () => {}; P.w.staMontarCliente = async (c) => { montadas++; c.innerHTML = '<p>La STA de siempre</p>'; };
  P.d.body.innerHTML = '<div id="gd-p3"></div>';
  const host = P.d.getElementById('gd-p3'), tabs = [{ key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true }];
  await P.w.staResumenDestapar(tabs);
  await P.w._staResumenRenderPanel({ titulo: 'Gestión de la base STA' }, 3);
  const boton = (s) => host.querySelector('[data-sta-sub="' + s + '"]'), deSta = host.querySelector('.sta-res-de-sta'), deTot = host.querySelector('.sta-res-de-tot');
  assert.deepEqual(host.querySelectorAll('[data-sta-sub]').map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')), ['STA*', 'Inasistencia', 'Ordenamiento 3P']);
  assert.deepEqual([montadas, deSta.hidden, deTot.hidden, deSta.textContent], [1, false, true, 'La STA de siempre']);
  assert.ok(!P.pedidos.some((x) => /totales\/(ina|ord)/.test(x)), 'los totales se piden al entrar');
  boton('ina').click(); await vuelta();
  assert.deepEqual([deSta.hidden, deTot.hidden, boton('ina').classList.contains('on'), boton('sta').classList.contains('on')], [true, false, true, false]);
  deTot.querySelector('[data-tot-f="ent"]').elegir('EPS UNO'); await vuelta();
  boton('ord').click(); await vuelta();
  assert.equal(deTot.querySelectorAll('.on-totales').length, 1, 'una a la vez');
  boton('sta').click(); boton('ina').click(); await vuelta();
  assert.equal(montadas, 1, 'la STA no se vuelve a montar');
  assert.equal(deTot.querySelector('[data-tot-f="ent"]').value, 'EPS UNO', 'el filtro elegido sigue');
  assert.deepEqual(P.pedidos.filter((x) => /totales\/(ina|ord)/.test(x)).map((x) => decodeURIComponent(x.split('totales/')[1])),
    ['ina?desde=2026-12-01&hasta=2026-12-31', 'ina?entidad=EPS UNO&desde=2026-12-01&hasta=2026-12-31', 'ord?desde=2026-12-01&hasta=2026-12-31'], 'volver a una subpestaña no pregunta otra vez');
  // Sin Inasistencia ni 3P, el panel es el de siempre: sin barra.
  const Q = abrir((u) => Promise.resolve(u === '/orlant/sta/hay' ? { hay: true } : {}));
  Q.w.staCrearApp = () => {}; Q.w.staMontarCliente = async (c) => { c.innerHTML = '<p>La STA de siempre</p>'; };
  Q.d.body.innerHTML = '<div id="gd-p3"></div>';
  await Q.w.staResumenDestapar([{ key: 'sta_gestion', label: 'Gestión de la base STA' }]);
  await Q.w._staResumenRenderPanel({ titulo: 'Gestión de la base STA' }, 3);
  assert.deepEqual([Q.d.querySelectorAll('.gd-subtabs').length, Q.d.getElementById('gd-p3').textContent], [0, 'La STA de siempre']);
});

test('con el servidor real, entrando como cliente: las cifras del mes, los filtros y nada personal en la página', async () => {
  const base = [fila(1, 'EPS UNO', 'AUDIOLOGÍA', '1'), fila(2, 'EPS UNO', 'AUDIOLOGÍA', '1'), fila(3, 'EPS DOS ' + MALO, 'NUTRICIÓN', '2'), fila(4, 'EPS DOS ' + MALO, 'NUTRICIÓN', '2'), fila(5, 'EPS UNO', 'NUTRICIÓN', '2'), fila(6, 'EPS UNO', 'AUDIOLOGÍA', '')];
  for (const mod of ['ina', 'ord']) {
    INA.cargar(db, mod, { archivo: 'PRIVARCHIVO.xlsx', columnas: COLS, filas: base, por: 'prueba' });
    INA.habilitarAsesora(db, mod, idA, 'prueba');
    INA.asignar(db, mod, { agenteId: idA, cantidad: 5 });
  }
  const bien = INA.MODULOS.ina.efectivas[0];
  codificar('ina', 1, bien, 2, '2026-12-10T15:00:00Z'); codificar('ina', 2, 'No contesta', undefined, '2026-12-10T16:00:00Z');
  codificar('ina', 3, bien, 1, '2026-12-11T15:00:00Z'); codificar('ina', 4, 'No contesta', undefined, '2026-11-20T15:00:00Z');
  codificar('ord', 1, INA.MODULOS.ord.efectivas[0], 4, '2026-12-15T15:00:00Z');

  const P = await montar('ina');
  const valores = () => P.el.querySelectorAll('.on-kpi-val').map((x) => x.textContent);
  assert.deepEqual(P.pedidos, ['GET /orlant/totales/ina?desde=2026-12-01&hasta=2026-12-31'], 'abre en el mes en curso');
  assert.deepEqual(valores(), ['3', '3', '100,0 %', '1', '1'], 'gestionados, agendas, efectividad, pendientes en bandejas y sin asignar');
  assert.equal(P.$('[role="status"]').textContent, 'Inasistencia: 3 gestionados y 3 agendas', 'lo anuncia el lector de pantalla');
  assert.deepEqual(P.$('[data-tot-f="mes"]').querySelectorAll('option').map((o) => o.valor), ['', '2026-12', '2026-11', 'fechas']);
  // Las cifras de la página son las que manda el servidor, con cada filtro.
  const servidor = async () => { const r = await real(P.pedidos[P.pedidos.length - 1].slice(4)); return [r.resumen.gestiones, r.resumen.agendas, r.resumen.pendientes, r.resumen.sinAsignar]; };
  const pantalla = () => { const v = valores().map(numero); return [v[0], v[1], v[3], v[4]]; };
  for (const [k, v, pide, cifras] of [['ent', 'EPS UNO', '?entidad=EPS%20UNO&desde=2026-12-01&hasta=2026-12-31', [2, 2, 1, 1]], ['esp', 'AUDIOLOGÍA', '?entidad=EPS%20UNO&especialidad=AUDIOLOG%C3%8DA&desde=2026-12-01&hasta=2026-12-31', [2, 2, 0, 1]],
    ['mes', '2026-11', '?entidad=EPS%20UNO&especialidad=AUDIOLOG%C3%8DA&desde=2026-11-01&hasta=2026-11-30', [0, 0, 0, 1]], ['mes', '', '?entidad=EPS%20UNO&especialidad=AUDIOLOG%C3%8DA', [2, 2, 0, 1]], ['desde', '2026-12-10', '?entidad=EPS%20UNO&especialidad=AUDIOLOG%C3%8DA&desde=2026-12-10', [2, 2, 0, 1]]]) {
    P.$('[data-tot-f="' + k + '"]').elegir(v); await P.listo();
    assert.equal(P.pedidos[P.pedidos.length - 1], 'GET /orlant/totales/ina' + pide);
    assert.deepEqual(pantalla(), cifras, k + ' = ' + v);
    assert.deepEqual(await servidor(), cifras, 'las del servidor');
  }
  assert.equal(P.$('[data-tot-f="mes"]').value, 'fechas', '«Mes» dice que ya no es un mes');
  P.$('[data-tot-accion="limpiar"]').click(); await P.listo();
  assert.deepEqual([valores()[0], P.$('[data-tot-f="ent"]').value, P.$('[data-tot-f="mes"]').value, P.$('[data-tot-f="desde"]').value], ['3', '', '2026-12', '2026-12-01']);

  const O = await montar('ord'), html = P.el.querySelector('.on-tot-filtros').innerHTML + P.$('.on-tot-cuerpo').innerHTML + O.$('.on-tot-filtros').innerHTML + O.$('.on-tot-cuerpo').innerHTML;
  assert.deepEqual(O.el.querySelectorAll('.on-kpi-val').map((x) => x.textContent), ['1', '4', '400,0 %', '4', '1'], 'Ordenamiento 3P, lo suyo');
  assert.doesNotMatch(html, /PRIV|9800000|3990001122/i, 'ni paciente, ni contacto, ni médico, ni observación, ni asesora');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;') && !html.includes(MALO), 'el texto de la base no se vuelve HTML');
  assert.equal(P.el.querySelectorAll('img').length, 0);
});

test('una respuesta que llega tarde no pisa a la última; si algo falla, se dice y se puede reintentar', async () => {
  const esperan = [];
  const P = abrir((u) => new Promise((ok, mal) => esperan.push({ u, ok, mal }))), a = P.w.totCrear('ina');
  P.d.body.appendChild(a.el); a.mostrar();
  const cuerpo = () => a.el.querySelector('.on-tot-cuerpo').textContent, gestionados = () => a.el.querySelector('.on-kpi-val').textContent;
  assert.match(cuerpo(), /Cargando Inasistencia…/);
  a.mostrar();
  assert.equal(esperan.length, 1, 'volver a mostrarla mientras carga no pregunta otra vez');
  esperan[0].ok(D()); await vuelta();
  assert.equal(gestionados(), '6');
  a.el.querySelector('[data-tot-f="ent"]').elegir('EPS UNO'); a.el.querySelector('[data-tot-f="ent"]').elegir('');
  assert.equal(a.el.getAttribute('aria-busy'), 'true');
  esperan[2].ok(D({ resumen: { registros: 20, gestiones: 9, agendas: 1, pendientes: 0, sinAsignar: 11 } })); await vuelta();
  esperan[1].ok(D({ resumen: { registros: 1, gestiones: 1, agendas: 1, pendientes: 0, sinAsignar: 0 } })); await vuelta();
  assert.deepEqual([gestionados(), a.el.hasAttribute('aria-busy')], ['9', false], 'queda la del último filtro');
  a.el.querySelector('[data-tot-f="esp"]').elegir('AUDIOLOGÍA'); esperan[3].mal(new Error('Sin conexión ' + MALO)); await vuelta();
  const aviso = a.el.querySelector('[role="alert"]');
  assert.equal(aviso.querySelector('p').textContent, 'No se pudieron leer los totales de Inasistencia: Sin conexión ' + MALO);
  assert.equal(a.el.querySelectorAll('img, .on-kpi').length, 0, 'ni HTML del error ni cifras de otro filtro');
  a.el.querySelector('[data-tot-accion="reintentar"]').click(); esperan[4].ok(D()); await vuelta();
  assert.deepEqual([esperan[4].u, gestionados()], [esperan[3].u, '6'], 'reintenta con los mismos filtros');
});

test('los filtros no se repintan al cambiar uno: lo que se está escribiendo no se pierde, y un año a medias no pregunta', async () => {
  const P = await montar('ina', () => Promise.resolve(D()));
  const desde = P.$('[data-tot-f="desde"]');
  for (const v of ['0002-12-05', '0020-12-05', '0202-12-05']) desde.elegir(v);
  await vuelta();
  assert.equal(P.pedidos.length, 1);
  desde.elegir('2026-12-05'); await P.listo();
  assert.equal(P.pedidos[1], 'GET /orlant/totales/ina?desde=2026-12-05&hasta=2026-12-31');
  assert.equal(P.$('[data-tot-f="desde"]'), desde, 'es el mismo campo: el foco sigue donde estaba');
  P.$('[data-tot-f="mes"]').elegir('fechas'); await vuelta();
  assert.equal(P.pedidos.length, 2, '«Por fechas» solo es un rótulo');
});

test('las tarjetas, «Por mes» y las codificaciones cambian lo que se ve sin volver a pedir, y el foco no se pierde', async () => {
  const P = await montar('ina', () => Promise.resolve(D()));
  const titulo = () => P.el.querySelectorAll('h3')[0].textContent;
  assert.deepEqual([titulo(), P.$('[data-tot-met="n"]').getAttribute('aria-pressed')], ['Gestiones por día', 'true']);
  const tocar = (s) => { const b = P.$(s); b.focus(); b.click(); return P.d.activeElement; };
  assert.equal(tocar('[data-tot-met="citas"]').dataset.totMet, 'citas');
  assert.equal(titulo(), 'Agendas por día');
  assert.equal(tocar('[data-tot-per="mes"]').dataset.totPer, 'mes');
  assert.equal(titulo(), 'Agendas por mes');
  const cod = tocar('[data-tot-cod="No contesta"]');
  assert.deepEqual([cod.dataset.totCod, cod.getAttribute('aria-expanded')], ['No contesta', 'true']);
  assert.ok(P.d.getElementById(cod.getAttribute('aria-controls')).textContent.includes('AUDIOLOGÍA'), 'se abren sus especialidades');
  assert.equal(tocar('[data-tot-cod="No contesta"]').getAttribute('aria-expanded'), 'false', 'y se cierran');
  // Tocar una porción de la torta abre la misma que su fila.
  P.$('.on-sta-torta [data-on-pi="1"]').click();
  assert.deepEqual([P.$('[data-tot-cod="Reagendado"]').getAttribute('aria-expanded'), P.d.activeElement.dataset.totCod], ['true', 'Reagendado']);
  assert.equal(P.pedidos.length, 1, 'todo con lo que ya llegó');
  // Si cambia el ancho de la tarjeta (el menú, girar el teléfono), se vuelve a dibujar.
  let pintadas = 0; const c = P.$('.on-tot-cuerpo'), set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(c), 'innerHTML');
  Object.defineProperty(c, 'innerHTML', { configurable: true, get() { return set.get.call(this); }, set(v) { pintadas++; set.set.call(this, v); } });
  P.el.clientWidth = 700; P.observados[0]();
  assert.equal(pintadas, 1);
  P.el.clientWidth = 712; P.observados[0]();
  assert.equal(pintadas, 1, 'una diferencia chica, no');
});

test('la gráfica por día: hasta hoy, solo días hábiles; lo del sábado se suma al lunes y el resto va en cero', async () => {
  const P = await montar('ina', () => Promise.resolve(D({ hoy: '2026-12-10' })));
  const dias = () => P.el.querySelectorAll('.on-main-serie [data-tip], .on-chart-card [data-tip]').map((x) => x.getAttribute('data-tip').replace(/<br>/g, ' ').replace(/<[^>]*>/g, ''));
  // 22/12/2026 (Edwin y Jairo): ni sábados, ni domingos, ni el festivo del 8/12. La gestión del sábado 5 va en el lunes 7.
  assert.deepEqual([...new Set(dias())], [[1, 'mar'], [2, 'mié'], [3, 'jue', 2, 1], [4, 'vie'], [7, 'lun', 1], [9, 'mié', 3, 2], [10, 'jue']].map(([d, s, n, a]) => s + ' ' + d + '/12 ● Gestiones: ' + (n || 0) + ' Agendas: ' + (a || 0)));
  assert.ok(P.$('.on-chart-card .on-note').textContent.includes('Lo gestionado en fin de semana o festivo se suma al siguiente día hábil'), 'y lo dice debajo');
});

test('Gestión correo: por día, semana y mes; con un solo mes, sin «Promedio por mes»', async () => {
  CORREO.activar(db, { id: idA, activo: true, por: 'prueba' });
  const campos = CORREO.config(db).campos.filter((c) => c.opciones.length), valores = Object.fromEntries(campos.map((c) => [c.id, c.opciones[0]]));
  for (const [n, f] of [[3, '2026-12-10T15:00:00Z'], [2, '2026-12-10T16:00:00Z'], [4, '2026-12-14T15:00:00Z'], [1, '2026-11-20T15:00:00Z']]) CORREO.registrar(db, { id: idA, nombre: 'PRIVASESORA', etiqueta: 'prueba' }, { cantidad: n, valores, obs: 'PRIVOBSERVACION' }, new Date(f));
  const P = await montar('correo');
  const kpis = () => P.el.querySelectorAll('.on-kpi').map((k) => k.querySelector('.on-kpi-lbl').textContent + ' ' + k.querySelector('.on-kpi-val').textContent);
  assert.deepEqual(P.pedidos, ['GET /orlant/totales/correo?meses=2026-12']);
  // Los promedios son los del servidor: cuentan todos los días hábiles del periodo hasta hoy, también los que no tuvieron correos.
  const dec = (n) => n.toLocaleString('es-CO', { maximumFractionDigits: 1 }), dic = await real('/orlant/totales/correo?meses=2026-12'), todo = await real('/orlant/totales/correo');
  assert.deepEqual(kpis(), ['Correos gestionados 9', 'Promedio por día hábil ' + dec(dic.promedioDia), 'Promedio por semana ' + dec(dic.promedioSemana), 'Día con más correos 5']);
  assert.ok(P.$('.on-kpis').textContent.includes('Correos ÷ ' + dic.porDia.length + ' días hábiles') && dic.porDia.length >= 15, 'y dice entre cuántos días divide');
  P.$('[data-tot-f="mes"]').elegir(''); await P.listo();
  assert.equal(P.pedidos[1], 'GET /orlant/totales/correo', 'todos los meses');
  assert.deepEqual(kpis(), ['Correos gestionados 10', 'Promedio por día hábil ' + dec(todo.promedioDia), 'Promedio por semana ' + dec(todo.promedioSemana), 'Promedio por mes ' + dec(todo.promedioMes), 'Día con más correos 5']);
  const tips = () => [...new Set(P.el.querySelectorAll('.on-chart-card [data-tip]').map((x) => x.getAttribute('data-tip').replace(/<br>/g, ' ').replace(/<[^>]*>/g, '')))].filter((x) => !x.endsWith(': 0'));
  assert.deepEqual(tips(), ['vie 20/11 Correos: 1', 'jue 10/12 Correos: 5', 'lun 14/12 Correos: 4']);
  P.$('[data-tot-per="semana"]').click();
  assert.deepEqual(tips(), ['Semana del 16/11/2026 Correos: 1', 'Semana del 07/12/2026 Correos: 5', 'Semana del 14/12/2026 Correos: 4']);
  P.$('[data-tot-per="mes"]').click();
  assert.deepEqual(tips(), ['Noviembre 2026 Correos: 1', 'Diciembre 2026 Correos: 9']);
  assert.equal(P.pedidos.length, 2, 'agrupar no pide nada');
  assert.doesNotMatch(P.$('.on-tot-cuerpo').innerHTML, /PRIV/, 'ni asesoras ni observaciones');
  P.$('[data-tot-f="mes"]').elegir('2026-11'); await P.listo();
  assert.equal(P.$('[data-tot-f="mes"]').value, '2026-11');
  assert.equal(kpis()[0], 'Correos gestionados 1');
});

test('«Exportar» del ORLANT de siempre lleva las mismas cifras; si un módulo falla, lo dice', async () => {
  const P = abrir((u) => (u === '/orlant/sta/hay' ? Promise.resolve({ hay: false }) : u === '/orlant/totales/hay' ? Promise.resolve({ ina: true, ord: true }) : u === '/orlant/totales/ina' ? real(u) : Promise.reject(new Error('caída'))));
  await P.w.staResumenDestapar([{ key: 'sta_gestion', label: 'Gestión de la base STA' }]);
  const h = JSON.parse(JSON.stringify(await P.w._gdExportarStaResumen())), v = await real('/orlant/totales/ina');
  assert.deepEqual(h.map((x) => x.titulo), ['indicadores', 'por codificación', 'por día', 'por especialidad', 'por entidad', 'base por especialidad', 'base por entidad', 'base por sede'].map((x) => 'Inasistencia · ' + x).concat('Ordenamiento 3P'));
  assert.deepEqual(h[0].filas.map((x) => x.Valor), ['6', '4', '3', '75,0 %', '1', '1'], 'toda la base, sin los filtros de la pantalla');
  assert.deepEqual(h[2].filas, v.dias.map((x) => ({ 'Día': x.dia, Gestiones: x.gestiones, Agendas: x.agendas })));
  assert.deepEqual(h[7].filas.reduce((t, x) => t + x.Total, 0), 6);
  assert.deepEqual([h[8].tipo, h[8].mensaje], ['aviso', 'No se pudieron leer los totales de Ordenamiento 3P.']);
  assert.doesNotMatch(JSON.stringify(h), /PRIV|9800000/);
});

test('la página carga orlant-totales.js después de las piezas de la STA y antes de los dos tableros', () => {
  const html = leer('index.html'), pos = ['orlant-nuevo-sta.js', 'orlant-totales.js', 'orlant-nuevo.js', 'orlant-sta-dashboard.js'].map((f) => html.indexOf('<script src="js/' + f + '"></script>'));
  assert.ok(pos.every((p, i) => p > 0 && (!i || p > pos[i - 1])), pos.join(' '));
  const js = leer('js', 'orlant-totales.js');
  assert.doesNotMatch(js, /#[0-9a-fA-F]{6}\b/, 'solo colores de la paleta');
  assert.doesNotMatch(js, /\son(?:click|change|input|keydown)=/, 'S8: nada en línea');
  // El POST es «Ver gestiones»: solo lee, y así lo que se busca no queda en la dirección (ver-gestiones-cliente-23dic).
  assert.deepEqual([...js.matchAll(/apiRequest\('([A-Z]+)', ([^)]*)/g)].map((m) => m[1] + (m[1] === 'POST' ? ' ' + m[2].split(',')[0] : '')), ['GET', "POST ruta + '/casos-codificacion'", 'GET', 'GET'], 'solo lectura');
});
