// fechas-tableros-nuevos-28dic.test.js — «Desde» y «Hasta» en los tableros nuevos de ORLANT, MOBILIZE, Infondo y Clínica Bivett (pedido del usuario,
// 28/12/2026). Una prueba por tablero, con datos INVENTADOS de dos años:
//  · Manda lo último que se elige: una fecha de otro mes o de otro año abre esos filtros, y elegir un mes o un día quita el rango. Antes el rango se cruzaba
//    con el mes elegido y la pantalla quedaba con parte de los datos, o sin ninguno.
//  · Las cifras de cada rango son la suma de la base.
//  · Sin rango no cambia nada: con cada año, mes y día, la pantalla es la misma, letra por letra, que sin el arreglo.
// Hospital La María está en pausa: no lleva el arreglo, y se comprueba aquí. Clínica Aurora tiene su prueba (aurora-nuevo-filtros-28dic.test.js).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { db } = require('./helpers');
const ONS = require('../orlant-nuevo');
const IVR = require('../wolkvox-ivr');

const leer = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
const PAGINA = ['esc.js', 'mes-nombre-logic.js', 'fecha-limites-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'eficacia.js', 'encuesta-logic.js', 'encuesta.js',
  'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-nuevo-siempre.js',
  'kpi-tarjeta-logic.js', 'orlant-nuevo-comun.js', 'orlant-nuevo-mobilize.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), num = (t) => Number(String(t).replace(/\./g, '')), suma = (l) => l.reduce((a, b) => a + b, 0);

const TABLEROS = { ORLANT: ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES'], MOBILIZE: ['SKILL SAC', 'Skill Key Account'], INFONDO: ['LINEA DE ENTRADA'], 'CLINICA BIVETT': ['LINEA DE ENTRADA'] };
// [día, recibidas, contestadas] de la primera línea; las demás llevan unas pocas más.
const DIAS = [['2025-11-10', 40, 30], ['2025-12-15', 70, 61], ['2025-12-31', 11, 11], ['2026-09-10', 120, 100], ['2026-10-05', 88, 80], ['2026-10-28', 47, 40], ['2026-11-20', 65, 60], ['2026-12-01', 33, 30], ['2026-12-10', 52, 41], ['2026-12-22', 18, 18]];
const CHATS = [['2025-12-31', 'WHATSAPP ORLANT 3P', 19, 14], ['2026-10-05', 'WHATSAPP ORLANT 3P', 140, 122], ['2026-10-28', 'WHATSAPP ORLANT GENERAL', 31, 30], ['2026-12-10', 'WHATSAPP ORLANT 3P', 61, 50], ['2026-12-10', 'CONFIRMACIONES', 14, 14]]; // sin noviembre ni septiembre
const FILAS = {}; // campaña -> [[día, recibidas, contestadas, abandonadas]]
const INA = [['2025-12', 90, 10], ['2026-10', 80, 20], ['2026-11', 46, 4], ['2026-12', 30, 6]]; // [mes, asistidas, inasistencias]
const AGD = [['2025-12-15', 3], ['2026-10-05', 5], ['2026-11-20', 4], ['2026-12-10', 2]];

before(() => {
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,80,10,20,200,'prueba','prueba','2026-12-28')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, duracionSeg, createdAt) VALUES (?, ?, 'ASESORA INVENTADA', ?, '09:00:00', ?, ?, ?, ?, 100, '2026-12-28')");
  const E = db.prepare("INSERT INTO encuestas (campana, fecha, agente, skill, q1, q2, q3, q4, comentario, createdAt) VALUES ('MOBILIZE',?,'ASESORA INVENTADA','SAC',9,null,?,null,'Texto inventado','2026-12-28')");
  for (const [c, skills] of Object.entries(TABLEROS)) {
    FILAS[c] = [];
    DIAS.forEach(([d, r, a], j) => skills.forEach((s, k) => {
      F.run(c, d, s, r + k * 3, a + k, r - a + k * 2); FILAS[c].push([d, r + k * 3, a + k, r - a + k * 2]);
      for (let i = 0; i < 2 + ((j + k) % 3); i++) T.run(c, 'LLAMADAS', d, i ? 'Link_de_pagos' : 'INFORMACION INVENTADA', s, '1', 'inbound');
    }));
    DIAS.forEach(([d], j) => { for (let i = 0; i <= j; i++) T.run(c, 'LLAMADAS', d, i % 2 ? 'BUZON' : 'INFORMACION_EPS', 'LLAMADAS DE SALIDA', '-', 'outbound_ma'); });
  }
  DIAS.forEach(([d], j) => { for (let i = 0; i < 3 + j; i++) E.run(d, i % 3 ? 1 : 2); });
  const W = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES ('ORLANT',?,?,?,?,?,?,50,60,70,null,'2026-12-28')");
  for (const [d, cola, r, a] of CHATS) { W.run(cola, d, d, r, a, r - a); T.run('ORLANT', 'WHATSAPP', d, 'AGENDA_NUTRICION', 'WHATSAPP DE SALIDA', '0', 'outbound_ma'); T.run('ORLANT', 'WHATSAPP', d, 'INFORMACION_EPS', cola, '4034', 'inbound'); }
  const A = db.prepare("INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, createdAt) VALUES ('ORLANT', 'ASESORA INVENTADA', 'SEDE INVENTADA', 'E', 'AUDIOLOGIA', 'P', ?, '3P', 'ENTIDAD INVENTADA', '2026-12-28')");
  for (const [d, n] of AGD) for (let i = 0; i < n; i++) A.run(d + ' 08:00:00');
  const I = db.prepare("INSERT INTO inasistencias (campana, mes, sede, especialidad, entidad, cancelada, inasistencia, pendiente, atendidas, total, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT',?,'SEDE INVENTADA','AUDIOLOGIA','ENTIDAD INVENTADA',0,?,0,?,?,'prueba','prueba','2026-12-28')");
  for (const [m, t, i] of INA) I.run(m, i, t, t + i);
  IVR.crearTablas(db);
  const O = db.prepare("INSERT INTO wolkvox_ivr_opcion (campana, fecha, opcion, llamadas, ok, colgadas, conSkill, okConSkill, colgadasConSkill) VALUES ('ORLANT',?,'MENU-OPC-1-3P-ASIGNAR CITA',?,?,?,?,?,0)");
  const R = db.prepare("INSERT INTO wolkvox_ivr_diario (campana, fecha, total, ok, colgadas, actualizadoEn) VALUES ('ORLANT',?,?,?,?,'x')");
  for (const [d, r, a] of DIAS) { O.run(d, r, a, r - a, a, a); R.run(d, r, a, r - a); }
});

// La página, sin navegador: la lógica y las pantallas de verdad, con lo que entrega el servidor. `cambiar` y `mes` son lo que hace la persona.
// `sin`: la misma página sin el arreglo, para comparar.
function abrir({ campana = 'ORLANT', seccion = 'inbound', canal = 'call', sin = false } = {}) {
  const oyentes = [], esperas = [];
  const w = { console, module: undefined, innerWidth: 1440, addEventListener() {}, clearTimeout: (i) => { if (esperas[i - 1]) esperas[i - 1] = null; }, setTimeout: (f, ms) => esperas.push({ f, ms }), localStorage: { getItem: () => null, setItem() {} },
    document: { activeElement: null, querySelector: () => null, getElementById: () => null }, Event: class { constructor(t) { this.type = t; } } };
  w.window = w; vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer(f), w, { filename: f });
  let pintadas = 0; w.onRender = () => { pintadas++; };
  if (sin) Object.keys(w.ON_CAMPANAS).forEach((c) => { delete w.ON_CAMPANAS[c].fechasLibres; });
  w._onEventos({ dataset: {}, contains: () => true, addEventListener: (t, f, c) => oyentes.push({ t, f, c: c === true }) });
  w.onUsarCampana(campana); w._on.seccion = seccion; w._on.canal = canal; w.onIniciar(JSON.parse(ONS.datosTexto(db, campana)));
  // Como en el navegador: primero los de captura; si uno detiene el evento, los demás no lo ven.
  const lanzar = (tipo, target) => { let sigue = true; const ev = { type: tipo, target, stopPropagation: () => { sigue = false; } }; for (const c of [true, false]) for (const o of oyentes) if (o.t === tipo && o.c === c && sigue) o.f(ev); };
  const P = { w, on: w._on, lanzar, pintadas: () => pintadas,
    f: () => { const { lineas, ...x } = plano(w._on.f); return x; },
    cambiar: (id, value) => lanzar('change', { id, value, type: /desde|hasta/.test(id) ? 'date' : 'select-one', dataset: {}, isConnected: true }),
    mes: (m, checked = true) => lanzar('change', { dataset: { onMes: m }, checked, type: 'checkbox' }),
    ir: (s, c) => { if (c && c !== w._on.canal) w.onCambiarCanal(c, true); w._on.seccion = s; w._onAnioValido(); }, // lo mismo que hace el menú
    sumas: () => { const A = w.onAgregar(w.onFiltrarFlujo(w._onFilas(), w._on.f), w._on.canal); return [A.i, A.a, A.b]; },
    correr: () => { for (let i = 0; i < esperas.length; i++) if (esperas[i]) { const x = esperas[i]; esperas[i] = null; x.f(); } } };
  return P;
}
const filtro = (x) => Object.assign({ anio: '2026', meses: [], dia: '', desde: '', hasta: '' }, x);
const total = (filas, cual) => filas.filter(cual).reduce((t, x) => { const n = x.length - 3; return [t[0] + x[n], t[1] + x[n + 1], t[2] + x[n + 2]]; }, [0, 0, 0]);
const tarjetas = (h) => [...h.matchAll(/on-kpi-val[^>]*>([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].reduce((o, m) => Object.assign(o, { [m[2]]: m[1] }), {});
const chats = CHATS.map(([d, , r, a]) => [d, r, a, r - a]);

// Lo que se ve en cada sección, con cada indicador abierto.
const VISTAS = {
  ORLANT: [['inbound', 'call', [null, 'n20', 'aht', 'asa', 'pb', 'mot', 'talk', 'ina', 'asi']], ['inbound', 'wpp', [null, 'mot', 'pb', 'asa']], ['servicio', 'call', [null]], ['outbound', 'call', [null]], ['outbound', 'wpp', [null]], ['agendas', 'call', [null]]],
  MOBILIZE: [['inbound', 'call', [null, 'n20', 'aht', 'asa', 'pb', 'ef', 'fcr']]], INFONDO: [['inbound', 'call', [null, 'n20', 'aht', 'asa', 'pb', 'det']]], 'CLINICA BIVETT': [['inbound', 'call', [null, 'n20', 'aht', 'asa', 'pb', 'det']]],
};
function pintar(P, seccion, metrica) {
  P.on.metrica = metrica; const w = P.w;
  return seccion === 'servicio' ? w.onServicioHtml() : seccion === 'outbound' ? w.onSalidaHtml() : seccion === 'agendas' ? w.onRapidosHtml(true) + w.onAgendasHtml() : w.onCanalesHtml() + w.onInboundHtml();
}
// Lo único que puede ser distinto sin rango: los días que deja elegir el calendario y la opción «Todos» de Año (y los id al azar de los degradados).
const comparable = (h) => h.replace(/ min="[^"]*" max="[^"]*"/g, '').replace(/<option value="todos">Todos<\/option>/g, '').replace(/(id="|url\(#)sv[a-z0-9]+/g, '$1sv');

function iguales(a, b, msg) { // las dos pantallas; si difieren, dice dónde
  if (a === b) return;
  let i = 0; while (a[i] === b[i]) i++;
  assert.fail(msg + ': «' + a.slice(Math.max(0, i - 60), i + 60) + '» en vez de «' + b.slice(Math.max(0, i - 60), i + 60) + '»');
}

// Lo que se elige sin tocar Desde ni Hasta: cada año, cada mes, dos salteados, todos, y un día de cada mes.
function sinRango(P) {
  const pasos = [() => {}];
  for (const a of ['2025', '2026']) pasos.push(() => P.cambiar('on-anio', a), () => P.mes('__todos'), () => P.cambiar('on-dia', '10'), () => P.cambiar('on-dia', ''));
  for (const m of ['2026-09', '2026-10', '2026-11', '2026-12']) {
    pasos.push(() => { P.mes('__todos'); P.mes(m); });
    const d = DIAS.find((x) => x[0].startsWith(m))[0]; pasos.push(() => P.cambiar('on-dia', d), () => P.cambiar('on-dia', ''));
  }
  pasos.push(() => { P.mes('__todos'); P.mes('2026-10'); P.mes('2026-12'); }, () => P.mes('2026-10', false));
  return pasos;
}

function comprobar(c, titulo, extra) {
  test(titulo, () => {
    const filas = FILAS[c], P = abrir({ campana: c }), w = P.w;
    const cuadra = (cual, msg) => {
      assert.deepEqual(P.sumas(), total(filas, cual), msg);
      const T = tarjetas(pintar(P, 'inbound', null)), i = Object.keys(T).find((n) => /recibidas|ingresadas/i.test(n)); assert.equal(num(T[i]), total(filas, cual)[0], msg + ' (en la tarjeta)');
    };
    assert.deepEqual(P.f(), filtro({ meses: ['2026-12'] }), 'abre en el último mes'); cuadra((x) => x[0] >= '2026-12', 'diciembre');
    P.cambiar('on-desde', '2026-12-05'); assert.deepEqual(P.f(), filtro({ meses: ['2026-12'], desde: '2026-12-05' }), 'dentro del mes elegido, el mes sigue'); cuadra((x) => x[0] >= '2026-12-05', 'desde el 5');
    // El caso de la falla: un rango de otro mes con diciembre todavía elegido.
    P.cambiar('on-desde', '2026-09-10'); assert.deepEqual(P.f(), filtro({ desde: '2026-09-10' })); cuadra((x) => x[0] >= '2026-09-10', 'desde septiembre');
    P.cambiar('on-hasta', '2026-10-05'); cuadra((x) => x[0] >= '2026-09-10' && x[0] <= '2026-10-05', 'septiembre a octubre'); assert.equal(w._onPeriodoTxt(), 'Desde 10/09/2026 hasta 05/10/2026');
    P.mes('2026-11'); assert.deepEqual(P.f(), filtro({ meses: ['2026-11'] }), 'el mes elegido después se ve completo'); cuadra((x) => x[0].startsWith('2026-11'), 'noviembre');
    P.cambiar('on-desde', '2026-11-01'); P.cambiar('on-dia', '2026-11-20'); assert.deepEqual(P.f(), filtro({ meses: ['2026-11'], dia: '2026-11-20' }), 'el día quita el rango'); cuadra((x) => x[0] === '2026-11-20', 'un día');
    P.cambiar('on-hasta', '2026-10-28'); assert.deepEqual(P.f(), filtro({ hasta: '2026-10-28' }), 'y la fecha quita el día'); cuadra((x) => x[0] > '2026' && x[0] <= '2026-10-28', 'hasta octubre');
    P.cambiar('on-desde', '2026-12-01'); assert.deepEqual(P.f(), filtro({ desde: '2026-12-01' }), 'Desde después de Hasta: queda la última');
    P.cambiar('on-desde', '2025-12-15'); assert.deepEqual(P.f(), filtro({ anio: 'todos', desde: '2025-12-15' }), 'una fecha de otro año abre el año');
    P.cambiar('on-hasta', '2026-10-05'); cuadra((x) => x[0] >= '2025-12-15' && x[0] <= '2026-10-05', 'un rango que cruza diciembre y enero');
    P.cambiar('on-anio', 'todos'); assert.deepEqual(P.f(), filtro({ anio: 'todos' })); cuadra(() => true, 'los dos años');
    P.lanzar('click', { closest: (s) => (/data-on-accion/.test(s) ? { dataset: { onAccion: 'limpiar' } } : null) });
    assert.deepEqual(/id="on-desde"[^>]*min="([^"]*)" max="([^"]*)"/.exec(w.onFiltrosHtml()).slice(1), ['2025-11-10', '2026-12-22'], 'el calendario deja elegir cualquier día con datos');
    if (extra) extra();

    // Sin rango, igual que antes: la misma pantalla con cada año, mes y día.
    for (const [seccion, canal, metricas] of VISTAS[c]) {
      const A = abrir({ campana: c, seccion, canal }), B = abrir({ campana: c, seccion, canal, sin: true }), a = sinRango(A), b = sinRango(B); let n = 0;
      assert.ok(A.w.onFicha().fechasLibres && !B.w.onFicha().fechasLibres);
      for (let i = 0; i < a.length; i++) {
        a[i](); b[i](); assert.deepEqual(A.f(), B.f(), seccion + ' ' + canal + ', paso ' + i);
        for (const m of metricas) { const h = comparable(pintar(A, seccion, m)); assert.ok(h.length > 500); iguales(h, comparable(pintar(B, seccion, m)), seccion + ' ' + canal + ' ' + m + ', paso ' + i); n++; }
      }
      assert.ok(n >= 23);
    }
  });
}

comprobar('ORLANT', 'ORLANT: el rango no se cruza con el mes, las cifras cuadran con la base y, sin rango, nada cambia');
comprobar('MOBILIZE', 'MOBILIZE: el rango no se cruza con el mes, las cifras cuadran con la base (también Eficacia y One & Done) y, sin rango, nada cambia', () => {
  const P = abrir({ campana: 'MOBILIZE' }), w = P.w; P.cambiar('on-desde', '2026-09-10'); P.cambiar('on-hasta', '2026-10-05');
  const en = (d) => d >= '2026-09-10' && d <= '2026-10-05', E = db.prepare("SELECT substr(fecha, 1, 10) d, tipificacion t FROM tipificaciones WHERE campana = 'MOBILIZE' AND tipoInteraccion = 'inbound'").all().filter((x) => en(x.d));
  assert.equal(suma(plano(w.omEficacia(P.on.datos, P.on.f)).map((m) => m.contestadas)), E.length);
  const Q = db.prepare("SELECT substr(fecha, 1, 10) d, q3 FROM encuestas WHERE campana = 'MOBILIZE'").all().filter((x) => en(x.d));
  assert.deepEqual(plano(w.omFcr(P.on.datos, P.on.f)).reduce((t, m) => [t[0] + m.total, t[1] + m.si], [0, 0]), [Q.length, Q.filter((x) => Number(x.q3) === 1).length]);
});
for (const [c, nombre] of [['INFONDO', 'Infondo'], ['CLINICA BIVETT', 'Clínica Bivett']]) {
  comprobar(c, nombre + ': el rango no se cruza con el mes, las cifras cuadran con la base (también «Detalle por día») y, sin rango, nada cambia', () => {
    const P = abrir({ campana: c }), w = P.w; P.cambiar('on-desde', '2026-09-10'); P.cambiar('on-hasta', '2026-10-28');
    const h = w._onVistaDetalle(); assert.equal(h.sub, 'Desde 10/09/2026 hasta 28/10/2026');
    assert.equal((h.cuerpo.match(/<tr>?<th scope="row">|<tr[^>]*><th scope="row">/g) || []).length >= 3, true); for (const d of ['120', '88', '47']) assert.match(h.cuerpo, new RegExp('>' + d + '<'));
  });
}

test('ORLANT, las demás secciones: WhatsApp, Servicio Inbound, Outbound, Agendas e Inasistencia responden al rango y a «Todos» en Año', () => {
  const P = abrir(), w = P.w;
  P.ir('inbound', 'wpp'); P.cambiar('on-desde', '2026-10-01'); P.cambiar('on-hasta', '2026-10-31');
  assert.deepEqual(P.sumas(), total(chats, (x) => x[0].startsWith('2026-10')));
  // Un mes con rango que no existe en el otro canal: se quita el mes y también su rango; si no, el tablero quedaba sin datos.
  P.ir('inbound', 'call'); P.cambiar('on-desde', ''); P.cambiar('on-hasta', ''); P.mes('2026-11'); P.cambiar('on-desde', '2026-11-02'); P.cambiar('on-hasta', '2026-11-25');
  P.ir('inbound', 'wpp'); assert.deepEqual(P.f(), filtro({ meses: ['2026-12'] })); assert.deepEqual(P.sumas(), total(chats, (x) => x[0].startsWith('2026-12')));
  P.ir('servicio', 'call'); P.cambiar('on-desde', '2025-12-31'); P.cambiar('on-hasta', '2026-09-10'); assert.equal(P.f().anio, 'todos');
  const cruza = total(FILAS.ORLANT, (x) => x[0] >= '2025-12-31' && x[0] <= '2026-09-10');
  assert.equal(num(tarjetas(w.onServicioHtml())['Número de llamadas']), cruza[0]);
  P.ir('outbound'); assert.equal(num(tarjetas(w.onSalidaHtml())['Llamadas realizadas']), 3 + 4, 'la salida del 31/12/2025 y la del 10/09/2026');
  // Inasistencia: por mes, con los meses del rango; el título ya no dice «todos» como si fuera un año.
  P.ir('inbound'); let I = w.onInaHtml(true); assert.match(I.cuerpo, /Estado T · por mes(?! de)/); assert.match(I.cuerpo, />90</); assert.doesNotMatch(I.cuerpo, /de todos/);
  P.cambiar('on-hasta', '2026-01-31'); P.cambiar('on-desde', '2026-01-01'); I = w.onInaHtml(false); assert.match(I.cuerpo, /No hay citas desde 01\/01\/2026 hasta 31\/01\/2026 en la base/);
  P.cambiar('on-anio', '2026'); assert.match(w.onInaHtml(true).cuerpo, /por mes de 2026/);
  // Agendas: con «Todos» en Año, las de los dos años.
  P.cambiar('on-anio', 'todos'); P.ir('agendas'); let g = w.onAgendasHtml(); assert.match(g, /todos los meses/); assert.match(g, new RegExp('>' + suma(AGD.map((x) => x[1])) + '<'));
  P.ir('inbound'); P.cambiar('on-anio', '2026'); P.ir('agendas'); g = w.onAgendasHtml(); assert.match(g, / · 2026 · /); assert.match(g, new RegExp('>' + suma(AGD.slice(1).map((x) => x[1])) + '<'));
});

test('una fecha escrita con el teclado espera a que se termine; con el calendario es al instante', () => {
  for (const campana of Object.keys(TABLEROS)) {
    const P = abrir({ campana }), t = { id: 'on-desde', type: 'date', value: '', dataset: {}, isConnected: true, dispatchEvent(ev) { P.lanzar(ev.type, t); } };
    const tecla = (v) => { P.lanzar('keydown', t); t.value = v; P.lanzar('change', t); };
    tecla('0002-10-05'); tecla('0202-10-05'); tecla('2026-10-05'); assert.equal(P.f().desde, '', campana); assert.equal(P.pintadas(), 0, 'no se vuelve a pintar a mitad');
    P.correr(); assert.deepEqual([P.f().desde, P.f().meses, P.pintadas()], ['2026-10-05', [], 1], campana);
    tecla('0002-10-05'); P.correr(); assert.equal(P.f().desde, '2026-10-05', 'un año a medias nunca se aplica');
    const Q = abrir({ campana }); Q.cambiar('on-hasta', '2026-10-28'); assert.deepEqual([Q.f().hasta, Q.pintadas()], ['2026-10-28', 1], 'sin teclas de por medio, al instante');
  }
});

test('Hospital La María no cambia (está en pausa): sus dos sedes no llevan el arreglo', () => {
  const w = abrir().w, con = Object.keys(w.ON_CAMPANAS).filter((c) => w.ON_CAMPANAS[c].fechasLibres);
  assert.deepEqual(con.sort(), ['CLINICA AURORA', 'CLINICA BIVETT', 'INFONDO', 'MOBILIZE', 'ORLANT']);
  assert.deepEqual(Object.keys(w.ON_CAMPANAS).filter((c) => !con.includes(c)), ['HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']);
});
