// faseN16-verificar-orlant.js — Fases N15/N16, EQ5 y STA20 (01/12/2026). Revisión SOLO LECTURA en producción con la
// sesión del usuario: abre el Dashboard de ORLANT y recorre todas sus pestañas (1440 px; las principales también a 768
// y 375), revisa Equidad (vista dentro de la pestaña, mes elegido) y Gestión STA (sin «Cargar histórico»), y junta
// errores de consola. Ningún clic que escriba: solo abre pestañas y ventanas. Las capturas van FUERA del repo
// (carpeta pasada en --salida). Playwright directo, Brave; no guarda contraseñas, cookies ni storageState.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const SAL = (process.argv.find((a) => a.startsWith('--salida=')) || '').split('=').slice(1).join('=');
if (!SAL) { console.error('Falta --salida=<carpeta fuera del repo>'); process.exit(1); }
fs.mkdirSync(SAL, { recursive: true });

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
    const limite = Date.now() + 10 * 60 * 1000;
    let ok = false;
    while (Date.now() < limite) { if (await page.evaluate(() => (typeof authToken !== 'undefined' && authToken ? 1 : 0)).catch(() => 0)) { ok = true; break; } await page.waitForTimeout(3000); }
    if (!ok) throw new Error('Sin sesión');
    await page.waitForTimeout(3000);
    errores.length = 0; // solo errores de la revisión
    // Las últimas corridas de Wolkvox de ORLANT (Historial, solo lectura): detalle sin datos de clientes.
    const h = await page.evaluate(async () => { const r = await fetch(API_BASE + '/historial?tipo=WOLKVOX_MODULO', { headers: apiHeaders(false) }); return r.ok ? r.json() : { error: r.status }; });
    const filasH = (h.filas || h.items || h || []);
    console.log('Historial WOLKVOX_MODULO (ORLANT, últimas 6):');
    (Array.isArray(filasH) ? filasH : []).filter((x) => /ORLANT ·/.test(x.detalle || '')).slice(0, 6).forEach((x) => console.log('  ' + String(x.fecha || x.ts || '') + ' · ' + String(x.detalle).slice(0, 400)));

    if (process.argv.includes('--solo-historial')) return; // solo leer el Historial
    const abrirTablero = async () => { await page.evaluate(() => openGenericDashboard('ORLANT')); await page.waitForSelector('#gd-tabs button[data-gdtab]', { timeout: 30000 }); await page.waitForTimeout(2500); };
    await abrirTablero();
    const tabs = await page.$$eval('#gd-tabs button[data-gdtab]', (bs) => bs.map((b) => ({ key: b.dataset.gdtab, label: b.textContent.trim(), visible: !!b.offsetParent })));
    console.log('Pestañas:', tabs.map((t) => t.label).join(' | '));
    for (const t of tabs) {
      if (!t.visible) continue;
      await page.click('#gd-tabs button[data-gdtab="' + t.key + '"]');
      await page.waitForTimeout(3500);
      const vacio = await page.evaluate(() => { const p = document.getElementById('gd-panels'); return p ? p.innerText.trim().length : 0; });
      await page.screenshot({ path: path.join(SAL, '1440-' + t.key + '.png') });
      console.log('· ' + t.label + ': ' + vacio + ' caracteres de texto');
      if (t.key === 'equidad') {
        const eq = await page.evaluate(() => {
          const caja = document.querySelector('#gd-panels .eq-en-pestana');
          if (!caja || !caja.shadowRoot) return { dentro: false, boton: !!document.querySelector('#gd-panels .eq-cuadro') };
          const sel = caja.shadowRoot.querySelector('select[data-f="mes"]');
          return { dentro: true, mes: sel ? sel.value : null, opciones: sel ? [...sel.options].map((o) => o.value).filter(Boolean) : [] };
        });
        console.log('  Equidad:', JSON.stringify(eq));
      }
    }
    // Las principales a 768 y 375 px.
    for (const w of [768, 375]) {
      await page.setViewportSize({ width: w, height: w === 375 ? 812 : 1024 });
      for (const t of tabs.filter((x) => /tr[aá]fico|equidad|total|tipific|nivel|whatsapp/i.test(x.label))) {
        await page.click('#gd-tabs button[data-gdtab="' + t.key + '"]').catch(() => {});
        await page.waitForTimeout(2500);
        const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        await page.screenshot({ path: path.join(SAL, w + '-' + t.key + '.png') });
        if (desborde > 2) console.log('  ' + w + ' px · ' + t.label + ': desborde horizontal ' + desborde + ' px');
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => { if (typeof closeGenericDashboard === 'function') closeGenericDashboard(); });
    // Gestión STA (vista del supervisor).
    await page.evaluate(() => openOrlantSta());
    await page.waitForTimeout(6000);
    const sta = await page.evaluate(() => {
      const hosts = [...document.querySelectorAll('#sta-overlay *')].filter((e) => e.shadowRoot);
      const txt = hosts.map((h) => h.shadowRoot.textContent).join(' ');
      return { cargo: txt.length > 0, cargarHistorico: /Cargar histórico/.test(txt), exportar: /Exportar a Excel/.test(txt) };
    });
    await page.screenshot({ path: path.join(SAL, '1440-sta.png') });
    console.log('STA:', JSON.stringify(sta));
    console.log('Errores de consola (' + errores.length + '):', JSON.stringify([...new Set(errores)].slice(0, 15)));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
