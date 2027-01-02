// server.js — API REST de InConexion Platform.
//
// La app se construye en createApp() para poder montarla en pruebas sin abrir
// un puerto. El arranque real (listen + graceful shutdown) solo ocurre cuando
// este archivo se ejecuta directamente (node server.js).
//
// Las rutas viven en routes/*.js, un router de Express por dominio (auth,
// usuarios, calidad, umbrales, trafico, dashboards, inventario, gerencia,
// gestion-humana, historial) — server.js solo hace el setup de la app
// (seguridad, CORS, rate limiting, estatico) y monta cada router en el mismo
// ORDEN en que las rutas vivian antes en este archivo (Radiografia
// InConexion, #3): el router de Calidad va antes que el de Trafico a
// proposito porque su middleware de no-cache usa el prefijo '/calidad', que
// tambien cubre las rutas /calidad/trafico/* del router de Trafico — igual
// que en el monolito original, donde ese middleware (definido junto a
// Calidad) ya alcanzaba a esas rutas de Trafico, definidas mas abajo en el
// mismo archivo. Ningun otro par de routers comparte prefijo, asi que el
// resto del orden no afecta el comportamiento.
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const db = require('./db');
const cspModo = require('./csp-modo'); // S8: interruptor de la CSP estricta
const cspInformes = require('./csp-informes'); // S8 (21/12/2026): conteos de la CSP en modo informe
const { requireActor, identidadParaLimiteDeTasa, actorDeLaPeticion } = require('./auth');
const { crearCacheDatos } = require('./cache-datos');
const { wrap } = require('./routes/shared');
const { crearTopeCargas, rutaNormalizada } = require('./cargas-simultaneas');
// Fase 95 (tema D): version de la app, unica fuente de verdad
// (package.json) -- se expone en /health y en el pie de la interfaz.
const APP_VERSION = require('./package.json').version;

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

// Revisión S8 (17/12/2026): huella de cada <script> en línea de la página (hoy 4: versión, tema, barra lateral y Chart.js), para
// la CSP. Se saca de la página tal como se entrega, así no hay que mantenerla a mano. El navegador lee los saltos como \n.
function huellasEnLinea(html) {
  return [...html.replace(/\r\n?/g, '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
}

// ── CORS ─────────────────────────────────────────────────────
// Lista blanca explicita. Nunca origin:true. En dev sin CORS_ORIGIN se permite
// localhost; en produccion config.js ya obligo a definir CORS_ORIGIN.
function buildCorsOptions() {
  const allowed = new Set(config.corsOrigins);
  return {
    credentials: true,
    origin(origin, cb) {
      // Peticiones same-origin / curl / apps nativas no mandan Origin.
      if (!origin) return cb(null, true);
      if (allowed.has(origin)) return cb(null, true);
      if (
        !config.isProduction &&
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)
      ) {
        return cb(null, true);
      }
      return cb(new Error(`Origen no permitido por CORS: ${origin}`));
    },
  };
}

// ══════════════════════════════════════════════════════════════
// APP
// ══════════════════════════════════════════════════════════════
function createApp() {
  const app = express();

  // Detras de un reverse proxy (Caddy/Nginx) para que el rate-limit y los logs
  // vean la IP real del cliente y no la del proxy.
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  // Compresion gzip/brotli a nivel de Express. En produccion Caddy YA
  // comprime (`encode gzip zstd` en deploy/Caddyfile, verificado en vivo con
  // curl -H "Accept-Encoding: gzip" contra produccion) asi que esto es
  // redundante ahi -- pero deja la respuesta comprimida tambien cuando la app
  // corre SIN ese proxy delante (dev local, el smoke test de CI que le pega
  // directo al contenedor en :3000, o si el reverse proxy cambia a futuro).
  app.use(compression());

  // Cabeceras de seguridad + CSP explicito.
  let huellasIndice = ''; // se calcula una vez, en la primera respuesta
  // Revisión S8 (17/12/2026), primera etapa: un <script> en línea solo corre si está en index.html (por su huella), así que
  // uno inyectado, un iframe srcdoc o un enlace javascript: quedan bloqueados. Los manejadores onclick=, onchange=… (unos 800,
  // index.html y los que arma el JS) siguen permitidos (script-src-attr) solo en la política permisiva, la de respaldo.
  // script-src queda como estaba solo para navegadores viejos que no conocen las otras dos (Safari anterior a 15.4).
  // Fase 114: xlsx.full.min.js (SheetJS) se sirve ahora desde la
  // propia app (public/js/vendor/) en vez de cdnjs.cloudflare.com -- ya no
  // hace falta permitir ningun origen externo en script-src.
  const huellas = () => (huellasIndice = huellasIndice || huellasEnLinea(indiceHtmlConVersion()));
  const directivasCsp = (extra) => ({
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    scriptSrcElem: ["'self'", huellas],
    scriptSrcAttr: ["'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:'],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'self'"],
    formAction: ["'self'"],
    ...(config.isProduction ? { upgradeInsecureRequests: [] } : {}),
    ...extra,
  });
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  // Revisión S8, segunda etapa (21/12/2026, OK del usuario): la CSP estricta es la MISMA política sin ningún manejador en
  // línea (script-src-attr 'none' y script-src sin 'unsafe-inline'). Es OBLIGATORIA; con el interruptor de csp-modo.js
  // vuelve a como estaba (la permisiva obligatoria y la estricta en modo informe) sin tocar código. En los dos casos el
  // navegador avisa a /api/csp-informe de lo que bloquea o bloquearía (csp-informes.js guarda solo conteos).
  // upgrade-insecure-requests no vale en modo informe (el navegador lo ignora y se queja): fuera.
  const estrictas = directivasCsp({ scriptSrc: ["'self'", huellas], scriptSrcAttr: ["'none'"], reportUri: [cspInformes.RUTA] });
  const cspEstricta = helmet.contentSecurityPolicy({ useDefaults: false, directives: estrictas });
  const cspPermisiva = helmet.contentSecurityPolicy({ useDefaults: false, directives: directivasCsp() });
  const cspSoloInforme = helmet.contentSecurityPolicy({
    useDefaults: false,
    reportOnly: true,
    directives: (({ upgradeInsecureRequests, ...d }) => d)(estrictas),
  });
  app.use((req, res, next) => {
    if (cspModo.estricta(db)) return cspEstricta(req, res, next);
    cspPermisiva(req, res, (err) => (err ? next(err) : cspSoloInforme(req, res, next)));
  });

  // Fase 151: la app no usa camara, microfono, ubicacion, pagos ni USB --
  // se niegan explicitamente (pantalla completa sigue permitida: la usan
  // los dashboards).
  app.use((req, res, next) => {
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    next();
  });

  app.use(cors(buildCorsOptions()));
  // Fase 72 (hallazgo N2): 100kb se quedaba corto para cargas reales de
  // Trafico (traficoCargaBody admite hasta 5000 filas, que en JSON ya pasan
  // de 100kb con datos reales de varios meses). Sigue habiendo un limite
  // (nunca sin limite -- eso es lo que evita un body gigante como intento
  // de DoS), solo se sube a un tamano que cubre con margen las cargas mas
  // grandes que ya permite validation.js.
  //
  // Fase 77: Tipificacion de ORLANT (~15.000 filas/mes solo Llamadas, en
  // crecimiento) no cabe con margen en 2mb -- medido contra datos reales:
  // 14.940 filas en formato array ya pesan ~1.4mb, y el stress-test pedido
  // de 30.000 filas pesa ~2.8mb (supera el limite global). En vez de subir
  // el limite GLOBAL (2mb sigue siendo lo correcto para el resto de rutas,
  // que no tienen este volumen), solo estas rutas usan un limite mayor
  // (8mb, holgado para varios años de crecimiento) -- el resto de la API
  // sigue exactamente en 2mb.
  //
  // Fase 122 (hallazgo real en produccion): Agendas de ORLANT se diseño
  // para ~7.500 filas/mes (AGENDAS.xlsx de abril 2025, el unico archivo
  // real hasta entonces) -- "en arrays el mismo archivo pesa ~35% menos,
  // con margen comodo" (Fase 78). El archivo real de agosto-septiembre/2026
  // (2 meses juntos, 24.186 filas) pesa 4.91mb -- mas del doble del limite
  // global de 2mb. Confirmado al intentar la carga real: 413 "Cuerpo de la
  // peticion demasiado grande", la carga NUNCA llego a escribir nada (el
  // body se rechaza completo ANTES del handler). Mismo tratamiento que
  // Tipificacion: estas 2 rutas de Agendas se agregan a la lista de limite
  // mayor, en vez de subir el limite global.
  //
  // Fase 149 (auditoria 148, hallazgo bajo): la Encuesta de Mobilize ya se
  // valida en el navegador con el limite mayor (CARGAS_LIMITE_MAYOR_BYTES,
  // 8mb) -- un archivo de 2-8mb pasaba el aviso del navegador y despues el
  // servidor lo rechazaba con 413. Se alinea el servidor (carga e impacto,
  // que mandan el mismo body).
  const RUTAS_LIMITE_MAYOR = [
    '/api/calidad/tipificacion/carga', '/api/calidad/tipificacion/carga/impacto',
    '/api/calidad/agendas/carga', '/api/calidad/agendas/carga/impacto',
    '/api/calidad/encuestas/carga', '/api/calidad/encuestas/carga/impacto',
    // Fase 150: mismo desfase que tenia la Encuesta (8mb en el navegador,
    // 2mb aqui) en Llamadas Unicas y en WhatsApp por rangos de minutos.
    '/api/calidad/llamadas-unicas/carga', '/api/calidad/llamadas-unicas/carga/impacto',
    '/api/calidad/llamadas-abandonadas/carga', '/api/calidad/llamadas-abandonadas/carga/impacto', // Fase 191
    '/api/calidad/llamadas-no-conectadas/carga', '/api/calidad/llamadas-no-conectadas/carga/impacto', // Fase 194
    '/api/calidad/whatsapp-tiempos/carga', '/api/calidad/whatsapp-tiempos/carga/impacto',
    '/api/orlant/sta/cargas', // Fase STA: base de Gestión STA (filas leídas + Excel original)
    '/api/orlant/sta/historico', // STA13 (25/11): histórico con gestión; septiembre (4.933 filas) pesa ≈2,4 MB
    '/api/orlant/equidad/cargas/polizas', '/api/orlant/equidad/cargas/prepagada', '/api/orlant/equidad/cargas/particulares', // Equidad profesionales (24/11)
    '/api/tickets', // pedido 7 de Edwin (23/11/2026): ticket con 1 adjunto de hasta 3 MB (≈4 MB en base64)
  ];
  const jsonLimiteNormal = express.json({ limit: '2mb' });
  const jsonLimiteMayor = express.json({ limit: '8mb' });
  // Fase 215: montar una base de Televentas (SURA) manda el resultado
  // procesado mas el Excel original (base64) en un solo cuerpo. Solo el
  // administrador llega aqui (el tope de cargas responde 403 al resto sin
  // leer el cuerpo).
  const RUTA_SURA_BASE = /^\/api\/sura-televentas\/[^/]+\/bases\/[^/]+\/[^/]+$/;
  const jsonLimiteSura = express.json({ limit: '40mb' });
  // 22/12/2026: una base de Inasistencia (u Ordenamiento 3P) de ORLANT manda sus filas ya leídas, unos 0,5 KB cada una y
  // hasta 50.000. Como en SURA, el tope de cargas responde 403 sin leer el cuerpo a quien no puede cargar.
  const RUTA_INAORD_BASE = /^\/api\/orlant\/gestion\/(ina|ord)\/cargas$/;
  const jsonLimiteInaord = express.json({ limit: '30mb' });
  // Fase GH3: un soporte de Talento humano de hasta 8 MB llega en base64 (≈10,7 MB).
  const jsonLimiteSoportes = express.json({ limit: '12mb' });
  // Fase 154: el login es la unica ruta que lee un cuerpo sin sesion; su
  // cuerpo es usuario + contrasena, nunca mas de unos pocos KB.
  const jsonLogin = express.json({ limit: '16kb' });
  const RUTA_LOGIN = '/api/auth/login';
  function tieneCuerpo(req) {
    return req.headers['transfer-encoding'] !== undefined ||
      (req.headers['content-length'] !== undefined && req.headers['content-length'] !== '0');
  }
  // Responde sin procesar el cuerpo: se descarta tal como llega (cuesta red,
  // no CPU), para que el navegador reciba la respuesta (ej. "Tu sesion
  // expiro") en vez de una conexion cortada a mitad de la subida.
  // Se responde al terminar de llegar (responder antes corta la conexion);
  // mas de 8 MB (el mayor limite de la API) corta sin esperar.
  const TOPE_DESCARTE_BYTES = 8 * 1024 * 1024;
  function responderSinLeerCuerpo(req, res, status, cuerpo) {
    let recibidos = 0;
    let respondido = false;
    const responder = () => {
      if (respondido) return;
      respondido = true;
      res.status(status).json(cuerpo);
    };
    if (req.complete) return responder();
    req.on('data', (trozo) => {
      recibidos += trozo.length;
      if (recibidos > TOPE_DESCARTE_BYTES) {
        res.set('Connection', 'close');
        responder();
        req.destroy();
      }
    });
    req.on('end', responder);
    req.on('error', () => {});
    req.resume();
  }
  // Fase 154: se monta DESPUES de los limitadores de tasa (mas abajo), y sin
  // sesion valida el cuerpo ni se lee (401) -- antes, cualquiera sin cuenta
  // hacia procesar un JSON de hasta 8 MB, incluso con el limite ya agotado.
  function exigirSesionParaCuerpo(req, res, next) {
    if (!tieneCuerpo(req) || rutaNormalizada(req) === RUTA_LOGIN) return next();
    if (!identidadParaLimiteDeTasa(req)) {
      // Mismos mensajes que requireActor (con token vencido o sin token).
      const conToken = String(req.headers.authorization || '').startsWith('Bearer ');
      return responderSinLeerCuerpo(req, res, 401, { error: conToken ? 'Sesión inválida o expirada' : 'No autenticado' });
    }
    // Fase 157: ademas de la firma, una sesion vigente (no cerrada, sin
    // cambio de clave despues, usuario que existe y activo), como requireActor.
    const actor = actorDeLaPeticion(req);
    if (!actor) return responderSinLeerCuerpo(req, res, 401, { error: 'No autenticado' });
    if (!actor.isMasterAdmin && !actor.active) {
      return responderSinLeerCuerpo(req, res, 403, { error: 'Usuario suspendido. Contacte al administrador.' });
    }
    if (!req.is('application/json')) return responderSinLeerCuerpo(req, res, 415, { error: 'El cuerpo de la peticion debe ser JSON' });
    next();
  }
  function leerCuerpoJson(req, res, next) {
    if (!tieneCuerpo(req)) return next();
    if (rutaNormalizada(req) === RUTA_LOGIN) return jsonLogin(req, res, next);
    if (RUTAS_LIMITE_MAYOR.includes(rutaNormalizada(req))) return jsonLimiteMayor(req, res, next);
    if (req.method === 'POST' && RUTA_SURA_BASE.test(rutaNormalizada(req))) return jsonLimiteSura(req, res, next);
    if (req.method === 'POST' && RUTA_INAORD_BASE.test(rutaNormalizada(req))) return jsonLimiteInaord(req, res, next);
    // Fase GH2: cada sección de Talento humano va entera (hasta 6 MB; la revisa gh-estado.js).
    if (req.method === 'PUT' && /^\/api\/gh\/estado\/[a-z0-9_]{1,60}$/.test(rutaNormalizada(req))) return jsonLimiteMayor(req, res, next);
    if (req.method === 'POST' && rutaNormalizada(req) === '/api/gh/archivos') return jsonLimiteSoportes(req, res, next);
    // P2 (07/12/2026): el Inventario manda las secciones que cambiaron, y sus actas firmadas (PDF de hasta 8 MB).
    if (req.method === 'PUT' && rutaNormalizada(req) === '/api/inv/estado') return jsonLimiteMayor(req, res, next);
    if (req.method === 'POST' && rutaNormalizada(req) === '/api/inv/codigos/revisar') return jsonLimiteMayor(req, res, next); // las filas de un Excel
    if (req.method === 'POST' && /^\/api\/tickets\/soporte\/\d{1,10}\/foto$/.test(rutaNormalizada(req))) return jsonLimiteMayor(req, res, next); // 30/12/2026: hasta 5 MB
    if (req.method === 'POST' && ['/api/inv/archivos', '/api/inv/soportes'].includes(rutaNormalizada(req))) return jsonLimiteSoportes(req, res, next);
    return jsonLimiteNormal(req, res, next);
  }

  // Logging de accesos. morgan NO registra cuerpos ni el header Authorization.
  if (!config.isTest) {
    // Fase 151: en produccion, mismo formato "combined" pero SIN la query
    // de la URL (los filtros pueden llevar nombres de asesores, ej.
    // ?agente=) -- el log va a CloudWatch.
    morgan.token('ruta-sin-query', (req) => String(req.originalUrl || req.url || '').split('?')[0]);
    app.use(morgan(config.isProduction
      ? ':remote-addr - :remote-user [:date[clf]] ":method :ruta-sin-query HTTP/:http-version" :status :res[content-length] ":user-agent"'
      : 'dev'));
  }

  // ── Rate limiting ──────────────────────────────────────────
  // Global sobre toda la API para frenar abuso; login mas estricto encima
  // (ese limitador vive junto a la ruta de login, en routes/auth.js).
  //
  // Fase 130 (Parte 7, hallazgo real en produccion): un solo limitador por
  // IP hacia que una oficina entera (varios clientes reales detras del
  // mismo NAT) compartiera un unico cupo de 300 peticiones/15min -- una
  // revision administrativa completa (~70 peticiones) ya se comia casi un
  // cuarto de ese cupo compartido. Ahora son DOS limitadores mutuamente
  // excluyentes (cada peticion cuenta en uno solo, nunca en los dos):
  //   - authLimiter: peticion CON sesion valida -- clave POR USUARIO
  //     (identidadParaLimiteDeTasa), limite holgado (RATE_LIMIT_MAX_AUTENTICADO).
  //   - anonLimiter: peticion SIN sesion (o con token invalido/expirado) --
  //     clave por IP, limite sin cambios (RATE_LIMIT_MAX).
  // `skip` decide cual aplica; como ninguno de los dos vuelve a decodificar
  // el token en el otro (misma funcion, mismo resultado), nunca se cuenta
  // una peticion dos veces.
  // Fase 154: el 429 se responde sin procesar el cuerpo (ver responderSinLeerCuerpo).
  const limiteAgotado = (req, res, next, opciones) => responderSinLeerCuerpo(req, res, opciones.statusCode, opciones.message);
  const authLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.maxAutenticado,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => !identidadParaLimiteDeTasa(req),
    keyGenerator: (req) => identidadParaLimiteDeTasa(req),
    message: { error: 'Demasiadas peticiones. Intenta de nuevo mas tarde.' },
    handler: limiteAgotado,
  });
  const anonLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => !!identidadParaLimiteDeTasa(req),
    message: { error: 'Demasiadas peticiones. Intenta de nuevo mas tarde.' },
    handler: limiteAgotado,
  });

  const api = express.Router();
  // 05/12/2026 (deuda técnica, seguridad): ninguna respuesta de la API se guarda en el navegador por defecto (equipos
  // compartidos): `no-store` en todo /api, también en los errores (401, 403, 404, 429). Va antes del límite de tasa
  // para cubrir su 429. Una ruta con otra política la pone ella misma después (p. ej. «private, no-cache»).
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // Fase 154: limite de tasa -> sesion -> tope de cargas -> cuerpo -> rutas.
  // S8 (21/12/2026): los informes de la CSP llegan sin sesión; van ANTES de los límites generales, con su propio límite
  // por IP (no gastan el cupo anónimo del que depende el login) y su propio lector de cuerpo de 16 KB.
  cspInformes.montar(app, db);
  app.use('/api', authLimiter, anonLimiter);
  // Fase 154: tope de cargas simultaneas, despues de la sesion y antes de
  // leer el cuerpo (ver cargas-simultaneas.js).
  const topeCargas = crearTopeCargas({
    max: config.cargasSimultaneasMax,
    tiempoCuerpoMs: config.cargasTiempoCuerpoMs,
    responderSinLeerCuerpo,
  });
  // Fase 357 (D): con un token «ver como» (solo lectura) no pasa nada que no sea leer.
  // Fase W10 (26/11/2026): la entrada B1 del agente de la oficina (POST /api/wolkvox/agente/flujo) se retiró
  // con la réplica «MOBILIZE PRUEBAS API», que era su único destino.
  app.use('/api', require('./auth').bloqueoSoloLecturaVerComo);
  app.use(exigirSesionParaCuerpo);
  app.use(topeCargas.middleware);
  app.use(leerCuerpoJson);
  // Fase 161: cache de las respuestas de datos (ver cache-datos.js).
  // CACHE_DATOS=0 la apaga (para comparar con y sin cache).
  if (process.env.CACHE_DATOS !== '0') app.use('/api', crearCacheDatos(db, { actorDeLaPeticion }));
  app.use('/api', api);

  // Fase 79 (hallazgo real: una pestana abierta desde antes de un deploy
  // sigue con el JS viejo en memoria -- un deploy real no puede "empujar"
  // el cambio a una pestana que nunca se recarga). BUILD_ID se fija UNA
  // sola vez al arrancar el proceso (un deploy real siempre reinicia el
  // proceso) -- se usa mas abajo para versionar los scripts/estilos de
  // index.html (?v=), y aqui se expone en /health para que el navegador
  // pueda comparar su propia version (window.__BUILD_ID__, ver
  // indiceHtmlConVersion mas abajo) contra la del servidor y avisar si
  // quedo desactualizado (ver cargas.js, _cargasAvisarSiVersionVieja).
  const BUILD_ID = String(Date.now());

  // ── Salud (publica) ───────────────────────────────────────
  // Revisión S9 (14/12/2026): sin la medida de bcrypt (es pública); queda en el log del servidor al arrancar.
  api.get('/health', (req, res) => res.json({ ok: true, buildId: BUILD_ID, version: APP_VERSION }));

  // ── Estado de datos de demostracion (scripts/seed-demo.js) ─────────────
  // Cualquier usuario autenticado puede leerlo: es lo que pinta el banner
  // "DATOS DE DEMOSTRACION" en el frontend, y debe verse en TODOS los roles,
  // no solo el administrador. `activo` sale de si hay algo marcado en
  // seed_demo_marcas — se enciende solo al sembrar y se apaga solo al
  // limpiar (seed:demo:limpiar), sin desplegar nada.
  //
  // DECISION (Cartera con datos reales, resto en demo): el banner se queda
  // GLOBAL, no por campana. Hacerlo por campana exigiria agregar columnas de
  // alcance a seed_demo_marcas y reescribir esta ruta con un filtro por
  // cliente/campana en cada dashboard — un cambio real de schema, no solo de
  // lectura. Mientras Cartera sea la unica campana con datos reales, el
  // banner sigue mostrandose en TODA la app (incluida Cartera) hasta que se
  // limpien los datos de demo de las 11 campanas restantes con
  // `seed:demo:limpiar` — evita el riesgo de que alguien vea un dashboard
  // sin el aviso y asuma que es real cuando solo Cartera lo es.
  api.get(
    '/seed-demo/estado',
    requireActor,
    wrap((req, res) => {
      res.set('Cache-Control', 'no-store');
      const row = db.prepare('SELECT COUNT(*) AS c FROM seed_demo_marcas').get();
      res.json({ activo: row.c > 0, marcas: row.c });
    })
  );

  // ── Routers por dominio (routes/*.js) ──────────────────────
  // Ver la nota de orden al inicio del archivo: calidad debe montarse antes
  // que trafico.
  api.use(require('./routes/auth'));
  api.use(require('./routes/usuarios'));
  api.use(require('./routes/calidad'));
  api.use(require('./routes/umbrales'));
  api.use(require('./routes/trafico'));
  api.use(require('./routes/trafico-whatsapp'));
  api.use(require('./routes/agendas'));
  api.use(require('./routes/efectividad-agendamiento'));
  api.use(require('./routes/alias-asesores'));
  api.use(require('./routes/errores')); // Fase 284
  api.use(require('./routes/tipificaciones'));
  api.use(require('./routes/llamadas-unicas'));
  api.use(require('./routes/llamadas-salida'));
  api.use(require('./routes/whatsapp-tiempos'));
  api.use(require('./routes/calidad-resumen')); // Fase 172
  api.use(require('./routes/agendas-usuaria')); // Fase 259
  api.use(require('./routes/aurora-bases')); // Fase 306: Inasistencia y Encuestas de Aurora
  api.use(require('./routes/flujo-hora')); // Fase 196
  api.use(require('./routes/eficacia')); // Fase 198
  api.use(require('./routes/encuestas'));
  api.use(require('./routes/inasistencia'));
  api.use(require('./routes/efectividad-citas'));
  api.use(require('./routes/salida'));
  api.use(require('./routes/total-trafico')); // Fase 219
  api.use(require('./routes/sura-televentas')); // Fase 215
  api.use(require('./routes/orlant-sta')); // Fase STA: «Gestión STA» de ORLANT
  api.use(require('./routes/orlant-inaord')); // 22/12/2026: Inasistencia y Ordenamiento 3P de ORLANT, en la ventana de la STA
  api.use(require('./routes/orlant-correo')); // 22/12/2026: «Gestión correo» de ORLANT
  api.use(require('./routes/orlant-totales')); // 22/12/2026: solo los totales de esos tres módulos, para el cliente de ORLANT
  api.use(require('./routes/orlant-equidad')); // Equidad profesionales de ORLANT (pedido de Edwin, 24/11)
  api.use(require('./routes/orlant-tablero')); // Fase N1: tablero nuevo de ORLANT (solo ADMIN)
  api.use(require('./routes/orlant-nuevo')); // ORLANT nuevo (10/12/2026): el tablero de Edwin con nuestro diseño
  api.use(require('./routes/dashboards'));
  api.use(require('./routes/centro-cargas')); // Fase 153: Centro de cargas
  api.use(require('./routes/inventario'));
  api.use(require('./routes/gerencia'));
  api.use(require('./routes/gestion-humana'));
  api.use(require('./routes/historial'));
  api.use(require('./routes/seguridad'));
  api.use(require('./routes/guia'));
  api.use(require('./routes/admin'));
  api.use(require('./routes/wolkvox')); // Fase W2: probar conexion (solo admin, solo la replica)
  api.use(require('./routes/activos')); // inventario anterior, retirado en P5: responde 410
  api.use(require('./routes/gh-estado')); // Fase GH2: «Talento humano» (ADMIN; GESTION_HUMANA con GH_ROL_ACTIVO=1)
  api.use(require('./routes/inv-estado')); // P2 (07/12/2026): el Inventario de Edwin (ADMIN y SISTEMAS)
  api.use(require('./routes/tickets')); // Fase 356: Sugerencias / Tickets
  api.use(require('./routes/malla')); // Fase 358: Malla de turnos

  // 404 JSON para rutas de API desconocidas (antes del fallback SPA).
  api.use((req, res) => res.status(404).json({ error: 'Recurso no encontrado' }));

  // ── Frontend estatico + fallback SPA ──────────────────────
  // Cache por tipo de archivo (Radiografia InConexion, #3):
  //   - index.html: SIEMPRE revalida (no-cache). Es el punto de entrada de la
  //     SPA y los JS/CSS que referencia no llevan hash en el nombre, asi que
  //     el navegador tiene que volver a pedirlo en cada visita para no quedar
  //     atascado en una version vieja tras un deploy.
  //   - public/img/*: 7 dias. Son el logo y el icono del navbar (Fase 15),
  //     cambian muy rara vez y de forma planeada -- si algun dia se
  //     reemplazan, renombrar el archivo (no solo sobrescribirlo) invalida el
  //     cache de inmediato en vez de esperar a que expire.
  //   - el resto (css/js): 5 minutos. Sin fingerprint/hash en el nombre no es
  //     seguro cachear mas tiempo (un deploy que cambie un .js quedaria
  //     "atascado" para quien ya lo tenga en cache) pero 5 minutos evita la
  //     ida y vuelta de revalidacion en recargas seguidas dentro de la misma
  //     sesion de trabajo, con una ventana de staleness minima tras un deploy.
  //
  // Fase 67: los 5 minutos de arriba resultaron insuficientes en la practica
  // -- un usuario con una PESTAÑA YA ABIERTA desde antes de un deploy sigue
  // ejecutando el JS viejo que ya cargo en memoria (ningun deploy "empuja"
  // codigo a una pestana abierta, eso es cierto en cualquier SPA), y ademas
  // cualquiera que recargue dentro de esa ventana de 5 minutos podia recibir
  // el JS/CSS viejo desde el cache del navegador SIN pasar por el servidor.
  // index.html YA se revalida siempre (no-cache, ver arriba) -- lo que le
  // faltaba era que los scripts/estilos que referencia tuvieran una URL
  // DISTINTA en cada deploy, para que un navegador con el JS viejo en cache
  // nunca pueda "acertarle" a esa URL nueva. BUILD_ID (fijado una sola vez al
  // arrancar el proceso -- un deploy real siempre reinicia el proceso) se
  // agrega como "?v=" a cada script/estilo LOCAL (nunca a cdnjs.cloudflare.com)
  // referenciado en index.html; el propio index.html se transforma una sola
  // vez al arrancar y se sirve cacheado en memoria. Con esto, recargar la
  // pagina (no solo esperar 5 minutos) alcanza para tener el JS correcto —
  // sigue sin poder "empujar" el cambio a una pestaña que nunca se recarga
  // -- Fase 79 le agrega un aviso (window.__BUILD_ID__ + GET /health,
  // comparados justo antes de una carga de datos, ver cargas.js) para que
  // al menos esa pestaña vieja avise que hay una version nueva antes de
  // dejar que alguien intente una carga que va a fallar. No se toco ningun
  // Cache-Control existente ni se creo service worker.
  let indiceHtmlVersionado = null;
  function indiceHtmlConVersion() {
    if (indiceHtmlVersionado === null) {
      const raw = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
      const conVersion = raw.replace(
        /(src|href)="((?:js|css)\/[^"]+)"/g,
        (match, attr, relPath) => `${attr}="${relPath}?v=${BUILD_ID}"`
      );
      indiceHtmlVersionado = conVersion.replace(
        '<head>',
        `<head>\n<script>window.__BUILD_ID__=${JSON.stringify(BUILD_ID)};</script>`
      );
    }
    return indiceHtmlVersionado;
  }
  function servirIndice(req, res) {
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(indiceHtmlConVersion());
  }
  app.get('/', servirIndice);
  app.get('/index.html', servirIndice);
  app.use(
    express.static(PUBLIC_DIR, {
      index: false,
      setHeaders(res, filePath) {
        const rel = path.relative(PUBLIC_DIR, filePath).split(path.sep).join('/');
        if (rel === 'index.html') {
          res.set('Cache-Control', 'no-cache');
        } else if (rel.startsWith('img/iconos/')) {
          // 23/12/2026: el archivo de íconos cambia cuando se agrega uno. Se revalida siempre (304 si sigue igual): con los 7 días de las
          // demás imágenes, un ícono nuevo no salía hasta que vencía la copia del navegador.
          res.set('Cache-Control', 'no-cache');
        } else if (rel.startsWith('img/')) {
          res.set('Cache-Control', 'public, max-age=604800');
        } else if (/^(js|css)\//.test(rel) && res.req && res.req.query && res.req.query.v === BUILD_ID) {
          // Lentitud (pedido del usuario, 04/12/2026, punto 4): un JS/CSS pedido con el ?v= de ESTE proceso (el que pone
          // indiceHtmlConVersion) no cambia hasta el próximo deploy, que cambia el ?v=: un año e inmutable, sin volver a
          // preguntar. Solo si el ?v= es el de este proceso: un ?v= viejo, ajeno o ausente sigue con 5 minutos (así un
          // proceso viejo nunca deja en caché, con el ?v= nuevo, un archivo viejo). index.html sigue sin caché (no-cache).
          res.set('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.set('Cache-Control', 'public, max-age=300');
        }
      },
    })
  );
  // Fase 151: un archivo que no existe (ruta con extension, ej.
  // /package.json) o una ruta con un segmento oculto (ej. /.env,
  // /.git/config) responde 404 en vez del index de la SPA -- la SPA solo
  // usa rutas sin extension.
  app.get('/{*splat}', (req, res, next) => {
    const segmentos = req.path.split('/').filter(Boolean);
    const ultimo = segmentos[segmentos.length - 1] || '';
    if (segmentos.some((seg) => seg.startsWith('.')) || /\.[A-Za-z0-9]+$/.test(ultimo)) {
      return res.status(404).type('text/plain').send('No encontrado');
    }
    return servirIndice(req, res, next);
  });

  // ── Manejo de errores centralizado ────────────────────────
  // Loguea el detalle real en el servidor, responde generico al cliente.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // Fase 154: la respuesta ya salio (ej. el tope de cargas corto una
    // subida lenta con 408) -- no hay nada mas que responder.
    if (res.headersSent) return;
    if (err && /CORS/.test(err.message || '')) {
      return res.status(403).json({ error: 'Origen no permitido' });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Cuerpo de la peticion demasiado grande' });
    }
    if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
      return res.status(400).json({ error: 'JSON invalido' });
    }
    // Fase 310: errores con mensaje para el usuario (ej. carga de un modulo ajeno a la campaña).
    if (err && err.statusPublico) return res.status(err.statusPublico).json({ error: err.message });
    // Fase 157 (S-07): la ruta sin la query (puede traer nombres, ej. ?agente=).
    console.error('[error]', req.method, String(req.originalUrl || '').split('?')[0], '-', err && err.stack ? err.stack : err);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

// ══════════════════════════════════════════════════════════════
// ARRANQUE (solo si se ejecuta directamente)
// ══════════════════════════════════════════════════════════════
function start() {
  // Deuda técnica 05/12/2026 (decisión del usuario): un rechazo sin capturar se anota y el servidor sigue; una
  // excepción sin capturar se anota y el proceso sale con código 1 para que Docker lo reinicie.
  require('./errores-proceso').instalarManejadoresProceso();
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(
      `InConexion backend escuchando en http://localhost:${config.port} (${config.nodeEnv})`
    );
  });
  // Fase 294 (revision 07/11, #7): llena la cache de opciones en segundo
  // plano (una consulta por turno, sin bloquear el arranque ni /api/health),
  // asi la primera apertura de un tablero tras un deploy no espera ~4 s.
  // 07/12/2026 (pedido del usuario): tambien despues de cada cambio de datos (cargas de Wolkvox o
  // Excel), y en un hilo aparte con una conexion de solo lectura, sin bloquear a nadie.
  // 17/12/2026 (OK del usuario): el ORLANT nuevo se carga de la copia que dejó en el disco el proceso anterior, si los datos y
  // el código no cambiaron (orlant-nuevo-disco.js). Si no se puede, queda en el registro y lo arma el hilo, como antes.
  let disco = null;
  try { disco = require('./orlant-nuevo-disco').abrir(db); } catch (e) { console.error('[precalentar] sin copia en el disco:', e.message); }
  const cancelarPrecalentado = require('./opciones-precalentar').precalentarCuandoHagaFalta(db, { disco });
  // Fase 153 (Centro de cargas): las versiones de Deshacer vencen a los 30
  // dias; ademas de al arrancar (db.js), se limpian una vez al dia.
  const purgaVersiones = setInterval(() => {
    try {
      const n = require('./cargas-versiones').purgar(require('./db'));
      if (n) console.log(`[cargas_versiones] ${n} version(es) vencida(s) borrada(s).`);
    } catch (e) {
      console.error('[cargas_versiones] no se pudo limpiar:', e.message);
    }
  }, 24 * 3600 * 1000);
  purgaVersiones.unref();
  // Fase A1 (Plan A de Wolkvox): consulta automatica 00:05, 7:00 y 13:00 (Colombia). Desde la Fase W10 corre
  // el MOBILIZE real y las replicas de ORLANT y Aurora, cada uno con su interruptor en SSM (apagado por defecto).
  const wolkvoxAuto = config.isTest ? null : require('./wolkvox-auto').iniciar(db, { logEvent: require('./routes/shared').logEvent });

  // 31/12/2026: los avisos de Soporte por correo (soporte-correo.js). Apagados mientras no exista SOPORTE_CORREO_ACTIVO=1 en SSM.
  const correoSoporte = config.isTest ? null : require('./soporte-correo').iniciar(db, { logEvent: require('./routes/shared').logEvent });

  // S8: relee cada minuto el interruptor de la CSP estricta (CSP_ESTRICTA en SSM).
  const vigiaCsp = config.isTest ? null : cspModo.vigilar();

  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    cancelarPrecalentado();
    if (wolkvoxAuto) wolkvoxAuto.detener();
    if (vigiaCsp) vigiaCsp.detener();
    if (correoSoporte) correoSoporte.detener();
    console.log(`\n[shutdown] Recibido ${signal}. Cerrando ordenadamente...`);

    const guard = setTimeout(() => {
      console.error('[shutdown] Timeout. Forzando salida.');
      process.exit(1);
    }, 10000);
    guard.unref();

    server.close((err) => {
      if (err) {
        console.error('[shutdown] Error cerrando el servidor HTTP:', err.message);
        db.closeDb();
        return process.exit(1);
      }
      db.closeDb();
      console.log('[shutdown] Servidor HTTP y base de datos cerrados. Adios.');
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  return server;
}

if (require.main === module) {
  start();
}

module.exports = { createApp, start };
