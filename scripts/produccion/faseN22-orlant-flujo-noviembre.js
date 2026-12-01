// faseN22-orlant-flujo-noviembre.js — Fase N22 (revisión de Edwin, 01/12/2026). ORLANT real, noviembre de 2026.
//  1. SOLO LECTURA: un «Probar» de skill_1 (reporte 3) del mes (1 al 30/11, una consulta): nombres de todos los skills
//     de la operación (sin valores) para ver si hay otra skill 3P/General/Régimen que no sumamos.
//  2. Foto por día y skill del Flujo del tablero (antes).
//  3. Con --cargar: «Ejecutar ahora» del Flujo (skill_1) de noviembre, 1 al 30 (un día por consulta, 5 s entre
//     consultas, al primer 403 se para; la API solo reemplaza las skills de Edwin). Foto después y tabla día por día.
//  4. SOLO LECTURA: Tipificación de llamadas y de WhatsApp de noviembre por día, y las líneas del Historial de hoy de
//     cdr_1 y chat_1 (cuántas filas trajo Wolkvox y cuántas quedaron).
// Sesión del usuario en Brave; no guarda credenciales. Solo imprime números y nombres de skills.
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
const MES = '2026-11';
const SKILLS = ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES'];
const CARGAR = process.argv.includes('--cargar');
const SALIDA = process.env.N22_SALIDA || '';

async function api(page, metodo, ruta, cuerpo) {
  return page.evaluate(async ({ metodo, ruta, cuerpo }) => {
    const r = await fetch(API_BASE + ruta, { method: metodo, credentials: 'same-origin', headers: apiHeaders(!!cuerpo), body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { metodo, ruta, cuerpo });
}
async function flujoPorDia(page) {
  const nd = (await api(page, 'GET', '/calidad/nivel-servicio/diario?campana=ORLANT')).body || [];
  const out = {};
  for (const r of nd) {
    if (String(r.fecha).slice(0, 7) !== MES) continue;
    const o = (out[r.skillName] = out[r.skillName] || {});
    const d = (o[r.fecha] = o[r.fecha] || { rec: 0, cont: 0 });
    d.rec += Number(r.totalLlamadas) || 0; d.cont += Number(r.contestadas) || 0;
  }
  return out;
}
async function waPorMes(page) {
  const wa = ((await api(page, 'GET', '/calidad/trafico/whatsapp?campana=ORLANT')).body || []).filter((r) => String(r.fechaInicio).slice(0, 7) === MES);
  let rec = 0, cont = 0; const dias = new Set();
  for (const r of wa) { rec += Number(r.totalWhatsapp) || 0; cont += Number(r.contestados) || 0; dias.add(String(r.fechaInicio).slice(0, 10)); }
  return { rec, cont, dias: dias.size };
}
const dias = () => Array.from({ length: 30 }, (_, i) => MES + '-' + String(i + 1).padStart(2, '0'));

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

    // 1. Skills de la operación en noviembre (solo nombres).
    let p = await api(page, 'POST', '/wolkvox/probar', { campana: 'ORLANT', reporte: 'skill_1', fecha: MES + '-30', rango: 'mes' });
    for (let i = 0; i < 4 && p.status === 429 && p.body && p.body.codigo === 'espera'; i++) { await page.waitForTimeout(31000); p = await api(page, 'POST', '/wolkvox/probar', { campana: 'ORLANT', reporte: 'skill_1', fecha: MES + '-30', rango: 'mes' }); }
    const pb = p.body || {};
    console.log('Probar skill_1 (1–30/11): HTTP ' + p.status + ' · Wolkvox ' + (pb.httpStatus || '') + ' · ' + String(pb.msg || pb.error || '').slice(0, 120) + ' · filas ' + pb.filas);
    console.log('Campos: ' + (pb.campos || []).join(', '));
    console.log('Skills (' + (pb.skills || []).length + '): ' + (pb.skills || []).join(' | '));
    if (/\b40[13]\b|429/.test(String(pb.httpStatus || '')) || pb.codigo === 'autorizacion' || pb.codigo === 'limite_wolkvox') { console.log('Wolkvox bloqueó: se para (no se insiste).'); return; }

    // 2. Foto antes.
    const antes = { flujo: await flujoPorDia(page), wa: await waPorMes(page) };
    let despues = antes;
    if (CARGAR) {
      const cuerpo = { campana: 'ORLANT', mes: MES, modulo: 'flujo', desde: MES + '-01', hasta: MES + '-30' };
      let r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo);
      for (let i = 0; i < 60 && r.body && (r.body.codigo === 'ocupada' || r.body.codigo === 'espera'); i++) { await page.waitForTimeout(30000); r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo); }
      const b = r.body || {};
      console.log('Carga Flujo 1–30/11: HTTP ' + r.status + ' · ' + (b.estado || b.codigo) + ' · ' + (b.consultas || 0) + ' consultas · ' + String(b.detalle || b.error || '').slice(0, 400));
      despues = { flujo: await flujoPorDia(page), wa: await waPorMes(page) };
    }
    if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify({ antes, despues }));

    // 3. Tabla día por día (recibidas antes → después).
    console.log('Día | ' + SKILLS.map((s) => s.replace('CALL INBOUND ORLANT ', '')).join(' | '));
    const tot = SKILLS.map(() => [0, 0, 0, 0]);
    for (const d of dias()) {
      const celdas = SKILLS.map((s, i) => {
        const a = (antes.flujo[s] || {})[d] || { rec: 0, cont: 0 }, z = (despues.flujo[s] || {})[d] || { rec: 0, cont: 0 };
        tot[i][0] += a.rec; tot[i][1] += a.cont; tot[i][2] += z.rec; tot[i][3] += z.cont;
        return a.rec + '→' + z.rec;
      });
      console.log(d.slice(8) + ' | ' + celdas.join(' | '));
    }
    SKILLS.forEach((s, i) => console.log('TOTAL ' + s + ': recibidas ' + tot[i][0] + '→' + tot[i][2] + ' · contestadas ' + tot[i][1] + '→' + tot[i][3]));
    console.log('Otras skills en el Flujo de noviembre: ' + Object.keys(despues.flujo).filter((s) => !SKILLS.includes(s)).map((s) => s + ' ' + Object.values(despues.flujo[s]).reduce((x, y) => x + y.rec, 0)).join(' · '));
    console.log('Tráfico de WhatsApp nov: recibidos ' + antes.wa.rec + '→' + despues.wa.rec + ' · contestados ' + antes.wa.cont + '→' + despues.wa.cont + ' · días ' + antes.wa.dias + '→' + despues.wa.dias);

    // 4. Tipificación por día y lo que trajo Wolkvox (Historial de hoy).
    for (const carga of ['tipificacion_llamadas', 'tipificacion_whatsapp']) {
      const fila = [];
      let total = 0;
      for (const d of dias()) {
        const c = await api(page, 'GET', '/centro-cargas/ORLANT/' + carga + '/' + MES + '/conteo?desde=' + d + '&hasta=' + d);
        const n = (c.body && c.body.enRango) || 0; total += n; fila.push(d.slice(8) + ':' + n);
        await page.waitForTimeout(200);
      }
      console.log(carga + ' (total ' + total + '): ' + fila.join(' '));
    }
    const h = await api(page, 'GET', '/historial?tipo=WOLKVOX_MODULO');
    const lista = Array.isArray(h.body) ? h.body : ((h.body || {}).filas || []);
    lista.filter((x) => /ORLANT · (cdr|whatsapp) /.test(x.detalle || '') && /2026-11/.test(x.detalle || '') && !/PRUEBAS API/.test(x.detalle || ''))
      .slice(0, 6).forEach((x) => console.log('Historial ' + x.fecha + ' · ' + String(x.detalle).slice(0, 420)));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
