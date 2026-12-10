// routes/orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026; server/orlant-nuevo.js).
//   GET /api/orlant/nuevo/datos -> todo lo que pinta el tablero (solo lectura).
// Lo ven los MISMOS que hoy abren el tablero de ORLANT (GET /dashboard/ORLANT): el administrador y quien tiene
// cliente_ORLANT o campana_ORLANT, incluida la cuenta de cliente (con los asesores como «Asesor N»).
'use strict';

const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess } = require('../auth');
const clientesRegistro = require('../clientes-registro');
const ON = require('../orlant-nuevo');
const { wrap } = require('./shared');

const router = express.Router();
const CAMPANA = 'ORLANT';

function puedeVer(actor) {
  if (clientesRegistro.esCampanaRetirada(db, CAMPANA)) return false;
  if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ? AND activo = 1').get(CAMPANA)) return false;
  return campaignAccess(actor, CAMPANA); // admin completo, o cliente_ORLANT / campana_ORLANT (como clienteAccess)
}

router.get('/orlant/nuevo/datos', requireActor, wrap((req, res) => {
  if (!puedeVer(req.actor)) return res.status(403).json({ error: 'Sin acceso al tablero de ORLANT' });
  res.set('Cache-Control', 'private, no-store');
  res.json(ON.datos(db, req.actor, CAMPANA));
}));

module.exports = router;
module.exports.puedeVer = puedeVer;
