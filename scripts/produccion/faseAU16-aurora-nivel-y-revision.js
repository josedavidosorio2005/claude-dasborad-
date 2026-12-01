// faseAU16-aurora-nivel-y-revision.js — Fase AU16 (usuario, 01/12/2026). Réplica «CLINICA AURORA PRUEBAS API»:
//  1. «Ejecutar ahora» del módulo whatsapp_nivel (skill_10) de noviembre de 2026 (una consulta; al primer error o 403 se
//     para y no se insiste). Con --sin-cargar solo hace la revisión.
//  2. Revisión SOLO LECTURA (GET) contra la Aurora real («CLINICA AURORA»), mes a mes (ago–dic): Flujo (recibidas,
//     contestadas, AHT y espera ponderados), Tráfico de WhatsApp, Nivel de servicio de WhatsApp, Tipificación de llamadas
//     y de WhatsApp, Salida y Total tráfico; último día con datos de cada una.
//  3. Recorre las pestañas del tablero de la réplica: errores de consola y avisos.
// Sesión del usuario en Brave; no guarda credenciales. Solo imprime números y fechas.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const REP = 'CLINICA AURORA PRUEBAS API';
const REAL = 'CLINICA AURORA';
const MESES = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const CARGAR = !process.argv.includes('--sin-cargar');

async function api(page, metodo, ruta, cuerpo) {
  return page.evaluate(async ({ metodo, ruta, cuerpo }) => {
    const r = await fetch(API_BASE + ruta, { method: metodo, credentials: 'same-origin', headers: apiHeaders(!!cuerpo), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { metodo, ruta, cuerpo });
}
const q = encodeURIComponent;
async function foto(page, campana) {
  const out = {};
  const m = (k) => (out[k] = out[k] || { llamadas: 0, contestadas: 0, ahtP: 0, espP: 0, n: 0, wa: 0, waCont: 0, nivel: null, tipLl: null, tipWa: null, salida: null, total: null });
  let ultFlujo = '', ultWa = '';
  for (const r of (await api(page, 'GET', '/calidad/nivel-servicio/diario?campana=' + q(campana))).body || []) {
    const k = String(r.fecha).slice(0, 7); if (!MESES.includes(k)) continue; const o = m(k);
    const c = Number(r.contestadas) || 0; o.llamadas += Number(r.totalLlamadas) || 0; o.contestadas += c;
    if (r.ahtSegundos != null) { o.ahtP += Number(r.ahtSegundos) * c; o.n += c; }
    if (r.waitTimeSegundos != null) o.espP += Number(r.waitTimeSegundos) * c;
    if (r.fecha > ultFlujo) ultFlujo = r.fecha;
  }
  for (const r of (await api(page, 'GET', '/calidad/trafico/whatsapp?campana=' + q(campana))).body || []) {
    const f = String(r.fechaInicio).slice(0, 10), k = f.slice(0, 7); if (!MESES.includes(k)) continue; const o = m(k);
    o.wa += Number(r.totalWhatsapp) || 0; o.waCont += Number(r.contestados) || 0; if (f > ultWa) ultWa = f;
  }
  for (const k of MESES) {
    const o = m(k);
    const t = (await api(page, 'GET', '/calidad/whatsapp-tiempos/resumen?campana=' + q(campana) + '&mes=' + k)).body;
    const tm = t && (t.porMes || []).find((x) => x.mes === k);
    o.nivel = tm ? tm.total + ' (0–3 min ' + ((tm.rangos || [])[0] || {}).pct + ' %)' : 0;
    const tl = (await api(page, 'GET', '/calidad/tipificacion/totales?campana=' + q(campana) + '&canal=LLAMADAS&mes=' + k)).body;
    const tw = (await api(page, 'GET', '/calidad/tipificacion/totales?campana=' + q(campana) + '&canal=WHATSAPP&mes=' + k)).body;
    o.tipLl = tl && tl.total !== undefined ? (typeof tl.total === 'object' ? tl.total.total : tl.total) : (tl && tl.porTipo ? tl.porTipo.total : null);
    o.tipWa = tw && tw.total !== undefined ? (typeof tw.total === 'object' ? tw.total.total : tw.total) : (tw && tw.porTipo ? tw.porTipo.total : null);
    const s = (await api(page, 'GET', '/calidad/tipificacion/resumen-salida?campana=' + q(campana) + '&mes=' + k)).body;
    o.salida = s ? s.total : null;
    o.aht = o.n ? Math.round(o.ahtP / o.n) : null; o.espera = o.n ? Math.round(o.espP / o.n) : null;
  }
  const tt = (await api(page, 'GET', '/calidad/total-trafico/mensual?campana=' + q(campana))).body;
  if (Array.isArray(tt)) for (const r of tt) if (out[r.mes]) out[r.mes].total = r.ingresados + ' ingresados (' + r.llamadasEntrada + ' ll + ' + r.whatsappEntrada + ' wa + ' + r.llamadasSalida + ' sal + wa sal ' + r.whatsappSalida + ')';
  return { meses: out, ultFlujo, ultWa };
}

(async () => {
  const BRAVE = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
  const browser = await chromium.launch(Object.assign({ headless: false }, fs.existsSync(BRAVE) ? { executablePath: BRAVE } : {}));
  const errores = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text().slice(0, 200)); });
    page.on('pageerror', (e) => errores.push('pageerror: ' + String(e.message).slice(0, 200)));
    await page.goto(BASE + '/');
    console.log('Inicia sesión como administrador en la ventana (10 min)...');
    const lim = Date.now() + 600000; let ok = false;
    while (Date.now() < lim) { if (await page.evaluate(() => (typeof authToken !== 'undefined' && authToken ? 1 : 0)).catch(() => 0)) { ok = true; break; } await page.waitForTimeout(3000); }
    if (!ok) throw new Error('Sin sesión');
    await page.waitForTimeout(2000); errores.length = 0;

    // 1. Nivel de servicio de WhatsApp de noviembre (skill_10).
    if (CARGAR) {
      const cuerpo = { campana: REP, mes: '2026-11', modulo: 'whatsapp_nivel' };
      let r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo);
      for (let i = 0; i < 40 && r.body && (r.body.codigo === 'ocupada' || r.body.codigo === 'espera'); i++) { await page.waitForTimeout(30000); r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo); }
      const b = r.body || {};
      console.log('CARGA nivel WA nov: HTTP ' + r.status + ' · ' + (b.estado || b.codigo) + ' · ' + (b.consultas || 0) + ' consultas · ' + String(b.detalle || b.error || '').slice(0, 400));
      if (r.status !== 200 || b.estado !== 'ok') console.log('Se para (no se insiste).');
    }

    // 2. Réplica contra la real.
    const rep = await foto(page, REP), real = await foto(page, REAL);
    console.log('ÚLTIMO DÍA · Flujo réplica ' + rep.ultFlujo + ' / real ' + real.ultFlujo + ' · Tráfico WA réplica ' + rep.ultWa + ' / real ' + real.ultWa);
    for (const k of MESES) {
      const a = rep.meses[k] || {}, b = real.meses[k] || {};
      console.log('== ' + k);
      console.log('  Flujo recibidas ' + a.llamadas + ' / ' + b.llamadas + ' · contestadas ' + a.contestadas + ' / ' + b.contestadas + ' · AHT ' + a.aht + ' / ' + b.aht + ' · espera ' + a.espera + ' / ' + b.espera);
      console.log('  Tráfico WA ' + a.wa + ' / ' + b.wa + ' · contestados ' + a.waCont + ' / ' + b.waCont + ' · Nivel WA ' + a.nivel + ' / ' + b.nivel);
      console.log('  Tipificación llamadas ' + a.tipLl + ' / ' + b.tipLl + ' · WhatsApp ' + a.tipWa + ' / ' + b.tipWa + ' · Salida ' + a.salida + ' / ' + b.salida);
      console.log('  Total tráfico réplica: ' + a.total + ' | real: ' + b.total);
    }

    // 3. Pestañas de la réplica.
    await page.evaluate((c) => openGenericDashboard(c), REP);
    await page.waitForSelector('#gd-tabs button[data-gdtab]', { timeout: 30000 });
    await page.waitForTimeout(3000);
    const tabs = await page.$$eval('#gd-tabs button[data-gdtab]', (bs) => bs.map((b) => ({ key: b.dataset.gdtab, label: b.textContent.trim(), visible: !!b.offsetParent })));
    for (const t of tabs) {
      if (!t.visible) continue;
      const antes = errores.length;
      await page.click('#gd-tabs button[data-gdtab="' + t.key + '"]');
      await page.waitForTimeout(3500);
      const info = await page.evaluate(() => { const p = document.getElementById('gd-panels'); const txt = p ? p.innerText : ''; return { largo: txt.trim().length, canvas: p ? p.querySelectorAll('canvas').length : 0, avisos: [...new Set(txt.match(/(Sin datos[^\n]{0,50}|No hay datos[^\n]{0,50}|pendiente[^\n]{0,50}|solo lectura[^\n]{0,40})/gi) || [])].slice(0, 4) }; });
      console.log('PESTAÑA ' + t.label + ' · texto ' + info.largo + ' · gráficas ' + info.canvas + ' · avisos ' + JSON.stringify(info.avisos) + ' · errores ' + (errores.length - antes));
    }
    console.log('ERRORES DE CONSOLA: ' + JSON.stringify([...new Set(errores)].slice(0, 8)));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
