// routes/firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): «Mis actas por firmar». Cada quien ve y firma solo lo suyo: lo ajeno es 404, también
// para Sistemas y el administrador. Pedir y anular una firma, en routes/inv-estado.js. Sin caché.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor } = require('../auth');
const F = require('../firmas');
const EMPLEADOS = require('../empleados');
const { validate, schemas } = require('../validation');
const { wrap, actorLabel, logEvent } = require('./shared');

const router = express.Router();
router.use('/firmas', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const empleado = (req, res, next) => (EMPLEADOS.has(req.actor.rol) ? next() : res.status(403).json({ error: 'Las firmas son solo para el equipo de InConexión' }));
const suyas = (req) => ({ firmas: F.mias(db, req.actor), firmadas: F.firmadas(db, req.actor) });
const anotar = (req, texto) => logEvent('INVENTARIO_FIRMA', { nombre: req.actor.nombre, user: req.actor.user, rol: req.actor.rol }, actorLabel(req.actor), texto);
const s3 = (req) => ({ cliente: req.app.locals.invS3Cliente }); // solo lo ponen las pruebas
// Si algo falla al guardar, el pedido sigue abierto y la firma, en la pantalla de la persona.
const falla = (res, que, error) => (e) => { console.error('[firmas] no se pudo ' + que + ': ' + (e && e.name)); res.status(502).json({ error }); };

router.get('/firmas', requireActor, empleado, wrap((req, res) => { res.json(suyas(req)); }));
// Lo que dice la campana: cuántas tiene por firmar y, para Sistemas, cuántas no quisieron firmar (firmas.js de la pantalla).
router.get('/firmas/avisos', requireActor, empleado, wrap((req, res) => { res.json(F.avisos(db, req.actor)); }));
router.get('/firmas/:id', requireActor, empleado, wrap((req, res) => {
  const r = F.abrir(db, req.actor, req.params.id);
  res.status(r.status).json(r.error ? { error: r.error } : r.pedido);
}));
router.post('/firmas/:id/desacuerdo', requireActor, empleado, validate(schemas.firmaDesacuerdoBody), wrap((req, res) => {
  const r = F.enDesacuerdo(db, req.actor, req.params.id, req.body.motivo, actorLabel(req.actor), new Date().toISOString());
  if (r.error) return res.status(r.status).json({ error: r.error });
  anotar(req, 'No está de acuerdo: ' + r.pedido.titulo); // el motivo lo lee Sistemas en el Inventario; aquí no
  res.json(suyas(req));
}));
router.post('/firmas/:id/firmar', requireActor, empleado, validate(schemas.firmaFirmarBody), wrap(async (req, res) => {
  let r;
  try { r = await F.firmar(db, req.actor, req.params.id, req.body, actorLabel(req.actor), new Date().toISOString(), s3(req)); } catch (e) { return falla(res, 'guardar una firma', 'No se pudo guardar tu firma. No se perdió: toca «Firmar» otra vez.')(e); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (!r.repetida) anotar(req, 'Firmó en SinCo: ' + r.nota);
  res.json(suyas(req));
}));
// Su copia, ya firmada.
router.get('/firmas/:id/pdf', requireActor, empleado, wrap(async (req, res) => {
  let r;
  try { r = await F.copia(db, req.actor, req.params.id, s3(req)); } catch (e) { return falla(res, 'traer una firmada', 'No se pudo traer el PDF. Intenta de nuevo.')(e); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ nombre: r.archivo.name, base64: r.archivo.base64 });
}));

module.exports = router;
