// aurora-nuevo-parte4b-23dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, parte 4b (docs/plan-aurora-nuevo.md): Errores, Gestión líneas
// internas y lo común (variación, mes parcial, mes con datos, «Ver datos», «Exportar» y «Actualizar datos»). Con los mismos datos INVENTADOS
// dibuja las dos pantallas, la de su tablero de siempre y la nueva, y compara las cifras mes por mes y con cada filtro.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const AUR = 'CLINICA AURORA', Q = '?campana=' + encodeURIComponent(AUR), PUB = path.join(__dirname, '..', '..', 'public');
const leer = (...f) => fs.readFileSync(path.join(PUB, ...f), 'utf8').replace(/\r\n/g, '\n');
const COMUN = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'texto-formato-logic.js', 'duplicados-exactos-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js', 'kpi-tarjeta-logic.js',
  'lineas-internas-logic.js', 'tipificacion-logic.js', 'total-trafico.js', 'calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js', 'errores.js', 'trafico.js', 'lineas-internas.js', 'aurora-bases.js'];
const NUEVO = ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js', 'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {};
const MESES = ['2026-09', '2026-10', '2026-11', '2026-12'], ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-09', '2026-11'], ['2026-08']];
let admin, errores, li, filasLl, filasWa, salm;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,'LINEA DE ENTRADA',?,?,?,?,?,?,?,'x')");
  const W = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, createdAt) VALUES (?,?,?,?,?,?,?,'x')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,'LLAMADAS','ANA INVENTADA',?,'09:00:00','X','-','outbound_ma','','x')");
  const E = db.prepare('INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn) VALUES (?,?,?,?,?,?,?)');
  const LF = db.prepare("INSERT INTO aurora_li_flujo (campana, mes, fecha, skill, total, contestadas, abandonadas, createdAt) VALUES (?,?,?,?,?,?,?,'x')");
  MESES.forEach((mes, j) => {
    for (let k = 1; k <= 7; k++) {
      const d = mes + '-' + String(k * 3).padStart(2, '0'), t = 180 + j * 37 + k * 13, b = (k * 7 + j * 11) % 40;
      F.run(AUR, d, t, t - b, b, 60 + ((k * 13 + j * 9) % 40) + 0.37, 20 + k, 50 + k, 200 + k);
      for (const [n, cola] of ['Whatsapp', 'Confirmaciones WhatsApp'].entries()) W.run(AUR, cola, d, d, 90 + j * 17 + k * 7 + n, 70 + j * 15 + k * 6, 20 + j * 2 + k + n);
      for (const [n, a] of ['4166', '4167', '4168'].entries()) if (!(n === 2 && j !== 1)) LF.run(AUR, mes, d, a, 30 + k + n * 5 + j, 20 + k + n, 10 + n * 4 + j);
    }
    for (let k = 0; k < 40 + j * 9; k++) T.run(AUR, mes + '-' + String(1 + (k % 28)).padStart(2, '0'));
    if (j < 3) for (let k = 0; k < 5; k++) E.run(AUR, mes, ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'][k % 3], 1 + (k + j) % 3, k % 2 ? 'Observación <b>inventada</b> ' + k : '', 'Prueba', 'x');
  });
  // Estas dos bases guardan una fila por mes, agente, skill, tipo y tipificación.
  for (const [tabla, conTipo] of [['aurora_li_cdr', true], ['aurora_li_whatsapp', false]]) {
    const I = db.prepare('INSERT INTO ' + tabla + " (campana, mes, agente, skill, tipo, tipificacion, n, createdAt) VALUES (?,?,?,?,?,?,?,'x')");
    MESES.forEach((mes, j) => { for (let k = 0; k < 130; k++) if (!(j === 3 && k % 3 === 0)) I.run(AUR, mes, ['ANA INTERNA', 'BETO INTERNO'][k % 2], ['4166', '4167', '-'][(k + j) % 3], conTipo && k % 3 === 0 ? 'salida' : 'entrada', 'MOTIVO_' + ((k * k + j) % 47), 1 + (k * 7) % 5); });
  }
  errores = await get('/calidad/errores' + Q);
  const [flujo, cdr, wa] = await Promise.all(['flujo', 'cdr', 'whatsapp'].map((x) => get('/calidad/aurora-li-' + x + '/datos' + Q))); li = { flujo: flujo.filas, cdr: cdr.filas, wa: wa.filas };
  filasLl = await get('/calidad/nivel-servicio/diario' + Q); filasWa = db.prepare('SELECT * FROM trafico_whatsapp WHERE campana = ?').all(AUR);
  salm = JSON.parse(require('../orlant-nuevo').datosTexto(db, AUR));
});

const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function pagina(guiones) {
  const els = {}, charts = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', clientWidth: 1100, dataset: {}, isConnected: true, style: {}, classList: { toggle: nada, add: nada, remove: nada, contains: () => false }, setAttribute: nada, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null });
  const w = { console, setTimeout, clearTimeout, URLSearchParams, module: undefined, innerWidth: 1440, esc: e, escArg: (s) => "'" + e(s) + "'", apiRequest: (m, u) => get(u), currentUser: { rol: 'ADMIN' },
    document: { getElementById: el, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, gdGraficaHtml: (t, c) => t + c, _gdUmbralPara: () => null, gdHoyLocal: () => '2026-12-23',
    loPie: () => ({ plugins: {} }), lo: () => ({ plugins: { datalabels: {} }, scales: { x: {}, y: { ticks: {} } } }), loBar: () => ({ plugins: {}, scales: { x: { ticks: {} }, y: { ticks: {} } } }), loFmt: (o) => o, CM: '#00f', CHART_DL_BG: '#fff', PC: ['#1', '#2', '#3', '#4'], paletaColoresSinRepetir: (l) => l.map(() => '#000') };
  w.window = w; vm.createContext(w);
  for (const f of [...COMUN, ...guiones]) vm.runInContext(leer('js', f), w, { filename: f });
  w.gdHoyLocal = () => '2026-12-23';
  w._gd = { cliente: AUR, mesesSel: [], periodos: MESES, charts: {} }; w._gdMeses = () => w._gd.mesesSel; w.gdMesesTarjetasActual = () => w._gd.mesesSel; w._gdChart = (id, c) => { charts[id] = c; };
  return { w, el, charts };
}
const limpio = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const texto = (s) => limpio(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const globos = (html) => [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => plano(N.w.ocLeerGlobo(limpio(m[1]))));
const num = (t) => Number(String(t).replace(/[^\d,-]/g, '').replace(',', '.'));
const cifras = (html) => Object.fromEntries([...html.matchAll(/<div><b[^>]*>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/div>/g)].map((m) => [texto(m[2]), texto(m[1])]));
const N = pagina(NUEVO); N.w.onTotEnganchar = nada; N.w.onUsarCampana(AUR);
const V = pagina([]);
const estado = (tipo, filas, meses, mas) => Object.assign({ tipo, filas, f: Object.assign(N.w._oaFiltro(), { meses }) }, N.w.OA_TIPOS[tipo].estado(), mas);

test('Errores: la gráfica, el plan, la tabla y los avisos de cada mes, iguales en las dos pantallas', () => {
  assert.equal(errores.meses.length, 3); assert.equal(errores.puedeEditar, true);
  errores.planes['2026-11'] = { texto: 'Plan <i>inventado</i>\n2', actualizadoPorNombre: 'Prueba', actualizadoEn: '2026-12-01 09:30' };
  V.w._errDatos[AUR] = errores; V.w._errCtx[AUR] = { i: 3 };
  for (const meses of ELEGIDOS) for (const mes of [null, ...errores.meses]) {
    delete V.w._errEstado[AUR]; delete V.charts['err-c-3']; V.w._gd.mesesSel = meses; V.w._erroresPintar(AUR);
    const s = estado('errores', errores, meses); N.w.oaErroresHtml(s);
    if (mes && N.w.erroresMesesVisibles(errores.meses, meses).includes(mes)) { V.w.erroresElegirMes(AUR, mes); s.mes = mes; }
    const html = N.w.oaErroresHtml(s), viejo = V.el('gd-p3').innerHTML, g = V.charts['err-c-3'], que = JSON.stringify([meses, mes]);
    if (!g) { assert.match(html, /No hay errores registrados en los meses elegidos/, que); assert.match(viejo, /No hay errores registrados en los meses elegidos/); assert.match(html, /data-oa-err="editor"/, 'se puede registrar'); continue; }
    assert.equal(s.mes, V.w._errEstado[AUR].mes, que);
    assert.deepEqual(globos(html).map((x) => [x.t, x.v[0][0], num(x.v[0][1])]), g.data.labels.map((m, k) => [m, 'Errores', g.data.datasets[0].data[k]]), que);
    const filasDe = (h, cab) => [...h.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].slice(cab).map((m) => [...m[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1]));
    const A = filasDe(viejo, 1), B = filasDe(html.split('on-err-tabla')[1], 1);
    assert.ok(A.length); assert.deepEqual(B.map((f) => [texto(f[0]), texto(f[1])]), A.map((f) => [texto(f[0]), texto(f[1])]), que);
    const bot = (c) => [...c.matchAll(/<button([^>]*)>([^<]*)</g)].map((m) => [/ disabled/.test(m[1]), m[2]]);
    assert.deepEqual(B.map((f) => bot(f[2])), A.map((f) => bot(f[2])), que);
    assert.equal(/Sin plan de acción para este mes/.test(html), /Sin plan de acción para este mes/.test(viejo)); assert.equal(html.includes('Plan &lt;i&gt;inventado'), viejo.includes('Plan &lt;i&gt;inventado'));
    V.w._gd.mesesSel = meses; assert.deepEqual(plano(N.w.OC_HOJAS.errores(s).map((h) => h.filas)), plano(V.w.erroresFilasExport(AUR)).map((h) => h.filas), que);
  }
  assert.doesNotMatch(JSON.stringify(N.w.OC_HOJAS.errores(estado('errores', errores, []))), /inventada<|Observación/, 'Exportar nunca lleva observaciones');
});

test('Errores: los botones según el permiso y el aviso de lo guardado en un mes que no se ve', () => {
  const d = Object.assign({}, errores, { puedeEditar: false, puedeBorrar: true }), s = estado('errores', d, []);
  assert.match(N.w.oaErroresHtml(s), />Errores del mes</); assert.doesNotMatch(N.w.oaErroresHtml(s), /Agregar errores/);
  s.filas = Object.assign({}, d, { puedeBorrar: false }); assert.doesNotMatch(N.w.oaErroresHtml(s), /data-oa-err="/);
  const x = estado('errores', errores, ['2026-10']); N.w.oaErroresHtml(x); x.aviso = '2026-09'; assert.match(N.w.oaErroresHtml(x), /Se guardó en <b>Septiembre 2026<\/b>/);
  assert.equal(N.w.OA_TIPOS.errores.clic(x, { oaErr: 'todos' }), '[data-oa-err="editor"]'); assert.deepEqual(plano(x.f.meses), []); assert.doesNotMatch(N.w.oaErroresHtml(x), /Se guardó en/);
  assert.match(N.w.oaErroresHtml(estado('errores', { meses: [], porMes: [], porAsesor: {}, planes: {}, puedeEditar: true }, [])), /Todavía no hay errores registrados\. Usa «Agregar errores»/);
});

test('Líneas internas: el flujo de cada área y mes, iguales en las dos pantallas', () => {
  let con = 0, sin = 0;
  for (const meses of ELEGIDOS) for (const area of ['', '4166', '4167', '4168']) {
    V.w._gd.mesesSel = meses; Object.assign(V.w._liEstadoDe(5), { skill: area }); delete V.charts['gd-c5-li-flujo'];
    V.w._liRenderFlujo(V.el('gd-p5'), { titulo: 'Flujo WhatsApp de entrada' }, 5, { filas: li.flujo });
    const s = estado('lineasint', li, meses, { area }), html = N.w.oaLiFlujoHtml(s), viejo = V.el('gd-p5').innerHTML, g = V.charts['gd-c5-li-flujo'], que = JSON.stringify([meses, area]);
    assert.equal(s.area, V.w._liEstadoDe(5).skill, que); assert.doesNotMatch(html, /NaN|undefined/);
    if (!g) { sin++; assert.match(html, /Sin datos de Flujo WhatsApp de entrada para/, que); assert.match(html, /data-oc-mes="2026-1[02]"/); continue; }
    con++; const K = [...viejo.matchAll(/<div class="kv">([^<]*)<\/div><div class="kl">([^<]*)/g)].map((m) => [m[2], m[1]]);
    assert.equal(K.length, 4); assert.deepEqual(Object.entries(cifras(html)), K, que);
    const G = globos(html), D = g.data.datasets; assert.equal(G.length, g.data.labels.length);
    D.forEach((d, i) => assert.deepEqual(G.map((x) => num(x.v[i][1])), plano(d.data).map((v) => Math.round(v * 10) / 10), que + d.label));
  }
  assert.ok(con > 15 && sin >= 4, con + ' ' + sin);
});

test('Líneas internas: las dos tortas con cada agente, skill y tipo, iguales en las dos pantallas', () => {
  let n = 0, vacias = 0;
  for (const t of N.w.OA_LI) for (const meses of ELEGIDOS) for (const agente of ['', 'ANA INTERNA', 'BETO INTERNO']) for (const skill of ['', '4166', '-']) for (const tipo of t.k === 'cdr' ? ['', 'entrada', 'salida'] : ['']) {
    V.w._gd.mesesSel = meses; Object.assign(V.w._liEstadoDe(6), { agente, skill, tipo }); delete V.charts['gd-c6-li-torta'];
    const v = V.el('gd-p6'); v.querySelector = () => ({ clientWidth: 800, style: {} }); V.w._liRenderTorta(v, { titulo: t.titulo }, 6, { filas: li[t.k] }, t.tipo);
    const s = estado('lineasint', li, meses); s.li[t.k] = { agente, skill, tipo }; const html = N.w.oaLiTortaHtml(s, t, 1100), g = V.charts['gd-c6-li-torta'], que = JSON.stringify([t.k, meses, agente, skill, tipo]); n++;
    const ops = (h, sel) => { const m = new RegExp(sel + '[^>]*>([\\s\\S]*?)</select>').exec(h); return m && [...m[1].matchAll(/<option value="([^"]*)"/g)].map((x) => x[1]); };
    for (const c of ['agente', 'skill', 'tipo']) assert.deepEqual(ops(html, 'data-oa-li="' + t.k + '\\|' + c + '"'), ops(v.innerHTML, 'data-li-campo="' + c + '"'), que + c);
    if (!g) { vacias++; assert.match(html, /class="on-empty"/, que); assert.match(v.innerHTML, /gd-vacio/); continue; }
    const d = g.data.datasets[0], total = d.verDatosTodas.total; assert.equal(num(Object.values(cifras(html))[0]), total, que);
    assert.deepEqual(globos(html).map((x) => x.t), plano(g.data.labels), que);
    const lista = [...html.matchAll(/<(?:div|summary) class="on-mot-row([^"]*)"[^>]*><i[^>]*><\/i><span>([\s\S]*?)<\/span><span class="on-mot-n">([^<]*)</g)].map((x) => [x[1], texto(x[2]), num(x[3])]).filter((x) => !/on-mot-total/.test(x[0]) && !/^Otras \(/.test(x[1])).map((x) => x.slice(1));
    assert.deepEqual(lista, plano(d.verDatosTodas.filas).map((x) => [x.etiqueta, x.cantidad]), que);
    V.el('gd-p6').dataset = { campana: AUR, liTipo: t.tipo }; V.w._liCache[AUR] = Object.assign(V.w._liCache[AUR] || {}, { [t.tipo]: { filas: li[t.k] } });
    assert.deepEqual(plano(N.w.OC_HOJAS.lineasint(s).find((h) => h.titulo === t.titulo).filas), plano(V.w._liFilasExport(6)), que);
  }
  assert.ok(vacias > 20 && vacias < n / 2, vacias + ' de ' + n);
});

test('Tarjetas: la variación contra el mes anterior y el mes parcial son los del tablero de siempre, en los dos canales', () => {
  const on = N.w._on; let conVar = 0;
  const abrir = (canal, meses, lineas) => { N.w.onUsarCampana(AUR); Object.assign(on, { seccion: 'inbound', canal, metrica: null, mes: false }); N.w.onIniciar(plano(salm)); if (canal === 'wpp') N.w.onCambiarCanal('wpp'); Object.assign(on.f, { meses, dia: '', desde: '', hasta: '', anio: '2026' }); if (lineas) on.f.lineas = lineas; };
  const wa = (l) => { const t = l.reduce((a, f) => a + f.totalWhatsapp, 0), c = l.reduce((a, f) => a + f.contestados, 0), b = l.reduce((a, f) => a + f.abandonados, 0); return { total: t, contestadas: c, abandonadas: b, nivelAtencion: Math.round(c / t * 1000) / 10, tasaAbandono: Math.round(b / t * 1000) / 10, nivelServicio: null }; };
  for (const canal of ['call', 'wpp']) for (const mes of MESES) {
    abrir(canal, [mes]);
    const del = (m) => (canal === 'wpp' ? filasWa.filter((f) => f.fechaInicio.slice(0, 7) === m) : filasLl.filter((f) => f.fecha.slice(0, 7) === m)), tot = canal === 'wpp' ? wa : V.w._traficoTotalesLlamadas;
    const ant = N.w.gdMesAnterior(mes), curso = mes === '2026-12', fa = del(ant);
    V.w._traficoDibujarKpis('tv', 0, tot(del(mes)), { total: 'T', contestadas: 'C', abandonadas: 'A', nivelServicioLabel: 'NS' }, AUR, canal === 'wpp' ? ['nivelServicio'] : [], curso ? { mesEnCurso: true } : { anteriores: fa.length ? tot(fa) : null, mesAnteriorLbl: V.w.mesNombreLargo(ant).split(' ')[0].toLowerCase() });
    const flechas = (h) => [...h.matchAll(/([▲▼＝=–])\s*<\/span>(?:<span class="sr-only">[^<]*<\/span>)?\s*([^<]*?)\s*(?:<[^>]*>)?\s*(vs\. [^<]*)</g)].map((m) => m[1] + m[2].trim() + m[3].trim()).sort();
    const html = N.w.onKpis(), A = [...V.el('tv-kpis-0').innerHTML.matchAll(/vs\. [^<]*/g)], B = [...html.matchAll(/class="on-kpi-var on-kpi-var--(\w+)">([\s\S]*?)<\/span>(?=<\/(?:button|div)>)/g)];
    assert.equal(B.length, A.length, canal + mes); if (curso) { assert.equal(B.length, 0); assert.match(html, canal === 'call' ? /Diciembre 2026 — parcial, hasta el día 21<\/b> · Mes en curso: sin comparación/ : /class="on-parcial"[^>]*><b>Diciembre 2026/); }
    if (B.length) { conVar++; const vt = texto(V.el('tv-kpis-0').innerHTML); for (const b of B) { const x = texto(b[2]).replace(/^(\S)(Sube|Baja|Igual) /, ''); assert.ok(vt.includes(x), canal + mes + ' ' + x + ' :: ' + vt); } assert.equal(B.length, canal === 'wpp' ? 5 : 6); }
    assert.equal(flechas('').length, 0);
  }
  assert.equal(conVar, 4, 'octubre y noviembre, en los dos canales');
  for (const meses of [[], ['2026-10', '2026-11']]) { abrir('call', meses); assert.doesNotMatch(N.w.onKpis(), /on-kpi-var|on-parcial/); }
  abrir('call', ['2026-11']); on.f.dia = '2026-11-03'; assert.doesNotMatch(N.w.onKpis(), /on-kpi-var/, 'un día no se compara con un mes');
  on.f.dia = ''; on.f.meses = []; on.f.desde = '2026-11-01'; on.f.hasta = '2026-11-30'; assert.match(N.w.onKpis(), /vs\. octubre/, 'un mes entero con Desde y Hasta, sí');
  // La salida: se compara un solo mes ya cerrado.
  const l = plano(on.datos.salm), f = (m, i) => l.find((x) => x[0] === m)[i];
  Object.assign(on, { seccion: 'outbound' }); Object.assign(on.f, { meses: ['2026-11'], desde: '', hasta: '' });
  const v = V.w.kpiVariacion(f('2026-11', 1), f('2026-10', 1), { unidad: 'num', mesAnteriorLbl: 'octubre' }), h = N.w.onSalMesHtml(); assert.ok(texto(h).includes(v.valor + ' ' + v.contra), v.valor);
  on.f.meses = ['2026-12']; assert.match(N.w.onSalMesHtml(), /on-parcial/); assert.doesNotMatch(N.w.onSalMesHtml(), /on-kpi-var/); on.seccion = 'inbound';
});

test('Sin datos: el aviso lleva al último mes con datos, en el tablero y en cada sección', () => {
  const on = N.w._on; N.w.onUsarCampana(AUR); Object.assign(on, { seccion: 'inbound', canal: 'call' }); N.w.onIniciar(plano(salm)); Object.assign(on.f, { meses: [], desde: '2027-01-01', hasta: '2027-01-31' });
  const h = N.w.onInboundHtml(); assert.match(h, /Sin datos de Tráfico de Llamadas desde 01\/01\/2027 hasta 31\/01\/2027\./); assert.match(h, /El último mes con datos es Diciembre 2026\.<\/p><button[^>]*data-oc-mes="2026-12">Ver Diciembre 2026</); assert.doesNotMatch(h, /on-kpis/);
  const render = N.w.onRender, foco = N.w._onFocoDe; let n = 0; N.w.onRender = () => { n++; }; N.w._onFocoDe = nada; N.w.ocIrAMes('2026-12'); N.w.onRender = render; N.w._onFocoDe = foco;
  assert.equal(n, 1); assert.deepEqual([plano(on.f.meses), on.f.desde, on.f.hasta, on.f.anio], [['2026-12'], '', '', '2026']); assert.match(N.w.onInboundHtml(), /on-kpis/);
  assert.equal(N.w.ocSinDatosHtml('X', [], []), '<div class="on-empty" role="status"><p>Sin datos de X.</p></div>');
});

test('«Ver datos»: la tabla sale de los globos, sin perder ni mezclar cifras', () => {
  const t = (g, p) => plano(N.w.ocTablaDeGlobos(g, p));
  assert.deepEqual(plano(N.w.ocLeerGlobo('<b>1 de dic</b><br>● Recibidas: 1.040<br>Variación contra octubre: <b>+3 %</b>')), { t: '1 de dic', v: [['Recibidas', '1.040'], ['Variación contra el mes anterior', '+3 %']] });
  assert.deepEqual(t([{ n: 'a', globos: ['<b>oct</b><br>A: 1', '<b>nov</b><br>A: 2'] }, { n: 'b', globos: ['<b>nov</b><br>B: 9'] }], 'Período'), { columnas: ['Período', 'A', 'B'], filas: [['oct', '1', '—'], ['nov', '2', '9']] });
  assert.deepEqual(t([{ n: 'Cola 1', globos: ['<b>oct</b><br>A: 1'] }, { n: 'Cola 2', globos: ['<b>oct</b><br>A: 5'] }], 'Período'), { columnas: ['Período', 'Línea', 'A'], filas: [['oct', 'Cola 1', '1'], ['oct', 'Cola 2', '5']] });
  const s = estado('lineasint', li, []), T = t([{ n: 'x', globos: [...N.w.oaLiFlujoHtml(s).matchAll(/data-tip="([^"]*)"/g)].map((m) => limpio(m[1])) }], 'Área / día');
  assert.deepEqual(T.columnas, ['Área / día', 'Total de WhatsApp', 'Contestadas', 'Abandonadas', 'Nivel de atención']); assert.equal(T.filas.length, 3);
});

test('«Exportar»: el tráfico sale por periodo con las columnas de siempre, combinado y por cola, y las cifras suman lo mismo', () => {
  const on = N.w._on; N.w.onUsarCampana(AUR); Object.assign(on, { seccion: 'inbound', canal: 'call', mes: true, propias: {} }); N.w.onIniciar(plano(salm)); Object.assign(on.f, { meses: [], anio: '2026' });
  let H = plano(N.w.ocHojas()); assert.deepEqual(H.map((h) => h.titulo), ['Trafico de Llamadas']);
  assert.deepEqual(Object.keys(H[0].filas[0]), ['Periodo', 'Skill', 'Total Llamadas', 'Llamadas Contestadas', 'Llamadas Abandonadas', '% Nivel de Atencion', '% Tasa de Abandono', '% Service Level 20s', 'ASA (seg)', 'ATA (seg)', 'AHT (seg)']);
  for (const m of MESES) { const t = V.w._traficoTotalesLlamadas(filasLl.filter((f) => f.fecha.slice(0, 7) === m)), f = H[0].filas.find((x) => x.Periodo === m); assert.deepEqual([f['Total Llamadas'], f['Llamadas Contestadas'], f['Llamadas Abandonadas'], Math.round(f['% Nivel de Atencion'] * 10) / 10], [t.total, t.contestadas, t.abandonadas, t.nivelAtencion], m); }
  N.w.onCambiarCanal('wpp'); Object.assign(on.f, { meses: [], anio: '2026' }); H = plano(N.w.ocHojas()); assert.deepEqual(H.map((h) => h.titulo).slice(0, 2), ['Trafico de WhatsApp', 'WhatsApp por cola']);
  const suma = (l) => l.reduce((a, x) => a + x['Total WhatsApp'], 0); assert.equal(suma(H[0].filas), filasWa.reduce((a, f) => a + f.totalWhatsapp, 0)); assert.equal(suma(H[1].filas), suma(H[0].filas)); assert.equal(H[0].filas[0].Cola, 'Todas (combinado)');
  // Los nombres van escapados en el PDF, y una sección sin datos lleva su aviso.
  const p = N.w.ocPrintHtml([{ titulo: 'A<b>', filas: [{ X: '<img src=x>', Y: 1234.5, Z: null }] }, { titulo: 'B', filas: [], mensaje: 'Nada' }]); assert.match(p, /A&lt;b&gt;/); assert.match(p, /&lt;img src=x&gt;/); assert.match(p, /1\.234,5/); assert.match(p, /<h2>B<\/h2><p>Nada<\/p>/); assert.doesNotMatch(p, /<img/);
  on.propias = {}; on.seccion = 'encuestas'; assert.equal(N.w.ocHojas(), null, 'sin datos todavía no se exporta'); on.seccion = 'inbound'; N.w.onCambiarCanal('call');
});

test('«Exportar»: Calidad lleva las hojas de siempre, sin la observación, el evaluador ni el teléfono', () => {
  const js = leer('js', 'calidad-panel.js'), f = js.slice(js.indexOf('function cmpHojasDe'), js.indexOf('\n}\n', js.indexOf('function cmpHojasDe'))); assert.ok(f.length > 400);
  assert.doesNotMatch(f, /observaci|evaluador|telefono|codificacion/i); assert.match(js, /return cmpHojasDe\(vista, c, _cmpFiltro\[camp\]\)/); assert.match(leer('js', 'orlant-nuevo-comun.js'), /return cmpHojasDe\(V, /);
});

test('lo común no está en ORLANT (Infondo y Bivett lo tienen desde el 28/12/2026), y la página carga los archivos en orden', () => {
  for (const [c, si] of [['ORLANT', false], ['INFONDO', true], ['CLINICA BIVETT', true], [AUR, true]]) { N.w.onUsarCampana(c); assert.equal(N.w._onComun(), si, c); }
  const html = leer('index.html'), pos = (f) => html.indexOf('src="js/' + f + '"'); const orden = ['orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js', 'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'].map(pos); assert.ok(orden[0] > 0); assert.deepEqual(orden.slice().sort((a, b) => a - b), orden);
  for (const b of ['on-actualizar-btn', 'on-export-btn']) assert.match(html, new RegExp('class="aurora-close hidden" id="' + b + '"'));
  // Cada sección con carga abre un módulo que existe en el Centro de cargas.
  const cen = leer('js', 'centro-cargas.js') + leer('js', 'centro-cargas-logic.js'); for (const m of [...Object.values(N.w.OC_MODULOS), 'flujo_llamadas', 'flujo_whatsapp']) assert.ok(cen.includes("'" + m + "'") || cen.includes(m + ':'), m);
});
