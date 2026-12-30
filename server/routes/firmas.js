// routes/firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): «Mis actas por firmar». Cada quien ve solo lo suyo: lo ajeno es 404, también para
// Sistemas y el administrador. Pedir y anular una firma, en routes/inv-estado.js. Sin caché.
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

router.get('/firmas', requireActor, empleado, wrap((req, res) => { res.json({ firmas: F.mias(db, req.actor) }); }));
router.get('/firmas/:id', requireActor, empleado, wrap((req, res) => {
  const r = F.abrir(db, req.actor, req.params.id);
  res.status(r.status).json(r.error ? { error: r.error } : r.pedido);
}));
router.post('/firmas/:id/desacuerdo', requireActor, empleado, validate(schemas.firmaDesacuerdoBody), wrap((req, res) => {
  const r = F.enDesacuerdo(db, req.actor, req.params.id, req.body.motivo, actorLabel(req.actor), new Date().toISOString());
  if (r.error) return res.status(r.status).json({ error: r.error });
  // El motivo lo lee Sistemas en el Inventario; aquí no.
  logEvent('INVENTARIO_FIRMA', { nombre: req.actor.nombre, user: req.actor.user, rol: req.actor.rol }, actorLabel(req.actor), 'No está de acuerdo: ' + r.pedido.titulo);
  res.json({ firmas: F.mias(db, req.actor) });
}));

module.exports = router;
