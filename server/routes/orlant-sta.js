// routes/orlant-sta.js — Fase STA (20/11/2026): «Gestión STA» de ORLANT (ver orlant-sta.js).
// Quién puede qué (pedido del usuario):
//  - GESTOR (supervisor de ORLANT y ADMIN; desde el 25/11/2026 ya no GERENCIA): todo — base, histórico de cargas (descargar y
//    eliminar), asignar / devolver / pasar, gráficas, gestiones y tipificaciones.
//  - ASESOR de ORLANT: SOLO sus casos (bandeja, codificar, volver a llamar, histórico, indicadores).
//  - CLIENTE de ORLANT (CLIENTES_DASH): /resumen (agregados) y /estado?vista=cliente (la visual de
//    «Gráficas» de Edwin, solo lectura, con los casos recortados: ver estadoCliente). Desde el 23/12/2026, también «Ver gestiones»
//    (vistaGestiones): solo lee, con los cinco datos aprobados, y hay un interruptor para apagarlo.
//  - Nadie más (403).
'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../db');
const { requireActor, campaignAccess, isFullAdmin } = require('../auth');
const STA = require('../orlant-sta');
const CORREGIR = require('../orlant-sta-corregir');
const UNIR = require('../orlant-sta-unir');
const VER_GESTIONES = require('../orlant-ver-gestiones');
const { wrap, logEvent, actorLabel } = require('./shared');

const router = express.Router();
const BASE = '/orlant/sta';

function esGestor(actor) {
  if (!actor) return false;
  if (isFullAdmin(actor)) return true; // 25/11 (pedido de Edwin): GERENCIA ya no gestiona el STA
  return actor.rol === 'SUPERVISOR' && campaignAccess(actor, STA.CAMPANA);
}
function esAsesorSta(actor) {
  return !!actor && actor.rol === 'ASESOR' && actor.asesorCampana === STA.CAMPANA && Number.isInteger(Number(actor.id));
}
function esClienteSta(actor) {
  // 25/11: GERENCIA con ORLANT ve el STA como el cliente (pestaña del Dashboard, solo lectura).
  return !!actor && (actor.rol === 'CLIENTES_DASH' || actor.rol === 'GERENCIA') && campaignAccess(actor, STA.CAMPANA);
}
// «Ver gestiones» del ORLANT nuevo (STA, Inasistencia y Ordenamiento 3P): qué recibe quien pregunta (orlant-ver-gestiones.js), o null si no
// las ve. Pedido de Edwin y Jairo (22/12/2026); el cliente, desde el 23/12/2026 (aprobado por escrito), mientras el interruptor siga encendido.
function vistaGestiones(actor) {
  if (esGestor(actor)) return 'equipo';
  if (!esClienteSta(actor)) return null;
  return actor.rol === 'GERENCIA' ? 'gerencia' : VER_GESTIONES.clienteAbierto(db) ? 'cliente' : null;
}
const SIN_GESTIONES = 'No tienes permiso para ver las gestiones de cada caso';
const soloGestor = (req, res, next) => (esGestor(req.actor) ? next() : res.status(403).json({ error: 'Solo el supervisor de ORLANT o un administrativo' }));
const soloAsesor = (req, res, next) => (esAsesorSta(req.actor) ? next() : res.status(403).json({ error: 'Solo los asesores de ORLANT' }));

// Errores de negocio (StaError) con su código; el resto sigue a wrap (500).
function h(fn) {
  return wrap(async (req, res) => {
    try { await fn(req, res); } catch (e) {
      if (e instanceof STA.StaError) return res.status(e.status).json({ error: e.message });
      throw e;
    }
  });
}
const log = (req, accion, detalle) => logEvent(accion, null, actorLabel(req.actor), detalle);

router.use(BASE, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Qué ve quien pregunta: el navegador decide la vista con «vista».
router.get(BASE + '/estado', requireActor, h((req, res) => {
  // Pedido de Edwin (23/11/2026): la pestaña STA del Dashboard pide «vista=cliente» (solo «Gráficas»,
  // casos recortados). La ven el cliente de ORLANT y quienes gestionan el STA (mismo Dashboard).
  if (req.query.vista === 'cliente') {
    if (!esGestor(req.actor) && !esClienteSta(req.actor)) return res.status(403).json({ error: 'Sin acceso a las gráficas STA' });
    return res.json(Object.assign({ vista: 'cliente', verGestiones: vistaGestiones(req.actor) !== null }, STA.estadoCliente(db)));
  }
  // 09/12/2026 (lentitud): con «desde» y «epoca» (los de su última lectura) el supervisor recibe solo lo que cambió;
  // si no se puede (rev viejo, de otro arranque o demasiados cambios), el estado completo, como siempre.
  if (esGestor(req.actor)) {
    const parcial = req.query.desde !== undefined ? STA.estadoSupervisorDesde(db, req.query.desde, req.query.epoca) : null;
    // 16/12/2026: «Retirar autorizaciones» solo lo ve y lo usa el administrador completo.
    return res.json(Object.assign({ vista: 'supervisor', puedeRetirar: isFullAdmin(req.actor) }, parcial || STA.estadoSupervisor(db)));
  }
  if (esAsesorSta(req.actor)) return res.json(Object.assign({ vista: 'asesor', yo: { id: Number(req.actor.id), nombre: req.actor.nombre || '' } }, STA.estadoAsesor(db, req.actor.id)));
  return res.status(403).json({ error: 'Sin acceso a Gestión STA' });
}));

// Lentitud 04/12 (parte 2): ¿se muestra la pestaña del tablero? Solo sí o no (mismo permiso que /resumen).
router.get(BASE + '/hay', requireActor, h((req, res) => {
  if (!esGestor(req.actor) && !esClienteSta(req.actor)) return res.status(403).json({ error: 'Sin acceso al resumen STA' });
  res.json({ hay: STA.hayCasos(db) });
}));

router.get(BASE + '/resumen', requireActor, h((req, res) => {
  if (!esGestor(req.actor) && !esClienteSta(req.actor)) return res.status(403).json({ error: 'Sin acceso al resumen STA' });
  res.json(STA.resumen(db));
}));

// Solo lee. Va por POST para que el texto que se busca no quede en la dirección ni en los registros del servidor.
router.post(BASE + '/casos-codificacion', requireActor, h((req, res) => {
  const vista = vistaGestiones(req.actor);
  if (!vista) return res.status(403).json({ error: SIN_GESTIONES });
  res.json(STA.casosDeCodificacion(db, req.body || {}, vista));
}));
// El interruptor del cliente: lo cambia solo el administrador completo, rige desde la siguiente consulta y queda en el Historial.
router.put(BASE + '/ver-gestiones-cliente', requireActor, h((req, res) => {
  if (!isFullAdmin(req.actor)) return res.status(403).json({ error: 'Solo el administrador puede cambiarlo' });
  const abierto = (req.body || {}).abierto;
  if (typeof abierto !== 'boolean') return res.status(400).json({ error: 'Indica si el cliente puede abrir «Ver gestiones»' });
  if (abierto !== VER_GESTIONES.clienteAbierto(db)) {
    VER_GESTIONES.abrirAlCliente(db, abierto);
    log(req, 'STA_VER_GESTIONES_CLIENTE', abierto ? 'Encendido: el cliente puede abrir «Ver gestiones»' : 'Apagado: el cliente ya no puede abrir «Ver gestiones»');
  }
  res.json({ abierto });
}));

// Ceros de adelante y números que Excel redondeó (24/12/2026): igual en las cuatro lecturas de un archivo.
const numerosDe = (r) => `${r.sinCeros ? `, ${r.sinCeros} sin los ceros de adelante` : ''}${r.redondeados ? `, ${r.redondeados} rechazadas (número redondeado por Excel)` : ''}${r.aparte ? `, ${r.aparte} aparte (el número es el de más de un caso)` : ''}`;
// 28/12/2026 (pedido del usuario): una carga se guarda solo con la firma de su revisión. Una página abierta con la versión anterior no la manda.
const SIN_REVISAR = 'Ahora cada carga se revisa antes de guardarla: recarga la página (F5) y vuelve a subir el archivo. No se guardó nada.';

// ── Supervisor ──
router.post(BASE + '/cargas', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  // 28/12/2026: qué se elige en la revisión. Sin decir nada (true o ausente), lo de siempre: los retirados vuelven y los que no se gestionan salen.
  const datos = { archivo: b.archivo, filas: b.filas, columnas: b.columnas, por: actorLabel(req.actor), reactivar: b.reactivar !== false, sacar: b.sacar !== false };
  if (b.dryRun === true) return res.json(STA.cargar(db, Object.assign({ dryRun: true }, datos)));
  if (typeof b.firma !== 'string') return res.status(409).json({ error: SIN_REVISAR });
  const r = STA.cargar(db, Object.assign({ archivoB64: b.archivoB64, firma: b.firma }, datos));
  log(req, 'STA_CARGA', `${STA.CAMPANA} · ${r.leidas} filas: ${r.nuevos} nuevos, ${r.dup} ya existían, ${r.actEst} actualizados, ${r.sinNum} sin número` + (r.reactivados ? `, ${r.reactivados} reactivados (retirados ${r.retiradosEl})` : '')
    + (!r.retirados.reactiva && r.retirados.vienen ? `, ${r.retirados.vienen} siguen retirados (se eligió no reactivar)` : '') + (!r.bandejas.saca && r.bandejas.salen ? `, ${r.bandejas.salen} se quedaron en su bandeja (se eligió no sacarlos)` : '')
    + numerosDe(r) + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
// Pedido de Edwin (25/11/2026): «Actualizar estado» (Numero Autorizacion + Estado), solo casos existentes.
router.post(BASE + '/estados', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  const r = STA.actualizarEstados(db, { archivo: b.archivo, filas: b.filas, por: actorLabel(req.actor) });
  log(req, 'STA_ESTADOS', `${STA.CAMPANA} · ${r.leidas} filas: ${r.actualizados} actualizados, ${r.sinCambio} sin cambio, ${r.salieron} salieron de la gestión, ${r.volvieron} volvieron, ${r.noExisten} no existen` + (r.retirados ? `, ${r.retirados} retirados (sin cambio)` : '') + numerosDe(r) + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
// Pedido de Edwin (25/11/2026, 2:45 p. m.): histórico con gestión. dryRun = revisar sin escribir.
router.post(BASE + '/historico', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  const r = STA.cargarHistorico(db, { archivo: b.archivo, filas: b.filas, por: actorLabel(req.actor), dryRun: b.dryRun === true });
  if (!r.dryRun) log(req, 'STA_HISTORICO', `${STA.CAMPANA} · ${r.leidas} filas: ${r.nuevos} nuevos (${r.gestionados} gestionados, ${r.disponibles} disponibles), ${r.existen} ya existían, ${r.sinAsesor} sin asesora${numerosDe(r)}`);
  res.json(r);
}));
router.get(BASE + '/cargas', requireActor, soloGestor, h((req, res) => res.json({ cargas: STA.cargas(db) })));
router.get(BASE + '/cargas/:id/archivo', requireActor, soloGestor, h((req, res) => {
  const a = STA.archivoDeCarga(db, req.params.id);
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', 'attachment; filename*=UTF-8\'\'' + encodeURIComponent(a.nombre));
  res.send(a.contenido);
}));
// 28/12/2026 (pedido del usuario): eliminar se revisa antes. Dice, sin eliminar nada, cuántos casos salen y de la bandeja de quién.
router.post(BASE + '/cargas/:id/revisar-eliminar', requireActor, soloGestor, h((req, res) => {
  res.json(STA.borrarCarga(db, req.params.id, (req.body || {}).conservar === true, actorLabel(req.actor), { dryRun: true }));
}));
router.delete(BASE + '/cargas/:id', requireActor, soloGestor, h((req, res) => {
  const r = STA.borrarCarga(db, req.params.id, req.query.conservar === '1', actorLabel(req.actor), { firma: typeof req.query.firma === 'string' ? req.query.firma : null });
  log(req, 'STA_CARGA_ELIMINAR', `${STA.CAMPANA} · carga ${Number(req.params.id)}: ${r.eliminados} casos eliminados, ${r.conservados} gestionados conservados`
    + (r.vuelvenARetirados ? `, ${r.vuelvenARetirados} reactivados volvieron a quedar retirados` : '') + (r.seQuedan ? `, ${r.seQuedan} reactivados se quedaron` : '') + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
// Pedido de Edwin (22/12/2026): «Revertir» los casos retirados que una carga reactivó. Lo hace quien puede cargar y eliminar
// cargas; solo vuelve a retirar lo que esa carga trajo de vuelta. dryRun = revisar sin escribir.
router.post(BASE + '/cargas/:id/revertir-reactivados', requireActor, soloGestor, h((req, res) => {
  const r = STA.revertirReactivados(db, { cargaId: req.params.id, por: actorLabel(req.actor), dryRun: (req.body || {}).dryRun === true });
  if (!r.dryRun && r.aRevertir) {
    log(req, 'STA_REACTIVADOS_REVERTIR', `${STA.CAMPANA} · carga ${r.cargaId}: ${r.aRevertir} reactivados volvieron a quedar retirados`
      + (r.conGestionNueva ? `, ${r.conGestionNueva} se quedaron (gestión nueva)` : '') + (r.retiroDevuelto ? `, ${r.retiroDevuelto} se quedaron (retiro devuelto)` : '')
      + ` · STA ${r.totalAntes} → ${r.totalDespues}` + STA.textoMovimientos(r.movimientos));
  }
  res.json(r);
}));
router.post(BASE + '/asignar', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  const r = STA.asignar(db, { agenteId: b.agenteId, cantidad: b.cantidad, filtros: b.filtros, por: actorLabel(req.actor) });
  log(req, 'STA_ASIGNAR', `${STA.CAMPANA} · ${r.asignados} de ${r.pedidos} pedidos (${r.disponibles} disponibles) al asesor ${Number(b.agenteId)}` + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
router.post(BASE + '/devolver', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  const r = STA.devolver(db, { agenteId: b.agenteId, cantidad: b.cantidad, numeros: b.numeros, por: actorLabel(req.actor) });
  log(req, 'STA_DEVOLVER', `${STA.CAMPANA} · ${r.devueltos} casos del asesor ${Number(b.agenteId)} a libres` + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
// Pedido de Edwin (23/11/2026): regresar gestionados a disponibles (por codificación o marcados).
router.post(BASE + '/gestionados/regresar', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  // Fase E5: + servicio; Fase E12: + rango de fecha de gestión (desde/hasta)
  // Fase E13: + Descripción CUPS (lista) y asesor opcional (se asignan de una vez a ese asesor)
  const r = STA.regresarGestionados(db, { tipi: b.tipi, numeros: b.numeros, servicio: b.servicio, cups: b.cups, desde: b.desde, hasta: b.hasta, agenteId: b.agenteId, por: actorLabel(req.actor) });
  const que = r.agente !== undefined
    ? `${r.asignados} gestionados asignados a «${String(r.agente).slice(0, 80)}»` + (r.regresados > r.asignados ? ` (${r.regresados - r.asignados} fuera de gestión)` : '')
    : `${r.regresados} gestionados regresados a disponibles`;
  log(req, 'STA_REGRESAR', `${STA.CAMPANA} · ${que} · ` + (Array.isArray(b.numeros) ? 'marcados uno a uno' : 'codificación «' + String(b.tipi).slice(0, 80) + '»' + (b.servicio ? ' del servicio «' + String(b.servicio).slice(0, 80) + '»' : '') +
    (b.desde || b.hasta ? ' gestionados ' + (b.desde ? 'desde ' + String(b.desde).slice(0, 10) : '') + (b.desde && b.hasta ? ' ' : '') + (b.hasta ? 'hasta ' + String(b.hasta).slice(0, 10) : '') : '') +
    (Array.isArray(b.cups) ? ` · ${b.cups.length} descripción(es) CUPS` : '')) + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
router.post(BASE + '/pasar', requireActor, soloGestor, h((req, res) => {
  const b = req.body || {};
  const r = STA.pasar(db, { agenteId: b.agenteId, destinoId: b.destinoId, cantidad: b.cantidad, numeros: b.numeros, por: actorLabel(req.actor) });
  log(req, 'STA_PASAR', `${STA.CAMPANA} · ${r.pasados} casos del asesor ${Number(b.agenteId)} al ${Number(b.destinoId)}` + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));
// 28/12/2026 (pedido del usuario): de qué asesora salió cada caso, a cuál llegó, quién lo hizo y cuándo. Solo lee; va por POST para que el
// número que se busca no quede en la dirección ni en los registros del servidor.
router.post(BASE + '/movimientos', requireActor, soloGestor, h((req, res) => res.json(STA.movimientos(db, req.body))));
router.put(BASE + '/config/tipis', requireActor, soloGestor, h((req, res) => {
  const c = STA.cambiarTipis(db, req.body);
  log(req, 'STA_TIPIS', `${STA.CAMPANA} · ${c.tipis.length} tipificaciones, ${c.efectivas.length} efectivas`);
  res.json(c);
}));

// ── Asesor ──
router.post(BASE + '/casos/:numero/codificar', requireActor, soloAsesor, h((req, res) => {
  res.json({ caso: STA.codificar(db, req.actor.id, req.params.numero, req.body) });
}));
// Fase STA17 (pedido de Edwin, 30/11/2026): historial de gestiones de un caso (solo lectura). El gestor ve cualquiera;
// la asesora, solo los casos de su bandeja.
router.get(BASE + '/casos/:numero/gestiones', requireActor, h((req, res) => {
  const numero = STA.numeroVigente(db, req.params.numero);
  if (!numero || numero.length > 80) return res.status(400).json({ error: 'Número de autorización inválido' });
  if (!esGestor(req.actor)) {
    if (!esAsesorSta(req.actor)) return res.status(403).json({ error: 'Sin acceso a Gestión STA' });
    const r = db.prepare('SELECT agenteId FROM sta_casos WHERE campana = ? AND numero = ? AND retiroId IS NULL').get(STA.CAMPANA, numero);
    if (!r || Number(r.agenteId) !== Number(req.actor.id)) return res.status(403).json({ error: 'Este caso no está en tu bandeja' });
  }
  if (STA.estaRetirado(db, numero)) return res.status(404).json({ error: 'Ese caso fue retirado de la STA' }); // 16/12/2026
  res.json({ numero, gestiones: STA.gestionesDe(db, numero) });
}));
// Fase STA19 (pedido de Edwin, 30/11/2026): todas las gestiones (fecha y hora, codificación, asesora) para el
// historial al final de cada fila en el Excel de Gestionados y en el de «Descargar». Solo el gestor.
router.get(BASE + '/gestiones', requireActor, soloGestor, h((req, res) => {
  // corregidos (24/12/2026): [número que tenía, número real]; el Excel original de una carga trae el viejo.
  res.json({ gestiones: STA.todasLasGestiones(db), corregidos: STA.numerosCorregidos(db) });
}));
router.post(BASE + '/casos/:numero/rellamada', requireActor, soloAsesor, h((req, res) => {
  res.json(STA.avisoRellamada(db, req.actor.id, req.params.numero, (req.body || {}).accion));
}));

// ── Retirar autorizaciones (pedido de Edwin, 16/12/2026) ── ver STA.retirar.
// Retirar y devolver: solo el administrador completo. La lista la lee también el supervisor: la app la usa para quitar
// los números retirados del Excel original de una carga antes de descargarlo.
const soloAdmin = (req, res, next) => (isFullAdmin(req.actor) ? next() : res.status(403).json({ error: 'Solo el administrador puede retirar autorizaciones, corregirlas o unirlas' }));
// Respaldo completo de la base justo antes de retirar (como data/antes-de-borrar/ de la Fase W10), con la copia en línea
// de SQLite (no detiene el servidor). Si falla, no se retira nada. Las pruebas lo cambian por uno de mentira.
router.respaldar = async function respaldar(carpeta = 'antes-de-retirar-sta') {
  const dir = path.join(path.dirname(db.DB_PATH), carpeta);
  fs.mkdirSync(dir, { recursive: true });
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const nombre = `inconexion-${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z.db`;
  await db.backup(path.join(dir, nombre));
  return nombre;
};
const resumenRetiro = (r) => `${r.aRetirar} casos (${r.porParte.sinAsignar} sin asignar, ${r.porParte.asignadoPendiente} asignados pendientes, ${r.porParte.gestionado} gestionados, ${r.porParte.fuera} fuera de gestión)`
  + `${r.conservados ? `, ${r.conservados} gestionados conservados` : ''}${r.yaRetirados ? `, ${r.yaRetirados} ya retirados` : ''}${r.noExisten ? `, ${r.noExisten} no existen` : ''}${numerosDe(r)} · STA ${r.totalAntes} → ${r.totalDespues}`;
router.get(BASE + '/retiros', requireActor, soloGestor, h((req, res) => {
  res.json({ retiros: STA.retiros(db), numeros: STA.numerosRetirados(db), puedeRetirar: isFullAdmin(req.actor) });
}));
router.post(BASE + '/retiros', requireActor, soloAdmin, h(async (req, res) => {
  const b = req.body || {};
  const datos = { archivo: b.archivo, numeros: b.numeros, motivo: b.motivo, conservarGestionados: b.conservarGestionados === true, por: actorLabel(req.actor) };
  const revision = STA.retirar(db, Object.assign({ dryRun: true }, datos));
  if (b.dryRun === true || !revision.aRetirar) return res.json(revision);
  if (typeof b.motivo !== 'string' || !b.motivo.trim()) return res.status(400).json({ error: 'Escribe el motivo del retiro' });
  let respaldo;
  try { respaldo = await router.respaldar(); } catch (e) {
    console.error('[sta] respaldo antes de retirar falló:', e && e.message);
    return res.status(500).json({ error: 'No se pudo hacer el respaldo de la base: no se retiró nada' });
  }
  const r = STA.retirar(db, Object.assign({ dryRun: false, respaldo }, datos));
  if (r.retiroId) log(req, 'STA_RETIRAR', `${STA.CAMPANA} · retiro ${r.retiroId}: ${resumenRetiro(r)} · respaldo ${respaldo}` + STA.textoMovimientos(r.movimientos));
  res.json(Object.assign({ respaldo }, r));
}));
router.post(BASE + '/retiros/:id/devolver', requireActor, soloAdmin, h((req, res) => {
  const r = STA.devolverRetiro(db, { retiroId: req.params.id, por: actorLabel(req.actor), dryRun: (req.body || {}).dryRun === true });
  if (!r.dryRun) log(req, 'STA_RETIRO_DEVOLVER', `${STA.CAMPANA} · retiro ${r.retiroId}: ${r.aDevolver} casos volvieron · STA ${r.totalAntes} → ${r.totalDespues}` + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));

// ── Corregir números de autorización (pedido de Edwin, 24/12/2026) ── ver orlant-sta-corregir.js. Solo el administrador completo: el
// archivo se revisa (dryRun) y, con el OK, se corrige lo mismo que se revisó, después de un respaldo completo de la base.
const resumenCorreccion = (r) => `${r.aCorregir} números (${r.activos} casos activos y ${r.retirados} retirados), ${r.gestiones} gestiones conservadas`
  + `${r.chocan ? `, ${r.chocan} aparte porque el número real ya existe` : ''}${r.yaReales ? `, ${r.yaReales} ya lo tenían` : ''}${r.noAparecen ? `, ${r.noAparecen} no aparecen` : ''}`;
router.get(BASE + '/correcciones', requireActor, soloAdmin, h((req, res) => { res.json({ correcciones: CORREGIR.correcciones(db) }); }));
router.post(BASE + '/correcciones', requireActor, soloAdmin, h(async (req, res) => {
  const b = req.body || {}, datos = { archivo: b.archivo, pares: b.pares, motivo: b.motivo, por: actorLabel(req.actor) };
  const revision = CORREGIR.corregirNumeros(db, Object.assign({ dryRun: true }, datos));
  if (b.dryRun === true) return res.json(revision);
  // Todo lo que impide corregir se dice antes de hacer el respaldo.
  if (revision.invalidos || !revision.aCorregir || b.firma !== revision.firma || typeof b.motivo !== 'string' || !b.motivo.trim()) {
    return res.json(CORREGIR.corregirNumeros(db, Object.assign({ dryRun: false, firma: b.firma }, datos)));
  }
  let respaldo;
  try { respaldo = await router.respaldar('antes-de-corregir-sta'); } catch (e) {
    console.error('[sta] respaldo antes de corregir números falló:', e && e.message);
    return res.status(500).json({ error: 'No se pudo hacer el respaldo de la base: no se corrigió nada' });
  }
  const r = CORREGIR.corregirNumeros(db, Object.assign({ dryRun: false, respaldo, firma: b.firma }, datos));
  log(req, 'STA_CORREGIR_NUMERO', `${STA.CAMPANA} · corrección ${r.correccionId}: ${resumenCorreccion(r)} · respaldo ${respaldo}`);
  res.json(Object.assign({ respaldo }, r));
}));
router.post(BASE + '/correcciones/:id/revertir', requireActor, soloAdmin, h((req, res) => {
  const r = CORREGIR.revertirCorreccion(db, { correccionId: req.params.id, por: actorLabel(req.actor), dryRun: (req.body || {}).dryRun === true });
  if (!r.dryRun) log(req, 'STA_CORRECCION_REVERTIR', `${STA.CAMPANA} · corrección ${r.correccionId}: ${r.aRevertir} casos volvieron a su número anterior${r.chocan ? `, ${r.chocan} se quedan con el real` : ''}${r.yaNoEstan ? `, ${r.yaNoEstan} ya no están` : ''}`);
  res.json(r);
}));
// La entidad de un solo caso (Edwin, 29/12/2026): se revisa y, con el OK, se cambia lo que se revisó, después de un respaldo.
router.post(BASE + '/correcciones/entidad', requireActor, soloAdmin, h(async (req, res) => {
  const b = req.body || {}, datos = { numero: b.numero, entidad: b.entidad, motivo: b.motivo };
  const revision = CORREGIR.corregirEntidad(db, Object.assign({ dryRun: true }, datos));
  if (b.dryRun === true) return res.json(revision);
  if (b.firma !== revision.firma || typeof b.motivo !== 'string' || !b.motivo.trim()) return res.json(CORREGIR.corregirEntidad(db, Object.assign({ dryRun: false, firma: b.firma }, datos)));
  let respaldo;
  try { respaldo = await router.respaldar('antes-de-corregir-sta'); } catch (e) {
    console.error('[sta] respaldo antes de cambiar una entidad falló:', e && e.message);
    return res.status(500).json({ error: 'No se pudo hacer el respaldo de la base: no se cambió nada' });
  }
  const r = CORREGIR.corregirEntidad(db, Object.assign({ dryRun: false, firma: b.firma }, datos));
  log(req, 'STA_CORREGIR_ENTIDAD', `${STA.CAMPANA} · autorización ${r.numero}: entidad «${r.antes}» → «${r.despues}» · motivo: ${b.motivo.trim()} · respaldo ${respaldo}`);
  res.json(Object.assign({ respaldo }, r));
}));

// ── Unir autorizaciones repetidas (Edwin, 29/12/2026) ── ver orlant-sta-unir.js. Solo el administrador completo: se revisa la pareja (dryRun) y,
// con el OK, se une lo mismo que se revisó, después de un respaldo completo de la base.
const gestionesDe = (n) => (n === 1 ? '1 gestión' : n + ' gestiones'), citasDe = (n) => (n === 1 ? '1 cita' : n + ' citas');
const deA = (a, b) => (a === b ? `${a}` : `${a} → ${b}`);
const cifrasDe = ({ antes, despues }) => ` · casos ${deA(antes.casos, despues.casos)}, gestiones guardadas ${deA(antes.guardadas, despues.guardadas)}, citas ${deA(antes.citas, despues.citas)}`;
router.get(BASE + '/uniones', requireActor, soloAdmin, h((req, res) => { res.json({ repetidas: UNIR.repetidas(db), uniones: UNIR.uniones(db) }); }));
router.post(BASE + '/uniones', requireActor, soloAdmin, h(async (req, res) => {
  const b = req.body || {}, datos = { seVa: b.seVa, queda: b.queda, motivo: b.motivo, por: actorLabel(req.actor) };
  const revision = UNIR.unir(db, Object.assign({ dryRun: true }, datos));
  if (b.dryRun === true) return res.json(revision);
  // Todo lo que impide unir se dice antes de hacer el respaldo.
  if (b.firma !== revision.firma || typeof b.motivo !== 'string' || !b.motivo.trim()) return res.json(UNIR.unir(db, Object.assign({ dryRun: false, firma: b.firma }, datos)));
  let respaldo;
  try { respaldo = await router.respaldar('antes-de-unir-sta'); } catch (e) {
    console.error('[sta] respaldo antes de unir falló:', e && e.message);
    return res.status(500).json({ error: 'No se pudo hacer el respaldo de la base: no se unió nada' });
  }
  const r = UNIR.unir(db, Object.assign({ dryRun: false, respaldo, firma: b.firma }, datos));
  log(req, 'STA_UNIR', `${STA.CAMPANA} · unión ${r.unionId}: ${r.seVa.numero} (${gestionesDe(r.seVa.gestiones)}) se unió a ${r.queda.numero} (${gestionesDe(r.queda.gestiones)}), que quedó con ${gestionesDe(r.unido.gestiones)}, ${citasDe(r.unido.citas)} y Estado «${r.unido.estado}»`
    + ` · motivo: ${b.motivo.trim()}${cifrasDe(r.cifras)} · respaldo ${respaldo}` + STA.textoMovimientos(r.movimientos));
  res.json(Object.assign({ respaldo }, r));
}));
router.post(BASE + '/uniones/:id/revertir', requireActor, soloAdmin, h((req, res) => {
  const r = UNIR.revertirUnion(db, { unionId: req.params.id, por: actorLabel(req.actor), dryRun: (req.body || {}).dryRun === true });
  if (!r.dryRun) log(req, 'STA_UNION_REVERTIR', `${STA.CAMPANA} · unión ${r.unionId}: ${r.seVa.numero} volvió con ${gestionesDe(r.seVa.gestiones)} y ${r.queda.numero} ${r.queda.noEsta ? 'ya no está en la base' : 'quedó con ' + gestionesDe(r.queda.gestiones)}${cifrasDe(r.cifras)}` + STA.textoMovimientos(r.movimientos));
  res.json(r);
}));

module.exports = router;
module.exports.esGestor = esGestor;
module.exports.SIN_REVISAR = SIN_REVISAR;
module.exports.esAsesorSta = esAsesorSta;
module.exports.esClienteSta = esClienteSta;
module.exports.vistaGestiones = vistaGestiones;
module.exports.SIN_GESTIONES = SIN_GESTIONES;
