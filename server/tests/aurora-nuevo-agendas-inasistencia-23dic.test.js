// aurora-nuevo-agendas-inasistencia-23dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, parte 3 (docs/plan-aurora-nuevo.md): Agendas
// e Inasistencia. Con los mismos datos INVENTADOS dibuja las dos pantallas, la de su tablero de siempre (agendas-usuaria.js y
// aurora-bases.js) y la nueva, y compara las cifras publicadas mes por mes y con cada filtro. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const AUR = 'CLINICA AURORA', Q = '?campana=' + encodeURIComponent(AUR);
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const COMUN = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js'];
const NUEVO = ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {};
let admin, agendas, inas;
const get = async (u, token = admin) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token }); assert.equal(r.status, 200, u); return r.body; };

const MESES = ['2026-09', '2026-10', '2026-11', '2026-12'], ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-09', '2026-11'], ['2026-10', '2026-11', '2026-12']];
const USU = ['AURO01', 'AURO02', 'AURO03', 'RECEPCION'], ESP = ['CARDIOLOGIA', 'DERMATOLOGIA', 'PEDIATRIA', 'ORTOPEDIA'], ENT = ['EPS UNO', 'EPS DOS', ''], SEDE = ['NORTE', 'SUR'];
const PROF = Array.from({ length: 14 }, (_, i) => 'PROFESIONAL ' + String.fromCharCode(65 + i)), BASES = ['citas', 'cancelaciones', 'inasistencias'];

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  db.prepare("INSERT INTO alias_asesores (campana, alias, canonico, createdAt) VALUES (?,?,?,'2026-12-23')").run(AUR, 'AURO01', 'Asesora Inventada Uno');
  const A = db.prepare(`INSERT INTO agendas_usuaria (campana, mes, dia, sede, usuario, canal, tipoCita, tipoPaciente, rol, n, fechaCita, fechaSolicitud, especialidad, entidad, prof, base, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (?,?,'',?,?,'','','',?,?,?,?,?,?,?,?,'','-','2026-12-23')`);
  let i = 0;
  for (const mes of MESES) for (const base of BASES) for (let k = 0; k < 22; k++, i++) {
    const dia = String(1 + (i * 7) % 28).padStart(2, '0');
    // Las cancelaciones no traen la fecha de registro; en las demás, la cita se registró a veces el mes anterior.
    const reg = base === 'cancelaciones' ? '' : (i % 3 ? mes : '2026-' + String(Number(mes.slice(5)) - 1).padStart(2, '0')) + '-' + String(1 + (i * 5) % 28).padStart(2, '0');
    A.run(AUR, mes, SEDE[i % 2], USU[(i * 5) % 4], 'confirma', 1 + (i * 13) % 17, mes + '-' + dia, reg, ESP[(i * 3 + k) % 4], ENT[(i + k) % 3], PROF[(i * 11) % 14], base);
  }
  A.run(AUR, '2026-10', 'NORTE', 'AURO01', 'confirma', 5000, '2026-10-09', '2026-10-01', 'CARDIOLOGIA', 'EPS UNO', 'PROFESIONAL A', ''); // de la carga vieja, sin base: no cuenta
  A.run(AUR, '2026-10', 'NORTE', 'AURO01', 'crea', 7000, '2026-10-09', '2026-10-01', 'CARDIOLOGIA', 'EPS UNO', 'PROFESIONAL A', 'citas'); // «crea»: no cuenta
  const I = db.prepare("INSERT INTO aurora_inasistencia (campana, mes, especialidad, total, noAsistio, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,'','-','2026-12-23')");
  MESES.forEach((m, j) => ESP.forEach((e, k) => { if (j !== 3 || k < 2) I.run(AUR, m, e, 37 + j * 211 + k * 53, (j * 7 + k * 5) % 23); }));
  agendas = (await get('/calidad/agendas-usuaria/datos' + Q)).filas; inas = (await get('/calidad/aurora-inasistencia/datos' + Q)).filas;
  assert.equal(agendas.length, 4 * 3 * 22 + 1); assert.equal(inas.length, 14);
});

// Una página mínima: cada elemento guarda su HTML. Las gráficas del tablero de siempre se recogen en `charts`.
function pagina(guiones) {
  const els = {}, charts = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', dataset: {}, isConnected: true, style: {}, classList: { toggle: nada, add: nada }, setAttribute: nada, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null });
  const w = { console, setTimeout, clearTimeout, module: undefined, innerWidth: 1440, esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    document: { getElementById: el, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, gdGraficaHtml: (t, c, o) => t + c + ((o || {}).acciones || ''), _gdUmbralPara: () => null };
  w.window = w; vm.createContext(w);
  for (const f of [...COMUN, ...guiones]) vm.runInContext(leer('js', f), w, { filename: f });
  w._gd = { cliente: AUR, mesesSel: [], periodos: MESES, charts: {} }; w._gdChart = (id, c) => { charts[id] = c; };
  return { w, el, charts };
}
const series = (c) => (c ? { x: plano(c.data.labels), s: Object.fromEntries(c.data.datasets.map((d) => [d.label, plano(d.data)])) } : null);
// Lo publicado en una gráfica del tablero nuevo, por sus globos: { mes: { serie: cifra } }.
const limpio = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const globos = (html) => [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => { const l = limpio(m[1]).split('<br>').map((x) => x.replace(/<[^>]+>/g, '').replace('● ', '').trim()); return { k: l[0], v: Object.fromEntries(l.slice(1).map((x) => { const i = x.lastIndexOf(': '); return [x.slice(0, i), x.slice(i + 2)]; })) }; });
const num = (t) => Number(String(t).replace(/\./g, ''));

const N = pagina(NUEVO); N.w.onUsarCampana(AUR);
const V = pagina(['agendas-usuaria.js', 'aurora-bases.js']);
const estado = (tipo, filas, f = {}, mas = {}) => Object.assign({ tipo, filas: N.w._oaFilas(tipo, filas), f: Object.assign(N.w._oaFiltro(), f), base: '', g1: 'fechaCita', g2: 'usuario', mas: false, mesEsp: '' }, mas);

test('Agendas: cada mes, cada base y cada filtro dan las mismas cifras en las dos pantallas', async () => {
  V.w._auCache = {}; V.w._auCache[AUR] = { filas: agendas };
  const casos = [{}, { entidad: 'EPS UNO' }, { usuario: 'Asesora Inventada Uno' }, { usuario: 'AURO02' }, { especialidad: 'PEDIATRIA' }, { prof: 'PROFESIONAL C' }, { sede: 'SUR' }, { citaDesde: '2026-10-10' }, { citaHasta: '2026-11-15' }, { registroDesde: '2026-10-05' },
    { registroHasta: '2026-11-20' }, { registroDesde: '2026-09-10', registroHasta: '2026-10-20', sede: 'NORTE' }, { entidad: 'EPS DOS', especialidad: 'CARDIOLOGIA', sede: 'SUR', citaDesde: '2026-09-05', citaHasta: '2026-12-20' }];
  let comparadas = 0, conDatos = 0;
  for (const meses of ELEGIDOS) for (const base of ['', ...BASES]) for (const f of casos) for (const [g1, g2] of [['fechaCita', 'usuario'], ['fechaSolicitud', 'especialidad'], ['fechaCita', 'prof']]) for (const mas of g2 === 'prof' ? [false, true] : [false]) {
    const que = JSON.stringify([meses, base, f, g1, g2, mas]);
    Object.keys(V.charts).forEach((k) => delete V.charts[k]);
    V.w._gd.mesesSel = meses; Object.assign(V.w._auFiltrosActuales(AUR), { entidad: '', usuario: '', especialidad: '', prof: '', sede: '', citaDesde: '', citaHasta: '', registroDesde: '', registroHasta: '' }, f);
    Object.assign(V.w._auEstadoAg(AUR), { base, g1, g2, verMas: mas });
    await V.w._auRender({ campana: AUR, vista: 'agendas' }, 0);
    const antesMes = series(V.charts['gd-c0-au-g1']), antesR = series(V.charts['gd-c0-au-g2']), sin = /Sin agendas con estos filtros/.test(V.el('gd-p0').innerHTML);
    const s = estado('agbases', agendas, Object.assign({ meses }, f), { base, g1, g2, mas });
    N.w.oaQuitarAusentes(s); const html = N.w.oaAgendasHtml(s);
    assert.doesNotMatch(html, /NaN|undefined/, que); comparadas++;
    if (sin) { assert.match(html, /Sin agendas con estos filtros/, que); continue; }
    conDatos++;
    const [porMes, ranking] = html.split('Agendas por mes</h3>')[1].split(/<div class="on-card on-chart-card">/);
    if (!antesMes) assert.match(porMes, /Sin citas con fecha para esta vista/, que);
    else {
      const ahora = globos(porMes);
      assert.deepEqual(ahora.map((x) => x.k.toLowerCase()), antesMes.x.map((x) => x.toLowerCase()), que);
      for (const n of Object.keys(antesMes.s)) assert.deepEqual(ahora.map((x) => num(x.v[n])), antesMes.s[n], que + ' ' + n);
      assert.deepEqual(Object.keys(ahora[0].v), Object.keys(antesMes.s), que);
    }
    assert.equal(/no traen? fecha de registro/.test(porMes), /no traen? fecha de registro/.test(V.el('au-g1-0').innerHTML), que);
    const R = globos(ranking), totales = [...ranking.matchAll(/on-hb-n">([^<]*)</g)].map((m) => num(m[1]));
    if (!antesR) { assert.match(ranking, /Sin datos de/, que); continue; }
    assert.deepEqual(R.map((x) => x.k), antesR.x, que);
    const deBase = Object.keys(antesR.s).filter((n) => n !== 'Total');
    assert.deepEqual(totales, antesR.s.Total || antesR.s[deBase[0]], que);
    for (const n of deBase) assert.deepEqual(R.map((x) => (x.v[n] ? num(x.v[n]) : 0)), antesR.s[n], que + ' ' + n);
    assert.equal((/Ver más \((\d+)\)/.exec(ranking) || [])[1], (/Ver más \((\d+)\)/.exec(V.el('au-g2-0').innerHTML) || [])[1], que);
  }
  assert.equal(comparadas, ELEGIDOS.length * 4 * casos.length * 4); assert.ok(conDatos > comparadas / 2, conDatos + ' de ' + comparadas);
});

test('Agendas: las opciones de cada filtro salen del mes y la base, como siempre, y lo cargado sin base no entra', async () => {
  for (const meses of ELEGIDOS) for (const base of ['', 'cancelaciones']) {
    V.w._gd.mesesSel = meses; Object.assign(V.w._auEstadoAg(AUR), { base }); V.w._auFiltro = {};
    await V.w._auRender({ campana: AUR, vista: 'agendas' }, 0);
    const ops = (html, attr, k) => [...new RegExp(attr + '="' + k + '"[^>]*>([\\s\\S]*?)</select>').exec(html)[1].matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    const nuevo = N.w.oaFiltrosHtml(estado('agbases', agendas, { meses }, { base })), viejo = V.el('gd-p0').innerHTML;
    for (const k of ['entidad', 'usuario', 'especialidad', 'prof', 'sede']) { const a = ops(viejo, 'data-au-campo', k); assert.ok(a.length, k); assert.deepEqual(ops(nuevo, 'data-oa-f', k), a, k); }
  }
  assert.ok(!estado('agbases', agendas).filas.some((r) => r.n >= 5000));
});

test('Inasistencia: por mes, el promedio y cada especialidad de cada mes, iguales en las dos pantallas', async () => {
  V.w._abCache = {}; V.w._abCache[AUR] = { inasistencia: { filas: inas } };
  V.w._abCargar = async () => ({ filas: inas });
  for (const meses of ELEGIDOS) {
    V.w._gd.mesesSel = meses; const st = V.w._abEstado(AUR);
    st.ina = 'mes'; await V.w._abRenderInasistencia({ campana: AUR }, 1);
    const antes = series(V.charts['gd-c1-ab-ina']), prom = /promedio de los meses: <b>([^<]+)</.exec(V.el('gd-p1').innerHTML)[1];
    const s = estado('inaesp', inas, { meses }), html = N.w.oaInasistenciaHtml(s), mes = html.split('Inasistencia por especialidad</h3>')[0];
    assert.deepEqual(globos(mes).map((x) => [x.k.toLowerCase(), x.v['% inasistencia']]), antes.x.map((x, i) => [x.toLowerCase(), V.w.abPct(antes.s['% inasistencia del mes'][i])]), meses.join());
    assert.equal(/promedio de los meses: <b>([^<]+)</.exec(mes)[1], prom); assert.equal(/>Promedio [\d,]+/.test(mes), antes.x.length > 1, 'la línea del promedio, solo con varios meses');
    for (const m of meses.length ? meses : MESES) {
      st.ina = 'especialidad'; st.inaMes = m; await V.w._abRenderInasistencia({ campana: AUR }, 1);
      const e = series(V.charts['gd-c1-ab-ina']); s.mesEsp = m;
      const esp = N.w.oaInasistenciaHtml(s).split('Inasistencia por especialidad</h3>')[1];
      const filas = [...esp.matchAll(/<li class="on-hb-row on-hb-ina" title="([^"]+)">[\s\S]*?on-hb-n">([^<]+)<\/div><div class="on-hb-p">([^<]+) \/ ([^<]+)</g)];
      assert.deepEqual(filas.map((x) => [x[1], x[2].replace(/\s/g, '')]), e.x.map((x, i) => [x, N.w.onFmtP(e.s['% inasistencia'][i]).replace(/\s/g, '')]), m);
      for (const x of filas) { const r = inas.find((y) => y.mes === m && y.especialidad === x[1]); assert.deepEqual([num(x[3]), num(x[4])], [r.noAsistio, r.total]); }
    }
  }
  assert.equal((N.w.oaInasistenciaHtml(estado('inaesp', inas)).match(/citas con estado «No asistió» ÷ total de citas/g) || []).length, 2);
});

test('el menú de Clínica Aurora trae Agendas e Inasistencia; ORLANT, Infondo y Bivett no cambian', () => {
  const de = (c) => { N.w.onUsarCampana(c); return plano(N.w.onSeccionesVisibles(true, true, { ina: true, ord: true, correo: true }).map((x) => x.key)); };
  assert.deepEqual(de(AUR).filter((k) => k === 'agbases' || k === 'inaesp'), ['agbases', 'inaesp']); // el menú completo: aurora-nuevo-parte4a-23dic
  for (const c of ['ORLANT', 'INFONDO', 'CLINICA BIVETT']) assert.ok(!de(c).some((k) => k === 'agbases' || k === 'inaesp'), c);
  N.w.onUsarCampana(AUR);
});

test('sigue solo para el administrador, y el tablero de siempre no cambia', async () => {
  assert.equal(require('../tablero-campanas').CAMPANAS[AUR].soloAdmin, true);
  const panel = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(AUR).layout;
  assert.match(panel, /agendas_usuaria_panel/); assert.match(panel, /aurora_inasistencia_panel/);
});
