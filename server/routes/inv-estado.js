// routes/inv-estado.js — P2 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): guardado del Inventario de activos
// tecnológicos de Edwin en el servidor (inv-estado.js) y, en S3 privado, sus actas firmadas (inv-archivos.js) y los soportes de
// cada equipo (inv-soportes.js, 24/12/2026).
// Administrador completo y SISTEMAS. Sin caché. La bitácora y los logs nunca llevan el contenido.
'use strict';
const express = require('express');
const db = require('../db');
const { requireActor, isFullAdmin } = require('../auth');
const E = require('../inv-estado');
const AR = require('../inv-archivos');
const SO = require('../inv-soportes');
const V = require('../inv-vinculo');
const C = require('../inv-codigos');
const EN = require('../inv-enlace');
const FI = require('../inv-firmas');
const { validate, schemas } = require('../validation');
const { esSeccion } = require('../../public/gestion-humana/inventario-api.js');
const { wrap, actorLabel, logEvent } = require('./shared');

const router = express.Router();
router.use('/inv', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
function permitido(req, res) {
  if (!E.puede(req.actor)) { res.status(403).json({ error: 'Solo Sistemas o el administrador' }); return false; }
  return true;
}
function soloAdmin(req, res) {
  if (!isFullAdmin(req.actor)) { res.status(403).json({ error: 'Solo el administrador' }); return false; }
  return true;
}

// Con las personas de Gestión humana (P3, recortadas: inv-vinculo.js), que es de donde salen los agentes.
// ?rev=: lo que ya tiene quien pregunta (Inventario.GestiónHumana). Si nadie ha guardado, no se manda todo otra vez.
router.get('/inv/estado', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const secciones = E.leerTodo(db);
  if (req.query.rev === E.revision(secciones) + '.' + V.revGH(db)) return res.json({ igual: true });
  res.json({ secciones, gh: V.paraInventario(db), yo: req.actor.user, actasActivas: !!AR.bucket(), descargarActa: E.descargaActa(db, req.actor.user) });
}));

// Lo que cada cuenta eligió en «Descargar el acta al guardar» (29/12/2026). Sale en el GET de arriba.
router.put('/inv/preferencias', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const si = (req.body || {}).descargarActa;
  if (typeof si !== 'boolean') return res.status(400).json({ error: 'Falta decir si el acta se descarga' });
  E.elegirDescargaActa(db, req.actor.user, si);
  res.json({ descargarActa: si });
}));

router.put('/inv/estado', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const r = E.guardar(db, req.body, actorLabel(req.actor));
  if (r.status === 409) return res.status(409).json({ error: r.error, secciones: r.secciones });
  if (r.status !== 200) return res.status(r.status).json(r.codigos ? { error: r.error, codigos: r.codigos } : { error: r.error });
  if (r.respaldo) logEvent('INVENTARIO_CAMBIO_GRANDE', { nombre: 'inventario de sistemas', user: '-', rol: 'inventario' }, actorLabel(req.actor), r.afectados + ' registros quitados o cambiados en un solo guardado; quedó la copia ' + r.respaldo);
  res.json({ versiones: r.versiones, ...(Object.keys(r.codigos).length ? { codigos: r.codigos } : {}), ...(r.carga ? { carga: r.carga } : {}) });
}));

// ── Códigos por rango (23/12/2026, inv-codigos.js) ── El código definitivo lo asigna el PUT de arriba; esto solo lo muestra.
router.get('/inv/codigos', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  res.json({ rangos: C.resumen(db), cargas: E.cargas(db), ...C.origenes(db) });
}));
// Vista previa de un Excel: qué código le toca a cada fila o por qué se rechaza. No escribe nada.
router.post('/inv/codigos/revisar', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const b = req.body || {}, ok = Array.isArray(b.piezas) && b.piezas.length <= 20000 && ['agregar', 'combinar', 'reemplazar'].includes(b.modo) &&
    b.piezas.every((p) => p && Number.isInteger(p.n) && typeof p.seccion === 'string' && esSeccion(p.seccion) && [p.codigo, p.tipo, p.propiedad].every((x) => x === undefined || (typeof x === 'string' && x.length <= 200)) &&
      (p.dicePropietario === undefined || typeof p.dicePropietario === 'boolean'));
  if (!ok) return res.status(400).json({ error: 'Las filas no son válidas' });
  res.json({ piezas: C.revisar(db, b.piezas, b.modo) });
}));
router.post('/inv/cargas/:id/revertir', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  if (!/^[1-9]\d{0,9}$/.test(String(req.params.id))) return res.status(404).json({ error: 'No existe esa carga' });
  const r = E.revertirCarga(db, Number(req.params.id), actorLabel(req.actor));
  if (r.status !== 200) return res.status(r.status).json({ error: r.error });
  if (r.respaldo) logEvent('INVENTARIO_CAMBIO_GRANDE', { nombre: 'inventario de sistemas', user: '-', rol: 'inventario' }, actorLabel(req.actor), 'Carga de Excel revertida: ' + r.afectados + ' registros quitados o cambiados; quedó la copia ' + r.respaldo);
  res.json({ ok: true });
}));

// ── Actas firmadas en S3 privado (apagado sin ACTAS_S3_BUCKET) ──
// El cliente S3 de pruebas lo pone solo el test (app.locals.invS3Cliente); en producción es el real.
const s3 = (req) => ({ cliente: req.app.locals.invS3Cliente });
const fallaS3 = (res, que, e, algo) => { console.error('[inv] no se pudo ' + que + ' en S3: ' + (e && e.name)); res.status(502).json({ error: 'No se pudo ' + que + ' ' + (algo || 'el acta firmada') + '. Intenta de nuevo.' }); };

router.post('/inv/archivos', requireActor, wrap(async (req, res) => {
  if (!permitido(req, res)) return;
  let r;
  try { r = await AR.subir(db, req.body, actorLabel(req.actor), s3(req)); } catch (e) { return fallaS3(res, 'guardar', e); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.status(r.status).json(r.archivo);
}));

router.get('/inv/archivos/:id', requireActor, wrap(async (req, res) => {
  if (!permitido(req, res)) return;
  let r;
  try { r = await AR.leerArchivo(db, String(req.params.id || ''), s3(req)); } catch (e) { return fallaS3(res, 'traer', e); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r.archivo);
}));

router.delete('/inv/archivos/:id', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const r = AR.borrar(db, String(req.params.id || ''), actorLabel(req.actor));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ borrado: r.borrado });
}));

// ── Soportes de cada equipo (24/12/2026, pedido de Jhojan) ── El mismo bucket privado y los mismos dos roles.
router.get('/inv/soportes', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  res.json({ soportes: SO.listar(db), activos: !!AR.bucket() });
}));
router.post('/inv/soportes', requireActor, wrap(async (req, res) => {
  if (!permitido(req, res)) return;
  let r;
  try { r = await SO.subir(db, req.body, actorLabel(req.actor), s3(req)); } catch (e) { return fallaS3(res, 'guardar', e, 'el soporte'); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.status(r.status).json(r.soporte);
}));
router.get('/inv/soportes/:id', requireActor, wrap(async (req, res) => {
  if (!permitido(req, res)) return;
  let r;
  try { r = await SO.leerArchivo(db, String(req.params.id || ''), s3(req)); } catch (e) { return fallaS3(res, 'traer', e, 'el soporte'); }
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r.archivo);
}));
router.delete('/inv/soportes/:id', requireActor, wrap((req, res) => {
  if (!permitido(req, res)) return;
  const r = SO.borrar(db, String(req.params.id || ''), actorLabel(req.actor));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ borrado: r.borrado });
}));

// ── Qué cuenta de SinCo es de cada persona (30/12/2026, inv-enlace.js) ── Los mismos dos roles. En el Historial, sin el documento de la persona.
const sistemas = (req, res, next) => { if (permitido(req, res)) next(); };
const enlaces = (req, res, status) => res.status(status).json(EN.listar(db, req.actor));
const anotarEnlace = (req, cuenta, texto) => logEvent('INVENTARIO_ENLACE', { nombre: cuenta.nombre, user: cuenta.user, rol: cuenta.rol }, actorLabel(req.actor), texto);
router.get('/inv/enlaces', requireActor, sistemas, wrap((req, res) => { enlaces(req, res, 200); }));
router.put('/inv/enlaces/:id', requireActor, sistemas, validate(schemas.invEnlaceBody), wrap((req, res) => {
  const r = EN.confirmar(db, req.actor, String(req.params.id), req.body.cuentaId, actorLabel(req.actor), new Date().toISOString());
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (!r.repetido) anotarEnlace(req, r.cuenta, 'Inventario: esta cuenta es de «' + r.persona.nombre + '»' + (r.soltada ? ' (antes, de «' + r.soltada.nombre + '»)' : '') + (r.antes ? '. Reemplaza a @' + r.antes.user : ''));
  enlaces(req, res, r.status);
}));
router.post('/inv/enlaces/:id/quitar', requireActor, sistemas, validate(schemas.invEnlaceQuitarBody), wrap((req, res) => {
  const r = EN.quitar(db, req.actor, String(req.params.id), req.body.motivo);
  if (r.error) return res.status(r.status).json({ error: r.error });
  anotarEnlace(req, r.cuenta, 'Inventario: esta cuenta ya no es de «' + r.persona.nombre + '». Motivo: ' + req.body.motivo);
  enlaces(req, res, 200);
}));

// ── Pedirle la firma de un acta a su persona (30/12/2026, inv-firmas.js) ── Los mismos dos roles. Leerla y firmarla es solo de ella (routes/firmas.js).
const anotarFirma = (req, p, texto) => logEvent('INVENTARIO_FIRMA', { nombre: p.firmante, user: '-', rol: 'inventario' }, actorLabel(req.actor), texto + ': ' + p.titulo);
// `pueden`: las personas con su usuario confirmado, para no ofrecerla a quien firma en papel.
const firmas = (res, status) => { res.status(status).json({ firmas: FI.estados(db), pueden: EN.confirmadas(db) }); };
router.get('/inv/firmas', requireActor, sistemas, wrap((req, res) => { firmas(res, 200); }));
router.post('/inv/actas/:id/firma', requireActor, sistemas, wrap((req, res) => {
  const r = FI.pedir(db, String(req.params.id), actorLabel(req.actor), new Date().toISOString());
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (r.status === 201) anotarFirma(req, r.pedido, 'Se pidió la firma');
  firmas(res, r.status);
}));
router.post('/inv/actas/:id/firma/anular', requireActor, sistemas, validate(schemas.firmaAnularBody), wrap((req, res) => {
  const r = FI.anular(db, String(req.params.id), req.body.motivo, actorLabel(req.actor), new Date().toISOString());
  if (r.error) return res.status(r.status).json({ error: r.error });
  anotarFirma(req, r.pedido, 'Se anuló el pedido de firma');
  firmas(res, 200);
}));

// Quién guardó y cuándo (sin contenido), y las copias de antes de un cambio grande. Solo el administrador.
router.get('/inv/bitacora', requireActor, wrap((req, res) => {
  if (!soloAdmin(req, res)) return;
  res.json(E.bitacora(db, req.query.limite));
}));
router.get('/inv/respaldos', requireActor, wrap((req, res) => {
  if (!soloAdmin(req, res)) return;
  res.json(E.respaldos(db));
}));
router.get('/inv/respaldos/:id', requireActor, wrap((req, res) => {
  if (!soloAdmin(req, res)) return;
  const d = /^[1-9]\d{0,9}$/.test(String(req.params.id)) ? E.respaldo(db, Number(req.params.id)) : null;
  if (!d) return res.status(404).json({ error: 'No existe esa copia' });
  res.json(d);
}));

module.exports = router;
