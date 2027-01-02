// routes/usuarios.js — CRUD de usuarios. Extraido de server.js (Radiografia
// InConexion, #3): solo se movio el cableado HTTP, sin tocar ninguna regla
// de negocio.
const express = require('express');
const { hashContrasena } = require('../contrasenas');
const db = require('../db');
const config = require('../config');
const { requireAuth, requirePermission, requireActor, isFullAdmin, can, esCampanaInterna, campaignAccess } = require('../auth');
const { esCuentaCliente } = require('../privacidad-cliente');
const { validate, schemas } = require('../validation');
const { ROLE_DEFAULT, versionCuenta, anotarCambio, cambioDesde } = require('../cuentas-version');
const { wrap, nowStr, logEvent, actorLabel, toPublicUser, MASTER_ADMIN_USER } = require('./shared');

const router = express.Router();

// Defaults de permisos ligados al rol (feedback de Edwin 2.1).
// El rol REPORTES es quien monta los datos que alimentan los dashboards, asi que
// siempre trae `cargarDatos: true` sin que nadie se lo asigne a mano — al crear
// el usuario y al cambiarle el rol a REPORTES.
function applyRolePermDefaults(rol, perms) {
  const p = perms && typeof perms === 'object' ? { ...perms } : {};
  if (rol === 'REPORTES') p.cargarDatos = true;
  // Fase 291 (revision del 07/11, #14): un SUPERVISOR carga bases solo de los clientes
  // que supervisa (auth.supervisorCarga), nunca con el permiso general de TODOS.
  if (rol === 'SUPERVISOR') p.cargarDatos = false;
  return p;
}

// Fase 102 (escalada de privilegios, hallazgo real): ADMIN/AUX_ADMIN son un
// LIMITE ESTRUCTURAL, no un permiso puntual -- ya existia esta regla en el
// frontend (dashRolesVisibles, public/js/dashboards-logic.js: "un Auxiliar
// Admin no puede tocar ADMIN/AUX_ADMIN") pero el servidor nunca la volvia a
// exigir: bastaba el permiso puntual `crearUsuarios`/`editarUsuarios` (que
// puede tener CUALQUIER rol, ese es el proposito de AUX_ADMIN) para crear o
// editar un usuario con `rol: 'ADMIN'`, incluido el propio actor. Ahora solo
// un admin completo (isFullAdmin) puede asignar/mantener esos 2 roles.
const ROLES_ESTRUCTURALES = ['ADMIN', 'AUX_ADMIN'];
function puedeAsignarRol(actor, rol) {
  return !ROLES_ESTRUCTURALES.includes(rol) || isFullAdmin(actor);
}

// Fase 151: los permisos de gestion de usuarios (ADMIN_ACTIONS en
// public/js/constants.js, mas isAdmin) solo los otorga o quita un
// administrador completo -- sin esto, quien puede crear/editar usuarios
// le daba a otra cuenta (o a una cuenta nueva propia) cualquiera de ellos.
// El resto de permisos (modulos, campanas, clientes, cargarDatos) sigue
// igual que antes.
const PERMS_GESTION = ['isAdmin', 'crearUsuarios', 'editarUsuarios', 'cambiarPassword', 'suspenderUsuarios', 'eliminarUsuarios', 'gestionPermisos'];
function permsGestionSinCambio(actor, nuevos, actuales) {
  if (isFullAdmin(actor)) return true;
  const n = nuevos || {};
  const a = actuales || {};
  return PERMS_GESTION.every((k) => (n[k] === true) === (a[k] === true));
}
const ERROR_PERMS_GESTION = 'Solo un administrador completo puede otorgar o quitar permisos de gestion de usuarios';

// Fase 222 (revision del 3-nov, H1): quien no es admin completo solo da
// acceso a clientes o campanas que el mismo tiene. Solo cuentan las llaves
// que pasan a true: si el usuario ya las tenia, no se bloquea (editar sin
// tocarlas sigue funcionando), y quitar acceso siempre se puede.
const RE_PERM_ACCESO = /^(cliente|campana|plantilla|supervisa)_/; // Fase 237: + plantilla_<id>; Fase 283: + supervisa_<C>
function accesosSinEscalar(actor, nuevos, actuales) {
  if (isFullAdmin(actor)) return true;
  const n = nuevos || {};
  const a = actuales || {};
  const propios = (actor && actor.perms) || {};
  // Fase 283: supervisa_<C> solo si quien lo da tiene acceso a ese cliente.
  const tieneCliente = (c) => propios['supervisa_' + c] === true || propios['cliente_' + c] === true || propios['campana_' + c] === true;
  return Object.keys(n).every((k) => !RE_PERM_ACCESO.test(k) || n[k] !== true || a[k] === true || propios[k] === true ||
    (k.indexOf('supervisa_') === 0 && tieneCliente(k.slice('supervisa_'.length))));
}
const ERROR_ACCESOS = 'Solo puedes dar acceso a clientes, campañas o plantillas a los que tú tienes acceso';

// Fase W1 (docs/plan-api-wolkvox.md, sec. 1.2): a una campaña interna (replica de pruebas
// de la API) no se le da acceso a nadie, ni siquiera desde el administrador: la ve solo el
// administrador completo. Rechaza cliente_/campana_/supervisa_ en true y asesorCampana.
const RE_PERM_CAMPANA = /^(cliente|campana|supervisa)_(.+)$/;
// Solo cuentan las llaves que PASAN a true (como accesosSinEscalar): una ya guardada no
// bloquea editar al usuario (y las funciones de acceso la ignoran igual).
function accesoACampanaInterna(perms, asesorCampana, actuales) {
  if (asesorCampana && esCampanaInterna(asesorCampana)) return true;
  const a = actuales || {};
  return Object.keys(perms || {}).some((k) => {
    const m = RE_PERM_CAMPANA.exec(k);
    return !!m && perms[k] === true && a[k] !== true && esCampanaInterna(m[2]);
  });
}
const ERROR_INTERNA = 'Esa campaña es interna (solo la ve el administrador): no se le puede dar acceso a ningún usuario';

// Revisión de seguridad S2 (14/12/2026): quien gestiona usuarios sin ser administrador completo solo trabaja con los
// roles que tiene delegados (role_<ROL>, la misma regla de la pantalla: canAccessRole en public/js/ui-core.js y la
// lista de users.js), nunca GESTION_HUMANA, SISTEMAS ni REPORTES, y solo da permisos que él mismo tiene. Antes el
// servidor solo cuidaba ADMIN/AUX_ADMIN, los permisos de gestión y los accesos a clientes: con la API se podía crear
// un GESTION_HUMANA o un SISTEMAS, o dar Gerencia, Inventario o cargarDatos sin tenerlos. Dos excepciones, porque van con el rol delegado: el módulo propio
// del rol (ROLE_DEFAULT, en cuentas-version.js; el mismo de public/js/constants.js) y cargar_<modulo> para quien tiene
// cargarDatos. Quitar permisos y editar sin tocarlos siguen funcionando (solo cuentan las llaves que pasan a true).
// Estos 3 roles dan acceso por sí solos (Talento humano, inventario de sistemas, tickets y carga de todos los
// clientes): delegarlos sería dar lo que el gestor no tiene. Solo el administrador completo (también para editarlos,
// cambiarles la contraseña, suspenderlos o borrarlos, como ADMIN y AUX_ADMIN).
const ROLES_SOLO_ADMIN = ['GESTION_HUMANA', 'SISTEMAS', 'REPORTES'];
function puedeGestionarRol(actor, rol) {
  if (isFullAdmin(actor)) return true;
  if (ROLES_ESTRUCTURALES.includes(rol) || ROLES_SOLO_ADMIN.includes(rol)) return false;
  return !!(actor && actor.perms && actor.perms['role_' + rol] === true);
}
function permisosSinEscalar(actor, rol, nuevos, actuales) {
  if (isFullAdmin(actor)) return true;
  const n = nuevos || {};
  const a = actuales || {};
  const propios = (actor && actor.perms) || {};
  return Object.keys(n).every((k) => {
    if (n[k] !== true || a[k] === true || propios[k] === true) return true;
    if (RE_PERM_ACCESO.test(k) || PERMS_GESTION.includes(k)) return true; // los revisan accesosSinEscalar y permsGestionSinCambio
    if (k === ROLE_DEFAULT[rol]) return true;
    return k.indexOf('cargar_') === 0 && propios.cargarDatos === true;
  });
}
const ERROR_ROL_DELEGADO = 'Solo puedes gestionar usuarios de los roles que tienes delegados (Gestión humana, Sistemas y Reportes, solo el administrador)';
const ERROR_PERMISOS_PROPIOS = 'Solo puedes dar permisos que tú mismo tienes';

// 28/12/2026: la campaña de un asesor (asesorCampana) sigue la regla de los accesos: quien gestiona usuarios sin ser administrador
// completo pone solo las campañas que él mismo tiene. El Auxiliar Admin no lleva campañas (su panel de permisos no las ofrece): sin
// ninguna marcada, asigna cualquiera, como siempre. La de la propia cuenta, igual que el rol y los permisos, la cambia otra persona.
function puedeAsignarCampana(actor, campana) {
  if (isFullAdmin(actor) || !campana || campaignAccess(actor, campana)) return true;
  const propios = (actor && actor.perms) || {};
  return actor.rol === 'AUX_ADMIN' && !Object.keys(propios).some((k) => RE_PERM_CAMPANA.test(k) && propios[k] === true);
}
const ERROR_CAMPANA_ASESOR = 'Solo puedes asignar un asesor a una campaña que tú tienes';

// Lo que cada quien ve de una cuenta, igual en la lista y en la respuesta de «esta cuenta cambió». La matriz de permisos solo la ve quien
// administra usuarios o permisos; «Último ingreso» (Fase 113), solo el administrador completo. Los demás ven de otro el nombre, el rol, el
// estado y la campaña (lo que usan los selects de asesor y de líder), y la `version` si pueden suspender o eliminar.
const veTodas = (actor) => isFullAdmin(actor) || ['gestionPermisos', 'crearUsuarios', 'editarUsuarios'].some((p) => can(actor, p));
function cuentaPara(actor, row) {
  const u = toPublicUser(row), version = versionCuenta(row);
  if (veTodas(actor)) return isFullAdmin(actor) ? { ...u, version } : { ...u, lastLogin: undefined, version };
  if (u.id === actor.id) return { ...u, perms: {}, lastLogin: undefined };
  const corta = { id: u.id, nombre: u.nombre, rol: u.rol, active: u.active, asesorCampana: u.asesorCampana, perms: {} };
  return can(actor, 'suspenderUsuarios') || can(actor, 'eliminarUsuarios') ? { ...corta, version } : corta;
}

// 2/1/2027 (punto 55): nadie cambia una cuenta que ya no es la que vio. Devuelve true si ya respondió. Va DESPUÉS de saber que quien pide puede
// manejar esa cuenta (la respuesta la trae como está ahora) y ANTES de mirar lo que manda, que se escribió viendo la de antes.
function noEsLaQueVio(req, res, row) {
  const vista = req.body.version;
  if (vista === versionCuenta(row)) return false;
  if (!vista) { // una página abierta desde antes de este cambio: no se sabe qué vio
    res.status(428).json({ error: 'Recarga la página y vuelve a hacer el cambio: quedó abierta desde antes de una actualización de SinCo. No se guardó nada.', codigo: 'SIN_VERSION' });
    return true;
  }
  const cambio = cambioDesde(row, vista);
  res.status(409).json({
    error: (cambio ? `${cambio.por} cambió esta cuenta ${cambio.cuando}` : 'Esta cuenta cambió desde que la abriste.') + ' No se guardó nada.', // «a. m.» ya trae su punto
    codigo: 'CUENTA_CAMBIADA', cambio, actual: cuentaPara(req.actor, row),
  });
  return true;
}

router.get(
  '/users',
  requireActor,
  wrap((req, res) => {
    // `?id=` trae una sola (2/1/2027: la ventana de editar la pide al abrirse), con las mismas reglas de la lista.
    const una = /^\d+$/.test(req.query.id || '') ? Number(req.query.id) : null;
    const rows = db.prepare('SELECT * FROM users WHERE ? IS NULL OR id = ? ORDER BY id').all(una, una);
    if (veTodas(req.actor)) return res.json(rows.map((r) => cuentaPara(req.actor, r)));
    // Fase 151: quien no administra usuarios recibe solo su propia fila y
    // los asesores de SUS campanas (lo unico que usa la interfaz fuera del
    // panel de administracion: la lista de asesores al registrar un
    // monitoreo) -- nunca la lista completa con usuarios de otros clientes.
    // La cuenta de un cliente, solo la suya (28/12/2026).
    const misCampanas = new Set(
      esCuentaCliente(req.actor) ? [] : Object.keys(req.actor.perms || {})
        .filter((k) => k.startsWith('campana_') && req.actor.perms[k] === true)
        .map((k) => k.slice('campana_'.length))
    );
    res.json(
      rows
        .filter((r) => r.id === req.actor.id || (r.rol === 'ASESOR' && r.asesorCampana && misCampanas.has(r.asesorCampana)))
        .map((r) => cuentaPara(req.actor, r))
    );
  })
);

router.post(
  '/users',
  requireAuth,
  requirePermission('crearUsuarios'),
  validate(schemas.createUserBody),
  wrap(async (req, res) => {
    const { nombre, user, password, rol, perms, asesorCampana } = req.body;
    if (String(user).toLowerCase() === String(MASTER_ADMIN_USER).toLowerCase()) return res.status(400).json({ error: 'Nombre de usuario reservado' }); // Fase 310: sin distinguir mayusculas
    if (!puedeAsignarRol(req.actor, rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede crear un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    if (!permsGestionSinCambio(req.actor, perms, {})) return res.status(403).json({ error: ERROR_PERMS_GESTION });
    if (!accesosSinEscalar(req.actor, perms, {})) return res.status(403).json({ error: ERROR_ACCESOS });
    if (!permisosSinEscalar(req.actor, rol, perms, {})) return res.status(403).json({ error: ERROR_PERMISOS_PROPIOS }); // S2
    if (accesoACampanaInterna(perms, asesorCampana, {})) return res.status(400).json({ error: ERROR_INTERNA }); // Fase W1
    if (!puedeAsignarCampana(req.actor, asesorCampana)) return res.status(403).json({ error: ERROR_CAMPANA_ASESOR });
    const exists = db.prepare('SELECT id FROM users WHERE user = ? COLLATE NOCASE').get(user); // Fase 310: sin distinguir mayusculas
    if (exists) return res.status(409).json({ error: 'Ese usuario ya existe' });

    const hash = await hashContrasena(password);
    const info = db
      .prepare(
        // Fase 151: contrasena puesta por otra persona -> cambio obligatorio al entrar.
        `INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password)
         VALUES (?,?,?,1,?,?,?,?,1)`
      )
      .run(nombre, user, rol, hash, JSON.stringify(applyRolePermDefaults(rol, perms)), asesorCampana || null, nowStr());
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    logEvent('CREADO', row, actorLabel(req.actor), `Rol: ${rol}`);
    res.status(201).json(cuentaPara(req.actor, row));
  })
);

router.put(
  '/users/:id',
  requireAuth,
  requirePermission('editarUsuarios'),
  validate(schemas.idParamSchema, 'params'),
  validate(schemas.updateUserBody),
  wrap(async (req, res) => {
    const id = req.params.id;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });

    // Fase 151: mismo limite que PUT /users/:id/password -- una cuenta
    // ADMIN/AUX_ADMIN solo la edita un administrador completo (cualquier
    // campo: contrasena, usuario, nombre, permisos).
    if (!puedeAsignarRol(req.actor, row.rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede editar un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, row.rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    if (noEsLaQueVio(req, res, row)) return; // 2/1/2027
    const { nombre, user, rol, password, perms, asesorCampana } = req.body;
    if (user && String(user).toLowerCase() === String(MASTER_ADMIN_USER).toLowerCase()) return res.status(400).json({ error: 'Nombre de usuario reservado' }); // Fase 310
    const repetido = () => !!user && !!db.prepare('SELECT id FROM users WHERE user = ? COLLATE NOCASE AND id != ?').get(user, id); // Fase 310
    if (repetido()) return res.status(409).json({ error: 'Ese usuario ya existe' });
    if (rol !== undefined) {
      // Nadie cambia su propio rol por esta via -- ni siquiera un admin
      // completo (evita un auto-bloqueo o una auto-escalada sin que otra
      // persona lo revise). req.actor.id es null para el admin maestro, que
      // nunca tiene fila propia en `users`, asi que esta comparacion nunca
      // le aplica a el.
      if (req.actor.id != null && req.actor.id === id) {
        return res.status(403).json({ error: 'No puedes cambiar tu propio rol' });
      }
      if (!puedeAsignarRol(req.actor, rol)) {
        return res.status(403).json({ error: 'Solo un administrador completo puede asignar el rol ADMIN o AUX_ADMIN' });
      }
      if (!puedeGestionarRol(req.actor, rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    }
    // Fase 102 (seguridad, hallazgo real): mismo principio que el bloqueo de
    // rol de arriba, pero para `perms` -- sin esto, cualquier actor con el
    // permiso puntual `editarUsuarios` podia editarse A SI MISMO sin tocar
    // `rol` y otorgarse cualquier otro permiso (crearUsuarios, cambiarPassword,
    // suspenderUsuarios, eliminarUsuarios, gestionPermisos, acceso a
    // cualquier campana_X/cliente_X), un camino de escalada identico en
    // efecto practico a volverse ADMIN, sin pasar nunca por `puedeAsignarRol`.
    if (perms !== undefined && req.actor.id != null && req.actor.id === id) {
      return res.status(403).json({ error: 'No puedes cambiar tus propios permisos' });
    }
    if (perms !== undefined && !permsGestionSinCambio(req.actor, perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_PERMS_GESTION });
    }
    if (perms !== undefined && !accesosSinEscalar(req.actor, perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_ACCESOS });
    }
    if (perms !== undefined && !permisosSinEscalar(req.actor, rol ?? row.rol, perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_PERMISOS_PROPIOS }); // S2
    }
    if (accesoACampanaInterna(perms, asesorCampana, JSON.parse(row.perms || '{}'))) return res.status(400).json({ error: ERROR_INTERNA }); // Fase W1
    // 28/12/2026: una contraseña nueva pide el mismo permiso que PUT /users/:id/password; el administrador completo, como siempre.
    if (password && !can(req.actor, 'cambiarPassword')) return res.status(403).json({ error: 'No tienes permiso para cambiar contraseñas. Deja ese campo en blanco para guardar lo demás.' });
    if (asesorCampana !== undefined && (asesorCampana || null) !== (row.asesorCampana || null) && !isFullAdmin(req.actor)) {
      if (req.actor.id === id) return res.status(403).json({ error: 'No puedes cambiar tu propia campaña' });
      if (!puedeAsignarCampana(req.actor, asesorCampana)) return res.status(403).json({ error: ERROR_CAMPANA_ASESOR });
    }

    let newHash = row.password_hash;
    if (password) {
      newHash = await hashContrasena(password);
      // 2/1/2027: cifrar toma un momento, y mientras tanto otro administrador pudo guardar. Se vuelve a mirar; de aquí a la escritura no hay más esperas.
      const ahora = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!ahora) return res.status(404).json({ error: 'Usuario no encontrado' });
      if (noEsLaQueVio(req, res, ahora)) return;
      if (repetido()) return res.status(409).json({ error: 'Ese usuario ya existe' });
    }
    const effectiveRol = rol ?? row.rol;
    const basePerms = perms ?? JSON.parse(row.perms || '{}');
    db.prepare(
      // Fase 151: una contrasena nueva tambien cierra las sesiones abiertas
      // de esa cuenta (igual que PUT /users/:id/password).
      `UPDATE users SET nombre=?, user=?, rol=?, password_hash=?, perms=?, asesorCampana=?,
         token_version = token_version + ?, debe_cambiar_password = MAX(debe_cambiar_password, ?) WHERE id=?`
    ).run(
      nombre ?? row.nombre,
      user ?? row.user,
      effectiveRol,
      newHash,
      JSON.stringify(applyRolePermDefaults(effectiveRol, basePerms)),
      asesorCampana ?? row.asesorCampana,
      password ? 1 : 0,
      password && req.actor.id !== id ? 1 : 0,
      id
    );
    const updated = anotarCambio(db, row, req.actor, !!password);
    logEvent('EDITADO', updated, actorLabel(req.actor), 'Datos actualizados');
    if (password) logEvent('PASSWORD', updated, actorLabel(req.actor), 'Contrasena cambiada'); // que cambió, quién y cuándo; nunca cuál es
    res.json(cuentaPara(req.actor, updated));
  })
);

router.put(
  '/users/:id/password',
  requireAuth,
  requirePermission('cambiarPassword'),
  validate(schemas.idParamSchema, 'params'),
  validate(schemas.changePasswordBody),
  wrap(async (req, res) => {
    const id = req.params.id;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });
    // Fase 102 (seguridad, hallazgo real): mismo limite que ya existia para
    // crear/editar (puedeAsignarRol) -- sin esto, cualquier actor con SOLO el
    // permiso puntual `cambiarPassword` (asignable a cualquier rol) podia
    // resetear la contrasena de un ADMIN/AUX_ADMIN existente e iniciar sesion
    // como esa cuenta, sin pasar nunca por el chequeo de rol.
    if (!puedeAsignarRol(req.actor, row.rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede cambiar la contrasena de un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, row.rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    const hash = await hashContrasena(req.body.password);
    if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(id)) return res.status(404).json({ error: 'Usuario no encontrado' }); // la borraron mientras se cifraba
    // Fase 113 (tema B): un reseteo de admin tambien invalida los tokens ya
    // emitidos de ese usuario -- igual que el cambio de contrasena propio
    // (routes/auth.js), solo que aqui quien cambia la contrasena NO es quien
    // queda con la sesion abierta, asi que no hay un token nuevo que devolver:
    // la proxima peticion de ESE usuario con su token viejo simplemente deja
    // de servir (401 generico), como cualquier sesion vencida.
    // Fase 151: contrasena puesta por otra persona -> cambio obligatorio al entrar.
    const debeCambiar = req.actor.id !== id ? 1 : 0;
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1, debe_cambiar_password = MAX(debe_cambiar_password, ?) WHERE id = ?').run(hash, debeCambiar, id);
    logEvent('PASSWORD', row, actorLabel(req.actor), 'Contrasena cambiada');
    // No pide versión: pone una contraseña nueva a propósito y no toca nada más. Sí cuenta como cambio para quien tenga la cuenta abierta. Como no se
    // comparó, devuelve la cuenta entera y no solo la versión: una versión nueva con permisos viejos en la pantalla dejaría pisar a otra persona.
    res.json({ ok: true, cuenta: cuentaPara(req.actor, anotarCambio(db, row, req.actor, true)) });
  })
);

router.put(
  '/users/:id/active',
  requireAuth,
  requirePermission('suspenderUsuarios'),
  validate(schemas.idParamSchema, 'params'),
  validate(schemas.versionCuentaBody),
  wrap((req, res) => {
    const id = req.params.id;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });
    // Fase 151: mismo limite estructural que crear/editar/contrasena, y
    // nadie se suspende a si mismo (evita un auto-bloqueo).
    if (req.actor.id != null && req.actor.id === id) {
      return res.status(403).json({ error: 'No puedes suspenderte a ti mismo' });
    }
    if (!puedeAsignarRol(req.actor, row.rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede suspender o activar un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, row.rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    if (noEsLaQueVio(req, res, row)) return; // 2/1/2027: con dos personas suspendiendo a la vez, la segunda la volvía a activar
    const newActive = row.active ? 0 : 1;
    // Fase 151: en produccion, una cuenta de ejemplo con su contrasena
    // publica (suspendida por la red de la Fase 110) no se reactiva hasta
    // que se le ponga otra contrasena.
    if (newActive === 1 && config.isProduction && db.tieneContrasenaDeEjemplo(row)) {
      return res.status(409).json({ error: 'Esta cuenta tiene una contrasena de ejemplo. Cambiala antes de reactivarla.' });
    }
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(newActive, id);
    logEvent(newActive ? 'ACTIVADO' : 'SUSPENDIDO', row, actorLabel(req.actor), '');
    res.json({ ok: true, active: !!newActive, version: versionCuenta(anotarCambio(db, row, req.actor)) });
  })
);

router.put(
  '/users/:id/perms',
  requireAuth,
  requirePermission('gestionPermisos'),
  validate(schemas.idParamSchema, 'params'),
  validate(schemas.updatePermsBody),
  wrap((req, res) => {
    const id = req.params.id;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });
    // Fase 102 (seguridad, hallazgo real): mismo bloqueo de auto-edicion que
    // PUT /users/:id -- sin esto, cualquier actor con el permiso puntual
    // `gestionPermisos` (asignable a cualquier rol) podia otorgarse A SI
    // MISMO cualquier otro permiso de la plataforma.
    if (req.actor.id != null && req.actor.id === id) {
      return res.status(403).json({ error: 'No puedes cambiar tus propios permisos' });
    }
    // Fase 151: mismo limite estructural y de permisos de gestion que PUT /users/:id.
    if (!puedeAsignarRol(req.actor, row.rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede cambiar los permisos de un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, row.rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    if (noEsLaQueVio(req, res, row)) return; // 2/1/2027
    if (!permsGestionSinCambio(req.actor, req.body.perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_PERMS_GESTION });
    }
    if (!accesosSinEscalar(req.actor, req.body.perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_ACCESOS });
    }
    if (!permisosSinEscalar(req.actor, row.rol, req.body.perms, JSON.parse(row.perms || '{}'))) {
      return res.status(403).json({ error: ERROR_PERMISOS_PROPIOS }); // S2
    }
    if (accesoACampanaInterna(req.body.perms, null, JSON.parse(row.perms || '{}'))) return res.status(400).json({ error: ERROR_INTERNA }); // Fase W1

    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify(applyRolePermDefaults(row.rol, req.body.perms)), id); // Fase 291
    logEvent('PERMISOS', row, actorLabel(req.actor), 'Permisos actualizados');
    res.json({ ok: true, version: versionCuenta(anotarCambio(db, row, req.actor)) });
  })
);

router.delete(
  '/users/:id',
  requireAuth,
  requirePermission('eliminarUsuarios'),
  validate(schemas.idParamSchema, 'params'),
  validate(schemas.versionCuentaBody),
  wrap((req, res) => {
    const id = req.params.id;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });
    // Fase 151: mismo limite estructural; nadie se elimina a si mismo.
    if (req.actor.id != null && req.actor.id === id) {
      return res.status(403).json({ error: 'No puedes eliminarte a ti mismo' });
    }
    if (!puedeAsignarRol(req.actor, row.rol)) {
      return res.status(403).json({ error: 'Solo un administrador completo puede eliminar un usuario ADMIN o AUX_ADMIN' });
    }
    if (!puedeGestionarRol(req.actor, row.rol)) return res.status(403).json({ error: ERROR_ROL_DELEGADO }); // S2
    if (noEsLaQueVio(req, res, row)) return; // 2/1/2027: no se elimina una cuenta que ya no es la que se vio
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    logEvent('ELIMINADO', row, actorLabel(req.actor), '');
    res.json({ ok: true });
  })
);

router.ROLE_DEFAULT = ROLE_DEFAULT; // S2: para la prueba que lo compara con public/js/constants.js
module.exports = router;
