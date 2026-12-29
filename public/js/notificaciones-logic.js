// notificaciones-logic.js — 29/12/2026 (pedido del usuario): cuándo suena una notificación. Reglas puras, sin pantalla ni
// audio (las usa notificaciones.js); global en el navegador, require() en Node para las pruebas.
//
// Cada fuente (tickets, monitoreos…) manda cuántas hay sin ver y el número de la más nueva (`ultimo`). Con ese número:
//   - lo que ya estaba al entrar no suena: la primera consulta solo sirve de punto de partida;
//   - lo ya leído no suena: el servidor solo cuenta lo que falta por ver;
//   - si llegan varias juntas, suena una sola vez;
//   - con varias pestañas de SinCo, suena en una: las pestañas del mismo usuario comparten qué fue lo último que sonó.
'use strict';

var NOTIF_SEPARACION_MS = 5000; // dos notificaciones a menos de esto son «varias juntas»: un solo sonido

function notifNumero(v) {
  if (v === null || v === undefined || v === '') return null;
  var n = Number(v);
  return isFinite(n) && n >= 0 ? n : null;
}

// Lo que trajo una consulta contra la más nueva que esta pestaña ya conocía (null = es la primera consulta desde que entró).
// Sin un número válido no cambia nada: ante la duda, no suena.
function notifEvaluar(conocido, ultimo) {
  var u = notifNumero(ultimo);
  if (u === null) return { conocido: conocido, nueva: false };
  if (conocido === null || conocido === undefined) return { conocido: u, nueva: false };
  return { conocido: Math.max(conocido, u), nueva: u > conocido };
}

// Memoria que comparten las pestañas del mismo usuario (localStorage): { t: hora del último sonido, ya: { fuente: la más nueva
// que ya sonó } }. Un texto dañado cuenta como memoria vacía.
function notifLeerMemoria(texto) {
  var m = null;
  try { m = JSON.parse(texto || 'null'); } catch (e) { m = null; }
  var ya = {};
  if (m && typeof m.ya === 'object' && m.ya) {
    Object.keys(m.ya).forEach(function (k) { var n = notifNumero(m.ya[k]); if (n !== null) ya[k] = n; });
  }
  return { t: (m && notifNumero(m.t)) || 0, ya: ya };
}

// ¿Suena en esta pestaña? Devuelve { suena, memoria } con lo que hay que guardar (null = nada). En silencio también se anota:
// así, al activar el sonido otra vez, no suena lo que llegó mientras tanto.
function notifDecidir(memoria, fuente, ultimo, ahora, activo) {
  if (memoria.ya[fuente] !== undefined && ultimo <= memoria.ya[fuente]) return { suena: false, memoria: null }; // ya sonó en otra
  var m = { t: memoria.t, ya: Object.assign({}, memoria.ya) };
  m.ya[fuente] = ultimo;
  var pasaron = ahora - memoria.t;
  var suena = !!activo && !(pasaron >= 0 && pasaron < NOTIF_SEPARACION_MS);
  if (suena) m.t = ahora;
  return { suena: suena, memoria: m };
}

// Primera consulta de una pestaña: si la memoria va más adelante que lo que hay hoy (por ejemplo, se restauró un respaldo y los
// números volvieron a empezar), se baja; si no, se deja: subirla callaría en otra pestaña algo que todavía no ha sonado.
function notifMemoriaAlEntrar(memoria, fuente, conocido) {
  if (conocido === null || memoria.ya[fuente] === undefined || memoria.ya[fuente] <= conocido) return null;
  var m = { t: memoria.t, ya: Object.assign({}, memoria.ya) };
  m.ya[fuente] = conocido;
  return m;
}

// ── Textos: solo cantidades, nunca un dato de un paciente, de un cliente ni de una campaña ──
function notifCantidad(n) { return n > 99 ? '99+' : String(n); }
function notifEtiqueta(total) {
  return 'Notificaciones: ' + (total > 0 ? total + (total === 1 ? ' nueva' : ' nuevas') : 'ninguna nueva');
}
function notifTextoTickets(n) { return n === 1 ? '1 ticket nuevo' : n + ' tickets nuevos'; }
function notifTextoMonitoreos(n) { return n === 1 ? '1 monitoreo nuevo de calidad' : n + ' monitoreos nuevos de calidad'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NOTIF_SEPARACION_MS: NOTIF_SEPARACION_MS, notifNumero: notifNumero, notifEvaluar: notifEvaluar, notifLeerMemoria: notifLeerMemoria,
    notifDecidir: notifDecidir, notifMemoriaAlEntrar: notifMemoriaAlEntrar, notifCantidad: notifCantidad, notifEtiqueta: notifEtiqueta,
    notifTextoTickets: notifTextoTickets, notifTextoMonitoreos: notifTextoMonitoreos,
  };
}
