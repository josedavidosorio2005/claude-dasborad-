// tickets-soporte.js — 30/12/2026 (pedido del usuario): los pedidos de soporte a Sistemas. Son un ticket más (server/tickets.js: el número, la
// descripción, quién lo creó y los comentarios) con lo suyo aparte, en tickets_soporte (la tabla está en db.js, con las otras). Reglas:
//   - lo pide cualquier empleado con usuario; un cliente ni lo ve (lista cerrada de roles: uno nuevo no entra solo);
//   - se puede pedir a nombre de un compañero: queda quién lo creó y para quién es. Lo ven los dos, y Sistemas;
//   - lo atienden SISTEMAS y el administrador, como el Inventario. Reportes no: sigue con los tickets de siempre;
//   - la prioridad la calcula prioridadDe con lo que contestó la persona, que la ve y no la cambia. Sistemas sí, con un motivo;
//   - cada cambio queda en tickets_soporte_eventos: de ahí sale el historial y también los avisos (el número del evento siempre crece);
//   - el equipo que falló se elige entre los que esa persona tiene en el Inventario; solo se lee: aquí nada lo cambia. Qué persona es cada cuenta
//     lo confirma Sistemas, nunca el nombre.
'use strict';

const { isFullAdmin } = require('./auth');
const T = require('./tickets');
const { paraTalentoHumano } = require('./inv-vinculo');
const L = require('../public/js/tickets-soporte-logic.js');

const EMPLEADOS = new Set(['ADMIN', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'GERENCIA', 'GESTION_HUMANA', 'SISTEMAS', 'INVENTARIO', 'ASESOR']);
const REPETIDO_MIN = 10;

// ── Quién ──
function puedePedir(actor) { return !!actor && (isFullAdmin(actor) || EMPLEADOS.has(actor.rol)); }
function atiende(actor) { return !!actor && (isFullAdmin(actor) || actor.rol === 'SISTEMAS'); }
// El administrador maestro no tiene fila en users: va por su usuario.
const clave = (u) => (u.id === null || u.id === undefined ? 'm:' + String(u.user || '') : 'u' + u.id);
const nombre = (u) => String(u.nombre || u.user || '');
function esSuyo(actor, f) { const c = clave(actor); return f.creoClave === c || f.paraClave === c; }
function puedeVer(actor, f) { return puedePedir(actor) && (atiende(actor) || esSuyo(actor, f)); }
// ¿Habla como quien lo pidió? Alguien de Sistemas que lo creó para otra persona habla como Sistemas.
function comoPersona(actor, f) { const c = clave(actor); return f.paraClave === c || (f.creoClave === c && !atiende(actor)); }

// ── Prioridad ──
function prioridadDe(b) {
  if (b.puede === 'NO' || b.varios) return 'URGENTE';
  if (b.puede === 'A_MEDIAS') return 'ALTA';
  return b.problema === 'CONSULTA' ? 'BAJA' : 'NORMAL';
}

// ── Leer ──
// Lo que hizo otra persona y le importa a quien lo pidió. Que Sistemas corrija la falla no le suena.
const _AJENO = "e.autorClave != @yo AND e.tipo != 'PROBLEMA'";
const _SQL = `SELECT t.id, t.descripcion, t.autorNombre AS creoNombre, t.createdAt, t.updatedAt, s.*,
  (SELECT COUNT(*) FROM tickets_respuestas r WHERE r.ticketId = t.id) AS comentarios,
  (SELECT f.mime FROM tickets_soporte_fotos f WHERE f.ticketId = t.id) AS foto,
  (SELECT COALESCE(MAX(e.id), 0) FROM tickets_soporte_eventos e WHERE e.ticketId = t.id AND ${_AJENO}) AS ultimoAjeno
  FROM tickets_soporte s JOIN tickets t ON t.id = s.ticketId`;
function obtener(db, id, actor) { return db.prepare(_SQL + ' WHERE s.ticketId = @id').get({ id, yo: clave(actor) }) || null; }

// La bandeja: primero los urgentes y, en cada prioridad, el más antiguo. Lo terminado, al final y lo último primero.
function bandeja(db, actor, q) {
  const donde = [], p = { yo: clave(actor) }, estado = q.estado || 'ABIERTOS';
  if (estado === 'ABIERTOS') donde.push("s.estado IN ('" + L.SOPORTE_ABIERTOS.join("','") + "')");
  else if (estado !== 'TODOS') { donde.push('s.estado = @estado'); p.estado = estado; }
  if (q.prioridad) { donde.push('s.prioridad = @prioridad'); p.prioridad = q.prioridad; }
  if (q.problema) { donde.push('s.problema = @problema'); p.problema = q.problema; }
  if (q.responsable === 'YO') donde.push('s.respClave = @yo');
  if (q.responsable === 'NADIE') donde.push('s.respClave IS NULL');
  const abierto = "s.estado IN ('" + L.SOPORTE_ABIERTOS.join("','") + "')";
  return db.prepare(`${_SQL} ${donde.length ? 'WHERE ' + donde.join(' AND ') : ''} ORDER BY ${abierto} DESC,
    CASE WHEN ${abierto} THEN CASE s.prioridad WHEN 'URGENTE' THEN 0 WHEN 'ALTA' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END END,
    CASE WHEN ${abierto} THEN t.id ELSE -t.id END LIMIT 500`).all(p);
}
// ── Tablero (31/12/2026, pedido del usuario) ── Cuántos pedidos hubo por mes y por falla, y cuántos siguen abiertos; solo cantidades. Un pedido
// cuenta en el mes en que se hizo, en hora de Colombia: los de los últimos 12 meses. Las sumas las hace la pantalla (soporteResumen).
const TABLERO_MESES = 12;
function tablero(db, ahora) {
  const mes = (d) => new Date(d - 5 * 3600000).toISOString().slice(0, 7), actual = mes(Date.parse(ahora)), [a, m] = actual.split('-').map(Number);
  const desde = new Date(Date.UTC(a, m - TABLERO_MESES, 1, 5)).toISOString();
  return { actual, filas: db.prepare(`SELECT strftime('%Y-%m', t.createdAt, '-5 hours') AS mes, s.problema, COUNT(*) AS pedidos, SUM(s.estado IN ('${L.SOPORTE_ABIERTOS.join("','")}')) AS pendientes
    FROM tickets_soporte s JOIN tickets t ON t.id = s.ticketId WHERE t.createdAt >= ? GROUP BY mes, s.problema ORDER BY mes, s.problema`).all(desde) };
}
function suyos(db, actor) {
  return db.prepare(_SQL + ' WHERE s.creoClave = @yo OR s.paraClave = @yo ORDER BY t.id DESC LIMIT 200').all({ yo: clave(actor) });
}
function visto(actor, f) { const c = clave(actor); return f.paraClave === c ? f.vistoPara : f.vistoCreo; }

// Lo que sale al navegador: sin identificadores de las personas.
function publico(f, actor) {
  const yo = clave(actor), suyo = esSuyo(actor, f), sis = atiende(actor);
  return {
    id: f.id, problema: f.problema, descripcion: f.descripcion, puede: f.puede, varios: !!f.varios, prioridad: f.prioridad, estado: f.estado,
    creo: f.creoNombre, loCree: f.creoClave === yo, para: f.paraNombre, paraMi: f.paraClave === yo, suyo,
    equipo: f.equipo || null, foto: !!f.foto,
    responsable: f.respNombre || null, respMio: f.respClave === yo, comentarios: f.comentarios, createdAt: f.createdAt, updatedAt: f.updatedAt,
    ...(sis ? { porAtender: !!f.porAtender, version: f.version } : {}),
    ...(suyo ? { novedad: f.ultimoAjeno > visto(actor, f) } : {}),
  };
}
function eventosDe(db, id) { return db.prepare('SELECT tipo, antes, despues, motivo, autorNombre, createdAt FROM tickets_soporte_eventos WHERE ticketId = ? ORDER BY id').all(id); }
// A quién se le puede asignar: las cuentas activas que atienden.
function responsables(db) {
  return db.prepare("SELECT id, nombre FROM users WHERE active = 1 AND rol IN ('SISTEMAS','ADMIN') ORDER BY nombre COLLATE NOCASE").all();
}

// ── Compañeros ── Para pedirlo a nombre de otro: solo empleados activos, buscando por su nombre, y sin la lista completa.
function personas(db, actor, q) {
  const palabras = L.soporteNormal(q).split(' ').filter(Boolean);
  if (palabras.join('').length < 3) return [];
  return db.prepare('SELECT id, nombre, rol, asesorCampana FROM users WHERE active = 1').all()
    .filter((u) => EMPLEADOS.has(u.rol) && u.id !== actor.id && palabras.every((p) => L.soporteNormal(u.nombre).includes(p)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).slice(0, 8)
    .map((u) => ({ id: u.id, nombre: u.nombre, campana: u.rol === 'ASESOR' ? u.asesorCampana || '' : '' }));
}

// ── Los equipos de quien pide ──
// Qué persona del Inventario es cada cuenta lo confirma Sistemas, una sola vez por persona; nunca sale solo del nombre (decisión del usuario,
// 30/12/2026). Ese enlace viene con la firma de actas (docs/pendientes.md, punto 68). Hasta entonces nadie está enlazado y la pregunta no sale.
const enlace = { personaDe: () => null }; // (db, actor) → el id de esa persona en el Inventario
const _TIPO_EQUIPO = { portatil: 'Portátil', torre: 'Torre', monitor: 'Monitor', diadema: 'Diadema', teclado: 'Teclado', mouse: 'Mouse' };
function equiposDe(db, actor) {
  const persona = enlace.personaDe(db, actor);
  if (!persona) return [];
  const inv = paraTalentoHumano(db);
  return Object.keys(inv).filter((k) => k !== 'agentes').flatMap((k) => inv[k].filter((r) => r.agenteId === persona).map((r) => ((_TIPO_EQUIPO[k] || k) + ' ' + r.codigo).trim()));
}

// ── Escribir ──
function anotar(db, id, tipo, actor, ahora, d) {
  const x = d || {};
  return db.prepare('INSERT INTO tickets_soporte_eventos (ticketId, tipo, antes, despues, motivo, paraSistemas, autorClave, autorNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(id, tipo, x.antes || null, x.despues || null, x.motivo || null, x.paraSistemas ? 1 : 0, clave(actor), nombre(actor), ahora).lastInsertRowid;
}
// La fila de `tickets` lleva su propio estado, de solo tres: queda el que más se parece.
const _ESTADO_TICKET = { NUEVO: 'NUEVO', EN_PROCESO: 'EN_REVISION', ESPERANDO: 'EN_REVISION', RESUELTO: 'RESUELTO', CERRADO: 'RESUELTO' };
function _tocar(db, id, estado, ahora) { db.prepare('UPDATE tickets SET estado = ?, updatedAt = ? WHERE id = ?').run(_ESTADO_TICKET[estado], ahora, id); }

function crear(db, actor, b, ahora) {
  let para = { clave: clave(actor), nombre: nombre(actor) };
  if (b.paraId !== undefined && b.paraId !== actor.id) {
    const u = db.prepare('SELECT id, nombre, user, rol, active FROM users WHERE id = ?').get(b.paraId);
    if (!u || !u.active || !EMPLEADOS.has(u.rol)) return { status: 400, error: 'Elige al compañero de la lista' };
    para = { clave: clave(u), nombre: nombre(u) };
  }
  // El equipo, de los de quien lo pide: a nombre de otro no se ofrece ni se acepta (serían los de esa persona).
  if (b.equipo !== undefined && (para.clave !== clave(actor) || !equiposDe(db, actor).includes(b.equipo))) return { status: 400, error: 'Elige uno de tus equipos' };
  // Con internet lento, un segundo intento puede llegar cuando el primero ya se guardó: es el mismo pedido.
  const ya = db.prepare(`SELECT s.ticketId id FROM tickets_soporte s JOIN tickets t ON t.id = s.ticketId WHERE s.creoClave = ? AND s.paraClave = ? AND s.problema = ? AND t.descripcion = ?
    AND s.estado != 'CERRADO' AND t.createdAt >= ? ORDER BY s.ticketId DESC LIMIT 1`).get(clave(actor), para.clave, b.problema, b.descripcion, new Date(Date.parse(ahora) - REPETIDO_MIN * 60000).toISOString());
  if (ya) return { status: 200, id: ya.id, repetido: true };
  const prioridad = prioridadDe(b);
  let id;
  db.transaction(() => {
    id = db.prepare(`INSERT INTO tickets (tipo, tipoCodigo, campana, descripcion, estado, autorId, autorUser, autorNombre, autorRol, createdAt, updatedAt) VALUES ('PROBLEMA', NULL, ?, ?, 'NUEVO', ?, ?, ?, ?, ?, ?)`)
      .run(T.GENERAL, b.descripcion, actor.id === undefined ? null : actor.id, String(actor.user || ''), nombre(actor), String(actor.rol || ''), ahora, ahora).lastInsertRowid;
    db.prepare('INSERT INTO tickets_soporte (ticketId, problema, puede, varios, prioridad, prioridadAuto, creoClave, paraClave, paraNombre, equipo) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id, b.problema, b.puede, b.varios ? 1 : 0, prioridad, prioridad, clave(actor), para.clave, para.nombre, b.equipo || null);
    anotar(db, id, 'CREADO', actor, ahora, { despues: prioridad, paraSistemas: true });
  })();
  return { status: 201, id };
}

function comentar(db, actor, f, texto, ahora) {
  if (f.estado === 'CERRADO') return { status: 409, error: 'Este pedido está cerrado. Si no quedó bien, reábrelo.' };
  const persona = comoPersona(actor, f), atender = persona && f.respClave !== clave(actor);
  db.transaction(() => {
    T.responder(db, actor, { id: f.id }, texto, ahora);
    // La persona contestó lo que Sistemas esperaba: el pedido sigue.
    const estado = persona && f.estado === 'ESPERANDO' ? 'EN_PROCESO' : f.estado;
    if (estado !== f.estado) anotar(db, f.id, 'ESTADO', actor, ahora, { antes: f.estado, despues: estado });
    anotar(db, f.id, 'COMENTARIO', actor, ahora, { paraSistemas: atender });
    db.prepare('UPDATE tickets_soporte SET estado = ?, porAtender = ?, version = version + ? WHERE ticketId = ?').run(estado, atender ? 1 : 0, estado !== f.estado ? 1 : 0, f.id);
    _tocar(db, f.id, estado, ahora);
  })();
  return { status: 201 };
}

// Sistemas: estado, responsable, prioridad y falla (si la persona eligió otra) en un solo guardado, todo o nada.
function cambiar(db, actor, f, b, ahora) {
  if (b.version !== f.version) return { status: 409, error: 'Este pedido cambió mientras lo tenías abierto. Revisa lo último y vuelve a guardar.' };
  let estado = f.estado, resp = { clave: f.respClave, nombre: f.respNombre }, prioridad = f.prioridad;
  if (b.responsable !== undefined) {
    if (b.responsable === null) resp = { clave: null, nombre: null };
    else if (b.responsable === 'YO') resp = { clave: clave(actor), nombre: nombre(actor) };
    else {
      const u = responsables(db).find((x) => x.id === b.responsable);
      if (!u) return { status: 400, error: 'Elige a alguien de Sistemas' };
      resp = { clave: clave(u), nombre: u.nombre };
    }
  }
  if (b.estado !== undefined) estado = b.estado;
  else if (b.responsable === 'YO' && f.estado === 'NUEVO') estado = 'EN_PROCESO'; // tomarlo es empezar
  if (b.prioridad !== undefined) prioridad = b.prioridad;
  const problema = b.problema === undefined ? f.problema : b.problema, motivo = b.motivo || '';
  if (prioridad !== f.prioridad && !motivo) return { status: 400, error: 'Escribe por qué cambias la prioridad' };
  const cambia = { estado: estado !== f.estado, resp: resp.clave !== f.respClave, prioridad: prioridad !== f.prioridad, problema: problema !== f.problema };
  if (!cambia.estado && !cambia.resp && !cambia.prioridad && !cambia.problema) return { status: 400, error: 'No hay nada que cambiar' };
  db.transaction(() => {
    if (cambia.resp) anotar(db, f.id, 'RESPONSABLE', actor, ahora, { antes: f.respNombre, despues: resp.nombre });
    if (cambia.estado) anotar(db, f.id, 'ESTADO', actor, ahora, { antes: f.estado, despues: estado });
    if (cambia.prioridad) anotar(db, f.id, 'PRIORIDAD', actor, ahora, { antes: f.prioridad, despues: prioridad, motivo });
    if (cambia.problema) anotar(db, f.id, 'PROBLEMA', actor, ahora, { antes: f.problema, despues: problema });
    db.prepare('UPDATE tickets_soporte SET estado = ?, respClave = ?, respNombre = ?, prioridad = ?, problema = ?, porAtender = ?, version = version + 1 WHERE ticketId = ?')
      .run(estado, resp.clave, resp.nombre, prioridad, problema, estado === 'NUEVO' ? 1 : 0, f.id);
    _tocar(db, f.id, estado, ahora);
  })();
  return { status: 200 };
}

// Quien lo pidió: «no quedó bien». Sigue con el mismo responsable, si tenía.
function reabrir(db, actor, f, texto, ahora) {
  if (!esSuyo(actor, f)) return { status: 403, error: 'Lo reabre quien lo pidió. Sistemas cambia el estado.' };
  if (L.SOPORTE_ABIERTOS.includes(f.estado)) return { status: 409, error: 'Este pedido sigue abierto: escribe un comentario.' };
  db.transaction(() => {
    const estado = f.respClave ? 'EN_PROCESO' : 'NUEVO';
    T.responder(db, actor, { id: f.id }, texto, ahora);
    anotar(db, f.id, 'REABIERTO', actor, ahora, { antes: f.estado, despues: estado, paraSistemas: true });
    db.prepare('UPDATE tickets_soporte SET estado = ?, porAtender = 1, version = version + 1 WHERE ticketId = ?').run(estado, f.id);
    _tocar(db, f.id, estado, ahora);
  })();
  return { status: 200 };
}

// La foto la manda quien lo pidió, mientras no esté cerrado (el archivo: tickets-soporte-foto.js).
function puedeFoto(actor, f) { return !esSuyo(actor, f) ? { status: 403, error: 'La foto la manda quien lo pidió' } : f.estado === 'CERRADO' ? { status: 409, error: 'Este pedido está cerrado' } : null; }
function anotarFoto(db, actor, f, ahora) { anotar(db, f.id, 'FOTO', actor, ahora, { paraSistemas: false }); }
const esSoporte = (db, id) => !!db.prepare('SELECT 1 FROM tickets_soporte WHERE ticketId = ?').get(id);

// ── Avisos ── n: cuántos faltan (por atender o por ver); ultimo: el evento más nuevo de otra persona, para saber si llegó algo (lo propio no suena).
function avisos(db, actor) {
  const yo = clave(actor), r = {};
  if (atiende(actor)) {
    const b = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(prioridad = 'URGENTE'), 0) urgentes FROM tickets_soporte WHERE porAtender = 1 AND estado != 'CERRADO'").get();
    r.bandeja = { n: b.n, urgentes: b.urgentes, ultimo: db.prepare('SELECT COALESCE(MAX(id), 0) u FROM tickets_soporte_eventos WHERE paraSistemas = 1 AND autorClave != ?').get(yo).u };
  }
  const m = db.prepare(`SELECT COUNT(DISTINCT s.ticketId) n, COALESCE(MAX(e.id), 0) ultimo FROM tickets_soporte s JOIN tickets_soporte_eventos e ON e.ticketId = s.ticketId
    WHERE ${_AJENO} AND ((s.paraClave = @yo AND e.id > s.vistoPara) OR (s.creoClave = @yo AND s.paraClave != @yo AND e.id > s.vistoCreo))`).get({ yo });
  const a = db.prepare("SELECT COUNT(*) n FROM tickets_soporte WHERE (creoClave = @yo OR paraClave = @yo) AND estado IN ('" + L.SOPORTE_ABIERTOS.join("','") + "')").get({ yo });
  r.mios = { n: m.n, ultimo: m.ultimo, abiertos: a.n };
  return r;
}
function marcarVisto(db, actor, f) {
  const c = clave(actor);
  if (!esSuyo(actor, f) || f.ultimoAjeno <= visto(actor, f)) return;
  if (f.paraClave === c) db.prepare('UPDATE tickets_soporte SET vistoPara = ? WHERE ticketId = ?').run(f.ultimoAjeno, f.id);
  else db.prepare('UPDATE tickets_soporte SET vistoCreo = ? WHERE ticketId = ?').run(f.ultimoAjeno, f.id);
}

module.exports = {
  EMPLEADOS, puedePedir, atiende, clave, esSuyo, puedeVer, prioridadDe, equiposDe, puedeFoto, anotarFoto, enlace,
  obtener, bandeja, tablero, suyos, publico, eventosDe, responsables, personas, crear, comentar, cambiar, reabrir, esSoporte, avisos, marcarVisto,
};
