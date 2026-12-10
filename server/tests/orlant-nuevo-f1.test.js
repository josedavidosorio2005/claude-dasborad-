// orlant-nuevo-f1.test.js — «ORLANT nuevo», fase 1 (10/12/2026): llamadas de entrada con los cálculos del HTML
// de Edwin, el ACW de agent_1 desde el 10/12 y el permiso de ORLANT. Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const OC = require('../ocupacion');
const L = require('../../public/js/orlant-nuevo-logic.js');

after(cleanup);
const C = 'ORLANT';
const t = new Date().toISOString();
const S3P = 'CALL INBOUND ORLANT 3P', SGEN = 'CALL INBOUND ORLANT GENERAL', SREG = 'REGIMEN ESPECIALES';
const F = db.prepare('INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
F.run(C, '2026-11-02', S3P, 100, 90, 10, 70, 80, 90, 12, 30, 200, t);
F.run(C, '2026-11-02', SGEN, 200, 150, 50, 50, 60, 70, 40, 60, 260, t);
F.run(C, '2026-11-03', SREG, 50, 50, 0, null, null, null, null, null, null, t); // un día sin NS, ASA ni AHT
F.run(C, '2026-11-02', 'CONFIRMACIONES', 999, 999, 0, 100, 100, 100, 1, 1, 1, t); // no es de entrada: fuera
const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, createdAt) VALUES (?, 'LLAMADAS', ?, ?, '09:00:00', ?, ?, ?, ?, ?)");
T.run(C, 'ASESORA UNO', '2026-11-02', 'AGENDADA_InConexion', S3P, 100, 'inbound', t);
T.run(C, 'ASESORA UNO', '2026-11-02', 'AGENDADA_InConexion', S3P, 200, 'otro', t); // «otro» (internalcall) cuenta
T.run(C, 'ASESOR DOS', '2026-11-02', 'INFORMACION', SGEN, 300, 'inbound', t);
T.run(C, 'ASESOR DOS', '2026-11-02', 'SALIDA X', SGEN, 50, 'outbound_ma', t); // salida: fuera
T.run(C, 'ASESOR DOS', '2026-11-02', 'INFORMACION', 'CONFIRMACIONES', 10, 'inbound', t); // otro skill: fuera
const A = db.prepare("INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, createdAt) VALUES (?, ?, 'S', 'E', 'ESP', 'P', ?, ?, 'ENT', ?)");
A.run(C, 'ASESORA UNO', '2026-11-02 08:00:00', '3P', t);
A.run(C, 'ASESORA UNO', '2026-11-02 09:00:00', '3P', t);
A.run(C, 'ASESOR DOS', '2026-11-02 09:00:00', 'GENERAL', t);
A.run(C, 'ASESOR TRES', '2026-11-05 09:00:00', 'GENERAL', t); // otro día

test('agent_1: guarda el ACW y las llamadas del día (sin dato si no vienen, nunca 0)', () => {
  const p = OC.filasDeAgent1([
    { agent_id: '1', agent_name: 'ASESORA UNO', agent_dni: '123', occupancy: '80 %', login_time: '08:00:00', aux_time: '01:00:00', inbound_time: '04:00:00', outbound_time: '00:30:00', acw_time: '00:30:00', calls: '60' },
    { agent_id: '2', agent_name: 'ASESOR DOS', occupancy: '70 %', login_time: '08:00:00', aux_time: '00:00:00', inbound_time: '05:00:00', outbound_time: '00:00:00', acw_time: '00:36:00' },
  ]);
  assert.equal(p.filas[0].acwSeg, 1800);
  assert.equal(p.filas[0].llamadas, 60);
  assert.equal(p.filas[1].acwSeg, 2160);
  assert.equal(p.filas[1].llamadas, null, 'sin «calls»: sin dato');
  assert.ok(!JSON.stringify(p.filas).includes('123'), 'la cédula nunca se guarda');
  OC.cargarDia(db, { campana: C, fecha: '2026-11-02', filas: p.filas, archivoNombre: 'prueba' });
  OC.cargarDia(db, { campana: C, fecha: '2026-11-03', filas: [{ agenteId: '1', agente: 'ASESORA UNO', ocupacion: 90, loginSeg: 3600, ocupadoSeg: 3240, baseSeg: 3600 }], archivoNombre: 'prueba' });
  const l = OC.listar(db, C);
  assert.deepEqual(l.map((f) => [f.fecha, f.agente, f.acwSeg, f.llamadas]), [
    ['2026-11-02', 'ASESOR DOS', 2160, null], ['2026-11-02', 'ASESORA UNO', 1800, 60], ['2026-11-03', 'ASESORA UNO', null, null]]);
  // El respaldo también lleva los dos datos nuevos.
  OC.cargarDia(db, { campana: C, fecha: '2026-11-02', filas: p.filas, archivoNombre: 'prueba 2' });
  const r = db.prepare("SELECT acwSeg, llamadas FROM wolkvox_ocupacion_respaldo WHERE campana = ? AND fecha = '2026-11-02' AND agente = 'ASESORA UNO'").get(C);
  assert.deepEqual([r.acwSeg, r.llamadas], [1800, 60]);
});

test('datos: solo los 3 skills de entrada, la entrada del CDR es inbound + «otro»', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  assert.deepEqual([...new Set(d.call.map((r) => r.s))].sort(), [S3P, SREG, SGEN].sort());
  const g = d.call.find((r) => r.s === SGEN);
  assert.deepEqual([g.i, g.a, g.b, g.n20, g.asa, g.aht], [200, 150, 50, 60, 40, 260]);
  assert.equal(d.call.find((r) => r.s === SREG).n20, null, 'sin dato: null, no 0');
  const ag = d.mot.filter((m) => m[2] === 'AGENDADA_InConexion');
  assert.deepEqual(ag.map((m) => [m[0], m[3], m[4], m[5]]), [[S3P, 2, 2, 300]]);
  assert.ok(!d.mot.some((m) => m[2] === 'SALIDA X'), 'la salida no entra');
  assert.ok(!d.mot.some((m) => m[0] === 'CONFIRMACIONES'));
  assert.equal(d.seudonimos, false);
  assert.ok(d.ocu.some((o) => o.n === 'ASESORA UNO'));
});

test('cuenta de cliente: asesores como «Asesor N», el mismo en ocupación y agendas', () => {
  const d = ON.datos(db, { rol: 'CLIENTES_DASH', isMasterAdmin: false }, C);
  assert.equal(d.seudonimos, true);
  const nombres = new Set(d.ocu.map((o) => o.n).concat(d.agd.map((r) => r[2])));
  assert.ok([...nombres].every((n) => /^Asesor \d+$/.test(n)), [...nombres].join(','));
  const uno = d.ocu.find((o) => o.d === '2026-11-03').n; // solo ASESORA UNO trabajó el 03
  assert.ok(d.agd.some((r) => r[0] === '2026-11-02' && r[1] === '3P' && r[2] === uno), 'misma persona, mismo seudónimo');
});

test('ruta: los que ven ORLANT (admin y cliente) sí; quien no tiene ORLANT, 403', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r1 = await request(app).get('/api/orlant/nuevo/datos').set('Authorization', 'Bearer ' + admin);
  assert.equal(r1.status, 200);
  assert.equal(r1.body.seudonimos, false);
  const cli = await tokenFor('agomez', 'cli123');
  const r2 = await request(app).get('/api/orlant/nuevo/datos').set('Authorization', 'Bearer ' + cli);
  assert.equal(r2.status, 200);
  assert.equal(r2.body.seudonimos, true);
  assert.ok(!JSON.stringify(r2.body).includes('ASESORA UNO'));
  const inv = await tokenFor('mlopez', 'inv123');
  const r3 = await request(app).get('/api/orlant/nuevo/datos').set('Authorization', 'Bearer ' + inv);
  assert.equal(r3.status, 403);
  const r4 = await request(app).get('/api/orlant/nuevo/datos');
  assert.equal(r4.status, 401);
});

test('cálculos del HTML: NS por recibidas, ASA y AHT por contestadas, sin contar un día sin dato como 0', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  const f = { lineas: [S3P, SGEN, SREG], anio: '2026', meses: [], dia: '', desde: '', hasta: '' };
  const A = L.onAgregar(L.onFiltrarFlujo(d.call, f));
  assert.deepEqual([A.i, A.a, A.b], [350, 290, 60]);
  assert.equal(A.n20, (80 * 100 + 60 * 200) / 300, 'Régimen (sin NS) no pesa');
  assert.equal(A.asa, (12 * 90 + 40 * 150) / 240);
  assert.equal(A.aht, (200 * 90 + 260 * 150) / 240);
  assert.equal(A.pb, 60 / 350 * 100);
  assert.equal(A.pa, 290 / 350 * 100);
  // Línea General = General + Regímenes Especiales.
  assert.deepEqual(L.onSkillsDeGrupo('gen', [S3P, SGEN, SREG]), [SGEN, SREG]);
  assert.equal(L.onGrupoActivo([SGEN, SREG], [S3P, SGEN, SREG]), 'gen');
  const fg = Object.assign({}, f, { lineas: [SGEN, SREG] });
  assert.equal(L.onAgregar(L.onFiltrarFlujo(d.call, fg)).i, 250);
});

test('tasa de agenda (CDR), número de asesores (agendas), ocupación, ACW, talk y motivos', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  const f = { lineas: [S3P, SGEN, SREG], anio: '2026', meses: ['2026-11'], dia: '', desde: '', hasta: '' };
  const rows = L.onFiltrarFlujo(d.call, f);
  assert.equal(L.onAgendasCdr(rows, d.mot, d.agendaCodigos), 2, 'AGENDADA_InConexion sin importar mayúsculas');
  assert.equal(L.onAsesoresAgenda(rows, d.agd, f.lineas), 2, 'los del 02/11 (el 05/11 no tiene Flujo)');
  assert.equal(L.onAsesoresAgenda(L.onFiltrarFlujo(d.call, Object.assign({}, f, { lineas: [S3P] })), d.agd, [S3P]), 1, 'solo 3P');
  const O = L.onOcupacion(d.ocu, f);
  assert.ok(O.promedio > 0 && O.porAsesor.length === 2);
  const W = L.onAcw(d.ocu, f);
  assert.equal(W.llamadas, 60, 'solo el día con ACW y llamadas');
  assert.equal(W.promedio, 1800 / 60);
  const Tk = L.onTalk(d.mot, f, false);
  assert.equal(Tk.llamadas, 3);
  assert.equal(Tk.promedio, (100 + 200 + 300) / 3, 'inbound + «otro»');
  const M = L.onMotivos(d.mot, f, f.lineas);
  // Como el HTML de Edwin: «_» se muestra como espacio (fase 2).
  assert.deepEqual(M.porciones.map((p) => [p.motivo, p.n]), [['AGENDADA InConexion', 2], ['INFORMACION', 1]]);
  // Top 10 + «Otros».
  const mot = Array.from({ length: 13 }, (_, i) => [S3P, '2026-11-02', 'M' + String(i).padStart(2, '0'), 13 - i, 0, 0]);
  const M2 = L.onMotivos(mot, f, [S3P]);
  assert.equal(M2.porciones.length, 11);
  assert.equal(M2.porciones[10].motivo, 'Otros (3 motivos)');
  assert.equal(M2.porciones[10].n, 3 + 2 + 1);
});

test('filtros de fecha como el HTML: día con un mes (fecha) o número de día con varios meses', () => {
  assert.equal(L.onFechaOk('2026-11-02', { anio: '2026', meses: [], dia: '2' }), true);
  assert.equal(L.onFechaOk('2026-10-02', { anio: '2026', meses: ['2026-11'], dia: '' }), false);
  assert.equal(L.onFechaOk('2026-11-02', { anio: '2026', meses: ['2026-11'], dia: '2026-11-03' }), false);
  assert.equal(L.onFechaOk('2026-11-02', { anio: '2025' }), false);
  assert.equal(L.onFechaOk('2026-11-02', { desde: '2026-11-03' }), false);
  const S = L.onSerieMetrica('pb', ON.datos(db, { rol: 'ADMIN' }, C), { lineas: [S3P, SGEN, SREG], anio: '2026', meses: [] }, true, 'n');
  assert.deepEqual(S.dias, ['2026-11-02', '2026-11-03']);
  assert.deepEqual(S.grupos.map((g) => [g.nombre, g.valores]), [['Línea 3P', [10, null]], ['Línea General', [50, null]], ['Regímenes Especiales', [null, 0]]]);
});

test('el botón «Nuevo» está en el tablero y solo se muestra en ORLANT', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  assert.ok(html.includes('id="gd-nuevo-btn"') && html.includes('onclick="openOrlantNuevo()"'));
  assert.ok(html.includes('<script src="js/orlant-nuevo-logic.js"></script>') && html.includes('<script src="js/orlant-nuevo.js"></script>'));
  assert.ok(html.includes('css/orlant-nuevo.css'));
  const gd = fs.readFileSync(path.join(__dirname, '../../public/js/dashboard-generic.js'), 'utf8');
  assert.ok(gd.includes('onPintarBotonNuevo(_gd.cliente)'));
  const clases = new Set(['hidden']);
  global.document = { getElementById: () => ({ classList: { toggle: (c, on) => (on ? clases.add(c) : clases.delete(c)) } }) };
  const front = require('../../public/js/orlant-nuevo.js');
  front.onPintarBotonNuevo('ORLANT'); assert.equal(clases.has('hidden'), false);
  front.onPintarBotonNuevo('MOBILIZE'); assert.equal(clases.has('hidden'), true);
  delete global.document;
});

test('sin colores nuevos: el CSS del tablero usa solo variables', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../public/css/orlant-nuevo.css'), 'utf8');
  assert.deepEqual(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{3,8}\b/g) || [], []);
});

test('un nombre de skill con comillas o <> no rompe el HTML ni el selector (los nombres llegan de Wolkvox)', () => {
  const front = require('../../public/js/orlant-nuevo.js');
  const raro = 'SKILL "X" <img src=x onerror=alert(1)>';
  const html = front.onSeg('data-on-motsub', [['all', 'Todo'], [raro, raro]], 'all', 'Línea');
  assert.ok(!html.includes(raro) && !html.includes('<img'));
  assert.ok(html.includes('data-on-motsub="SKILL &quot;X&quot; &lt;img src=x onerror=alert(1)&gt;"'));
  assert.equal(front._onSel('data-on-linea', 'A"B'), '[data-on-linea="A\\"B"]');
});

