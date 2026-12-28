// sta-eliminar.js — elimina una carga de la STA como la pantalla: la revisa y manda la firma de esa revisión (28/12/2026). No es una prueba.
'use strict';
const { request, app } = require('./helpers');
module.exports = async function eliminarCarga(id, cabecera, conservar) {
  const B = '/api/orlant/sta/cargas/' + id, r = await request(app).post(B + '/revisar-eliminar').set(cabecera).send({ conservar: !!conservar });
  return request(app).delete(B + '?firma=' + ((r.body && r.body.firma) || '') + (conservar ? '&conservar=1' : '')).set(cabecera);
};
