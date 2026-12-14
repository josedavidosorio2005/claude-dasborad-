// config.js — Configuracion central con validacion "fail-fast".
//
// Al arrancar, TODAS las variables de entorno se leen y validan aqui. Si falta
// algo critico o tiene un formato invalido, el proceso imprime un mensaje claro
// y termina con codigo 1 (no arranca "a medias"). El resto del codigo consume
// el objeto `config` ya validado y congelado, nunca `process.env` directamente.
// quiet: dotenv 17 imprime por defecto una linea promocionando dotenvx en
// cada arranque ("injected env (N) from .env // tip: ..."); no aporta nada
// util a los logs de produccion (CloudWatch) y no existia en dotenv 16.
require('dotenv').config({ quiet: true });

const { z } = require('zod');

const BCRYPT_HASH_RE = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

// zod v4 elimino required_error/invalid_type_error (ver el mismo helper en
// validation.js): reproduce "mensaje solo cuando el valor vino ausente".
function reqStr(required) {
  return { error: (iss) => (iss.input === undefined ? required : undefined) };
}

// Convierte "https://a.com, https://b.com" -> ["https://a.com","https://b.com"]
function parseOrigins(value) {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const isProd = (process.env.NODE_ENV || 'development') === 'production';

// Normaliza el valor de TRUST_PROXY al tipo que espera express:
//   'false' -> false | 'true' -> true | '2' -> 2 | 'loopback, 10.0.0.0/8' -> string
function normalizeTrustProxy(value) {
  const v = (value || '').trim();
  if (v === '' || v.toLowerCase() === 'false') return false;
  if (v.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),

    PORT: z.coerce
      .number({ error: 'PORT debe ser un numero' })
      .int('PORT debe ser un entero')
      .min(1, 'PORT fuera de rango (1-65535)')
      .max(65535, 'PORT fuera de rango (1-65535)')
      .default(3000),

    JWT_SECRET: z
      .string(reqStr('JWT_SECRET es obligatorio'))
      .min(
        32,
        'JWT_SECRET debe tener al menos 32 caracteres. Genera uno con: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
      ),

    JWT_EXPIRES_IN: z.string().min(1).default('8h'),
    // Revisión de seguridad S5 (14/12/2026): tope absoluto de una sesión desde el inicio de sesión. Renovar
    // (/auth/renovar) no lo pasa; después hay que volver a escribir la contraseña.
    SESION_MAX_HORAS: z.coerce.number().positive().max(72).default(12),

    MASTER_ADMIN_USER: z.string().min(1).default('admin'),

    MASTER_ADMIN_PASSWORD_HASH: z
      .string(reqStr('MASTER_ADMIN_PASSWORD_HASH es obligatorio'))
      .regex(
        BCRYPT_HASH_RE,
        'MASTER_ADMIN_PASSWORD_HASH no tiene formato bcrypt valido ($2a$/$2b$...). Genera el hash con: node hash-password.js "tu-contrasena"'
      ),

    // String crudo; se transforma a array de origenes mas abajo.
    CORS_ORIGIN: z.string().optional(),

    DB_PATH: z.string().optional(),

    // Valor que se pasa tal cual a app.set('trust proxy', ...).
    // 'false' | 'true' | numero de saltos de proxy | lista de IPs/subredes.
    TRUST_PROXY: z.string().default(isProd ? '1' : 'false'),

    // Fase 130 (Parte 7): limite general de la API, SOLO para peticiones SIN
    // sesion (clave = IP) -- login, /health, estaticos. Un usuario
    // autenticado nunca cuenta contra este (ver RATE_LIMIT_MAX_AUTENTICADO).
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    // Fase 130 (Parte 7, hallazgo real: revision-final.js agoto el limite
    // global de 300/15min el mismo dia que varios clientes reales se
    // quejaron de "demasiadas peticiones"): limite de la API para
    // peticiones CON sesion valida, con clave POR USUARIO (no por IP) --
    // asi una oficina entera detras de la misma IP nunca comparte un solo
    // cupo. 1500 da margen comodo: una revision completa del dashboard
    // (los 8 tabs + exports + numeros de control) hace ~70 peticiones.
    RATE_LIMIT_MAX_AUTENTICADO: z.coerce.number().int().positive().default(1500),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000),
    // Fase 130 (Parte 7): bajado de 20 a 10 -- ahora cuenta por (IP +
    // usuario intentado), no solo por IP, asi que ya no hace falta un
    // numero tan alto para no frenar a una oficina compartida: cada
    // usuario tiene su propio cupo de 10 fallidos.
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    // Fase 178 (punto 6 de la auditoria de v1.72.1): segundo limite SOLO por
    // usuario intentado (sin IP), para que un intento repartido entre muchas
    // IP contra una sola cuenta tambien tenga tope. Solo cuentan los
    // fallidos; al bloquear queda un aviso en el Historial.
    LOGIN_RATE_LIMIT_USUARIO_WINDOW_MS: z.coerce.number().int().positive().default(60 * 60 * 1000),
    LOGIN_RATE_LIMIT_USUARIO_MAX: z.coerce.number().int().positive().default(30),
    // Revisión de seguridad S6 (14/12/2026): tope GLOBAL de intentos fallidos del administrador maestro (todas las IP
    // juntas), salvo desde una IP de confianza (donde ya inició sesión con éxito en los últimos
    // LOGIN_IP_CONFIANZA_DIAS días). Así nadie lo deja fuera desde su IP de siempre (Fase 180).
    LOGIN_MAESTRO_WINDOW_MS: z.coerce.number().int().positive().default(60 * 60 * 1000),
    LOGIN_MAESTRO_MAX: z.coerce.number().int().positive().default(20),
    LOGIN_IP_CONFIANZA_DIAS: z.coerce.number().int().positive().max(365).default(30),

    // Fase 154: cuantas cargas de datos se procesan a la vez (las demas
    // esperan su turno, ver cargas-simultaneas.js).
    CARGAS_SIMULTANEAS_MAX: z.coerce.number().int().positive().default(2),
    // Tiempo maximo para terminar de recibir el archivo de una carga (ms).
    CARGAS_TIEMPO_CUERPO_MS: z.coerce.number().int().positive().default(60000),

    BACKUP_DIR: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      const origins = parseOrigins(env.CORS_ORIGIN);
      if (origins.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGIN'],
          message:
            'En produccion CORS_ORIGIN es obligatorio y debe listar tu dominio real, ej: CORS_ORIGIN=https://tuapp.com (nunca vacio ni "*")',
        });
        return;
      }
      for (const o of origins) {
        if (!/^https?:\/\/[^\s*]+$/.test(o) || o.includes('*')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['CORS_ORIGIN'],
            message: `Origen CORS invalido: "${o}". Debe ser una URL http(s) explicita sin comodines.`,
          });
        }
      }
    }
  });

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => {
    const key = i.path.join('.') || '(config)';
    return `  - ${key}: ${i.message}`;
  });
  process.stderr.write(
    '\n[config] No se puede arrancar: configuracion invalida o incompleta.\n' +
      'Revisa tu archivo .env (ver .env.example). Problemas encontrados:\n\n' +
      lines.join('\n') +
      '\n\n'
  );
  process.exit(1);
}

const env = parsed.data;

// H-08 (hallazgo L-03 de la auditoría de la Fase 151): en producción, la configuración del servidor
// subía el límite de intentos de login por encima del valor del código. En producción nunca se pasa
// de estos topes: un valor más alto se ignora (con un aviso al arrancar, sin el valor de ningún
// secreto) y uno más bajo se respeta. Fuera de producción (pruebas, CI, local) no cambia nada.
const TOPES_LOGIN_PRODUCCION = Object.freeze({ LOGIN_RATE_LIMIT_MAX: 10, LOGIN_RATE_LIMIT_USUARIO_MAX: 30, LOGIN_MAESTRO_MAX: 20 }); // S6: + maestro
function topeLoginProduccion(nombre, valor) {
  const tope = TOPES_LOGIN_PRODUCCION[nombre];
  if (env.NODE_ENV !== 'production' || valor <= tope) return valor;
  process.stderr.write(`[config] ${nombre}=${valor} supera el tope de producción (${tope}); se usa ${tope}.\n`);
  return tope;
}

const config = Object.freeze({
  nodeEnv: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,

  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  sesionMaxHoras: env.SESION_MAX_HORAS,

  masterAdminUser: env.MASTER_ADMIN_USER,
  masterAdminPasswordHash: env.MASTER_ADMIN_PASSWORD_HASH,

  corsOrigins: parseOrigins(env.CORS_ORIGIN),
  trustProxy: normalizeTrustProxy(env.TRUST_PROXY),

  dbPath: env.DB_PATH || null,

  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    maxAutenticado: env.RATE_LIMIT_MAX_AUTENTICADO,
  },
  loginRateLimit: {
    windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
    max: topeLoginProduccion('LOGIN_RATE_LIMIT_MAX', env.LOGIN_RATE_LIMIT_MAX),
    usuarioWindowMs: env.LOGIN_RATE_LIMIT_USUARIO_WINDOW_MS,
    usuarioMax: topeLoginProduccion('LOGIN_RATE_LIMIT_USUARIO_MAX', env.LOGIN_RATE_LIMIT_USUARIO_MAX),
    maestroWindowMs: env.LOGIN_MAESTRO_WINDOW_MS, // S6
    maestroMax: topeLoginProduccion('LOGIN_MAESTRO_MAX', env.LOGIN_MAESTRO_MAX),
    confianzaDias: env.LOGIN_IP_CONFIANZA_DIAS,
  },

  backupDir: env.BACKUP_DIR || null,

  cargasSimultaneasMax: env.CARGAS_SIMULTANEAS_MAX,
  cargasTiempoCuerpoMs: env.CARGAS_TIEMPO_CUERPO_MS,
});

module.exports = config;
