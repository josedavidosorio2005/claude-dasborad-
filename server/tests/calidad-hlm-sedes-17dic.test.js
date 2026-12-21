// calidad-hlm-sedes-17dic.test.js — 17/12/2026 (decisión del usuario): la pestaña Calidad también en cada sede de Hospital La
// María, filtrada por la plantilla de la sede, sin mover ni reescribir monitoreos. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const dbMod = require('../db');
const sedes = require('../calidad-sedes');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const HLM = 'HOSPITAL LA MARIA';
const CAS = 'HOSPITAL LA MARIA - CASTILLA';
const S33 = 'HOSPITAL LA MARIA - SEDE 33';
const ITEMS = JSON.stringify([{ n: 1, label: 'Saludo', weight: 60, critico: false }, { n: 2, label: 'Cierre', weight: 40, critico: true }]);
const SECRETOS = ['OBS-SECRETA', 'EVALUADOR-SECRETO', 'CAUSA-SECRETA', 'MOTIVO-ESCRITO', '3001234567'];
const PUB = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');

let admin, cliAmbas, cliCas, cli33, sup33, ajeno;
const pl = {}; const ids = {}; let foto;
const tabla = () => JSON.stringify(db.prepare('SELECT * FROM monitoreos ORDER BY id').all());
async function cuenta(user, rol, perms) {
  db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)')
    .run('Cuenta ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
}
function plantilla(campana, nombre, principal, activo, version) {
  return Number(db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, version) VALUES (?,?,?,'standard',?,?,?,?)`)
    .run(campana, nombre, principal, ITEMS, activo, new Date().toISOString(), version).lastInsertRowid);
}
function mon(campana, plantillaId, fecha, asesor) {
  return Number(db.prepare(`INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje,
      clasificacion, fallos, nivelCritico, observaciones, createdAt, plantillaId, extras, origen)
    VALUES (?,?,?,?,'LLAMADA','LL-1','3001234567','COD','EVALUADOR-SECRETO',?,60,'Crítico',1,'Alerta','OBS-SECRETA',?,?,?,'manual')`)
    .run(campana, asesor, fecha, fecha.slice(0, 7), JSON.stringify({ 1: 'SI', 2: 'NO' }), new Date().toISOString(), plantillaId,
      JSON.stringify({ motivo: 'MOTIVO-ESCRITO', causa: 'CAUSA-SECRETA' })).lastInsertRowid);
}
const lista = async (t, campana, mas) => request(app).get('/api/monitoreos?campana=' + encodeURIComponent(campana) + (mas || '')).set(H(t));
const idsDe = async (t, campana, mas) => { const r = await lista(t, campana, mas); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.map((m) => m.id).sort((a, b) => a - b); };

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  db.prepare('DELETE FROM monitoreos').run();
  db.prepare('DELETE FROM calidad_plantillas WHERE campana = ?').run(HLM);
  pl.casVieja = plantilla(HLM, 'Hospital La María · Sede Castilla', 0, 0, 1);
  pl.casNueva = plantilla(HLM, 'Hospital La María · Sede Castilla', 1, 1, 2);
  pl.s33 = plantilla(HLM, 'Hospital La María · Sede 33', 0, 1, 1);
  pl.otra = plantilla(HLM, 'Hospital La María · general', 0, 1, 1);
  ids.vieja = mon(HLM, pl.casVieja, '2026-11-10', 'ana_ficticia');
  ids.nueva = mon(HLM, pl.casNueva, '2026-12-02', 'ana_ficticia');
  ids.sinPlantilla = mon(HLM, null, '2026-12-03', 'beto_ficticio'); // como en el navegador: la principal (Castilla)
  ids.s33a = mon(HLM, pl.s33, '2026-11-11', 'carla_ficticia');
  ids.s33b = mon(HLM, pl.s33, '2026-12-04', 'carla_ficticia');
  ids.otra = mon(HLM, pl.otra, '2026-12-05', 'dario_ficticio');
  ids.orlant = mon('ORLANT', null, '2026-12-05', 'eva_ficticia');
  cliAmbas = await cuenta('c17_ambas', 'CLIENTES_DASH', { ClientesDash: true, ['cliente_' + HLM]: true });
  cliCas = await cuenta('c17_cas', 'CLIENTES_DASH', { ClientesDash: true, ['cliente_' + CAS]: true });
  cli33 = await cuenta('c17_s33', 'CLIENTES_DASH', { ClientesDash: true, ['cliente_' + S33]: true });
  sup33 = await cuenta('c17_sup33', 'SUPERVISOR', { ['campana_' + S33]: true, ['cliente_' + S33]: true });
  ajeno = await cuenta('c17_ajeno', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  foto = tabla();
});

test('cada sede trae solo los de sus plantillas (la anterior y la nueva); el padre sigue con todos', async () => {
  const castilla = [ids.vieja, ids.nueva, ids.sinPlantilla]; const sede33 = [ids.s33a, ids.s33b];
  assert.deepEqual(await idsDe(admin, CAS), castilla);
  assert.deepEqual(await idsDe(admin, S33), sede33);
  assert.deepEqual(await idsDe(admin, HLM), castilla.concat(sede33, ids.otra), 'todos, también el de una plantilla sin sede');
  assert.deepEqual(await idsDe(admin, CAS, '&mes=2026-12'), [ids.nueva, ids.sinPlantilla]);
  assert.deepEqual(await idsDe(admin, S33, '&mes=2026-11'), [ids.s33a]);
  assert.deepEqual(await idsDe(admin, 'ORLANT'), [ids.orlant], 'las demás campañas, igual');
  const total = async (c) => (await request(app).get('/api/monitoreos/total?campana=' + encodeURIComponent(c)).set(H(admin))).body;
  assert.deepEqual([(await total(CAS)).total, (await total(S33)).total, (await total(HLM)).total], [3, 2, 6]);
  assert.equal((await total(CAS)).porMes['2026-12'].total, 2);
});

test('la sede se reconoce por su etiqueta en el nombre de la plantilla; si es dudosa, de ninguna', () => {
  const de = sedes.sedeDePlantilla(db);
  const s = (nombre, campana = HLM) => de({ campana, nombre });
  assert.equal(s('Hospital La María · Sede Castilla'), CAS);
  assert.equal(s('HOSPITAL LA MARIA - SEDE  CASTILLA v3'), CAS);
  assert.equal(s('Hospital La María · Sede 33'), S33);
  for (const n of ['Hospital La María', 'Sede 331', 'Sede Castilla y Sede 33', '', null]) assert.equal(s(n), null, String(n));
  assert.equal(s('Sede Castilla', 'ORLANT'), null, 'solo las plantillas del padre de esas sedes');
  assert.deepEqual(sedes.condicionMonitoreos(db, HLM), { sql: 'campana = @campana', params: {} });
});

test('permisos: quien solo tiene una sede no recibe nada de la otra ni del padre', async () => {
  assert.deepEqual(await idsDe(cliCas, CAS), [ids.vieja, ids.nueva, ids.sinPlantilla]);
  assert.deepEqual(await idsDe(cli33, S33), [ids.s33a, ids.s33b]);
  assert.deepEqual(await idsDe(sup33, S33), [ids.s33a, ids.s33b]);
  for (const [t, c] of [[cliCas, S33], [cliCas, HLM], [cli33, CAS], [cli33, HLM], [sup33, CAS], [sup33, HLM], [ajeno, CAS], [ajeno, S33]]) {
    assert.equal((await lista(t, c)).status, 403);
    assert.equal((await request(app).get('/api/monitoreos/total?campana=' + encodeURIComponent(c)).set(H(t))).status, 403);
  }
  const plantillas = async (t) => (await request(app).get('/api/calidad/plantillas/todas?inactivas=1').set(H(t))).body.filter((p) => p.campana === HLM);
  assert.deepEqual((await plantillas(cliCas)).map((p) => p.id).sort((a, b) => a - b), [pl.casVieja, pl.casNueva]);
  assert.deepEqual((await plantillas(cli33)).map((p) => [p.id, p.campanaSede, p.usable]), [[pl.s33, S33, false]]);
  assert.deepEqual((await plantillas(sup33)).map((p) => [p.id, p.usable]), [[pl.s33, false]], 'ver, no calificar: se califica en el padre');
  assert.equal((await plantillas(cliAmbas)).length, 4);
  assert.equal((await plantillas(ajeno)).length, 0);
});

test('privacidad para el cliente: la misma lista cerrada que en el padre, sin nombres de asesor', async () => {
  for (const [t, c] of [[cliCas, CAS], [cli33, S33], [cliAmbas, CAS], [cliAmbas, S33], [cliAmbas, HLM]]) {
    const r = await lista(t, c);
    assert.ok(r.body.length >= 2);
    const txt = JSON.stringify(r.body);
    for (const s of SECRETOS) assert.ok(!txt.includes(s), c + ': ' + s);
    assert.ok(!/fictici/.test(txt), c + ': ningún nombre de asesor');
    assert.ok(r.body.every((m) => /^Asesor \d+$/.test(m.asesor)), c);
  }
  const campos = async (c) => Object.keys((await lista(cliAmbas, c)).body[0]).sort();
  assert.deepEqual(await campos(CAS), await campos(HLM));
  assert.deepEqual(await campos(S33), await campos(HLM));
});

test('migración: cada sede gana la pestaña Calidad del padre (oculta, se destapa con monitoreos); idempotente; nada más cambia', () => {
  const fila = (c) => db.prepare('SELECT * FROM dashboards_config WHERE cliente = ?').get(c);
  const padre = JSON.parse(fila(HLM).layout).tabs.find((t) => t.key === 'calidad');
  for (const c of [CAS, S33]) {
    const cal = JSON.parse(fila(c).layout).tabs.filter((t) => t.key === 'calidad');
    assert.equal(cal.length, 1);
    assert.equal(cal[0].oculta, true);
    assert.equal(cal[0].label, padre.label);
    assert.deepEqual(cal[0].panels, JSON.parse(JSON.stringify(padre.panels).split(HLM).join(c)));
  }
  const antes = JSON.stringify([HLM, CAS, S33].map(fila));
  dbMod.calidadEnSedesHlm();
  assert.equal(JSON.stringify([HLM, CAS, S33].map(fila)), antes);
  // Los módulos no cambian: las sedes no entran al Módulo de Calidad (se califica en el padre, sin contar doble).
  for (const c of [CAS, S33]) assert.ok(!JSON.parse(db.prepare('SELECT modulos FROM clientes_registro WHERE nombre = ?').get(c).modulos).includes('calidad'));
});

test('navegador: el panel de la sede trae sus plantillas, los mismos filtros y el mismo Excel', async () => {
  for (const [t, c, rol, esperadas] of [[admin, CAS, 'ADMIN', 2], [cliCas, CAS, 'CLIENTES_DASH', 2], [cli33, S33, 'CLIENTES_DASH', 1]]) {
    const els = {};
    const ctx = {
      console, esc: (x) => String(x == null ? '' : x), escArg: require('../../public/js/esc.js').escArg /* S8 */, textoFormatoNombre: (x) => String(x),
      document: { getElementById: (id) => (els[id] = els[id] || { id, innerHTML: '', style: {}, querySelector: () => null }), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
      currentUser: { rol }, LISTAS_REGISTRO: { asesorVisibleCliente: [] }, _gdMeses: () => [],
    };
    vm.createContext(ctx);
    for (const f of ['calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js']) vm.runInContext(PUB(f), ctx);
    vm.runInContext("function _caPill(c){return c.t;} function _caPct(n){return n+'%';} function _caTieneNo(m){return Object.keys(m.answers||{}).some(function(k){return m.answers[k]==='NO';});}", ctx);
    vm.runInContext(PUB('calidad-panel.js'), ctx);
    ctx._cmpGraficas = () => {};
    ctx.CAL_PLANTILLAS_TODAS = (await request(app).get('/api/calidad/plantillas/todas?inactivas=1').set(H(t))).body;
    ctx.CAL_DB = { [c]: { monitoreos: (await lista(t, c)).body } };
    const pintar = (plId) => {
      if (plId) ctx._cmpEstado[c] = plId;
      ctx._cmpFiltro = { [c]: { clave: 'todos', meses: ['2026-11', '2026-12'], asesores: null, q: '' } };
      ctx._cmpRender({ tipo: 'calidad_monitoreos_panel', campana: c, mesesPropios: true }, 0);
      return JSON.parse(JSON.stringify(ctx._cmpHojasExport(c)));
    };
    const hojas = pintar();
    const html = els['gd-p0'].innerHTML;
    assert.ok(html.includes('Resultado de los monitoreos'), c);
    const textos = JSON.stringify(hojas) + html;
    for (const s of SECRETOS) assert.ok(!JSON.stringify(hojas).includes(s), c + ': ' + s);
    if (rol === 'CLIENTES_DASH') for (const s of SECRETOS.concat('fictici')) assert.ok(!textos.includes(s), c + ': ' + s);
    const n = (h) => h.find((x) => x.titulo === 'Calidad - Resumen').filas[0];
    if (esperadas === 2) {
      assert.ok(html.includes('Sede Castilla (versión 1)') && html.includes('Sede Castilla (versión 2)'), 'se distinguen la anterior y la nueva');
      assert.deepEqual([n(pintar(pl.casVieja))['Monitoreos calificados'], n(pintar(pl.casNueva))['Monitoreos calificados']], [1, 2]);
      assert.equal(n(pintar(pl.casNueva)).Plantilla, 'Hospital La María · Sede Castilla (versión 2)');
    } else {
      assert.equal(n(hojas)['Monitoreos calificados'], 2);
      assert.equal(n(hojas).Plantilla, 'Hospital La María · Sede 33');
    }
    const dicc = ctx.cmpPlantillaDiccionario(c, ctx._cmpCtx[c].pl.id, ctx.CAL_PLANTILLAS_TODAS);
    assert.ok(dicc && dicc.campanaSede === c, c + ': el diccionario es el de su sede');
  }
});

test('nada se movió ni se reescribió', () => { assert.equal(tabla(), foto); });
