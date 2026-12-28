// routes/trafico.js — Trafico de llamadas (export real de Volvox, hoja
// DATA). Extraido de server.js (Radiografia InConexion, #3): solo se movio
// el cableado HTTP, sin tocar ninguna regla de negocio.
//
// Nota de orden de montaje: en server.js este router se monta DESPUES del
// de calidad (routes/calidad.js), porque ese router tiene un middleware de
// no-cache con el prefijo '/calidad' que TAMBIEN debe aplicar a las rutas
// /calidad/trafico/* de aqui — igual que en el server.js monolitico
// original, donde ese middleware (definido antes, junto a Calidad) ya
// cubria estas rutas de Trafico definidas mas abajo en el mismo archivo.
//
// Nota de rutas de archivo: PLANTILLA_TRAFICO_PATH usaba `__dirname` desde
// server/ (server/plantillas/...). Movido a server/routes/, asi que ahora
// sube un nivel mas (`..`) para seguir apuntando al mismo archivo real.
const path = require('path');
const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess, canLoadData, canLoadModule, campanaDeCarga, isFullAdmin } = require('../auth');
const { validate, schemas } = require('../validation');
const traficoSkills = require('../trafico-skills');
const { wrap, logEvent, actorLabel } = require('./shared');
const { CAMPANA_ORLANT, skillFlujoOrlant } = require('../wolkvox-destinos'); // Fase E7

const router = express.Router();

// Fase 151: una carga/impacto/remapeo de Trafico solo toca campanas a las
// que el actor tiene acceso (campaignAccess), igual que el resto de cargas.
// Las skills sin asignar (nuevas o nunca mapeadas) no pertenecen a ninguna
// campana todavia: siguen entrando y quedan bajo SIN_ASIGNAR. Solo lectura
// (no crea filas de mapeo, a diferencia de resolverCampanasPorSkill).
// Fase 163: la skill es por cliente; sin cliente se resuelve como la carga
// de siempre (trafico-skills.js, mapeoDeSkill).
function campanaActualDeSkill(skillName) {
  const row = traficoSkills.mapeoDeSkill(db, skillName);
  return row && row.campana ? row.campana : null;
}
// Fase 163: carga desde el Centro de un cliente (body.campana). Debe ser un
// cliente real y con acceso; responde el error y devuelve true si no.
function rechazarCampanaDeCarga(actor, res, campana) {
  if (campana === traficoSkills.SIN_ASIGNAR || !db.prepare('SELECT 1 FROM clientes_registro WHERE nombre = ?').get(campana)) {
    res.status(400).json({ error: `No existe el cliente ${campana}` });
    return true;
  }
  if (!campaignAccess(actor, campana)) {
    rechazarSinAcceso(res, [campana]);
    return true;
  }
  return false;
}
function campanasSinAcceso(actor, skillNames) {
  const sinAcceso = new Set();
  for (const s of new Set(skillNames)) {
    const c = campanaActualDeSkill(s);
    if (c && !campaignAccess(actor, c)) sinAcceso.add(c);
  }
  return [...sinAcceso];
}
// Fase 153 (PR 5): quien carga solo por su permiso de modulo (CALIDAD con
// cargar_flujo_llamadas, sin cargarDatos) no puede dejar filas "(SIN
// ASIGNAR)": esas skills las asigna quien tiene Cargar Datos.
function rechazarSkillsSinAsignar(actor, res, skillNames) {
  if (canLoadData(actor)) return false;
  const sin = [...new Set(skillNames)].filter((s) => {
    const c = campanaActualDeSkill(s);
    return !c || c === traficoSkills.SIN_ASIGNAR;
  });
  if (!sin.length) return false;
  res.status(403).json({ error: `Hay skills sin asignar a un cliente (${sin.slice(0, 5).join(', ')}${sin.length > 5 ? '…' : ''}). Las asigna quien tiene el permiso Cargar Datos.` });
  return true;
}
function rechazarSinAcceso(res, campanas) {
  return res.status(403).json({ error: `Sin acceso a los datos de: ${campanas.join(', ')}` });
}
function campanaVisible(actor, campana) {
  return !campana || campana === traficoSkills.SIN_ASIGNAR || campaignAccess(actor, campana);
}

// Puntos 11/12 del pedido de Edwin: cargar/eliminar/actualizar bases (y
// ver el control de cargas de mas abajo) SOLO desde la seccion
// administrativa, nunca accesible a un usuario normal de dashboard.
// Decision explicita (auditoria 2026-09-15): se usa canLoadData(), el
// MISMO permiso "Cargar Datos" que ya gobierna el resto de esta seccion
// (dashboard_cargas, nivel de servicio manual) — no isFullAdmin() a
// secas, que hubiera excluido a un AUX_ADMIN con ese permiso otorgado
// explicitamente por un administrador (el escenario que Edwin describe:
// "Admin/AUX_ADMIN o el rol equivalente de supervisor"). Sigue siendo
// imposible para cualquier rol CLIENTES_DASH/CALIDAD/SUPERVISOR sin ese
// permiso otorgado a mano.
function toTraficoDiarioRow(row) {
  return {
    fecha: row.fecha,
    skillName: row.skillName,
    campana: row.campana,
    sede: row.sede,
    totalLlamadas: row.totalLlamadas,
    contestadas: row.contestadas,
    llamadasAbandonadas: row.llamadasAbandonadas,
    serviceLevel10secPct: row.serviceLevel10secPct,
    serviceLevel20secPct: row.serviceLevel20secPct,
    serviceLevel30secPct: row.serviceLevel30secPct,
    abandonPct: row.abandonPct,
    nivelAtencionPct: row.nivelAtencionPct,
    tasaAbandonoPct: row.tasaAbandonoPct,
    asaSegundos: row.asaSegundos,
    ataSegundos: row.ataSegundos,
    ahtSegundos: row.ahtSegundos,
    waitTimeSegundos: row.waitTimeSegundos,
  };
}

// Plantilla oficial de Tráfico (una sola, para todas las campañas — la
// campaña de cada fila la decide el mapeo de skill, no la plantilla).
// Sirve el ARCHIVO REAL guardado en server/plantillas/ tal cual, nunca lo
// regenera con código: así la copia publicada nunca se desvía de la que
// ya se le mandó al cliente para revisión. Vive FUERA de public/ (que se
// sirve estático sin autenticación) — este endpoint exige canLoadData,
// igual que cargar la base, para que no sea descargable por un usuario
// de solo visualización ni de forma anónima.
const PLANTILLA_TRAFICO_PATH = path.join(__dirname, '..', 'plantillas', 'PLANTILLA_TRAFICO_INCONEXION_VACIA.xlsx');
router.get(
  '/calidad/trafico/plantilla',
  requireActor,
  wrap((req, res) => {
    // Fase 299: la plantilla VACIA la baja tambien quien carga este modulo (supervisor, CALIDAD con su permiso).
    if (!canLoadModule(req.actor, 'flujo_llamadas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para descargar la plantilla' });
    }
    res.download(PLANTILLA_TRAFICO_PATH, 'PLANTILLA_TRAFICO_INCONEXION_VACIA.xlsx', (err) => {
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'No se pudo leer la plantilla en el servidor' });
      }
    });
  })
);

// Filas diarias crudas para la grafica de Trafico (el filtrado/agregado
// por skill, rango de fechas y granularidad lo hace el navegador —
// public/js/trafico-logic.js — asi que aqui se devuelve todo lo que haya
// para la campana, sin recortar).
// Fase OC1 (Edwin, 02/12/2026): ocupación de llamadas por asesor y día (agent_1 de Wolkvox). Quien ve la campaña;
// una cuenta de cliente con los asesores ocultos recibe «Asesor N» y sin id.
router.get(
  '/calidad/ocupacion',
  requireActor,
  wrap((req, res) => {
    const campana = req.query.campana;
    if (!campana || typeof campana !== 'string') return res.status(400).json({ error: 'Indica una campana' });
    if (!campaignAccess(req.actor, campana)) return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    const OC = require('../ocupacion');
    if (!OC.CAMPANAS.includes(campana)) return res.json([]);
    // Fase OC4 (Edwin, 02/12/2026): la línea de cada asesor sale de «Clasificación de asesores» (General / 3P).
    const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
    const lineas = new Map(db.prepare('SELECT agente, linea FROM asesor_clasificacion WHERE campana = ?').all(campana).map((r) => [norm(r.agente), r.linea]));
    let filas = OC.listar(db, campana).map((f) => Object.assign({}, f, { linea: lineas.get(norm(f.agente)) || null }));
    const priv = require('../privacidad-cliente');
    if (priv.ocultaAsesores(db, req.actor, campana)) { const s = priv.seudonimos(filas.map((f) => f.agente)); filas = filas.map((f) => ({ fecha: f.fecha, agenteId: '', agente: s(f.agente), linea: f.linea, ocupacion: f.ocupacion, loginSeg: f.loginSeg, ocupadoSeg: f.ocupadoSeg, baseSeg: f.baseSeg })); }
    res.set('Cache-Control', 'private, no-cache');
    res.json(filas);
  })
);

// Ocupación de WhatsApp (07/12/2026): tiempo con al menos un chat abierto y disponible, por asesor y día. Mismas
// reglas que la de llamadas; los «Asesor N» del cliente son los mismos en las dos.
router.get(
  '/calidad/ocupacion-whatsapp',
  requireActor,
  wrap((req, res) => {
    const campana = req.query.campana;
    if (!campana || typeof campana !== 'string') return res.status(400).json({ error: 'Indica una campana' });
    if (!campaignAccess(req.actor, campana)) return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    const OC = require('../ocupacion');
    if (!OC.CAMPANAS.includes(campana)) return res.json([]);
    let filas = OC.listarWhatsapp(db, campana);
    const priv = require('../privacidad-cliente');
    if (priv.ocultaAsesores(db, req.actor, campana)) { const s = priv.seudonimos(OC.listar(db, campana).map((f) => f.agente)); filas = filas.map((f) => Object.assign({}, f, { agente: s(f.agente) })); }
    res.set('Cache-Control', 'private, no-cache');
    res.json(filas);
  })
);

router.get(
  '/calidad/nivel-servicio/diario',
  requireActor,
  wrap((req, res) => {
    const campana = req.query.campana;
    if (!campana) return res.status(400).json({ error: 'Indica una campana' });
    if (!campaignAccess(req.actor, campana)) {
      return res.status(403).json({ error: 'Sin acceso a los datos de esta campana' });
    }
    let rows = db
      .prepare('SELECT * FROM calidad_nivel_servicio_diario WHERE campana = ? ORDER BY fecha, skillName')
      .all(campana);
    // Fase E7 (Edwin, 02/12/2026, OK del usuario): en ORLANT, Tráfico de llamadas cuenta SOLO CALL INBOUND ORLANT 3P,
    // CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES (la misma regla de la API), en todos los meses. Las filas de
    // otras skills de las bases manuales (CONFIRMACIONES, CANCELACIONES Y REPROGRAMACION, ATENCION TUTELAS) siguen
    // guardadas: solo no se muestran ni se suman aquí.
    if (campana === CAMPANA_ORLANT) rows = rows.filter((r) => skillFlujoOrlant(r.skillName));
    res.json(rows.map(toTraficoDiarioRow));
  })
);

// Sube el export de Volvox ya parseado en el navegador (mismo patron que
// /dashboard/cargas y la carga diaria de arriba: el servidor NUNCA abre el
// Excel). A diferencia de esa carga clasica, aqui NO se manda `campana`:
// un mismo archivo trae varias skills que pueden ser de campanas
// distintas, y cada una se resuelve por su mapeo (trafico-skills.js). Una
// skill nueva se guarda igual, bajo "(SIN ASIGNAR)", sin romper la carga.
router.post(
  '/calidad/trafico/carga',
  requireActor,
  validate(schemas.traficoCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'flujo_llamadas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para subir trafico de llamadas' });
    }
    const b = req.body;
    if (b.campana) {
      if (rechazarCampanaDeCarga(req.actor, res, b.campana)) return;
    } else {
      const sinAccesoCarga = campanasSinAcceso(req.actor, b.filas.map((f) => f.skillName));
      if (sinAccesoCarga.length) return rechazarSinAcceso(res, sinAccesoCarga);
      if (rechazarSkillsSinAsignar(req.actor, res, b.filas.map((f) => f.skillName))) return;
      // Fase 354: una skill de un cliente con sedes (Hospital La Maria) no entra por esta pantalla de
      // varios clientes: se sube desde Cargar Datos eligiendo la sede.
      const conSedes = [...new Set(b.filas.map((f) => campanaActualDeSkill(f.skillName)))].filter((c) => c && require('../clientes-registro').tieneSedes(db, c));
      if (conSedes.length) return res.status(400).json({ error: require('../auth').errorElegirSede(conSedes[0]).message });
    }
    const resultado = traficoSkills.cargarTrafico(db, {
      archivoNombre: b.archivoNombre || '',
      cargadoPorNombre: req.actor.nombre || '-',
      filas: b.filas,
      campana: b.campana,
    });
    const notas = [];
    if (resultado.skillsSinAsignar.length) notas.push(`${resultado.skillsSinAsignar.length} skill(s) sin asignar: ${resultado.skillsSinAsignar.join(', ')}`);
    if (resultado.skillsRegistradas.length) notas.push(`skill(s) nuevas registradas para ${b.campana}: ${resultado.skillsRegistradas.join(', ')}`);
    logEvent(
      'TRAFICO_CARGA',
      { nombre: `${resultado.insertadas} fila(s)`, user: '-', rol: resultado.campanas.join(', ') },
      actorLabel(req.actor),
      notas.join('; ')
    );
    res.status(201).json(resultado);
  })
);

// Mapeo SKILL_NAME -> campana/cliente, administrable desde el panel.
router.get(
  '/calidad/trafico/skills',
  requireActor,
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'flujo_llamadas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para ver el mapeo de skills' });
    }
    res.json(traficoSkills.listarSkills(db).filter((r) => campanaVisible(req.actor, r.campana)));
  })
);

router.put(
  '/calidad/trafico/skills/:skillName',
  requireActor,
  validate(schemas.traficoSkillMapeoBody),
  wrap((req, res) => {
    if (!canLoadData(req.actor)) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para editar el mapeo de skills' });
    }
    const skillName = req.params.skillName;
    const b = req.body;
    const actual = b.nuevo ? null : b.campanaActual !== undefined ? b.campanaActual : campanaActualDeSkill(skillName);
    // Una skill sin mapeo se asigna con todo su tráfico guardado: se pide acceso a cada campaña que lo tiene (28/12/2026).
    const sinMapeo = !b.nuevo && b.campanaActual === undefined && !traficoSkills.mapeoDeSkill(db, skillName);
    const origenes = sinMapeo && !isFullAdmin(req.actor) ? traficoSkills.campanasConTrafico(db, skillName) : [actual];
    const destinos = [...origenes, b.campana].filter((c) => !campanaVisible(req.actor, c));
    if (destinos.length) return rechazarSinAcceso(res, [...new Set(destinos)]);
    const resultado = traficoSkills.remapearSkill(db, {
      skillName,
      campana: b.campana,
      sede: b.sede || null,
      campanaActual: b.campanaActual,
      nuevo: b.nuevo === true,
    });
    if (resultado.error) return res.status(resultado.status).json({ error: resultado.error });
    logEvent(
      'TRAFICO_SKILL_MAPEO',
      { nombre: skillName, user: '-', rol: req.body.campana || '(sin asignar)' },
      actorLabel(req.actor),
      `${resultado.movidas} fila(s) reatribuidas, ${resultado.mesesRecalculados.length} mes(es) recalculado(s)`
    );
    res.json({ ok: true, ...resultado });
  })
);

// ── Control de cargas por periodo (punto 11/12 + seccion 3 del pedido de
// Edwin) — solo administrativo, nunca visible para un dashboard normal.
// Cobertura: reutiliza las fechas YA guardadas en calidad_nivel_servicio_diario
// (nunca una tabla de "estado" aparte que haya que mantener sincronizada a
// mano) para armar, por skill, que meses ya tienen base cargada.
router.get(
  '/calidad/trafico/cobertura',
  requireActor,
  wrap((req, res) => {
    if (!canLoadData(req.actor)) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para ver el control de cargas' });
    }
    const filas = db
      .prepare(
        `SELECT skillName, campana, sede, substr(fecha,1,7) AS mes, COUNT(*) AS filas,
                MAX(archivoNombre) AS archivoNombre, MAX(cargadoPorNombre) AS cargadoPorNombre
         FROM calidad_nivel_servicio_diario
         GROUP BY skillName, campana, sede, mes
         ORDER BY skillName, mes`
      )
      .all();
    const porSkill = new Map();
    // Fase 163: la misma skill en dos clientes son dos entradas.
    filas.filter((f) => campanaVisible(req.actor, f.campana)).forEach((f) => {
      const clave = f.skillName + '|' + f.campana;
      if (!porSkill.has(clave)) {
        porSkill.set(clave, { skillName: f.skillName, campana: f.campana, sede: f.sede, meses: [] });
      }
      porSkill.get(clave).meses.push({
        mes: f.mes,
        filas: f.filas,
        archivoNombre: f.archivoNombre,
        cargadoPorNombre: f.cargadoPorNombre,
      });
    });
    res.json([...porSkill.values()]);
  })
);

// Impacto de una carga ANTES de guardarla (no escribe nada): cuenta, por
// (skillName, mes) presentes en el archivo ya parseado en el navegador,
// cuantas filas YA EXISTEN hoy y se reemplazarian (filasExistentes) y
// cuantas filas existentes, dentro del rango [primera..ultima fecha] que
// trae el archivo PARA ESA skill, se van a BORRAR porque esa fecha dejo de
// venir (filasABorrar) — Fase 115, mismo rango que aplicara
// cargarNivelServicioDiario al guardar de verdad (nivel-servicio-diario.js).
// El frontend usa esto para pedir confirmacion explicita antes de
// sobrescribir/borrar ("esto va a reemplazar N y borrar M registros").
router.post(
  '/calidad/trafico/carga/impacto',
  requireActor,
  validate(schemas.traficoCargaBody),
  wrap((req, res) => {
    if (!canLoadModule(req.actor, 'flujo_llamadas', campanaDeCarga(req))) {
      return res.status(403).json({ error: 'Se requiere el permiso de Cargar Datos para calcular el impacto de una carga' });
    }
    const campanaCarga = req.body.campana;
    if (campanaCarga) {
      if (rechazarCampanaDeCarga(req.actor, res, campanaCarga)) return;
    } else {
      const sinAccesoImpacto = campanasSinAcceso(req.actor, req.body.filas.map((f) => f.skillName));
      if (sinAccesoImpacto.length) return rechazarSinAcceso(res, sinAccesoImpacto);
      if (rechazarSkillsSinAsignar(req.actor, res, req.body.filas.map((f) => f.skillName))) return;
    }
    const pares = new Map(); // "skill|mes" -> { skillName, mes, filasNuevas, filasABorrar }
    req.body.filas.forEach((f) => {
      const mes = f.fecha.slice(0, 7);
      const clave = f.skillName + '|' + mes;
      if (!pares.has(clave)) pares.set(clave, { skillName: f.skillName, mes, filasNuevas: 0 });
      pares.get(clave).filasNuevas++;
    });

    // Fase 116: rango GLOBAL del archivo completo (nunca por skill) -- ver
    // el comentario en nivel-servicio-diario.js (cargarNivelServicioDiario)
    // para el hallazgo real que lo exige: si la skill no tiene fila en los
    // primeros dias que el archivo SI cubre para otras skills, su propio
    // rango arrancaria mas tarde y dejaria un residuo viejo sin detectar.
    const fechasPorSkill = new Map(); // skillName -> Set(fechas) que trae el archivo
    let minFechaGlobal = null, maxFechaGlobal = null;
    req.body.filas.forEach((f) => {
      if (!fechasPorSkill.has(f.skillName)) fechasPorSkill.set(f.skillName, new Set());
      fechasPorSkill.get(f.skillName).add(f.fecha);
      if (minFechaGlobal === null || f.fecha < minFechaGlobal) minFechaGlobal = f.fecha;
      if (maxFechaGlobal === null || f.fecha > maxFechaGlobal) maxFechaGlobal = f.fecha;
    });
    // Fase 163: desde el Centro de un cliente solo cuentan las filas de ese
    // cliente (otra campana con una skill del mismo nombre no se toca).
    const stmtEnRango = campanaCarga
      ? db.prepare('SELECT fecha FROM calidad_nivel_servicio_diario WHERE skillName = ? AND fecha BETWEEN ? AND ? AND campana = ?')
      : db.prepare('SELECT fecha FROM calidad_nivel_servicio_diario WHERE skillName = ? AND fecha BETWEEN ? AND ?');
    const paramsCampana = campanaCarga ? [campanaCarga] : [];
    // Fase 156 (B1): filasExistentes cuenta solo las filas ya guardadas
    // cuya fecha VIENE en el archivo (las que de verdad se reemplazan), no
    // el mes entero de la skill: el resto del mes fuera del rango queda
    // igual al guardar, y las del rango que no vienen van a filasABorrar.
    for (const [skillName, fechas] of fechasPorSkill) {
      stmtEnRango.all(skillName, minFechaGlobal, maxFechaGlobal, ...paramsCampana).forEach((r) => {
        const mes = r.fecha.slice(0, 7);
        const clave = skillName + '|' + mes;
        if (!pares.has(clave)) pares.set(clave, { skillName, mes, filasNuevas: 0 });
        const p = pares.get(clave);
        if (fechas.has(r.fecha)) p.filasExistentes = (p.filasExistentes || 0) + 1; // se reemplaza, no se borra
        else p.filasABorrar = (p.filasABorrar || 0) + 1;
      });
    }

    const resultado = [...pares.values()].map((p) => ({
      ...p,
      filasExistentes: p.filasExistentes || 0,
      filasABorrar: p.filasABorrar || 0,
    }));
    res.json(resultado);
  })
);

module.exports = router;
