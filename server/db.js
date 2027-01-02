// db.js — Base de datos SQLite (archivo local, sin necesidad de servidor de BD aparte)
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const config = require('./config');
const { PLANTILLAS } = require('./calidad-plantillas-seed');
const { CONFIGS } = require('./dashboard-config-seed');

const DB_PATH =
  config.dbPath || path.join(__dirname, 'data', 'inconexion.db');

const clientesRegistro = require('./clientes-registro');

// Fase 134: solo ORLANT y MOBILIZE quedan en produccion (decision del
// usuario, 2026-10-09) -- los otros 10 clientes (HOSPITAL LA MARIA, CLINICA
// AURORA, TELEVENTAS SURA, TELEVENTAS COMFAMA, PANTERA MAIKERS, ANDRES
// YEPES, SASCHA FITNESS, ALBERTO LINERO GO, INFONDO, BIVETT) y las 2
// campanas que solo tenian plantilla de Calidad sin dashboard propio
// (CONSULTORIO JULIAN MOLANO, CARTERA INTERNA) se quitaron de estas listas
// para que NINGUN deploy/migracion los vuelva a crear -- ver la migracion
// fase134_borrar_clientes_v1 mas abajo, que borra sus filas ya sembradas.
// Fase 153 (Paso 1): CLIENTES_LIST y CAMPANAS_CALIDAD ya no son listas
// fijas: salen del registro de clientes en la base (clientes-registro.js),
// mas abajo, justo despues de crear las tablas.

function withScopedPerms(base, prefix, values) {
  const out = { ...base };
  values.forEach((v) => {
    out[prefix + v] = true;
  });
  return out;
}

// ── Apertura robusta ────────────────────────────────────────
// Si el directorio no se puede crear o el archivo no es accesible (disco de solo
// lectura, permisos, ruta invalida), fallamos con un mensaje claro en vez de
// arrancar con una BD rota.
let db;
try {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  // Fase 353b: la misma clave de nombre que server/enlace-asesor.js (mayusculas con tilde y Ñ,
  // espacios especiales). lower() de SQLite solo baja las letras sin tilde.
  const { claveNombre } = require('./enlace-asesor');
  db.function('nombre_clave', { deterministic: true }, (s) => (s == null ? null : claveNombre(s)));
} catch (err) {
  process.stderr.write(
    '\n[db] No se pudo abrir la base de datos SQLite.\n' +
      `     Ruta: ${DB_PATH}\n` +
      `     Motivo: ${err.message}\n\n` +
      '     Revisa que el directorio exista, tenga permisos de escritura y que\n' +
      '     el disco no sea de solo lectura. En Docker, monta un volumen sobre\n' +
      '     server/data/ (ver docker-compose.yml).\n\n'
  );
  process.exit(1);
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  user TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  password_hash TEXT NOT NULL,
  perms TEXT NOT NULL DEFAULT '{}',
  asesorCampana TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  fecha TEXT NOT NULL,
  accion TEXT NOT NULL,
  nombre TEXT,
  username TEXT,
  rol TEXT,
  actor TEXT,
  detalle TEXT
);
-- 25/11/2026: el Historial se pide por páginas (las 5.000 más recientes, filtros por tipo y fecha en el
-- servidor). Índices solo de lectura: no cambian ninguna fila.
CREATE INDEX IF NOT EXISTS idx_historial_ts ON historial(ts, id);
CREATE INDEX IF NOT EXISTS idx_historial_accion_ts ON historial(accion, ts);

CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  appliedAt TEXT NOT NULL
);

-- Configuracion chica de la app, clave/valor (Fase 95, tema C): hoy solo
-- guarda desde que id de monitoreos cuenta la alerta de "monitoreo nuevo"
-- al asesor (ver migracion monitoreos_visto_por_asesor_v1 mas abajo).
CREATE TABLE IF NOT EXISTS app_config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

-- ── Modulo de Calidad ────────────────────────────────────────
-- Plantilla de calificacion por campana (items, pesos, criticos, motor).
-- Unica fuente de verdad del formato de evaluacion; el frontend la consume por API.
CREATE TABLE IF NOT EXISTS calidad_plantillas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL UNIQUE,
  engine TEXT NOT NULL DEFAULT 'standard',
  items TEXT NOT NULL,               -- JSON: [{n,cat,label,weight,critico}]
  activo INTEGER NOT NULL DEFAULT 1,
  updatedAt TEXT NOT NULL
);

-- Catalogo de codificaciones validas por campana (Fase 95, tema B). Mientras
-- una campana no tenga ninguna fila activa, el campo "codificacion" del
-- monitoreo sigue siendo texto libre (igual que hasta ahora); en cuanto
-- tiene al menos una, el formulario la vuelve un desplegable y el servidor
-- valida el valor contra esta lista (ver validation.js/routes/calidad.js).
-- Nunca se borra una fila (romperia monitoreos viejos que la usan como
-- texto): solo se desactiva/reactiva con activo 0/1.
-- Ticket #7 (Edwin, 17/12/2026): ediciones de un monitoreo guardado hechas por quien lo calificó (no el admin ni Reportes),
-- para el tope de 10 al mes por evaluadora (mes de Colombia). Solo se agregan filas; el antes y el después van al Historial.
CREATE TABLE IF NOT EXISTS calidad_ediciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL,
  monitoreoId INTEGER NOT NULL,
  mes TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_calidad_ediciones_user_mes ON calidad_ediciones(userId, mes);
CREATE TABLE IF NOT EXISTS calidad_codificaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  valor TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
-- Unicidad case/espacios-insensible por campana: pegar "POS" y "pos " no
-- debe crear 2 filas. Expresion en vez de UNIQUE(campana,valor) crudo.
CREATE UNIQUE INDEX IF NOT EXISTS idx_calidad_codificaciones_unica
  ON calidad_codificaciones(campana, lower(trim(valor)));
CREATE INDEX IF NOT EXISTS idx_calidad_codificaciones_campana_activo
  ON calidad_codificaciones(campana, activo);

-- Un monitoreo de calidad por asesor/campana/fecha, con sus respuestas y el
-- puntaje resultante. El puntaje/clasificacion/fallos los calcula el servidor
-- a partir de la plantilla + respuestas (calidad-logic.js), nunca el cliente.
CREATE TABLE IF NOT EXISTS monitoreos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  asesor TEXT NOT NULL,
  fecha TEXT NOT NULL,               -- YYYY-MM-DD
  mes TEXT NOT NULL,                 -- YYYY-MM (derivado de fecha; indexado)
  canal TEXT NOT NULL DEFAULT 'LLAMADA',   -- LLAMADA | WPP
  idLlamada TEXT,
  telefono TEXT,
  codificacion TEXT,
  evaluador TEXT NOT NULL,           -- nombre visible del evaluador
  evaluadorUserId INTEGER,           -- users.id de quien lo registro (trazabilidad)
  answers TEXT NOT NULL,             -- JSON: { "1":"SI", "2":"NO", ... }
  puntaje REAL,
  clasificacion TEXT,
  fallos INTEGER,
  nivelCritico TEXT,
  observaciones TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT,
  FOREIGN KEY (evaluadorUserId) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_monitoreos_campana_mes ON monitoreos(campana, mes);
CREATE INDEX IF NOT EXISTS idx_monitoreos_evaluador ON monitoreos(evaluadorUserId);
-- Fase 88: GET /monitoreos/mios (portal personal del rol ASESOR) filtra
-- por "lower(trim(asesor)) = ?", sin cota de campana/mes -- sin este
-- indice de expresion hace SCAN completo de la tabla en cada visita
-- (confirmado con EXPLAIN QUERY PLAN). IF NOT EXISTS: se autoaplica en
-- cualquier base ya sembrada (incluida produccion) con el proximo deploy,
-- sin intervencion manual -- mismo criterio que el resto de indices de
-- este bloque.
CREATE INDEX IF NOT EXISTS idx_monitoreos_asesor_lower ON monitoreos(lower(trim(asesor)));

-- Programacion mensual de metas de monitoreo por lider/campana (cronograma).
-- Las metas derivadas (por asesor, diaria, semanales) se calculan al vuelo.
CREATE TABLE IF NOT EXISTS cronograma_metas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- YYYY-MM
  liderId INTEGER,                   -- users.id (rol CALIDAD/SUPERVISOR); NULL = "Sin asignar"
  liderNombre TEXT NOT NULL,
  metaGrupal INTEGER NOT NULL,
  asesores INTEGER NOT NULL DEFAULT 1,
  diasLaborales INTEGER NOT NULL DEFAULT 19,
  whatsapp INTEGER NOT NULL DEFAULT 0,
  pctWhatsapp INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(campana, mes, liderId),
  FOREIGN KEY (liderId) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cronograma_campana_mes ON cronograma_metas(campana, mes);

-- Nivel de servicio mensual por campana (feedback de Edwin, punto 3.2): % de
-- llamadas contestadas dentro de 20 segundos sobre el total de llamadas.
-- El % y la clasificacion (>=80% cumple) se calculan al vuelo, nunca se guardan.
CREATE TABLE IF NOT EXISTS calidad_nivel_servicio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- YYYY-MM
  contestadas20s INTEGER NOT NULL DEFAULT 0,
  llamadasTotales INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(campana, mes)
);
CREATE INDEX IF NOT EXISTS idx_nivelservicio_campana_mes ON calidad_nivel_servicio(campana, mes);

-- Nivel de servicio DIARIO por campana/skill (Fase 1 del pedido de carga real):
-- una fila por (campana, fecha, skillName), tal cual viene del export del
-- conmutador/PBX. calidad_nivel_servicio (arriba) se recalcula a partir de la
-- suma de estas filas para el mes correspondiente cuando se sube un archivo.
-- Volver a subir el mismo dia para la misma campana/skill reemplaza la fila
-- (mismo criterio que dashboard_cargas), no duplica.
CREATE TABLE IF NOT EXISTS calidad_nivel_servicio_diario (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  fecha TEXT NOT NULL,               -- YYYY-MM-DD
  skillName TEXT NOT NULL,           -- SKILL_NAME tal cual vino del archivo (auditoria)
  totalLlamadas INTEGER NOT NULL DEFAULT 0,
  contestadas INTEGER NOT NULL DEFAULT 0,        -- LLAMADAS CONTESTADAS (total, no solo <=20s)
  serviceLevel20secPct REAL,          -- SERVICE_LEVEL_20SEC tal cual (ej. 87.03), puede venir null
  contestadas20sEstimado INTEGER,     -- round(serviceLevel20secPct/100 * totalLlamadas); null si el pct es null
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, fecha, skillName)
);
CREATE INDEX IF NOT EXISTS idx_ns_diario_campana_fecha ON calidad_nivel_servicio_diario(campana, fecha);

-- Trafico de WhatsApp (Fase 50, plantilla real confirmada por Edwin): tabla
-- PROPIA, no una extension de calidad_nivel_servicio_diario -- el grano es
-- distinto (una fila = una cola por un PERIODO fechaInicio..fechaFin, nunca
-- un dia), y mezclar los dos en una sola tabla con un campo "canal" habria
-- forzado columnas nullable segun el canal (AHT no existe aqui, fechaFin no
-- existe en la de voz) y habria roto la logica de agregado diario/mensual
-- que ya existe para voz (trafico-logic.js: traficoAgregar espera UN dia por
-- fila). Alcance actual: solo ORLANT (una campana, sin ambiguedad de a que
-- campana pertenece cada cola), asi que a diferencia de voz no hace falta
-- una tabla de mapeo cola->campana -- campana se manda explicito al subir,
-- como el patron "clasico" de dashboard_cargas. Volver a subir la misma
-- (campana, colaWhatsapp, fechaInicio, fechaFin) reemplaza la fila, no duplica.
CREATE TABLE IF NOT EXISTS trafico_whatsapp (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  colaWhatsapp TEXT NOT NULL,          -- NOMBRE_COLA_WHATSAPP tal cual vino del archivo
  fechaInicio TEXT NOT NULL,           -- YYYY-MM-DD
  fechaFin TEXT NOT NULL,              -- YYYY-MM-DD
  totalWhatsapp INTEGER NOT NULL DEFAULT 0,
  contestados INTEGER NOT NULL DEFAULT 0,
  abandonados INTEGER,                 -- opcional; tasaAbandonoPct se recalcula desde este campo, nunca desde un % importado
  serviceLevel10secPct REAL,
  serviceLevel20secPct REAL,
  serviceLevel30secPct REAL,
  asaSegundos REAL,
  ataSegundos REAL,
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, colaWhatsapp, fechaInicio, fechaFin)
  -- serviceLevel5minPct (Fase 87, tema B) se agrega por migracion (ver
  -- trafico_whatsapp_service_level_5min_v1, mas abajo), mismo patron que
  -- ahtSegundos (trafico_whatsapp_aht_v1) -- nunca directo aqui, para que
  -- esta migracion funcione igual en una base nueva o en una que ya tenia
  -- filas.
);
CREATE INDEX IF NOT EXISTS idx_trafico_whatsapp_campana ON trafico_whatsapp(campana, fechaInicio);

-- Agendas de ORLANT (Fase 78, pedido de Jairo/Edwin): citas asignadas por
-- especialidad. Tabla PROPIA, no dashboard_cargas -- el grano es una fila
-- POR CITA (~7.500 filas/mes), asi que el dashboard nunca descarga filas
-- crudas: solo agregados ya calculados por el servidor (ver
-- routes/agendas.js). Volver a subir un archivo reemplaza por RANGO de
-- fechaSolicitud (primera..ultima del archivo que se sube) -- una cita no
-- trae un identificador propio, asi que no hay upsert posible fila a fila
-- (mismo criterio "reemplaza por periodo" de Trafico, aplicado a un rango
-- de fecha+hora en vez de un mes/skill).
--
-- PRIVACIDAD (obligatorio): 'entidad' NUNCA es el valor crudo de
-- NOMBRE_ENTIDAD del archivo -- el navegador ya la anonimiza ANTES de
-- mandar la carga (agendas-logic.js, agendasAplicarPrivacidadEntidad): si
-- aparece menos de 5 veces en el archivo que se sube, se guarda como
-- 'PARTICULAR / OTRA'; si viene vacia, 'SIN ENTIDAD'. El servidor nunca ve
-- ni guarda el nombre real de un paciente particular.
CREATE TABLE IF NOT EXISTS agendas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  asesor TEXT NOT NULL,              -- NOMBRE DE AGENTE
  sede TEXT NOT NULL,
  examen TEXT NOT NULL,              -- NOMBRE_EXAMEN
  especialidad TEXT NOT NULL,
  profesional TEXT NOT NULL,
  fechaSolicitud TEXT NOT NULL,      -- 'AAAA-MM-DD HH:MM:SS', hora local de Colombia (nunca convertida a UTC)
  tipoLinea TEXT NOT NULL,           -- 3P | GENERAL
  entidad TEXT NOT NULL,             -- ya anonimizada, ver nota de arriba
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_agendas_campana_fecha ON agendas(campana, fechaSolicitud);
CREATE INDEX IF NOT EXISTS idx_agendas_campana_especialidad ON agendas(campana, especialidad);

-- Tipificacion de ORLANT (Fase 77, pedido de Edwin/Jairo): 1 sola tabla para
-- Llamadas y WhatsApp (mismo grano exacto en los 2 canales -- una fila por
-- interaccion tipificada), 'canal' distingue cuál es. Volumen mucho mayor
-- que Agendas (~15.000 filas/mes solo Llamadas, creciendo) -- el dashboard
-- NUNCA descarga filas crudas, solo agregados via server/tipificaciones.js
-- (ver routes/tipificaciones.js). hora/duracionMin son opcionales (no toda
-- fila trae HORA valida; TIME_MIN se guarda para una futura funcionalidad de
-- "duracion promedio", no se muestra todavia).
CREATE TABLE IF NOT EXISTS tipificaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  canal TEXT NOT NULL,               -- LLAMADAS | WHATSAPP
  agente TEXT NOT NULL,              -- AGENT_NAME
  fecha TEXT NOT NULL,               -- 'AAAA-MM-DD', hora local de Colombia (nunca convertida a UTC)
  hora TEXT,                         -- 'HH:MM:SS' o NULL si no se pudo leer (no bloquea la fila)
  duracionMin INTEGER,               -- TIME_MIN, guardado sin usar todavia
  tipificacion TEXT NOT NULL,        -- DESCRIPTION_COD_ACT, valor ORIGINAL tal cual (incluido "-")
  skill TEXT NOT NULL,               -- SKILL_NAME (Llamadas) / cola ya cruzada a nombre real (WhatsApp)
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tipificaciones_campana_canal_fecha ON tipificaciones(campana, canal, fecha);

-- Llamadas unicas de Mobilize (Fase 138, PR3, pedido de Edwin 09/10/2026):
-- llamadas de INGRESO deduplicadas por (dia, telefono) -- un mismo numero
-- que llama 2 veces el mismo dia cuenta 1 sola vez; dias distintos cuentan
-- aparte. El telefono SOLO se usa EN MEMORIA, en el navegador, para ese
-- deduplicado (public/js/llamadas-unicas-logic.js) -- a proposito, esta
-- tabla NO TIENE columna de telefono: nunca llega al servidor, nunca se
-- guarda, nunca se exporta (ver server/tests/fase138-pr3-llamadas-unicas-*
-- .test.js, que falla si algun INSERT algun dia llegara a incluirlo).
-- [Fase 142: el parser ya NO genera ABANDONADA -- NO CONTESTADAS se rechaza;
-- el tipo queda para cuando haya fuente real de abandonadas entrantes.]
-- 'tipo' viene de SKILL_NAME = 'NO CONTESTADAS' (normalizado mayusculas/
-- acentos/espacios) -> ABANDONADA; cualquier otro valor -> CONTESTADA (su
-- 'skill' real se guarda tal cual; las abandonadas guardan skill='Abandonadas',
-- nunca el SKILL_NAME crudo "NO CONTESTADAS" -- ver llamadasUnicasParseFilas).
CREATE TABLE IF NOT EXISTS llamadas_unicas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  fecha TEXT NOT NULL,               -- 'AAAA-MM-DD'
  tipo TEXT NOT NULL,                -- CONTESTADA | ABANDONADA
  skill TEXT NOT NULL,
  agente TEXT NOT NULL,              -- AGENT_NAME tal cual (alias aplicado, ver aplicarAliasAFilas)
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_llamadas_unicas_campana_fecha ON llamadas_unicas(campana, fecha);

-- Inasistencia de ORLANT (Fase 98, pedido urgente de Edwin; Fase 108,
-- pedido textual de InCo: "que se pueda filtrar por sede, especialidad,
-- nombre entidad"): un total AGREGADO por (mes,sede,especialidad,entidad)
-- -- nunca una fila por cita/paciente, el navegador ya agrego las filas
-- crudas del archivo real antes de mandar el payload (ver
-- public/js/inasistencia-logic.js). Una carga REEMPLAZA los meses que trae
-- el archivo (server/inasistencia.js, cargarInasistencias) -- por eso el
-- UNIQUE incluye sede/especialidad/entidad: volver a subir el mismo
-- archivo actualiza las mismas filas, nunca duplica. Las filas cargadas
-- ANTES de esta fase (formato viejo, sin sede/entidad real) quedan con
-- sede='SIN DATO'/entidad='SIN DATO' (ver migracion
-- inasistencias_sede_entidad_v1 mas abajo -- esta definicion ya es la
-- forma FINAL, para que una base nueva nazca con ella directo).
CREATE TABLE IF NOT EXISTS inasistencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- 'AAAA-MM'
  sede TEXT NOT NULL,
  especialidad TEXT NOT NULL,
  entidad TEXT NOT NULL,
  cancelada INTEGER NOT NULL,
  inasistencia INTEGER NOT NULL,
  pendiente INTEGER NOT NULL,
  atendidas INTEGER NOT NULL,
  total INTEGER NOT NULL,            -- suma de los otros 4 (Fase 108: se calcula en el navegador al agregar)
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, mes, sede, especialidad, entidad)
);
CREATE INDEX IF NOT EXISTS idx_inasistencias_campana_mes ON inasistencias(campana, mes);

-- Efectividad de Agendamiento (Fase 111, ORLANT, pedido de Edwin: "el
-- ranking va a ser efectividad por agendamiento"). Un agregado mensual YA
-- calculado por Edwin, por asesor -- gestiones/agendas, nunca el %
-- (EFECTIVIDAD del archivo NUNCA se guarda aqui, se recalcula siempre al
-- leer, ver server/efectividad-agendamiento.js). Reemplazo por MES, mismo
-- patron que inasistencias: UNIQUE(campana,mes,asesor) evita duplicar si
-- se vuelve a subir el mismo archivo.
CREATE TABLE IF NOT EXISTS efectividad_agendamiento (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- 'AAAA-MM'
  asesor TEXT NOT NULL,
  gestiones INTEGER NOT NULL,
  agendas INTEGER NOT NULL,
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, mes, asesor)
);
CREATE INDEX IF NOT EXISTS idx_efectividad_agendamiento_campana_mes ON efectividad_agendamiento(campana, mes);

-- Efectividad de Citas Atendidas (Fase 111, ORLANT): un total del mes
-- (agendas/atendidas, nunca el % -- se recalcula siempre, ver
-- server/efectividad-citas.js). Reemplaza lo que antes leia de
-- citas_para_mes/citas_atendidas de la hoja "resumen" (nunca tuvo datos
-- reales). Reemplazo por MES: UNIQUE(campana,mes) evita duplicar si se
-- vuelve a subir el mismo archivo.
CREATE TABLE IF NOT EXISTS efectividad_citas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- 'AAAA-MM'
  agendas INTEGER NOT NULL,
  atendidas INTEGER NOT NULL,
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, mes)
);
CREATE INDEX IF NOT EXISTS idx_efectividad_citas_campana_mes ON efectividad_citas(campana, mes);

-- Llamadas y WhatsApp de Salida (Fase 127, pedido de Edwin: "las llamadas
-- de salida estan muy bajas"). Un total AGREGADO por mes, ya separado por
-- linea (3P/General) y canal -- nunca una fila por llamada/chat (el
-- archivo real de Edwin, FLUJO_LLAMADAS_Y_WPP_DE_SALIDA_POR_MES.xlsx,
-- solo trae 1 fila por mes). Mismo patron EXACTO que efectividad_citas
-- (reemplazo por MES). El archivo nunca trae año -- 'mes' SIEMPRE llega
-- ya resuelto a 'AAAA-MM' desde el navegador (el usuario confirma el año
-- en el modal de impacto antes de guardar, ver public/js/salida-logic.js
-- y server/routes/salida.js); el servidor nunca adivina un año.
CREATE TABLE IF NOT EXISTS salida_mensual (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  mes TEXT NOT NULL,                 -- 'AAAA-MM'
  llamadas3p INTEGER NOT NULL,
  llamadasGeneral INTEGER NOT NULL,
  wpp3p INTEGER NOT NULL,
  wppGeneral INTEGER NOT NULL,
  archivoNombre TEXT NOT NULL DEFAULT '',
  cargadoPorNombre TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  UNIQUE(campana, mes)
);
CREATE INDEX IF NOT EXISTS idx_salida_mensual_campana_mes ON salida_mensual(campana, mes);

-- Alias de nombre de asesor (Fase 122, reunion con Edwin 2026-10-05): la
-- misma persona real puede llegar con mas de un nombre entre archivos (ej.
-- "LAURA EJEMPLO TORRES" en Efectividad de Agendamiento == "MARCELA
-- EJEMPLO RUIZ" en Agendas, nombres ficticios) o con una errata puntual de
-- tipeo en Wolkvox (ej. "DIANA EJEMPLO SUARZ"). Se aplica en el SERVIDOR al GUARDAR
-- Tipificacion/Agendas/Efectividad de Agendamiento (ver alias-asesores.js),
-- nunca reescribe en silencio datos que ya estan guardados -- cambiar un
-- alias es borrar y volver a crear (alta/baja simple, sin UPDATE).
CREATE TABLE IF NOT EXISTS alias_asesores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  alias TEXT NOT NULL,
  canonico TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  createdPorNombre TEXT NOT NULL DEFAULT '-'
);
-- Unicidad case/espacios-insensible por campana (mismo criterio que
-- calidad_codificaciones): pegar "Asesora Ejemplo" dos veces no debe crear 2
-- filas para el mismo alias.
CREATE UNIQUE INDEX IF NOT EXISTS idx_alias_asesores_unico
  ON alias_asesores(campana, lower(trim(alias)));

-- Mapeo SKILL_NAME (tal cual lo nombra Volvox) -> campana/cliente de
-- InConexion. Los nombres de skill los define Volvox y cambian con el
-- tiempo, asi que este mapeo se administra desde el panel (nunca a mano en
-- el codigo). campana=NULL significa "todavia sin asignar": una carga de
-- trafico para una skill nueva crea su fila aqui automaticamente (para que
-- el admin la vea y la mapee), y mientras tanto sus filas de
-- calidad_nivel_servicio_diario quedan bajo la campana centinela
-- '(SIN ASIGNAR)' — nunca se pierden ni rompen la carga.
CREATE TABLE IF NOT EXISTS trafico_skill_mapeo (
  skillName TEXT PRIMARY KEY,
  campana TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

-- ── Dashboards de cliente: datos operativos cargados por Excel (Fase 2) ──
-- Una fila = un archivo cargado para (cliente, seccion, periodo). Volver a
-- subir el mismo periodo reemplaza la fila (UNIQUE). La columna filas guarda el
-- contenido ya parseado y normalizado (JSON: array de objetos columna->valor).
CREATE TABLE IF NOT EXISTS dashboard_cargas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente TEXT NOT NULL,
  seccion TEXT NOT NULL,
  cadencia TEXT NOT NULL,            -- diaria | semanal | mensual
  periodo TEXT NOT NULL,             -- AAAA-MM | AAAA-MM-DD | AAAA-Www
  filas TEXT NOT NULL,               -- JSON
  archivoNombre TEXT,
  cargadoPor INTEGER,
  cargadoPorNombre TEXT,
  cargadoEn TEXT NOT NULL,
  UNIQUE(cliente, seccion, periodo),
  FOREIGN KEY (cargadoPor) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_dashboard_cargas_cliente ON dashboard_cargas(cliente, seccion);

-- Configuracion de cada dashboard de cliente (Fase 3): define, como datos, que
-- paneles tiene, en que orden y de que fuente sale cada uno. Crear un dashboard
-- nuevo = insertar una fila aqui (desde el panel de administracion), no escribir
-- codigo. Los 3 dashboards existentes se siembran desde dashboard-config-seed.js.
CREATE TABLE IF NOT EXISTS dashboards_config (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  vista TEXT,                        -- JSON {campo,label,opciones[]} o NULL
  secciones TEXT NOT NULL,           -- JSON: plantillas de carga por Excel
  layout TEXT NOT NULL,              -- JSON: { kpis:[], tabs:[{key,label,panels:[]}] }
  activo INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

-- ── Modulo de Inventario ─────────────────────────────────────
-- Items de stock: equipo, materiales, suministros de la operacion.
CREATE TABLE IF NOT EXISTS inventario_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'General',
  descripcion TEXT DEFAULT '',
  cantidad INTEGER NOT NULL DEFAULT 0,
  unidad TEXT NOT NULL DEFAULT 'un',
  ubicacion TEXT DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'Disponible',  -- Disponible | En Uso | Mantenimiento | Dado de Baja
  proveedor TEXT DEFAULT '',
  costoUnitario REAL DEFAULT 0,
  observaciones TEXT DEFAULT '',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inv_items_categoria ON inventario_items(categoria);
CREATE INDEX IF NOT EXISTS idx_inv_items_estado ON inventario_items(estado);

-- Movimientos de stock: entradas, salidas, transferencias y ajustes.
CREATE TABLE IF NOT EXISTS inventario_movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  itemId INTEGER NOT NULL,
  tipo TEXT NOT NULL,                -- Entrada | Salida | Ajuste | Transferencia
  cantidad INTEGER NOT NULL,
  fecha TEXT NOT NULL,               -- YYYY-MM-DD
  motivo TEXT DEFAULT '',
  destino TEXT DEFAULT '',           -- Para transferencias
  registradoPor INTEGER,
  registradoPorNombre TEXT DEFAULT '',
  createdAt TEXT NOT NULL,
  FOREIGN KEY (itemId) REFERENCES inventario_items(id) ON DELETE CASCADE,
  FOREIGN KEY (registradoPor) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_inv_movimientos_item ON inventario_movimientos(itemId);
CREATE INDEX IF NOT EXISTS idx_inv_movimientos_fecha ON inventario_movimientos(fecha);

-- ── Modulo de Gerencia ───────────────────────────────────────
-- Indicadores ejecutivos mensuales cargados desde Excel.
-- Cada fila es un KPI con su valor para un periodo dado.
CREATE TABLE IF NOT EXISTS gerencia_kpis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  periodo TEXT NOT NULL,             -- YYYY-MM
  nombre TEXT NOT NULL,              -- Nombre del KPI
  categoria TEXT NOT NULL DEFAULT 'General',
  valor REAL NOT NULL DEFAULT 0,
  unidad TEXT NOT NULL DEFAULT '',   -- %, USD, horas, llamadas, etc.
  meta REAL,                         -- Meta / target (null si no aplica)
  observaciones TEXT DEFAULT '',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(periodo, nombre)
);
CREATE INDEX IF NOT EXISTS idx_gerencia_periodo ON gerencia_kpis(periodo);
CREATE INDEX IF NOT EXISTS idx_gerencia_categoria ON gerencia_kpis(categoria);

-- ── Modulo de Gestion Humana (Fase 10 — feedback de Edwin) ───
-- Registro de personal por campana/area. Cada fila es una persona; fecha_salida
-- NULL = sigue activo. Alimenta el dashboard GESTION_HUMANA (rotacion, altas/
-- bajas por mes, costo de nomina y rentabilidad por campana).
--
-- costo_hora / horas_mes: dato NUEVO pedido por Edwin para la rentabilidad por
-- campana. Se guarda POR ASESOR (no por campana): la tabla ya es por persona, el
-- costo de una campana sale de sumar el de su gente activa, y asi soporta que
-- alguien cambie de campana o tenga una tarifa distinta. Costo mensual de una
-- persona = costo_hora * horas_mes.
CREATE TABLE IF NOT EXISTS gestion_humana_personal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  documento TEXT DEFAULT '',           -- cedula / documento (opcional)
  cargo TEXT DEFAULT '',
  campana TEXT NOT NULL DEFAULT 'General',   -- campana / area asignada
  supervisor TEXT DEFAULT '',
  fecha_ingreso TEXT NOT NULL,         -- YYYY-MM-DD
  fecha_salida TEXT,                   -- YYYY-MM-DD o NULL (activo)
  motivo_salida TEXT DEFAULT '',
  costo_hora REAL NOT NULL DEFAULT 0,  -- moneda local / hora
  horas_mes REAL NOT NULL DEFAULT 192, -- horas contratadas al mes (jornada plena CO ~192)
  salario REAL,                        -- opcional, informativo
  observaciones TEXT DEFAULT '',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gh_personal_campana ON gestion_humana_personal(campana);
CREATE INDEX IF NOT EXISTS idx_gh_personal_ingreso ON gestion_humana_personal(fecha_ingreso);
CREATE INDEX IF NOT EXISTS idx_gh_personal_salida ON gestion_humana_personal(fecha_salida);

-- Ledger de scripts/seed-demo.js (datos de demostracion): que fila de que
-- tabla sembro, con una clave determinística propia, para poder borrar
-- EXACTAMENTE eso con seed:demo:limpiar. Se crea siempre aqui (no solo cuando
-- se corre el seed) para que GET /api/seed-demo/estado pueda consultarla en
-- cualquier base, incluida una que nunca se haya sembrado.
CREATE TABLE IF NOT EXISTS seed_demo_marcas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tabla TEXT NOT NULL,
  clave TEXT NOT NULL,
  rowId INTEGER NOT NULL,
  createdAt TEXT NOT NULL,
  UNIQUE(tabla, clave)
);

-- Umbrales de semaforo (color por dato) para las tarjetas KPI y celdas de
-- tabla de los dashboards de cliente. Una fila por (metrica, campana):
-- campana='' es el default GLOBAL para esa metrica; una fila con campana
-- especifica la sobreescribe solo para esa campana. Un admin los edita
-- desde el panel (pantalla "Umbrales") y los dashboards los leen en
-- caliente via GET /api/umbrales — cambiar un valor aqui se refleja sin
-- desplegar nada. direccion decide de que lado del umbral queda el verde:
-- 'mayor_es_mejor' (ej. nivel de atencion: verde si valor>=verde) o
-- 'menor_es_mejor' (ej. tasa de abandono: verde si valor<=verde).
CREATE TABLE IF NOT EXISTS umbrales_semaforo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metrica TEXT NOT NULL,
  campana TEXT NOT NULL DEFAULT '',
  verde REAL NOT NULL,
  amarillo REAL NOT NULL,
  direccion TEXT NOT NULL DEFAULT 'mayor_es_mejor',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(metrica, campana)
);
`);

// 09/12/2026 (decisión de Edwin): meta de NOTA de Calidad por asesor (85 % por campaña; la puesta a mano para un
// asesor gana). Solo tablas nuevas (IF NOT EXISTS): no toca datos ni escribe ninguna meta (la de 85 % vive en el
// código, server/calidad-meta-nota.js). cronograma_metas (metas de monitoreos de los evaluadores) sigue igual.
require('./calidad-meta-nota').asegurarTablas(db);

// Fase 356: «Sugerencias / Tickets». Solo tablas nuevas (IF NOT EXISTS): no toca datos.
// autorId es NULL para el administrador maestro (no tiene fila en users); por eso se guarda
// tambien autorUser. campana = 'GENERAL' cuando es de la plataforma. Sin adjuntos.
db.exec(`
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('SUGERENCIA','PROBLEMA','PREGUNTA')),
  campana TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'NUEVO' CHECK (estado IN ('NUEVO','EN_REVISION','RESUELTO')),
  autorId INTEGER,
  autorUser TEXT NOT NULL,
  autorNombre TEXT NOT NULL,
  autorRol TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_autor ON tickets(autorId, createdAt);
CREATE INDEX IF NOT EXISTS idx_tickets_estado ON tickets(estado, createdAt);
CREATE TABLE IF NOT EXISTS tickets_respuestas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  autorId INTEGER,
  autorUser TEXT NOT NULL,
  autorNombre TEXT NOT NULL,
  autorRol TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_respuestas_ticket ON tickets_respuestas(ticketId, id);
`);

// Fase 358 (pedido de Edwin, 17/11): «Malla de turnos». Solo tablas nuevas (IF NOT EXISTS).
// Un grupo es de una campaña y una semana (su lunes), con horario por día (JSON: "1".."7" ->
// {entrada, salida} o null). Cada asesora está como máximo en un grupo por campaña y semana.
db.exec(`
CREATE TABLE IF NOT EXISTS malla_grupos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  semana TEXT NOT NULL,
  nombre TEXT NOT NULL,
  horario TEXT NOT NULL,
  creadoPor TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  UNIQUE(campana, semana, nombre)
);
CREATE INDEX IF NOT EXISTS idx_malla_grupos_semana ON malla_grupos(campana, semana);
CREATE TABLE IF NOT EXISTS malla_asignaciones (
  grupoId INTEGER NOT NULL REFERENCES malla_grupos(id) ON DELETE CASCADE,
  asesorId INTEGER NOT NULL,
  PRIMARY KEY (grupoId, asesorId)
);
CREATE INDEX IF NOT EXISTS idx_malla_asig_asesor ON malla_asignaciones(asesorId);
-- Fase 363 (Malla fase 2, puntualidad): resumen diario del reporte agent_7 de Wolkvox (login y
-- logout) por operacion, dia (hora Colombia) y agente. Nunca la respuesta cruda.
CREATE TABLE IF NOT EXISTS wolkvox_login_diario (
  operacion TEXT NOT NULL,
  fecha TEXT NOT NULL,
  agentId TEXT NOT NULL,
  agentName TEXT NOT NULL DEFAULT '',
  primerLogin TEXT NOT NULL,
  ultimoLogout TEXT,
  sesiones INTEGER NOT NULL,
  segundos INTEGER,
  PRIMARY KEY (operacion, fecha, agentId)
);
-- Hasta que momento (hora Colombia, AAAA-MM-DD HH:MM:SS) hay datos de login de cada operacion.
CREATE TABLE IF NOT EXISTS wolkvox_login_hasta (
  operacion TEXT PRIMARY KEY,
  hasta TEXT NOT NULL,
  actualizado TEXT NOT NULL
);
-- Agente de Wolkvox (agent_id) <-> usuario de la plataforma, por campaña. Lo decide una persona.
CREATE TABLE IF NOT EXISTS malla_agente_enlace (
  campana TEXT NOT NULL,
  agentId TEXT NOT NULL,
  userId INTEGER NOT NULL,
  creadoPor TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL,
  PRIMARY KEY (campana, agentId),
  UNIQUE (campana, userId)
);
-- Excepciones de puntualidad (incapacidad, vacaciones, permiso) por dia o rango de dias.
CREATE TABLE IF NOT EXISTS malla_excepciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campana TEXT NOT NULL,
  userId INTEGER NOT NULL,
  desde TEXT NOT NULL,
  hasta TEXT NOT NULL,
  tipo TEXT NOT NULL,
  creadoPor TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_malla_exc ON malla_excepciones(campana, userId, desde);
-- Fase 364 (pedido de Edwin 18/11, B2): tipos de ticket editables por ADMIN. Los 3 de siempre
-- se siembran; un tipo no se borra, se desactiva (los tickets viejos siguen mostrando su nombre).
CREATE TABLE IF NOT EXISTS ticket_tipos (
  codigo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  orden INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO ticket_tipos (codigo, nombre, activo, orden) VALUES ('SUGERENCIA', 'Sugerencia', 1, 1), ('PROBLEMA', 'Problema', 1, 2), ('PREGUNTA', 'Pregunta', 1, 3);
`);
// Fase 364: la tabla `tickets` tiene un CHECK con los 3 tipos de siempre (no se reconstruye una
// tabla con tickets reales): el tipo elegido de la lista editable va en una columna nueva,
// `tipoCodigo`; `tipo` queda para los 3 de siempre (o SUGERENCIA para un tipo nuevo). Se lee
// COALESCE(tipoCodigo, tipo). Agregar una columna no cambia ningún dato existente.
if (!db.prepare('PRAGMA table_info(tickets)').all().some((c) => c.name === 'tipoCodigo')) {
  db.exec('ALTER TABLE tickets ADD COLUMN tipoCodigo TEXT');
}
// Pedido 7 de Edwin (23/11/2026): «Ruta de ingreso» (texto opcional: por dónde entró a la plataforma)
// y 1 adjunto opcional (imagen PNG/JPG o PDF, hasta 3 MB). Agregar una columna y una tabla nueva no
// cambia ningún dato existente. El adjunto va en su propia tabla (la lista de tickets nunca lo lee) y
// en la base, como el Excel original del STA: no hace falta tocar permisos de S3 (solo cubren actas/*).
if (!db.prepare('PRAGMA table_info(tickets)').all().some((c) => c.name === 'rutaIngreso')) {
  db.exec('ALTER TABLE tickets ADD COLUMN rutaIngreso TEXT');
}
db.exec(`
CREATE TABLE IF NOT EXISTS tickets_adjuntos (
  ticketId INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('image/png','image/jpeg','application/pdf')),
  bytes INTEGER NOT NULL,
  datos BLOB NOT NULL,
  createdAt TEXT NOT NULL
);
`);

// 30/12/2026 (pedido del usuario): los pedidos de soporte a Sistemas son un ticket más, con lo suyo aparte (server/tickets-soporte.js). Tres
// tablas nuevas: no cambian ningún ticket. `creoClave`, `paraClave` y `respClave`: 'u' + el id de la cuenta, o 'm:' + el usuario del
// administrador maestro, que no tiene cuenta. Los eventos nunca reutilizan un número: con él se sabe si llegó algo nuevo.
db.exec(`
CREATE TABLE IF NOT EXISTS tickets_soporte (
  ticketId INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  problema TEXT NOT NULL,
  puede TEXT NOT NULL,
  varios INTEGER NOT NULL DEFAULT 0,
  prioridad TEXT NOT NULL,
  prioridadAuto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'NUEVO',
  creoClave TEXT NOT NULL,
  paraClave TEXT NOT NULL,
  paraNombre TEXT NOT NULL,
  respClave TEXT,
  respNombre TEXT,
  equipo TEXT,
  porAtender INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  vistoCreo INTEGER NOT NULL DEFAULT 0,
  vistoPara INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_tks_estado ON tickets_soporte(estado);
CREATE INDEX IF NOT EXISTS idx_tks_creo ON tickets_soporte(creoClave);
CREATE INDEX IF NOT EXISTS idx_tks_para ON tickets_soporte(paraClave);
CREATE TABLE IF NOT EXISTS tickets_soporte_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticketId INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  antes TEXT,
  despues TEXT,
  motivo TEXT,
  paraSistemas INTEGER NOT NULL DEFAULT 0,
  autorClave TEXT NOT NULL,
  autorNombre TEXT NOT NULL,
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tks_eventos ON tickets_soporte_eventos(ticketId, id);
CREATE INDEX IF NOT EXISTS idx_tks_eventos_sis ON tickets_soporte_eventos(paraSistemas, id);
CREATE TABLE IF NOT EXISTS tickets_soporte_fotos (
  ticketId INTEGER PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  s3Key TEXT NOT NULL,
  subidoPor TEXT NOT NULL,
  subidoAt TEXT NOT NULL
);
`);

// Fase 153 (Paso 1): registro de clientes. La semilla (ORLANT y MOBILIZE tal
// como estaban en las listas fijas) corre una sola vez; despues el registro
// es la unica fuente de CLIENTES_LIST y CAMPANAS_CALIDAD.
clientesRegistro.crearTablaRegistro(db);
runOnceMigration('clientes_registro_v1', () => {
  clientesRegistro.sembrarRegistro(db);
});
const CLIENTES_LIST = clientesRegistro.listaClientes(db);
const CAMPANAS_CALIDAD = clientesRegistro.campanasCalidad(db);

// Fase 153 (Centro de cargas, PR 2): versiones para Deshacer (30 dias); las
// vencidas se borran al arrancar (y cada 24 h, server.js).
require('./cargas-versiones').crearTabla(db);
// Fase 215: tablas del tablero Televentas de SURA (antes de asegurarDatosVersion: llevan sus triggers).
require('./sura-televentas').crearTablas(db);
// Inventario anterior (Fases 369 a INV7), retirado en P5 (07/12/2026): sus tablas se quedan.
require('./activos').crearTablas(db);
require('./gh-estado').crearTablas(db);
require('./gh-archivos').crearTablas(db); // Fase GH3: soportes de Talento humano (el archivo va a S3) // Fase GH2: Talento humano en el servidor
require('./inv-estado').crearTablas(db); // P2 (07/12/2026): el Inventario de Edwin en el servidor
require('./inv-archivos').crearTablas(db); // y sus actas firmadas (el PDF va a S3)
require('./inv-soportes').crearTablas(db); // 24/12/2026: y los soportes de cada equipo (el archivo va a S3)
require('./inv-enlace').crearTablas(db); // 30/12/2026: y qué cuenta de SinCo es de cada persona
require('./malla-extra').crearTablas(db); // Fase 373: novedades y horario especial en la malla
require('./malla-casos').crearTablas(db); // Fase M1: casos especiales de la malla (tipos de excepción, festivos)
{
  const vencidas = require('./cargas-versiones').purgar(db);
  if (vencidas && !config.isTest) console.log('[db] cargas_versiones: ' + vencidas + ' version(es) vencida(s) borrada(s).');
}

// Semilla de configuracion de dashboards: idempotente por cliente. Inserta las
// configuraciones de dashboard-config-seed.js que aun no existan en la tabla
// (asi las plantillas nuevas llegan tambien a bases ya creadas), sin tocar las
// que un admin haya editado.
{
  const now = new Date().toISOString();
  const insertCfg = db.prepare(
    `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
     VALUES (@cliente, @titulo, @vista, @secciones, @layout, 1, @now, @now)`
  );
  const existe = db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?');
  const txc = db.transaction((rows) => {
    let n = 0;
    for (const c of rows) {
      if (existe.get(c.cliente)) continue;
      insertCfg.run({
        cliente: c.cliente,
        titulo: c.titulo,
        vista: c.vista ? JSON.stringify(c.vista) : null,
        secciones: JSON.stringify(c.secciones),
        layout: JSON.stringify(c.layout),
        now,
      });
      n++;
    }
    return n;
  });
  const nuevos = txc(CONFIGS);
  if (nuevos && !config.isTest) {
    console.log(`[db] ${nuevos} dashboard(s) de cliente inicializados desde configuracion.`);
  }
}

// Semilla de plantillas de calidad: idempotente por campana (igual criterio
// que dashboards_config arriba), asi que agregar una campana nueva a
// PLANTILLAS llega tambien a bases ya creadas (produccion incluida), sin
// tocar las que un admin haya editado desde la API.
{
  const now = new Date().toISOString();
  // Fase 237: en una base ya migrada (con nombre/principal), la plantilla
  // sembrada es la principal de su campana y se llama como ella.
  const conPrincipal = db.prepare('PRAGMA table_info(calidad_plantillas)').all().some((c) => c.name === 'principal');
  const insertPlantilla = db.prepare(conPrincipal
    ? `INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt)
       VALUES (@campana, @campana, 1, @engine, @items, 1, @updatedAt)`
    : `INSERT INTO calidad_plantillas (campana, engine, items, activo, updatedAt)
       VALUES (@campana, @engine, @items, 1, @updatedAt)`
  );
  const existePlantilla = db.prepare('SELECT 1 FROM calidad_plantillas WHERE campana = ?');
  const txp = db.transaction((rows) => {
    let n = 0;
    for (const p of rows) {
      if (existePlantilla.get(p.campana)) continue;
      insertPlantilla.run({
        campana: p.campana,
        engine: p.engine,
        items: JSON.stringify(p.items),
        updatedAt: now,
      });
      n++;
    }
    return n;
  });
  const nuevasPlantillas = txp(PLANTILLAS);
  if (nuevasPlantillas && !config.isTest) {
    console.log(`[db] ${nuevasPlantillas} plantilla(s) de calidad inicializadas.`);
  }
}

// Semilla inicial: solo se ejecuta si la tabla users está vacía Y nunca en
// produccion (Fase 110, hallazgo real URGENTE: estos 6 usuarios con
// contrasena fija en el codigo -- repo PUBLICO -- seguian activos en
// produccion con la contrasena de ejemplo intacta; cualquiera que leyera
// el repo podia entrar como ADMIN completo). En produccion el UNICO
// usuario inicial es el admin maestro (MASTER_ADMIN_USER/
// MASTER_ADMIN_PASSWORD_HASH, config.js -- ya es obligatorio y
// fail-fast en CUALQUIER entorno, asi que una produccion sin el
// configurado ya no arranca, nunca cae en crear usuarios de ejemplo en su
// lugar). En desarrollo/pruebas la semilla sigue igual -- varios tests
// (ver server/tests/helpers.js) dependen de estos 6 usuarios tal cual.
// Las contraseñas de ejemplo se hashean con bcrypt (nunca texto plano).
const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (count === 0 && !config.isProduction) {
  const insert = db.prepare(`
    INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt)
    VALUES (@nombre, @user, @rol, @active, @password_hash, @perms, @asesorCampana, @createdAt)
  `);
  const seedUsers = [
    { nombre: 'Carlos Rodriguez', user: 'crodriguez', rol: 'CALIDAD', password: 'calidad123',
      perms: withScopedPerms({ Calidad: true, Inventario: false, Gerencia: false, ClientesDash: false }, 'campana_', CAMPANAS_CALIDAD) },
    { nombre: 'Maria Lopez', user: 'mlopez', rol: 'INVENTARIO', password: 'inv123',
      perms: { Calidad: false, Inventario: true, Gerencia: false, ClientesDash: false } },
    { nombre: 'Jorge Herrera', user: 'jherrera', rol: 'GERENCIA', password: 'ger123',
      perms: withScopedPerms({ Calidad: true, Inventario: false, Gerencia: true, ClientesDash: false }, 'campana_', CAMPANAS_CALIDAD) },
    { nombre: 'Ana Gomez', user: 'agomez', rol: 'CLIENTES_DASH', password: 'cli123',
      perms: withScopedPerms({ Calidad: false, Inventario: false, Gerencia: false, ClientesDash: true }, 'cliente_', CLIENTES_LIST) },
    { nombre: 'Laura Rios', user: 'lrios', rol: 'AUX_ADMIN', password: 'aux123',
      perms: { crearUsuarios: false, editarUsuarios: false, cambiarPassword: false,
               suspenderUsuarios: false, eliminarUsuarios: false, gestionPermisos: false } },
    { nombre: 'Pedro Suarez', user: 'psuarez', rol: 'ADMIN', password: 'admin456',
      perms: { isAdmin: true } }
  ];
  const now = new Date();
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const nowStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const tx = db.transaction((rows) => {
    for (const r of rows) {
      insert.run({
        nombre: r.nombre,
        user: r.user,
        rol: r.rol,
        active: 1,
        password_hash: require('./contrasenas').hashContrasenaSync(r.password),
        perms: JSON.stringify(r.perms),
        asesorCampana: null,
        createdAt: nowStr
      });
    }
  });
  tx(seedUsers);
  if (!config.isTest) {
    console.log('[db] Base de datos inicializada con usuarios de ejemplo (contrasenas hasheadas con bcrypt).');
    console.log('[db] IMPORTANTE: cambia estas contrasenas de ejemplo antes de usar en produccion.');
  }
}

// Red de seguridad (Fase 110, URGENTE): corre en CADA arranque, SOLO en
// produccion -- independiente del `count === 0` de arriba, porque una
// produccion ya afectada ANTES de este fix no tiene la tabla vacia (ya
// tiene estos 6 usuarios con su contrasena de ejemplo). Por cada uno que
// SIGA existiendo y activo, compara su hash contra la contrasena de
// ejemplo (bcrypt.compare, nunca en texto plano en la base ni en un log)
// -- si coincide, lo suspende solo y deja constancia en el Historial, sin
// la contrasena. Idempotente: una cuenta ya suspendida o con otra
// contrasena no se vuelve a tocar en el siguiente arranque. Nunca borra
// usuarios ni toca a nadie mas que estos 6 (lista cerrada, Fase 110).
const USUARIOS_EJEMPLO_INSEGUROS = [
  { user: 'crodriguez', password: 'calidad123' },
  { user: 'mlopez', password: 'inv123' },
  { user: 'jherrera', password: 'ger123' },
  { user: 'agomez', password: 'cli123' },
  { user: 'lrios', password: 'aux123' },
  { user: 'psuarez', password: 'admin456' },
];
if (config.isProduction) {
  const buscarActivo = db.prepare('SELECT * FROM users WHERE user = ? AND active = 1');
  const suspender = db.prepare('UPDATE users SET active = 0 WHERE id = ?');
  for (const u of USUARIOS_EJEMPLO_INSEGUROS) {
    const row = buscarActivo.get(u.user);
    if (!row) continue; // no existe o ya esta suspendido -- nada que hacer (idempotente)
    if (!bcrypt.compareSync(u.password, row.password_hash)) continue; // ya tiene otra contrasena
    suspender.run(row.id);
    const ts = new Date();
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    const fechaStr = `${pad(ts.getDate())}/${pad(ts.getMonth() + 1)}/${ts.getFullYear()} ${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}`;
    db.prepare(
      `INSERT INTO historial (ts, fecha, accion, nombre, username, rol, actor, detalle)
       VALUES (?,?,?,?,?,?,?,?)`
    ).run(
      ts.getTime(),
      fechaStr,
      'SUSPENDIDO',
      row.nombre,
      row.user,
      row.rol,
      'Seguridad automatica (@arranque)',
      'Usuario suspendido automaticamente: tenia la contrasena de ejemplo publica'
    );
    // Nunca la contrasena -- solo el usuario, aqui y en el Historial de arriba.
    console.log(`[db] SEGURIDAD: usuario "${u.user}" suspendido automaticamente (contrasena de ejemplo detectada en produccion).`);
  }
}

function hasAnyPermWithPrefix(perms, prefix) {
  return Object.keys(perms || {}).some((k) => k.startsWith(prefix));
}

function addMissingScopedPerms(perms, prefix, values) {
  const next = { ...(perms || {}) };
  values.forEach((v) => {
    const key = prefix + v;
    if (next[key] === undefined) next[key] = true;
  });
  return next;
}

function runOnceMigration(name, fn) {
  const done = db.prepare('SELECT name FROM schema_migrations WHERE name = ?').get(name);
  if (done) return;
  fn();
  db.prepare('INSERT INTO schema_migrations (name, appliedAt) VALUES (?, ?)').run(
    name,
    new Date().toISOString()
  );
}

runOnceMigration('scoped_permissions_v1', () => {
  const rows = db.prepare('SELECT id, rol, perms FROM users').all();
  const update = db.prepare('UPDATE users SET perms = ? WHERE id = ?');
  const tx = db.transaction((usersToMigrate) => {
    for (const row of usersToMigrate) {
      let perms;
      try {
        perms = JSON.parse(row.perms || '{}');
      } catch (_) {
        perms = {};
      }
      let next = perms;
      if (
        (row.rol === 'CLIENTES_DASH' || row.rol === 'SUPERVISOR') &&
        perms.ClientesDash === true &&
        !hasAnyPermWithPrefix(perms, 'cliente_')
      ) {
        next = addMissingScopedPerms(next, 'cliente_', CLIENTES_LIST);
      }
      if (
        (row.rol === 'CALIDAD' || row.rol === 'REPORTES' || row.rol === 'SUPERVISOR' || row.rol === 'GERENCIA') &&
        perms.Calidad === true &&
        !hasAnyPermWithPrefix(perms, 'campana_')
      ) {
        next = addMissingScopedPerms(next, 'campana_', CAMPANAS_CALIDAD);
      }
      if (JSON.stringify(next) !== JSON.stringify(perms)) {
        update.run(JSON.stringify(next), row.id);
      }
    }
  });
  tx(rows);
  if (!config.isTest) {
    console.log('[db] Migracion scoped_permissions_v1 aplicada.');
  }
});

// Fase "Trafico de llamadas" (export real de Volvox, hoja DATA): amplia
// calidad_nivel_servicio_diario con las columnas que trae el reporte y que
// el Fase 1 (carga-diaria) todavia no guardaba. Se decidio EXTENDER esta
// tabla en vez de crear una nueva porque ya comparte la misma llave natural
// (campana+fecha+skillName) y el mismo flujo de carga/recalculo mensual —
// una tabla aparte duplicaria esa logica sin necesidad (ver
// server/nivel-servicio-diario.js). Todas nullable: son opcionales en el
// archivo, y "sin dato" (NULL) es distinto de 0 (ej. 0% de nivel de
// atencion es un dato real). No se agregan directo al CREATE TABLE de
// arriba para que esta migracion funcione igual en una base nueva o en una
// que ya tenia filas (evita el error "duplicate column name").
runOnceMigration('calidad_nivel_servicio_diario_trafico_v1', () => {
  db.exec(`
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN llamadasAbandonadas INTEGER;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN serviceLevel10secPct REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN serviceLevel30secPct REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN abandonPct REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN nivelAtencionPct REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN tasaAbandonoPct REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN asaSegundos REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN ataSegundos REAL;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN ahtSegundos INTEGER;
    ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN waitTimeSegundos INTEGER;
  `);
  if (!config.isTest) {
    console.log('[db] Migracion calidad_nivel_servicio_diario_trafico_v1 aplicada.');
  }
});

// Backfill: agrega metrica:'nivel_atencion' a los KPIs "Nivel Atencion*" que
// YA EXISTEN en dashboards_config (ORLANT, CLINICA AURORA, HOSPITAL LA MARIA
// y los generados por plantilla). dashboards_config se siembra "solo si el
// cliente no existe todavia" (ver arriba) — en una base que ya tenia estos
// dashboards (como produccion), el `metrica` nuevo agregado al codigo fuente
// (dashboard-config-seed.js / dashboard-plantillas-cliente.js) NUNCA llega a
// esas filas sin este backfill. Se identifica por tener `semaforo` ya puesto
// (la senal que el KPI usa color) y sin `metrica` todavia — no toca nada que
// un admin haya editado despues (ya tendria su propio metrica o ninguno a
// proposito). Corre una sola vez.
runOnceMigration('dashboards_config_metrica_nivel_atencion_v1', () => {
  const rows = db.prepare('SELECT cliente, layout FROM dashboards_config').all();
  const update = db.prepare('UPDATE dashboards_config SET layout = ? WHERE cliente = ?');
  let tocados = 0;
  for (const row of rows) {
    let layout;
    try {
      layout = JSON.parse(row.layout);
    } catch (e) {
      continue;
    }
    let cambio = false;
    (layout.kpis || []).forEach((k) => {
      if (k && k.semaforo && !k.metrica && /nivel.*atencion/i.test(k.titulo || '')) {
        k.metrica = 'nivel_atencion';
        cambio = true;
      }
    });
    if (cambio) {
      update.run(JSON.stringify(layout), row.cliente);
      tocados++;
    }
  }
  if (!config.isTest && tocados) {
    console.log(`[db] Migracion dashboards_config_metrica_nivel_atencion_v1 aplicada (${tocados} dashboard(s)).`);
  }
});

// Backfill: agrega el tab "Trafico de Llamadas" (panel trafico_combo, sin
// campana fija -> se resuelve por sede en caliente, ver trafico.js) a
// HOSPITAL LA MARIA si ya existia en dashboards_config antes de este cambio
// (mismo motivo que la migracion de arriba: dashboards_config no se
// re-siembra solo). ORLANT y CLINICA AURORA no necesitan esto: su tab de
// trafico ya se agrego en la fase anterior (Volvox), antes de que existiera
// ninguna fila previa que backfillear.
runOnceMigration('dashboards_config_trafico_hlm_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('HOSPITAL LA MARIA');
  if (!row) return; // no existe todavia -> ya sale completo del seed normal
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const yaTiene = (layout.tabs || []).some((t) => (t.panels || []).some((p) => p.tipo === 'trafico_combo'));
  if (yaTiene) return;
  layout.tabs = layout.tabs || [];
  layout.tabs.push({ key: 'trafico', label: 'Trafico de Llamadas', panels: [{ tipo: 'trafico_combo' }] });
  db.prepare('UPDATE dashboards_config SET layout = ? WHERE cliente = ?').run(JSON.stringify(layout), 'HOSPITAL LA MARIA');
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_trafico_hlm_v1 aplicada.');
  }
});

// Consolidacion de HOSPITAL LA MARIA: pasa de "2 campanas falsas" (el atajo
// que usaba el trafico Volvox: "HOSPITAL LA MARIA CASTILLA" / "...SEDE33"
// como si fueran campanas distintas) a UNA sola campana ("HOSPITAL LA
// MARIA") con `sede` como atributo de cada fila — el mismo patron que YA
// usaba dashboards_config.vista para los datos operativos (sede='CASTILLA'
// o 'SEDE33', los mismos codigos que sus opciones de vista). Pedido
// explicito de Edwin: nunca perder historico, solo re-etiquetar.
//
// calidad_nivel_servicio (mensual) tenia UNIQUE(campana, mes): con las 2
// sedes compartiendo ahora una sola campana, esa unicidad debe incluir sede
// o un mes con datos de ambas sedes chocaria (o peor, se pisarian entre si,
// ver recalcularMensual en nivel-servicio-diario.js). SQLite no permite
// ALTER TABLE para cambiar un UNIQUE existente, asi que la tabla se recrea
// (patron estandar de SQLite: crear tabla nueva, copiar, borrar la vieja,
// renombrar) ANTES de re-etiquetar filas, para que el retag de abajo nunca
// choque contra la unicidad vieja.
runOnceMigration('hlm_sede_consolidacion_v1', () => {
  const HLM_SEDES = { 'HOSPITAL LA MARIA CASTILLA': 'CASTILLA', 'HOSPITAL LA MARIA SEDE33': 'SEDE33' };
  const HLM = 'HOSPITAL LA MARIA';

  const tx = db.transaction(() => {
    // 1) monitoreos y trafico_skill_mapeo: agregar `sede` (nullable, sin
    // choque de unicidad en ninguna de las dos) via ALTER TABLE simple.
    const monitoreosCols = db.prepare("PRAGMA table_info(monitoreos)").all().map((c) => c.name);
    if (!monitoreosCols.includes('sede')) {
      db.exec('ALTER TABLE monitoreos ADD COLUMN sede TEXT');
    }
    const mapeoCols = db.prepare("PRAGMA table_info(trafico_skill_mapeo)").all().map((c) => c.name);
    if (!mapeoCols.includes('sede')) {
      db.exec('ALTER TABLE trafico_skill_mapeo ADD COLUMN sede TEXT');
    }
    const diarioCols = db.prepare("PRAGMA table_info(calidad_nivel_servicio_diario)").all().map((c) => c.name);
    if (!diarioCols.includes('sede')) {
      db.exec('ALTER TABLE calidad_nivel_servicio_diario ADD COLUMN sede TEXT');
    }

    // 2) calidad_nivel_servicio (mensual): recrear con sede + UNIQUE nueva.
    const mensualCols = db.prepare("PRAGMA table_info(calidad_nivel_servicio)").all().map((c) => c.name);
    if (!mensualCols.includes('sede')) {
      db.exec(`
        CREATE TABLE calidad_nivel_servicio_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          campana TEXT NOT NULL,
          mes TEXT NOT NULL,
          sede TEXT,
          contestadas20s INTEGER NOT NULL DEFAULT 0,
          llamadasTotales INTEGER NOT NULL DEFAULT 0,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          UNIQUE(campana, mes, sede)
        );
        INSERT INTO calidad_nivel_servicio_new
          (id, campana, mes, sede, contestadas20s, llamadasTotales, createdAt, updatedAt)
        SELECT id, campana, mes, NULL, contestadas20s, llamadasTotales, createdAt, updatedAt
        FROM calidad_nivel_servicio;
        DROP TABLE calidad_nivel_servicio;
        ALTER TABLE calidad_nivel_servicio_new RENAME TO calidad_nivel_servicio;
        CREATE INDEX IF NOT EXISTS idx_nivelservicio_campana_mes ON calidad_nivel_servicio(campana, mes);
      `);
    }

    // 3) Re-etiquetar: las filas que hoy viven bajo las 2 campanas falsas
    // pasan a campana='HOSPITAL LA MARIA' + su sede real. Mismos puntajes/
    // numeros, solo cambia donde vive el dato de "cual sede es" — de la
    // columna campana a la columna sede.
    for (const [campanaVieja, sede] of Object.entries(HLM_SEDES)) {
      db.prepare('UPDATE calidad_nivel_servicio_diario SET campana = ?, sede = ? WHERE campana = ?').run(HLM, sede, campanaVieja);
      db.prepare('UPDATE calidad_nivel_servicio SET campana = ?, sede = ? WHERE campana = ?').run(HLM, sede, campanaVieja);
      db.prepare('UPDATE trafico_skill_mapeo SET campana = ?, sede = ? WHERE campana = ?').run(HLM, sede, campanaVieja);
    }
  });
  tx();

  if (!config.isTest) {
    console.log('[db] Migracion hlm_sede_consolidacion_v1 aplicada.');
  }
});

// Semilla de umbrales de semaforo por defecto (campana='' = global), para que
// el sistema no quede sin color mientras nadie los configura desde el panel.
// Valores iniciales razonables, documentados uno por uno (ajustables sin
// desplegar desde la pantalla de Umbrales):
//  - nivel_atencion: >=90% verde / 70-90% amarillo / <70% rojo (estandar de
//    contact center para nivel de servicio de atencion).
//  - tasa_abandono: <=5% verde / 5-10% amarillo / >10% rojo, menor es mejor.
//  - qa_promedio: >=90 verde / 70-90 amarillo / <70 rojo (mismo corte que ya
//    usaba Calidad antes de este cambio, ahora editable).
//  - service_level: >=80% verde / 65-80% amarillo / <65% rojo (contestadas
//    dentro del tiempo objetivo, ej. 20s, sobre el total).
//  - cumplimiento_meta: >=100% verde / 80-100% amarillo / <80% rojo (mismo
//    corte que ya usaba la barra de avance de meta, ahora editable).
runOnceMigration('umbrales_semaforo_seed_v1', () => {
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO umbrales_semaforo (metrica, campana, verde, amarillo, direccion, createdAt, updatedAt)
     VALUES (@metrica, '', @verde, @amarillo, @direccion, @now, @now)`
  );
  const defaults = [
    { metrica: 'nivel_atencion', verde: 90, amarillo: 70, direccion: 'mayor_es_mejor' },
    { metrica: 'tasa_abandono', verde: 5, amarillo: 10, direccion: 'menor_es_mejor' },
    { metrica: 'qa_promedio', verde: 90, amarillo: 70, direccion: 'mayor_es_mejor' },
    { metrica: 'service_level', verde: 80, amarillo: 65, direccion: 'mayor_es_mejor' },
    { metrica: 'cumplimiento_meta', verde: 100, amarillo: 80, direccion: 'mayor_es_mejor' },
  ];
  const tx = db.transaction((rows) => {
    rows.forEach((r) => insert.run({ ...r, now }));
  });
  tx(defaults);
  if (!config.isTest) {
    console.log('[db] Migracion umbrales_semaforo_seed_v1 aplicada (5 umbrales globales por defecto).');
  }
});

// ORLANT: gráficas del PDF de InCo (2026-09-18) — dashboards_config solo se
// siembra si el cliente TODAVIA no existe (ver arriba), y ORLANT ya existe en
// produccion, asi que editar dashboard-config-seed.js por si solo nunca
// llega a la fila real. Esta migracion mueve el layout de ORLANT en
// produccion a la MISMA forma que dashboard-config-seed.js define ahora
// (misma fuente unica de verdad: se lee de CONFIGS, no se repite el JSON a
// mano) — mismo criterio de las migraciones de arriba.
//
// Defensiva por tab: solo reemplaza un tab si su forma actual coincide con
// la "vieja" reconocible (antes de este cambio); si ya tiene la forma nueva
// (marca ya aplicada, o dashboard recien creado por el seed) o fue editada
// a mano a algo distinto, se deja intacta y se loguea — nunca se pisa una
// personalizacion sin poder reconocerla.
runOnceMigration('dashboards_config_orlant_pdf_graficas_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTabs = {};
  (target.layout.tabs || []).forEach((t) => { targetTabs[t.key] = t; });

  const yaEsNuevo = {
    salida: (t) => (t.panels || []).some((p) => p.filtroSerie === true),
    tipificacion: (t) => (t.panels || []).some((p) => p.filtroCampo === 'linea'),
    agendamiento: (t) => (t.panels || []).some((p) => p.tipo === 'nota_kpi'),
    sta: (t) => (t.panels || [])[1] && (t.panels || [])[1].tipo === 'bar',
  };
  const esViejoReconocible = {
    salida: (t) => (t.panels || []).length === 4 && (t.panels || []).every((p) => p.tipo === 'line' && !p.filtroSerie),
    tipificacion: (t) => (t.panels || []).length === 2 && (t.panels || []).every((p) => p.tipo === 'pie' && !p.filtroCampo),
    agendamiento: (t) => (t.panels || []).length === 4,
    sta: (t) => (t.panels || []).length === 4 && (t.panels || [])[1] && (t.panels || [])[1].tipo === 'pie',
  };

  let tocado = false;
  (layout.tabs || []).forEach((tab) => {
    const chequeoNuevo = yaEsNuevo[tab.key];
    const chequeoViejo = esViejoReconocible[tab.key];
    if (!chequeoNuevo || !targetTabs[tab.key]) return; // no es uno de los 4 tabs que cambian
    if (chequeoNuevo(tab)) return; // ya tiene la forma nueva, nada que hacer
    if (!chequeoViejo(tab)) {
      if (!config.isTest) {
        console.log(`[db] Migracion dashboards_config_orlant_pdf_graficas_v1: tab "${tab.key}" no coincide con la forma esperada (vieja ni nueva) — se deja intacta, revisar a mano.`);
      }
      return;
    }
    tab.panels = JSON.parse(JSON.stringify(targetTabs[tab.key].panels));
    tocado = true;
  });

  if (tocado) {
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      'ORLANT'
    );
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_orlant_pdf_graficas_v1 aplicada (tocado=${tocado}).`);
  }
});

// ORLANT: fix del pie de Tipificacion (categorias duplicadas en la leyenda,
// hallazgo real de la verificacion con InCo del 2026-09-18) — la migracion
// anterior (dashboards_config_orlant_pdf_graficas_v1) ya dejo el panel con
// filtroCampo:'linea' pero SIN filtroUnico (multi-select, 3P+General
// combinados por defecto = cada categoria duplicada). Esta migracion nueva
// mueve ESE tab especifico a la forma con filtroUnico:true (selector de una
// sola linea, igual patron que Salida). Misma fuente unica de verdad
// (CONFIGS) y mismo criterio defensivo que las migraciones anteriores.
runOnceMigration('dashboards_config_orlant_tipificacion_unico_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).some((p) => p.filtroUnico === true);
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_tipificacion_unico_v1: ya tenia filtroUnico, nada que hacer.');
    return;
  }
  const esViejoReconocible = (tab.panels || []).length === 1 && tab.panels[0].filtroCampo === 'linea' && !tab.panels[0].filtroUnico;
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_tipificacion_unico_v1: el tab "tipificacion" no coincide con la forma esperada (vieja ni nueva) — se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_tipificacion_unico_v1 aplicada.');
  }
});

// ORLANT: Fase 78 (Jairo/Edwin) — agrega el panel "Citas por Especialidad"
// (agendas reales de Edwin, tabla `agendas`) como PRIMER panel/subtab del
// tab "agendamiento" -- dashboards_config ya existe en produccion, asi que
// el panel nuevo en dashboard-config-seed.js no llega solo a la fila real
// (mismo motivo de las migraciones de ORLANT de mas abajo). Puramente
// aditivo: prepende un panel al array `panels` de siempre y corre +1 los
// `indices` de las sub-pestanas que ya existian -- no reordena ni borra
// ningun panel viejo. El tab sigue con `oculta:true` en la config guardada
// (dashboard-generic.js lo destapa en memoria segun si hay agendas
// cargadas, nunca aqui) -- esta migracion NO cambia esa regla.
//
// Va ANTES de dashboards_config_orlant_subpestanas_v1 (mas abajo) a
// proposito: esa migracion compara la cantidad de paneles del tab contra
// dashboard-config-seed.js para decidir si le agrega `subtabs` -- si esta
// migracion corriera despues, un ORLANT sembrado ANTES de la Fase 40 (sin
// subtabs todavia, con la cantidad VIEJA de paneles) quedaria con el
// conteo ya actualizado pero sin que la de subpestanas alcanzara a
// agrupar el panel nuevo. Corriendo primero, cuando la de subpestanas mire
// el tab ya tiene la forma final.
runOnceMigration('dashboards_config_orlant_agendas_panel_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el panel nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tab = (layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!tab) return;
  if (tab.panels && tab.panels[0] && tab.panels[0].tipo === 'agendas_panel') return; // ya tiene la forma nueva

  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  const targetTab = target && (target.layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!targetTab || !targetTab.panels || targetTab.panels[0].tipo !== 'agendas_panel') return;

  // Solo se aplica si la cantidad de paneles VIEJOS (todo menos el panel
  // nuevo que se va a agregar) coincide con lo que habia antes de esta
  // fase -- si no coincide, el tab fue editado a mano a algo distinto:
  // se deja intacta y se loguea, igual que las migraciones anteriores.
  const panelesActuales = (tab.panels || []).length;
  const panelesEsperadosViejos = targetTab.panels.length - 1;
  if (panelesActuales !== panelesEsperadosViejos) {
    if (!config.isTest) {
      console.log(`[db] Migracion dashboards_config_orlant_agendas_panel_v1: tab "agendamiento" tiene ${panelesActuales} panel(es), se esperaban ${panelesEsperadosViejos} — se deja intacta, revisar a mano.`);
    }
    return;
  }

  tab.panels = [JSON.parse(JSON.stringify(targetTab.panels[0]))].concat(tab.panels);
  if (tab.subtabs) {
    tab.subtabs = tab.subtabs.map((s) => Object.assign({}, s, { indices: s.indices.map((idx) => idx + 1) }));
    tab.subtabs = [JSON.parse(JSON.stringify(targetTab.subtabs[0]))].concat(tab.subtabs);
  }

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_agendas_panel_v1 aplicada.');
  }
});

// ORLANT: Fase 40 (2026-09-21) — "una grafica por pestana": agrupa las
// graficas de 5 pestanas (Flujo Mensual, Salida, Agendamiento,
// Inasistencia, Gestion STA) en sub-pestanas (`subtabs`, dashboard-
// generic.js) — mismo criterio que las migraciones anteriores de ORLANT:
// dashboards_config ya existe en produccion, asi que el campo nuevo en
// dashboard-config-seed.js no llega solo a la fila real.
//
// `subtabs` es puramente aditivo — agrupa los INDICES del mismo array
// `panels` de siempre, no lo toca ni lo reordena — asi que se agrega solo
// si el tab tiene la MISMA cantidad de paneles que la config actual espera
// (misma forma => mismos indices validos); si no coincide (fue editado a
// mano a algo distinto), se deja intacta y se loguea, igual que las
// migraciones anteriores.
runOnceMigration('dashboards_config_orlant_subpestanas_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTabs = {};
  (target.layout.tabs || []).forEach((t) => { targetTabs[t.key] = t; });
  const CLAVES_CON_SUBPESTANAS = ['flujo', 'salida', 'agendamiento', 'inasistencia', 'sta'];

  let tocado = false;
  (layout.tabs || []).forEach((tab) => {
    if (CLAVES_CON_SUBPESTANAS.indexOf(tab.key) === -1) return;
    const targetTab = targetTabs[tab.key];
    if (!targetTab || !targetTab.subtabs) return;
    if (tab.subtabs) return; // ya tiene la forma nueva, nada que hacer
    const panelesActuales = (tab.panels || []).length;
    const panelesEsperados = (targetTab.panels || []).length;
    if (panelesActuales !== panelesEsperados) {
      if (!config.isTest) {
        console.log(`[db] Migracion dashboards_config_orlant_subpestanas_v1: tab "${tab.key}" tiene ${panelesActuales} panel(es), se esperaban ${panelesEsperados} — se deja intacta, revisar a mano.`);
      }
      return;
    }
    tab.subtabs = JSON.parse(JSON.stringify(targetTab.subtabs));
    tocado = true;
  });

  if (tocado) {
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      'ORLANT'
    );
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_orlant_subpestanas_v1 aplicada (tocado=${tocado}).`);
  }
});

// ORLANT: Fase 40b (2026-09-21) — mientras se termina de organizar/llenar
// la informacion de 7 de las 9 pestanas, se ocultan del menu (TEMPORAL,
// ver PROGRESS.md) y solo quedan visibles Calidad y Trafico de Llamadas,
// que ya estan completas. `oculta: true` es un flag puramente aditivo
// (dashboard-generic.js: renderGenericTabs/_gdBootstrap la filtran del
// menu y de la pestana activa por defecto) — no toca panels/subtabs/datos
// de ninguna pestana, asi que a diferencia de las migraciones anteriores
// de ORLANT no hace falta verificar la forma de los paneles: se puede
// aplicar aunque una pestana haya sido personalizada. Mismo criterio de
// las migraciones anteriores: dashboards_config ya existe en produccion,
// asi que el campo nuevo del seed no llega solo a la fila real.
runOnceMigration('dashboards_config_orlant_ocultar_pestanas_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const CLAVES_A_OCULTAR = ['flujo', 'salida', 'tipificacion', 'agendamiento', 'inasistencia', 'sta', 'efectividad'];

  let tocado = false;
  (layout.tabs || []).forEach((tab) => {
    if (CLAVES_A_OCULTAR.indexOf(tab.key) === -1) return;
    if (tab.oculta) return; // ya tiene la forma nueva, nada que hacer
    tab.oculta = true;
    tocado = true;
  });

  if (tocado) {
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      'ORLANT'
    );
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_orlant_ocultar_pestanas_v1 aplicada (tocado=${tocado}).`);
  }
});

// Backfill Fase 45 (pedido de Edwin): quita de la franja global de KPIs
// (arriba de las pestanas) los que duplicaban, en nombre, las tarjetas del
// resumen de "Trafico de Llamadas" (Total/Contestadas/Abandonadas/Nivel de
// Atencion) -- esa informacion ahora vive SOLO en el resumen de Trafico.
// Mismo motivo que las migraciones de arriba: dashboards_config no se
// re-siembra sola, asi que quitar estos KPIs de dashboard-config-seed.js
// nunca llega a una fila que ya existia (como produccion). AHT Promedio se
// deja "por ahora" (pedido explicito, no definitivo) -- no se toca aqui.
runOnceMigration('dashboards_config_trafico_kpis_duplicados_v1', () => {
  const A_QUITAR = {
    'CLINICA AURORA': ['Llamadas Entrada', 'Nivel Atencion', 'Abandonos'],
    'HOSPITAL LA MARIA': ['Llamadas Ingresadas', 'Nivel Atencion Llamadas', 'Llamadas Contestadas', 'Llamadas Abandonadas'],
  };
  let dashboardsTocados = 0;
  for (const cliente of Object.keys(A_QUITAR)) {
    const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get(cliente);
    if (!row) continue; // no existe todavia -> el seed ya la crea con la forma nueva
    let layout;
    try {
      layout = JSON.parse(row.layout);
    } catch (e) {
      continue;
    }
    const titulosAQuitar = A_QUITAR[cliente];
    const antes = (layout.kpis || []).length;
    layout.kpis = (layout.kpis || []).filter((k) => titulosAQuitar.indexOf(k && k.titulo) === -1);
    if (layout.kpis.length === antes) continue; // ya tiene la forma nueva (o un admin ya los quito) -- nada que hacer
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      cliente
    );
    dashboardsTocados++;
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_trafico_kpis_duplicados_v1 aplicada (${dashboardsTocados} dashboard(s)).`);
  }
});

// Agrega la pestaña "Trafico de WhatsApp" a ORLANT (Fase 50) para quien ya
// tenia dashboards_config sembrado antes de este cambio -- mismo motivo que
// las migraciones de arriba: dashboards_config solo se siembra la primera
// vez que un cliente no existe, asi que agregar la pestaña en
// dashboard-config-seed.js nunca llega sola a una fila que ya existia (como
// produccion). Idempotente por construccion: si la pestaña ya esta (porque
// el cliente se creo por primera vez DESPUES de este cambio, o porque la
// migracion ya corrio), no vuelve a agregarla.
runOnceMigration('dashboards_config_orlant_trafico_whatsapp_tab_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con la pestaña nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tabs = layout.tabs || [];
  if (tabs.some((t) => t && t.key === 'trafico_whatsapp')) return; // ya tiene la pestaña -- nada que hacer
  tabs.push({
    key: 'trafico_whatsapp',
    label: 'Trafico de WhatsApp',
    panels: [{ tipo: 'trafico_whatsapp_combo', campana: 'ORLANT' }],
  });
  layout.tabs = tabs;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_trafico_whatsapp_tab_v1 aplicada.');
  }
});

// Quita de la franja global de KPIs de ORLANT (layout.kpis, arriba de las
// pestañas) las 4 tarjetas de WhatsApp -- Fase 54 (hallazgo real del
// usuario: mostraban "0" en producción). Investigado antes de tocar nada:
// esas 4 tarjetas ('WhatsApp 3P', 'Nivel Atencion WPP 3P', 'WhatsApp Linea
// General', 'WhatsApp Salida (Gral+3P)') NUNCA consultaron trafico_whatsapp
// -- salen de `ultimo('wpp_3p')`/`ultimo('wpp_general')`/etc., que leen la
// sección "resumen"/"salida" de Gestión de base (carga manual, mismo
// mecanismo que ya vimos en las Fases 52/53). El "0" no es un bug de
// conexión: es que nadie llena esos campos a mano ahí. Mismo patrón y
// mismo motivo exacto que `dashboards_config_trafico_kpis_duplicados_v1`
// (Fase 45) aplicó a CLINICA AURORA/HOSPITAL LA MARIA -- esa migración NO
// puede reutilizarse para ORLANT porque ya corrió en producción (un
// runOnceMigration nunca se re-ejecuta), así que esta es una nueva. Las
// tarjetas de Llamadas (mismo mecanismo, mismo riesgo) NO se tocan aquí:
// pedido explícito del usuario, fuera de alcance de esta fase.
runOnceMigration('dashboards_config_orlant_kpis_whatsapp_duplicados_v1', () => {
  const TITULOS_A_QUITAR = ['WhatsApp 3P', 'Nivel Atencion WPP 3P', 'WhatsApp Linea General', 'WhatsApp Salida (Gral+3P)'];
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea sin estas 4 tarjetas
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const antes = (layout.kpis || []).length;
  layout.kpis = (layout.kpis || []).filter((k) => TITULOS_A_QUITAR.indexOf(k && k.titulo) === -1);
  if (layout.kpis.length === antes) return; // ya tiene la forma nueva (o un admin ya las quito) -- nada que hacer
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_kpis_whatsapp_duplicados_v1 aplicada.');
  }
});

// Quita de la franja global de KPIs de SASCHA FITNESS y BIVETT ('Llamadas
// Entrada'/'Nivel de Atencion'/'Abandonos') las 3 tarjetas que duplican
// EXACTO lo que ya muestra su pestaña real de Trafico de Llamadas -- Fase
// 59, mismo criterio que la Fase 45 aplicó a CLINICA AURORA/HOSPITAL LA
// MARIA (`dashboards_config_trafico_kpis_duplicados_v1`, que no puede
// reusarse aquí porque ya corrió en producción) y que la Fase 54 aplicó a
// ORLANT para WhatsApp. Confirmado antes de esta migración que 'WhatsApp
// Entrada' NO se toca: ninguno de los dos clientes tiene módulo automático
// de Trafico de WhatsApp, así que esa tarjeta sigue siendo su única fuente
// real (mismo motivo por el que la Fase 45 tampoco tocó el 'WhatsApp
// Entrada' de CLINICA AURORA).
runOnceMigration('dashboards_config_sascha_bivett_kpis_duplicados_v1', () => {
  const TITULOS_A_QUITAR = ['Llamadas Entrada', 'Nivel de Atencion', 'Abandonos'];
  const CLIENTES = ['SASCHA FITNESS', 'BIVETT'];
  let dashboardsTocados = 0;
  for (const cliente of CLIENTES) {
    const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get(cliente);
    if (!row) continue; // no existe todavia -> el seed ya la crea sin estas 3 tarjetas
    let layout;
    try {
      layout = JSON.parse(row.layout);
    } catch (e) {
      continue;
    }
    const antes = (layout.kpis || []).length;
    layout.kpis = (layout.kpis || []).filter((k) => TITULOS_A_QUITAR.indexOf(k && k.titulo) === -1);
    if (layout.kpis.length === antes) continue; // ya tiene la forma nueva (o un admin ya las quito) -- nada que hacer
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      cliente
    );
    dashboardsTocados++;
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_sascha_bivett_kpis_duplicados_v1 aplicada (${dashboardsTocados} dashboard(s)).`);
  }
});

// Conecta la tarjeta "AHT Promedio" de la franja global al dato REAL de
// Trafico de Llamadas (Wolkvox) en los 6 clientes que ya usan esta
// plantilla con Trafico activo -- Fase 65 (hallazgo #3 de la auditoria de
// la Fase 64: el dato manual de Gestion de base podia desincronizarse del
// AHT real que ya se ve en la sub-pestaña "AHT" del panel de Trafico).
// Mismo motivo que las migraciones anteriores: dashboards_config solo se
// siembra la primera vez que un cliente se crea, asi que el cambio nuevo
// de dashboard-plantillas-cliente.js (kpiAhtPromedio) no le llega solo a
// las filas ya sembradas en produccion. NO quita la tarjeta (a diferencia
// de dashboards_config_sascha_bivett_kpis_duplicados_v1) -- solo reemplaza
// su `fuente`, conservando titulo/formato/clase tal cual.
runOnceMigration('dashboards_config_aht_real_trafico_v1', () => {
  const CLIENTES = ['TELEVENTAS SURA', 'TELEVENTAS COMFAMA', 'ANDRES YEPES', 'MOVILIZE', 'SASCHA FITNESS', 'BIVETT'];
  let dashboardsTocados = 0;
  for (const cliente of CLIENTES) {
    const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get(cliente);
    if (!row) continue; // no existe todavia -> el seed ya la crea con la fuente nueva
    let layout;
    try {
      layout = JSON.parse(row.layout);
    } catch (e) {
      continue;
    }
    const kpiAht = (layout.kpis || []).find((k) => k && k.titulo === 'AHT Promedio');
    if (!kpiAht) continue; // este cliente no tiene esta tarjeta -- nada que hacer
    if (kpiAht.fuente && kpiAht.fuente.modo === 'trafico_aht') continue; // ya tiene la forma nueva
    kpiAht.fuente = { s: 'trafico', modo: 'trafico_aht', campana: cliente };
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
      JSON.stringify(layout),
      new Date().toISOString(),
      cliente
    );
    dashboardsTocados++;
  }
  if (!config.isTest) {
    console.log(`[db] Migracion dashboards_config_aht_real_trafico_v1 aplicada (${dashboardsTocados} dashboard(s)).`);
  }
});

// Vacia la franja global de KPIs de ORLANT (layout.kpis) por completo --
// Fase 68, Pedido 2 (Edwin, 23/09): las tarjetas de Llamadas/Nivel de
// Atencion ya estan abajo en la pestaña "Trafico de Llamadas" (filtrables
// por linea, Fase 65), Total Agendas volvera cuando se grafiquen agendas
// (pestaña "Agendamiento", hoy oculta), y las demas (Efec. Ordenamiento
// Medico, Recuperacion Cancelados, Llamadas Salida, % Citas Atendidas) no
// se usan asi. Mismo motivo que las migraciones anteriores:
// dashboards_config solo se siembra la primera vez que un cliente no
// existe, asi que dejar `kpis: []` en dashboard-config-seed.js nunca le
// llega solo a una fila que ya existia (como produccion). SOLO ORLANT --
// ningun otro cliente se toca. No borra ningun dato de Gestion de base: la
// hoja "resumen" se sigue guardando igual, esto solo cambia que se
// muestra arriba del dashboard.
runOnceMigration('dashboards_config_orlant_kpis_vacios_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con kpis: []
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  if (!(layout.kpis || []).length) return; // ya esta vacio -- nada que hacer
  layout.kpis = [];
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_kpis_vacios_v1 aplicada.');
  }
});

// Columna AHT opcional en trafico_whatsapp (Fase 68, Pedido 5, Edwin
// 23/09): la plantilla aprobada de WhatsApp no trae hoy ningun campo de
// AHT/tiempo de conversacion -- columna nueva para cuando se complete a
// mano en la plantilla (mismo criterio de la reunion del 21/09: si un dato
// no llega automatico, quien sube la informacion lo completa a mano).
// No se agrega directo al CREATE TABLE de arriba para que esta migracion
// funcione igual en una base nueva o en una que ya tenia filas (evita el
// error "duplicate column name") -- mismo patron que
// calidad_nivel_servicio_diario_trafico_v1.
runOnceMigration('trafico_whatsapp_aht_v1', () => {
  db.exec('ALTER TABLE trafico_whatsapp ADD COLUMN ahtSegundos REAL');
  if (!config.isTest) {
    console.log('[db] Migracion trafico_whatsapp_aht_v1 aplicada.');
  }
});

// Marca las 7 metricas de trafico de la hoja "resumen" de ORLANT como
// opcional+autoTrafico (Fase 71, Edwin 24/09) -- igual que layout.kpis
// (dashboards_config_orlant_kpis_vacios_v1), dashboards_config.secciones
// solo se siembra la primera vez que un cliente no existe, asi que el
// cambio nuevo de dashboard-secciones.js (columnas opcional/autoTrafico +
// notasExtra en SECCIONES.ORLANT.resumen) nunca le llega solo a una fila
// ya sembrada (como produccion) -- sin esto, GET /dashboard/secciones/ORLANT
// (que lee dashboards_config.secciones, nunca el archivo en vivo) seguiria
// devolviendo las 7 columnas como obligatorias y la plantilla descargable
// las seguiria pidiendo, aunque el codigo ya no las exija. SOLO ORLANT.
// No borra ningun dato: dashboard_cargas no se toca, esto solo cambia el
// ESQUEMA que describe la hoja "resumen" (que columnas pide la plantilla,
// cuales son opcionales).
runOnceMigration('dashboards_config_orlant_resumen_trafico_opcional_v1', () => {
  const AUTO_TRAFICO_KEYS = ['llamadas_3p', 'wpp_3p', 'llamadas_general', 'wpp_general', 'nivel_atencion_3p', 'nivel_atencion_wpp_3p', 'nivel_atencion_general'];
  const NOTA_EXTRA =
    'Las 7 metricas de trafico (Llamadas 3P/Linea General, WhatsApp 3P/Linea General, ' +
    'Nivel Atencion 3P/WhatsApp 3P/Linea General) NO estan en esta hoja: se calculan solas, ' +
    'todos los meses, desde Trafico de Llamadas y Trafico de WhatsApp -- no hace falta llenarlas ' +
    'a mano (evita el trabajo doble y que los numeros no cuadren entre las dos cargas).';

  const row = db.prepare("SELECT cliente, secciones FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con el esquema nuevo
  let secciones;
  try {
    secciones = JSON.parse(row.secciones);
  } catch (e) {
    return;
  }
  const resumen = secciones && secciones.resumen;
  if (!resumen || !Array.isArray(resumen.columnas)) return;

  let tocado = false;
  resumen.columnas.forEach((col) => {
    if (col && AUTO_TRAFICO_KEYS.includes(col.key) && !col.autoTrafico) {
      col.opcional = true;
      col.autoTrafico = true;
      tocado = true;
    }
  });
  if (JSON.stringify(resumen.notasExtra || []) !== JSON.stringify([NOTA_EXTRA])) {
    resumen.notasExtra = [NOTA_EXTRA];
    tocado = true;
  }
  if (!tocado) return; // ya tiene la forma nueva -- nada que hacer

  db.prepare('UPDATE dashboards_config SET secciones = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(secciones),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_resumen_trafico_opcional_v1 aplicada.');
  }
});

// Fase 84 (hallazgo real): la migracion _v1 de arriba SI corrio (esta en
// schema_migrations), pero autoTrafico/notasExtra de resumen aparecieron
// borrados igual -- porque seccionSpecSchema/columnaSchema
// (server/validation.js) nunca los declaraban, asi que CUALQUIER PUT
// /dashboards/config/ORLANT posterior (ej. la pantalla "Dashboards" del
// panel admin, guardando sin tocar "resumen") los volvia a borrar en
// silencio (Zod descarta cualquier campo no declarado). Se agregaron esos
// 2 campos al schema (arriba) -- eso evita que un PUT futuro los vuelva a
// borrar. Esta migracion repara el estado ACTUAL (necesaria ademas de la
// _v1: un runOnceMigration nunca se repite, asi que _v1 no se autocorrige
// sola). Misma logica exacta que _v1, nombre nuevo porque _v1 ya se
// consumio. Idempotente: si ya esta bien, no hace nada.
runOnceMigration('dashboards_config_orlant_resumen_trafico_opcional_v2', () => {
  const AUTO_TRAFICO_KEYS = ['llamadas_3p', 'wpp_3p', 'llamadas_general', 'wpp_general', 'nivel_atencion_3p', 'nivel_atencion_wpp_3p', 'nivel_atencion_general'];
  const NOTA_EXTRA =
    'Las 7 metricas de trafico (Llamadas 3P/Linea General, WhatsApp 3P/Linea General, ' +
    'Nivel Atencion 3P/WhatsApp 3P/Linea General) NO estan en esta hoja: se calculan solas, ' +
    'todos los meses, desde Trafico de Llamadas y Trafico de WhatsApp -- no hace falta llenarlas ' +
    'a mano (evita el trabajo doble y que los numeros no cuadren entre las dos cargas).';

  const row = db.prepare("SELECT cliente, secciones FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return;
  let secciones;
  try {
    secciones = JSON.parse(row.secciones);
  } catch (e) {
    return;
  }
  const resumen = secciones && secciones.resumen;
  if (!resumen || !Array.isArray(resumen.columnas)) return;

  let tocado = false;
  resumen.columnas.forEach((col) => {
    if (col && AUTO_TRAFICO_KEYS.includes(col.key) && !col.autoTrafico) {
      col.opcional = true;
      col.autoTrafico = true;
      tocado = true;
    }
  });
  if (JSON.stringify(resumen.notasExtra || []) !== JSON.stringify([NOTA_EXTRA])) {
    resumen.notasExtra = [NOTA_EXTRA];
    tocado = true;
  }
  if (!tocado) return;

  db.prepare('UPDATE dashboards_config SET secciones = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(secciones),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_resumen_trafico_opcional_v2 aplicada.');
  }
});

// ORLANT: Fase 77 (Jairo/Edwin) -- reemplaza el panel viejo del tab
// "tipificacion" (pie filtrable sobre la hoja "tipificacion" de
// dashboard_cargas, que nunca llego a tener datos reales de ORLANT) por el
// panel autonomo nuevo (tipificacion_panel, tabla `tipificaciones`). Mismo
// patron exacto que dashboards_config_orlant_tipificacion_unico_v1 (mas
// arriba): detecta la forma VIEJA reconocible, reemplaza `tab.panels` por
// el del seed actual. El tab sigue con `oculta:true` en la config guardada
// (dashboard-generic.js lo destapa en memoria segun si hay tipificaciones
// cargadas, nunca aqui). No tiene `subtabs` (ni antes ni ahora), asi que no
// hay ninguna dependencia de orden con dashboards_config_orlant_subpestanas_v1
// (esa migracion no toca este tab).
runOnceMigration('dashboards_config_orlant_tipificacion_panel_v1', () => {
  const row = db.prepare('SELECT cliente, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).some((p) => p.tipo === 'tipificacion_panel');
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_tipificacion_panel_v1: ya tenia tipificacion_panel, nada que hacer.');
    return;
  }
  const esViejoReconocible = (tab.panels || []).length === 1 && tab.panels[0].tipo === 'pie';
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_tipificacion_panel_v1: el tab "tipificacion" no coincide con la forma esperada (vieja ni nueva) — se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_tipificacion_panel_v1 aplicada.');
  }
});

// ORLANT: Fase 98 (pedido URGENTE de Edwin) -- reemplaza las 4 graficas de
// linea viejas del tab "inasistencia" (inasist_audifonos/audiologia/
// examenes/total, hoja "resumen" generica, que nunca tuvieron datos reales
// de ORLANT) por el panel autonomo nuevo (inasistencia_panel, tabla
// `inasistencias`). Mismo patron exacto que
// dashboards_config_orlant_tipificacion_panel_v1: detecta la forma VIEJA
// reconocible (4 paneles `line`, cada uno con la fuente inasist_* que le
// corresponde, en el mismo orden de siempre), reemplaza tab.panels Y
// tab.subtabs por los del seed actual. El tab sigue con `oculta:true` en la
// config guardada (dashboard-generic.js lo destapa en memoria segun si hay
// inasistencias cargadas, nunca aqui).
runOnceMigration('dashboards_config_orlant_inasistencia_panel_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).some((p) => p.tipo === 'inasistencia_panel');
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v1: ya tenia inasistencia_panel, nada que hacer.');
    return;
  }
  const CAMPOS_VIEJOS = ['inasist_audifonos', 'inasist_audiologia', 'inasist_examenes', 'inasist_total'];
  const esViejoReconocible = (tab.panels || []).length === 4 &&
    (tab.panels || []).every((p, i) => p.tipo === 'line' && p.series && p.series[0] && p.series[0].fuente && p.series[0].fuente.campo === CAMPOS_VIEJOS[i]);
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v1: el tab "inasistencia" no coincide con la forma esperada (vieja ni nueva) — se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  tab.subtabs = JSON.parse(JSON.stringify(targetTab.subtabs));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v1 aplicada.');
  }
});

// ORLANT: Fase 101 (pedido del jefe) -- la vista PRINCIPAL de Inasistencia
// pasa a ser "Por mes" (total de TODAS las especialidades juntas, sin
// filtro, una sola grafica comparando citas vs. inasistencias con el %
// ponderado); "Por especialidad" deja de ser la principal y pasa a incluir
// la linea de tendencia que antes vivia en "Por mes". Mismo patron exacto
// que dashboards_config_orlant_inasistencia_panel_v1: detecta la forma
// VIEJA reconocible (la de la Fase 98 -- 3 paneles `inasistencia_panel` con
// vista especialidad/mes/detalle, en ese orden, y subtabs
// porespecialidad/pormes/detalle), reemplaza tab.panels Y tab.subtabs por
// los del seed actual. El tab sigue con `oculta:true` en la config guardada
// (dashboard-generic.js lo destapa en memoria segun si hay inasistencias
// cargadas, nunca aqui).
runOnceMigration('dashboards_config_orlant_inasistencia_panel_v2', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).some((p) => p.vista === 'pormes' || p.vista === 'porespecialidad');
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v2: ya tenia la forma nueva, nada que hacer.');
    return;
  }
  const VISTAS_VIEJAS = ['especialidad', 'mes', 'detalle'];
  const esViejoReconocible = (tab.panels || []).length === 3 &&
    (tab.panels || []).every((p, i) => p.tipo === 'inasistencia_panel' && p.vista === VISTAS_VIEJAS[i]);
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v2: el tab "inasistencia" no coincide con la forma esperada (Fase 98 ni Fase 101) — se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  tab.subtabs = JSON.parse(JSON.stringify(targetTab.subtabs));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v2 aplicada.');
  }
});

// ORLANT: Fase 106 (pedido de InCo, textual: "que en Inasistencia solo
// quede en porcentaje, por mes") -- se retiran las sub-pestañas "Por
// especialidad" y "Detalle" (y los conteos sueltos de "Por mes": total de
// citas, atendidas, canceladas, inasistencias, pendientes); Inasistencia
// pasa a un SOLO panel `inasistencia_panel` (vista:'pormes'), sin
// `subtabs` (`[]`): una tarjeta y una grafica, las dos solo con el % de
// inasistencia PONDERADO por mes. Mismo patron exacto que
// dashboards_config_orlant_inasistencia_panel_v1/v2: detecta la forma
// VIEJA reconocible (la de la Fase 101, ya aplicada en produccion -- 3
// paneles `inasistencia_panel` con vista pormes/porespecialidad/detalle,
// en ese orden), reemplaza tab.panels Y tab.subtabs por los del seed
// actual. El tab sigue con `oculta:true` en la config guardada
// (dashboard-generic.js lo destapa en memoria segun si hay inasistencias
// cargadas, nunca aqui). El calculo ponderado, la tabla `inasistencias` y
// su carga no cambian -- esto es solo forma de la config de paneles.
runOnceMigration('dashboards_config_orlant_inasistencia_panel_v3', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).length === 1 &&
    (tab.panels || []).every((p) => p.vista === 'pormes') &&
    !((tab.subtabs || []).length);
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v3: ya tenia la forma nueva, nada que hacer.');
    return;
  }
  const VISTAS_VIEJAS = ['pormes', 'porespecialidad', 'detalle'];
  const esViejoReconocible = (tab.panels || []).length === 3 &&
    (tab.panels || []).every((p, i) => p.tipo === 'inasistencia_panel' && p.vista === VISTAS_VIEJAS[i]);
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v3: el tab "inasistencia" no coincide con la forma esperada (Fase 101 ni Fase 106) — se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  tab.subtabs = JSON.parse(JSON.stringify(targetTab.subtabs || []));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v3 aplicada.');
  }
});

// Columna SERVICE_LEVEL_5MIN opcional en trafico_whatsapp (Fase 87, tema B,
// nota del jefe: "En WhatsApp el nivel de servicio es de 5 minutos") --
// mismo patron que trafico_whatsapp_aht_v1 (no se agrega directo al CREATE
// TABLE de arriba para que esta migracion funcione igual en una base nueva
// o en una que ya tenia filas, evita "duplicate column name").
runOnceMigration('trafico_whatsapp_service_level_5min_v1', () => {
  db.exec('ALTER TABLE trafico_whatsapp ADD COLUMN serviceLevel5minPct REAL');
  if (!config.isTest) {
    console.log('[db] Migracion trafico_whatsapp_service_level_5min_v1 aplicada.');
  }
});

// Fase 87 (tema C, nota del jefe: "unificar tipo de letra / letra capital"):
// corrige tildes/capitalizacion en los textos de layout.tabs de ORLANT ya
// sembrado en produccion -- dashboards_config solo se siembra la primera
// vez que un cliente no existe (mismo motivo que las migraciones de texto
// anteriores, ej. dashboards_config_orlant_kpis_vacios_v1), asi que un
// cambio nuevo en dashboard-config-seed.js nunca le llega solo a una fila
// ya sembrada. Recorre TODO el arbol de layout.tabs (label/titulo/
// plantilla/notas, a cualquier profundidad) y reemplaza SOLO coincidencias
// EXACTAS del texto completo de cada campo (nunca un reemplazo de
// substring, que podria corromper un campo que solo contenga la palabra
// vieja como parte de un texto mas largo no listado aqui) -- si el texto ya
// fue editado a mano o no calza exacto, se deja intacto. SOLO ORLANT (otros
// clientes conservan su texto, ver PROGRESS.md de esta fase para la lista
// de los que quedarian distintos).
runOnceMigration('dashboards_config_orlant_texto_tildes_v1', () => {
  const row = db.prepare('SELECT cliente, titulo, layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return; // no existe todavia -> el seed ya la crea con el texto nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  // `titulo` es una columna aparte de `layout` (el titulo grande del modal
  // del dashboard, dashboard-generic.js: _gd.config.titulo) -- mismo mapa,
  // coincidencia EXACTA.
  const tituloNuevo = row.titulo === 'Dashboard Clinica Orlant' ? 'Dashboard Clínica Orlant' : row.titulo;

  const MAPA_TEXTO = {
    'Llamadas Linea General por mes': 'Llamadas Línea General por mes',
    'WhatsApp Linea General por mes': 'WhatsApp Línea General por mes',
    'Llamadas Linea General': 'Llamadas Línea General',
    'WhatsApp Linea General': 'WhatsApp Línea General',
    'Linea General': 'Línea General',
    'Linea 3P': 'Línea 3P',
    'Tipificacion': 'Tipificación',
    'Ordenamiento medico': 'Ordenamiento médico',
    'Ordenamiento Medico': 'Ordenamiento Médico',
    'Efectividad del año — Ordenamiento medico 3P': 'Efectividad del año — Ordenamiento médico 3P',
    'De la estrategia de agendamiento por ordenamiento medico en consulta medica, se han gestionado un total de {gestionados} pacientes, de los cuales se han logrado agendar {agendados} — efectividad del año: {efectividad}%.':
      'De la estrategia de agendamiento por ordenamiento médico en consulta médica, se han gestionado un total de {gestionados} pacientes, de los cuales se han logrado agendar {agendados} — efectividad del año: {efectividad}%.',
    'Recuperacion de cancelados': 'Recuperación de cancelados',
    'Recuperacion de Cancelados': 'Recuperación de Cancelados',
    'Agendas por linea': 'Agendas por línea',
    'Agendas por Linea': 'Agendas por Línea',
    'Total agendas — variacion % mes a mes': 'Total agendas — variación % mes a mes',
    '% Variacion': '% Variación',
    'Variacion % Agendas': 'Variación % Agendas',
    'Audifonos': 'Audífonos',
    'Audiologia': 'Audiología',
    'Examenes': 'Exámenes',
    'Gestion STA': 'Gestión STA',
    'Ordenes por servicio (año)': 'Órdenes por servicio (año)',
    'Ordenes por Servicio (año)': 'Órdenes por Servicio (Año)',
    'Estado de ordenes cargadas al STA (año)': 'Estado de órdenes cargadas al STA (año)',
    'Estado de Ordenes (año)': 'Estado de Órdenes (Año)',
    'Ordenes Cargadas': 'Órdenes Cargadas',
    'Ordenes': 'Órdenes',
    'No incluye Cirugia, Pre-revisado de cirugia, Procedimiento menor ni Otros servicios — esos se gestionan aparte.':
      'No incluye Cirugía, Pre-revisado de cirugía, Procedimiento menor ni Otros servicios — esos se gestionan aparte.',
    'Citas para el mes': 'Citas para el Mes',
    'Distribucion de clasificacion': 'Distribución de clasificación',
    'Trafico de Llamadas': 'Tráfico de Llamadas',
    'Trafico de WhatsApp': 'Tráfico de WhatsApp',
  };

  function migrarValor(v) {
    return typeof v === 'string' && Object.prototype.hasOwnProperty.call(MAPA_TEXTO, v) ? MAPA_TEXTO[v] : v;
  }
  function migrarRecursivo(node) {
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (typeof node[i] === 'string') node[i] = migrarValor(node[i]);
        else migrarRecursivo(node[i]);
      }
    } else if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) {
        if (typeof node[k] === 'string') node[k] = migrarValor(node[k]);
        else migrarRecursivo(node[k]);
      }
    }
  }
  migrarRecursivo(layout.tabs || []);

  db.prepare('UPDATE dashboards_config SET titulo = ?, layout = ?, updatedAt = ? WHERE cliente = ?').run(
    tituloNuevo,
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_texto_tildes_v1 aplicada.');
  }
});

// Fase 94 (tema A, pedido de Edwin): orden de las pestañas de ORLANT --
// Trafico de Llamadas -> Trafico de WhatsApp -> Agendamiento -> Tipificacion
// -> Calidad (hoy Calidad va primero). Solo reordena, nunca toca panels/
// subtabs/oculta de ninguna pestaña -- puramente un reacomodo del array
// `tabs` (el orden del array decide el orden del menu Y cual pestaña queda
// activa por defecto: `_gdTabsVisibles()[0]`, dashboard-generic.js). Mismo
// motivo de siempre: dashboards_config ya existe en produccion, asi que el
// orden nuevo del seed nunca le habria llegado solo.
runOnceMigration('dashboards_config_orlant_orden_pestanas_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el orden nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const ORDEN = ['trafico', 'trafico_whatsapp', 'agendamiento', 'tipificacion', 'calidad'];
  const tabs = layout.tabs || [];
  const porClave = {};
  tabs.forEach((t) => {
    if (t && t.key) porClave[t.key] = t;
  });
  // Si falta alguna de las 5 claves esperadas (config editada a mano a algo
  // distinto), se deja intacta y se loguea -- mismo criterio de las
  // migraciones anteriores de ORLANT.
  if (!ORDEN.every((k) => porClave[k])) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_orden_pestanas_v1: faltan pestañas esperadas, se deja intacta.');
    }
    return;
  }
  const yaEnOrden = ORDEN.every((k, i) => tabs[i] && tabs[i].key === k);
  if (yaEnOrden) return; // ya tiene el orden nuevo, nada que hacer (dos corridas seguidas = mismo resultado)

  const resto = tabs.filter((t) => ORDEN.indexOf(t && t.key) === -1);
  layout.tabs = ORDEN.map((k) => porClave[k]).concat(resto);

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_orden_pestanas_v1 aplicada.');
  }
});

// Fase 98 (ORLANT, pedido URGENTE de Edwin): Inasistencia se para justo
// despues de Agendamiento (orden completo: Trafico de Llamadas -> Trafico
// de WhatsApp -> Agendamiento -> Inasistencia -> Tipificacion -> Calidad).
// dashboards_config_orlant_orden_pestanas_v1 (arriba) ya puso las primeras
// 5 pestañas en orden, pero corrio ANTES de que existiera este tab con la
// forma nueva -- produccion ya tiene ese layout aplicado, asi que el orden
// nuevo del seed no le llega solo. Esta migracion SOLO reubica
// 'inasistencia' (la saca de donde este y la inserta justo despues de
// 'agendamiento'), nunca toca panels/subtabs/oculta de ningun tab.
runOnceMigration('dashboards_config_orlant_orden_pestanas_v2', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el orden nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tabs = layout.tabs || [];
  const idxAgendamiento = tabs.findIndex((t) => t && t.key === 'agendamiento');
  const idxInasistencia = tabs.findIndex((t) => t && t.key === 'inasistencia');
  if (idxAgendamiento === -1 || idxInasistencia === -1) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_orden_pestanas_v2: faltan pestañas esperadas, se deja intacta.');
    }
    return;
  }
  if (idxInasistencia === idxAgendamiento + 1) return; // ya esta en la posicion correcta (dos corridas seguidas = mismo resultado)

  const tabInasistencia = tabs.splice(idxInasistencia, 1)[0];
  const nuevoIdxAgendamiento = tabs.findIndex((t) => t && t.key === 'agendamiento');
  tabs.splice(nuevoIdxAgendamiento + 1, 0, tabInasistencia);
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_orden_pestanas_v2 aplicada.');
  }
});

// Fase 94 (tema B, pedido de Edwin): Agendamiento de ORLANT queda SOLO con
// datos reales de la tabla `agendas` -- 4 sub-pestañas que comparten los
// mismos filtros (Por especialidad / Total agendas / Agendas por línea /
// Agendas por agente, ver public/js/agendas.js). "Ordenamiento Médico" y
// "Recuperación de Cancelados" (hoja "resumen", vacía) salen a sus propias
// pestañas ocultas -- MISMA config exacta, nada se borra ni se recalcula,
// solo cambia de donde cuelgan. "Variación % Agendas" se quita del todo
// (pedido explicito). dashboards_config ya existia en produccion (con la
// forma de la Fase 78: "Citas por Especialidad" + 6 paneles de "resumen"),
// asi que la forma nueva del seed nunca le habria llegado sola.
runOnceMigration('dashboards_config_orlant_agendamiento_edwin_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTabs = {};
  (target.layout.tabs || []).forEach((t) => { targetTabs[t.key] = t; });
  if (!targetTabs.agendamiento) return;

  const tabs = layout.tabs || [];
  const agenda = tabs.find((t) => t.key === 'agendamiento');
  if (!agenda) return;

  const yaEsNuevo = (agenda.panels || []).length > 0 && (agenda.panels || []).every((p) => p.tipo === 'agendas_panel');
  if (yaEsNuevo) return; // ya tiene la forma nueva, nada que hacer (dos corridas seguidas = mismo resultado)

  // Forma "vieja" reconocible (Fase 78 -> antes de esta fase): 7 paneles,
  // el primero "Citas por Especialidad" (agendas_panel). Si no coincide
  // (config editada a mano a algo distinto), se deja intacta y se loguea,
  // igual que las demas migraciones de ORLANT.
  const esViejoReconocible = (agenda.panels || []).length === 7 && agenda.panels[0] && agenda.panels[0].tipo === 'agendas_panel';
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log(`[db] Migracion dashboards_config_orlant_agendamiento_edwin_v1: tab "agendamiento" tiene ${(agenda.panels || []).length} panel(es) en una forma no reconocida -- se deja intacta, revisar a mano.`);
    }
    return;
  }

  agenda.panels = JSON.parse(JSON.stringify(targetTabs.agendamiento.panels));
  agenda.subtabs = JSON.parse(JSON.stringify(targetTabs.agendamiento.subtabs));

  // Las 2 pestañas nuevas (ocultas) con la config EXACTA que tenian adentro
  // de Agendamiento -- solo si no existen ya (idempotente / no pisa una
  // personalizacion posterior si alguien ya las agrego a mano).
  if (!tabs.some((t) => t.key === 'ordenamiento_medico') && targetTabs.ordenamiento_medico) {
    tabs.push(JSON.parse(JSON.stringify(targetTabs.ordenamiento_medico)));
  }
  if (!tabs.some((t) => t.key === 'recuperacion_cancelados') && targetTabs.recuperacion_cancelados) {
    tabs.push(JSON.parse(JSON.stringify(targetTabs.recuperacion_cancelados)));
  }
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_agendamiento_edwin_v1 aplicada.');
  }
});

// Fase 95 (tema A): agrega asesorUserId a monitoreos para que "Mis
// Resultados" (GET /monitoreos/mios) pueda identificar al asesor por id en
// vez de solo por nombre -- dos usuarios ASESOR con el mismo nombre hacian
// que uno viera (o no viera) los monitoreos del otro. No se agrega directo
// al CREATE TABLE de arriba para que esta migracion funcione igual en una
// base nueva o en una que ya tenia filas (evita "duplicate column name").
// Las filas existentes NO se tocan: quedan con asesorUserId NULL y la
// consulta de /monitoreos/mios sigue resolviendolas por nombre (fallback).
runOnceMigration('monitoreos_asesor_user_id_v1', () => {
  db.exec(`
    ALTER TABLE monitoreos ADD COLUMN asesorUserId INTEGER;
    CREATE INDEX IF NOT EXISTS idx_monitoreos_asesor_user_id ON monitoreos(asesorUserId);
  `);
  if (!config.isTest) {
    console.log('[db] Migracion monitoreos_asesor_user_id_v1 aplicada.');
  }
});

// Fase 95 (tema C): agrega vistoPorAsesorAt a monitoreos (se marca cuando
// el asesor dueño abre el detalle en "Mis Resultados") y guarda en
// app_config el id de monitoreo desde el que cuenta la alerta de
// "monitoreo nuevo" -- el maximo id que existia justo antes de que esta
// migracion corriera. Asi los monitoreos viejos (incluidos los datos de
// prueba de Calidad, Asesor 01-05) NUNCA disparan la alerta, sin tocar
// ninguna de sus filas: solo cuentan los que se crean despues del deploy
// de esta fase. No se agrega la columna directo al CREATE TABLE de arriba
// para que esta migracion funcione igual en una base nueva o en una que
// ya tenia filas (evita "duplicate column name").
runOnceMigration('monitoreos_visto_por_asesor_v1', () => {
  db.exec('ALTER TABLE monitoreos ADD COLUMN vistoPorAsesorAt TEXT;');
  const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM monitoreos').get();
  db.prepare('INSERT OR IGNORE INTO app_config (clave, valor) VALUES (?, ?)').run(
    'alertaAsesorDesdeMonitoreoId',
    String(maxRow.maxId)
  );
  if (!config.isTest) {
    console.log(`[db] Migracion monitoreos_visto_por_asesor_v1 aplicada (cuenta desde id > ${maxRow.maxId}).`);
  }
});

// Fase 100 (hallazgo real en produccion, revision final antes de entregar
// ORLANT): la Fase 98 (adenda, PR #212) marco los 4 campos viejos de
// inasistencia de la hoja "resumen" (inasist_audifonos/audiologia/
// examenes/total) como opcional+ocultaEnPlantilla en
// server/dashboard-secciones.js (SECCIONES.ORLANT.resumen.columnas) para
// que la plantilla descargable dejara de pedirlos -- pero, mismo patron
// exacto que dashboards_config_orlant_resumen_trafico_opcional_v1/v2 de
// arriba, ese cambio de codigo nunca le llega solo a la fila YA sembrada
// de dashboards_config (GET /dashboard/secciones/ORLANT lee
// dashboards_config.secciones, nunca el archivo en vivo). Sin esta
// migracion, la plantilla descargable de produccion seguia listando esos
// 4 campos viejos (confirmado bajando la plantilla real en produccion,
// Fase 100) aunque el codigo ya los marcara ocultos. Idempotente: si ya
// estan marcados, no hace nada. No borra ningun dato cargado.
runOnceMigration('dashboards_config_orlant_resumen_inasist_opcional_v1', () => {
  const INASIST_KEYS = ['inasist_audifonos', 'inasist_audiologia', 'inasist_examenes', 'inasist_total'];

  const row = db.prepare("SELECT cliente, secciones FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con el esquema nuevo
  let secciones;
  try {
    secciones = JSON.parse(row.secciones);
  } catch (e) {
    return;
  }
  const resumen = secciones && secciones.resumen;
  if (!resumen || !Array.isArray(resumen.columnas)) return;

  let tocado = false;
  resumen.columnas.forEach((col) => {
    if (col && INASIST_KEYS.includes(col.key) && !col.ocultaEnPlantilla) {
      col.opcional = true;
      col.ocultaEnPlantilla = true;
      tocado = true;
    }
  });
  if (!tocado) return; // ya tiene la forma nueva -- nada que hacer

  db.prepare('UPDATE dashboards_config SET secciones = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(secciones),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_resumen_inasist_opcional_v1 aplicada.');
  }
});

// Fase 104 (pedido de InCo): "Agendas por agente" (panel index 3 de la
// pestaña Agendamiento, vista:'agente', top 12 + "Otros") se reemplaza por
// "Ranking de Asesores" (vista:'ranking', ranking completo). dashboards_config
// de ORLANT ya existia en produccion con la forma vieja (vista:'agente'),
// asi que la forma nueva del seed nunca le habria llegado sola.
//
// El panel y la sub-pestaña se verifican y corrigen POR SEPARADO (nunca uno
// gateado por el estado del otro): la migracion vieja
// dashboards_config_orlant_pdf_graficas_v1 (de antes de esta fase, ya
// aplicada en produccion) reconoce "forma vieja" de "agendamiento" solo por
// CANTIDAD de paneles (4) -- una condicion que, en una base que corre TODAS
// las migraciones desde cero (instancia nueva, `seed:demo`, los tests de
// este archivo), calza con la forma de ESTA fase tambien y alcanza a
// reemplazar `panels` usando el CONFIGS actual (ya con vista:'ranking')
// antes de que esta migracion corra -- pero esa migracion vieja nunca toca
// `subtabs`. Si el fix de abajo dependiera de `panelAgente.vista==='agente'`
// para tambien arreglar la sub-pestaña, ese escenario (panel ya nuevo,
// sub-pestaña todavia vieja) quedaria con "Agendas por agente" colgando de
// un panel vista:'ranking' -- sin romper nada visualmente raro, pero sin
// converger a la forma real de CONFIGS. En produccion esa migracion vieja
// YA corrio hace meses (no se repite), asi que alli el panel SI llega como
// 'agente' y ambos fixes corren juntos -- pero esta migracion debe converger
// igual sin depender de ese orden.
runOnceMigration('dashboards_config_orlant_ranking_asesores_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetAgenda = (target.layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!targetAgenda) return;

  const agenda = (layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!agenda || !Array.isArray(agenda.panels)) return;

  let tocado = false;

  const panelAgente = agenda.panels[3];
  if (panelAgente && panelAgente.tipo === 'agendas_panel' && panelAgente.vista === 'agente') {
    agenda.panels[3] = JSON.parse(JSON.stringify(targetAgenda.panels[3]));
    tocado = true;
  } else if (panelAgente && panelAgente.tipo === 'agendas_panel' && panelAgente.vista !== 'ranking') {
    if (!config.isTest) {
      console.log(`[db] Migracion dashboards_config_orlant_ranking_asesores_v1: panel 3 de "agendamiento" tiene vista "${panelAgente.vista}" (no "agente" ni "ranking") -- se deja intacto, revisar a mano.`);
    }
  } else if (!panelAgente || panelAgente.tipo !== 'agendas_panel') {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_ranking_asesores_v1: panel 3 de "agendamiento" no es un agendas_panel reconocible -- se deja intacto, revisar a mano.');
    }
  }

  // Igual que el resto de las migraciones de este archivo: solo se
  // reemplaza la forma VIEJA reconocible exacta ('agendasporagente',
  // Fase 94) -- cualquier otra cosa (una personalizacion, o un fixture de
  // otra migracion/prueba que no tiene nada que ver con esta) se deja
  // intacta, nunca se fuerza a la forma nueva solo porque no coincide.
  const subtabAgente = (agenda.subtabs || []).find((s) => (s.indices || []).includes(3));
  const targetSubtab = (targetAgenda.subtabs || []).find((s) => (s.indices || []).includes(3));
  if (subtabAgente && targetSubtab && subtabAgente.key === 'agendasporagente') {
    subtabAgente.key = targetSubtab.key;
    subtabAgente.label = targetSubtab.label;
    tocado = true;
  }

  if (!tocado) return; // ya tiene la forma nueva en ambos lados (dos corridas seguidas = mismo resultado)

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_ranking_asesores_v1 aplicada.');
  }
});

// Inasistencia (Fase 108, pedido textual de InCo: "que se pueda filtrar
// por sede, especialidad, nombre entidad"): la tabla pasa de un agregado
// por (campana,mes,especialidad) a (campana,mes,sede,especialidad,entidad)
// -- mismo patron de recrear tabla que hlm_sede_consolidacion_v1 (CREATE
// TABLE nueva + INSERT + DROP + RENAME, todo en una transaccion), guardado
// con PRAGMA table_info para no reventar "duplicate column" en una base
// que corre esta migracion 2 veces o que ya nace con la forma nueva (el
// CREATE TABLE de arriba ya declara sede/entidad). Las filas YA CARGADAS
// con el formato viejo (Ago-26 de 3 especialidades, Sep-26 de 1 -- Fase
// 98-106, sin sede/entidad real) quedan con sede='SIN DATO',
// entidad='SIN DATO' -- no se pierde nada, solo que esas filas no
// participan de los filtros nuevos de sede/entidad (inasistenciaOpciones
// las excluye de las listas de valores, ver server/inasistencia.js).
runOnceMigration('inasistencias_sede_entidad_v1', () => {
  const cols = db.prepare('PRAGMA table_info(inasistencias)').all().map((c) => c.name);
  if (cols.includes('sede')) return; // base nueva (ya nace con la forma de arriba) o ya migrada

  const tx = db.transaction(() => {
    db.exec(`
      CREATE TABLE inasistencias_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campana TEXT NOT NULL,
        mes TEXT NOT NULL,
        sede TEXT NOT NULL,
        especialidad TEXT NOT NULL,
        entidad TEXT NOT NULL,
        cancelada INTEGER NOT NULL,
        inasistencia INTEGER NOT NULL,
        pendiente INTEGER NOT NULL,
        atendidas INTEGER NOT NULL,
        total INTEGER NOT NULL,
        archivoNombre TEXT NOT NULL DEFAULT '',
        cargadoPorNombre TEXT NOT NULL DEFAULT '',
        createdAt TEXT NOT NULL,
        UNIQUE(campana, mes, sede, especialidad, entidad)
      );
      INSERT INTO inasistencias_new
        (id, campana, mes, sede, especialidad, entidad, cancelada, inasistencia, pendiente, atendidas, total, archivoNombre, cargadoPorNombre, createdAt)
      SELECT id, campana, mes, 'SIN DATO', especialidad, 'SIN DATO', cancelada, inasistencia, pendiente, atendidas, total, archivoNombre, cargadoPorNombre, createdAt
      FROM inasistencias;
      DROP TABLE inasistencias;
      ALTER TABLE inasistencias_new RENAME TO inasistencias;
      CREATE INDEX IF NOT EXISTS idx_inasistencias_campana_mes ON inasistencias(campana, mes);
    `);
  });
  tx();
  if (!config.isTest) {
    console.log('[db] Migracion inasistencias_sede_entidad_v1 aplicada.');
  }
});

// Fase 108 (pedido textual de InCo: filtros de sede/especialidad/entidad +
// sub-pestaña "Por especialidad" por mes elegido): el tab "inasistencia" de
// ORLANT pasa de 1 panel sin subtabs (Fase 106) a 2 paneles
// (vista:'pormes'/'porespecialidad') con subtabs -- dashboards_config ya
// existia en produccion con la forma de la Fase 106, asi que esta forma
// nueva del seed nunca le habria llegado sola. Mismo patron de deteccion
// de "forma vieja reconocible" que v1/v2/v3: si no calza EXACTO, se deja
// intacta y solo se loguea (podria ser una personalizacion).
runOnceMigration('dashboards_config_orlant_inasistencia_panel_v4', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetTab = (target.layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!targetTab) return;

  const tab = (layout.tabs || []).find((t) => t.key === 'inasistencia');
  if (!tab) return;
  const yaEsNuevo = (tab.panels || []).length === 2 &&
    (tab.panels || []).some((p) => p.vista === 'porespecialidad') &&
    (tab.subtabs || []).length === 2;
  if (yaEsNuevo) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v4: ya tenia la forma nueva, nada que hacer.');
    return;
  }
  const esViejoReconocible = (tab.panels || []).length === 1 &&
    tab.panels[0].tipo === 'inasistencia_panel' && tab.panels[0].vista === 'pormes' &&
    !((tab.subtabs || []).length);
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v4: el tab "inasistencia" no coincide con la forma esperada (Fase 106) -- se deja intacta, revisar a mano.');
    }
    return;
  }

  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  tab.subtabs = JSON.parse(JSON.stringify(targetTab.subtabs || []));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_inasistencia_panel_v4 aplicada.');
  }
});

// "Ranking de asesores" de ORLANT (Fase 111, pedido textual de Edwin: "el
// ranking va a ser efectividad por agendamiento"): el panel[3] del tab
// "agendamiento" pasa de `agendas_panel`/vista:'ranking' (Fase 104,
// calculado por CANTIDAD de agendas) a `efectividad_agendamiento_panel`
// (calculado por EFECTIVIDAD = agendas/gestiones, tabla nueva
// `efectividad_agendamiento`) -- produccion ya tenia este panel sembrado
// con la forma vieja (Fase 104), asi que la forma nueva del seed nunca le
// habria llegado sola. Mismo patron de deteccion de "forma vieja
// reconocible" que el resto de migraciones de dashboards_config: si no
// calza EXACTO, se deja intacta y solo se loguea (podria ser una
// personalizacion). El subtab ('rankingasesores', indices:[3]) no cambia
// de key/label/indice -- solo el panel que apunta.
runOnceMigration('dashboards_config_orlant_efectividad_agendamiento_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetAgenda = (target.layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!targetAgenda) return;

  const agenda = (layout.tabs || []).find((t) => t.key === 'agendamiento');
  if (!agenda || !Array.isArray(agenda.panels)) return;

  const panelRanking = agenda.panels[3];
  if (panelRanking && panelRanking.tipo === 'efectividad_agendamiento_panel') {
    return; // ya tiene la forma nueva -- nada que hacer (corrida 2 veces seguidas = mismo resultado)
  }
  if (!panelRanking || panelRanking.tipo !== 'agendas_panel' || panelRanking.vista !== 'ranking') {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_efectividad_agendamiento_v1: panel 3 de "agendamiento" no coincide con la forma esperada (Fase 104) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  agenda.panels[3] = JSON.parse(JSON.stringify(targetAgenda.panels[3]));

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_efectividad_agendamiento_v1 aplicada.');
  }
});

// "Efectividad de Citas" de ORLANT (Fase 111, pedido textual de InCo):
// hoy leia citas_para_mes/citas_atendidas de la hoja "resumen" (filaUnica,
// que nunca tuvo datos reales) con un panel `combo` generico -- pasa a su
// propio panel (`efectividad_citas_panel`, tabla nueva `efectividad_citas`)
// Y se mueve de "al final, despues de Gestión STA" a "justo despues de
// Inasistencia" (pedido explicito). Produccion ya tenia el tab "efectividad"
// sembrado con la forma vieja en la posicion vieja, asi que la forma/orden
// nuevos del seed nunca le habrian llegado solos. Mismo patron de
// deteccion de "forma vieja reconocible" que el resto de migraciones de
// dashboards_config: si no calza EXACTO, se deja intacta y solo se loguea
// (podria ser una personalizacion).
runOnceMigration('dashboards_config_orlant_efectividad_citas_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma/orden nuevos
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetEfectividad = (target.layout.tabs || []).find((t) => t.key === 'efectividad');
  if (!targetEfectividad) return;

  const tabs = layout.tabs || [];
  const idxEfectividad = tabs.findIndex((t) => t && t.key === 'efectividad');
  if (idxEfectividad === -1) return; // no deberia pasar (el seed siempre lo trae oculto) -- nada que migrar

  let tocado = false;
  const tabEfectividad = tabs[idxEfectividad];
  const panelViejo = (tabEfectividad.panels || [])[0];
  const yaEsNuevo = panelViejo && panelViejo.tipo === 'efectividad_citas_panel';
  const esViejoReconocible = (tabEfectividad.panels || []).length === 1 &&
    panelViejo && panelViejo.tipo === 'combo' && panelViejo.titulo === 'Efectividad de citas';

  if (yaEsNuevo) {
    // ya tiene la forma nueva -- solo falta confirmar la posicion (abajo).
  } else if (esViejoReconocible) {
    tabEfectividad.label = targetEfectividad.label;
    tabEfectividad.panels = JSON.parse(JSON.stringify(targetEfectividad.panels));
    tocado = true;
  } else {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_efectividad_citas_v1: el tab "efectividad" no coincide con la forma esperada (vieja ni nueva) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  const idxInasistencia = tabs.findIndex((t) => t && t.key === 'inasistencia');
  if (idxInasistencia !== -1 && tabs[idxInasistencia + 1] !== tabEfectividad) {
    tabs.splice(tabs.indexOf(tabEfectividad), 1);
    const nuevoIdxInasistencia = tabs.findIndex((t) => t && t.key === 'inasistencia');
    tabs.splice(nuevoIdxInasistencia + 1, 0, tabEfectividad);
    layout.tabs = tabs;
    tocado = true;
  }

  if (!tocado) return; // ya tenia la forma Y la posicion nuevas (dos corridas seguidas = mismo resultado)

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_efectividad_citas_v1 aplicada.');
  }
});

// "resumen" de ORLANT (Fase 111, pedido textual de InCo): citas_para_mes/
// citas_atendidas quedan ocultaEnPlantilla (ver dashboard-secciones.js) --
// mismo patron EXACTO que dashboards_config_orlant_resumen_inasist_opcional_v1
// (Fase 100), solo que sobre otros 2 campos.
runOnceMigration('dashboards_config_orlant_resumen_citas_opcional_v1', () => {
  const CITAS_KEYS = ['citas_para_mes', 'citas_atendidas'];

  const row = db.prepare("SELECT cliente, secciones FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con el esquema nuevo
  let secciones;
  try {
    secciones = JSON.parse(row.secciones);
  } catch (e) {
    return;
  }
  const resumen = secciones && secciones.resumen;
  if (!resumen || !Array.isArray(resumen.columnas)) return;

  let tocado = false;
  resumen.columnas.forEach((col) => {
    if (col && CITAS_KEYS.includes(col.key) && !col.ocultaEnPlantilla) {
      col.opcional = true;
      col.ocultaEnPlantilla = true;
      tocado = true;
    }
  });
  if (!tocado) return; // ya tiene la forma nueva -- nada que hacer

  db.prepare('UPDATE dashboards_config SET secciones = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(secciones),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_resumen_citas_opcional_v1 aplicada.');
  }
});

// Fase 113 (tema A): last_login_at alimenta la columna "Ultimo ingreso" de
// Usuarios (NULL para toda cuenta que no haya iniciado sesion desde este
// deploy -- el frontend muestra "Sin registro" para ese caso).
runOnceMigration('users_last_login_v1', () => {
  db.exec(`ALTER TABLE users ADD COLUMN last_login_at TEXT`);
  if (!config.isTest) {
    console.log('[db] Migracion users_last_login_v1 aplicada.');
  }
});

// Fase 357 (C, pedido de Edwin 17/11): última vez que la asesora abrió su Calidad en el Portal
// Asesor (ISO). Solo agrega la columna (NULL = nunca, o antes de esta fase); no toca datos.
runOnceMigration('users_calidad_abierta_v1', () => {
  db.exec(`ALTER TABLE users ADD COLUMN calidad_abierta_at TEXT`);
  if (!config.isTest) {
    console.log('[db] Migracion users_calidad_abierta_v1 aplicada.');
  }
});

// Fase 113 (tema B): token_version se mete en el JWT al firmar (signToken,
// server/auth.js) y se compara en cada peticion contra el valor real en BD
// (getActor) -- al cambiar una contrasena (propia o por reseteo de admin)
// se incrementa, y cualquier token firmado antes deja de servir en la
// SIGUIENTE peticion, sin guardar una lista de tokens revocados.
runOnceMigration('users_token_version_v1', () => {
  db.exec(`ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1`);
  if (!config.isTest) {
    console.log('[db] Migracion users_token_version_v1 aplicada.');
  }
});

// Historial: columnas ip/userAgent, usadas SOLO por los eventos de inicio/
// cierre de sesion (LOGIN_OK/LOGIN_FALLIDO/LOGOUT) -- el resto de acciones
// (ya existentes) las deja NULL. El navegador se guarda ya RESUMIDO (ej.
// "Chrome / Windows"), nunca el user-agent crudo completo.
// Fase 151: cierre de sesion que SI corta el token usado (por su `jti`),
// sin cerrar las sesiones del mismo usuario en otros equipos. Se guarda
// solo hasta que el token venceria de todas formas (`exp`, segundos).
runOnceMigration('tokens_revocados_v1', () => {
  db.exec(`CREATE TABLE IF NOT EXISTS tokens_revocados (jti TEXT PRIMARY KEY, exp INTEGER NOT NULL)`);
});

// Fase 151: contrasena asignada por un administrador (cuenta nueva o
// reseteo) -> la persona debe cambiarla al entrar. Las cuentas existentes
// quedan en 0 (nadie queda bloqueado por este deploy).
runOnceMigration('users_debe_cambiar_password_v1', () => {
  db.exec(`ALTER TABLE users ADD COLUMN debe_cambiar_password INTEGER NOT NULL DEFAULT 0`);
});

// 2/1/2027 (punto 55): quién cambió cada cuenta por última vez y cuándo (ISO), para avisarle a otro administrador que la tenga abierta
// (cuentas-version.js). Solo agrega las dos columnas, vacías hasta el primer cambio; no toca ninguna cuenta.
runOnceMigration('users_cambiada_v1', () => {
  db.exec(`ALTER TABLE users ADD COLUMN cambiada_at TEXT`);
  db.exec(`ALTER TABLE users ADD COLUMN cambiada_por TEXT`);
});

runOnceMigration('historial_login_ip_ua_v1', () => {
  db.exec(`ALTER TABLE historial ADD COLUMN ip TEXT`);
  db.exec(`ALTER TABLE historial ADD COLUMN userAgent TEXT`);
  if (!config.isTest) {
    console.log('[db] Migracion historial_login_ip_ua_v1 aplicada.');
  }
});

// Fase 120: quita el AHT de Trafico de WhatsApp en ORLANT (Wolkvox nunca
// lo entrega -- confirmado contra los 2 archivos reales de ago-sep/2026,
// 258 filas, AHT siempre "----", 0 numericas). Marca el panel
// trafico_whatsapp_combo con mostrarAht:false para que el frontend quite
// la sub-pestana "AHT", la tarjeta "AHT Promedio" y la columna "AHT (seg)"
// del export -- SOLO en WhatsApp, Trafico de Llamadas (voz, que SI tiene
// AHT real) no se toca porque su panel es trafico_combo, no
// trafico_whatsapp_combo. Reactivar despues de que Wolkvox lo entregue es
// solo volver a poner mostrarAht:true via PUT /dashboards/config/ORLANT,
// sin tocar codigo (el lector de WhatsApp sigue leyendo la columna AHT
// numerica por si llega).
// Igual que dashboards_config_orlant_trafico_whatsapp_tab_v1 (arriba): si
// ORLANT ya tiene mostrarAht seteado a lo que sea (false o true) se deja
// intacto -- evita pisar un ajuste manual hecho despues del deploy. Revisa
// el campo PANEL y la pestana (tab.key) por separado, nunca solo el tipo
// de panel, porque la Fase 104 mostro que mezclar ambos niveles en una
// sola migracion puede dejar pestanas o paneles en un estado intermedio.
runOnceMigration('dashboards_config_orlant_whatsapp_sin_aht_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con mostrarAht:false
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tabs = layout.tabs || [];
  const tabWpp = tabs.find((t) => t && t.key === 'trafico_whatsapp');
  if (!tabWpp) return; // esta instalacion no tiene la pestana de WhatsApp -- nada que hacer
  let cambio = false;
  (tabWpp.panels || []).forEach((p) => {
    if (p && p.tipo === 'trafico_whatsapp_combo' && !Object.prototype.hasOwnProperty.call(p, 'mostrarAht')) {
      p.mostrarAht = false;
      cambio = true;
    }
  });
  if (!cambio) return; // ya tenia el campo (por defecto o personalizado) -- nada que hacer
  layout.tabs = tabs;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_whatsapp_sin_aht_v1 aplicada.');
  }
});

// Fase 126 (pedido de Edwin): quita el Nivel de Servicio a 5 minutos de
// Trafico de WhatsApp en ORLANT -- Wolkvox sigue sin mandar
// SERVICE_LEVEL_5MIN. Mismo patron EXACTO que
// dashboards_config_orlant_whatsapp_sin_aht_v1 (arriba): marca el panel
// trafico_whatsapp_combo con mostrarSL5min:false (si no tiene ya el campo
// seteado a lo que sea -- nunca pisa un ajuste manual) para que el
// frontend deje de mostrar la tarjeta/serie/aviso de 5 min y pase el SL a
// 20s al lugar principal, igual que Trafico de Llamadas. Reactivarlo
// despues de que Wolkvox lo entregue es solo volver a poner
// mostrarSL5min:true via PUT /dashboards/config/ORLANT, sin tocar codigo.
runOnceMigration('dashboards_config_orlant_whatsapp_sin_sl5min_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // ORLANT no existe todavia -> el seed ya la crea con mostrarSL5min:false
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tabs = layout.tabs || [];
  const tabWpp = tabs.find((t) => t && t.key === 'trafico_whatsapp');
  if (!tabWpp) return; // esta instalacion no tiene la pestana de WhatsApp -- nada que hacer
  let cambio = false;
  (tabWpp.panels || []).forEach((p) => {
    if (p && p.tipo === 'trafico_whatsapp_combo' && !Object.prototype.hasOwnProperty.call(p, 'mostrarSL5min')) {
      p.mostrarSL5min = false;
      cambio = true;
    }
  });
  if (!cambio) return; // ya tenia el campo (por defecto o personalizado) -- nada que hacer
  layout.tabs = tabs;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_whatsapp_sin_sl5min_v1 aplicada.');
  }
});

// "Salida" de ORLANT (Fase 127, pedido textual de Edwin: "las llamadas de
// salida estan muy bajas, hay que revisarlo"): el tab ya estaba sembrado
// (oculto) desde el PDF de InCo (2026-09-18) con 2 paneles `line`/
// filtroSerie leyendo dashboard_cargas generico POR DIA -- el archivo real
// de Edwin es MENSUAL, nunca tuvo datos reales. Pasa a un unico panel
// dedicado (`salida_panel`, tabla nueva `salida_mensual`, server/salida.js).
// Mismo patron de deteccion de "forma vieja reconocible" que
// dashboards_config_orlant_efectividad_citas_v1 (arriba): si no calza
// EXACTO, se deja intacta y solo se loguea (podria ser una personalizacion).
// Sin reposicionamiento de tab (a diferencia de esa migracion) -- "Salida"
// se queda donde ya estaba en el orden de ORLANT.
runOnceMigration('dashboards_config_orlant_salida_panel_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetSalida = (target.layout.tabs || []).find((t) => t.key === 'salida');
  if (!targetSalida) return;

  const tabs = layout.tabs || [];
  const tabSalida = tabs.find((t) => t && t.key === 'salida');
  if (!tabSalida) return; // no deberia pasar (el seed siempre lo trae oculto) -- nada que migrar

  const panelesViejos = tabSalida.panels || [];
  const yaEsNuevo = panelesViejos.length === 1 && panelesViejos[0] && panelesViejos[0].tipo === 'salida_panel';
  const esViejoReconocible = panelesViejos.length === 2 &&
    panelesViejos[0] && panelesViejos[0].tipo === 'line' && panelesViejos[0].filtroSerie === true && panelesViejos[0].titulo === 'Llamadas de salida' &&
    panelesViejos[1] && panelesViejos[1].tipo === 'line' && panelesViejos[1].filtroSerie === true && panelesViejos[1].titulo === 'WhatsApp de salida';

  if (yaEsNuevo) return; // ya tenia la forma nueva -- nada que hacer

  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_salida_panel_v1: el tab "salida" no coincide con la forma esperada (vieja ni nueva) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  tabSalida.label = targetSalida.label;
  tabSalida.panels = JSON.parse(JSON.stringify(targetSalida.panels));
  delete tabSalida.subtabs;
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_salida_panel_v1 aplicada.');
  }
});

// Fase 128 (Parte 1, pedido textual de Edwin en la reunion de validacion):
// renombra la pestaña "Salida" a "Llamadas y WhatsApp de salida" (label del
// tab + titulo de su panel) y la reubica justo despues de "trafico_whatsapp"
// -- antes vivia al final del array, junto a las pestañas sin base propia.
// Renombrar y reubicar son pasos INDEPENDIENTES, a proposito (hallazgo real
// al probar esto en local contra una base recien sembrada): las migraciones
// de reubicacion mas viejas (dashboards_config_orlant_orden_pestanas_v1/_v2,
// dashboards_config_orlant_efectividad_citas_v1) agrupan cualquier tab que
// no sea parte de su propio orden fijo en "el resto" y lo mandan al final
// del array -- eso incluye a "salida", AUNQUE la fila sea nueva y ya haya
// nacido con el label/panel correctos desde CONFIGS. Si la reubicacion de
// esta migracion dependiera de "el label todavia dice el default viejo", un
// ORLANT recien creado (nace ya con el label nuevo, nunca pasa por el
// 'Salida' viejo) se habria quedado para siempre mal ubicado. Por eso la
// reubicacion es INCONDICIONAL sobre la posicion (mismo criterio que
// dashboards_config_orlant_orden_pestanas_v2: ninguna de esas migraciones de
// orden tiene guard de "podria ser una personalizacion" tampoco). El
// renombre si sigue gateado -- si el label ya no es el default 'Salida' o el
// panel no tiene el titulo exacto que dejaba
// dashboards_config_orlant_salida_panel_v1, se deja el NOMBRE intacto
// (podria ser una personalizacion de un admin).
runOnceMigration('dashboards_config_orlant_salida_label_orden_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el nombre/orden nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  if (!target) return;
  const targetSalida = (target.layout.tabs || []).find((t) => t.key === 'salida');
  if (!targetSalida) return;

  const tabs = layout.tabs || [];
  let tabSalida = tabs.find((t) => t && t.key === 'salida');
  if (!tabSalida) return;

  let cambio = false;

  const panelViejoReconocible = Array.isArray(tabSalida.panels) && tabSalida.panels.length === 1 &&
    tabSalida.panels[0] && tabSalida.panels[0].tipo === 'salida_panel' &&
    tabSalida.panels[0].titulo === 'Salida (Llamadas y WhatsApp)';
  if (tabSalida.label === 'Salida' && panelViejoReconocible) {
    tabSalida.label = targetSalida.label;
    tabSalida.panels = JSON.parse(JSON.stringify(targetSalida.panels));
    cambio = true;
  } else if (!config.isTest && tabSalida.label !== targetSalida.label) {
    console.log('[db] Migracion dashboards_config_orlant_salida_label_orden_v1: el tab "salida" no coincide con la forma esperada -- se deja el nombre intacto, revisar a mano.');
  }

  const idxTraficoWpp = tabs.findIndex((t) => t && t.key === 'trafico_whatsapp');
  if (idxTraficoWpp === -1) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_salida_label_orden_v1: no se encontro "trafico_whatsapp", no se reubica.');
    }
  } else {
    const idxSalidaActual = tabs.findIndex((t) => t && t.key === 'salida');
    if (idxSalidaActual !== idxTraficoWpp + 1) {
      const tabExtraido = tabs.splice(idxSalidaActual, 1)[0];
      const nuevoIdxTraficoWpp = tabs.findIndex((t) => t && t.key === 'trafico_whatsapp');
      tabs.splice(nuevoIdxTraficoWpp + 1, 0, tabExtraido);
      cambio = true;
    }
  }

  if (!cambio) return;
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_salida_label_orden_v1 aplicada.');
  }
});

// Fase 130 (pedido de Edwin, aprobado): agrega el panel `calidad_bar_asesores`
// (nombre + % promedio por asesor, sin numero de monitoreos) al tab "calidad"
// de ORLANT que YA existe en produccion -- el seed (CONFIGS) solo aplica a
// instalaciones nuevas. Migracion ADITIVA, no reemplaza nada: si el panel ya
// esta (reinicio repetido, u otra instancia que ya corrio esto), no hace
// nada; si el tab no existe o no tiene panels, se deja intacto (no deberia
// pasar, pero sin asumir la forma exacta como las migraciones de reemplazo).
runOnceMigration('dashboards_config_orlant_calidad_bar_asesores_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el panel nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tabCalidad = (layout.tabs || []).find((t) => t && t.key === 'calidad');
  if (!tabCalidad || !Array.isArray(tabCalidad.panels)) return;
  const yaTiene = tabCalidad.panels.some((p) => p && p.tipo === 'calidad_bar_asesores');
  if (yaTiene) return;
  // Mismo criterio de cautela que las migraciones de reemplazo (salida_panel,
  // efectividad_citas): solo se toca un tab "calidad" que calza EXACTO con
  // la forma estandar (kpis + pie, en ese orden, nada mas) -- un tab
  // personalizado a mano (otro panel, otro orden, otros paneles extra) se
  // deja intacto, solo se loguea, nunca se asume su forma.
  const esEstandarReconocible = tabCalidad.panels.length === 2 &&
    tabCalidad.panels[0] && tabCalidad.panels[0].tipo === 'calidad_kpis' &&
    tabCalidad.panels[1] && tabCalidad.panels[1].tipo === 'calidad_pie';
  if (!esEstandarReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_calidad_bar_asesores_v1: el tab "calidad" no coincide con la forma estandar (kpis+pie) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  tabCalidad.panels.push({ tipo: 'calidad_bar_asesores', campana: 'ORLANT', titulo: 'Promedio de calidad por asesor' });

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_calidad_bar_asesores_v1 aplicada.');
  }
});

// Fase 131 (Parte 1, pedido de Edwin): el cliente se escribia "MOVILIZE" en
// todo el codigo -- se corrige al nombre real de su marca, "MOBILIZE".
// dashboards_config.cliente y calidad_plantillas.campana son UNIQUE, y la
// semilla generica de arriba (CONFIGS/PLANTILLAS, "idempotente por
// cliente/campana que aun no exista") ya corrio ANTES de esta migracion en
// este mismo arranque -- en cuanto dashboard-plantillas-cliente.js y
// calidad-plantillas-seed.js pasaron a usar 'MOBILIZE', ese seed generico
// crea solo una fila NUEVA para 'MOBILIZE' (nunca pudo haber sido
// personalizada por un admin: 'MOBILIZE' no existia como concepto antes de
// este deploy). Por eso, si existe la fila VIEJA ('MOVILIZE', que SI puede
// traer personalizaciones de un admin de antes de este cambio) y TAMBIEN
// quedo la fila generica nueva ('MOBILIZE') recien sembrada, se descarta la
// generica y se renombra la vieja -- asi ninguna personalizacion se pierde
// y no queda una fila duplicada ni un choque de UNIQUE.
runOnceMigration('cliente_movilize_renombrado_mobilize_v1', () => {
  const ts = new Date().toISOString();
  let tocado = false;

  const dashboardViejo = db.prepare('SELECT id FROM dashboards_config WHERE cliente = ?').get('MOVILIZE');
  if (dashboardViejo) {
    const dashboardGenericoNuevo = db.prepare('SELECT id FROM dashboards_config WHERE cliente = ?').get('MOBILIZE');
    if (dashboardGenericoNuevo) db.prepare('DELETE FROM dashboards_config WHERE id = ?').run(dashboardGenericoNuevo.id);
    const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
    db.prepare('UPDATE dashboards_config SET cliente = ?, titulo = ?, updatedAt = ? WHERE id = ?').run(
      'MOBILIZE',
      target ? target.titulo : 'Dashboard Mobilize',
      ts,
      dashboardViejo.id
    );
    tocado = true;
  }

  const plantillaVieja = db.prepare('SELECT id FROM calidad_plantillas WHERE campana = ?').get('MOVILIZE');
  if (plantillaVieja) {
    const plantillaGenericaNueva = db.prepare('SELECT id FROM calidad_plantillas WHERE campana = ?').get('MOBILIZE');
    if (plantillaGenericaNueva) db.prepare('DELETE FROM calidad_plantillas WHERE id = ?').run(plantillaGenericaNueva.id);
    db.prepare('UPDATE calidad_plantillas SET campana = ?, updatedAt = ? WHERE id = ?').run('MOBILIZE', ts, plantillaVieja.id);
    tocado = true;
  }

  // Resto de tablas con columna campana/cliente: ninguna de estas se siembra
  // sola para un cliente nuevo (solo las dos de arriba), asi que un simple
  // UPDATE basta -- hoy casi seguro 0 filas (MOBILIZE nunca tuvo datos
  // reales cargados como MOVILIZE), pero se cubre por si acaso.
  const TABLAS_CAMPANA = [
    'calidad_codificaciones', 'monitoreos', 'cronograma_metas',
    'calidad_nivel_servicio', 'calidad_nivel_servicio_diario', 'trafico_whatsapp',
    'agendas', 'tipificaciones', 'inasistencias', 'efectividad_agendamiento',
    'efectividad_citas', 'salida_mensual', 'alias_asesores', 'trafico_skill_mapeo',
    'gestion_humana_personal',
  ];
  TABLAS_CAMPANA.forEach((tabla) => {
    const info = db.prepare(`UPDATE ${tabla} SET campana = ? WHERE campana = ?`).run('MOBILIZE', 'MOVILIZE');
    if (info.changes) tocado = true;
  });
  const infoCargas = db.prepare('UPDATE dashboard_cargas SET cliente = ? WHERE cliente = ?').run('MOBILIZE', 'MOVILIZE');
  if (infoCargas.changes) tocado = true;

  // Permisos de usuario (withScopedPerms, arriba): las claves
  // cliente_MOVILIZE/campana_MOVILIZE se renombran SIN tocar su valor --
  // ningun usuario pierde el acceso que ya tenia.
  const usuarios = db.prepare('SELECT id, perms FROM users').all();
  const actualizarUser = db.prepare('UPDATE users SET perms = ? WHERE id = ?');
  usuarios.forEach((u) => {
    let perms;
    try {
      perms = JSON.parse(u.perms || '{}');
    } catch (_) {
      return;
    }
    let cambiado = false;
    ['cliente_', 'campana_'].forEach((prefix) => {
      const viejaKey = prefix + 'MOVILIZE';
      if (Object.prototype.hasOwnProperty.call(perms, viejaKey)) {
        const nuevaKey = prefix + 'MOBILIZE';
        if (perms[nuevaKey] === undefined) perms[nuevaKey] = perms[viejaKey];
        delete perms[viejaKey];
        cambiado = true;
      }
    });
    if (cambiado) {
      actualizarUser.run(JSON.stringify(perms), u.id);
      tocado = true;
    }
  });

  if (tocado && !config.isTest) {
    console.log('[db] Migracion cliente_movilize_renombrado_mobilize_v1 aplicada.');
  }
});

// Fase 131 (Parte 2, pedido de Edwin): MOBILIZE reemplaza la plantilla
// generica de "ventas" de M3 (base_asignada/contactados/conversion/
// asesores -- nunca aplico a su operacion real, ver el comentario de donde
// salio en dashboard-plantillas-cliente.js) por su dashboard real (Flujo de
// Llamadas con trafico_combo + Calidad, ver el objeto MOBILIZE en
// dashboard-config-seed.js). Defensiva por forma, igual que las migraciones
// de reemplazo de ORLANT (salida_panel, efectividad_citas): solo reemplaza
// si la fila en produccion todavia coincide EXACTO con la forma vieja
// reconocible de plantillaVentas (un tab "asesores" Y una seccion
// "asesores", combinacion que ninguna otra forma tiene) -- si ya se
// reemplazo antes (reconocido por el tab "flujo" con un panel
// trafico_combo) o un admin la personalizo a otra cosa desde el
// constructor visual, se deja intacta y se loguea, nunca se pisa a ciegas.
runOnceMigration('dashboards_config_mobilize_flujo_llamadas_v1', () => {
  const row = db.prepare('SELECT cliente, secciones, layout FROM dashboards_config WHERE cliente = ?').get('MOBILIZE');
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let secciones;
  let layout;
  try {
    secciones = JSON.parse(row.secciones || '{}');
    layout = JSON.parse(row.layout || '{}');
  } catch (e) {
    return;
  }

  const tabFlujo = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const yaEsNueva = tabFlujo && Array.isArray(tabFlujo.panels) && tabFlujo.panels.some((p) => p && p.tipo === 'trafico_combo');
  if (yaEsNueva) return; // ya migrada (o sembrada ya con la forma nueva)

  const tabAsesores = (layout.tabs || []).find((t) => t && t.key === 'asesores');
  const esViejaReconocible = !!tabAsesores && !!(secciones && secciones.asesores);
  if (!esViejaReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_flujo_llamadas_v1: la fila de MOBILIZE no coincide con la forma vieja reconocible (plantillaVentas) ni con la nueva -- se deja intacta, revisar a mano.');
    }
    return;
  }

  const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
  if (!target) return;
  db.prepare('UPDATE dashboards_config SET secciones = ?, layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(target.secciones),
    JSON.stringify(target.layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_flujo_llamadas_v1 aplicada.');
  }
});

// Fase 131 (Parte 3, Tipificacion CDR de Mobilize): agrega el tab oculto
// "tipificacion" a la fila de MOBILIZE YA migrada por
// dashboards_config_mobilize_flujo_llamadas_v1 (esa migracion corrio una
// sola vez, en el deploy de la Parte 2 -- CONFIGS ya tiene el tab nuevo,
// pero la fila real de produccion no, asi que hay que empujarlo aparte,
// mismo patron que dashboards_config_orlant_agendamiento_edwin_v1 con
// "ordenamiento_medico"/"recuperacion_cancelados"). Idempotente: si el tab
// ya existe (ya se agrego, o un admin lo agrego/edito a mano), no se toca
// nada.
runOnceMigration('dashboards_config_mobilize_tipificacion_tab_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el tab nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
  if (!target) return;
  const targetTipificacion = (target.layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!targetTipificacion) return;

  const tabs = layout.tabs || [];
  if (tabs.some((t) => t.key === 'tipificacion')) return; // ya existe -- nada que hacer

  // Mismo criterio que el resto de migraciones de ORLANT (ej.
  // dashboards_config_orlant_agendamiento_edwin_v1): solo se toca una fila
  // reconocible como el dashboard REAL de Mobilize (tab "flujo" con su
  // panel trafico_combo, el que deja dashboards_config_mobilize_flujo_
  // llamadas_v1) -- si un admin ya reemplazo el layout por algo
  // completamente distinto, se deja intacto, nunca se le inyecta un tab
  // que no pidio.
  const tabFlujo = tabs.find((t) => t.key === 'flujo');
  const esReconocible = tabFlujo && (tabFlujo.panels || []).some((p) => p.tipo === 'trafico_combo');
  if (!esReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_tipificacion_tab_v1: el layout de MOBILIZE no coincide con la forma esperada (sin tab "flujo" con trafico_combo) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  tabs.push(JSON.parse(JSON.stringify(targetTipificacion)));
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_tipificacion_tab_v1 aplicada.');
  }
});

// Fase 131 (Parte 3, Tipificacion CDR de Mobilize): amplia `tipificaciones`
// con las 5 columnas del CDR real de Wolkvox que ORLANT nunca trae en su
// propio archivo (mismo criterio que calidad_nivel_servicio_diario_trafico_v1
// arriba -- nunca se agregan directo al CREATE TABLE para que esta migracion
// funcione igual en una base nueva o en una que ya tenia filas). Todas
// nullable: opcionales, "sin dato" (NULL) nunca se confunde con un valor
// real (ej. codAct="0" es un dato real distinto de "no vino en el archivo").
runOnceMigration('tipificaciones_cdr_mobilize_v1', () => {
  db.exec(`
    ALTER TABLE tipificaciones ADD COLUMN duracionSeg INTEGER;
    ALTER TABLE tipificaciones ADD COLUMN codAct TEXT;
    ALTER TABLE tipificaciones ADD COLUMN tipoInteraccion TEXT;
    ALTER TABLE tipificaciones ADD COLUMN hungUp TEXT;
    ALTER TABLE tipificaciones ADD COLUMN skillId TEXT;
  `);
  if (!config.isTest) {
    console.log('[db] Migracion tipificaciones_cdr_mobilize_v1 aplicada.');
  }
});

// Fase 134 (decision del usuario, 2026-10-09): "dejar SOLO 2 clientes,
// ORLANT y MOBILIZE. Todos los demas clientes/dashboards se BORRAN". El
// inventario de produccion (Paso 1, scripts/fase134-inventario-
// produccion.js) confirmo 0 filas de datos reales en estos 12 -- solo
// configuracion de plantilla vacia/demo (dashboards_config, calidad_
// plantillas) -- asi que se borra directo, sin pedir confirmacion
// adicional por cliente (regla que fijo el propio usuario para este caso).
//
// Idempotente: una vez que las filas ya no existen, un DELETE WHERE IN (...)
// no encuentra nada que borrar en la segunda corrida (0 changes), y
// runOnceMigration ademas no vuelve a ejecutar el cuerpo una vez que queda
// marcada en schema_migrations -- doble seguro, igual que el resto de
// migraciones de este archivo.
//
// Usuarios: NUNCA se borra ni se suspende ninguno aqui -- solo se les quita
// la clave de permiso campana_<cliente>/cliente_<cliente> de los 12
// eliminados (si la tenian). Si un usuario queda sin NINGUNA clave
// campana_*/cliente_* despues de esto, se reporta por consola (conteo, sin
// nombres) para que quede en el informe de cierre -- no se toca mas.
//
// El Historial de auditoria (tabla `historial`) NO se toca -- no es un
// dato de cliente, es el registro de acciones de la plataforma.
const CLIENTES_ELIMINADOS_FASE134 = [
  'HOSPITAL LA MARIA',
  'CLINICA AURORA',
  'TELEVENTAS SURA',
  'TELEVENTAS COMFAMA',
  'PANTERA MAIKERS',
  'ANDRES YEPES',
  'SASCHA FITNESS',
  'ALBERTO LINERO GO',
  'INFONDO',
  'BIVETT',
  'CONSULTORIO JULIAN MOLANO',
  'CARTERA INTERNA',
];

runOnceMigration('fase134_borrar_clientes_v1', () => {
  const placeholders = CLIENTES_ELIMINADOS_FASE134.map(() => '?').join(',');
  const conteos = {};

  const TABLAS_CAMPANA_FASE134 = [
    'calidad_plantillas', 'calidad_codificaciones', 'monitoreos', 'cronograma_metas',
    'calidad_nivel_servicio', 'calidad_nivel_servicio_diario', 'trafico_whatsapp',
    'agendas', 'tipificaciones', 'inasistencias', 'efectividad_agendamiento',
    'efectividad_citas', 'salida_mensual', 'alias_asesores', 'trafico_skill_mapeo',
    'gestion_humana_personal', 'umbrales_semaforo',
  ];
  const TABLAS_CLIENTE_FASE134 = ['dashboard_cargas', 'dashboards_config'];

  const tx = db.transaction(() => {
    TABLAS_CAMPANA_FASE134.forEach((tabla) => {
      const info = db
        .prepare(`DELETE FROM ${tabla} WHERE campana IN (${placeholders})`)
        .run(...CLIENTES_ELIMINADOS_FASE134);
      conteos[tabla] = info.changes;
    });
    TABLAS_CLIENTE_FASE134.forEach((tabla) => {
      const info = db
        .prepare(`DELETE FROM ${tabla} WHERE cliente IN (${placeholders})`)
        .run(...CLIENTES_ELIMINADOS_FASE134);
      conteos[tabla] = info.changes;
    });

    // Permisos: quita SOLO las claves campana_<X>/cliente_<X> de los 12
    // eliminados. Nunca borra el usuario, nunca toca otras claves (otros
    // modulos, ORLANT/MOBILIZE, flags de admin, etc.).
    const usuarios = db.prepare('SELECT id, rol, perms FROM users').all();
    const actualizarUser = db.prepare('UPDATE users SET perms = ? WHERE id = ?');
    let usuariosConPermisoQuitado = 0;
    const quedaronSinAccesoPorRol = {};
    usuarios.forEach((u) => {
      let perms;
      try {
        perms = JSON.parse(u.perms || '{}');
      } catch (_) {
        return;
      }
      let cambiado = false;
      CLIENTES_ELIMINADOS_FASE134.forEach((cliente) => {
        ['campana_', 'cliente_'].forEach((prefix) => {
          const key = prefix + cliente;
          if (Object.prototype.hasOwnProperty.call(perms, key)) {
            delete perms[key];
            cambiado = true;
          }
        });
      });
      if (cambiado) {
        actualizarUser.run(JSON.stringify(perms), u.id);
        usuariosConPermisoQuitado++;
        const quedaAlgo = Object.keys(perms).some(
          (k) => (k.startsWith('campana_') || k.startsWith('cliente_')) && perms[k] === true
        );
        if (!quedaAlgo) {
          quedaronSinAccesoPorRol[u.rol] = (quedaronSinAccesoPorRol[u.rol] || 0) + 1;
        }
      }
    });
    conteos.usuarios_con_permiso_quitado = usuariosConPermisoQuitado;
    conteos.usuarios_quedaron_sin_acceso_por_rol = quedaronSinAccesoPorRol;
  });
  tx();

  if (!config.isTest) {
    console.log('[db] Migracion fase134_borrar_clientes_v1 aplicada. Filas borradas:', JSON.stringify(conteos));
  }
});

// Fase 138 (PR2, pedido de Edwin 09/10): el panel de Tipificacion de ORLANT
// pasa a tener las mismas opciones que ya tenia Mobilize (1 torta Llamadas +
// filtro + tabla de detalle + tarjetas de salida, en vez de las 2 tortas
// Llamadas/WhatsApp lado a lado de Fase 77) -- decision explicita del
// usuario, sabiendo que la torta de WhatsApp deja de verse EN ESTE panel
// (sus datos siguen intactos en la tabla `tipificaciones`). Defensiva: si
// el panel de ORLANT ya tiene `soloCanal` (ya migrado, o editado a mano),
// no se toca nada.
runOnceMigration('dashboards_config_orlant_tipificacion_opciones_mobilize_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'tipificacion');
  if (!tab) return;
  const yaTiene = (tab.panels || []).some((p) => p && p.soloCanal);
  if (yaTiene) return; // ya migrado, o editado a mano -- no se pisa
  const esViejoReconocible = (tab.panels || []).length === 1 && tab.panels[0] && tab.panels[0].tipo === 'tipificacion_panel';
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_orlant_tipificacion_opciones_mobilize_v1: el panel de ORLANT no coincide con la forma esperada (vieja ni nueva) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  const targetTab = target && (target.layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!targetTab) return;
  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'ORLANT'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_orlant_tipificacion_opciones_mobilize_v1 aplicada.');
  }
});

// Fase 138 (PR2, pedido de Edwin 09/10): en Flujo de Llamadas de Mobilize,
// las sub-pestañas "ASA" y "AHT" (Fase 131, separadas) se combinan en 1 sola
// ("asaaht") -- confirmado que la plantilla real de Flujo trae AHT antes de
// construir esto. Defensiva: si el panel ya tiene "asaaht" entre sus
// subtabs (ya migrado, o editado a mano), no se toca nada.
runOnceMigration('dashboards_config_mobilize_flujo_asaaht_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  if (!tab) return;
  const panel = (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo');
  if (!panel) return;
  const yaTiene = (panel.subtabs || []).some((s) => s && s.key === 'asaaht');
  if (yaTiene) return; // ya migrado, o editado a mano -- no se pisa
  const esViejoReconocible = (panel.subtabs || []).some((s) => s && s.key === 'asa') && (panel.subtabs || []).some((s) => s && s.key === 'aht');
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_flujo_asaaht_v1: el panel de MOBILIZE no coincide con la forma esperada (vieja ni nueva) -- se deja intacto, revisar a mano.');
    }
    return;
  }

  const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
  const targetTab = target && (target.layout.tabs || []).find((t) => t.key === 'flujo');
  const targetPanel = targetTab && (targetTab.panels || []).find((p) => p.tipo === 'trafico_combo');
  if (!targetPanel) return;
  panel.subtabs = JSON.parse(JSON.stringify(targetPanel.subtabs));

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_flujo_asaaht_v1 aplicada.');
  }
});

// Fase 138 (PR3, pedido de Edwin 09/10/2026): agrega el panel
// "llamadas_unicas_panel" al tab "flujo" de MOBILIZE, PRIMERO en el array
// (fila superior, mitad izquierda -- ver docs/pendientes.md). Idempotente:
// si el panel ya existe, no se toca nada. Nunca pisa un panel personalizado
// -- solo AGREGA al array, nunca reemplaza los que ya estaban.
runOnceMigration('dashboards_config_mobilize_llamadas_unicas_panel_v1', () => {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con el panel nuevo
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  if (!tab) return;
  const yaTiene = (tab.panels || []).some((p) => p && p.tipo === 'llamadas_unicas_panel');
  if (yaTiene) return;
  // Defensiva (mismo criterio que las demas migraciones de dashboards_config):
  // solo se agrega el panel nuevo si el tab "flujo" ya tiene la forma
  // reconocible real (un panel trafico_combo) -- un fixture de prueba u otra
  // forma personalizada se deja intacta, nunca se le antepone nada a ciegas.
  const esViejoReconocible = (tab.panels || []).some((p) => p && p.tipo === 'trafico_combo');
  if (!esViejoReconocible) {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_llamadas_unicas_panel_v1: el tab "flujo" de MOBILIZE no tiene un panel trafico_combo reconocible -- se deja intacto, revisar a mano.');
    }
    return;
  }

  tab.panels = [{ tipo: 'llamadas_unicas_panel', campana: 'MOBILIZE' }, ...(tab.panels || [])];

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_llamadas_unicas_panel_v1 aplicada.');
  }
});

// Fase 139 (decision del usuario 13/10/2026, supera el diseño del 09/10):
// "Llamadas Unicas" sale de "Flujo de Llamadas" a su propia pestaña
// (`llamadas_unicas`, justo despues de `flujo`); Flujo vuelve a ser solo
// trafico_combo. SOLO cambia el layout de dashboards_config de MOBILIZE --
// nunca la tabla llamadas_unicas ni ningun dato cargado.
//
// Ojo: no basta con "si el tab nuevo ya existe, no hacer nada". En una base
// NUEVA el seed ya trae el tab nuevo, pero la migracion vieja
// (..._panel_v1, arriba, que no se edita porque ya corrio en produccion)
// corre DESPUES del seed y vuelve a anteponer el panel en Flujo. Por eso
// esta migracion: (1) si el tab nuevo NO existe, lo crea con el panel que
// estaba en Flujo; (2) en ambos casos, quita de Flujo cualquier
// llamadas_unicas_panel. Asi una base nueva y una base de produccion
// terminan con el MISMO layout. Idempotente (correrla 2 veces = igual).
// Defensiva: ante una forma no reconocible, no toca nada y lo registra.
function migrarMobilizeLlamadasUnicasATabPropio() {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return false;
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return false;
  }
  const avisar = (motivo) => {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_llamadas_unicas_tab_v1: ' + motivo + ' -- se deja intacto, revisar a mano.');
    }
  };
  const tabs = layout.tabs || [];
  const iFlujo = tabs.findIndex((t) => t && t.key === 'flujo');
  if (iFlujo === -1) { avisar('MOBILIZE no tiene tab "flujo"'); return false; }
  const flujo = tabs[iFlujo];
  const esLu = (p) => p && p.tipo === 'llamadas_unicas_panel';
  const luEnFlujo = (flujo.panels || []).filter(esLu);
  const restoFlujo = (flujo.panels || []).filter((p) => !esLu(p));
  const tabLu = tabs.find((t) => t && t.key === 'llamadas_unicas');

  if (tabLu) {
    if (!(tabLu.panels || []).some(esLu)) { avisar('el tab "llamadas_unicas" existe pero no tiene el panel de llamadas unicas'); return false; }
    if (!luEnFlujo.length) return false; // ya esta como debe
  } else {
    if (!luEnFlujo.length) { avisar('no hay panel de llamadas unicas en "flujo" ni tab propio'); return false; }
  }
  if (!restoFlujo.length) { avisar('"flujo" quedaria sin ningun panel'); return false; }

  flujo.panels = restoFlujo;
  if (!tabLu) {
    const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
    const targetTab = target && (target.layout.tabs || []).find((t) => t.key === 'llamadas_unicas');
    const label = (targetTab && targetTab.label) || 'Llamadas Únicas';
    tabs.splice(iFlujo + 1, 0, { key: 'llamadas_unicas', label, panels: [luEnFlujo[0]] });
  }
  layout.tabs = tabs;

  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_llamadas_unicas_tab_v1 aplicada.');
  }
  return true;
}
runOnceMigration('dashboards_config_mobilize_llamadas_unicas_tab_v1', migrarMobilizeLlamadasUnicasATabPropio);

// Fase 141 (Parte C, reunion con Edwin del 13/10/2026): Llamadas de salida
// de Mobilize (mitad derecha de la pestaña "Llamadas Únicas"). Tabla NUEVA e
// independiente de llamadas_unicas -- solo CREATE ... IF NOT EXISTS, nunca
// toca ninguna tabla ni dato existente. Igual que llamadas_unicas, NO TIENE
// columna de telefono: el navegador lo usa solo en memoria para deduplicar
// por (dia, telefono, tipo) -- ver public/js/llamadas-salida-logic.js.
// 'tipo' sale de SKILL_ID: CONECTADA | NO_CONECTADA. 'tipificacion' es
// DESCRIPTION_COD_ACT tal cual.
// Fase 142 (punto 4): ORLANT WhatsApp -- detalle por conversacion (fecha,
// hora, cola, segundos hasta ser contestada) para el Nivel de Servicio por
// rangos de minutos. Tabla NUEVA, solo CREATE ... IF NOT EXISTS: no toca
// trafico_whatsapp ni ningun dato existente (los % mensuales que ya hay se
// conservan). Sin telefonos ni nombres (el archivo de origen no los trae).
runOnceMigration('fase142_whatsapp_tiempos_tabla_v1', () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS whatsapp_tiempos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      skill TEXT NOT NULL,
      fecha TEXT NOT NULL,
      hora INTEGER NOT NULL,
      segundos INTEGER NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_whatsapp_tiempos_campana_fecha ON whatsapp_tiempos(campana, fecha);
  `);
});

runOnceMigration('fase141_llamadas_salida_tabla_v1', () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS llamadas_salida (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      tipo TEXT NOT NULL,
      agente TEXT NOT NULL,
      tipificacion TEXT NOT NULL DEFAULT '',
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_llamadas_salida_campana_fecha ON llamadas_salida(campana, fecha);
  `);
});

// Fase 145 (pedido de Edwin 14/10/2026, entrega de Mobilize): en Flujo de
// Llamadas de Mobilize la sub-pestaña "ASA y AHT" ("asaaht", Fase 138 PR2)
// se reemplaza por 2: "ASA y ATA" ("asaata", la misma vista de ORLANT) y
// "AHT" ("aht", propia), y la pestaña "Llamadas Únicas" pasa a decir
// "Llamadas Únicas y de Salida" (solo el texto; la key llamadas_unicas no
// cambia). Defensiva, cada cambio por separado: solo se toca la forma
// conocida (subtabs exactamente con "asaaht" / label exactamente "Llamadas
// Únicas"); si ya esta en la forma nueva no hace nada, y si la forma no es
// ninguna de las 2 se deja intacta y se registra en el log. El resultado
// queda igual al seed (CONFIGS), asi base nueva y base migrada coinciden.
function migrarMobilizeAsaAtaAhtYNombreLlamadasUnicas() {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try {
    layout = JSON.parse(row.layout);
  } catch (e) {
    return;
  }
  const avisar = (motivo) => {
    if (!config.isTest) {
      console.log('[db] Migracion dashboards_config_mobilize_flujo_asaata_aht_v1: ' + motivo + ' -- se deja intacto, revisar a mano.');
    }
  };
  const target = CONFIGS.find((c) => c.cliente === 'MOBILIZE');
  const targetTabs = (target && target.layout.tabs) || [];
  const targetFlujo = targetTabs.find((t) => t.key === 'flujo');
  const targetPanel = targetFlujo && (targetFlujo.panels || []).find((p) => p.tipo === 'trafico_combo');
  const targetLu = targetTabs.find((t) => t.key === 'llamadas_unicas');
  if (!targetPanel || !targetLu) return;
  let cambio = false;

  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo');
  if (!panel) {
    avisar('no se encontro el trafico_combo de "flujo"');
  } else {
    const keys = (panel.subtabs || []).map((s) => s && s.key);
    const yaNuevo = keys.indexOf('asaata') !== -1 && keys.indexOf('aht') !== -1 && keys.indexOf('asaaht') === -1;
    const esViejo = keys.join(',') === 'resumen,sl,abandono,asaaht';
    if (esViejo) {
      panel.subtabs = JSON.parse(JSON.stringify(targetPanel.subtabs));
      cambio = true;
    } else if (!yaNuevo) {
      avisar('las sub-pestañas de "flujo" no coinciden con la forma esperada (' + keys.join(',') + ')');
    }
  }

  const tabLu = (layout.tabs || []).find((t) => t && t.key === 'llamadas_unicas');
  if (!tabLu) {
    avisar('no hay pestaña "llamadas_unicas"');
  } else if (tabLu.label === 'Llamadas Únicas') {
    tabLu.label = targetLu.label;
    cambio = true;
  } else if (tabLu.label !== targetLu.label) {
    avisar('la pestaña "llamadas_unicas" tiene otro nombre');
  }

  if (!cambio) return;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(
    JSON.stringify(layout),
    new Date().toISOString(),
    'MOBILIZE'
  );
  if (!config.isTest) {
    console.log('[db] Migracion dashboards_config_mobilize_flujo_asaata_aht_v1 aplicada.');
  }
}
runOnceMigration('dashboards_config_mobilize_flujo_asaata_aht_v1', migrarMobilizeAsaAtaAhtYNombreLlamadasUnicas);

// Fase 147 (pedido de Edwin, reunion 14/10): en Mobilize, Calidad SIEMPRE
// es la ultima pestaña (orden: Flujo de Llamadas, Llamadas Unicas y de
// Salida, Tipificacion, [Encuesta], Calidad). En produccion quedo
// "... Calidad, Tipificacion" porque dashboards_config_mobilize_tipificacion_
// tab_v1 agrego Tipificacion al FINAL. Solo cambia el orden: mueve la
// pestaña "calidad" (tal cual, sin tocar sus paneles) al final. Idempotente:
// si ya es la ultima, no hace nada; si no existe, lo registra y no toca nada.
function migrarMobilizeCalidadAlFinal() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tabs = layout.tabs || [];
  const i = tabs.findIndex((t) => t && t.key === 'calidad');
  if (i === -1) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_calidad_al_final_v1: MOBILIZE no tiene pestaña "calidad" -- se deja intacto, revisar a mano.');
    return;
  }
  if (i === tabs.length - 1) return; // ya es la ultima
  const [calidad] = tabs.splice(i, 1);
  tabs.push(calidad);
  layout.tabs = tabs;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_calidad_al_final_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_calidad_al_final_v1', migrarMobilizeCalidadAlFinal);

// Fase 147 (Parte B): Mobilize, Encuesta de satisfaccion post-llamada
// (export HistIVR de Wolkvox). Tabla NUEVA, solo CREATE ... IF NOT EXISTS:
// no toca ningun dato existente. q1..q4 NULL = sin respuesta. Sin telefonos
// (el archivo no los trae; si una version futura los trae, el navegador los
// ignora y nunca llegan aqui).
runOnceMigration('fase147_encuestas_tabla_v1', () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS encuestas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      agente TEXT NOT NULL DEFAULT '',
      skill TEXT NOT NULL DEFAULT '',
      q1 INTEGER,
      q2 INTEGER,
      q3 INTEGER,
      q4 INTEGER,
      comentario TEXT NOT NULL DEFAULT '',
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_encuestas_campana_fecha ON encuestas(campana, fecha);
  `);
});

// Fase 147 (Parte B): pestaña "Encuesta" de Mobilize, justo ANTES de Calidad
// (Calidad siempre al final). Idempotente: si ya existe, no hace nada. Solo
// toca la forma reconocible de produccion (pestaña "llamadas_unicas" con su
// panel y pestaña "calidad"); cualquier otra forma se deja intacta y se
// registra, igual que las demas migraciones de config.
function migrarMobilizeEncuestaTab() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tabs = layout.tabs || [];
  if (tabs.some((t) => t && t.key === 'encuesta')) return;
  const i = tabs.findIndex((t) => t && t.key === 'calidad');
  const tieneLu = tabs.some((t) => t && t.key === 'llamadas_unicas' && (t.panels || []).some((p) => p && p.tipo === 'llamadas_unicas_panel'));
  if (i === -1 || !tieneLu) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_encuesta_tab_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  const tab = { key: 'encuesta', label: 'Encuesta', panels: [{ tipo: 'encuesta_panel', campana: 'MOBILIZE' }] };
  tabs.splice(i, 0, tab);
  layout.tabs = tabs;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_encuesta_tab_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_encuesta_tab_v1', migrarMobilizeEncuestaTab);

// Fase 184 (pedido del usuario, Mobilize): ID de la llamada (CONN_ID del
// archivo de encuesta) para cada comentario. Solo agrega la columna con ''
// por defecto: las encuestas ya cargadas quedan sin ID (no se cruza con el
// CDR). Sigue sin telefonos.
runOnceMigration('fase184_encuestas_conn_id_v1', () => {
  const cols = db.prepare('PRAGMA table_info(encuestas)').all().map((c) => c.name);
  if (!cols.includes('connId')) db.exec("ALTER TABLE encuestas ADD COLUMN connId TEXT NOT NULL DEFAULT ''");
});

// Fase 147 (Parte C): tarjeta FCR en "Flujo de Llamadas" de Mobilize. Solo
// agrega `fcrBase: 'total'` (pedido de Edwin) al trafico_combo de MOBILIZE
// del tab "flujo" si todavia no tiene el campo -- nunca pisa una base ya
// elegida. Solo la forma reconocible de produccion (resumenPorSeccion, la
// de la Fase 131); cualquier otra se deja intacta.
function migrarMobilizeFlujoFcr() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE' && p.resumenPorSeccion === true);
  if (!panel) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_fcr_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  if (Object.prototype.hasOwnProperty.call(panel, 'fcrBase')) return;
  panel.fcrBase = 'total';
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_fcr_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_flujo_fcr_v1', migrarMobilizeFlujoFcr);

// Fase 147 (Parte D, pedido de Edwin): sub-pestaña "One & Done" AL FINAL del
// trafico_combo de MOBILIZE (tab "flujo"). Solo agrega esa sub-pestaña: las
// 5 existentes, fcrBase y lo demas no se tocan. Solo la forma reconocible de
// produccion (las 5 sub-pestañas de la Fase 145, en ese orden); cualquier
// otra se deja intacta y se registra. Idempotente.
const MOBILIZE_FLUJO_SUBTABS_F145 = ['resumen', 'sl', 'abandono', 'asaata', 'aht'];
function migrarMobilizeFlujoOneAndDone() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  const keys = panel && Array.isArray(panel.subtabs) ? panel.subtabs.map((s) => s && s.key) : null;
  if (keys && keys.includes('oneanddone')) return;
  if (!keys || keys.join(',') !== MOBILIZE_FLUJO_SUBTABS_F145.join(',')) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_oneanddone_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  panel.subtabs.push({ key: 'oneanddone', label: 'One & Done' });
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_oneanddone_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_flujo_oneanddone_v1', migrarMobilizeFlujoOneAndDone);

// Fase 199: sub-pestaña "Eficacia" a la derecha de "One & Done" en el
// trafico_combo de MOBILIZE (tab "flujo"). Solo la agrega: lo demas del panel
// no se toca. Solo la forma reconocible de produccion (las 6 sub-pestañas de
// la Fase 147, en ese orden); cualquier otra se deja intacta y se registra.
// Idempotente.
const MOBILIZE_FLUJO_SUBTABS_F147 = MOBILIZE_FLUJO_SUBTABS_F145.concat(['oneanddone']);
function migrarMobilizeFlujoEficacia() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  const keys = panel && Array.isArray(panel.subtabs) ? panel.subtabs.map((s) => s && s.key) : null;
  if (keys && keys.includes('eficacia')) return;
  if (!keys || keys.join(',') !== MOBILIZE_FLUJO_SUBTABS_F147.join(',')) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_eficacia_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  panel.subtabs.push({ key: 'eficacia', label: 'Eficacia' });
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_eficacia_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_flujo_eficacia_v1', migrarMobilizeFlujoEficacia);

// Fase 200: One & Done / FCR de MOBILIZE sobre las encuestas que contestaron
// la pregunta 1 (las que empezaron la encuesta), no sobre el total. Solo
// cambia fcrBase de 'total' (el valor de la Fase 147) a 'empezaron' en el
// trafico_combo de MOBILIZE del tab "flujo"; otra base ya elegida o una forma
// desconocida se deja intacta y se registra. Idempotente.
function migrarMobilizeFcrEmpezaron() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  if (panel && panel.fcrBase === 'empezaron') return;
  if (!panel || panel.fcrBase !== 'total') {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_fcr_empezaron_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  panel.fcrBase = 'empezaron';
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_fcr_empezaron_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_fcr_empezaron_v1', migrarMobilizeFcrEmpezaron);

// Fase 204 (pedido de Edwin): en Flujo de Llamadas de MOBILIZE el total se
// llama "Llamadas ingresadas" (tarjeta, leyenda, tooltip, Ver datos y
// Excel). Solo agrega `etiquetaTotal` al trafico_combo de MOBILIZE del tab
// "flujo" con la forma de produccion (resumenPorSeccion, Fase 131) si todavia
// no lo tiene; nunca pisa uno ya puesto. Otra forma se deja intacta y se
// registra. Solo texto: el calculo no cambia. Idempotente.
function migrarMobilizeFlujoEtiquetaTotal() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE' && p.resumenPorSeccion === true);
  if (!panel) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_etiqueta_total_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  if (Object.prototype.hasOwnProperty.call(panel, 'etiquetaTotal')) return;
  panel.etiquetaTotal = 'Llamadas ingresadas';
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_flujo_etiqueta_total_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_flujo_etiqueta_total_v1', migrarMobilizeFlujoEtiquetaTotal);

// Fase 206 (OK del usuario): lo mismo en Trafico de Llamadas de ORLANT. Solo
// agrega `etiquetaTotal` al trafico_combo de ORLANT del tab "trafico" si
// todavia no lo tiene; nunca pisa uno ya puesto. Sin ese panel, se deja
// intacto y se registra. Solo texto. Idempotente.
function migrarOrlantTraficoEtiquetaTotal() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'trafico');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'ORLANT');
  if (!panel) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_trafico_etiqueta_total_v1: ORLANT no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  if (Object.prototype.hasOwnProperty.call(panel, 'etiquetaTotal')) return;
  panel.etiquetaTotal = 'Llamadas ingresadas';
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'ORLANT');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_orlant_trafico_etiqueta_total_v1 aplicada.');
}
runOnceMigration('dashboards_config_orlant_trafico_etiqueta_total_v1', migrarOrlantTraficoEtiquetaTotal);

// Fase 153 (P3, "OK crear Aurora" del usuario): CLINICA AURORA desde la
// plantilla de cliente (plantillas-cliente.js, Paso 3). Va AL FINAL, despues
// de fase134_borrar_clientes_v1 (que borro la Aurora vieja, sin datos), asi
// en una base nueva esa migracion corre primero y no la vuelve a borrar.
// Solo crea: la ficha en el registro de clientes y su dashboard. Modulos
// Flujo de Llamadas y Flujo de WhatsApp (pestanas como ORLANT) y Calidad,
// TODAS ocultas y sin datos. No crea usuarios, ni permisos, ni plantilla de
// Calidad (su modelo lo entrega el usuario; mientras tanto la pestana sigue
// oculta). Nadie la ve salvo el admin completo: ningun usuario tiene la
// clave cliente_/campana_ de Aurora, y una clave que falta = sin acceso.
// Idempotente: si ya existe la fila (en el registro o en dashboards_config),
// no la toca.
const AURORA = {
  nombre: 'CLINICA AURORA',
  titulo: 'Dashboard Clínica Aurora',
  modulos: ['flujo_llamadas', 'flujo_whatsapp', 'calidad'],
  visibles: [],
};
function crearClinicaAurora() {
  const { generarLayout } = require('./plantillas-cliente');
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  const tx = db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO clientes_registro
         (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
       VALUES (?, ?, 1, ?, ?, NULL, 1, ?, ?)`
    ).run(
      AURORA.nombre,
      maxOrden + 1,
      JSON.stringify(AURORA.modulos),
      JSON.stringify({ sedes: [], asesorVisibleCliente: false, traficoDosHojas: false, especificos: [] }),
      now,
      now
    );
    if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(AURORA.nombre)) {
      const cfg = generarLayout(AURORA);
      db.prepare(
        `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
      ).run(AURORA.nombre, cfg.titulo, JSON.stringify(cfg.secciones), JSON.stringify(cfg.layout), now, now);
    }
  });
  tx();
  if (!config.isTest) console.log('[db] Migracion fase153_crear_clinica_aurora_v1 aplicada.');
}
runOnceMigration('fase153_crear_clinica_aurora_v1', crearClinicaAurora);

// Fase 155 (pedido de Edwin, 19/10): nivel de atencion y tasa de abandono de
// Flujo de Llamadas los calcula el sistema. Las filas ya cargadas guardaban
// el % que traia el archivo; se recalculan una vez con la misma formula que
// usan las cargas nuevas (pctAtencionAbandono). Solo toca esas 2 columnas
// derivadas: ingresadas, contestadas y abandonadas quedan igual.
function recalcularPctAtencionAbandono() {
  const { pctAtencionAbandono } = require('./nivel-servicio-diario');
  const filas = db.prepare('SELECT id, totalLlamadas, contestadas, llamadasAbandonadas FROM calidad_nivel_servicio_diario').all();
  const upd = db.prepare('UPDATE calidad_nivel_servicio_diario SET nivelAtencionPct = ?, tasaAbandonoPct = ? WHERE id = ?');
  db.transaction(() => {
    filas.forEach((f) => {
      const p = pctAtencionAbandono(f.totalLlamadas, f.contestadas, f.llamadasAbandonadas);
      upd.run(p.nivelAtencionPct, p.tasaAbandonoPct, f.id);
    });
  })();
  if (!config.isTest) console.log(`[db] Migracion fase155_pct_atencion_abandono_v1 aplicada (${filas.length} fila(s)).`);
}
runOnceMigration('fase155_pct_atencion_abandono_v1', recalcularPctAtencionAbandono);

// Fase 161: indices para las consultas de datos mas lentas (EXPLAIN QUERY
// PLAN sobre la base sintetica de 12 meses). Todas ya usaban un indice por
// campana, pero tenian que ir a la tabla fila por fila; estos las cubren
// (la consulta se resuelve solo con el indice). Los de una sola columna
// (campana) sirven a "Ultima actualizacion" (WHERE campana = ? ORDER BY id
// DESC LIMIT 1): un indice ya viene ordenado por rowid dentro de cada
// campana, asi que no hace falta ordenar. Solo agregan indices: ningun
// resultado cambia. IF NOT EXISTS: idempotente.
function crearIndicesFase161() {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_agendas_campana_fecha_linea ON agendas(campana, fechaSolicitud, tipoLinea);
    CREATE INDEX IF NOT EXISTS idx_agendas_campana_id ON agendas(campana);
    CREATE INDEX IF NOT EXISTS idx_tipificaciones_campana_canal_tipo ON tipificaciones(campana, canal, tipoInteraccion);
    CREATE INDEX IF NOT EXISTS idx_tipificaciones_campana_id ON tipificaciones(campana);
    CREATE INDEX IF NOT EXISTS idx_llamadas_salida_campana_fecha_tipo_agente ON llamadas_salida(campana, fecha, tipo, agente);
    CREATE INDEX IF NOT EXISTS idx_llamadas_unicas_campana_fecha_tipo ON llamadas_unicas(campana, fecha, tipo);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_tiempos_campana_id ON whatsapp_tiempos(campana);
  `);
  if (!config.isTest) console.log('[db] Migracion fase161_indices_v1 aplicada.');
}
runOnceMigration('fase161_indices_v1', crearIndicesFase161);

// Fase 161: contador de version de los DATOS para la cache de opciones
// (cache-opciones.js). Antes la cache se vaciaba con cualquier escritura,
// incluidos los inicios de sesion (UPDATE users). Ahora cada tabla de datos
// tiene triggers AFTER INSERT/UPDATE/DELETE que suben datos_version.n, asi
// que cualquier escritura de datos invalida, venga de la ruta que venga (o
// de otra conexion); las tablas de abajo no, porque se escriben sin que
// cambie ningun dato que se muestre. Corre en CADA arranque (todo es IF NOT
// EXISTS, idempotente) y al final, despues de todas las migraciones: asi
// cubre tablas nuevas y las que una migracion reconstruya (al reconstruir
// una tabla sus triggers se pierden).
// Fase 331: + encuesta_monitoreo_bloqueos ("la esta calificando otra persona": se renueva
// mientras el formulario esta abierto y no cambia ningun dato que se muestre en cache).
// Lentitud (pedido del usuario, 04/12/2026, punto 1): + las tablas de la app de STA (Gestión STA). Se escriben cada vez que
// una asesora codifica un caso (~300 al día; en las horas pico, una cada 1,5 a 2 minutos) y ninguna respuesta en caché las
// lee (las rutas de STA son no-store y no están en cache-datos ni cache-opciones): antes cada codificación vaciaba la caché
// de todos los tableros. Sus disparadores viejos se quitan al arrancar (DROP TRIGGER IF EXISTS: no toca ningún dato).
// 09/12/2026: + sta_cambios (los números de los casos que cambian, para la lectura parcial de Gestión STA).
// 16/12/2026: + sta_retiros (retirar autorizaciones; tampoco lo lee ninguna respuesta en caché).
// 22/12/2026: + sta_reactivaciones (los retirados que una carga reactivó; igual) y las de Inasistencia y Ordenamiento 3P
// (inaord_*, misma ventana y mismo uso: ninguna respuesta en caché las lee), y las de Gestión correo (correo_*; igual).
// 24/12/2026: + sta_correcciones y sta_correcciones_casos (corregir números de autorización; igual). 29/12/2026: + sta_uniones (unir repetidas; igual).
const TABLAS_STA_SIN_VERSION = ['sta_cargas', 'sta_casos', 'sta_config', 'sta_gestiones', 'sta_cambios', 'sta_retiros', 'sta_reactivaciones', 'sta_correcciones', 'sta_correcciones_casos', 'sta_movimientos', 'sta_uniones'].concat(require('./orlant-inaord').TABLAS, require('./orlant-correo').TABLAS);
const TABLAS_SIN_VERSION_DATOS = ['users', 'historial', 'tokens_revocados', 'schema_migrations', 'seed_demo_marcas', 'datos_version', 'encuesta_monitoreo_bloqueos', 'wolkvox_colas_dia', 'wolkvox_colas_nombres', 'wolkvox_colas_revisadas', 'soporte_correos' /* 31/12/2026: la lista de espera de los avisos por correo; no son datos de tableros */, 'csp_infracciones' /* S8: conteos de la CSP, no son datos de tableros */].concat(TABLAS_STA_SIN_VERSION, require('./inv-estado').TABLAS /* el Inventario no cambia los tableros */);
function asegurarDatosVersion() {
  db.exec('CREATE TABLE IF NOT EXISTS datos_version (id INTEGER PRIMARY KEY CHECK (id = 1), n INTEGER NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO datos_version (id, n) VALUES (1, 0)').run();
  const tablas = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name)
    .filter((t) => /^[a-z0-9_]+$/.test(t) && !TABLAS_SIN_VERSION_DATOS.includes(t));
  db.transaction(() => {
    // Una tabla que pasó a la lista de excluidas (STA, 04/12/2026) pierde los disparadores que ya tenía.
    for (const t of TABLAS_SIN_VERSION_DATOS.filter((x) => /^[a-z0-9_]+$/.test(x))) {
      for (const op of ['insert', 'update', 'delete']) db.exec(`DROP TRIGGER IF EXISTS dv_${t}_${op}`);
    }
    for (const t of tablas) {
      for (const op of ['INSERT', 'UPDATE', 'DELETE']) {
        db.exec(
          `CREATE TRIGGER IF NOT EXISTS dv_${t}_${op.toLowerCase()} AFTER ${op} ON ${t} ` +
            'BEGIN UPDATE datos_version SET n = n + 1 WHERE id = 1; END'
        );
      }
    }
  })();
}
// ORLANT nuevo en caché (15/12/2026): sus datos leen la ocupación (wolkvox_ocupacion y wolkvox_ocupacion_chats), que
// ocupacion.js creaba recién al primer uso. En una base nueva quedaban sin disparadores hasta el siguiente arranque, y una
// carga de ocupación no vaciaba la caché. Se crean aquí (IF NOT EXISTS: en una base que ya las tiene no cambia nada).
require('./ocupacion').asegurarTabla(db);
// «Servicio Inbound» (18/12/2026): el IVR (diagram_1) y el recontacto (apagado) también los lee el ORLANT nuevo: sus tablas,
// con disparadores desde el arranque, para que una corrida de las 7:00 vacíe la caché.
require('./wolkvox-ivr').crearTablas(db);
require('./wolkvox-recontacto').crearTabla(db);
require('./soporte-correo').crearTablas(db); // 31/12/2026: avisos de Soporte por correo (apagados)
asegurarDatosVersion();

// Fase 160 ("OK crear HLM" del usuario): HOSPITAL LA MARIA, un solo cliente,
// igual que Aurora (Fase 153): ficha en el registro de clientes y su
// dashboard desde la plantilla, con Flujo de Llamadas, Flujo de WhatsApp y
// Calidad, todas ocultas y sin datos. Sedes (Sede 33 / Castilla) por definir:
// queda sin sedes. No crea usuarios, permisos ni plantilla de Calidad: nadie
// la ve salvo el admin completo. Va despues de fase134_borrar_clientes_v1
// (que borro la HLM vieja) y de todas las migraciones anteriores, asi en una
// base nueva nada la vuelve a borrar ni a tocar. Idempotente.
const HLM = {
  nombre: 'HOSPITAL LA MARIA',
  titulo: 'Dashboard Hospital La María',
  modulos: ['flujo_llamadas', 'flujo_whatsapp', 'calidad'],
  visibles: [],
};
function crearHospitalLaMaria() {
  const { generarLayout } = require('./plantillas-cliente');
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO clientes_registro
         (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
       VALUES (?, ?, 1, ?, ?, NULL, 1, ?, ?)`
    ).run(
      HLM.nombre,
      maxOrden + 1,
      JSON.stringify(HLM.modulos),
      JSON.stringify({ sedes: [], asesorVisibleCliente: false, traficoDosHojas: false, especificos: [] }),
      now,
      now
    );
    if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(HLM.nombre)) {
      const cfg = generarLayout(HLM);
      db.prepare(
        `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
      ).run(HLM.nombre, cfg.titulo, JSON.stringify(cfg.secciones), JSON.stringify(cfg.layout), now, now);
    }
  })();
  if (!config.isTest) console.log('[db] Migracion fase160_crear_hospital_la_maria_v1 aplicada.');
}
runOnceMigration('fase160_crear_hospital_la_maria_v1', crearHospitalLaMaria);

// Fase 163 (reunion con Edwin, 21/10): la skill es POR CLIENTE. Cada campana
// nombra sus skills como quiere y entre campanas se repiten (ej. "PROGRAMAS
// ESPECIALES"), asi que trafico_skill_mapeo deja de tener skillName como
// clave unica: una fila por (skillName, campana). Las sin asignar
// (campana NULL) siguen siendo una por skill (indice con IFNULL). Se recrea
// la tabla conservando cada fila tal cual (mismo orden: el id dice cual
// mapeo es el mas viejo, el que sigue usando la pantalla de Trafico de
// varios clientes). Idempotente: si ya tiene `id`, no hace nada.
function migrarSkillPorCliente() {
  const cols = db.prepare('PRAGMA table_info(trafico_skill_mapeo)').all().map((c) => c.name);
  if (cols.includes('id')) return;
  db.transaction(() => {
    db.exec(`
      CREATE TABLE trafico_skill_mapeo_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        skillName TEXT NOT NULL,
        campana TEXT,
        sede TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      INSERT INTO trafico_skill_mapeo_new (skillName, campana, sede, createdAt, updatedAt)
        SELECT skillName, campana, sede, createdAt, updatedAt FROM trafico_skill_mapeo ORDER BY createdAt, skillName;
      DROP TABLE trafico_skill_mapeo;
      ALTER TABLE trafico_skill_mapeo_new RENAME TO trafico_skill_mapeo;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_trafico_skill_mapeo_skill_campana
        ON trafico_skill_mapeo(skillName, IFNULL(campana, ''));
    `);
  })();
  // Al recrear la tabla se pierden sus triggers de datos_version (Fase 161).
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase163_skill_por_cliente_v1 aplicada.');
}
runOnceMigration('fase163_skill_por_cliente_v1', migrarSkillPorCliente);

// Fase 168 (reunion con Edwin del 23/10): mapa codigo -> nombre de los skills
// de WhatsApp por cliente (el HistChat nuevo de Wolkvox trae SKILL_ID y no el
// nombre). Crea la tabla y siembra ORLANT; INSERT OR IGNORE, asi una segunda
// corrida (o una edicion de un admin) nunca se pisa.
function crearSkillsWhatsapp() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS skills_whatsapp (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      codigo TEXT NOT NULL,
      nombre TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_skills_whatsapp_campana_codigo ON skills_whatsapp(campana, codigo);
  `);
  const { SEMILLA_ORLANT } = require('./skills-whatsapp');
  const ins = db.prepare('INSERT OR IGNORE INTO skills_whatsapp (campana, codigo, nombre, updatedAt) VALUES (?, ?, ?, ?)');
  const ahora = new Date().toISOString();
  db.transaction(() => { for (const [codigo, nombre] of SEMILLA_ORLANT) ins.run('ORLANT', codigo, nombre, ahora); })();
  // Triggers de datos_version (Fase 161) para la tabla nueva.
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase168_skills_whatsapp_v1 aplicada.');
}
runOnceMigration('fase168_skills_whatsapp_v1', crearSkillsWhatsapp);

// Fase 168 (pedido de Edwin): la pestaña Tipificacion de ORLANT vuelve a
// tener Llamadas y WhatsApp lado a lado (los 2 CDR), sin la tabla de detalle
// de abajo; las tarjetas de salida quedan en la mitad de Llamadas. Defensiva
// (mismo patron que la de la Fase 138): solo cambia el panel si tiene
// EXACTAMENTE la forma de la Fase 138; si no (ya migrado o editado a mano),
// no se toca nada.
function migrarOrlantTipificacionDosCanales() {
  const row = db.prepare("SELECT cliente, layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return; // no existe todavia -> el seed ya la crea con la forma nueva
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'tipificacion');
  if (!tab || !tab.panels || tab.panels.length !== 1) return;
  const p = tab.panels[0];
  const esFase138 = p && p.tipo === 'tipificacion_panel' && p.soloCanal === 'LLAMADAS' && p.mostrarTablaDetalle === true &&
    p.mostrarTarjetasSalida === true && p.mostrarFiltroTipo === true;
  if (!esFase138) {
    if (!config.isTest) console.log('[db] Migracion fase168_orlant_tipificacion_dos_canales_v1: el panel no tiene la forma de la Fase 138 -- se deja intacto.');
    return;
  }
  const target = CONFIGS.find((c) => c.cliente === 'ORLANT');
  const targetTab = target && (target.layout.tabs || []).find((t) => t.key === 'tipificacion');
  if (!targetTab) return;
  tab.panels = JSON.parse(JSON.stringify(targetTab.panels));
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'ORLANT');
  if (!config.isTest) console.log('[db] Migracion fase168_orlant_tipificacion_dos_canales_v1 aplicada.');
}
runOnceMigration('fase168_orlant_tipificacion_dos_canales_v1', migrarOrlantTipificacionDosCanales);

// Fase 170 (pedido de Edwin): linea (3P o General) de cada asesor por mes,
// para repartir la salida calculada del CDR (server/salida-cdr.js). La edita
// un administrador en la pestaña de salida. Solo crea la tabla (vacia).
function crearAsesorLinea() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS asesor_linea (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      mes TEXT NOT NULL,
      agente TEXT NOT NULL,
      linea TEXT NOT NULL CHECK (linea IN ('3P', 'GENERAL')),
      guardadoPorNombre TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_asesor_linea_campana_mes_agente ON asesor_linea(campana, mes, agente);
  `);
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase170_asesor_linea_v1 aplicada.');
}
runOnceMigration('fase170_asesor_linea_v1', crearAsesorLinea);

// Fase 172 (pedido de Edwin): "Calidad: resumen por asesor" de Mobilize.
// 1) La tabla (una fila por cliente + mes + asesor).
// 2) El modulo calidad_resumen en el registro de MOBILIZE (despues de calidad).
// 3) El panel calidad_resumen_panel al inicio de la pestaña Calidad de
//    MOBILIZE. Idempotente: si ya esta, no hace nada; no toca a ORLANT.
function crearCalidadResumen() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS calidad_resumen_asesor (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      mes TEXT NOT NULL,
      agente TEXT NOT NULL,
      monitoreos INTEGER NOT NULL,
      puntaje REAL NOT NULL,
      fallos INTEGER NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_calidad_resumen_campana_mes_agente ON calidad_resumen_asesor(campana, mes, agente);
  `);
  asegurarDatosVersion();
  const reg = db.prepare("SELECT modulos FROM clientes_registro WHERE nombre = 'MOBILIZE'").get();
  if (reg) {
    let modulos = [];
    try { modulos = JSON.parse(reg.modulos) || []; } catch (e) { modulos = []; }
    if (!modulos.includes('calidad_resumen')) {
      const i = modulos.indexOf('calidad');
      modulos.splice(i === -1 ? modulos.length : i + 1, 0, 'calidad_resumen');
      db.prepare("UPDATE clientes_registro SET modulos = ? WHERE nombre = 'MOBILIZE'").run(JSON.stringify(modulos));
    }
  }
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (row) {
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { layout = null; }
    const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
    if (tab && !(tab.panels || []).some((p) => p && p.tipo === 'calidad_resumen_panel')) {
      tab.panels = [{ tipo: 'calidad_resumen_panel', campana: 'MOBILIZE' }].concat(tab.panels || []);
      db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'MOBILIZE'").run(JSON.stringify(layout), new Date().toISOString());
    }
  }
  if (!config.isTest) console.log('[db] Migracion fase172_calidad_resumen_v1 aplicada.');
}
runOnceMigration('fase172_calidad_resumen_v1', crearCalidadResumen);

// Fase 174 (regla confirmada por Edwin): "no conectada" de una llamada de
// salida es por cliente, en el registro (parametros.salidaNoConectada):
// ORLANT = NO_CONTESTAN y BUZON (DESCRIPTION_COD_ACT); MOBILIZE sigue con
// Cliente_no_contesta. Solo agrega el parametro si falta (no pisa uno que un
// administrador ya haya cambiado). Los datos de Tipificacion no se tocan.
const SALIDA_NO_CONECTADA_FASE174 = { ORLANT: ['NO_CONTESTAN', 'BUZON'], MOBILIZE: ['Cliente_no_contesta'] };
function agregarSalidaNoConectada() {
  for (const [nombre, lista] of Object.entries(SALIDA_NO_CONECTADA_FASE174)) {
    const reg = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(nombre);
    if (!reg) continue;
    let parametros = {};
    try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
    if (Array.isArray(parametros.salidaNoConectada)) continue;
    parametros.salidaNoConectada = lista;
    db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(parametros), new Date().toISOString(), nombre);
  }
  if (!config.isTest) console.log('[db] Migracion fase174_salida_no_conectada_v1 aplicada.');
}
runOnceMigration('fase174_salida_no_conectada_v1', agregarSalidaNoConectada);

// Fase 186 (pedido de Edwin, 26/10): linea (General o 3P) de cada asesor POR
// CLIENTE, sin mes, para repartir la salida de Tipificacion (llamadas y
// WhatsApp) en "Salida General" / "Salida 3P" (server/clasificacion-asesores.js).
// La edita un administrador desde Tipificacion. Solo crea la tabla (vacia):
// sin fila = "Sin clasificar".
function crearAsesorClasificacion() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS asesor_clasificacion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      agente TEXT NOT NULL,
      linea TEXT NOT NULL CHECK (linea IN ('3P', 'GENERAL')),
      guardadoPorNombre TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_asesor_clasificacion_campana_agente ON asesor_clasificacion(campana, agente);
  `);
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase186_asesor_clasificacion_v1 aplicada.');
}
runOnceMigration('fase186_asesor_clasificacion_v1', crearAsesorClasificacion);

// Fase 187 (OK de Edwin: una sola clasificacion de asesores). Para ORLANT:
// 1) copia a asesor_clasificacion la linea de cada asesor que tiene UNA sola
//    linea en todos los meses guardados en asesor_linea, sin pisar a los que
//    ya estan clasificados por cliente; los que tienen 3P en un mes y General
//    en otro no se copian (quedan como esten; el inventario los lista);
// 2) enciende parametros.salidaUsaClasificacion en el registro de ORLANT.
// asesor_linea no se toca (lo guardado mes a mes no se pierde). Idempotente.
function activarSalidaUnaClasificacion() {
  const campana = 'ORLANT';
  const reg = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(campana);
  if (!reg) return;
  const porAgente = {};
  db.prepare('SELECT agente, linea FROM asesor_linea WHERE campana = ?').all(campana)
    .forEach((f) => { (porAgente[f.agente] || (porAgente[f.agente] = new Set())).add(f.linea); });
  const ins = db.prepare(
    "INSERT OR IGNORE INTO asesor_clasificacion (campana, agente, linea, guardadoPorNombre, updatedAt) VALUES (?, ?, ?, 'Migración Fase 187', ?)"
  );
  const ahora = new Date().toISOString();
  let copiados = 0;
  let conflictos = 0;
  db.transaction(() => {
    for (const [agente, lineas] of Object.entries(porAgente)) {
      if (lineas.size !== 1) { conflictos++; continue; }
      copiados += ins.run(campana, agente, [...lineas][0], ahora).changes;
    }
    let parametros = {};
    try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
    if (parametros.salidaUsaClasificacion !== true) {
      parametros.salidaUsaClasificacion = true;
      db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(parametros), ahora, campana);
    }
  })();
  if (!config.isTest) console.log(`[db] Migracion fase187_salida_una_clasificacion_v1 aplicada: ${copiados} asesor(es) copiados, ${conflictos} con linea distinta segun el mes (no copiados).`);
}
runOnceMigration('fase187_salida_una_clasificacion_v1', activarSalidaUnaClasificacion);

// Fase 191 (Mobilize, Llamadas Unicas desde las bases de Wolkvox): solo
// AGREGA, nunca borra ni cambia un dato.
// 1) tipificaciones.unicaDia: 1 = primera llamada de ingreso de su (dia,
//    telefono) en el CDR, 0 = repeticion o salida, NULL = cargada antes de
//    esta fase o sin TELEPHONE (ese mes sigue con la carga vieja).
// 2) llamadas_abandonadas: el reporte "Detalle de llamadas abandonadas" de
//    Wolkvox, una fila por (dia, telefono) unico. Igual que llamadas_unicas,
//    NO TIENE columna de telefono (se usa solo en el navegador).
function crearLlamadasUnicasFuentes() {
  const cols = db.prepare('PRAGMA table_info(tipificaciones)').all().map((c) => c.name);
  if (!cols.includes('unicaDia')) db.exec('ALTER TABLE tipificaciones ADD COLUMN unicaDia INTEGER');
  db.exec(`
    CREATE TABLE IF NOT EXISTS llamadas_abandonadas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      skill TEXT NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_llamadas_abandonadas_campana_fecha ON llamadas_abandonadas(campana, fecha);
  `);
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase191_llamadas_unicas_fuentes_v1 aplicada.');
}
runOnceMigration('fase191_llamadas_unicas_fuentes_v1', crearLlamadasUnicasFuentes);

// Fase 194 (Mobilize): reporte de Wolkvox "5. Detalle de las llamadas para
// las no conectadas", una fila por llamada (sin quitar repetidas). Solo crea
// la tabla; igual que las demas de Llamadas Unicas, NO TIENE columna de
// telefono (el navegador nunca lo lee).
function crearLlamadasNoConectadas() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS llamadas_no_conectadas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      agente TEXT NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_llamadas_no_conectadas_campana_fecha ON llamadas_no_conectadas(campana, fecha);
  `);
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase194_llamadas_no_conectadas_v1 aplicada.');
}
runOnceMigration('fase194_llamadas_no_conectadas_v1', crearLlamadasNoConectadas);

// Fase 196 (Mobilize): "Flujo por hora". 1) La tabla (una fila por dia + hora
// + skill; el reporte no trae telefonos). 2) El modulo flujo_hora en el
// registro de MOBILIZE (despues de llamadas_unicas). 3) La pestaña "Flujo por
// hora" despues de Llamadas Unicas. Idempotente; no toca a ORLANT.
function crearFlujoHora() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS flujo_hora (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      hora INTEGER NOT NULL,
      skill TEXT NOT NULL,
      ingresadas INTEGER NOT NULL,
      contestadas INTEGER NOT NULL,
      abandonadas INTEGER NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_flujo_hora_campana_fecha ON flujo_hora(campana, fecha);
  `);
  asegurarDatosVersion();
  const reg = db.prepare("SELECT modulos FROM clientes_registro WHERE nombre = 'MOBILIZE'").get();
  if (reg) {
    let modulos = [];
    try { modulos = JSON.parse(reg.modulos) || []; } catch (e) { modulos = []; }
    if (!modulos.includes('flujo_hora')) {
      const i = modulos.indexOf('llamadas_unicas');
      modulos.splice(i === -1 ? modulos.length : i + 1, 0, 'flujo_hora');
      db.prepare("UPDATE clientes_registro SET modulos = ? WHERE nombre = 'MOBILIZE'").run(JSON.stringify(modulos));
    }
  }
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (row) {
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { layout = null; }
    const tabs = layout && layout.tabs;
    // Solo la forma reconocible de produccion (pestaña 'flujo' con su trafico_combo de MOBILIZE);
    // cualquier otro layout se deja intacto. Va despues de 'llamadas_unicas' (Fase 139: esa va
    // justo despues de Flujo de Llamadas) o, si no esta, despues de 'flujo'.
    const flujo = Array.isArray(tabs) && tabs.find((t) => t && t.key === 'flujo');
    const reconocible = flujo && (flujo.panels || []).some((pp) => pp && pp.tipo === 'trafico_combo' && pp.campana === 'MOBILIZE');
    if (reconocible && !tabs.some((t) => t && t.key === 'flujo_hora')) {
      const lu = tabs.findIndex((t) => t && t.key === 'llamadas_unicas');
      const i = lu !== -1 ? lu : tabs.indexOf(flujo);
      tabs.splice(i + 1, 0, { key: 'flujo_hora', label: 'Flujo por hora', panels: [{ tipo: 'flujo_hora_panel', campana: 'MOBILIZE' }] });
      db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'MOBILIZE'").run(JSON.stringify(layout), new Date().toISOString());
    }
  }
  if (!config.isTest) console.log('[db] Migracion fase196_flujo_hora_v1 aplicada.');
}
runOnceMigration('fase196_flujo_hora_v1', crearFlujoHora);

// Fase 210 (pedido de Edwin, 28/10, solo ORLANT): la base de agendas cruda del
// aplicativo trae el USUARIO que asigna la cita (columna A) y el CODIGO_ENTIDAD
// (columna R), no el nombre del asesor ni la linea. 1) agendas.usuario y
// agendas.codigoEntidad (NULL en las filas del formato anterior, que siguen
// usando su asesor/tipoLinea guardados). 2) agendas_usuarios: usuario ->
// asesor desde una fecha de cambio (NULL = siempre). 3) agendas_codigos_entidad:
// codigo -> 3P/GENERAL. Las 2 listas las edita un administrador desde
// Agendamiento y se cruzan AL CONSULTAR (server/agendas.js). Nunca se siembran
// desde el repo: los nombres reales de asesor no viven en el codigo.
function crearAgendasUsuariosLineas() {
  const cols = db.prepare('PRAGMA table_info(agendas)').all().map((c) => c.name);
  if (!cols.includes('usuario')) db.exec('ALTER TABLE agendas ADD COLUMN usuario TEXT');
  if (!cols.includes('codigoEntidad')) db.exec('ALTER TABLE agendas ADD COLUMN codigoEntidad TEXT');
  db.exec(`
    CREATE TABLE IF NOT EXISTS agendas_usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      usuario TEXT NOT NULL,
      asesor TEXT NOT NULL,
      fechaCambio TEXT,
      guardadoPorNombre TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_agendas_usuarios_unico ON agendas_usuarios(campana, usuario, COALESCE(fechaCambio, ''));
    CREATE TABLE IF NOT EXISTS agendas_codigos_entidad (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      codigo TEXT NOT NULL,
      linea TEXT NOT NULL CHECK (linea IN ('3P', 'GENERAL')),
      guardadoPorNombre TEXT NOT NULL DEFAULT '',
      updatedAt TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_agendas_codigos_entidad_unico ON agendas_codigos_entidad(campana, codigo);
  `);
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase210_agendas_usuarios_lineas_v1 aplicada.');
}
runOnceMigration('fase210_agendas_usuarios_lineas_v1', crearAgendasUsuariosLineas);

// Fase 215: cliente SURA con el tablero "Televentas" (sura-televentas.js).
// Ficha en el registro de clientes (dashboard=1, sin modulos del tablero
// generico; parametros.especificos = ['sura_televentas'] es lo que abre su
// tablero propio) y sus tablas, vacias. No crea usuarios ni permisos: nadie
// la ve salvo el administrador completo hasta que se le asigne el cliente a
// un usuario. Sus tablas se crean arriba, antes de asegurarDatosVersion. Idempotente.
function crearSuraTeleventas() {
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  db.prepare(
    `INSERT OR IGNORE INTO clientes_registro
       (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
     VALUES (?, ?, 1, ?, ?, NULL, 1, ?, ?)`
  ).run(
    'SURA',
    maxOrden + 1,
    JSON.stringify([]),
    JSON.stringify({ sedes: [], asesorVisibleCliente: false, traficoDosHojas: false, especificos: ['sura_televentas'] }),
    now,
    now
  );
  if (!config.isTest) console.log('[db] Migracion fase215_crear_sura_televentas_v1 aplicada.');
}
runOnceMigration('fase215_crear_sura_televentas_v1', crearSuraTeleventas);

// Fase 219 (pedido de Edwin, 30/10): pestaña "Total tráfico" de ORLANT,
// justo despues de "Llamadas y WhatsApp de salida". Solo con la forma
// reconocible de produccion (salida con salida_panel y Efectividad de Citas
// con su panel), como la Fase 196: cualquier otro layout se deja intacto.
// No toca las demas pestañas. Idempotente.
function agregarTotalTraficoOrlant() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tabs = layout && layout.tabs;
  if (!Array.isArray(tabs) || tabs.some((t) => t && t.key === 'total_trafico')) return;
  const tiene = (key, tipo) => tabs.some((t) => t && t.key === key && (t.panels || []).some((p) => p && p.tipo === tipo));
  if (!tiene('salida', 'salida_panel') || !tiene('efectividad', 'efectividad_citas_panel')) return;
  const iSal = tabs.findIndex((t) => t && t.key === 'salida');
  tabs.splice(iSal + 1, 0, require('./plantillas-cliente').TABS_EXTRA.total_trafico.crear('ORLANT'));
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'ORLANT'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase219_total_trafico_v1 aplicada.');
}
runOnceMigration('fase219_total_trafico_v1', agregarTotalTraficoOrlant);

// Fase 220 (pedido del 30/10): en Clinica Aurora se ven Trafico de Llamadas y
// Trafico de WhatsApp desde ya, aunque no tengan datos (cada una muestra su
// aviso de "sin datos"); antes solo aparecian al cargar datos (gdDestaparPorDatos).
// Solo quita `oculta` de esas 2 pestañas de Aurora; nada mas. Idempotente.
function mostrarTraficoAurora() {
  const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(AURORA.nombre);
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  let cambio = false;
  ((layout && layout.tabs) || []).forEach((t) => {
    if (t && (t.key === 'trafico' || t.key === 'trafico_whatsapp') && t.oculta) { delete t.oculta; cambio = true; }
  });
  if (!cambio) return;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), AURORA.nombre);
  if (!config.isTest) console.log('[db] Migracion fase220_aurora_trafico_visible_v1 aplicada.');
}
runOnceMigration('fase220_aurora_trafico_visible_v1', mostrarTraficoAurora);

// Fase 220 (pedido del 30/10): Aurora con "Llamadas y WhatsApp de salida",
// Tipificacion (CDR de llamadas y de WhatsApp) y "Total tráfico", como ORLANT.
//  - registro: modulos tipificacion y salida (en el orden del catalogo) y
//    parametros.salidaUsaClasificacion (reparto General / 3P por asesor; sin
//    clasificar -> "Sin clasificar", cuenta en el Total);
//  - tablero: pestañas Tipificacion y Salida (ocultas; se destapan solas al
//    tener datos) y "Total tráfico" visible despues de Salida (con su aviso de
//    "sin tráfico cargado"). Las pestañas que ya tenia se conservan tal cual.
// La regla de salida de Aurora esta en SALIDA_POR_CLIENTE (tipificaciones.js),
// provisional hasta que Edwin confirme la suya. Idempotente.
function habilitarModulosComoOrlant(perfil, extras, nombreMigracion) {
  const { generarLayout, CATALOGO, TABS_EXTRA } = require('./plantillas-cliente');
  const reg = db.prepare('SELECT modulos, parametros FROM clientes_registro WHERE nombre = ?').get(perfil.nombre);
  if (!reg) return;
  let modulos = [];
  let parametros = {};
  try { modulos = JSON.parse(reg.modulos) || []; } catch (e) { modulos = []; }
  try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
  const activos = new Set([...modulos, ...extras]);
  const nuevos = CATALOGO.map((m) => m.id).filter((id) => activos.has(id));
  modulos.filter((m) => !nuevos.includes(m)).forEach((m) => nuevos.push(m)); // un modulo fuera del catalogo se conserva
  parametros.salidaUsaClasificacion = true;
  const ahora = new Date().toISOString();
  db.transaction(() => {
    db.prepare('UPDATE clientes_registro SET modulos = ?, parametros = ?, updatedAt = ? WHERE nombre = ?')
      .run(JSON.stringify(nuevos), JSON.stringify(parametros), ahora, perfil.nombre);
    const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(perfil.nombre);
    if (!row) return;
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { return; }
    const actuales = new Map(((layout && layout.tabs) || []).map((t) => [t && t.key, t]));
    const plantilla = generarLayout({ nombre: perfil.nombre, titulo: perfil.titulo, modulos: nuevos }).layout.tabs;
    const tabs = plantilla.map((t) => actuales.get(t.key) || t); // las que ya estaban, tal cual
    actuales.forEach((t, k) => { if (k !== 'total_trafico' && !plantilla.some((p) => p.key === k)) tabs.push(t); });
    // "Total tráfico" siempre justo despues de Salida (la que ya estaba, tal cual, o una nueva).
    const tt = actuales.get('total_trafico') || TABS_EXTRA.total_trafico.crear(perfil.nombre);
    const i = tabs.findIndex((t) => t.key === TABS_EXTRA.total_trafico.despuesDe);
    tabs.splice(i === -1 ? tabs.length : i + 1, 0, tt);
    layout.tabs = tabs;
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), ahora, perfil.nombre);
  })();
  // SKILL_ID 0 del HistChat = WhatsApp de salida (igual que la semilla de ORLANT): sin
  // esto la carga avisaria "Skill 0". Los demas codigos los pone el administrador.
  db.prepare("INSERT OR IGNORE INTO skills_whatsapp (campana, codigo, nombre, updatedAt) VALUES (?, '0', 'WHATSAPP DE SALIDA', ?)").run(perfil.nombre, ahora);
  if (!config.isTest) console.log(`[db] Migracion ${nombreMigracion} aplicada.`);
}
// Fase 229: el cuerpo de arriba (igual al de la Fase 220) se reusa para HLM.
function habilitarSalidaAurora() { habilitarModulosComoOrlant(AURORA, ['tipificacion', 'salida'], 'fase220_aurora_salida_v1'); }
runOnceMigration('fase220_aurora_salida_v1', habilitarSalidaAurora);

// Fase 218: logo nuevo de ORLANT (original de Edwin, sin la linea pequena de
// texto; 28 px en escritorio y 22 en el celular). Solo cambia la columna logo
// de ORLANT; si ORLANT no existe, no hace nada. Idempotente.
function actualizarLogoOrlant() {
  const logo = clientesRegistro.REGISTRO_INICIAL.find((c) => c.nombre === 'ORLANT').logo;
  db.prepare("UPDATE clientes_registro SET logo = ?, updatedAt = ? WHERE nombre = 'ORLANT'").run(JSON.stringify(logo), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase218_logo_orlant_v1 aplicada.');
}
runOnceMigration('fase218_logo_orlant_v1', actualizarLogoOrlant);

// Fase 227 (pedido de Edwin, reunion 03/11, solo MOBILIZE): el resumen de
// Flujo de Llamadas muestra Nivel de servicio, Tasa de abandono y Eficacia
// despues de "Llamadas contestadas". En el trafico_combo de MOBILIZE (tab
// "flujo") quita `resumenOcultar` y pone `resumenOrden` + `eficaciaEnResumen`.
// Solo con la forma de produccion (resumenPorSeccion y resumenOcultar =
// tasaAbandono + nivelServicio); cualquier otra se deja intacta y se
// registra. Ningun otro cliente ni panel se toca. Idempotente.
const MOBILIZE_RESUMEN_ORDEN = ['total', 'contestadas', 'nivelServicio', 'tasaAbandono', 'eficacia', 'abandonadas', 'nivelAtencion'];
function migrarMobilizeResumenTarjetas() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  if (panel && Array.isArray(panel.resumenOrden)) return;
  const ocultar = panel && Array.isArray(panel.resumenOcultar) ? panel.resumenOcultar.slice().sort().join(',') : null;
  if (!panel || panel.resumenPorSeccion !== true || ocultar !== 'nivelServicio,tasaAbandono') {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_tarjetas_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  delete panel.resumenOcultar;
  panel.resumenOrden = MOBILIZE_RESUMEN_ORDEN.slice();
  panel.eficaciaEnResumen = true;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_tarjetas_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_resumen_tarjetas_v1', migrarMobilizeResumenTarjetas);

// Fase 231 (pedido de Edwin, reunion 04/11, solo MOBILIZE): en la fila del
// resumen de Flujo de Llamadas cada tarjeta muestra solo la cifra y el titulo.
// Pone `resumenSoloTitulos: true` en el trafico_combo de MOBILIZE (tab
// "flujo"), solo si tiene la forma de la Fase 227 (resumenOrden); cualquier
// otra se deja intacta y se registra. Para devolver los textos basta con
// quitar la opcion. Ningun otro cliente ni panel se toca. Idempotente.
function migrarMobilizeResumenSoloTitulos() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  if (panel && panel.resumenSoloTitulos !== undefined) return;
  if (!panel || !Array.isArray(panel.resumenOrden)) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_solo_titulos_v1: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  panel.resumenSoloTitulos = true;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_solo_titulos_v1 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_resumen_solo_titulos_v1', migrarMobilizeResumenSoloTitulos);

// Fase 248 (pedido del usuario, 04/11): Flujo de Llamadas de MOBILIZE con el
// mismo orden de tarjetas que ORLANT (Fase 246) y al final Eficacia (FCR sigue
// despues, la agrega encuesta.js). Solo cambia `resumenOrden` del
// trafico_combo de MOBILIZE (tab "flujo") si es EXACTAMENTE el de la Fase 227;
// ya con el nuevo no hace nada; cualquier otro se deja intacto y se registra.
// Ninguna cifra, texto, sub-pestaña ni otro cliente cambia. Idempotente.
const MOBILIZE_RESUMEN_ORDEN_V2 = ['total', 'contestadas', 'abandonadas', 'nivelServicio', 'nivelAtencion', 'tasaAbandono', 'eficacia'];
function migrarMobilizeResumenOrdenComoOrlant() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = (layout.tabs || []).find((t) => t && t.key === 'flujo');
  const panel = tab && (tab.panels || []).find((p) => p && p.tipo === 'trafico_combo' && p.campana === 'MOBILIZE');
  const actual = panel && Array.isArray(panel.resumenOrden) ? panel.resumenOrden.join(',') : null;
  if (actual === MOBILIZE_RESUMEN_ORDEN_V2.join(',')) return;
  if (actual !== MOBILIZE_RESUMEN_ORDEN.join(',')) {
    if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_orden_v2: MOBILIZE no tiene la forma esperada -- se deja intacto, revisar a mano.');
    return;
  }
  panel.resumenOrden = MOBILIZE_RESUMEN_ORDEN_V2.slice();
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'MOBILIZE');
  if (!config.isTest) console.log('[db] Migracion dashboards_config_mobilize_resumen_orden_v2 aplicada.');
}
runOnceMigration('dashboards_config_mobilize_resumen_orden_v2', migrarMobilizeResumenOrdenComoOrlant);

// Fase 229 (OK del usuario, 03/11): Hospital La Maria como ORLANT, igual que
// Aurora en la Fase 220: Tipificacion (CDR de llamadas y WhatsApp), "Llamadas y
// WhatsApp de salida" (del CDR, regla de ORLANT PROVISIONAL en
// SALIDA_POR_CLIENTE hasta que Edwin confirme), "Total tráfico" despues de
// Salida y WhatsApp por rangos de tiempo (sub-vista de Trafico de WhatsApp).
// Tipificacion y Salida quedan ocultas y se destapan solas al tener datos; las
// pestañas que ya tenia se conservan tal cual. Modulos de salud y Calidad: no
// (esperan a Edwin). Skill 0 de WhatsApp = salida. Idempotente.
function habilitarHospitalLaMariaComoOrlant() {
  habilitarModulosComoOrlant(HLM, ['tipificacion', 'salida', 'whatsapp_tiempos'], 'fase229_hlm_como_orlant_v1');
}
runOnceMigration('fase229_hlm_como_orlant_v1', habilitarHospitalLaMariaComoOrlant);

// Fase 230 (OK del usuario, 03/11): Clinica Aurora con WhatsApp por rangos de
// tiempo (sub-vista de Trafico de WhatsApp), como ORLANT y HLM. Solo agrega el
// modulo whatsapp_tiempos al registro; las pestañas, la regla de salida y lo
// demas quedan igual (el mismo cuerpo de la Fase 220 conserva todo lo que ya
// tenia). Mientras no se carguen tiempos por rango, Nivel de Servicio de
// WhatsApp sigue mostrando la grafica mensual (Fase 229). Idempotente.
function habilitarWhatsappTiemposAurora() {
  habilitarModulosComoOrlant(AURORA, ['whatsapp_tiempos'], 'fase230_aurora_whatsapp_tiempos_v1');
}
runOnceMigration('fase230_aurora_whatsapp_tiempos_v1', habilitarWhatsappTiemposAurora);

// Fase 237 (plan de Calidad, docs/calidad-plan-edwin-nov.md, sec. 3 y 4):
// base para VARIAS plantillas por cliente. calidad_plantillas tenia
// UNIQUE(campana); se recrea sin ese UNIQUE, CONSERVANDO cada fila con su
// mismo id, y con 2 columnas nuevas: `nombre` (el de hoy = la campana) y
// `principal` (1 = la que se usa cuando no se elige otra; una por campana,
// indice unico parcial). monitoreos gana `plantillaId` (NULL en los viejos =
// la principal de su campana, que es la misma de siempre). No borra datos:
// mismo patron que fase163_skill_por_cliente_v1 (tabla nueva, copia, rename).
// Idempotente (runOnceMigration + comprobacion de la columna).
function migrarCalidadPlantillasVarias() {
  const cols = db.prepare('PRAGMA table_info(calidad_plantillas)').all().map((c) => c.name);
  db.transaction(() => {
    if (!cols.includes('principal')) {
      db.exec(`
        CREATE TABLE calidad_plantillas_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          campana TEXT NOT NULL,
          nombre TEXT NOT NULL DEFAULT '',
          principal INTEGER NOT NULL DEFAULT 0,
          engine TEXT NOT NULL DEFAULT 'standard',
          items TEXT NOT NULL,
          activo INTEGER NOT NULL DEFAULT 1,
          updatedAt TEXT NOT NULL
        );
        INSERT INTO calidad_plantillas_new (id, campana, nombre, principal, engine, items, activo, updatedAt)
          SELECT id, campana, campana, 1, engine, items, activo, updatedAt FROM calidad_plantillas ORDER BY id;
        DROP TABLE calidad_plantillas;
        ALTER TABLE calidad_plantillas_new RENAME TO calidad_plantillas;
      `);
    }
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_calidad_plantillas_principal ON calidad_plantillas(campana) WHERE principal = 1;
      CREATE INDEX IF NOT EXISTS idx_calidad_plantillas_campana_activo ON calidad_plantillas(campana, activo);
    `);
    const colsMon = db.prepare('PRAGMA table_info(monitoreos)').all().map((c) => c.name);
    if (!colsMon.includes('plantillaId')) db.exec('ALTER TABLE monitoreos ADD COLUMN plantillaId INTEGER');
  })();
  // Al recrear la tabla se pierden sus triggers de datos_version (Fase 161).
  asegurarDatosVersion();
  if (!config.isTest) console.log('[db] Migracion fase237_calidad_plantillas_varias_v1 aplicada.');
}
runOnceMigration('fase237_calidad_plantillas_varias_v1', migrarCalidadPlantillasVarias);

// Fase 252 (plan de Calidad C2, pedido de Edwin 04/11): columnas NUEVAS y
// opcionales, sin tocar ninguna fila existente (ALTER TABLE ADD COLUMN):
//  - calidad_plantillas.campos (JSON [{k, etiqueta}] de la lista cerrada de
//    calidad-campos.js; NULL = formulario de siempre), .version (1 = la de
//    siempre) y .completoObligatorio (0 = como hoy; 1 = no se guarda un
//    monitoreo con items sin calificar, regla del HTML de Edwin).
//  - monitoreos.extras (JSON de los campos nuevos: placa, tipo de llamada,
//    ID de agente, motivo), .origen ('manual' hoy; 'nps' queda preparado para
//    la auditoria desde la Encuesta, sin construir) y .encuestaId (referencia
//    opcional a la encuesta, NULL hoy). Idempotente.
function migrarCalidadCamposPorPlantilla() {
  const colsPl = db.prepare('PRAGMA table_info(calidad_plantillas)').all().map((c) => c.name);
  const colsMon = db.prepare('PRAGMA table_info(monitoreos)').all().map((c) => c.name);
  db.transaction(() => {
    if (!colsPl.includes('campos')) db.exec('ALTER TABLE calidad_plantillas ADD COLUMN campos TEXT');
    if (!colsPl.includes('version')) db.exec('ALTER TABLE calidad_plantillas ADD COLUMN version INTEGER NOT NULL DEFAULT 1');
    if (!colsPl.includes('completoObligatorio')) db.exec('ALTER TABLE calidad_plantillas ADD COLUMN completoObligatorio INTEGER NOT NULL DEFAULT 0');
    if (!colsMon.includes('extras')) db.exec('ALTER TABLE monitoreos ADD COLUMN extras TEXT');
    if (!colsMon.includes('origen')) db.exec("ALTER TABLE monitoreos ADD COLUMN origen TEXT NOT NULL DEFAULT 'manual'");
    if (!colsMon.includes('encuestaId')) db.exec('ALTER TABLE monitoreos ADD COLUMN encuestaId INTEGER');
  })();
  if (!config.isTest) console.log('[db] Migracion fase252_calidad_campos_v1 aplicada.');
}
runOnceMigration('fase252_calidad_campos_v1', migrarCalidadCamposPorPlantilla);

// Fase 253 (plan de Calidad B2: importador y versiones de plantilla). Columna
// NUEVA y opcional, sin tocar filas: calidad_plantillas.familiaId = id de la
// primera version de la plantilla (NULL = la fila es su propia familia, como
// todas las de hoy). El permiso por plantilla (plantilla_<id>) usa ese id de
// familia, asi que una version nueva no le quita el acceso a nadie.
function migrarCalidadPlantillasFamilia() {
  const cols = db.prepare('PRAGMA table_info(calidad_plantillas)').all().map((c) => c.name);
  if (!cols.includes('familiaId')) db.exec('ALTER TABLE calidad_plantillas ADD COLUMN familiaId INTEGER');
  if (!config.isTest) console.log('[db] Migracion fase253_calidad_plantillas_familia_v1 aplicada.');
}
runOnceMigration('fase253_calidad_plantillas_familia_v1', migrarCalidadPlantillasFamilia);

// Fase 256 (plan de Calidad B5): panel "calidad_monitoreos_panel" al final de
// la pestaña Calidad de MOBILIZE (resultado de los monitoreos, items mas
// afectados y llamadas con fallas). Idempotente: si ya esta, no hace nada.
// Sin monitoreos el panel no se dibuja, asi que Mobilize se ve igual hasta
// que haya. No toca a ORLANT, Aurora, HLM ni SURA.
function migrarMobilizeCalidadMonitoreosPanel() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'MOBILIZE'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
  if (!tab || (tab.panels || []).some((p) => p && p.tipo === 'calidad_monitoreos_panel')) return;
  tab.panels = (tab.panels || []).concat([{ tipo: 'calidad_monitoreos_panel', campana: 'MOBILIZE' }]);
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'MOBILIZE'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase256_mobilize_calidad_monitoreos_panel_v1 aplicada.');
}
runOnceMigration('fase256_mobilize_calidad_monitoreos_panel_v1', migrarMobilizeCalidadMonitoreosPanel);

// Fase 259 (pedido de Edwin, reunion 05/11): "Agendas por usuaria" de Clinica
// Aurora. 1) Tabla de conteos AGREGADOS del reporte de citas de la clinica
// (ningun dato de paciente: los arma el navegador). 2) Modulo agendas_usuaria
// en el registro de Aurora y su pestaña (oculta; se destapa sola al tener
// datos), con el mismo cuerpo de las Fases 220/230 (lo que ya tenia queda
// tal cual). Los nombres de las asesoras NO van aqui: se registran como alias
// por la interfaz (alias_asesores). Idempotente; no toca otro cliente.
function crearAgendasUsuariaAurora() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agendas_usuaria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      mes TEXT NOT NULL,
      dia TEXT NOT NULL DEFAULT '',
      sede TEXT NOT NULL,
      usuario TEXT NOT NULL,
      canal TEXT NOT NULL,
      tipoCita TEXT NOT NULL,
      tipoPaciente TEXT NOT NULL,
      rol TEXT NOT NULL,
      n INTEGER NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      cargadoPorNombre TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_agendas_usuaria_campana_mes ON agendas_usuaria(campana, mes);
  `);
  asegurarDatosVersion();
  habilitarModulosComoOrlant(AURORA, ['agendas_usuaria'], 'fase259_aurora_agendas_usuaria_v1');
}
runOnceMigration('fase259_aurora_agendas_usuaria_v1', crearAgendasUsuariaAurora);

// Fase 262 (Calidad de Aurora y HLM, entrega 09/11): el panel "Resultado de los
// monitoreos" al final de la pestaña Calidad de CLINICA AURORA y HOSPITAL LA
// MARIA (como Mobilize, Fase 256). La pestaña sigue oculta: se destapa sola al
// tener monitoreos. Sin monitoreos el panel no se dibuja. Idempotente; ORLANT,
// MOBILIZE y SURA no se tocan.
function agregarMonitoreosPanelAuroraHlm() {
  for (const cliente of ['CLINICA AURORA', 'HOSPITAL LA MARIA']) {
    const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(cliente);
    if (!row) continue;
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { continue; }
    const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
    if (!tab || (tab.panels || []).some((p) => p && p.tipo === 'calidad_monitoreos_panel')) continue;
    tab.panels = (tab.panels || []).concat([{ tipo: 'calidad_monitoreos_panel', campana: cliente }]);
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), cliente);
  }
  if (!config.isTest) console.log('[db] Migracion fase262_calidad_monitoreos_aurora_hlm_v1 aplicada.');
}
runOnceMigration('fase262_calidad_monitoreos_aurora_hlm_v1', agregarMonitoreosPanelAuroraHlm);

// Fase 265 (pedido de Edwin, 05/11): "Agendas por usuaria" con 3 vistas (por
// mes, por especialidad, por asesor) y filtros por fecha de solicitud y fecha
// de cita. 1) Columnas NUEVAS en agendas_usuaria (ADD COLUMN, sin tocar filas:
// las de la Fase 259 quedan con '' y se reemplazan al recargar el mes).
// 2) La pestaña de Aurora pasa de 1 panel a los 3 con sub-pestañas, SOLO si
// tiene la forma de la Fase 259 (un solo panel agendas_usuaria_panel); otra
// forma se deja y se registra. Idempotente; no toca otro cliente.
function migrarAgendasUsuariaVistas() {
  const cols = db.prepare('PRAGMA table_info(agendas_usuaria)').all().map((c) => c.name);
  db.transaction(() => {
    if (!cols.includes('fechaCita')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN fechaCita TEXT NOT NULL DEFAULT ''");
    if (!cols.includes('fechaSolicitud')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN fechaSolicitud TEXT NOT NULL DEFAULT ''");
    if (!cols.includes('especialidad')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN especialidad TEXT NOT NULL DEFAULT ''");
  })();
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'CLINICA AURORA'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'agendas_usuaria');
  if (!tab) return;
  const panels = tab.panels || [];
  if (panels.length !== 1 || panels[0].tipo !== 'agendas_usuaria_panel' || panels[0].vista) {
    if (!config.isTest) console.log('[db] Migracion fase265_agendas_usuaria_vistas_v1: la pestaña no tiene la forma esperada -- se deja intacta.');
    return;
  }
  const GENERADORES_AGENDAS_USUARIA = require('./plantillas-cliente').AGENDAS_USUARIA_VISTAS;
  tab.panels = GENERADORES_AGENDAS_USUARIA.map(([vista, titulo]) => ({ tipo: 'agendas_usuaria_panel', campana: 'CLINICA AURORA', vista, titulo }));
  tab.subtabs = GENERADORES_AGENDAS_USUARIA.map(([key, label], i) => ({ key, label, indices: [i] }));
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'CLINICA AURORA'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase265_agendas_usuaria_vistas_v1 aplicada.');
}
runOnceMigration('fase265_agendas_usuaria_vistas_v1', migrarAgendasUsuariaVistas);

// Fase 301 (09/11): "Agendas por usuaria" de Aurora recibe hasta 3 bases por mes.
// Columna NUEVA `base` (de que base vino cada fila; '' = cargada antes, sin base).
// ADD COLUMN: no cambia ni borra ninguna fila. Solo la tabla agendas_usuaria
// (Aurora); ningun otro cliente. Idempotente.
function agregarBaseAgendasUsuaria() {
  const cols = db.prepare('PRAGMA table_info(agendas_usuaria)').all().map((c) => c.name);
  if (!cols.length) return;
  if (!cols.includes('base')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN base TEXT NOT NULL DEFAULT ''");
  if (!config.isTest) console.log('[db] Migracion fase301_agendas_usuaria_base_v1 aplicada.');
}
runOnceMigration('fase301_agendas_usuaria_base_v1', agregarBaseAgendasUsuaria);

// Fase 302 (10/11): «Agendas» de Aurora con las 3 bases reales. 1) Columnas NUEVAS
// entidad y prof en agendas_usuaria (ADD COLUMN, no toca filas). 2) La pestaña
// «Agendas por usuaria» pasa a «Agendas», una sola vista (filtros + 2 graficas),
// SOLO si tiene la forma de la Fase 265 (sus 3 paneles); otra forma se deja
// intacta. Solo CLINICA AURORA. Idempotente.
function agendasTresBasesAurora() {
  const cols = db.prepare('PRAGMA table_info(agendas_usuaria)').all().map((c) => c.name);
  if (cols.length) {
    db.transaction(() => {
      if (!cols.includes('entidad')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN entidad TEXT NOT NULL DEFAULT ''");
      if (!cols.includes('prof')) db.exec("ALTER TABLE agendas_usuaria ADD COLUMN prof TEXT NOT NULL DEFAULT ''");
    })();
  }
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'CLINICA AURORA'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'agendas_usuaria');
  if (!tab) return;
  const vistas = (tab.panels || []).map((p) => p && p.tipo === 'agendas_usuaria_panel' ? p.vista : null);
  if (vistas.join(',') !== 'mes,especialidad,asesor') {
    if (!config.isTest) console.log('[db] Migracion fase302_agendas_tres_bases_v1: la pestaña no tiene la forma esperada -- se deja intacta.');
    return;
  }
  tab.label = 'Agendas';
  tab.panels = [{ tipo: 'agendas_usuaria_panel', campana: 'CLINICA AURORA', vista: 'agendas', titulo: 'Agendas' }];
  delete tab.subtabs;
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'CLINICA AURORA'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase302_agendas_tres_bases_v1 aplicada.');
}
runOnceMigration('fase302_agendas_tres_bases_v1', agendasTresBasesAurora);

// Fase 306 (10/11): Clinica Aurora -- pestañas «Inasistencia» y «Encuestas» con
// sus bases (tablas nuevas aurora_inasistencia y aurora_encuestas, solo conteos).
// Solo Aurora; ningun otro cliente. Idempotente.
function auroraInasistenciaEncuestas() {
  require('./aurora-bases').crearTablas(db);
  habilitarModulosComoOrlant(AURORA, ['inasistencia_au', 'encuestas_au'], 'fase306_aurora_inasistencia_encuestas_v1');
}
runOnceMigration('fase306_aurora_inasistencia_encuestas_v1', auroraInasistenciaEncuestas);

// Fase 311 (10/11): Clinica Aurora -- pestaña «Gestión líneas internas» (Wolkvox
// interno de la clinica), APARTE de las de siempre: tablas nuevas, 3 modulos de
// carga (flujo_li, cdr_li, whatsapp_li) y la pestaña al FINAL. A diferencia de
// habilitarModulosComoOrlant, no regenera el layout: las pestañas que ya estaban
// quedan exactamente igual (mismo orden, mismo contenido). Solo Aurora. Idempotente.
function auroraLineasInternas() {
  require('./aurora-bases').crearTablasLineasInternas(db);
  const MODS = ['flujo_li', 'cdr_li', 'whatsapp_li'];
  const reg = db.prepare('SELECT modulos FROM clientes_registro WHERE nombre = ?').get(AURORA.nombre);
  if (!reg) return;
  let modulos = [];
  try { modulos = JSON.parse(reg.modulos) || []; } catch (e) { modulos = []; }
  const ahora = new Date().toISOString();
  db.transaction(() => {
    MODS.forEach((m) => { if (!modulos.includes(m)) modulos.push(m); });
    db.prepare('UPDATE clientes_registro SET modulos = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(modulos), ahora, AURORA.nombre);
    const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(AURORA.nombre);
    if (!row) return;
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { return; }
    if (!layout || !Array.isArray(layout.tabs)) return;
    if (layout.tabs.some((t) => t && t.key === 'lineas_internas')) return;
    layout.tabs.push(require('./plantillas-cliente').lineasInternasTab(AURORA.nombre));
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), ahora, AURORA.nombre);
  })();
  if (!config.isTest) console.log('[db] Migracion fase311_aurora_lineas_internas_v1 aplicada.');
}
runOnceMigration('fase311_aurora_lineas_internas_v1', auroraLineasInternas);
// Pedido de Edwin (04/12/2026): la lista de líneas internas (en la base, nunca en el código) y la columna `fecha` del CDR
// y del WhatsApp de líneas internas (la API reemplaza día por día; una carga manual, por mes, queda con `fecha` NULL).
// Idempotente y sin borrar nada: corre en cada arranque.
require('./wolkvox-lineas-internas').asegurarTablas(db);

// Fase 317 (pedido del supervisor, 10/11): la cuenta cliente de Clinica Aurora ve los
// nombres reales en Agendas («Usuario que registra»). Opcion por modulo del registro
// (parametros.asesorVisibleClienteModulos, clientes-registro.js); las demas pestañas de
// Aurora siguen sin nombres. Solo toca parametros de Aurora. Idempotente.
function agendasNombresClienteAurora() {
  const reg = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(AURORA.nombre);
  if (!reg) return;
  let parametros = {};
  try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
  const lista = Array.isArray(parametros.asesorVisibleClienteModulos) ? parametros.asesorVisibleClienteModulos : [];
  if (lista.includes('agendas_usuaria')) return;
  parametros.asesorVisibleClienteModulos = lista.concat(['agendas_usuaria']);
  db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(parametros), new Date().toISOString(), AURORA.nombre);
  if (!config.isTest) console.log('[db] Migracion fase317_agendas_nombres_cliente_aurora_v1 aplicada.');
}
runOnceMigration('fase317_agendas_nombres_cliente_aurora_v1', agendasNombresClienteAurora);

// Fase 320 (Edwin, reunion 10/11): el flujo de «Gestión líneas internas» es de WhatsApp de
// entrada, no de llamadas. Solo cambia el titulo de ESE panel en el layout de Aurora (si
// sigue con el titulo de la Fase 311); nada mas. Idempotente.
function tituloFlujoLineasInternas() {
  const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(AURORA.nombre);
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  let cambio = false;
  ((layout && layout.tabs) || []).forEach((t) => (t.panels || []).forEach((p) => {
    if (p.tipo === 'aurora_li_flujo_panel' && p.titulo === 'Flujo de llamadas') { p.titulo = 'Flujo WhatsApp de entrada'; cambio = true; }
  }));
  if (!cambio) return;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), AURORA.nombre);
  if (!config.isTest) console.log('[db] Migracion fase320_titulo_flujo_li_v1 aplicada.');
}
runOnceMigration('fase320_titulo_flujo_li_v1', tituloFlujoLineasInternas);

// Fase 321 (pedido del usuario, 10/11): SURA con el modulo de Calidad en el registro, para
// que sus asesores tengan usuario ASESOR (la pantalla de Usuarios ofrece las campañas con
// Calidad) y vean «Mis resultados» (solo sus monitoreos). Solo agrega 'calidad' a los
// modulos de SURA: no toca su tablero Televentas, ni el layout, ni plantillas ni monitoreos.
// Para calificar, el administrador importa la plantilla de SURA en Calidad › Plantillas.
function suraModuloCalidad() {
  const reg = db.prepare("SELECT modulos FROM clientes_registro WHERE nombre = 'SURA'").get();
  if (!reg) return;
  let modulos = [];
  try { modulos = JSON.parse(reg.modulos) || []; } catch (e) { modulos = []; }
  if (modulos.includes('calidad')) return;
  modulos.push('calidad');
  db.prepare("UPDATE clientes_registro SET modulos = ?, updatedAt = ? WHERE nombre = 'SURA'").run(JSON.stringify(modulos), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion fase321_sura_modulo_calidad_v1 aplicada.');
}
runOnceMigration('fase321_sura_modulo_calidad_v1', suraModuloCalidad);

// Fase 307 (pedido del supervisor, 10/11): Calidad de ORLANT como Mobilize para
// que los lideres evaluen. Decision del usuario: se CONSERVA lo que ORLANT ya
// muestra (indicadores, torta y barras de la base de Cargar datos) y se agrega
// al final «Resultado de los monitoreos» (calidad_monitoreos_panel, el mismo de
// Mobilize). Sin monitoreos el panel no se dibuja: ORLANT se ve igual que hoy.
// Solo ORLANT; ningun dato se borra. Idempotente.
function orlantCalidadMonitoreos() {
  const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
  if (!tab || !Array.isArray(tab.panels) || tab.panels.some((p) => p && p.tipo === 'calidad_monitoreos_panel')) return;
  // Solo sobre la forma reconocible (indicadores + torta); una pestaña distinta se deja.
  const tipos = tab.panels.map((p) => p && p.tipo);
  if (!tipos.includes('calidad_kpis') || !tipos.includes('calidad_pie')) return;
  tab.panels = tab.panels.concat([{ tipo: 'calidad_monitoreos_panel', campana: 'ORLANT' }]);
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'ORLANT');
  if (!config.isTest) console.log('[db] Migracion fase307_orlant_calidad_monitoreos_v1 aplicada.');
}
runOnceMigration('fase307_orlant_calidad_monitoreos_v1', orlantCalidadMonitoreos);

// Fase 269 (pedido de Edwin, 05/11): en MOBILIZE, CLINICA AURORA y HOSPITAL
// LA MARIA la pestaña Calidad queda solo con "Resultado de los monitoreos"
// (calidad_monitoreos_panel). Se quitan de la pantalla el resumen subido en
// Cargar datos (calidad_resumen_panel), los indicadores, la torta y las barras
// -- NINGUN dato se borra (calidad_resumen y monitoreos quedan intactos).
// Solo si la pestaña ya tiene el panel de monitoreos; si no, se deja y se
// registra. ORLANT no se toca. Idempotente.
function calidadSoloMonitoreos() {
  for (const cliente of ['MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA']) {
    const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(cliente);
    if (!row) continue;
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { continue; }
    const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
    if (!tab || !Array.isArray(tab.panels)) continue;
    const mon = tab.panels.find((p) => p && p.tipo === 'calidad_monitoreos_panel');
    if (!mon) {
      if (!config.isTest) console.log('[db] Migracion fase269_calidad_solo_monitoreos_v1: ' + cliente + ' sin panel de monitoreos -- se deja intacta.');
      continue;
    }
    // Solo salen los 4 paneles de antes; cualquier otro panel se queda.
    const QUITAR = ['calidad_resumen_panel', 'calidad_kpis', 'calidad_pie', 'calidad_bar_asesores'];
    const quedan = tab.panels.filter((p) => !(p && QUITAR.includes(p.tipo)));
    if (quedan.length === tab.panels.length) continue;
    tab.panels = quedan;
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), cliente);
  }
  if (!config.isTest) console.log('[db] Migracion fase269_calidad_solo_monitoreos_v1 aplicada.');
}
runOnceMigration('fase269_calidad_solo_monitoreos_v1', calidadSoloMonitoreos);

// Fase 284 (pedido de Edwin, 06/11): pestaña «Errores» (errores de agendamiento).
// 1) Tablas errores_agendamiento y errores_plan_accion (server/errores.js; ningun
// dato de paciente). 2) Modulo `errores` en el registro de CLINICA AURORA y su
// pestaña justo despues de «Agendas por usuaria» (orden del catalogo), visible
// aunque no haya errores. Lo que Aurora ya tenia queda tal cual. Otro cliente se
// activa despues con el mismo modulo. Idempotente; no toca otro cliente.
function crearErroresAurora() {
  require('./errores').crearTablas(db);
  asegurarDatosVersion();
  habilitarModulosComoOrlant(AURORA, ['errores'], 'fase284_aurora_errores_v1');
}
runOnceMigration('fase284_aurora_errores_v1', crearErroresAurora);

// Fase 285: logo de CLINICA AURORA en su encabezado (como ORLANT, Fase 218). Solo cambia
// la columna logo de Aurora; si Aurora no existe, no hace nada. Idempotente.
function actualizarLogoAurora() {
  db.prepare('UPDATE clientes_registro SET logo = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(clientesRegistro.LOGO_AURORA), new Date().toISOString(), AURORA.nombre);
  if (!config.isTest) console.log('[db] Migracion fase285_logo_aurora_v1 aplicada.');
}
runOnceMigration('fase285_logo_aurora_v1', actualizarLogoAurora);

// Fase 287 (revision del 07/11, #5): el cliente de Clinica Aurora y de Hospital La
// Maria no recibe nombres de asesor (parametro asesorOcultoCliente del registro; ver
// privacidad-cliente.js). Solo toca la columna parametros de esos 2 clientes.
function marcarAsesorOcultoCliente() {
  const ahora = new Date().toISOString();
  for (const nombre of ['CLINICA AURORA', 'HOSPITAL LA MARIA']) {
    const reg = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(nombre);
    if (!reg) continue;
    let parametros = {};
    try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
    if (parametros.asesorOcultoCliente === true) continue;
    parametros.asesorOcultoCliente = true;
    db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(parametros), ahora, nombre);
  }
  if (!config.isTest) console.log('[db] Migracion fase287_asesor_oculto_cliente_v1 aplicada.');
}
runOnceMigration('fase287_asesor_oculto_cliente_v1', marcarAsesorOcultoCliente);

// Fase 331 (pedido del supervisor, Mobilize): "Calidad de encuestas" -- las
// llamadas con la encuesta mal calificada se escuchan y califican en Calidad.
// Solo cosas NUEVAS (ningun monitoreo, plantilla ni encuesta existente cambia):
//  - encuesta_monitoreo_reglas: que respuesta cuenta como "mal calificada",
//    POR PREGUNTA y por campaña (rango min..max inclusivo, configurable, no
//    fijo en el codigo). Se siembra solo MOBILIZE con la regla del supervisor.
//  - monitoreos.encuestaConnId: el CONN_ID de la llamada de la encuesta que
//    origino el monitoreo (NULL en los de siempre). El vinculo es por CONN_ID y
//    no por encuestas.id porque volver a subir un mes de encuestas borra y
//    reinserta las filas (cambia su id; el CONN_ID no). Indice UNICO parcial:
//    el servidor nunca guarda dos monitoreos para la misma llamada.
//  - encuesta_monitoreo_bloqueos: "la esta calificando otra persona" (una fila
//    por llamada, con vencimiento).
function crearEncuestaMonitoreo() {
  const colsMon = db.prepare('PRAGMA table_info(monitoreos)').all().map((c) => c.name);
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS encuesta_monitoreo_reglas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campana TEXT NOT NULL,
        pregunta TEXT NOT NULL,
        min INTEGER NOT NULL,
        max INTEGER NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE (campana, pregunta)
      );
      CREATE TABLE IF NOT EXISTS encuesta_monitoreo_bloqueos (
        campana TEXT NOT NULL,
        connId TEXT NOT NULL,
        userId INTEGER,
        nombre TEXT NOT NULL,
        expira INTEGER NOT NULL,
        PRIMARY KEY (campana, connId)
      );
    `);
    if (!colsMon.includes('encuestaConnId')) db.exec('ALTER TABLE monitoreos ADD COLUMN encuestaConnId TEXT');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_monitoreos_encuesta_conn ON monitoreos(campana, encuestaConnId) WHERE encuestaConnId IS NOT NULL');
    // Regla del supervisor (11/11/2026): P1 de 0 a 5; P3 (Sí/No) = No (2);
    // P2 y P4 (escala corta 1 a 5) de 1 a 3.
    const ins = db.prepare('INSERT OR IGNORE INTO encuesta_monitoreo_reglas (campana, pregunta, min, max, updatedAt) VALUES (?, ?, ?, ?, ?)');
    const ahora = new Date().toISOString();
    for (const [q, min, max] of [['q1', 0, 5], ['q2', 1, 3], ['q3', 2, 2], ['q4', 1, 3]]) ins.run('MOBILIZE', q, min, max, ahora);
  })();
  asegurarDatosVersion(); // triggers de la tabla de reglas (la de bloqueos queda fuera)
  if (!config.isTest) console.log('[db] Migracion fase331_encuesta_monitoreo_v1 aplicada.');
}
runOnceMigration('fase331_encuesta_monitoreo_v1', crearEncuestaMonitoreo);

// Fase 331 (PR 2): hora de la llamada de la encuesta (HH:MM de la columna DATE), para
// ubicar la grabacion en Wolkvox junto con el CONN_ID. Solo ADD COLUMN con '' por
// defecto: las encuestas ya cargadas quedan sin hora hasta que se vuelva a subir el mes.
// Sigue SIN telefono (regla de la Fase 131, confirmada el 11/11/2026).
runOnceMigration('fase331_encuestas_hora_v1', () => {
  const cols = db.prepare('PRAGMA table_info(encuestas)').all().map((c) => c.name);
  if (!cols.includes('hora')) db.exec("ALTER TABLE encuestas ADD COLUMN hora TEXT NOT NULL DEFAULT ''");
});

// Fase 344 (pedido del usuario, 12/11, reemplaza la regla «sin telefono» de la Fase 131
// solo para esta tabla): telefono (ANI) de la encuesta, para que Calidad ubique la llamada.
// Solo ADD COLUMN con '' por defecto (no toca ninguna fila): las ya cargadas quedan sin
// telefono hasta que se vuelva a subir ese mes. Solo lo devuelve Calidad de encuestas a
// quien califica (puedeVerTelefono); «Descargar lo cargado» lo excluye por nombre.
runOnceMigration('fase344_encuestas_telefono_v1', () => {
  const cols = db.prepare('PRAGMA table_info(encuestas)').all().map((c) => c.name);
  if (!cols.includes('telefono')) db.exec("ALTER TABLE encuestas ADD COLUMN telefono TEXT NOT NULL DEFAULT ''");
});

// Fase 332 (reporte del supervisor, 11/11): en ORLANT › Calidad salian a la vez el
// bloque de antes (indicadores, torta «Distribucion de clasificacion» y barras
// «Promedio de calidad por asesor») y «Resultado de los monitoreos». Los dos leen
// los MISMOS monitoreos de la plataforma. Queda solo el bloque nuevo: los 3 paneles
// de antes se marcan `oculto: true` (no se borran; su codigo y los datos siguen; se
// vuelven a ver quitando la marca). Solo si la pestaña ya tiene el panel de
// monitoreos. Solo ORLANT y solo su pestaña Calidad. Idempotente.
function orlantCalidadSoloNueva() {
  const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get('ORLANT');
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tab = layout && (layout.tabs || []).find((t) => t && t.key === 'calidad');
  if (!tab || !Array.isArray(tab.panels) || !tab.panels.some((p) => p && p.tipo === 'calidad_monitoreos_panel')) {
    if (!config.isTest) console.log('[db] Migracion fase332_orlant_calidad_solo_nueva_v1: ORLANT sin panel de monitoreos en Calidad -- se deja intacta.');
    return;
  }
  const OCULTAR = ['calidad_kpis', 'calidad_pie', 'calidad_bar_asesores'];
  let cambios = 0;
  tab.panels.forEach((p) => { if (p && OCULTAR.includes(p.tipo) && p.oculto !== true) { p.oculto = true; cambios++; } });
  if (!cambios) return;
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'ORLANT');
  if (!config.isTest) console.log('[db] Migracion fase332_orlant_calidad_solo_nueva_v1 aplicada.');
}
runOnceMigration('fase332_orlant_calidad_solo_nueva_v1', orlantCalidadSoloNueva);

// Réplica «MOBILIZE PRUEBAS API» (Fases W1, W9 y W10): su código salió de la app el 09/12/2026 (Edwin lo autorizó, por
// escrito del usuario). Se creó el 12/11, se retiró el 26/11 y se borró con respaldo en la Fase W10. En producción esas
// migraciones ya corrieron y sus marcas quedan en la tabla de migraciones; aquí no se borra ninguna tabla ni dato.

// Fase N5 (23/11/2026, docs/orlant/nuevo-dashboard/plan.md §4): replica OCULTA de ORLANT para
// probar la API de Wolkvox de ORLANT (operacion `inconexion-orlant`, servidor wv0034), «ORLANT
// PRUEBAS API». Mismo patron que la de MOBILIZE (Fase W1): fila nueva en el registro con los
// modulos de ORLANT que van a salir de Wolkvox (Trafico de Llamadas y Tipificacion), los
// parametros que ORLANT tiene HOY mas `interno: true` (solo el administrador completo la ve) y
// `replicaDe: 'ORLANT'`, y su tablero con la plantilla de ORLANT, VACIO. APAGADA: no tiene
// consulta automatica (eso es la Fase N6, con su propio interruptor y autorizacion escrita); solo
// «Diagnostico de red» y «Probar». No toca ninguna fila de ORLANT, no crea usuarios, permisos,
// datos ni plantillas de Calidad. Idempotente: si la fila o el tablero ya existen, no hace nada.
const REPLICA_API_ORLANT = {
  nombre: 'ORLANT PRUEBAS API',
  titulo: 'ORLANT pruebas API',
  modulos: ['flujo_llamadas', 'tipificacion'],
};
function crearReplicaOrlantApi() {
  const { generarLayout, PERFILES_ACTUALES } = require('./plantillas-cliente');
  const base = PERFILES_ACTUALES.ORLANT;
  const perfil = Object.assign({}, base, {
    nombre: REPLICA_API_ORLANT.nombre,
    titulo: REPLICA_API_ORLANT.titulo,
    modulos: REPLICA_API_ORLANT.modulos,
    visibles: (base.visibles || []).filter((m) => REPLICA_API_ORLANT.modulos.includes(m)),
  });
  const orl = db.prepare("SELECT parametros, logo FROM clientes_registro WHERE nombre = 'ORLANT'").get();
  let parametros = {};
  try { parametros = orl && orl.parametros ? JSON.parse(orl.parametros) : {}; } catch (e) { parametros = {}; }
  parametros = Object.assign({}, parametros, { interno: true, replicaDe: 'ORLANT' });
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO clientes_registro
         (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
       VALUES (?, ?, 1, ?, ?, ?, 1, ?, ?)`
    ).run(REPLICA_API_ORLANT.nombre, maxOrden + 1, JSON.stringify(REPLICA_API_ORLANT.modulos), JSON.stringify(parametros), orl ? orl.logo : null, now, now);
    if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(REPLICA_API_ORLANT.nombre)) {
      const cfg = generarLayout(perfil);
      // La plantilla de ORLANT trae pestañas fijas al ORLANT real («Gestión STA», «Total tráfico»)
      // y otras del resumen manual: la réplica se queda SOLO con las pestañas cuyos paneles leen
      // de ella misma (Tráfico de Llamadas y Tipificación). Nunca muestra datos del ORLANT real.
      cfg.layout.tabs = cfg.layout.tabs.filter((t) => Array.isArray(t.panels) && t.panels.length > 0 &&
        t.panels.every((p) => p && p.campana === REPLICA_API_ORLANT.nombre));
      db.prepare(
        `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
      ).run(REPLICA_API_ORLANT.nombre, cfg.titulo, JSON.stringify(cfg.secciones), JSON.stringify(cfg.layout), now, now);
    }
  })();
  if (!config.isTest) console.log('[db] Migracion faseN5_replica_orlant_api_v1 aplicada.');
}
runOnceMigration('faseN5_replica_orlant_api_v1', crearReplicaOrlantApi);

// Fase AU1 (autorizacion escrita del usuario, 26/11/2026, CLAUDE.md): replica OCULTA de Clinica
// Aurora para probar la API de Wolkvox de Aurora, «CLINICA AURORA PRUEBAS API». Mismo patron que
// la de ORLANT (Fase N5): fila nueva en el registro con los modulos de Aurora que van a salir de
// Wolkvox (Trafico de Llamadas, Trafico de WhatsApp con sus tiempos y Tipificacion), los
// parametros que Aurora tiene HOY mas `interno: true` (solo el administrador completo la ve) y
// `replicaDe: 'CLINICA AURORA'`, y su tablero VACIO: Aurora no tiene perfil en
// plantillas-cliente, asi que se copian del tablero actual de Aurora SOLO las pestañas Trafico de
// Llamadas, Trafico de WhatsApp y Tipificacion, con sus paneles apuntando a la replica (nunca a
// Aurora). APAGADA: sin consulta automatica; solo «Diagnostico de red» y «Probar». No toca
// ninguna fila de Aurora, no crea usuarios, permisos, datos ni plantillas de Calidad. El
// Aurora real NO esta autorizado. Idempotente: si la fila o el tablero ya existen, no hace nada.
const REPLICA_API_AURORA = {
  nombre: 'CLINICA AURORA PRUEBAS API',
  titulo: 'Clínica Aurora pruebas API',
  original: 'CLINICA AURORA',
  modulos: ['flujo_llamadas', 'flujo_whatsapp', 'whatsapp_tiempos', 'tipificacion'],
  pestanas: ['trafico', 'trafico_whatsapp', 'tipificacion'],
};
function crearReplicaAuroraApi() {
  const R = REPLICA_API_AURORA;
  const au = db.prepare('SELECT parametros, logo FROM clientes_registro WHERE nombre = ?').get(R.original);
  if (!au) return; // sin Aurora no hay de donde copiar (no pasa en produccion)
  let parametros = {};
  try { parametros = au.parametros ? JSON.parse(au.parametros) : {}; } catch (e) { parametros = {}; }
  parametros = Object.assign({}, parametros, { interno: true, replicaDe: R.original });
  const cfgAu = db.prepare('SELECT secciones, layout FROM dashboards_config WHERE cliente = ?').get(R.original);
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO clientes_registro
         (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
       VALUES (?, ?, 1, ?, ?, ?, 1, ?, ?)`
    ).run(R.nombre, maxOrden + 1, JSON.stringify(R.modulos), JSON.stringify(parametros), au.logo || null, now, now);
    if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(R.nombre)) {
      let layout = { kpis: [], tabs: [] };
      try { layout = cfgAu && cfgAu.layout ? JSON.parse(cfgAu.layout) : layout; } catch (e) { layout = { kpis: [], tabs: [] }; }
      const tabs = (Array.isArray(layout.tabs) ? layout.tabs : [])
        .filter((t) => t && R.pestanas.includes(t.key) && Array.isArray(t.panels) && t.panels.length > 0 &&
          t.panels.every((p) => p && p.campana === R.original))
        .map((t) => Object.assign({}, t, { panels: t.panels.map((p) => Object.assign({}, p, { campana: R.nombre })) }));
      db.prepare(
        `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
      ).run(R.nombre, R.titulo, (cfgAu && cfgAu.secciones) || '{}', JSON.stringify({ kpis: [], tabs }), now, now);
    }
  })();
  if (!config.isTest) console.log('[db] Migracion faseAU1_replica_aurora_api_v1 aplicada.');
}
runOnceMigration('faseAU1_replica_aurora_api_v1', crearReplicaAuroraApi);

// Fase 353 (C, aprobado por el usuario el 13/11 con dry-run): los monitoreos sin usuario cuyo
// asesor coincide EXACTO (mayusculas y espacios al borde aparte) con un UNICO usuario ASESOR
// activo de su campaña quedan enlazados por id. Hoy ya llegan al portal por nombre; con el id no
// se pierden si luego se corrige el nombre del usuario. No cambia el texto, la nota ni la fecha.
// Nunca enlaza por parecido (eso es la herramienta del administrador, POST /calidad/enlace).
runOnceMigration('fase353_monitoreos_enlace_exacto_v1', () => {
  const n = require('./enlace-asesor').enlazarExactos(db);
  if (!config.isTest) console.log('[db] Migracion fase353_monitoreos_enlace_exacto_v1: ' + n + ' monitoreo(s) enlazado(s) por nombre exacto.');
});

// Fase 353b: la v1 comparaba con lower() de SQLite, que no baja las mayusculas con tilde ni la Ñ
// ni trata los espacios especiales: en produccion dejo sin enlazar 13 monitoreos de ORLANT (2
// asesoras) que si eran el mismo nombre. Misma regla (nombre exacto con UN unico usuario ASESOR
// activo de la campaña), ahora con nombre_clave(). Idempotente: lo ya enlazado no se toca.
runOnceMigration('fase353_monitoreos_enlace_exacto_v2', () => {
  const n = require('./enlace-asesor').enlazarExactos(db);
  if (!config.isTest) console.log('[db] Migracion fase353_monitoreos_enlace_exacto_v2: ' + n + ' monitoreo(s) enlazado(s) por nombre exacto.');
});

// Fase 354 (reunion con Edwin del 13/11): Hospital La Maria por sede. Crea las 2 campañas
// hijas («Sede Castilla» y «Sede 33») como copia de lo que HLM tiene HOY: sus modulos (sin
// Calidad, que se decide despues), sus parametros (+ sedeDe/sedeEtiqueta), su logo, su
// tablero (mismas pestañas, con Tráfico de Llamadas, Tráfico de WhatsApp y Total tráfico
// visibles aunque no tengan datos todavia) y sus codigos de skills de WhatsApp. Al padre
// solo le agrega parametros.sedes. NO mueve ni borra ningun dato: lo ya cargado en HLM se
// queda en HLM («Sin sede», solo el administrador). No toca usuarios: quien ve HLM ve las
// dos sedes por la regla de permisosConSedes (public/js/sedes-logic.js). Idempotente.
const PESTANAS_VISIBLES_SEDE = ['trafico', 'trafico_whatsapp', 'total_trafico'];
function crearSedesHospitalLaMaria() {
  const { HLM_NOMBRE, HLM_SEDES } = require('./clientes-registro');
  const padre = db.prepare('SELECT orden, modulos, parametros, logo FROM clientes_registro WHERE nombre = ?').get(HLM_NOMBRE);
  if (!padre) return;
  const leer = (t, d) => { try { return t ? JSON.parse(t) : d; } catch (e) { return d; } };
  const paramsPadre = leer(padre.parametros, {});
  const modulosSede = leer(padre.modulos, []).filter((m) => m !== 'calidad');
  const cfgPadre = db.prepare('SELECT titulo, secciones, layout FROM dashboards_config WHERE cliente = ?').get(HLM_NOMBRE);
  const now = new Date().toISOString();
  // Cambia el nombre del padre por el de la sede SOLO donde es un valor exacto (p. ej. campana del panel).
  const renombrar = (v, sede) => {
    if (v === HLM_NOMBRE) return sede;
    if (Array.isArray(v)) return v.map((x) => renombrar(x, sede));
    if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach((k) => { o[k] = renombrar(v[k], sede); }); return o; }
    return v;
  };
  db.transaction(() => {
    for (const s of HLM_SEDES) {
      const { sedes, ...resto } = paramsPadre; // eslint-disable-line no-unused-vars
      const params = Object.assign({}, resto, { sedes: [], sedeDe: HLM_NOMBRE, sedeEtiqueta: s.etiqueta, sedeCodigo: s.codigo });
      db.prepare(
        `INSERT OR IGNORE INTO clientes_registro
           (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
         VALUES (?, ?, 1, ?, ?, ?, 1, ?, ?)`
      ).run(s.campana, padre.orden, JSON.stringify(modulosSede), JSON.stringify(params), padre.logo, now, now);
      if (cfgPadre && !db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(s.campana)) {
        const layout = renombrar(leer(cfgPadre.layout, {}), s.campana);
        layout.tabs = (layout.tabs || []).filter((t) => t && t.key !== 'calidad').map((t) => (PESTANAS_VISIBLES_SEDE.includes(t.key) ? Object.assign({}, t, { oculta: false }) : t));
        db.prepare(
          `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
           VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
        ).run(s.campana, cfgPadre.titulo, JSON.stringify(renombrar(leer(cfgPadre.secciones, {}), s.campana)), JSON.stringify(layout), now, now);
      }
      db.prepare(
        `INSERT OR IGNORE INTO skills_whatsapp (campana, codigo, nombre, updatedAt)
         SELECT ?, codigo, nombre, ? FROM skills_whatsapp WHERE campana = ?`
      ).run(s.campana, now, HLM_NOMBRE);
    }
    const yaTiene = Array.isArray(paramsPadre.sedes) && paramsPadre.sedes.some((x) => x && typeof x === 'object');
    if (!yaTiene) {
      paramsPadre.sedes = HLM_SEDES.map((s) => ({ campana: s.campana, etiqueta: s.etiqueta, codigo: s.codigo }));
      paramsPadre.sedesNombre = 'Hospital La María'; // titulo de la pantalla de elegir sede
      db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(paramsPadre), now, HLM_NOMBRE);
    }
  })();
  if (!config.isTest) console.log('[db] Migracion fase354_hlm_sedes_v1 aplicada.');
}
runOnceMigration('fase354_hlm_sedes_v1', crearSedesHospitalLaMaria);

// Fase 354b (arreglo temporal, pedido del usuario el 13/11): mientras las sedes de HLM esten
// vacias, quien ve HLM sigue viendo lo de agosto con un tercer boton en la pantalla de sedes,
// en solo lectura. Opcion parametros.datosAnteriores del padre; para APAGARLA cuando agosto
// este repartido, una migracion nueva que ponga visible: false (no editar esta). Solo agrega
// la opcion si no existe; no toca datos ni usuarios. Idempotente.
function prenderDatosAnterioresHlm() {
  const { HLM_NOMBRE } = require('./clientes-registro');
  const r = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(HLM_NOMBRE);
  if (!r) return;
  let p = {};
  try { p = JSON.parse(r.parametros || '{}'); } catch (e) { p = {}; }
  if (p.datosAnteriores) return;
  p.datosAnteriores = { visible: true, etiqueta: 'Datos anteriores (agosto, sin separar por sede)' };
  db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(p), new Date().toISOString(), HLM_NOMBRE);
  if (!config.isTest) console.log('[db] Migracion fase354b_hlm_datos_anteriores_v1 aplicada.');
}
runOnceMigration('fase354b_hlm_datos_anteriores_v1', prenderDatosAnterioresHlm);

// Fase 376 (Inventario I1, OK del usuario 19/11): precarga las sedes y operaciones del diseño de Edwin
// en las listas del Inventario. Solo AGREGA las que falten (nunca quita ni reordena lo que Sistemas ya
// escribió). Idempotente.
runOnceMigration('fase376_inventario_listas_v1', () => {
  const PRE = {
    sedes: ['Jericó', 'Sonsón', 'Medellín'],
    operaciones: ['Clínica Orlant', 'Clínica Aurora', 'Hospital La María', 'Clínica Bivett', 'Infondo', 'Mobilize', 'Sascha Fitness', 'Tecnología', 'Administrativos'],
  };
  const sinTilde = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  for (const [lista, valores] of Object.entries(PRE)) {
    const hay = db.prepare('SELECT valor FROM activos_listas WHERE lista = ?').all(lista).map((r) => sinTilde(r.valor));
    let orden = (db.prepare('SELECT COALESCE(MAX(orden), -1) n FROM activos_listas WHERE lista = ?').get(lista).n) + 1;
    const ins = db.prepare('INSERT OR IGNORE INTO activos_listas (lista, valor, orden) VALUES (?, ?, ?)');
    for (const v of valores) if (!hay.includes(sinTilde(v))) ins.run(lista, v, orden++);
  }
});

// Fase 377 (Inventario I2, diseño de Edwin): campos nuevos en los tipos ya guardados (velocidad,
// tipo de disco del portátil, precio y renta mensual) y los propietarios del diseño. Solo agrega lo
// que falta: nunca quita un campo ni un valor, ni toca lo que Sistemas ocultó o renombró.
runOnceMigration('fase377_inventario_campos_v1', () => {
  require('./activos').agregarCamposI2(db);
  const clave = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '');
  const hay = db.prepare("SELECT valor FROM activos_listas WHERE lista = 'proveedores'").all().map((r) => clave(r.valor));
  let orden = db.prepare("SELECT COALESCE(MAX(orden), -1) n FROM activos_listas WHERE lista = 'proveedores'").get().n + 1;
  const ins = db.prepare("INSERT OR IGNORE INTO activos_listas (lista, valor, orden) VALUES ('proveedores', ?, ?)");
  for (const v of ['InConexión', 'Alcom']) if (!hay.includes(clave(v))) ins.run(v, orden++);
});

// Fase 380 (Inventario I5, diseño de Edwin): subtipos, ubicación, precio y renta de los equipos
// administrables. Solo agrega (nunca quita opciones ni campos, ni toca lo que Sistemas ocultó o renombró).
runOnceMigration('fase380_inventario_administrables_v1', () => { require('./activos').agregarCamposI5(db); });

// Fase STA (parte 2, usuario 21/11/2026): las gráficas de «Gestión STA» dentro del Dashboard de
// ORLANT (para el cliente, que no ve la tarjeta). Pestaña nueva «Gestión de la base STA» con un
// solo panel sta_resumen_panel (lee /api/orlant/sta/resumen: solo agregados), después de la
// pestaña vieja «Gestión STA» (sta_categorias, que queda tal cual; sin ella no se toca nada). Oculta: el tablero la destapa
// en memoria cuando la base STA tiene casos. Idempotente; no toca otro cliente ni otra pestaña.
function agregarStaGestionOrlant() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tabs = layout && layout.tabs;
  if (!Array.isArray(tabs) || tabs.some((t) => t && t.key === 'sta_gestion')) return;
  const tab = { key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true, panels: [{ tipo: 'sta_resumen_panel', campana: 'ORLANT', titulo: 'Gestión de la base STA' }] };
  const iSta = tabs.findIndex((t) => t && t.key === 'sta');
  if (iSta === -1) return; // un layout sin la pestaña vieja «Gestión STA» no es el de ORLANT de siempre: no se toca
  tabs.splice(iSta + 1, 0, tab);
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'ORLANT'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion faseSTA_orlant_gestion_base_v1 aplicada.');
}
runOnceMigration('faseSTA_orlant_gestion_base_v1', agregarStaGestionOrlant);
// Fase STA17 (pedido de Edwin, 30/11/2026): historial de gestiones del STA en sta_gestiones (solo de agregar),
// desde lo que ya existe (gestiones anteriores y actual). No cambia sta_casos ni inventa asesoras.
runOnceMigration('faseSTA17_gestiones_v1', () => {
  const r = require('./orlant-sta').migrarGestiones(db);
  if (!config.isTest) console.log('[db] Fase STA17: ' + r.desdeAnteriores + ' gestiones anteriores + ' + r.actuales + ' actuales al historial (' + r.sinAsesora + ' sin asesora).');
});

// Equidad profesionales (pedido de Edwin, llamada del 24/11/2026; excepción del tablero congelado autorizada por
// el usuario el 24/11): pestaña nueva «Equidad profesionales» en ORLANT, justo debajo de «Gestión STA» (después de
// «Gestión de la base STA» si existe). Un solo panel equidad_panel (el HTML de Edwin generado en
// orlant-equidad-app.js). Oculta: el tablero la destapa en memoria cuando hay citas cargadas y quien mira tiene
// acceso (routes/orlant-equidad.js). Idempotente; no toca otro cliente ni otra pestaña.
function agregarEquidadOrlant() {
  const row = db.prepare("SELECT layout FROM dashboards_config WHERE cliente = 'ORLANT'").get();
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout); } catch (e) { return; }
  const tabs = layout && layout.tabs;
  if (!Array.isArray(tabs) || tabs.some((t) => t && t.key === 'equidad')) return;
  let i = tabs.findIndex((t) => t && t.key === 'sta_gestion');
  if (i === -1) i = tabs.findIndex((t) => t && t.key === 'sta');
  if (i === -1) return; // un layout sin «Gestión STA» no es el de ORLANT de siempre: no se toca
  tabs.splice(i + 1, 0, { key: 'equidad', label: 'Equidad profesionales', oculta: true, panels: [{ tipo: 'equidad_panel', campana: 'ORLANT', titulo: 'Equidad profesionales' }] });
  db.prepare("UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = 'ORLANT'").run(JSON.stringify(layout), new Date().toISOString());
  if (!config.isTest) console.log('[db] Migracion faseEQ_orlant_equidad_tab_v1 aplicada.');
}
runOnceMigration('faseEQ_orlant_equidad_tab_v1', agregarEquidadOrlant);

// Fase A32 (usuario 21/11/2026): «mes consultado» de las no conectadas. llamadas_no_conectadas guarda una
// fila por llamada, así que un mes en el que Wolkvox (cdr_5) respondió bien pero sin llamadas válidas
// (ninguna, o solo de la cuenta de pruebas) no se distinguía de un mes nunca consultado y la pestaña
// decía «Pendiente». Una fila aquí = ese mes se consultó: la pestaña lo cuenta como 0 si no tiene filas.
function crearNoConectadasMeses() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS llamadas_no_conectadas_meses (
      campana TEXT NOT NULL,
      mes TEXT NOT NULL,
      filas INTEGER NOT NULL,
      archivoNombre TEXT NOT NULL DEFAULT '',
      consultadoEn TEXT NOT NULL,
      PRIMARY KEY (campana, mes)
    );
  `);
  asegurarDatosVersion();
}
runOnceMigration('faseA32_no_conectadas_meses_v1', crearNoConectadasMeses);

// Fase CM1 (27/11/2026, pedido de Edwin con OK del usuario): en la plantilla «Hospital La María · Sede 33» el ítem 3
// quedó «Conformación de datos»; el diccionario de Edwin dice «Confirmación de datos». Solo cambia ese texto (las
// respuestas se guardan por número de ítem: puntajes, pesos y críticos no cambian). Solo si el texto es exactamente el
// de hoy; si la plantilla no existe o ya se corrigió, no hace nada.
function corregirItemSede33HLM() {
  const rows = db.prepare("SELECT id, items FROM calidad_plantillas WHERE campana = 'HOSPITAL LA MARIA' AND nombre = 'Hospital La María · Sede 33'").all();
  let n = 0;
  for (const r of rows) {
    let items;
    try { items = JSON.parse(r.items); } catch (e) { continue; }
    if (!Array.isArray(items)) continue;
    let cambio = false;
    for (const it of items) if (it && it.label === 'Conformación de datos') { it.label = 'Confirmación de datos'; cambio = true; }
    if (cambio) { db.prepare('UPDATE calidad_plantillas SET items = ?, updatedAt = ? WHERE id = ?').run(JSON.stringify(items), new Date().toISOString(), r.id); n++; }
  }
  if (!config.isTest) console.log('[db] Fase CM1: ítem «Confirmación de datos» de la Sede 33 de Hospital La María: ' + n + ' plantilla(s) corregida(s).');
  return n;
}
runOnceMigration('faseCM1_hlm_sede33_confirmacion_v1', corregirItemSede33HLM);

// Fase CM2 (27/11/2026, pedido de Edwin con OK del usuario): campañas nuevas de Calidad, como Aurora (Fase 153) y
// Hospital La María (Fase 160): ficha en el registro y tablero desde la plantilla, SOLO con el módulo Calidad, la
// pestaña oculta y sin datos. No crea usuarios, permisos ni plantillas (las plantillas se importan en Calidad ›
// Plantillas): nadie las ve salvo el administrador completo. Idempotente (si la fila o el tablero existen, no hace nada).
const CAMPANAS_CM2 = [
  ['CLINICA BIVETT', 'Dashboard Clínica Bivett'],
  ['CONSULTORIO DR. JULIAN MOLANO', 'Dashboard Consultorio Dr. Julián Molano'],
  ['CONSULTORIO DR. ANDRES YEPES', 'Dashboard Consultorio Dr. Andrés Yépes'],
  ['INFONDO', 'Dashboard Infondo'],
  ['SASCHA FITNESS', 'Dashboard Sascha Fitness'],
  ['CARTERA', 'Dashboard Cartera'],
];
function crearCampanasCalidadCM2() {
  const { generarLayout } = require('./plantillas-cliente');
  const now = new Date().toISOString();
  let creadas = 0;
  db.transaction(() => {
    for (const [nombre, titulo] of CAMPANAS_CM2) {
      const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
      creadas += db.prepare(
        `INSERT OR IGNORE INTO clientes_registro (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
         VALUES (?, ?, 1, ?, ?, NULL, 1, ?, ?)`
      ).run(nombre, maxOrden + 1, JSON.stringify(['calidad']), JSON.stringify({ sedes: [], asesorVisibleCliente: false, traficoDosHojas: false, especificos: [] }), now, now).changes;
      if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(nombre)) {
        const cfg = generarLayout({ nombre, titulo, modulos: ['calidad'], visibles: [] });
        db.prepare(
          `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
           VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
        ).run(nombre, cfg.titulo, JSON.stringify(cfg.secciones), JSON.stringify(cfg.layout), now, now);
      }
    }
  })();
  if (!config.isTest) console.log('[db] Fase CM2: ' + creadas + ' campaña(s) nueva(s) de Calidad (ocultas, solo administrador).');
  return creadas;
}
runOnceMigration('faseCM2_campanas_calidad_edwin_v1', crearCampanasCalidadCM2);

// 15/12/2026 (ORLANT nuevo, «No conectadas» del HTML de Edwin): resultado (RESULT) y segundos de timbre (RING_TIME) de cada
// llamada no conectada. Solo agrega dos columnas vacías: lo ya guardado queda sin dato (NULL), nunca en 0. Sin teléfono.
function agregarDetalleNoConectadas() {
  const hay = db.prepare('PRAGMA table_info(llamadas_no_conectadas)').all().map((c) => c.name);
  if (!hay.includes('resultado')) db.exec('ALTER TABLE llamadas_no_conectadas ADD COLUMN resultado TEXT');
  if (!hay.includes('timbreSeg')) db.exec('ALTER TABLE llamadas_no_conectadas ADD COLUMN timbreSeg INTEGER');
}
runOnceMigration('orlant15dic_no_conectadas_detalle_v1', agregarDetalleNoConectadas);

// 28/12/2026 (OK del usuario): cada campaña lleva escrito si la cuenta de su cliente ve los nombres de los asesores. Los ven ORLANT y
// MOBILIZE (decisión de Edwin); no los ven Clínica Aurora ni Hospital La María (Fase 287) y, desde hoy, tampoco estas, que no lo decían:
// salen «Asesor 1, 2…» hasta que Edwin diga otra cosa. Solo toca la columna parametros. Una campaña nueva también tiene que decirlo: lo
// revisa permisos-28dic.test.js.
const CAMPANAS_ASESOR_OCULTO_28DIC = ['CLINICA BIVETT', 'INFONDO', 'CONSULTORIO DR. JULIAN MOLANO', 'CONSULTORIO DR. ANDRES YEPES', 'SASCHA FITNESS', 'CARTERA', 'SURA'];
function ocultarAsesorEnCampanasSinRegla() {
  let n = 0;
  for (const nombre of CAMPANAS_ASESOR_OCULTO_28DIC) {
    const reg = db.prepare('SELECT parametros FROM clientes_registro WHERE nombre = ?').get(nombre);
    if (!reg) continue;
    let parametros = {};
    try { parametros = JSON.parse(reg.parametros) || {}; } catch (e) { parametros = {}; }
    if (parametros.asesorVisibleCliente === true || parametros.asesorOcultoCliente !== undefined) continue; // ya lo dice
    parametros.asesorOcultoCliente = true;
    n += db.prepare('UPDATE clientes_registro SET parametros = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(parametros), new Date().toISOString(), nombre).changes;
  }
  if (!config.isTest) console.log('[db] 28/12/2026: ' + n + ' campaña(s) con los nombres de asesor ocultos para su cliente.');
  return n;
}
runOnceMigration('permisos28dic_asesor_oculto_cliente_v1', ocultarAsesorEnCampanasSinRegla);

// Cierre ordenado (graceful shutdown / tests). Idempotente.
function closeDb() {
  try {
    if (db && db.open) db.close();
  } catch (_) {
    /* ya cerrada */
  }
}

module.exports = db;
module.exports.closeDb = closeDb;
module.exports.DB_PATH = DB_PATH;
// Fase 151: true si la cuenta es uno de los 6 usuarios de ejemplo y SIGUE
// con su contrasena publica (misma lista cerrada que la red de la Fase 110).
module.exports.tieneContrasenaDeEjemplo = function tieneContrasenaDeEjemplo(row) {
  const u = row && USUARIOS_EJEMPLO_INSEGUROS.find((x) => x.user === row.user);
  return !!u && bcrypt.compareSync(u.password, row.password_hash);
};
// Fase 139: expuesta solo para probar la idempotencia (correrla 2 veces).
module.exports.migrarMobilizeLlamadasUnicasATabPropio = migrarMobilizeLlamadasUnicasATabPropio;
// Fase 145: idem.
module.exports.migrarMobilizeAsaAtaAhtYNombreLlamadasUnicas = migrarMobilizeAsaAtaAhtYNombreLlamadasUnicas;
// Fase 147: idem.
module.exports.migrarMobilizeCalidadAlFinal = migrarMobilizeCalidadAlFinal;
module.exports.migrarMobilizeEncuestaTab = migrarMobilizeEncuestaTab;
module.exports.migrarMobilizeFlujoFcr = migrarMobilizeFlujoFcr;
module.exports.migrarMobilizeFlujoOneAndDone = migrarMobilizeFlujoOneAndDone;
module.exports.migrarMobilizeFlujoEficacia = migrarMobilizeFlujoEficacia;
module.exports.migrarMobilizeFcrEmpezaron = migrarMobilizeFcrEmpezaron;
module.exports.migrarMobilizeFlujoEtiquetaTotal = migrarMobilizeFlujoEtiquetaTotal;
module.exports.migrarMobilizeResumenTarjetas = migrarMobilizeResumenTarjetas;
module.exports.migrarCalidadPlantillasVarias = migrarCalidadPlantillasVarias;
module.exports.migrarCalidadCamposPorPlantilla = migrarCalidadCamposPorPlantilla;
module.exports.migrarCalidadPlantillasFamilia = migrarCalidadPlantillasFamilia;
module.exports.migrarMobilizeCalidadMonitoreosPanel = migrarMobilizeCalidadMonitoreosPanel;
module.exports.crearAgendasUsuariaAurora = crearAgendasUsuariaAurora;
module.exports.agregarMonitoreosPanelAuroraHlm = agregarMonitoreosPanelAuroraHlm;
module.exports.migrarAgendasUsuariaVistas = migrarAgendasUsuariaVistas;
module.exports.agendasTresBasesAurora = agendasTresBasesAurora; // Fase 302
module.exports.auroraInasistenciaEncuestas = auroraInasistenciaEncuestas; // Fase 306
module.exports.auroraLineasInternas = auroraLineasInternas; // Fase 311
module.exports.agendasNombresClienteAurora = agendasNombresClienteAurora; // Fase 317
module.exports.tituloFlujoLineasInternas = tituloFlujoLineasInternas; // Fase 320
module.exports.suraModuloCalidad = suraModuloCalidad; // Fase 321
module.exports.orlantCalidadMonitoreos = orlantCalidadMonitoreos; // Fase 307
module.exports.migrarMobilizeResumenSoloTitulos = migrarMobilizeResumenSoloTitulos;
module.exports.migrarMobilizeResumenOrdenComoOrlant = migrarMobilizeResumenOrdenComoOrlant;
module.exports.migrarOrlantTraficoEtiquetaTotal = migrarOrlantTraficoEtiquetaTotal;
// Fase 153 (P3): idem.
module.exports.crearClinicaAurora = crearClinicaAurora;
module.exports.crearHospitalLaMaria = crearHospitalLaMaria;
// Fase 163: idem.
module.exports.migrarSkillPorCliente = migrarSkillPorCliente;
// Fase 168: idem (idempotencia).
module.exports.crearSkillsWhatsapp = crearSkillsWhatsapp;
module.exports.migrarOrlantTipificacionDosCanales = migrarOrlantTipificacionDosCanales;
// Fase 170: idem.
module.exports.crearAsesorLinea = crearAsesorLinea;
// Fase 172: idem.
module.exports.crearCalidadResumen = crearCalidadResumen;
module.exports.calidadSoloMonitoreos = calidadSoloMonitoreos; // Fase 269
module.exports.agregarSalidaNoConectada = agregarSalidaNoConectada;
// Fase 186: idem.
module.exports.crearAsesorClasificacion = crearAsesorClasificacion;
// Fase 187: idem.
module.exports.activarSalidaUnaClasificacion = activarSalidaUnaClasificacion;
// Fase 191: idem.
module.exports.crearLlamadasUnicasFuentes = crearLlamadasUnicasFuentes;
// Fase 194: idem.
module.exports.crearLlamadasNoConectadas = crearLlamadasNoConectadas;
// Fase 196: idem.
module.exports.crearFlujoHora = crearFlujoHora;
// Fase 210: idem.
module.exports.crearAgendasUsuariosLineas = crearAgendasUsuariosLineas;
// Fase 215: idem.
module.exports.crearSuraTeleventas = crearSuraTeleventas;
// Fase 218: idem.
module.exports.actualizarLogoOrlant = actualizarLogoOrlant;
module.exports.actualizarLogoAurora = actualizarLogoAurora; // Fase 285
// Fase 219: idem.
module.exports.agregarTotalTraficoOrlant = agregarTotalTraficoOrlant;
// Fase 220: idem.
module.exports.mostrarTraficoAurora = mostrarTraficoAurora;
module.exports.habilitarSalidaAurora = habilitarSalidaAurora;
module.exports.habilitarHospitalLaMariaComoOrlant = habilitarHospitalLaMariaComoOrlant;
module.exports.habilitarWhatsappTiemposAurora = habilitarWhatsappTiemposAurora;
module.exports.HLM = HLM;
module.exports.AURORA = AURORA;
// Fase 161: idem (prueba de idempotencia y de que las tablas de datos tienen sus triggers).
module.exports.asegurarDatosVersion = asegurarDatosVersion;
module.exports.TABLAS_SIN_VERSION_DATOS = TABLAS_SIN_VERSION_DATOS;
module.exports.asegurarDatosVersion = asegurarDatosVersion; // Lentitud 04/12/2026 (pruebas)
// Fase 155: idem (prueba que la migracion es idempotente).
module.exports.recalcularPctAtencionAbandono = recalcularPctAtencionAbandono;
module.exports.orlantCalidadSoloNueva = orlantCalidadSoloNueva; // Fase 332: prueba de idempotencia
module.exports.crearReplicaOrlantApi = crearReplicaOrlantApi; // Fase N5
module.exports.crearReplicaAuroraApi = crearReplicaAuroraApi; // Fase AU1
module.exports.REPLICA_API_AURORA = REPLICA_API_AURORA;
module.exports.crearSedesHospitalLaMaria = crearSedesHospitalLaMaria; // Fase 354: prueba de idempotencia
module.exports.prenderDatosAnterioresHlm = prenderDatosAnterioresHlm; // Fase 354b
module.exports.agregarStaGestionOrlant = agregarStaGestionOrlant; // Fase STA: prueba de idempotencia
module.exports.corregirItemSede33HLM = corregirItemSede33HLM; // Fase CM1: prueba
module.exports.crearCampanasCalidadCM2 = crearCampanasCalidadCM2; // Fase CM2: prueba
module.exports.CAMPANAS_CM2 = CAMPANAS_CM2;

// Fase AU11 (usuario, 30/11/2026, dentro de la AU2/AU7-autorización): en la réplica «CLINICA AURORA PRUEBAS API» la
// espera del Flujo de llamadas es el ASA de skill_1 sin decimales (truncado), como la Aurora real (114 de 114 días
// iguales en jul–nov). Completa todos los meses ya cargados. Solo la réplica; nunca la Aurora real ni otra campaña.
// Idempotente: CAST(asa AS INTEGER) es el mismo valor cada vez. Sin ASA, la espera no se toca.
function esperaDesdeAsaAuroraReplica() {
  const n = db.prepare("UPDATE calidad_nivel_servicio_diario SET waitTimeSegundos = CAST(asaSegundos AS INTEGER) WHERE campana = 'CLINICA AURORA PRUEBAS API' AND asaSegundos IS NOT NULL AND asaSegundos >= 0").run().changes;
  if (n) console.log('[db] Fase AU11: espera desde el ASA en ' + n + ' filas del Flujo de la réplica de Aurora');
}
runOnceMigration('faseAU11_aurora_espera_desde_asa_v1', esperaDesdeAsaAuroraReplica);
module.exports.esperaDesdeAsaAuroraReplica = esperaDesdeAsaAuroraReplica;

// Fase AU12 (decisión escrita del usuario, 30/11/2026): en la réplica «CLINICA AURORA PRUEBAS API» el AHT sale del
// detalle de llamadas (cdr_1). La sub-pestaña AHT de su Tráfico de Llamadas lo dice en el título. Solo la réplica;
// la Aurora real y los demás tableros no cambian. Idempotente.
const TITULO_AHT_DESDE_CDR = 'AHT — tiempo promedio de atencion (calculado desde el detalle de llamadas)';
function tituloAhtDesdeCdrAuroraReplica() {
  const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get('CLINICA AURORA PRUEBAS API');
  if (!row) return;
  let layout;
  try { layout = JSON.parse(row.layout || '{}'); } catch (e) { return; }
  let cambios = 0;
  for (const t of (Array.isArray(layout.tabs) ? layout.tabs : [])) {
    if (!t || t.key !== 'trafico' || !Array.isArray(t.panels)) continue;
    for (const p of t.panels) {
      if (!p || (p.subtabsTitulos && p.subtabsTitulos.aht === TITULO_AHT_DESDE_CDR)) continue;
      p.subtabsTitulos = Object.assign({}, p.subtabsTitulos || {}, { aht: TITULO_AHT_DESDE_CDR });
      cambios++;
    }
  }
  if (cambios) db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), 'CLINICA AURORA PRUEBAS API');
}
runOnceMigration('faseAU12_aurora_aht_desde_cdr_titulo_v1', tituloAhtDesdeCdrAuroraReplica);
module.exports.tituloAhtDesdeCdrAuroraReplica = tituloAhtDesdeCdrAuroraReplica;
module.exports.TITULO_AHT_DESDE_CDR = TITULO_AHT_DESDE_CDR;

// Fase AU13 (pedido del usuario, 30/11/2026): la réplica «CLINICA AURORA PRUEBAS API» recibe, copiadas del tablero de
// la Aurora real, las pestañas «Llamadas y WhatsApp de salida» y «Total tráfico», con cada panel leyendo de la RÉPLICA
// (salen de lo que ya trae la API: Flujo, Tráfico de WhatsApp y la salida de la Tipificación del CDR). El WhatsApp de
// salida de la réplica queda en 0 con la nota «pendiente definición de colas» (SALIDA_POR_CLIENTE). Mismo orden y
// mismo estado (oculta o no) que en la real. La Aurora real no cambia. Idempotente: una pestaña que ya está no se toca.
const NOTA_WHATSAPP_SALIDA_PENDIENTE = 'pendiente definición de colas';
function pestanasDesdeAuroraReal(claves, mapearPanel) {
  const R = REPLICA_API_AURORA;
  const leer = (c) => { const r = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(c); if (!r) return null; try { return JSON.parse(r.layout); } catch (e) { return null; } };
  const real = leer(R.original);
  const rep = leer(R.nombre);
  if (!real || !rep || !Array.isArray(real.tabs) || !Array.isArray(rep.tabs)) return 0;
  let n = 0;
  for (const k of claves) {
    if (rep.tabs.some((t) => t && t.key === k)) continue;
    const t = real.tabs.find((x) => x && x.key === k);
    if (!t || !Array.isArray(t.panels) || !t.panels.length || !t.panels.every((p) => p && p.campana === R.original)) continue;
    rep.tabs.push(Object.assign({}, JSON.parse(JSON.stringify(t)), { panels: t.panels.map((p) => mapearPanel(JSON.parse(JSON.stringify(p)))) }));
    n++;
  }
  if (!n) return 0;
  const orden = real.tabs.map((t) => t && t.key);
  const pos = (t) => { const i = orden.indexOf(t.key); return i === -1 ? orden.length : i; };
  rep.tabs = rep.tabs.map((t, i) => ({ t, i })).sort((a, b) => pos(a.t) - pos(b.t) || a.i - b.i).map((x) => x.t);
  db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(rep), new Date().toISOString(), R.nombre);
  return n;
}
function totalSalidaAuroraReplica() {
  const n = pestanasDesdeAuroraReal(['salida', 'total_trafico'], (p) => Object.assign(p, { campana: REPLICA_API_AURORA.nombre, notaWhatsappSalida: NOTA_WHATSAPP_SALIDA_PENDIENTE }));
  if (!config.isTest) console.log('[db] Migracion faseAU13_aurora_replica_total_salida_v1 aplicada (' + n + ' pestañas).');
}
runOnceMigration('faseAU13_aurora_replica_total_salida_v1', totalSalidaAuroraReplica);
// Fase AU17 (Edwin, 02/12/2026): la réplica de Aurora ya cuenta el WhatsApp de salida (código de skill 0): se quita la
// nota «WhatsApp de salida en 0: pendiente definición de colas» de sus paneles. Solo la réplica; idempotente.
function quitarNotaSalidaAuroraReplica() {
  const r = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(REPLICA_API_AURORA.nombre);
  if (!r) return;
  let lay; try { lay = JSON.parse(r.layout); } catch (e) { return; }
  let n = 0;
  for (const t of lay.tabs || []) for (const p of (t && t.panels) || []) if (p && p.notaWhatsappSalida) { delete p.notaWhatsappSalida; n++; }
  if (n) db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(lay), new Date().toISOString(), REPLICA_API_AURORA.nombre);
  if (!config.isTest) console.log('[db] Migracion faseAU17_aurora_replica_sin_nota_salida_v1 aplicada (' + n + ' paneles).');
}
runOnceMigration('faseAU17_aurora_replica_sin_nota_salida_v1', quitarNotaSalidaAuroraReplica);
module.exports.quitarNotaSalidaAuroraReplica = quitarNotaSalidaAuroraReplica;
module.exports.totalSalidaAuroraReplica = totalSalidaAuroraReplica;
module.exports.pestanasDesdeAuroraReal = pestanasDesdeAuroraReal;
module.exports.NOTA_WHATSAPP_SALIDA_PENDIENTE = NOTA_WHATSAPP_SALIDA_PENDIENTE;

// Fase AU14 (OK escrito del usuario, 30/11/2026): la réplica «CLINICA AURORA PRUEBAS API» muestra Agendas, Inasistencia
// y Encuestas LEYENDO (solo GET) los datos ya cargados en la Aurora real: sus paneles apuntan a «CLINICA AURORA», sin
// copiar ni modificar nada de la real. Esas bases no salen de Wolkvox. La réplica no gana módulos de carga (sin casillas
// en el Centro de cargas). Cada panel lleva la nota «datos de la Aurora real (solo lectura)». Idempotente.
const NOTA_FUENTE_AURORA_REAL = 'Datos de la Clínica Aurora real (solo lectura): esta réplica no los copia ni los modifica.';
function pestanasLeenAuroraRealReplica() {
  const n = pestanasDesdeAuroraReal(['agendas_usuaria', 'inasistencia_au', 'encuestas_au'], (p) => Object.assign(p, { campana: REPLICA_API_AURORA.original, leeDeReal: true, notaFuente: NOTA_FUENTE_AURORA_REAL }));
  if (!config.isTest) console.log('[db] Migracion faseAU14_aurora_replica_lee_real_v1 aplicada (' + n + ' pestañas).');
}
runOnceMigration('faseAU14_aurora_replica_lee_real_v1', pestanasLeenAuroraRealReplica);
module.exports.pestanasLeenAuroraRealReplica = pestanasLeenAuroraRealReplica;
module.exports.NOTA_FUENTE_AURORA_REAL = NOTA_FUENTE_AURORA_REAL;

// Retiro del 04/12/2026 (pedido del usuario): se retira la réplica «CLINICA AURORA PRUEBAS API». Su consulta automática
// ya está apagada en SSM (WOLKVOX_AURORA_AUTO_ACTIVO=0) y la Aurora real queda como la única. Aquí SOLO se oculta para
// todos los roles: `activo = 0` en su fila del registro (ver esCampanaRetirada, clientes-registro.js). NO borra nada: su
// fila, su tablero (dashboards_config), sus datos y su lista de agentes de Inconexión se quedan. Nunca toca la Aurora
// real («CLINICA AURORA»): solo la fila que es réplica interna de ella. Volver a mostrarla = `activo = 1` en esa fila
// (un solo valor), con otra migración. Idempotente: si ya está en 0 o no existe, no hace nada.
function retirarReplicaAuroraApi() {
  const R = REPLICA_API_AURORA;
  if (clientesRegistro.replicaDe(db, R.nombre) !== R.original) return; // solo la réplica interna de Aurora
  const r = db.prepare('UPDATE clientes_registro SET activo = 0, updatedAt = ? WHERE nombre = ? AND activo <> 0')
    .run(new Date().toISOString(), R.nombre);
  if (!config.isTest) console.log('[db] Migracion ret04dic_retirar_replica_aurora_v1 aplicada (' + r.changes + ' fila).');
}
runOnceMigration('ret04dic_retirar_replica_aurora_v1', retirarReplicaAuroraApi);
module.exports.retirarReplicaAuroraApi = retirarReplicaAuroraApi;

// 09/12/2026 (pedido de Edwin): «Canal auditado» (LLAMADA | WPP | CORREO) en cada monitoreo de Calidad, de todas las
// plantillas. Columna NUEVA y nullable: los monitoreos de antes quedan en NULL («Sin dato»); no se toca ninguna fila
// (la columna `canal` de siempre sigue igual). Idempotente.
function agregarCanalAuditado() {
  const cols = db.prepare('PRAGMA table_info(monitoreos)').all().map((c) => c.name);
  if (!cols.includes('canalAuditado')) db.exec('ALTER TABLE monitoreos ADD COLUMN canalAuditado TEXT');
  if (!config.isTest) console.log('[db] Migracion canal_auditado_09dic_v1 aplicada.');
}
runOnceMigration('canal_auditado_09dic_v1', agregarCanalAuditado);

// 16/12/2026 (pedido del usuario): en la Malla de turnos, la cuenta id 40 (administrador) ve y edita solo «Equipo
// Calidad». Es un permiso de esa cuenta (`mallaSoloCalidad`, ver server/malla.js), no del rol: los demás
// administradores siguen igual, y se pone o se quita en Administración › Usuarios › Editar. No toca nada más de la
// cuenta ni ningún horario. Queda en el Historial. Solo si esa cuenta existe y es administrador. Idempotente.
const CUENTA_MALLA_SOLO_CALIDAD = 40;
function mallaSoloCalidadCuenta() {
  const u = db.prepare("SELECT id, nombre, user, rol, perms FROM users WHERE id = ? AND rol = 'ADMIN'").get(CUENTA_MALLA_SOLO_CALIDAD);
  let perms = null;
  try { perms = u ? JSON.parse(u.perms || '{}') : null; } catch (e) { perms = null; }
  if (perms && perms.mallaSoloCalidad !== true) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    db.transaction(() => {
      db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify(Object.assign({}, perms, { mallaSoloCalidad: true })), u.id);
      db.prepare('INSERT INTO historial (ts, fecha, accion, nombre, username, rol, actor, detalle) VALUES (?,?,?,?,?,?,?,?)')
        .run(d.getTime(), `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
          'PERMISOS', u.nombre, u.user, u.rol, 'Actualización de la plataforma (@despliegue)', 'Malla de turnos: solo «Equipo Calidad»');
    })();
  }
  if (!config.isTest) console.log('[db] Migracion malla16dic_solo_calidad_cuenta_v1 aplicada (' + (perms ? 1 : 0) + ' cuenta).');
}
runOnceMigration('malla16dic_solo_calidad_cuenta_v1', mallaSoloCalidadCuenta);
module.exports.mallaSoloCalidadCuenta = mallaSoloCalidadCuenta;

// 22/12/2026 (pedido del usuario): «Equipo Sistemas» en la Malla de turnos (ver server/malla.js). Las cuentas 43 y 44 son del
// equipo y la 45 lo administra. Son permisos de esas cuentas, no del rol, y se ponen o se quitan en Administración ›
// Usuarios › Editar. Solo si la cuenta existe con el rol de hoy; no toca sus otros permisos ni ningún horario. Idempotente.
const CUENTAS_MALLA_SISTEMAS = [
  { id: 43, rol: 'SISTEMAS', perm: 'mallaEquipoSistemas', detalle: 'Malla de turnos: del «Equipo Sistemas»' },
  { id: 44, rol: 'ADMIN', perm: 'mallaEquipoSistemas', detalle: 'Malla de turnos: del «Equipo Sistemas»' },
  { id: 45, rol: 'SISTEMAS', perm: 'mallaAdminSistemas', detalle: 'Malla de turnos: administra «Equipo Sistemas»' },
];
function mallaEquipoSistemasCuentas() {
  let n = 0;
  db.transaction(() => {
    for (const c of CUENTAS_MALLA_SISTEMAS) {
      const u = db.prepare('SELECT id, nombre, user, rol, perms FROM users WHERE id = ? AND rol = ?').get(c.id, c.rol);
      let perms = null;
      try { perms = u ? JSON.parse(u.perms || '{}') : null; } catch (e) { perms = null; }
      if (!perms || perms[c.perm] === true) continue;
      const d = new Date(), p = (x) => String(x).padStart(2, '0');
      db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify(Object.assign({}, perms, { [c.perm]: true })), u.id);
      db.prepare('INSERT INTO historial (ts, fecha, accion, nombre, username, rol, actor, detalle) VALUES (?,?,?,?,?,?,?,?)')
        .run(d.getTime(), `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
          'PERMISOS', u.nombre, u.user, u.rol, 'Actualización de la plataforma (@despliegue)', c.detalle);
      n++;
    }
  })();
  if (!config.isTest) console.log('[db] Migracion malla22dic_equipo_sistemas_v1 aplicada (' + n + ' cuentas).');
}
runOnceMigration('malla22dic_equipo_sistemas_v1', mallaEquipoSistemasCuentas);
module.exports.mallaEquipoSistemasCuentas = mallaEquipoSistemasCuentas;

// 17/12/2026 (decisión del usuario): la pestaña Calidad también en cada sede de Hospital La María. Las sedes nacieron sin ella
// (Fase 354). Se agrega con el mismo panel del padre («Resultado de los monitoreos»), oculta: se destapa sola si la sede tiene
// monitoreos, como en el padre. Qué monitoreos son de cada sede lo decide el servidor al leer (calidad-sedes.js): aquí no se
// toca ningún monitoreo, ni el tablero del padre, ni los módulos (se sigue calificando en el padre). Idempotente.
function calidadEnSedesHlm() {
  let n = 0;
  for (const s of clientesRegistro.HLM_SEDES) {
    const row = db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(s.campana);
    if (!row) continue;
    let layout;
    try { layout = JSON.parse(row.layout); } catch (e) { continue; }
    if (!layout || !Array.isArray(layout.tabs) || layout.tabs.some((t) => t && t.key === 'calidad')) continue;
    layout.tabs.push({ key: 'calidad', label: 'Calidad', oculta: true, panels: [{ tipo: 'calidad_monitoreos_panel', campana: s.campana }] });
    db.prepare('UPDATE dashboards_config SET layout = ?, updatedAt = ? WHERE cliente = ?').run(JSON.stringify(layout), new Date().toISOString(), s.campana);
    n++;
  }
  if (!config.isTest) console.log('[db] Migracion hlm_sedes_calidad_17dic_v1 aplicada (' + n + ' sedes).');
}
runOnceMigration('hlm_sedes_calidad_17dic_v1', calidadEnSedesHlm);
module.exports.calidadEnSedesHlm = calidadEnSedesHlm;

// 23/12/2026 (pedido del usuario): códigos del Inventario de sistemas por rango (inv-codigos.js). Anota los activos que ya
// existían, tal como están: no cambia ningún activo ni ningún código.
runOnceMigration('inv23dic_codigos_existentes_v1', () => {
  const n = db.transaction(() => require('./inv-codigos').anotarExistentes(db, new Date().toISOString()))();
  if (!config.isTest) console.log('[db] Migracion inv23dic_codigos_existentes_v1 aplicada (' + n.buenos + ' con código de su rango, ' + n.previos + ' quedan como estaban, ' + n.historial + ' de elementos ya eliminados).');
});
// Pedido de Jhojan (23/12/2026): el código de un equipo alquilado es el del proveedor. Los que ya estaban se anotan como tales; no
// cambia ningún activo ni ningún código.
runOnceMigration('inv23dic_codigos_proveedor_v1', () => {
  const n = db.transaction(() => require('./inv-codigos').anotarAlquilados(db, new Date().toISOString()))();
  if (!config.isTest) console.log('[db] Migracion inv23dic_codigos_proveedor_v1 aplicada (alquilados: ' + n.proveedor + ' con el código del proveedor, ' + n.sistema + ' con uno del sistema, ' + n.sinCodigo + ' sin código).');
});
// 24/12/2026 (aprobado por el usuario): el número de un acta eliminada no se reutiliza nunca (inv-estado.js). Anota el mayor que ha
// tenido cada año, también el de las que ya se eliminaron. No cambia ninguna acta.
runOnceMigration('inv24dic_actas_mayor_v1', () => {
  const n = db.transaction(() => require('./inv-estado').anotarActas(db))();
  if (!config.isTest) console.log('[db] Migracion inv24dic_actas_mayor_v1 aplicada (' + (n.map((x) => x.anio + ': ' + x.mayor).join(', ') || 'todavía no hay actas') + ').');
});
// 24/12/2026 (pedido del usuario): «Flamingo» y «Practicantes» entre las operaciones del Inventario de sistemas, para asignarles equipos.
// Solo ahí: no son campañas de SinCo (ni tablero, ni Calidad, ni Malla, ni permisos).
runOnceMigration('inv24dic_operaciones_flamingo_practicantes_v1', () => {
  let n;
  try { n = require('./inv-estado').agregarOperaciones(db, ['Flamingo', 'Practicantes']).join(', ') || 'no hacía falta agregar ninguna'; }
  catch (e) { n = 'NO se agregaron: ' + e.message + '; Sistemas las puede escribir en «Ajustes y datos»'; } // dos nombres de una lista no pueden impedir que la app arranque
  if (!config.isTest) console.log('[db] Migracion inv24dic_operaciones_flamingo_practicantes_v1 aplicada (' + n + ').');
});
// 28/12/2026 (pedido de Bryan): en «Torre / Todo en uno» del Inventario todo es opcional, también el serial del tipo que creó Sistemas. No cambia ningún equipo ni código.
runOnceMigration('inv28dic_serial_torre_opcional_v1', () => {
  let n;
  try { n = require('./inv-estado').serialTorreOpcional(db).join(', ') || 'no hacía falta'; }
  catch (e) { n = 'NO se cambió: ' + e.message + '; Sistemas lo puede desmarcar en «Editar formulario»'; }
  if (!config.isTest) console.log('[db] Migracion inv28dic_serial_torre_opcional_v1 aplicada (' + n + ').');
});
// 28/12/2026 (OK del usuario): el día del cierre de cada chat de WhatsApp que trae la API, para sumar los que se abren un día y se cierran
// otro (chats-cierre.js). Solo AGREGA la columna, vacía: no cambia ninguna fila.
runOnceMigration('chats28dic_cierre_v1', () => {
  require('./chats-cierre').asegurarColumna(db);
  if (!config.isTest) console.log('[db] Migracion chats28dic_cierre_v1 aplicada (tipificaciones.cierre).');
});
// 29/12/2026 (pedido del usuario): el aviso de colas nuevas de Wolkvox (wolkvox-colas-nuevas.js). Crea sus tres tablas, entra como revisado lo ya
// decidido y anota lo que ya estaba guardado sin salir en ningún tablero. Las bases de los tableros solo se leen.
runOnceMigration('colas29dic_avisos_v1', () => {
  try { require('./wolkvox-colas-nuevas').importarGuardado(db); }
  catch (e) { console.error('[db] colas29dic_avisos_v1: no se anotó lo guardado:', e.message); } // un aviso no puede impedir que la app arranque
  if (!config.isTest) console.log('[db] Migracion colas29dic_avisos_v1 aplicada (aviso de colas nuevas de Wolkvox).');
});
// 29/12/2026 (Edwin, por escrito del usuario): ORLANT, «PACIENTES PARTICULARES» (4324) como cola de 3P, y los «LIBRE» de julio como Vestibular y Tinnitus
// (orlant-colas.js). Solo cambia el nombre de la cola de esos chats: ninguno se agrega ni se borra.
runOnceMigration('orlant29dic_colas_particulares_v1', () => {
  require('./wolkvox-colas-nuevas').asegurarTablas(db);
  const n = db.transaction(() => require('./orlant-colas').ponerNombres(db))();
  if (!config.isTest) console.log('[db] Migracion orlant29dic_colas_particulares_v1 aplicada (Particulares 3P ' + n.particulares + ', Vestibular ' + n.vestibular + ', Tinnitus ' + n.tinnitus + ' chats).');
});
