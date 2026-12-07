// activos.js — tablas del inventario ANTERIOR (Fases 369 a INV7), RETIRADO en P5 de
// docs/plan-gh-sistemas-desde-cero.md (07/12/2026, respuestas de Edwin). Lo reemplaza «Inventario de sistemas», la app de
// Edwin (inv-estado.js, inv-archivos.js e inv-vinculo.js). Sus tablas NO se borran (quedan de respaldo, solo tenían
// pruebas) y aquí sigue lo que las crea y lo que usan sus 2 migraciones (db.js), para que una base nueva quede igual que
// la de producción. Lo demás se reactiva desde el historial de git (PR de P5). Sus rutas responden 410 (routes/activos.js).
'use strict';

const TIPOS_BASE = [
  { codigo: 'TORRE', nombre: 'Torre', plural: 'Torres', campos: [{ k: 'nombre_equipo', l: 'Nombre del equipo', t: 'texto' }, { k: 'procesador', l: 'Procesador', t: 'texto' }, { k: 'ram_gb', l: 'Memoria RAM (GB)', t: 'numero' }, { k: 'disco', l: 'Disco', t: 'texto' }, { k: 'tipo_disco', l: 'Tipo de disco', t: 'lista', o: ['HDD', 'SSD', 'NVMe'] }] },
  { codigo: 'MONITOR', nombre: 'Monitor', plural: 'Monitores', campos: [{ k: 'serial_tag', l: 'Serial tag', t: 'texto' }, { k: 'pulgadas', l: 'Pulgadas', t: 'numero' }] },
  { codigo: 'TECLADO', nombre: 'Teclado', plural: 'Teclados', campos: [] },
  { codigo: 'MOUSE', nombre: 'Mouse', plural: 'Mouse', campos: [] },
  { codigo: 'DIADEMA', nombre: 'Diadema', plural: 'Diademas', campos: [{ k: 'conexion', l: 'Conexión', t: 'lista', o: ['USB', 'Jack 3.5', 'Inalámbrica'] }] },
  { codigo: 'PORTATIL', nombre: 'Portátil', plural: 'Portátiles', campos: [{ k: 'nombre_equipo', l: 'Nombre del equipo', t: 'texto' }, { k: 'procesador', l: 'Procesador', t: 'texto' }, { k: 'ram_gb', l: 'Memoria RAM (GB)', t: 'numero' }, { k: 'disco', l: 'Disco', t: 'texto' }, { k: 'cargador', l: 'Cargador', t: 'lista', o: ['Sí', 'No'] }] },
  { codigo: 'ADMINISTRABLE', nombre: 'Equipo administrable', plural: 'Equipos administrables', campos: [{ k: 'subtipo', l: 'Tipo', t: 'lista', o: ['Servidor', 'Switch', 'Router', 'Otro'] }, { k: 'ip', l: 'Dirección IP', t: 'texto' }, { k: 'responsable', l: 'Responsable', t: 'texto' }] },
];

const TIPOS_INMUEBLES = [
  { codigo: 'SILLA', nombre: 'Silla', plural: 'Sillas', campos: [] },
  { codigo: 'MESA', nombre: 'Mesa', plural: 'Mesas', campos: [] },
  { codigo: 'PAPELERA', nombre: 'Papelera', plural: 'Papeleras', campos: [] },
];

// Fase 377 (I2, diseño de Edwin): campos que faltaban. Se agregan a los tipos ya guardados por la
// migración fase377_inventario_campos_v1 (solo si la clave no existe: nunca quita, ni toca lo que
// Sistemas ocultó o renombró). `tras` = clave después de la cual va (si no está, al final).
const CAMPOS_I2 = [
  { tipos: ['TORRE', 'PORTATIL'], campo: { k: 'velocidad', l: 'Velocidad', t: 'texto' }, tras: 'procesador' },
  { tipos: ['PORTATIL'], campo: { k: 'tipo_disco', l: 'Tipo de disco', t: 'lista', o: ['HDD', 'SSD', 'NVMe'] }, tras: 'disco' },
  { tipos: ['TORRE', 'MONITOR', 'TECLADO', 'MOUSE', 'DIADEMA', 'PORTATIL'], campo: { k: 'precio', l: 'Precio', t: 'numero' } },
  { tipos: ['TORRE', 'MONITOR', 'TECLADO', 'MOUSE', 'DIADEMA', 'PORTATIL'], campo: { k: 'renta_mensual', l: 'Precio de renta mensual', t: 'numero' } },
];
function agregarCamposI2(db) {
  const upd = db.prepare('UPDATE activos_tipos SET campos = ? WHERE codigo = ?');
  for (const t of db.prepare('SELECT codigo, campos FROM activos_tipos').all()) {
    const campos = JSON.parse(t.campos || '[]');
    let cambio = false;
    for (const x of CAMPOS_I2) {
      if (!x.tipos.includes(t.codigo) || campos.some((c) => c.k === x.campo.k)) continue;
      const i = x.tras ? campos.findIndex((c) => c.k === x.tras) : -1;
      campos.splice(i >= 0 ? i + 1 : campos.length, 0, JSON.parse(JSON.stringify(x.campo)));
      cambio = true;
    }
    if (cambio) upd.run(JSON.stringify(campos), t.codigo);
  }
}
// Fase 380 (I5, diseño de Edwin): equipos administrables (red e infraestructura). Subtipos que faltaban,
// ubicación, precio y renta (solo se agregan).
const ADMIN_SUBTIPOS_I5 = ['DVR / NVR', 'Firewall', 'Access Point', 'UPS'];
function agregarCamposI5(db) {
  const t = db.prepare("SELECT campos FROM activos_tipos WHERE codigo = 'ADMINISTRABLE'").get();
  if (!t) return;
  const campos = JSON.parse(t.campos || '[]');
  const sub = campos.find((c) => c.k === 'subtipo');
  if (sub && sub.t === 'lista') { sub.o = sub.o || []; const iOtro = sub.o.indexOf('Otro'); for (const o of ADMIN_SUBTIPOS_I5) if (!sub.o.includes(o)) sub.o.splice(iOtro >= 0 ? sub.o.indexOf('Otro') : sub.o.length, 0, o); }
  const poner = (campo, tras) => { if (campos.some((c) => c.k === campo.k)) return; const i = tras ? campos.findIndex((c) => c.k === tras) : -1; campos.splice(i >= 0 ? i + 1 : campos.length, 0, campo); };
  poner({ k: 'ubicacion', l: 'Ubicación', t: 'texto' }, 'ip');
  poner({ k: 'precio', l: 'Precio', t: 'numero' });
  poner({ k: 'renta_mensual', l: 'Precio de renta mensual', t: 'numero' });
  db.prepare("UPDATE activos_tipos SET campos = ? WHERE codigo = 'ADMINISTRABLE'").run(JSON.stringify(campos));
}

function crearInventario(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS activos_tipos (
  codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL, plural TEXT NOT NULL, orden INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1, campos TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS activos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL, codigo TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'libre',
  sede TEXT NOT NULL DEFAULT '', operacion TEXT NOT NULL DEFAULT '', proveedor TEXT NOT NULL DEFAULT '',
  marca TEXT NOT NULL DEFAULT '', modelo TEXT NOT NULL DEFAULT '', serial TEXT NOT NULL DEFAULT '',
  datos TEXT NOT NULL DEFAULT '{}', observaciones TEXT NOT NULL DEFAULT '',
  creadoPor TEXT NOT NULL DEFAULT '', createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
  UNIQUE (tipo, codigo)
);
CREATE INDEX IF NOT EXISTS idx_activos_estado ON activos(estado, tipo);
CREATE TABLE IF NOT EXISTS activos_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT, activoId INTEGER NOT NULL, ts INTEGER NOT NULL, fecha TEXT NOT NULL,
  accion TEXT NOT NULL, estadoAntes TEXT, estadoDespues TEXT, motivo TEXT NOT NULL DEFAULT '', quien TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activos_hist ON activos_historial(activoId, ts);
CREATE TABLE IF NOT EXISTS activos_listas (
  lista TEXT NOT NULL, valor TEXT NOT NULL, orden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (lista, valor)
);
-- Fase 370 (E2): agentes (quien recibe los elementos) y asignaciones por elemento.
CREATE TABLE IF NOT EXISTS activos_agentes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, documento TEXT NOT NULL DEFAULT '',
  operacion TEXT NOT NULL DEFAULT '', sede TEXT NOT NULL DEFAULT '', activo INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activos_asignaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, activoId INTEGER NOT NULL, agenteId INTEGER NOT NULL,
  desde TEXT NOT NULL, hasta TEXT, motivoFin TEXT NOT NULL DEFAULT '', quien TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_activos_asig_activo ON activos_asignaciones(activoId, hasta);
CREATE INDEX IF NOT EXISTS idx_activos_asig_agente ON activos_asignaciones(agenteId, hasta);
CREATE UNIQUE INDEX IF NOT EXISTS ux_activos_asig_abierta ON activos_asignaciones(activoId) WHERE hasta IS NULL;
-- Fase INV6: nombre propio de cada estado (solo los renombrados; el código no cambia).
CREATE TABLE IF NOT EXISTS activos_estados (
  codigo TEXT PRIMARY KEY, nombre TEXT NOT NULL, actualizadoEn TEXT NOT NULL, actualizadoPor TEXT NOT NULL DEFAULT ''
);`);
  const ins = db.prepare('INSERT OR IGNORE INTO activos_tipos (codigo, nombre, plural, orden, campos) VALUES (?, ?, ?, ?, ?)');
  TIPOS_BASE.forEach((t, i) => ins.run(t.codigo, t.nombre, t.plural, i + 1, JSON.stringify(t.campos)));
  // Fase 376: ámbito de cada tipo; los de inmuebles se siembran (sin elementos).
  if (!db.prepare('PRAGMA table_info(activos_tipos)').all().some((c) => c.name === 'ambito')) db.exec("ALTER TABLE activos_tipos ADD COLUMN ambito TEXT NOT NULL DEFAULT 'sistemas'");
  const insI = db.prepare("INSERT OR IGNORE INTO activos_tipos (codigo, nombre, plural, orden, campos, ambito) VALUES (?, ?, ?, ?, ?, 'inmuebles')");
  TIPOS_INMUEBLES.forEach((t, i) => insI.run(t.codigo, t.nombre, t.plural, 100 + i, JSON.stringify(t.campos)));
  // Fase INV2 (HTML de Edwin, «Se asigna a agentes»): los tipos de siempre siguen como hoy (se asignan), menos los
  // equipos administrables y los inmuebles, que nunca se asignaron a un agente. Solo agrega una columna: no borra nada.
  if (!db.prepare('PRAGMA table_info(activos_tipos)').all().some((c) => c.name === 'asignable')) {
    db.exec('ALTER TABLE activos_tipos ADD COLUMN asignable INTEGER NOT NULL DEFAULT 1');
    db.exec("UPDATE activos_tipos SET asignable = 0 WHERE codigo = 'ADMINISTRABLE' OR ambito = 'inmuebles'");
  }
}

function crearActas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS activos_actas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, numero INTEGER NOT NULL UNIQUE, tipo TEXT NOT NULL,
  agenteId INTEGER NOT NULL, fecha TEXT NOT NULL, agente TEXT NOT NULL, elementos TEXT NOT NULL,
  quien TEXT NOT NULL DEFAULT '', firmadaKey TEXT, firmadaEn TEXT, firmadaPor TEXT, firmadaBytes INTEGER
);
CREATE INDEX IF NOT EXISTS idx_activos_actas_agente ON activos_actas(agenteId, numero);`);
  // Fase 372 (E4): copia del texto del acta al crearla (el texto se edita en Ajustes; las actas viejas no cambian).
  const cols = db.prepare('PRAGMA table_info(activos_actas)').all().map((c) => c.name);
  if (!cols.includes('texto')) db.exec('ALTER TABLE activos_actas ADD COLUMN texto TEXT');
  // Fase 379 (I4): automáticas (agenteId 0 = sin agente), motivo, técnico y anulación (un acta no se borra).
  for (const [c, def] of [['auto', 'INTEGER NOT NULL DEFAULT 0'], ['motivo', "TEXT NOT NULL DEFAULT ''"], ['tecnico', "TEXT NOT NULL DEFAULT ''"], ['sede', "TEXT NOT NULL DEFAULT ''"],
    ['anuladaEn', 'TEXT'], ['anuladaPor', 'TEXT'], ['anuladaMotivo', 'TEXT']]) if (!cols.includes(c)) db.exec('ALTER TABLE activos_actas ADD COLUMN ' + c + ' ' + def);
  // Fase INV4 (HTML de Edwin): «Por completar» → «Por firmar» → «Firmada». Un acta automática nace por completar:
  // se completan la fecha, quién entrega o recibe por Sistemas, el técnico y las observaciones, y se genera el PDF.
  // Solo agrega columnas. Las que ya existían: las manuales ya se imprimieron al crearlas (quedan «por firmar»);
  // las automáticas sin firmar quedan «por completar».
  if (!cols.includes('generadaEn')) {
    for (const [c, def] of [['generadaEn', 'TEXT'], ['generadaPor', "TEXT NOT NULL DEFAULT ''"], ['fechaActa', "TEXT NOT NULL DEFAULT ''"], ['entrega', "TEXT NOT NULL DEFAULT ''"], ['observaciones', "TEXT NOT NULL DEFAULT ''"]]) db.exec('ALTER TABLE activos_actas ADD COLUMN ' + c + ' ' + def);
    db.exec("UPDATE activos_actas SET generadaEn = fecha, generadaPor = quien, fechaActa = substr(fecha, 1, 10) WHERE auto = 0 OR firmadaKey IS NOT NULL");
  }
}

function crearTextos(db) {
  db.exec('CREATE TABLE IF NOT EXISTS activos_textos (clave TEXT PRIMARY KEY, valor TEXT NOT NULL, updatedAt TEXT NOT NULL, quien TEXT NOT NULL DEFAULT \'\')');
}

function crearTablas(db) { crearInventario(db); crearActas(db); crearTextos(db); }

module.exports = { crearTablas, agregarCamposI2, agregarCamposI5 };
