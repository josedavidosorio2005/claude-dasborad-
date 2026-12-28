// orlant-nuevo-visual-10dic.test.js — revisión visual de Edwin (10/12/2026): el ORLANT nuevo se ve como su HTML
// (Plataforma_Llamadas_Orlant.html): gráficas en SVG con su forma, ejes y escalas, en su orden y sin lo que él no puso
// (tablas «Detalle por día», Excel, avisos). La gráfica «infinita» ya no existe: el tablero abre en el último mes con
// datos y cada gráfica tiene un tamaño fijo (viewBox), con los rótulos del eje x espaciados y sin números en cada punto
// cuando hay más de 31 días. De la plataforma quedan el logo y la paleta. Los datos y las fórmulas no cambian.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
// En el navegador, orlant-nuevo-logic.js y orlant-nuevo-svg.js son scripts globales que se cargan antes del tablero.
for (const f of ['orlant-nuevo-logic.js', 'orlant-nuevo-svg.js']) vm.runInThisContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), { filename: f });
const SV = require(path.join(PUB, 'js', 'orlant-nuevo-svg.js'));
const ON = require(path.join(PUB, 'js', 'orlant-nuevo.js'));
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');
const CSS = fs.readFileSync(path.join(PUB, 'css', 'orlant-nuevo.css'), 'utf8');

const SK = ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES'];
function dias(desde, hasta) {
  const out = [];
  for (let t = Date.parse(desde + 'T12:00:00Z'); t <= Date.parse(hasta + 'T12:00:00Z'); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
// Datos inventados con la forma de GET /api/orlant/nuevo/datos (solo el Flujo de llamadas).
function datos(desde, hasta) {
  const call = [];
  dias(desde, hasta).forEach((d, j) => SK.forEach((s, k) => call.push({ s, d, i: 100 + j + k, a: 90 + j, b: 10, n10: 70, n20: 72 + (j % 12), n30: 85, asa: 20, ata: 30, aht: 240 })));
  return { campana: 'ORLANT', call, mot: [], ocu: [], agd: [], wpp: [], wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [], chatsInfo: { total: 0, sinCola: 0 }, ocw: [],
    agx: { sede: [], esp: [], ent: [] }, ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [] };
}
const cuenta = (s, re) => (s.match(re) || []).length;
const etq = (d, largo) => (largo ? 'día ' : '') + d.slice(8, 10) + '/' + d.slice(5, 7);
const flujo = (n) => {
  const ds = dias('2026-08-01', '2026-12-31').slice(0, n);
  return SV.svFlujo({ dias: ds, filas: ds.map((d, j) => ({ i: 300 + j, a: 280 + j, n20: 70 + (j % 20) })), tips: ds.map(() => 'x'), ns: true, unidad: 'LLAMADAS',
    c: { ent: '#111111', ate: '#222222', ns: '#333333' }, ct: { ent: '#111111', ate: '#222222' }, etq, titulo: 'Flujo' });
};

test('escalas como las del HTML: pasos «bonitos», techo de % en 100 y de tiempos en minutos', () => {
  assert.equal(SV.svPaso(0.7), 0.8);
  assert.equal(SV.svPaso(0.546), 0.6, 'sin ruido de coma flotante');
  assert.equal(SV.svPaso(13), 15);
  assert.equal(SV.svPaso(170), 200);
  assert.equal(SV.svNiceUp(81, 'p'), 100);
  assert.equal(SV.svNiceUp(34, 'p'), 40);
  assert.equal(SV.svNiceUp(250, 't'), 480);
  assert.equal(SV.svNiceUp(50, 't'), 60);
  assert.equal(SV.svNiceUp(1300, 'n'), 1600);
  // Un eje de 0 a 2 no repite «1» y «2».
  assert.deepEqual([0, 0.5, 1, 1.5, 2].map(SV.svEje), ['0', '0,5', '1', '1,5', '2']);
});

test('eje x: rótulos largos con pocos días, cortos con un mes y espaciados con muchos días', () => {
  const ancho = SV.SV_W - 120;
  assert.deepEqual(SV.svEjeX(7, ancho), { paso: 1, largo: true, fs: 12.5 });
  assert.equal(SV.svEjeX(25, ancho).largo, false);
  assert.equal(SV.svEjeX(25, ancho).paso, 1);
  const e = SV.svEjeX(110, ancho);
  assert.ok(e.paso >= 3, 'con 110 días se salta rótulos');
  assert.ok(Math.ceil(110 / e.paso) <= 40);
});

test('la gráfica «infinita»: con 110 días el Flujo tiene el mismo tamaño, sin un número por barra ni rótulos amontonados', () => {
  const corto = flujo(15), largo = flujo(110);
  for (const svg of [corto, largo]) {
    assert.match(svg, /^<svg class="on-sv" viewBox="0 0 1400 470" width="100%"/);
    assert.doesNotMatch(svg, /<svg[^>]*\sheight=/, 'sin alto fijo en px: crece con el ancho y nunca se estira');
  }
  assert.equal(cuenta(corto, /class="on-sv-val on-sv-val-sin"/g), 30, 'con 15 días: el número de recibidas y atendidas en cada barra, como el HTML');
  assert.equal(cuenta(largo, /class="on-sv-val on-sv-val-sin"/g), 0, 'con más de 31 días no se escriben (se ven al pasar el mouse)');
  assert.ok(cuenta(largo, /class="on-sv-x"/g) <= 40, 'rótulos del eje x espaciados');
  assert.equal(cuenta(largo, /<rect x=/g), 220, 'todas las barras siguen ahí');
});

test('abre en el último mes con datos (no en «Todos»), y «Limpiar» vuelve a ese mes', () => {
  ON.onIniciar(datos('2026-08-01', '2026-12-09'));
  assert.equal(ON._on.f.anio, '2026');
  assert.deepEqual(ON._on.f.meses, ['2026-12']);
  assert.equal(ON._onPeriodoTxt(), 'Diciembre 2026');
  assert.match(JS, /case 'limpiar':[^\n]*\n[^\n]*f\.meses = _onMesPorDefecto\(\)/);
});

test('Tráfico inbound: filtros, botones de línea, 9 tarjetas + «Ver más» y la gráfica; nada debajo', () => {
  ON.onIniciar(datos('2026-11-03', '2026-12-09'));
  ON._on.metrica = null;
  const html = ON.onInboundHtml();
  const orden = ['on-filtros--flujo', 'class="on-quick"', 'class="on-kpis"', 'on-chart-card', 'id="on-vermas-dlg"'].map((k) => html.indexOf(k));
  orden.forEach((i, j) => assert.ok(i !== -1 && (j === 0 || i > orden[j - 1]), 'orden ' + j));
  assert.equal(cuenta(html, /class="on-card on-kpi/g), 9);
  assert.match(html, /<button type="button" class="on-mas" data-on-accion="vermas"/);
  assert.match(html, /<svg class="on-sv" viewBox="0 0 1400 470"/);
  for (const fuera of ['Detalle por día', 'on-tabla', 'Excel', '<canvas', 'hasta las 7:00']) assert.ok(!html.includes(fuera), 'no debe estar: ' + fuera);
  // «Más indicadores»: la ventana del HTML con sus tarjetas y «Próximamente».
  assert.match(html, /<dialog class="on-dlg on-modal" id="on-vermas-dlg"/);
  for (const k of ['mot', 'acw', 'talk', 'ina', 'asi']) assert.match(html, new RegExp('class="on-mcard" data-on-metrica="' + k + '"'));
  assert.match(html, /on-mcard-soon[\s\S]*Próximamente/);
  assert.ok(!/domingos y festivos/.test(html), 'nuestras fórmulas cuentan todos los días: no se dice que se excluyen');
});

test('cada indicador abre su gráfica en SVG (sin Chart.js) y con «← Ver flujo de llamadas»', () => {
  ON.onIniciar(datos('2026-11-03', '2026-11-30'));
  for (const k of ['i', 'n20', 'pa', 'pb', 'aht', 'asa']) {
    ON._on.metrica = k;
    const g = ON.onGraficaHtml();
    assert.match(g, /class="on-sv"/, k);
    assert.match(g, /data-on-accion="volver"[^>]*>← Ver flujo de llamadas</, k);
    assert.ok(!g.includes('<canvas'), k);
  }
  ON._on.metrica = 'i'; ON._on.porLinea = true;
  const porLinea = ON.onGraficaHtml();
  assert.equal(cuenta(porLinea, /class="on-mpanel"/g), 3, 'un panel por línea, como el HTML');
  assert.match(porLinea, /Número de llamadas por día/);
  ON._on.metrica = null;
});

test('lo que llega de los datos va escapado en las gráficas y en el globo', () => {
  const malo = '<img src=x onerror=alert(1)>';
  const a = SV.svPorAsesor({ items: [{ n: malo, v: 50, tip: SV.svEsc(malo) }], max: 100, ejeTxt: String, valTxt: String, c: '#123456', titulo: malo });
  assert.ok(!a.includes('<img'), 'por asesor');
  const h = SV.svHbars([{ label: malo, n: 3, c: '#123456', sub: malo }], 3, { fmtN: String, fmtP: String });
  assert.ok(!h.includes('<img'), 'barras');
  const t = SV.svTorta([{ name: malo, n: 2, c: '#123456' }, { name: malo, n: 1, otros: true }], 3, 'llamadas', () => ({ color: '#000000', halo: null }));
  assert.ok(!t.includes('<img'), 'torta');
});

test('pantalla: se carga orlant-nuevo-svg.js antes del tablero; el CSS no trae colores fijos y usa la letra del HTML', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const a = html.indexOf('<script src="js/orlant-nuevo-svg.js"></script>'), b = html.indexOf('<script src="js/orlant-nuevo.js"></script>');
  assert.ok(a !== -1 && a < b);
  assert.match(CSS, /#on-host,\.on-totales\{font-family:"Segoe UI",system-ui/); // .on-totales: el mismo diseño en el ORLANT de siempre (22/12)
  assert.doesNotMatch(CSS.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b/);
  // Los colores de las series salen de la paleta (--serie-N), nunca de los verdes, naranjas o rojos del HTML.
  assert.doesNotMatch(JS + fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo-svg.js'), 'utf8'), /#(?:74B859|4FD8FF|FF5C6C|25D366|F59E0B)\b/i);
});

test('Calidad se queda al final del menú, con las gráficas SVG del HTML (por mes, por asesor y torta), sin Chart.js', () => {
  assert.deepEqual(ON.ON_SECCIONES.map((s) => s.key), ['inbound', 'servicio', 'unicas', 'salidas', 'horas', 'tipllam', 'encuesta', 'tipcdr', 'outbound', 'ttrafico', 'agendas', 'agbases', 'tipif', 'inaesp', 'encuestas', 'calidad', 'errores', 'lineasint', 'proactivas', 'equidad']); // 'unicas', 'salidas', 'horas', 'tipllam' y 'encuesta', solo de MOBILIZE (24/12); 'tipcdr', de Infondo y Bivett (28/12); 'ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'errores' y 'lineasint', solo de Clínica Aurora (23/12); «STA y gestiones proactivas» (23/12) y Equidad (14/12) van después
  assert.ok(!/<canvas|new Chart\(|onDibujarCalidad/.test(JS));
  for (const f of ['calidad-nombre-clave.js', 'calidad-equipo-logic.js', 'calidad-asesor-logic.js', 'orlant-nuevo-logic.js']) if (fs.existsSync(path.join(PUB, 'js', f))) vm.runInThisContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), { filename: f });
  Object.assign(globalThis, { CG: '#111111', CO: '#222222', CR: '#333333' });
  const malo = '<img src=x>';
  const m = (id, asesor, fecha, puntaje) => ({ id, asesor, fecha, mes: fecha.slice(0, 7), puntaje, answers: {} });
  ON._on.cal.datos = { plantillas: [], monitoreos: [m(1, 'ANA UNO', '2026-11-03', 60), m(2, 'BETO DOS', '2026-11-04', 95), m(3, malo, '2026-12-01', 80)] };
  ON._on.cal.meses = ['2026-11'];
  const h = ON.onCalidadHtml();
  assert.equal(cuenta(h, /<svg class="on-sv/g), 3);
  assert.ok(!h.includes(malo));
  assert.match(h, /aria-label="Monitoreos por clasificación"/);
  // Por mes: los 2 meses, solo el elegido lleno. Por asesor: de mayor a menor.
  assert.equal(cuenta(h, /r="6.5"/g), 1);
  const asesores = h.slice(h.indexOf('aria-label="Calificación definitiva por asesor"'));
  assert.ok(asesores.indexOf('BETO DOS') < asesores.indexOf('ANA UNO'));
  // Sin monitoreos: aviso, sin gráficas.
  ON._on.cal.datos = { plantillas: [], monitoreos: [] };
  assert.ok(!/<svg/.test(ON.onCalidadHtml()));
  ON._on.cal.datos = null; ON._on.cal.meses = null;
});

test('Agendas: con más de 62 días abre «Por mes»; con pocos días, por día (los botones de Inbound desde el 21/12)', () => {
  const agd = (desde, hasta) => dias(desde, hasta).flatMap((d, j) => [[d, '3P', 'ASESOR UNO', 5 + (j % 3)], [d, 'GENERAL', 'ASESOR DOS', 4]]);
  ON._on.agd.mes = null;
  ON.onIniciar(Object.assign(datos('2026-11-03', '2026-11-19'), { agd: agd('2026-11-03', '2026-11-19') }));
  assert.match(ON.onAgendasHtml(), /<h4>Agendas por día<\/h4>/);
  ON.onIniciar(Object.assign(datos('2026-08-01', '2026-12-09'), { agd: agd('2026-08-01', '2026-12-09') }));
  const h = ON.onAgendasHtml();
  assert.match(h, /<h4>Agendas por mes<\/h4>/);
  assert.match(h, /data-on-agdper="mes" class="on" aria-pressed="true"/);
  assert.match(h, /Promedio por día \(131 días\)/, 'el promedio sigue siendo por día');
  ON._on.agd.mes = false; // quien elige «Por día» lo ve por día
  assert.match(ON.onAgendasHtml(), /<h4>Agendas por día<\/h4>/);
  ON._on.agd.mes = null;
});
