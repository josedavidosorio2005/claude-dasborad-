// routes/agendas.js — Agendas de ORLANT (Fase 78, pedido de Jairo/Edwin).
// Mismo patron que routes/trafico-whatsapp.js: el servidor NUNCA abre el
// Excel, solo recibe filas ya parseadas (y ya anonimizadas -- ver
// agendas-logic.js) desde el navegador. A diferencia de Trafico, aqui el
// dashboard NUNCA descarga filas crudas: todos los GET de lectura devuelven
// agregados ya calculados en SQL (agendas.js), nunca la tabla completa
// (~7.500 filas/mes).
//
// Montado bajo '/calidad/agendas' para heredar el middleware de no-cache de
// '/calidad' (mismo motivo que routes/trafico.js) -- se monta en server.js
// despues de routes/calidad.
const express = require('express');
const db = require('../db');
// Fase 158: cache de /opciones (ver cache-opciones.js).
const { opcionesConCache } = require('../cache-opciones');
const { requireActor, campaignAccess, canLoadModule, isFullAdmin, canLoadCampaign, campanaDeCarga } = require('../auth');
const { validate, schemas } = require('../validation');
const { impactoAgendas, cargarAgendas, agendasPorEspecialidad, agendasPorMes, agendasPorLinea, agendasRanking, agendasOpciones } = require('../agendas');
const { ocultaAsesores, seudonimos } = require('../privacidad-cliente'); // 28/12/2026
const { usaClasificacionAgendas, listarUsuarios, guardarUsuarios, listarCodigos, guardarCodigos } = require('../agendas-clasificacion');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();

// El cliente de una campaña que oculta los nombres de sus asesores (como en Tipificación y en Calidad): no recibe la lista ni
// puede filtrar por uno, y en el ranking salen «Asesor 1, 2…».
const oculta = (req) => ocultaAsesores(db, req.actor, req.query.campana);
const filtrosPara = (req) => (oculta(req) ? { ...req.query, asesor: undefined } : req.query);

// Valores distintos para cada filtro (Mes, Asesor, Sede, Especialidad,
// Examen, Profesional, Entidad) + si hay datos (meses.length) -- lo usa
// tambien el dashboard para decidir si la pestana "Agendamiento" se
// muestra (ver dashboard-generic.js, _gdBootstrap).
router.get(
  '/calidad/agendas/opciones',
  requireActor,
  wrap((req, res) => {
    const campana = req.query.campana;
    if (!campana) return res.status(400).json({ error: 'Indica una campana' });
    if (!campaignAccess(req.actor, campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    const op = opcionesConCache(db, JSON.stringify(['agendas', campana]), () => agendasOpciones(db, campana));
    res.json(oculta(req) ? { ...op, asesores: [] } : op);
  })
);

// Grafica principal: agendas por especialidad (respeta TODOS los filtros).
router.get(
  '/calidad/agendas/especialidad',
  requireActor,
  validate(schemas.agendasFiltrosQuery, 'query'),
  wrap((req, res) => {
    if (!campaignAccess(req.actor, req.query.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    res.json(agendasPorEspecialidad(db, filtrosPara(req)));
  })
);

// Total de agendas por mes (respeta los demas filtros, ignora el de mes --
// pedido explicito de Edwin: esta grafica siempre muestra todos los meses).
router.get(
  '/calidad/agendas/mensual',
  requireActor,
  validate(schemas.agendasFiltrosQuery, 'query'),
  wrap((req, res) => {
    if (!campaignAccess(req.actor, req.query.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    res.json(agendasPorMes(db, filtrosPara(req)));
  })
);

// Fase 94 (tema B, pedido de Edwin): "Agendas por línea" -- por mes,
// Línea General vs 3P, desde `tipoLinea` de la tabla agendas (ya no de la
// hoja "resumen").
router.get(
  '/calidad/agendas/linea',
  requireActor,
  validate(schemas.agendasFiltrosQuery, 'query'),
  wrap((req, res) => {
    if (!campaignAccess(req.actor, req.query.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    res.json(agendasPorLinea(db, filtrosPara(req)));
  })
);

// Fase 104 (pedido de InCo): ranking COMPLETO de asesores -- reemplaza a
// "Agendas por agente" (Fase 94, top 12 + "Otros", sin posicion ni
// desglose). Mismos filtros/control de acceso que el resto de Agendas; el
// servidor ya devuelve todo calculado (puesto, %, 3P/General, promedio por
// dia, variacion vs. mes anterior) -- el navegador nunca agrega el
// resultado el mismo, solo lo ordena/filtra por nombre en pantalla.
router.get(
  '/calidad/agendas/ranking',
  requireActor,
  validate(schemas.agendasFiltrosQuery, 'query'),
  wrap((req, res) => {
    if (!campaignAccess(req.actor, req.query.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    const r = agendasRanking(db, filtrosPara(req));
    if (oculta(req)) {
      const alias = seudonimos(r.filas.filter((f) => !f.sinAsesor).map((f) => f.asesor));
      r.filas = r.filas.map((f) => (f.sinAsesor ? f : { ...f, asesor: alias(f.asesor) }));
    }
    res.json(r);
  })
);

// Impacto de una carga ANTES de guardarla (no escribe nada): cuenta cuantas
// filas ya existen en el rango [primera..ultima fechaSolicitud] del
// archivo que se esta por subir. El frontend lo usa para pedir
// confirmacion explicita ("se reemplazaran N registros del dd/mm al
// dd/mm") antes de sobrescribir un periodo ya cargado.
router.post(
  '/calidad/agendas/carga/impacto',
  requireActor,
  validate(schemas.agendasCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'agendas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para calcular el impacto de una carga' });
    }
    const b = req.body;
    if (!campaignAccess(req.actor, b.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    res.json(impactoAgendas(db, { campana: b.campana, filas: b.filas, formato: b.formato }));
  })
);

router.post(
  '/calidad/agendas/carga',
  requireActor,
  validate(schemas.agendasCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'agendas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para subir agendas' });
    }
    const b = req.body;
    if (!campaignAccess(req.actor, b.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    const resultado = cargarAgendas(db, {
      campana: b.campana,
      archivoNombre: b.archivoNombre || '',
      cargadoPorNombre: req.actor.nombre || '-',
      filas: b.filas,
      formato: b.formato,
    });
    logEvent(
      'AGENDAS_CARGA',
      { nombre: `${resultado.insertadas} fila(s)`, user: '-', rol: b.campana },
      actorLabel(req.actor),
      `${resultado.desde} a ${resultado.hasta} (${resultado.borradas} reemplazada(s))`
    );
    res.status(201).json(resultado);
  })
);

// ── Fase 210 (pedido de Edwin, 28/10, solo ORLANT): las 2 listas de la base
// cruda. La de usuarios (nombres de asesor) solo la ve y la cambia un
// administrador. La de codigos de entidad tambien la LEE quien puede cargar
// agendas: el navegador la necesita para no mandar al servidor un codigo
// fuera de la lista (puede ser una cedula).
function _rechazoClasificacion(req, res, campana, { soloAdmin }) {
  // Fase 299: "soloAdmin" = el administrador o el SUPERVISOR de esa campana.
  const puede = canLoadCampaign(req.actor, campana) || (!soloAdmin && canLoadModule(req.actor, 'agendas', campanaDeCarga(req)) && campaignAccess(req.actor, campana));
  if (!puede) {
    res.status(403).json({ error: 'Solo un administrador o un supervisor de esta campaña puede ver o cambiar esta clasificación' });
    return true;
  }
  if (!usaClasificacionAgendas(campana)) {
    res.status(404).json({ error: 'Este cliente no usa la clasificación de Agendamiento' });
    return true;
  }
  return false;
}

router.get(
  '/calidad/agendas/usuarios',
  requireActor,
  validate(schemas.agendasClasificacionQuery, 'query'),
  wrap((req, res) => {
    if (_rechazoClasificacion(req, res, req.query.campana, { soloAdmin: true })) return;
    res.json({ campana: req.query.campana, ...listarUsuarios(db, req.query.campana) });
  })
);

router.put(
  '/calidad/agendas/usuarios',
  requireActor,
  validate(schemas.agendasUsuariosBody),
  wrap((req, res) => {
    const b = req.body;
    if (_rechazoClasificacion(req, res, b.campana, { soloAdmin: true })) return;
    const r = guardarUsuarios(db, { campana: b.campana, usuarios: b.usuarios, guardadoPorNombre: actorLabel(req.actor) });
    if (r.errores) return res.status(400).json({ error: r.errores[0], detalles: r.errores.map((m) => ({ campo: 'usuarios', mensaje: m })) });
    logEvent('AGENDAS_USUARIOS', { nombre: b.campana, user: '-', rol: 'agendas' }, actorLabel(req.actor),
      r.usuariosDistintos + ' usuario(s), ' + r.conCambio + ' con fecha de cambio');
    res.json({ ...r, ...listarUsuarios(db, b.campana) });
  })
);

router.get(
  '/calidad/agendas/codigos-entidad',
  requireActor,
  validate(schemas.agendasClasificacionQuery, 'query'),
  wrap((req, res) => {
    if (_rechazoClasificacion(req, res, req.query.campana, { soloAdmin: false })) return;
    res.json({ campana: req.query.campana, ...listarCodigos(db, req.query.campana) });
  })
);

router.put(
  '/calidad/agendas/codigos-entidad',
  requireActor,
  validate(schemas.agendasCodigosBody),
  wrap((req, res) => {
    const b = req.body;
    if (_rechazoClasificacion(req, res, b.campana, { soloAdmin: true })) return;
    const r = guardarCodigos(db, { campana: b.campana, codigos: b.codigos, guardadoPorNombre: actorLabel(req.actor) });
    if (r.errores) return res.status(400).json({ error: r.errores[0], detalles: r.errores.map((m) => ({ campo: 'codigos', mensaje: m })) });
    logEvent('AGENDAS_CODIGOS_ENTIDAD', { nombre: b.campana, user: '-', rol: 'agendas' }, actorLabel(req.actor),
      r.general + ' código(s) en Línea General, ' + r.p3 + ' en Línea 3P');
    res.json({ ...r, ...listarCodigos(db, b.campana) });
  })
);

module.exports = router;
