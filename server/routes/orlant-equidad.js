// routes/orlant-equidad.js — «Equidad profesionales» de ORLANT (pedido de Edwin, 24/11/2026). Ver
// server/orlant-equidad.js.
//   GET  /api/orlant/equidad/estado      -> las 3 bases para la pestaña (quien ve el tablero de ORLANT, sin el cliente por ahora)
//   GET  /api/orlant/equidad/hay         -> { hay } para decidir si se muestra la pestaña (quien ve ORLANT; sin el
//                                           permiso de /estado responde { hay: false }, no 403)
//   GET  /api/orlant/equidad/resumen     -> conteos para «Cargar bases» (quien carga)
//   POST /api/orlant/equidad/cargas/:grupo -> reemplaza esa base (quien carga)
//   PUT  /api/orlant/equidad/entidades   -> lista de entidades pólizas / prepagadas (quien carga)
'use strict';

const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess, isFullAdmin } = require('../auth');
const EQ = require('../orlant-equidad');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();
const BASE = '/orlant/equidad';
// Pregunta abierta (Edwin): ¿la ve la cuenta cliente de ORLANT, con el nombre de los profesionales? Es una
// opción guardada en la plataforma (EQ.visibleParaCliente), APAGADA por defecto: mientras esté apagada, la
// pestaña queda para el administrador, gerencia y el supervisor de ORLANT. La cambia solo el administrador
// (PUT /opciones, «Cargar bases» → ORLANT → Equidad profesionales), sin redesplegar.

function puedeCargar(a) {
  if (!a) return false;
  if (isFullAdmin(a)) return true;
  if (!campaignAccess(a, EQ.CAMPANA)) return false; // todo lo que no es admin, solo con acceso a ORLANT
  return (a.perms && a.perms.cargarDatos === true) || a.rol === 'SUPERVISOR';
}
function puedeVer(a) {
  if (!a) return false;
  if (puedeCargar(a)) return true;
  // Revisión de seguridad (S3, 14/12/2026): GERENCIA, como en el resto de la plataforma, solo con acceso a ORLANT.
  if (a.rol === 'GERENCIA') return campaignAccess(a, EQ.CAMPANA);
  return a.rol === 'CLIENTES_DASH' && campaignAccess(a, EQ.CAMPANA) && EQ.visibleParaCliente(db);
}
const soloCarga = (req, res, next) => (puedeCargar(req.actor) ? next() : res.status(403).json({ error: 'Solo quien carga las bases de ORLANT' }));

function h(fn) {
  return wrap(async (req, res) => {
    try { await fn(req, res); } catch (e) {
      if (e instanceof EQ.EquidadError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  });
}

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

router.get(BASE + '/estado', requireActor, h((req, res) => {
  if (!puedeVer(req.actor)) return res.status(403).json({ error: 'Sin acceso a Equidad profesionales' });
  res.json(EQ.estado(db));
}));

// Lentitud 04/12 (parte 2): ¿se muestra la pestaña? Solo sí o no, sin las citas. 10/12: quien abre el tablero de
// ORLANT pero no ve Equidad (la cuenta cliente con la opción apagada) recibe { hay: false } en vez de un 403 que
// salía como error en la consola del navegador; no dice si hay citas. Sin acceso a ORLANT, 403 como antes.
router.get(BASE + '/hay', requireActor, h((req, res) => {
  if (puedeVer(req.actor)) return res.json({ hay: EQ.hayCitas(db) });
  if (isFullAdmin(req.actor) || campaignAccess(req.actor, EQ.CAMPANA)) return res.json({ hay: false });
  return res.status(403).json({ error: 'Sin acceso a Equidad profesionales' });
}));

router.get(BASE + '/resumen', requireActor, soloCarga, h((req, res) => res.json(EQ.resumen(db))));

router.post(BASE + '/cargas/:grupo', requireActor, soloCarga, h((req, res) => {
  const r = EQ.cargar(db, req.params.grupo, req.body || {}, actorLabel(req.actor));
  // Historial: solo la base, cuántas citas y el nombre del archivo (nunca el contenido).
  logEvent('EQUIDAD_CARGA', null, actorLabel(req.actor), `ORLANT · ${r.grupo} · ${r.mes}: ${r.filas} citas (antes ${r.reemplazadas})`);
  res.json(r);
}));

router.put(BASE + '/entidades', requireActor, soloCarga, h((req, res) => {
  const r = EQ.guardarEntidades(db, req.body || {});
  logEvent('EQUIDAD_ENTIDADES', null, actorLabel(req.actor), `ORLANT · pólizas ${r.polizas.length}, prepagadas ${r.prepagada.length}`);
  res.json(r);
}));

router.put(BASE + '/opciones', requireActor, h((req, res) => {
  if (!isFullAdmin(req.actor)) return res.status(403).json({ error: 'Solo el administrador' });
  const v = EQ.cambiarVisibleParaCliente(db, (req.body || {}).visibleCliente, actorLabel(req.actor));
  logEvent('EQUIDAD_OPCIONES', null, actorLabel(req.actor), `ORLANT · la cuenta cliente ${v ? 'VE' : 'no ve'} Equidad profesionales`);
  res.json({ visibleCliente: v });
}));

module.exports = router;
module.exports.puedeVer = puedeVer;
module.exports.puedeCargar = puedeCargar;
