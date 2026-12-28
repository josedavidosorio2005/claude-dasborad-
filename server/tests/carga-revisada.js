// carga-revisada.js — Sube una base de la Gestión STA, de Inasistencia o de Ordenamiento 3P como lo hace la pantalla desde el 28/12/2026: primero se
// revisa (dryRun, no guarda nada) y después se guarda con la firma de esa revisión. Devuelve la respuesta de guardar o, si la revisión no pasa, la
// suya. No es una prueba: la usan las que necesitan una base cargada.
'use strict';
const { request, app } = require('./helpers');

async function subirCarga(url, cabeceras, cuerpo) {
  const v = await request(app).post(url).set(cabeceras).send(Object.assign({}, cuerpo, { dryRun: true }));
  if (v.status !== 200) return v;
  return request(app).post(url).set(cabeceras).send(Object.assign({}, cuerpo, { firma: v.body.firma }));
}
module.exports = { subirCarga };
