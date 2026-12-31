// routes/tickets.js — Fase 356: «Sugerencias / Tickets» (reglas en ../tickets.js).
// Ticket ajeno para quien no es gestor: 404 (no se revela que existe). Sin caché.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor } = require('../auth');
const { validate, schemas } = require('../validation');
const T = require('../tickets');
const S = require('../tickets-soporte');
const F = require('../tickets-soporte-foto');
const { wrap, actorLabel, logEvent } = require('./shared');

const router = express.Router();
router.use('/tickets', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
// Fase STA (usuario, 20/11/2026): el CLIENTE de ORLANT (CLIENTES_DASH) no usa Tickets (solo el
// permiso: los tickets que existan no se borran).
router.use('/tickets', requireActor, (req, res, next) => (T.clienteSinTickets(req.actor) ? res.status(403).json({ error: 'Tickets no está disponible para esta cuenta' }) : next()));

const ahoraIso = () => new Date().toISOString();
const idValido = (v) => /^[1-9]\d{0,9}$/.test(String(v));
const TIPO_LBL = { SUGERENCIA: 'Sugerencia', PROBLEMA: 'Problema', PREGUNTA: 'Pregunta' };

// Busca el ticket y aplica la regla de ver: 404 si no existe o no es suyo (ni gestor). Un pedido de soporte tiene sus propias rutas y sus
// propias reglas; aquí solo lo encuentra quien borra (`paraBorrar`).
function ticketVisible(req, res, paraBorrar) {
  if (!idValido(req.params.id)) { res.status(404).json({ error: 'Ticket no encontrado' }); return null; }
  const t = T.obtener(db, Number(req.params.id));
  const soporte = !!t && S.esSoporte(db, t.id);
  if (!t || !T.puedeVer(req.actor, t) || (soporte && !(paraBorrar && T.puedeBorrar(req.actor)))) { res.status(404).json({ error: 'Ticket no encontrado' }); return null; }
  return Object.assign(t, { soporte });
}

router.get('/tickets/campanas', requireActor, wrap((req, res) => {
  const soporte = S.puedePedir(req.actor);
  res.json({ campanas: T.campanasDe(db, req.actor), gestor: T.esGestor(req.actor), puedeBorrar: T.puedeBorrar(req.actor),
    // 30/12/2026: con esto, al entrar no hace falta otra consulta para el soporte.
    soporte, ...(soporte ? { atiende: S.atiende(req.actor), avisos: S.avisos(db, req.actor) } : {}) });
}));

// ── 30/12/2026 (pedido del usuario): soporte a Sistemas (reglas en ../tickets-soporte.js) ──
// Un cliente recibe 403 en todas; un pedido ajeno, 404.
function empleado(req, res, next) { return S.puedePedir(req.actor) ? next() : res.status(403).json({ error: 'El soporte es solo para el equipo de InConexión' }); }
function pedido(req, res) {
  const f = idValido(req.params.id) ? S.obtener(db, Number(req.params.id), req.actor) : null;
  if (f && S.puedeVer(req.actor, f)) return f;
  res.status(404).json({ error: 'Pedido no encontrado' });
  return null;
}
function detalle(req, id) {
  const sis = S.atiende(req.actor);
  return {
    ticket: S.publico(S.obtener(db, id, req.actor), req.actor), comentarios: T.respuestasDe(db, id).map((r) => T.respuestaPublica(r, req.actor)),
    atiende: sis, puedeBorrar: T.puedeBorrar(req.actor), ...(sis ? { historial: S.eventosDe(db, id), responsables: S.responsables(db) } : {}),
  };
}
const contesta = (req, res, id, r) => (r.error ? res.status(r.status).json({ error: r.error }) : res.status(r.status).json(detalle(req, id)));

router.get('/tickets/soporte', requireActor, empleado, validate(schemas.soporteListaQuery, 'query'), wrap((req, res) => {
  const todos = S.atiende(req.actor) && req.query.alcance !== 'mios';
  res.json({ atiende: S.atiende(req.actor), tickets: (todos ? S.bandeja(db, req.actor, req.query) : S.suyos(db, req.actor)).map((f) => S.publico(f, req.actor)) });
}));
router.get('/tickets/soporte/avisos', requireActor, empleado, wrap((req, res) => { res.json(S.avisos(db, req.actor)); }));
// 31/12/2026: el tablero de Sistemas, antes de /:id. Los demás empleados reciben 403.
router.get('/tickets/soporte/tablero', requireActor, empleado, wrap((req, res) => {
  if (!S.atiende(req.actor)) return res.status(403).json({ error: 'El tablero es solo para Sistemas y el administrador' });
  res.json(S.tablero(db, ahoraIso()));
}));
router.get('/tickets/soporte/personas', requireActor, empleado, validate(schemas.soportePersonasQuery, 'query'), wrap((req, res) => {
  res.json({ personas: S.personas(db, req.actor, req.query.q) });
}));
router.get('/tickets/soporte/equipos', requireActor, empleado, wrap((req, res) => { res.json({ equipos: S.equiposDe(db, req.actor) }); }));
router.get('/tickets/soporte/:id', requireActor, empleado, wrap((req, res) => {
  const f = pedido(req, res);
  if (!f) return;
  if (!(req.auth && req.auth.soloLectura)) S.marcarVisto(db, req.actor, f); // con «Ver como» no lo vio esa persona
  res.json(detalle(req, f.id));
}));
router.post('/tickets/soporte', requireActor, empleado, validate(schemas.soporteCrearBody), wrap((req, res) => {
  const r = S.crear(db, req.actor, req.body, ahoraIso());
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.status(r.status).json({ ticket: S.publico(S.obtener(db, r.id, req.actor), req.actor), repetido: !!r.repetido });
}));
router.post('/tickets/soporte/:id/comentarios', requireActor, empleado, validate(schemas.ticketRespuestaBody), wrap((req, res) => {
  const f = pedido(req, res);
  if (f) contesta(req, res, f.id, S.comentar(db, req.actor, f, req.body.texto, ahoraIso()));
}));
router.post('/tickets/soporte/:id/reabrir', requireActor, empleado, validate(schemas.ticketRespuestaBody), wrap((req, res) => {
  const f = pedido(req, res);
  if (f) contesta(req, res, f.id, S.reabrir(db, req.actor, f, req.body.texto, ahoraIso()));
}));
// La foto (tickets-soporte-foto.js). El cliente S3 de pruebas lo pone solo el test (app.locals.soporteS3Cliente); en producción es el real.
const s3 = (req) => ({ cliente: req.app.locals.soporteS3Cliente });
const fallaS3 = (res, que, e) => { console.error('[soporte] no se pudo ' + que + ' en S3: ' + (e && e.name)); res.status(502).json({ error: 'No se pudo ' + que + ' la foto. Intenta de nuevo.' }); };
router.post('/tickets/soporte/:id/foto', requireActor, empleado, validate(schemas.soporteFotoBody), wrap(async (req, res) => {
  const f = pedido(req, res);
  if (!f) return;
  const no = S.puedeFoto(req.actor, f);
  if (no) return res.status(no.status).json({ error: no.error });
  let r;
  try { r = await F.subir(db, f.id, req.body, S.clave(req.actor), () => S.anotarFoto(db, req.actor, f, ahoraIso()), s3(req)); } catch (e) { return fallaS3(res, 'guardar', e); }
  contesta(req, res, f.id, r);
}));
router.get('/tickets/soporte/:id/foto', requireActor, empleado, wrap(async (req, res) => {
  const f = pedido(req, res);
  if (!f) return;
  let r;
  try { r = await F.entregar(db, f.id, s3(req)); } catch (e) { return fallaS3(res, 'leer', e); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  // Como el adjunto de siempre: con su tipo real y nunca como una página.
  res.set({ 'Content-Type': r.mime, 'Content-Disposition': 'attachment; filename="soporte-' + f.id + '.' + r.ext + '"', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  res.send(r.buf);
}));
router.put('/tickets/soporte/:id', requireActor, empleado, validate(schemas.soporteCambiarBody), wrap((req, res) => {
  const f = pedido(req, res);
  if (!f) return;
  if (!S.atiende(req.actor)) return res.status(403).json({ error: 'Solo Sistemas cambia el estado, el responsable, la prioridad y la falla' });
  contesta(req, res, f.id, S.cambiar(db, req.actor, f, req.body, ahoraIso()));
}));

// Fase 364 (B2): tipos de ticket. Cualquiera con sesión ve los activos; ADMIN ve todos y los edita.
const { isFullAdmin } = require('../auth');
router.get('/tickets/tipos', requireActor, wrap((req, res) => {
  const todos = req.query.todos === '1' && isFullAdmin(req.actor);
  res.json({ tipos: T.tipos(db, { todos }), puedeEditar: isFullAdmin(req.actor) });
}));
router.post('/tickets/tipos', requireActor, wrap((req, res) => {
  if (!isFullAdmin(req.actor)) return res.status(403).json({ error: 'Solo el administrador edita los tipos de ticket' });
  const b = req.body || {};
  if (!b || typeof b !== 'object' || Object.keys(b).some((k) => k !== 'nombre') || !T.nombreTipoValido(b.nombre)) return res.status(400).json({ error: 'Escribe un nombre de 2 a 40 caracteres (letras, números, espacios)' });
  const r = T.crearTipo(db, b.nombre, new Date().toISOString());
  if (r.error) return res.status(409).json({ error: r.error });
  logEvent('TICKET_TIPO_CREADO', { nombre: r.tipo.nombre, user: '-', rol: 'tickets' }, actorLabel(req.actor), r.tipo.codigo);
  res.status(201).json(r);
}));
router.put('/tickets/tipos/:codigo', requireActor, wrap((req, res) => {
  if (!isFullAdmin(req.actor)) return res.status(403).json({ error: 'Solo el administrador edita los tipos de ticket' });
  const b = req.body || {};
  const permitidas = ['nombre', 'activo'];
  if (!b || typeof b !== 'object' || !Object.keys(b).length || Object.keys(b).some((k) => !permitidas.includes(k))) return res.status(400).json({ error: 'Datos no válidos' });
  if (b.nombre !== undefined && !T.nombreTipoValido(b.nombre)) return res.status(400).json({ error: 'Escribe un nombre de 2 a 40 caracteres (letras, números, espacios)' });
  if (b.activo !== undefined && typeof b.activo !== 'boolean') return res.status(400).json({ error: 'Datos no válidos' });
  const r = T.editarTipo(db, String(req.params.codigo || ''), b);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  logEvent('TICKET_TIPO_EDITADO', { nombre: r.tipo.nombre, user: '-', rol: 'tickets' }, actorLabel(req.actor),
    r.tipo.codigo + (b.nombre !== undefined && r.antes.nombre !== r.tipo.nombre ? ' · antes: ' + r.antes.nombre : '') + (b.activo !== undefined ? ' · ' + (r.tipo.activo ? 'activo' : 'inactivo') : ''));
  res.json(r.tipo);
}));

router.get('/tickets/contador', requireActor, wrap((req, res) => {
  if (!T.esGestor(req.actor)) return res.status(403).json({ error: 'Solo el administrador o Reportes' });
  res.json(T.contarNuevos(db)); // { nuevos, ultimo }
}));

router.get('/tickets', requireActor, validate(schemas.ticketsListaQuery, 'query'), wrap((req, res) => {
  if (req.query.alcance === 'todos' && !T.esGestor(req.actor)) return res.status(403).json({ error: 'Solo el administrador o Reportes ven todos los tickets' });
  res.json({ tickets: T.listar(db, req.actor, req.query).map((t) => T.publico(t, req.actor)) });
}));

router.get('/tickets/:id', requireActor, wrap((req, res) => {
  const t = ticketVisible(req, res);
  if (!t) return;
  const respuestas = T.respuestasDe(db, t.id);
  res.json({ ticket: T.publico(Object.assign({}, t, { respuestas: respuestas.length }), req.actor), respuestas: respuestas.map((r) => T.respuestaPublica(r, req.actor)) });
}));

router.post('/tickets', requireActor, validate(schemas.ticketCrearBody), wrap((req, res) => {
  const b = req.body;
  if (!T.tipoActivo(db, b.tipo)) return res.status(400).json({ error: 'Elige el tipo' }); // Fase 364: de la lista editable
  if (!T.campanaPermitida(db, req.actor, b.campana)) return res.status(400).json({ error: 'Elige una de tus campañas o «General (plataforma)»' });
  let adj = null;
  if (b.adjunto) { // pedido 7 (23/11): el tipo real sale del contenido
    adj = T.leerAdjunto(b.adjunto);
    if (adj.error) return res.status(400).json({ error: adj.error });
    // Tope para que nadie llene la base con archivos: 20 adjuntos por persona en 24 horas.
    if (T.adjuntosRecientes(db, req.actor, new Date(Date.now() - 24 * 3600 * 1000).toISOString()) >= T.ADJUNTOS_POR_DIA) {
      return res.status(429).json({ error: 'Llegaste al máximo de ' + T.ADJUNTOS_POR_DIA + ' adjuntos en 24 horas. Envía el ticket sin adjunto o inténtalo mañana.' });
    }
  }
  const t = T.crear(db, req.actor, b, ahoraIso(), adj);
  res.status(201).json({ ticket: T.publico(Object.assign({}, t, { respuestas: 0 }), req.actor) });
}));

// Pedido 7 de Edwin (23/11/2026): descargar el adjunto. Mismas reglas de ver (autor o gestor; ajeno 404).
// Siempre como descarga, con su tipo real, nosniff y sandbox (un PDF o imagen nunca corre como página).
router.get('/tickets/:id/adjunto', requireActor, wrap((req, res) => {
  const t = ticketVisible(req, res);
  if (!t) return;
  const a = T.adjuntoDe(db, t.id);
  if (!a) return res.status(404).json({ error: 'Este ticket no tiene adjunto' });
  res.set({
    'Content-Type': a.tipo,
    'Content-Disposition': 'attachment; filename="ticket-' + t.id + '-adjunto.' + a.nombre.split('.').pop() + '"; filename*=UTF-8\'\'' +
      encodeURIComponent(a.nombre).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.send(a.datos);
}));

router.post('/tickets/:id/respuestas', requireActor, validate(schemas.ticketRespuestaBody), wrap((req, res) => {
  const t = ticketVisible(req, res);
  if (!t) return;
  // Contestan el gestor y el autor (en el suyo); ticketVisible ya dejó solo a esos dos.
  const respuestas = T.responder(db, req.actor, t, req.body.texto, ahoraIso());
  res.status(201).json({ respuestas: respuestas.map((r) => T.respuestaPublica(r, req.actor)) });
}));

router.put('/tickets/:id/estado', requireActor, validate(schemas.ticketEstadoBody), wrap((req, res) => {
  const t = ticketVisible(req, res);
  if (!t) return;
  if (!T.esGestor(req.actor)) return res.status(403).json({ error: 'Solo el administrador o Reportes cambian el estado' });
  const n = T.cambiarEstado(db, t, req.body.estado, ahoraIso());
  res.json({ ticket: T.publico(Object.assign({}, n, { respuestas: T.respuestasDe(db, n.id).length }), req.actor) });
}));

router.delete('/tickets/:id', requireActor, wrap((req, res) => {
  const t = ticketVisible(req, res, true);
  if (!t) return;
  if (!T.puedeBorrar(req.actor)) return res.status(403).json({ error: 'Solo el administrador borra tickets' });
  T.borrar(db, t);
  // Historial: quién, cuándo y el número; nunca la descripción ni las respuestas.
  logEvent('TICKET_BORRADO', { nombre: 'Ticket #' + t.id, user: '-', rol: t.campana }, actorLabel(req.actor),
    'ticket #' + t.id + ' (' + (t.soporte ? 'Soporte a Sistemas' : (TIPO_LBL[t.tipo] || t.tipo) + ', ' + (t.campana === T.GENERAL ? T.ETIQUETA_GENERAL : t.campana)) + ') borrado');
  res.json({ ok: true });
}));

module.exports = router;
