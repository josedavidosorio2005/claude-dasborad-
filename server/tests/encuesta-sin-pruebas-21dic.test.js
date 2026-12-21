// encuesta-sin-pruebas-21dic.test.js — pendiente #4 de la auditoría (pedido del usuario, 19/12/2026): la cuenta
// «Pruebas» de Wolkvox no cuenta en la Encuesta de MOBILIZE ni en su Calidad de encuestas, SIN BORRAR sus filas
// (el filtro es al leer). Otra campaña no cambia. Datos SINTÉTICOS (nombres e IDs inventados, sin teléfonos).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../encuestas');
const encMon = require('../encuesta-monitoreo');

const H = (t) => ({ Authorization: 'Bearer ' + t });
let admin;

// [fecha, agente, skill, q1, q2, q3, q4, comentario, connId]
const FILAS = [
  ['2024-02-05', 'Asesor Ficticio Uno', 'SKILL X', 3, 2, 1, 4, 'comentario ficticio uno', 'CONN-P1'], // mala (q1, q2)
  ['2024-02-06', 'Asesor Ficticio Dos', 'SKILL X', 10, 5, 1, 5, '', 'CONN-P2'], // buena
  ['2024-02-07', 'Pruebas', 'SKILL PRUEBA', 2, 1, 2, 1, 'comentario de la cuenta de pruebas', 'CONN-P3'], // mala, cuenta de pruebas
  ['2024-03-10', '  pruebas ', 'SKILL X', 9, 4, 2, 4, '', 'CONN-P4'], // en otro mes, con espacios y minúsculas
];

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  E.cargarEncuestas(db, { campana: 'MOBILIZE', archivoNombre: 'sintetico-21dic.xlsx', cargadoPorNombre: 'x', filas: FILAS });
  E.cargarEncuestas(db, { campana: 'CLINICA AURORA', archivoNombre: 'sintetico-21dic.xlsx', cargadoPorNombre: 'x', filas: FILAS });
});

test('no se borra nada: las filas de la cuenta «Pruebas» siguen en la base', () => {
  assert.equal(db.prepare("SELECT COUNT(*) n FROM encuestas WHERE campana = 'MOBILIZE'").get().n, 4);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM encuestas WHERE campana = 'MOBILIZE' AND upper(trim(agente)) = 'PRUEBAS'").get().n, 2);
});

test('resumen, comentarios y FCR de MOBILIZE sin la cuenta «Pruebas»', () => {
  const r = E.encuestasResumen(db, { campana: 'MOBILIZE' });
  assert.equal(r.total, 2);
  assert.equal(r.preguntas[0].valores.find((v) => v.valor === 2).cantidad, 0, 'el 2 de la pregunta 1 era de la cuenta de pruebas');
  const c = E.encuestasComentarios(db, { campana: 'MOBILIZE' }, { incluirAgentes: true });
  assert.deepEqual(c.map((x) => x.agente), ['Asesor Ficticio Uno']);
  const f = E.encuestasFcrPorMes(db, { campana: 'MOBILIZE' });
  assert.deepEqual(f.map((x) => [x.periodo, x.total, x.si]), [['2024-02', 2, 2]], 'marzo solo tenía la cuenta de pruebas');
  // Pedir el asesor «Pruebas» a mano no lo devuelve.
  assert.equal(E.encuestasResumen(db, { campana: 'MOBILIZE', agente: 'Pruebas' }).total, 0);
});

test('opciones de MOBILIZE: ni el asesor, ni su skill, ni el mes que solo tenía pruebas', () => {
  const o = E.encuestasOpciones(db, 'MOBILIZE', { incluirAgentes: true });
  assert.equal(o.total, 2);
  assert.deepEqual(o.agentes, ['Asesor Ficticio Dos', 'Asesor Ficticio Uno']);
  assert.deepEqual(o.skills, ['SKILL X']);
  assert.deepEqual(o.meses, ['2024-02']);
  assert.equal(o.hasta, '2024-02-06');
});

test('otra campaña no cambia: la Clínica Aurora sigue contando las 4', () => {
  assert.equal(E.clausulaSinPruebas('CLINICA AURORA'), null);
  assert.equal(E.encuestasResumen(db, { campana: 'CLINICA AURORA' }).total, 4);
  assert.equal(E.encuestasOpciones(db, 'CLINICA AURORA', { incluirAgentes: true }).agentes.length, 4);
});

test('Calidad de encuestas de MOBILIZE: la llamada de pruebas no sale ni se puede calificar', async () => {
  const l = encMon.listar(db, { campana: 'MOBILIZE', estado: 'todas' }, null);
  assert.deepEqual(l.filas.map((x) => x.connId), ['CONN-P1']);
  assert.equal(l.conteo.pendientes, 1);
  assert.equal(encMon.contarPendientes(db, 'MOBILIZE'), 1);
  assert.equal(encMon.llamadaMalCalificada(db, 'MOBILIZE', 'CONN-P3'), null);
  const b = await request(app).post('/api/calidad/encuestas/monitoreo/bloqueo').set(H(admin)).send({ campana: 'MOBILIZE', connId: 'CONN-P3' });
  assert.equal(b.status, 404, JSON.stringify(b.body));
  // Impacto de volver a subir el mismo archivo: tampoco cuenta la de pruebas.
  const imp = encMon.impactoRecarga(db, { campana: 'MOBILIZE', desde: '2024-02-01', hasta: '2024-03-31', filasNuevas: FILAS.map(E.filaArrayAObjeto) });
  assert.deepEqual([imp.pendientesAntes, imp.pendientesDespues], [1, 1]);
});

test('por la API: /resumen y /opciones de MOBILIZE sin la cuenta «Pruebas»', async () => {
  const r = await request(app).get('/api/calidad/encuestas/resumen').query({ campana: 'MOBILIZE' }).set(H(admin));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.total, 2);
  const o = await request(app).get('/api/calidad/encuestas/opciones').query({ campana: 'MOBILIZE' }).set(H(admin));
  assert.equal(o.status, 200, JSON.stringify(o.body));
  assert.ok(!o.body.agentes.some((a) => /prueba/i.test(a)));
});
