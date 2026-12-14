// contrasenas.js — un solo lugar para el hash de contrasenas (bcrypt).
//
// Costo 12 (pedido del usuario, 05/12/2026): cada contrasena nueva o cambiada
// se guarda con costo 12, y las que tienen otro costo (las de antes, 10) se
// re-hashean solas cuando la persona inicia sesion bien: nadie tiene que
// poner una contrasena nueva. En las pruebas se usa 10 para no volver lenta
// la suite; la prueba de esta fase confirma que produccion usa 12.
//
// bcrypt solo mira los primeros 72 bytes: una contrasena mas larga se
// rechaza al crearla o cambiarla (validation.js), con un mensaje claro.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const config = require('./config');

const COSTO_PRODUCCION = 12;
const COSTO = config.isTest ? 10 : COSTO_PRODUCCION;
const BYTES_MAX = 72;

function hashContrasena(texto) {
  return bcrypt.hash(texto, COSTO);
}

function hashContrasenaSync(texto) {
  return bcrypt.hashSync(texto, COSTO);
}

// El costo de un hash bcrypt ($2a$/$2b$/$2y$ + 2 digitos), o null si no lo es.
function costoDe(hash) {
  const m = /^\$2[aby]\$(\d{2})\$/.exec(typeof hash === 'string' ? hash : '');
  return m ? Number(m[1]) : null;
}

// true si el hash guardado tiene un costo distinto del actual (mas bajo, o mas
// alto si algun dia se baja el costo). Un hash que no se puede leer no se toca.
function necesitaRehash(hash) {
  const c = costoDe(hash);
  return c !== null && c !== COSTO;
}

// ── Mismo tiempo para todo intento fallido (Fase 72, hallazgo N1) ──────────
// Un usuario que no existe se compara contra un hash de mentira con el costo
// actual (12). Mientras una cuenta siga con su hash viejo (10), una contrasena
// incorrecta tardaria la cuarta parte y delataria que la cuenta existe. Para
// evitarlo, al fallar se completa el trabajo que falta con comparaciones de
// mentira de costo k, k+1, ..., COSTO-1: 2^k + (2^k + ... + 2^(COSTO-1)) = 2^COSTO,
// el mismo trabajo que una comparacion con el costo actual.
const dummies = new Map();
function dummyDeCosto(costo) {
  if (!dummies.has(costo)) dummies.set(costo, bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), costo));
  return dummies.get(costo);
}

function costosDeRelleno(costoGuardado) {
  const fuera = [];
  if (!Number.isInteger(costoGuardado)) return fuera;
  for (let c = costoGuardado; c < COSTO; c++) fuera.push(c);
  return fuera;
}

// Compara y, si falla con un hash de costo menor, completa el tiempo.
async function compararIgualandoTiempo(texto, hash) {
  const ok = await bcrypt.compare(texto, hash);
  if (!ok) {
    for (const c of costosDeRelleno(costoDe(hash))) await bcrypt.compare(texto, dummyDeCosto(c));
  }
  return ok;
}

// Usuario que no existe: el mismo trabajo que una comparacion real, siempre false.
async function compararSinUsuario(texto) {
  await bcrypt.compare(texto, dummyDeCosto(COSTO));
  return false;
}

// ── Cuanto tarda bcrypt en ESTE servidor ──────────────────────────────────
// Va al log del servidor (revisión S9, 14/12/2026: ya no sale en /api/health, que es público): la mediana de 5 hashes con el costo
// actual, con la misma funcion asincrona que usa el inicio de sesion, medida
// 90 s despues de arrancar (cuando ya termino el precalentado de opciones,
// que si no se intercalaria y la inflaria); bcrypt.muestras trae las 5.
// No escribe nada.
const medida = { costo: COSTO, ms: null, muestras: [] };

async function medirCosto(veces = 5) {
  const tiempos = [];
  for (let i = 0; i < veces; i++) {
    const t0 = process.hrtime.bigint();
    await bcrypt.hash(crypto.randomBytes(16).toString('hex'), COSTO);
    tiempos.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  medida.muestras = tiempos.map((t) => Math.round(t));
  const orden = [...tiempos].sort((a, b) => a - b);
  medida.ms = Math.round(orden[Math.floor(orden.length / 2)]);
  return medida.ms;
}

if (!config.isTest) {
  // Los de mentira se crean al arrancar (no en el primer intento fallido,
  // que tardaria de mas): el del costo actual y los del relleno de 10 en adelante.
  for (let c = Math.min(10, COSTO); c <= COSTO; c++) dummyDeCosto(c);
  setTimeout(() => {
    medirCosto(5).then((ms) => console.log('[contrasenas] bcrypt costo ' + COSTO + ': ' + ms + ' ms (mediana de 5)')).catch((e) => console.error('[contrasenas] no se pudo medir bcrypt:', e.message));
  }, 90000).unref();
}

module.exports = {
  COSTO,
  COSTO_PRODUCCION,
  BYTES_MAX,
  medida,
  hashContrasena,
  hashContrasenaSync,
  necesitaRehash,
  costosDeRelleno,
  compararIgualandoTiempo,
  compararSinUsuario,
  medirCosto,
};
