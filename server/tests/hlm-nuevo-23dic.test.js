// hlm-nuevo-23dic.test.js — Hospital La María al estilo del ORLANT nuevo, primer PR (docs/plan-hlm-nuevo.md, OK del usuario, 23/12/2026): una
// ficha por sede, solo para el administrador. Con los mismos datos INVENTADOS dibuja la pantalla de siempre y la nueva de cada sede y compara
// las cifras mes por mes y con cada filtro; una sede nunca trae nada de la otra ni del padre. WhatsApp y la salida por sede están pendientes de
// Edwin: sin datos, su aviso; con datos, lo mismo que el tablero de siempre. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const TC = require('../tablero-campanas');
const ONS = require('../orlant-nuevo');

const HLM = 'HOSPITAL LA MARIA', CAS = 'HOSPITAL LA MARIA - CASTILLA', S33 = 'HOSPITAL LA MARIA - SEDE 33', SEDES = [CAS, S33];
const RUTA = { [CAS]: '/hlm-castilla/nuevo', [S33]: '/hlm-sede33/nuevo' }, SKILL = { [CAS]: '4032-LINEA INVENTADA CASTILLA', [S33]: '4316-LINEA INVENTADA 33' };
const Q = (c) => '?campana=' + encodeURIComponent(c);
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const COMUN = ['kpi-tarjeta-logic.js', 'clasificacion-asesores-logic.js', 'mes-nombre-logic.js', 'fecha-limites-logic.js', 'texto-formato-logic.js', 'duplicados-exactos-logic.js', 'trafico-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js',
  'lineas-internas-logic.js', 'tipificacion-logic.js', 'total-trafico.js', 'calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js', 'calidad-asesor-logic.js'].filter((f) => fs.existsSync(path.join(__dirname, '..', '..', 'public', 'js', f)));
const NUEVO = ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js', 'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {};
let admin;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u); return r.body; };
const MESES = ['2026-10', '2026-11', '2026-12'], ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-10', '2026-12']];
const ITEMS = [{ n: 1, cat: 'Saludo', label: 'Saluda y se presenta', weight: 60, critico: false }, { n: 2, cat: 'Datos', label: 'Valida los datos', weight: 40, critico: true }];
const DE = { [CAS]: ['ANA DE CASTILLA', 'BETO DE CASTILLA'], [S33]: ['CARO DE LA 33', 'DANI DE LA 33'] };
const pl = {};
async function cuenta(rol, perms) {
  const user = 'hlm23_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234');
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'x')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,'LLAMADAS',?,?,'09:00:00',?,?,'inbound',?,'x')");
  SEDES.forEach((c, z) => MESES.forEach((mes, j) => {
    for (let k = 0; k < 12; k++) { const t = 40 + z * 1000 + j * 37 + k * 13, a = t - (k * 7 + j) % 23; F.run(c, mes + '-' + String(1 + k * 2).padStart(2, '0'), SKILL[c], t, a, k === 5 ? null : t - a, k === 3 ? null : 60 + (k * 7 + z) % 40 + 0.37, k === 4 ? null : 5 + k, k % 3 ? 20 + k : 0, 200 + k * 9 + z); }
    for (let k = 0; k < 90; k++) T.run(c, DE[c][k % 2], mes + '-' + String(1 + k % 28).padStart(2, '0'), 'MOTIVO_' + (z ? 'TREINTAYTRES' : 'CASTILLA') + '_' + (k * k) % (6 + j), SKILL[c], z ? '4316' : '4032');
  }));
  // El padre: agosto, sin repartir. Nunca sale en una sede.
  F.run(HLM, '2026-08-03', 'LINEA DEL PADRE', 7777, 7000, 777, 50, 9, 9, 99);
  db.prepare('DELETE FROM calidad_plantillas WHERE campana = ?').run(HLM);
  const P = db.prepare("INSERT INTO calidad_plantillas (campana, nombre, version, principal, engine, items, activo, updatedAt) VALUES (?,?,?,?,'standard',?,?,'x')");
  const nueva = (nombre, v, prin, act) => Number(P.run(HLM, nombre, v, prin, JSON.stringify(ITEMS), act).lastInsertRowid);
  pl[CAS] = [nueva('Hospital La María · Sede Castilla', 1, 0, 0), nueva('Hospital La María · Sede Castilla', 2, 1, 1)]; pl[S33] = [nueva('Hospital La María · Sede 33', 1, 0, 1)]; pl.otra = nueva('Hospital La María · general', 1, 0, 1);
  const M = db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, observaciones, createdAt, plantillaId) VALUES (?,?,?,?,'LLAMADA',?,'3000000000','COD','Evaluadora inventada',?,?,?,?,'x',?)");
  const mon = (asesor, mes, k, plId) => { const a = { 1: k % 3 ? 'SI' : 'NO', 2: k % 4 ? 'SI' : 'NO' }; M.run(HLM, asesor, mes + '-' + String(1 + k).padStart(2, '0'), mes, 'LL-' + plId + '-' + k, JSON.stringify(a), 100 - (a[1] === 'NO' ? 60 : 0) - (a[2] === 'NO' ? 40 : 0), a[2] === 'NO' ? 1 : 0, k % 5 ? '' : 'Texto inventado ' + k, plId); };
  for (const mes of MESES.slice(1)) for (let k = 0; k < 14; k++) { mon(DE[CAS][k % 2], mes, k, pl[CAS][k % 5 === 1 ? 0 : 1]); if (k < 9) mon(DE[S33][k % 2], mes, k, pl[S33][0]); }
  mon('EVA DEL PADRE', '2026-12', 1, pl.otra); mon(DE[CAS][0], '2026-12', 20, null); // una plantilla sin sede, y un monitoreo sin plantilla (cuenta con la principal)
});

// Una página mínima: cada elemento guarda su HTML. Las gráficas del tablero de siempre se recogen en `charts`.
function pagina(guiones) {
  const els = {}, charts = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', clientWidth: 660, dataset: {}, isConnected: true, style: {}, classList: { toggle: nada, add: nada, contains: () => false }, setAttribute: nada, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null });
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const w = { console, setTimeout, clearTimeout, URLSearchParams, module: undefined, innerWidth: 1440, esc: e, escArg: (s) => "'" + e(s) + "'", apiRequest: (m, u) => get(u), currentUser: { rol: 'ADMIN' }, CAL_DB: {}, CAL_PLANTILLAS_TODAS: [],
    document: { getElementById: el, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, gdGraficaHtml: (t, c, o) => t + c + ((o || {}).acciones || ''), _gdUmbralPara: () => null,
    loPie: () => ({ plugins: {} }), lo: () => ({ plugins: {}, scales: { x: {}, y: {} } }), loFmt: (o) => o, leyendaColorTexto: () => '#000', CG: '#0a0', CO: '#a60', CR: '#a00', paletaColoresSinRepetir: (l) => l.map(() => '#000'), _caPill: (c) => c.t, _caPct: (n) => n + '%', _caTieneNo: (m) => Object.values(m.answers || {}).includes('NO') };
  w.window = w; vm.createContext(w);
  const charts_ = leer('js', 'charts.js'), ini = charts_.indexOf('function gdFmtValor'); vm.runInContext(charts_.slice(ini, charts_.indexOf('\n}\n', ini) + 3), w); // el formato de las cifras de siempre
  for (const f of [...COMUN, ...guiones]) vm.runInContext(leer('js', f), w, { filename: f });
  w._gd = { cliente: HLM, mesesSel: [], periodos: MESES, charts: {} }; w._gdMeses = () => w._gd.mesesSel; w._gdChart = (id, c) => { charts[id] = c; };
  return { w, el, charts };
}
const series = (c) => (c ? { x: plano(c.data.labels), s: Object.fromEntries(c.data.datasets.map((d) => [d.label, plano(d.data)])) } : null);
const limpio = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const texto = (s) => limpio(s.replace(/<[^>]+>/g, '')).trim();
// Lo publicado en una gráfica nueva, por sus globos: [{ k, v: { serie: cifra } }] y, aparte, sus renglones.
const renglones = (html) => [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => limpio(m[1]).split('<br>').map((x) => limpio(x.replace(/<[^>]+>/g, '')).replace('● ', '').trim()));
const globos = (html) => renglones(html).map((l) => ({ k: l[0], v: Object.fromEntries(l.slice(1).map((x) => { const i = x.lastIndexOf(': '); return [x.slice(0, i), x.slice(i + 2)]; })) }));
const num = (t) => Number(String(t).replace(/[^\d,-]/g, '').replace(',', '.'));
const cifras = (html) => Object.fromEntries([...html.matchAll(/<div><b[^>]*>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/div>/g)].map((m) => [texto(m[2]), texto(m[1])]));

const N = pagina(NUEVO), V = pagina(['tipificacion.js', 'ver-observacion.js', 'calidad-panel.js']);
V.w._gd.periodos = MESES;
const usar = (c) => { N.w.onUsarCampana(c); V.w._gd.cliente = c; };
const estado = (tipo, filas, meses) => Object.assign({ tipo, filas, f: Object.assign(N.w._oaFiltro(), { meses }) }, N.w.OA_TIPOS[tipo].estado());
const layout = (c) => JSON.parse(db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(c).layout).tabs;
const deSiempre = vm.createContext(Object.assign({}, require('../../public/js/trafico-logic.js')));
vm.runInContext(/function _traficoTotalesLlamadas\(filas\)\{[\s\S]*?\n\}\n/.exec(leer('js', 'trafico.js'))[0], deSiempre);
const T = require('../../public/js/trafico-logic.js');
const abrir = (c, meses) => { usar(c); const o = N.w._on; Object.assign(o, { canal: 'call', seccion: 'inbound', metrica: null, mes: false, skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {} }); Object.assign(o.f, { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' });
  N.w.onIniciar(JSON.parse(ONS.datosTexto(db, c))); o.f.meses = meses || []; return o; };

test('dos fichas, una por sede y ninguna del padre; las secciones son las pestañas de hoy', () => {
  N.w.isFullAdmin = () => true;
  for (const c of SEDES) {
    usar(c); const F = N.w.onFicha(), S = TC.ficha(c);
    assert.equal(F.ruta, RUTA[c]); assert.equal(S.ruta, RUTA[c]); assert.equal(S.nombre, F.nombre); assert.equal(S.soloAdmin, true); assert.equal(F.soloAdmin, true);
    assert.deepEqual([F.titulo, F.padre], ['Hospital La María', HLM]); assert.equal(F.sede, c === CAS ? 'Sede Castilla' : 'Sede 33'); assert.ok(!F.logo, 'sin logo hasta que Edwin lo mande');
    // Cada pestaña de hoy tiene su sección: no se pierde ninguna.
    const donde = { trafico_combo: 'inbound', trafico_whatsapp_combo: 'inbound', salida_panel: 'outbound', total_trafico_panel: 'ttrafico', tipificacion_panel: 'tipif', calidad_monitoreos_panel: 'calidad' };
    const hoy = layout(c).flatMap((t) => t.panels).map((p) => donde[p.tipo]); assert.ok(hoy.every(Boolean), 'una pestaña sin lugar en el nuevo');
    assert.deepEqual(plano(N.w.onSeccionesVisibles(true, true, {}).map((x) => x.key)), [...new Set(hoy)]);
  }
  assert.equal(TC.tiene(HLM), false); assert.equal(N.w.onTieneTablero(HLM), false); assert.throws(() => ONS.datos(db, null, HLM), /no tiene el tablero nuevo/);
});

test('solo el administrador: 403 a los demás roles en las rutas de las dos sedes, y sin botón', async () => {
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + HLM]: true, ['campana_' + HLM]: true, ['cliente_' + CAS]: true, ['campana_' + CAS]: true, ['cliente_' + S33]: true, ['campana_' + S33]: true };
  const quienes = { supervisor: await cuenta('SUPERVISOR', marcada), gerencia: await cuenta('GERENCIA', marcada), calidad: await cuenta('CALIDAD', marcada), cliente: await cuenta('CLIENTES_DASH', marcada), auxiliar: await cuenta('AUX_ADMIN', marcada) };
  for (const c of SEDES) for (const r of ['/datos', '/calidad']) {
    assert.equal((await request(app).get('/api' + RUTA[c] + r)).status, 401);
    for (const [q, tk] of Object.entries(quienes)) { const x = await pedir(RUTA[c] + r, tk); assert.equal(x.status, 403, q + r); assert.doesNotMatch(JSON.stringify(x.body), /INVENTAD/); }
    assert.equal((await pedir(RUTA[c] + r)).status, 200);
  }
  for (const [q, tk] of Object.entries(quienes)) assert.deepEqual((await get('/dashboard/clientes', tk)).piloto, [], q);
  const suyo = await get('/dashboard/clientes'); for (const c of SEDES) { assert.ok(suyo.piloto.includes(c)); assert.ok(!suyo.tableros.includes(c), 'su tarjeta sigue abriendo el de siempre'); }
  assert.ok(!suyo.piloto.includes(HLM));
});

test('Llamadas: por día, por mes y en cada periodo, las mismas cifras que el tablero de siempre de esa sede', async () => {
  const como = (x) => ({ k: x.periodo, i: x.totalLlamadas, a: x.contestadas, b: x.llamadasAbandonadas, pa: x.nivelAtencionPct, pb: x.tasaAbandonoPct, n20: x.serviceLevel20secPct, asa: x.asaSegundos, ata: x.ataSegundos, aht: x.ahtSegundos });
  const solo = (A) => Object.fromEntries(['k', 'i', 'a', 'b', 'pa', 'pb', 'n20', 'asa', 'ata', 'aht'].map((k) => [k, A[k]])), r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
  for (const c of SEDES) {
    const filas = await get('/calidad/nivel-servicio/diario' + Q(c)); assert.equal(filas.length, 36); assert.ok(filas.every((f) => f.skillName === SKILL[c]));
    for (const meses of ELEGIDOS) {
      const f = meses.length ? filas.filter((x) => meses.includes(x.fecha.slice(0, 7))) : filas, o = abrir(c, meses), mias = N.w.onFiltrarFlujo(o.datos.call, o.f);
      assert.equal(mias.length, f.length);
      for (const [g, m] of [['dia', false], ['mes', true]]) assert.deepEqual(plano(N.w.onPorPeriodo(mias, m)).map(solo), T.traficoAgregar(f, { granularidad: g, combinar: true }).map(como), c + g);
      const A = N.w.onAgregar(mias), V1 = deSiempre._traficoTotalesLlamadas(f), [todo] = T.traficoAgregar(f, { granularidad: 'anio', combinar: true });
      assert.deepEqual([A.i, A.a, A.b, r1(A.pa), r1(A.pb), A.n20, A.asa, A.aht, A.ata], [V1.total, V1.contestadas, V1.abandonadas, V1.nivelAtencion, V1.tasaAbandono, V1.nivelServicio, todo.asaSegundos, T.traficoAhtPromedioPeriodo(f), T.traficoAtaPromedioPeriodo(f)], c + meses);
      const html = N.w.onInboundHtml(); assert.doesNotMatch(html, /NaN|undefined|Aurora|ORLANT/); assert.ok(!html.includes(SKILL[c === CAS ? S33 : CAS]) && !html.includes('LINEA DEL PADRE'));
    }
  }
});

test('Total tráfico: las tarjetas y las tres líneas de cada mes; dice lo que falta por definir', async () => {
  for (const c of SEDES) {
    usar(c); const filas = await get('/calidad/total-trafico/mensual' + Q(c)); assert.deepEqual(filas.map((f) => f.mes), MESES);
    for (const meses of ELEGIDOS) {
      V.w._gd.mesesSel = meses; await V.w._totalTraficoRenderPanel({ campana: c, titulo: 'Total tráfico' }, 0);
      const antes = [...V.el('gd-p0').innerHTML.matchAll(/<div class="kv">([^<]*)<\/div><div class="kl">([^·<]*)/g)].map((m) => [m[2].trim(), num(m[1])]), g = series(V.charts['tt-c-0']);
      const html = N.w.oaTotalHtml(estado('ttrafico', filas, meses)), G = globos(html);
      assert.equal(antes.length, 3); assert.deepEqual([...html.matchAll(/on-kpi-val">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [m[2], num(m[1])]), antes);
      assert.deepEqual(G.map((x) => x.k), g.x); for (const n of Object.keys(g.s)) assert.deepEqual(G.map((x) => num(x.v[n])), g.s[n], c + n);
      assert.match(html, /Este total todavía no trae el WhatsApp ni la salida de esta sede/);
    }
    const con = filas.map((f) => Object.assign({}, f, { whatsappEntrada: 5, llamadasSalida: 3 })); assert.doesNotMatch(N.w.oaTotalHtml(estado('ttrafico', con, [])), /todavía no trae/, 'con datos, el aviso se va');
  }
  N.w.onUsarCampana('CLINICA AURORA'); assert.doesNotMatch(N.w.oaTotalHtml(estado('ttrafico', [{ mes: '2026-12', llamadasEntrada: 5 }], [])), /todavía no trae/, 'Aurora, igual');
});

test('Tipificación de cada sede: cada mes, asesor, skill y tipo dan los mismos totales y porciones; el WhatsApp, pendiente', async () => {
  let n = 0;
  for (const c of SEDES) {
    usar(c); const op = Object.fromEntries(await Promise.all(['LLAMADAS', 'WHATSAPP'].map(async (k) => [k, await get('/calidad/tipificacion/opciones' + Q(c) + '&canal=' + k)]))), panel = Object.assign({}, layout(c).flatMap((t) => t.panels).find((p) => p.tipo === 'tipificacion_panel'), { campana: c });
    assert.deepEqual(op.LLAMADAS.agentes, DE[c]); const t = N.w.OA_TIP[0];
    for (const meses of ELEGIDOS) for (const agente of ['', DE[c][1]]) for (const skill of ['', op.LLAMADAS.skills[0]]) for (const sentido of ['', 'entrada', 'salida']) {
      const s = estado('tipif', { op }, meses), que = JSON.stringify([c, meses, agente, skill, sentido]); Object.keys(V.charts).forEach((k) => delete V.charts[k]); V.w._gd.mesesSel = meses;
      Object.assign(s.c.LLAMADAS, { agente, skill, sentido }); V.el('tipif-f-agente-0-LLAMADAS').value = agente; V.el('tipif-f-skill-0-LLAMADAS').value = skill; V.el('tipif-f-tipo-0-LLAMADAS').value = sentido;
      await V.w._tipificacionRenderPanel(panel, 0); s.c.LLAMADAS.datos = await get(N.w.oaTipUrl(s, t)); n++;
      // Las tarjetas «Salida General» y «Salida 3P»: hoy, en cero en el de siempre; en el nuevo, el aviso. Con salida, las mismas cifras.
      const deHoy = [...V.el('tipif-lineas-0-LLAMADAS').innerHTML.matchAll(/kv">([^<]*)<\/div><div class="kl">([^<]*)/g)].map((m) => [m[2], m[1]]); assert.deepEqual(deHoy, [['Salida General', '0'], ['Salida 3P', '0']], que);
      assert.match(N.w._oaTipLineas(t, s.c.LLAMADAS), /Salida General y Salida 3P: pendientes/, que);
      const L = { general: 7, p3: 4, sinClasificar: 2, salida: 13 }; assert.deepEqual(cifras(N.w._oaTipLineas(t, { datos: { lineas: L } })), Object.fromEntries(V.w.clasifTarjetasSalida(L).tarjetas.map((x) => [x.etiqueta, String(x.valor)])));
      const g = V.charts['tipif-c-0-LLAMADAS'], html = N.w.oaTipHtml(t, s.c.LLAMADAS, 1100), C = cifras(html), kv = /<div class="kv">([^<]*)<\/div>/.exec(V.el('tipif-salida-0-LLAMADAS').innerHTML);
      if (!g) { assert.equal(sentido, 'salida', que); assert.match(html, /Sin datos de Llamadas/); continue; }
      assert.equal(C['Total llamadas'] === undefined ? C['Llamadas de ' + sentido] : C['Total llamadas'], kv[1], que);
      assert.deepEqual(renglones(html).map((x) => x[0]), plano(g.data.labels), que);
      assert.deepEqual(renglones(html).map((x) => x[1]), plano(g.data.datasets[0].data).map((x) => V.w.tipificacionCantidadPct(x, g.data.datasets[0].verDatosTodas.total).replace(' (', ' ' + t.unidad + ' · ').replace(')', '')), que);
      assert.ok(plano(g.data.labels).every((x) => !(c === CAS ? /treinta/i : /castilla/i).test(x)), que);
    }
  }
  assert.equal(n, 2 * 5 * 2 * 2 * 3);
});

test('Calidad por sede: los monitoreos del padre que son de esa sede, con las mismas cifras de su pestaña, y nada de la otra', async () => {
  const pls = await get('/calidad/plantillas/todas?inactivas=1'); V.w.CAL_PLANTILLAS_TODAS = pls; V.w._cmpGraficas = nada; N.w.isFullAdmin = () => true;
  for (const c of SEDES) {
    usar(c); const suyos = await get('/monitoreos' + Q(c)), nuevo = await get(RUTA[c] + '/calidad'), ids = (l) => l.map((m) => m.id).sort((a, b) => a - b);
    assert.equal(suyos.length, c === CAS ? 29 : 18); assert.deepEqual(ids(nuevo.monitoreos), ids(suyos)); assert.deepEqual(nuevo.plantillas.map((p) => p.id).sort(), pl[c].slice().sort());
    const otra = c === CAS ? S33 : CAS, txt = JSON.stringify(nuevo); for (const x of [...DE[otra], 'EVA DEL PADRE', '3000000000']) assert.ok(!txt.includes(x), x);
    V.w.CAL_DB[c] = { monitoreos: suyos };
    for (const meses of ELEGIDOS) for (const asesores of [null, [DE[c][0]]]) for (const plId of [null, ...pl[c]]) {
      const que = JSON.stringify([c, meses, asesores, plId]);
      V.w._cmpFiltro = { [c]: { clave: 'todos', meses, asesores, q: '' } }; V.w._cmpEstado = { [c]: plId }; V.w._cmpVerTodas = { [c]: true }; V.w._gd.mesesSel = [];
      V.w._cmpRender({ tipo: 'calidad_monitoreos_panel', campana: c, mesesPropios: true }, 2);
      const H = Object.fromEntries(plano(V.w._cmpHojasExport(c)).map((h) => [h.titulo, h.filas])); Object.assign(N.w._on.cal, { datos: nuevo, plId, meses, asesores, verTodas: true });
      const html = N.w.onCalidadHtml(); if (!H['Calidad - Resumen']) { assert.match(html, /Ninguna llamada con fallas/, que); continue; }
      const R = H['Calidad - Resumen'][0], K = Object.fromEntries([...html.matchAll(/on-kpi-valor">([^<]*)<\/span><span class="on-kpi-label">([^<]*)</g)].map((m) => [m[2], m[1]]));
      assert.deepEqual([K['Monitoreos calificados'], K['Promedio general'], K['Asesores evaluados']], [String(R['Monitoreos calificados']), N.w.onFmtP(R['Promedio general (%)']), String(R['Asesores evaluados'])], que);
      const v = N.w._on.cal.vista; assert.equal(v.fallas.length, (H['Calidad - Llamadas con fallas'] || []).length, que);
    }
    // El Diccionario, el mismo que abre su pestaña.
    const dl = V.w.cmpPlantillaDiccionario(c, null, pls), dn = N.w.onCalPlantillaDicc(nuevo, N.w.onCalPlantillaPorDefecto(nuevo));
    assert.equal(dn.id, dl ? dl.id : pl[c][0], c);
  }
});

test('Calidad de las campañas sin sedes: exactamente las mismas filas y plantillas de antes', () => {
  const M = db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, evaluador, answers, puntaje, fallos, createdAt) VALUES (?,'UNA INVENTADA','2026-12-01','2026-12','Evaluadora inventada','{}',90,0,'x')");
  for (const c of ['ORLANT', 'INFONDO', 'CLINICA BIVETT', 'CLINICA AURORA']) {
    M.run(c); const d = ONS.datosCalidad(db, { id: 1, rol: 'ADMIN' }, c);
    assert.deepEqual(d.monitoreos.map((m) => m.id), db.prepare('SELECT id FROM monitoreos WHERE campana = ? ORDER BY id DESC').all(c).map((r) => r.id), c); assert.ok(d.monitoreos.length > 0);
    assert.deepEqual(d.plantillas.map((p) => p.id), db.prepare('SELECT id FROM calidad_plantillas WHERE campana = ? ORDER BY principal DESC, id').all(c).map((r) => r.id), c);
  }
});

test('lo pendiente de Edwin: el espacio con su aviso, sin ninguna cifra, y volver conserva el mes', () => {
  for (const c of SEDES) {
    const o = abrir(c, ['2026-11']); assert.match(N.w.onCanalesHtml(), /WhatsApp/, 'el canal se puede abrir');
    N.w.onCambiarCanal('wpp', true); o.canal = 'wpp'; const w = N.w._onPendiente(); assert.match(w, /WhatsApp de esta sede: pendiente/); assert.match(w, /qué colas de WhatsApp son de esta sede/); assert.doesNotMatch(w.replace(/<[^>]+>/g, ''), /\d/);
    N.w.onCambiarCanal('call', true); assert.deepEqual(plano(o.f.meses), ['2026-11'], 'el mes elegido sigue');
    o.seccion = 'outbound'; const s = N.w._onPendiente(); assert.match(s, /Tráfico Outbound: pendiente/); assert.match(s, /llegan sin la sede/); o.seccion = 'inbound'; assert.equal(N.w._onPendiente(), '');
    assert.match(N.w.oaTipHtml ? N.w.onPendienteHtml('wpp', 'WhatsApp de esta sede') : '', /pendiente/);
  }
  // En Tipificación, con un mes elegido también: el WhatsApp dice que está pendiente, no «sin datos».
  for (const meses of [[], ['2026-11']]) for (const c of [CAS, 'CLINICA AURORA']) {
    usar(c); const x = estado('tipif', { op: { LLAMADAS: { meses: MESES }, WHATSAPP: { meses: [] } } }, meses), t = N.w.OA_TIP[1], caja = { innerHTML: '', setAttribute: nada, querySelectorAll: () => [], querySelector: () => null };
    Object.assign(x.c.WHATSAPP, { url: N.w.oaTipUrl(x, t), datos: { porTipo: { total: 0, filas: [] } } }); N.w._oaTipPintar(x, { isConnected: true, querySelector: () => caja, querySelectorAll: () => [] }, t);
    assert.equal(/WhatsApp de esta sede: pendiente/.test(caja.innerHTML), c === CAS, c + meses); assert.equal(/Sin datos/i.test(caja.innerHTML), c !== CAS, c + meses);
  }
  usar('CLINICA AURORA'); assert.equal(N.w.onPendienteHtml('wpp', 'x'), '', 'Aurora no tiene nada pendiente');
});

test('el encabezado: el hospital, la sede y «Cambiar sede», que vuelve a la pantalla de las sedes', () => {
  const html = leer('index.html'); assert.match(html, /id="on-sede" class="gd-sede hidden"/); assert.match(html, /id="on-cambiar-sede-btn"[^>]*data-onclick="onCambiarSede\(\)"/);
  const cls = {}; for (const id of ['on-title', 'on-sede', 'on-cambiar-sede-btn']) N.el(id).classList = { toggle: (k, on) => { (cls[id] || (cls[id] = {}))[k] = on; }, add: nada, contains: () => false };
  Object.assign(N.el('on-cliente-logo'), { getAttribute: () => '', style: { setProperty: nada } });
  usar(S33); N.w.onPintarCabecera(); assert.equal(N.el('on-title').textContent, 'Hospital La María'); assert.equal(N.el('on-sede').textContent, 'Sede 33'); assert.equal(cls['on-sede'].hidden, false); assert.equal(cls['on-cambiar-sede-btn'].hidden, false);
  const orden = []; N.w.closeOrlantNuevo = () => orden.push('nuevo'); N.w.closeGenericDashboard = () => orden.push('siempre'); N.w.gdAbrirSelectorSede = (p) => orden.push(p);
  N.w.onCambiarSede(); assert.deepEqual(orden, ['nuevo', 'siempre', HLM]);
  usar('CLINICA AURORA'); N.w.onPintarCabecera(); assert.equal(N.el('on-title').textContent, 'Clínica Aurora'); assert.equal(cls['on-sede'].hidden, true); assert.equal(cls['on-cambiar-sede-btn'].hidden, true); N.w.onCambiarSede(); assert.equal(orden.length, 3);
});
