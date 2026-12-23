// orlant-correo.js — F3 (22/12/2026, pedido de Edwin): «Gestión correo» de ORLANT.
//
// Nace de la parte «Gestión correo» del HTML de una sola página de Edwin (vive fuera del repo; la pantalla la genera
// scripts/orlant/generar-correo.js). Allí todo quedaba en el navegador de cada persona (IndexedDB); aquí vive en SQLite,
// registro por registro, para que supervisor y asesoras trabajen sobre los mismos datos sin pisarse. Las reglas son las
// del HTML:
//  - cada registro lleva cantidad (entera, mínimo 1), los campos configurados, una observación opcional y la fecha y hora
//    del servidor (hora de Colombia); solo se acepta un valor que esté en la lista del campo (coRegistrar);
//  - la asesora solo ve lo suyo y solo elimina lo suyo de HOY; el supervisor elimina cualquiera (coBorrarReg);
//  - quitar un campo o una opción no toca lo ya registrado; cambiarle el texto a una opción lo cambia también en los
//    registros que la tenían (coEditarOp);
//  - los promedios van por día hábil: lunes a viernes sin festivos, hasta hoy, más cualquier día con registros
//    (coDiasPeriodo). Los festivos son los de la malla (malla-casos.js), no una lista aparte.
// Lo que cambia frente al HTML:
//  - las asesoras son los usuarios ASESOR de ORLANT de la plataforma, activados aquí uno por uno (no nombres a mano);
//  - un campo sin opciones todavía no se pide (en el HTML, recién creado, no dejaba registrar a nadie);
//  - eliminar un registro lo marca (borradoAt) en vez de borrar la fila: sale de todas partes, y queda quién y cuándo;
//  - cada cambio de campos lleva la versión que tenía la pantalla: si otra persona los cambió antes, 409 y se recarga.
// Los mensajes de error, la auditoría (correo_cambios) y el Historial llevan solo ids y conteos, nunca lo registrado.
'use strict';

const crypto = require('crypto');
const { CAMPANA, ahora } = require('./orlant-sta');
const { CAMPOS_INICIALES } = require('./orlant-correo-listas');
const { taparNumeros } = require('./datos-paciente');

// Las tablas (server/db.js las deja fuera de la versión de los datos: ninguna respuesta en caché las lee).
const TABLAS = Object.freeze(['correo_config', 'correo_campos', 'correo_asesores', 'correo_registros', 'correo_cambios']);
const MAX_CANTIDAD = 100000;
const MAX_OBS = 2000;
const MAX_CAMPOS = 20;
const MAX_OPCIONES = 1000;
const MAX_NOMBRE = 60; // de un campo
const MAX_OPCION = 150;
// Columnas fijas del registro y del Excel: un campo no puede llamarse igual (taparía la columna).
const NOMBRES_FIJOS = ['fecha', 'hora', 'asesor', 'cantidad', 'observación', 'observacion'];
// La lectura parcial (estado) solo vale contra este arranque del servidor: si la base se restaura, la pantalla lee todo.
const EPOCA = crypto.randomBytes(6).toString('hex');

class CorreoError extends Error {
  constructor(status, mensaje) { super(mensaje); this.status = status; }
}

const limpio = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '');
const igualTexto = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');
const objeto = (b) => (b && typeof b === 'object' && !Array.isArray(b) ? b : {});

// ── Tablas ──
const _listas = new WeakSet();
function asegurarTablas(db) {
  if (_listas.has(db)) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS correo_config (
      campana TEXT PRIMARY KEY,
      version INTEGER NOT NULL DEFAULT 1,       -- sube con cada cambio de campos u opciones
      campoSeq INTEGER NOT NULL DEFAULT 100,    -- consecutivo del id de un campo nuevo (F100, F101…)
      updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS correo_campos (
      campana TEXT NOT NULL,
      id TEXT NOT NULL,
      nombre TEXT NOT NULL,
      obligatorio INTEGER NOT NULL DEFAULT 1,
      orden INTEGER NOT NULL,
      opciones TEXT NOT NULL DEFAULT '[]',      -- lista de textos (JSON), en su orden
      eliminadoAt TEXT,                         -- deja de pedirse y de mostrarse; lo registrado conserva su valor
      PRIMARY KEY (campana, id)
    );
    CREATE TABLE IF NOT EXISTS correo_asesores (
      campana TEXT NOT NULL,
      userId INTEGER NOT NULL,
      nombre TEXT NOT NULL DEFAULT '',          -- el último que se le conoció, por si su usuario se elimina
      activo INTEGER NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL,
      PRIMARY KEY (campana, userId)
    );
    CREATE TABLE IF NOT EXISTS correo_registros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,                      -- hora de Colombia: AAAA-MM-DD HH:MM:SS
      asesorId INTEGER NOT NULL,
      cantidad INTEGER NOT NULL CHECK (typeof(cantidad) = 'integer' AND cantidad >= 1),
      valores TEXT NOT NULL DEFAULT '{}',       -- { idDelCampo: opción }
      obs TEXT NOT NULL DEFAULT '',
      clave TEXT NOT NULL,                      -- la pone la pantalla: el mismo envío dos veces es un solo registro
      borradoAt TEXT,
      borradoPor TEXT,
      UNIQUE (campana, asesorId, clave)
    );
    CREATE INDEX IF NOT EXISTS idx_correo_registros_fecha ON correo_registros (campana, fecha, asesorId, cantidad) WHERE borradoAt IS NULL;
    CREATE INDEX IF NOT EXISTS idx_correo_registros_asesor ON correo_registros (campana, asesorId, fecha, cantidad) WHERE borradoAt IS NULL;
    -- Auditoría, solo de agregar: qué se hizo, quién y sobre qué id. Nunca el contenido de un registro. Su consecutivo
    -- también dice si algo cambió desde la última lectura de una pantalla (estado).
    CREATE TABLE IF NOT EXISTS correo_cambios (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      accion TEXT NOT NULL,
      por TEXT NOT NULL DEFAULT '',
      asesorId INTEGER,                         -- de quién es el registro o a quién se activó; NULL = de todos (campos)
      registroId INTEGER,
      campoId TEXT,
      detalle TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_correo_cambios_asesor ON correo_cambios (campana, asesorId, seq);
  `);
  // La primera vez: los campos y opciones del HTML de Edwin.
  db.transaction(() => {
    const nueva = db.prepare('INSERT OR IGNORE INTO correo_config (campana, version, campoSeq, updatedAt) VALUES (?, 1, 100, ?)').run(CAMPANA, ahora()).changes;
    if (!nueva) return;
    const ins = db.prepare('INSERT INTO correo_campos (campana, id, nombre, obligatorio, orden, opciones) VALUES (?, ?, ?, ?, ?, ?)');
    CAMPOS_INICIALES.forEach((c, i) => ins.run(CAMPANA, c.id, c.nombre, c.obligatorio ? 1 : 0, i + 1, JSON.stringify(c.opciones)));
  })();
  _listas.add(db);
}

function anotar(db, { accion, por, asesorId = null, registroId = null, campoId = null, detalle = '', d }) {
  db.prepare('INSERT INTO correo_cambios (campana, fecha, accion, por, asesorId, registroId, campoId, detalle) VALUES (?,?,?,?,?,?,?,?)')
    .run(CAMPANA, ahora(d), accion, String(por || '').slice(0, 120), asesorId, registroId, campoId, detalle);
}

// ── Campos y opciones ──
function config(db) {
  asegurarTablas(db);
  return {
    version: db.prepare('SELECT version FROM correo_config WHERE campana = ?').get(CAMPANA).version,
    campos: db.prepare('SELECT id, nombre, obligatorio, opciones FROM correo_campos WHERE campana = ? AND eliminadoAt IS NULL ORDER BY orden, id').all(CAMPANA)
      .map((c) => ({ id: c.id, nombre: c.nombre, obligatorio: !!c.obligatorio, opciones: JSON.parse(c.opciones) })),
  };
}

function campoDe(cfg, id) {
  const c = typeof id === 'string' ? cfg.campos.find((x) => x.id === id) : null;
  if (!c) throw new CorreoError(404, 'Ese campo ya no existe');
  return c;
}
function nombreDeCampo(cfg, texto, propio) {
  const n = limpio(texto);
  if (!n) throw new CorreoError(400, 'Escribe el nombre del campo');
  if (n.length > MAX_NOMBRE) throw new CorreoError(400, `El nombre del campo es muy largo (máximo ${MAX_NOMBRE} caracteres)`);
  if (NOMBRES_FIJOS.includes(n.toLocaleLowerCase('es'))) throw new CorreoError(400, 'Ese nombre ya lo usa el registro (Fecha, Hora, Asesor, Cantidad u Observación)');
  if (cfg.campos.some((c) => c.id !== propio && igualTexto(c.nombre, n))) throw new CorreoError(400, 'Ya existe un campo con ese nombre');
  return n;
}
function textoDeOpcion(campo, texto, propia) {
  const t = limpio(texto);
  if (!t) throw new CorreoError(400, 'Escribe la opción');
  if (t.length > MAX_OPCION) throw new CorreoError(400, `La opción es muy larga (máximo ${MAX_OPCION} caracteres)`);
  if (campo.opciones.some((o) => o !== propia && igualTexto(o, t))) throw new CorreoError(400, 'Esa opción ya existe');
  return t;
}
function opcionDe(campo, texto) {
  if (typeof texto !== 'string' || !campo.opciones.includes(texto)) throw new CorreoError(404, 'Esa opción ya no está en la lista');
  return texto;
}

// Cada acción recibe la configuración ya leída, cambia lo suyo y devuelve qué hizo (null = no había nada que cambiar).
const CAMBIOS = {
  crearCampo(db, cfg, b) {
    if (cfg.campos.length >= MAX_CAMPOS) throw new CorreoError(400, `Máximo ${MAX_CAMPOS} campos`);
    const nombre = nombreDeCampo(cfg, b.nombre);
    const id = 'F' + db.prepare('SELECT campoSeq FROM correo_config WHERE campana = ?').get(CAMPANA).campoSeq;
    db.prepare('UPDATE correo_config SET campoSeq = campoSeq + 1 WHERE campana = ?').run(CAMPANA);
    const orden = db.prepare('SELECT COALESCE(MAX(orden), 0) + 1 n FROM correo_campos WHERE campana = ?').get(CAMPANA).n;
    db.prepare("INSERT INTO correo_campos (campana, id, nombre, obligatorio, orden, opciones) VALUES (?, ?, ?, 1, ?, '[]')").run(CAMPANA, id, nombre, orden);
    return { campo: id, que: 'campo creado' };
  },
  renombrarCampo(db, cfg, b) {
    const c = campoDe(cfg, b.campo), nombre = nombreDeCampo(cfg, b.nombre, c.id);
    if (nombre === c.nombre) return null;
    db.prepare('UPDATE correo_campos SET nombre = ? WHERE campana = ? AND id = ?').run(nombre, CAMPANA, c.id);
    return { campo: c.id, que: 'campo renombrado' };
  },
  eliminarCampo(db, cfg, b) {
    const c = campoDe(cfg, b.campo);
    db.prepare('UPDATE correo_campos SET eliminadoAt = ? WHERE campana = ? AND id = ?').run(ahora(), CAMPANA, c.id);
    return { campo: c.id, que: 'campo eliminado' };
  },
  moverCampo(db, cfg, b) {
    const c = campoDe(cfg, b.campo), i = cfg.campos.indexOf(c);
    if (b.paso !== -1 && b.paso !== 1) throw new CorreoError(400, 'Movimiento inválido');
    const otro = cfg.campos[i + b.paso];
    if (!otro) return null;
    const orden = cfg.campos.slice();
    orden[i] = otro; orden[i + b.paso] = c;
    const up = db.prepare('UPDATE correo_campos SET orden = ? WHERE campana = ? AND id = ?');
    orden.forEach((x, k) => up.run(k + 1, CAMPANA, x.id));
    return { campo: c.id, que: b.paso < 0 ? 'campo subido' : 'campo bajado' };
  },
  obligatorio(db, cfg, b) {
    const c = campoDe(cfg, b.campo);
    if (typeof b.obligatorio !== 'boolean') throw new CorreoError(400, 'Indica si el campo es obligatorio');
    if (c.obligatorio === b.obligatorio) return null;
    db.prepare('UPDATE correo_campos SET obligatorio = ? WHERE campana = ? AND id = ?').run(b.obligatorio ? 1 : 0, CAMPANA, c.id);
    return { campo: c.id, que: b.obligatorio ? 'campo obligatorio' : 'campo opcional' };
  },
  agregarOpcion(db, cfg, b) {
    const c = campoDe(cfg, b.campo);
    if (c.opciones.length >= MAX_OPCIONES) throw new CorreoError(400, `Máximo ${MAX_OPCIONES} opciones por campo`);
    const t = textoDeOpcion(c, b.opcion);
    guardarOpciones(db, c.id, c.opciones.concat(t).sort((x, y) => x.localeCompare(y, 'es')));
    return { campo: c.id, que: 'opción agregada' };
  },
  editarOpcion(db, cfg, b) {
    const c = campoDe(cfg, b.campo), vieja = opcionDe(c, b.opcion), nueva = textoDeOpcion(c, b.nueva, vieja);
    if (nueva === vieja) return null;
    guardarOpciones(db, c.id, c.opciones.map((o) => (o === vieja ? nueva : o)));
    // Los registros que la tenían quedan con el texto nuevo (los eliminados también, pero no se cuentan).
    const ruta = '$.' + c.id;
    const registros = db.prepare('SELECT COUNT(*) n FROM correo_registros WHERE campana = ? AND borradoAt IS NULL AND json_extract(valores, ?) = ?').get(CAMPANA, ruta, vieja).n;
    db.prepare('UPDATE correo_registros SET valores = json_set(valores, ?, ?) WHERE campana = ? AND json_extract(valores, ?) = ?').run(ruta, nueva, CAMPANA, ruta, vieja);
    return { campo: c.id, que: 'opción editada', registros };
  },
  eliminarOpcion(db, cfg, b) {
    const c = campoDe(cfg, b.campo), t = opcionDe(c, b.opcion);
    guardarOpciones(db, c.id, c.opciones.filter((o) => o !== t));
    return { campo: c.id, que: 'opción eliminada' };
  },
};
function guardarOpciones(db, id, lista) {
  db.prepare('UPDATE correo_campos SET opciones = ? WHERE campana = ? AND id = ?').run(JSON.stringify(lista), CAMPANA, id);
}

// Un cambio de campos u opciones, todo o nada. b = { version, accion, … }; `version` es la que tenía la pantalla.
function cambiarConfig(db, b, por) {
  asegurarTablas(db);
  b = objeto(b);
  if (typeof b.accion !== 'string' || !Object.prototype.hasOwnProperty.call(CAMBIOS, b.accion)) throw new CorreoError(400, 'Cambio inválido');
  if (!Number.isInteger(b.version)) throw new CorreoError(400, 'Falta la versión de los campos');
  let r = null;
  db.transaction(() => {
    const cfg = config(db);
    if (b.version !== cfg.version) throw new CorreoError(409, 'Otra persona cambió los campos mientras tanto. Ya ves los actuales: revisa y vuelve a hacer tu cambio.');
    r = CAMBIOS[b.accion](db, cfg, b);
    if (!r) return;
    db.prepare('UPDATE correo_config SET version = version + 1, updatedAt = ? WHERE campana = ?').run(ahora(), CAMPANA);
    const c = config(db).campos.find((x) => x.id === r.campo);
    r.detalle = r.que + (c ? ` (${c.opciones.length} opciones)` : '') + (r.registros ? `, ${r.registros} registros actualizados` : '');
    anotar(db, { accion: b.accion, por, campoId: r.campo, detalle: r.detalle });
  })();
  return { cambio: !!r, campo: r ? r.campo : null, detalle: r ? r.detalle : '', registros: (r && r.registros) || 0, config: config(db) };
}

// ── Asesoras ──
function estaActiva(db, userId) {
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM correo_asesores WHERE campana = ? AND userId = ? AND activo = 1').get(CAMPANA, Number(userId));
}
const usuariaDeOrlant = (db, id) => db.prepare("SELECT id, nombre FROM users WHERE id = ? AND rol = 'ASESOR' AND asesorCampana = ? AND active = 1").get(id, CAMPANA);
function activar(db, { id, activo, por }) {
  asegurarTablas(db);
  const uid = typeof id === 'string' && /^\d{1,12}$/.test(id) ? Number(id) : id;
  if (!Number.isInteger(uid) || uid < 1) throw new CorreoError(400, 'Asesor inválido');
  if (typeof activo !== 'boolean') throw new CorreoError(400, 'Indica si el asesor queda activo');
  let cambio = false;
  db.transaction(() => {
    const u = usuariaDeOrlant(db, uid);
    const fila = db.prepare('SELECT nombre, activo FROM correo_asesores WHERE campana = ? AND userId = ?').get(CAMPANA, uid);
    // Desactivar se puede siempre; activar, solo a quien hoy es asesor activo de ORLANT en la plataforma.
    if (!u && (activo || !fila)) throw new CorreoError(404, 'Ese usuario no es un asesor activo de ORLANT');
    if (!!(fila && fila.activo) === activo) return;
    db.prepare(`INSERT INTO correo_asesores (campana, userId, nombre, activo, updatedAt) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (campana, userId) DO UPDATE SET nombre = excluded.nombre, activo = excluded.activo, updatedAt = excluded.updatedAt`)
      .run(CAMPANA, uid, u ? u.nombre : fila.nombre, activo ? 1 : 0, ahora());
    anotar(db, { accion: activo ? 'activar' : 'desactivar', por, asesorId: uid });
    cambio = true;
  })();
  return { id: uid, activo, cambio };
}
// Las de Gestión correo (activadas alguna vez o con registros), con sus totales, y las de ORLANT que faltan por activar.
function asesores(db) {
  asegurarTablas(db);
  const deOrlant = new Map(db.prepare("SELECT id, nombre FROM users WHERE rol = 'ASESOR' AND asesorCampana = ? AND active = 1").all(CAMPANA).map((u) => [u.id, u.nombre]));
  const tot = new Map(db.prepare('SELECT asesorId id, SUM(cantidad) correos, COUNT(*) registros FROM correo_registros WHERE campana = ? AND borradoAt IS NULL GROUP BY asesorId').all(CAMPANA).map((t) => [t.id, t]));
  const nombreDe = db.prepare('SELECT nombre FROM users WHERE id = ?');
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.id - b.id;
  const propias = db.prepare('SELECT userId id, nombre, activo FROM correo_asesores WHERE campana = ?').all(CAMPANA).map((a) => {
    const t = tot.get(a.id), u = deOrlant.get(a.id) || (nombreDe.get(a.id) || {}).nombre;
    return { id: a.id, nombre: u || a.nombre, activo: !!a.activo, enOrlant: deOrlant.has(a.id), correos: t ? t.correos : 0, registros: t ? t.registros : 0 };
  }).sort(porNombre);
  const ya = new Set(propias.map((a) => a.id));
  return { asesores: propias, porActivar: [...deOrlant].filter(([id]) => !ya.has(id)).map(([id, nombre]) => ({ id, nombre })).sort(porNombre) };
}

// ── Registros ──
// Si no pasa y los campos cambiaron desde que se abrió el formulario (`version`), es 409: la pantalla los recarga.
function validarRegistro(cfg, b) {
  b = objeto(b);
  if (typeof b.cantidad !== 'number' || !Number.isInteger(b.cantidad) || b.cantidad < 1) throw new CorreoError(400, 'La cantidad debe ser un número entero, mínimo 1');
  if (b.cantidad > MAX_CANTIDAD) throw new CorreoError(400, 'La cantidad es demasiado grande (máximo 100.000)');
  if (b.obs != null && typeof b.obs !== 'string') throw new CorreoError(400, 'Observación inválida');
  const obs = String(b.obs || '').trim();
  if (obs.length > MAX_OBS) throw new CorreoError(400, `La observación es muy larga (máximo ${MAX_OBS} caracteres)`);
  const cambio = b.version !== undefined && b.version !== cfg.version;
  const mal = (m) => new CorreoError(cambio ? 409 : 400, cambio ? 'El supervisor cambió los campos del formulario. Revísalo y vuelve a guardar.' : m);
  const valores = objeto(b.valores), out = {};
  for (const k of Object.keys(valores)) if (valores[k] !== '' && !cfg.campos.some((c) => c.id === k)) throw mal('El formulario trae un campo que no existe');
  for (const c of cfg.campos) {
    const v = Object.prototype.hasOwnProperty.call(valores, c.id) ? valores[c.id] : '';
    if (v != null && typeof v !== 'string') throw mal(`Elige una opción de la lista de ${c.nombre}`);
    const t = limpio(v);
    if (!t) { if (c.obligatorio && c.opciones.length) throw mal(`Completa el campo ${c.nombre}`); continue; }
    if (!c.opciones.includes(t)) throw mal(`Elige una opción de la lista de ${c.nombre}`);
    out[c.id] = t;
  }
  return { cantidad: b.cantidad, valores: out, obs };
}

// Un registro nuevo de la asesora. `d` (Date) solo lo usan las pruebas.
function registrar(db, asesora, b, d) {
  asegurarTablas(db);
  b = objeto(b);
  const clave = b.clave === undefined ? crypto.randomUUID() : b.clave;
  if (typeof clave !== 'string' || !/^[\w-]{8,64}$/.test(clave)) throw new CorreoError(400, 'Envío inválido');
  const id = Number(asesora.id);
  let out;
  db.transaction(() => {
    if (!estaActiva(db, id)) throw new CorreoError(403, 'Tu usuario no está activo para Gestión correo');
    const previo = db.prepare('SELECT id, fecha, cantidad, borradoAt FROM correo_registros WHERE campana = ? AND asesorId = ? AND clave = ?').get(CAMPANA, id, clave);
    if (previo) {
      if (previo.borradoAt) throw new CorreoError(409, 'Ese registro ya se eliminó');
      out = { id: previo.id, fecha: previo.fecha, cantidad: previo.cantidad, repetido: true };
      return;
    }
    const r = validarRegistro(config(db), b), fecha = ahora(d);
    const nuevo = Number(db.prepare('INSERT INTO correo_registros (campana, fecha, asesorId, cantidad, valores, obs, clave) VALUES (?,?,?,?,?,?,?)')
      .run(CAMPANA, fecha, id, r.cantidad, JSON.stringify(r.valores), r.obs, clave).lastInsertRowid);
    if (asesora.nombre) db.prepare('UPDATE correo_asesores SET nombre = ? WHERE campana = ? AND userId = ? AND nombre <> ?').run(String(asesora.nombre), CAMPANA, id, String(asesora.nombre));
    anotar(db, { accion: 'registrar', por: asesora.etiqueta, asesorId: id, registroId: nuevo, d });
    out = { id: nuevo, fecha, cantidad: r.cantidad, repetido: false };
  })();
  return out;
}

// Eliminar. Con `asesorId` (la asesora): solo si es suyo y de hoy. Sin él (el gestor): cualquiera.
function borrar(db, { id, asesorId = null, por, d }) {
  asegurarTablas(db);
  const n = typeof id === 'string' && /^\d{1,15}$/.test(id) ? Number(id) : NaN;
  if (!Number.isInteger(n)) throw new CorreoError(400, 'Registro inválido');
  let out;
  db.transaction(() => {
    const r = db.prepare('SELECT id, fecha, asesorId, cantidad FROM correo_registros WHERE campana = ? AND id = ? AND borradoAt IS NULL').get(CAMPANA, n);
    if (!r || (asesorId != null && r.asesorId !== Number(asesorId))) throw new CorreoError(404, 'Ese registro ya no existe');
    if (asesorId != null && r.fecha.slice(0, 10) !== ahora(d).slice(0, 10)) throw new CorreoError(403, 'Solo puedes eliminar los registros de hoy');
    db.prepare('UPDATE correo_registros SET borradoAt = ?, borradoPor = ? WHERE id = ?').run(ahora(d), String(por || '').slice(0, 120), r.id);
    anotar(db, { accion: 'eliminar', por, asesorId: r.asesorId, registroId: r.id, d });
    out = { id: r.id, asesorId: r.asesorId, cantidad: r.cantidad };
  })();
  return out;
}

// ── Lecturas ──
const RE_MES = /^\d{4}-(0[1-9]|1[0-2])$/;
// 'AAAA-MM,AAAA-MM' -> lista; 'todos' -> null.
function leerMeses(txt) {
  if (txt === 'todos') return null;
  const l = typeof txt === 'string' && txt ? txt.split(',') : [];
  if (l.length > 600 || l.some((m) => !RE_MES.test(m))) throw new CorreoError(400, 'Meses inválidos');
  return [...new Set(l)];
}
function hayRegistros(db) {
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM correo_registros WHERE campana = ? AND borradoAt IS NULL LIMIT 1').get(CAMPANA);
}
// Los meses que tienen registros, del más nuevo al más viejo (de una asesora o de todas).
function mesesConRegistros(db, asesorId = null) {
  asegurarTablas(db);
  return db.prepare(`SELECT substr(fecha, 1, 7) mes, SUM(cantidad) correos, COUNT(*) registros FROM correo_registros
                     WHERE campana = ? AND borradoAt IS NULL${asesorId == null ? '' : ' AND asesorId = ?'} GROUP BY mes ORDER BY mes DESC`)
    .all(...[CAMPANA].concat(asesorId == null ? [] : [Number(asesorId)]));
}
function registrosDe(db, meses, asesorId, campos) {
  const q = db.prepare(`SELECT id, fecha, asesorId, cantidad, valores, obs FROM correo_registros
                        WHERE campana = ? AND borradoAt IS NULL AND fecha >= ? AND fecha < ?${asesorId == null ? '' : ' AND asesorId = ?'} ORDER BY fecha, id`);
  const out = [];
  for (const m of meses) {
    for (const r of q.iterate(...[CAMPANA, m, m + '-99'].concat(asesorId == null ? [] : [Number(asesorId)]))) {
      const v = JSON.parse(r.valores), valores = {};
      for (const c of campos) if (v[c.id]) valores[c.id] = v[c.id]; // los campos eliminados ya no se muestran
      const f = { id: r.id, fecha: r.fecha, asesor: r.asesorId, cantidad: r.cantidad, valores };
      if (asesorId == null) f.obs = r.obs; // la asesora no la ve en su lista (como en el HTML)
      out.push(f);
    }
  }
  return out;
}
// «Algo cambió desde mi última lectura»: para el gestor cuenta todo; para una asesora, solo lo suyo y los campos.
function revActual(db, asesorId = null) {
  const max = (cond, ...p) => db.prepare(`SELECT MAX(seq) m FROM correo_cambios WHERE campana = ?${cond}`).get(CAMPANA, ...p).m || 0;
  const n = asesorId == null ? max('') : Math.max(max(' AND asesorId IS NULL'), max(' AND asesorId = ?', Number(asesorId)));
  return EPOCA + '-' + n;
}
function festivos(db, desde, hasta) { return Object.keys(require('./malla-casos').festivosEnRango(db, desde, hasta)).sort(); }

// Lo que necesita una pantalla. Los registros van por meses: con años de datos, abrir solo baja el mes actual.
//   meses: los que la pantalla va a mostrar («AAAA-MM,…» o «todos»); tengo: los que ya tiene; rev: el de su última lectura.
// Si nada cambió desde ese rev (`igual`), solo van los registros de los meses que le faltan; si cambió, va todo lo que
// pidió, y la pantalla reemplaza lo que tenía. `traidos` dice de qué meses son los registros de la respuesta.
function estado(db, { asesora = null, meses, tengo, rev } = {}) {
  const cfg = config(db);
  const asesorId = asesora ? Number(asesora.id) : null;
  const indice = mesesConRegistros(db, asesorId);
  const pedidos = leerMeses(meses) || indice.map((m) => m.mes);
  const revision = revActual(db, asesorId);
  const igual = rev === revision;
  const ya = igual ? new Set(leerMeses(tengo) || []) : new Set();
  const traidos = pedidos.filter((m) => !ya.has(m));
  const hoy = ahora();
  const out = { vista: asesora ? 'asesor' : 'supervisor', rev: revision, igual, ahora: hoy, traidos, registros: registrosDe(db, traidos, asesorId, cfg.campos) };
  if (igual) return out;
  const primero = indice.length ? indice[indice.length - 1].mes : hoy.slice(0, 7);
  Object.assign(out, { config: cfg, meses: indice, festivos: festivos(db, primero + '-01', hoy.slice(0, 10)) });
  if (asesora) out.yo = { id: asesorId, nombre: asesora.nombre || '' };
  else Object.assign(out, asesores(db));
  return out;
}

// ── Totales sin datos personales (para la vista del cliente, F4) ──
const masDias = (dia, n) => new Date(Date.parse(dia + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const diaSemana = (dia) => new Date(dia + 'T00:00:00Z').getUTCDay(); // 0 = domingo
const lunesDe = (dia) => masDias(dia, -((diaSemana(dia) + 6) % 7));
const finDeMes = (mes) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);
const unDecimal = (n) => Math.round(n * 10) / 10;
// Los días del periodo, como en el HTML (coDiasPeriodo): los hábiles hasta hoy, más cualquiera con registros.
function diasDelPeriodo(conRegistros, meses, hoy, fest) {
  if (meses ? !meses.length : !conRegistros.length) return [];
  const m = meses && meses.slice().sort();
  const ini = m ? m[0] + '-01' : conRegistros[0];
  const ultimo = m ? finDeMes(m[m.length - 1]) : hoy;
  const fin = ultimo > hoy ? hoy : ultimo;
  const dias = new Set(conRegistros.filter((d) => d >= ini && d <= fin)), libres = new Set(fest);
  for (let d = ini; d <= fin; d = masDias(d, 1)) if (diaSemana(d) % 6 && !libres.has(d)) dias.add(d);
  return [...dias].filter((d) => !m || m.includes(d.slice(0, 7))).sort();
}
// Cuántos correos y registros hay por día, semana (el lunes) y mes. NUNCA lleva asesoras (ni nombre ni id), observación
// ni los valores de los campos: solo números y fechas. meses: lista de AAAA-MM, o null para todos. `d`: para las pruebas.
// asesor (23/12/2026): solo lo manda la ruta de quien gestiona.
function totales(db, { meses = null, asesor = null, d } = {}) {
  asegurarTablas(db);
  const hoy = ahora(d).slice(0, 10), indice = mesesConRegistros(db);
  const elegidos = meses && leerMeses(meses.join(','));
  const filas = db.prepare(`SELECT substr(fecha, 1, 10) dia, SUM(cantidad) correos, COUNT(*) registros FROM correo_registros
                            WHERE campana = ? AND borradoAt IS NULL${asesor ? ' AND asesorId = ?' : ''} GROUP BY dia ORDER BY dia`).all(...[CAMPANA].concat(asesor ? [Number(asesor)] : []))
    .filter((f) => !elegidos || elegidos.includes(f.dia.slice(0, 7)));
  const sumar = (campo) => filas.reduce((t, f) => t + f[campo], 0);
  const correos = sumar('correos'), registros = sumar('registros');
  const desde = elegidos && elegidos.length ? elegidos.slice().sort()[0] + '-01' : filas.length ? filas[0].dia : hoy;
  const dias = diasDelPeriodo(filas.map((f) => f.dia), elegidos, hoy, festivos(db, desde, hoy));
  const agrupar = (claveDe) => {
    const m = new Map([...new Set(dias.map(claveDe))].map((k) => [k, { clave: k, correos: 0, registros: 0 }]));
    for (const f of filas) { const x = m.get(claveDe(f.dia)); if (x) { x.correos += f.correos; x.registros += f.registros; } }
    return [...m.values()];
  };
  const porDia = agrupar((x) => x), porSemana = agrupar(lunesDe), porMes = agrupar((x) => x.slice(0, 7));
  const mejor = filas.reduce((a, f) => (!a || f.correos > a.correos ? f : a), null);
  const promedio = (l) => (l.length ? unDecimal(correos / l.length) : 0);
  return {
    correos, registros, dias: dias.length, asesores: contarAsesores(db, elegidos, asesor),
    promedioDia: promedio(porDia), promedioSemana: promedio(porSemana), promedioMes: promedio(porMes),
    mejorDia: mejor ? { dia: mejor.dia, correos: mejor.correos } : null,
    meses: indice, porDia, porSemana, porMes,
  };
}
// Cuántas asesoras registraron en el periodo (solo el número).
function contarAsesores(db, meses, asesor) {
  if (meses && !meses.length) return 0;
  return db.prepare(`SELECT COUNT(DISTINCT asesorId) n FROM correo_registros WHERE campana = ? AND borradoAt IS NULL
                     ${meses ? `AND substr(fecha, 1, 7) IN (${meses.map(() => '?').join(',')})` : ''}${asesor ? ' AND asesorId = ?' : ''}`).get(CAMPANA, ...(meses || []), ...(asesor ? [Number(asesor)] : [])).n;
}

// ── Lo que el ORLANT nuevo muestra SOLO a quien gestiona (23/12/2026, pedido del usuario): lo mismo que ya ve en «Gestiones» y
// «Registros» del módulo. Quién lo pide lo revisa routes/orlant-totales.js. ──
const POR_PAGINA = 20;
function _donde(meses, asesor) {
  const m = meses && leerMeses(meses.join(','));
  return { sql: `campana = ? AND borradoAt IS NULL${m ? (m.length ? ` AND substr(fecha, 1, 7) IN (${m.map(() => '?').join(',')})` : ' AND 0') : ''}${asesor ? ' AND asesorId = ?' : ''}`,
    con: [CAMPANA].concat(m || [], asesor ? [Number(asesor)] : []) };
}
// Correos por asesor (y por día, para su línea) y por cada campo del formulario, de mayor a menor.
function equipo(db, { meses = null, asesor = null } = {}) {
  const w = _donde(meses, asesor), lista = asesores(db).asesores, nombres = new Map(lista.map((a) => [a.id, a.nombre]));
  const mayor = (a, b) => b.correos - a.correos || a.nombre.localeCompare(b.nombre, 'es');
  const por = new Map();
  for (const f of db.prepare(`SELECT asesorId id, substr(fecha, 1, 10) dia, SUM(cantidad) correos, COUNT(*) registros FROM correo_registros WHERE ${w.sql} GROUP BY id, dia ORDER BY dia`).all(...w.con)) {
    if (!por.has(f.id)) por.set(f.id, { nombre: nombres.get(f.id) || '—', correos: 0, registros: 0, dias: [] });
    const x = por.get(f.id); x.correos += f.correos; x.registros += f.registros; x.dias.push({ dia: f.dia, correos: f.correos });
  }
  const campos = config(db).campos.map((c) => ({ id: c.id, nombre: c.nombre, m: new Map() }));
  for (const f of db.prepare(`SELECT valores, SUM(cantidad) correos FROM correo_registros WHERE ${w.sql} GROUP BY valores`).all(...w.con)) {
    const v = JSON.parse(f.valores);
    for (const c of campos) { const k = v[c.id] || '(sin dato)'; c.m.set(k, (c.m.get(k) || 0) + f.correos); }
  }
  return {
    asesores: lista.map((a) => ({ id: String(a.id), nombre: a.nombre, activo: a.activo })), porAsesor: [...por.values()].sort(mayor),
    porCampo: campos.map((c) => ({ nombre: c.nombre, filas: [...c.m].map(([nombre, correos]) => ({ nombre, correos })).sort(mayor) })),
  };
}
// Las gestiones registradas, de la más nueva a la más vieja. La observación es texto libre: los documentos y teléfonos salen tapados,
// como en «Ver gestiones» de la STA.
function gestiones(db, { meses = null, asesor = null, pagina = 1 } = {}) {
  if (!Number.isInteger(pagina) || pagina < 1) throw new CorreoError(400, 'Página inválida');
  const campos = config(db).campos, w = _donde(meses, asesor), nombres = new Map(asesores(db).asesores.map((a) => [a.id, a.nombre]));
  const total = db.prepare(`SELECT COUNT(*) n FROM correo_registros WHERE ${w.sql}`).get(...w.con).n, paginas = Math.max(1, Math.ceil(total / POR_PAGINA)), p = Math.min(pagina, paginas);
  const lista = db.prepare(`SELECT fecha, asesorId, cantidad, valores, obs FROM correo_registros WHERE ${w.sql} ORDER BY fecha DESC, id DESC LIMIT ? OFFSET ?`).all(...w.con, POR_PAGINA, (p - 1) * POR_PAGINA).map((r) => {
    const v = JSON.parse(r.valores);
    return { fecha: r.fecha.slice(0, 16), asesor: nombres.get(r.asesorId) || '—', cantidad: r.cantidad, valores: campos.map((c) => v[c.id] || ''), observacion: taparNumeros(r.obs || '') };
  });
  return { total, pagina: p, paginas, campos: campos.map((c) => c.nombre), lista };
}

module.exports = {
  CAMPANA, TABLAS, CorreoError, asegurarTablas, MAX_CANTIDAD, MAX_OBS, MAX_CAMPOS,
  config, cambiarConfig, estaActiva, activar, asesores, registrar, borrar, estado, hayRegistros, totales, equipo, gestiones,
};
