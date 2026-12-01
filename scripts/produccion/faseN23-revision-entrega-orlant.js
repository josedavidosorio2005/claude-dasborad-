// faseN23-revision-entrega-orlant.js — revisión final de la entrega de ORLANT (01/12/2026). SOLO LECTURA (solo GET y
// abrir pestañas), con la sesión del usuario en Brave:
//  1. Centro de cargas de ORLANT: registros por mes de cada base y, para las bases por día, último día con datos y
//     días de noviembre sin filas.
//  2. Total tráfico (mensual) y Salida de noviembre.
//  3. Recorre las pestañas del tablero de ORLANT: errores de consola por pestaña y avisos de vacío/pendiente.
// Solo imprime conteos y fechas (nunca datos de pacientes). Capturas fuera del repo (--salida). No guarda credenciales.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const SAL = (process.argv.find((a) => a.startsWith('--salida=')) || '').split('=').slice(1).join('=');
const DIAS = Array.from({ length: 30 }, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0')).concat(['2026-12-01']);

async function get(page, ruta) {
  return page.evaluate(async (ruta) => { const r = await fetch(API_BASE + ruta, { credentials: 'same-origin', headers: apiHeaders(false) }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, body: j }; }, ruta);
}
const corto = (o, n) => JSON.stringify(o).slice(0, n || 400);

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
    await page.waitForTimeout(2000);
    errores.length = 0;

    // 1. Bases del Centro de cargas.
    const cc = (await get(page, '/centro-cargas/ORLANT?anio=2026')).body || {};
    for (const m of cc.modulos || []) {
      for (const c of m.cargas || []) {
        const meses = c.meses || {};
        const porMes = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((x) => x.slice(5) + ':' + ((meses[x] && meses[x].registros) || 0)).join(' ');
        // Por día (solo tiene sentido en bases con fecha por día).
        let ultimo = null; const sinFilas = [];
        let porDia = true;
        for (const d of DIAS) {
          const r = await get(page, '/centro-cargas/ORLANT/' + c.id + '/' + d.slice(0, 7) + '/conteo?desde=' + d + '&hasta=' + d);
          if (r.status !== 200) { porDia = false; break; }
          const n = r.body.enRango || 0;
          if (d === '2026-11-01' && r.body.enMes > 0 && DIAS.every(() => true) && n === 0) { /* sigue */ }
          if (n > 0) ultimo = d; else if (d < '2026-12-01') sinFilas.push(d.slice(8));
        }
        const mensual = porDia && !ultimo && ((meses['2026-11'] && meses['2026-11'].registros) || 0) > 0;
        console.log('BASE ' + m.nombre + ' › ' + c.nombre + ' [' + c.id + '] · registros por mes ' + porMes +
          (mensual ? ' · base mensual (sin fecha por día)' : porDia ? ' · último día ' + (ultimo || '—') + ' · nov sin filas: ' + (sinFilas.join(',') || 'ninguno') : ' · (sin conteo por día)'));
      }
    }

    // 2. Calculados.
    const tt = (await get(page, '/calidad/total-trafico/mensual?campana=ORLANT')).body;
    const ttNov = Array.isArray(tt) ? tt.filter((x) => String(x.mes || '').startsWith('2026-1') || String(x.mes || '').startsWith('2026-0')) : tt;
    console.log('TOTAL TRÁFICO (mensual): ' + corto(ttNov, 1500));
    const sal = await get(page, '/calidad/tipificacion/resumen-salida?campana=ORLANT&mes=2026-11');
    console.log('SALIDA nov (resumen-salida): HTTP ' + sal.status + ' · ' + corto(sal.body, 700));
    const nd = (await get(page, '/calidad/nivel-servicio/diario?campana=ORLANT')).body || [];
    const flNov = nd.filter((r) => String(r.fecha).startsWith('2026-11'));
    const flTot = {}; for (const r of flNov) flTot[r.skillName] = (flTot[r.skillName] || 0) + (Number(r.totalLlamadas) || 0);
    console.log('FLUJO nov por skill (recibidas): ' + corto(flTot) + ' · último día ' + nd.map((r) => String(r.fecha)).sort().pop());
    const wa = (await get(page, '/calidad/trafico/whatsapp?campana=ORLANT')).body || [];
    const waNov = wa.filter((r) => String(r.fechaInicio).startsWith('2026-11'));
    console.log('TRÁFICO WA nov: recibidos ' + waNov.reduce((s, r) => s + (Number(r.totalWhatsapp) || 0), 0) + ' · días ' + new Set(waNov.map((r) => String(r.fechaInicio).slice(0, 10))).size + ' · último día ' + wa.map((r) => String(r.fechaInicio).slice(0, 10)).sort().pop());
    const ti = (await get(page, '/calidad/whatsapp-tiempos/resumen?campana=ORLANT&mes=2026-11')).body;
    const tiMes = ti && (ti.porMes || []).find((x) => x.mes === '2026-11');
    console.log('NIVEL WA nov: total ' + (tiMes ? tiMes.total : '—') + ' · meses ' + corto(ti && ti.meses, 200));

    // 3. Pestañas del tablero.
    await page.evaluate(() => openGenericDashboard('ORLANT'));
    await page.waitForSelector('#gd-tabs button[data-gdtab]', { timeout: 30000 });
    await page.waitForTimeout(3000);
    const tabs = await page.$$eval('#gd-tabs button[data-gdtab]', (bs) => bs.map((b) => ({ key: b.dataset.gdtab, label: b.textContent.trim(), visible: !!b.offsetParent })));
    for (const t of tabs) {
      if (!t.visible) continue;
      const antes = errores.length;
      await page.click('#gd-tabs button[data-gdtab="' + t.key + '"]');
      await page.waitForTimeout(4000);
      const info = await page.evaluate(() => {
        const p = document.getElementById('gd-panels');
        const txt = p ? p.innerText : '';
        const avisos = (txt.match(/(Sin datos[^\n]{0,60}|No hay datos[^\n]{0,60}|Pendiente[^\n]{0,60}|pendiente definición[^\n]{0,40}|Información pendiente[^\n]{0,40}|Falta[^\n]{0,60})/gi) || []).slice(0, 6);
        const meses = (txt.match(/(Agosto|Septiembre|Octubre|Noviembre|Diciembre)( de)? 2026/gi) || []);
        return { largo: txt.trim().length, avisos: [...new Set(avisos)], mesesVistos: [...new Set(meses)].slice(0, 6), canvas: p ? p.querySelectorAll('canvas').length : 0 };
      });
      if (SAL) await page.screenshot({ path: path.join(SAL, 'n23-' + t.key + '.png'), fullPage: false });
      console.log('PESTAÑA ' + t.label + ' · texto ' + info.largo + ' · gráficas ' + info.canvas + ' · meses ' + info.mesesVistos.join('/') + ' · avisos ' + corto(info.avisos, 300) + ' · errores consola ' + (errores.length - antes) + (errores.length > antes ? ' ' + corto(errores.slice(antes), 400) : ''));
    }
    await page.evaluate(() => { if (typeof closeGenericDashboard === 'function') closeGenericDashboard(); });
    // Gestión base STA (vista del supervisor).
    const antesSta = errores.length;
    await page.evaluate(() => openOrlantSta());
    await page.waitForTimeout(6000);
    const sta = await page.evaluate(() => {
      const hosts = [...document.querySelectorAll('#sta-overlay *')].filter((e) => e.shadowRoot);
      const txt = hosts.map((h) => h.shadowRoot.textContent).join(' ');
      return { cargo: txt.length, fechas: [...new Set(txt.match(/\d{2}\/\d{2}\/2026/g) || [])].sort((a, b) => a.split('/').reverse().join('').localeCompare(b.split('/').reverse().join(''))).slice(-3) };
    });
    if (SAL) await page.screenshot({ path: path.join(SAL, 'n23-sta.png') });
    console.log('GESTIÓN STA · ' + corto(sta) + ' · errores consola ' + (errores.length - antesSta));
    console.log('ERRORES DE CONSOLA (total ' + errores.length + '): ' + corto([...new Set(errores)].slice(0, 10), 1500));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
