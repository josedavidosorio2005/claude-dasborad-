// faseN19-probar-meses-orlant.js — Fase N19 (pedido del usuario, 01/12/2026). SOLO LECTURA: un «Probar» por reporte
// (skill_1 = reporte 3, skill_10 = reporte 10, chat_1 = Chats, cdr_1 = CDR) para un día de enero, abril y agosto de 2026,
// para saber hasta qué mes responde Wolkvox en la operación de ORLANT. «Probar» no escribe nada: devuelve solo el
// código, el mensaje y cuántas filas (nunca valores). El servidor exige 30 s entre pruebas (más que los 5 s pedidos).
// Al primer 401/403 (o 429 de Wolkvox) se para. Sesión del usuario en Brave; no guarda credenciales.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const REPORTES = ['skill_1', 'skill_10', 'chat_1', 'cdr_1'];
const DIAS = ['2026-01-15', '2026-04-15', '2026-08-12'];

async function probar(page, reporte, fecha) {
  return page.evaluate(async ({ reporte, fecha }) => {
    const r = await fetch(API_BASE + '/wolkvox/probar', { method: 'POST', credentials: 'same-origin', headers: apiHeaders(true), body: JSON.stringify({ campana: 'ORLANT', reporte, fecha }) });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { reporte, fecha });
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
    let parar = false;
    for (const reporte of REPORTES) {
      for (const fecha of DIAS) {
        let r = await probar(page, reporte, fecha);
        for (let i = 0; i < 6 && r.status === 429 && r.body && r.body.codigo === 'espera'; i++) { await page.waitForTimeout(31000); r = await probar(page, reporte, fecha); }
        const x = r.body || {};
        const wst = x.httpStatus || (String(x.error || '').match(/respondió (\d{3})/) || [])[1] || '';
        console.log(reporte + ' ' + fecha + ': HTTP ' + r.status + ' · Wolkvox ' + wst + ' · ' + String(x.msg || x.error || '').slice(0, 160) + (x.filas !== undefined ? ' · filas ' + x.filas : '') + (x.duracionMs ? ' · ' + x.duracionMs + ' ms' : ''));
        if (['401', '403', '429'].includes(String(wst)) || x.codigo === 'autorizacion' || x.codigo === 'limite_wolkvox') { console.log('Se para: Wolkvox bloqueó (no se insiste).'); parar = true; break; }
        await page.waitForTimeout(31000); // el servidor exige 30 s entre pruebas (> 5 s)
      }
      if (parar) break;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
