// mobilize-comparar.js — MOBILIZE, tablero de siempre contra tablero nuevo (24/12/2026, docs/plan-mobilize-nuevo.md). Corre el código REAL de los
// dos en una página mínima (vm), con los mismos datos y los mismos filtros, y devuelve lo que enseña cada uno con la misma forma. Lo usa
// mobilize-nuevo-24dic.test.js con datos inventados, y sirve para comparar con los de producción sin guardar nada.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8').replace(/\r\n/g, '\n');
const COMUN = ['texto-formato-logic.js', 'fecha-limites-logic.js', 'duplicados-exactos-logic.js', 'mes-global-logic.js', 'mes-nombre-logic.js', 'trafico-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js', 'lineas-internas-logic.js',
  'clasificacion-asesores-logic.js', 'tipificacion-logic.js', 'encuesta-logic.js', 'semaforo-logic.js', 'kpi-tarjeta-logic.js', 'calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js', 'calidad-asesor-logic.js',
  'graficas-lineas-logic.js', 'total-trafico.js', 'eficacia.js', 'encuesta.js'].filter((f) => fs.existsSync(path.join(JS, f)));
const NUEVO = ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js',
  'orlant-nuevo-aurora-gestion.js', 'orlant-nuevo-comun.js', 'orlant-nuevo-mobilize.js', 'orlant-nuevo.js'];
const CALIDAD = ['tipificacion.js', 'ver-observacion.js', 'calidad-panel.js'].filter((f) => fs.existsSync(path.join(JS, f)));
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {};
const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const limpio = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const texto = (s) => limpio(String(s).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const num = (t) => (/\d/.test(t) ? Number(String(t).replace(/[^\d,-]/g, '').replace(',', '.')) : null);
// «3:25», «12 s» o «1:05 min» en segundos.
const seg = (t) => { const m = /(\d+):(\d\d)/.exec(t), s = /(\d+) s$/.exec(t); return m ? m[1] * 60 + Number(m[2]) : s ? Number(s[1]) : null; };

function pagina(guiones, apiRequest, umbral) {
  const els = {}, charts = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', checked: false, options: [], clientWidth: 1100, dataset: {}, isConnected: true, style: {}, parentNode: { innerHTML: '' },
    classList: { toggle: nada, add: nada, contains: () => false }, setAttribute: nada, addEventListener: nada, insertAdjacentHTML: nada, querySelectorAll: () => [], querySelector: () => null });
  const o = () => ({ plugins: { datalabels: {} }, scales: { x: { ticks: {} }, y: { ticks: {} } } });
  const w = { console, setTimeout, clearTimeout, URLSearchParams, module: undefined, innerWidth: 1440, esc: e, escArg: (s) => "'" + e(s) + "'", apiRequest, currentUser: { rol: 'ADMIN' }, CAL_DB: {}, CAL_PLANTILLAS_TODAS: [], PC: ['#0a0', '#00a'], CG: '#0a0', CO: '#a60', CR: '#a00',
    location: { search: '', pathname: '/' }, history: { replaceState: nada }, document: { getElementById: el, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, gdGraficaHtml: (t, c) => t + c, _gdUmbralPara: umbral || (() => null),
    colorSerie: () => '#0a0', loBar: o, lo: o, agregarLineaMeta: nada, estiloBarraSecundaria: () => ({}), avisoPendienteHtml: (q, m) => m, avisoPendienteMesesHtml: () => '', showToast: nada, isFullAdmin: () => true,
    loPie: () => ({ plugins: {} }), loFmt: (x) => x, leyendaColorTexto: () => '#000', paletaColoresSinRepetir: (l) => l.map(() => '#000'), _caPill: (c) => c.t, _caPct: (n) => n + '%', _caTieneNo: (m) => Object.values(m.answers || {}).includes('NO') };
  w.window = w; vm.createContext(w);
  const ch = leer('charts.js'), ini = ch.indexOf('function gdFmtValor'); vm.runInContext(ch.slice(ini, ch.indexOf('\n}\n', ini) + 3), w);
  for (const f of [...COMUN, ...guiones]) vm.runInContext(leer(f), w, { filename: f });
  w._gd = { cliente: 'MOBILIZE', mesesSel: [], periodos: [], charts: {} }; w._gdMeses = () => w._gd.mesesSel; w._gdChart = (id, c) => { charts[id] = c; };
  return { w, el, els, charts };
}

// pedir(ruta) -> los datos de esa ruta GET; panel: la ficha de «Flujo de Llamadas» de MOBILIZE; umbral: la función de la pantalla «Umbrales».
module.exports = function comparador({ pedir, panel, periodos, umbral }) {
  const cache = new Map(); let espera = [];
  const api = (m, u) => { if (!cache.has(u)) cache.set(u, Promise.resolve(pedir(u))); const p = cache.get(u).then(plano); espera.push(p); return p; };
  const listo = async () => { while (espera.length) { const l = espera; espera = []; await Promise.all(l); for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); } };
  const V = pagina(['trafico.js', ...CALIDAD], api, umbral), N = pagina([...CALIDAD, ...NUEVO], api, umbral);
  const kv = (html, val) => Object.fromEntries([...html.matchAll(/<div class="kv">([^<]*)<\/div>\s*<div class="kl">([\s\S]*?)<\/div>/g)].map((m) => [texto(m[2]), (val || num)(m[1])]));
  const serie = (id, k) => { const c = V.charts[id]; if (!c) return null; const d = c.data.datasets.find((x) => x.label === k); return d ? Object.fromEntries(plano(c.data.labels).map((p, i) => [p, plano(d.data)[i]])) : null; };

  // Lo que enseña el tablero de siempre, abierto de cero con esos meses y, si vienen, con los filtros de su panel aplicados.
  async function siempre(f) {
    for (const k of Object.keys(V.els)) delete V.els[k]; for (const k of Object.keys(V.charts)) delete V.charts[k];
    for (const k of ['_traficoEstado', '_traficoMesSincronizado', '_traficoSinDatosMesGlobal', '_traficoSubtabActivo', '_traficoAgregadoActual']) V.w[k] = {};
    V.w._gd.periodos = periodos.slice(); V.w._gd.mesesSel = f.meses.slice();
    await V.w._traficoRenderPanel(panel, 0);
    const clave = Object.keys(V.w._traficoEstado)[0], E = V.w._traficoEstado[clave];
    V.el('tv-f-skill-0').value = f.linea || ''; V.el('tv-f-desde-0').value = f.desde || E.desde; V.el('tv-f-hasta-0').value = f.hasta || E.hasta; V.el('tv-f-gran-0').value = f.gran || 'dia';
    V.w._traficoAplicarFiltros(0); await listo();
    if (/Sin datos de Tráfico de Llamadas/.test(V.el('tv-content-0').innerHTML)) return { vacio: true };
    const r = { tarjetas: Object.assign(kv(V.el('tv-kpis-0').innerHTML), kv(V.el('tv-ef-res-0').innerHTML), kv(V.el('tv-fcr-0').innerHTML)), hojas: {} };
    delete r.tarjetas.Eficacia; Object.assign(r.tarjetas, kv(V.el('tv-ef-res-0').innerHTML));
    r.graficas = { i: serie('tv-canvas-0', panel.etiquetaTotal), a: serie('tv-canvas-0', 'Llamadas Contestadas'), pa: serie('tv-canvas-0', 'Nivel de Atención'), b: serie('tv-canvas-ab-0', 'Abandono'), pb: serie('tv-canvas-ab-0', '% Abandono'), aht: serie('tv-canvas-aht-0', 'AHT') };
    for (const [k, id] of [['asa', 'tv-canvas-asaata-0'], ['ata', 'tv-canvas-ata-0'], ['n20', 'tv-canvas-sl-0']]) { const c = V.charts[id]; r.graficas[k] = c ? serie(id, c.data.datasets[0].label) : null; }
    r.secciones = {};
    for (const s of ['sl', 'abandono', 'asaata', 'aht']) { V.w._traficoSubtabActivo[clave] = s; V.w._traficoRenderSubtabContent(0); await listo(); Object.assign(r.secciones, kv(V.el('tv-resumen-sec-0').innerHTML, (t) => (/:/.test(t) ? seg(t) : num(t)))); }
    r.eficacia = { texto: texto(V.el('tv-ef-kpi-0').innerHTML), nota: V.el('tv-ef-nota-0').textContent, meses: serie('tv-canvas-ef-0', 'Eficacia') };
    r.fcr = { texto: texto(V.el('tv-oad-kpi-0').innerHTML), q3: texto(V.el('tv-oad-q3-0').innerHTML), meses: serie('tv-canvas-oad-0', 'One & Done') };
    for (const [n, s] of [['Trafico', 'resumen'], ['Eficacia', 'eficacia'], ['One & Done', 'oneanddone']]) { V.w._traficoSubtabActivo[clave] = s; r.hojas[n] = plano(V.w._traficoDatosExport(0)); }
    return r;
  }

  // Lo que enseña el nuevo con esos mismos filtros. `datos`: lo que responde su ruta /datos.
  function nuevo(datos, f) {
    N.w.onUsarCampana('MOBILIZE'); const o = N.w._on;
    Object.assign(o, { canal: 'call', seccion: 'inbound', metrica: null, mes: f.gran === 'mes', skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {} }); Object.assign(o.f, { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' });
    N.w.onIniciar(datos); Object.assign(o.f, { meses: f.meses.slice(), desde: f.desde || '', hasta: f.hasta || '' }); if (f.linea) o.f.lineas = [f.linea];
    const html = N.w.onInboundHtml(), filas = N.w.onFiltrarFlujo(o.datos.call, o.f);
    if (!filas.length) return { vacio: true, html };
    const K = Object.fromEntries([...html.matchAll(/on-kpi-val">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [limpio(m[2]), limpio(m[1])])), P = N.w.onPorPeriodo(filas, o.mes), A = N.w.onAgregar(filas);
    const r = { html, titulos: Object.keys(K), textos: K, tarjetas: {}, graficas: {}, hojas: {} };
    for (const [de, a] of [['Llamadas ingresadas', 'Llamadas ingresadas'], ['Llamadas contestadas', 'Llamadas contestadas'], ['Llamadas abandonadas', 'Llamadas abandonadas'], ['Nivel de servicio (20 s)', 'Nivel de servicio (20 s)'], ['Nivel de atención', 'Nivel de atención'], ['Tasa de abandono', 'Tasa de abandono'], ['Eficacia', 'Eficacia'], ['Solución en primer contacto', 'Solución en primer contacto']]) r.tarjetas[a] = num(K[de]);
    for (const k of ['i', 'a', 'b', 'pa', 'pb', 'n20', 'asa', 'ata', 'aht']) r.graficas[k] = Object.fromEntries(P.map((x) => [x.k, x[k]]));
    const r2 = (n) => (n == null ? null : Math.round(n));
    r.secciones = { 'Nivel de servicio del periodo': r.tarjetas['Nivel de servicio (20 s)'], 'Llamadas abandonadas': r.tarjetas['Llamadas abandonadas'], '% Abandono del periodo': r.tarjetas['Tasa de abandono'], 'ASA promedio del periodo': seg(K.ASA), 'ATA promedio del periodo': seg(K.ATA), 'AHT promedio del periodo': seg(K['AHT (min)']) };
    r.exactas = { asa: r2(A.asa), ata: r2(A.ata), aht: r2(A.aht) };
    for (const k of ['ef', 'fcr']) { o.metrica = k; const v = N.w.omVista(k); r[k] = [v.titulo, v.sub, v.cuerpo, v.leyenda].filter(Boolean).join('\n'); r[k + 'Pantalla'] = N.w.onInboundHtml(); } o.metrica = null;
    for (const h of plano(N.w.OC_HOJAS.inbound())) r.hojas[h.titulo] = h.filas;
    return r;
  }
  // La pestaña Calidad en los dos, con los mismos monitoreos y plantillas: todas sus hojas (resumen, por mes, clasificación, por asesor, ítems y
  // llamadas con fallas). `f`: { meses, asesores (null = todos), plId (null = la principal) }.
  function calidad({ monitoreos, nuevos, plantillas }, f) {
    const C = 'MOBILIZE', hojas = (l) => Object.fromEntries(plano(l).map((h) => [h.titulo, h.filas]));
    V.w.CAL_PLANTILLAS_TODAS = plantillas; V.w._cmpGraficas = nada; V.w.CAL_DB[C] = { monitoreos }; V.w._gd.mesesSel = [];
    V.w._cmpFiltro = { [C]: { clave: 'todos', meses: f.meses, asesores: f.asesores, q: '' } }; V.w._cmpEstado = { [C]: f.plId }; V.w._cmpVerTodas = { [C]: true };
    V.w._cmpRender({ tipo: 'calidad_monitoreos_panel', campana: C, mesesPropios: true }, 2);
    N.w.onUsarCampana(C); Object.assign(N.w._on.cal, { datos: nuevos, plId: f.plId, meses: f.meses, asesores: f.asesores, verTodas: true }); const html = N.w.onCalidadHtml();
    return { siempre: hojas(V.w._cmpHojasExport(C)), nuevo: hojas(N.w.OC_HOJAS.calidad()), html };
  }
  return { V, N, siempre, nuevo, calidad, listo };
};
Object.assign(module.exports, { texto, limpio, num, seg, plano });
