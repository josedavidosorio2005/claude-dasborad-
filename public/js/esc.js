// Escape HTML para insertar datos (BD, formularios, celdas de Excel) dentro de
// innerHTML / document.write / atributos. NO usar sobre literales de HTML que
// escribimos nosotros en el codigo.
//
// El problema que resuelve es de SALIDA (render), no de entrada: el backend
// permite caracteres HTML en campos de texto libre a proposito, asi que hay que
// escapar en el momento de construir el DOM.
function esc(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// S8 (CSP, 21/12/2026): un valor como ARGUMENTO de un data-onclick="f(...)" (acciones.js). esc() solo no basta: el
// navegador decodifica &#39; y la comilla cortaría el texto del argumento. escArg lo pasa como texto JSON (comillas y
// barras escapadas) y después lo escapa para HTML. Se usa SIN comillas alrededor: 'f(' + escArg(x) + ')'.
function escArg(v) {
  return esc(JSON.stringify(v === null || v === undefined ? '' : String(v)));
}

// Doble modo: global en el navegador (los modulos se cargan por <script>),
// y require() en Node para la prueba de regresion (server/tests/xss-frontend.test.js).
if (typeof module !== 'undefined' && module.exports) module.exports = { esc: esc, escArg: escArg };
