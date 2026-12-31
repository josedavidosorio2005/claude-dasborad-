// soporte-correo.js — 31/12/2026 (pedido del usuario; docs/plan-correo-soporte.md): los avisos de Soporte por correo, con Amazon SES. APAGADO por defecto. Reglas:
//   - a Sistemas, cuando se crea una solicitud; a quien la pidió, cuando otra persona le cambia el estado, y solo si tiene un correo registrado;
//   - el correo lleva el número, el tipo de falla, la prioridad, el estado y el enlace a SinCo. NUNCA la descripción, los comentarios, la foto, el equipo ni nombres:
//     todo sale de listas cerradas (tickets-soporte-logic.js);
//   - la solicitud manda: el aviso se anota en una lista de espera (soporte_correos) y se envía después, aparte. Si algo falla, la solicitud ya quedó guardada;
//   - no sale dos veces: un aviso por movimiento y destino (UNIQUE), se marca ANTES de enviarlo, y si no se sabe si salió (se cortó la conexión o se reinició el
//     servidor) no se repite: queda INCIERTO. Solo se reintenta lo que con seguridad no salió;
//   - ninguna dirección se guarda en la lista, en el registro ni en el Historial.
// Configuración, en SSM (tipo String) y nunca en el repo: SOPORTE_CORREO_ACTIVO («1» enciende), SOPORTE_CORREO_REMITENTE y SOPORTE_CORREO_SISTEMAS. Se lee cada minuto,
// sin reiniciar. Sin alguna de las tres, está apagado. Lo que quede en espera al apagarlo no se envía después.
'use strict';

const L = require('../public/js/tickets-soporte-logic.js');

const PARAMETROS = ['SOPORTE_CORREO_ACTIVO', 'SOPORTE_CORREO_REMITENTE', 'SOPORTE_CORREO_SISTEMAS'];
const ENLACE = 'https://sinco.inconexion.com.co/';
const CADA_MS = 60 * 1000, TIEMPO_MAXIMO_MS = 20 * 1000;
const ESPERAS_MIN = [1, 5, 15, 60]; // entre un intento y el siguiente; después, ERROR
const TOPE_DIA = 150; // en 24 horas: por debajo de los 200 de una cuenta de SES en modo de pruebas
const POR_VUELTA = 20;

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS soporte_correos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  eventoId INTEGER NOT NULL,
  destino TEXT NOT NULL CHECK (destino IN ('SISTEMAS','PERSONA')),
  estado TEXT NOT NULL DEFAULT 'PENDIENTE',
  intentos INTEGER NOT NULL DEFAULT 0,
  proximo TEXT NOT NULL,
  error TEXT,
  createdAt TEXT NOT NULL,
  ultimoAt TEXT,
  UNIQUE (eventoId, destino)
);
CREATE INDEX IF NOT EXISTS idx_soporte_correos ON soporte_correos(estado, proximo);
`);
}

// ── Configuración ──
let cfg = null; // null = apagado
const _DIRECCION = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/;
const direccion = (v) => { const s = String(v === undefined || v === null ? '' : v).trim(); return s.length <= 254 && _DIRECCION.test(s) ? s : null; };
const activo = () => cfg !== null;

// Lee solo esos tres, por prefijo (el permiso que ya tiene el servidor), sin descifrar los secretos de la misma ruta.
async function _leerSsm(env) {
  const out = {}, prefijo = env.SSM_PARAM_PREFIX;
  if (!prefijo) { PARAMETROS.forEach((p) => { out[p] = env[p]; }); return out; }
  const { SSMClient, GetParametersByPathCommand } = require('@aws-sdk/client-ssm');
  _leerSsm.cliente = _leerSsm.cliente || new SSMClient({ region: region(env) });
  const ruta = prefijo.endsWith('/') ? prefijo : prefijo + '/';
  let siguiente;
  do {
    const r = await _leerSsm.cliente.send(new GetParametersByPathCommand({ Path: ruta, WithDecryption: false, Recursive: false, MaxResults: 10, NextToken: siguiente }));
    for (const p of r.Parameters || []) if (PARAMETROS.includes(p.Name.slice(ruta.length))) out[p.Name.slice(ruta.length)] = p.Value;
    siguiente = r.NextToken;
  } while (siguiente);
  return out;
}
const region = (env) => env.AWS_REGION || env.AWS_DEFAULT_REGION || 'us-east-1';
// false: no se pudo leer. Sigue lo último leído para anotar, pero en esa vuelta no se envía nada.
async function refrescar(leer = () => _leerSsm(process.env)) {
  let v;
  try { v = (await leer()) || {}; } catch (e) { return false; }
  const quiere = String(v.SOPORTE_CORREO_ACTIVO === undefined ? '' : v.SOPORTE_CORREO_ACTIVO).trim() === '1', de = direccion(v.SOPORTE_CORREO_REMITENTE), sistemas = direccion(v.SOPORTE_CORREO_SISTEMAS);
  const nueva = quiere && de && sistemas ? { de, sistemas } : null, falta = quiere && !nueva ? [de ? '' : PARAMETROS[1], sistemas ? '' : PARAMETROS[2]].filter(Boolean).join(' y ') : '';
  const dice = nueva ? 'encendidos' : 'apagados' + (falta ? ' (falta o no sirve ' + falta + ')' : '');
  if (dice !== (refrescar.dijo || 'apagados')) console.log('[soporte-correo] avisos por correo ' + dice); // nunca la dirección
  refrescar.dijo = dice;
  cfg = nueva;
  return true;
}

// ── Anotar ── Lo llama tickets-soporte.js con cada movimiento, dentro de su transacción. Nunca lanza: si no se puede anotar, la solicitud sigue.
function encolar(db, ev, ahora) {
  if (!cfg) return;
  try {
    const poner = (destino) => db.prepare('INSERT OR IGNORE INTO soporte_correos (ticketId, eventoId, destino, proximo, createdAt) VALUES (?,?,?,?,?)').run(ev.ticketId, ev.id, destino, ahora, ahora);
    if (ev.tipo === 'CREADO') poner('SISTEMAS');
    if (ev.tipo === 'ESTADO' || ev.tipo === 'REABIERTO') {
      const s = db.prepare('SELECT creoClave FROM tickets_soporte WHERE ticketId = ?').get(ev.ticketId);
      if (s && s.creoClave !== ev.autorClave && correoDe(db, s.creoClave)) poner('PERSONA');
    }
  } catch (e) { console.error('[soporte-correo] no se pudo anotar el aviso del pedido #' + ev.ticketId + ': ' + ((e && e.code) || 'error')); }
}
// El correo de quien pidió: el de su ficha de Talento humano, por el usuario que confirmó Sistemas (inv-enlace.js); nunca por el nombre. Sin eso, null.
function correoDe(db, clave) {
  const m = /^u(\d+)$/.exec(String(clave));
  if (!m) return null; // el administrador maestro no tiene ficha
  const persona = require('./inv-enlace').personaDe(db, { id: Number(m[1]) });
  return persona ? direccion(require('./inv-vinculo').correoDePersona(db, persona)) : null;
}

// ── El correo ──
const _ESTADO_DICE = { ESPERANDO: 'Sistemas espera una respuesta tuya.', RESUELTO: 'Si no quedó bien, la puedes reabrir en SinCo.' };
function armar(f) {
  const sis = f.destino === 'SISTEMAS', falla = L.soporteProblemaLbl(f.problema), prioridad = L.soportePrioridadLbl(f.prioridad), estado = L.soporteEstadoLbl(f.despues);
  return {
    asunto: sis ? `Soporte n.º ${f.ticketId}: ${falla} (${prioridad})` : `Tu solicitud de soporte n.º ${f.ticketId}: ${estado}`,
    texto: [sis ? 'Hay una solicitud de soporte nueva.' : 'Tu solicitud de soporte cambió de estado.', '',
      'Número: ' + f.ticketId, 'Falla: ' + falla, 'Prioridad: ' + prioridad, ...(sis ? [] : ['Estado: ' + estado]), ...(!sis && _ESTADO_DICE[f.despues] ? ['', _ESTADO_DICE[f.despues]] : []), '',
      'Ábrela en SinCo, en «Sugerencias / Tickets» › «Soporte»:', ENLACE, '', 'Es un aviso automático: no respondas este correo.'].join('\n'),
  };
}
function clienteSes(env) {
  if (env.NODE_ENV === 'test') throw new Error('En pruebas no se envían correos');
  const { SESv2Client } = require('@aws-sdk/client-sesv2');
  return new SESv2Client({ region: region(env), maxAttempts: 1 }); // sin los reintentos de la librería: podrían repetir un correo que sí salió
}
async function _enviar(cliente, de, para, m) {
  const { SendEmailCommand } = require('@aws-sdk/client-sesv2'), c = (Data) => ({ Data, Charset: 'UTF-8' });
  await cliente.send(new SendEmailCommand({ FromEmailAddress: de, Destination: { ToAddresses: [para] }, Content: { Simple: { Subject: c(m.asunto), Body: { Text: c(m.texto) } } } }), { abortSignal: AbortSignal.timeout(TIEMPO_MAXIMO_MS) });
}
// Qué hacer con una falla, y su nombre corto (nunca el mensaje: puede traer la dirección).
function claseDeFalla(e) {
  const st = e && e.$metadata && e.$metadata.httpStatusCode, red = (e && (e.code || (e.cause && e.cause.code))) || '', n = String((e && e.name) || 'Error').replace(/[^A-Za-z0-9_]/g, '').slice(0, 60);
  const codigo = n + (st ? ' ' + st : /^[A-Z][A-Z0-9_]{1,40}$/.test(red) ? ' ' + red : '');
  if (st === 429 || (st >= 400 && st < 500 && /Throttl|TooManyRequests|LimitExceeded/i.test(n))) return { que: 'REINTENTAR', codigo };
  if ((st >= 400 && st < 500) || n === 'CredentialsProviderError') return { que: 'ERROR', codigo };
  if (!st && ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED'].includes(red)) return { que: 'REINTENTAR', codigo }; // no llegó a conectarse
  return { que: 'INCIERTO', codigo };
}

// ── Enviar ── Una vuelta: lo que esté en espera y le toque, de a uno.
let enCurso = false;
async function procesar(db, opts) {
  if (enCurso) return null;
  enCurso = true;
  const o = opts || {}, reloj = o.reloj || (() => new Date()), r = { enviados: 0, fallidos: 0, porReintentar: 0, omitidos: 0 };
  const cerrar = (id, estado, error) => db.prepare('UPDATE soporte_correos SET estado = ?, error = ?, ultimoAt = ? WHERE id = ?').run(estado, error || null, reloj().toISOString(), id);
  const avisar = (f, texto) => {
    console.error('[soporte-correo] pedido #' + f.ticketId + ': ' + texto);
    if (o.logEvent) try { o.logEvent('SOPORTE_CORREO', { nombre: 'Ticket #' + f.ticketId, user: '-', rol: '-' }, 'SinCo (automático)', texto); } catch (e) { console.error('[soporte-correo] no se pudo escribir en el Historial'); }
  };
  try {
    if (!(await refrescar(o.leer))) return r;
    if (!cfg) { r.omitidos = db.prepare("UPDATE soporte_correos SET estado = 'OMITIDO', error = 'apagado' WHERE estado = 'PENDIENTE'").run().changes; return r; }
    const { de, sistemas } = cfg;
    const filas = db.prepare(`SELECT c.id, c.ticketId, c.destino, c.intentos, s.problema, s.prioridad, s.creoClave, e.despues FROM soporte_correos c JOIN tickets_soporte s ON s.ticketId = c.ticketId
      JOIN tickets_soporte_eventos e ON e.id = c.eventoId WHERE c.estado = 'PENDIENTE' AND c.proximo <= ? ORDER BY c.id LIMIT ${POR_VUELTA}`).all(reloj().toISOString());
    let cliente = null;
    for (const f of filas) {
      const quien = f.destino === 'SISTEMAS' ? 'a Sistemas' : 'a quien lo pidió', desde = new Date(reloj().getTime() - 24 * 3600000).toISOString();
      const para = f.destino === 'SISTEMAS' ? sistemas : correoDe(db, f.creoClave);
      if (!para) { cerrar(f.id, 'OMITIDO', 'sin_correo'); r.omitidos++; continue; }
      if (db.prepare("SELECT COUNT(*) n FROM soporte_correos WHERE estado IN ('ENVIADO','INCIERTO') AND ultimoAt >= ?").get(desde).n >= TOPE_DIA) {
        const primero = !db.prepare("SELECT 1 FROM soporte_correos WHERE error = 'tope_del_dia' AND ultimoAt >= ?").get(desde);
        cerrar(f.id, 'OMITIDO', 'tope_del_dia'); r.omitidos++;
        if (primero) avisar(f, 'se llegó al máximo de ' + TOPE_DIA + ' correos en 24 horas; los siguientes no salen (la campana sigue igual)');
        continue;
      }
      // Se marca antes de enviarlo: si el proceso se cae a mitad, no se repite.
      if (db.prepare("UPDATE soporte_correos SET estado = 'ENVIANDO', intentos = intentos + 1, ultimoAt = ? WHERE id = ? AND estado = 'PENDIENTE'").run(reloj().toISOString(), f.id).changes !== 1) continue;
      try {
        cliente = cliente || o.cliente || clienteSes(process.env);
        await _enviar(cliente, de, para, armar(f));
        cerrar(f.id, 'ENVIADO'); r.enviados++;
      } catch (e) {
        const x = claseDeFalla(e), espera = ESPERAS_MIN[f.intentos];
        if (x.que === 'REINTENTAR' && espera) {
          db.prepare("UPDATE soporte_correos SET estado = 'PENDIENTE', error = ?, proximo = ? WHERE id = ?").run(x.codigo, new Date(reloj().getTime() + espera * 60000).toISOString(), f.id); r.porReintentar++;
        } else {
          const incierto = x.que === 'INCIERTO';
          cerrar(f.id, incierto ? 'INCIERTO' : 'ERROR', x.codigo); r.fallidos++;
          avisar(f, 'el aviso por correo ' + quien + (incierto ? ' quizá no salió; no se repite' : ' no salió') + ' (' + x.codigo + '). La solicitud está guardada');
        }
      }
    }
    return r;
  } finally { enCurso = false; }
}
// Lo que estaba saliendo cuando se detuvo el servidor: no se sabe si salió, así que no se repite.
function recuperar(db) { return db.prepare("UPDATE soporte_correos SET estado = 'INCIERTO', error = 'reinicio' WHERE estado = 'ENVIANDO'").run().changes; }

function iniciar(db, deps) {
  const d = deps || {}, vuelta = () => procesar(db, d).catch((e) => console.error('[soporte-correo] error en la vuelta: ' + ((e && (e.code || e.name)) || 'error')));
  try { recuperar(db); } catch (e) { console.error('[soporte-correo] no se pudo revisar lo que quedó a medias'); }
  vuelta();
  const t = setInterval(vuelta, d.cadaMs || CADA_MS);
  t.unref();
  return { detener: () => clearInterval(t) };
}

module.exports = { crearTablas, activo, refrescar, encolar, correoDe, armar, claseDeFalla, procesar, recuperar, iniciar, clienteSes, PARAMETROS, ENLACE, TOPE_DIA, ESPERAS_MIN };
