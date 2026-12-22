// routes/orlant-totales.js — 22/12/2026 (pedido de Edwin): lo que el CLIENTE de ORLANT ve de Inasistencia, Ordenamiento 3P y
// Gestión correo: SOLO totales. Todo lo que recibe de esos módulos sale de este archivo, y son cantidades, fechas y nombres de
// entidad, especialidad, sede o codificación. Nunca un registro, un paciente, un médico, una asesora ni una observación.
// Lo ven los mismos que las gráficas de la STA: el cliente y Gerencia con ORLANT, y quienes gestionan (supervisor de ORLANT y
// administrador completo). Nadie más (403). Solo lectura.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor } = require('../auth');
const INA = require('../orlant-inaord');
const CORREO = require('../orlant-correo');
const { esGestor, esClienteSta } = require('./orlant-sta');
const { wrap } = require('./shared');

const router = express.Router();
const BASE = '/orlant/totales';

const veTotales = (fn) => wrap(async (req, res) => {
  if (!esGestor(req.actor) && !esClienteSta(req.actor)) return res.status(403).json({ error: 'Sin acceso a los totales de ORLANT' });
  try { return res.json(fn(req)); } catch (e) {
    if (e instanceof INA.StaError || e instanceof CORREO.CorreoError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Qué módulos tienen datos: con esto el tablero decide qué mostrar.
router.get(BASE + '/hay', requireActor, veTotales(() => ({ ina: INA.hayCasos(db, 'ina'), ord: INA.hayCasos(db, 'ord'), correo: CORREO.hayRegistros(db) })));
// ?meses=AAAA-MM,AAAA-MM (sin meses, todos)
router.get(BASE + '/correo', requireActor, veTotales((req) => CORREO.totales(db, { meses: req.query.meses ? String(req.query.meses).split(',') : null })));
// ?entidad=…&especialidad=…&desde=AAAA-MM-DD&hasta=AAAA-MM-DD (fechas de gestión)
router.get(BASE + '/:modulo', requireActor, veTotales((req) => INA.totales(db, req.params.modulo, req.query)));

module.exports = router;
