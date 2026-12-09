// fixture-campana-ejemplo-malla.js — campaña de ejemplo de las pruebas de la malla y la puntualidad.
// Hasta el 09/12/2026 era la réplica «MOBILIZE PRUEBAS API» (borrada en la Fase W10), armada con una función de la
// app. Su código salió de la app (Edwin lo autorizó, por escrito del usuario): ahora es una campaña interna con las
// mismas propiedades (fixture-campana-interna.js), con las asesoras de MOBILIZE solo para leerlas y la configuración de
// puntualidad que tenía la réplica. Solo en la base temporal de la prueba; no es código de la app.
'use strict';
const P = require('../puntualidad');
const { crearCampanaInterna } = require('./fixture-campana-interna');
const R = 'CAMPANA EJEMPLO MALLA';
function montar() {
  crearCampanaInterna(R);
  P._configurarParaPruebas({
    [R]: { operacion: 'MOBILIZE', asesorasDe: 'MOBILIZE', asesoraVe: false },
    SURA: { operacion: 'ARCHIVO_SURA', asesorasDe: 'SURA', asesoraVe: true },
  });
  return R;
}
module.exports = { montar, R };
