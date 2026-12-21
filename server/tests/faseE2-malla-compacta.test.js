// faseE2-malla-compacta.test.js — pedido de Edwin (reunión 24/11/2026): ventana de la malla del supervisor
// más compacta, y en Puntualidad la novedad del día en vez de «Sin ingreso». Datos INVENTADOS (2031).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
require('./fixture-campana-ejemplo-malla').montar(); // campaña interna de ejemplo, solo en la base de la prueba
const P = require('../puntualidad');
const L = require('../../public/js/malla-logic.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const R = require('./fixture-campana-ejemplo-malla').R; // 09/12/2026: campaña interna de ejemplo (antes la réplica de MOBILIZE)
const S = '2031-06-02'; // lunes
const HOR = { 1: { entrada: '08:00', salida: '17:00' }, 2: { entrada: '08:00', salida: '17:00' }, 3: { entrada: '08:00', salida: '17:00' }, 4: null, 5: null, 6: null, 7: null };
const PUB = path.join(__dirname, '..', '..', 'public');
const id = {};
let tk;
function crear(user) {
  return Number(db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,'ASESOR',1,?,'{}',?,0,'MOBILIZE')`)
    .run('Persona Inventada ' + user, user, bcrypt.hashSync('Clave#2026x', 4), new Date().toISOString()).lastInsertRowid);
}
before(async () => {
  id.a1 = crear('e2_a1'); id.a2 = crear('e2_a2'); id.a3 = crear('e2_a3');
  tk = await tokenFor('admin', MASTER_PASSWORD);
  const g = await request(app).post('/api/malla/grupos').set(H(tk)).send({ campana: R, semana: S, nombre: 'Grupo E2', horario: HOR });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk)).send({ asesoras: [id.a1, id.a2, id.a3] });
  // Logins inventados (enlace automático por nombre exacto); nadie entra el lunes 2.
  const ins = db.prepare('INSERT OR REPLACE INTO wolkvox_login_diario (operacion, fecha, agentId, agentName, primerLogin, ultimoLogout, sesiones, segundos) VALUES (?,?,?,?,?,?,1,100)');
  [['E21', 'e2_a1'], ['E22', 'e2_a2'], ['E23', 'e2_a3']].forEach(([ag, u]) => ['2031-06-03', '2031-06-04'].forEach((f) => ins.run('MOBILIZE', f, ag, 'Persona Inventada ' + u, f + ' 07:55:00', f + ' 17:00:00')));
  db.prepare("INSERT OR REPLACE INTO wolkvox_login_hasta (operacion, hasta, actualizado) VALUES ('MOBILIZE', '2031-06-08 23:59:59', 'x')").run();
});

test('Puntualidad: con novedad del día (o de toda la semana) sale la novedad en vez de «Sin ingreso»', async () => {
  const nov = (b) => request(app).post('/api/malla/novedades').set(H(tk)).send(Object.assign({ campana: R, semana: S }, b));
  assert.equal((await nov({ asesorId: id.a1, fecha: '2031-06-02', texto: 'Suspensión inventada' })).status, 201);
  assert.equal((await nov({ asesorId: id.a2, fecha: null, texto: 'Calamidad inventada toda la semana' })).status, 201);
  const r = P.calcular(db, R, S, L.mallaFechaDelDia(S, 7), { ahora: '2031-06-09 10:00:00' });
  const dia = (u) => r.filas.find((f) => f.userId === u && f.fecha === '2031-06-02');
  assert.deepEqual([dia(id.a1).estado, dia(id.a1).novedad], ['novedad', 'Suspensión inventada']);
  assert.deepEqual([dia(id.a2).estado, dia(id.a2).novedad], ['novedad', 'Calamidad inventada toda la semana']);
  assert.deepEqual([dia(id.a3).estado, dia(id.a3).novedad], ['sin_ingreso', null], 'sin novedad: sigue «Sin ingreso»');
  assert.equal(r.resumen.novedad, 2);
  assert.equal(r.resumen.sin_ingreso, 1);
  // Un día en que sí entró: la novedad no tapa «A tiempo».
  assert.equal(r.filas.find((f) => f.userId === id.a2 && f.fecha === '2031-06-03').estado, 'a_tiempo');
  // Una novedad quitada ya no cuenta.
  const n = db.prepare('SELECT id FROM malla_novedades WHERE asesorId = ?').get(id.a1).id;
  assert.equal((await request(app).delete('/api/malla/novedades/' + n).set(H(tk))).status, 200);
  const r2 = P.calcular(db, R, S, L.mallaFechaDelDia(S, 7), { ahora: '2031-06-09 10:00:00' });
  assert.equal(r2.filas.find((f) => f.userId === id.a1 && f.fecha === '2031-06-02').estado, 'sin_ingreso');
  // La vista de la asesora queda igual («Mi puntualidad» no recibe el estado nuevo).
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'routes', 'malla.js'), 'utf8'), /estado: f\.estado === 'novedad' \? 'sin_ingreso' : f\.estado/);
});

test('Puntualidad (pantalla): la celda muestra «Novedad: …» escapada y el resumen «Con novedad»', () => {
  global.esc = require('../../public/js/esc.js').esc;
  Object.assign(global, L);
  const MP = require('../../public/js/malla-puntualidad.js');
  assert.deepEqual(MP.mpEstadoTexto({ estado: 'novedad', novedad: 'Suspensión' }), { texto: 'Novedad: Suspensión', clase: 'vis-gris mp-novedad' });
  const html = MP.mpTablaHtml({ semana: S, tipos: {}, filas: [{ userId: 1, nombre: 'A', fecha: S, estado: 'novedad', novedad: '<b>x</b>', entrada: '08:00', salida: '17:00' }] });
  assert.ok(!html.includes('<b>x'));
  assert.match(html, /title="Novedad: &lt;b&gt;x&lt;\/b&gt;"/);
  assert.match(MP.mpResumenHtml({ resumen: { novedad: 2 } }), /Con novedad: 2/);
  assert.ok(!/Con novedad/.test(MP.mpResumenHtml({ resumen: { novedad: 0 } })));
});

test('Ventana compacta: la barra de fechas, la vista por grupo y el panel del grupo (personas con scroll y festivos); solo lectura sin botones', () => {
  global.esc = require('../../public/js/esc.js').esc;
  Object.assign(global, L);
  const UI = require('../../public/js/malla.js');
  const CAL = require('../../public/js/malla-cal.js');
  const idx = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const barra = idx.slice(idx.indexOf('<div class="ml-barra">'), idx.indexOf('id="ml-vistas"'));
  // 11/12 (Edwin): la barra queda en Campaña, ‹ semana ›, «Hoy» y una fecha (salieron «Ir al mes» y «Semana del mes»).
  for (const x of ['id="ml-campana"', 'mallaMoverSemana(-1)', 'id="ml-hoy-btn"', '<input type="date" id="ml-fecha" data-onchange="mallaIrAFecha()">']) assert.ok(barra.includes(x), x);
  assert.match(idx, /<button type="button" class="ml-tab" id="ml-vista-turnos" aria-pressed="true"/);
  const js = fs.readFileSync(path.join(PUB, 'js', 'malla.js'), 'utf8');
  assert.ok(!js.includes('ml-sem-btn'), 'sin las fichas de semanas');
  const g = { id: 1, nombre: 'G', horario: HOR, asesoras: [{ id: 7, nombre: 'Asesora <i>x</i>' }] };
  // 11/12 (rediseño): el grupo se edita en su panel: nombre, personas (con scroll) y festivos.
  const ed = CAL.mallaPanelGrupoHtml(g, [{ id: 7, nombre: 'Asesora <i>x</i>' }], [g], true, false);
  assert.match(ed, /<label class="mc-pers" data-mc-nombre="asesora &lt;i&gt;x&lt;\/i&gt;"><input type="checkbox" value="7" checked> <span>Asesora &lt;i&gt;x&lt;\/i&gt;<\/span>/);
  assert.match(ed, /<fieldset class="mc-pers-caja"><legend>Personas \(<span id="mc-npers">1<\/span>\)<\/legend>/);
  assert.match(ed, /<button type="submit" class="btn-primary" id="mc-guardar">Guardar grupo<\/button>/);
  const ro = CAL.mallaPanelGrupoHtml(g, [{ id: 7, nombre: 'A' }], [g], false, false);
  assert.ok(!/Guardar grupo|Eliminar grupo/.test(ro) && /<input type="checkbox" value="7" checked disabled>/.test(ro), 'solo lectura: sin botones y casillas deshabilitadas');
  const css = ['styles.css', 'malla-calendario.css'].map((f) => fs.readFileSync(path.join(PUB, 'css', f), 'utf8')).join('\n');
  assert.match(css, /\.mc-pers-lista\{max-height:280px;overflow:auto/);
  assert.match(css, /\.ml-tab\[aria-pressed="true"\]\{/);
  // «Mi malla» de la asesora no usa nada de lo nuevo.
  assert.ok(!/mc-pers|mc-panel|mc-cal/.test(UI.mallaMiaHtml({ semanas: [{ semana: S, turno: { grupo: 'G', horario: HOR } }] })));
});

test('Pedido de Edwin (24/11): «Novedades» y «Horario especial» en ámbar (el día especial del calendario, sus marcas y el panel de la persona)', () => {
  const fs = require('fs');
  const path = require('path');
  const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'malla-calendario.css'), 'utf8');
  // 11/12 (rediseño): el día con horario especial va en ámbar en el calendario, con su marca; el aviso del panel también.
  assert.match(css, /\.mc-bloque-especial\{background:var\(--c-warning-bg\);border-color:var\(--c-warning\)\}/);
  assert.match(css, /\.mc-marca-especial\{background:var\(--c-surface\);color:var\(--c-warning-text\);border:1px solid var\(--c-warning\)\}/);
  assert.match(css, /\.mc-esp\{[^}]*background:var\(--c-warning-bg\)/);
  global.esc = require('../../public/js/esc.js').esc;
  Object.assign(global, L);
  const CAL = require('../../public/js/malla-cal.js');
  const g = { id: 1, nombre: 'G', horario: HOR, asesoras: [{ id: 7, nombre: 'Asesora' }] };
  const d = { festivos: [], grupos: [g], asesoras: [{ id: 7, nombre: 'Asesora' }], novedades: [{ id: 2, asesorId: 7, fecha: L.mallaFechaDelDia(S, 2), texto: 'Cita' }],
    ajustes: [{ id: 1, asesorId: 7, fecha: L.mallaFechaDelDia(S, 2), turno: { entrada: '10:00', salida: '18:00' } }] };
  const html = CAL.mallaCalPersonasHtml(d, S, null, true);
  assert.match(html, /class="mc-bloque mc-bloque-especial" data-mc-persona="7\|2"/, 'el día especial en ámbar');
  assert.match(html, /<span class="mc-marca mc-marca-especial">Especial<\/span><span class="mc-marca mc-marca-nov">Novedad<\/span>/, 'las dos marcas');
  const panel = CAL.mallaPanelPersonaHtml({ id: 7, nombre: 'Asesora', grupo: g, gIdx: 0 }, 2, d, S);
  assert.ok(panel.includes('class="mc-esp"') && panel.includes('Horario especial: <strong>10:00 – 18:00</strong>'), 'el horario especial, en ámbar, en el panel');
  assert.ok(panel.includes('<strong>Este día:</strong> Cita'), 'la novedad del día');
  assert.equal((panel.match(/data-mc-accion="guardar-(ajuste|novedad)"/g) || []).length, 2, 'los dos botones de guardar');
});

test('Pedido de Edwin (24/11, 3:30 p. m.): el panel del grupo trae nombre, personas (con buscador si son muchas) y festivos; el horario va en el calendario', () => {
  global.esc = require('../../public/js/esc.js').esc;
  Object.assign(global, L);
  const CAL = require('../../public/js/malla-cal.js');
  const g = { id: 1, nombre: 'G', horario: HOR, asesoras: [{ id: 7, nombre: 'Persona Inventada' }] };
  const html = CAL.mallaPanelGrupoHtml(g, [{ id: 7, nombre: 'Persona Inventada' }], [g], true, false);
  // 11/12 (rediseño): el orden es nombre del grupo → personas → festivos. El horario por día ya no está en este panel.
  const iNombre = html.indexOf('id="mc-nombre"'), iPers = html.indexOf('class="mc-pers-caja"'), iFest = html.indexOf('class="mc-seg mc-seg-fest"');
  assert.ok(iNombre > 0 && iPers > iNombre && iFest > iPers, 'nombre, después personas y después festivos');
  assert.ok(!html.includes('id="mc-p1"') && !html.includes('class="mc-campos"'), 'sin horario por día en el panel del grupo');
  const muchas = Array.from({ length: 9 }, (_, i) => ({ id: 100 + i, nombre: 'Persona ' + i }));
  assert.match(CAL.mallaPanelGrupoHtml({ id: 1, nombre: 'G', horario: HOR, asesoras: [] }, muchas, [], true, false), /<input type="search" id="mc-buscar" class="mc-buscar" placeholder="Buscar por nombre"/);
  assert.ok(!CAL.mallaPanelGrupoHtml({ id: 1, nombre: 'G', horario: HOR, asesoras: [] }, [{ id: 7, nombre: 'A' }], [], true, false).includes('mc-buscar'), 'con pocas personas, sin buscador');
  const css = fs.readFileSync(path.join(PUB, 'css', 'malla-calendario.css'), 'utf8');
  assert.match(css, /\.mc-pers-lista\{max-height:280px;overflow:auto/, 'la lista de personas tiene su propio scroll');
  assert.match(css, /@media \(max-width:700px\)\{[\s\S]*?\.ml-panel\{width:100vw;/, 'en el celular, el panel ocupa toda la pantalla');
});
