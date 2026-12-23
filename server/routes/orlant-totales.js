// routes/orlant-totales.js — 22/12/2026 (pedido de Edwin): lo que el CLIENTE de ORLANT ve de Inasistencia, Ordenamiento 3P y
// Gestión correo. Todo lo que recibe de esos módulos sale de este archivo: totales, que son cantidades, fechas y nombres de entidad,
// especialidad, sede, examen o codificación; y, desde el 23/12/2026 (aprobado por escrito), «Ver gestiones» de Inasistencia y Ordenamiento
// 3P, con las mismas reglas de la STA (orlant-ver-gestiones.js): N.º de registro, fecha, especialidad, codificación y observación con los
// documentos y teléfonos tapados. Nunca un paciente, un médico ni una asesora.
// Lo ven los mismos que las gráficas de la STA: el cliente y Gerencia con ORLANT, y quienes gestionan (supervisor de ORLANT y
// administrador completo). Nadie más (403). Solo lectura.
// 23/12/2026 (pedido del usuario): quien gestiona recibe además lo que ya ve en las «Gráficas» de cada módulo (?equipo=1, ?asesor=…) y las
// gestiones de Gestión correo. Al cliente y a Gerencia, 403.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor, isFullAdmin } = require('../auth');
const INA = require('../orlant-inaord');
const INA_EQUIPO = require('../orlant-inaord-equipo');
const CORREO = require('../orlant-correo');
const VER_GESTIONES = require('../orlant-ver-gestiones');
const { esGestor, esClienteSta, vistaGestiones, SIN_GESTIONES } = require('./orlant-sta');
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

// El filtro de asesor y el detalle del equipo son solo de quien gestiona.
const SIN_ASESOR = 'El detalle por asesor es solo del supervisor de ORLANT y del administrador';
const deEquipo = (req) => {
  const { equipo, asesor } = req.query;
  if ((equipo !== undefined || asesor !== undefined) && !esGestor(req.actor)) throw new INA.StaError(403, SIN_ASESOR);
  if (asesor !== undefined && !/^\d{0,15}$/.test(typeof asesor === 'string' ? asesor : 'x')) throw new INA.StaError(400, 'Asesor inválido');
  return { equipo: equipo === '1', asesor: asesor || null };
};
const mesesDe = (req) => (req.query.meses ? String(req.query.meses).split(',') : null);

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Qué módulos tienen datos: con esto el tablero decide qué mostrar. verGestiones: si puede abrir «Ver gestiones»; gestor: puede ir a los
// módulos y ver el detalle del equipo; clienteVeGestiones: cómo está el interruptor del cliente (solo al administrador, que lo cambia).
router.get(BASE + '/hay', requireActor, veTotales((req) => Object.assign({ ina: INA.hayCasos(db, 'ina'), ord: INA.hayCasos(db, 'ord'), correo: CORREO.hayRegistros(db), verGestiones: vistaGestiones(req.actor) !== null },
  esGestor(req.actor) ? { gestor: true } : {}, isFullAdmin(req.actor) ? { clienteVeGestiones: VER_GESTIONES.clienteAbierto(db) } : {})));
// ?meses=AAAA-MM,AAAA-MM (sin meses, todos)
router.get(BASE + '/correo', requireActor, veTotales((req) => {
  const { equipo, asesor } = deEquipo(req), f = { meses: mesesDe(req), asesor }, t = CORREO.totales(db, f);
  return equipo ? Object.assign(t, { equipo: CORREO.equipo(db, f) }) : t;
}));
// Las gestiones de Gestión correo, por páginas: solo quien gestiona, como en su módulo.
router.get(BASE + '/correo/gestiones', requireActor, (req, res, next) => (esGestor(req.actor) ? next() : res.status(403).json({ error: 'Las gestiones de correo solo las ven el supervisor de ORLANT y el administrador' })), veTotales((req) =>
  CORREO.gestiones(db, { meses: mesesDe(req), asesor: deEquipo(req).asesor, pagina: req.query.pagina === undefined ? 1 : Number(req.query.pagina) })));
// «Ver gestiones» de una codificación en una especialidad: solo lee. Va por POST, como en la STA, para que lo que se busca no quede en la
// dirección ni en los registros. El filtro de asesor es de quien gestiona, también aquí.
router.post(BASE + '/:modulo/casos-codificacion', requireActor, veTotales((req) => {
  const vista = vistaGestiones(req.actor), b = req.body || {};
  if (!vista) throw new INA.StaError(403, SIN_GESTIONES);
  if (b.asesor && vista !== 'equipo') throw new INA.StaError(403, SIN_ASESOR);
  return INA.casosDeCodificacion(db, req.params.modulo, b, vista);
}));
// Los exámenes (en Ordenamiento 3P, las órdenes) de esa misma cifra: nombres y cantidades, como «Descripción CUPS» de la STA.
router.get(BASE + '/:modulo/examenes', requireActor, veTotales((req) => { deEquipo(req); return INA.examenesDeCodificacion(db, req.params.modulo, req.query); }));
// ?entidad=…&especialidad=…&desde=AAAA-MM-DD&hasta=AAAA-MM-DD (fechas de gestión)
router.get(BASE + '/:modulo', requireActor, veTotales((req) => {
  const { equipo } = deEquipo(req), mod = req.params.modulo, t = INA.totales(db, mod, req.query);
  return equipo ? Object.assign(t, { equipo: INA_EQUIPO.detalle(db, mod, req.query, t) }) : t;
}));

module.exports = router;
