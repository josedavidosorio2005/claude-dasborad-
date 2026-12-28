// routes/orlant-inaord.js — 22/12/2026 (pedido de Edwin): «Inasistencia» y «Ordenamiento 3P» de ORLANT (ver orlant-inaord.js).
// Van en la ventana de la Gestión STA («STA y gestiones proactivas» desde el 23/12), cada uno en su pestaña. Quién puede qué (pedido del usuario):
//  - GESTOR (administrador completo y supervisor de ORLANT, los mismos de la STA): cargar y eliminar bases, habilitar
//    asesoras, asignar, devolver, pasar, regresar, tipificaciones, gráficas y gestionados;
//  - ASESORA de ORLANT que el gestor habilitó en ESE módulo: solo sus registros (y los de la misma cédula);
//  - nadie más: 403 (la vista del cliente, solo totales, es otra fase).
// El Historial guarda solo conteos: nunca un documento, un nombre de paciente ni una observación.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor } = require('../auth');
const INA = require('../orlant-inaord');
const CORREO = require('../orlant-correo');
const { esGestor, esAsesorSta, SIN_REVISAR } = require('./orlant-sta');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();
const BASE = '/orlant/gestion';

const puedeAsesora = (actor, mod) => esAsesorSta(actor) && INA.esAsesora(db, mod, actor.id);
// Errores de negocio (StaError) con su código; el resto sigue a wrap (500).
const h = (fn) => wrap(async (req, res) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof INA.StaError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});
const deGestor = (fn) => h((req, res) => {
  if (!esGestor(req.actor)) return res.status(403).json({ error: 'Solo el supervisor de ORLANT o un administrativo' });
  INA.modulo(req.params.modulo);
  return fn(req, res, req.params.modulo, req.body || {});
});
const deAsesora = (fn) => h((req, res) => {
  if (!esAsesorSta(req.actor)) return res.status(403).json({ error: 'Solo las asesoras de ORLANT' });
  const m = INA.modulo(req.params.modulo);
  if (!puedeAsesora(req.actor, req.params.modulo)) return res.status(403).json({ error: `No estás habilitada en ${m.nombre}. Pídelo a tu supervisor.` });
  return fn(req, res, req.params.modulo, req.body || {});
});
const log = (req, accion, detalle) => logEvent(accion, null, actorLabel(req.actor), `${INA.CAMPANA} · ${INA.modulo(req.params.modulo).nombre} · ${detalle}`);

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Qué pestañas ve quien pregunta en «STA y gestiones proactivas»: la STA, los módulos de aquí y Gestión correo (23/12/2026). Las rutas de
// cada una lo vuelven a revisar.
router.get(BASE + '/acceso', requireActor, h((req, res) => {
  const todos = Object.keys(INA.MODULOS);
  if (esGestor(req.actor)) return res.json({ rol: 'supervisor', sta: true, modulos: todos, correo: true });
  if (esAsesorSta(req.actor)) return res.json({ rol: 'asesor', sta: true, modulos: todos.filter((m) => puedeAsesora(req.actor, m)), correo: CORREO.estaActiva(db, req.actor.id) });
  return res.status(403).json({ error: 'Sin acceso a estos módulos' });
}));

// El estado de la pantalla. Con «desde» y «epoca» (los de la última lectura), solo lo que cambió.
router.get(BASE + '/:modulo/estado', requireActor, h((req, res) => {
  const mod = req.params.modulo, pide = { desde: req.query.desde, epoca: req.query.epoca };
  if (esGestor(req.actor)) return res.json(Object.assign({ vista: 'supervisor' }, INA.estadoSupervisor(db, mod, pide)));
  if (!esAsesorSta(req.actor)) return res.status(403).json({ error: 'Sin acceso a este módulo' });
  const m = INA.modulo(mod);
  if (!puedeAsesora(req.actor, mod)) return res.status(403).json({ error: `No estás habilitada en ${m.nombre}. Pídelo a tu supervisor.` });
  return res.json(Object.assign({ vista: 'asesor', yo: { id: String(req.actor.id), nombre: req.actor.nombre || '' } }, INA.estadoAsesora(db, mod, req.actor.id, pide)));
}));

// ── Supervisor ──
router.post(BASE + '/:modulo/cargas', requireActor, deGestor((req, res, mod, b) => {
  const datos = { archivo: b.archivo, columnas: b.columnas, filas: b.filas, por: actorLabel(req.actor) };
  if (b.dryRun === true) return res.json(INA.cargar(db, mod, Object.assign({ dryRun: true }, datos)));
  if (typeof b.firma !== 'string') return res.status(409).json({ error: SIN_REVISAR });
  const r = INA.cargar(db, mod, Object.assign({ firma: b.firma }, datos));
  log(req, 'GESTION_CARGA', `carga ${r.cargaId}: ${r.leidas} filas, ${r.nuevos} nuevas, ${r.dup} idénticas, ${r.sinNum} sin documento${r.aparte ? `, ${r.aparte} aparte (ya está en más de un registro)` : ''}`);
  res.json(r);
}));
router.delete(BASE + '/:modulo/cargas/:id', requireActor, deGestor((req, res, mod) => {
  const r = INA.borrarCarga(db, mod, req.params.id, req.query.conservar === '1', actorLabel(req.actor));
  log(req, 'GESTION_CARGA_ELIMINAR', `carga ${Number(req.params.id)}: ${r.eliminados} registros eliminados, ${r.conservados} gestionados conservados`);
  res.json(r);
}));
router.post(BASE + '/:modulo/asesores', requireActor, deGestor((req, res, mod, b) => {
  const r = INA.habilitarAsesora(db, mod, b.id, actorLabel(req.actor));
  log(req, 'GESTION_ASESOR_HABILITAR', `asesor ${r.id}`);
  res.json(r);
}));
router.delete(BASE + '/:modulo/asesores/:id', requireActor, deGestor((req, res, mod) => {
  const r = INA.quitarAsesora(db, mod, req.params.id, actorLabel(req.actor));
  log(req, 'GESTION_ASESOR_QUITAR', `asesor ${Number(req.params.id)}: ${r.devueltos} pendientes vuelven a disponibles`);
  res.json(r);
}));
router.post(BASE + '/:modulo/asignar', requireActor, deGestor((req, res, mod, b) => {
  const r = INA.asignar(db, mod, { agenteId: b.agenteId, cantidad: b.cantidad, filtros: b.filtros });
  log(req, 'GESTION_ASIGNAR', `${r.asignados} de ${r.pedidos} pedidos (${r.disponibles} disponibles) al asesor ${Number(b.agenteId)}`);
  res.json(r);
}));
router.post(BASE + '/:modulo/devolver', requireActor, deGestor((req, res, mod, b) => {
  const r = INA.devolver(db, mod, { agenteId: b.agenteId, ids: b.ids });
  log(req, 'GESTION_DEVOLVER', `${r.devueltos} registros del asesor ${Number(b.agenteId)} a disponibles`);
  res.json(r);
}));
router.post(BASE + '/:modulo/pasar', requireActor, deGestor((req, res, mod, b) => {
  const r = INA.pasar(db, mod, { agenteId: b.agenteId, destinoId: b.destinoId, ids: b.ids });
  log(req, 'GESTION_PASAR', `${r.pasados} registros del asesor ${Number(b.agenteId)} al ${Number(b.destinoId)}`);
  res.json(r);
}));
router.post(BASE + '/:modulo/regresar', requireActor, deGestor((req, res, mod, b) => {
  const r = INA.regresar(db, mod, { ids: b.ids, agenteId: b.agenteId, por: actorLabel(req.actor) });
  log(req, 'GESTION_REGRESAR', `${r.regresados} gestiones regresadas ` + (b.agenteId ? `a la bandeja del asesor ${Number(b.agenteId)}` : 'a disponibles'));
  res.json(r);
}));
router.post(BASE + '/:modulo/tipificaciones', requireActor, deGestor((req, res, mod, b) => {
  const c = INA.cambiarTipi(db, mod, b);
  log(req, 'GESTION_TIPIS', `${String(b.accion).slice(0, 10)} «${String(b.tipi).slice(0, 80)}»: ${c.tipis.length} tipificaciones, ${c.efectivas.length} efectivas`);
  res.json(c);
}));

// ── Asesora ──
router.post(BASE + '/:modulo/casos/:id/codificar', requireActor, deAsesora((req, res, mod, b) => {
  res.json(INA.codificar(db, mod, req.actor.id, req.params.id, b));
}));
router.post(BASE + '/:modulo/casos/:id/rellamada', requireActor, deAsesora((req, res, mod, b) => {
  res.json(INA.avisoRellamada(db, mod, req.actor.id, req.params.id, b.accion));
}));

module.exports = router;
