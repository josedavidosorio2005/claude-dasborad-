// infondo-bivett-comun-28dic.test.js — Infondo y Clínica Bivett (pedidos de Edwin y del usuario, 28/12/2026): Exportar, «Ver datos», la variación contra el mes
// anterior y el aviso de mes parcial, con lo que ya usan los otros tableros; y la codificación «PRUEBA» no se muestra ni suma, ni de entrada ni de salida.
// Las cifras de Tráfico Inbound no cambian. Datos INVENTADOS; el código de la pantalla es el real.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparador = require('./helpers/mobilize-comparar');
const T = require('../tipificaciones');
const ONS = require('../orlant-nuevo');

const DOS = [['INFONDO', '4157'], ['CLINICA BIVETT', '4343']], { limpio, num, texto, plano } = comparador, HOY = '2026-12-28';
const ASES = ['ANA INVENTADA', 'BETO INVENTADO', 'CARLA INVENTADA'], TEL = '3000000077', NOTA = 'OBSERVACION INVENTADA', EVAL = 'EVALUADORA INVENTADA';
const tip = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, skillId, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'LLAMADAS', ?, ?, '10:00:00', ?, ?, 60, ?, ?, 'API Wolkvox (cdr_1)', '-', 'x')");
const flujo = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, archivoNombre, createdAt) VALUES (?, ?, 'LINEA DE ENTRADA', ?, ?, ?, ?, ?, 40, ?, 'x', 'x')");
const poner = (c, id, d, t, sale, a) => tip.run(c, a, d, t, sale ? 'LLAMADAS DE SALIDA' : 'LINEA DE ENTRADA', sale ? 'outbound_ma' : 'inbound', sale ? '-' : id);
const DIAS = ['2026-10-05', '2026-10-06', '2026-11-03', '2026-11-04', '2026-11-05', '2026-12-10', '2026-12-26'];
function sembrar(pruebas) {
  for (const t of ['tipificaciones', 'calidad_nivel_servicio_diario', 'monitoreos', 'calidad_plantillas']) db.prepare(`DELETE FROM ${t} WHERE campana IN ('INFONDO', 'CLINICA BIVETT')`).run();
  for (const [c, id] of DOS) {
    DIAS.forEach((d, k) => { flujo.run(c, d, 20 + k * 3, 17 + k * 3, 3, 70 + k * 4.3, 5 + k, 200 + k * 7); for (let j = 0; j < 6 + k; j++) poner(c, id, d, ['CITA_INVENTADA', 'INFORMACION_INVENTADA', '-'][j % 3], false, ASES[j % 2]); for (let j = 0; j < 2 + (k % 3); j++) poner(c, id, d, ['NO_CONTESTA_INVENTADA', 'CONTACTO_INVENTADO'][j % 2], true, ASES[j % 2]); });
    // «PRUEBA», también en minúsculas y con espacios, y una asesora que solo tiene pruebas.
    if (pruebas) for (const d of ['2026-10-05', '2026-11-04', '2026-12-10']) for (const sale of [false, true]) { poner(c, id, d, 'PRUEBA', sale, ASES[0]); poner(c, id, d, ' Prueba ', sale, ASES[2]); }
    const pl = db.prepare("INSERT INTO calidad_plantillas (campana, nombre, version, principal, engine, items, activo, updatedAt) VALUES (?, 'Plantilla inventada', 1, 1, 'standard', ?, 1, 'x')").run(c, JSON.stringify([{ n: 1, cat: 'Saludo', label: 'Saluda', weight: 50, critico: false }, { n: 2, cat: 'Cierre', label: 'Cierra', weight: 50, critico: true }])).lastInsertRowid;
    for (let k = 0; k < 6; k++) db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, observaciones, createdAt, plantillaId) VALUES (?, ?, ?, '2026-11', 'LLAMADA', ?, ?, 'COD', ?, ?, ?, ?, ?, 'x', ?)")
      .run(c, ASES[k % 2], '2026-11-0' + (k + 1), 'LL-' + k, TEL, EVAL, JSON.stringify({ 1: 'SI', 2: k % 2 ? 'NO' : 'SI' }), k % 2 ? 50 : 100, k % 2, NOTA, pl);
  }
}
let admin, N, on;
const get = async (u, tk = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + tk });
const ruta = (c) => N.w.ON_CAMPANAS[c].ruta;
before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  N = comparador({ pedir: async (u) => { const r = await get(u); assert.equal(r.status, 200, u); return r.body; }, panel: { tipo: 'trafico_combo', campana: 'INFONDO' }, periodos: ['2026-11', '2026-12'] }).N;
  for (const f of ['orlant-nuevo-mobilize-encuesta.js', 'orlant-nuevo-basico.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'), N.w, { filename: f });
  N.w.gdHoyLocal = () => HOY; on = N.w._on;
});
async function abrir(c, f) {
  N.w.onUsarCampana(c); const r = await get(ruta(c) + '/datos'); assert.equal(r.status, 200);
  Object.assign(on, { canal: 'call', seccion: 'inbound', metrica: null, mes: false, skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {}, propias: {} }); Object.assign(on.f, { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' });
  N.w.onIniciar(r.body); Object.assign(on.f, { meses: [], dia: '', desde: '', hasta: '' }, f); return r.body;
}
const tarjetas = (h) => [...h.matchAll(/<span class="on-kpi-val[^"]*">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)<\/span><span class="on-kpi-hint">([^<]*)<\/span>([\s\S]*?)<\/(?:button|div)>/g)].map((m) => ({ v: limpio(m[1]), n: limpio(m[2]), s: limpio(m[3]), x: texto(m[4]).replace(/^\S+(Sube|Baja|Igual) /, '') }));
async function tipif(c, f, clic) {
  N.w.onUsarCampana(c); const S = N.w.OA_TIPOS.tipcdr, s = Object.assign({ tipo: 'tipcdr' }, S.estado()); s.filas = await S.pedir(c); Object.assign(s.f, f); if (clic) S.clic(s, { obSentido: clic });
  const rutas = plano(S.rutas(s)); s.c.q.datos = await Promise.all(rutas.map((u) => N.w.apiRequest('GET', u))); return { s, rutas, html: S.dibujar(s, s.c.q.datos), hojas: () => plano(N.w.OC_HOJAS.tipcdr(s)) };
}

test('«PRUEBA» no se muestra ni suma en la Tipificación, ni de entrada ni de salida; en la base sigue, y el Tráfico Inbound es el mismo', async () => {
  const total = async (c, q) => { const r = (await get('/calidad/tipificacion/totales?canal=LLAMADAS&campana=' + encodeURIComponent(c) + (q || ''))).body.porTipo; return [r.total, (r.todas || r.datos).map((x) => x.tipificacion)]; };
  const antes = {}; sembrar(false); for (const [c] of DOS) antes[c] = { in: ONS.datosTexto(db, c), t: await Promise.all(['', '&sentido=entrada', '&sentido=salida', '&mes=2026-11'].map((q) => total(c, q))) };
  sembrar(true);
  for (const [c] of DOS) {
    assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND UPPER(TRIM(tipificacion)) = 'PRUEBA'").get(c).n, 12, 'no se borra nada');
    assert.equal(ONS.datosTexto(db, c), antes[c].in, c + ': Tráfico Inbound');
    const hoy = await Promise.all(['', '&sentido=entrada', '&sentido=salida', '&mes=2026-11'].map((q) => total(c, q))); assert.deepEqual(hoy, antes[c].t, c); assert.ok(hoy.every((x) => x[0] > 0 && !/PRUEBA/i.test(x[1].join())));
    const op = (await get('/calidad/tipificacion/opciones?canal=LLAMADAS&campana=' + encodeURIComponent(c))).body; assert.deepEqual(op.agentes.slice().sort(), ASES.slice(0, 2), 'quien solo tiene pruebas no sale en el filtro');
    for (const s of ['entrada', 'salida']) assert.doesNotMatch((await tipif(c, {}, s)).html, /PRUEBA/i);
  }
  const con = Object.keys(T.SALIDA_POR_CLIENTE || {}).filter((c) => T.sinCodificacionesSql(c)); if (con.length) assert.deepEqual(con.sort(), ['CLINICA AURORA', 'CLINICA BIVETT', 'INFONDO']);
  for (const c of ['ORLANT', 'MOBILIZE', 'HOSPITAL LA MARIA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']) assert.equal(T.sinCodificacionesSql(c), '', c + ' no cambia');
});

test('Tráfico Inbound: noviembre se compara con octubre y diciembre dice que es parcial; la cifra y el texto de cada tarjeta no cambian', async () => {
  sembrar(true);
  for (const [c] of DOS) {
    await abrir(c, { meses: ['2026-11'] }); const S = (m) => { const l = on.datos.call.filter((r) => r.d.slice(0, 7) === m), s = (f) => l.reduce((t, r) => t + f(r), 0), i = s((r) => r.i), b = s((r) => r.b); return { i, a: s((r) => r.a), b, pb: Math.round(b / i * 1000) / 10, n20: Math.round(s((r) => r.n20 * r.i) / i * 10) / 10 }; }, A = S('2026-11'), B = S('2026-10');
    const signo = (d) => (d > 0 ? '+' : '−'), es = (v) => v.toLocaleString('es-CO', { maximumFractionDigits: 1 }), pc = (k) => signo(A[k] - B[k]) + es(Math.abs(Math.round((A[k] / B[k] - 1) * 1000) / 10)) + ' % vs. octubre', pt = (k) => signo(A[k] - B[k]) + es(Math.abs(Math.round((A[k] - B[k]) * 10) / 10)) + ' pts vs. octubre';
    const l = tarjetas(N.w.onKpis()); assert.deepEqual(l.map((x) => x.x), [pc('i'), pc('a'), 'x', pt('pb'), pt('n20'), '', '', ''].map((x, i) => (i === 2 ? l[2].x : x)), c); assert.match(l[2].x, /vs\. octubre$/); assert.equal(l.length, 8);
    assert.doesNotMatch(N.w.onKpis(), /on-parcial/); assert.match(N.w.onKpis(), /on-kpi-var--buena/); assert.ok(l.filter((x) => x.s === 'Meta sin definir').length === 2, 'sin metas inventadas');
    for (const [f, dice] of [[{ meses: ['2026-12'] }, /<b>Diciembre 2026 — parcial, hasta el día 26<\/b> · Mes en curso: sin comparación/], [{ meses: ['2026-10'] }, null], [{ meses: [] }, null], [{ meses: ['2026-10', '2026-11'] }, null], [{ meses: ['2026-11'], dia: '2026-11-03' }, null], [{ desde: '2026-11-03', hasta: '2026-11-04' }, null]]) {
      await abrir(c, f); const h = N.w.onKpis(); assert.doesNotMatch(h, /on-kpi-var/, JSON.stringify(f)); if (dice) assert.match(h, dice); else assert.doesNotMatch(h, /on-parcial/);
    }
    // Con lo nuevo y sin lo nuevo: la misma cifra y el mismo texto en cada tarjeta, y la misma gráfica y tabla.
    for (const f of [{ meses: ['2026-12'] }, { meses: ['2026-11'] }, { meses: [] }, { meses: ['2026-11'], dia: '2026-11-04' }, { desde: '2026-10-06', hasta: '2026-11-03' }, { desde: '2027-02-01', hasta: '2027-02-02' }]) {
      await abrir(c, f); const F = N.w.ON_CAMPANAS[c], ver = () => tarjetas(N.w.onKpis()).map((x) => [x.v, x.n, x.s]), con = ver(), cuerpo = () => N.w.onInboundHtml().replace(/<p class="on-parcial"[\s\S]*?<\/p>/, '').replace(/<span class="on-kpi-var[\s\S]*?<\/small><\/span>/g, '').replace(/(id="|url\(#)sv\w+/g, '$1sv'), hc = cuerpo(); // cada dibujo lleva un identificador al azar
      F.comun = false; const sin = ver(), hs = cuerpo(); F.comun = true; assert.deepEqual(con, sin, JSON.stringify(f)); assert.equal(hc, hs, JSON.stringify(f));
    }
  }
});

test('la Tipificación: noviembre se compara con octubre con los mismos filtros, y diciembre dice que es parcial', async () => {
  sembrar(true);
  for (const [c] of DOS) {
    const n = (m, s, a) => db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND substr(fecha, 1, 7) = ? AND tipoInteraccion = ? AND UPPER(TRIM(tipificacion)) <> 'PRUEBA'" + (a ? " AND agente = '" + a + "'" : '')).get(c, m, s === 'entrada' ? 'inbound' : 'outbound_ma').n;
    for (const agente of ['', ASES[1]]) {
      const r = await tipif(c, { meses: ['2026-11'], agente }), l = tarjetas(r.html); assert.equal(r.rutas.length, 4, 'las dos del mes y las dos del anterior');
      ['entrada', 'salida'].forEach((s, i) => { const v = N.w.kpiVariacion(n('2026-11', s, agente), n('2026-10', s, agente), { unidad: 'num', mesAnteriorLbl: 'octubre' }); assert.deepEqual([num(l[i].v), l[i].x], [n('2026-11', s, agente), v.valor + ' ' + v.contra], c + s + agente); }); assert.doesNotMatch(r.html, /on-parcial/);
    }
    for (const [f, dice] of [[{ meses: ['2026-12'] }, /<b>Diciembre 2026 — mes en curso, parcial<\/b> · Sin comparación/], [{}, /<b>Dic 2026 parcial<\/b> · Mes en curso: sin comparación/], [{ meses: ['2026-10'] }, null], [{ meses: ['2026-10', '2026-11'] }, null]]) {
      const r = await tipif(c, f); assert.equal(r.rutas.length, 2, JSON.stringify(f)); assert.doesNotMatch(r.html, /on-kpi-var|undefined|NaN/); if (dice) assert.match(r.html, dice); else assert.doesNotMatch(r.html, /on-parcial/);
    }
  }
});

test('«Ver datos»: la tabla de cada gráfica trae las mismas cifras de la pantalla, por día y por mes', async () => {
  sembrar(true);
  for (const [c] of DOS) for (const mes of [false, true]) for (const k of ['i', 'a', 'b', 'pb', 'n20', 'asa', 'aht']) {
    await abrir(c, {}); on.mes = mes; on.metrica = k; const h = N.w.onGraficaHtml(), g = [...h.matchAll(/data-tip="([^"]*)"/g)].map((m) => limpio(m[1])), t = plano(N.w.ocTablaDeGlobos([{ n: 'x', globos: g }], 'Período'));
    const F = { i: 'onFmtN', a: 'onFmtN', b: 'onFmtN', pb: 'onFmtP', n20: 'onFmtP', asa: 'onFmtS', aht: 'onFmtM' }[k], de = (x) => (/:/.test(x) ? x.replace(/ min$/, '') : num(x)), P = plano(N.w.onPorPeriodo(N.w.onFiltrarFlujo(on.datos.call, on.f), mes));
    assert.deepEqual(t.columnas, ['Período', 'Línea de entrada'], c + k); assert.deepEqual(t.filas.map((x) => de(x[1])), P.map((x) => de(N.w[F](x[k]))), c + k + mes); assert.equal(t.filas.length, mes ? 3 : DIAS.length);
  }
  for (const c of ['INFONDO', 'CLINICA BIVETT']) { N.w.onUsarCampana(c); assert.equal(N.w._onComun(), true, c); } N.w.onUsarCampana('ORLANT'); assert.equal(N.w._onComun(), false);
});

test('«Exportar»: la sección abierta con sus filtros; sin el ATA, que estos tableros no muestran, y sin «Actualizar datos»', async () => {
  sembrar(true); const b = {}, w = N.w, viejo = w.document.getElementById; w.canLoadAnyModule = () => true;
  for (const [c] of DOS) {
    await abrir(c, { meses: ['2026-11'] }); let H = plano(w.ocHojas()); const suma = (l, k) => l.reduce((t, x) => t + x[k], 0), A = w.onAgregar(w.onFiltrarFlujo(on.datos.call, on.f));
    assert.deepEqual(H.map((h) => h.titulo), ['Trafico de Llamadas']); assert.deepEqual(Object.keys(H[0].filas[0]), ['Periodo', 'Skill', 'Total Llamadas', 'Llamadas Contestadas', 'Llamadas Abandonadas', '% Nivel de Atencion', '% Tasa de Abandono', '% Service Level 20s', 'ASA (seg)', 'AHT (seg)']);
    assert.deepEqual([H[0].filas.length, suma(H[0].filas, 'Total Llamadas'), suma(H[0].filas, 'Llamadas Abandonadas')], [3, A.i, A.b], c); on.f.dia = '2026-11-04'; H = plano(w.ocHojas()); assert.deepEqual(H[0].filas.map((x) => x.Periodo), ['2026-11-04']);
    // La Tipificación: las dos tortas, con los filtros elegidos y sin nombres.
    for (const f of [{}, { meses: ['2026-11'], agente: ASES[1] }, { skill: 'LLAMADAS DE SALIDA' }]) {
      const r = await tipif(c, f), l = tarjetas(r.html), J = r.hojas(); assert.deepEqual(J.map((h) => h.titulo), ['Tipificación de entrada', 'Tipificación de salida']); assert.deepEqual(J.map((h) => suma(h.filas, 'Cantidad')), l.map((x) => num(x.v)), JSON.stringify(f)); assert.ok(J.every((h) => h.filas.every((x) => Object.keys(x).join() === 'Tipificacion,Cantidad') && h.mensaje));
      assert.doesNotMatch(JSON.stringify(J), new RegExp('PRUEBA|' + ASES.join('|'), 'i'));
    }
    on.seccion = 'tipcdr'; on.propias = {}; assert.equal(w.ocHojas(), null, 'sin datos todavía no se exporta'); on.seccion = 'inbound';
    w.document.getElementById = (id) => (/^on-(export|actualizar)-btn$/.test(id) ? { classList: { toggle: (_, no) => { b[id] = !no; } } } : viejo(id)); w.ocPintarCabecera(); w.document.getElementById = viejo; assert.deepEqual(b, { 'on-export-btn': true, 'on-actualizar-btn': false }, c);
  }
});

test('«Exportar» de Calidad: nunca el teléfono, el evaluador ni la observación; y para el cliente, sin nombres de asesores', async () => {
  sembrar(true); const w = N.w, quien = w.currentUser;
  for (const [c] of DOS) {
    await abrir(c, {}); const r = await get(ruta(c) + '/calidad'); assert.equal(r.status, 200); on.seccion = 'calidad'; Object.assign(on.cal, { datos: r.body, plId: null, meses: null, asesores: null, verTodas: true }); w.onCalidadHtml();
    const interno = plano(w.ocHojas()); assert.ok(interno.some((h) => h.titulo === 'Calidad - Por asesor')); assert.match(JSON.stringify(interno), /Ana Inventada/i);
    w.currentUser = { rol: 'CLIENTES_DASH' }; const cliente = plano(w.ocHojas()); w.currentUser = quien; assert.ok(cliente.length > 2); assert.ok(!cliente.some((h) => /asesor/i.test(h.titulo)));
    for (const x of [interno, cliente]) assert.doesNotMatch(JSON.stringify(x), new RegExp([TEL, NOTA, EVAL].join('|'), 'i')); assert.doesNotMatch(JSON.stringify(cliente), new RegExp(ASES.join('|'), 'i'), c); on.seccion = 'inbound';
  }
});
