// routes/auth.js — Login. Extraido de server.js (Radiografia InConexion, #3):
// solo se movio el cableado HTTP, sin tocar ninguna regla de negocio.
const express = require('express');
const bcrypt = require('bcryptjs');
const { hashContrasena, necesitaRehash, compararIgualandoTiempo, compararSinUsuario } = require('../contrasenas');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const config = require('../config');
const db = require('../db');
const { signToken, tokenDeLaSesion, requireActor, revocarToken, sesionEnTope, inicioDeSesion, permisosDeCuenta } = require('../auth');
const { PASE_SEGUNDOS, crearPase, usarPase } = require('../pase-recarga');
const { validate, schemas } = require('../validation');
const { fechaLimitesAhoraColombiaStr } = require('../fecha-limites');
const {
  wrap,
  logEvent,
  summarizeUserAgent,
  toPublicUser,
  MASTER_ADMIN_USER,
  MASTER_ADMIN_PASSWORD_HASH,
} = require('./shared');

const router = express.Router();

// Fase 72 (hallazgo N1): antes, un login con un `user` que NO existe
// respondia 401 de inmediato (sin bcrypt.compare), mientras que un `user`
// que si existe pero con password incorrecta si hacia el bcrypt.compare
// (mas lento). Eso deja un canal de tiempo: alguien con acceso de red
// preciso podria inferir que usuarios existen midiendo cuanto tarda cada
// intento. Se compara contra un hash dummy (nunca contra una password real,
// solo sirve para igualar el tiempo). Desde el 05/12/2026 eso vive en
// contrasenas.js (compararSinUsuario / compararIgualandoTiempo): con costo 12,
// una cuenta que aun tiene su hash viejo (10) tarda lo mismo al fallar.

// Fase 130 (Parte 7, hallazgo real: "demasiados intentos" bloqueaba a toda
// una oficina por el error de UNA sola persona, porque la llave era solo
// la IP): ahora la llave es IP + usuario INTENTADO (el que viene en el
// body, nunca uno ya resuelto en BD -- este middleware corre ANTES de
// validate()/el handler, asi que toma el texto crudo tal cual llego).
// Alguien que se equivoca de contrasena en SU cuenta ya no frena a nadie
// mas de su oficina, y un intento contra un usuario que ni existe cuenta
// aparte de un intento contra uno real. Sigue penalizando SOLO fallidos
// (skipSuccessfulRequests) -- un login correcto nunca cuenta.
function claveLoginPorIpYUsuario(req) {
  const usuarioIntentado = typeof req.body?.user === 'string' ? req.body.user.trim().toLowerCase().slice(0, 100) : '';
  // ipKeyGenerator (no req.ip crudo): normaliza IPv6 a su subred, igual que
  // el keyGenerator por defecto de la libreria -- evita el aviso
  // ERR_ERL_KEY_GEN_IPV6 (alguien podria variar su IPv6 dentro de la misma
  // subred para esquivar el limite si se compara el string tal cual).
  return `${ipKeyGenerator(req.ip)}:${usuarioIntentado}`;
}

// Mensaje claro de cuanto falta para reintentar (minutos, en vez del texto
// generico "en unos minutos" de antes) -- `req.rateLimit.resetTime` lo
// calcula express-rate-limit a partir de la ventana configurada.
function manejarLoginBloqueado(req, res, _next, options) {
  const resetTime = req.rateLimit && req.rateLimit.resetTime;
  const minutos = resetTime ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 60000)) : null;
  res.status(options.statusCode).json({
    error: minutos
      ? `Demasiados intentos. Intenta de nuevo en ${minutos} minuto${minutos === 1 ? '' : 's'}.`
      : 'Demasiados intentos. Intenta de nuevo en unos minutos.',
  });
}

const loginLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  max: config.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: claveLoginPorIpYUsuario,
  handler: manejarLoginBloqueado,
});

// Fase 178 (punto 6 de la auditoria de v1.72.1): loginLimiter cuenta por IP +
// usuario, asi que muchas IP contra UNA cuenta no tenian tope. Este segundo
// limite cuenta solo por el usuario intentado (fallidos, ventana mas larga).
// Responde el mismo 429 que el otro y, la primera vez que bloquea en la
// ventana, deja "LOGIN_BLOQUEADO" en el Historial (no uno por intento).
function usuarioIntentado(req) {
  return typeof req.body?.user === 'string' ? req.body.user.trim().toLowerCase().slice(0, 100) : '';
}
const loginLimiterPorUsuario = rateLimit({
  windowMs: config.loginRateLimit.usuarioWindowMs,
  max: config.loginRateLimit.usuarioMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `usuario:${usuarioIntentado(req)}`,
  // Fase 180 (pedido del usuario): el admin maestro no entra en este tope,
  // para que nadie pueda dejarlo fuera a proposito con 30 intentos. Solo el
  // nombre exacto (el login lo compara asi); sigue con el limite por IP +
  // usuario de loginLimiter.
  // Revisión de seguridad S7 (14/12/2026): tampoco desde una IP de confianza de esa cuenta (donde ya inició sesión con
  // éxito, ipDeConfianza): los intentos de otros desde IP nuevas ya no dejan al dueño fuera. Desde IP nuevas el tope
  // sigue igual (no se abre la fuerza bruta) y desde la suya sigue el límite por IP + usuario.
  skip: (req) => req.body?.user === MASTER_ADMIN_USER || ipDeConfianza(usuarioIntentado(req), req.ip),
  handler: (req, res, next, options) => {
    const rl = req.rateLimit || {};
    if (rl.used === rl.limit + 1) {
      registrarLogin(req, 'LOGIN_BLOQUEADO', { nombre: '-', user: usuarioIntentado(req), rol: '-' },
        `${rl.limit} intentos fallidos en ${Math.round(options.windowMs / 60000)} min: cuenta bloqueada para iniciar sesion hasta que pase la ventana`);
    }
    manejarLoginBloqueado(req, res, next, options);
  },
});

// Revisión de seguridad S6 (14/12/2026): «IP de confianza» de una cuenta = una IP desde la que esa cuenta inició
// sesión con éxito en los últimos LOGIN_IP_CONFIANZA_DIAS días (Historial, LOGIN_OK, que guarda la IP de cada
// inicio). Desde ahí el dueño no queda fuera por los intentos de otros.
// S7 (14/12/2026): se compara por red, con la misma normalización que el límite por IP (ipKeyGenerator: IPv4 tal
// cual, IPv6 por su subred /56). Si no, una IPv6 que cambia sola dentro de la misma red dejaba de ser de confianza.
function _redDe(ip) {
  try { return ipKeyGenerator(String(ip)); } catch (e) { return null; }
}
function ipDeConfianza(usuario, ip) {
  if (!usuario || !ip) return false;
  const red = _redDe(ip);
  if (!red) return false;
  const desde = Date.now() - config.loginRateLimit.confianzaDias * 24 * 3600 * 1000;
  const ips = db.prepare("SELECT DISTINCT ip FROM historial WHERE accion = 'LOGIN_OK' AND ts >= ? AND username = ? COLLATE NOCASE AND ip IS NOT NULL LIMIT 500").all(desde, usuario);
  return ips.some((f) => _redDe(f.ip) === red);
}

// Revisión de seguridad S6 (14/12/2026): el maestro no entra en el tope por usuario (Fase 180), así que desde muchas
// IP no tenía tope. Este cuenta sus intentos fallidos de TODAS las IP juntas, salvo los de sus IP de confianza (desde
// ahí sigue entrando aunque el tope esté lleno). El primer bloqueo de la ventana queda en el Historial.
const loginLimiterMaestro = rateLimit({
  windowMs: config.loginRateLimit.maestroWindowMs,
  max: config.loginRateLimit.maestroMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: () => 'maestro',
  skip: (req) => req.body?.user !== MASTER_ADMIN_USER || ipDeConfianza(MASTER_ADMIN_USER, req.ip),
  handler: (req, res, next, options) => {
    const rl = req.rateLimit || {};
    if (rl.used === rl.limit + 1) {
      registrarLogin(req, 'LOGIN_BLOQUEADO', { nombre: '-', user: MASTER_ADMIN_USER, rol: '-' },
        `${rl.limit} intentos fallidos del administrador maestro en ${Math.round(options.windowMs / 60000)} min desde IP nuevas: bloqueado hasta que pase la ventana, salvo desde las IP donde ya inició sesión`);
    }
    manejarLoginBloqueado(req, res, next, options);
  },
});

// Fase 113 (tema A): cada intento de login queda en el Historial (exitoso o
// fallido), visible SOLO para el administrador completo (ver
// routes/historial.js). El mensaje de error que recibe quien intenta
// iniciar sesion NUNCA cambia por esto -- sigue siendo el mismo texto
// generico de siempre para los 3 motivos (usuario no existe/contrasena
// incorrecta/suspendido); el motivo real solo se guarda en el registro que
// ve el admin, nunca se expone en la respuesta HTTP ni en el tiempo de
// respuesta (el N1 de la Fase 72 sigue intacto: logEvent es una insercion
// sincrona local, no agrega una espera perceptible).
function registrarLogin(req, accion, targetRow, detalle) {
  logEvent(accion, targetRow, 'Sistema (autenticacion)', detalle, {
    ip: req.ip,
    userAgent: summarizeUserAgent(req.get('user-agent')),
    fecha: fechaLimitesAhoraColombiaStr(),
  });
}

// Lo que recibe el navegador de quien entra: al iniciar sesión y al volver de «Recargar ahora».
const CUENTA_MAESTRO = Object.freeze({ id: null, nombre: 'Administrador', user: MASTER_ADMIN_USER, rol: 'ADMIN', isMasterAdmin: true });
function cuentaPropia(row) {
  const pub = toPublicUser(row);
  // Fase 283: el navegador recibe los permisos EFECTIVOS de la propia cuenta (SUPERVISOR: por supervisa_).
  // Fase 354: y con las sedes heredadas (Hospital La Maria), la misma regla que getActor.
  pub.perms = permisosDeCuenta(row.rol, pub.perms);
  return pub;
}

router.post(
  '/auth/login',
  loginLimiter,
  loginLimiterPorUsuario,
  loginLimiterMaestro, // S6
  validate(schemas.loginBody),
  wrap(async (req, res) => {
    const { user, password } = req.body;

    // Admin maestro: su hash vive SOLO en variables de entorno.
    if (user === MASTER_ADMIN_USER) {
      const ok = await compararIgualandoTiempo(password, MASTER_ADMIN_PASSWORD_HASH);
      if (!ok) {
        registrarLogin(req, 'LOGIN_FALLIDO', { nombre: '-', user, rol: '-' }, 'Contrasena incorrecta');
        return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
      }
      registrarLogin(req, 'LOGIN_OK', { nombre: 'Administrador', user: MASTER_ADMIN_USER, rol: 'ADMIN' }, '');
      return res.json({ token: signToken({ isMasterAdmin: true, rol: 'ADMIN' }), user: CUENTA_MAESTRO });
    }

    // Fase 310: el usuario se compara sin distinguir mayusculas (la contrasena SI las distingue).
    // Crear/renombrar rechaza un nombre que ya exista con otras mayusculas, asi que hay a lo sumo uno.
    const row = db.prepare('SELECT * FROM users WHERE user = ? COLLATE NOCASE ORDER BY id LIMIT 1').get(user);
    if (!row) {
      await compararSinUsuario(password);
      registrarLogin(req, 'LOGIN_FALLIDO', { nombre: '-', user, rol: '-' }, 'Usuario no existe');
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }
    const ok = await compararIgualandoTiempo(password, row.password_hash);
    if (!ok) {
      registrarLogin(req, 'LOGIN_FALLIDO', row, 'Contrasena incorrecta');
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }
    if (!row.active) {
      // Fase 151: mismo 401 generico que una contrasena incorrecta -- un 403
      // distinto confirmaba que la contrasena probada era la correcta. El
      // motivo real queda solo en el Historial.
      registrarLogin(req, 'LOGIN_FALLIDO', row, 'Usuario suspendido');
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    // 05/12/2026: si su hash tiene otro costo (las de antes, 10), se re-hashea
    // con el actual (12) ahora que tenemos la contrasena correcta. Sin pedirle
    // una nueva, sin tocar token_version (las sesiones abiertas siguen) y sin
    // cambiar nada mas; el WHERE con el hash viejo evita pisar un cambio de
    // contrasena que llegue al mismo tiempo. Si fallara, el inicio de sesion
    // sigue igual. El admin maestro no aplica (su hash vive en la configuracion).
    if (necesitaRehash(row.password_hash)) {
      try {
        const nuevo = await hashContrasena(password);
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?').run(nuevo, row.id, row.password_hash);
      } catch (e) {
        console.error('[auth] no se pudo actualizar el costo del hash:', e.message);
      }
    }

    const ahora = fechaLimitesAhoraColombiaStr();
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(ahora, row.id);
    registrarLogin(req, 'LOGIN_OK', row, '');

    const token = signToken({ isMasterAdmin: false, userId: row.id, rol: row.rol, tokenVersion: row.token_version });
    res.json({ token, user: cuentaPropia({ ...row, last_login_at: ahora }) });
  })
);

// Fase 113 (tema B): limite de intentos propio (nunca comparte contador con
// loginLimiter) para que este endpoint no sirva para adivinar la contrasena
// ACTUAL por fuerza bruta -- requiere ya estar autenticado, asi que el
// riesgo es menor que el login publico, pero igual se acota.
const changePasswordLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  max: config.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
});

// Fase 113 (tema B): "Cambiar mi contrasena", para cualquier usuario sobre
// si mismo (el admin maestro no tiene fila en `users` -- su contrasena vive
// en MASTER_ADMIN_PASSWORD_HASH, env var, y no se puede cambiar en caliente
// desde aqui). Al cambiar, se incrementa token_version: el propio token
// usado en esta peticion queda invalidado, por eso se firma y se devuelve
// uno NUEVO de una vez -- la sesion actual sigue abierta sin pedir login de
// nuevo (decision explicita, ver CLAUDE.md / reporte de la Fase 113), y
// cualquier OTRO token viejo de este usuario (otro dispositivo, una pestana
// vieja) deja de servir en su siguiente peticion.
router.put(
  '/auth/password',
  requireActor,
  changePasswordLimiter,
  validate(schemas.changeOwnPasswordBody),
  wrap(async (req, res) => {
    if (req.actor.isMasterAdmin) {
      return res.status(400).json({
        error: 'El administrador maestro no puede cambiar su contraseña desde aquí (vive en la configuración del servidor).',
      });
    }
    const { currentPassword, newPassword } = req.body;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.actor.id);
    if (!row) return res.status(401).json({ error: 'No autenticado' });

    const ok = await bcrypt.compare(currentPassword, row.password_hash);
    if (!ok) return res.status(401).json({ error: 'La contraseña actual no es correcta' });

    if (newPassword.toLowerCase() === row.user.toLowerCase()) {
      return res.status(400).json({ error: 'La nueva contraseña no puede ser igual al nombre de usuario' });
    }

    const hash = await hashContrasena(newPassword);
    // Fase 151: cambiarla tambien cumple el cambio obligatorio pendiente.
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1, debe_cambiar_password = 0 WHERE id = ?').run(hash, row.id);
    const actualizado = db.prepare('SELECT token_version FROM users WHERE id = ?').get(row.id);

    logEvent(
      'PASSWORD_PROPIA',
      row,
      'Sistema (autenticacion)',
      'Contrasena cambiada por el propio usuario',
      { fecha: fechaLimitesAhoraColombiaStr() }
    );

    const token = signToken({
      isMasterAdmin: false,
      userId: row.id,
      rol: row.rol,
      tokenVersion: actualizado.token_version,
    });
    res.json({ ok: true, token });
  })
);

// Fase CAL1 (bug de Calidad, 01/12/2026): renovar la sesión ANTES de que venza (el navegador lo pide solo con el
// formulario de monitoreo abierto y con actividad). Exige un token válido (no vencido, no revocado, con la versión de
// contraseña vigente, cuenta activa: requireActor); devuelve uno nuevo con los mismos datos y revoca el anterior.
// Nunca para una sesión «ver como» (solo lectura, 30 min fijos).
router.post(
  '/auth/renovar',
  requireActor,
  wrap((req, res) => {
    if (req.auth.verComo || req.auth.soloLectura) return res.status(403).json({ error: 'Una sesión «ver como» no se renueva' });
    const a = req.auth;
    // Revisión de seguridad S5 (14/12/2026): la sesión no se renueva sin fin. Pasado el tope desde el inicio de
    // sesión, 403 (no 401: el token actual sigue sirviendo hasta vencer, y al guardar se pide la contraseña).
    if (sesionEnTope(a)) {
      return res.status(403).json({ error: `La sesión llegó a su máximo de ${config.sesionMaxHoras} horas. Vuelve a iniciar sesión.`, codigo: 'SESION_MAXIMA' });
    }
    const desde = { authTime: inicioDeSesion(a) };
    const token = a.isMasterAdmin
      ? signToken({ isMasterAdmin: true, rol: 'ADMIN' }, desde)
      : signToken({ isMasterAdmin: false, userId: a.userId, rol: req.actor.rol, tokenVersion: a.tokenVersion }, desde);
    revocarToken(a);
    res.json({ token });
  })
);

// 31/12/2026 (pedido del usuario): «Recargar ahora» sin volver a escribir la contraseña (pase-recarga.js). La página pide un pase antes de recargarse y la
// nueva lo cambia por la MISMA sesión, con su misma hora de vencimiento. No es un ingreso: no cambia el «Último ingreso» ni queda como tal en el Historial.
// Con «Ver como» no hay pase (bloqueoSoloLecturaVerComo) ni con un cambio de contraseña pendiente (requireActor).
router.post('/auth/pase', requireActor, wrap((req, res) => {
  res.json({ pase: crearPase(req.auth), segundos: PASE_SEGUNDOS });
}));

// El pase viene en Authorization, donde va el token: ahí no queda en ningún registro (ni en el de la app ni en el de Caddy), y sin cuerpo que leer sigue
// en pie la regla de server.js de no leer el de quien no tiene sesión. Después, la puerta de siempre: requireActor revisa si la sesión se cerró o venció,
// y si la cuenta se suspendió, se borró o cambió de contraseña. Rol y permisos se leen de la base en ese momento.
function sesionDelPase(req, res, next) {
  const [esquema, pase] = String(req.headers.authorization || '').split(' ');
  const auth = esquema === 'Pase' && pase ? usarPase(pase) : null;
  if (!auth) return res.status(401).json({ error: 'No autenticado' });
  req.headers.authorization = 'Bearer ' + tokenDeLaSesion(auth);
  next();
}
router.post('/auth/retomar', sesionDelPase, requireActor, wrap((req, res) => {
  const row = req.actor.isMasterAdmin ? null : db.prepare('SELECT * FROM users WHERE id = ?').get(req.actor.id);
  res.json({ token: tokenDeLaSesion(req.auth), user: row ? cuentaPropia(row) : CUENTA_MAESTRO });
}));

// Fase 113 (tema A): "cierre de sesion, si existe ese flujo" -- antes no
// existia ningun endpoint de logout (JWT sin estado, el frontend solo
// limpiaba variables en memoria). Se agrega este endpoint minimo SOLO para
// poder registrarlo en el Historial; no revoca el token (eso ya lo cubre
// token_version al cambiar la contrasena, ver Fase 113 tema B) -- el token
// sigue siendo valido hasta su expiracion natural, igual que cualquier JWT
// sin estado, pero el cierre de sesion queda anotado para auditoria.
router.post(
  '/auth/logout',
  requireActor,
  wrap((req, res) => {
    const targetRow = req.actor.isMasterAdmin
      ? { nombre: 'Administrador', user: MASTER_ADMIN_USER, rol: 'ADMIN' }
      : req.actor;
    registrarLogin(req, 'LOGOUT', targetRow, '');
    // Fase 151: el token de esta sesion deja de servir de inmediato (las
    // sesiones del mismo usuario en otros equipos siguen abiertas).
    revocarToken(req.auth);
    res.json({ ok: true });
  })
);

module.exports = router;
