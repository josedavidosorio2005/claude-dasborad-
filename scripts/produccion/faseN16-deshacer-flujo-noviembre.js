// faseN16-deshacer-flujo-noviembre.js — Fase N16 (OK del usuario, 01/12/2026). Devuelve el «Flujo de Llamadas» de
// NOVIEMBRE de 2026 del ORLANT real a como estaba ANTES de la primera tanda de la API (las Cancelaciones del 3 al 6),
// con el botón «Deshacer» del Centro de cargas, por la interfaz y con la sesión del usuario.
//
//   node scripts/produccion/faseN16-deshacer-flujo-noviembre.js --registros=70 --desde=2026-12-01T14:00:00Z
//
// Elige la versión guardada MÁS ANTIGUA del mes desde `--desde` (hora UTC de antes de la tanda) y solo sigue si tiene
// exactamente `--registros` filas (las de la foto previa). Abre el Centro de cargas de ORLANT, el diálogo de esa
// versión y pulsa «Deshacer» como lo haría el usuario. Después imprime los totales de noviembre por skill (solo
// números). Playwright directo, navegador visible (Brave); no guarda contraseñas, cookies ni storageState.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const MES = '2026-11';
const arg = (n) => (process.argv.find((a) => a.startsWith('--' + n + '=')) || '').split('=').slice(1).join('=');
const REGISTROS = Number(arg('registros'));
const DESDE = arg('desde');
if (!Number.isInteger(REGISTROS) || REGISTROS <= 0 || !DESDE) { console.error('Faltan --registros y --desde'); process.exit(1); }

async function api(page, metodo, ruta) {
  return page.evaluate(async ({ metodo, ruta }) => {
    const r = await fetch(API_BASE + ruta, { method: metodo, credentials: 'same-origin', headers: apiHeaders(false) });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { metodo, ruta });
}
async function totales(page) {
  const nd = (await api(page, 'GET', '/calidad/nivel-servicio/diario?campana=ORLANT')).body || [];
  const t = {};
  for (const r of nd) if (String(r.fecha).slice(0, 7) === MES) { const o = t[r.skillName] = t[r.skillName] || { recibidas: 0, dias: 0 }; o.recibidas += Number(r.totalLlamadas) || 0; o.dias++; }
  return t;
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
    while (Date.now() < limite) {
      const r = await page.evaluate(() => (typeof authToken !== 'undefined' && authToken ? 1 : 0)).catch(() => 0);
      if (r) { ok = true; break; }
      await page.waitForTimeout(3000);
    }
    if (!ok) throw new Error('Sin sesión');
    console.log('ANTES de deshacer:', JSON.stringify(await totales(page)));
    const vs = ((await api(page, 'GET', '/centro-cargas/ORLANT/versiones?carga=flujo_llamadas&mes=' + MES)).body || {}).versiones || [];
    const cand = vs.filter((v) => v.mes === MES && v.carga === 'flujo_llamadas' && !v.restauradoEn && v.guardadoEn >= DESDE).sort((a, b) => a.id - b.id);
    console.log('Versiones de hoy:', JSON.stringify(cand.map((v) => ({ id: v.id, guardadoEn: v.guardadoEn, registros: v.registros, motivo: v.motivo }))));
    const v = cand[0];
    if (!v || v.registros !== REGISTROS) throw new Error('La versión más antigua de hoy no tiene ' + REGISTROS + ' filas; no se deshace nada');
    // Por la interfaz: Centro de cargas de ORLANT, módulo de Flujo de llamadas, diálogo de Deshacer de esa versión.
    await page.evaluate(() => openCentroCargas('ORLANT', 'flujo_llamadas'));
    await page.waitForFunction(() => typeof _cc !== 'undefined' && _cc.versiones && _ccModuloActual && _ccModuloActual(), null, { timeout: 30000 });
    const ci = await page.evaluate(() => _ccModuloActual().cargas.findIndex((c) => c.id === 'flujo_llamadas'));
    if (ci < 0) throw new Error('No encontré «Flujo de Llamadas» en el Centro de cargas');
    await page.evaluate(({ ci, id }) => ccDeshacer(ci, id), { ci, id: v.id });
    const boton = page.locator('button.btn-primary', { hasText: 'Deshacer' }).last();
    await boton.waitFor({ state: 'visible', timeout: 15000 });
    await boton.click();
    await page.waitForTimeout(5000);
    console.log('DESPUÉS de deshacer:', JSON.stringify(await totales(page)));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
