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

if (typeof module !== 'undefined' && module.exports) module.exports = { FIRMA_LIMITES: FIRMA_LIMITES, firmaProblema: firmaProblema };
