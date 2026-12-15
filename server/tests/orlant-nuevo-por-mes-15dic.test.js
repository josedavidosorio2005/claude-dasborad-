// orlant-nuevo-por-mes-15dic.test.js — ORLANT nuevo, «Tráfico Inbound» (pedido del usuario del 15/12/2026): el selector
// «Por día / Por mes» de Outbound, igual, en las gráficas de Inbound que muestran series en el tiempo (flujo, cada indicador,
// Talk, chats al mismo tiempo y No conectadas). Uno solo para toda la pestaña. Por mes, cada cifra sale de todas las filas
// del mes con la fórmula del día. Datos SIEMPRE inventados.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
for (const f of ['orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo.js']) vm.runInThisContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), { filename: f });
const L = require(path.join(PUB, 'js', 'orlant-nuevo-logic.js'));
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');

const SK = ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES'];
const WA = 'WHATSAPP ORLANT 3P';
// 3 días de octubre y 2 de noviembre; recibidas distintas cada día para que un promedio de días no dé lo mismo que el ponderado.
const DIAS = ['2026-10-29', '2026-10-30', '2026-10-31', '2026-11-02', '2026-11-03'];
function datos() {
  const call = [], wpp = [], mot = [];
  DIAS.forEach((d, j) => SK.forEach((s, k) => {
    call.push({ s, d, i: 100 + 50 * j + k, a: 90 + 40 * j, b: 10 + j, n10: 70, n20: 60 + 8 * j, n30: 85, asa: 20 + j, ata: 30, aht: 200 + 10 * j });
    mot.push([s, d, 'INFORMACION_EPS', 10, 10, 1000 + 100 * j]);
  }));
  DIAS.forEach((d, j) => wpp.push({ s: WA, d, i: 40 + j, a: 38 + j, b: 2, n10: null, n20: null, n30: null, asa: null, ata: null, aht: null }));
  // No conectadas: [día, asesor, resultado, n, segundos de timbre, n con timbre]; salida.call: [día, tipificación, manual, campaña, seg].
  const salida = { call: DIAS.map((d) => [d, 'BUZON', 40, 0, 400]), wpp: [], tmo: [], sim: null,
    nc: { a: ['ANA PRUEBA'], r: DIAS.map((d, j) => [d, 0, 'CANCEL', 5 + j, 50, 5 + j]), t: [] } };
  return { campana: 'ORLANT', call, mot, ocu: [], agd: [], wpp, wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [], chatsInfo: { total: 0, sinCola: 0 }, ocw: [],
    agx: { sede: [], esp: [], ent: [] }, ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [], salida };
}
/* eslint-disable no-undef */
const abrir = (canal) => {
  Object.assign(_on, { seccion: 'inbound', canal: canal || 'call', metrica: null, mes: false, porLinea: true, unidad: 'p' });
  _on.sal = { met: null, mes: false };
  onIniciar(datos());
  _on.f.anio = '2026'; _on.f.meses = []; _on.f.lineas = _on.skills.slice();
};
const tips = (h) => (h.match(/data-tip="[^"]*"/g) || []).length;
const presionado = (h, v) => new RegExp('data-on-per="' + v + '" class="on" aria-pressed="true"').test(h);

test('lógica: por mes, cada indicador sale de las filas del mes con la fórmula del día (nunca promedio de días)', () => {
  const d = datos(), f = { lineas: SK, anio: '2026', meses: [], dia: '', desde: '', hasta: '' };
  const dia = L.onSerieMetrica('i', d, f, false, 'p', 'call');
  assert.deepEqual(dia.dias, DIAS, 'sin «porMes» sigue por día');
  const mes = L.onSerieMetrica('i', d, f, false, 'p', 'call', true);
  assert.deepEqual(mes.dias, ['2026-10', '2026-11']);
  const suma = (pre) => d.call.filter((r) => r.d.startsWith(pre)).reduce((t, r) => t + r.i, 0);
  assert.deepEqual(mes.grupos[0].valores, [suma('2026-10'), suma('2026-11')]);
  // NS 20 s ponderado por recibidas sobre todo el mes.
  const oct = d.call.filter((r) => r.d.startsWith('2026-10'));
  const ns = oct.reduce((t, r) => t + r.n20 * r.i, 0) / oct.reduce((t, r) => t + r.i, 0);
  assert.equal(L.onSerieMetrica('n20', d, f, false, 'p', 'call', true).grupos[0].valores[0], ns);
  const diasOct = L.onSerieMetrica('n20', d, f, false, 'p', 'call').grupos[0].valores.slice(0, 3);
  assert.notEqual(ns, diasOct.reduce((t, v) => t + v, 0) / 3, 'no es el promedio de los días');
  // Por línea: un grupo por skill, también por mes.
  const pl = L.onSerieMetrica('pb', d, f, true, 'n', 'call', true);
  assert.equal(pl.grupos.length, 3);
  assert.deepEqual(pl.grupos[0].valores, [d.call.filter((r) => r.s === SK[0] && r.d < '2026-11').reduce((t, r) => t + r.b, 0), d.call.filter((r) => r.s === SK[0] && r.d > '2026-11').reduce((t, r) => t + r.b, 0)]);
});

test('flujo de llamadas: «Por día / Por mes» con los botones de Outbound; por mes, una barra por mes con su total', () => {
  abrir();
  const h = onGraficaHtml();
  assert.match(h, /<span class="on-seg on-seg-v" role="group" aria-label="Agrupar"><button type="button" data-on-per="dia"/, 'los mismos botones «Agrupar» de Outbound');
  assert.ok(presionado(h, 'dia'), 'abre por día');
  assert.match(h, /Entrantes vs\. atendidas · por día · nivel de servicio 20 s/);
  assert.equal(tips(h), 5, 'un globo por día');
  _on.mes = true;
  const m = onGraficaHtml();
  assert.ok(presionado(m, 'mes'));
  assert.match(m, /Entrantes vs\. atendidas · por mes/);
  assert.match(m, /Flujo de llamadas por mes/);
  assert.equal(tips(m), 2, 'un globo por mes');
  const oct = datos().call.filter((r) => r.d < '2026-11').reduce((t, r) => t + r.i, 0);
  assert.ok(m.includes(svEsc('<b>Octubre 2026</b><br>')) || m.includes('Octubre 2026'), 'el globo dice el mes');
  assert.ok(m.includes('Entrantes: ' + onFmtN(oct)), 'el total de octubre: ' + oct);
  assert.ok(!/undefined|NaN/.test(m));
});

test('cada indicador: el selector va primero y la gráfica («Total» y «Por línea») agrupa por mes', () => {
  abrir();
  _on.metrica = 'i'; _on.porLinea = false;
  const h = onGraficaHtml();
  assert.match(h, /Llamadas recibidas por día/);
  assert.match(h, /<div class="on-cardh"><h3>[^<]*<\/h3> <small>[^<]*<\/small><span class="on-seg on-seg-v" role="group" aria-label="Agrupar">/, '«Agrupar» va primero, como en Outbound');
  _on.mes = true;
  const m = onGraficaHtml();
  assert.match(m, /Llamadas recibidas por mes/);
  assert.match(m, /Número de llamadas por mes/);
  assert.equal(tips(m), 2);
  _on.porLinea = true;
  const pl = onGraficaHtml();
  assert.equal((pl.match(/class="on-mpanel"/g) || []).length, 3, 'un panel por línea');
  assert.equal(tips(pl), 6, '2 meses × 3 líneas');
  for (const k of ['n20', 'pa', 'pb', 'aht', 'asa', 'tag', 'ase']) {
    _on.metrica = k;
    const g = onGraficaHtml();
    assert.ok(presionado(g, 'mes'), k);
    assert.ok(!/undefined|NaN/.test(g), k);
  }
  _on.metrica = null;
});

test('Talk: los botones «Por día / Por mes» reemplazan el interruptor', () => {
  abrir();
  _on.metrica = 'talk';
  const h = onGraficaHtml();
  assert.ok(!h.includes('data-on-talk') && !h.includes('class="on-sw"'), 'sin el interruptor de antes');
  assert.ok(presionado(h, 'dia'));
  assert.match(h, /CDR, llamadas inbound · por día/);
  assert.equal(tips(h), 5);
  _on.mes = true;
  const m = onGraficaHtml();
  assert.match(m, /CDR, llamadas inbound · por mes/);
  assert.equal(tips(m), 2);
  _on.metrica = null;
});

test('WhatsApp: el flujo y «Chats abiertos al mismo tiempo» usan el mismo selector, arriba como en Outbound', () => {
  abrir('wpp');
  _on.mes = true;
  const h = onGraficaHtml();
  assert.match(h, /Flujo de WhatsApp por mes/);
  assert.equal(tips(h), 2);
  _on.metrica = 'sim';
  _on.sim = { filas: DIAS.map((d, j) => [d, 'ANA PRUEBA', 3600 * (2 + j), 3600, 3 + j]), chats: DIAS.map((d) => [d, 4]) };
  _on.simClave = _onColasSim().join('|'); _on.simCargando = false; _on.simError = null;
  const s = onGraficaHtml();
  assert.ok(presionado(s, 'mes'), 'el mismo estado de toda la pestaña');
  assert.match(s, /<div class="on-cardh"><h3>Chats abiertos al mismo tiempo<\/h3> <small>[^<]*<\/small><span class="on-seg on-seg-v" role="group" aria-label="Agrupar">/, 'arriba, en el encabezado');
  assert.equal((s.match(/data-on-per=/g) || []).length, 2, 'una sola vez (2 botones)');
  assert.ok(!s.includes('data-on-sim'));
  _on.metrica = null;
});

test('No conectadas: en Inbound sigue al selector de Inbound; en Outbound, al de Outbound', () => {
  abrir();
  _on.mes = true;
  const v = onNcVista();
  assert.ok(v.controles.includes('data-on-per="mes" class="on"') && !v.controles.includes('data-on-salper'));
  assert.match(v.sub, /por mes/);
  _on.seccion = 'outbound';
  const o = onNcVista();
  assert.ok(o.controles.includes('data-on-salper="dia" class="on"') && !o.controles.includes('data-on-per'));
  assert.match(o.sub, /por día/);
});

test('pantalla: el clic en «Por día / Por mes» cambia el estado de Inbound; ya no quedan talkMes ni simMes', () => {
  assert.match(JS, /if \(ds\.onPer\) \{ _on\.mes = ds\.onPer === 'mes'; onRender\(\);/);
  assert.ok(!/talkMes|simMes|data-on-talk|data-on-sim\b/.test(JS));
});
