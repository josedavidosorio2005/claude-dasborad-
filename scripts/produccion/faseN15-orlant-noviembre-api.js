// faseN15-orlant-noviembre-api.js — Fase N15 (decisión de Edwin, 01/12/2026; CLAUDE.md). Carga NOVIEMBRE de 2026 del
// ORLANT real con la API de Wolkvox, por TANDAS de 7 días («Ejecutar ahora», solo el administrador completo), y lo
// compara con lo que estaba cargado a mano.
//
//   node scripts/produccion/faseN15-orlant-noviembre-api.js           → solo FOTO (lectura): totales de noviembre
//   node scripts/produccion/faseN15-orlant-noviembre-api.js --cargar  → foto, tandas, foto y comparación
//
// Playwright DIRECTO (navegador visible): el usuario inicia sesión a mano; el script no pide ni guarda contraseñas,
// cookies ni storageState. Solo imprime totales agregados (nunca filas, teléfonos ni nombres de pacientes).
// Reglas de Edwin: una tanda a la vez, la espera del servidor entre tandas, al primer error (403 incluido) se para.
// Nunca corre entre 12:40 y 13:20 (Colombia) ni cerca de las corridas automáticas (cada 2 horas en punto).
'use strict';
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '..', 'server', 'node_modules', 'playwright'));

const BASE = 'https://sinco.inconexion.com.co';
// --meses=2026-10,2026-09 (uno por tanda, con foto antes y después de cada uno); --mes=AAAA-MM para uno solo.
const MESES = ((process.argv.find((a) => a.startsWith('--meses=')) || '').split('=')[1] || (process.argv.find((a) => a.startsWith('--mes=')) || '=2026-11').split('=')[1]).split(',');
let MES = MESES[0];
// --tandas=01-15,16-30 (por defecto, de 7 días).
const TANDAS = ((process.argv.find((a) => a.startsWith('--tandas=')) || '').split('=')[1] || '01-07,08-14,15-21,22-28,29-30').split(',').map((x) => x.split('-'));
const ESPERA_TANDAS_MS = Number((process.argv.find((a) => a.startsWith('--espera-min=')) || '=10.25').split('=')[1]) * 60 * 1000; // entre tandas
const SIN_VENTANA_2H = process.argv.includes('--sin-ventana-2h'); // no esperar lejos de la corrida: si está corriendo, el servidor dice «ocupada» y se reintenta
const CARGAR = process.argv.includes('--cargar');
// --modulos=whatsapp,whatsapp_nivel: solo esos módulos sueltos (cada uno con su «Ejecutar ahora»), sin el Flujo ni el CDR.
const MODULOS = ((process.argv.find((a) => a.startsWith('--modulos=')) || '').split('=')[1] || '').split(',').filter(Boolean);
// --probar=cdr_1:2026-11-02: al final, UNA consulta de diagnóstico con «Probar» (no escribe nada; solo código, mensaje y cuántas filas).
const PROBAR = (process.argv.find((a) => a.startsWith('--probar=')) || '').split('=')[1] || '';
const SOLO_PRIMERA = process.argv.includes('--solo-primera'); // solo la tanda 1 (para revisar el AHT antes de seguir)
const DESDE_TANDA = Math.max(1, Number((process.argv.find((a) => a.startsWith('--desde-tanda=')) || '=1').split('=')[1]) || 1);

function horaColombia() { const d = new Date(Date.now() - 5 * 3600 * 1000); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
function ventanaPermitida() {
  const m = horaColombia();
  if (m >= 12 * 60 + 40 && m <= 13 * 60 + 20) return false; // 12:40–13:20
  if (SIN_VENTANA_2H) return true;
  const enHora = m % 120; // corridas automáticas cada 2 horas en punto (00:05 incluido)
  return enHora >= 12 && enHora <= 105;
}

async function api(page, metodo, ruta, cuerpo) {
  return page.evaluate(async ({ metodo, ruta, cuerpo }) => {
    // La sesión de la página (authToken, en memoria del navegador): nunca se lee ni se imprime desde Node.
    const h = Object.assign({}, typeof authToken !== 'undefined' && authToken ? { Authorization: 'Bearer ' + authToken } : {}, cuerpo ? { 'Content-Type': 'application/json' } : {});
    const base = typeof API_BASE !== 'undefined' ? API_BASE : '/api';
    const r = await fetch(base + ruta, { method: metodo, credentials: 'same-origin', headers: typeof apiHeaders === 'function' ? apiHeaders(!!cuerpo) : h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }, { metodo, ruta, cuerpo });
}

const sumar = (l, k) => l.reduce((a, x) => a + (Number(x[k]) || 0), 0);
async function foto(page) {
  const q = (s) => encodeURIComponent(s);
  const nd = (await api(page, 'GET', '/calidad/nivel-servicio/diario?campana=ORLANT')).body || [];
  const ll = nd.filter((r) => String(r.fecha).slice(0, 7) === MES);
  const porSkill = {};
  for (const r of ll) { const k = r.skillName; const o = porSkill[k] = porSkill[k] || { recibidas: 0, contestadas: 0, dias: 0, ahtPond: 0, ahtN: 0, esperaPond: 0, esperaN: 0 }; const c = Number(r.contestadas) || 0; o.recibidas += Number(r.totalLlamadas) || 0; o.contestadas += c; o.dias++;
    if (Number.isFinite(Number(r.ahtSegundos)) && r.ahtSegundos !== null) { o.ahtPond += Number(r.ahtSegundos) * c; o.ahtN += c; }
    if (Number.isFinite(Number(r.waitTimeSegundos)) && r.waitTimeSegundos !== null) { o.esperaPond += Number(r.waitTimeSegundos) * c; o.esperaN += c; } }
  const ahtDia = {}; // AHT por día y skill (solo números)
  for (const r of ll) { if (r.ahtSegundos === null || r.ahtSegundos === undefined) continue; (ahtDia[r.fecha] = ahtDia[r.fecha] || {})[r.skillName] = Number(r.ahtSegundos); }
  for (const o of Object.values(porSkill)) { o.aht = o.ahtN ? Math.round(o.ahtPond / o.ahtN) : null; o.espera = o.esperaN ? Math.round(o.esperaPond / o.esperaN) : null; delete o.ahtPond; delete o.ahtN; delete o.esperaPond; delete o.esperaN; }
  const wa = ((await api(page, 'GET', '/calidad/trafico/whatsapp?campana=ORLANT')).body || []).filter((r) => String(r.fechaInicio).slice(0, 7) === MES);
  const porCola = {};
  for (const r of wa) { const k = r.colaWhatsapp; porCola[k] = porCola[k] || { recibidos: 0, contestados: 0 }; porCola[k].recibidos += Number(r.totalWhatsapp) || 0; porCola[k].contestados += Number(r.contestados) || 0; }
  const tl = (await api(page, 'GET', '/calidad/tipificacion/totales?campana=ORLANT&canal=LLAMADAS&mes=' + MES)).body;
  const tw = (await api(page, 'GET', '/calidad/tipificacion/totales?campana=ORLANT&canal=WHATSAPP&mes=' + MES)).body;
  const ti = (await api(page, 'GET', '/calidad/whatsapp-tiempos/resumen?campana=ORLANT&mes=' + MES)).body;
  return {
    llamadas: { recibidas: sumar(ll, 'totalLlamadas'), contestadas: sumar(ll, 'contestadas'), porSkill, ahtDia },
    whatsapp: { recibidos: sumar(wa, 'totalWhatsapp'), contestados: sumar(wa, 'contestados'), porCola },
    tipificacionLlamadas: tl && (tl.total !== undefined ? tl.total : tl),
    tipificacionWhatsapp: tw && (tw.total !== undefined ? tw.total : tw),
    nivelWhatsapp: ti,
  };
}

(async () => {
  // Navegador configurado del usuario: Brave (si no está, el Chromium de Playwright).
  const BRAVE = 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';
  const browser = await chromium.launch(Object.assign({ headless: false }, require('fs').existsSync(BRAVE) ? { executablePath: BRAVE } : {}));
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(BASE + '/');
    console.log('Inicia sesión como administrador en la ventana (10 min)...');
    const limite = Date.now() + 10 * 60 * 1000;
    let ok = false;
    while (Date.now() < limite) { const r = await api(page, 'GET', '/wolkvox/estado?campana=ORLANT'); if (r.status === 200) { ok = true; break; } await page.waitForTimeout(3000); }
    if (!ok) throw new Error('Sin sesión de administrador (o el ORLANT real no tiene Wolkvox todavía)');
    const est = (await api(page, 'GET', '/wolkvox/estado?campana=ORLANT')).body;
    console.log('Estado:', JSON.stringify({ autoDisponible: est.autoDisponible, usoHoy: est.usoHoy, tope: est.tope, interruptor: est.auto && est.auto.interruptor, activo: est.auto && est.auto.activoAlArrancar }));
    let parar = false;
    for (const mesActual of MESES) {
    // «2026-11:cdr» = ese mes solo con ese módulo.
    const [mesSolo, modMes] = mesActual.split(':');
    MES = mesSolo;
    console.log('=== ' + MES + ' ===');
    const antes = await foto(page);
    console.log('ANTES (carga manual):', JSON.stringify(antes, null, 1));
    const SAL = process.env.N15_SALIDA || '';
    if (SAL) require('fs').writeFileSync(SAL + '-' + MES + '-antes.json', JSON.stringify(antes, null, 1));
    if (!CARGAR) continue;
    const NO_ANTES = (process.argv.find((x) => x.startsWith('--no-antes=')) || '').split('=')[1]; // HH:MM de Colombia
    if (NO_ANTES) { const [hh, mm] = NO_ANTES.split(':').map(Number); while (horaColombia() < hh * 60 + mm) { console.log('Espero a las ' + NO_ANTES + ' (corrida automática)'); await page.waitForTimeout(30000); } }
    parar = false;
    for (const [d, h] of TANDAS.slice(DESDE_TANDA - 1, SOLO_PRIMERA ? DESDE_TANDA : TANDAS.length)) {
      while (!ventanaPermitida()) { console.log('Fuera de ventana (12:40–13:20 o cerca de una corrida automática); espero 1 min'); await page.waitForTimeout(60 * 1000); }
      for (const modulo of (modMes ? [modMes] : MODULOS.length ? MODULOS : ['todos'])) {
      const cuerpo = { campana: 'ORLANT', mes: MES, modulo, desde: MES + '-' + d, hasta: MES + '-' + h };
      let r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo);
      // «ocupada» (la corrida automática en curso) o «espera» (la pausa del servidor): no son errores de Wolkvox; se
      // reintenta cada 30 s sin consultar a Wolkvox (hasta 20 min).
      for (let i = 0; i < 40 && r.body && (r.body.codigo === 'ocupada' || r.body.codigo === 'espera'); i++) { console.log('Servidor: ' + r.body.codigo + '; reintento en 30 s'); await page.waitForTimeout(30000); r = await api(page, 'POST', '/wolkvox/auto/ejecutar', cuerpo); }
      const b = r.body || {};
      console.log('Tanda ' + d + '–' + h + ' (' + modulo + '): HTTP ' + r.status + ' · ' + (b.estado || b.codigo) + ' · ' + (b.consultas || 0) + ' consultas · ' + String(b.detalle || b.error || '').slice(0, 400));
      if (r.status !== 200 || b.estado !== 'ok') { (b.partes || []).filter((x) => x.estado !== 'ok').forEach((x) => console.log('  ' + x.modulo + ': ' + x.estado + ' · ' + String(x.detalle || x.error || '').slice(0, 500))); console.log('Se para (regla de Edwin: al primer error no se insiste).'); parar = true; break; }
      }
      if (parar) break;
      if (!SOLO_PRIMERA && h !== TANDAS[TANDAS.length - 1][1]) await page.waitForTimeout(ESPERA_TANDAS_MS);
    }
    if (PROBAR && !parar) { // si algo paró (403 incluido), no se consulta más
      const [rep, dia] = PROBAR.split(':');
      const pr = await api(page, 'POST', '/wolkvox/probar', { campana: 'ORLANT', reporte: rep, fecha: dia });
      const x = pr.body || {};
      console.log('Probar ' + rep + ' ' + dia + ': HTTP ' + pr.status + ' · wolkvox ' + (x.httpStatus || '') + ' · code ' + (x.code || x.codigo || '') + ' · msg ' + String(x.msg || x.error || '').slice(0, 200) + ' · filas ' + (x.filas ?? '') + ' · ' + (x.duracionMs || '') + ' ms');
    }
    const despues = await foto(page);
    console.log('DESPUÉS (API):', JSON.stringify(despues, null, 1));
    if (SAL) require('fs').writeFileSync(SAL + '-' + MES + '-despues.json', JSON.stringify(despues, null, 1));
    if (parar) break;
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error('Error:', e.message); process.exit(1); });
