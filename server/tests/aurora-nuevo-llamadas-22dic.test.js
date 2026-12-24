// aurora-nuevo-llamadas-22dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, parte 1: las llamadas (OK del usuario, 22/12/2026,
// docs/plan-aurora-nuevo.md). Es un piloto: solo lo abre el administrador, con el botón «Nuevo», y su tablero de siempre no cambia.
// La prueba central compara, con los mismos datos INVENTADOS, las cifras del tablero de siempre (trafico.js y trafico-logic.js) con las
// del nuevo: por día, por mes y con varios meses juntos. Si algo no cuadra, se dice: no se ajusta para que pase.
'use strict';
const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const TC = require('../tablero-campanas');
const ONS = require('../orlant-nuevo');
const T = require('../../public/js/trafico-logic.js');
const S = require('../../public/js/semaforo-logic.js');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
const ON = require('../../public/js/orlant-nuevo.js');

const AUR = 'CLINICA AURORA', LE = '4009-LINEA DE ENTRADA INVENTADA';
const leer = (...f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...f), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
const get = (url, tk) => (tk ? request(app).get('/api' + url).set(H(tk)) : request(app).get('/api' + url));
// Las metas de la pantalla «Umbrales» (las que trae la plataforma): 80/65 en nivel de servicio y 5/10 en abandono.
const UMBRALES = [{ metrica: 'service_level', campana: '', verde: 80, amarillo: 65, direccion: 'mayor_es_mejor' }, { metrica: 'tasa_abandono', campana: '', verde: 5, amarillo: 10, direccion: 'menor_es_mejor' }, { metrica: 'nivel_atencion', campana: '', verde: 90, amarillo: 70, direccion: 'mayor_es_mejor' }];
let admin, filas;

async function cuenta(rol, perms) {
  const user = 'au22_' + Math.random().toString(36).slice(2, 9);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return tokenFor(user, CLAVE);
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare(`INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'prueba', 'prueba', '2026-12-22')`);
  // Días muy distintos a propósito: con un promedio simple y uno ponderado no da lo mismo.
  const dias = [
    ['2026-10-01', 400, 300, 100, 41.37, 55, 88, 312], ['2026-10-02', 12, 12, 0, 100, 3, 0, 145], ['2026-10-05', 231, 190, 41, 63.3, 27, 61, 288], ['2026-10-31', 9, 0, 9, 0, null, 240, null],
    ['2026-11-03', 150, 149, 1, 96.8, 6, 12, 201], ['2026-11-04', 80, 80, 0, 88.8, 9, 0, 233], ['2026-11-30', 77, 70, 7, null, 14, 33, null],
    ['2026-12-01', 5, 5, 0, 100, 2, 0, 90], ['2026-12-02', 610, 402, 208, 22.9, 140, 171, 405], ['2026-12-21', 90, 60, null, 71.4, 31, null, 260], // un día sin la columna de abandonadas
  ];
  for (const d of dias) F.run(AUR, d[0], LE, ...d.slice(1));
  filas = (await get('/calidad/nivel-servicio/diario?campana=' + encodeURIComponent(AUR), admin)).body; // lo que lee el tablero de siempre
  assert.equal(filas.length, dias.length);
});
afterEach(() => {
  L.onUsarCampana('ORLANT');
  Object.assign(ON._on, { metrica: null, mes: false, datos: null, skills: [], skillsPor: { call: [], wpp: [] } }); ON._on.f.lineas = [];
  for (const k of ['document', 'TABLEROS_DIRECTOS', 'TABLEROS_PILOTO', '_gdUmbralPara', 'currentUser', 'isFullAdmin']) delete globalThis[k];
});

// Abre el tablero nuevo con lo que entrega el servidor (sin navegador) y con las metas de «Umbrales».
function abrir(meses, umbrales = UMBRALES) {
  globalThis._gdUmbralPara = (m, c) => S.semaforoUmbralPara(umbrales, m, c);
  L.onUsarCampana(AUR); assert.equal(L.onCampanaActual(), AUR);
  Object.assign(ON._on, { canal: 'call', seccion: 'inbound', metrica: null, mes: false, skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {}, unidad: 'p' });
  Object.assign(ON._on.f, { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' });
  ON.onIniciar(JSON.parse(ONS.datosTexto(db, AUR)));
  ON._on.f.meses = meses || [];
}
// Las tarjetas del tablero de siempre: su función, sacada de trafico.js y sin tocarla.
const viejo = vm.createContext(Object.assign({}, T));
vm.runInContext(/function _traficoTotalesLlamadas\(filas\)\{[\s\S]*?\n\}\n/.exec(leer('js', 'trafico.js').replace(/\r\n/g, '\n'))[0], viejo);
const totalesViejos = (f) => JSON.parse(JSON.stringify(viejo._traficoTotalesLlamadas(f)));
const r1 = (n) => (n == null ? null : Math.round(n * 10) / 10);
const pct2 = (n) => n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + ' %'; // la tarjeta de siempre lo muestra con dos decimales
// Una serie del tablero de siempre (gráficas y Excel) con los nombres del nuevo.
const comoNuevo = (x) => ({ k: x.periodo, i: x.totalLlamadas, a: x.contestadas, b: x.llamadasAbandonadas, pa: x.nivelAtencionPct, pb: x.tasaAbandonoPct, n20: x.serviceLevel20secPct, asa: x.asaSegundos, ata: x.ataSegundos, aht: x.ahtSegundos });
const soloEsas = (A) => ({ k: A.k, i: A.i, a: A.a, b: A.b, pa: A.pa, pb: A.pb, n20: A.n20, asa: A.asa, ata: A.ata, aht: A.aht });
const tarjetas = (html) => [...html.matchAll(/<(button|div)([^>]*class="on-card on-kpi[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ e: (/on-kpi--(good|warn|bad)/.exec(m[2]) || [])[1] || null, met: (/data-on-metrica="([^"]+)"/.exec(m[2]) || [])[1] || null,
  valor: (/on-kpi-val[^>]*>([\s\S]*?)<\//.exec(m[3]) || [])[1], txt: m[3].replace(/<[^>]+>/g, '|').replace(/\|+/g, '|') }));

// ── Las cifras: el de siempre contra el nuevo ──
test('el servidor entrega las mismas filas que lee el tablero de siempre', () => {
  const d = JSON.parse(ONS.datosTexto(db, AUR));
  assert.equal(d.campana, AUR);
  assert.deepEqual(d.call.map((x) => [x.s, x.d, x.i, x.a, x.b, x.n20, x.asa, x.ata, x.aht]),
    filas.map((x) => [x.skillName, x.fecha, x.totalLlamadas, x.contestadas, x.llamadasAbandonadas, x.serviceLevel20secPct, x.asaSegundos, x.ataSegundos, x.ahtSegundos]));
});

test('por día y por mes: las mismas cifras en los dos tableros, indicador por indicador', () => {
  abrir();
  for (const [granularidad, porMes, cuantos] of [['dia', false, 10], ['mes', true, 3]]) {
    const antes = T.traficoAgregar(filas, { granularidad, combinar: true }).map(comoNuevo);
    const ahora = L.onPorPeriodo(L.onFiltrarFlujo(ON._on.datos.call, ON._on.f), porMes).map(soloEsas);
    assert.equal(ahora.length, cuantos);
    assert.deepEqual(ahora, antes, granularidad);
  }
});

test('las tarjetas, con un mes, con dos salteados y con todos: las mismas cifras que las del tablero de siempre', () => {
  for (const meses of [['2026-10'], ['2026-11'], ['2026-12'], ['2026-10', '2026-12'], []]) {
    abrir(meses);
    const f = meses.length ? filas.filter((x) => meses.includes(x.fecha.slice(0, 7))) : filas, V = totalesViejos(f), que = meses.join(' y ') || 'todos';
    const A = L.onAgregar(L.onFiltrarFlujo(ON._on.datos.call, ON._on.f));
    assert.deepEqual([A.i, A.a, A.b, r1(A.pa), r1(A.pb), A.n20], [V.total, V.contestadas, V.abandonadas, V.nivelAtencion, V.tasaAbandono, V.nivelServicio], que);
    // Los tiempos: el promedio del periodo de sus gráficas de AHT, ASA y ATA (todo junto = agrupado por año, que allá sí existe).
    const [todo] = T.traficoAgregar(f, { granularidad: 'anio', combinar: true });
    assert.deepEqual([A.asa, A.aht, A.ata], [todo.asaSegundos, T.traficoAhtPromedioPeriodo(f), T.traficoAtaPromedioPeriodo(f)], que + ': tiempos');
    // Y lo que se lee en pantalla.
    assert.deepEqual(tarjetas(ON.onKpis()).map((t) => [t.met, t.valor]), [['i', L.onFmtN(V.total)], ['a', L.onFmtN(V.contestadas)], ['b', L.onFmtN(V.abandonadas)], ['n20', pct2(V.nivelServicio)], ['pa', L.onFmtP(V.nivelAtencion)],
      ['pb', L.onFmtP(V.tasaAbandono)], ['aht', L.onFmtM(todo.ahtSegundos)], ['asa', L.onFmtS(todo.asaSegundos)], ['ata', L.onFmtS(todo.ataSegundos)]], que + ': tarjetas');
  }
});

test('el nivel de servicio es el promedio simple de los días (no se pondera) y el ATA de un periodo sin abandonos es 0', () => {
  abrir(['2026-10']);
  const oct = L.onAgregar(L.onFiltrarFlujo(ON._on.datos.call, ON._on.f));
  assert.equal(oct.n20, 51.17); // (41,37 + 100 + 63,3 + 0) ÷ 4
  const ponderado = (400 * 41.37 + 12 * 100 + 231 * 63.3) / 652;
  assert.ok(Math.abs(oct.n20 - ponderado) > 1, 'estos datos distinguen las dos formas');
  const sinAb = ON._on.datos.call.filter((x) => x.d === '2026-11-04');
  assert.equal(L.onAgregar(sinAb).ata, 0);
  L.onUsarCampana('ORLANT');
  assert.notEqual(L.onAgregar(ON._on.datos.call.filter((x) => x.d.startsWith('2026-10'))).n20, 51.17, 'ORLANT sigue con lo suyo');
});

// ── Los tres colores y las metas ──
test('el color de cada tarjeta es el del tablero de siempre: verde, amarillo o rojo, con las metas de «Umbrales»', () => {
  const COLOR = { verde: 'good', amarillo: 'warn', rojo: 'bad' };
  for (const meses of [['2026-10'], ['2026-11'], ['2026-12'], []]) {
    abrir(meses);
    const V = totalesViejos(meses.length ? filas.filter((x) => meses.includes(x.fecha.slice(0, 7))) : filas), k = tarjetas(ON.onKpis());
    const color = (m, v) => COLOR[S.semaforoColorDe(v, S.semaforoUmbralPara(UMBRALES, m, AUR))];
    assert.equal(k.find((x) => x.met === 'n20').e, color('service_level', V.nivelServicio)); assert.equal(k.find((x) => x.met === 'pb').e, color('tasa_abandono', V.tasaAbandono));
    assert.equal(k.find((x) => x.met === 'pa').e, null, 'el nivel de atención no se mide contra una meta (Edwin, 19/10)');
  }
  // En los bordes, las dos reglas dicen lo mismo.
  for (const [m, k, menor, vs] of [['service_level', 'n20', false, [80, 79.99, 65, 64.99, 0, 100]], ['tasa_abandono', 'pb', true, [5, 5.1, 10, 10.1, 0, 100]]]) {
    const M = L.onFicha().metas;
    for (const v of vs) assert.equal(L.onEstadoMeta(v, M[k], M[k + 'Cerca'], menor), COLOR[S.semaforoColorDe(v, S.semaforoUmbralPara(UMBRALES, m, AUR))], m + ' ' + v);
  }
  assert.equal(L.onEstadoMeta(null, 80, 65), null); assert.equal(L.onEstadoMeta(70, 80), 'bad', 'sin «cerca», solo cumple o no cumple (ORLANT)');
});

test('si se cambia la meta en «Umbrales», cambia aquí; sin meta configurada no hay color', () => {
  abrir([], [{ metrica: 'service_level', campana: AUR, verde: 30, amarillo: 10, direccion: 'mayor_es_mejor' }]);
  const k = tarjetas(ON.onKpis());
  assert.equal(k.find((x) => x.met === 'n20').e, 'good'); assert.match(k.find((x) => x.met === 'n20').txt, /Meta 30 % · Cumple/);
  assert.equal(k.find((x) => x.met === 'pb').e, null); assert.doesNotMatch(k.find((x) => x.met === 'pb').txt, /[Mm]eta/);
});

// ── La pantalla ──
test('la pantalla: nueve tarjetas en el orden de siempre, la gráfica con el nivel de atención y la tabla con las mismas columnas', () => {
  abrir(['2026-10']);
  const html = ON.onInboundHtml();
  assert.deepEqual(tarjetas(html).map((t) => t.txt.split('|').filter(Boolean)[1]), ['Llamadas recibidas', 'Llamadas contestadas', 'Llamadas abandonadas', 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'AHT (min)', 'ASA', 'ATA']);
  const graf = ON.onGraficaHtml();
  assert.match(graf, /NIVEL DE ATENCIÓN/); assert.doesNotMatch(graf, /NIVEL DE SERVICIO 20 s|Meta \d/, 'la franja es el nivel de atención, sin meta');
  assert.deepEqual([...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((m) => m[1].replace(/\u00a0/g, ' ')), ['Día', 'Recibidas', 'Contestadas', 'Abandonadas', 'Nivel de servicio (20 s)', 'Nivel de atención', 'Tasa de abandono', 'AHT (min)', 'ASA', 'ATA']);
  assert.doesNotMatch(html, /WhatsApp|ORLANT|Línea 3P|sin definir/);
  for (const m of ['i', 'a', 'b', 'n20', 'pa', 'pb', 'aht', 'asa', 'ata']) { ON._on.metrica = m; const g = ON.onGraficaHtml(); assert.match(g, /<svg/, m); assert.doesNotMatch(g, /NaN|undefined/, m); }
  ON._on.metrica = 'n20'; assert.match(ON.onGraficaHtml(), /Promedio simple de los días · meta 80 %/);
  for (const u of ['n', 'p']) { ON._on.unidad = u; assert.doesNotMatch(ON.onGraficaHtml(), />Cantidad<|Sin dato/, 'el promedio simple no se pasa a cantidad de llamadas'); }
});

test('un indicador que no viene en el periodo dice «—» y «Sin dato», nunca 0', () => {
  abrir(); ON._on.f.dia = '2026-10-31';
  const k = tarjetas(ON.onKpis());
  assert.deepEqual([k[0].valor, k[1].valor, k[2].valor, k[3].valor], ['9', '0', '9', '0,0 %'], 'un nivel de servicio en 0 sí es un dato');
  for (const i of [6, 7]) { assert.equal(k[i].valor, '—'); assert.match(k[i].txt, /Sin dato/); assert.equal(k[i].met, null); }
});

// ── Quién lo abre ──
test('solo el administrador: a los demás roles, 403 en sus rutas y sin botón, aunque tengan la campaña marcada', async () => {
  assert.equal(TC.ficha(AUR).ruta, L.ON_CAMPANAS[AUR].ruta); assert.equal(TC.ficha(AUR).soloAdmin, true); assert.deepEqual(L.ON_CAMPANAS[AUR].secciones, ['inbound', 'outbound', 'ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'calidad', 'errores', 'lineasint']); // por partes: la salida, la 2; Agendas e Inasistencia, la 3; las demás, la 4a (23/12/2026)
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + AUR]: true, ['campana_' + AUR]: true };
  const Q = { supervisor: await cuenta('SUPERVISOR', { ['supervisa_' + AUR]: true, ...marcada }), gerencia: await cuenta('GERENCIA', marcada), calidad: await cuenta('CALIDAD', marcada),
    reportes: await cuenta('REPORTES', marcada), cliente: await cuenta('CLIENTES_DASH', marcada), auxiliar: await cuenta('AUX_ADMIN', marcada) };
  assert.equal((await get('/aurora/nuevo/datos')).status, 401, 'sin sesión');
  for (const [quien, tk] of Object.entries(Q)) { const r = await get('/aurora/nuevo/datos', tk); assert.equal(r.status, 403, quien); assert.doesNotMatch(JSON.stringify(r.body), /INVENTADA/); }
  for (const [quien, tk] of Object.entries(Q)) assert.equal((await get('/aurora/nuevo/calidad', tk)).status, 403, quien + ' en Calidad'); // la ruta existe desde la parte 4a (23/12/2026)
  assert.equal((await get('/aurora/nuevo/simultaneos?colas=X', admin)).status, 404, 'aquí no existe');
  const r = await get('/aurora/nuevo/datos', admin);
  assert.equal(r.status, 200); assert.equal(r.body.campana, AUR); assert.equal(r.body.call.length, 10); assert.match(r.headers['cache-control'], /no-store/);
  // Desde la parte 2 (23/12/2026), también WhatsApp (wpp, wppSoloMes, wrg) y la salida por mes (salm).
  assert.deepEqual(Object.keys(r.body).sort(), ['call', 'campana', 'salm', 'wpp', 'wppSoloMes', 'wrg'], 'solo cantidades: nada de asesores ni pacientes');
  // La lista de tarjetas dice lo mismo que las rutas, y la tarjeta de Aurora sigue abriendo el de siempre también al administrador.
  assert.deepEqual((await get('/dashboard/clientes', admin)).body.piloto, [AUR, 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'MOBILIZE']); // las dos sedes, desde el 23/12/2026; MOBILIZE, desde el 24
  for (const [quien, tk] of Object.entries(Q)) assert.deepEqual((await get('/dashboard/clientes', tk)).body.piloto, [], quien);
  for (const tk of [admin, ...Object.values(Q)]) assert.ok(!(await get('/dashboard/clientes', tk)).body.tableros.includes(AUR));
});

test('el botón «Nuevo» de Aurora sale solo si el servidor dijo que esta persona puede abrirlo', () => {
  const cls = new Set(['hidden']);
  globalThis.document = { getElementById: (id) => (id === 'gd-nuevo-btn' ? { classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) } } : null) };
  const sale = (piloto, directos) => { globalThis.TABLEROS_PILOTO = piloto; globalThis.TABLEROS_DIRECTOS = directos; ON.onPintarBotonNuevo(AUR); return !cls.has('hidden'); };
  assert.equal(sale([], []), false); assert.equal(sale([], [AUR]), false, 'los directos no cuentan'); assert.equal(sale([AUR], []), true);
  ON.onPintarBotonNuevo('INFONDO'); assert.equal(cls.has('hidden'), true); ON.onPintarBotonNuevo('ORLANT'); assert.equal(cls.has('hidden'), false, 'ORLANT, como siempre');
  // Al cambiar de sesión se empieza de cero.
  assert.match(leer('js', 'dashboards-core.js'), /TABLEROS_DIRECTOS = \[\]; TABLEROS_PILOTO = \[\];/);
});

test('el tablero nuevo de Aurora no se le adelanta a los de los clientes al preparar las respuestas', () => {
  const t = require('../opciones-precalentar').tareas(db), i = (c) => t.findIndex((x) => x.clave === ONS.claveDatos(c));
  assert.ok(i('ORLANT') !== -1 && t[i('ORLANT')].primero === true);
  if (i(AUR) !== -1) assert.equal(t[i(AUR)].primero, false);
});
