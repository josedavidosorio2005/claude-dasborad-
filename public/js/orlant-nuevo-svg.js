// orlant-nuevo-svg.js — las gráficas del ORLANT nuevo dibujadas como en el HTML de Edwin (revisión de Edwin del
// 10/12/2026: «la visual no se respeta»). Son SVG de 1400 de ancho que ocupan el 100 % de su tarjeta, con las mismas
// formas, ejes, escalas y etiquetas del HTML (Plataforma_Llamadas_Orlant.html, fuera del repo). Lo único que cambia es
// el color: las series salen de la paleta de la plataforma (paleta.css, que charts.js deja en PC y PALETA_TEXTO) y lo
// demás (rejilla, textos, metas, semáforo, halo de las etiquetas) de las variables del tema, por las clases on-sv-*
// de orlant-nuevo.css. Funciones puras: reciben los números ya calculados (orlant-nuevo-logic.js) y devuelven HTML.
// Con muchos puntos (más de un mes por día) las etiquetas del eje X se espacian y los números encima de cada punto
// se ocultan (el detalle queda en el globo al pasar el mouse): así la gráfica no se vuelve una franja «infinita».
// Revisión final (10/12/2026): donde los 1400 no caben, el dibujo se hace a la medida de su tarjeta (svPonerAncho). Fijos, se
// encogía entero y en tabletas y celulares las letras quedaban de 2 a 6 px. Si los números no caben, sale uno de cada k.
'use strict';

var SV_W = 1400;
var SV_MUCHOS = 31; // más puntos que un mes por día: sin número encima de cada barra o punto
var SV_CHICO = 620; // ancho del dibujo en un celular: márgenes cortos y, por asesor, barras con el nombre completo
var _svAncho = SV_W;
// Ancho del dibujo para una tarjeta de px pixeles: los 1400 del HTML, o menos si así cada unidad midiera menos de 0,86 px (una
// letra de 12 se ve de 10). Sin dato (pruebas, tablero oculto), 1400.
function svAnchoDe(px) { return px > 0 ? Math.max(300, Math.min(SV_W, Math.round(px / 0.86))) : SV_W; }
function svPonerAncho(px) { _svAncho = svAnchoDe(px); return _svAncho; }
function svEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function _svR(v) { return Math.round(v * 10) / 10; }
function _svMax(l) { var m = -Infinity; for (var i = 0; i < l.length; i++) if (l[i] != null && l[i] > m) m = l[i]; return m; }
function _svMin(l) { var m = Infinity; for (var i = 0; i < l.length; i++) if (l[i] != null && l[i] < m) m = l[i]; return m; }
function _svId() { return 'sv' + Math.random().toString(36).slice(2, 9); }

// Escala de 4 tramos del HTML: el primer [1, 1,5, 2, 2,5, 3, 4, 5, 6, 8, 10] × 10^k que cubre v.
function svPaso(v) {
  var p = Math.pow(10, Math.floor(Math.log10(v > 0 ? v : 1)));
  var l = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  // toPrecision: 6 × 0,1 da 0,6000000000000001 en coma flotante.
  for (var i = 0; i < l.length; i++) if (l[i] * p >= v) return +(l[i] * p).toPrecision(12);
  return +(10 * p).toPrecision(12);
}
// niceUp del HTML (indicador por día): % hasta 100 (o de 10 en 10), tiempos de minuto en minuto (o de 4 en 4 min).
function svNiceUp(v, kind) {
  if (kind === 'p') return v > 60 ? 100 : Math.max(10, Math.ceil(v / 10) * 10);
  if (kind === 't') return v > 240 ? Math.ceil(v / 240) * 240 : Math.max(60, Math.ceil(v / 60) * 60);
  if (!(v > 0)) return 10;
  var p = Math.pow(10, Math.floor(Math.log10(v)));
  var l = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
  // toPrecision: 6 × 0,1 da 0,6000000000000001 en coma flotante.
  for (var i = 0; i < l.length; i++) if (l[i] * p >= v) return +(l[i] * p).toPrecision(12);
  return +(10 * p).toPrecision(12);
}
// Etiquetas del eje X: como el HTML («mar 3/11») si caben; si no, «3/11»; si tampoco, una de cada k. Por mes ocupan más
// («Septiembre 2026», «sep 26»).
function svEjeX(n, ancho, meses) {
  var slot = ancho / Math.max(n, 1), l = meses ? 108 : 58, c = meses ? 44 : 34;
  if (slot >= l) return { largo: true, paso: 1, fs: 12.5 };
  if (slot >= c) return { largo: false, paso: 1, fs: 11.5 };
  return { largo: false, paso: Math.ceil(c / slot), fs: 11.5 };
}
function _svPorMes(k) { return /^\d{4}-\d{2}$/.test(String(k)); }
// Cada cuántos puntos cabe un número encima: 1 = en todos; 0 = en ninguno (más de un mes por día). Si el número es más
// ancho que su espacio, el primero (y el último) se corre hacia adentro para no salirse (_svVal): el paso cuenta ese corrimiento.
function _svCada(n, bw, textos, fs) {
  if (n > SV_MUCHOS) return 0;
  var l = 1;
  textos.forEach(function (t) { l = Math.max(l, String(t).length); });
  var a = l * fs * 0.58 + 3, corre = Math.max(0, (a - bw) / 2);
  return Math.max(1, Math.ceil((a + corre) / bw));
}
// Dónde va el texto de una línea de referencia («Promedio…», «Meta…») sin tapar los números: a la derecha o a la izquierda,
// debajo o encima de la línea (arriba: primero encima); si ahí tapa alguno, entre dos puntos o en el techo de la gráfica.
// pts: [[x, y]] (el número de cada punto va encima). -> [x, y, ancla, números que tapa]
function _svLugarRef(pts, y, x1, x2, ancho, arriba, techo) {
  var op = [[x2 - 4, y + 17, 'end'], [x1 + 6, y + 17, 'start'], [x2 - 4, y - 7, 'end'], [x1 + 6, y - 7, 'start']];
  if (arriba) op = [op[2], op[3], op[0], op[1]];
  for (var j = 1; j < pts.length; j++) if (pts[j] && pts[j - 1] && pts[j][0] - pts[j - 1][0] > ancho + 40) op.push([(pts[j][0] + pts[j - 1][0]) / 2, y + (arriba ? -7 : 17), 'middle']);
  if (techo) op.push([x2 - 4, techo, 'end'], [x1 + 6, techo, 'start']);
  var mejor = op[0], menos = Infinity;
  op.forEach(function (q) {
    var a = q[2] === 'end' ? q[0] - ancho : q[2] === 'middle' ? q[0] - ancho / 2 : q[0], b = a + ancho;
    var choques = pts.filter(function (p) { return p && p[0] > a - 20 && p[0] < b + 20 && p[1] + 9 > q[1] - 11 && p[1] - 22 < q[1] + 3; }).length;
    if (choques < menos) { menos = choques; mejor = q; }
  });
  return mejor.concat([menos]);
}
// Porcentaje de las etiquetas de la gráfica (el HTML: «81,1%», «77%»).
function svPct(v) { return v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + '%'; }
function svNumero(v) { return v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('es-CO'); }
// Rótulo del eje: entero si lo es; si no, con un decimal (un eje de 0 a 2 no repite «1» y «2»).
function svEje(v) { return Math.abs(v - Math.round(v)) < 1e-9 ? svNumero(v) : (Math.round(v * 10) / 10).toLocaleString('es-CO'); }
// Nombre corto del asesor en el eje (el HTML): primera palabra y el primer apellido.
function svCorto(s) { var w = String(s || '').trim().split(/\s+/); return w.length > 2 ? w[0] + ' ' + (w.length > 3 ? w[2] : w[1]) : w.join(' '); }

function _svSvg(W, H, g, etiqueta) {
  return '<svg class="on-sv" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + svEsc(etiqueta || 'Gráfica') + '" preserveAspectRatio="xMidYMid meet">' + g + '</svg>';
}
function _svRejilla(x1, x2, y, txt, xTxt) {
  return '<line class="on-sv-rej" x1="' + x1 + '" x2="' + x2 + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="3 4"/>' +
    '<text class="on-sv-eje" x="' + (xTxt == null ? x1 - 10 : xTxt) + '" y="' + _svR(y + 4) + '" text-anchor="end" font-size="12">' + svEsc(txt) + '</text>';
}
function _svTip(x, y, w, h, html) { return '<rect class="on-sv-tip" x="' + _svR(x) + '" y="' + _svR(y) + '" width="' + _svR(w) + '" height="' + _svR(h) + '" fill="transparent" data-tip="' + svEsc(html) + '"/>'; }
// El número de un punto o de una barra, centrado sin salirse del área de la gráfica (_svZona): a los lados quedan las
// etiquetas de los ejes y «Meta 80%», y en un celular el número del primer día se les montaba encima.
var _svIzq = 0, _svDer = SV_W;
function _svZona(izq, der) { _svIzq = izq; _svDer = der; }
function _svVal(x, y, txt, fs, cls, color) {
  var m = String(txt).length * fs * 0.29;
  x = Math.max(_svIzq + m, Math.min(_svDer - m, x));
  return '<text class="on-sv-val' + (cls ? ' ' + cls : '') + '" x="' + _svR(x) + '" y="' + _svR(y) + '" text-anchor="middle" font-size="' + fs + '" font-weight="800"' + (color ? ' style="fill:' + color + '"' : '') + '>' + svEsc(txt) + '</text>';
}
function _svEjeXTxt(xs, etq, H, b, fs) {
  return xs.map(function (x) { return '<text class="on-sv-x" x="' + _svR(x[0]) + '" y="' + _svR(H - b + 19) + '" text-anchor="middle" font-size="' + fs + '">' + svEsc(etq(x[1])) + '</text>'; }).join('');
}
// Margen izquierdo para que el nombre girado del primero (anclado a la derecha, a -35°) no se salga del dibujo.
function _svIzqRot(nombres, l, r, W) {
  var n = Math.max(nombres.length, 1), largo = nombres.length ? svCorto(String(nombres[0]).toUpperCase()).length : 0;
  var falta = largo * 11.5 * 0.7 * 0.82 + 6 - (W - l - r) / n / 2; // mayúsculas: unos 0,7 em por letra
  return Math.max(l, Math.ceil(falta));
}
function _svXRot(X, nombres, H, b) {
  return nombres.map(function (n, i) { return '<text class="on-sv-x" transform="translate(' + _svR(X(i)) + ',' + (H - b + 14) + ') rotate(-35)" text-anchor="end" font-size="11.5">' + svEsc(svCorto(String(n).toUpperCase())) + '</text>'; }).join('');
}
function _svLinea(pts, color, ancho, clase) {
  var d = '', prev = false;
  pts.forEach(function (p) { if (p == null) { prev = false; return; } d += (prev ? 'L' : 'M') + _svR(p[0]) + ',' + _svR(p[1]); prev = true; });
  return d ? '<path' + (clase ? ' class="' + clase + '"' : '') + ' d="' + d + '" fill="none"' + (color ? ' stroke="' + color + '"' : '') + ' stroke-width="' + (ancho || 3) + '" stroke-linejoin="round"/>' : '';
}
function _svPunto(x, y, color, r, clase) {
  return '<circle class="' + (clase || 'on-sv-hueco') + '" cx="' + _svR(x) + '" cy="' + _svR(y) + '" r="' + (r || 5) + '"' + (color ? ' stroke="' + color + '"' : '') + ' stroke-width="2.4"/>';
}
// Un valor que pasa el tope de la gráfica (svPanel, o.tope): un triángulo en el borde de arriba.
function _svPasaTope(x, y, color) {
  return '<path class="on-sv-pasa" d="M' + _svR(x) + ',' + _svR(y - 7) + 'l7,12h-14Z" fill="' + color + '" stroke-width="1.6" stroke-linejoin="round"/>';
}
// Línea punteada de referencia con su texto (meta o promedio).
function _svRef(x1, x2, y, txt, clase, xTxt, yTxt, ancla) {
  return '<line class="' + clase + '" x1="' + x1 + '" x2="' + x2 + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="6 5" stroke-width="1.5"/>' +
    (txt ? '<text class="' + clase + '-t" x="' + _svR(xTxt) + '" y="' + _svR(yTxt) + '"' + (ancla ? ' text-anchor="' + ancla + '"' : '') + ' font-size="11.5" font-weight="700">' + svEsc(txt) + '</text>' : '');
}

// Línea del promedio, con su texto donde no tape los números (con halo, para leerlo sobre la línea de la serie). Si no hay
// sitio libre (todos los puntos cerca del promedio), tapa(x, y, txt) dice qué número de punto se omite (queda en el globo).
function _svPromedio(pts, x1, x2, y, txt, techo) {
  var an = txt.length * 6.4, l = _svLugarRef(pts, y, x1, x2, an, false, techo);
  var a = l[2] === 'end' ? l[0] - an : l[2] === 'middle' ? l[0] - an / 2 : l[0], b = a + an;
  return {
    g: '<line class="on-sv-prom" x1="' + x1 + '" x2="' + x2 + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="6 5" stroke-width="1.5"/>' +
      '<text class="on-sv-prom-t on-sv-halo" x="' + _svR(l[0]) + '" y="' + _svR(l[1]) + '" text-anchor="' + l[2] + '" font-size="11.5" font-weight="700">' + svEsc(txt) + '</text>',
    tapa: function (px, py, t) {
      var m = String(t).length * 12 * 0.29 + 2;
      return l[3] > 0 && px + m > a && px - m < b && py - 9 > l[1] - 13 && py - 24 < l[1] + 4;
    },
  };
}

// ── Leyenda (debajo de la gráfica, centrada, como el HTML) ──
// items: [{ t, c (color) | cls (clase del semáforo), forma: 'cuadro' | 'punto' | 'raya' | 'pasa' }]
function svLeyenda(items) {
  return items.length ? '<div class="on-leyenda">' + items.map(function (x) {
    return '<span><i class="on-ley-' + (x.forma || 'cuadro') + (x.cls ? ' ' + x.cls : '') + '"' + (x.c ? ' style="background:' + x.c + '"' : '') + '></i>' + svEsc(x.t) + '</span>';
  }).join('') + '</div>' : '';
}

// ── Flujo por día o por mes (renderVol del HTML; por mes desde el 15/12/2026) ──
// Llamadas: arriba la franja del nivel de servicio 20 s (su escala lo–100 % y la meta), abajo las barras de entrantes
// y atendidas con su número. WhatsApp: solo las barras. o = { dias, filas: [{ i, a, n20 }], ns, unidad, c: { ent, ate, ns },
// ct: { ent, ate } (tonos de texto), etq(d, largo), tips: [html], titulo,
// meta (% del nivel de servicio; sin ella no hay línea ni semáforo) }.
function svFlujo(o) {
  var k = o.campo || 'n20'; // lo que va en la franja de arriba: el nivel de servicio o, en Clínica Aurora, el de atención
  var n = o.dias.length, noNS = !o.ns, W = _svAncho, chico = W < SV_CHICO, H = noNS ? 380 : 470, pad = { l: chico ? 56 : 60, r: chico ? (noNS ? 12 : 48) : 60, t: 26, b: 34 };
  if (!n) return '';
  _svZona(pad.l, W - pad.r);
  var bw = (W - pad.l - pad.r) / n, cx = function (i) { return pad.l + bw * i + bw / 2; };
  var lT = pad.t + 18, lH = 120, lB = lT + lH;
  var nsVals = o.filas.filter(function (x) { return x.i && x[k] != null; }).map(function (x) { return x[k]; });
  var lo = Math.max(0, Math.min(60, Math.floor((Math.min(_svMin(nsVals), o.meta == null ? 100 : o.meta) - 8) / 10) * 10)), hi = 100;
  var yN = function (v) { return lB - lH * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo); };
  var bT = noNS ? pad.t + 34 : lB + 46, bB = H - pad.b, bH = bB - bT;
  var maxI = Math.max(0, _svMax(o.filas.map(function (x) { return x.i || 0; })));
  var max = svPaso(Math.max(maxI * 1.06, 4) / 4) * 4;
  var yB = function (v) { return bB - bH * (v || 0) / max; };
  var muchos = n > SV_MUCHOS, ex = svEjeX(n, W - pad.l - pad.r, _svPorMes(o.dias[0]));
  var gi = _svId(), ga = _svId();
  var g = '<defs><linearGradient id="' + gi + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + o.c.ent + '"/><stop offset="1" stop-color="' + o.c.ent + '" stop-opacity=".72"/></linearGradient>' +
    '<linearGradient id="' + ga + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + o.c.ate + '"/><stop offset="1" stop-color="' + o.c.ate + '" stop-opacity=".72"/></linearGradient></defs>';
  if (!noNS) {
    g += '<rect class="on-sv-ns-banda" x="' + pad.l + '" y="' + (lT - 14) + '" width="' + (W - pad.l - pad.r) + '" height="' + (lH + 28) + '" rx="10"/>';
    // El título va encima de la franja: dentro, tapaba el número de los primeros días.
    g += '<text class="on-sv-ns-t" x="' + (pad.l + 10) + '" y="' + (pad.t - 8) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.franja && k !== 'n20' ? o.franja.toUpperCase() : 'NIVEL DE SERVICIO 20 s') + '</text>';
    [lo, (lo + hi) / 2, hi].forEach(function (v) {
      var y = yN(v);
      g += '<line class="on-sv-ns-rej" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="3 4"/><text class="on-sv-ns-t" x="' + (W - pad.r + 10) + '" y="' + _svR(y + 4) + '" font-size="12">' + Math.round(v) + ' %</text>';
    });
    if (o.meta != null) g += _svRef(pad.l, W - pad.r, yN(o.meta), 'Meta ' + o.meta + '%', 'on-sv-meta', 2, yN(o.meta) + 4);
  }
  for (var i = 0; i <= 4; i++) g += _svRejilla(pad.l, W - pad.r, bB - bH * i / 4, svEje(max * i / 4));
  g += '<text class="on-sv-eje on-sv-eje-t" x="' + (pad.l + 10) + '" y="' + (bT - 14) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.unidad) + '</text>';
  var grp = Math.min(bw * 0.74, 130), gap = Math.min(grp * 0.1, 8), w = (grp - gap) / 2;
  var fs = w < 30 ? 10 : w < 40 ? 11 : 12.5;
  // Los números de las barras: los dos si caben; si no, el de las entrantes (o recibidos); si tampoco, ninguno (están en el globo).
  // Si los dos quedan tan juntos que se tocan (un mes completo), el de las entrantes sube un renglón.
  var dig = svNumero(maxI).length * fs * 0.6, nums = muchos ? 0 : w + gap >= dig * 0.85 ? 2 : bw >= dig + 2 ? 1 : 0;
  var cadaNs = Math.max(1, _svCada(0, bw, o.filas.map(function (x) { return svPct(x[k]); }), 12.5));
  var bars = '', labels = '', pts = [], xs = [];
  o.filas.forEach(function (x, j) {
    var c = cx(j), x1 = c - grp / 2, x2 = x1 + w + gap;
    bars += '<rect x="' + _svR(x1) + '" y="' + _svR(yB(x.i)) + '" width="' + _svR(w) + '" height="' + _svR(bB - yB(x.i)) + '" fill="url(#' + gi + ')" rx="' + (w > 8 ? 4 : 1) + '"/>';
    bars += '<rect x="' + _svR(x2) + '" y="' + _svR(yB(x.a)) + '" width="' + _svR(w) + '" height="' + _svR(bB - yB(x.a)) + '" fill="url(#' + ga + ')" rx="' + (w > 8 ? 4 : 1) + '"/>';
    var yi = yB(nums === 2 ? x.i : Math.max(x.i || 0, x.a || 0)) - 6, ya = yB(x.a) - 6;
    if (nums === 2 && w + gap < dig + 3 && Math.abs(yi - ya) < fs + 1) yi = Math.min(yi, ya - fs - 1);
    if (nums) labels += _svVal(nums === 2 ? x1 + w / 2 : c, yi, svNumero(x.i), fs, 'on-sv-val-sin', o.ct.ent);
    if (nums === 2) labels += _svVal(x2 + w / 2, ya, svNumero(x.a), fs, 'on-sv-val-sin', o.ct.ate);
    if (j % ex.paso === 0) xs.push([c, o.dias[j]]);
    if (x.i && !noNS && x[k] != null) pts.push([c, yN(x[k]), x[k], j]);
    labels += _svTip(pad.l + bw * j, pad.t, bw, H - pad.t - pad.b, o.tips[j]);
  });
  g += xs.map(function (x) { return '<text class="on-sv-x" x="' + _svR(x[0]) + '" y="' + (H - pad.b + 20) + '" text-anchor="middle" font-size="' + ex.fs + '">' + svEsc(o.etq(x[1], ex.largo)) + '</text>'; }).join('');
  var line = '';
  if (pts.length) {
    line += _svLinea(pts, o.c.ns, 2.6);
    pts.forEach(function (p) {
      var sin = o.meta == null, ok = !sin && p[2] >= o.meta;
      line += '<circle' + (sin ? ' fill="' + o.c.ns + '"' : ' class="' + (ok ? 'on-sv-ok' : 'on-sv-mal') + '"') + ' cx="' + _svR(p[0]) + '" cy="' + _svR(p[1]) + '" r="' + (muchos || bw < 14 ? 3.5 : 5) + '" stroke-width="2"/>';
      if (!muchos && p[3] % cadaNs === 0) line += _svVal(p[0], p[1] - 11, svPct(p[2]), 12.5, sin ? '' : ok ? 'on-sv-ok-t' : 'on-sv-mal-t');
    });
  }
  return _svSvg(W, H, g + bars + line + labels, o.titulo);
}

// ── Barras agrupadas con un % arriba (Gestión líneas internas de Clínica Aurora, 23/12/2026) ── Por día o, con `nombres`, por área. Desde el
// 24/12/2026, por mes en MOBILIZE: sin `pct` no lleva la franja de arriba, y `nulo` es lo que dice una barra sin dato («Pendiente»).
// o = { ks, series: [{ n, c, ct (tono de texto), v: [por grupo] }], pct: [% o null], cp (su color), franja, unidad, nombres, etq(k, largo), tip(j), titulo }.
// El número de cada barra se ve siempre que quepa, girado si hace falta (pedido de Edwin, Fase 314); si ni así, queda en el globo.
function svGrupos(o) {
  var n = o.ks.length, con = !!o.pct, W = _svAncho, chico = W < SV_CHICO, x1 = chico ? 48 : 60, x2 = W - (con ? chico ? 48 : 60 : chico ? 12 : 20), bw = (x2 - x1) / Math.max(n, 1), giro = !!o.nombres && bw < 110;
  if (!n) return '';
  var H = (con ? 470 : 360) + (giro ? 44 : 0), b = giro ? 78 : 34, lT = 44, lB = lT + 90, bT = con ? lB + 60 : 62, bB = H - b, cx = function (i) { return x1 + bw * i + bw / 2; };
  _svZona(x1, x2);
  var pct = o.pct || o.ks.map(function () { return null; }), ps = pct.filter(function (v) { return v != null; }), lo = ps.length ? Math.max(0, Math.min(60, Math.floor((_svMin(ps) - 8) / 10) * 10)) : 0, yP = function (v) { return lB - (lB - lT) * (v - lo) / (100 - lo); };
  var tope = _svMax(o.series.map(function (s) { return _svMax(s.v); })), max = svPaso(Math.max(tope * 1.06, 4) / 4) * 4, yB = function (v) { return bB - (bB - bT) * v / max; };
  var grp = Math.min(bw * 0.8, 190), sep = Math.min(grp * 0.04, 6), w = (grp - sep * (o.series.length - 1)) / o.series.length;
  var fs = w < 34 ? 10 : 12, cabe = w + sep >= svNumero(tope).length * fs * 0.6 + 2, girado = !cabe && w >= 8.5;
  var g = !con ? '' : '<rect class="on-sv-ns-banda" x="' + x1 + '" y="' + (lT - 14) + '" width="' + (x2 - x1) + '" height="' + (lB - lT + 28) + '" rx="10"/><text class="on-sv-ns-t" x="' + (x1 + 10) + '" y="18" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.franja) + '</text>';
  if (con) [lo, (lo + 100) / 2, 100].forEach(function (v) {
    g += '<line class="on-sv-ns-rej" x1="' + x1 + '" x2="' + x2 + '" y1="' + _svR(yP(v)) + '" y2="' + _svR(yP(v)) + '" stroke-dasharray="3 4"/><text class="on-sv-ns-t" x="' + (x2 + 8) + '" y="' + _svR(yP(v) + 4) + '" font-size="12">' + Math.round(v) + ' %</text>';
  });
  for (var i = 0; i <= 4; i++) g += _svRejilla(x1, x2, yB(max * i / 4), svEje(max * i / 4));
  g += '<text class="on-sv-eje on-sv-eje-t" x="' + (x1 + 10) + '" y="' + (bT - 32) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.unidad) + '</text>';
  o.series.forEach(function (s, q) {
    s.v.forEach(function (v, j) {
      var x = cx(j) - grp / 2 + q * (w + sep), y = yB(v), t = svNumero(v), m = x + w / 2;
      if (v == null && o.nulo) { if (w >= 8.5) g += '<text class="on-sv-x" transform="translate(' + _svR(m + 3.5) + ',' + _svR(bB - 6) + ') rotate(-90)" font-size="' + fs + '">' + svEsc(o.nulo) + '</text>'; return; }
      g += '<rect x="' + _svR(x) + '" y="' + _svR(y) + '" width="' + _svR(w) + '" height="' + _svR(bB - y) + '" fill="' + s.c + '" rx="' + (w > 8 ? 3 : 1) + '"/>';
      if (cabe) g += _svVal(m, y - 6, t, fs, 'on-sv-val-sin', s.ct);
      else if (girado) g += '<text class="on-sv-val on-sv-val-sin" transform="translate(' + _svR(m + 3.5) + ',' + _svR(y - 5) + ') rotate(-90)" font-size="' + fs + '" font-weight="800" style="fill:' + s.ct + '">' + svEsc(t) + '</text>';
    });
  });
  // Por áreas son grupos distintos: puntos sueltos, sin línea que los una.
  var cada = _svCada(0, bw, pct.map(svPct), 12.5), ex = svEjeX(n, x2 - x1, _svPorMes(o.ks[0]));
  if (!o.nombres) g += _svLinea(pct.map(function (v, j) { return v == null ? null : [cx(j), yP(v)]; }), o.cp, 2.6);
  pct.forEach(function (v, j) {
    if (v != null) g += '<circle cx="' + _svR(cx(j)) + '" cy="' + _svR(yP(v)) + '" r="' + (bw < 14 ? 3.5 : 5) + '" fill="' + o.cp + '"/>' + (j % cada === 0 ? _svVal(cx(j), yP(v) - 11, svPct(v), 12.5) : '');
    if (giro) g += '<text class="on-sv-x" transform="translate(' + _svR(cx(j) + 4) + ',' + (bB + 14) + ') rotate(-35)" text-anchor="end" font-size="11.5">' + svEsc(o.etq(o.ks[j])) + '</text>';
    else if (o.nombres || j % ex.paso === 0) g += '<text class="on-sv-x" x="' + _svR(cx(j)) + '" y="' + (bB + 20) + '" text-anchor="middle" font-size="' + ex.fs + '">' + svEsc(o.etq(o.ks[j], ex.largo)) + '</text>';
    g += _svTip(x1 + bw * j, 26, bw, bB - 26, o.tip(j));
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Un % por mes, en barras (Eficacia y Solución en primer contacto de MOBILIZE, 24/12/2026) ── El eje, siempre de 0 a 100 %. Los meses elegidos van
// llenos y con el nombre en negrita; los demás del año, solo con el borde. Un mes sin dato no lleva barra: dice por qué (`sin`), nunca 0 %.
// pts: [{ k, v (% o null), sel, sin, tip }], o = { c, ct (tono de texto), etq(k, largo), titulo }.
function svBarrasPct(pts, o) {
  var n = pts.length, W = _svAncho, chico = W < SV_CHICO, x1 = chico ? 46 : 64, x2 = W - (chico ? 12 : 20), bw = (x2 - x1) / Math.max(n, 1), w = Math.min(72, bw * 0.6);
  if (!n) return '';
  _svZona(x1, x2);
  // El número va encima de su barra; si no cabe, girado (pedido de Edwin, Fase 314).
  var gira = pts.some(function (x) { return x.v != null && svPct(x.v).length * 12.5 * 0.6 > bw; }), H = gira ? 360 : 340, t = gira ? 56 : 30, bB = H - 34, ex = svEjeX(n, x2 - x1, true);
  var cx = function (i) { return x1 + bw * i + bw / 2; }, Y = function (v) { return bB - (bB - t) * v / 100; }, g = '';
  var girado = function (x, y, txt, cls, est) { return '<text class="' + cls + '" transform="translate(' + _svR(x + 4) + ',' + _svR(y) + ') rotate(-90)" font-size="11.5"' + est + '>' + svEsc(txt) + '</text>'; };
  for (var i = 0; i <= 4; i++) g += _svRejilla(x1, x2, Y(25 * i), 25 * i + '%');
  pts.forEach(function (x, j) {
    if (x.v != null) {
      g += '<rect class="' + (x.sel ? 'on-sv-mes' : 'on-sv-mes on-sv-mes--otro') + '" x="' + _svR(cx(j) - w / 2) + '" y="' + _svR(Y(x.v)) + '" width="' + _svR(w) + '" height="' + _svR(bB - Y(x.v)) + '" rx="' + (w > 8 ? 4 : 1) + '" style="fill:' + o.c + ';stroke:' + (x.sel ? o.c : o.ct) + '"/>';
      g += gira ? girado(cx(j), Y(x.v) - 6, svPct(x.v), 'on-sv-val on-sv-val-sin', ' font-weight="800" style="fill:' + o.ct + '"') : _svVal(cx(j), Y(x.v) - 8, svPct(x.v), 12.5, 'on-sv-val-sin', o.ct);
    } else if (String(x.sin).length * 6.2 > bw) g += girado(cx(j), bB - 8, x.sin, 'on-sv-x', '');
    else g += '<text class="on-sv-x" x="' + _svR(cx(j)) + '" y="' + (bB - 10) + '" text-anchor="middle" font-size="11.5">' + svEsc(x.sin) + '</text>';
    if (j % ex.paso === 0) g += '<text class="on-sv-x' + (x.sel ? ' on-sv-x--sel' : '') + '" x="' + _svR(cx(j)) + '" y="' + (bB + 20) + '" text-anchor="middle" font-size="' + ex.fs + '">' + svEsc(o.etq(x.k, ex.largo)) + '</text>';
    g += _svTip(x1 + bw * j, t, bw, bB - t, x.tip);
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Salida por periodo (renderOut del HTML, 15/12/2026): franja de la contactabilidad arriba y barras de lo realizado abajo ──
// o = { pts: [{ k, v, p (% o null), tip }], prom, c: { bar, linea }, ct (tono de texto), franja, unidad, etq(k, largo), titulo }.
function svSalida(o) {
  var n = o.pts.length, W = _svAncho, chico = W < SV_CHICO, H = 470, pad = { l: chico ? 56 : 64, r: chico ? 48 : 60, t: 26, b: 34 };
  if (!n) return '';
  _svZona(pad.l, W - pad.r);
  var bw = (W - pad.l - pad.r) / n, cx = function (i) { return pad.l + bw * i + bw / 2; }, x2 = W - pad.r;
  var lT = pad.t + 18, lH = 120, lB = lT + lH, bT = lB + 46, bB = H - pad.b;
  var ps = o.pts.map(function (x) { return x.p; }).filter(function (v) { return v != null; });
  var lo = ps.length ? Math.max(0, Math.floor((_svMin(ps) - 8) / 10) * 10) : 0, hi = ps.length ? Math.min(100, Math.ceil((_svMax(ps) + 8) / 10) * 10) : 100;
  var yP = function (v) { return lB - lH * (v - lo) / ((hi - lo) || 1); };
  var max = svPaso(Math.max(_svMax(o.pts.map(function (x) { return x.v; })) * 1.1, 4) / 4) * 4, yB = function (v) { return bB - (bB - bT) * v / max; };
  var muchos = n > SV_MUCHOS, ex = svEjeX(n, x2 - pad.l, _svPorMes(o.pts[0].k)), w = Math.min(46, bw * 0.56), gi = _svId();
  var g = '<defs><linearGradient id="' + gi + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + o.c.bar + '"/><stop offset="1" stop-color="' + o.c.bar + '" stop-opacity=".72"/></linearGradient></defs>' +
    '<rect class="on-sv-ns-banda" x="' + pad.l + '" y="' + (lT - 14) + '" width="' + (x2 - pad.l) + '" height="' + (lH + 28) + '" rx="10"/>' +
    '<text class="on-sv-ns-t" x="' + (pad.l + 10) + '" y="' + (pad.t - 8) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.franja) + '</text>';
  [lo, (lo + hi) / 2, hi].forEach(function (v) {
    g += '<line class="on-sv-ns-rej" x1="' + pad.l + '" x2="' + x2 + '" y1="' + _svR(yP(v)) + '" y2="' + _svR(yP(v)) + '" stroke-dasharray="3 4"/><text class="on-sv-ns-t" x="' + (x2 + 10) + '" y="' + _svR(yP(v) + 4) + '" font-size="12">' + Math.round(v) + ' %</text>';
  });
  for (var i = 0; i <= 4; i++) g += _svRejilla(pad.l, x2, yB(max * i / 4), svEje(max * i / 4));
  g += '<text class="on-sv-eje on-sv-eje-t" x="' + (pad.l + 10) + '" y="' + (bT - 14) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.unidad) + '</text>';
  var cadaV = _svCada(n, bw, o.pts.map(function (x) { return svNumero(x.v); }), 11.5), cadaP = _svCada(n, bw, o.pts.map(function (x) { return x.p == null ? '' : svPct(x.p); }), 12);
  var linea = o.pts.map(function (x, j) { return x.p == null ? null : [cx(j), yP(x.p)]; });
  var pr = o.prom == null ? null : _svPromedio(linea.filter(Boolean), pad.l, x2, yP(o.prom), 'Promedio ' + svPct(o.prom), lT - 14);
  if (pr) g += pr.g;
  g += _svLinea(linea, o.c.linea, 2.6);
  o.pts.forEach(function (x, j) {
    g += '<rect x="' + _svR(cx(j) - w / 2) + '" y="' + _svR(yB(x.v)) + '" width="' + _svR(w) + '" height="' + _svR(bB - yB(x.v)) + '" fill="url(#' + gi + ')" rx="' + (w > 8 ? 4 : 1) + '"/>';
    if (cadaV && j % cadaV === 0) g += _svVal(cx(j), yB(x.v) - 6, svNumero(x.v), 11.5, 'on-sv-val-sin', o.ct);
    if (x.p != null) {
      g += _svPunto(cx(j), yP(x.p), o.c.linea, muchos || bw < 14 ? 3.5 : 4.5);
      if (cadaP && j % cadaP === 0 && !(pr && pr.tapa(cx(j), yP(x.p), svPct(x.p)))) g += _svVal(cx(j), yP(x.p) - 10, svPct(x.p), 12);
    }
    g += _svTip(pad.l + bw * j, pad.t, bw, H - pad.t - pad.b, x.tip);
  });
  g += _svEjeXTxt(o.pts.map(function (x, j) { return [cx(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.etq(k, ex.largo); }, H, pad.b, ex.fs);
  return _svSvg(W, H, g, o.titulo);
}

// ── Barras apiladas por periodo (no conectadas por resultado, ncChart del HTML, 15/12/2026) ──
// pts: [{ k, n, partes: [{ v, c }], tip }], o = { etq(k, largo), titulo }.
function svApiladas(pts, o) {
  var n = pts.length, W = _svAncho, chico = W < SV_CHICO, H = 340, p = { l: chico ? 52 : 64, r: chico ? 12 : 20, t: 28, b: 30 };
  if (!n) return '';
  _svZona(p.l, W - p.r);
  var bw = (W - p.l - p.r) / n, w = Math.min(46, bw * 0.58), bB = H - p.b, cx = function (i) { return p.l + bw * i + bw / 2; };
  var mx = svPaso(Math.max(_svMax(pts.map(function (x) { return x.n; })) * 1.12, 4) / 4) * 4, Y = function (v) { return bB - (bB - p.t) * v / mx; };
  var ex = svEjeX(n, W - p.l - p.r, _svPorMes(pts[0].k)), cada = _svCada(n, bw, pts.map(function (x) { return svNumero(x.n); }), 11.5), g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), svEje(mx * i / 4));
  pts.forEach(function (x, j) {
    var acc = 0;
    x.partes.forEach(function (q) { if (!q.v) return; g += '<rect x="' + _svR(cx(j) - w / 2) + '" y="' + _svR(Y(acc + q.v)) + '" width="' + _svR(w) + '" height="' + _svR(Y(acc) - Y(acc + q.v)) + '" style="fill:' + q.c + '"/>'; acc += q.v; });
    if (cada && j % cada === 0) g += _svVal(cx(j), Y(x.n) - 6, svNumero(x.n), 11.5);
    g += _svTip(p.l + bw * j, p.t, bw, bB - p.t, x.tip);
  });
  g += _svEjeXTxt(pts.map(function (x, j) { return [cx(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.etq(k, ex.largo); }, H, p.b, ex.fs);
  return _svSvg(W, H, g, o.titulo);
}

// ── Indicador por día o por mes (panel() del HTML): línea con área, número en cada punto y la meta ──
// M = { kind: 'p'|'t'|'n', f: formato, goal }, o = { H, showX, title, summary, etq(d, largo),
// tip(j): líneas de más en el globo (html), tope: eje fijo hasta ese valor (lo que lo pase va en el borde, con un triángulo y su valor
// real), seguida: un periodo sin dato no corta la línea }.
function svPanel(M, ds, vals, color, name, o) {
  // Con título: debajo de él queda sitio para los números (a 100 % lo tapaban); en el celular, el resumen va en otra línea.
  var W = _svAncho, chico = W < SV_CHICO, dosLineas = !!(o.title && o.summary && chico);
  var pad = { l: M.kind === 't' ? (chico ? 74 : 92) : (chico ? 46 : 64), r: chico ? 14 : 24, t: o.title ? (dosLineas ? 74 : 52) : 30, b: o.showX ? 30 : 12 };
  var H = o.H + (o.title ? pad.t - 40 : 0);
  var h = H - pad.t - pad.b, n = Math.max(ds.length, 1), bw = (W - pad.l - pad.r) / n;
  _svZona(pad.l, W - pad.r);
  var nn = vals.filter(function (v) { return v != null; });
  var ticks = o.H > 250 ? 4 : 2;
  var max = o.tope || svNiceUp(Math.max(_svMax(nn.concat([M.goal || 0, 0])), 0) * 1.18, M.kind);
  if (M.kind === 'n') max = Math.max(ticks, Math.ceil(max / ticks) * ticks);
  var pasa = function (v) { return !!o.tope && v > o.tope; };
  var yOf = function (v) { return pad.t + h - h * (pasa(v) ? max : v) / max; }, xOf = function (i) { return pad.l + bw * i + bw / 2; };
  var muchos = ds.length > SV_MUCHOS, ex = svEjeX(ds.length, W - pad.l - pad.r, ds.length && _svPorMes(ds[0]));
  var gid = _svId();
  var g = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".28"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>';
  if (o.title) {
    var xT = Math.max(8, pad.l - 50);
    g += '<circle cx="' + xT + '" cy="16" r="6" fill="' + color + '"/><text class="on-sv-titulo" x="' + (xT + 12) + '" y="21" font-size="15" font-weight="700">' + svEsc(name) + '</text>' +
      (o.summary ? '<text class="on-sv-x"' + (dosLineas ? ' x="' + (xT + 12) + '" y="41"' : ' x="' + (W - pad.r) + '" y="21" text-anchor="end"') + ' font-size="13">' + svEsc(o.summary) + '</text>' : '');
  }
  for (var i = 0; i <= ticks; i++) {
    var v = max * i / ticks;
    g += _svRejilla(pad.l, W - pad.r, pad.t + h - h * i / ticks, M.kind === 'p' ? Math.round(v) + '%' : M.kind === 'n' ? svEje(v) : M.f(v));
  }
  if (o.showX) g += _svEjeXTxt(ds.map(function (d, j) { return [xOf(j), d]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (d) { return o.etq(d, ex.largo); }, H, pad.b, ex.fs);
  var pts = vals.map(function (x, j) { return x == null ? null : [xOf(j), yOf(x)]; });
  var cada = _svCada(ds.length, bw, vals.filter(function (x) { return x != null; }).map(M.f), 12);
  if (M.goal) {
    var lm = _svLugarRef(pts, yOf(M.goal), pad.l, W - pad.r, 58);
    g += _svRef(pad.l, W - pad.r, yOf(M.goal), lm[3] ? '' : 'Meta ' + M.goal + '%', 'on-sv-meta', lm[0], lm[1], lm[2]); // está en el subtítulo y la leyenda
  }
  var linea = o.seguida ? pts.filter(Boolean) : pts;
  if (linea.length && linea.every(Boolean)) {
    g += '<path d="' + linea.map(function (p, j) { return (j ? 'L' : 'M') + _svR(p[0]) + ',' + _svR(p[1]); }).join('') + 'L' + _svR(linea[linea.length - 1][0]) + ',' + (pad.t + h) + 'L' + _svR(linea[0][0]) + ',' + (pad.t + h) + 'Z" fill="url(#' + gid + ')"/>';
  }
  g += _svLinea(linea, color, 2.6);
  vals.forEach(function (x, j) {
    if (x == null) return;
    g += pasa(x) ? _svPasaTope(xOf(j), yOf(x), color) : _svPunto(xOf(j), yOf(x), color, muchos || bw < 14 ? 3.5 : 4.5);
    if (cada && j % cada === 0) g += _svVal(xOf(j), yOf(x) - 11, M.f(x), 12);
  });
  ds.forEach(function (d, j) {
    g += _svTip(pad.l + bw * j, pad.t, bw, h, '<b>' + svEsc(o.etq(d, true)) + '</b><br><span style="color:' + color + '">●</span> ' + svEsc(name) + ': <b>' + svEsc(vals[j] == null ? '—' : M.f(vals[j])) + '</b>' + (o.tip ? o.tip(j) : ''));
  });
  return _svSvg(W, H, g, name);
}

// ── Línea por periodo con su promedio (inaLine del HTML: inasistencia, citas asistidas, chats al mismo tiempo) ──
// Sin `avg`, sin línea de promedio. debajo(x) -> { t, cls } | null: un texto bajo el punto (Clínica Aurora, 23/12/2026: la variación del mes).
// pts: [{ k, v }], o = { c, avg, fmt (cantidades) | null (%), fmtAvg, lbl(k), tip(x), h, max (techo fijo del eje) }.
function svLineaPeriodo(pts, o) {
  var W = _svAncho, chico = W < SV_CHICO, H = o.h || 300, p = { l: chico ? 52 : 64, r: chico ? 12 : 20, t: 30, b: 30 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(pts.length, 1);
  var top = Math.max(_svMax(pts.map(function (x) { return x.v; })), o.avg || 0, 1);
  _svZona(p.l, W - p.r);
  var F = o.fmt || svPct;
  var mx = o.max ? o.max : o.fmt ? svPaso(top * 1.15 / 4) * 4 : Math.max(4, Math.ceil(top * 1.2 / 4) * 4);
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - p.l - p.r, pts.length && _svPorMes(pts[0].k));
  var cada = _svCada(pts.length, bw, pts.map(function (x) { return F(x.v); }), 12);
  var g = '';
  for (var i = 0; i <= 4; i++) { var v = mx * i / 4; g += _svRejilla(p.l, W - p.r, Y(v), o.fmt ? svEje(v) : (Math.round(v * 10) / 10).toLocaleString('es-CO') + '%'); }
  var pr = o.avg == null ? { g: '', tapa: function () { return false; } } : _svPromedio(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), p.l, W - p.r, Y(o.avg), 'Promedio ' + (o.fmtAvg ? o.fmtAvg(o.avg) : o.fmt ? F(Math.round(o.avg)) : F(o.avg)), p.t - 14);
  g += pr.g;
  g += _svEjeXTxt(pts.map(function (x, j) { return [X(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, p.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    // o.sel: los puntos del periodo elegido van llenos (la línea muestra el año para dar contexto).
    var lleno = o.sel && o.sel.indexOf(x.k) !== -1;
    g += lleno ? '<circle cx="' + _svR(X(j)) + '" cy="' + _svR(Y(x.v)) + '" r="' + (muchos ? 4.5 : 6.5) + '" fill="' + o.c + '" stroke="' + o.c + '" stroke-width="2.4"/>' : _svPunto(X(j), Y(x.v), o.c, muchos || bw < 14 ? 3.5 : 5);
    if (cada && j % cada === 0 && !pr.tapa(X(j), Y(x.v), F(x.v))) g += _svVal(X(j), Y(x.v) - 11, F(x.v), 12);
    // Bajo el punto o, si quedaría encima del eje, sobre su cifra.
    var b = o.debajo ? o.debajo(x) : null, yb = Y(x.v) + 22;
    if (b && bw >= String(b.t).length * 6.4) g += _svVal(X(j), yb > p.t + h - 4 ? Y(x.v) - 26 : yb, b.t, 11, b.cls);
    g += _svTip(p.l + bw * j, p.t, bw, h, o.tip(x));
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Varias líneas por mes (Clínica Aurora, 23/12/2026: una por base de agendas y el total) ── Cada serie con su color y su figura.
// series: [{ n, v: [por periodo], c, forma: 'circulo'|'cuadro'|'triangulo'|'rombo', cifras: con sus números, ancho }], o = { fmt, etq(k, largo), h, titulo }.
function _svFigura(x, y, c, forma, r) {
  var f = { cuadro: 'M' + _svR(x - r) + ',' + _svR(y - r) + 'h' + 2 * r + 'v' + 2 * r + 'h' + -2 * r + 'Z', triangulo: 'M' + _svR(x) + ',' + _svR(y - r - 1) + 'l' + (r + 1) + ',' + 2 * r + 'h' + -2 * (r + 1) + 'Z',
    rombo: 'M' + _svR(x) + ',' + _svR(y - r - 1.5) + 'l' + (r + 1.5) + ',' + (r + 1.5) + 'l' + -(r + 1.5) + ',' + (r + 1.5) + 'l' + -(r + 1.5) + ',' + -(r + 1.5) + 'Z' }[forma];
  return f ? '<path d="' + f + '" style="fill:' + c + '"/>' : '<circle cx="' + _svR(x) + '" cy="' + _svR(y) + '" r="' + r + '" style="fill:' + c + '"/>';
}
function svLineas(ks, series, o) {
  var juntas = {};
  var n = ks.length, W = _svAncho, chico = W < SV_CHICO, H = o.h || 320, p = { l: chico ? 52 : 64, r: chico ? 12 : 20, t: 30, b: 30 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(n, 1);
  _svZona(p.l, W - p.r);
  var mx = svPaso(Math.max(_svMax(series.map(function (s) { return _svMax(s.v); })) * 1.15, 4) / 4) * 4;
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; }, ex = svEjeX(n, W - p.l - p.r, n && _svPorMes(ks[0])), g = '', arriba = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), svEje(mx * i / 4));
  g += _svEjeXTxt(ks.map(function (k, j) { return [X(j), k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.etq(k, ex.largo); }, H, p.b, ex.fs);
  series.slice().reverse().forEach(function (s) { // la primera queda encima
    var cada = s.cifras ? _svCada(n, bw, s.v.map(o.fmt), 12) : 0;
    g += '<g style="stroke:' + s.c + '">' + _svLinea(s.v.map(function (v, j) { return [X(j), Y(v)]; }), '', s.ancho || 2.4) + '</g>';
    s.v.forEach(function (v, j) {
      g += _svFigura(X(j), Y(v), s.c, s.forma, bw < 14 ? 3 : 4.5);
      if (cada && j % cada === 0) (juntas[j] || (juntas[j] = [])).push({ y: Y(v), t: o.fmt(v) });
    });
  });
  Object.keys(juntas).forEach(function (j) { _svJuntas(juntas[j], H - p.b).forEach(function (c) { arriba += _svVal(X(+j), c.y, c.t, 12); }); });
  g += arriba + ks.map(function (k, j) {
    return _svTip(p.l + bw * j, p.t, bw, h, '<b>' + svEsc(o.etq(k, true)) + '</b>' + series.map(function (s) { return '<br><span style="color:' + s.c + '">●</span> ' + svEsc(s.n) + ': <b>' + svEsc(o.fmt(s.v[j])) + '</b>'; }).join(''));
  }).join('');
  return _svSvg(W, H, g, o.titulo) + '<div class="on-leyenda">' + series.map(function (s) { return '<span><svg class="on-ley-fig" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' + _svFigura(7, 7, s.c, s.forma, 4.5) + '</svg>' + svEsc(s.n) + '</span>'; }).join('') + '</div>';
}

// Las cifras de varias líneas en un mismo punto del eje, sin montarse: la de arriba, sobre su punto; si otra línea pasa pegada, la suya va
// debajo del suyo. Si debajo no cabe (junto al eje o a otra cifra), suben una sobre otra. Dos iguales se escriben una vez.
function _svJuntas(pts, piso) {
  var l = pts.slice().sort(function (a, b) { return a.y - b.y; }), out = [], i = 0;
  while (i < l.length) {
    var g = [l[i++]];
    while (i < l.length && l[i].y - g[g.length - 1].y < 26) g.push(l[i++]);
    var ult = g[g.length - 1].y, libre = ult + 18 <= piso && !(i < l.length && l[i].y - ult < 46);
    g = g.filter(function (x, k) { return g.map(function (z) { return z.t; }).indexOf(x.t) === k; });
    if (g.length > 1 && libre) out.push({ y: ult + 21, t: g.pop().t });
    g.forEach(function (x, k) { out.push({ y: g[0].y - 11 - 14 * (g.length - 1 - k), t: x.t }); });
  }
  return out;
}

// ── Por asesor (renderOcu, renderOcuW, renderAcw y «Agendas por asesor» del HTML): línea de mayor a menor con el nombre
// corto girado. o = { items: [{ n, v, tip, cls (clase del punto) }], c, max, ejeTxt(v), valTxt(v), banda: [de, a, txt],
// ref: { v, txt, cls, izq }, linea100: true, pad, H, hueco (puntos huecos), valDebajo }.
function svPorAsesor(o) {
  var W = _svAncho;
  if (W < SV_CHICO) return svBarrasAsesor(o.items, { max: o.max, c: o.c, titulo: o.titulo, val: function (a) { return o.valTxt(a.v); } });
  var H = o.H || 400, p = Object.assign({ l: 60, r: 24, t: 30, b: 104 }, o.pad);
  p.l = _svIzqRot(o.items.map(function (a) { return a.n; }), p.l, p.r, W);
  var h = H - p.t - p.b, n = Math.max(o.items.length, 1), bw = (W - p.l - p.r) / n;
  _svZona(p.l, W - p.r);
  var cada = _svCada(1, bw, o.items.map(function (a) { return o.valTxt(a.v); }), 11.5);
  var mx = o.max, X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var g = '';
  if (o.banda) {
    // El nombre de la franja sale si no tapa ningún número (también está en la leyenda de abajo).
    var lb = _svLugarRef(o.items.map(function (a, j) { return [X(j), Y(a.v)]; }), Y(o.banda[1]), p.l, W - p.r, o.banda[2].length * 6.4, true);
    g += '<rect class="on-sv-banda-ok" x="' + p.l + '" y="' + _svR(Y(o.banda[1])) + '" width="' + (W - p.l - p.r) + '" height="' + _svR(Y(o.banda[0]) - Y(o.banda[1])) + '"/>' +
      (lb[3] ? '' : '<text class="on-sv-ok-t" x="' + _svR(lb[0]) + '" y="' + _svR(lb[1]) + '" text-anchor="' + lb[2] + '" font-size="11.5" font-weight="700">' + svEsc(o.banda[2]) + '</text>');
  }
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), o.ejeTxt(mx * i / 4));
  if (o.linea100) g += _svRef(p.l, W - p.r, Y(100), '100 %', 'on-sv-limite', W - p.r - 4, Y(100) - 6, 'end');
  if (o.ref) g += _svRef(p.l, W - p.r, Y(o.ref.v), o.ref.txt, 'on-sv-prom', o.ref.izq ? p.l + 6 : W - p.r - 4, Y(o.ref.v) - 7, o.ref.izq ? null : 'end');
  g += _svXRot(X, o.items.map(function (a) { return a.n; }), H, p.b);
  g += _svLinea(o.items.map(function (a, j) { return [X(j), Y(a.v)]; }), o.c, 3);
  o.items.forEach(function (a, j) {
    g += a.cls ? '<circle class="' + a.cls + '" cx="' + _svR(X(j)) + '" cy="' + _svR(Y(a.v)) + '" r="5" stroke-width="2"/>' : _svPunto(X(j), Y(a.v), o.c, 5);
    if (j % cada === 0) g += _svVal(X(j), o.valDebajo ? Y(a.v) + 18 : Y(a.v) - 11, o.valTxt(a.v), 11.5, '', o.valColor);
    g += _svTip(p.l + bw * j, p.t, bw, h, a.tip);
  });
  return _svSvg(W, H, g, o.titulo);
}

// En el celular, por asesor van barras con el nombre completo: 20 nombres girados no se leen en 300 px.
// o = { max, c, titulo, val(a), extra(a) (texto de la derecha) }.
function svBarrasAsesor(items, o) {
  return '<ul class="on-hb on-hb-ase" aria-label="' + svEsc(o.titulo || 'Por asesor') + '">' + items.map(function (a) {
    var cl = a.cls ? String(a.cls).replace('on-sv-', 'on-hb-') : '';
    return '<li class="on-hb-row" data-tip="' + svEsc(a.tip) + '"><div class="on-hb-l"><span>' + svEsc(a.n) + '</span></div><div class="on-hb-bar" aria-hidden="true"><i' + (cl ? ' class="' + cl + '"' : '') +
      ' style="width:' + Math.max(1.5, Math.min(100, a.v / (o.max || 1) * 100)).toFixed(1) + '%' + (cl ? '' : ';background:' + o.c) + '"></i></div><div class="on-hb-n">' + svEsc(o.val(a)) + '</div><div class="on-hb-p">' + svEsc(o.extra ? o.extra(a) : '') + '</div></li>';
  }).join('') + '</ul>';
}

// ── Chats abiertos al mismo tiempo por asesor (renderSim del HTML): promedio (línea) y máximo (punto) ──
// items: [{ n, avg, mx, tip }], c = color de la línea.
function svSimAsesor(items, c, fmt1, titulo) {
  var W = _svAncho, H = 400, p = { l: 60, r: 24, t: 30, b: 104 };
  p.l = _svIzqRot(items.map(function (a) { return a.n; }), p.l, p.r, W);
  var h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(items.length, 1);
  if (W < SV_CHICO) return svBarrasAsesor(items.map(function (a) { return { n: a.n, v: a.avg, tip: a.tip, mx: a.mx }; }), { max: _svMax(items.map(function (a) { return a.avg; })), c: c, titulo: titulo, val: function (a) { return fmt1(a.v); }, extra: function (a) { return 'máx. ' + svNumero(a.mx); } });
  var mxV = svPaso(Math.max(_svMax(items.map(function (a) { return a.mx; })), 1) * 1.1 / 4) * 4;
  _svZona(p.l, W - p.r);
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mxV; };
  var g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mxV * i / 4), svEje(mxV * i / 4));
  g += _svXRot(X, items.map(function (a) { return a.n; }), H, p.b);
  items.forEach(function (a, j) { g += '<line class="on-sv-con" x1="' + _svR(X(j)) + '" x2="' + _svR(X(j)) + '" y1="' + _svR(Y(a.avg)) + '" y2="' + _svR(Y(a.mx)) + '" stroke-width="2"/>'; });
  g += _svLinea(items.map(function (a, j) { return [X(j), Y(a.avg)]; }), c, 3);
  items.forEach(function (a, j) {
    g += '<circle class="on-sv-max" cx="' + _svR(X(j)) + '" cy="' + _svR(Y(a.mx)) + '" r="4.5" stroke-width="2"/>' + _svVal(X(j), Y(a.mx) - 9, svNumero(a.mx), 11, 'on-sv-max-t');
    g += _svPunto(X(j), Y(a.avg), c, 5) + _svVal(X(j), Y(a.avg) + 20, fmt1(a.avg), 11.5);
    g += _svTip(p.l + bw * j, p.t, bw, h, a.tip);
  });
  return _svSvg(W, H, g, titulo);
}

// ── Talk promedio por día o mes (renderTalk del HTML) ──
// pts: [{ k, v, n }], o = { c, avg, fmtM, lbl(k, largo), tip(x) }.
function svTalk(pts, o) {
  var W = _svAncho, chico = W < SV_CHICO, H = 340, p = { l: chico ? 52 : 70, r: chico ? 12 : 20, t: 30, b: 30 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(pts.length, 1);
  var mx = Math.max(60, Math.ceil(_svMax(pts.map(function (x) { return x.v; })) * 1.15 / 60) * 60);
  _svZona(p.l, W - p.r);
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - p.l - p.r, pts.length && _svPorMes(pts[0].k));
  var cada = _svCada(pts.length, bw, pts.map(function (x) { return o.fmtM(x.v); }), 12);
  var g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), o.fmtM(mx * i / 4));
  var pr = _svPromedio(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), p.l, W - p.r, Y(o.avg), 'Promedio ' + o.fmtM(o.avg), p.t - 14);
  g += pr.g;
  g += _svEjeXTxt(pts.map(function (x, j) { return [X(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, p.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    g += _svPunto(X(j), Y(x.v), o.c, muchos || bw < 14 ? 3.5 : 5);
    if (cada && j % cada === 0 && !pr.tapa(X(j), Y(x.v), o.fmtM(x.v))) g += _svVal(X(j), Y(x.v) - 11, o.fmtM(x.v), 12);
    g += _svTip(p.l + bw * j, p.t, bw, h, o.tip(x));
  });
  return _svSvg(W, H, g, 'Talk promedio');
}

// ── Agendas por día o mes (renderAgd del HTML): una línea con el total de lo elegido y su número en cada punto ──
// pts: [{ k, v, tip }], o = { c, ct, unidadP (bool), fmt(v), lbl(k, largo) }.
function svAgdDia(pts, o) {
  var W = _svAncho, chico = W < SV_CHICO, H = 320, pad = { l: chico ? 48 : 60, r: chico ? 10 : 16, t: 26, b: 30 }, h = H - pad.t - pad.b, bw = (W - pad.l - pad.r) / Math.max(pts.length, 1);
  var vmax = Math.max(_svMax(pts.map(function (x) { return x.v; })), 1);
  var mx = svPaso(vmax * 1.12 / 4) * 4;
  _svZona(pad.l, W - pad.r);
  var xOf = function (i) { return pad.l + bw * i + bw / 2; }, yOf = function (v) { return pad.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - pad.l - pad.r, pts.length && _svPorMes(pts[0].k));
  var cada = _svCada(pts.length, bw, pts.map(function (x) { return o.fmt(x.v); }), 11.5);
  var g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(pad.l, W - pad.r, pad.t + h - h * i / 4, o.fmt(mx * i / 4));
  g += _svEjeXTxt(pts.map(function (x, j) { return [xOf(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, pad.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [xOf(j), yOf(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    g += _svPunto(xOf(j), yOf(x.v), o.c, muchos || bw < 14 ? 3.5 : 4.5);
    if (cada && j % cada === 0) g += _svVal(xOf(j), yOf(x.v) - 10, o.fmt(x.v), 11.5, '', o.ct);
    g += _svTip(pad.l + bw * j, pad.t, bw, h, x.tip);
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Torta de motivos (renderMot del HTML): los 10 primeros y «Otros», con el % dentro de cada porción ──
// slices: [{ name, n, c (color) | otros: true }], total, unidad ('llamadas' | 'chats'), txt(c) -> { color, halo }.
function svTorta(slices, total, unidad, txt, titulo, pct) { // pct: cómo se escribe el % del globo (sin él, un decimal)
  var R = 190, cx = 220, cy = 220, ang = -Math.PI / 2, svg = '', chico = _svAncho < SV_CHICO;
  slices.forEach(function (s, i) {
    var frac = s.n / total, a2 = ang + frac * 2 * Math.PI;
    var tip = '<b>' + svEsc(s.name) + '</b><br>' + svEsc(svNumero(s.n) + ' ' + unidad + ' · ' + (pct ? pct(frac * 100) : (Math.round(frac * 1000) / 10).toLocaleString('es-CO', { minimumFractionDigits: 1 }) + ' %'));
    var relleno = s.otros ? ' class="on-sv-otros on-sv-porcion"' : ' class="on-sv-porcion" fill="' + s.c + '"';
    if (frac >= 0.9999) svg += '<circle' + relleno + ' cx="' + cx + '" cy="' + cy + '" r="' + R + '" data-on-pi="' + i + '" data-tip="' + svEsc(tip) + '"/>';
    else {
      var x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang), x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
      svg += '<path' + relleno + ' d="M' + cx + ',' + cy + 'L' + _svR(x1) + ',' + _svR(y1) + 'A' + R + ',' + R + ' 0 ' + (frac > 0.5 ? 1 : 0) + ' 1 ' + _svR(x2) + ',' + _svR(y2) + 'Z" stroke-width="2" data-on-pi="' + i + '" data-tip="' + svEsc(tip) + '" style="transform-origin:' + cx + 'px ' + cy + 'px"/>';
    }
    if (frac >= (chico ? 0.05 : 0.035)) {
      var m = (ang + a2) / 2, lx = cx + R * 0.66 * Math.cos(m), ly = cy + R * 0.66 * Math.sin(m);
      var t = s.otros ? null : txt(s.c);
      svg += '<text' + (s.otros ? ' class="on-sv-otros-t"' : ' fill="' + t.color + '"' + (t.halo ? ' stroke="' + t.halo + '" stroke-width="3" paint-order="stroke"' : '')) + ' x="' + _svR(lx) + '" y="' + _svR(ly + 5) + '" text-anchor="middle" font-size="' + (frac > 0.08 ? 15 : 12.5) * (chico ? 1.3 : 1) + '" font-weight="800" pointer-events="none">' + Math.round(frac * 100) + '%</text>';
    }
    ang = a2;
  });
  return '<svg class="on-sv on-sv-torta" viewBox="0 0 440 440" width="100%" role="img" aria-label="' + svEsc(titulo || 'Distribución de motivos') + '">' + svg + '</svg>';
}

// ── Barras horizontales con número y % (hbars del HTML) ──
// items: [{ label, sub, pre (html), tag (html), n, c, full, acc (html, sus botones, al final de la línea) }], total,
// o = { fmtN, fmtP, linea: cada uno en una sola línea, con las mismas columnas }.
function svHbars(items, total, o) {
  var max = Math.max(_svMax(items.map(function (x) { return x.n; })), 1);
  return '<ul class="on-hb' + (o.linea ? ' on-hb--linea' : '') + '">' + items.map(function (x) {
    return '<li class="on-hb-row" title="' + svEsc(x.full || x.label) + '"><div class="on-hb-l">' + (x.pre || '') + '<span>' + svEsc(x.label) + (x.sub ? '<small class="on-hb-sub">' + svEsc(x.sub) + '</small>' : '') + '</span>' + (x.tag || '') + '</div>' +
      '<div class="on-hb-bar" aria-hidden="true"><i style="width:' + Math.max(1.5, x.n / max * 100).toFixed(1) + '%;background:' + x.c + '"></i></div><div class="on-hb-n">' + o.fmtN(x.n) + '</div><div class="on-hb-p">' + o.fmtP(total ? x.n / total * 100 : 0) + '</div>' + (x.acc ? '<div class="on-hb-acc">' + x.acc + '</div>' : '') + '</li>';
  }).join('') + '</ul>';
}
// Barras de inasistencia (inaBars del HTML): el % y «inasistencias / programadas».
function svInaBars(items, o, dos) {
  var max = Math.max(_svMax(items.map(function (x) { return x.v; })), 0.1);
  return '<ul class="on-hb' + (dos ? ' on-hb-dos' : '') + '">' + items.map(function (x) {
    return '<li class="on-hb-row on-hb-ina" title="' + svEsc(x.full || x.label) + '"><div class="on-hb-l"><span>' + svEsc(x.label) + (x.sub ? '<small class="on-hb-sub">' + svEsc(x.sub) + '</small>' : '') + '</span>' + (x.tag || '') + '</div>' +
      '<div class="on-hb-bar" aria-hidden="true"><i style="width:' + Math.max(1.5, x.v / max * 100).toFixed(1) + '%;background:' + x.c + '"></i></div><div class="on-hb-n">' + o.fmtP1(x.v) + '</div><div class="on-hb-p">' + o.fmtN(x.ina) + ' / ' + o.fmtN(x.prog) + '</div></li>';
  }).join('') + '</ul>';
}
// Recuadros de cifras (mot-kpi del HTML): [[valor, texto, color?, clase?]] (clase on-cifra-txt: un nombre en vez de un número).
function svCifras(l) {
  return '<div class="on-cifras">' + l.map(function (x) { return '<div><b' + (x[3] ? ' class="' + x[3] + '"' : '') + (x[2] ? ' style="color:' + x[2] + '"' : '') + '>' + svEsc(x[0]) + '</b><span>' + svEsc(x[1]) + '</span></div>'; }).join('') + '</div>';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SV_W: SV_W, svAnchoDe: svAnchoDe, svPonerAncho: svPonerAncho, svBarrasAsesor: svBarrasAsesor, svEje: svEje, SV_MUCHOS: SV_MUCHOS, svEsc: svEsc, svPaso: svPaso, svNiceUp: svNiceUp, svEjeX: svEjeX, svPct: svPct, svNumero: svNumero, svCorto: svCorto,
    svLeyenda: svLeyenda, svFlujo: svFlujo, svGrupos: svGrupos, svBarrasPct: svBarrasPct, svSalida: svSalida, svApiladas: svApiladas, svPanel: svPanel, svLineaPeriodo: svLineaPeriodo, svLineas: svLineas, svPorAsesor: svPorAsesor, svSimAsesor: svSimAsesor, svTalk: svTalk,
    svAgdDia: svAgdDia, svTorta: svTorta, svHbars: svHbars, svInaBars: svInaBars, svCifras: svCifras };
}
