// orlant-dias-habiles.js — 22/12/2026 (pedido de Edwin y Jairo): las gráficas por día de la STA, de Inasistencia y de Ordenamiento
// 3P van solo de lunes a viernes, sin festivos. Lo gestionado un sábado, un domingo o un festivo se suma al siguiente día hábil; si
// ese día queda fuera de lo filtrado o todavía no llega, se muestra en su propia fecha. Así nunca se pierde una gestión: la suma de
// la gráfica es la de la tarjeta. La usan el ORLANT nuevo (orlant-nuevo-sta-logic.js), la app de Gestión STA y la de Inasistencia y
// Ordenamiento 3P. Función pura, en doble modo: global en el navegador y require() en Node.
'use strict';

var DIAS_HABILES_NOTA = 'Lo gestionado en fin de semana o festivo se suma al siguiente día hábil.';

// conDatos: los días que tienen algo ('AAAA-MM-DD'; pueden repetirse).
// o: { desde, hasta: los días del eje; tope: el último día al que se le puede sumar algo (el fin del periodo o hoy, el que llegue
//      primero); festivos: ['AAAA-MM-DD']; meses: solo estos ['AAAA-MM'], o null }
// -> { dias: [los días del eje, en orden], de: { día real: el día en que se muestra } }
function diasHabilesGrafica(conDatos, o) {
  var fest = {}, eje = {}, de = {};
  (o.festivos || []).forEach(function (f) { fest[f] = 1; });
  var habil = function (d) { return new Date(d + 'T00:00:00Z').getUTCDay() % 6 !== 0 && !fest[d]; };
  var sigue = function (d) { return new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10); };
  var enMes = function (d) { return !o.meses || o.meses.indexOf(d.slice(0, 7)) !== -1; };
  for (var x = o.desde, i = 0; x <= o.hasta && i < 800; i++, x = sigue(x)) if (habil(x) && enMes(x)) eje[x] = 1;
  conDatos.forEach(function (d) {
    if (de[d]) return;
    var h = d;
    for (var n = 0; !habil(h) && n < 30; n++) h = sigue(h);
    de[d] = h <= o.tope && enMes(h) ? h : d;
    eje[de[d]] = 1;
  });
  return { dias: Object.keys(eje).sort(), de: de };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { DIAS_HABILES_NOTA: DIAS_HABILES_NOTA, diasHabilesGrafica: diasHabilesGrafica };
