// mobilize-nuevo-parte-b-24dic.test.js — MOBILIZE nuevo, parte 2 (docs/plan-mobilize-nuevo.md): Llamadas únicas, Tráfico Outbound y Flujo por hora, solo
// para el administrador. Con los mismos datos INVENTADOS corre el tablero de siempre y el nuevo (helpers/mobilize-comparar.js) y compara cada cifra por
// mes, con meses juntos y salteados y con cada filtro. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparador = require('./helpers/mobilize-comparar');
const { CONFIGS } = require('../dashboard-config-seed');
const { plano, texto } = comparador;

const C = 'MOBILIZE', LAYOUT = CONFIGS.find((c) => c.cliente === C).layout, PANEL = LAYOUT.tabs.find((t) => t.key === 'flujo').panels.find((p) => p.tipo === 'trafico_combo');
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
// Junio: la carga vieja (sin CDR). Julio: CDR sin la marca de únicas ni base de no conectadas. Agosto: todo. Septiembre: todo, sin no conectadas (pendiente).
// Octubre: la base de no conectadas se consultó y vino vacía (0, no pendiente). Noviembre: todo, con abandonadas en 0. Diciembre: a medias.
const MESES = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], AS = ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'], SK = ['SKILL SAC', 'Skill Key Account'];
const dia = (m, d) => m + '-' + String(d).padStart(2, '0');
let admin, X;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body)); return r.body; };
async function cuenta(rol, perms) {
  const user = 'mob24b_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234');
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, unicaDia, createdAt) VALUES (?,?,?,?,'09:00:00','Link_de_pagos',?,?,'1',?,'x')");
  const A = db.prepare("INSERT INTO llamadas_abandonadas (campana, fecha, skill, createdAt) VALUES (?,?,?,'x')"), N = db.prepare("INSERT INTO llamadas_no_conectadas (campana, fecha, agente, createdAt) VALUES (?,?,?,'x')");
  const U = db.prepare("INSERT INTO llamadas_unicas (campana, fecha, tipo, skill, agente, createdAt) VALUES (?,?,?,?,?,'x')"), S = db.prepare("INSERT INTO llamadas_salida (campana, fecha, tipo, agente, createdAt) VALUES (?,?,?,?,'x')");
  const H = db.prepare("INSERT INTO flujo_hora (campana, fecha, hora, skill, ingresadas, contestadas, abandonadas, createdAt) VALUES (?,?,?,?,?,?,?,'x')");
  for (let k = 0; k < 31; k++) { U.run(C, dia('2026-06', 1 + k % 28), k % 5 ? 'CONTESTADA' : 'ABANDONADA', k % 5 ? SK[k % 2] : 'Abandonadas', k % 5 ? AS[k % 3] : ''); S.run(C, dia('2026-06', 1 + k % 28), k % 3 ? 'CONECTADA' : 'NO_CONECTADA', AS[k % 3]); }
  MESES.slice(1).forEach((m, j) => {
    const tope = m === '2026-12' ? 19 : 28;
    for (let k = 0; k < 47 + j * 7; k++) T.run(C, 'LLAMADAS', AS[(k + j) % 3], dia(m, 1 + (k * 3 + j) % tope), SK[k % 4 ? 0 : 1], 'inbound', j ? (k % 5 ? 1 : 0) : null);
    for (let k = 0; k < 29 + j * 3; k++) T.run(C, 'LLAMADAS', AS[k % 3], dia(m, 1 + (k * 5 + j) % tope), k % 4 ? '-' : 'LLAMADAS DE SALIDA', 'outbound', j ? 1 : null);
    T.run(C, 'WHATSAPP', AS[0], dia(m, 2), SK[0], 'inbound', 1); // WhatsApp: no cuenta
    if (j && m !== '2026-11') for (let k = 0; k < 6 + j; k++) A.run(C, dia(m, 1 + (k * 4) % tope), SK[k % 3 ? 0 : 1]);
    if (m === '2026-08' || m === '2026-11' || m === '2026-12') for (let k = 0; k < 17 + j; k++) N.run(C, dia(m, 1 + (k * 2) % tope), AS[(k * k) % 3]);
    if (m !== '2026-10') for (let h = 6; h < 19; h++) for (let d = 1; d <= (m === '2026-11' ? 30 : tope); d += 1 + (h + j) % 3) { const i = (h * d + j) % 13, a = i ? (d + h) % 7 === 0 ? 1 : 0 : 0; H.run(C, dia(m, d), h, SK[d % 2], i, i - a, a); }
  });
  db.prepare("INSERT INTO llamadas_no_conectadas_meses (campana, mes, filas, consultadoEn) VALUES (?, '2026-10', 0, 'x')").run(C);
  // Otra campaña: nunca sale.
  T.run('SURA', 'LLAMADAS', 'OTRA ASESORA', '2026-08-03', SK[0], 'inbound', 1); A.run('SURA', '2026-08-03', SK[0]); N.run('SURA', '2026-08-03', 'OTRA ASESORA'); H.run('SURA', '2026-08-03', 9, SK[0], 7777, 7000, 777);
  X = comparador({ pedir: (u) => get(u), panel: PANEL, periodos: MESES });
  // Exportar del tablero de siempre: sus dos funciones, sacadas de dashboard-generic.js.
  const dg = leer('js', 'dashboard-generic.js'), una = (n) => { const i = dg.indexOf('async function ' + n + '('); assert.ok(i > 0, n); return dg.slice(i, dg.indexOf('\n}\n', i) + 3); };
  vm.runInContext(una('_gdExportarLlamadasUnicas') + una('_gdExportarLlamadasSalida'), X.V.w);
});

// Todos, cada mes, dos seguidos, dos salteados, tres con un mes pendiente y todos menos el pendiente.
const ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-08', '2026-09'], ['2026-06', '2026-11'], ['2026-08', '2026-10', '2026-12'], ['2026-06', '2026-07', '2026-09']];
const que = (f) => JSON.stringify(f);

test('Llamadas únicas: las tarjetas, la gráfica por mes y la hoja de Exportar son las de siempre, con cada mes, skill y asesor', async () => {
  let n = 0, una = 0, sinFilas = 0, sinMes = 0; const con = (await get('/calidad/llamadas-unicas/opciones?campana=' + C)).meses; assert.ok(!con.includes('2026-07'));
  for (const meses of ELEGIDOS) for (const skill of ['', ...SK, 'Abandonadas']) for (const agente of ['', AS[0]]) {
    const f = { meses, skill, agente }, V = (await X.viejaUnicasSalida(f)).unicas, U = await X.nuevaUnicas(f);
    // Un mes que no se ha cargado: el de siempre dice 0; el nuevo no lo ofrece y, si se pide, dice que no hay datos.
    if (meses.length && !meses.some((m) => con.includes(m))) { assert.deepEqual(Object.values(V.tarjetas), [0], que(f)); assert.deepEqual(U.tarjetas, {}); assert.match(texto(U.html), /[Nn]o hay datos|[Ss]in datos/); sinMes++; continue; }
    assert.deepEqual(U.tarjetas, V.tarjetas, que(f)); assert.deepEqual(U.meses, V.meses, que(f)); n++;
    const t = Object.keys(V.tarjetas); if (t.length === 1) { una++; assert.deepEqual(t, ['Llamadas únicas de ingreso']); } else assert.deepEqual(Object.keys(U.tarjetas), ['Total únicas', 'Contestadas únicas', 'Abandonadas únicas'], 'el orden de Edwin');
    const hoja = U.hojas['Llamadas de ingreso únicas'], suma = (k) => hoja.reduce((s, x) => s + x[k], 0);
    if (hoja.length) assert.deepEqual(Object.keys(hoja[0]), ['Mes', 'Total únicas', 'Contestadas únicas', 'Abandonadas únicas', 'Fuente']); else sinFilas++; assert.equal(suma('Total únicas'), Object.values(U.tarjetas)[0], que(f)); assert.doesNotMatch(U.html, /NaN|undefined|null/, que(f));
  }
  assert.ok(n >= 80 && una > 10 && una < n && sinFilas > 0 && sinMes === 8, [n, una, sinFilas, sinMes].join()); // sinFilas: el mes está cargado, pero no con ese skill o ese asesor: 0, como siempre
  const U = await X.nuevaUnicas({ meses: [] }); assert.ok(U.html.includes(X.V.w.esc(X.V.w.LLAMADAS_UNICAS_AVISO)), 'la nota de por qué no coincide con el Flujo');
  // Exportar, contra la hoja que descarga el tablero de siempre, que trae todos los meses. Con meses elegidos, las filas de esos meses.
  const [hoja] = plano(await X.V.w._gdExportarLlamadasUnicas({ campana: C })), mia = async (meses) => (await X.nuevaUnicas({ meses })).hojas[hoja.titulo]; assert.equal(hoja.filas.length, 6);
  assert.deepEqual(await mia([]), hoja.filas); for (const meses of ELEGIDOS.slice(1)) assert.deepEqual(await mia(meses), hoja.filas.filter((x) => meses.map(X.N.w.onMesTxt).includes(x.Mes)), que(meses));
});

test('Tráfico Outbound: las cuatro tarjetas, la gráfica y «Pendiente» son los de siempre, con cada mes, tipo y asesor', async () => {
  let n = 0, pend = 0;
  for (const meses of ELEGIDOS) for (const tipo of ['', 'CONECTADA', 'NO_CONECTADA']) for (const agente of ['', AS[1]]) {
    const f = { meses, tipo, agente }, V = (await X.viejaUnicasSalida(f)).salidas, U = await X.nuevaSalidas(f);
    assert.deepEqual(U.tarjetas, V.tarjetas, que(f)); assert.deepEqual(Object.keys(U.tarjetas), ['Total llamadas de salida', 'Llamadas de salida no conectadas', 'Llamadas de salida conectadas', 'Tasa de contacto llamadas de salida'], 'el orden de Edwin');
    assert.equal(U.aviso, V.aviso, 'el aviso de pendiente: ' + que(f)); if (U.aviso) { pend++; assert.equal(U.tarjetas['Total llamadas de salida'], 'Pendiente', que(f)); }
    const suyas = Object.fromEntries(Object.entries(U.meses).map(([m, g]) => [m, { Total: g.Total, 'No conectadas': g['No conectadas'], Conectadas: g.Conectadas }])); assert.deepEqual(suyas, V.meses, que(f));
    for (const [m, g] of Object.entries(U.meses)) { const t = X.V.w.llamadasSalidaTasaContacto({ conectadas: g.Conectadas, total: g.Total === 'Pendiente' ? null : g.Total }); assert.equal(g['Tasa de contacto'], /\d/.test(t) ? comparador.num(t) : t, que(f) + m); }
    assert.doesNotMatch(U.html, /NaN|undefined|null/, que(f)); n++;
  }
  assert.ok(n >= 60 && pend > 5, n + ' ' + pend);
  // Exportar: la hoja de siempre, con «Pendiente».
  const [hoja] = plano(await X.V.w._gdExportarLlamadasSalida(C)), mia = async (meses) => (await X.nuevaSalidas({ meses })).hojas[hoja.titulo]; assert.equal(hoja.filas.length, 7);
  assert.deepEqual(await mia([]), hoja.filas); for (const meses of ELEGIDOS.slice(1)) assert.deepEqual(await mia(meses), hoja.filas.filter((x) => meses.map(X.N.w.onMesTxt).includes(x.Mes)), que(meses));
  assert.ok(hoja.filas.some((x) => x['No conectadas'] === 'Pendiente') && hoja.filas.some((x) => x['No conectadas'] === 0), 'pendiente y cero no son lo mismo');
});

test('Tráfico Outbound: el detalle por asesor y por día es el de siempre; con meses elegidos, solo el de esos meses', async () => {
  const mesFin = (m) => dia(m, new Date(Date.UTC(m.slice(0, 4), m.slice(5), 0)).getUTCDate());
  for (const tipo of ['', 'CONECTADA', 'NO_CONECTADA']) for (const agente of ['', AS[2]]) {
    const V = (await X.viejaUnicasSalida({ meses: [], tipo, agente })).salidas, U = await X.nuevaSalidas({ meses: [], tipo, agente }); // «Todos»: las mismas dos tablas
    assert.deepEqual(U.asesores, V.asesores, tipo + agente); assert.deepEqual(U.dias, V.dias, tipo + agente);
    // El de siempre no filtra este detalle por «Meses» (docs/plan-mobilize-nuevo.md): se compara con su Desde y su Hasta puestos en ese mes.
    for (const m of MESES) { const v = (await X.viejaUnicasSalida({ meses: [m], tipo, agente, desde: dia(m, 1), hasta: mesFin(m) })).salidas, u = await X.nuevaSalidas({ meses: [m], tipo, agente }); assert.deepEqual([u.asesores, u.dias], [v.asesores, v.dias], m + tipo + agente); }
  }
  // Dos meses salteados: los asesores se suman (con un mes pendiente, el total queda en «—») y los días van uno tras otro.
  const D = async (meses) => (await X.nuevaSalidas({ meses })), dos = await D(['2026-06', '2026-11']), a = await D(['2026-06']), b = await D(['2026-11']), num = comparador.num;
  for (const f of dos.asesores.slice(1)) { const de = (t) => t.asesores.slice(1).find((x) => x[0] === f[0]) || [f[0], '0', '0', '0']; for (const i of [1, 2, 3]) assert.equal(num(f[i]), num(de(a)[i]) + num(de(b)[i]), f[0]); }
  assert.deepEqual(dos.dias, a.dias.concat(b.dias.slice(1)));
  const con = dos.asesores.slice(1).map((f) => num(f[3])); assert.deepEqual(con, con.slice().sort((x, y) => y - x), 'primero el de más conectadas');
  const P = await D(['2026-08', '2026-09']); for (const f of P.asesores.slice(1)) assert.deepEqual([f[1], f[2]], ['—', '—'], f[0]);
  assert.deepEqual(P.asesores[0], ['Asesor', 'Total', 'No conectadas', 'Conectadas']); assert.equal(P.dias[0][0], 'Día');
});

test('Flujo por hora: las tres tablas, sus totales, sus colores y sus hojas son los de siempre, por mes y con varios meses', async () => {
  for (const meses of [[], ['2026-07'], ['2026-08'], ['2026-11'], ['2026-08', '2026-09'], ['2026-07', '2026-12'], ['2026-08', '2026-10', '2026-11']]) {
    const V = await X.viejaHoras({ meses }), U = await X.nuevaHoras({ meses }), m = que(meses);
    assert.equal(U.tablas.length, 3, m); assert.deepEqual(U.tablas, V.tablas, m); assert.deepEqual(U.titulos, V.titulos, m); assert.equal(U.nota, V.nota, m); assert.deepEqual(U.hojas, V.hojas, m);
    assert.deepEqual(U.titulos.map((t) => t[0]), ['Ingresadas', 'Contestadas', 'Abandonadas']); assert.doesNotMatch(U.html, /NaN|undefined|7\.777/, m);
    assert.deepEqual([...U.html.matchAll(/data-om-metrica="(\w+)"/g)].map((x) => x[1]), ['ingresadas', 'contestadas', 'abandonadas'], 'una debajo de la otra');
    for (const c of ['fh-alto', 'fh-medio', 'fh-bajo', 'fh-rojo-alto', 'fh-rojo-medio']) assert.ok(U.html.includes(c), c);
  }
  const uno = await X.nuevaHoras({ meses: ['2026-11'] }), T = uno.tablas[0], n = (t) => comparador.num(t.split(' ')[0]); // los totales suman la fila y la columna
  for (const f of T.slice(2, -1)) assert.equal(f.slice(1, -1).reduce((s, x) => s + n(x), 0), comparador.num(f.at(-1)), f[0]); assert.equal(T.at(-1).length, 32);
  // En el Excel y en el PDF, la hora va primero (en los de siempre sale después del día 31); las demás hojas quedan como estaban.
  const w = X.N.w, hojas = w.OC_HOJAS.horas(uno.s), dias = Array.from({ length: 30 }, (_, i) => String(i + 1)), orden = ['Hora', ...dias, 'Total'], visto = [], antes = [w.ocHojas, w._ocSeccion, w._ocMesesTxt];
  for (const h of hojas) { assert.deepEqual(plano(h.cols), orden); assert.deepEqual(plano(h.cols).sort(), Object.keys(h.filas[0]).sort(), 'ni sobra ni falta una columna'); }
  assert.deepEqual([...w.ocPrintHtml([hojas[0]]).matchAll(/<th>([^<]*)<\/th>/g)].map((x) => x[1]), orden); assert.match(w.ocPrintHtml([hojas[0]]), /<tbody><tr><td>\d+:00 - \d+:00<\/td>/); assert.match(w.ocPrintHtml([{ titulo: 'x', filas: [{ B: 1, A: 2 }] }]), /<th>B<\/th><th>A<\/th>/);
  Object.assign(w, { ocHojas: () => [hojas[0], { titulo: 'x', filas: [{ B: 1, A: 2 }] }], _ocSeccion: () => 's', _ocMesesTxt: () => 'm', asegurarXLSX: () => Promise.resolve(), xlsxAgregarAvisoDemo: () => {}, xlsxFilasSeguras: (f) => f, xlsxNombreHojaUnico: (t) => t, XLSX: { utils: { book_new: () => ({}), json_to_sheet: (f, o) => o, book_append_sheet: (_, o, t) => visto.push([t, o]) }, writeFile: () => {} } });
  await w.ocExportarExcel(); [w.ocHojas, w._ocSeccion, w._ocMesesTxt] = antes; assert.deepEqual(plano(visto.map((x) => x[1])), [{ header: orden }, {}]);
});

test('los filtros de cada sección, el orden del menú y los avisos', async () => {
  X.N.w.onUsarCampana(C); assert.deepEqual(plano(X.N.w.onSeccionesVisibles(true, true, {}).map((x) => [x.key, x.label])), [['inbound', 'Tráfico Inbound'], ['unicas', 'Llamadas únicas'], ['salidas', 'Tráfico Outbound'], ['horas', 'Flujo por hora'], ['tipllam', 'Tipificación'], ['encuesta', 'Encuesta'], ['calidad', 'Calidad']]);
  const cuales = (h) => [...h.matchAll(/<label class="on-campo"><span>([^<]*)<\/span><select[^>]*data-oa-f="(\w+)"/g)].map((m) => [m[1], m[2]]), op = (h, k) => [...new RegExp('data-oa-f="' + k + '">([\\s\\S]*?)</select>').exec(h)[1].matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
  const u = await X.nuevaUnicas({ meses: [] }), s = await X.nuevaSalidas({ meses: [] }), h = await X.nuevaHoras({ meses: [] });
  assert.deepEqual(cuales(u.filtros), [['Skill', 'skill'], ['Asesor', 'agente']]); assert.deepEqual(cuales(s.filtros), [['Tipo', 'tipo'], ['Asesor', 'agente']]); assert.deepEqual(cuales(h.filtros), []);
  assert.deepEqual(op(s.filtros, 'tipo'), ['', 'CONECTADA', 'NO_CONECTADA']); assert.deepEqual(op(u.filtros, 'skill'), ['', ...(await get('/calidad/llamadas-unicas/opciones?campana=' + C)).skills]); assert.ok(op(s.filtros, 'agente').length === 4);
  for (const x of [u, s, h]) { assert.match(x.filtros, /Limpiar/); assert.match(x.filtros, /Mes/); }
  // Un mes sin datos: lo dice y ofrece los que sí tienen.
  const H10 = X.N.w.OA_TIPOS.horas, S = Object.assign({ tipo: 'horas' }, H10.estado()); S.filas = await H10.pedir(C); S.f.meses = ['2026-10']; assert.deepEqual(plano(H10.rutas(S)), []); assert.match(H10.dibujar(S, []), /Sin datos de Flujo por hora para Octubre 2026\./); assert.doesNotMatch(H10.dibujar(S, []), /<table/); S.c.q.datos = []; assert.deepEqual(plano(X.N.w.OC_HOJAS.horas(S)), [{ titulo: 'Flujo por hora', filas: [], mensaje: 'Sin flujo por hora para estos meses.' }]);
  for (const t of ['unicas', 'salidas', 'horas']) { assert.equal(X.N.w.OA_TIPOS[t].hay({ meses: [] }), false); assert.ok(X.N.w.ON_PROPIAS[t].vacia, 'sin ninguna base cargada, lo dice: ' + t); }
  // El mes en curso va marcado como parcial, igual que en las demás secciones.
  X.N.w.gdHoyLocal = () => '2026-12-24'; for (const f of [X.nuevaUnicas, X.nuevaSalidas, X.nuevaHoras]) { assert.match(texto((await f({ meses: ['2026-12'] })).html), /parcial/i); assert.doesNotMatch(texto((await f({ meses: ['2026-11'] })).html), /parcial/i); }
});

test('al cambiar de filtro manda lo último elegido: lo ya pedido no se repite, una falla no se queda guardada y se puede volver a intentar', async () => {
  const w = X.N.w, antes = w.apiRequest, T = w.OA_TIPOS.unicas, S = Object.assign({ tipo: 'unicas' }, T.estado()), espera = [], ya = () => new Promise((r) => setImmediate(r));
  const caja = { innerHTML: '', setAttribute(k, v) { this[k] = v; }, querySelectorAll: () => [] }, el = { isConnected: true, querySelector: () => caja };
  const elige = (agente) => { S.f.agente = agente; T.despues(S, el); }, mes = (n) => [{ periodo: '2026-08', total: n, contestadas: n, abandonadas: 0 }], responde = async (de, r, mal) => { const i = espera.findIndex((x) => x.de === de), p = espera.splice(i, 1)[0]; if (mal) p.no(new Error(mal)); else p.si(r); await ya(); await ya(); };
  w.apiRequest = (m, ruta) => new Promise((si, no) => espera.push({ de: new URLSearchParams(ruta.split('?')[1]).get('agente') || '', si, no }));
  try {
    S.filas = { meses: ['2026-08'], agentes: ['A', 'B'] }; elige(''); assert.match(caja.innerHTML, /Cargando/); assert.equal(caja['aria-busy'], 'true'); assert.equal(T.listo(S), false, 'Exportar espera');
    await responde('', mes(500)); assert.match(caja.innerHTML, />500</); assert.equal(caja['aria-busy'], 'false'); assert.equal(T.listo(S), true);
    elige('A'); elige('B'); assert.match(caja.innerHTML, />500</, 'mientras llega, se queda lo anterior'); assert.equal(caja['aria-busy'], 'true'); assert.equal(T.listo(S), false);
    await responde('B', mes(22)); await responde('A', mes(11)); assert.match(caja.innerHTML, />22</, 'lo de A llegó tarde y no se pinta'); assert.doesNotMatch(caja.innerHTML, />11</);
    T.despues(S, el); assert.match(caja.innerHTML, />22</, 'ni al volver a pintar'); assert.equal(w.OC_HOJAS.unicas(S)[0].filas[0]['Total únicas'], 22, 'ni sale en Exportar');
    elige('A'); assert.equal(espera.length, 0, 'lo ya pedido no se repite'); await ya(); await ya(); assert.match(caja.innerHTML, />11</);
    elige('C'); elige('B'); await ya(); await responde('C', null, 'se cayó'); assert.match(caja.innerHTML, />22</, 'una falla de lo que ya no está elegido no se ve'); assert.equal(S.c.q.error, null);
    elige('C'); assert.equal(espera.length, 1, 'y al volver a él se pide otra vez'); await responde('C', null, 'se cayó'); assert.match(caja.innerHTML, /No se pudo cargar Llamadas únicas: se cayó[\s\S]*data-om-otra/); assert.equal(T.listo(S), false);
    assert.equal(T.clic(S, { omOtra: '' }, el), '.on-tot-cuerpo', 'el botón desaparece: el foco pasa a la sección'); elige('C'); assert.match(caja.innerHTML, /Cargando/); await responde('C', mes(33)); assert.match(caja.innerHTML, />33</); assert.equal(T.listo(S), true);
    w.oaRenovar(S); S.filas = { meses: ['2026-08'], agentes: ['A', 'B', 'C'] }; elige('C'); assert.equal(espera.length, 1, 'con datos recién cargados se pide todo'); await responde('C', mes(44)); assert.match(caja.innerHTML, />44</);
  } finally { w.apiRequest = antes; }
});

test('solo el administrador: 403 a los demás en las rutas del tablero nuevo; las rutas de datos son las de siempre, con sus mismos permisos', async () => {
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + C]: true, ['campana_' + C]: true };
  const roles = require('../validation').ROLES.filter((r) => r !== 'ADMIN'); assert.ok(roles.length >= 10 && roles.includes('SISTEMAS'), 'todos los roles');
  for (const rol of roles) {
    const tk = await cuenta(rol, marcada); for (const r of ['/datos', '/calidad']) assert.equal((await pedir('/mobilize/nuevo' + r, tk)).status, 403, rol + r);
    const l = await pedir('/dashboard/clientes', tk); if (l.status === 200) assert.deepEqual(l.body.piloto, [], rol);
    const sin = await cuenta(rol, {}); for (const r of ['/calidad/llamadas-unicas/por-mes', '/calidad/llamadas-salida/por-mes', '/calidad/llamadas-salida/detalle', '/calidad/flujo-hora/mes']) if (rol === 'ASESOR' || rol === 'CLIENTES_DASH') assert.equal((await pedir(r + '?campana=' + C, sin)).status, 403, rol + r);
  }
  for (const r of ['/datos', '/calidad']) { assert.equal((await request(app).get('/api/mobilize/nuevo' + r)).status, 401); assert.equal((await pedir('/mobilize/nuevo' + r)).status, 200); }
  // Ninguna ruta nueva: las tres secciones piden las mismas de su tablero de siempre.
  const vistas = []; for (const f of [X.nuevaUnicas, X.nuevaSalidas, X.nuevaHoras]) vistas.push(...(await f({ meses: ['2026-08'], agente: AS[0] })).rutas);
  assert.deepEqual([...new Set(vistas.map((r) => r.split('?')[0]))], ['/calidad/llamadas-unicas/por-mes', '/calidad/llamadas-salida/por-mes', '/calidad/llamadas-salida/detalle', '/calidad/flujo-hora/mes']);
  for (const r of vistas) assert.ok(new URLSearchParams(r.split('?')[1]).get('campana') === C, r);
});

test('las demás campañas no reciben estas secciones y el tablero de siempre conserva las suyas', () => {
  const F = X.N.w.ON_CAMPANAS, mias = ['unicas', 'salidas', 'horas'];
  for (const c of Object.keys(F)) { X.N.w.onUsarCampana(c); const v = plano(X.N.w.onSeccionesVisibles(true, true, {}).map((x) => x.key)).filter((k) => mias.includes(k)); assert.deepEqual(v, c === C ? mias : [], c); }
  X.N.w.onUsarCampana(C); const tipos = LAYOUT.tabs.flatMap((t) => t.panels.map((p) => p.tipo)); for (const t of ['llamadas_unicas_panel', 'flujo_hora_panel']) assert.ok(tipos.includes(t), t);
  const html = leer('index.html'), i = (f) => html.indexOf('js/' + f + '"'); assert.ok(i('orlant-nuevo-mobilize-mas.js') > i('orlant-nuevo-mobilize.js') && i('orlant-nuevo-mobilize-mas.js') < i('orlant-nuevo.js') && i('flujo-hora.js') > 0 && i('llamadas-unicas.js') > 0);
});
