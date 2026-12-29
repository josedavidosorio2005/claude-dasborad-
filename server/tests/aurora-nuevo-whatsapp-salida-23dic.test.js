// aurora-nuevo-whatsapp-salida-23dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, parte 2 (docs/plan-aurora-nuevo.md): WhatsApp y la
// salida. Con los mismos datos INVENTADOS, compara las cifras de su tablero de siempre (trafico-whatsapp.js, whatsapp-tiempos.js y salida.js)
// con las del nuevo. Si algo no cuadra, se dice: no se ajusta para que pase.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const ONS = require('../orlant-nuevo');
const TC = require('../tablero-campanas');
const W = require('../../public/js/trafico-whatsapp-logic.js');
const SL = require('../../public/js/salida-logic.js');
const GL = require('../../public/js/graficas-lineas-logic.js');
const S = require('../../public/js/semaforo-logic.js');

const AUR = 'CLINICA AURORA', WA = 'WHATSAPP', CONF = 'CONFIRMACIONES WHATSAPP', REC = 'RECORDACIONES 3 DIAS';
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const UMBRALES = [{ metrica: 'service_level', campana: '', verde: 80, amarillo: 65, direccion: 'mayor_es_mejor' }, { metrica: 'tasa_abandono', campana: '', verde: 5, amarillo: 10, direccion: 'menor_es_mejor' }];
const PAGINA = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js',
  'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'kpi-tarjeta-logic.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
let admin, filas;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };
const Q = '?campana=' + encodeURIComponent(AUR);
const plano = (x) => JSON.parse(JSON.stringify(x));

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare(`INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?, '2026-12-23')`);
  // [día, cola, recibidos, contestados, abandonados, NS 20 s, ASA, ATA]. Días y colas muy distintos, para que un promedio simple y uno ponderado no den lo mismo.
  for (const x of [
    ['2026-10-01', WA, 311, 250, 61, 12.5, 640, 900], ['2026-10-01', CONF, 40, 40, 0, 97.3, 5, 0], ['2026-10-02', WA, 18, 18, 0, 88.1, 11, 0], ['2026-10-31', REC, 7, 3, 4, 0, 2400, 3100],
    ['2026-11-03', WA, 205, 198, 7, 41.9, 212, 77], ['2026-11-03', REC, 33, 33, 0, 100, 1, 0], ['2026-11-30', CONF, 9, 9, 0, null, null, null],
    ['2026-12-01', WA, 280, 233, 47, null, 501, 660], ['2026-12-02', WA, 95, 90, null, null, null, null], ['2026-12-02', CONF, 12, 12, 0, null, 8, 0], // con la API: sin nivel de servicio, y un día sin ASA ni abandonados
  ]) T.run(AUR, x[1], x[0], x[0], x[2], x[3], x[4], x[5], x[6], x[7], null);
  const R = db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, createdAt) VALUES (?,?,?,9,?,'2026-12-23')");
  // Los bordes de cada rango: 180 s exactos ya no es «0 a 3 minutos» (en ORLANT sí). El 5 de septiembre y el 7 de noviembre no tienen Tráfico.
  for (const [d, cola, l] of [['2026-09-05', WA, [10, 400]], ['2026-10-01', WA, [0, 179, 180, 181, 299, 300, 479, 480, 599, 600, 5000]], ['2026-10-01', CONF, [5, 6, 7]], ['2026-10-02', WA, [30, 31, 900]],
    ['2026-11-03', WA, [20, 185, 185, 700]], ['2026-11-07', WA, [1, 2]], ['2026-12-01', WA, [179, 179, 480]], ['2026-12-02', REC, [181]]]) for (const s of l) R.run(AUR, cola, d, s);
  const P = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?,?,'PRIVASESORA',?,'09:00:00','X',?,?,?,'2026-12-23')");
  const ll = (d, skill, id, tipo, n) => { for (let i = 0; i < n; i++) P.run(AUR, 'LLAMADAS', d, skill, id, tipo); }, wa = (d, skill, id, tipo, n) => { for (let i = 0; i < n; i++) P.run(AUR, 'WHATSAPP', d, skill, id, tipo); };
  // La regla de salida de Aurora: «-» con cualquier tipo, o el skill de salida sin código propio; por WhatsApp, 0, 4062 y 4063.
  ll('2026-10-05', '-', '-', 'inbound', 4); ll('2026-10-06', 'LLAMADAS DE SALIDA', '', 'outbound_ma', 3); ll('2026-10-06', 'LLAMADAS DE SALIDA', '4070', 'outbound_ma', 9); ll('2026-10-07', '4009-LINEA DE ENTRADA', '4009', 'inbound', 11);
  ll('2026-11-05', '-', '-', 'outbound_ma', 5); ll('2026-12-05', '-', '-', null, 7);
  wa('2026-10-05', 'WhatsApp', '4019', 'inbound', 6); wa('2026-10-05', CONF, '4062', 'inbound', 5); wa('2026-10-06', REC, '4063', 'inbound', 2); wa('2026-10-06', '-', '0', 'outbound_ma', 1); wa('2026-11-05', CONF, '4062', 'inbound', 4);
  // Agosto solo del archivo mensual; diciembre no tiene CDR de WhatsApp pero sí archivo: cada canal con su fuente.
  const M = db.prepare("INSERT INTO salida_mensual (campana, mes, llamadas3p, llamadasGeneral, wpp3p, wppGeneral, createdAt) VALUES (?,?,?,?,?,?,'2026-12-23')");
  M.run(AUR, '2026-08', 100, 23, 40, 7); M.run(AUR, '2026-12', 900, 900, 60, 1);
  filas = await get('/calidad/trafico/whatsapp' + Q);
  assert.equal(filas.length, 10);
});

// El tablero nuevo con lo que entrega el servidor, en su propia página (sin navegador).
function abrir(seccion, meses, canal = 'wpp') {
  const w = { console, setTimeout, clearTimeout, module: undefined, innerWidth: 1440, _gdUmbralPara: (m, c) => S.semaforoUmbralPara(UMBRALES, m, c) };
  w.window = w; vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer('js', f), w, { filename: f });
  w.onUsarCampana(AUR); w._on.seccion = seccion; w._on.canal = canal;
  w.onIniciar(JSON.parse(ONS.datosTexto(db, AUR)));
  if (meses) w._on.f.meses = meses;
  return w;
}
const MESES = [['2026-10'], ['2026-11'], ['2026-12'], ['2026-10', '2026-12'], []];
const delMes = (l, meses, k) => (meses.length ? l.filter((x) => meses.includes(String(k(x)).slice(0, 7))) : l);
const tarjetas = (html) => [...html.matchAll(/<(button|div)([^>]*class="on-card on-kpi[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ e: (/on-kpi--(good|warn|bad)/.exec(m[2]) || [])[1] || null, met: (/data-on-metrica="([^"]+)"/.exec(m[2]) || [])[1] || null,
  valor: (/on-kpi-val[^>]*>([\s\S]*?)<\//.exec(m[3]) || [])[1], nombre: (/on-kpi-lbl">([^<]*)</.exec(m[3]) || [])[1], txt: m[3].replace(/<[^>]+>/g, '|') }));
// Las tablas de un pedazo de página: [[celda, …], …], sin etiquetas.
const tablas = (html) => [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((t) => [...t[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1].replace(/<[^>]+>/g, ''))));

// ── Tráfico de WhatsApp ──
// Las cuentas de sus tarjetas de siempre, sacadas de trafico-whatsapp.js sin tocarlas.
const cuentas = /  var totalWpp = filtradas\.reduce[\s\S]*?'serviceLevel20secPct'\);\n/.exec(leer('js', 'trafico-whatsapp.js'))[0];
const totalesViejos = (filtradas) => plano(vm.runInNewContext('(function(){' + cuentas + 'return {i:totalWpp,a:totalContestados,b:totalAbandonados,pa:nivelAtencion,pb:tasaAbandono,n20:nivelServicio20s};})()', Object.assign({ filtradas }, W)));

test('WhatsApp por día, por mes y por cola: las mismas cifras en los dos tableros', () => {
  const w = abrir('inbound', []);
  const viejo = (x) => ({ k: x.periodo, i: x.totalLlamadas, a: x.contestadas, b: x.llamadasAbandonadas, pa: x.nivelAtencionPct, pb: x.tasaAbandonoPct, n20: x.serviceLevel20secPct, asa: x.asaSegundos, ata: x.ataSegundos });
  const nuevo = (A) => ({ k: A.k, i: A.i, a: A.a, b: A.b, pa: A.pa, pb: A.pb, n20: A.n20, asa: A.asa, ata: A.ata });
  for (const colas of [[WA, CONF, REC], [WA], [CONF, REC]]) {
    w._on.f.lineas = colas;
    const f = filas.filter((x) => colas.includes(x.colaWhatsapp));
    for (const [granularidad, porMes] of [['dia', false], ['mes', true]]) {
      const antes = W.traficoWppAgregarPorPeriodo(f, { granularidad, combinar: true }).map(viejo);
      const ahora = plano(w.onPorPeriodo(w.onFiltrarFlujo(w._on.datos.wpp, w._on.f), porMes, 'wpp').map(nuevo));
      assert.ok(antes.length >= 3); assert.deepEqual(ahora, antes, granularidad + ' ' + colas);
    }
  }
  // Las gráficas «Por línea»: cada cola, como «Ver colas por separado».
  w._on.f.lineas = [WA, CONF, REC];
  for (const [m, k] of [['i', 'totalLlamadas'], ['a', 'contestadas'], ['b', 'llamadasAbandonadas'], ['n20', 'serviceLevel20secPct'], ['pa', 'nivelAtencionPct'], ['pb', 'tasaAbandonoPct'], ['asa', 'asaSegundos'], ['ata', 'ataSegundos']]) {
    const S1 = w.onSerieMetrica(m, w._on.datos, w._on.f, true, 'p', 'wpp', true), sep = W.traficoWppAgregarPorPeriodo(filas, { granularidad: 'mes', combinar: false });
    for (const g of S1.grupos) S1.dias.forEach((d, i) => { const x = sep.find((y) => y.periodo === d && y.skillName === g.clave); assert.equal(g.valores[i], x ? x[k] : null, m + ' ' + g.clave + ' ' + d); });
  }
});

test('las ocho tarjetas de WhatsApp, con un mes, dos salteados y todos: las cifras y el color de las de siempre', () => {
  const COLOR = { verde: 'good', amarillo: 'warn', rojo: 'bad' };
  for (const meses of MESES) {
    const w = abrir('inbound', meses), f = delMes(filas, meses, (x) => x.fechaInicio), V = totalesViejos(f), k = tarjetas(w.onKpis()), que = meses.join(' y ') || 'todos';
    const [todo] = W.traficoWppAgregarPorPeriodo(f, { granularidad: 'anio', combinar: true });
    assert.deepEqual(k.map((x) => x.nombre), ['Chats recibidos', 'Chats contestados', 'Chats abandonados', 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'ASA', 'ATA']);
    assert.deepEqual(k.map((x) => x.valor), [w.onFmtN(V.i), w.onFmtN(V.a), w.onFmtN(V.b), w._onPct2(V.n20), w.onFmtP(V.pa), w.onFmtP(V.pb), w.onFmtS(todo.asaSegundos), w.onFmtS(todo.ataSegundos)], que);
    assert.equal(k[5].e, COLOR[S.semaforoColorDe(V.pb, S.semaforoUmbralPara(UMBRALES, 'tasa_abandono', AUR))], que);
    assert.deepEqual([k[3].e, k[4].e], [null, null], 'el nivel de servicio y el de atención de WhatsApp no tienen meta'); assert.doesNotMatch(k[3].txt, /[Mm]eta/);
  }
});

test('un día sin ASA queda vacío (no se rellena con los tiempos de respuesta) y diciembre no trae nivel de servicio', () => {
  const w = abrir('inbound', ['2026-12']);
  assert.equal(w._on.datos.wpp.find((x) => x.d === '2026-12-02' && x.s === WA).asa, null);
  const k = tarjetas(w.onKpis())[3];
  assert.deepEqual([k.valor, k.met], ['—', null]); assert.match(k.txt, /Sin dato para el periodo/);
});

test('la pantalla de WhatsApp: el canal, la gráfica con el nivel de atención (total o por cola), la tabla y cada indicador', () => {
  const w = abrir('inbound', ['2026-10']);
  assert.match(w.onCanalesHtml(), /WhatsApp/);
  const graf = w.onGraficaHtml();
  assert.match(graf, /NIVEL DE ATENCIÓN/); assert.doesNotMatch(graf, /NIVEL DE SERVICIO 20 s|Meta \d/); assert.equal((graf.match(/<svg/g) || []).length, 1); assert.match(graf, /data-on-vista="lineas"/);
  w._on.flujoPorLinea = true;
  const por = w.onGraficaHtml();
  assert.equal((por.match(/<svg/g) || []).length, 3); assert.deepEqual([...por.matchAll(/on-flujo-cola">([^<]+)</g)].map((m) => m[1]), ['WhatsApp', 'Confirmaciones WhatsApp', 'Recordaciones 3 días']);
  assert.deepEqual(tablas(w.onTablaBasicaHtml())[0][0].map((x) => x.replace(/\u00a0/g, ' ')), ['Día', 'Recibidos', 'Contestados', 'Abandonados', 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'ASA', 'ATA']);
  for (const m of ['i', 'a', 'b', 'n20', 'pa', 'pb', 'asa', 'ata']) for (const l of [true, false]) { w._on.metrica = m; w._on.porLinea = l; const g = w.onGraficaHtml(); assert.match(g, /<svg/, m); assert.doesNotMatch(g, /NaN|undefined|[Ll]lamadas/, m); }
  const todo = w.onInboundHtml(); assert.doesNotMatch(todo, /NaN|undefined|ORLANT|TMO|Ocupación|agenda|asesor/i);
  // En llamadas no hay rangos, y al volver de un indicador de WhatsApp a llamadas sigue abierto (los dos canales lo tienen).
  w._on.metrica = 'n20'; w.onRender = () => {}; w.onCambiarCanal('call', true); assert.equal(w._on.metrica, 'n20'); assert.doesNotMatch(w.onInboundHtml(), /Tiempo de respuesta por rangos/);
});

// ── Los tiempos de respuesta ──
test('los rangos y sus tres tablas: las mismas cifras que las rutas de su «Nivel de servicio» de siempre', async () => {
  const pct = (v) => v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %', n = (v) => v.toLocaleString('es-CO');
  const celda = (x) => n(x.cantidad) + ' (' + pct(x.pct) + ')', NOM = { [WA]: 'WhatsApp', [CONF]: 'Confirmaciones WhatsApp', [REC]: 'Recordaciones 3 días' };
  for (const meses of [['2026-09'], ...MESES]) for (const cola of ['', WA]) {
    const w = abrir('inbound', meses), lista = meses.length ? meses : w.onMesesDisponibles();
    assert.ok(w.onMesesDisponibles().includes('2026-09'), 'un mes que solo tiene tiempos de respuesta también se puede elegir');
    if (cola) w._on.f.lineas = [cola];
    const q = Q + '&meses=' + lista.join(',') + (cola ? '&skill=' + encodeURIComponent(cola) : ''), R = await get('/calidad/whatsapp-tiempos/rangos' + q), X = await get('/calidad/whatsapp-tiempos/resumen' + q);
    const html = w.onRangosHtml(), [porRango, porCola, porMes] = tablas(html), que = (meses.join(' y ') || 'todos') + ' ' + cola;
    assert.ok(R.total > 0); assert.match(html, new RegExp('<b>' + pct(R.rangos[0].pct) + '</b><span>% contestado en 0 a 3 minutos')); assert.ok(html.includes('<b>' + n(R.total) + '</b><span>Conversaciones contestadas'), que);
    assert.deepEqual(porRango.slice(1, 6), R.rangos.map((x) => [x.label, n(x.cantidad), pct(x.pct)]), que);
    const deMes = X.porMes.filter((x) => lista.includes(x.mes));
    assert.deepEqual(porRango.slice(6).map((x) => x[1]), (deMes.length > 1 ? deMes.map((x) => n(x.total)) : []).concat(n(R.total)), que + ': totales');
    assert.match(porRango[6][0], deMes.length > 1 ? /^Total del mes · / : /^Total del mes$/);
    // «Por cola»: allá siempre salen todas; aquí, las elegidas arriba.
    assert.deepEqual(porCola.slice(1).sort(), X.porSkill.filter((g) => !cola || g.skill === cola).map((g) => [NOM[g.skill], ...g.rangos.map(celda), n(g.total)]).sort(), que + ': por cola');
    assert.deepEqual(porMes.slice(1), deMes.map((g) => [w.onMesTxt(g.mes), ...g.rangos.map(celda), n(g.total)]), que + ': por mes');
  }
});

test('sin Tráfico pero con tiempos de respuesta (septiembre): las tarjetas dicen «Sin dato», nunca 0, y los rangos salen', () => {
  const w = abrir('inbound', ['2026-09']);
  for (const k of tarjetas(w.onKpis())) assert.equal(k.valor, '—', k.nombre);
  assert.match(w.onGraficaHtml(), /Sin datos/); assert.equal(w.onTablaBasicaHtml(), ''); assert.equal(tablas(w.onRangosHtml()).length, 3);
  w._on.f.meses = ['2026-10']; w._on.f.dia = '2026-10-31'; assert.match(w.onRangosHtml(), /Sin conversaciones con tiempo de respuesta/);
});

// ── La salida ──
test('la salida por mes: las cifras, la fuente y la variación de su pestaña de siempre', async () => {
  const V = await get('/calidad/salida/mensual' + Q), FUENTE = { cdr: 'CDR', archivo: 'Archivo mensual' }, tot = (f, c) => SL.salidaValorLinea(f, c, 'TOTAL');
  assert.deepEqual(V.map((f) => [f.mes, tot(f, 'llamadas'), f.fuenteLlamadas, tot(f, 'wpp'), f.fuenteWpp]), [['2026-08', 123, 'archivo', 47, 'archivo'], ['2026-10', 7, 'cdr', 8, 'cdr'], ['2026-11', 5, 'cdr', 4, 'cdr'], ['2026-12', 7, 'cdr', 61, 'archivo']]);
  const w = abrir('outbound', []); w.gdHoyLocal = () => '2027-01-15'; // con diciembre cerrado: el mes en curso no se compara (aurora-outbound-textos-29dic.test.js)
  assert.deepEqual(plano(w._on.datos.salm).map((r) => r.slice(0, 5)), V.map((f) => [f.mes, tot(f, 'llamadas'), f.fuenteLlamadas, tot(f, 'wpp'), f.fuenteWpp]));
  assert.deepEqual(plano(w.onMesesDisponibles()), V.map((f) => f.mes));
  const html = w.onSalMesHtml();
  assert.deepEqual(tablas(html)[0].slice(1), V.map((f) => [w.onMesTxt(f.mes), String(tot(f, 'llamadas')), FUENTE[f.fuenteLlamadas], String(tot(f, 'wpp')), FUENTE[f.fuenteWpp]]));
  const svgs = html.match(/<svg[\s\S]*?on-sv[\s\S]*?<\/svg>/g).filter((x) => /▲|▼/.test(x));
  ['llamadas', 'wpp'].forEach((c, i) => {
    const esperado = GL.variacionMesAMes(V.map((f) => tot(f, c)), V.map((f) => f.mes)).filter((p) => p !== null).map((p) => ({ sube: '▲ ', baja: '▼ ', igual: '' })[GL.variacionSentido(p)] + GL.variacionTexto(p));
    assert.deepEqual([...svgs[i].matchAll(/>([▲▼] [^<]+)</g)].map((m) => m[1]), esperado, c + ': octubre no se compara con agosto');
  });
  for (const meses of [['2026-10'], ['2026-10', '2026-12'], []]) {
    w._on.f.meses = meses;
    const f = delMes(V, meses, (x) => x.mes), k = tarjetas(w.onSalMesHtml());
    assert.deepEqual(k.map((x) => [x.nombre, x.valor]), [['Llamadas de salida', w.onFmtN(f.reduce((t, x) => t + tot(x, 'llamadas'), 0))], ['WhatsApp de salida', w.onFmtN(f.reduce((t, x) => t + tot(x, 'wpp'), 0))]], meses.join());
  }
  assert.doesNotMatch(html, /NaN|undefined|3P|General|id="on-dia"|id="on-desde"|PRIVASESORA/);
});

// ── Lo que viaja y a quién ──
test('el servidor manda solo cantidades, sin asesores, y los otros tableros siguen igual', async () => {
  const d = await get('/aurora/nuevo/datos');
  assert.deepEqual(Object.keys(d).sort(), ['call', 'campana', 'salm', 'wpp', 'wppSoloMes', 'wrg']); assert.doesNotMatch(JSON.stringify(d), /PRIVASESORA/);
  for (const c of ['INFONDO', 'CLINICA BIVETT']) { assert.deepEqual(Object.keys(JSON.parse(ONS.datosTexto(db, c))).sort(), ['call', 'campana']); assert.ok(!TC.ficha(c).whatsapp && !TC.ficha(c).salidaMensual); }
  const w = abrir('inbound', []);
  for (const c of ['INFONDO', 'CLINICA BIVETT']) { w.onUsarCampana(c); w._on.canal = 'call'; assert.equal(w.onCanalesHtml(), ''); }
  // ORLANT: 180 s exactos sí cuentan de 0 a 3 minutos, y su nivel de servicio se pondera.
  w.onUsarCampana('ORLANT'); assert.equal(w.onAgregar([{ s: 'A', d: '2026-10-01', i: 3, a: 1, b: 2, n20: 50, asa: 5, ata: null, aht: null }], 'wpp').a20, 1.5);
});
