// aurora-tipificacion-sentido-28dic.test.js — Clínica Aurora en el tablero nuevo, Tipificación (pedido de Edwin, 28/12/2026): «Entrada o salida» va de
// primero y la lista de skills la sigue. De qué sentido es cada skill lo dice el servidor con la misma regla del filtro, así que la lista nunca ofrece uno
// que no tenga nada en ese sentido. Las cifras no cambian y Hospital La María, que usa el mismo componente, sigue como estaba. Datos inventados.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const AUR = 'CLINICA AURORA', HLM = 'HOSPITAL LA MARIA - CASTILLA', RANGO = '&desde=2026-10-01&hasta=2026-11-30';
let admin;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };
const opciones = (campana, canal) => get('/calidad/tipificacion/opciones?campana=' + encodeURIComponent(campana) + '&canal=' + canal);
const total = async (campana, canal, f) => (await get('/calidad/tipificacion/totales?campana=' + encodeURIComponent(campana) + '&canal=' + canal + RANGO + Object.entries(f).filter((x) => x[1]).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join(''))).porTipo.total;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,?,'x')");
  const LL = [['LINEA DE ENTRADA', 'inbound', '4009'], ['-', 'outbound_ma', ''], ['-', 'internalcall', '']];
  // Las colas como llegan: de la API, con su nombre; de una carga manual, «Skill <código>»; y una de salida sin su código.
  const WA = [['WHATSAPP', 'inbound', '4019'], ['Skill 4019', 'inbound', '4019'], ['CONFIRMACIONES WHATSAPP', 'inbound', '4062'], ['Skill 4062', 'inbound', ''], ['RECORDACIONES 3 DIAS', 'inbound', '4063'], ['WHATSAPP DE SALIDA', 'outbound_ma', '0']];
  for (const campana of [AUR, HLM]) for (let k = 0; k < 180; k++) {
    const d = (k % 2 ? '2026-10-' : '2026-11-') + String(1 + (k * 7) % 28).padStart(2, '0'), l = LL[k % LL.length], w = WA[k % WA.length];
    T.run(campana, 'LLAMADAS', 'ASESORA INVENTADA ' + (k % 3), d, 'MOTIVO ' + (k % 5), l[0], l[1], l[2]);
    if (campana === AUR) T.run(campana, 'WHATSAPP', 'ASESORA INVENTADA ' + (k % 3), d, 'MOTIVO ' + (k % 5), w[0], w[1], w[2]);
  }
});

test('de qué sentido es cada skill: la misma regla del filtro, sin perder ni inventar ninguno', async () => {
  const wa = await opciones(AUR, 'WHATSAPP'), ll = await opciones(AUR, 'LLAMADAS');
  assert.deepEqual(wa.skillsPorSentido, { entrada: ['Skill 4019', 'WHATSAPP'], salida: ['CONFIRMACIONES WHATSAPP', 'RECORDACIONES 3 DIAS', 'Skill 4062', 'WHATSAPP DE SALIDA'] });
  assert.deepEqual(ll.skillsPorSentido, { entrada: ['LINEA DE ENTRADA'], salida: ['LLAMADAS DE SALIDA'] });
  for (const [canal, op] of [['WHATSAPP', wa], ['LLAMADAS', ll]]) {
    // La lista completa es la de siempre, y cada skill sale en un sentido si y solo si ahí tiene registros.
    assert.deepEqual([...new Set([...op.skillsPorSentido.entrada, ...op.skillsPorSentido.salida])].sort(), op.skills.slice().sort(), canal);
    for (const sentido of ['entrada', 'salida']) {
      let suma = 0;
      for (const skill of op.skills) { const n = await total(AUR, canal, { skill, sentido }); suma += n; assert.equal(n > 0, op.skillsPorSentido[sentido].includes(skill), canal + ' ' + skill + ' ' + sentido); }
      assert.equal(suma, await total(AUR, canal, { sentido }), 'la suma de la lista es el total de ' + sentido + ' en ' + canal);
    }
    assert.equal(await total(AUR, canal, { sentido: 'entrada' }) + await total(AUR, canal, { sentido: 'salida' }), await total(AUR, canal, {}), canal);
  }
});

// La pantalla: los filtros de cada canal, con una página mínima.
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
function pagina(campana) {
  const nada = () => {}, e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const w = { console, setTimeout, clearTimeout, URLSearchParams, module: undefined, innerWidth: 1440, esc: e, currentUser: { rol: 'ADMIN' }, document: { getElementById: () => null, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, _gdUmbralPara: () => null };
  w.window = w; vm.createContext(w);
  for (const f of ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'texto-formato-logic.js', 'duplicados-exactos-logic.js', 'trafico-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js', 'lineas-internas-logic.js',
    'tipificacion-logic.js', 'total-trafico.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js',
    'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo-mobilize.js', 'orlant-nuevo-mobilize-mas.js', 'orlant-nuevo.js']) if (fs.existsSync(path.join(__dirname, '..', '..', 'public', 'js', f))) vm.runInContext(leer(f), w, { filename: f });
  w.onUsarCampana(campana);
  return w;
}
const filtros = (html, canal) => [...html.matchAll(new RegExp('<span>([^<]*)</span><select data-oa-tip="' + canal + '\\|(\\w+)">([\\s\\S]*?)</select>', 'g'))].map((m) => ({ nombre: m[1], k: m[2], opciones: valores(m[3]) }));
const valores = (html) => [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);

test('Clínica Aurora: «Entrada o salida» va de primero y la lista de skills la sigue; si el elegido no es de ese sentido, vuelve a «Todos»', async () => {
  const w = pagina(AUR), T = w.OA_TIPOS.tipif, op = { LLAMADAS: await opciones(AUR, 'LLAMADAS'), WHATSAPP: await opciones(AUR, 'WHATSAPP') };
  const s = Object.assign({ tipo: 'tipif', filas: { op }, f: Object.assign(w._oaFiltro(), { meses: ['2026-11'] }) }, T.estado());
  const html = w.oaTipificacionHtml(s);
  for (const c of ['LLAMADAS', 'WHATSAPP']) assert.deepEqual(filtros(html, c).map((x) => x.k), ['sentido', 'agente', 'skill'], c);
  assert.deepEqual(filtros(html, 'WHATSAPP')[2].opciones, [''].concat(op.WHATSAPP.skills), 'con «Todos», salen todos');
  // Una pantalla mínima: el desplegable de skills de cada canal y su recuadro.
  const pedidos = [], piezas = {}, el = { isConnected: true, querySelector: (q) => piezas[q] || (piezas[q] = { innerHTML: '', querySelectorAll: () => [], setAttribute() {} }) };
  w.apiRequest = (m, u) => { pedidos.push(decodeURIComponent(u)); return new Promise(() => {}); };
  const cambio = (canal, k, v) => T.cambio(s, { dataset: { oaTip: canal + '|' + k }, value: v }, el), lista = (canal) => valores(piezas['[data-oa-tip="' + canal + '|skill"]'].innerHTML);
  cambio('WHATSAPP', 'sentido', 'entrada'); assert.deepEqual(lista('WHATSAPP'), ['', 'Skill 4019', 'WHATSAPP']);
  assert.equal(piezas['[data-oa-tip="LLAMADAS|skill"]'], undefined, 'el otro canal no se toca');
  cambio('WHATSAPP', 'skill', 'WHATSAPP'); assert.match(pedidos.at(-1), /skill=WHATSAPP&sentido=entrada/);
  // El elegido no es de salida: vuelve a «Todos», y lo que se pide ya no lo lleva.
  cambio('WHATSAPP', 'sentido', 'salida'); assert.equal(s.c.WHATSAPP.skill, ''); assert.deepEqual(lista('WHATSAPP'), [''].concat(op.WHATSAPP.skillsPorSentido.salida));
  assert.match(pedidos.at(-1), /canal=WHATSAPP/); assert.match(pedidos.at(-1), /sentido=salida/); assert.doesNotMatch(pedidos.at(-1), /skill=/);
  // Con «Todos» vuelven todos y el elegido se queda.
  cambio('WHATSAPP', 'skill', 'CONFIRMACIONES WHATSAPP'); cambio('WHATSAPP', 'sentido', '');
  assert.equal(s.c.WHATSAPP.skill, 'CONFIRMACIONES WHATSAPP'); assert.deepEqual(lista('WHATSAPP'), [''].concat(op.WHATSAPP.skills));
  assert.match(piezas['[data-oa-tip="WHATSAPP|skill"]'].innerHTML, /value="CONFIRMACIONES WHATSAPP" selected/);
  // Al volver a pintar la sección con un sentido elegido, la lista ya sale corta; «Limpiar» la deja completa.
  cambio('LLAMADAS', 'sentido', 'salida'); assert.deepEqual(filtros(w.oaTipificacionHtml(s), 'LLAMADAS')[2].opciones, ['', 'LLAMADAS DE SALIDA']);
  T.limpiar(s); assert.deepEqual(filtros(w.oaTipificacionHtml(s), 'LLAMADAS')[2].opciones, [''].concat(op.LLAMADAS.skills));
  // Una respuesta guardada antes de esta versión no trae los sentidos: la lista sigue completa.
  delete op.LLAMADAS.skillsPorSentido; cambio('LLAMADAS', 'sentido', 'entrada'); assert.deepEqual(lista('LLAMADAS'), [''].concat(op.LLAMADAS.skills));
});

test('Hospital La María, con el mismo componente, sigue igual: el orden de sus filtros y la lista completa', async () => {
  const w = pagina(HLM), T = w.OA_TIPOS.tipif, op = { LLAMADAS: await opciones(HLM, 'LLAMADAS'), WHATSAPP: await opciones(HLM, 'WHATSAPP') };
  const s = Object.assign({ tipo: 'tipif', filas: { op }, f: Object.assign(w._oaFiltro(), { meses: [] }) }, T.estado()), tocados = [];
  assert.deepEqual(filtros(w.oaTipificacionHtml(s), 'LLAMADAS').map((x) => x.k), ['agente', 'skill', 'sentido']);
  w.apiRequest = () => new Promise(() => {});
  const el = { isConnected: true, querySelector: (q) => { tocados.push(q); return { innerHTML: '', querySelectorAll: () => [], setAttribute() {} }; } };
  s.c.LLAMADAS.skill = op.LLAMADAS.skills[0]; T.cambio(s, { dataset: { oaTip: 'LLAMADAS|sentido' }, value: 'salida' }, el);
  assert.equal(s.c.LLAMADAS.skill, op.LLAMADAS.skills[0]); assert.ok(!tocados.some((q) => /skill/.test(q)), 'su lista de skills no se vuelve a pintar');
  assert.deepEqual(filtros(w.oaTipificacionHtml(s), 'LLAMADAS')[1].opciones, [''].concat(op.LLAMADAS.skills));
});
