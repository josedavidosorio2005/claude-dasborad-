// mobilize-nuevo-parte-c-24dic.test.js — MOBILIZE nuevo, parte 3 (docs/plan-mobilize-nuevo.md): Tipificación (solo llamadas) y Encuesta, solo para el
// administrador. Con los mismos datos INVENTADOS corre el tablero de siempre y el nuevo (helpers/mobilize-comparar-c.js) y compara cada cifra por mes, con
// meses juntos y salteados y con cada filtro. Si algo no cuadra, se dice: no se ajusta.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparadorC = require('./helpers/mobilize-comparar-c');
const { CONFIGS } = require('../dashboard-config-seed');
const { plano, num, texto } = comparadorC;

const C = 'MOBILIZE', LAYOUT = CONFIGS.find((c) => c.cliente === C).layout;
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8').replace(/\r\n/g, '\n');
// Julio: solo salida. Octubre: tipificación sin encuestas. Diciembre: a medias.
const MESES = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], AS = ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'], SK = ['SKILL SAC', 'Skill Key Account'], TEL = '3009998877';
const dia = (m, d) => m + '-' + String(d).padStart(2, '0');
let admin, X;
const pedir = (u, token = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + token });
const get = async (u, token) => { const r = await pedir(u, token); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body)); return r.body; };
async function cuenta(rol, perms) {
  const user = 'mob24c_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234');
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, unicaDia, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,'1',1,'x')");
  const E = db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, connId, hora, telefono, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'10:15',?,'','-','x')");
  MESES.forEach((m, j) => {
    const tope = m === '2026-12' ? 19 : 28;
    if (j) for (let k = 0; k < 83 + j * 11; k++) T.run(C, 'LLAMADAS', AS[(k + j) % 3], dia(m, 1 + (k * 3 + j) % tope), 'Motivo_inventado_' + ((k * k + j) % (j === 1 ? 7 : 23)), SK[k % 4 ? 0 : 1], 'inbound'); // agosto cabe en la torta; los demás traen «Otras»
    for (let k = 0; k < 37 + j * 5; k++) T.run(C, 'LLAMADAS', AS[k % 3], dia(m, 1 + (k * 5 + j) % tope), k % 3 ? 'Gestión_exitosa' : 'Cliente_no_contesta', k % 4 ? '-' : 'LLAMADAS DE SALIDA', 'outbound_ma');
    for (let k = 0; k < j; k++) T.run(C, 'LLAMADAS', AS[0], dia(m, 3 + k), 'Interna', '-', 'otro');
    T.run(C, 'WHATSAPP', AS[0], dia(m, 2), 'Chat_que_no_cuenta', SK[0], 'inbound'); // WhatsApp: no cuenta
    if (j && m !== '2026-10') for (let k = 0; k < 41 + j * 6; k++) {
      const nada = k % 5 === 0;
      E.run(C, dia(m, m === '2026-08' ? 19 + k % 12 : 1 + (k * 3) % tope), AS[(k + j) % 3], SK[k % 6 ? 0 : 1], nada ? null : (k * 7 + j) % 11, nada || k % 7 === 0 ? null : 1 + (k + j) % 5, nada || k % 4 === 0 ? null : 1 + k % 2, nada || k % 3 === 0 ? null : 1 + (k * 2) % 5, k % 4 === 1 ? 'Comentario inventado <b>' + m + '</b> n.º ' + k + ' & «más»' : '', k % 9 ? "'" + '1700' + j + k : '', TEL);
    }
  });
  E.run(C, '2026-11-04', 'PRUEBAS', SK[0], 10, 5, 1, 5, 'No debe salir', 'x1', TEL); // la cuenta «Pruebas»: no cuenta
  // Otra campaña: nunca sale.
  for (let k = 0; k < 9; k++) T.run('SURA', 'LLAMADAS', 'OTRA ASESORA', '2026-08-03', 'De otra campaña', SK[0], 'inbound'); E.run('SURA', '2026-08-20', 'OTRA ASESORA', SK[0], 0, 1, 2, 1, 'De otra campaña', 'x2', TEL);
  X = comparadorC({ pedir: (u) => get(u), periodos: MESES, panel: LAYOUT.tabs.find((t) => t.key === 'tipificacion').panels[0] });
});

// Todos, cada mes, dos seguidos, dos salteados, tres salteados y casi todos.
const ELEGIDOS = [[], ...MESES.map((m) => [m]), ['2026-08', '2026-09'], ['2026-08', '2026-11'], ['2026-07', '2026-09', '2026-12'], MESES.slice(1)];
const que = (f) => JSON.stringify(f);

test('Tipificación: la torta, la «Distribución», las tres tarjetas y la hoja de Exportar son las de siempre, con cada mes y filtro', async () => {
  let n = 0, conOtras = 0, vacias = 0; const por = (await get('/calidad/tipificacion/opciones?campana=' + C + '&canal=LLAMADAS')).skillsPorTipo;
  for (const meses of ELEGIDOS) for (const agente of ['', AS[1]]) for (const skill of ['', SK[1], 'LLAMADAS DE SALIDA']) for (const tipo of ['', 'inbound', 'outbound_ma', 'otro']) {
    // Desde el 29/12/2026, un skill que no es del tipo elegido vuelve a «Todos» en el nuevo.
    const f = { meses, agente, skill, tipo }, V = await X.viejaTipificacion({ ...f, skill: !tipo || por[tipo].includes(skill) ? skill : '' }), U = await X.nuevaTipificacion(f);
    assert.deepEqual(U.tarjetas, V.tarjetas, que(f)); assert.deepEqual(U.lista, V.lista, que(f)); assert.equal(U.total, V.total, que(f)); assert.deepEqual(U.hojas, V.hojas, que(f)); n++;
    if (/on-mot-otros"/.test(U.html)) conOtras++; if (!U.total) vacias++; else assert.equal(U.lista.reduce((s, x) => s + num(x[1]), 0), U.total, que(f));
    assert.doesNotMatch(U.html, /NaN|undefined|null|De otra campaña|Chat_que_no|Chat que no/, que(f));
  }
  assert.ok(n === 264 && conOtras > 20 && vacias > 10, [n, conOtras, vacias].join());
});

test('Encuesta: las cuatro preguntas, el NPS, los comentarios y las hojas de Exportar son los de siempre, con cada mes, skill y asesor', async () => {
  let n = 0, vacias = 0, sinMes = 0, conNps = 0;
  for (const meses of ELEGIDOS) for (const skill of ['', ...SK]) for (const agente of ['', AS[0]]) for (const vista of ['', 'nps']) {
    const f = { meses, skill, agente, vista }, V = await X.viejaEncuesta(f), U = await X.nuevaEncuesta(f);
    if (V.vacio) { assert.ok(U.vacio, que(f)); sinMes++; continue; }
    assert.deepEqual(U.comentarios, V.comentarios, que(f)); assert.deepEqual(U.hojas, V.hojas, que(f)); n++;
    if (!num(V.total)) { assert.equal(U.total, V.total); vacias++; continue; } // sin encuestas: el de siempre dibuja cuatro gráficas en 0; el nuevo solo lo dice
    assert.equal(num(U.total), num(V.total), que(f)); assert.deepEqual(U.preguntas, V.preguntas, que(f)); assert.equal(U.monitoreo, V.monitoreo); assert.equal(U.monitoreo, 4);
    for (const q of Object.values(U.preguntas)) if (!q.pct) assert.equal(Object.values(q.valores).reduce((s, x) => s + x, 0), num(q.pie.split('·')[0]), que(f));
    // Cada barra mide lo suyo: el alto va con su cifra, y la respuesta sin nadie no tiene barra. El encabezado cuenta los mismos comentarios de la tabla.
    for (const [q, h] of Object.entries(U.dibujos)) { const v = Object.values(U.preguntas[q].valores).filter((x) => x > 0), a = [...h.matchAll(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="([\d.]+)" rx/g)].map((m) => Number(m[1])); assert.equal(a.length, v.length, que(f) + q); a.forEach((x, i) => assert.ok(Math.abs(x / a[0] - v[i] / v[0]) < 0.02, que(f) + q + ' ' + x)); }
    assert.equal(num(/<h3>Comentarios<\/h3> <small>([^<]*)</.exec(U.html)[1]), U.comentarios.length ? U.comentarios.length - 1 : 0, que(f));
    if (vista) { assert.match(U.preguntas.q1.nps, /^NPS \(promotores − detractores\) -?[\d,]+NPS = /); conNps++; } else assert.equal(U.preguntas.q1.nps, '');
    assert.doesNotMatch(U.html, /NaN|undefined|null|De otra campaña|No debe salir/, que(f)); assert.ok(!U.html.includes(TEL) && !JSON.stringify(U.hojas).includes(TEL), 'nunca el teléfono');
  }
  assert.ok(n > 80 && sinMes === 24 && conNps > 30, [n, vacias, sinMes, conNps].join());
});

test('lo que se ve distinto en la Encuesta (se dice, no se ajusta): meses salteados al «Aplicar filtros», y un filtro sin ninguna encuesta', async () => {
  const salteados = ['2026-08', '2026-11'], cuantas = async (l) => num((await X.nuevaEncuesta({ meses: l })).total), V = X.V, abierto = await X.viejaEncuesta({ meses: salteados });
  assert.equal(num(abierto.total), (await cuantas(['2026-08'])) + (await cuantas(['2026-11'])), 'al abrir, los dos suman solo los elegidos'); assert.equal(await cuantas(salteados), num(abierto.total));
  V.el('gd-p0').dataset.campana = C; for (const k of ['desde', 'hasta']) V.el('enc-f-' + k + '-0').value = abierto.estado[k]; V.w._encuestaAplicarFiltros(0); await X.listo(); // el botón del panel de siempre, sin cambiar nada
  assert.equal(num(V.el('enc-total-0').textContent), num(abierto.total) + (await cuantas(['2026-09'])), 'el de siempre suma ahora también septiembre');
  const nadie = await X.nuevaEncuesta({ meses: ['2026-08'], skill: SK[1], agente: AS[0] }); assert.equal(nadie.total, 'No hay encuestas con estos filtros.'); assert.doesNotMatch(nadie.html, /<svg|<table/); assert.match(nadie.html, /data-om-preguntas/); assert.deepEqual(Object.values(nadie.hojas), [[]]);
});

const CAJA = { innerHTML: '', setAttribute() {}, querySelectorAll: () => [] }, EL = { isConnected: true, querySelector: (q) => (/data-om-caja/.test(q) ? CAJA : { boton: q }) };
const params = (u) => Object.fromEntries(new URLSearchParams(u.split('?')[1]));

test('los filtros de cada sección, el orden del menú y los avisos', async () => {
  X.N.w.onUsarCampana(C); assert.deepEqual(plano(X.N.w.onSeccionesVisibles(true, true, {}).map((x) => x.label)), ['Tráfico Inbound', 'Llamadas únicas', 'Tráfico Outbound', 'Flujo por hora', 'Tipificación', 'Encuesta', 'Calidad']);
  const cuales = (h) => [...h.matchAll(/<label class="on-campo"><span>([^<]*)<\/span><select[^>]*data-oa-f="(\w+)"/g)].map((m) => [m[1], m[2]]), op = (h, k) => [...new RegExp('data-oa-f="' + k + '">([\\s\\S]*?)</select>').exec(h)[1].matchAll(/value="([^"]*)"/g)].map((m) => m[1]);
  const t = await X.nuevaTipificacion({ meses: [] }), e = await X.nuevaEncuesta({ meses: [] });
  assert.deepEqual(cuales(t.filtros), [['Entrada o salida', 'tipo'], ['Agente', 'agente'], ['Skill', 'skill']]); assert.deepEqual(cuales(e.filtros), [['Skill', 'skill'], ['Asesor', 'agente']]);
  const oT = await get('/calidad/tipificacion/opciones?campana=' + C + '&canal=LLAMADAS'), oE = await get('/calidad/encuestas/opciones?campana=' + C);
  assert.deepEqual(op(t.filtros, 'tipo'), ['', 'inbound', 'outbound_ma', 'otro']); assert.deepEqual(op(t.filtros, 'agente'), ['', ...oT.agentes.filter(Boolean)]); assert.deepEqual(op(t.filtros, 'skill'), ['', ...oT.skills.filter(Boolean)]);
  assert.deepEqual(op(e.filtros, 'skill'), ['', ...oE.skills]); assert.deepEqual(op(e.filtros, 'agente'), ['', ...AS]);
  for (const x of [t, e]) { assert.match(x.filtros, /Limpiar/); assert.match(x.filtros, /Mes/); }
  // Un mes sin datos: lo dice, ofrece los que sí tienen y no pide nada. Exportar también lo dice.
  for (const [tipo, mes, aviso, hoja] of [['encuesta', '2026-07', /Sin datos de Encuesta para Julio 2026\./, 'Encuesta'], ['tipllam', '2025-01', /Sin datos de Tipificación para Enero 2025\./, 'Tipificación de Llamadas']]) {
    const T = X.N.w.OA_TIPOS[tipo], S = Object.assign({ tipo }, T.estado()); S.filas = await T.pedir(C); S.f.meses = [mes]; assert.deepEqual(plano(T.rutas(S)), [], tipo);
    const h = T.dibujar(S, []); assert.match(h, aviso); assert.doesNotMatch(h, /<svg|<table/); S.c.q.datos = []; const l = plano(X.N.w.OC_HOJAS[tipo](S)); assert.equal(l.length, 1); assert.equal(l[0].titulo, hoja); assert.deepEqual(l[0].filas, []); assert.ok(l[0].mensaje);
    assert.equal(T.hay({ meses: [] }), false); assert.ok(X.N.w.ON_PROPIAS[tipo].vacia, 'sin ninguna base cargada, lo dice');
  }
  // La nota de «conectada» va siempre con las tres tarjetas, que no cambian con «Entrada o salida»; el total dice de qué es.
  const ent = await X.nuevaTipificacion({ meses: [], tipo: 'inbound' }), sal = await X.nuevaTipificacion({ meses: [], tipo: 'outbound_ma' }); assert.deepEqual(ent.tarjetas, t.tarjetas); assert.deepEqual(sal.tarjetas, t.tarjetas); assert.equal(sal.total, sal.tarjetas[0][1], 'las de salida son las mismas de la tarjeta');
  for (const x of [t, ent, sal]) assert.match(x.html, /En Tráfico Outbound se cuenta con otra regla/); assert.match(ent.html, /Llamadas de entrada/); assert.match(t.html, /Total llamadas/); assert.equal(ent.total + sal.total + (await X.nuevaTipificacion({ meses: [], tipo: 'otro' })).total, t.total);
  // El mes en curso va marcado como parcial, igual que en las demás secciones.
  X.N.w.gdHoyLocal = () => '2026-12-24'; for (const f of [X.nuevaTipificacion, X.nuevaEncuesta]) { assert.match(texto((await f({ meses: ['2026-12'] })).html), /parcial/i); assert.doesNotMatch(texto((await f({ meses: ['2026-11'] })).html), /parcial/i); }
});

test('«Cantidad / NPS», «Preguntas de la encuesta» y «Monitoreo»: las ventanas de siempre, con los filtros que se ven', async () => {
  const w = X.N.w, T = w.OA_TIPOS.encuesta, f = { meses: ['2026-08', '2026-11'], skill: SK[0], agente: AS[1] }, r = await X.nuevaEncuesta(f), s = r.s;
  assert.doesNotMatch(r.html, /NPS \(promotores/, 'abre en «Cantidad», como siempre'); assert.equal(T.clic(s, { omVista: 'nps' }, EL), '[data-om-vista="nps"]', 'se vuelve a pintar y el foco sigue en el botón'); assert.equal(s.vista, 'nps'); assert.match(T.dibujar(s, s.c.q.datos), /NPS \(promotores/); assert.equal(T.clic(s, { omVista: 'cantidad' }, EL), '[data-om-vista="cantidad"]');
  // Las preguntas completas, en su ventana.
  const puestas = [], v = w.document.getElementById('modal-encuesta-preguntas'); v.classList = { add: (c) => puestas.push(c), remove() {}, toggle() {}, contains: () => false };
  assert.equal(T.clic(s, { omPreguntas: '' }, EL), true); assert.deepEqual(puestas, ['show']); assert.equal((w.document.getElementById('enc-preguntas-lista').innerHTML.match(/<strong>/g) || []).length, 5, 'las cuatro y los comentarios');
  // «Monitoreo» pide lo mismo que se está viendo, y en meses salteados no suma los del medio.
  const antes = w.apiRequest, pide = []; w.apiRequest = (m, u) => { pide.push(u); return antes(m, u); };
  try { assert.equal(T.clic(s, { omMon: 'q3' }, EL), true); await X.listo(); } finally { w.apiRequest = antes; }
  const mon = pide.filter((u) => u.startsWith('/calidad/encuestas/monitoreo?')); assert.equal(mon.length, 1, pide.join()); const { pregunta, estado, ...resto } = params(mon[0]); assert.deepEqual([pregunta, estado], ['q3', 'todas']); assert.deepEqual(resto, params(r.rutas[0])); assert.deepEqual(resto, params(r.rutas[1]));
  assert.deepEqual(resto, { campana: C, desde: '2026-08-01', hasta: '2026-11-30', meses: '2026-08,2026-11', skill: SK[0], agente: AS[1] });
  // Desde el panel de siempre, los suyos: igual que antes.
  await X.viejaEncuesta({ meses: ['2026-09'], skill: SK[1] }); const pv = params('?' + X.V.w._encMonQuery(C, 'q1')); assert.deepEqual(pv, { campana: C, pregunta: 'q1', estado: 'todas', desde: '2026-09-01', hasta: '2026-09-30', skill: SK[1] });
  // En el PDF, lo que escribió una persona va como texto, nunca como código de la página.
  const pdf = w.ocPrintHtml([{ titulo: 'Encuesta — Comentarios', filas: (await X.nuevaEncuesta({ meses: ['2026-08'] })).hojas['Encuesta — Comentarios'] }]); assert.match(pdf, /Comentario inventado &lt;b&gt;2026-08&lt;\/b&gt;/); assert.doesNotMatch(pdf, /<b>2026-08/);
  // Reintentar tras una falla sigue siendo el de las demás secciones.
  assert.equal(T.clic(s, { omOtra: '' }, EL), '.on-tot-cuerpo'); assert.ok(!T.clic(s, {}, EL));
});

test('solo el administrador: 403 a los demás en el tablero nuevo; los datos salen de las rutas de siempre, con sus mismos permisos', async () => {
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + C]: true, ['campana_' + C]: true }, DATOS = ['/calidad/tipificacion/totales', '/calidad/tipificacion/opciones', '/calidad/encuestas/resumen', '/calidad/encuestas/comentarios', '/calidad/encuestas/opciones'];
  for (const rol of ['SUPERVISOR', 'GERENCIA', 'CALIDAD', 'CLIENTES_DASH', 'AUX_ADMIN', 'ASESOR']) {
    const tk = await cuenta(rol, marcada); for (const r of ['/datos', '/calidad']) assert.equal((await pedir('/mobilize/nuevo' + r, tk)).status, 403, rol + r);
    const l = await pedir('/dashboard/clientes', tk); if (l.status === 200) assert.deepEqual(l.body.piloto, [], rol);
    if (rol === 'ASESOR' || rol === 'CLIENTES_DASH') { const sin = await cuenta(rol, {}); for (const r of DATOS) assert.equal((await pedir(r + '?campana=' + C + '&canal=LLAMADAS', sin)).status, 403, rol + r); }
  }
  for (const r of ['/datos', '/calidad']) { assert.equal((await request(app).get('/api/mobilize/nuevo' + r)).status, 401); assert.equal((await pedir('/mobilize/nuevo' + r)).status, 200); }
  // Ninguna ruta nueva, y siempre la de MOBILIZE.
  const vistas = []; for (const f of [X.nuevaTipificacion, X.nuevaEncuesta]) vistas.push(...(await f({ meses: ['2026-08'], agente: AS[0] })).rutas);
  assert.deepEqual(vistas.map((r) => r.split('?')[0]), ['/calidad/tipificacion/totales', '/calidad/encuestas/resumen', '/calidad/encuestas/comentarios']); for (const r of vistas) assert.equal(params(r).campana, C, r);
  // Con lo que el servidor le manda a la cuenta del cliente, el nuevo enseña y exporta lo mismo que el de siempre, sin «Monitoreo» (la ruta también se lo niega).
  const cli = await cuenta('CLIENTES_DASH', marcada); assert.equal((await pedir('/calidad/encuestas/monitoreo/conteo?campana=' + C, cli)).status, 403);
  const sinNombres = (r) => { if (Array.isArray(r)) r.forEach((x) => delete x.agente); else delete r.agentes; return r; };
  for (const ve of [true, false]) { // ve: si esa campaña le deja ver los asesores al cliente; si no, el servidor no se los manda
    const Y = comparadorC({ pedir: async (u) => { const r = await get(u, cli); return ve ? r : sinNombres(r); }, periodos: MESES });
    for (const p of [Y.V, Y.N]) { p.w.currentUser = { rol: 'CLIENTES_DASH' }; p.w.LISTAS_REGISTRO = { asesorVisibleCliente: ve ? [C] : [] }; }
    const V = await Y.viejaEncuesta({ meses: ['2026-09'] }), U = await Y.nuevaEncuesta({ meses: ['2026-09'] }), todo = (U.html + U.filtros + JSON.stringify(U.hojas)).toUpperCase(); assert.deepEqual(U.comentarios, V.comentarios); assert.deepEqual(U.hojas, V.hojas); assert.deepEqual([U.monitoreo, V.monitoreo], [0, 0]);
    assert.ok(U.comentarios.length > 5); assert.deepEqual(U.comentarios[0], ['Fecha', 'Skill', ...(ve ? ['Asesor'] : []), 'Comentario', 'ID de llamada']); assert.equal(/Asesor/.test(U.filtros), ve); assert.equal(AS.some((a) => todo.includes(a)), ve); assert.ok(!todo.includes(TEL));
  }
});

test('las demás campañas no reciben estas secciones; el tablero de siempre conserva las suyas y sus tarjetas no cambian', async () => {
  const F = X.N.w.ON_CAMPANAS, mias = ['tipllam', 'encuesta'];
  for (const c of Object.keys(F)) { X.N.w.onUsarCampana(c); const v = plano(X.N.w.onSeccionesVisibles(true, true, {}).map((x) => x.key)).filter((k) => mias.includes(k)); assert.deepEqual(v, c === C ? mias : [], c); }
  X.N.w.onUsarCampana(C); const tipos = LAYOUT.tabs.flatMap((t) => t.panels.map((p) => p.tipo)); for (const t of ['tipificacion_panel', 'encuesta_panel']) assert.ok(tipos.includes(t), t);
  const html = leer('index.html'), i = (f) => html.indexOf('js/' + f + '"'); assert.ok(i('orlant-nuevo-mobilize-encuesta.js') > i('orlant-nuevo-mobilize-mas.js') && i('orlant-nuevo-mobilize-encuesta.js') < i('orlant-nuevo.js')); for (const f of ['tipificacion.js', 'encuesta.js', 'encuesta-monitoreo.js']) assert.ok(i(f) > 0, f);
  assert.equal(X.V.w._tipificacionTarjetasSalidaHtml({ total: 1500, conectadas: 1000, noConectadas: 500 }), '<div class="aurora-kpi"><div class="kv">1.500</div><div class="kl">Llamadas de salida</div></div><div class="aurora-kpi"><div class="kv">1.000</div><div class="kl">Conectadas (66,67 %)</div></div><div class="aurora-kpi"><div class="kv">500</div><div class="kl">No conectadas</div></div>');
  assert.match(X.V.w._tipificacionTarjetasSalidaHtml({ total: 0, conectadas: 0, noConectadas: 0 }), /<div class="kl">Conectadas<\/div>/);
  // «Ver datos» y «Cargar datos» saben qué es cada una.
  assert.match(leer('js', 'orlant-nuevo-comun.js'), /tipllam: 'tipificacion', encuesta: 'encuesta'/); assert.match(leer('js', 'orlant-nuevo-comun.js'), /\/\^Pregunta \\d\/\.test\(t\) \? 'Respuesta'/);
});
