// faseAU15-aurora-aht-cdr-jun-oct.js — réplica «CLINICA AURORA PRUEBAS API» (AU12, decisión escrita del usuario,
// 30/11/2026; pedido del 01/12/2026). Desde --no-antes (hora Colombia):
//  1. SOLO LECTURA: lee en el Historial las corridas de hoy de Aurora; si alguna tuvo 401/403/429, se para sin consultar.
//  2. Si no: «Ejecutar ahora» del módulo cdr (cdr_1, AHT desde el detalle de llamadas, sin skill_7) de junio a octubre,
//     un mes por vez (el destino de Aurora pide 7 días por consulta, 5 s entre consultas: ~25 en total); al primer error
//     se para. Si el servidor está ocupado (otra carga) o pide esperar, reintenta cada 30 s sin consultar a Wolkvox.
//  3. Compara mes a mes el AHT del Flujo de la réplica (ponderado por contestadas) con el de la Aurora real.
// Sesión del usuario en Brave; no guarda credenciales. Solo imprime números y el detalle del Historial.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const REPLICA = 'CLINICA AURORA PRUEBAS API';
const REAL = 'CLINICA AURORA';
const MESES = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
const NO_ANTES = (process.argv.find((a) => a.startsWith('--no-antes=')) || '=13:21').split('=')[1];
const horaColombia = () => { const d = new Date(Date.now() - 5 * 3600 * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

async function api(page, metodo, ruta, cuerpo) {
  return page.evaluate(async ({ metodo, ruta, cuerpo }) => {
    const r = await fetch(API_BASE + ruta, { method: metodo, credentials: 'same-origin', headers: apiHeaders(!!cuerpo), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { metodo, ruta, cuerpo });
}
async function ahtPorMes(page, campana) {
  const nd = (await api(page, 'GET', '/calidad/nivel-servicio/diario?campana=' + encodeURIComponent(campana))).body || [];
  const out = {};
  for (const r of nd) {
    const m = String(r.fecha).slice(0, 7); if (!MESES.includes(m)) continue;
    const o = out[m] = out[m] || { p: 0, n: 0, llamadas: 0, conAht: 0, dias: new Set() };
    const c = Number(r.contestadas) || 0; o.llamadas += Number(r.totalLlamadas) || 0; o.dias.add(r.fecha);
    if (r.ahtSegundos !== null && r.ahtSegundos !== undefined) { o.p += Number(r.ahtSegundos) * c; o.n += c; o.conAht++; }
  }
  const res = {};
  for (const [m, o] of Object.entries(out)) res[m] = { aht: o.n ? Math.round(o.p / o.n) : null, llamadas: o.llamadas, dias: o.dias.size, filasConAht: o.conAht };
  return res;
}

(async () => {
  const BRAVE = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
  const browser = await chromium.launch(Object.assign({ headless: false }, fs.existsSync(BRAVE) ? { executablePath: BRAVE } : {}));
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(BASE + '/');
    console.log('Inicia sesión como administrador en la ventana (10 min)...');
    const limite = Date.now() + 10 * 60 * 1000;
    let ok = false;
    while (Date.now() < limite) { if (await page.evaluate(() => (typeof authToken !== 'undefined' && authToken ? 1 : 0)).catch(() => 0)) { ok = true; break; } await page.waitForTimeout(3000); }
    if (!ok) throw new Error('Sin sesión');
    const [hh, mm] = NO_ANTES.split(':').map(Number);
    while (horaColombia() < hh * 60 + mm) await page.waitForTimeout(30000);
    // 1. Solo lectura: corridas de hoy de Aurora.
    const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10).split('-').reverse().join('/');
    let bloqueo = false;
    for (const tipo of ['WOLKVOX_AUTO', 'WOLKVOX_MODULO']) {
      // GET /historial devuelve una LISTA (con `con_total=1`, { filas }). Antes se leía `h.filas` sobre la lista y
      // siempre daba 0 filas: el 01/12/2026 no vio el 403 de las 00:05. Si no se puede leer, se para.
      const h = await api(page, 'GET', '/historial?tipo=' + tipo);
      const lista = Array.isArray(h.body) ? h.body : (h.body && Array.isArray(h.body.filas) ? h.body.filas : null);
      if (h.status !== 200 || !lista) { console.log('No se pudo leer el Historial (' + tipo + ', HTTP ' + h.status + '): no se consulta.'); return; }
      const filas = lista.filter((x) => /AURORA PRUEBAS API ·/.test(x.detalle || '') && String(x.fecha || '').startsWith(hoy));
      console.log(tipo + ' de hoy (Aurora): ' + filas.length);
      filas.slice(0, 8).forEach((x) => console.log('  ' + x.fecha + ' · ' + String(x.detalle).slice(0, 260)));
      if (filas.some((x) => /autorizacion|limite_wolkvox|\b40[13]\b|\b429\b/.test(x.detalle || ''))) bloqueo = true;
    }
    if (bloqueo) { console.log('Hubo 401/403/429 hoy en Aurora: no se consulta (no se insiste).'); return; }
    const antes = { replica: await ahtPorMes(page, REPLICA), real: await ahtPorMes(page, REAL) };
    // 2. AHT jun–oct desde cdr_1.
    for (const mes of MESES) {
      const cuerpo = { campana: REPLICA, mes, modulo: 'cdr' };
      let r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo);
      for (let i = 0; i < 60 && r.body && (r.body.codigo === 'ocupada' || r.body.codigo === 'espera'); i++) { await page.waitForTimeout(30000); r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo); }
      const b = r.body || {};
      console.log(mes + ': HTTP ' + r.status + ' · ' + (b.estado || b.codigo) + ' · ' + (b.consultas || 0) + ' consultas · ' + String(b.detalle || b.error || '').slice(0, 300));
      if (r.status !== 200 || b.estado !== 'ok') { console.log('Se para (al primer error no se insiste).'); break; }
    }
    // 3. Comparación.
    const despues = await ahtPorMes(page, REPLICA);
    console.log('Mes | AHT réplica antes → después | AHT real | llamadas réplica / real');
    for (const m of MESES) {
      const a = antes.replica[m] || {}, d = despues[m] || {}, re = antes.real[m] || {};
      console.log(m + ' | ' + (a.aht ?? '-') + ' → ' + (d.aht ?? '-') + ' | ' + (re.aht ?? '-') + ' | ' + (d.llamadas ?? '-') + ' / ' + (re.llamadas ?? '-'));
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
