// El logo de INFONDO en el encabezado de su tablero (29/12/2026). La imagen llegó con fondo azul: aquí va sin él, como los de las demás campañas, porque el encabezado ya tiene su color.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const IMG = path.join(__dirname, '..', '..', 'public', 'img', 'clientes');

// Lee un PNG de 8 bits con transparencia: tamaño y los cuatro valores de cada píxel.
function leer(archivo) {
  const b = fs.readFileSync(path.join(IMG, archivo)), w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.deepEqual([b[24], b[25], b[28]], [8, 6, 0], archivo + ': 8 bits, RGBA y sin entrelazar');
  const datos = []; for (let i = 8; i < b.length; i += 12 + b.readUInt32BE(i)) if (b.toString('latin1', i + 4, i + 8) === 'IDAT') datos.push(b.subarray(i + 8, i + 8 + b.readUInt32BE(i)));
  const c = zlib.inflateSync(Buffer.concat(datos)), n = w * 4, p = Buffer.alloc(n * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < n; x++) {
    const a = x < 4 ? 0 : p[y * n + x - 4], s = y ? p[(y - 1) * n + x] : 0, d = x < 4 || !y ? 0 : p[(y - 1) * n + x - 4], q = a + s - d, [pa, ps, pd] = [a, s, d].map((v) => Math.abs(q - v));
    p[y * n + x] = c[y * (n + 1) + 1 + x] + [0, a, s, (a + s) >> 1, pa <= ps && pa <= pd ? a : ps <= pd ? s : d][c[y * (n + 1)]];
  }
  return { w, h, px: (x, y) => [...p.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)] };
}

test('las dos imágenes: 28 y 56 px de alto, sin el fondo azul, con las letras blancas y el ave en sus azules', () => {
  const una = leer('infondo-logo.png'), dos = leer('infondo-logo@2x.png');
  assert.deepEqual([una.w, una.h, dos.w, dos.h], [140, 28, 280, 56]);
  for (const g of [una, dos]) {
    let vacios = 0, blancos = 0, azules = 0;
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { const [r, v, a, op] = g.px(x, y); if (op < 26) vacios++; else if (op > 200 && Math.min(r, v, a) > 235) blancos++; else if (op > 200 && a > 180 && a - r > 60) azules++; }
    const total = g.w * g.h, parte = (n) => n / total;
    assert.ok(parte(vacios) > 0.5, 'el fondo es transparente: ' + parte(vacios).toFixed(2));
    assert.ok(parte(blancos) > 0.08, 'las letras: ' + parte(blancos).toFixed(2)); assert.ok(parte(azules) > 0.04, 'el ave: ' + parte(azules).toFixed(2));
    assert.deepEqual([g.px(g.w - 1, g.h - 1)[3], g.px(Math.round(g.w * 0.72), 0)[3]], [0, 0], 'las esquinas, sin color');
  }
});

test('la ficha de INFONDO lleva su logo con el tamaño de la imagen; las demás campañas quedan igual', () => {
  const { ON_CAMPANAS } = require('../../public/js/orlant-nuevo-logic.js'), g = leer('infondo-logo.png');
  assert.deepEqual(ON_CAMPANAS.INFONDO.logo, { src: 'img/clientes/infondo-logo.png', src2: 'img/clientes/infondo-logo@2x.png', alt: 'Infondo', ancho: g.w, alto: g.h, altoMovil: 20 });
  assert.equal(ON_CAMPANAS.INFONDO.logo.ancho / ON_CAMPANAS.INFONDO.logo.alto * ON_CAMPANAS.INFONDO.logo.altoMovil, 100, 'en el celular llena los 100 px que admite el encabezado, sin deformarse');
  const de = (c) => (ON_CAMPANAS[c].logo || {}).src;
  assert.deepEqual(['ORLANT', 'CLINICA AURORA', 'MOBILIZE', 'CLINICA BIVETT'].map(de), ['img/clientes/orlant-logo.png', 'img/clientes/aurora-logo.png', 'img/clientes/mobilize-logo.png', undefined], 'Bivett sigue con su nombre');
  assert.deepEqual(ON_CAMPANAS.INFONDO.secciones, ['inbound', 'tipcdr', 'calidad']); assert.equal(ON_CAMPANAS.INFONDO.ruta, '/infondo/nuevo');
});
