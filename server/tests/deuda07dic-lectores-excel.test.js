// deuda07dic-lectores-excel.test.js — revisión de código repetido (07/12/2026). Los lectores de Excel eran copias y los
// arreglos de uno no llegaban a los otros:
// 1) WhatsApp perdía el AHT, ASA y ATA con formato de hora o texto «0:03:35», y 215 segundos los leía como 18.576.000.
// 2) Llamadas leía el ASA con formato de hora como una fracción de día.
// 3) Con una fila en blanco en medio, se miraba la celda de OTRA fila: el AHT, el % o la FECHA salían de la fila equivocada.
// Datos INVENTADOS; los archivos se arman y se leen con la misma librería y opciones de la página.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const JS = (f) => require(path.join(__dirname, '..', '..', 'public', 'js', f));
const X = JS('vendor/xlsx-0.20.3.full.min.js');
const L = JS('trafico-logic.js');
const W = JS('trafico-whatsapp-logic.js');
const A = JS('agendas-logic.js');
const T = JS('tipificacion-logic.js');

// Arma un .xlsx de verdad y lo lee como cargas.js. `formatos`: { CELDA: formato de Excel }.
function leer(filas, formatos, origen) {
  const ws0 = X.utils.aoa_to_sheet(filas, { origin: origen || 'A1' });
  for (const [ref, z] of Object.entries(formatos || {})) { assert.ok(ws0[ref], 'celda ' + ref); ws0[ref].z = z; }
  const wb0 = X.utils.book_new();
  X.utils.book_append_sheet(wb0, ws0, 'DATA');
  const ws = X.read(new Uint8Array(X.write(wb0, { type: 'buffer', bookType: 'xlsx' })), { type: 'array', sheetStubs: true, cellNF: true }).Sheets.DATA;
  return { ws, aoa: X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: null }) };
}
function enZonas(fn) {
  const antes = process.env.TZ;
  try { for (const tz of ['UTC', 'America/Bogota']) { process.env.TZ = tz; fn(tz); } } finally { if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes; }
}
const tiempos = (f) => [f.asaSegundos, f.ataSegundos, f.ahtSegundos];
const CAB = {
  periodo: ['NOMBRE_COLA_WHATSAPP', 'FECHA INICIO', 'FECHA FIN', 'TOTAL WHATSAPP', 'WHATSAPP CONTESTADOS', 'ASA', 'ATA', 'AHT'],
  diario: ['SKILL_NAME', 'DATE', 'INBOUND_CALLS', 'ANSWER_CALLS', 'ABANDON_CALLS', 'ASA', 'ATA', 'AHT'],
  llamadas: ['DATE', 'SKILL_NAME', 'TOTAL LLAMADAS', 'LLAMADAS CONTESTADAS', 'LLAMADAS ABANDONADAS', 'ASA', 'ATA', 'AHT'],
};
const DATOS = {
  periodo: ['COLA', '2026-08-01', '2026-08-31', 10, 8],
  diario: ['COLA', '2026-08-03', 10, 8, 2],
  llamadas: ['2026-08-03', 'LINEA', 10, 8, 2],
};
const PARSE = { periodo: W.traficoWppParseFilas, diario: W.traficoWppParseFilas, llamadas: L.traficoParseFilas };

for (const tipo of Object.keys(CAB)) {
  test(`${tipo}: ASA, ATA y AHT salen iguales con formato de hora, texto o segundos`, () => enZonas((tz) => {
    for (const [nombre, asa, aht, z] of [['hora', 80 / 86400, 215 / 86400, 'h:mm:ss'], ['texto', '0:01:20', '0:03:35'], ['segundos', 80, 215]]) {
      const h = leer([CAB[tipo], [...DATOS[tipo], asa, asa, aht]], z ? { F2: z, G2: z, H2: z } : {});
      const r = PARSE[tipo](h.aoa, h.ws);
      assert.ifError(r.error);
      assert.deepEqual(tiempos(r.filas[0]), [80, 80, 215], nombre + ' ' + tz);
    }
  }));
  test(`${tipo}: un tiempo vacío o «----» queda sin dato, nunca 0`, () => {
    const h = leer([CAB[tipo], [...DATOS[tipo], null, '', '----']]);
    assert.deepEqual(tiempos(PARSE[tipo](h.aoa, h.ws).filas[0]), [undefined, undefined, undefined]);
  });
  test(`${tipo}: una fecha de calendario en el AHT no es un tiempo`, () => {
    const h = leer([CAB[tipo], [...DATOS[tipo], 80, 80, 46237]], { H2: 'dd/mm/yyyy' });
    assert.deepEqual(tiempos(PARSE[tipo](h.aoa, h.ws).filas[0]), [80, 80, undefined]);
  });
}

test('WhatsApp: los segundos con miles de Wolkvox («27,554.56») siguen igual', () => {
  const h = leer([CAB.diario, [...DATOS.diario, '27,554.56', '9,230', '----']]);
  assert.deepEqual(tiempos(W.traficoWppParseFilas(h.aoa, h.ws).filas[0]), [27554.56, 9230, undefined]);
});

test('llamadas: con filas en blanco, o la tabla corrida en la hoja, cada día conserva su % y su AHT', () => enZonas((tz) => {
  const cab = ['DATE', 'SKILL_NAME', 'TOTAL LLAMADAS', 'LLAMADAS CONTESTADAS', 'SERVICE_LEVEL_20SEC', 'AHT'];
  const dia = (d, sl, aht) => ['2026-08-0' + d, 'LINEA', 10, 8, sl, aht / 86400];
  const filas = [cab, dia(3, 0.8, 100), [], [], dia(4, 0.7, 200), dia(5, 0.6, 300), []];
  for (const [origen, c, r] of [['A1', ['E', 'F'], 1], ['C4', ['G', 'H'], 4]]) {
    const fmt = {};
    for (const k of [1, 4, 5]) { fmt[c[0] + (r + k)] = '0%'; fmt[c[1] + (r + k)] = 'h:mm:ss'; }
    const h = leer(filas, fmt, origen);
    assert.deepEqual(L.traficoParseFilas(h.aoa, h.ws).filas.map((f) => [f.fecha, f.serviceLevel20secPct, f.ahtSegundos]),
      [['2026-08-03', 80, 100], ['2026-08-04', 70, 200], ['2026-08-05', 60, 300]], origen + ' ' + tz);
  }
}));

test('WhatsApp diario: un % con formato de Excel se lee como %, no como fracción', () => {
  const cab = ['SKILL_NAME', 'DATE', 'INBOUND_CALLS', 'ANSWER_CALLS', 'SERVICE_LEVEL_5MIN'];
  const ok = leer([cab, ['COLA', '2026-08-03', 10, 8, 0.8]], { E2: '0.00%' });
  const r = W.traficoWppParseFilas(ok.aoa, ok.ws);
  assert.equal(r.filas[0].serviceLevel5minPct, 80);
  assert.deepEqual(r.avisos, []);
  const dudoso = leer([cab, ['COLA', '2026-08-03', 10, 8, 0.8]]);
  const r2 = W.traficoWppParseFilas(dudoso.aoa, dudoso.ws);
  assert.equal(r2.filas[0].serviceLevel5minPct, 0.8);
  assert.equal(r2.avisos.length, 1);
});

test('el aviso dice la fila que se ve en Excel', () => {
  const h = leer([CAB.llamadas, [...DATOS.llamadas], [], ['2026-08-04', '', 10, 8]]);
  assert.match(L.traficoParseFilas(h.aoa, h.ws).avisos.join(), /Fila 4\b/);
});

// 2026-08-03 = 46237; 04 = 46238; 05 = 46239.
test('agendas: con una fila en blanco en medio, cada cita conserva su fecha', () => enZonas((tz) => {
  const fila = (n, serial) => ['ASESOR ' + n, 'SEDE', 'EXAMEN ' + n, 'ESP', 'PROF', serial, 'GENERAL', 'ENT'];
  const h = leer([A.AGENDAS_COLUMNAS.map((c) => c.label), fila(1, 46237.5), [], fila(2, 46238.5), fila(3, 46239.5)],
    { F2: 'dd/mm/yyyy h:mm', F4: 'dd/mm/yyyy h:mm', F5: 'dd/mm/yyyy h:mm' });
  const r = A.agendasParseFilas(h.aoa, h.ws);
  assert.ifError(r.error);
  assert.deepEqual(r.filas.map((f) => f.fechaSolicitud), ['2026-08-03 12:00:00', '2026-08-04 12:00:00', '2026-08-05 12:00:00'], tz);
}));

test('tipificación: con una fila en blanco en medio, cada llamada conserva su fecha', () => enZonas((tz) => {
  const h = leer([['AGENT_NAME', 'DATE', 'DESCRIPTION_COD_ACT', 'SKILL_NAME'], ['A', 46237.5, 'T', 'S'], [], ['B', 46238.5, 'T', 'S'], ['C', 46239.5, 'T', 'S']],
    { B2: 'dd/mm/yyyy h:mm', B4: 'dd/mm/yyyy h:mm', B5: 'dd/mm/yyyy h:mm' });
  const r = T.tipificacionParseFilas(h.aoa, h.ws, 'LLAMADAS');
  assert.ifError(r.error);
  assert.deepEqual(r.filas.map((f) => f.fecha), ['2026-08-03', '2026-08-04', '2026-08-05'], tz);
}));

test('posición de las celdas: coincide con la librería en hojas al azar', () => {
  let s = 7;
  const azar = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let k = 0; k < 300; k++) {
    const origen = X.utils.encode_cell({ r: Math.floor(azar() * 4), c: Math.floor(azar() * 30) });
    const filas = [];
    for (let i = 0; i < 2 + Math.floor(azar() * 12); i++) filas.push(azar() < 0.35 ? [] : [0, 1, 2].map((c) => (azar() < 0.3 ? (azar() < 0.5 ? null : '') : i * 10 + c + 1)));
    filas[0] = [900, 901, 902];
    const h = leer(filas, {}, origen);
    const pos = L.traficoPosicionCeldas(h.aoa, h.ws);
    assert.ok(pos, 'caso ' + k);
    h.aoa.forEach((row, i) => row.forEach((v, c) => {
      const cel = h.ws[X.utils.encode_cell({ r: pos.fila(i), c: pos.col(c) })];
      assert.equal(cel && cel.t !== 'z' && cel.v !== undefined ? cel.v : null, v, `caso ${k}, fila ${i}, columna ${c}`);
    }));
  }
});

test('sin la hoja (API de Wolkvox) todo sigue igual; hoja y filas que no cuadran: no se adivina', () => {
  assert.equal(L.traficoPosicionCeldas([[1]], null), null);
  assert.equal(L.traficoPosicionCeldas([[1], [2], [3]], { '!ref': 'A1:A5', A1: { t: 'n', v: 1 }, A5: { t: 'n', v: 3 } }), null);
  assert.deepEqual(tiempos(W.traficoWppParseFilas([CAB.diario, [...DATOS.diario, '80', '80', '215']]).filas[0]), [80, 80, 215]);
});

test('WhatsApp usa los mismos ayudantes de Llamadas', () => {
  for (const v of [0.0024884259259259, '0:03:35', '3:35', 215, '', null, '----']) assert.equal(W.traficoWppSegundosDesdeFraccionDia(v), L.traficoSegundosDesdeFraccionDia(v));
  for (const v of ['TOTAL', 'Gran total', 'COLA TOTALIZADORA', '', null]) assert.equal(W.traficoWppEsFilaTotal(v), L.traficoEsFilaTotal(v));
});
