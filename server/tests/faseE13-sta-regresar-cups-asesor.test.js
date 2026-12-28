// faseE13-sta-regresar-cups-asesor.test.js — Fase E13 (usuario, 03/12/2026), Gestión STA › Gestionados › «Regresar a
// disponibles»: además de codificación, servicio y fechas de gestión,
//  - un filtro por «Descripción CUPS» (columna Descripcion Cups de la base), con selección múltiple, cuyas opciones
//    dependen del servicio elegido;
//  - un asesor OPCIONAL: sin asesor, los casos vuelven a disponibles como siempre; con asesor (solo ASESOR activos de
//    ORLANT), se le asignan de una vez. Un caso que ya no se gestiona por su estado queda «fuera» y no se asigna.
// El conteo antes de confirmar dice «Se regresan N a disponibles» o «Se asignan N a <asesor>».
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');

const APP = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const GEN = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
const TIPI = 'No contesta';
const NOMBRE_B = 'Asesora Inventada E13 B';
let sup, tA, idB, idInactivo, idSup;
function crear(user, nombre, rol, perms, asesorCampana, activo = 1) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,?,?,?,?,?,0)`)
    .run(nombre, user, rol, activo, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const fila = (n, serv, cups) => ({ 'Fecha Ingreso Sta': '2026-11-01 08:00:00', Entidad: 'ENTIDAD E13', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': cups, 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: serv });
const caso = (n) => db.prepare("SELECT estado, agenteId, asignado, tipi FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n);
const CASOS = { 'E13-1': ['AUDIOLOGIA', 'AUDIOMETRIA INVENTADA'], 'E13-2': ['AUDIOLOGIA', 'IMPEDANCIA INVENTADA'], 'E13-3': ['AUDIOLOGIA', 'AUDIOMETRIA INVENTADA'],
  'E13-4': ['OTORRINO', 'CONSULTA INVENTADA'], 'E13-5': ['OTORRINO', 'CONSULTA INVENTADA'] };

before(async () => {
  idSup = crear('e13_sup', 'Líder Inventada E13', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  const idA = crear('e13_a', 'Asesora Inventada E13 A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('e13_b', NOMBRE_B, 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idInactivo = crear('e13_x', 'Asesor Inactivo E13', 'ASESOR', { campana_ORLANT: true }, 'ORLANT', 0);
  [sup, tA] = await Promise.all(['e13_sup', 'e13_a'].map((u) => tokenFor(u, 'Clave#2026x')));
  const filas = Object.entries(CASOS).map(([n, [serv, cups]]) => fila(n, serv, cups));
  assert.equal((await subirCarga(B + '/cargas', H(sup), { archivo: 'base-e13.xlsx', columnas: STA.CAMPOS, filas })).status, 200);
  for (const n of Object.keys(CASOS)) {
    db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-11-30 08:00:00' WHERE campana = 'ORLANT' AND numero = ?").run(idA, n);
    const r = await request(app).post(B + '/casos/' + n + '/codificar').set(H(tA)).send({ tipi: TIPI, obs: 'Llamada inventada E13' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  // E13-5: después de gestionarlo, la base le cambió el estado a uno que ya no se gestiona.
  const d = JSON.parse(db.prepare("SELECT datos FROM sta_casos WHERE campana = 'ORLANT' AND numero = 'E13-5'").get().datos);
  d.Estado = 'Estado Inventado Cerrado';
  db.prepare("UPDATE sta_casos SET datos = ? WHERE campana = 'ORLANT' AND numero = 'E13-5'").run(JSON.stringify(d));
});

test('E13 servidor: CUPS o asesor inválidos → 400 y nada cambia', async () => {
  for (const body of [{ tipi: TIPI, cups: 'IMPEDANCIA INVENTADA' }, { tipi: TIPI, cups: [1] }, { tipi: TIPI, cups: ['x'.repeat(501)] },
    { numeros: ['E13-1'], cups: ['AUDIOMETRIA INVENTADA'] }, { tipi: TIPI, agenteId: idInactivo }, { tipi: TIPI, agenteId: idSup },
    { tipi: TIPI, agenteId: 'abc' }, { tipi: TIPI, agenteId: true }, { tipi: TIPI, agenteId: 999999 }]) {
    const r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send(body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(Object.keys(CASOS).map((n) => caso(n).estado), ['gestionado', 'gestionado', 'gestionado', 'gestionado', 'gestionado']);
  const r = await request(app).post(B + '/gestionados/regresar').set(H(tA)).send({ tipi: TIPI, cups: ['IMPEDANCIA INVENTADA'], agenteId: idB });
  assert.equal(r.status, 403, 'una asesora no regresa ni asigna casos');
});

test('E13 servidor: sin asesor, solo las CUPS elegidas vuelven a disponibles (lista vacía = ninguna)', async () => {
  let r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, servicio: 'AUDIOLOGIA', cups: [] });
  assert.equal(r.body.regresados, 0);
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, servicio: 'AUDIOLOGIA', cups: ['IMPEDANCIA INVENTADA'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.regresados, 'asignados' in r.body], [1, false]);
  assert.deepEqual(caso('E13-2'), { estado: 'pendiente', agenteId: null, asignado: '', tipi: '' });
  assert.deepEqual(['E13-1', 'E13-3'].map((n) => caso(n).estado), ['gestionado', 'gestionado']);
  const h = db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_REGRESAR' ORDER BY id DESC").get();
  assert.match(h.detalle, /1 gestionados regresados a disponibles · codificación «No contesta» del servicio «AUDIOLOGIA» · 1 descripción\(es\) CUPS/);
});

test('E13 servidor: con asesor activo, se le asignan de una vez; un caso «fuera» de gestión no se asigna', async () => {
  let r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, cups: ['AUDIOMETRIA INVENTADA'], agenteId: idB });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.regresados, r.body.asignados, r.body.agente], [2, 2, NOMBRE_B]);
  for (const n of ['E13-1', 'E13-3']) {
    const c = caso(n);
    assert.deepEqual([c.estado, c.agenteId, c.tipi], ['pendiente', idB, ''], n);
    assert.match(c.asignado, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/, n);
  }
  assert.ok(db.prepare("SELECT COUNT(*) n FROM sta_gestiones WHERE campana = 'ORLANT' AND numero = 'E13-1'").get().n >= 1, 'la gestión anterior no se pierde');
  let h = db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_REGRESAR' ORDER BY id DESC").get();
  assert.match(h.detalle, /2 gestionados asignados a «Asesora Inventada E13 B» · codificación «No contesta» · 1 descripción\(es\) CUPS/);
  // El asesor también puede venir como texto (el navegador manda el id como texto).
  r = await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: TIPI, servicio: 'OTORRINO', agenteId: String(idB) });
  assert.deepEqual([r.body.regresados, r.body.asignados], [2, 1]);
  assert.deepEqual([caso('E13-4').estado, caso('E13-4').agenteId], ['pendiente', idB]);
  assert.deepEqual([caso('E13-5').estado, caso('E13-5').agenteId, caso('E13-5').asignado], ['fuera', null, ''], 'fuera de gestión: sin asesor');
  h = db.prepare("SELECT detalle FROM historial WHERE accion = 'STA_REGRESAR' ORDER BY id DESC").get();
  assert.match(h.detalle, /1 gestionados asignados a «Asesora Inventada E13 B» \(1 fuera de gestión\)/);
});

test('E13 pantalla: CUPS múltiple junto al servicio, asesor opcional y todo por el generador', () => {
  assert.ok(APP.includes('id=\\"gsRegServ\\" data-onchange=\\"STAapp.cambiarRegServ()\\"'), 'al cambiar el servicio se rearma la lista de CUPS');
  assert.ok(APP.includes('<span id=\\"gsRegCupsLbl\\">Descripción CUPS</span>'));
  assert.ok(APP.includes('id=\\"gsRegCupsBtn\\" aria-labelledby=\\"gsRegCupsLbl gsRegCupsVal\\" data-onclick=\\"STAapp.toggleRegCups()\\"'));
  assert.ok(APP.includes('>Asignar a (opcional)<select class=\\"inp\\" id=\\"gsRegAse\\" data-onchange=\\"STAapp.pintarRegTiBtn()\\">'));
  assert.ok(APP.includes("act=S.agentes.filter(a=>a.activo!==false)"), 'solo asesores activos en el selector');
  assert.ok(APP.includes("regCups?{cups:[...regCups]}:{},a?{agenteId:a.id}:{}"), 'CUPS y asesor van al servidor');
  assert.ok(GEN.includes('function textoRegresar(t,l,a){'), 'el cambio vive en el generador');
});

// La lógica del navegador, sin DOM: las funciones del bloque de «Regresar» con un $ y un S inventados.
function montar(el, S) {
  const ini = APP.indexOf('function rangoRegresar(){'), fin = APP.indexOf('// Fase E12: las cantidades del selector');
  assert.ok(ini > 0 && fin > ini, 'bloque de Regresar');
  const cuerpo = APP.slice(ini, fin) + '\nfunction pintarRegTiOpciones(){}\nreturn { opcionesRegCups, textoRegresar, asesorRegresar, gestParaRegresar, cambiarRegServ, marcarRegCups, regCupsTexto, resultadoRegresar, gestionableSTA, fijar: (v) => { regCups = v; } };';
  return new Function('$', 'S', 'ROOT', cuerpo)((id) => el[id], S, null);
}
const gest = (serv, cups, estado) => ({ _estado: 'gestionado', _tipi: TIPI, _fg: '2026-12-02 10:00:00', Servicio: serv, 'Descripcion Cups': cups, Estado: estado || 'En proceso' });

test('E13 navegador: las CUPS siguen al servicio y el conteo dice «Se regresan N a disponibles» o «Se asignan N a…»', () => {
  const S = { casos: { a: gest('AUDIOLOGIA', 'AUDIOMETRIA INVENTADA'), b: gest('AUDIOLOGIA', 'IMPEDANCIA INVENTADA'),
    c: gest('AUDIOLOGIA', 'AUDIOMETRIA INVENTADA', 'Estado Inventado Cerrado'), d: gest('OTORRINO', 'CONSULTA INVENTADA'),
    e: { _estado: 'pendiente', _tipi: '', Servicio: 'AUDIOLOGIA', 'Descripcion Cups': 'OTRA INVENTADA' } },
  agentes: [{ id: '7', nombre: NOMBRE_B, activo: true }, { id: '8', nombre: 'Asesor Inactivo E13', activo: false }] };
  const el = { gsRegServ: { value: 'AUDIOLOGIA' }, gsRegTi: { value: TIPI }, gsRegD: { value: '' }, gsRegH: { value: '' }, gsRegAse: { value: '' } };
  const f = montar(el, S);
  assert.deepEqual(f.opcionesRegCups(), [['AUDIOMETRIA INVENTADA', 2], ['IMPEDANCIA INVENTADA', 1]], 'solo las CUPS de AUDIOLOGIA');
  el.gsRegServ.value = 'OTORRINO';
  assert.deepEqual(f.opcionesRegCups(), [['CONSULTA INVENTADA', 1]], 'al cambiar el servicio cambian las opciones');
  el.gsRegServ.value = 'AUDIOLOGIA';
  // Quitar una CUPS: queda solo la otra.
  f.marcarRegCups({ checked: false, value: 'IMPEDANCIA INVENTADA' });
  assert.equal(f.regCupsTexto(), 'AUDIOMETRIA INVENTADA');
  let l = f.gestParaRegresar(TIPI);
  assert.equal(l.length, 2);
  assert.equal(f.textoRegresar(TIPI, l, null), 'Se regresan 1 a disponibles (de 4 casos «No contesta» del servicio «AUDIOLOGIA», 1 descripción CUPS); 1 queda «Fuera de gestión» por su estado.');
  // Asesor: solo activos.
  el.gsRegAse.value = '8';
  assert.equal(f.asesorRegresar(), null, 'un asesor inactivo no sirve');
  el.gsRegAse.value = '7';
  assert.deepEqual(f.asesorRegresar(), { id: '7', nombre: NOMBRE_B });
  assert.match(f.textoRegresar(TIPI, l, f.asesorRegresar()), /^Se asignan 1 a Asesora Inventada E13 B \(de 4 casos «No contesta»/);
  // Al cambiar el servicio, la selección de CUPS vuelve a «Todas».
  f.cambiarRegServ();
  assert.equal(f.regCupsTexto(), 'Todas');
  l = f.gestParaRegresar(TIPI);
  assert.equal(f.textoRegresar(TIPI, l, null), 'Se regresan 2 a disponibles (de 4 casos «No contesta» del servicio «AUDIOLOGIA»); 1 queda «Fuera de gestión» por su estado.');
  f.fijar(new Set());
  assert.deepEqual([f.regCupsTexto(), f.gestParaRegresar(TIPI).length], ['Ninguna', 0]);
  assert.equal(f.resultadoRegresar({ regresados: 2, asignados: 1, agente: NOMBRE_B }), '1 casos asignados a Asesora Inventada E13 B (1 fuera de gestión)');
  assert.equal(f.resultadoRegresar({ regresados: 3 }), '3 casos regresados a disponibles');
  // Igual que el servidor: sin estado, «En proceso» y «Sin contacto» (sin importar tildes ni mayúsculas) se gestionan.
  assert.deepEqual(['', 'En proceso', 'SIN  CONTÁCTO', 'Estado Inventado Cerrado'].map((e) => f.gestionableSTA({ Estado: e })), [true, true, true, false]);
});
