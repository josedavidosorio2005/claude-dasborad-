// routes/trafico-whatsapp.js — Trafico de WhatsApp (Fase 50, plantilla real
// confirmada por Edwin). Mismo patron que routes/trafico.js (voz): el
// servidor NUNCA abre el Excel, solo recibe filas ya parseadas en el
// navegador (public/js/trafico-whatsapp-logic.js). A diferencia de voz, aqui
// SI se manda `campana` explicito (alcance actual: solo ORLANT, sin
// ambiguedad de a que campana pertenece cada cola -- no hace falta el
// mapeo cola->campana que voz necesita para sus varias campanas).
//
// Montado bajo el mismo prefijo '/calidad/trafico/whatsapp' para heredar el
// middleware de no-cache de '/calidad' (ver routes/trafico.js, nota de
// orden de montaje) -- se monta en server.js DESPUES de routes/calidad.
const path = require('path');
const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess, canLoadData, canLoadModule, campanaDeCarga } = require('../auth');
const { validate, schemas } = require('../validation');
const { cargarTraficoWhatsapp } = require('../trafico-whatsapp');
const { nombreDeColaWa } = require('../orlant-colas');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();

function toTraficoWppRow(row) {
  return {
    campana: row.campana,
    colaWhatsapp: row.colaWhatsapp,
    fechaInicio: row.fechaInicio,
    fechaFin: row.fechaFin,
    totalWhatsapp: row.totalWhatsapp,
    contestados: row.contestados,
    abandonados: row.abandonados,
    serviceLevel10secPct: row.serviceLevel10secPct,
    serviceLevel20secPct: row.serviceLevel20secPct,
    serviceLevel30secPct: row.serviceLevel30secPct,
    serviceLevel5minPct: row.serviceLevel5minPct,
    asaSegundos: row.asaSegundos,
    ataSegundos: row.ataSegundos,
    ahtSegundos: row.ahtSegundos,
  };
}

// Plantilla oficial de Trafico de WhatsApp (una sola, ORLANT por ahora).
// Sirve el ARCHIVO REAL guardado en server/plantillas/ tal cual, nunca lo
// regenera con codigo -- mismo criterio que PLANTILLA_TRAFICO_PATH en
// routes/trafico.js.
const PLANTILLA_TRAFICO_WPP_PATH = path.join(__dirname, '..', 'plantillas', 'PLANTILLA_TRAFICO_WHATSAPP_INCONEXION_VACIA.xlsx');
router.get(
  '/calidad/trafico/whatsapp/plantilla',
  requireActor,
  wrap((req, res) => {
    // Fase 299: la plantilla VACIA la baja tambien quien carga este modulo (supervisor, CALIDAD con su permiso).
    if (!canLoadModule(req.actor, 'flujo_whatsapp', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para descargar la plantilla' });
    }
    res.download(PLANTILLA_TRAFICO_WPP_PATH, 'PLANTILLA_TRAFICO_WHATSAPP_INCONEXION_VACIA.xlsx', (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'No se pudo leer la plantilla en el servidor' });
      }
    });
  })
);

// Filas crudas para el panel del dashboard (el agregado/resumen por periodo
// lo hace el navegador -- public/js/trafico-whatsapp-logic.js).
router.get(
  '/calidad/trafico/whatsapp',
  requireActor,
  wrap((req, res) => {
    const campana = req.query.campana;
    if (!campana) return res.status(400).json({ error: 'Indica una campana' });
    if (!campaignAccess(req.actor, campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    const rows = db
      .prepare('SELECT * FROM trafico_whatsapp WHERE campana = ? ORDER BY fechaInicio, colaWhatsapp')
      .all(campana);
    res.json(rows.map(toTraficoWppRow));
  })
);

router.post(
  '/calidad/trafico/whatsapp/carga',
  requireActor,
  validate(schemas.traficoWppCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'flujo_whatsapp', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para subir trafico de WhatsApp' });
    }
    const b = req.body;
    if (!campaignAccess(req.actor, b.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    const resultado = cargarTraficoWhatsapp(db, {
      campana: b.campana,
      archivoNombre: b.archivoNombre || '',
      cargadoPorNombre: req.actor.nombre || '-',
      filas: b.filas,
    });
    logEvent(
      'TRAFICO_WHATSAPP_CARGA',
      { nombre: `${resultado.insertadas} fila(s)`, user: '-', rol: b.campana },
      actorLabel(req.actor),
      `${resultado.colas.length} cola(s): ${resultado.colas.join(', ')}`
    );
    res.status(201).json(resultado);
  })
);

// Impacto de una carga ANTES de guardarla (no escribe nada): mismo patron
// que POST /calidad/trafico/carga/impacto (routes/trafico.js, voz), pero la
// clave de "ya existe" aqui es (colaWhatsapp, fechaInicio, fechaFin) -- cada
// fila YA es un periodo completo (ver trafico-whatsapp.js), no un dia
// dentro de un mes, asi que no hace falta agrupar por mes. Fase 75
// (hallazgo Fase 74, pendiente A1): antes, guardarTraficoWpp() sobrescribia
// un periodo ya cargado sin preguntar -- este endpoint es lo que le falta
// al frontend para replicar la misma confirmacion explicita que ya tiene
// Trafico de Llamadas (voz).
//
// Fase 115: tambien informa filasABorrar -- periodos existentes de una cola
// cuyo fechaInicio cae dentro de [primera..ultima fechaInicio] que trae el
// archivo para esa cola, pero que no calzan con ningun periodo exacto del
// archivo nuevo (se van a borrar al guardar, ver cargarTraficoWhatsapp).
router.post(
  '/calidad/trafico/whatsapp/carga/impacto',
  requireActor,
  validate(schemas.traficoWppCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'flujo_whatsapp', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para calcular el impacto de una carga' });
    }
    const b = req.body;
    if (!campaignAccess(req.actor, b.campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    b.filas.forEach((f) => { f.colaWhatsapp = nombreDeColaWa(b.campana, f.colaWhatsapp); }); // el nombre con el que se guarda (orlant-colas.js)
    const pares = new Map(); // "cola|inicio|fin" -> { colaWhatsapp, fechaInicio, fechaFin, filasNuevas }
    b.filas.forEach((f) => {
      const clave = f.colaWhatsapp + '|' + f.fechaInicio + '|' + f.fechaFin;
      if (!pares.has(clave)) {
        pares.set(clave, { colaWhatsapp: f.colaWhatsapp, fechaInicio: f.fechaInicio, fechaFin: f.fechaFin, filasNuevas: 0 });
      }
      pares.get(clave).filasNuevas++;
    });
    const stmt = db.prepare(
      'SELECT COUNT(*) AS n FROM trafico_whatsapp WHERE campana = ? AND colaWhatsapp = ? AND fechaInicio = ? AND fechaFin = ?'
    );

    // Fase 116: rango GLOBAL del archivo completo (nunca por cola) -- ver
    // el comentario en trafico-whatsapp.js (cargarTraficoWhatsapp) para el
    // hallazgo real que lo exige.
    const fechasPorCola = new Map(); // colaWhatsapp -> Set(fechaInicio) que trae el archivo
    const periodosPorCola = new Map(); // colaWhatsapp -> Set("inicio|fin")
    let minFechaInicioGlobal = null, maxFechaInicioGlobal = null;
    b.filas.forEach((f) => {
      if (!fechasPorCola.has(f.colaWhatsapp)) {
        fechasPorCola.set(f.colaWhatsapp, new Set());
        periodosPorCola.set(f.colaWhatsapp, new Set());
      }
      fechasPorCola.get(f.colaWhatsapp).add(f.fechaInicio);
      periodosPorCola.get(f.colaWhatsapp).add(f.fechaInicio + '|' + f.fechaFin);
      if (minFechaInicioGlobal === null || f.fechaInicio < minFechaInicioGlobal) minFechaInicioGlobal = f.fechaInicio;
      if (maxFechaInicioGlobal === null || f.fechaInicio > maxFechaInicioGlobal) maxFechaInicioGlobal = f.fechaInicio;
    });
    const stmtEnRango = db.prepare(
      'SELECT fechaInicio, fechaFin FROM trafico_whatsapp WHERE campana = ? AND colaWhatsapp = ? AND fechaInicio BETWEEN ? AND ?'
    );
    for (const [colaWhatsapp] of fechasPorCola) {
      const periodosNuevos = periodosPorCola.get(colaWhatsapp);
      stmtEnRango.all(b.campana, colaWhatsapp, minFechaInicioGlobal, maxFechaInicioGlobal).forEach((r) => {
        const claveExistente = r.fechaInicio + '|' + r.fechaFin;
        if (periodosNuevos.has(claveExistente)) return; // ese periodo exacto SI viene en el archivo -- se reemplaza, no se borra
        const clave = colaWhatsapp + '|' + r.fechaInicio + '|' + r.fechaFin;
        if (!pares.has(clave)) {
          pares.set(clave, { colaWhatsapp, fechaInicio: r.fechaInicio, fechaFin: r.fechaFin, filasNuevas: 0 });
        }
        pares.get(clave).filasABorrar = (pares.get(clave).filasABorrar || 0) + 1;
      });
    }

    const resultado = [...pares.values()].map((p) => ({
      ...p,
      // Solo cuenta como "existente a reemplazar" si el archivo realmente
      // trae una fila nueva para esa clave exacta -- una entrada que solo
      // esta aqui por filasABorrar (filasNuevas=0) no se "reemplaza", se
      // borra sin mas (nunca se cuenta el mismo periodo en los 2 campos).
      filasExistentes: p.filasNuevas > 0 ? stmt.get(b.campana, p.colaWhatsapp, p.fechaInicio, p.fechaFin).n : 0,
      filasABorrar: p.filasABorrar || 0,
    }));
    res.json(resultado);
  })
);

module.exports = router;
