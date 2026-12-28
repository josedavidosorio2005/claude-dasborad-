// mobilize-nuevo-24dic.test.js — MOBILIZE al estilo del ORLANT nuevo, parte a (docs/plan-mobilize-nuevo.md, OK del usuario, 24/12/2026): llamadas de
// entrada, Eficacia, Solución en primer contacto y Calidad, solo para el administrador. Con los mismos datos INVENTADOS corre el tablero de siempre y el
// nuevo (helpers/mobilize-comparar.js) y compara cada cifra mes por mes y con cada filtro. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparador = require('./helpers/mobilize-comparar');
const { CONFIGS } = require('../dashboard-config-seed');
const { eficaciaPorMes, eficaciaPorDia } = require('../eficacia');
const { encuestasFcrPorMes, encuestasFcrPorDia } = require('../encuestas');
const TC = require('../tablero-campanas');
const ONS = require('../orlant-nuevo');
const { texto, limpio, num, plano } = comparador;

const C = 'MOBILIZE', RUTA = '/mobilize/nuevo', SAC = 'SKILL SAC', KEY = 'Skill Key Account'; // los nombres de sus dos líneas en Wolkvox
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
const LAYOUT = CONFIGS.find((c) => c.cliente === C).layout, PANEL = LAYOUT.tabs.find((t) => t.key === 'flujo').panels.find((p) => p.tipo === 'trafico_combo');
// Julio: sin CDR ni encuestas. Septiembre: con encuestas, pero nadie contestó. Noviembre: con todo.
const MESES = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
let admin, X, datos;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u); return r.body; };
async function cuenta(rol, perms) {
  const user = 'mob24_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234');
}
const dia = (m, d) => m + '-' + String(d).padStart(2, '0');
const ITEMS = [{ n: 1, cat: 'Saludo', label: 'Saluda y se presenta', weight: 60, critico: false }, { n: 2, cat: 'Datos', label: 'Valida los datos', weight: 40, critico: true }];

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'x')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,?,'ASESORA INVENTADA',?,'09:00:00',?,?,?,'1','x')");
  const E = db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, createdAt) VALUES (?,?,'ASESORA INVENTADA','SAC',?,?,?,?,'Texto inventado','x')");
  MESES.forEach((m, j) => {
    for (let k = 0; k < 13; k++) { const t = 3 + (k * 5 + j * 3) % 9, b = (k + j) % 4 === 0 ? 1 : 0; F.run(C, dia(m, 1 + k * 2), k % 5 === 4 ? KEY : SAC, t, t - b, b, k === 3 ? null : (k * 13 + j) % 101 + 0.33, k === 2 ? null : 4 + k, b ? 11 + k + j : 0, k === 6 ? null : 180 + k * 17 + j); }
    F.run(C, dia(m, 3), KEY, 2, 2, 0, 100, 7, 0, 301 + j); // el mismo día, las dos líneas
    if (!j) return;
    const cod = ['Link_de_pagos', 'Cmo_pagar_una_multa', 'Felicitaciones', 'Cliente_no_contesta', 'Hurto_de_vehculo', 'ACUERDOS DE PAGO', 'Informacin_general'];
    for (let k = 0; k < 41 + j; k++) T.run(C, 'LLAMADAS', dia(m, 1 + (k * 3) % 28), cod[(k * k + j) % 7], k % 6 ? SAC : KEY, 'inbound');
    for (let k = 0; k < 9; k++) { T.run(C, 'LLAMADAS', dia(m, 2 + k), 'Link_de_pagos', k % 2 ? '-' : 'LLAMADAS DE SALIDA', 'outbound'); T.run(C, 'WHATSAPP', dia(m, 2 + k), 'Link_de_pagos', SAC, 'inbound'); } // salida y WhatsApp: no cuentan
    for (let k = 0; k < 23 + j * 2; k++) { const sin = m === '2026-09' || k % 3 === 2; E.run(C, dia(m, 1 + (k * 5) % 27), sin ? null : k % 11, null, sin ? null : (k + j) % 4 ? 1 : 2, null); }
  });
  T.run('SURA', 'LLAMADAS', '2026-08-03', 'Link_de_pagos', 'SAC', 'inbound'); E.run('SURA', '2026-08-03', 9, null, 1, null); F.run('SURA', '2026-08-03', 'SAC', 7777, 7000, 777, 50, 9, 9, 99); // otra campaña: nunca sale
  db.prepare('DELETE FROM calidad_plantillas WHERE campana = ?').run(C);
  const pl = Number(db.prepare("INSERT INTO calidad_plantillas (campana, nombre, version, principal, engine, items, activo, updatedAt) VALUES (?,'Mobilize',1,1,'standard',?,1,'x')").run(C, JSON.stringify(ITEMS)).lastInsertRowid);
  const M = db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, observaciones, createdAt, plantillaId) VALUES (?,?,?,?,'LLAMADA',?,'3000000000','COD','Evaluadora inventada',?,?,?,?,'x',?)");
  for (const m of ['2026-10', '2026-11']) for (let k = 0; k < 15; k++) { const a = { 1: k % 3 ? 'SI' : 'NO', 2: k % 4 ? 'SI' : 'NO' }; M.run(C, ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'][k % 3], dia(m, 1 + k), m, 'LL-' + m + k, JSON.stringify(a), 100 - (a[1] === 'NO' ? 60 : 0) - (a[2] === 'NO' ? 40 : 0), a[2] === 'NO' ? 1 : 0, k % 5 ? '' : 'Texto inventado ' + k, pl); }
  X = comparador({ pedir: (u) => get(u), panel: PANEL, periodos: MESES });
  datos = async () => JSON.parse(ONS.datosTexto(db, C));
});

// Los filtros que existen en los dos: «Meses» (Todos, uno, dos seguidos y dos salteados), «Tipo de línea», Desde y Hasta, y por día o por mes.
const SALTEADOS = ['2026-08', '2026-10'];
const RANGOS = [{}, { desde: '2026-08-10', hasta: '2026-08-24' }, { desde: '2026-08-15', hasta: '2026-10-09' }, { desde: '2026-10-05' }, { hasta: '2026-09-03' }];
const MESES_ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-08', '2026-09'], SALTEADOS];
const FILTROS = [];
for (const meses of MESES_ELEGIDOS) for (const linea of ['', SAC, KEY]) for (const gran of ['dia', 'mes']) FILTROS.push({ meses, linea, gran });
for (const r of RANGOS.slice(1)) for (const linea of ['', KEY]) for (const gran of ['dia', 'mes']) FILTROS.push({ meses: [], linea, gran, ...r });
// Con meses salteados, el ASA, el ATA y el AHT «del periodo» del tablero de siempre suman también el mes de en medio (usan todo el rango, no los meses
// elegidos). El nuevo suma solo los elegidos, como el resto de sus tarjetas. Está explicado en docs/plan-mobilize-nuevo.md.
const saltea = (f) => f.meses === SALTEADOS;
const TIEMPOS = ['ASA promedio del periodo', 'ATA promedio del periodo', 'AHT promedio del periodo'];

test('Llamadas: las tarjetas, las cifras del periodo y cada punto de cada gráfica son los del tablero de siempre, con cada filtro', async () => {
  const d = await datos(); let n = 0, distintas = 0;
  for (const f of FILTROS) {
    const que = JSON.stringify(f), S = await X.siempre(f), U = X.nuevo(plano(d), f); assert.equal(!!U.vacio, !!S.vacio, que); if (S.vacio) continue;
    assert.deepEqual(U.tarjetas, Object.fromEntries(Object.keys(U.tarjetas).map((k) => [k, S.tarjetas[k]])), que); assert.equal(Object.keys(S.tarjetas).length, 8, que);
    assert.deepEqual(U.graficas, S.graficas, que);
    for (const [k, v] of Object.entries(S.secciones)) {
      if (saltea(f) && TIEMPOS.includes(k)) { if (v !== U.secciones[k]) distintas++; continue; }
      assert.equal(k.startsWith('Nivel de servicio') && U.secciones[k] != null ? Math.round(U.secciones[k] * 10) / 10 : U.secciones[k], v, que + k);
    }
    assert.equal(Object.keys(S.secciones).length, 6, que); assert.doesNotMatch(U.html, /NaN|undefined|ORLANT|Aurora|ecibidas/, que); n++;
  }
  assert.ok(n >= 60, 'filtros comparados: ' + n); assert.ok(distintas > 0, 'la única diferencia sigue siendo la de los meses salteados');
});

test('con meses salteados, los tiempos del periodo suman solo los meses elegidos', async () => {
  const d = await datos(), T = require('../../public/js/trafico-logic.js'), filas = (await get('/calidad/nivel-servicio/diario?campana=' + C)).filter((x) => SALTEADOS.includes(x.fecha.slice(0, 7)));
  const U = X.nuevo(plano(d), { meses: SALTEADOS, linea: '', gran: 'dia' }), [todo] = T.traficoAgregar(filas, { granularidad: 'anio', combinar: true });
  assert.deepEqual(U.exactas, { asa: Math.round(todo.asaSegundos), ata: Math.round(T.traficoAtaPromedioPeriodo(filas)), aht: Math.round(T.traficoAhtPromedioPeriodo(filas)) });
});

test('Eficacia y Solución en primer contacto: el mismo %, la misma fracción, el mismo mes a mes y la misma pregunta 3 de siempre', async () => {
  const d = await datos(), globos = (h) => Object.fromEntries([...h.matchAll(/data-tip="([^"]*)"/g)].map((m) => limpio(m[1]).split('<br>').map((x) => texto(x).replace('● ', ''))).map((l) => [l[0], l.slice(1)]));
  const cifras = (h) => [...h.matchAll(/<div[^>]*><b[^>]*>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/div>/g)].map((m) => [texto(m[2]), texto(m[1])]); let n = 0; // las gráficas de siempre llevan el nombre del mes
  for (const f of FILTROS) {
    const que = JSON.stringify(f), S = await X.siempre(f), U = X.nuevo(plano(d), f); if (S.vacio) { assert.ok(U.vacio, que); continue; }
    // Eficacia: «Eficacia — Agosto 2026: 12 de 40 contestadas de ingreso con código positivo».
    const E = cifras(U.ef), m1 = /([\d.]+) de ([\d.]+) contestadas de ingreso/.exec(S.eficacia.texto), ge = globos(U.ef);
    if (m1) { assert.equal(num(E[0][1]), S.tarjetas.Eficacia, que); assert.deepEqual([E[1], E[2]], [['Con código positivo', m1[1]], ['Contestadas de ingreso en el CDR', m1[2]]], que); } else { assert.equal(S.tarjetas.Eficacia, null, que); assert.match(U.ef, /sin CDR|Sin CDR/, que); }
    for (const [k, v] of Object.entries(S.eficacia.meses || {})) assert.equal(num(ge[k][0].split(': ')[1]), v, que + k);
    assert.ok(U.ef.includes(X.V.w.esc(S.eficacia.nota.slice(0, 400))), 'la nota de siempre, con su lista de códigos');
    // One & Done: «6,7 % (3 de 45 que contestaron la pregunta 1)» y «Sí 3 (6,7 %) · No … · Sin respuesta …».
    const O = cifras(U.fcr), m2 = /\(([\d.]+ de [\d.]+ que contestaron la pregunta 1)\)/.exec(S.fcr.texto), go = globos(U.fcr);
    assert.equal(U.tarjetas['Solución en primer contacto'], S.tarjetas['Solución en primer contacto'], que);
    if (m2) {
      assert.equal(O[1][1], m2[1], que); assert.equal(num(O[0][1]), S.tarjetas['Solución en primer contacto'], que);
      const q3 = (t) => { const m = new RegExp(t + ' ([\\d.]+) \\(([\\d,]+) ?%\\)').exec(S.fcr.q3); return [m[1], Number(m[2].replace(',', '.'))]; };
      for (const t of ['Sí', 'No', 'Sin respuesta']) { const x = O.find((y) => y[0] === t)[1], m = /([\d.]+) \(([\d,]+) ?%\)/.exec(x); assert.deepEqual([m[1], Number(m[2].replace(',', '.'))], q3(t), que + t); }
    } else assert.match(U.fcr, /sin encuestas|Sin encuestas/, que);
    for (const [k, v] of Object.entries(S.fcr.meses || {})) { const g = go[k]; if (v == null) assert.match(g[0], /Sin encuestas este mes|—/, que + k); else assert.equal(num(g[0].split(': ')[1]), v, que + k); }
    assert.ok(U.fcr.includes('One &amp; Done') && U.fcr.includes('contestaron la pregunta 1 (las que empezaron la encuesta)'), que);
    for (const h of [U.ef, U.fcr, U.efPantalla, U.fcrPantalla]) assert.doesNotMatch(h, /NaN|undefined|Infinity/, que); n++;
  }
  assert.ok(n >= 60, String(n));
});

test('Exportar: las tres hojas de siempre, con sus columnas y sus filas, más la de cada línea', async () => {
  const d = await datos(), r2 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 100) / 100 : v]));
  for (const f of FILTROS) {
    const que = JSON.stringify(f), S = await X.siempre(f), U = X.nuevo(plano(d), f); if (S.vacio) continue;
    const T = S.hojas.Trafico.map((x) => (f.linea ? Object.assign({}, x, { Skill: f.linea === SAC ? 'SAC' : 'Key Account' }) : x)); // el de siempre dice «Todas (combinado)» aunque haya una sola línea
    if (!(f.linea === '' && U.hojas['Trafico de Llamadas'][0].Skill !== 'Todas (combinado)')) assert.deepEqual(U.hojas['Trafico de Llamadas'].map(r2), T.map(r2), que);
    // Con meses salteados, la hoja Eficacia de siempre trae también el mes de en medio, que no está en su gráfica: aquí, solo los elegidos.
    assert.deepEqual(U.hojas.Eficacia, S.hojas.Eficacia.filter((x) => !saltea(f) || SALTEADOS.includes(x.Mes)), que); assert.deepEqual(U.hojas['One & Done'], S.hojas['One & Done'], que);
    if (!f.linea) assert.deepEqual([...new Set((U.hojas['Llamadas por línea'] || []).map((x) => x.Skill))].sort(), ['Key Account', 'SAC'], que);
  }
});

test('servidor: los conteos por día suman lo mismo que las rutas de siempre en cada mes y en cualquier rango', async () => {
  const d = await datos(), R = [{}, ...MESES.map((m) => ({ desde: dia(m, 1), hasta: dia(m, new Date(Date.UTC(m.slice(0, 4), m.slice(5), 0)).getUTCDate()) })), ...RANGOS.slice(1)];
  assert.deepEqual(plano(d.ef), plano(eficaciaPorDia(db, C).dias)); assert.deepEqual(plano(d.fcr), plano(encuestasFcrPorDia(db, C)));
  for (const r of R) {
    const en = (x) => (!r.desde || x[0] >= r.desde) && (!r.hasta || x[0] <= r.hasta), q = '?campana=' + C + (r.desde ? '&desde=' + r.desde : '') + (r.hasta ? '&hasta=' + r.hasta : ''), sumar = (l, i) => l.filter(en).reduce((t, x) => t + x[i], 0);
    const ef = await get('/calidad/tipificacion/eficacia' + q), fcr = await get('/calidad/encuestas/fcr' + q + '&base=empezaron'), t = (l, k) => l.reduce((s, x) => s + x[k], 0);
    assert.deepEqual(ef, plano(eficaciaPorMes(db, { campana: C, ...r }))); assert.deepEqual(fcr, plano(encuestasFcrPorMes(db, { campana: C, base: 'empezaron', ...r })));
    assert.deepEqual([sumar(d.ef, 1), sumar(d.ef, 2)], [t(ef.meses, 'contestadas'), t(ef.meses, 'positivas')], JSON.stringify(r));
    assert.deepEqual([sumar(d.fcr, 1), sumar(d.fcr, 2), sumar(d.fcr, 3), sumar(d.fcr, 4)], [t(fcr, 'total'), t(fcr, 'respondieron'), t(fcr, 'empezaron'), t(fcr, 'si')], JSON.stringify(r));
  }
  assert.ok(d.ef.length > 40 && d.fcr.length > 20); assert.deepEqual(d.efCodigos, (await get('/calidad/tipificacion/eficacia?campana=' + C)).codigos);
  // Ni nombres, ni comentarios, ni otra campaña; y las demás campañas no reciben estos campos.
  assert.doesNotMatch(JSON.stringify(d), /INVENTAD|Texto|7777|SURA/); for (const c of Object.keys(TC.CAMPANAS).filter((x) => x !== C)) { const o = JSON.parse(ONS.datosTexto(db, c)); assert.ok(!('ef' in o) && !('fcr' in o) && !('efCodigos' in o), c); }
});

test('solo el administrador: 401 sin sesión, 403 a los demás roles en las dos rutas, y sin botón «Nuevo»', async () => {
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + C]: true, ['campana_' + C]: true };
  const quienes = { supervisor: await cuenta('SUPERVISOR', marcada), gerencia: await cuenta('GERENCIA', marcada), calidad: await cuenta('CALIDAD', marcada), cliente: await cuenta('CLIENTES_DASH', marcada), auxiliar: await cuenta('AUX_ADMIN', marcada), asesor: await cuenta('ASESOR', marcada) };
  for (const r of ['/datos', '/calidad']) {
    assert.equal((await request(app).get('/api' + RUTA + r)).status, 401);
    for (const [q, tk] of Object.entries(quienes)) { const x = await pedir(RUTA + r, tk); assert.equal(x.status, 403, q + r); assert.doesNotMatch(JSON.stringify(x.body), /INVENTAD|"ef"|"call"/, q); }
    assert.equal((await pedir(RUTA + r)).status, 200);
  }
  for (const [q, tk] of Object.entries(quienes)) { const l = await pedir('/dashboard/clientes', tk); if (l.status === 200) assert.deepEqual(l.body.piloto, [], q); }
  const suyo = await get('/dashboard/clientes'); assert.ok(suyo.piloto.includes(C)); assert.ok(!suyo.tableros.includes(C), 'su tarjeta sigue abriendo el de siempre');
  const F = X.N.w.onFicha(), S = TC.ficha(C); X.N.w.onUsarCampana(C); assert.deepEqual([S.ruta, S.nombre, S.soloAdmin, X.N.w.onFicha().ruta, X.N.w.onFicha().soloAdmin], [RUTA, 'Mobilize', true, RUTA, true]); assert.ok(F);
});

test('las tarjetas: once, en el orden de siempre, solo con la cifra y el título; la meta se lee y no se escribe', async () => {
  const d = await datos(), U = X.nuevo(plano(d), { meses: ['2026-10'], linea: '', gran: 'dia' });
  assert.deepEqual(U.titulos, ['Llamadas ingresadas', 'Llamadas contestadas', 'Llamadas abandonadas', 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'Eficacia', 'Solución en primer contacto', 'AHT (min)', 'ASA', 'ATA']);
  assert.match(U.html, /on-kpis--once/); assert.doesNotMatch(U.html, /on-var|on-kpi-hint/, 'sin variación ni segunda línea con todas las líneas');
  // Con una línea, Eficacia y primer contacto dicen que son de todas: su cifra no cambia, como hoy.
  const K = X.nuevo(plano(d), { meses: ['2026-10'], linea: KEY, gran: 'dia' }); assert.equal((K.html.match(/Todas las líneas/g) || []).length, 2);
  for (const k of ['Eficacia', 'Solución en primer contacto']) assert.equal(K.tarjetas[k], U.tarjetas[k], k); assert.notEqual(K.tarjetas['Llamadas ingresadas'], U.tarjetas['Llamadas ingresadas']);
  // Las metas de «Umbrales» pintan el borde (servicio y abandono); el nivel de atención no se mide contra meta (Edwin, 19/10).
  const M = comparador({ pedir: (u) => get(u), panel: PANEL, periodos: MESES, umbral: (m) => ({ service_level: { verde: 80, amarillo: 65 }, tasa_abandono: { verde: 5, amarillo: 10 } })[m] || null });
  const h = M.nuevo(plano(d), { meses: ['2026-10'], linea: '', gran: 'dia' }).html, con = [...h.matchAll(/class="on-card on-kpi on-kpi--(good|warn|bad)"[\s\S]*?on-kpi-lbl">([^<]*)</g)].map((m) => m[2]);
  assert.deepEqual(con, ['Nivel de servicio (20 s)', 'Tasa de abandono']); assert.match(h, /sr-only[^>]*>[^<]*(umple|meta|Meta)/);
});

test('no se pierde ninguna pestaña: Llamadas, Calidad y las de las partes 2 y 3; las demás siguen en el tablero de siempre', () => {
  X.N.w.onUsarCampana(C); assert.deepEqual(plano(X.N.w.onSeccionesVisibles(true, true, {}).map((x) => x.key)), ['inbound', 'unicas', 'salidas', 'horas', 'tipllam', 'encuesta', 'calidad']); // las partes 2 y 3: mobilize-nuevo-parte-b-24dic y -c-24dic.test.js
  const tipos = LAYOUT.tabs.flatMap((t) => t.panels.map((p) => p.tipo)); for (const t of ['trafico_combo', 'calidad_monitoreos_panel']) assert.ok(tipos.includes(t), t);
  assert.ok(tipos.length > 2, 'el de siempre conserva las suyas');
  // Las siete sub-pestañas de «Flujo de Llamadas» tienen su tarjeta en el nuevo.
  const donde = { resumen: 'i', sl: 'n20', abandono: 'pb', asaata: 'asa', aht: 'aht', oneanddone: 'fcr', eficacia: 'ef' }; assert.deepEqual(PANEL.subtabs.map((s) => s.key).filter((k) => !donde[k]), []);
  const html = leer('index.html'), iN = html.indexOf('js/orlant-nuevo-mobilize.js'); assert.ok(iN > html.indexOf('js/orlant-nuevo-comun.js') && iN < html.indexOf('js/orlant-nuevo.js"') && iN > 0);
});

test('al abrir Eficacia y primer contacto: una barra por mes del año, los elegidos llenos, el mes sin dato dicho y nunca en 0 %', async () => {
  const d = await datos(), U = X.nuevo(plano(d), { meses: ['2026-08'], linea: '', gran: 'dia' });
  for (const [h, llenas] of [[U.ef, 1], [U.fcr, 1]]) { assert.equal((h.match(/class="on-sv-mes"/g) || []).length, llenas); assert.match(h, />Mes elegido</); assert.match(h, /Otros meses del año/); assert.match(h, /todas las líneas/); }
  assert.match(U.ef, /Sin CDR/); assert.match(U.fcr, /Sin encuestas/); // julio
  const J = X.nuevo(plano(d), { meses: ['2026-07'], linea: '', gran: 'dia' }); assert.deepEqual([J.textos.Eficacia, J.textos['Solución en primer contacto']], ['—', '—']); assert.doesNotMatch(J.ef + J.fcr, />0,0 %</); assert.match(X.nuevo(plano(d), { meses: ['2026-08', '2026-10'], linea: '', gran: 'dia' }).ef, />Meses elegidos</);
  const T = X.nuevo(plano(d), { meses: [], linea: '', gran: 'dia' }); assert.doesNotMatch(T.ef + T.fcr, /Otros meses del año/); assert.equal((T.ef.match(/class="on-sv-mes"/g) || []).length, 4);
  // Septiembre: hay encuestas, pero nadie contestó la pregunta 1. La base es 0 y se dice; no es 0 %.
  const S9 = X.nuevo(plano(d), { meses: ['2026-09'], linea: '', gran: 'dia' }); assert.equal(S9.textos['Solución en primer contacto'], '—'); assert.match(S9.fcr, /0 de 0 que contestaron la pregunta 1/);
});

test('Calidad: los mismos monitoreos, plantillas y cifras de la pestaña de siempre', async () => {
  const pls = await get('/calidad/plantillas/todas?inactivas=1'), suyos = await get('/monitoreos?campana=' + C), nuevo = await get(RUTA + '/calidad');
  const ids = (l) => l.map((m) => m.id).sort((a, b) => a - b); assert.equal(suyos.length, 30); assert.deepEqual(ids(nuevo.monitoreos), ids(suyos)); assert.ok(!JSON.stringify(nuevo).includes('3000000000'), 'sin teléfonos');
  for (const meses of [[], ['2026-10'], ['2026-11'], ['2026-10', '2026-11']]) for (const asesores of [null, ['ANA INVENTADA'], ['ANA INVENTADA', 'CARO INVENTADA']]) {
    const que = JSON.stringify([meses, asesores]), { siempre, nuevo: mia, html } = X.calidad({ monitoreos: plano(suyos), nuevos: nuevo, plantillas: pls }, { meses, asesores, plId: null });
    assert.deepEqual(mia, siempre, que); assert.deepEqual(Object.keys(siempre), ['Calidad - Resumen', 'Calidad - Por mes', 'Calidad - Clasificación', 'Calidad - Por asesor', 'Calidad - Ítems afectados', 'Calidad - Llamadas con fallas'], que);
    const mios = suyos.filter((m) => (!meses.length || meses.includes(m.mes)) && (!asesores || asesores.includes(m.asesor))), prom = mios.reduce((s, m) => s + m.puntaje, 0) / mios.length;
    const K = Object.fromEntries([...html.matchAll(/on-kpi-valor">([^<]*)<\/span><span class="on-kpi-label">([^<]*)</g)].map((m) => [m[2], m[1]]));
    assert.deepEqual([K['Monitoreos calificados'], K['Asesores evaluados']], [String(mios.length), String(new Set(mios.map((m) => m.asesor)).size)], que); assert.equal(num(K['Promedio general']), Math.round(prom * 10) / 10, que);
  }
  assert.ok(pls.some((p) => p.campana === C));
});
