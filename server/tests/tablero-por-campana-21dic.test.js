// tablero-por-campana-21dic.test.js — el tablero del ORLANT nuevo, separado por campaña (OK del usuario, 21/12/2026;
// docs/plan-campanas-api.md §6): todo lo propio de ORLANT sale de su ficha, una campaña sin ficha no tiene tablero, y con
// otra ficha no aparece nada de ORLANT (ni sus metas, ni sus líneas, ni su nombre). La campaña de prueba es inventada y solo
// existe en esta prueba. Las fichas básicas de Infondo y Clínica Bivett se prueban en tablero-basico-21dic.test.js.
'use strict';
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const TC = require('../tablero-campanas');
const ONS = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
const ON = require('../../public/js/orlant-nuevo.js');

const dias = ['2026-12-01', '2026-12-02'];
const DATOS = (skill, cola) => ({
  call: dias.map((d) => ({ s: skill, d, i: 100, a: 80, b: 20, n10: 40, n20: 55, n30: 60, asa: 20, ata: 30, aht: 200 })),
  wpp: dias.map((d) => ({ s: cola, d, i: 50, a: 40, b: 10, n10: null, n20: null, n30: null, asa: 20, ata: 30, aht: 200 })),
  mot: [], ocu: dias.map((d) => ({ d, n: 'ASESORA UNO', fecha: d, agente: 'ASESORA UNO', ocupacion: 60, loginSeg: 3600, ocupadoSeg: 1800, baseSeg: 3000 })), agd: [], wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [],
  chatsInfo: {}, ocw: [], agx: {}, ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [], salida: { call: [], wpp: [], tmo: [], sim: { filas: [], chats: [] }, nc: { a: [], r: [], t: [] } },
});
const OTRA = { nombre: 'CAMPAÑA DE PRUEBA', logo: { src: 'img/clientes/otra.png', src2: 'img/clientes/otra@2x.png', alt: 'Otra', ancho: 80, alto: 30, altoMovil: 20 }, ruta: '/otra/nuevo',
  secciones: ['inbound', 'calidad'], metas: {}, lineas: [], grupos: [], agenda: [], colas: [] };
afterEach(() => { L.onUsarCampana('ORLANT'); delete L.ON_CAMPANAS['CAMPAÑA DE PRUEBA']; delete globalThis.document; });

test('la ficha de ORLANT: las mismas secciones, metas, líneas, colas y rutas de siempre', () => {
  const F = L.onFicha();
  assert.deepEqual(Object.keys(L.ON_CAMPANAS), ['ORLANT', 'INFONDO', 'CLINICA BIVETT', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'MOBILIZE']); // Aurora (22/12/2026), las dos sedes de Hospital La María (23/12/2026) y MOBILIZE (24/12/2026), en piloto
  assert.deepEqual(Object.keys(TC.CAMPANAS), Object.keys(L.ON_CAMPANAS), 'las mismas en el servidor y en el navegador');
  assert.equal(F.ruta, TC.ficha('ORLANT').ruta);
  assert.deepEqual(F.metas, { n20: 80, pb: 5, ocuMin: 75, ocuMax: 85 });
  // Todas menos las de Clínica Aurora (23/12/2026), las de MOBILIZE (24/12/2026) y la Tipificación de Infondo y Clínica Bivett (28/12/2026), con sus propios datos.
  const DE_AURORA = ['ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'errores', 'lineasint'], DE_MOBILIZE = ['unicas', 'salidas', 'horas', 'tipllam', 'encuesta'], DE_BASICO = ['tipcdr'];
  assert.deepEqual(F.secciones, ON.ON_SECCIONES.map((x) => x.key).filter((k) => !DE_AURORA.includes(k) && !DE_MOBILIZE.includes(k) && !DE_BASICO.includes(k)));
  assert.equal(L.onMetrica('pb', 'call').sub, 'Abandonadas ÷ recibidas · meta máx. 5 %');
  assert.equal(L.onMetrica('pb', 'wpp').sub, 'Abandonados ÷ recibidos · meta máx. 5 %');
  assert.equal(L.onMetrica('n20', 'call').sub, 'Meta 80 %');
  assert.equal(L.onMetaOcu(), '75–85 %');
  assert.equal(L.onLineaDeSkill('REGIMEN ESPECIALES GENERAL'), 'REGIMEN');
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  assert.ok(html.includes(`id="on-cliente-logo" class="gd-cliente-logo" src="${F.logo.src}" srcset="${F.logo.src} 1x, ${F.logo.src2} 2x" alt="${F.logo.alt}" width="${F.logo.ancho}" height="${F.logo.alto}"`), 'el logo de la página es el de la ficha');
});

test('con ORLANT, el semáforo y sus textos; con una ficha sin metas ni líneas, ni «Cumple» ni nada de ORLANT', () => {
  const SK = 'CALL INBOUND ORLANT 3P';
  Object.assign(ON._on, { canal: 'call', seccion: 'inbound', metrica: null });
  ON.onIniciar(DATOS(SK, 'WHATSAPP ORLANT 3P'));
  assert.match(ON.onKpis(), /Meta 80 % · No cumple/);
  assert.match(ON.onKpis(), /Meta máx\. 5 % · No cumple/);
  assert.match(ON.onGraficaHtml(), /Meta 80%/);
  assert.match(ON.onRapidosHtml(), /Línea 3P/);

  L.ON_CAMPANAS['CAMPAÑA DE PRUEBA'] = OTRA;
  assert.equal(L.onUsarCampana('CAMPAÑA DE PRUEBA'), true);
  Object.assign(ON._on, { skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {} });
  ON._on.f.lineas = [];
  ON.onIniciar(DATOS('LINEA DE ENTRADA', 'WHATSAPP VENTAS'));
  assert.deepEqual(ON.onSeccionesVisibles(true, true).map((x) => x.key), ['inbound', 'calidad'], 'STA y Equidad no salen aunque el servidor diga que hay');
  assert.equal(ON.onRapidosHtml(), '');
  let todo = ON.onKpis() + ON.onGraficaHtml();
  for (const m of ['n20', 'pb', 'ocu']) { ON._on.metrica = m; todo += ON.onGraficaHtml(); }
  ON._on.metrica = null; ON.onCambiarCanal('wpp', true); todo += ON.onKpis() + ON.onGraficaHtml(); ON.onCambiarCanal('call', true);
  assert.match(todo, /LINEA DE ENTRADA|55/);
  assert.doesNotMatch(todo, /[Mm]eta|umple|ORLANT|3P|undefined|NaN|on-kpi--(good|bad|warn)/);
});

test('botón y encabezado: solo en una campaña con ficha, con su logo y su nombre', () => {
  const el = { src: 'img/clientes/orlant-logo.png', cls: new Set(['hidden']), est: {} };
  const img = { getAttribute: (k) => el[k], setAttribute: (k, v) => { el[k] = v; }, style: { setProperty: (k, v) => { el.est[k] = v; } } };
  const titulo = { classList: { toggle() {} } }, boton = { classList: { toggle: (c, on) => (on ? el.cls.add(c) : el.cls.delete(c)) } };
  globalThis.document = { getElementById: (id) => ({ 'on-cliente-logo': img, 'on-title': titulo, 'gd-nuevo-btn': boton })[id] || null };
  for (const c of ['MOBILIZE', 'CONSULTORIO DR. JULIAN MOLANO', 'constructor', '', undefined]) { ON.onPintarBotonNuevo(c); assert.equal(el.cls.has('hidden'), true, String(c)); }
  ON.onPintarBotonNuevo('ORLANT'); assert.equal(el.cls.has('hidden'), false);
  ON.onPintarCabecera();
  assert.equal(titulo.textContent, 'ORLANT'); assert.equal(el.srcset, undefined, 'ORLANT no vuelve a cargar su logo');
  L.ON_CAMPANAS['CAMPAÑA DE PRUEBA'] = OTRA; L.onUsarCampana('CAMPAÑA DE PRUEBA'); ON.onPintarCabecera();
  assert.deepEqual([titulo.textContent, el.src, img.alt, img.width, el.est['--gd-logo-alto']], ['CAMPAÑA DE PRUEBA', 'img/clientes/otra.png', 'Otra', 80, '30px']);
  assert.throws(() => L.onUsarCampana('SURA'), /no tiene el tablero nuevo/);
});

test('servidor: una campaña sin ficha no tiene ruta y nunca se calcula con las reglas de otra', async () => {
  for (const c of ['SURA', 'CONSULTORIO DR. JULIAN MOLANO', 'constructor']) {
    assert.equal(TC.tiene(c), false);
    assert.throws(() => ONS.datos(db, null, c), /no tiene el tablero nuevo/);
  }
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const H = { Authorization: 'Bearer ' + admin };
  assert.equal((await request(app).get('/api/orlant/nuevo/datos').set(H)).status, 200);
  assert.equal((await request(app).get('/api/sura/nuevo/datos').set(H)).status, 404);
});
