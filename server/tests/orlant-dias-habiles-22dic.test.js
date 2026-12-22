// orlant-dias-habiles-22dic.test.js — las gráficas por día de la STA, de Inasistencia y de Ordenamiento 3P (pedido de Edwin y Jairo,
// 22/12/2026), con public/js/orlant-dias-habiles.js:
//  1) solo de lunes a viernes, sin los festivos de la Malla. Lo gestionado un sábado, un domingo o un festivo se suma al siguiente día
//     hábil; si ese día queda fuera de lo filtrado o todavía no llega, se ve en su propia fecha. La suma de la gráfica es la de la
//     tarjeta, siempre: aquí se comprueba con las apps publicadas y con el tablero nuevo, sobre las rutas reales;
//  2) la efectividad del día agrupado sale de los totales (no es un promedio de porcentajes); si pasa de 100 % el punto va en el tope,
//     dentro del marco y con su valor real.
// Datos INVENTADOS. Noviembre de 2026: el 16 es lunes festivo y el 31 de octubre es sábado, con el lunes 2 de noviembre festivo.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const STA = require('../orlant-sta');
const INA = require('../orlant-inaord');
const { festivosGraficas } = require('../malla-casos');
const { mallaFestivosColombia } = require('../../public/js/malla-logic.js');
const { DIAS_HABILES_NOTA, diasHabilesGrafica } = require('../../public/js/orlant-dias-habiles.js');
const L = require('../../public/js/orlant-nuevo-sta-logic.js');
const appSta = require('./sta-app-dom'), appIna = require('./inaord-app-dom');

const leer = (r) => fs.readFileSync(path.join(__dirname, '..', '..', r), 'utf8');
const FEST = mallaFestivosColombia(2026).map((f) => f.fecha);
const esHabil = (d) => new Date(d + 'T00:00:00Z').getUTCDay() % 6 !== 0 && !FEST.includes(d);
const mover = (dias, o) => { const H = diasHabilesGrafica(dias, Object.assign({ festivos: FEST, tope: o.hasta }, o)); return dias.map((d) => H.de[d].slice(5)); };

test('sábado, domingo y lunes festivo van al martes; en un fin de mes, según lo que se filtre', () => {
  const NOV = { desde: '2026-11-01', hasta: '2026-11-30' };
  assert.deepEqual(mover(['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'], NOV), ['11-13', '11-17', '11-17', '11-17', '11-17']);
  // Sábado 31/10: con solo octubre, el siguiente hábil (martes 3/11) queda fuera y se ve en su fecha. Con los dos meses, va al 3/11.
  assert.deepEqual(mover(['2026-10-31'], { desde: '2026-10-01', hasta: '2026-10-31' }), ['10-31']);
  assert.deepEqual(mover(['2026-10-31'], { desde: '2026-10-01', hasta: '2026-11-30' }), ['11-03']);
  // Meses sueltos (los de Inasistencia y 3P): octubre y diciembre, sin noviembre.
  assert.deepEqual(mover(['2026-10-31'], { desde: '2026-10-01', hasta: '2026-12-31', meses: ['2026-10', '2026-12'] }), ['10-31']);
  // El día hábil que sigue todavía no llega: el sábado y el domingo se ven en su fecha, y el lunes se juntan.
  const DIC = { desde: '2026-12-01', hasta: '2026-12-31' }, FIN = ['2026-12-19', '2026-12-20'];
  assert.deepEqual(mover(FIN, Object.assign({ tope: '2026-12-20' }, DIC)), ['12-19', '12-20']);
  assert.deepEqual(mover(FIN, Object.assign({ tope: '2026-12-21' }, DIC)), ['12-21', '12-21']);
  // El eje: los hábiles del periodo, y nada más.
  const eje = diasHabilesGrafica(['2026-11-14'], Object.assign({ tope: '2026-11-30', festivos: FEST }, NOV)).dias;
  assert.equal(eje.length, 19);
  assert.ok(eje.every(esHabil));
});

test('nunca se pierde una gestión: con cualquier filtro, la suma de la gráfica es la de la tarjeta', () => {
  let semilla = 22122026;
  const azar = (n) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla % n; };
  const dia = (n) => new Date(Date.UTC(2026, 8, 1 + n)).toISOString().slice(0, 10); // desde el 1/09/2026
  let enSuFecha = 0, movidas = 0;
  for (let v = 0; v < 400; v++) {
    const hoy = dia(60 + azar(60)), casos = Array.from({ length: 1 + azar(40) }, () => { const d = dia(azar(120)); return { _agente: 7, _estado: 'gestionado', _tipi: 'Agendado', _fg: (d > hoy ? hoy : d) + ' 09:00', _citas: azar(4), Entidad: 'E' + azar(2), Servicio: 'S' + azar(3) }; });
    const S = L.onStaPreparar({ ahora: hoy + ' 10:00', festivos: FEST, agentes: [{ id: 7, nombre: 'A' }], config: { efectivas: ['Agendado'] }, casos });
    const a = dia(azar(120)), b = dia(azar(120)), f = { ag: '', ent: azar(3) ? '' : 'E1', serv: azar(3) ? '' : 'S1', desde: azar(4) ? (a < b ? a : b) : '', hasta: azar(4) ? (a < b ? b : a) : '' };
    const tarjeta = L.onStaResumen(S, f), propias = new Set(L.onStaGestiones(S, f).map((g) => g.d));
    for (const porMes of [false, true]) {
      const s = L.onStaSerie(S, f, porMes), que = JSON.stringify({ v, hoy, f, porMes });
      assert.equal(s.reduce((t, x) => t + x.n, 0), tarjeta.gestiones, 'gestiones ' + que);
      assert.equal(s.reduce((t, x) => t + x.citas, 0), tarjeta.citas, 'agendas ' + que);
      assert.deepEqual(s.map((x) => x.pct), s.map((x) => (x.n ? x.citas / x.n * 100 : null)), 'efectividad de los totales ' + que);
      if (porMes) continue;
      for (const x of s) {
        if (esHabil(x.k)) continue;
        // Un no hábil solo se ve si tiene gestiones propias y su siguiente hábil no cabe.
        assert.ok(propias.has(x.k) && x.n > 0, 'un no hábil sin gestión ' + x.k + ' ' + que);
        let h = x.k; while (!esHabil(h)) h = new Date(Date.parse(h + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
        assert.ok(h > hoy || (f.hasta && h > f.hasta), 'podía ir en ' + h + ' ' + que);
        enSuFecha++;
      }
      movidas += [...propias].filter((d) => !esHabil(d)).length;
    }
  }
  assert.ok(movidas > 300 && enSuFecha > 30 && enSuFecha < movidas, 'la prueba pasó por los dos casos: ' + movidas + ' y ' + enSuFecha);
});

test('la efectividad del día agrupado se calcula con los totales, y un día sin gestiones no la corta ni la inventa', () => {
  // Viernes: 1 cita en 1 gestión (100 %). Sábado: 0 en 3. Lunes festivo: 1 en 1. Martes: 0 en 1. Promediar porcentajes daría 33 %.
  const g = (d, citas) => ({ _agente: 7, _estado: 'gestionado', _tipi: 'Agendado', _fg: d + ' 09:00', _citas: citas });
  const S = L.onStaPreparar({ ahora: '2026-11-20 10:00', festivos: FEST, casos: [g('2026-11-13', 1), g('2026-11-14', 0), g('2026-11-14', 0), g('2026-11-14', 0), g('2026-11-16', 1), g('2026-11-17', 0)] });
  const s = L.onStaSerie(S, { ag: '', ent: '', serv: '', desde: '2026-11-13', hasta: '2026-11-19' }, false);
  assert.deepEqual(s.map((x) => [x.k.slice(8), x.n, x.citas, x.pct]), [['13', 1, 1, 100], ['17', 5, 1, 20], ['18', 0, 0, null], ['19', 0, 0, null]]);
});

// ── Con las apps publicadas y las rutas reales ──
let sup, idA;
const ENT = 'ENTIDAD INVENTADA';
// [día, citas]: sábado 31/10, viernes 13, sábado 14 (3), domingo 15, lunes festivo 16, martes 17, sábado 28 (con 3 citas) y lunes 30.
const GEST = [['2026-10-31', 0], ['2026-11-13', 1], ['2026-11-14', 0], ['2026-11-14', 2], ['2026-11-14', 0], ['2026-11-15', 0], ['2026-11-16', 1], ['2026-11-17', 0], ['2026-11-28', 3], ['2026-11-30', 0]];
const NOVIEMBRE = { '13/11/2026': 1, '17/11/2026': 6, '30/11/2026': 2 };
before(async () => {
  const crear = (user, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run('Inventada ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
  crear('dh_sup', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('dh_a', 'ASESOR', {}, 'ORLANT');
  sup = await tokenFor('dh_sup', 'Clave#2026x');
  const mediodia = (d) => new Date(d + 'T15:00:00Z');
  const filas = GEST.map((_, i) => ({ 'Numero Autorizacion': 'DH-' + (i + 1), Entidad: ENT, Estado: 'En proceso', Servicio: 'SERVICIO', 'Descripcion Cups': 'CUPS', 'Fecha Ingreso Sta': '2026-10-0' + ((i % 9) + 1) + ' 08:00:00' }));
  STA.cargar(db, { archivo: 'dh.xlsx', columnas: STA.CAMPOS, filas, por: 'prueba' });
  STA.asignar(db, { agenteId: idA, cantidad: GEST.length });
  const base = GEST.map((_, i) => [String(97000000 + i), 'CC', 'PACIENTE', '2026-10-0' + ((i % 9) + 1) + ' 08:00:00', '10' + i, 'EXAMEN', ENT, 'ESPECIALIDAD']);
  INA.cargar(db, 'ina', { archivo: 'dh-ina.xlsx', columnas: ['PACIDE', 'PACTID', 'NOMBRE_PACIENTE', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'NOMBRE_ENTIDAD', 'ESPNOM'], filas: base, por: 'prueba' });
  INA.habilitarAsesora(db, 'ina', idA, 'prueba');
  INA.asignar(db, 'ina', { agenteId: idA, cantidad: GEST.length });
  const casosIna = db.prepare("SELECT id FROM inaord_casos WHERE modulo = 'ina' ORDER BY id").all();
  GEST.forEach(([d, citas], i) => {
    STA.codificar(db, idA, 'DH-' + (i + 1), citas ? { tipi: 'Agendado', obs: 'Inventada', citas } : { tipi: 'No contesta', obs: 'Inventada' }, mediodia(d));
    INA.codificar(db, 'ina', idA, casosIna[i].id, citas ? { tipi: INA.MODULOS.ina.efectivas[0], obs: 'Inventada', citas } : { tipi: 'No contesta', obs: 'Inventada' }, mediodia(d));
  });
});
// Los globos de una gráfica de las apps: { día: gestiones }.
const globos = (html) => Object.fromEntries([...html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').matchAll(/data-tip="<b>(\d\d\/\d\d\/\d{4})[^<]*<\/b><br>.*?Gestiones: <b>([\d.]+)<\/b>/g)].map((m) => [m[1], Number(m[2])]));
const conGestiones = (g) => Object.fromEntries(Object.entries(g).filter(([, n]) => n));
const suma = (g) => Object.values(g).reduce((t, n) => t + n, 0);
const iso = (d) => d.split('/').reverse().join('-');

test('app de Gestión STA: «Gestiones por día» solo con días hábiles, y suma lo mismo que «Gestionados»', async () => {
  const P = appSta.montar(sup); await P.inst.iniciar();
  const ver = (desde, hasta) => { P.$('grD').value = desde; P.$('grH').value = hasta; P.app.pintarGraficas(); return [globos(P.$('grDia').innerHTML), Number(/Gestionados<\/small><b>(\d+)|<b>(\d+)<\/b><small>Gestionados|Gestionados[^\d]*(\d+)/.exec(P.$('grKpis').innerHTML).slice(1).find(Boolean))]; };
  let [g, tarjeta] = ver('2026-11-01', '2026-11-30');
  assert.deepEqual(conGestiones(g), NOVIEMBRE);
  assert.deepEqual([suma(g), tarjeta], [9, 9]);
  assert.ok(Object.keys(g).length === 19 && Object.keys(g).every((d) => esHabil(iso(d))), 'los 19 hábiles de noviembre, los vacíos en 0');
  [g, tarjeta] = ver('2026-10-01', '2026-10-31');
  assert.deepEqual([conGestiones(g), tarjeta], [{ '31/10/2026': 1 }, 1], 'el siguiente hábil queda fuera: se ve en su fecha');
  [g, tarjeta] = ver('2026-10-01', '2026-11-30');
  assert.deepEqual([conGestiones(g), suma(g), tarjeta], [Object.assign({ '03/11/2026': 1 }, NOVIEMBRE), 10, 10]);
  assert.ok(appSta.APP.includes(DIAS_HABILES_NOTA), 'y lo dice debajo');
});

test('app de Inasistencia y 3P: lo mismo para la supervisora, con sus meses sueltos', async () => {
  const P = appIna.montar(sup, 'ina'); await P.inst.iniciar(); await P.app.tabSup('graficas');
  const ver = (desde, hasta) => { P.$('grD').value = desde; P.$('grH').value = hasta; P.app.grFechaCambio(); return [globos(P.$('grDia').innerHTML), Number(/Gestionados<\/small><b>(\d+)/.exec(P.$('grKpis').innerHTML)[1])]; };
  let [g, tarjeta] = ver('2026-11-01', '2026-11-30');
  assert.deepEqual([conGestiones(g), suma(g), tarjeta], [NOVIEMBRE, 9, 9]);
  assert.ok(Object.keys(g).every((d) => esHabil(iso(d))));
  [g, tarjeta] = ver('2026-10-01', '2026-10-31');
  assert.deepEqual([conGestiones(g), tarjeta], [{ '31/10/2026': 1 }, 1]);
  P.app.grMesSolo('2026-10');
  assert.deepEqual(conGestiones(globos(P.$('grDia').innerHTML)), { '31/10/2026': 1 }, 'por mes, igual que por fechas');
  P.app.grMesTodos();
  g = globos(P.$('grDia').innerHTML);
  assert.deepEqual([conGestiones(g), suma(g)], [Object.assign({ '03/11/2026': 1 }, NOVIEMBRE), 10]);
  assert.ok(appIna.APP.includes(DIAS_HABILES_NOTA));
});

test('tablero nuevo, totales del cliente y las dos apps: las mismas cifras por día y los mismos festivos', async () => {
  const S = L.onStaPreparar(STA.estadoCliente(db)), f = { ag: '', ent: '', serv: '', desde: '2026-11-01', hasta: '2026-11-30' };
  const porDia = (s) => Object.fromEntries(s.filter((x) => x.n).map((x) => [x.k.split('-').reverse().join('/'), x.n]));
  assert.deepEqual(porDia(L.onStaSerie(S, f, false)), NOVIEMBRE);
  const T = INA.totales(db, 'ina', { desde: f.desde, hasta: f.hasta });
  assert.deepEqual(porDia(L.onSerieSeguida(T.dias.map((x) => ({ d: x.dia, n: x.gestiones, citas: x.agendas })), f, T.hoy, false, T.festivos)), NOVIEMBRE);
  // Los festivos son los de la Malla, también los que un administrador agrega o quita.
  for (const x of [STA.estadoSupervisor(db), STA.estadoCliente(db), INA.estadoSupervisor(db, 'ina'), T]) assert.deepEqual(x.festivos, festivosGraficas(db, STA.ahora()));
  assert.ok(FEST.every((d) => festivosGraficas(db, '2026-12-22').includes(d)));
  const r = await request(app).get('/api/orlant/sta/estado').set({ Authorization: 'Bearer ' + sup });
  assert.ok(r.body.festivos.includes('2026-11-16'));
});

// ── El tope de la efectividad ──
function tablero() {
  const w = { console, setTimeout, module: undefined, document: { getElementById: () => null, querySelector: () => null, activeElement: null }, apiRequest: () => new Promise(() => {}) };
  w.window = w; vm.createContext(w);
  for (const f of ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-nuevo.js']) vm.runInContext(leer('public/js/' + f), w);
  return w;
}
test('efectividad de más de 100 %: eje hasta 100, el punto en el tope con su valor real, y nada fuera del marco', () => {
  const w = tablero();
  // Lunes 50 %, martes sin gestiones, miércoles 150 % (3 citas en 2 gestiones), jueves 100 %, viernes 1.000 %.
  w.dias = [['2026-11-23', 2, 1], ['2026-11-24', 0, 0], ['2026-11-25', 2, 3], ['2026-11-26', 1, 1], ['2026-11-27', 1, 10]].map(([k, n, citas]) => ({ k, n, citas, pct: n ? citas / n * 100 : null }));
  for (const ancho of [300, 700, 1180]) {
    w.svPonerAncho(ancho);
    const html = vm.runInContext("onStaSerieCard({ met: 'pct', porMes: false, attr: 'x', citas: 'Citas', serie: function () { return dias; } })", w), svg = /<svg[\s\S]*<\/svg>/.exec(html)[0];
    const [, W, H] = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg).map(Number);
    assert.deepEqual([...svg.matchAll(/class="on-sv-eje"[^>]*>([^<]*)</g)].map((m) => m[1]), ['0%', '25%', '50%', '75%', '100%'], 'el eje no pasa de 100 %');
    assert.deepEqual([...svg.matchAll(/class="on-sv-val"[^>]*>([^<]*)</g)].map((m) => m[1]), ['50%', '150%', '100%', '1.000%'], 'el valor real, escrito');
    assert.equal((svg.match(/class="on-sv-pasa"/g) || []).length, 2, 'dos marcas');
    assert.equal((svg.match(/class="on-sv-hueco"/g) || []).length, 2, 'y dos puntos normales');
    // Cada número escrito y cada dibujo, dentro del marco.
    for (const m of svg.matchAll(/ (?:cy|y|y1|y2)="(-?[\d.]+)"/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) <= H, 'y = ' + m[1] + ' con ' + ancho + ' px');
    for (const m of svg.matchAll(/ (?:cx|x1|x2)="(-?[\d.]+)"/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) <= W, 'x = ' + m[1]);
    for (const m of svg.matchAll(/ d="([^"]*)"/g)) for (const p of m[1].matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) assert.ok(Number(p[2]) >= 0 && Number(p[2]) <= H && Number(p[1]) >= 0 && Number(p[1]) <= W, m[1].slice(0, 60));
    assert.match(html, /Efectividad: &lt;b&gt;150%&lt;\/b&gt;/, 'y en el globo');
    assert.match(html, /on-ley-pasa[^>]*><\/i>Más de 100 %: va en el tope, con su valor/);
    // La línea sigue de largo el martes sin gestiones: un solo trazo con los cuatro días que tienen dato.
    const trazos = [...svg.matchAll(/<path d="([^"]*)" fill="none"/g)].map((m) => (m[1].match(/[ML]/g) || []).length);
    assert.deepEqual(trazos, [4], 'un solo trazo, sin hueco');
  }
  // Sin nada por encima de 100 no hay marca ni leyenda de más.
  const normal = vm.runInContext("dias = dias.slice(0, 2).concat(dias[3]); onStaSerieCard({ met: 'pct', porMes: false, attr: 'x', citas: 'Citas', serie: function () { return dias; } })", w);
  assert.doesNotMatch(normal, /on-sv-pasa|on-ley-pasa/);
  assert.ok(normal.includes(DIAS_HABILES_NOTA));
  assert.ok(!vm.runInContext("onStaSerieCard({ met: 'n', porMes: true, attr: 'x', citas: 'Citas', serie: function () { return [{ k: '2026-11', n: 2, citas: 1, pct: 50 }]; } })", w).includes(DIAS_HABILES_NOTA), 'por mes no hace falta la nota');
});
