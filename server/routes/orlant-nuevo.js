// routes/orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026; server/orlant-nuevo.js).
//   GET /api/orlant/nuevo/datos -> todo lo que pinta el tablero (solo lectura).
//   GET /api/orlant/nuevo/simultaneos?colas=A|B -> «Chats abiertos al mismo tiempo» de esas colas de WhatsApp (fase 2).
//   GET /api/orlant/nuevo/calidad -> los monitoreos de Calidad de ORLANT y sus plantillas (fase 4, solo lectura).
// Desde el 21/12/2026, las rutas se crean por cada campaña con ficha (server/tablero-campanas.js): ORLANT, y /infondo/nuevo y
// /bivett/nuevo (tablero básico: /datos y /calidad); desde el 22/12, también /aurora/nuevo. Quién ve cada uno: puedeVer.
// El de ORLANT lo ven los MISMOS que hoy abren el tablero de ORLANT (GET /dashboard/ORLANT): el administrador y quien tiene
// cliente_ORLANT o campana_ORLANT, incluida la cuenta de cliente (con el nombre real de los asesores desde el 10/12).
'use strict';

const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess, isFullAdmin } = require('../auth');
const clientesRegistro = require('../clientes-registro');
const ON = require('../orlant-nuevo');
const { CAMPANAS } = require('../tablero-campanas');
const { wrap } = require('./shared');

const router = express.Router();

function puedeVer(actor, CAMPANA) {
  if (clientesRegistro.esCampanaRetirada(db, CAMPANA)) return false;
  if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ? AND activo = 1').get(CAMPANA)) return false;
  // Piloto (Clínica Aurora, 22/12/2026): solo el administrador completo.
  if (CAMPANAS[CAMPANA].soloAdmin) return !!isFullAdmin(actor);
  // Los que copian su tablero de siempre (`comoSiempre`), el día que salgan del piloto (24/12/2026): los mismos que abren ese tablero
  // (clienteAccess, routes/dashboards.js), también la cuenta del cliente y el rol Calidad. Hoy todos siguen en piloto.
  if (CAMPANAS[CAMPANA].comoSiempre) return campaignAccess(actor, CAMPANA);
  // Tablero básico (pedido escrito del usuario, 21/12/2026): el administrador completo, GERENCIA (por su rol, sin marcarle la
  // campaña) y quien supervisa la campaña. Desde el 24/12/2026 (pedido del usuario), también una cuenta SISTEMAS con el cliente
  // marcado, solo para consultar. Nadie más, aunque tenga la campaña marcada.
  if (CAMPANAS[CAMPANA].basico) {
    return !!isFullAdmin(actor) || (!!actor && (actor.rol === 'GERENCIA' || (['SUPERVISOR', 'SISTEMAS'].includes(actor.rol) && campaignAccess(actor, CAMPANA))));
  }
  return campaignAccess(actor, CAMPANA); // admin completo, o cliente_ORLANT / campana_ORLANT (como clienteAccess)
}
// Los monitoreos de Calidad traen nombres de asesores: además del tablero, hay que tener acceso a la campaña. Gerencia ve los
// indicadores de Infondo y Bivett por su rol, pero no por eso sus monitoreos. En ORLANT es lo mismo que puedeVer.
const puedeVerCalidad = (actor, CAMPANA) => puedeVer(actor, CAMPANA) && campaignAccess(actor, CAMPANA);
// Los tableros básicos que esta persona abre directo desde la tarjeta de la campaña (GET /dashboard/clientes).
const tablerosDirectos = (actor) => Object.keys(CAMPANAS).filter((c) => CAMPANAS[c].basico && !CAMPANAS[c].comoSiempre && puedeVer(actor, c));
// Los que copian su tablero de siempre (en piloto o ya abiertos): su tarjeta abre el de siempre, y ahí esta persona tiene el botón «Nuevo».
const tablerosPiloto = (actor) => Object.keys(CAMPANAS).filter((c) => CAMPANAS[c].comoSiempre && puedeVer(actor, c));

for (const [CAMPANA, { ruta, nombre, basico }] of Object.entries(CAMPANAS)) {
  const sinAcceso = 'Sin acceso al tablero de ' + nombre;
  // La respuesta sale de la caché de opciones (15/12/2026): ya en texto, la misma para todos los que pasan el permiso, y se
  // borra sola con cualquier cambio de datos. Si no está (justo después de un deploy), espera lo que trae el hilo aparte en vez
  // de armarla aquí (ON.datosSinBloquear, v1.359.3). Quien no tiene permiso recibe 403 sin que se calcule, se espere ni se
  // guarde nada.
  router.get(ruta + '/datos', requireActor, wrap(async (req, res) => {
    if (!puedeVer(req.actor, CAMPANA)) return res.status(403).json({ error: sinAcceso });
    const texto = await ON.datosSinBloquear(db, CAMPANA);
    res.set('Cache-Control', 'private, no-store');
    res.type('application/json').send(texto);
  }));

  // Las colas llegan separadas por «|». Solo cuentan las de entrada que tienen chats; una cola sin chats no suma nada.
  // El tablero básico no tiene WhatsApp: sin esta ruta.
  if (!basico) router.get(ruta + '/simultaneos', requireActor, wrap((req, res) => {
    if (!puedeVer(req.actor, CAMPANA)) return res.status(403).json({ error: sinAcceso });
    const pedidas = String(req.query.colas || '').split('|').map((c) => c.trim()).filter(Boolean);
    if (pedidas.length > 20 || pedidas.some((c) => c.length > 120)) return res.status(400).json({ error: 'Colas de WhatsApp no válidas' });
    const validas = new Set(ON.colasConChats(db, CAMPANA));
    res.set('Cache-Control', 'private, no-store');
    res.json(ON.datosSimultaneos(db, req.actor, CAMPANA, pedidas.filter((c) => validas.has(c))));
  }));

  // Calidad (fase 4): mismas reglas que GET /monitoreos (sin teléfono) y, para el cliente, sin evaluador, observaciones, motivo
  // escrito por el equipo ni ID de agente. En ORLANT, el rol CALIDAD solo lo suyo y el cliente con el nombre real del asesor; en las
  // que copian su tablero de siempre, lo de su pestaña Calidad (24/12/2026, server/orlant-nuevo.js: _calSoloPropios y _calVeAsesores).
  router.get(ruta + '/calidad', requireActor, wrap((req, res) => {
    if (!puedeVerCalidad(req.actor, CAMPANA)) return res.status(403).json({ error: sinAcceso });
    res.set('Cache-Control', 'private, no-store');
    res.json(ON.datosCalidad(db, req.actor, CAMPANA));
  }));
}

module.exports = router;
module.exports.puedeVer = puedeVer;
module.exports.tablerosDirectos = tablerosDirectos;
module.exports.tablerosPiloto = tablerosPiloto;
