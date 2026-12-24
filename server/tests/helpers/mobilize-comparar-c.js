// mobilize-comparar-c.js — MOBILIZE nuevo, parte 3 (24/12/2026, docs/plan-mobilize-nuevo.md): Tipificación y Encuesta, tablero de siempre contra tablero
// nuevo. Usa la página mínima de mobilize-comparar.js (sin cambiarla) y le suma el código REAL de estas dos secciones. Las cifras salen de lo que
// dibuja cada uno. Con datos inventados, en mobilize-nuevo-parte-c-24dic.test.js; también sirve para comparar con los de producción sin guardar nada.
//   const X = comparadorC({ pedir, periodos });   pedir(ruta) -> lo que responde esa ruta GET; periodos: los meses del tablero de siempre
//   await X.viejaTipificacion(f) / X.nuevaTipificacion(f)   f: { meses, agente, skill, tipo }
//   await X.viejaEncuesta(f) / X.nuevaEncuesta(f)           f: { meses, skill, agente, vista: 'nps' }
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const comparador = require('./mobilize-comparar');
const { texto, limpio, num, plano } = comparador;

const JS = path.join(__dirname, '..', '..', '..', 'public', 'js'), C = 'MOBILIZE';
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8').replace(/\r\n/g, '\n');
// La ficha del panel «Tipificación» de MOBILIZE (dashboard-config-seed.js).
const PANEL_TIPIF = { tipo: 'tipificacion_panel', titulo: 'Tipificación', campana: C, soloCanal: 'LLAMADAS', mostrarFiltroTipo: true, mostrarTablaDetalle: true, mostrarTarjetasSalida: true };

module.exports = function comparadorC({ pedir, periodos, panel = PANEL_TIPIF }) {
  const X = comparador({ pedir, panel: { tipo: 'trafico_combo', campana: C }, periodos }), { V, N, listo } = X;
  for (const p of [V, N]) for (const f of ['calidad-encuestas-logic.js', 'encuesta-monitoreo.js']) vm.runInContext(leer(f), p.w, { filename: f });
  vm.runInContext(leer('tipificacion.js'), V.w, { filename: 'tipificacion.js' });
  vm.runInContext(leer('orlant-nuevo-mobilize-encuesta.js'), N.w, { filename: 'orlant-nuevo-mobilize-encuesta.js' });
  V.w.verObsBotonHtml = N.w.verObsBotonHtml = (t) => (t ? 'Ver observación' : '—'); V.w.calEstadoHtml = N.w.calEstadoHtml = (c) => c;
  // Exportar del tablero de siempre: sus dos funciones, y el aviso de un mes sin datos, sacadas de dashboard-generic.js.
  const dg = leer('dashboard-generic.js'), una = (n) => { const i = dg.search(new RegExp('^(async )?function ' + n + '\\(', 'm')); if (i < 0) throw new Error(n); return dg.slice(i, dg.indexOf('\n}\n', i) + 3); };
  vm.runInContext(una('_gdExportarEncuesta') + una('_gdExportarTipificacion') + una('_gdAvisoSinDatosMesHtml'), V.w); V.w._gdMesLargo = V.w.mesNombreLargo;

  const hojas = (l) => Object.fromEntries(plano(l).map((h) => [h.titulo, h.filas]));
  const celdas = (h) => [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => texto(c[1])));
  const globos = (h) => [...h.matchAll(/data-tip="([^"]*)"/g)].map((m) => plano(N.w.ocLeerGlobo(limpio(m[1]))));
  function limpiar(f) {
    for (const k of Object.keys(V.els)) delete V.els[k]; for (const k of Object.keys(V.charts)) delete V.charts[k];
    V.w._gd.periodos = periodos.slice(); V.w._gd.mesesSel = f.meses.slice();
    for (const k of ['_tipificacionOpciones', '_tipificacionEstadoCompartido', '_tipificacionEstadoCanal', '_tipificacionMesSincronizado', '_tipificacionSinDatosMesGlobal', '_tipificacionMesesTarjetas', '_encuestaOpciones', '_encuestaEstado', '_encuestaMesSincronizado', '_encuestaUltimo', '_encuestaVistaQ1', '_encuestaDatosQ1']) V.w[k] = {};
  }
  // La sección del nuevo, sin pantalla: sus opciones, sus consultas, su dibujo y sus hojas de Exportar.
  async function seccion(tipo, f) {
    N.w.onUsarCampana(C); const T = N.w.OA_TIPOS[tipo], s = Object.assign({ tipo }, T.estado()); s.filas = await T.pedir(C);
    Object.assign(s.f, { meses: f.meses.slice(), skill: f.skill || '', agente: f.agente || '', tipo: f.tipo || '' }); if (f.vista) s.vista = f.vista;
    const filtros = N.w.oaFiltrosHtml(s), rutas = plano(T.rutas(s)), datos = await Promise.all(rutas.map((u) => N.w.apiRequest('GET', u))), html = T.dibujar(s, datos); s.c.q.datos = datos;
    return { s, filtros, rutas, html, hojas: hojas(N.w.OC_HOJAS[tipo](s)) };
  }

  // ── Tipificación ── -> { tarjetas: [[nombre, cifra]], lista: [[tipificación, cantidad, %]] (de mayor a menor), total, hojas } o { vacio: true }
  async function viejaTipificacion(f) {
    limpiar(f); await V.w._tipificacionRenderPanel(panel, 0); await listo();
    if (/Sin datos de Tipificación/.test(V.el('gd-p0').innerHTML)) return { vacio: true };
    if (f.agente || f.skill || f.tipo) { for (const k of ['agente', 'skill', 'tipo']) V.el('tipif-f-' + k + '-0-LLAMADAS').value = f[k] || ''; await V.w._tipificacionAplicarFiltroCanal(0, 'LLAMADAS'); await listo(); }
    const kv = [...V.el('tipif-salida-0-LLAMADAS').innerHTML.matchAll(/<div class="kv">([^<]*)<\/div><div class="kl">([^<]*)</g)].map((m) => [texto(m[2]), num(m[1])]);
    const lista = celdas(V.el('tipif-tabla-0-LLAMADAS').innerHTML).slice(1), c = V.charts['tipif-c-0-LLAMADAS'];
    return { tarjetas: kv, lista, total: c && lista.length ? c.data.datasets[0].verDatosTodas.total : 0, hojas: hojas(await V.w._gdExportarTipificacion(panel, 0)) };
  }
  async function nuevaTipificacion(f) {
    const r = await seccion('tipllam', f); if (/Sin datos de Tipificación/.test(r.html)) return Object.assign(r, { vacio: true });
    const kv = [...r.html.matchAll(/on-kpi-val">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [texto(m[2]), num(m[1])]);
    const fila = /<(?:div class="on-mot-row(?: on-mot-sub)?"[^>]*)><i[^>]*><\/i><span>([^<]*)<\/span><span class="on-mot-n">([^<]*)<\/span><span class="on-mot-p">([^<]*)</g;
    const lista = [...r.html.matchAll(fila)].map((m) => [texto(m[1]), texto(m[2]), texto(m[3])]), t = /on-mot-total"><i><\/i><span>Total<\/span><span class="on-mot-n">([^<]*)</.exec(r.html);
    return Object.assign(r, { tarjetas: kv, lista, total: t ? num(t[1]) : 0 });
  }

  // ── Encuesta ── -> { total, preguntas: { q1: { valores: { '0': n… }, pie, nps, pct } … }, comentarios: [filas], hojas } o { vacio: true }
  async function viejaEncuesta(f) {
    limpiar(f); if (f.vista) V.w._encuestaVistaQ1[0] = f.vista; await V.w._encuestaRenderPanel({ tipo: 'encuesta_panel', campana: C }, 0); await listo();
    if (/Sin datos de Encuesta/.test(V.el('gd-p0').innerHTML)) return { vacio: true };
    if (f.skill || f.agente) { const E = V.w._encuestaEstado[C]; Object.assign(E, { skill: f.skill || '', agente: f.agente || '' }); await V.w._encuestaRenderContenido(C, 0); await listo(); }
    const preguntas = {};
    for (const q of ['q1', 'q2', 'q3', 'q4']) {
      const c = V.charts['enc-c-' + q + '-0'], d = c.data.datasets[0], v = Object.fromEntries(plano(c.data.labels).map((l, i) => [l, plano(d.data)[i]]));
      preguntas[q] = { valores: v, pct: /%/.test(d.label), pie: texto(V.el('enc-pie-' + q + '-0').textContent) };
      if (q === 'q1') preguntas[q].nps = texto(V.el('enc-nps-0').innerHTML);
    }
    return { total: texto(V.el('enc-total-0').textContent), preguntas, comentarios: celdas(V.el('enc-comentarios-0').innerHTML), monitoreo: (V.el('gd-p0').innerHTML.match(/enc-mon-btn/g) || []).length, hojas: hojas(V.w._gdExportarEncuesta({ campana: C }, 0)), estado: plano(V.w._encuestaEstado[C]) };
  }
  async function nuevaEncuesta(f) {
    const r = await seccion('encuesta', f); if (/Sin datos de Encuesta/.test(r.html)) return Object.assign(r, { vacio: true });
    const preguntas = {}, dibujos = {};
    for (const [, q, h] of r.html.matchAll(/data-om-q="(q\d)">([\s\S]*?)(?=<div class="on-card on-chart-card on-om-pregunta"|<div class="on-card"><div class="on-cardh"><h3>Comentarios|$)/g)) {
      const g = globos(h), v = {}, pct = g.some((x) => x.v.length > 1); dibujos[q] = h;
      for (const x of g) v[x.t.replace(/^Respuesta /, '')] = num(x.v[0][1]) || 0;
      preguntas[q] = { valores: v, pct, pie: texto(/<p class="on-om-pie">([\s\S]*?)<\/p>/.exec(h)[1]) }; if (q === 'q1') preguntas[q].nps = texto(/aria-live="polite">([\s\S]*?)<\/div><\/div>/.exec(h)[1]);
    }
    const n = /on-om-enc-n">([\s\S]*?)<\/p>/.exec(r.html), i = r.html.indexOf('<h3>Comentarios');
    return Object.assign(r, { total: texto(n[1]), preguntas, dibujos, comentarios: i < 0 ? [] : celdas(r.html.slice(i)), monitoreo: (r.html.match(/data-om-mon="/g) || []).length });
  }
  return Object.assign(X, { viejaTipificacion, nuevaTipificacion, viejaEncuesta, nuevaEncuesta, seccionC: seccion });
};
Object.assign(module.exports, { texto, limpio, num, plano, PANEL_TIPIF });
