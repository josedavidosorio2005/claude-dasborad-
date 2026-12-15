// routes/orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026; server/orlant-nuevo.js).
//   GET /api/orlant/nuevo/datos -> todo lo que pinta el tablero (solo lectura).
//   GET /api/orlant/nuevo/simultaneos?colas=A|B -> «Chats abiertos al mismo tiempo» de esas colas de WhatsApp (fase 2).
//   GET /api/orlant/nuevo/calidad -> los monitoreos de Calidad de ORLANT y sus plantillas (fase 4, solo lectura).
// Lo ven los MISMOS que hoy abren el tablero de ORLANT (GET /dashboard/ORLANT): el administrador y quien tiene
// cliente_ORLANT o campana_ORLANT, incluida la cuenta de cliente (con el nombre real de los asesores desde el 10/12).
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

// La respuesta sale de la caché de opciones (15/12/2026): ya en texto, la misma para todos los que pasan el permiso, y se
// borra sola con cualquier cambio de datos. Si no está (justo después de un deploy), espera lo que trae el hilo aparte en vez
// de armarla aquí (ON.datosSinBloquear, v1.359.3). Quien no tiene permiso recibe 403 sin que se calcule, se espere ni se
// guarde nada.
router.get('/orlant/nuevo/datos', requireActor, wrap(async (req, res) => {
  if (!puedeVer(req.actor)) return res.status(403).json({ error: 'Sin acceso al tablero de ORLANT' });
  const texto = await ON.datosSinBloquear(db, CAMPANA);
  res.set('Cache-Control', 'private, no-store');
  res.type('application/json').send(texto);
}));

// Las colas llegan separadas por «|». Solo cuentan las de entrada que tienen chats; una cola sin chats no suma nada.
router.get('/orlant/nuevo/simultaneos', requireActor, wrap((req, res) => {
  if (!puedeVer(req.actor)) return res.status(403).json({ error: 'Sin acceso al tablero de ORLANT' });
  const pedidas = String(req.query.colas || '').split('|').map((c) => c.trim()).filter(Boolean);
  if (pedidas.length > 20 || pedidas.some((c) => c.length > 120)) return res.status(400).json({ error: 'Colas de WhatsApp no válidas' });
  const validas = new Set(ON.colasConChats(db, CAMPANA));
  res.set('Cache-Control', 'private, no-store');
  res.json(ON.datosSimultaneos(db, req.actor, CAMPANA, pedidas.filter((c) => validas.has(c))));
}));

// Calidad (fase 4): mismas reglas que GET /monitoreos (el rol CALIDAD, solo lo suyo; sin teléfono) y, para el cliente,
// sin evaluador, observaciones, motivo escrito por el equipo ni ID de agente (el asesor, con su nombre real).
router.get('/orlant/nuevo/calidad', requireActor, wrap((req, res) => {
  if (!puedeVer(req.actor)) return res.status(403).json({ error: 'Sin acceso al tablero de ORLANT' });
  res.set('Cache-Control', 'private, no-store');
  res.json(ON.datosCalidad(db, req.actor, CAMPANA));
}));

module.exports = router;
module.exports.puedeVer = puedeVer;
