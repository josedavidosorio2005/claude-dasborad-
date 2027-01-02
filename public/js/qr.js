// qr.js — 30/12/2026 (docs/pendientes.md, punto 68): un código QR, hecho aquí mismo: sin páginas externas y sin librerías. Lo usan la pantalla de Sistemas y
// el PDF de un acta con la firma pedida. Solo lo que hace falta: texto en bytes, corrección M (se lee aunque se dañe un 15 %) y hasta 213 letras.
//   qrMatriz(texto) → filas de 0 y 1 (1 = negro), sin el margen blanco;   qrSvg(texto) → el dibujo para la página, con su margen.
// Sigue la norma ISO/IEC 18004; los nombres en inglés son los de la norma.
(function (raiz) {
  'use strict';
  // Por versión (1 a 10): cuántos bytes de corrección lleva cada bloque y los bloques [cuántos, bytes de datos de cada uno].
  const BLOQUES = [null, [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
  const ALINEAR = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const MASCARAS = [(f, c) => (f + c) % 2, (f) => f % 2, (f, c) => c % 3, (f, c) => (f + c) % 3, (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2,
    (f, c) => ((f * c) % 2) + ((f * c) % 3), (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2, (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2];

  // ── Reed-Solomon, sobre GF(256) con el polinomio 0x11D ──
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
  const por = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function correccion(datos, n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const s = new Array(g.length + 1).fill(0); g.forEach((v, k) => { s[k] ^= v; s[k + 1] ^= por(v, EXP[i]); }); g = s; }
    const r = datos.concat(new Array(n).fill(0));
    for (let i = 0; i < datos.length; i++) { const v = r[i]; if (v) g.forEach((x, k) => { r[i + k] ^= por(x, v); }); }
    return r.slice(datos.length);
  }
  // El residuo que llevan la información de formato y la de versión (código BCH).
  const residuo = (v, bits, gen, largo) => { let r = v << bits; for (let i = largo - 1; i >= bits; i--) if ((r >> i) & 1) r ^= gen << (i - bits); return r; };

  const capacidad = (v) => BLOQUES[v].slice(1).reduce((t, [n, d]) => t + n * d, 0);
  const cabe = (v) => Math.floor((capacidad(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);

  // Todos los bytes, ya con su corrección y en el orden en que se dibujan.
  function bytes(texto, v) {
    const B = Array.from(new TextEncoder().encode(texto)), bits = [], pon = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); }, total = capacidad(v) * 8;
    pon(4, 4); pon(B.length, v < 10 ? 8 : 16); B.forEach((b) => pon(b, 8));
    pon(0, Math.min(4, total - bits.length)); while (bits.length % 8) bits.push(0);
    const D = []; for (let i = 0; i < bits.length; i += 8) D.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let i = 0; D.length < total / 8; i++) D.push(i % 2 ? 0x11 : 0xec);
    const [n, ...grupos] = BLOQUES[v], datos = []; let p = 0;
    for (const [cuantos, largo] of grupos) for (let i = 0; i < cuantos; i++) { datos.push(D.slice(p, p + largo)); p += largo; }
    const corr = datos.map((d) => correccion(d, n)), sale = [];
    for (let i = 0; i < Math.max(...datos.map((d) => d.length)); i++) datos.forEach((d) => { if (i < d.length) sale.push(d[i]); });
    for (let i = 0; i < n; i++) corr.forEach((c) => sale.push(c[i]));
    return sale;
  }

  // Lo que se ve feo o confunde al lector: rachas del mismo color, cuadros de 2×2, dibujos parecidos a una esquina y demasiado de un color. Gana la máscara con menos.
  function puntos(M) {
    const n = M.length, lineas = M.concat(M.map((_, c) => M.map((f) => f[c]))); let t = 0, negros = 0;
    for (const l of lineas) {
      const s = l.join('');
      for (const r of s.match(/0{5,}|1{5,}/g) || []) t += r.length - 2;
      for (let i = 0; i + 11 <= n; i++) { const x = s.slice(i, i + 11); if (x === '10111010000' || x === '00001011101') t += 40; }
    }
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) { negros += M[f][c]; if (f && c && M[f][c] === M[f - 1][c] && M[f][c] === M[f][c - 1] && M[f][c] === M[f - 1][c - 1]) t += 3; }
    return t + Math.floor(Math.abs((negros * 20) / (n * n) - 10)) * 10;
  }

  function qrMatriz(texto) {
    const largo = new TextEncoder().encode(texto).length;
    let v = 1; while (v <= 10 && cabe(v) < largo) v++;
    if (v > 10) throw new Error('Texto demasiado largo para el código QR');
    const n = 17 + 4 * v, M = Array.from({ length: n }, () => new Array(n).fill(null)); // null: libre, ahí van los datos
    const pon = (f, c, x) => { if (f >= 0 && c >= 0 && f < n && c < n) M[f][c] = x ? 1 : 0; };
    const cuadro = (f, c, r, negro) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) pon(f + i, c + j, negro(Math.max(Math.abs(i), Math.abs(j)))); };
    [[3, 3], [3, n - 4], [n - 4, 3]].forEach(([f, c]) => cuadro(f, c, 4, (d) => d !== 2 && d !== 4));
    ALINEAR[v].forEach((f, i, A) => A.forEach((c, j) => { const u = A.length - 1; if (!((!i && !j) || (!i && j === u) || (i === u && !j))) cuadro(f, c, 2, (d) => d !== 1); }));
    for (let i = 8; i < n - 8; i++) { pon(6, i, i % 2 === 0); pon(i, 6, i % 2 === 0); }
    if (v >= 7) { const x = (v << 12) | residuo(v, 12, 0x1f25, 18); for (let i = 0; i < 18; i++) { const f = Math.floor(i / 3), c = n - 11 + (i % 3); pon(f, c, (x >> i) & 1); pon(c, f, (x >> i) & 1); } }
    // El formato: corrección M (00) y la máscara. Va dos veces.
    const formato = (m) => {
      const x = ((m << 10) | residuo(m, 10, 0x537, 15)) ^ 0x5412, b = (i) => (x >> i) & 1;
      for (let i = 0; i < 8; i++) { pon(i < 6 ? i : i + 1, 8, b(i)); pon(8, n - 1 - i, b(i)); }
      pon(8, 7, b(8)); for (let i = 9; i < 15; i++) pon(8, 14 - i, b(i));
      for (let i = 8; i < 15; i++) pon(n - 15 + i, 8, b(i));
      pon(n - 8, 8, 1);
    };
    formato(0);
    // Los datos: de a dos columnas, desde la esquina de abajo a la derecha, subiendo y bajando.
    const bits = bytes(texto, v).flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1)), sitios = [];
    for (let c = n - 1, sube = true; c > 0; c -= 2, sube = !sube) {
      if (c === 6) c--;
      for (let k = 0; k < n; k++) { const f = sube ? n - 1 - k : k; for (const x of [c, c - 1]) if (M[f][x] === null) sitios.push([f, x]); }
    }
    let mejor = null;
    MASCARAS.forEach((tapa, m) => {
      formato(m); sitios.forEach(([f, c], i) => { M[f][c] = (bits[i] || 0) ^ (tapa(f, c) === 0 ? 1 : 0); });
      const p = puntos(M); if (!mejor || p < mejor.p) mejor = { p, M: M.map((l) => l.slice()) };
    });
    return mejor.M;
  }

  // Un solo trazo negro sobre blanco, con cuatro cuadros de margen: lo que pide un lector. `titulo` lo lee un lector de pantalla.
  function qrSvg(texto, titulo) {
    const M = qrMatriz(texto), n = M.length + 8, limpio = (s) => String(s || '').replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
    const d = M.map((l, f) => l.map((x, c) => (x ? `M${c + 4} ${f + 4}h1v1h-1z` : '')).join('')).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${limpio(titulo)}"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }

  const QR = { qrMatriz, qrSvg };
  if (typeof module !== 'undefined' && module.exports) module.exports = QR; else Object.assign(raiz, QR);
})(typeof window !== 'undefined' ? window : globalThis);
