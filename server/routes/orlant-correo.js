// routes/orlant-correo.js — 22/12/2026 (pedido de Edwin): «Gestión correo» de ORLANT (ver orlant-correo.js). Quién puede qué:
//  - GESTOR (administrador completo y supervisor de ORLANT, los mismos de la STA): activa asesoras, arma los campos y sus
//    opciones, y ve, exporta y elimina cualquier registro;
//  - ASESORA de ORLANT que el gestor activó: registra correos, ve solo los suyos y elimina los suyos de hoy;
//  - nadie más: 403 (la vista del cliente, solo totales, es otra fase).
// Los registros no van uno por uno al Historial (quedan en correo_cambios): aquí solo lo que hace el gestor, con ids y conteos.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor } = require('../auth');
const CORREO = require('../orlant-correo');
const { esGestor, esAsesorSta } = require('./orlant-sta');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();
const BASE = '/orlant/correo';
const NO_ACTIVA = 'No estás activo en Gestión correo. Pídelo a tu supervisor.';

// Errores de negocio (CorreoError) con su código; el resto sigue a wrap (500).
const h = (fn) => wrap(async (req, res) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof CORREO.CorreoError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});
const deGestor = (fn) => h((req, res) => {
  if (!esGestor(req.actor)) return res.status(403).json({ error: 'Solo el supervisor de ORLANT o un administrativo' });
  return fn(req, res, req.body || {});
});
// La asesora que entra, o null si no es asesora de ORLANT o el supervisor no la activó.
const asesoraActiva = (actor) => (esAsesorSta(actor) && CORREO.estaActiva(db, actor.id) ? { id: Number(actor.id), nombre: actor.nombre || '', etiqueta: actorLabel(actor) } : null);
const log = (req, accion, detalle) => logEvent(accion, null, actorLabel(req.actor), `${CORREO.CAMPANA} · Gestión correo · ${detalle}`);

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Quién entra a «Gestión correo». Desde el 23/12/2026 la ventana lo pregunta en GET /orlant/gestion/acceso, con las demás pestañas; esta
// queda para las páginas que se abrieron antes.
router.get(BASE + '/acceso', requireActor, h((req, res) => {
  if (esGestor(req.actor)) return res.json({ rol: 'supervisor', activo: true });
  if (esAsesorSta(req.actor)) return res.json({ rol: 'asesor', activo: !!asesoraActiva(req.actor) });
  return res.status(403).json({ error: 'Sin acceso a Gestión correo' });
}));

// Lo que muestra la pantalla: ?meses (los que va a mostrar), ?tengo (los que ya tiene) y ?rev (su última lectura).
router.get(BASE + '/estado', requireActor, h((req, res) => {
  const { meses, tengo, rev } = req.query;
  if (esGestor(req.actor)) return res.json(CORREO.estado(db, { meses, tengo, rev }));
  const asesora = asesoraActiva(req.actor);
  if (!asesora) return res.status(403).json({ error: esAsesorSta(req.actor) ? NO_ACTIVA : 'Sin acceso a Gestión correo' });
  return res.json(CORREO.estado(db, { asesora, meses, tengo, rev }));
}));

router.post(BASE + '/registros', requireActor, h((req, res) => {
  const asesora = asesoraActiva(req.actor);
  if (!asesora) return res.status(403).json({ error: esAsesorSta(req.actor) ? NO_ACTIVA : 'Solo los asesores de ORLANT registran correos' });
  return res.json(CORREO.registrar(db, asesora, req.body || {}));
}));
router.delete(BASE + '/registros/:id', requireActor, h((req, res) => {
  if (esGestor(req.actor)) {
    const r = CORREO.borrar(db, { id: req.params.id, por: actorLabel(req.actor) });
    log(req, 'CORREO_ELIMINAR', `registro ${r.id} (${r.cantidad} correos) del asesor ${r.asesorId}`);
    return res.json({ id: r.id });
  }
  const asesora = asesoraActiva(req.actor);
  if (!asesora) return res.status(403).json({ error: esAsesorSta(req.actor) ? NO_ACTIVA : 'Sin acceso a Gestión correo' });
  return res.json({ id: CORREO.borrar(db, { id: req.params.id, asesorId: asesora.id, por: asesora.etiqueta }).id });
}));

// ── Supervisor ──
router.post(BASE + '/asesores', requireActor, deGestor((req, res, b) => {
  const r = CORREO.activar(db, { id: b.id, activo: b.activo, por: actorLabel(req.actor) });
  if (r.cambio) log(req, r.activo ? 'CORREO_ACTIVAR' : 'CORREO_DESACTIVAR', `asesor ${r.id}`);
  res.json(r);
}));
router.post(BASE + '/campos', requireActor, deGestor((req, res, b) => {
  const r = CORREO.cambiarConfig(db, b, actorLabel(req.actor));
  if (r.cambio) log(req, 'CORREO_CAMPOS', `campo ${r.campo}: ${r.detalle}`);
  res.json(r);
}));

module.exports = router;
