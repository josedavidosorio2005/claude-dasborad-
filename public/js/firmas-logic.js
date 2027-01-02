// firmas-logic.js — 31/12/2026 (docs/pendientes.md, punto 68): cuándo una firma dibujada sirve. La misma regla en la pantalla (firmas.js) y en el
// servidor (server/firmas.js). Una firma son sus trazos: [[x, y, x, y, …], …], en píxeles de la pantalla. Un toque es un trazo de un solo punto.
'use strict';

var FIRMA_LIMITES = { trazos: 150, puntos: 6000, lado: 5000, tinta: 80, tamano: 30 };

// '' si sirve; si no, qué hacer, con las palabras que ve la persona.
function firmaProblema(trazos) {
  if (!Array.isArray(trazos) || !trazos.length) return 'Falta tu firma en el espacio en blanco.';
  var L = FIRMA_LIMITES, puntos = 0, tinta = 0, X = [Infinity, -Infinity], Y = [Infinity, -Infinity];
  for (var i = 0; i < trazos.length; i++) {
    var t = trazos[i];
    if (!Array.isArray(t) || t.length < 2 || t.length % 2) return 'La firma no se leyó bien. Toca «Borrar» y firma otra vez.';
    for (var k = 0; k < t.length; k += 2) {
      var x = t[k], y = t[k + 1];
      if (typeof x !== 'number' || typeof y !== 'number' || !(Math.abs(x) <= L.lado && Math.abs(y) <= L.lado)) return 'La firma no se leyó bien. Toca «Borrar» y firma otra vez.';
      X = [Math.min(X[0], x), Math.max(X[1], x)]; Y = [Math.min(Y[0], y), Math.max(Y[1], y)];
      if (k) tinta += Math.hypot(x - t[k - 2], y - t[k - 1]);
    }
    puntos += t.length / 2;
  }
  if (trazos.length > L.trazos || puntos > L.puntos) return 'La firma tiene demasiados trazos. Toca «Borrar» y firma otra vez.';
  if (tinta < L.tinta || Math.max(X[1] - X[0], Y[1] - Y[0]) < L.tamano) return 'Eso es solo un punto o una raya corta: haz tu firma completa.';
  return '';
}

// Al girar el celular cambia el espacio: la firma se corre para que se vea entera y, solo si no cabe, se achica. Nunca se deforma ni se agranda.
function firmaEncajar(trazos, ancho, alto) {
  if (!trazos.length || !(ancho > 0) || !(alto > 0)) return trazos;
  var X = [Infinity, -Infinity], Y = [Infinity, -Infinity], libre = 4;
  trazos.forEach(function (t) { for (var k = 0; k < t.length; k += 2) { X = [Math.min(X[0], t[k]), Math.max(X[1], t[k])]; Y = [Math.min(Y[0], t[k + 1]), Math.max(Y[1], t[k + 1])]; } });
  var cabe = function (r, lado) { return r[0] >= 0 && r[1] <= lado; };
  if (cabe(X, ancho) && cabe(Y, alto)) return trazos;
  var k = Math.min(1, (ancho - 2 * libre) / ((X[1] - X[0]) || 1), (alto - 2 * libre) / ((Y[1] - Y[0]) || 1));
  var mover = function (r, lado) { return Math.max(libre - r[0] * k, Math.min(0, lado - libre - r[1] * k)); };
  var dx = mover(X, ancho), dy = mover(Y, alto), corto = function (v) { return Math.round(v * 10) / 10; };
  return trazos.map(function (t) { return t.map(function (v, i) { return corto(v * k + (i % 2 ? dy : dx)); }); });
}

// El código QR de un acta abre SinCo con ?firma=<número del pedido>. → { id, resto }: el número, o '', y lo demás de la dirección.
function firmaDelEnlace(buscar) {
  var p = new URLSearchParams(buscar || ''), id = p.get('firma') || '';
  p.delete('firma');
  var resto = p.toString();
  return { id: /^[A-Za-z0-9_-]{22}$/.test(id) ? id : '', resto: resto ? '?' + resto : '' };
}

// Una lista de pedidos como la cuenta el servidor para la campana: cuántos y la hora del más nuevo.
function firmasResumen(lista) { return { n: lista.length, ultimo: lista.reduce(function (u, p) { return Math.max(u, Date.parse(p.pedidoAt)); }, 0) }; }
// Solo cantidades: ni nombres ni números de acta.
function firmasTexto(n) { return n === 1 ? '1 acta por firmar' : n + ' actas por firmar'; }
function firmasTextoNo(n) { return n === 1 ? '1 acta que no quisieron firmar' : n + ' actas que no quisieron firmar'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FIRMA_LIMITES: FIRMA_LIMITES, firmaProblema: firmaProblema, firmaEncajar: firmaEncajar, firmaDelEnlace: firmaDelEnlace, firmasResumen: firmasResumen, firmasTexto: firmasTexto, firmasTextoNo: firmasTextoNo };
}
