// aurora-nuevo-parte4a-23dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, parte 4a (docs/plan-aurora-nuevo.md): Total tráfico,
// Encuestas, Tipificación y Calidad. Con los mismos datos INVENTADOS dibuja las dos pantallas, la de su tablero de siempre (total-trafico.js,
// aurora-bases.js, tipificacion.js y calidad-panel.js) y la nueva, y compara las cifras publicadas mes por mes y con cada filtro. Si algo no
// cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const AUR = 'CLINICA AURORA', Q = '?campana=' + encodeURIComponent(AUR);
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const COMUN = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'texto-formato-logic.js', 'duplicados-exactos-logic.js', 'trafico-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js',
  'lineas-internas-logic.js', 'tipificacion-logic.js', 'total-trafico.js', 'calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js', 'calidad-asesor-logic.js'].filter((f) => fs.existsSync(path.join(__dirname, '..', '..', 'public', 'js', f)));
const NUEVO = ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js', 'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo-mobilize.js', 'orlant-nuevo-mobilize-mas.js', 'orlant-nuevo-mobilize-encuesta.js', 'orlant-nuevo-basico.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {}, noche = '2026-12-23T00:00:00.000Z';
let admin, monitoreos, plantillas, calNuevo;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u); return r.body; };

const MESES = ['2026-09', '2026-10', '2026-11', '2026-12'], ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-09', '2026-11'], ['2026-10', '2026-11', '2026-12']];
const AGENTES = ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA', 'PRUEBA'], TIPOS = Array.from({ length: 23 }, (_, k) => 'MOTIVO_INVENTADO_' + (k + 1)).concat(['-']);
const ITEMS = [{ n: 1, cat: 'Saludo', label: 'Saluda y se presenta', weight: 40, critico: false }, { n: 2, cat: 'Datos', label: 'Valida los datos', weight: 30, critico: true }, { n: 3, cat: 'Cierre', label: 'Cierra la llamada', weight: 30, critico: false }];

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?,?,'LINEA DE ENTRADA',?,?,'x')");
  const W = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES (?,?,?,?,?,?,'x')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,?,'x')");
  const E = db.prepare("INSERT INTO aurora_encuestas (campana, mes, fecha, entidad, n, createdAt) VALUES (?,?,?,?,?,'x')");
  const LL = [['LINEA DE ENTRADA', 'inbound', '4009'], ['LINEA DE ENTRADA', 'inbound', '4009'], ['-', 'outbound_ma', ''], ['-', 'internalcall', ''], ['Skill 4166', 'inbound', '4166']];
  const WA = [['Whatsapp', 'inbound', '4019'], ['Confirmaciones whatsapp', 'inbound', '4062'], ['Recordaciones 3 dias', 'inbound', '4063'], ['WHATSAPP DE SALIDA', 'outbound_ma', '0'], ['Skill 4166', 'inbound', '4166']];
  MESES.forEach((mes, j) => {
    for (let k = 1; k <= 9; k++) { const d = mes + '-' + String(k * 2).padStart(2, '0'); F.run(AUR, d, 211 + j * 37 + k * 13, 190 + j * 31 + k * 11); W.run(AUR, k % 2 ? 'Whatsapp' : 'Confirmaciones WhatsApp', d, d, 90 + j * 17 + k * 7, 70 + j * 15 + k * 6); }
    for (let k = 0; k < 420; k++) {
      const s = LL[(k * 7 + j) % LL.length], w = WA[(k * 3 + j) % WA.length], d = mes + '-' + String(1 + (k * 11) % 28).padStart(2, '0');
      T.run(AUR, 'LLAMADAS', AGENTES[(k * 5 + j) % 4], d, TIPOS[(k * k + j * 3) % (j === 3 ? 7 : TIPOS.length)], s[0], s[1], s[2]);
      if (j < 3) T.run(AUR, 'WHATSAPP', AGENTES[(k * 3) % 4], d, TIPOS[(k * k * 2 + j) % TIPOS.length], w[0], w[1], w[2]); // diciembre, sin CDR de WhatsApp
    }
    for (let k = 0; k < (j === 2 ? 40 : 9); k++) E.run(AUR, mes, mes + '-' + String(1 + (k * 5) % 28).padStart(2, '0'), 'ENTIDAD INVENTADA ' + (1 + (k * 7) % 13), 1 + (k * 13 + j) % 900);
  });
  const PL = db.prepare("INSERT INTO calidad_plantillas (campana, nombre, version, principal, engine, items, activo, updatedAt) VALUES (?, 'Plantilla inventada', ?, 0, 'standard', ?, 1, 'x')");
  const pls = [1, 2].map((v) => Number(PL.run(AUR, v, JSON.stringify(ITEMS)).lastInsertRowid));
  const M = db.prepare(`INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, observaciones, createdAt, plantillaId) VALUES (?,?,?,?,'LLAMADA',?,'3000000000','COD','Evaluadora inventada',?,?,?,?,'x',?)`);
  MESES.forEach((mes, j) => { for (let k = 0; k < 19; k++) {
    const a = { 1: k % 3 ? 'SI' : 'NO', 2: (k + j) % 5 ? 'SI' : 'NO', 3: (k * j) % 4 === 1 ? 'NO' : 'SI' }, p = k === 7 ? null : 100 - ITEMS.reduce((t, it) => t + (a[it.n] === 'NO' ? it.weight : 0), 0) + (k % 4 === 2 ? 0.25 : 0);
    // Las observaciones: en noviembre y diciembre sí hay; en septiembre y octubre, ninguna.
    M.run(AUR, AGENTES[k % 3], mes + '-' + String(1 + k).padStart(2, '0'), mes, 'LL-' + j + '-' + k, JSON.stringify(a), p, a[2] === 'NO' ? 1 : 0, j >= 2 && k % 2 ? 'Texto <b>inventado</b> ' + k : '', pls[k % 6 === 5 ? 0 : 1]);
  } });
  monitoreos = await get('/monitoreos' + Q); plantillas = await get('/calidad/plantillas/todas?inactivas=1'); calNuevo = await get('/aurora/nuevo/calidad');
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
  w._gd = { cliente: AUR, mesesSel: [], periodos: MESES, charts: {} }; w._gdMeses = () => w._gd.mesesSel; w._gdChart = (id, c) => { charts[id] = c; };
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

const N = pagina(NUEVO); N.w.onUsarCampana(AUR);
const V = pagina(['aurora-bases.js', 'tipificacion.js', 'ver-observacion.js', 'calidad-panel.js']);
const panelDe = (tipo) => JSON.parse(db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(AUR).layout).tabs.flatMap((t) => t.panels || []).find((p) => p.tipo === tipo); // el panel real de Aurora
const estado = (tipo, filas, meses, mas) => Object.assign({ tipo, filas, f: Object.assign(N.w._oaFiltro(), { meses }) }, N.w.OA_TIPOS[tipo].estado(), mas);

test('Total tráfico: las tres tarjetas y las tres líneas de cada mes, iguales en las dos pantallas', async () => {
  const filas = await get('/calidad/total-trafico/mensual' + Q); assert.equal(filas.length, 4);
  for (const meses of ELEGIDOS) {
    V.w._gd.mesesSel = meses; await V.w._totalTraficoRenderPanel(Object.assign({ campana: AUR }, panelDe('total_trafico_panel')), 0);
    const antes = [...V.el('gd-p0').innerHTML.matchAll(/<div class="kv">([^<]*)<\/div><div class="kl">([^·<]*)/g)].map((m) => [m[2].trim(), num(m[1])]), g = series(V.charts['tt-c-0']);
    const html = N.w.oaTotalHtml(estado('ttrafico', filas, meses)), ahora = [...html.matchAll(/on-kpi-val">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [m[2], num(m[1])]);
    assert.equal(antes.length, 3); assert.deepEqual(ahora, antes, meses.join());
    const G = globos(html); assert.deepEqual(G.map((x) => x.k), g.x); assert.deepEqual(Object.keys(G[0].v), Object.keys(g.s));
    for (const n of Object.keys(g.s)) assert.deepEqual(G.map((x) => num(x.v[n])), g.s[n], meses.join() + ' ' + n);
  }
});

test('Total tráfico: las cifras de dos líneas que van juntas no se montan', () => {
  const dibujo = (l) => { const h = N.w.oaTotalHtml(estado('ttrafico', l.map(([a, b], i) => ({ mes: MESES[i], llamadasEntrada: a, whatsappEntrada: b })), [])); return h.split('<div class="on-leyenda">')[0]; };
  const por = (h) => { const r = {}; for (const m of h.matchAll(/class="on-sv-val" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)) (r[m[1]] || (r[m[1]] = [])).push({ y: Number(m[2]), t: m[3] }); return Object.values(r); };
  const r = por(dibujo([[4825, 5172], [4665, 4721], [0, 0], [40, 9000]]));
  assert.equal(r.length, 4); assert.deepEqual(r.map((x) => x.length), [3, 3, 1, 3], 'las tres cifras de cada mes; el mes en cero, una sola vez');
  for (const c of r) { const y = c.map((x) => x.y).sort((a, b) => a - b); for (let i = 1; i < y.length; i++) assert.ok(y[i] - y[i - 1] >= 13, JSON.stringify(c)); }
});

test('Encuestas: por mes, el promedio y, de cada mes, cada entidad y cada día, iguales en las dos pantallas', async () => {
  const filas = (await get('/calidad/aurora-encuestas/datos' + Q)).filas, r = { campana: AUR };
  for (const meses of ELEGIDOS) {
    V.w._gd.mesesSel = meses; const st = V.w._abEstado(AUR); st.enc = 'mes'; await V.w._abRenderEncuestas(r, 1);
    const antes = series(V.charts['gd-c1-ab-enc']), prom = (/promedio de los meses: <b>([^<]+)</.exec(V.el('gd-p1').innerHTML) || [])[1], s = estado('encuestas', filas, meses);
    const partes = (x) => x.split(/<h3>/).slice(1), [mes] = partes(N.w.oaEncuestasHtml(s));
    assert.deepEqual(globos(mes).map((x) => [x.k, num(x.v.Encuestas)]), antes.x.map((x, i) => [x, antes.s['Encuestas del mes'][i]]), meses.join());
    assert.equal((/promedio de los meses: <b>([^<]+)</.exec(mes) || [])[1], prom); assert.equal(/>Promedio [\d.,]+</.test(mes), antes.x.length > 1, 'la línea del promedio, solo con varios meses');
    assert.equal(s.mesDet, meses.length ? meses[meses.length - 1] : '2026-12', 'el detalle abre en el último mes de los elegidos');
    for (const m of meses.length ? meses : MESES) {
      s.mesDet = m; s.mas = true; st.encMes = m;
      const [, ent, dia] = partes(N.w.oaEncuestasHtml(s));
      st.enc = 'entidad'; await V.w._abRenderEncuestas(r, 1); let e = series(V.charts['gd-c1-ab-enc']);
      assert.deepEqual(globos(ent).map((x) => [x.k, num(x.v.Encuestas)]), e.x.map((x, i) => [x, e.s.Encuestas[i]]), m);
      st.enc = 'dia'; await V.w._abRenderEncuestas(r, 1); e = series(V.charts['gd-c1-ab-enc']);
      assert.deepEqual(globos(dia).map((x) => num(x.v.Encuestas)), e.s.Encuestas, m); assert.equal(globos(dia).length, new Set(filas.filter((x) => x.mes === m).map((x) => x.fecha)).size);
    }
  }
  const s = estado('encuestas', filas, ['2026-11']), html = N.w.oaEncuestasHtml(s);
  assert.match(html, /Ver más \(13\)/); assert.equal((html.match(/<li class="on-hb-row"/g) || []).length, 10, 'abre con las 10 primeras entidades'); assert.equal((html.match(/Las encuestas sin entidad no se cuentan/g) || []).length, 1);
});

test('Tipificación: cada mes, cada canal y cada filtro dan los mismos totales, porciones y porcentajes', async () => {
  const op = Object.fromEntries(await Promise.all(['LLAMADAS', 'WHATSAPP'].map(async (c) => [c, await get('/calidad/tipificacion/opciones' + Q + '&canal=' + c)]))), panel = Object.assign({}, panelDe('tipificacion_panel'), { campana: AUR });
  assert.deepEqual([panel.mostrarFiltroTipo, panel.mostrarTarjetasSalida], [true, true]);
  let comparadas = 0, vacias = 0;
  for (const meses of ELEGIDOS) for (const agente of ['', 'ANA INVENTADA', 'PRUEBA']) for (const n of [-1, 0, 1, 2]) for (const sentido of ['', 'entrada', 'salida']) {
    const s = estado('tipif', { op }, meses), que = (t) => JSON.stringify([meses, t.canal, s.c[t.canal].agente, s.c[t.canal].skill, sentido]);
    Object.keys(V.charts).forEach((k) => delete V.charts[k]); V.w._gd.mesesSel = meses;
    for (const t of N.w.OA_TIP) {
      const f = { agente, skill: n < 0 ? '' : op[t.canal].skills[n] || '', sentido }; Object.assign(s.c[t.canal], f);
      V.el('tipif-f-agente-0-' + t.canal).value = f.agente; V.el('tipif-f-skill-0-' + t.canal).value = f.skill; V.el('tipif-f-tipo-0-' + t.canal).value = f.sentido;
    }
    await V.w._tipificacionRenderPanel(panel, 0);
    for (const t of N.w.OA_TIP) {
      const g = V.charts['tipif-c-0-' + t.canal], c = s.c[t.canal]; c.datos = await get(N.w.oaTipUrl(s, t));
      const html = N.w.oaTipHtml(t, c, 1100), C = cifras(html), kv = /<div class="kv">([^<]*)<\/div><div class="kl">([^<]*)/.exec(V.el((t.canal === 'LLAMADAS' ? 'tipif-salida-0-' : 'tipif-total-0-') + t.canal).innerHTML);
      assert.doesNotMatch(html, /NaN|undefined/, que(t)); comparadas++;
      if (!g) { vacias++; assert.match(html, new RegExp('Sin datos de ' + t.nombre + ' cargados para este período'), que(t)); assert.match(V.el('tipif-canal-contenido-0-' + t.canal).innerHTML, /Sin datos de/); if (t.canal === 'LLAMADAS') assert.equal(C['Total llamadas'], kv[1], que(t)); continue; }
      assert.equal(kv[2], t.total); assert.equal(C[t.total] === undefined ? C[t.nombre + ' de ' + sentido] : C[t.total], kv[1], que(t));
      const d = g.data.datasets[0], total = d.verDatosTodas.total, P = renglones(html);
      if (sentido && t.canal === 'LLAMADAS') assert.equal(num(C['Llamadas de ' + sentido]), total, que(t));
      assert.deepEqual(P.map((x) => x[0]), plano(g.data.labels), que(t));
      assert.deepEqual(P.map((x) => x[1]), plano(d.data).map((x) => V.w.tipificacionCantidadPct(x, total).replace(' (', ' ' + t.unidad + ' · ').replace(')', '')), que(t));
      // La lista de al lado: las mismas porciones y, dentro de «Otras», todas las demás. Juntas son el listado completo de «Ver datos».
      const filas = [...html.matchAll(/<(?:div|summary) class="on-mot-row([^"]*)"[^>]*><i[^>]*><\/i><span>([\s\S]*?)<\/span><span class="on-mot-n">([^<]*)<\/span><span class="on-mot-p">([^<]*)<\/span>/g)].map((x) => ({ sub: /on-mot-sub/.test(x[1]), total: /on-mot-total/.test(x[1]), t: texto(x[2]).replace(/ Ver detalle.*$/, ''), n: num(x[3]), p: x[4] }));
      const lista = filas.filter((x) => !x.total && !/^Otras \(/.test(x.t));
      assert.deepEqual(lista.map((x) => [x.t, x.n]), plano(d.verDatosTodas.filas).map((x) => [x.etiqueta, x.cantidad]), que(t)); assert.equal(filas.find((x) => x.total).n, total); assert.equal(filas.find((x) => x.total).p, '100,00 %');
      assert.equal(num(C['Tipificaciones distintas']), lista.length, que(t)); assert.equal(C['Tipificación principal · ' + lista[0].p], lista[0].t);
    }
  }
  assert.equal(comparadas, ELEGIDOS.length * 3 * 4 * 3 * 2); assert.ok(vacias > 40 && vacias < comparadas / 2, vacias + ' de ' + comparadas);
  // Las opciones de los filtros y las porciones del celular (10), también iguales.
  const ops = (html, sel) => [...new RegExp(sel + '[^>]*>([\\s\\S]*?)</select>').exec(html)[1].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]), s = estado('tipif', { op }, []), nuevo = N.w.oaTipificacionHtml(s);
  for (const c of ['LLAMADAS', 'WHATSAPP']) for (const [a, b] of [['agente', 'agente'], ['skill', 'skill'], ['tipo', 'sentido']]) assert.deepEqual(ops(nuevo, 'data-oa-tip="' + c + '\\|' + b + '"'), ops(V.el('gd-p0').innerHTML, 'id="tipif-f-' + a + '-0-' + c + '"'), c + ' ' + a);
  const t = N.w.OA_TIP[0]; s.c.LLAMADAS.datos = await get(N.w.oaTipUrl(s, t));
  assert.equal(renglones(N.w.oaTipHtml(t, s.c.LLAMADAS, 329)).length, 10); assert.equal(renglones(N.w.oaTipHtml(t, s.c.LLAMADAS, 1100)).length, 15);
});

test('Tipificación: cambiar un filtro pide solo ese canal, una respuesta atrasada no pisa a la nueva y un fallo se puede reintentar', async () => {
  const op = { LLAMADAS: { meses: ['2026-10', '2026-11'], agentes: ['A', 'B'], skills: [] }, WHATSAPP: { meses: ['2026-11'], agentes: [], skills: [] } }, s = estado('tipif', { op }, []), T = N.w.OA_TIPOS.tipif;
  const cajas = {}, el = { isConnected: true, querySelector: (q) => { const c = /data-oa-canal="(\w+)"/.exec(q)[1]; return cajas[c] || (cajas[c] = { innerHTML: '', querySelectorAll: () => [], setAttribute(k, v) { this[k] = v; } }); } };
  const pedidos = [], api = N.w.apiRequest, espera = () => new Promise((r) => setImmediate(r)); N.w.apiRequest = (m, u) => new Promise((ok, mal) => pedidos.push({ u, ok, mal }));
  const resp = (n) => ({ porTipo: { total: n, todas: [{ tipificacion: 'UNO', cantidad: n }] }, resumenSalida: { totalLlamadas: n } });
  try {
    assert.deepEqual(plano(T.meses(s.filas)), ['2026-10', '2026-11']); assert.equal(T.hay(s.filas), true); assert.equal(T.hay({ op: { LLAMADAS: {}, WHATSAPP: {} } }), false);
    T.despues(s, el); assert.equal(pedidos.length, 2); assert.match(cajas.LLAMADAS.innerHTML, /Cargando Llamadas/);
    assert.match(pedidos[0].u, /canal=LLAMADAS&desde=2026-10-01&hasta=2026-11-30&meses=2026-10%2C2026-11&salida=1$/); assert.doesNotMatch(pedidos[1].u, /salida/);
    pedidos[0].ok(resp(7)); pedidos[1].ok(resp(3)); await espera(); assert.match(cajas.LLAMADAS.innerHTML, />7<\/b><span>Total llamadas/); assert.equal(cajas.LLAMADAS['aria-busy'], 'false');
    T.despues(s, el); assert.equal(pedidos.length, 2, 'volver a la sección no pide de nuevo');
    const control = (v) => ({ dataset: { oaTip: 'LLAMADAS|agente' }, value: v });
    assert.equal(T.cambio(s, control('A'), el), true); T.cambio(s, control('B'), el); assert.equal(pedidos.length, 4); assert.equal(cajas.LLAMADAS['aria-busy'], 'true', 'lo anterior, atenuado mientras llega');
    pedidos[3].ok(resp(20)); await espera(); pedidos[2].ok(resp(10)); await espera(); assert.match(cajas.LLAMADAS.innerHTML, />20<\/b><span>Total llamadas/, 'gana lo último que se eligió'); assert.match(cajas.WHATSAPP.innerHTML, />3<\/b>/);
    T.cambio(s, control(''), el); pedidos[4].mal(new Error('sin <red>')); await espera(); assert.match(cajas.LLAMADAS.innerHTML, /No se pudo cargar la tipificación de Llamadas: sin &lt;red&gt;/); assert.match(cajas.LLAMADAS.innerHTML, /data-oa-tipre="LLAMADAS"/);
    assert.equal(T.clic(s, { oaTipre: 'LLAMADAS' }, el), true); pedidos[5].ok(resp(9)); await espera(); assert.match(cajas.LLAMADAS.innerHTML, />9<\/b>/);
    Object.assign(s.c.WHATSAPP, { agente: 'A', sentido: 'salida' }); T.limpiar(s); assert.deepEqual([s.c.WHATSAPP.agente, s.c.WHATSAPP.sentido], ['', '']);
  } finally { N.w.apiRequest = api; }
});

test('Calidad: con cada mes, plantilla y asesor, las mismas cifras que su pestaña, y la columna «Observación» en las mismas filas', () => {
  V.w.CAL_DB[AUR] = { monitoreos }; V.w.CAL_PLANTILLAS_TODAS = plantillas; V.w._cmpGraficas = nada;
  assert.equal(monitoreos.length, 76); assert.equal(calNuevo.monitoreos.length, 76); assert.ok(!JSON.stringify(calNuevo).includes('3000000000'), 'nunca el teléfono');
  const ids = [...new Set(monitoreos.map((m) => m.plantillaId))]; assert.equal(ids.length, 2); let conObs = 0;
  for (const meses of ELEGIDOS) for (const asesores of [null, ['ANA INVENTADA'], ['BETO INVENTADO', 'CARO INVENTADA']]) for (const plId of [null, ...ids]) {
    const que = JSON.stringify([meses, asesores, plId]);
    V.w._cmpFiltro = { [AUR]: { clave: 'todos', meses, asesores, q: '' } }; V.w._cmpEstado = { [AUR]: plId }; V.w._cmpVerTodas = { [AUR]: true }; V.w._gd.mesesSel = [];
    V.w._cmpRender({ tipo: 'calidad_monitoreos_panel', campana: AUR, mesesPropios: true }, 2);
    const H = Object.fromEntries(plano(V.w._cmpHojasExport(AUR)).map((h) => [h.titulo, h.filas])), viejo = V.el('gd-p2').innerHTML;
    Object.assign(N.w._on.cal, { datos: calNuevo, plId, meses, asesores, verTodas: true }); const html = N.w.onCalidadHtml(), p = (x) => N.w.onFmtP(x);
    if (!H['Calidad - Resumen']) { assert.match(html, /Ninguna llamada con fallas/, que); continue; }
    const R = H['Calidad - Resumen'][0], K = Object.fromEntries([...html.matchAll(/on-kpi-valor">([^<]*)<\/span><span class="on-kpi-label">([^<]*)</g)].map((m) => [m[2], m[1]]));
    assert.deepEqual([K['Monitoreos calificados'], K['Promedio general'], K['Asesores evaluados']], [String(R['Monitoreos calificados']), p(R['Promedio general (%)']), String(R['Asesores evaluados'])], que);
    const tabla = (nombre) => [...html.split('aria-label="' + nombre + '"')[1].split('</table>')[0].split('<tbody>')[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => texto(c[1])));
    assert.deepEqual(tabla('Resultado por asesor').map((f) => [f[1], num(f[2]), /^[\d,]+ %/.exec(f[3])[0], f[4], num(f[5])]), H['Calidad - Por asesor'].map((f) => [f.Asesor, f.Monitoreos, p(f['Calificación definitiva (%)']), f['Clasificación'], Object.values(f)[5]]), que);
    const items = [...html.matchAll(/<span class="on-hb-l">([\s\S]*?)<\/span><span class="on-hb-barra"[\s\S]*?on-hb-n">([^<]*)<\/b><span class="on-hb-p">([^<]*)</g)].map((m) => [texto(m[1]).replace('⚠ Ítem crítico', ''), num(m[2]), m[3]]);
    assert.deepEqual(items, H['Calidad - Ítems afectados'].map((f) => [f['Ítem'], f.Veces, p(f['% de los monitoreos'])]), que);
    const torta = html.split('<h4>Monitoreos por clasificación</h4>')[1]; for (const f of H['Calidad - Clasificación']) assert.match(torta, new RegExp(f['Clasificación'] + ' <small class="on-cal-rango">[^<]*</small></span><span class="on-mot-n">' + f.Monitoreos + '</span><span class="on-mot-p">' + p(f['% del total']).replace('%', '%')), que);
    const F = H['Calidad - Llamadas con fallas'] || []; if (!F.length) continue;
    const fallas = tabla('Llamadas con fallas'), hay = />Observación<\/th>/.test(viejo);
    assert.deepEqual(fallas.map((f) => [f[0].split('/').reverse().join('-'), f[1], f[2], /^[\d,]+ %/.exec(f[3])[0], f[4]]), F.map((f) => [f.Fecha, f.Asesor, f['ID llamada'], p(f['Nota (%)']), f['Ítems afectados']]), que);
    assert.equal(fallas[0].length, hay ? 6 : 5, que); assert.equal((html.match(/data-on-calobs=/g) || []).length, (viejo.match(/vobs-btn/g) || []).length, que); if (hay) conObs++;
  }
  assert.ok(conObs > 10, conObs + ' vistas con la columna');
  // Dos plantillas con el mismo nombre se distinguen por su versión, como en la pestaña.
  Object.assign(N.w._on.cal, { plId: null, meses: [], asesores: null }); assert.match(N.w.onCalidadHtml(), /Plantilla inventada \(versión 1\)[\s\S]*Plantilla inventada \(versión 2\)/);
});

test('Calidad: la observación se lee en el diálogo del tablero, sin interpretar su HTML; en ORLANT no hay columna', () => {
  const m = calNuevo.monitoreos.find((x) => x.observaciones), c = N.w._on.cal; Object.assign(c, { plId: null, meses: [m.mes], asesores: null, verTodas: true }); N.w.onCalidadHtml();
  c.dlg = { vista: 'obs', id: m.id, volver: null }; N.w._onCalPintarDlg();
  assert.equal(N.el('on-cal-dlg-tit').textContent, 'Observación'); assert.match(N.el('on-cal-dlg-cuerpo').innerHTML, /Texto &lt;b&gt;inventado&lt;\/b&gt;/); assert.doesNotMatch(N.el('on-cal-dlg-cuerpo').innerHTML, /cal-volver/);
  c.dlg = { vista: 'obs', id: m.id, volver: { mes: m.mes } }; N.w._onCalPintarDlg(); assert.match(N.el('on-cal-dlg-cuerpo').innerHTML, /data-on-accion="cal-volver"/);
  c.dlg = { vista: 'detalle', mes: m.mes, q: '', exacto: null }; N.w._onCalPintarDlg(); assert.match(N.el('on-cal-dlg-cuerpo').innerHTML, /<th scope="col" class="on-cal-obs-c">Observación<\/th>/); assert.match(N.el('on-cal-dlg-cuerpo').innerHTML, /data-on-calobs="\d+" data-on-calvolver="1"/);
  c.dlg = null; N.w.onUsarCampana('ORLANT'); assert.doesNotMatch(N.w.onCalidadHtml(), /Observación/); N.w.onUsarCampana(AUR);
});

test('el menú de Clínica Aurora trae las secciones en el orden de su tablero; ORLANT, Infondo y Bivett no cambian', () => {
  const de = (c) => { N.w.onUsarCampana(c); return plano(N.w.onSeccionesVisibles(true, true, { ina: true, ord: true, correo: true }).map((x) => x.key)); };
  N.w.isFullAdmin = () => true;
  assert.deepEqual(de(AUR).slice(0, 10), ['inbound', 'outbound', 'ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'calidad', 'errores', 'lineasint']);
  const suyas = Object.keys(N.w.ON_PROPIAS); assert.deepEqual(suyas.slice().sort(), Object.keys(N.w.OA_TIPOS).sort(), 'cada sección propia tiene su componente');
  assert.ok(!de('ORLANT').some((k) => suyas.includes(k)));
  for (const c of ['INFONDO', 'CLINICA BIVETT']) assert.deepEqual(de(c).filter((k) => suyas.includes(k)), ['tipcdr'], c + ': solo su Tipificación (28/12/2026)');
  N.w.onUsarCampana(AUR);
});

test('sigue solo para el administrador, y el tablero de siempre no cambia', async () => {
  assert.equal((await request(app).get('/api/aurora/nuevo/calidad')).status, 401);
  for (const [u, c] of [['agomez', 'cli123'], ['crodriguez', 'calidad123'], ['mlopez', 'inv123']]) assert.equal((await pedir('/aurora/nuevo/calidad', await tokenFor(u, c))).status, 403, u);
  for (const t of ['total_trafico_panel', 'tipificacion_panel', 'aurora_encuestas_panel', 'calidad_monitoreos_panel']) assert.ok(panelDe(t), t);
});
