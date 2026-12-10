// orlant-nuevo-svg.js — las gráficas del ORLANT nuevo dibujadas como en el HTML de Edwin (revisión de Edwin del
// 10/12/2026: «la visual no se respeta»). Son SVG de 1400 de ancho que ocupan el 100 % de su tarjeta, con las mismas
// formas, ejes, escalas y etiquetas del HTML (Plataforma_Llamadas_Orlant.html, fuera del repo). Lo único que cambia es
// el color: las series salen de la paleta de la plataforma (paleta.css, que charts.js deja en PC y PALETA_TEXTO) y lo
// demás (rejilla, textos, metas, semáforo, halo de las etiquetas) de las variables del tema, por las clases on-sv-*
// de orlant-nuevo.css. Funciones puras: reciben los números ya calculados (orlant-nuevo-logic.js) y devuelven HTML.
// Con muchos puntos (más de un mes por día) las etiquetas del eje X se espacian y los números encima de cada punto
// se ocultan (el detalle queda en el globo al pasar el mouse): así la gráfica no se vuelve una franja «infinita».
'use strict';

var SV_W = 1400;
var SV_MUCHOS = 31; // más puntos que un mes por día: sin número encima de cada barra o punto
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
// Etiquetas del eje X: como el HTML («mar 3/11») si caben; si no, «3/11»; si tampoco, una de cada k.
function svEjeX(n, ancho) {
  var slot = ancho / Math.max(n, 1);
  if (slot >= 58) return { largo: true, paso: 1, fs: 12.5 };
  if (slot >= 34) return { largo: false, paso: 1, fs: 11.5 };
  return { largo: false, paso: Math.ceil(34 / slot), fs: 11.5 };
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
function _svVal(x, y, txt, fs, cls, color) {
  return '<text class="on-sv-val' + (cls ? ' ' + cls : '') + '" x="' + _svR(x) + '" y="' + _svR(y) + '" text-anchor="middle" font-size="' + fs + '" font-weight="800"' + (color ? ' style="fill:' + color + '"' : '') + '>' + svEsc(txt) + '</text>';
}
function _svEjeXTxt(xs, etq, H, b, fs) {
  return xs.map(function (x) { return '<text class="on-sv-x" x="' + _svR(x[0]) + '" y="' + _svR(H - b + 19) + '" text-anchor="middle" font-size="' + fs + '">' + svEsc(etq(x[1])) + '</text>'; }).join('');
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
// Línea punteada de referencia con su texto (meta o promedio).
function _svRef(x1, x2, y, txt, clase, xTxt, yTxt, ancla) {
  return '<line class="' + clase + '" x1="' + x1 + '" x2="' + x2 + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="6 5" stroke-width="1.5"/>' +
    (txt ? '<text class="' + clase + '-t" x="' + _svR(xTxt) + '" y="' + _svR(yTxt) + '"' + (ancla ? ' text-anchor="' + ancla + '"' : '') + ' font-size="11.5" font-weight="700">' + svEsc(txt) + '</text>' : '');
}

// ── Leyenda (debajo de la gráfica, centrada, como el HTML) ──
// items: [{ t, c (color) | cls (clase del semáforo), forma: 'cuadro' | 'punto' | 'raya' }]
function svLeyenda(items) {
  return items.length ? '<div class="on-leyenda">' + items.map(function (x) {
    return '<span><i class="on-ley-' + (x.forma || 'cuadro') + (x.cls ? ' ' + x.cls : '') + '"' + (x.c ? ' style="background:' + x.c + '"' : '') + '></i>' + svEsc(x.t) + '</span>';
  }).join('') + '</div>' : '';
}

// ── Flujo por día (renderVol del HTML) ──
// Llamadas: arriba la franja del nivel de servicio 20 s (su escala lo–100 % y la meta 80 %), abajo las barras de entrantes
// y atendidas con su número. WhatsApp: solo las barras. o = { dias, filas: [{ i, a, n20 }], ns, unidad, c: { ent, ate, ns },
// ct: { ent, ate } (tonos de texto), etq(d, largo), tips: [html], titulo }.
function svFlujo(o) {
  var n = o.dias.length, noNS = !o.ns, W = SV_W, H = noNS ? 380 : 470, pad = { l: 60, r: 60, t: 26, b: 34 };
  if (!n) return '';
  var bw = (W - pad.l - pad.r) / n, cx = function (i) { return pad.l + bw * i + bw / 2; };
  var lT = pad.t + 18, lH = 120, lB = lT + lH;
  var nsVals = o.filas.filter(function (x) { return x.i && x.n20 != null; }).map(function (x) { return x.n20; });
  var lo = Math.max(0, Math.min(60, Math.floor((Math.min(_svMin(nsVals), 80) - 8) / 10) * 10)), hi = 100;
  var yN = function (v) { return lB - lH * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo); };
  var bT = noNS ? pad.t + 34 : lB + 46, bB = H - pad.b, bH = bB - bT;
  var maxI = Math.max(0, _svMax(o.filas.map(function (x) { return x.i || 0; })));
  var max = svPaso(Math.max(maxI * 1.06, 4) / 4) * 4;
  var yB = function (v) { return bB - bH * (v || 0) / max; };
  var muchos = n > SV_MUCHOS, ex = svEjeX(n, W - pad.l - pad.r);
  var gi = _svId(), ga = _svId();
  var g = '<defs><linearGradient id="' + gi + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + o.c.ent + '"/><stop offset="1" stop-color="' + o.c.ent + '" stop-opacity=".72"/></linearGradient>' +
    '<linearGradient id="' + ga + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + o.c.ate + '"/><stop offset="1" stop-color="' + o.c.ate + '" stop-opacity=".72"/></linearGradient></defs>';
  if (!noNS) {
    g += '<rect class="on-sv-ns-banda" x="' + pad.l + '" y="' + (lT - 14) + '" width="' + (W - pad.l - pad.r) + '" height="' + (lH + 28) + '" rx="10"/>';
    g += '<text class="on-sv-ns-t" x="' + (pad.l + 10) + '" y="' + (lT - 1) + '" font-size="11.5" font-weight="700" letter-spacing="1">NIVEL DE SERVICIO 20 s</text>';
    [lo, (lo + hi) / 2, hi].forEach(function (v) {
      var y = yN(v);
      g += '<line class="on-sv-ns-rej" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + _svR(y) + '" y2="' + _svR(y) + '" stroke-dasharray="3 4"/><text class="on-sv-ns-t" x="' + (W - pad.r + 10) + '" y="' + _svR(y + 4) + '" font-size="12">' + Math.round(v) + ' %</text>';
    });
    g += _svRef(pad.l, W - pad.r, yN(80), 'Meta 80%', 'on-sv-meta', 2, yN(80) + 4);
  }
  for (var i = 0; i <= 4; i++) g += _svRejilla(pad.l, W - pad.r, bB - bH * i / 4, svEje(max * i / 4));
  g += '<text class="on-sv-eje on-sv-eje-t" x="' + (pad.l + 10) + '" y="' + (bT - 14) + '" font-size="11.5" font-weight="700" letter-spacing="1">' + svEsc(o.unidad) + '</text>';
  var grp = Math.min(bw * 0.74, 130), gap = Math.min(grp * 0.1, 8), w = (grp - gap) / 2;
  var fs = w < 30 ? 10 : w < 40 ? 11 : 12.5;
  var bars = '', labels = '', pts = [], xs = [];
  o.filas.forEach(function (x, j) {
    var c = cx(j), x1 = c - grp / 2, x2 = x1 + w + gap;
    bars += '<rect x="' + _svR(x1) + '" y="' + _svR(yB(x.i)) + '" width="' + _svR(w) + '" height="' + _svR(bB - yB(x.i)) + '" fill="url(#' + gi + ')" rx="' + (w > 8 ? 4 : 1) + '"/>';
    bars += '<rect x="' + _svR(x2) + '" y="' + _svR(yB(x.a)) + '" width="' + _svR(w) + '" height="' + _svR(bB - yB(x.a)) + '" fill="url(#' + ga + ')" rx="' + (w > 8 ? 4 : 1) + '"/>';
    if (!muchos) {
      labels += _svVal(x1 + w / 2, yB(x.i) - 6, svNumero(x.i), fs, 'on-sv-val-sin', o.ct.ent);
      labels += _svVal(x2 + w / 2, yB(x.a) - 6, svNumero(x.a), fs, 'on-sv-val-sin', o.ct.ate);
    }
    if (j % ex.paso === 0) xs.push([c, o.dias[j]]);
    if (x.i && !noNS && x.n20 != null) pts.push([c, yN(x.n20), x.n20]);
    labels += _svTip(pad.l + bw * j, pad.t, bw, H - pad.t - pad.b, o.tips[j]);
  });
  g += xs.map(function (x) { return '<text class="on-sv-x" x="' + _svR(x[0]) + '" y="' + (H - pad.b + 20) + '" text-anchor="middle" font-size="' + ex.fs + '">' + svEsc(o.etq(x[1], ex.largo)) + '</text>'; }).join('');
  var line = '';
  if (pts.length) {
    line += _svLinea(pts, o.c.ns, 2.6);
    pts.forEach(function (p) {
      var ok = p[2] >= 80;
      line += '<circle class="' + (ok ? 'on-sv-ok' : 'on-sv-mal') + '" cx="' + _svR(p[0]) + '" cy="' + _svR(p[1]) + '" r="' + (muchos ? 3.5 : 5) + '" stroke-width="2"/>';
      if (!muchos) line += _svVal(p[0], p[1] - 11, svPct(p[2]), 12.5, ok ? 'on-sv-ok-t' : 'on-sv-mal-t');
    });
  }
  return _svSvg(W, H, g + bars + line + labels, o.titulo);
}

// ── Indicador por día (panel() del HTML): línea con área, número en cada punto y la meta ──
// M = { kind: 'p'|'t'|'n', f: formato, goal }, o = { H, showX, title, summary, etq(d, largo) }.
function svPanel(M, ds, vals, color, name, o) {
  var W = SV_W, H = o.H, pad = { l: M.kind === 't' ? 92 : 64, r: 24, t: o.title ? 40 : 30, b: o.showX ? 30 : 12 };
  var h = H - pad.t - pad.b, n = Math.max(ds.length, 1), bw = (W - pad.l - pad.r) / n;
  var nn = vals.filter(function (v) { return v != null; });
  var ticks = o.H > 250 ? 4 : 2;
  var max = svNiceUp(Math.max(_svMax(nn.concat([M.goal || 0, 0])), 0) * 1.18, M.kind);
  if (M.kind === 'n') max = Math.max(ticks, Math.ceil(max / ticks) * ticks);
  var yOf = function (v) { return pad.t + h - h * v / max; }, xOf = function (i) { return pad.l + bw * i + bw / 2; };
  var muchos = ds.length > SV_MUCHOS, ex = svEjeX(ds.length, W - pad.l - pad.r);
  var gid = _svId();
  var g = '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".28"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>';
  if (o.title) {
    g += '<circle cx="' + (pad.l - 50) + '" cy="16" r="6" fill="' + color + '"/><text class="on-sv-titulo" x="' + (pad.l - 38) + '" y="21" font-size="15" font-weight="700">' + svEsc(name) + '</text>' +
      (o.summary ? '<text class="on-sv-x" x="' + (W - pad.r) + '" y="21" text-anchor="end" font-size="13">' + svEsc(o.summary) + '</text>' : '');
  }
  for (var i = 0; i <= ticks; i++) {
    var v = max * i / ticks;
    g += _svRejilla(pad.l, W - pad.r, pad.t + h - h * i / ticks, M.kind === 'p' ? Math.round(v) + '%' : M.kind === 'n' ? svEje(v) : M.f(v));
  }
  if (o.showX) g += _svEjeXTxt(ds.map(function (d, j) { return [xOf(j), d]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (d) { return o.etq(d, ex.largo); }, H, pad.b, ex.fs);
  if (M.goal) g += _svRef(pad.l, W - pad.r, yOf(M.goal), 'Meta ' + M.goal + '%', 'on-sv-meta', pad.l + 6, yOf(M.goal) - 6);
  var pts = vals.map(function (x, j) { return x == null ? null : [xOf(j), yOf(x)]; });
  if (vals.length && vals.every(function (x) { return x != null; })) {
    g += '<path d="' + pts.map(function (p, j) { return (j ? 'L' : 'M') + _svR(p[0]) + ',' + _svR(p[1]); }).join('') + 'L' + _svR(xOf(vals.length - 1)) + ',' + (pad.t + h) + 'L' + _svR(xOf(0)) + ',' + (pad.t + h) + 'Z" fill="url(#' + gid + ')"/>';
  }
  g += _svLinea(pts, color, 2.6);
  vals.forEach(function (x, j) {
    if (x == null) return;
    g += _svPunto(xOf(j), yOf(x), color, muchos ? 3.5 : 4.5);
    if (!muchos) g += _svVal(xOf(j), yOf(x) - 11, M.f(x), 12);
  });
  ds.forEach(function (d, j) {
    g += _svTip(pad.l + bw * j, pad.t, bw, h, '<b>' + svEsc(o.etq(d, true)) + '</b><br><span style="color:' + color + '">●</span> ' + svEsc(name) + ': <b>' + svEsc(vals[j] == null ? '—' : M.f(vals[j])) + '</b>');
  });
  return _svSvg(W, H, g, name);
}

// ── Línea por periodo con su promedio (inaLine del HTML: inasistencia, citas asistidas, chats al mismo tiempo) ──
// pts: [{ k, v }], o = { c, avg, fmt (cantidades) | null (%), fmtAvg, lbl(k), tip(x), h, max (techo fijo del eje) }.
function svLineaPeriodo(pts, o) {
  var W = SV_W, H = o.h || 300, p = { l: 64, r: 20, t: 30, b: 30 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(pts.length, 1);
  var top = Math.max(_svMax(pts.map(function (x) { return x.v; })), o.avg || 0, 1);
  var F = o.fmt || svPct;
  var mx = o.max ? o.max : o.fmt ? svPaso(top * 1.15 / 4) * 4 : Math.max(4, Math.ceil(top * 1.2 / 4) * 4);
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - p.l - p.r);
  var g = '';
  for (var i = 0; i <= 4; i++) { var v = mx * i / 4; g += _svRejilla(p.l, W - p.r, Y(v), o.fmt ? svEje(v) : (Math.round(v * 10) / 10).toLocaleString('es-CO') + '%'); }
  g += '<line class="on-sv-prom" x1="' + p.l + '" x2="' + (W - p.r) + '" y1="' + _svR(Y(o.avg)) + '" y2="' + _svR(Y(o.avg)) + '" stroke-dasharray="6 5" stroke-width="1.4"/>' +
    '<text class="on-sv-prom-t on-sv-halo" x="' + (W - p.r - 4) + '" y="' + _svR(Y(o.avg) + 17) + '" text-anchor="end" font-size="11.5" font-weight="700">Promedio ' + svEsc(o.fmtAvg ? o.fmtAvg(o.avg) : o.fmt ? F(Math.round(o.avg)) : F(o.avg)) + '</text>';
  g += _svEjeXTxt(pts.map(function (x, j) { return [X(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, p.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    // o.sel: los puntos del periodo elegido van llenos (la línea muestra el año para dar contexto).
    var lleno = o.sel && o.sel.indexOf(x.k) !== -1;
    g += lleno ? '<circle cx="' + _svR(X(j)) + '" cy="' + _svR(Y(x.v)) + '" r="' + (muchos ? 4.5 : 6.5) + '" fill="' + o.c + '" stroke="' + o.c + '" stroke-width="2.4"/>' : _svPunto(X(j), Y(x.v), o.c, muchos ? 3.5 : 5);
    if (!muchos) g += _svVal(X(j), Y(x.v) - 11, F(x.v), 12);
    g += _svTip(p.l + bw * j, p.t, bw, h, o.tip(x));
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Por asesor (renderOcu, renderOcuW, renderAcw y «Agendas por asesor» del HTML): línea de mayor a menor con el nombre
// corto girado. o = { items: [{ n, v, tip, cls (clase del punto) }], c, max, ejeTxt(v), valTxt(v), banda: [de, a, txt],
// ref: { v, txt, cls, izq }, linea100: true, pad, H, hueco (puntos huecos), valDebajo }.
function svPorAsesor(o) {
  var W = SV_W, H = o.H || 400, p = o.pad || { l: 60, r: 24, t: 30, b: 104 }, h = H - p.t - p.b, n = Math.max(o.items.length, 1), bw = (W - p.l - p.r) / n;
  var mx = o.max, X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var g = '';
  if (o.banda) g += '<rect class="on-sv-banda-ok" x="' + p.l + '" y="' + _svR(Y(o.banda[1])) + '" width="' + (W - p.l - p.r) + '" height="' + _svR(Y(o.banda[0]) - Y(o.banda[1])) + '"/><text class="on-sv-ok-t" x="' + (W - p.r - 6) + '" y="' + _svR(Y(o.banda[1]) - 6) + '" text-anchor="end" font-size="11.5" font-weight="700">' + svEsc(o.banda[2]) + '</text>';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), o.ejeTxt(mx * i / 4));
  if (o.linea100) g += _svRef(p.l, W - p.r, Y(100), '100 %', 'on-sv-limite', W - p.r - 4, Y(100) - 6, 'end');
  if (o.ref) g += _svRef(p.l, W - p.r, Y(o.ref.v), o.ref.txt, 'on-sv-prom', o.ref.izq ? p.l + 6 : W - p.r - 4, Y(o.ref.v) - 7, o.ref.izq ? null : 'end');
  g += _svXRot(X, o.items.map(function (a) { return a.n; }), H, p.b);
  g += _svLinea(o.items.map(function (a, j) { return [X(j), Y(a.v)]; }), o.c, 3);
  o.items.forEach(function (a, j) {
    g += a.cls ? '<circle class="' + a.cls + '" cx="' + _svR(X(j)) + '" cy="' + _svR(Y(a.v)) + '" r="5" stroke-width="2"/>' : _svPunto(X(j), Y(a.v), o.c, 5);
    g += _svVal(X(j), o.valDebajo ? Y(a.v) + 18 : Y(a.v) - 11, o.valTxt(a.v), 11.5, '', o.valColor);
    g += _svTip(p.l + bw * j, p.t, bw, h, a.tip);
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Chats abiertos al mismo tiempo por asesor (renderSim del HTML): promedio (línea) y máximo (punto) ──
// items: [{ n, avg, mx, tip }], c = color de la línea.
function svSimAsesor(items, c, fmt1, titulo) {
  var W = SV_W, H = 400, p = { l: 60, r: 24, t: 30, b: 104 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(items.length, 1);
  var mxV = svPaso(Math.max(_svMax(items.map(function (a) { return a.mx; })), 1) * 1.1 / 4) * 4;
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
  var W = SV_W, H = 340, p = { l: 70, r: 20, t: 30, b: 30 }, h = H - p.t - p.b, bw = (W - p.l - p.r) / Math.max(pts.length, 1);
  var mx = Math.max(60, Math.ceil(_svMax(pts.map(function (x) { return x.v; })) * 1.15 / 60) * 60);
  var X = function (i) { return p.l + bw * i + bw / 2; }, Y = function (v) { return p.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - p.l - p.r);
  var g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(p.l, W - p.r, Y(mx * i / 4), o.fmtM(mx * i / 4));
  g += _svRef(p.l, W - p.r, Y(o.avg), 'Promedio ' + o.fmtM(o.avg), 'on-sv-prom', p.l + 6, Y(o.avg) + 16);
  g += _svEjeXTxt(pts.map(function (x, j) { return [X(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, p.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [X(j), Y(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    g += _svPunto(X(j), Y(x.v), o.c, muchos ? 3.5 : 5);
    if (!muchos) g += _svVal(X(j), Y(x.v) - 11, o.fmtM(x.v), 12);
    g += _svTip(p.l + bw * j, p.t, bw, h, o.tip(x));
  });
  return _svSvg(W, H, g, 'Talk promedio');
}

// ── Agendas por día o mes (renderAgd del HTML): una línea con el total de lo elegido y su número en cada punto ──
// pts: [{ k, v, tip }], o = { c, ct, unidadP (bool), fmt(v), lbl(k, largo) }.
function svAgdDia(pts, o) {
  var W = SV_W, H = 320, pad = { l: 60, r: 16, t: 26, b: 30 }, h = H - pad.t - pad.b, bw = (W - pad.l - pad.r) / Math.max(pts.length, 1);
  var vmax = Math.max(_svMax(pts.map(function (x) { return x.v; })), 1);
  var mx = svPaso(vmax * 1.12 / 4) * 4;
  var xOf = function (i) { return pad.l + bw * i + bw / 2; }, yOf = function (v) { return pad.t + h - h * v / mx; };
  var muchos = pts.length > SV_MUCHOS, ex = svEjeX(pts.length, W - pad.l - pad.r);
  var g = '';
  for (var i = 0; i <= 4; i++) g += _svRejilla(pad.l, W - pad.r, pad.t + h - h * i / 4, o.fmt(mx * i / 4));
  g += _svEjeXTxt(pts.map(function (x, j) { return [xOf(j), x.k]; }).filter(function (x, j) { return j % ex.paso === 0; }), function (k) { return o.lbl(k, ex.largo); }, H, pad.b, ex.fs);
  g += _svLinea(pts.map(function (x, j) { return [xOf(j), yOf(x.v)]; }), o.c, 3);
  pts.forEach(function (x, j) {
    g += _svPunto(xOf(j), yOf(x.v), o.c, muchos ? 3.5 : 4.5);
    if (!muchos) g += _svVal(xOf(j), yOf(x.v) - 10, o.fmt(x.v), 11.5, '', o.ct);
    g += _svTip(pad.l + bw * j, pad.t, bw, h, x.tip);
  });
  return _svSvg(W, H, g, o.titulo);
}

// ── Torta de motivos (renderMot del HTML): los 10 primeros y «Otros», con el % dentro de cada porción ──
// slices: [{ name, n, c (color) | otros: true }], total, unidad ('llamadas' | 'chats'), txt(c) -> { color, halo }.
function svTorta(slices, total, unidad, txt, titulo) {
  var R = 190, cx = 220, cy = 220, ang = -Math.PI / 2, svg = '';
  slices.forEach(function (s, i) {
    var frac = s.n / total, a2 = ang + frac * 2 * Math.PI;
    var tip = '<b>' + svEsc(s.name) + '</b><br>' + svEsc(svNumero(s.n) + ' ' + unidad + ' · ' + (Math.round(frac * 1000) / 10).toLocaleString('es-CO', { minimumFractionDigits: 1 }) + ' %');
    var relleno = s.otros ? ' class="on-sv-otros on-sv-porcion"' : ' class="on-sv-porcion" fill="' + s.c + '"';
    if (frac >= 0.9999) svg += '<circle' + relleno + ' cx="' + cx + '" cy="' + cy + '" r="' + R + '" data-on-pi="' + i + '" data-tip="' + svEsc(tip) + '"/>';
    else {
      var x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang), x2 = cx + R * Math.cos(a2), y2 = cy + R * Math.sin(a2);
      svg += '<path' + relleno + ' d="M' + cx + ',' + cy + 'L' + _svR(x1) + ',' + _svR(y1) + 'A' + R + ',' + R + ' 0 ' + (frac > 0.5 ? 1 : 0) + ' 1 ' + _svR(x2) + ',' + _svR(y2) + 'Z" stroke-width="2" data-on-pi="' + i + '" data-tip="' + svEsc(tip) + '" style="transform-origin:' + cx + 'px ' + cy + 'px"/>';
    }
    if (frac >= 0.035) {
      var m = (ang + a2) / 2, lx = cx + R * 0.66 * Math.cos(m), ly = cy + R * 0.66 * Math.sin(m);
      var t = s.otros ? null : txt(s.c);
      svg += '<text' + (s.otros ? ' class="on-sv-otros-t"' : ' fill="' + t.color + '"' + (t.halo ? ' stroke="' + t.halo + '" stroke-width="3" paint-order="stroke"' : '')) + ' x="' + _svR(lx) + '" y="' + _svR(ly + 5) + '" text-anchor="middle" font-size="' + (frac > 0.08 ? 15 : 12.5) + '" font-weight="800" pointer-events="none">' + Math.round(frac * 100) + '%</text>';
    }
    ang = a2;
  });
  return '<svg class="on-sv on-sv-torta" viewBox="0 0 440 440" width="100%" role="img" aria-label="' + svEsc(titulo || 'Distribución de motivos') + '">' + svg + '</svg>';
}

// ── Barras horizontales con número y % (hbars del HTML) ──
// items: [{ label, sub, pre (html), tag (html), n, c, full }], total, o = { fmtN, fmtP }.
function svHbars(items, total, o) {
  var max = Math.max(_svMax(items.map(function (x) { return x.n; })), 1);
  return '<ul class="on-hb">' + items.map(function (x) {
    return '<li class="on-hb-row" title="' + svEsc(x.full || x.label) + '"><div class="on-hb-l">' + (x.pre || '') + '<span>' + svEsc(x.label) + (x.sub ? '<small class="on-hb-sub">' + svEsc(x.sub) + '</small>' : '') + '</span>' + (x.tag || '') + '</div>' +
      '<div class="on-hb-bar" aria-hidden="true"><i style="width:' + Math.max(1.5, x.n / max * 100).toFixed(1) + '%;background:' + x.c + '"></i></div><div class="on-hb-n">' + o.fmtN(x.n) + '</div><div class="on-hb-p">' + o.fmtP(total ? x.n / total * 100 : 0) + '</div></li>';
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
  module.exports = { SV_W: SV_W, svEje: svEje, SV_MUCHOS: SV_MUCHOS, svEsc: svEsc, svPaso: svPaso, svNiceUp: svNiceUp, svEjeX: svEjeX, svPct: svPct, svNumero: svNumero, svCorto: svCorto,
    svLeyenda: svLeyenda, svFlujo: svFlujo, svPanel: svPanel, svLineaPeriodo: svLineaPeriodo, svPorAsesor: svPorAsesor, svSimAsesor: svSimAsesor, svTalk: svTalk,
    svAgdDia: svAgdDia, svTorta: svTorta, svHbars: svHbars, svInaBars: svInaBars, svCifras: svCifras };
}
