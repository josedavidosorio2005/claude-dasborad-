// fase118-matriz-acceso.test.js — Fase 118, Parte 2A: matriz de acceso
// EJECUTADA, no leida.
//
// 1) Inventaria TODAS las rutas reales montadas en el router de Express
//    (createApp()._router / .router, recorrido programatico -- nunca a
//    mano) y exige que cada una tenga una politica declarada en POLITICA
//    mas abajo: una ruta nueva sin entrada ahi hace fallar esta prueba
//    (verSinPolitica()).
// 2) Para cada ruta GET (la mayoria, y la superficie real de fuga de
//    datos), ejecuta la peticion real contra los 10 roles de seed:demo
//    (mas ADMIN) -- cada uno sembrado con acceso SOLO a la campana/cliente
//    'ORLANT' via seedUsers() de scripts/seed-demo-lib/users.js -- y
//    compara el status real contra la politica declarada, incluyendo
//    'MOBILIZE' como campana/cliente AJENA (debe bloquear a cualquiera que
//    no sea ADMIN).
// 3) Para las escrituras, cubre con body valido (ver validation.js) los
//    casos de mayor riesgo: las 3 escaladas CRITICAS de la Fase 102
//    (usuarios/permisos), el limite canEvaluateCampaign/canManageMonitoreos
//    de Calidad, y el limite can(actor,'Modulo') de Inventario/Gerencia/
//    GestionHumana. Las 7 familias de endpoints de carga masiva (Trafico x2,
//    Agendas, Tipificacion, Inasistencia, Efectividad x2) usan esquemas Zod
//    de fila con muchas columnas obligatorias (ver server/validation.js:
//    traficoFilaSchema, agendasFilaArraySchema, tipificacionFilaArraySchema,
//    inasistenciaFilaArraySchema, efectividad*FilaArraySchema) -- esta
//    prueba NO arma un body valido completo para esas (quedaria como un
//    segundo proyecto de pruebas en si mismo); en vez de eso confirma por
//    LECTURA DE CODIGO (ver docs/auditoria-seguridad-fase102.md y el grep
//    citado en el reporte de la Fase 118) que las 7 siguen el mismo patron
//    `canLoadData(req.actor)` + `campaignAccess(req.actor, body.campana)`
//    ya verificado DINAMICAMENTE aqui en /monitoreos, /inventario/items,
//    /gerencia/kpis y /gh/personal -- marcado explicito, no se reporta como
//    "verificado" con el mismo peso que el resto de esta matriz.
'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

function setEnvDefault(key, value) {
  if (process.env[key] === undefined || process.env[key] === '') process.env[key] = value;
}
const tmpDb = path.join(os.tmpdir(), `inconexion-test-matriz-${process.pid}-${crypto.randomBytes(6).toString('hex')}.db`);
setEnvDefault('NODE_ENV', 'test');
setEnvDefault('JWT_SECRET', crypto.randomBytes(48).toString('hex'));
setEnvDefault('JWT_EXPIRES_IN', '1h');
setEnvDefault('MASTER_ADMIN_USER', 'admin');
const MASTER_PASSWORD = 'MasterMatriz#2026';
setEnvDefault('MASTER_ADMIN_PASSWORD_HASH', bcrypt.hashSync(MASTER_PASSWORD, 10));
setEnvDefault('DB_PATH', tmpDb);
setEnvDefault('TRUST_PROXY', 'false');
setEnvDefault('RATE_LIMIT_MAX', '1000000');
setEnvDefault('LOGIN_RATE_LIMIT_MAX', '1000000');

const { createApp } = require('../server');
const db = require('../db');
const { versionCuenta } = require('../cuentas-version');
const { seedUsers } = require('../scripts/seed-demo-lib/users');

const app = createApp();

const PROPIA = 'ORLANT';
// Fase 134: solo ORLANT y MOBILIZE quedan en CLIENTES_LIST/CAMPANAS_CALIDAD
// real -- MOBILIZE reemplaza a CLINICA AURORA (eliminada) como la campana
// AJENA, real pero nunca sembrada para estos actores.
const AJENA = 'MOBILIZE';

let tokens = {}; // rol -> token
let actores = {}; // rol -> {id, user, rol}

before(async () => {
  const { porRol } = seedUsers(db, { clientesList: [PROPIA], campanasCalidad: [PROPIA] });
  actores = porRol;
  for (const [rol, row] of Object.entries(porRol)) {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(row.id);
    // seedUsers no devuelve la contrasena si el usuario ya existia (idempotente);
    // en una DB temporal siempre se CREA de cero, asi que mejor forzamos una
    // contrasena conocida directo en la fila para no depender de ese detalle.
    const pass = 'Demo#' + rol + '2026';
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(pass, 10), row.id);
    const res = await request(app).post('/api/auth/login').send({ user: u.user, password: pass });
    assert.equal(res.status, 200, `login de seed demo ${rol} (${u.user}) deberia funcionar: ${JSON.stringify(res.body)}`);
    tokens[rol] = res.body.token;
  }
  const admLogin = await request(app).post('/api/auth/login').send({ user: 'admin', password: MASTER_PASSWORD });
  assert.equal(admLogin.status, 200);
  tokens.ADMIN_MASTER = admLogin.body.token;
});

after(() => {
  try { db.closeDb(); } catch (_) {}
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.unlinkSync(tmpDb + suffix); } catch (_) {}
  }
});

function auth(rol) {
  return { Authorization: 'Bearer ' + tokens[rol] };
}

const TODOS_LOS_ROLES = ['ADMIN', 'AUX_ADMIN', 'CALIDAD', 'INVENTARIO', 'GERENCIA', 'GESTION_HUMANA', 'CLIENTES_DASH', 'SUPERVISOR', 'ASESOR', 'REPORTES'];

// ══════════════════════════════════════════════════════════════════
// 1) INVENTARIO REAL DE RUTAS (recorrido programatico del router, no a mano)
// ══════════════════════════════════════════════════════════════════
function inventarioRutas() {
  const router = app.router || app._router;
  const rutas = [];
  function walk(stack) {
    stack.forEach((layer) => {
      if (layer.route) {
        const methods = Object.keys(layer.route.methods).filter((m) => layer.route.methods[m]);
        methods.forEach((m) => rutas.push(m.toUpperCase() + ' ' + layer.route.path));
      } else if (layer.name === 'router' && layer.handle.stack) {
        walk(layer.handle.stack);
      }
    });
  }
  walk(router.stack);
  // Excluye el frontend estatico/SPA fallback (servirIndice) -- no es API.
  return rutas.filter((r) => !/^GET (\/|\/index\.html|\/\{\*splat\})$/.test(r));
}

// ══════════════════════════════════════════════════════════════════
// 2) POLITICA DECLARADA — una entrada por cada ruta real de /api.
//    tipo:
//      'open'          — requireActor solamente, cualquier autenticado pasa.
//      'admin'         — isFullAdmin(actor) obligatorio.
//      'scopedRead'    — campaignAccess(actor, <query.campana|query.cliente>).
//      'scopedWrite'   — canLoadData(actor) Y campaignAccess(actor, body.campana).
//      'modulo:X'      — can(actor, 'X') (Inventario/Gerencia/GestionHumana).
//      'permiso:X'     — requirePermission(X) / accion puntual de usuarios.
//      'calidadEval'   — canEvaluateCampaign (rol CALIDAD/SUPERVISOR + campana).
//      'calidadManage' — canManageMonitoreos (rol REPORTES + campana).
//      'dataLoaderGlobal' — requireDataLoader (canLoadData global, sin
//                           distincion de cliente -- ver comentario de
//                           dashboards.js sobre /dashboard/secciones y
//                           /dashboard/cargas).
//      'cargaGlobalModulo' — canLoadAnyModule/canLoadModule sin cliente en la
//                           ruta (Fase 299: el SUPERVISOR con clientes tambien).
//      'cargaCampana'  — canLoadCampaign (Fase 299): el administrador o el
//                        SUPERVISOR con acceso a ESA campana.
//      'cargaManual'   — familia de endpoints de carga masiva con esquema de
//                        fila complejo (ver cabecera del archivo): politica
//                        confirmada por LECTURA de codigo, no ejecutada aqui.
//      'skip'          — fuera de alcance de esta matriz (health, auth/login,
//                        guia-uso publica-tras-login, seed-demo/estado).
const POLITICA = {};
function declarar(rutas, tipo, extra) {
  rutas.forEach((r) => { POLITICA[r] = { tipo, ...extra }; });
}

declarar(['GET /health', 'POST /auth/login'], 'skip');
// S8 (21/12/2026): informes de la CSP del navegador, sin sesión y solo conteos (sgsi-s8-csp-informe-21dic.test.js).
declarar(['POST /api/csp-informe'], 'skip');
declarar(['PUT /seguridad/csp-modo'], 'skip'); // solo administrador completo: sgsi-s8-csp-obligatoria-21dic.test.js
// Fase STA (20/11/2026): «Gestión STA» de ORLANT (gestor = supervisor de ORLANT, ADMIN o GERENCIA; asesor
// de ORLANT solo lo suyo; cliente de ORLANT solo /resumen). Probado rol por rol en faseSTA-orlant-gestion-sta.test.js.
declarar(['GET /orlant/sta/estado', 'GET /orlant/sta/resumen', 'GET /orlant/sta/hay', 'POST /orlant/sta/cargas', 'GET /orlant/sta/cargas', 'GET /orlant/sta/cargas/:id/archivo',
  'DELETE /orlant/sta/cargas/:id', 'POST /orlant/sta/cargas/:id/revisar-eliminar', 'POST /orlant/sta/movimientos', 'POST /orlant/sta/asignar', 'POST /orlant/sta/devolver', 'POST /orlant/sta/pasar', 'PUT /orlant/sta/config/tipis',
  'POST /orlant/sta/casos/:numero/codificar', 'POST /orlant/sta/casos/:numero/rellamada',
  'GET /orlant/sta/casos/:numero/gestiones' /* Fase STA17: gestor; asesora solo su caso; probado en faseSTA17 */,
  'GET /orlant/sta/gestiones' /* Fase STA19: soloGestor, probado en faseSTA19 */,
  'GET /orlant/sta/retiros' /* 16/12: soloGestor */, 'POST /orlant/sta/retiros', 'POST /orlant/sta/retiros/:id/devolver' /* 16/12: solo el administrador completo; los tres, probados en sta-retirar-autorizaciones */,
  'POST /orlant/sta/cargas/:id/revertir-reactivados' /* 22/12: soloGestor, probado en sta-reactivar-retirados-22dic */,
  'GET /orlant/sta/correcciones', 'POST /orlant/sta/correcciones', 'POST /orlant/sta/correcciones/:id/revertir' /* 24/12: solo el administrador completo; probados en sta-corregir-numero-24dic */,
  'POST /orlant/sta/correcciones/entidad', 'GET /orlant/sta/uniones', 'POST /orlant/sta/uniones', 'POST /orlant/sta/uniones/:id/revertir' /* 29/12: solo el administrador completo; probados en sta-unir-repetidas-29dic */,
  'POST /orlant/sta/casos-codificacion' /* 22/12: solo lee; administrador, Gerencia, supervisor y cliente de ORLANT; probado en orlant-sta-detalle-22dic y ver-gestiones-cliente-23dic */,
  'PUT /orlant/sta/ver-gestiones-cliente' /* 23/12: solo el administrador completo; probado en ver-gestiones-cliente-23dic */,
  'POST /orlant/sta/gestionados/regresar', 'POST /orlant/sta/estados' /* pedido de Edwin 25/11: soloGestor, probado en faseSTA9 */, 'POST /orlant/sta/historico' /* 25/11 2:45 p. m.: soloGestor, probado en faseSTA11 */], 'skip'); // pedido 2 de Edwin (23/11): soloGestor, probado en faseSTA5
// Inasistencia y Ordenamiento 3P de ORLANT (22/12/2026): gestor = los mismos de la STA; asesora = solo si el gestor la
// habilitó en ese módulo, y solo lo suyo; nadie más. Probado rol por rol en orlant-inasistencia-22dic.test.js.
declarar(['GET /orlant/gestion/acceso', 'GET /orlant/gestion/:modulo/estado', 'POST /orlant/gestion/:modulo/cargas', 'DELETE /orlant/gestion/:modulo/cargas/:id',
  'POST /orlant/gestion/:modulo/asesores', 'DELETE /orlant/gestion/:modulo/asesores/:id', 'POST /orlant/gestion/:modulo/asignar', 'POST /orlant/gestion/:modulo/devolver',
  'POST /orlant/gestion/:modulo/pasar', 'POST /orlant/gestion/:modulo/regresar', 'POST /orlant/gestion/:modulo/tipificaciones',
  'POST /orlant/gestion/:modulo/casos/:id/codificar', 'POST /orlant/gestion/:modulo/casos/:id/rellamada'], 'skip');
// 22/12/2026: «Gestión correo» de ORLANT (server/routes/orlant-correo.js). Quién entra, en orlant-correo-22dic.test.js.
declarar(['GET /orlant/correo/acceso', 'GET /orlant/correo/estado', 'POST /orlant/correo/registros', 'DELETE /orlant/correo/registros/:id',
  'POST /orlant/correo/asesores', 'POST /orlant/correo/campos'], 'skip');
// 22/12/2026: solo los totales de esos tres módulos (server/routes/orlant-totales.js), para el cliente y Gerencia de ORLANT y sus
// gestores. Quién entra y qué no sale, en orlant-totales-cliente-22dic.test.js.
declarar(['GET /orlant/totales/hay', 'GET /orlant/totales/correo', 'GET /orlant/totales/correo/gestiones', 'GET /orlant/totales/:modulo',
  'POST /orlant/totales/:modulo/casos-codificacion', 'GET /orlant/totales/:modulo/examenes' /* 23/12: solo leen; probado en ver-gestiones-cliente-23dic */], 'skip');
// Equidad profesionales de ORLANT (24/11/2026): ver = admin, gerencia y supervisor de ORLANT; cargar = admin,
// cargarDatos y supervisor de ORLANT. Probado rol por rol en faseEQ2-equidad-profesionales.test.js.
declarar(['GET /orlant/equidad/estado', 'GET /orlant/equidad/hay', 'GET /orlant/equidad/resumen', 'POST /orlant/equidad/cargas/:grupo', 'PUT /orlant/equidad/entidades', 'PUT /orlant/equidad/opciones'], 'skip'); // opciones: solo admin (faseEQ3)
// Fase W10: la entrada B1 (POST /api/wolkvox/agente/flujo) se retiró con la réplica de MOBILIZE.
declarar(['PUT /auth/password', 'POST /auth/logout', 'POST /auth/renovar' /* Fase CAL1 */, 'POST /auth/pase' /* 31/12/2026: el de su propia sesión */, 'GET /seed-demo/estado', 'GET /guia-uso'], 'open');
declarar(['POST /auth/retomar'], 'skip'); // 31/12/2026: entra con el pase, no con un token. Probado en sesion-recargar-31dic.test.js.
declarar(['GET /users'], 'open'); // ver routes/usuarios.js: perms/lastLogin se redactan adentro, no 403
declarar(['GET /historial', 'GET /historial/total' /* 25/11: el número de la tarjeta «Eventos» */, 'GET /seguridad/alertas', 'GET /seguridad/csp-informe' /* S8, 21/12/2026 */], 'admin');
// Fase N1 (21/11/2026): tablero nuevo de ORLANT, en prueba, solo el administrador completo.
declarar(['GET /orlant/tablero'], 'admin');
// Fase N6 (23/11/2026): mapa de skills de ORLANT a línea, solo el administrador completo.
declarar(['GET /orlant/skills-linea', 'PUT /orlant/skills-linea'], 'admin');
// ORLANT nuevo (10/12/2026): los mismos que ven el tablero de ORLANT (admin, cliente_ORLANT o campana_ORLANT, también la
// cuenta de cliente, con seudónimos). Campaña fija (sin query): probado rol por rol en orlant-nuevo-f1.test.js.
declarar(['GET /orlant/nuevo/datos', 'GET /orlant/nuevo/simultaneos' /* fase 2 (WhatsApp), probado en orlant-nuevo-f2 */,
  'GET /orlant/nuevo/calidad' /* fase 4 (Calidad), probado en orlant-nuevo-f4 */], 'skip');
// Tablero básico de Infondo y Clínica Bivett (21/12/2026): administrador completo, GERENCIA por su rol y quien supervisa la
// campaña; sus monitoreos, solo con acceso a la campaña. Campaña fija: probado rol por rol en tablero-basico-21dic.test.js.
declarar(['GET /infondo/nuevo/datos', 'GET /infondo/nuevo/calidad', 'GET /bivett/nuevo/datos', 'GET /bivett/nuevo/calidad'], 'skip');
// Clínica Aurora, tablero nuevo en piloto (22/12/2026): solo el administrador completo. También en aurora-nuevo-llamadas-22dic.
declarar(['GET /aurora/nuevo/datos', 'GET /aurora/nuevo/calidad' /* parte 4a, 23/12/2026 */], 'admin');
// Hospital La María, tablero nuevo por sede, en piloto (23/12/2026): solo el administrador completo. También en hlm-nuevo-23dic.
declarar(['GET /hlm-castilla/nuevo/datos', 'GET /hlm-castilla/nuevo/calidad', 'GET /hlm-sede33/nuevo/datos', 'GET /hlm-sede33/nuevo/calidad'], 'admin');
// MOBILIZE, tablero nuevo en piloto (24/12/2026): solo el administrador completo. También en mobilize-nuevo-24dic.
declarar(['GET /mobilize/nuevo/datos', 'GET /mobilize/nuevo/calidad'], 'admin');

declarar(['POST /users'], 'permiso:crearUsuarios');
declarar(['PUT /users/:id'], 'permiso:editarUsuarios');
declarar(['PUT /users/:id/password'], 'permiso:cambiarPassword');
declarar(['PUT /users/:id/active'], 'permiso:suspenderUsuarios');
declarar(['PUT /users/:id/perms'], 'permiso:gestionPermisos');
declarar(['DELETE /users/:id'], 'permiso:eliminarUsuarios');

// Calidad — plantillas/monitoreos/codificaciones/metas/nivel de servicio
declarar(['GET /calidad/plantillas', 'GET /calidad/plantillas/todas'], 'open'); // filtra por campana adentro (lista), no 403 -- Fase 102 PR #225; /todas: Fase 237
declarar(['GET /calidad/id-agente'], 'skip'); // Ticket #3 de SURA: canEvaluateCampaign + asesor de esa campaña, probado en faseSURA-ticket3-id-agente.test.js
declarar(['GET /monitoreos/mios', 'GET /monitoreos/mios/nuevos', 'PUT /monitoreos/:id/visto'], 'open'); // auto-scoped por actor.id/nombre
declarar(['GET /monitoreos/ediciones-mes'], 'open'); // ticket #7 (17/12/2026): solo el conteo propio (actor.id), sin datos de otros
declarar(['POST /monitoreos/mios/abierto'], 'open'); // Fase 357 (C): solo registra a la propia asesora (los demás roles: no hace nada)
declarar(['GET /calidad/vistos'], 'skip'); // Fase 357 (C): ADMIN, o REPORTES/SUPERVISOR con acceso a la campaña -- probado en fase357c-vistos.test.js
declarar(['GET /monitoreos'], 'scopedRead');
declarar(['GET /monitoreos/total'], 'scopedRead'); // Fase 334: solo conteos (total de la campaña y los propios)
declarar(['GET /monitoreos/resumen'], 'skip'); // 18/12/2026: más estricta que scopedRead (403 al cliente, al asesor y a quien no ve toda la campaña); probada rol por rol en calidad-lideres-ven-todo-18dic.test.js
declarar(['POST /monitoreos'], 'calidadEval');
declarar(['POST /monitoreos/bulk'], 'calidadEval');
declarar(['PUT /monitoreos/:id', 'DELETE /monitoreos/:id'], 'calidadManage');
declarar(['PUT /monitoreos/:id/asesor'], 'admin');
declarar(['POST /monitoreos/revisar-asesores'], 'calidadEval'); // Fase 353: vista previa de nombres sin usuario (solo lee)
declarar(['GET /calidad/enlace', 'POST /calidad/enlace', 'POST /calidad/enlace/revertir'], 'admin'); // Fase 353
declarar(['GET /wolkvox/colas-nuevas', 'POST /wolkvox/recuperar-cola', 'POST /wolkvox/colas-nuevas/revisar', 'GET /wolkvox/estado', 'POST /wolkvox/probar', 'POST /wolkvox/diagnostico-red', 'POST /wolkvox/diagnostico-aht', 'POST /wolkvox/diagnostico-ocupacion', 'POST /wolkvox/auto/ejecutar', 'POST /wolkvox/real/hueco', 'GET /wolkvox/agentes', 'PUT /wolkvox/agentes', 'GET /wolkvox/lineas-internas', 'PUT /wolkvox/lineas-internas'], 'admin'); // Edwin 04/12: + líneas internas de la Aurora real // AU11: + diagnóstico del AHT (cdr_1, sin guardar) // W10a: + dry-run (solo lectura) del borrado de la réplica de MOBILIZE // AU2: + agentes de Inconexión (réplica de Aurora) // A3: + ejecutar ahora // A30: + hueco del real // W3: + diagnóstico de red // Fase W2: solo admin y solo la replica interna (404 para las demas)
// Fase 356: «Sugerencias / Tickets». Crear, listar y ver: cualquier autenticado, auto-scoped por
// autor (ajeno: 404). Contador y estado: ADMIN o REPORTES; borrar: solo ADMIN. Esas tres (y que
// un ajeno no vea ni conteste) se prueban rol por rol en fase356-tickets.test.js.
// Fase STA (20/11/2026): ya no son 'open': el cliente de ORLANT no usa Tickets (403). Probado en
// fase356-tickets.test.js (cualquier otro rol con sesión) y faseSTA-orlant-gestion-sta.test.js (el 403).
declarar(['GET /tickets/campanas', 'GET /tickets', 'GET /tickets/:id', 'POST /tickets', 'POST /tickets/:id/respuestas', 'GET /tickets/:id/adjunto'], 'skip'); // adjunto: pedido 7 (23/11), cubierto en faseTK-ruta-adjunto
declarar(['GET /tickets/contador', 'PUT /tickets/:id/estado', 'DELETE /tickets/:id'], 'skip');
declarar(['GET /tickets/tipos'], 'skip'); // Fase STA: antes 'open' (ver arriba) // Fase 364: tipos activos (cualquiera con sesión)
declarar(['POST /tickets/tipos', 'PUT /tickets/tipos/:codigo'], 'admin'); // Fase 364: solo ADMIN edita los tipos
// 30/12/2026: soporte a Sistemas. Todo empleado con sesión, cada quien lo suyo; el cliente, 403 en todas; cambiarlo, solo Sistemas y el
// administrador. Se prueba rol por rol en tickets-soporte-30dic.test.js; el tablero (31/12), en tickets-soporte-tablero-31dic.test.js.
declarar(['GET /tickets/soporte', 'GET /tickets/soporte/avisos', 'GET /tickets/soporte/personas', 'GET /tickets/soporte/equipos', 'GET /tickets/soporte/tablero', 'GET /tickets/soporte/:id', 'GET /tickets/soporte/:id/foto', 'POST /tickets/soporte/:id/foto', 'POST /tickets/soporte', 'POST /tickets/soporte/:id/comentarios',
  'POST /tickets/soporte/:id/reabrir', 'PUT /tickets/soporte/:id'], 'skip');
// Fase 358: «Malla de turnos». /malla/campanas y /malla/mia son auto-scoped (cualquier autenticado
// recibe solo lo suyo); el resto exige supervisor de la campaña o ADMIN (leer: también REPORTES),
// probado rol por rol en fase358-malla.test.js.
declarar(['GET /malla/campanas', 'GET /malla/mia', 'GET /malla/mi-puntualidad'], 'open'); // Fase 363: + mi-puntualidad (solo lo suyo)
declarar(['GET /malla', 'POST /malla/grupos', 'PUT /malla/grupos/:id', 'DELETE /malla/grupos/:id', 'PUT /malla/grupos/:id/asesoras', 'POST /malla/copiar',
  // Fase 363: puntualidad, enlaces y excepciones -- probados rol por rol en fase363-malla-puntualidad.test.js.
  'GET /malla/puntualidad', 'GET /malla/agentes', 'PUT /malla/agentes/:agentId', 'POST /malla/excepciones', 'DELETE /malla/excepciones/:id',
  // Fase 367: «Horarios» por archivo -- probados rol por rol en fase367-horarios-archivo.test.js.
  'GET /malla/horarios', 'POST /malla/horarios/carga',
  // Fase 373: novedades y horario especial, probados rol por rol en fase373-malla-novedades.test.js.
  'POST /malla/novedades', 'DELETE /malla/novedades/:id', 'PUT /malla/ajustes', 'DELETE /malla/ajustes/:id',
  // Fase M1: casos especiales (tipos de excepción, festivos, repetición), probados rol por rol en faseM1-malla-*.test.js.
  'GET /malla/tipos-excepcion', 'POST /malla/tipos-excepcion', 'PUT /malla/tipos-excepcion/:codigo',
  'GET /malla/festivos', 'POST /malla/festivos', 'DELETE /malla/festivos/:fecha', 'DELETE /malla/ajustes/serie/:serie'], 'skip');
declarar(['PUT /monitoreos/:id/fecha'], 'calidadManage'); // Fase 337: quien lo califico, Reportes o admin (fase337-fecha-del-monitoreo.test.js) // Fase 333: corregir solo el asesor "Invalid Date" (fase333-sin-asesor.test.js)
declarar(['GET /calidad/codificaciones'], 'scopedRead');
declarar(['POST /calidad/codificaciones/bulk', 'PUT /calidad/codificaciones/:id'], 'cargaCampana'); // Fase 299
declarar(['GET /calidad/plantillas/admin', 'POST /calidad/plantillas/importar', 'PUT /calidad/plantillas/:id/activo', 'PUT /calidad/plantillas/:id/descripciones'], 'admin'); // Fase 253: importador y versiones; Fase 316: descripciones
// Fase 122: alias de nombre de asesor -- a diferencia de codificaciones
// (lectura scoped por campana, escritura admin), aqui las 3 operaciones
// son admin-only (alta/baja/lista, pedido explicito de InCo).
declarar(['GET /alias-asesores', 'POST /alias-asesores', 'PUT /alias-asesores/:id', 'DELETE /alias-asesores/:id'], 'admin'); // PUT: Fase 259
declarar(['GET /metas/cumplimiento', 'GET /metas/mi-meta'], 'scopedRead');
declarar(['GET /metas'], 'scopedReadOrAdmin'); // con campana: scoped: sin campana: admin
declarar(['POST /metas', 'PUT /metas/:id', 'DELETE /metas/:id'], 'admin');
// 09/12/2026 (Edwin): meta de NOTA por asesor (85 % por campaña; la cambia solo el administrador). Probado rol por rol
// en calidad-meta-nota-09dic.test.js.
declarar(['GET /calidad/meta-nota'], 'scopedRead');
declarar(['GET /calidad/meta-nota/admin', 'PUT /calidad/meta-nota/campana', 'PUT /calidad/meta-nota/asesor', 'DELETE /calidad/meta-nota/asesor/:id'], 'admin');
declarar(['GET /calidad/nivel-servicio'], 'scopedReadOrAdmin');
declarar(['POST /calidad/nivel-servicio', 'PUT /calidad/nivel-servicio/:id', 'DELETE /calidad/nivel-servicio/:id'], 'cargaCampana'); // Fase 299
declarar(['GET /calidad/nivel-servicio/diario'], 'scopedRead');
declarar(['GET /calidad/ocupacion', 'GET /calidad/ocupacion-whatsapp'], 'scopedRead'); // Fase OC1; + WhatsApp (07/12/2026)
declarar(['POST /calidad/nivel-servicio/carga-diaria'], 'cargaManual');

// Trafico / Trafico WhatsApp / Agendas / Efectividad x2 / Tipificacion / Inasistencia
declarar(['GET /calidad/trafico/cobertura'], 'dataLoaderGlobal');
declarar(['GET /calidad/trafico/plantilla', 'GET /calidad/trafico/skills', 'GET /calidad/trafico/whatsapp/plantilla'], 'cargaGlobalModulo'); // Fase 299
declarar(['PUT /calidad/trafico/skills/:skillName'], 'dataLoaderGlobal');
declarar(['GET /calidad/trafico/whatsapp'], 'scopedRead');
declarar(['POST /calidad/trafico/carga', 'POST /calidad/trafico/carga/impacto', 'POST /calidad/trafico/whatsapp/carga', 'POST /calidad/trafico/whatsapp/carga/impacto'], 'cargaManual');
declarar(['GET /calidad/agendas/opciones', 'GET /calidad/agendas/especialidad', 'GET /calidad/agendas/mensual', 'GET /calidad/agendas/linea', 'GET /calidad/agendas/ranking'], 'scopedRead');
declarar(['POST /calidad/agendas/carga/impacto', 'POST /calidad/agendas/carga'], 'cargaManual');
declarar(['GET /calidad/efectividad-agendamiento/opciones', 'GET /calidad/efectividad-agendamiento/ranking'], 'scopedRead');
declarar(['POST /calidad/efectividad-agendamiento/carga/impacto', 'POST /calidad/efectividad-agendamiento/carga'], 'cargaManual');
declarar(['GET /calidad/tipificacion/opciones', 'GET /calidad/tipificacion/por-tipo', 'GET /calidad/tipificacion/resumen-salida'], 'scopedRead');
declarar(['POST /calidad/tipificacion/carga/impacto', 'POST /calidad/tipificacion/carga'], 'cargaManual');
// Fase 168: mapa de skills de WhatsApp -- lo lee quien carga Tipificacion (canLoadModule + campana),
// solo un administrador lo cambia. Probado aparte en fase168-tipificacion-cdr.test.js.
declarar(['GET /calidad/tipificacion/skills-whatsapp'], 'cargaManual');
declarar(['PUT /calidad/tipificacion/skills-whatsapp'], 'cargaCampana'); // Fase 299
// Fase 186: salida por linea (la ve quien ve la campana); la clasificacion, solo el administrador.
declarar(['GET /calidad/tipificacion/salida-por-linea'], 'scopedRead');
// Fase 267: totales de una mitad en un pedido y los meses del tablero (misma regla: quien ve la campana).
declarar(['GET /calidad/tipificacion/totales', 'GET /calidad/tipificacion/meses'], 'scopedRead');
declarar(['GET /calidad/tipificacion/clasificacion-asesores', 'PUT /calidad/tipificacion/clasificacion-asesores'], 'cargaCampana'); // Fase 299
// Fase 210: listas de Agendamiento. La de usuarios (nombres de asesor) es solo del
// administrador; la de codigos de entidad tambien la LEE quien puede cargar agendas
// de la campana (el navegador la necesita para proteger el codigo al cargar).
declarar(['GET /calidad/agendas/usuarios', 'PUT /calidad/agendas/usuarios', 'PUT /calidad/agendas/codigos-entidad'], 'cargaCampana'); // Fase 299
declarar(['GET /calidad/agendas/codigos-entidad'], 'cargaManual');
// Fase 138, PR3 (Mobilize, pedido de Edwin 09/10/2026): Llamadas Unicas --
// mismo patron exacto que Tipificacion (lectura scopedRead, carga cargaManual).
declarar(['GET /calidad/llamadas-unicas/opciones', 'GET /calidad/llamadas-unicas/resumen', 'GET /calidad/llamadas-unicas/por-mes'], 'scopedRead');
declarar(['POST /calidad/llamadas-unicas/carga/impacto', 'POST /calidad/llamadas-unicas/carga'], 'cargaManual');
// Fase 191: reporte "Detalle de llamadas abandonadas" (mismo permiso que Llamadas Unicas).
declarar(['POST /calidad/llamadas-abandonadas/carga/impacto', 'POST /calidad/llamadas-abandonadas/carga'], 'cargaManual');
// Fase 194: reporte de no conectadas (mismo permiso).
declarar(['POST /calidad/llamadas-no-conectadas/carga/impacto', 'POST /calidad/llamadas-no-conectadas/carga'], 'cargaManual');
declarar(['GET /calidad/llamadas-unicas/plantilla'], 'cargaGlobalModulo'); // mismo patron que GET /calidad/trafico/plantilla
// Fase 141, Parte C (Mobilize): Llamadas de salida -- mismo patron que
// Llamadas Unicas. /detalle ademas exige rol interno (CLIENTES_DASH con
// acceso a la campana recibe 403): esa regla se prueba en
// fase141-llamadas-salida-api.test.js, no en esta matriz.
declarar(['GET /calidad/llamadas-salida/opciones', 'GET /calidad/llamadas-salida/resumen', 'GET /calidad/llamadas-salida/por-mes'], 'scopedRead');
// Fase 147 ("OK nombres para cliente"): /detalle y el filtro por agente se
// abren TAMBIEN al cliente con acceso a MOBILIZE (lista cerrada
// CAMPANAS_ASESOR_VISIBLE_CLIENTE). Esta matriz siembra a todos con acceso
// SOLO a ORLANT, asi que fija lo que NO debe cambiar: el cliente de ORLANT
// sigue en 403 en ORLANT (scopedReadInterno) y MOBILIZE sigue ajena (403)
// para todo no-admin. El caso del cliente de MOBILIZE (200) y el de un
// cliente solo-ORLANT contra MOBILIZE estan en fase141-llamadas-salida.test.js.
declarar(['GET /calidad/llamadas-salida/detalle'], 'scopedReadInterno');
declarar(['POST /calidad/llamadas-salida/carga/impacto', 'POST /calidad/llamadas-salida/carga'], 'cargaManual');
// Fase 147 (Parte B): Encuesta de Mobilize -- lectura scoped por campana
// (agentes/filtro por asesor con la misma regla puedeVerAsesores, probada en
// fase147-b-encuesta.test.js), carga cargaManual.
declarar(['GET /calidad/encuestas/opciones', 'GET /calidad/encuestas/resumen', 'GET /calidad/encuestas/comentarios', 'GET /calidad/encuestas/fcr'], 'scopedRead');
declarar(['POST /calidad/encuestas/carga/impacto', 'POST /calidad/encuestas/carga'], 'cargaManual');
// Fase 331: Calidad de encuestas -- el equipo de Calidad de la campaña (nunca el ASESOR ni el cliente).
// Los POST (abrir/cancelar) exigen ademas canEvaluateCampaign: fase331-calidad-encuestas.test.js.
declarar(['GET /calidad/encuestas/monitoreo', 'GET /calidad/encuestas/monitoreo/conteo'], 'calidadEncuestas');
declarar(['POST /calidad/encuestas/monitoreo/bloqueo', 'POST /calidad/encuestas/monitoreo/liberar'], 'calidadEncuestas');
// Fase 142 (punto 4, ORLANT): WhatsApp por rangos de minutos -- mismo patron.
declarar(['GET /calidad/whatsapp-tiempos/opciones'], 'scopedRead');
declarar(['GET /calidad/whatsapp-tiempos/rangos', 'GET /calidad/whatsapp-tiempos/resumen'], 'scopedRead');
declarar(['POST /calidad/whatsapp-tiempos/carga/impacto', 'POST /calidad/whatsapp-tiempos/carga'], 'cargaManual');
declarar(['GET /calidad/inasistencia/opciones', 'GET /calidad/inasistencia/resumen', 'GET /calidad/inasistencia/especialidad', 'GET /calidad/inasistencia/mensual'], 'scopedRead');
declarar(['POST /calidad/inasistencia/carga/impacto', 'POST /calidad/inasistencia/carga'], 'cargaManual');
declarar(['GET /calidad/efectividad-citas/opciones', 'GET /calidad/efectividad-citas/mensual'], 'scopedRead');
declarar(['POST /calidad/efectividad-citas/carga/impacto', 'POST /calidad/efectividad-citas/carga'], 'cargaManual');
declarar(['GET /calidad/salida/opciones', 'GET /calidad/salida/mensual'], 'scopedRead');
declarar(['GET /calidad/total-trafico/mensual'], 'scopedRead'); // Fase 219
declarar(['POST /calidad/salida/carga/impacto', 'POST /calidad/salida/carga'], 'cargaManual');
// Fase 170: linea 3P/General de los asesores por mes (salida del CDR).
declarar(['GET /calidad/salida/asesores'], 'scopedRead');
declarar(['PUT /calidad/salida/asesores'], 'cargaCampana'); // Fase 299
// Fase 187: inventario de las lineas guardadas mes a mes (solo lectura, solo administrador).
declarar(['GET /calidad/salida/lineas-por-mes'], 'cargaCampana'); // Fase 299
// Fase 172: resumen de calidad por asesor (Mobilize).
declarar(['GET /calidad/calidad-resumen/opciones', 'GET /calidad/calidad-resumen/mensual'], 'scopedRead');
declarar(['POST /calidad/calidad-resumen/carga/impacto', 'POST /calidad/calidad-resumen/carga'], 'cargaManual');
// Fase 259: Agendas por usuaria (Clinica Aurora).
declarar(['GET /calidad/agendas-usuaria/opciones', 'GET /calidad/agendas-usuaria/datos'], 'scopedRead');
// Fase 311: «Gestión líneas internas» de Aurora (mismo criterio; ejecutado en fase311-aurora-lineas-internas.test.js).
declarar(['GET /calidad/aurora-li-flujo/opciones', 'GET /calidad/aurora-li-flujo/datos', 'GET /calidad/aurora-li-cdr/opciones', 'GET /calidad/aurora-li-cdr/datos', 'GET /calidad/aurora-li-whatsapp/opciones', 'GET /calidad/aurora-li-whatsapp/datos'], 'scopedRead');
declarar(['POST /calidad/aurora-li-flujo/carga/impacto', 'POST /calidad/aurora-li-flujo/carga', 'POST /calidad/aurora-li-cdr/carga/impacto', 'POST /calidad/aurora-li-cdr/carga', 'POST /calidad/aurora-li-whatsapp/carga/impacto', 'POST /calidad/aurora-li-whatsapp/carga'], 'cargaManual');
// Fase 306: Inasistencia y Encuestas de Aurora. Leer = acceso a la campaña; cargar = permiso del modulo + campaña
// (ejecutado en fase306-aurora-inasistencia-encuestas.test.js).
declarar(['GET /calidad/aurora-inasistencia/opciones', 'GET /calidad/aurora-inasistencia/datos', 'GET /calidad/aurora-encuestas/opciones', 'GET /calidad/aurora-encuestas/datos'], 'scopedRead');
declarar(['POST /calidad/aurora-inasistencia/carga/impacto', 'POST /calidad/aurora-inasistencia/carga', 'POST /calidad/aurora-encuestas/carga/impacto', 'POST /calidad/aurora-encuestas/carga'], 'cargaManual');
// Fase 284: pestaña Errores. Leer = acceso al cliente; registrar = administrador o el
// SUPERVISOR de ese cliente (ninguna categoria de arriba lo describe: confirmado por
// lectura y ejecutado en fase284-errores-aurora.test.js).
declarar(['GET /calidad/errores'], 'scopedRead');
declarar(['GET /calidad/errores/asesoras', 'POST /calidad/errores', 'POST /calidad/errores/guardar', 'PUT /calidad/errores/plan', 'DELETE /calidad/errores/plan', 'PUT /calidad/errores/:id', 'DELETE /calidad/errores/:id'], 'cargaManual'); // Fase 352 (D): + DELETE plan
declarar(['POST /calidad/agendas-usuaria/carga/impacto', 'POST /calidad/agendas-usuaria/carga'], 'cargaManual');
// Fase 196: Flujo por hora (Mobilize).
declarar(['GET /calidad/flujo-hora/opciones', 'GET /calidad/flujo-hora/mes'], 'scopedRead');
// Fase 198: Eficacia (Mobilize), lectura con acceso a la campaña.
declarar(['GET /calidad/tipificacion/eficacia'], 'scopedRead');
declarar(['POST /calidad/flujo-hora/carga/impacto', 'POST /calidad/flujo-hora/carga'], 'cargaManual');

// Umbrales
declarar(['GET /umbrales'], 'open');
declarar(['POST /umbrales', 'PUT /umbrales/:id', 'DELETE /umbrales/:id'], 'admin');

// Dashboards
declarar(['GET /dashboard/clientes'], 'open');
declarar(['GET /dashboard/ultima-actualizacion'], 'scopedRead'); // Fase 131 Parte 4, mismo gate que GET /dashboard/:cliente (clienteAccess)
declarar(['GET /dashboard/cargas'], 'cargaGlobalModulo'); // Fase 299
// Fase 299: cargarDatos en cualquier cliente; el SUPERVISOR, solo en el suyo (canLoadAnyModule + campaignAccess).
declarar(['GET /dashboard/secciones/:cliente'], 'cargaGlobalModuloCliente');
// Fase 153 (P2, maqueta; PR 5): Centro de cargas. El resumen por mes exige poder
// cargar (canLoadData, o en CALIDAD su cargar_<modulo>) Y acceso a ese cliente
// (campaignAccess); la descarga de
// plantillas solo poder cargar (lista cerrada de archivos, sin datos).
declarar(['GET /centro-cargas/:cliente', 'GET /centro-cargas/:cliente/:carga/:mes/datos', 'GET /centro-cargas/:cliente/versiones', 'GET /centro-cargas/:cliente/:carga/:mes/conteo', 'DELETE /centro-cargas/:cliente/:carga/:mes'], 'cargaYcliente');
// Deshacer: mismo criterio sobre el cliente de la version (fase153-versiones.test.js).
declarar(['POST /centro-cargas/versiones/:id/deshacer'], 'cargaYclienteVersion');
declarar(['GET /centro-cargas-plantillas/:archivo'], 'cargaGlobalModulo'); // Fase 299
// Fase 215: Televentas de SURA. Leer = campaignAccess al cliente (y que el
// cliente tenga ese tablero, 404 si no); el archivo original = solo administrador; escribir = administrador o, desde la
// Fase 299, el SUPERVISOR de ese cliente (fase299-supervisor-carga.test.js). Matriz propia (cliente, REPORTES con
// cargarDatos, cliente ajeno, sin sesion) en fase215-sura-televentas.test.js.
declarar(['GET /sura-televentas/:cliente/resumen', 'GET /sura-televentas/:cliente/ventas-livianas', 'GET /sura-televentas/:cliente/bases/:tipo/:mes'], 'televentasLectura'); // livianas: 30/12/2026
declarar(['GET /sura-televentas/:cliente/bases/:tipo/:mes/archivo', 'POST /sura-televentas/:cliente/bases/:tipo/:mes',
  'DELETE /sura-televentas/:cliente/bases/:tipo/:mes', 'PUT /sura-televentas/:cliente/config/:clave'], 'televentasAdmin'); // escritura: + supervisor (Fase 299)
declarar(['GET /dashboards/config', 'GET /dashboards/config/:cliente', 'POST /dashboards/config', 'PUT /dashboards/config/:cliente', 'DELETE /dashboards/config/:cliente'], 'admin');
declarar(['GET /dashboard/:cliente'], 'skip'); // gate por adapter.permiso variable segun el cliente -- cubierto indirectamente via can('Inventario'|'Gerencia'|'GestionHumana') en sus rutas propias
declarar(['POST /dashboard/cargas', 'DELETE /dashboard/cargas/:id'], 'cargaGlobalModulo'); // Fase 299

// Fase 126: borrado de produccion por base+rango, solo administrador
// completo (ver server/tests/fase126-admin-borrado-rango.test.js para la
// matriz de candados especifica de esta ruta: dry-run, conteo esperado,
// campana fija a ORLANT, etc).
declarar(['POST /admin/borrado-rango'], 'admin');
// Fase 357 (D): «ver como» -- iniciar solo ADMIN (nunca hacia otro ADMIN); terminar solo con un
// token «ver como». Probado rol por rol en fase357d-ver-como.test.js.
declarar(['POST /admin/ver-como/:id'], 'admin');
declarar(['POST /admin/ver-como/fin'], 'skip');

// Inventario / Gerencia / Gestion Humana (modulos internos globales, sin campana)
// Fase 383: el Inventario anterior (/inventario/*) se retiró: ya no tiene rutas (un middleware responde 410
// a todos), probado en inventario-gerencia.test.js y abajo. P5 (07/12/2026): igual el de las Fases 369 a INV7
// (/activos/*), probado en faseP5-retiro-inventario.test.js.
declarar(['GET /gerencia/kpis', 'GET /gerencia/periodos', 'GET /gerencia/resumen'], 'modulo:Gerencia');
declarar(['POST /gerencia/kpis', 'PUT /gerencia/kpis/:id', 'DELETE /gerencia/kpis/:id', 'POST /gerencia/carga'], 'moduloYcarga:Gerencia');
// Fase GH2: «Talento humano» (app de Edwin) -- ADMIN; GESTION_HUMANA solo con GH_ROL_ACTIVO=1; probado
// rol por rol (apagado y encendido) en faseGH2-talento-humano-servidor.test.js.
declarar(['GET /gh/acceso', 'GET /gh/estado', 'GET /gh/inventario' /* P3: faseP3-vinculo-gh-inventario.test.js */, 'PUT /gh/estado/:clave', 'GET /gh/bitacora',
  'POST /gh/archivos', 'GET /gh/archivos/:id', 'DELETE /gh/archivos/:id'], 'skip'); // Fase GH3: en faseGH3-talento-humano-soportes.test.js
// P2 (07/12/2026): el Inventario de Edwin en el servidor -- ADMIN y SISTEMAS; bitácora y copias, solo ADMIN; probado
// rol por rol en faseP2-inventario-servidor.test.js.
declarar(['GET /inv/estado', 'PUT /inv/estado', 'POST /inv/archivos', 'GET /inv/archivos/:id', 'DELETE /inv/archivos/:id', 'GET /inv/bitacora', 'GET /inv/respaldos', 'GET /inv/respaldos/:id'], 'skip');
// 23/12/2026: el código por rangos y las cargas de Excel; los mismos dos roles, probado en inventario-codigos-23dic.test.js.
declarar(['GET /inv/codigos', 'POST /inv/codigos/revisar', 'POST /inv/cargas/:id/revertir'], 'skip');
// 24/12/2026: los soportes de cada equipo; los mismos dos roles, probado en inventario-soportes-24dic.test.js.
declarar(['GET /inv/soportes', 'POST /inv/soportes', 'GET /inv/soportes/:id', 'DELETE /inv/soportes/:id'], 'skip');
// 29/12/2026: «Descargar el acta al guardar», por cuenta; los mismos dos roles, probado en inventario-acta-descarga-29dic.test.js.
declarar(['PUT /inv/preferencias'], 'skip');
// 30/12/2026: qué cuenta es de cada persona del Inventario; los mismos dos roles, probado en inventario-enlace-30dic.test.js.
declarar(['GET /inv/enlaces', 'PUT /inv/enlaces/:id', 'POST /inv/enlaces/:id/quitar'], 'skip');
// 30/12/2026: pedir la firma de un acta (Sistemas y el administrador) y leer lo propio (cada quien lo suyo) -- rol por rol en firmas-30dic.test.js.
declarar(['GET /inv/firmas', 'POST /inv/actas/:id/firma', 'POST /inv/actas/:id/firma/anular', 'GET /firmas', 'GET /firmas/avisos', 'GET /firmas/:id', 'GET /firmas/:id/pdf', 'POST /firmas/:id/desacuerdo', 'POST /firmas/:id/firmar'], 'skip');
// Fase GH7: la Gestión humana anterior (/gh/personal*, /gh/resumen) se retiró: ya no tiene rutas (un
// middleware responde 410), probado en gestion-humana.test.js y abajo.

// Query extra obligatoria por ruta (mas alla de `campana`), segun el
// esquema Zod real de validation.js (confirmado por lectura, Fase 118).
const EXTRA_QUERY = {
  'GET /calidad/efectividad-agendamiento/ranking': { mes: '2026-09' },
  'GET /calidad/tipificacion/opciones': { canal: 'LLAMADAS' },
  'GET /calidad/tipificacion/por-tipo': { canal: 'LLAMADAS' },
  'GET /calidad/tipificacion/salida-por-linea': { canal: 'WHATSAPP' },
  'GET /calidad/tipificacion/totales': { canal: 'LLAMADAS' }, // Fase 267
  'GET /calidad/whatsapp-tiempos/rangos': { mes: '2026-09' },
  'GET /calidad/salida/asesores': { mes: '2026-09' },
  'GET /calidad/whatsapp-tiempos/resumen': { mes: '2026-09' },
};

const rutasReales = inventarioRutas();

test('Fase 118 2A: toda ruta real tiene politica declarada (falla si aparece una ruta nueva sin clasificar)', () => {
  const sinPolitica = rutasReales.filter((r) => !POLITICA[r]);
  assert.deepEqual(sinPolitica, [], `Rutas SIN politica declarada en POLITICA (ver fase118-matriz-acceso.test.js): ${JSON.stringify(sinPolitica)}`);
});

test('Fase 118 2A: no hay politica declarada para una ruta que ya no existe (evita falsos positivos de cobertura)', () => {
  const huerfanas = Object.keys(POLITICA).filter((r) => POLITICA[r].tipo !== 'skip-noexiste' && !rutasReales.includes(r));
  assert.deepEqual(huerfanas, [], `Entradas de POLITICA que ya no corresponden a ninguna ruta real: ${JSON.stringify(huerfanas)}`);
});

// ══════════════════════════════════════════════════════════════════
// 3) MATRIZ DINAMICA — lecturas (GET): los 10 roles x propia/ajena.
// ══════════════════════════════════════════════════════════════════
function quienDeberiaPasarScoped(rol) {
  // campaignAccess: campana_PROPIA o cliente_PROPIA -- ver seedUsers().
  return ['ADMIN', 'CALIDAD', 'GERENCIA', 'CLIENTES_DASH', 'SUPERVISOR', 'REPORTES'].includes(rol);
}
function quienDeberiaPasarModulo(mod) {
  return { Inventario: ['ADMIN', 'INVENTARIO'], Gerencia: ['ADMIN', 'GERENCIA'], GestionHumana: ['ADMIN', 'GESTION_HUMANA'] }[mod];
}
function quienDeberiaPasarDataLoaderGlobal(rol) {
  // canLoadData: isFullAdmin o perms.cargarDatos===true -- en nuestro seed, solo REPORTES lo trae por defecto.
  return ['ADMIN', 'REPORTES'].includes(rol);
}
// Fase 299: canLoadAnyModule/canLoadModule -- ademas el SUPERVISOR (con clientes).
function quienDeberiaPasarCargaGlobalModulo(rol) {
  return quienDeberiaPasarDataLoaderGlobal(rol) || rol === 'SUPERVISOR';
}

for (const [ruta, pol] of Object.entries(POLITICA)) {
  const [method, rawPath] = ruta.split(' ');
  if (method !== 'GET') continue;
  if (pol.tipo === 'skip' || pol.tipo === 'open' || pol.tipo === 'admin') continue; // open/admin se prueban aparte, una vez

  test(`Fase 118 2A matriz GET ${ruta} [${pol.tipo}] — 10 roles x propia/ajena`, async () => {
    const necesitaCliente = rawPath.includes(':cliente');
    const necesitaSkill = rawPath.includes(':skillName');
    let urlPath = rawPath.replace(':id', '1').replace(':skillName', 'skill-demo');

    for (const rol of TODOS_LOS_ROLES) {
      for (const campana of [PROPIA, AJENA]) {
        let url = '/api' + urlPath.replace(':cliente', encodeURIComponent(campana));
        if (!necesitaCliente) url += '?campana=' + encodeURIComponent(campana);
        const extra = EXTRA_QUERY[ruta];
        if (extra) url += '&' + Object.entries(extra).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        const res = await request(app).get(url).set(auth(rol));

        let deberiaPasar;
        if (pol.tipo === 'scopedRead' || pol.tipo === 'scopedReadOrAdmin') {
          deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && quienDeberiaPasarScoped(rol));
        } else if (pol.tipo.startsWith('modulo:')) {
          const mod = pol.tipo.split(':')[1];
          deberiaPasar = quienDeberiaPasarModulo(mod).includes(rol);
        } else if (pol.tipo === 'dataLoaderGlobal') {
          deberiaPasar = quienDeberiaPasarDataLoaderGlobal(rol);
        } else if (pol.tipo === 'cargaGlobalModulo') {
          deberiaPasar = quienDeberiaPasarCargaGlobalModulo(rol);
        } else if (pol.tipo === 'cargaGlobalModuloCliente') {
          deberiaPasar = quienDeberiaPasarDataLoaderGlobal(rol) || (campana === PROPIA && rol === 'SUPERVISOR');
        } else if (pol.tipo === 'cargaCampana') {
          deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && rol === 'SUPERVISOR');
        } else if (pol.tipo === 'calidadEncuestas') {
          // Fase 331: canVerCalidadEncuestas -- campana_ propia con el modulo Calidad o calificador.
          deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && ['CALIDAD', 'GERENCIA', 'SUPERVISOR', 'REPORTES'].includes(rol));
        } else {
          continue; // calidadEval/calidadManage/cargaManual/moduloYcarga se prueban aparte (necesitan POST)
        }

        if (deberiaPasar) {
          assert.notEqual(res.status, 403, `${rol} campana=${campana} en ${ruta} deberia tener acceso (esperado != 403), vino ${res.status}: ${JSON.stringify(res.body)}`);
        } else {
          assert.equal(res.status, 403, `${rol} campana=${campana} en ${ruta} NO deberia tener acceso (esperado 403), vino ${res.status}: ${JSON.stringify(res.body)}`);
        }
      }
    }
  });
}

test('Fase 118 2A: rutas "open" responden 200/datos a cualquier rol autenticado, nunca 401/403', async () => {
  const abiertas = Object.entries(POLITICA).filter(([r, p]) => p.tipo === 'open' && r.startsWith('GET'));
  for (const [ruta] of abiertas) {
    const [, rawPath] = ruta.split(' ');
    const url = '/api' + rawPath.replace(':id', '1').replace(':cliente', PROPIA).replace(':skillName', 'skill-demo');
    for (const rol of TODOS_LOS_ROLES) {
      const res = await request(app).get(url).set(auth(rol));
      assert.notEqual(res.status, 401, `${ruta} con ${rol} no deberia dar 401`);
      assert.notEqual(res.status, 403, `${ruta} con ${rol} no deberia dar 403 (es 'open')`);
    }
  }
});

test('Fase 118 2A: rutas "admin" bloquean a los 9 roles no-admin, pasan ADMIN', async () => {
  const adminRutas = Object.entries(POLITICA).filter(([r, p]) => p.tipo === 'admin' && r.startsWith('GET'));
  for (const [ruta] of adminRutas) {
    const [, rawPath] = ruta.split(' ');
    // Fase 122: GET /alias-asesores exige `campana` en la query (igual que
    // calidadQuery de /calidad/codificaciones) -- se agrega aqui mismo, de
    // forma generica para CUALQUIER ruta admin futura que tambien la
    // necesite, en vez de un caso especial por ruta. Inofensivo para las
    // rutas admin que no la usan (Zod ignora claves de mas que no esten en
    // su esquema, ninguna de estas usa `.strict()`).
    const url = '/api' + rawPath.replace(':id', '1').replace(':cliente', PROPIA) + '?campana=' + encodeURIComponent(PROPIA);
    for (const rol of TODOS_LOS_ROLES) {
      const res = await request(app).get(url).set(auth(rol));
      if (rol === 'ADMIN') assert.notEqual(res.status, 403, `${ruta} con ADMIN no deberia dar 403`);
      else assert.equal(res.status, 403, `${ruta} con ${rol} deberia dar 403 (admin-only), vino ${res.status}`);
    }
  }
});

test('Fase 118 2A: GET /users sin rol de gestion de usuarios NO trae perms ajenos ni lastLogin (redaccion, no 403)', async () => {
  for (const rol of ['CALIDAD', 'INVENTARIO', 'GERENCIA', 'GESTION_HUMANA', 'CLIENTES_DASH', 'SUPERVISOR', 'ASESOR', 'REPORTES']) {
    const res = await request(app).get('/api/users').set(auth(rol));
    assert.equal(res.status, 200);
    const otros = res.body.filter((u) => u.user !== 'demo_' + rol.toLowerCase());
    otros.forEach((u) => {
      assert.deepEqual(u.perms, {}, `${rol} no deberia ver perms de ${u.user}`);
      assert.equal(u.lastLogin, undefined, `${rol} no deberia ver lastLogin de ${u.user}`);
    });
  }
  // AUX_ADMIN con editarUsuarios SI ve la vista completa (fullView), por diseno.
  const resAux = await request(app).get('/api/users').set(auth('AUX_ADMIN'));
  assert.equal(resAux.status, 200);
});

// Fase 151: la lista completa de usuarios es solo para quien gestiona
// usuarios; el resto recibe su propia fila y, como mucho, los asesores de
// sus campanas (sin `user` ni `createdAt` ajenos).
test('Fase 151: GET /users -- lista completa solo ADMIN/AUX_ADMIN; el resto, su fila y asesores de sus campanas', async () => {
  const total = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  for (const rol of ['ADMIN', 'AUX_ADMIN', 'ADMIN_MASTER']) {
    const res = await request(app).get('/api/users').set(auth(rol));
    assert.equal(res.status, 200);
    assert.equal(res.body.length, total, `${rol} deberia ver la lista completa`);
  }
  for (const rol of TODOS_LOS_ROLES.filter((r) => r !== 'ADMIN' && r !== 'AUX_ADMIN')) {
    const res = await request(app).get('/api/users').set(auth(rol));
    assert.equal(res.status, 200);
    assert.ok(res.body.some((u) => u.id === actores[rol].id), `${rol} deberia recibir su propia fila`);
    res.body.filter((u) => u.id !== actores[rol].id).forEach((u) => {
      assert.equal(u.rol, 'ASESOR', `${rol} solo deberia ver asesores ajenos, vino ${u.rol}`);
      assert.equal(u.user, undefined, `${rol} no deberia ver el usuario de otra persona`);
    });
  }
});

// Fase 151: jerarquia sobre el usuario DESTINO -- ninguna accion de gestion
// de un no-admin alcanza una cuenta ADMIN/AUX_ADMIN existente.
test('Fase 151: AUX_ADMIN no edita, resetea, suspende, cambia permisos ni elimina una cuenta ADMIN', async () => {
  const id = actores.ADMIN.id;
  const intentos = [
    request(app).put('/api/users/' + id).set(auth('AUX_ADMIN')).send({ password: 'Tomada#2026xx' }),
    request(app).put('/api/users/' + id).set(auth('AUX_ADMIN')).send({ nombre: 'Otro nombre' }),
    request(app).put('/api/users/' + id + '/password').set(auth('AUX_ADMIN')).send({ password: 'Tomada#2026xx' }),
    request(app).put('/api/users/' + id + '/active').set(auth('AUX_ADMIN')).send({}),
    request(app).put('/api/users/' + id + '/perms').set(auth('AUX_ADMIN')).send({ perms: {} }),
    request(app).delete('/api/users/' + id).set(auth('AUX_ADMIN')),
  ];
  for (const res of await Promise.all(intentos)) {
    assert.equal(res.status, 403, `${res.req.method} ${res.req.path} deberia dar 403, vino ${res.status}`);
  }
  const fila = db.prepare('SELECT active FROM users WHERE id = ?').get(id);
  assert.equal(fila.active, 1, 'la cuenta ADMIN sigue activa');
});

// ══════════════════════════════════════════════════════════════════
// 4) Calidad: canEvaluateCampaign (crear monitoreo) / canManageMonitoreos (editar/borrar)
// ══════════════════════════════════════════════════════════════════
function monitoreoBody(campana) {
  return { campana, asesor: 'Asesor Demo Matriz', fecha: '2026-09-15', canal: 'LLAMADA', answers: { '1': 'SI' } };
}

// Fase 151: el telefono del cliente final solo lo reciben CALIDAD,
// SUPERVISOR, REPORTES y el administrador; el resto (CLIENTES_DASH,
// GERENCIA...) recibe las mismas filas SIN ese campo. El asesor lo sigue
// viendo en sus propios monitoreos.
test('Fase 151: GET /monitoreos -- telefono solo para CALIDAD/SUPERVISOR/REPORTES/ADMIN; el resto recibe las filas sin el campo', async () => {
  // Fase 254: lo crea CALIDAD (desde la Fase 329 todos los roles con acceso ven todos los monitoreos).
  const creado = await request(app).post('/api/monitoreos').set(auth('CALIDAD'))
    .send({ ...monitoreoBody(PROPIA), telefono: '3000000151' });
  assert.equal(creado.status, 201);
  // Fase 343: el telefono vuelve a guardarse con el monitoreo.
  assert.equal(db.prepare('SELECT telefono FROM monitoreos WHERE id = ?').get(creado.body.id).telefono, '3000000151');
  const VEN = ['ADMIN', 'ADMIN_MASTER', 'CALIDAD', 'SUPERVISOR', 'REPORTES'];
  let conAcceso = 0;
  for (const rol of [...TODOS_LOS_ROLES, 'ADMIN_MASTER']) {
    const res = await request(app).get('/api/monitoreos?campana=' + PROPIA).set(auth(rol));
    if (res.status !== 200) continue;
    conAcceso++;
    const fila = res.body.find((m) => m.id === creado.body.id);
    assert.ok(fila, `${rol} deberia recibir la fila`);
    if (VEN.includes(rol)) assert.equal(fila.telefono, '3000000151', `${rol} deberia ver el telefono`);
    else assert.equal('telefono' in fila, false, `${rol} NO deberia recibir el telefono`);
  }
  assert.ok(conAcceso >= 7, 'la prueba cubre a CLIENTES_DASH, GERENCIA y los roles internos');
  const cliente = await request(app).get('/api/monitoreos?campana=' + PROPIA).set(auth('CLIENTES_DASH'));
  assert.equal(cliente.status, 200, 'el cliente sigue recibiendo los monitoreos de su campana');
  // Fase 343: el asesor NUNCA lo recibe, tampoco en sus propios monitoreos (se le asigna la
  // fila directo en la base: la validacion de asesorUserId no es lo que se prueba aqui).
  db.prepare('UPDATE monitoreos SET asesorUserId = ? WHERE id = ?').run(actores.ASESOR.id, creado.body.id);
  const mios = await request(app).get('/api/monitoreos/mios').set(auth('ASESOR'));
  const propio = mios.body.find((m) => m.id === creado.body.id);
  assert.ok(propio, 'el asesor recibe su propio monitoreo');
  assert.equal('telefono' in propio, false, 'el asesor no recibe el telefono');
});

test('Fase 118 2A: POST /monitoreos (crear) solo CALIDAD/SUPERVISOR con acceso a la campana (canEvaluateCampaign)', async () => {
  for (const rol of TODOS_LOS_ROLES) {
    for (const campana of [PROPIA, AJENA]) {
      const res = await request(app).post('/api/monitoreos').set(auth(rol)).send(monitoreoBody(campana));
      const deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && (rol === 'CALIDAD' || rol === 'SUPERVISOR'));
      if (deberiaPasar) assert.notEqual(res.status, 403, `crear monitoreo ${rol}/${campana} no deberia dar 403: ${JSON.stringify(res.body)}`);
      else assert.equal(res.status, 403, `crear monitoreo ${rol}/${campana} deberia dar 403, vino ${res.status}: ${JSON.stringify(res.body)}`);
    }
  }
});

test('Fase 118 2A: PUT/DELETE /monitoreos/:id solo REPORTES con acceso a la campana del monitoreo (canManageMonitoreos), nunca el autor original', async () => {
  // Admin crea un monitoreo real en ORLANT para tener un :id valido que editar/borrar.
  const creado = await request(app).post('/api/monitoreos').set(auth('ADMIN')).send(monitoreoBody(PROPIA));
  assert.equal(creado.status, 201, JSON.stringify(creado.body));
  const id = creado.body.id;
  for (const rol of TODOS_LOS_ROLES) {
    const res = await request(app).put(`/api/monitoreos/${id}`).set(auth(rol)).send({ observaciones: 'editado por matriz 118' });
    const deberiaPasar = rol === 'ADMIN' || rol === 'REPORTES'; // REPORTES tiene campana_ORLANT en el seed
    if (deberiaPasar) assert.notEqual(res.status, 403, `editar monitoreo con ${rol} no deberia dar 403: ${JSON.stringify(res.body)}`);
    else assert.equal(res.status, 403, `editar monitoreo con ${rol} deberia dar 403 (ni CALIDAD, que lo creo, puede editar: solo REPORTES/ADMIN), vino ${res.status}`);
  }
  const borrar = await request(app).delete(`/api/monitoreos/${id}`).set(auth('CLIENTES_DASH'));
  assert.equal(borrar.status, 403);
});

// ══════════════════════════════════════════════════════════════════
// 5) Modulos internos: Inventario / Gerencia / Gestion Humana (escritura)
// ══════════════════════════════════════════════════════════════════
test('Fase 118 2A: /inventario/* retirado (Fase 383): 410 para todos los roles, nadie escribe', async () => {
  const body = { nombre: 'Item matriz 118', cantidad: 1 };
  for (const rol of TODOS_LOS_ROLES) {
    const res = await request(app).post('/api/inventario/items').set(auth(rol)).send(body);
    assert.equal(res.status, 410, `${rol} deberia dar 410, vino ${res.status}`);
  }
});

test('Fase 118 2A: POST /gerencia/kpis exige canLoadData (cargarDatos) y el modulo Gerencia -- del seed, solo el administrador tiene los dos', async () => {
  // Desde el 28/12/2026 cargar KPIs pide las dos cosas: el permiso generico
  // "Cargar Datos" (GERENCIA no lo trae: solo lee) y el modulo de Gerencia,
  // el mismo que se pide para leerlos y para abrir la pantalla (REPORTES no
  // lo trae). Quien tiene los dos se prueba en permisos-28dic.test.js.
  const body = { periodo: '2026-09', nombre: 'KPI matriz 118', valor: 1 };
  for (const rol of TODOS_LOS_ROLES) {
    const res = await request(app).post('/api/gerencia/kpis').set(auth(rol)).send(body);
    const deberiaPasar = rol === 'ADMIN';
    if (deberiaPasar) assert.notEqual(res.status, 403, `${rol}: ${JSON.stringify(res.body)}`);
    else assert.equal(res.status, 403, `${rol} deberia dar 403 (faltan cargarDatos o el modulo), vino ${res.status}`);
  }
  // Control explicito: GERENCIA (con acceso de VISTA al modulo) sigue sin
  // poder cargar KPIs -- es la aseveracion central de esta prueba.
  const resGerencia = await request(app).post('/api/gerencia/kpis').set(auth('GERENCIA')).send(body);
  assert.equal(resGerencia.status, 403, 'GERENCIA (solo vista) no deberia poder cargar KPIs');
});

test('Fase GH7: POST /gh/personal (Gestión humana anterior, retirada) da 410 a todos los roles', async () => {
  const body = { nombre: 'Persona matriz 118', fecha_ingreso: '2026-01-15' };
  for (const rol of TODOS_LOS_ROLES) {
    const res = await request(app).post('/api/gh/personal').set(auth(rol)).send(body);
    assert.equal(res.status, 410, `${rol} deberia dar 410, vino ${res.status}`);
  }
});

// ══════════════════════════════════════════════════════════════════
// 6) Las 3 escaladas CRITICAS de la Fase 102 — reconfirmadas explicitamente
// ══════════════════════════════════════════════════════════════════
test('Fase 118 2A / Fase 102 escalada #1: crearUsuarios NO alcanza para crear un ADMIN o AUX_ADMIN', async () => {
  const res = await request(app).post('/api/users').set(auth('AUX_ADMIN')).send({
    nombre: 'Intento Escalada', user: 'intento_escalada_118', password: 'Intento#2026xx', rol: 'ADMIN',
  });
  assert.equal(res.status, 403, JSON.stringify(res.body));
  const res2 = await request(app).post('/api/users').set(auth('AUX_ADMIN')).send({
    nombre: 'Intento Escalada 2', user: 'intento_escalada_118b', password: 'Intento#2026xx', rol: 'AUX_ADMIN',
  });
  assert.equal(res2.status, 403, JSON.stringify(res2.body));
  // Control: AUX_ADMIN SI puede crear un rol no estructural (ej. INVENTARIO) que tenga delegado. S2 (14/12): el
  // auxiliar de demo no trae ningún role_<ROL>; se le delega INVENTARIO solo para este control y se le devuelve igual.
  const auxRow = db.prepare('SELECT id, perms FROM users WHERE id = ?').get(actores.AUX_ADMIN.id);
  db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify({ ...JSON.parse(auxRow.perms), role_INVENTARIO: true }), auxRow.id);
  try {
    const ok = await request(app).post('/api/users').set(auth('AUX_ADMIN')).send({
      nombre: 'Usuario normal 118', user: 'usuario_normal_118', password: 'Normal#2026xx', rol: 'INVENTARIO',
    });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
  } finally {
    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(auxRow.perms, auxRow.id);
  }
});

test('Fase 118 2A / Fase 102 escalada #2: cambiarPassword NO alcanza para resetear la clave de un ADMIN/AUX_ADMIN existente', async () => {
  const objetivo = db.prepare("SELECT id FROM users WHERE rol = 'AUX_ADMIN'").get();
  const res = await request(app).put(`/api/users/${objetivo.id}/password`).set(auth('AUX_ADMIN')).send({ password: 'NuevaClave#2026xx' });
  assert.equal(res.status, 403, JSON.stringify(res.body));
});

test('Fase 118 2A / Fase 102 escalada #3: gestionPermisos NO permite auto-otorgarse isAdmin ni otros permisos propios', async () => {
  // El seed no da gestionPermisos a nadie por defecto -- se lo damos a AUX_ADMIN
  // solo para esta prueba puntual (via admin), que es exactamente el escenario
  // original: "un actor CON gestionPermisos se autoedita".
  const auxRow = db.prepare("SELECT * FROM users WHERE rol = 'AUX_ADMIN'").get();
  const dar = await request(app).put(`/api/users/${auxRow.id}/perms`).set(auth('ADMIN')).send({ version: versionCuenta(auxRow), perms: { gestionPermisos: true, crearUsuarios: true, editarUsuarios: true, cambiarPassword: true, suspenderUsuarios: false, eliminarUsuarios: false } });
  assert.equal(dar.status, 200, JSON.stringify(dar.body));
  const reLogin = await request(app).post('/api/auth/login').send({ user: 'demo_aux_admin', password: 'Demo#AUX_ADMIN2026' });
  assert.equal(reLogin.status, 200);
  const tokenAux = reLogin.body.token;
  const autoescalada = await request(app)
    .put(`/api/users/${auxRow.id}/perms`)
    .set({ Authorization: 'Bearer ' + tokenAux })
    .send({ perms: { isAdmin: true } });
  assert.equal(autoescalada.status, 403, JSON.stringify(autoescalada.body));
});

// ══════════════════════════════════════════════════════════════════
// 7) CLIENTES_DASH nunca llega a nada de otra campana/modulo administrativo
//    (resumen agregado, apoyandose en la matriz de arriba + checks propios)
// ══════════════════════════════════════════════════════════════════
test('Fase 118 2A: CLIENTES_DASH -- 0 accesos fuera de ORLANT ni a ningun modulo administrativo', async () => {
  const rutasAdminYModulo = Object.entries(POLITICA).filter(([r, p]) =>
    r.startsWith('GET') && (p.tipo === 'admin' || p.tipo.startsWith('modulo:') || p.tipo === 'dataLoaderGlobal')
  );
  for (const [ruta] of rutasAdminYModulo) {
    const [, rawPath] = ruta.split(' ');
    // Fase 122: mismo agregado inofensivo de `?campana=` que la prueba de
    // arriba ("rutas admin bloquean...") -- GET /alias-asesores la exige.
    const url = '/api' + rawPath.replace(':id', '1').replace(':cliente', PROPIA) + '?campana=' + encodeURIComponent(PROPIA);
    const res = await request(app).get(url).set(auth('CLIENTES_DASH'));
    assert.equal(res.status, 403, `CLIENTES_DASH en ${ruta} deberia dar 403, vino ${res.status}`);
  }
  for (const [ruta, pol] of Object.entries(POLITICA)) {
    if (!ruta.startsWith('GET') || (pol.tipo !== 'scopedRead' && pol.tipo !== 'scopedReadOrAdmin')) continue;
    const [, rawPath] = ruta.split(' ');
    let urlAjena = '/api' + rawPath.replace(':cliente', AJENA) + (rawPath.includes(':cliente') ? '' : '?campana=' + encodeURIComponent(AJENA));
    const extra = EXTRA_QUERY[ruta];
    if (extra) urlAjena += '&' + Object.entries(extra).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    const res = await request(app).get(urlAjena).set(auth('CLIENTES_DASH'));
    assert.equal(res.status, 403, `CLIENTES_DASH en ${ruta}?campana=AJENA deberia dar 403, vino ${res.status}`);
  }
});

// ══════════════════════════════════════════════════════════════════
// Fase 149 (auditoria 148, hallazgo medio): nombres de asesor en Mobilize
// -- Llamadas Unicas, Llamadas de salida y Encuesta usan la MISMA regla
// puedeVerAsesores. Esta matriz siembra a todos con acceso SOLO a ORLANT
// (fuera de CAMPANAS_ASESOR_VISIBLE_CLIENTE): el cliente (CLIENTES_DASH)
// pasa el campaignAccess pero NO recibe la lista de asesores ni puede
// filtrar por ?agente=; los roles internos con acceso SI. MOBILIZE sigue
// ajena (403) para todo no-admin, como en el resto de la matriz.
// ══════════════════════════════════════════════════════════════════
const RUTAS_OPCIONES_ASESOR = ['/calidad/llamadas-unicas/opciones', '/calidad/llamadas-salida/opciones', '/calidad/encuestas/opciones'];
const RUTAS_FILTRO_AGENTE = [
  '/calidad/llamadas-unicas/resumen', '/calidad/llamadas-unicas/por-mes',
  '/calidad/llamadas-salida/resumen', '/calidad/llamadas-salida/por-mes',
  '/calidad/encuestas/resumen', '/calidad/encuestas/comentarios',
];

test('Fase 149: /opciones de Llamadas Unicas, Salida y Encuesta -- lista de asesores solo para quien puedeVerAsesores (10 roles x propia/ajena)', async () => {
  for (const ruta of RUTAS_OPCIONES_ASESOR) {
    for (const rol of TODOS_LOS_ROLES) {
      for (const campana of [PROPIA, AJENA]) {
        const res = await request(app).get('/api' + ruta + '?campana=' + campana).set(auth(rol));
        const conAcceso = rol === 'ADMIN' || (campana === PROPIA && quienDeberiaPasarScoped(rol));
        if (!conAcceso) {
          assert.equal(res.status, 403, `${rol} ${campana} ${ruta}`);
          continue;
        }
        assert.equal(res.status, 200, `${rol} ${campana} ${ruta}: ${JSON.stringify(res.body)}`);
        if (rol === 'CLIENTES_DASH') assert.equal(res.body.agentes, undefined, `${ruta}: el cliente de ${campana} no recibe nombres de asesor`);
        else assert.ok(Array.isArray(res.body.agentes), `${ruta}: ${rol} (interno) recibe la lista de asesores`);
      }
    }
  }
});

test('Fase 149: filtro ?agente= de Llamadas Unicas, Salida y Encuesta -- 403 para el cliente de ORLANT, pasa para internos con acceso', async () => {
  for (const ruta of RUTAS_FILTRO_AGENTE) {
    for (const rol of TODOS_LOS_ROLES) {
      for (const campana of [PROPIA, AJENA]) {
        const res = await request(app).get('/api' + ruta + '?campana=' + campana + '&agente=Asesor%20X').set(auth(rol));
        const deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && quienDeberiaPasarScoped(rol) && rol !== 'CLIENTES_DASH');
        if (deberiaPasar) assert.equal(res.status, 200, `${rol} ${campana} ${ruta}?agente=: ${JSON.stringify(res.body)}`);
        else assert.equal(res.status, 403, `${rol} ${campana} ${ruta}?agente= deberia dar 403, vino ${res.status}`);
      }
      // Sin ?agente= el cliente de ORLANT sigue viendo los agregados de su campaña.
      if (rol === 'CLIENTES_DASH') {
        const sinFiltro = await request(app).get('/api' + ruta + '?campana=' + PROPIA).set(auth(rol));
        assert.equal(sinFiltro.status, 200, `${ruta} sin ?agente= para el cliente`);
      }
    }
  }
});

test('Fase 153: GET /centro-cargas/:cliente -- solo quien carga datos Y tiene acceso a ese cliente', async () => {
  for (const rol of TODOS_LOS_ROLES) {
    for (const campana of [PROPIA, AJENA]) {
      const res = await request(app).get('/api/centro-cargas/' + encodeURIComponent(campana)).set(auth(rol));
      const deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && quienDeberiaPasarCargaGlobalModulo(rol)); // Fase 299: + SUPERVISOR
      if (deberiaPasar) assert.equal(res.status, 200, rol + ' ' + campana + ': ' + JSON.stringify(res.body));
      else assert.equal(res.status, 403, rol + ' ' + campana + ' NO deberia ver el Centro de cargas');
    }
  }
});

test('Fase 153: GET /centro-cargas/:cliente/:carga/:mes/datos -- mismo criterio (carga datos Y acceso al cliente)', async () => {
  for (const rol of TODOS_LOS_ROLES) {
    for (const campana of [PROPIA, AJENA]) {
      const res = await request(app).get('/api/centro-cargas/' + encodeURIComponent(campana) + '/flujo_llamadas/2026-08/datos').set(auth(rol));
      const deberiaPasar = rol === 'ADMIN' || (campana === PROPIA && quienDeberiaPasarCargaGlobalModulo(rol)); // Fase 299: + SUPERVISOR
      if (deberiaPasar) assert.equal(res.status, 200, rol + ' ' + campana + ': ' + JSON.stringify(res.body));
      else assert.equal(res.status, 403, rol + ' ' + campana + ' NO deberia descargar lo cargado');
    }
  }
});

// Fase 153 (Centro de cargas, PR 5): cargar_<modulo> para CALIDAD. El seed
// trae a CALIDAD SIN ningun cargar_ (apagado por defecto): las rutas de carga
// le dan 403. Con cargar_llamadas_unicas: solo ese modulo y solo su cliente
// (PROPIA); el resto de roles no cambia (ver fase153-permisos-modulo.test.js
// para Eliminar/Deshacer/plantillas/Trafico en detalle).
test('Fase 153 PR 5: CALIDAD sin cargar_<modulo> no sube, no elimina, no deshace; con el permiso, solo ese modulo y su cliente', async () => {
  // Fase 310: una carga debe ser de un modulo de la campaña (registro de clientes); solo en esta base de prueba
  // se le agrega a PROPIA el modulo que esta prueba usa para los permisos de CALIDAD.
  { const r = db.prepare('SELECT modulos FROM clientes_registro WHERE nombre = ?').get(PROPIA); const m = JSON.parse((r && r.modulos) || '[]');
    if (r && !m.includes('llamadas_unicas')) db.prepare('UPDATE clientes_registro SET modulos = ? WHERE nombre = ?').run(JSON.stringify(m.concat(['llamadas_unicas'])), PROPIA); }
  const id = actores.CALIDAD.id;
  const original = db.prepare('SELECT perms FROM users WHERE id = ?').get(id).perms;
  const lu = (campana) => ({ campana, archivoNombre: 'm.xlsx', filas: [['Asesor M', '2026-08-05', 'CONTESTADA', 'SKILL M']] });
  const rutasCentro = (campana) => [
    ['get', '/api/centro-cargas/' + campana],
    ['get', '/api/centro-cargas/' + campana + '/llamadas_unicas/2026-08/datos'],
    ['delete', '/api/centro-cargas/' + campana + '/llamadas_unicas/2026-08'],
    ['post', '/api/centro-cargas/versiones/999999/deshacer'],
  ];
  try {
    assert.ok(!Object.keys(JSON.parse(original || '{}')).some((k) => k.startsWith('cargar_')), 'el seed no trae ningun cargar_');
    for (const [m, url] of rutasCentro(PROPIA)) {
      const st = (await request(app)[m](url).set(auth('CALIDAD'))).status;
      assert.ok(st === 403 || (url.includes('/deshacer') && st === 404), `sin permiso: ${m} ${url} -> ${st}`);
    }
    assert.equal((await request(app).post('/api/calidad/llamadas-unicas/carga').set(auth('CALIDAD')).send(lu(PROPIA))).status, 403);

    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify(Object.assign(JSON.parse(original || '{}'), { cargar_llamadas_unicas: true })), id);
    const centro = await request(app).get('/api/centro-cargas/' + PROPIA).set(auth('CALIDAD'));
    assert.equal(centro.status, 200, JSON.stringify(centro.body));
    assert.ok(centro.body.modulos.every((mod) => mod.id === 'llamadas_unicas'), 'solo su modulo');
    assert.equal((await request(app).get('/api/centro-cargas/' + AJENA).set(auth('CALIDAD'))).status, 403, 'cliente ajeno');
    assert.equal((await request(app).post('/api/calidad/llamadas-unicas/carga').set(auth('CALIDAD')).send(lu(PROPIA))).status, 201);
    assert.equal((await request(app).post('/api/calidad/llamadas-unicas/carga').set(auth('CALIDAD')).send(lu(AJENA))).status, 403);
    assert.equal((await request(app).delete('/api/centro-cargas/' + PROPIA + '/tipificacion_llamadas/2026-08').set(auth('CALIDAD'))).status, 403, 'otro modulo');
    // Los demas roles del seed siguen igual que antes (sin cargarDatos no entran).
    // Fase 299: el SUPERVISOR si entra a su cliente (no al ajeno).
    assert.equal((await request(app).get('/api/centro-cargas/' + PROPIA).set(auth('SUPERVISOR'))).status, 200, 'SUPERVISOR en su cliente');
    assert.equal((await request(app).get('/api/centro-cargas/' + AJENA).set(auth('SUPERVISOR'))).status, 403, 'SUPERVISOR en cliente ajeno');
    for (const rol of ['GERENCIA', 'CLIENTES_DASH', 'ASESOR']) {
      assert.equal((await request(app).get('/api/centro-cargas/' + PROPIA).set(auth(rol))).status, 403, rol);
    }
    assert.equal((await request(app).get('/api/centro-cargas/' + PROPIA).set(auth('REPORTES'))).status, 200, 'REPORTES sigue igual');
  } finally {
    db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(original, id);
  }
});
