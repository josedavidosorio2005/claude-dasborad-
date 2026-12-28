// hlm-nuevo-revision-24dic.test.js — Hospital La María nuevo, revisión del 24/12/2026 contra su tablero de siempre, con datos INVENTADOS: lo que la prueba
// del 23/12 dejó sin datos (WhatsApp, sus rangos y la salida de cada sede), los filtros de línea, día y fechas, «Ver datos» y «Exportar», y que una sede
// no muestre nada de la otra. También los 44 px de los controles en el celular y la tableta. Si algo no cuadra, se dice: no se ajusta para que pase.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const ONS = require('../orlant-nuevo');
const T = require('../../public/js/trafico-logic.js');
const W = require('../../public/js/trafico-whatsapp-logic.js');
const SL = require('../../public/js/salida-logic.js');

const HLM = 'HOSPITAL LA MARIA', CAS = 'HOSPITAL LA MARIA - CASTILLA', S33 = 'HOSPITAL LA MARIA - SEDE 33', SEDES = [CAS, S33];
const SK = { [CAS]: ['4032-LINEA CASTILLA', '4033-OTRA CASTILLA'], [S33]: ['4316-LINEA TREINTAYTRES', '4317-OTRA TREINTAYTRES'] };
const COLA = { [CAS]: ['WhatsApp Castilla', 'Recordaciones Castilla'], [S33]: ['WhatsApp Treintaytres', 'Recordaciones Treintaytres'] };
const MESES = ['2026-10', '2026-11', '2026-12'], ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-10', '2026-12'], ['2026-10', '2026-11']];
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const PAGINA = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js',
  'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'kpi-tarjeta-logic.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), Q = (c) => '?campana=' + encodeURIComponent(c), dd = (n) => String(n).padStart(2, '0');
let admin;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'x')");
  const A = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel20secPct, asaSegundos, ataSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'x')");
  const R = db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, createdAt) VALUES (?,?,?,9,?,'x')");
  const P = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?,?,?,?,'09:00:00','MOTIVO',?,?,?,'x')");
  [...SEDES, HLM].forEach((c, z) => { // el padre también tiene datos: nunca salen en una sede
    const sk = SK[c] || ['LINEA DEL PADRE', 'OTRA DEL PADRE'], co = COLA[c] || ['Cola del padre', 'Otra del padre'];
    MESES.forEach((mes, j) => { for (let k = 0; k < 11; k++) for (const n of [0, 1]) {
      if (n && k % 4 === 1) continue; // la segunda línea no trabaja todos los días
      const d = mes + '-' + dd(2 + k * 2), t = 60 + z * 500 + j * 31 + k * 17 + n * 7, b = (k * 5 + j + n) % 19;
      F.run(c, d, sk[n], t, t - b, k === 6 ? null : b, k === 3 ? null : 50 + (k * 11 + z + n * 5) % 50 + 0.13, k === 4 ? null : 4 + k + n, b ? 15 + k : 0, 190 + k * 8 + n);
      A.run(c, co[n], d, d, t + 9, t + 9 - b, k === 7 ? null : b, k === 2 ? null : 30 + (k * 13 + n) % 70 + 0.4, k === 5 ? null : 90 + k * 31 + n, b ? 200 + k : 0);
      for (const s of [10 + k, 179, 180, 181 + k * 20, 420 + n, 650 + k]) if ((s + k) % 3) R.run(c, co[n], d, s);
    }
    R.run(c, co[0], mes + '-28', 100); // un día con tiempos de respuesta y sin Tráfico
    for (let k = 0; k < 20 + j * 7 + z; k++) P.run(c, 'LLAMADAS', 'ASESORA ' + (z ? 'B' : 'A'), mes + '-' + dd(1 + k % 27), '-', '-', 'outbound_ma');
    for (let k = 0; k < 9 + j * 3 + z; k++) P.run(c, 'WHATSAPP', 'ASESORA ' + (z ? 'B' : 'A'), mes + '-' + dd(1 + k % 27), '-', '0', 'outbound_ma'); });
  });
});

// El tablero nuevo de una sede, con lo que entrega el servidor (sin navegador).
function abrir(c, canal, seccion) {
  const w = { console, setTimeout, clearTimeout, module: undefined, innerWidth: 1440, _gdUmbralPara: () => null, gdHoyLocal: () => '2026-12-24' };
  w.window = w; vm.createContext(w); for (const f of PAGINA) vm.runInContext(leer('js', f), w, { filename: f });
  w.gdHoyLocal = () => '2026-12-24'; w.onUsarCampana(c); w._on.seccion = seccion || 'inbound'; w._on.canal = canal; w.onIniciar(JSON.parse(ONS.datosTexto(db, c))); return w;
}
const elegir = (w, f) => Object.assign(w._on.f, { anio: '2026', meses: [], dia: '', desde: '', hasta: '', lineas: w._on.skills.slice() }, f);
const tarjetas = (h) => Object.fromEntries([...h.matchAll(/on-kpi-val[^>]*>([\s\S]*?)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [m[2], m[1]]));
const tablas = (h) => [...h.matchAll(/<table[\s\S]*?<\/table>/g)].map((t) => [...t[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((x) => x[1].replace(/<[^>]+>/g, ''))));
// Cada filtro: los meses, y dentro de un mes, un día y un tramo con Desde y Hasta. Y con cada línea o cola, sola.
const FILTROS = [...ELEGIDOS.map((meses) => ({ meses })), { meses: ['2026-11'], dia: '2026-11-08' }, { meses: ['2026-11'], dia: '2026-11-09' }, { meses: [], dia: '8' }, { meses: [], desde: '2026-10-10', hasta: '2026-11-12' }, { meses: ['2026-12'], desde: '2026-12-05' }];
const pasa = (d, f) => (!f.meses.length || f.meses.includes(d.slice(0, 7))) && (!f.dia || (f.dia.length > 2 ? d === f.dia : Number(d.slice(8)) === Number(f.dia))) && (!f.desde || d >= f.desde) && (!f.hasta || d <= f.hasta);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
const ajeno = (c) => new RegExp(c === CAS ? 'treintaytres|padre|ASESORA' : 'castilla(?! calif)|padre|ASESORA', 'i');
const viejoTot = vm.createContext(Object.assign({}, T)); vm.runInContext(/function _traficoTotalesLlamadas\(filas\)\{[\s\S]*?\n\}\n/.exec(leer('js', 'trafico.js'))[0], viejoTot);
const cuentasWa = /  var totalWpp = filtradas\.reduce[\s\S]*?'serviceLevel20secPct'\);\n/.exec(leer('js', 'trafico-whatsapp.js'))[0]; // las de sus tarjetas de siempre, sin tocarlas
const totWa = (filtradas) => plano(vm.runInNewContext('(function(){' + cuentasWa + 'return {i:totalWpp,a:totalContestados,b:totalAbandonados,pa:nivelAtencion,pb:tasaAbandono,n20:nivelServicio20s};})()', Object.assign({ filtradas }, W)));
// «Ver datos» de la gráfica abierta: la tabla que arma el botón con los globos.
const verDatos = (w, html) => { const g = [...html.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')); return plano(w.ocTablaDeGlobos([{ n: 'x', globos: g }], 'Período')); };

for (const [canal, nombre] of [['call', 'Llamadas'], ['wpp', 'WhatsApp']]) test(nombre + ' de cada sede: las tarjetas, la tabla, «Ver datos» y Exportar con cada línea, mes, día y tramo de fechas, como el tablero de siempre', async () => {
  const wa = canal === 'wpp', agr = (f, op) => (wa ? W.traficoWppAgregarPorPeriodo : T.traficoAgregar)(f, op); let n = 0, vacios = 0;
  for (const c of SEDES) {
    const todas = await get((wa ? '/calidad/trafico/whatsapp' : '/calidad/nivel-servicio/diario') + Q(c)), dia = (x) => (wa ? x.fechaInicio : x.fecha), lin = (x) => (wa ? x.colaWhatsapp : x.skillName), w = abrir(c, canal);
    assert.equal(todas.length, 3 * (11 + 8)); assert.deepEqual([...w._on.skills].sort(), [...(wa ? COLA : SK)[c]].sort());
    for (const lineas of [null, ...w._on.skills.map((s) => [s])]) for (const f of FILTROS) for (const mes of [false, true]) {
      elegir(w, Object.assign({}, f, lineas ? { lineas } : {})); w._on.mes = mes; w._on.metrica = null;
      const filas = todas.filter((x) => pasa(dia(x), f) && (!lineas || lineas.includes(lin(x)))), que = JSON.stringify([c, lineas, f, mes]); n++;
      if (!filas.length) { vacios++; assert.match(w.onInboundHtml(), /Sin datos de/, que); continue; }
      const V = wa ? totWa(filas) : viejoTot._traficoTotalesLlamadas(filas), [todo] = agr(filas, { granularidad: 'anio', combinar: true }), K = tarjetas(w.onKpis()), P2 = w._onPct2, x = wa ? 'Chats' : 'Llamadas', s = wa ? 'os' : 'as';
      const esp = wa ? [V.i, V.a, V.b, V.n20, V.pa, V.pb, todo.asaSegundos, todo.ataSegundos] : [V.total, V.contestadas, V.abandonadas, V.nivelServicio, V.nivelAtencion, V.tasaAbandono, todo.asaSegundos, T.traficoAtaPromedioPeriodo(filas)];
      assert.deepEqual([x + ' recibid' + s, x + ' contestad' + s, x + ' abandonad' + s, 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'ASA', 'ATA'].map((k) => K[k]),
        [w.onFmtN(esp[0]), w.onFmtN(esp[1]), esp[2] == null ? '—' : w.onFmtN(esp[2]), P2(esp[3]), w.onFmtP(esp[4]), w.onFmtP(esp[5]), w.onFmtS(esp[6]), w.onFmtS(esp[7])].map((v) => (v == null ? '—' : v)), que);
      if (!wa) assert.equal(K['AHT (min)'], w.onFmtM(T.traficoAhtPromedioPeriodo(filas)), que);
      // Exportar: la hoja, por periodo, con las cifras de siempre; y una por línea si hay más de una.
      const A = agr(filas, { granularidad: mes ? 'mes' : 'dia', combinar: true }), H = plano(w.OC_HOJAS.inbound()), tot = wa ? 'Total WhatsApp' : 'Total Llamadas';
      const hoja = (l) => l.map((y) => [y.Periodo, y[tot], y[wa ? 'WhatsApp Contestados' : 'Llamadas Contestadas'], y[wa ? 'WhatsApp Abandonados' : 'Llamadas Abandonadas'], y['% Nivel de Atencion'], y['% Tasa de Abandono'], y['% Service Level 20s'], y['ASA (seg)'], y['ATA (seg)']]);
      const esperado = A.map((y) => [y.periodo, y.totalLlamadas, y.contestadas, y.llamadasAbandonadas, r2(y.nivelAtencionPct), r2(y.tasaAbandonoPct), r2(y.serviceLevel20secPct), r2(y.asaSegundos), r2(y.ataSegundos)]);
      assert.deepEqual(hoja(H[0].filas), esperado, que);
      const varias = [...new Set(filas.map(lin))].length > 1; assert.equal(H.some((h) => /por cola|por línea/.test(h.titulo)), varias, que);
      if (varias) assert.equal(H[1].filas.reduce((a, y) => a + y[tot], 0), esp[0], que);
      // La tabla de la pantalla y «Ver datos»: los mismos periodos y totales.
      const tb = tablas(w.onTablaBasicaHtml())[0], vd = verDatos(w, w.onGraficaHtml()); assert.deepEqual(tb.slice(1).map((r) => r.slice(1, 4)), [...esperado.map((r) => r.slice(1, 4)), esp.slice(0, 3)].map((r) => r.map((v) => (v == null ? '—' : w.onFmtN(v)))), que);
      const col = vd.columnas.findIndex((k) => /^(Recibid|Contestad)/.test(k)); assert.ok(col > 0, que + JSON.stringify(vd.columnas)); assert.deepEqual(vd.filas.map((r) => r[col]), A.map((y) => w.onFmtN(/^Rec/.test(vd.columnas[col]) ? y.totalLlamadas : y.contestadas)), que);
      const html = w.onInboundHtml(); assert.doesNotMatch(html, ajeno(c), que); assert.doesNotMatch(html, /NaN|undefined|Aurora|ORLANT/, que);
    }
  }
  assert.equal(n, 2 * 3 * FILTROS.length * 2); assert.ok(vacios < n / 3, vacios + ' de ' + n);
});

test('los rangos de tiempo de respuesta de WhatsApp de cada sede: las cifras de sus rutas de siempre, con cada mes y cada cola', async () => {
  for (const c of SEDES) for (const meses of ELEGIDOS) for (const cola of ['', ...COLA[c]]) {
    const w = abrir(c, 'wpp'), lista = meses.length ? meses : MESES; elegir(w, Object.assign({ meses }, cola ? { lineas: [cola] } : {}));
    const q = Q(c) + '&meses=' + lista.join(',') + (cola ? '&skill=' + encodeURIComponent(cola) : ''), R = await get('/calidad/whatsapp-tiempos/rangos' + q), que = JSON.stringify([c, meses, cola]);
    const t = tablas(w.onRangosHtml())[0].slice(1, 6), H = plano(w.OC_HOJAS.inbound()).find((h) => h.titulo === 'NivelServicioTiempos').filas;
    assert.ok(R.total > 0); assert.deepEqual(t.map((x) => x.slice(0, 2)), R.rangos.map((x) => [x.label, w.onFmtN(x.cantidad)]), que); assert.deepEqual(H.map((x) => x.Conversaciones), [...R.rangos.map((x) => x.cantidad), R.total], que);
  }
});

test('la salida por mes de cada sede: las cifras de su pestaña de siempre, en la tabla, las tarjetas y Exportar', async () => {
  const tot = (f, x) => SL.salidaValorLinea(f, x, 'TOTAL');
  for (const c of SEDES) {
    const V = await get('/calidad/salida/mensual' + Q(c)), w = abrir(c, 'call', 'outbound'); assert.deepEqual(V.map((f) => f.mes), MESES); assert.ok(V.every((f) => tot(f, 'llamadas') > 0 && tot(f, 'wpp') > 0));
    for (const meses of ELEGIDOS) {
      elegir(w, { meses }); const h = w.onSalMesHtml(), f = V.filter((x) => !meses.length || meses.includes(x.mes)), suma = (k) => w.onFmtN(f.reduce((a, x) => a + tot(x, k), 0));
      assert.deepEqual(tarjetas(h), { 'Llamadas de salida': suma('llamadas'), 'WhatsApp de salida': suma('wpp') }, c + meses);
      assert.deepEqual(tablas(h)[0].slice(1).map((r) => [r[0], r[1], r[3]]), V.map((x) => [w.onMesTxt(x.mes), w.onFmtN(tot(x, 'llamadas')), w.onFmtN(tot(x, 'wpp'))])); assert.doesNotMatch(h, ajeno(c));
      const H = plano(w.OC_HOJAS.outbound()); assert.deepEqual(H.map((x) => x.filas.map((y) => y.Total)), [V.map((x) => tot(x, 'llamadas')), V.map((x) => tot(x, 'wpp'))]);
    }
  }
});

test('lo que manda el servidor de una sede no trae nada de la otra ni del padre', async () => {
  for (const [c, ruta] of [[CAS, '/hlm-castilla/nuevo'], [S33, '/hlm-sede33/nuevo']]) { const d = await get(ruta + '/datos'); assert.ok(d.call.length && d.wpp.length && d.wrg.length && d.salm.length); assert.doesNotMatch(JSON.stringify(Object.assign({}, d, { campana: '' })), ajeno(c)); }
});

test('en el celular y la tableta, los filtros y los botones de Inbound, Outbound y Calidad miden 44 px', () => {
  const css = leer('css', 'orlant-nuevo.css'), bloque = [...css.matchAll(/@media \(max-width:1024px\)\{([\s\S]*?\{[^}]*\})\s*\}/g)].map((m) => m[1]).filter((b) => /#on-host \.on-filtros :is\(/.test(b));
  assert.equal(bloque.length, 1); assert.match(bloque[0], /min-height:44px/);
  for (const s of ['select', 'input[type="date"]', '.on-dd>summary', '.on-limpiar', '.on-btn', '.on-seg button', '.on-back', '.on-cal-vermas', '.on-filtros .on-check', 'summary.on-hb-fila']) assert.ok(bloque[0].includes(s), s);
});

test('al abrir y cerrar un indicador, el foco sigue en su tarjeta (con el teclado no se vuelve al comienzo)', () => {
  const w = abrir(CAS, 'call'), oye = {}, focos = [], nodo = { querySelector: () => null, querySelectorAll: () => [], contains: () => true, addEventListener: (k, fn) => { (oye[k] = oye[k] || []).push(fn); } };
  w.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} }; w.addEventListener = () => {}; w.onRender = () => focos.push('pinta'); w._onFocoDe = (s) => focos.push(s);
  w._onEventos(nodo); const b = { dataset: { onMetrica: 'pb' }, disabled: false, closest: () => null, getAttribute: () => null }, ev = { target: { closest: (s) => (/^(button|\[data-on)/.test(s) ? b : null) }, preventDefault: () => {}, stopPropagation: () => {} };
  for (const abierta of ['pb', null]) { focos.length = 0; oye.click.forEach((fn) => fn(ev)); assert.equal(w._on.metrica, abierta); assert.deepEqual(focos, ['pinta', '[data-on-metrica="pb"]']); }
});
