// pase-recarga.js — 31/12/2026 (pedido del usuario): el pase de «Recargar ahora». La sesión vive solo en la memoria de la página, y recargar la cerraba.
// Para llevarla a la página nueva, la de antes pide un pase: un número al azar (256 bits) que sirve UNA vez, por PASE_SEGUNDOS y solo para esa sesión. Lo
// que queda unos segundos en el navegador es el pase, nunca la sesión.
//  - Aquí se guarda su huella (sha256), no el pase, y solo en la memoria del servidor: ni en la base, ni en los respaldos, ni en un registro.
//  - No alarga ni renueva: devuelve la misma sesión, con su misma hora de vencimiento (auth.js, tokenDeLaSesion).
//  - No decide si la sesión todavía vale: eso lo revisa requireActor, igual que en cualquier petición (routes/auth.js).
'use strict';
const crypto = require('crypto');

const PASE_SEGUNDOS = 30;
const pases = new Map(); // huella del pase -> { auth, vence }
const huella = (pase) => crypto.createHash('sha256').update(String(pase)).digest('hex');

// Uno por sesión: al pedir otro, el anterior deja de servir.
function crearPase(auth) {
  const ahora = Date.now();
  for (const [h, p] of pases) if (p.vence <= ahora || p.auth.jti === auth.jti) pases.delete(h);
  const pase = crypto.randomBytes(32).toString('base64url');
  pases.set(huella(pase), { auth, vence: ahora + PASE_SEGUNDOS * 1000 });
  return pase;
}

// Los datos de la sesión de ese pase, o null. Se gasta al presentarlo, aunque ya hubiera vencido.
function usarPase(pase) {
  const h = huella(pase);
  const p = pases.get(h);
  pases.delete(h);
  return p && p.vence > Date.now() ? p.auth : null;
}

module.exports = { PASE_SEGUNDOS, crearPase, usarPase };
