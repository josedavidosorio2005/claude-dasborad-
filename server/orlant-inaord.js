// orlant-inaord.js — 22/12/2026 (pedido de Edwin): «Inasistencia» y «Ordenamiento 3P» de ORLANT (INA + ORD).
//
// Nacen de un HTML de una sola página de Edwin, que vive FUERA del repo (trae datos de ejemplo). Allí cada sistema guardaba
// todo su estado en el navegador; aquí vive en SQLite, registro por registro, para que el supervisor y las asesoras trabajen
// sobre lo mismo sin pisarse. Cada módulo tiene su propia base, sus asesoras y sus tipificaciones (columna `modulo`). Las
// tablas son propias (inaord_*): la Gestión STA y sus datos (sta_*) no se tocan.
//
// Reglas del HTML que se cumplen aquí:
//  - duplicado = mismo documento + fecha + código (la cita y el examen; en Ordenamiento, el ordenamiento y la orden). Un
//    paciente repetido con otro registro sí entra y muestra su histórico (cargar);
//  - asignar = los N registros libres más antiguos, con filtros (asignar); devolver y pasar = solo los pendientes;
//  - codificar = tipificación y observación obligatorias, agendas ≥ 1 si es efectiva, fecha y hora futuras si es «volver a
//    llamar»; los demás pendientes de la misma cédula pasan a esa asesora (codificar);
//  - regresar a disponibles conserva la trazabilidad: la gestión pasa a `prev` y queda quién y cuándo (regresar);
//  - eliminar una carga borra sus registros, con la opción de conservar los gestionados (borrarCarga).
// Lo que cambia por estar en el servidor:
//  - las asesoras son usuarias ASESOR de ORLANT que el supervisor habilita en cada módulo; sin eso no entran;
//  - si dos personas asignan o codifican lo mismo, gana la primera y la otra recibe un aviso (409);
//  - cada gestión queda además en inaord_gestiones, que solo se agrega; una carga eliminada queda como «Eliminada».
// Esta base trae datos de pacientes: al supervisor le llegan solo los campos que pinta su pantalla y a la asesora los de sus
// registros (y los de la misma cédula, por la trazabilidad). Nada de eso va al Historial ni a los logs.
'use strict';

const crypto = require('crypto');
const { StaError, ahora, normClave, sinCeros, esVolver, leerPedidoGestiones, transaccionRevisable, firmaDe, exigirFirma } = require('./orlant-sta');
const GM = require('./orlant-gestiones-mes');
const VER_GESTIONES = require('./orlant-ver-gestiones');

const CAMPANA = 'ORLANT';
const MAX_FILAS = 50000;
const MAX_TEXTO = 300;
const MAX_DOC = 40;
const MAX_OBS = 2000;
const RE_FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

// Los campos son los internos del HTML (en Ordenamiento sus encabezados se traducen a estos mismos nombres en el navegador).
const PACIENTE = ['PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'APELLIDO1', 'APELLIDO2'];
const MODULOS = {
  ina: {
    nombre: 'Inasistencia', caso: 'inasistencia',
    // Las columnas de la base que se guardan. HORA_SOL, HORA_CITA y CITDUR no: el HTML las oculta porque su contenido no
    // corresponde a su nombre, y nada las usa.
    campos: ['CODIGO_SEDE', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'APELLIDO1', 'APELLIDO2', 'SEXO', 'FIJO', 'CELULAR',
      'CORREO', 'FECHA_NACIMIENTO', 'DIRECCION', 'NACIONALIDAD', 'COD_MUNICIPIO', 'CITESP', 'ESPNOM', 'CITMED', 'MEDNOM', 'CITTIP', 'CITUSU',
      'FECHA_SOL', 'FECHA_CITA', 'CITTIR', 'CODIGO_ENTIDAD', 'NOMBRE_ENTIDAD', 'CITEST'],
    // Lo que muestra la ventana de codificar (DATOS_PAC y DATOS_CITA del HTML) y las tablas de la asesora.
    campos_asesora: PACIENTE.concat(['SEXO', 'FECHA_NACIMIENTO', 'CELULAR', 'FIJO', 'CORREO', 'DIRECCION', 'COD_MUNICIPIO', 'NACIONALIDAD', 'FECHA_CITA', 'FECHA_SOL',
      'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'ESPNOM', 'MEDNOM', 'NOMBRE_ENTIDAD', 'CODIGO_ENTIDAD', 'CODIGO_SEDE', 'CITTIP', 'CITTIR', 'CITEST', 'CITUSU']),
    // Lo que usan los filtros, las gráficas, las tablas y el Excel del supervisor. Sin dirección, correo, sexo ni nacimiento.
    campos_supervisor: PACIENTE.concat(['CELULAR', 'FIJO', 'FECHA_CITA', 'FECHA_SOL', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'ESPNOM', 'MEDNOM', 'NOMBRE_ENTIDAD', 'CODIGO_SEDE']),
    tipis: ['Reagendado', 'No contesta', 'Número errado', 'No desea reagendar', 'Volver a llamar', 'Ya tiene cita'],
    efectivas: ['Reagendado'],
  },
  ord: {
    nombre: 'Ordenamiento 3P', caso: 'orden',
    // Aquí APELLIDO1 y APELLIDO2 son siempre los del PACIENTE. En esta base sus encabezados son APELLIDO_1 y APELLIDO_2; los que se
    // llaman APELLIDO1 y APELLIDO2 son del MÉDICO, y el navegador los junta con su nombre en MEDNOM (COLMAP y post del HTML). La
    // «cita» es la fecha de ordenamiento y el «examen», la orden. Esta base no trae teléfonos ni fecha de solicitud.
    campos: PACIENTE.concat(['FECHA_CITA', 'CITESP', 'ESPNOM', 'CITTIP', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'CITMED', 'MEDNOM', 'DX_COD', 'DX_NOM', 'CODIGO_SEDE',
      'CODIGO_ENTIDAD', 'NOMBRE_ENTIDAD']),
    campos_asesora: PACIENTE.concat(['FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'CITTIP', 'CITESP', 'ESPNOM', 'CITMED', 'MEDNOM', 'DX_COD', 'DX_NOM', 'CODIGO_SEDE',
      'CODIGO_ENTIDAD', 'NOMBRE_ENTIDAD']),
    campos_supervisor: PACIENTE.concat(['FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'ESPNOM', 'MEDNOM', 'NOMBRE_ENTIDAD', 'CODIGO_SEDE', 'DX_NOM']),
    tipis: ['Agendado', 'No contesta', 'Número errado', 'No desea agendar', 'Volver a llamar', 'Ya tiene cita'],
    efectivas: ['Agendado'],
  },
};
function modulo(id) {
  const m = Object.prototype.hasOwnProperty.call(MODULOS, String(id)) ? MODULOS[id] : null;
  if (!m) throw new StaError(404, 'Ese módulo no existe');
  return m;
}

const TABLAS = ['inaord_cargas', 'inaord_casos', 'inaord_gestiones', 'inaord_asesoras', 'inaord_config', 'inaord_cambios'];
// inaord_cambios (como sta_cambios): un disparador anota qué registro cambió y de qué asesora a cuál, para mandarle a cada
// pantalla solo lo que cambió (estadoSupervisor y estadoAsesora con `desde`). Se poda sola: quien pida desde antes recibe todo.
const CAMBIOS_GUARDADOS = 100000;
const MAX_PARCIAL = 20000;
const EPOCA = crypto.randomBytes(6).toString('hex'); // cambia en cada arranque: con otra época va el estado completo
const _listas = new WeakSet();
function asegurarTablas(db) {
  if (_listas.has(db)) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS inaord_cargas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      modulo TEXT NOT NULL,
      fecha TEXT NOT NULL,
      archivo TEXT NOT NULL,
      leidas INTEGER NOT NULL DEFAULT 0,
      nuevos INTEGER NOT NULL DEFAULT 0,
      dup INTEGER NOT NULL DEFAULT 0,
      sinNum INTEGER NOT NULL DEFAULT 0,
      conHist INTEGER NOT NULL DEFAULT 0,
      por TEXT NOT NULL DEFAULT '',
      eliminados INTEGER NOT NULL DEFAULT 0,
      conservados INTEGER NOT NULL DEFAULT 0,
      eliminadaAt TEXT,
      eliminadaPor TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inaord_casos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      modulo TEXT NOT NULL,
      clave TEXT NOT NULL,
      documento TEXT NOT NULL,
      datos TEXT NOT NULL,
      cargaId INTEGER NOT NULL,
      cargaFecha TEXT NOT NULL,
      agenteId INTEGER,
      asignado TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'pendiente',
      tipi TEXT NOT NULL DEFAULT '',
      obs TEXT NOT NULL DEFAULT '',
      fg TEXT NOT NULL DEFAULT '',
      citas INTEGER NOT NULL DEFAULT 0,
      rell TEXT,
      prev TEXT,
      regresado TEXT,
      UNIQUE (modulo, clave)
    );
    CREATE INDEX IF NOT EXISTS idx_inaord_casos_doc ON inaord_casos (modulo, documento);
    CREATE INDEX IF NOT EXISTS idx_inaord_casos_agente ON inaord_casos (modulo, agenteId, estado);
    CREATE INDEX IF NOT EXISTS idx_inaord_casos_carga ON inaord_casos (cargaId);
    -- Una fila por gestión, SOLO DE AGREGAR: regresar un registro o eliminar su carga no la borra ni la cambia.
    CREATE TABLE IF NOT EXISTS inaord_gestiones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      modulo TEXT NOT NULL,
      casoId INTEGER NOT NULL,
      documento TEXT NOT NULL,
      fg TEXT NOT NULL,
      agenteId INTEGER NOT NULL,
      asesora TEXT NOT NULL DEFAULT '',
      tipi TEXT NOT NULL,
      obs TEXT NOT NULL DEFAULT '',
      citas INTEGER NOT NULL DEFAULT 0,
      cuando TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_inaord_gestiones_doc ON inaord_gestiones (modulo, documento);
    CREATE INDEX IF NOT EXISTS idx_inaord_gestiones_caso ON inaord_gestiones (casoId, fg);
    CREATE TABLE IF NOT EXISTS inaord_asesoras (
      modulo TEXT NOT NULL,
      userId INTEGER NOT NULL,
      nombre TEXT NOT NULL DEFAULT '',
      activa INTEGER NOT NULL DEFAULT 1,
      por TEXT NOT NULL DEFAULT '',
      desde TEXT NOT NULL,
      quitadaPor TEXT,
      quitadaAt TEXT,
      PRIMARY KEY (modulo, userId)
    );
    CREATE TABLE IF NOT EXISTS inaord_config (
      modulo TEXT PRIMARY KEY,
      tipis TEXT NOT NULL,
      efectivas TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inaord_cambios (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      modulo TEXT NOT NULL,
      casoId INTEGER NOT NULL,
      documento TEXT NOT NULL,
      agAntes INTEGER,
      agDespues INTEGER
    );
    CREATE TRIGGER IF NOT EXISTS inaord_cambios_i AFTER INSERT ON inaord_casos BEGIN
      INSERT INTO inaord_cambios (modulo, casoId, documento, agAntes, agDespues) VALUES (NEW.modulo, NEW.id, NEW.documento, NULL, NEW.agenteId);
    END;
    CREATE TRIGGER IF NOT EXISTS inaord_cambios_u AFTER UPDATE ON inaord_casos BEGIN
      INSERT INTO inaord_cambios (modulo, casoId, documento, agAntes, agDespues) VALUES (NEW.modulo, NEW.id, NEW.documento, OLD.agenteId, NEW.agenteId);
    END;
    CREATE TRIGGER IF NOT EXISTS inaord_cambios_d AFTER DELETE ON inaord_casos BEGIN
      INSERT INTO inaord_cambios (modulo, casoId, documento, agAntes, agDespues) VALUES (OLD.modulo, OLD.id, OLD.documento, OLD.agenteId, NULL);
    END;
    CREATE TRIGGER IF NOT EXISTS inaord_cambios_poda AFTER INSERT ON inaord_cambios WHEN NEW.seq % 1000 = 0 BEGIN
      DELETE FROM inaord_cambios WHERE seq <= NEW.seq - ${CAMBIOS_GUARDADOS};
    END;
  `);
  _listas.add(db);
}
// Último número de cambio (0 si nunca cambió nada). sqlite_sequence sigue aunque la poda borre filas.
function revActual(db) {
  const r = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'inaord_cambios'").get();
  return r ? Number(r.seq) : 0;
}

const json = (t) => { if (!t) return null; try { return JSON.parse(t); } catch (e) { return null; } };
const corto = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
function entero(v, nombre) {
  const n = typeof v === 'number' || (typeof v === 'string' && /^\d{1,12}$/.test(v)) ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < 1) throw new StaError(400, nombre + ' inválido');
  return n;
}
function listaIds(v) {
  if (!Array.isArray(v) || !v.length || v.length > MAX_FILAS) throw new StaError(400, 'Marca al menos un registro');
  return [...new Set(v.map((x) => entero(x, 'Registro')))];
}

// ── Tipificaciones de cada módulo ──
function config(db, mod) {
  const m = modulo(mod);
  asegurarTablas(db);
  const r = db.prepare('SELECT tipis, efectivas FROM inaord_config WHERE modulo = ?').get(mod);
  return r ? { tipis: JSON.parse(r.tipis), efectivas: JSON.parse(r.efectivas) } : { tipis: m.tipis.slice(), efectivas: m.efectivas.slice() };
}
// Un cambio a la vez y por nombre (no la lista entera): si dos supervisores la editan, ninguno borra lo del otro.
function cambiarTipi(db, mod, body) {
  modulo(mod);
  asegurarTablas(db);
  const b = body || {};
  const tipi = corto(b.tipi, 200);
  if (!tipi || tipi.length > 80) throw new StaError(400, 'Tipificación vacía o muy larga');
  let out;
  db.transaction(() => {
    const c = config(db, mod);
    const i = c.tipis.indexOf(tipi);
    if (b.accion !== 'crear' && i === -1) throw new StaError(409, 'Esa tipificación ya no existe');
    if (b.accion === 'crear') {
      if (c.tipis.some((t) => t.toLowerCase() === tipi.toLowerCase())) throw new StaError(409, 'Ya existe');
      if (c.tipis.length >= 60) throw new StaError(400, 'Máximo 60 tipificaciones');
      c.tipis.push(tipi);
    } else if (b.accion === 'quitar') {
      c.tipis.splice(i, 1);
      c.efectivas = c.efectivas.filter((t) => t !== tipi);
    } else if (b.accion === 'mover') {
      const j = i + (Number(b.pasos) < 0 ? -1 : 1);
      if (j >= 0 && j < c.tipis.length) { c.tipis[i] = c.tipis[j]; c.tipis[j] = tipi; }
    } else if (b.accion === 'efectiva') {
      c.efectivas = c.efectivas.filter((t) => t !== tipi);
      if (b.valor === true) c.efectivas.push(tipi);
    } else throw new StaError(400, 'Acción inválida');
    db.prepare(`INSERT INTO inaord_config (modulo, tipis, efectivas, updatedAt) VALUES (?,?,?,?)
                ON CONFLICT(modulo) DO UPDATE SET tipis = excluded.tipis, efectivas = excluded.efectivas, updatedAt = excluded.updatedAt`)
      .run(mod, JSON.stringify(c.tipis), JSON.stringify(c.efectivas), new Date().toISOString());
    out = c;
  })();
  return out;
}

// ── Asesoras de cada módulo ── las habilita el supervisor entre las usuarias ASESOR activas de ORLANT.
const SQL_USUARIA = "u.rol = 'ASESOR' AND u.asesorCampana = 'ORLANT' AND u.active = 1";
function esAsesora(db, mod, userId) {
  modulo(mod);
  asegurarTablas(db);
  return !!db.prepare(`SELECT 1 FROM inaord_asesoras a JOIN users u ON u.id = a.userId WHERE a.modulo = ? AND a.userId = ? AND a.activa = 1 AND ${SQL_USUARIA}`).get(mod, Number(userId));
}
// Todas las que alguna vez trabajaron en el módulo (las quitadas, o con la cuenta apagada, van con activo = false).
function asesoras(db, mod) {
  asegurarTablas(db);
  return db.prepare(`SELECT a.userId uid, COALESCE(u.nombre, a.nombre) nom, (a.activa = 1 AND u.id IS NOT NULL AND ${SQL_USUARIA}) vigente
                     FROM inaord_asesoras a LEFT JOIN users u ON u.id = a.userId WHERE a.modulo = ?`).all(mod)
    .sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'es') || a.uid - b.uid)
    .map((a) => ({ id: String(a.uid), nombre: a.nom, activo: a.vigente === 1 }));
}
function candidatas(db, mod) {
  asegurarTablas(db);
  return db.prepare(`SELECT u.id, u.nombre FROM users u WHERE ${SQL_USUARIA}
                     AND u.id NOT IN (SELECT userId FROM inaord_asesoras WHERE modulo = ? AND activa = 1) ORDER BY u.nombre COLLATE NOCASE, u.id`).all(mod)
    .map((u) => ({ id: String(u.id), nombre: u.nombre }));
}
function habilitarAsesora(db, mod, id, por) {
  modulo(mod);
  asegurarTablas(db);
  const u = db.prepare(`SELECT u.id, u.nombre FROM users u WHERE u.id = ? AND ${SQL_USUARIA}`).get(entero(id, 'Asesor'));
  if (!u) throw new StaError(400, 'Esa persona no es asesora activa de ORLANT');
  db.prepare(`INSERT INTO inaord_asesoras (modulo, userId, nombre, activa, por, desde) VALUES (?,?,?,1,?,?)
              ON CONFLICT(modulo, userId) DO UPDATE SET activa = 1, nombre = excluded.nombre, por = excluded.por, desde = excluded.desde, quitadaPor = NULL, quitadaAt = NULL`)
    .run(mod, u.id, u.nombre || '', corto(por, 120), ahora());
  return { id: String(u.id), nombre: u.nombre };
}
// eliminarAgente del HTML: sus pendientes vuelven a quedar sin asignar; si tiene gestiones, se conservan a su nombre.
function quitarAsesora(db, mod, id, por) {
  modulo(mod);
  asegurarTablas(db);
  const uid = entero(id, 'Asesor');
  let out;
  db.transaction(() => {
    const a = db.prepare('SELECT userId, nombre FROM inaord_asesoras WHERE modulo = ? AND userId = ? AND activa = 1').get(mod, uid);
    if (!a) throw new StaError(409, 'Esa asesora ya no está en este módulo');
    const devueltos = db.prepare("UPDATE inaord_casos SET agenteId = NULL, asignado = '' WHERE modulo = ? AND agenteId = ? AND estado = 'pendiente'").run(mod, uid).changes;
    const conGestion = !!db.prepare('SELECT 1 FROM inaord_gestiones WHERE modulo = ? AND agenteId = ? LIMIT 1').get(mod, uid);
    if (conGestion) db.prepare('UPDATE inaord_asesoras SET activa = 0, quitadaPor = ?, quitadaAt = ? WHERE modulo = ? AND userId = ?').run(corto(por, 120), ahora(), mod, uid);
    else db.prepare('DELETE FROM inaord_asesoras WHERE modulo = ? AND userId = ?').run(mod, uid);
    out = { devueltos };
  })();
  return out;
}

// ── Carga (procesarCarga del HTML, del lado del servidor) ──
// El Excel lo lee el navegador; llegan las columnas (nombres internos) y las filas como arreglos en ese orden.
function _celda(v) {
  if (typeof v === 'string') return v.trim().slice(0, MAX_TEXTO);
  if (typeof v === 'number') return normClave(v);
  return '';
}
function claveDe(d) { return normClave(d.PACIDE) + '|' + String(d.FECHA_CITA || '').slice(0, 10) + '|' + normClave(d.CODIGO_EXAMEN); }
// 28/12/2026 (pedido del usuario): como en la STA, el mismo documento o el mismo examen con los ceros de adelante y sin ellos es el mismo registro
// (en Excel, una columna numérica los pierde). Solo para reconocerlo: cada uno se guarda como vino.
const _claveIgual = (clave) => clave.split('|').map(sinCeros).join('|');
// dryRun y firma: revisar antes de guardar, igual que en la STA (orlant-sta.js, transaccionRevisable).
function cargar(db, mod, { archivo, columnas, filas, por, dryRun, firma }) {
  const m = modulo(mod);
  asegurarTablas(db);
  const nombre = corto(archivo, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(filas) || !filas.length) throw new StaError(400, 'El archivo está vacío');
  if (filas.length > MAX_FILAS) throw new StaError(400, 'Máximo ' + MAX_FILAS + ' filas por carga');
  if (!Array.isArray(columnas) || columnas.length > 200) throw new StaError(400, 'Columnas inválidas');
  const cols = columnas.map((c) => (m.campos.includes(c) ? c : null)); // una columna que no es de la base no se guarda
  if (!cols.includes('PACIDE')) throw new StaError(400, 'No encontré la columna del documento del paciente en el archivo');
  const hoy = ahora();
  const res = { leidas: 0, nuevos: 0, dup: 0, repetidas: 0, sinNum: 0, conHist: 0, sinFecha: 0, conCeros: 0, aparte: 0, dryRun: !!dryRun };
  const decisiones = [];
  transaccionRevisable(db, dryRun, () => {
    const cargaId = db.prepare('INSERT INTO inaord_cargas (modulo, fecha, archivo, por, createdAt) VALUES (?,?,?,?,?)').run(mod, hoy, nombre, corto(por, 120), new Date().toISOString()).lastInsertRowid;
    const estaba = db.prepare('SELECT 1 FROM inaord_casos WHERE modulo = ? AND documento = ? AND cargaId <> ? LIMIT 1');
    const meter = db.prepare('INSERT INTO inaord_casos (modulo, clave, documento, datos, cargaId, cargaFecha) VALUES (?,?,?,?,?,?)');
    const conHist = new Set(), hay = new Map(), enArchivo = new Set();
    for (const r of db.prepare('SELECT clave FROM inaord_casos WHERE modulo = ?').all(mod)) { const q = _claveIgual(r.clave); hay.set(q, (hay.get(q) || []).concat(r.clave)); }
    for (const f of filas) {
      if (!Array.isArray(f)) continue;
      const d = {};
      cols.forEach((c, i) => { if (c) d[c] = _celda(f[i]); });
      if (Object.values(d).every((v) => v === '')) continue;
      res.leidas++;
      const doc = normClave(d.PACIDE);
      if (!doc || doc.length > MAX_DOC) { res.sinNum++; continue; }
      d.PACIDE = doc;
      for (const k of Object.keys(d)) if (d[k] === '') delete d[k];
      const clave = claveDe(d), q = _claveIgual(clave), son = hay.get(q) || [];
      const que = enArchivo.has(q) ? 'repetida' : son.length > 1 ? 'aparte' : son.length ? 'existe' : 'nuevo';
      decisiones.push([que, q]);
      enArchivo.add(q);
      if (que === 'aparte') { res.aparte++; continue; } // ya está en más de un registro: no se adivina cuál es
      if (que !== 'nuevo') { res.dup++; if (que === 'repetida') res.repetidas++; else if (son[0] !== clave) res.conCeros++; continue; }
      meter.run(mod, clave, doc, JSON.stringify(d), cargaId, hoy);
      hay.set(q, [clave]);
      res.nuevos++;
      if (!RE_FECHA.test(d.FECHA_CITA || '')) res.sinFecha++;
      if (!conHist.has(doc) && estaba.get(mod, doc, cargaId)) conHist.add(doc);
    }
    res.conHist = conHist.size;
    db.prepare('UPDATE inaord_cargas SET leidas = ?, nuevos = ?, dup = ?, sinNum = ?, conHist = ? WHERE id = ?').run(res.leidas, res.nuevos, res.dup, res.sinNum, res.conHist, cargaId);
    res.firma = firmaDe(filas, decisiones);
    exigirFirma(firma, res.firma);
    if (!dryRun) res.cargaId = Number(cargaId);
  });
  return res;
}
function cargas(db, mod) {
  asegurarTablas(db);
  return db.prepare('SELECT id, fecha, archivo, leidas, nuevos, dup, sinNum, conHist, por, eliminados, conservados, eliminadaAt, eliminadaPor FROM inaord_cargas WHERE modulo = ? ORDER BY id').all(mod)
    .map((c) => Object.assign(c, { id: String(c.id) }));
}
// Borra los registros que entraron con esa carga, también los de las bandejas; con conservar=true se quedan los gestionados.
// La carga no desaparece del historial: queda «Eliminada», con quién y cuándo (como en la Gestión STA).
function borrarCarga(db, mod, id, conservar, por) {
  modulo(mod);
  asegurarTablas(db);
  const cid = entero(id, 'Carga');
  let out;
  db.transaction(() => {
    const cg = db.prepare('SELECT id, eliminadaAt FROM inaord_cargas WHERE modulo = ? AND id = ?').get(mod, cid);
    if (!cg) throw new StaError(404, 'Esa carga no existe');
    if (cg.eliminadaAt) throw new StaError(409, 'Esa carga ya fue eliminada');
    const eliminados = db.prepare('DELETE FROM inaord_casos WHERE modulo = ? AND cargaId = ?' + (conservar ? " AND estado <> 'gestionado'" : '')).run(mod, cid).changes;
    const conservados = db.prepare('SELECT COUNT(*) n FROM inaord_casos WHERE modulo = ? AND cargaId = ?').get(mod, cid).n;
    db.prepare('UPDATE inaord_cargas SET eliminados = ?, conservados = ?, eliminadaAt = ?, eliminadaPor = ? WHERE id = ?').run(eliminados, conservados, ahora(), corto(por, 120), cid);
    out = { eliminados, conservados };
  })();
  return out;
}

// ── Asignación (filtrar / asignar / devolverSel / pasarSel) ──
const FILTROS = { ent: 'NOMBRE_ENTIDAD', esp: 'ESPNOM', exa: 'NOMBRE_EXAMEN', med: 'MEDNOM', sede: 'CODIGO_SEDE' };
function _dia(v) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'string' || !RE_DIA.test(v)) throw new StaError(400, 'Fecha inválida');
  return v;
}
function _pasa(filtros) {
  const f = filtros && typeof filtros === 'object' ? filtros : {};
  const listas = Object.keys(FILTROS).filter((k) => f[k] !== undefined && f[k] !== null).map((k) => {
    if (!Array.isArray(f[k]) || f[k].length > 5000) throw new StaError(400, 'Filtro inválido');
    return [FILTROS[k], new Set(f[k].map((x) => String(x == null ? '' : x)))];
  });
  const rangos = [['FECHA_CITA', _dia(f.citD), _dia(f.citH)], ['FECHA_SOL', _dia(f.solD), _dia(f.solH)]].filter((r) => r[1] || r[2]);
  return (d) => listas.every(([c, s]) => s.has(String(d[c] || '')))
    && rangos.every(([c, a, b]) => { const x = String(d[c] || '').slice(0, 10); return !!x && (!a || x >= a) && (!b || x <= b); });
}
function libres(db, mod, filtros) {
  const pasa = _pasa(filtros);
  return db.prepare("SELECT id, datos FROM inaord_casos WHERE modulo = ? AND agenteId IS NULL AND estado = 'pendiente' ORDER BY id").all(mod)
    .map((r) => ({ id: r.id, d: JSON.parse(r.datos) })).filter((x) => pasa(x.d))
    .sort((a, b) => { const x = String(a.d.FECHA_CITA || ''), y = String(b.d.FECHA_CITA || ''); return x < y ? -1 : x > y ? 1 : a.id - b.id; });
}
function _debeSerAsesora(db, mod, id, msg) {
  const n = entero(id, 'Asesor');
  if (!esAsesora(db, mod, n)) throw new StaError(400, msg || 'Esa asesora no está habilitada en este módulo');
  return n;
}
// Los N más antiguos. Todo pasa en una transacción: dos supervisores a la vez nunca se llevan el mismo registro.
function asignar(db, mod, { agenteId, cantidad, filtros }) {
  modulo(mod);
  asegurarTablas(db);
  const c = Number(cantidad);
  if (!Number.isInteger(c) || c < 1 || c > MAX_FILAS) throw new StaError(400, 'Indica la cantidad (entero de 1 en adelante)');
  let asignados = 0, disponibles = 0;
  db.transaction(() => {
    const ag = _debeSerAsesora(db, mod, agenteId);
    const l = libres(db, mod, filtros), h = ahora();
    disponibles = l.length;
    const up = db.prepare("UPDATE inaord_casos SET agenteId = ?, asignado = ? WHERE id = ? AND agenteId IS NULL AND estado = 'pendiente'");
    for (const x of l.slice(0, c)) asignados += up.run(ag, h, x.id).changes;
  })();
  return { pedidos: c, disponibles, asignados };
}
function devolver(db, mod, { agenteId, ids }) {
  modulo(mod);
  asegurarTablas(db);
  const ag = entero(agenteId, 'Asesor'), l = listaIds(ids);
  let n = 0;
  db.transaction(() => {
    const up = db.prepare("UPDATE inaord_casos SET agenteId = NULL, asignado = '' WHERE modulo = ? AND id = ? AND agenteId = ? AND estado = 'pendiente'");
    for (const id of l) n += up.run(mod, id, ag).changes;
  })();
  return { devueltos: n, pedidos: l.length };
}
function pasar(db, mod, { agenteId, destinoId, ids }) {
  modulo(mod);
  asegurarTablas(db);
  const ag = entero(agenteId, 'Asesor'), l = listaIds(ids);
  let n = 0;
  db.transaction(() => {
    const dest = _debeSerAsesora(db, mod, destinoId, 'La asesora de destino no está habilitada en este módulo');
    if (dest === ag) throw new StaError(400, 'Elige otra asesora');
    const h = ahora();
    const up = db.prepare("UPDATE inaord_casos SET agenteId = ?, asignado = ? WHERE modulo = ? AND id = ? AND agenteId = ? AND estado = 'pendiente'");
    for (const id of l) n += up.run(dest, h, mod, id, ag).changes;
  })();
  return { pasados: n, pedidos: l.length };
}

// ── Regresar a disponibles (regresar del HTML) ── la codificación pasa a `prev`; una rellamada pendiente queda cancelada.
function regresar(db, mod, { ids, agenteId, por }) {
  modulo(mod);
  asegurarTablas(db);
  const l = listaIds(ids);
  let n = 0;
  db.transaction(() => {
    const dest = agenteId === undefined || agenteId === null || agenteId === '' ? null : _debeSerAsesora(db, mod, agenteId);
    const h = ahora(), quien = corto(por, 120);
    const leer = db.prepare("SELECT * FROM inaord_casos WHERE modulo = ? AND id = ? AND estado = 'gestionado'");
    const up = db.prepare("UPDATE inaord_casos SET estado = 'pendiente', tipi = '', obs = '', fg = '', citas = 0, agenteId = ?, asignado = ?, rell = ?, prev = ?, regresado = ? WHERE id = ?");
    for (const id of l) {
      const r = leer.get(mod, id);
      if (!r) continue;
      const rell = json(r.rell);
      const prev = (json(r.prev) || []).concat([{ tipi: r.tipi, obs: r.obs, fg: r.fg, citas: r.citas || 0, ag: r.agenteId, rell: rell && rell.estado === 'pendiente' ? rell.cuando : '' }]);
      const reg = (json(r.regresado) || []).concat([{ fecha: h, a: dest || '', por: quien }]);
      n += up.run(dest, dest ? h : '', rell ? JSON.stringify(Object.assign(rell, { estado: 'cancelada' })) : null, JSON.stringify(prev), JSON.stringify(reg), r.id).changes;
    }
  })();
  return { regresados: n, pedidos: l.length };
}

// ── Codificar (guardarCodificacion del HTML) ──
const porCodificar = (r) => r.estado === 'pendiente' || (json(r.rell) || {}).estado === 'pendiente';
// La asesora codifica lo suyo y también los demás registros de la misma cédula, aunque estén sin asignar o los tenga otra:
// es la regla del HTML (abrirCodificar los muestra todos). Un registro de una cédula que no es suya, no.
function _puedeTocar(db, mod, r, ag) {
  return r.agenteId === ag || !!db.prepare('SELECT 1 FROM inaord_casos WHERE modulo = ? AND documento = ? AND agenteId = ? LIMIT 1').get(mod, r.documento, ag);
}
function codificar(db, mod, userId, id, body, d) {
  const m = modulo(mod);
  asegurarTablas(db);
  const b = body || {}, ag = Number(userId), cid = entero(id, 'Registro');
  const c = config(db, mod);
  const tipi = corto(b.tipi, 200), obs = String(b.obs == null ? '' : b.obs).trim();
  if (!tipi) throw new StaError(400, 'Selecciona una tipificación');
  if (!c.tipis.includes(tipi)) throw new StaError(400, 'Esa tipificación ya no existe: vuelve a abrir la ventana');
  const hoy = ahora(d);
  let cuando = '';
  if (esVolver(tipi)) {
    cuando = corto(b.cuando, 30);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cuando)) cuando += ':00';
    if (!RE_FECHA.test(cuando)) throw new StaError(400, 'Indica la fecha y la hora para volver a llamar');
    if (cuando <= hoy) throw new StaError(400, 'La hora para volver a llamar debe ser posterior a la hora actual');
  }
  if (!obs) throw new StaError(400, 'La observación es obligatoria');
  if (obs.length > MAX_OBS) throw new StaError(400, 'La observación es muy larga');
  let agendas = 0;
  if (c.efectivas.includes(tipi)) {
    agendas = Number(b.citas);
    if (!Number.isInteger(agendas) || agendas < 1 || agendas > 1000) throw new StaError(400, 'Escribe la cantidad de agendas (mínimo 1)');
  }
  let pasaron = 0;
  db.transaction(() => {
    const r = db.prepare('SELECT * FROM inaord_casos WHERE modulo = ? AND id = ?').get(mod, cid);
    if (!r || !_puedeTocar(db, mod, r, ag)) throw new StaError(409, 'Este registro ya no está en tu bandeja');
    // `fg` = la gestión que tenía cuando se abrió la ventana: si cambió, otra persona lo codificó mientras tanto.
    if (!porCodificar(r) || (b.fg !== undefined && String(b.fg || '') !== r.fg)) throw new StaError(409, `Esta ${m.caso} ya fue gestionada`);
    let prev = json(r.prev) || [], rell = json(r.rell);
    if (rell && rell.estado === 'pendiente') {
      prev = prev.concat([{ tipi: r.tipi, obs: r.obs, fg: r.fg, citas: r.citas || 0, ag: r.agenteId, rell: rell.cuando }]);
      rell = Object.assign({}, rell, { estado: 'hecha' });
    }
    if (cuando) rell = { cuando, estado: 'pendiente', avisado: false };
    db.prepare("UPDATE inaord_casos SET estado = 'gestionado', agenteId = ?, asignado = ?, tipi = ?, obs = ?, fg = ?, citas = ?, rell = ?, prev = ? WHERE id = ?")
      .run(ag, r.agenteId === ag ? r.asignado : hoy, tipi, obs, hoy, agendas, rell ? JSON.stringify(rell) : null, prev.length ? JSON.stringify(prev) : null, r.id);
    const u = db.prepare('SELECT nombre FROM users WHERE id = ?').get(ag);
    db.prepare('INSERT INTO inaord_gestiones (modulo, casoId, documento, fg, agenteId, asesora, tipi, obs, citas, cuando, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(mod, r.id, r.documento, hoy, ag, corto(u && u.nombre, 120), tipi, obs, agendas, cuando, new Date().toISOString());
    // Los demás pendientes de la misma cédula quedan en la bandeja de esta asesora hasta que los codifique todos.
    pasaron = db.prepare("UPDATE inaord_casos SET agenteId = ?, asignado = ? WHERE modulo = ? AND documento = ? AND estado = 'pendiente' AND (agenteId IS NULL OR agenteId <> ?)")
      .run(ag, hoy, mod, r.documento, ag).changes;
  })();
  return { ok: true, agendas, pasaron };
}
// Alerta de «volver a llamar» (cerrar del HTML): «pos» = recordar en 10 minutos; «ya» = avisada. Vale para todas las
// rellamadas vencidas de la misma cédula que tenga esta asesora.
function avisoRellamada(db, mod, userId, id, accion, d) {
  modulo(mod);
  asegurarTablas(db);
  if (accion !== 'pos' && accion !== 'ya') throw new StaError(400, 'Acción inválida');
  const ag = Number(userId), cid = entero(id, 'Registro'), hoy = ahora(d);
  const nueva = ahora(new Date((d ? d.getTime() : Date.now()) + 10 * 60000)).slice(0, 17) + '00';
  let n = 0;
  db.transaction(() => {
    const r = db.prepare('SELECT documento, agenteId FROM inaord_casos WHERE modulo = ? AND id = ?').get(mod, cid);
    if (!r || r.agenteId !== ag) throw new StaError(409, 'Esa llamada ya no está pendiente');
    const up = db.prepare('UPDATE inaord_casos SET rell = ? WHERE id = ?');
    for (const x of db.prepare('SELECT id, rell FROM inaord_casos WHERE modulo = ? AND documento = ? AND agenteId = ? AND rell IS NOT NULL').all(mod, r.documento, ag)) {
      const rell = json(x.rell);
      if (!rell || rell.estado !== 'pendiente' || (rell.cuando > hoy && x.id !== cid)) continue;
      if (accion === 'pos') { rell.cuando = nueva; rell.avisado = false; } else rell.avisado = true;
      n += up.run(JSON.stringify(rell), x.id).changes;
    }
    if (!n) throw new StaError(409, 'Esa llamada ya no está pendiente');
  })();
  return { cambiadas: n, cuando: accion === 'pos' ? nueva : undefined };
}

// ── Lecturas ──
// Las gestiones anteriores de un registro, con las que cuentan marcadas: la última de cada mes (orlant-gestiones-mes.js).
const prevDe = (r) => GM.marcar(json(r.prev), r.estado === 'gestionado' ? r.fg : '');
// Las que cuentan de un registro: la actual y la última de cada mes anterior, cada una con quien la hizo.
const gestionesDe = (r) => (r.estado === 'gestionado' ? [{ ...r, ag: r.agenteId }] : []).concat(prevDe(r).filter((p) => p.cuenta))
  .map((g) => ({ agente: g.ag == null ? '' : String(g.ag), tipi: g.tipi, fg: g.fg, dia: g.fg.slice(0, 10), agendas: g.citas || 0 }));
function filaCaso(r, campos) {
  const d = JSON.parse(r.datos), o = {};
  for (const c of campos) if (d[c] !== undefined && d[c] !== '') o[c] = d[c];
  Object.assign(o, { _id: String(r.id), _carga: r.cargaFecha, _cargaId: String(r.cargaId), _agente: r.agenteId == null ? null : String(r.agenteId),
    _asignado: r.asignado, _estado: r.estado, _tipi: r.tipi, _obs: r.obs, _fg: r.fg, _citas: r.citas });
  const rell = json(r.rell), prev = prevDe(r), reg = json(r.regresado);
  if (rell) o._rell = rell;
  if (prev.length) o._prev = prev.map((p) => Object.assign({}, p, { ag: p.ag == null ? null : String(p.ag) }));
  if (reg && reg.length) o._regresado = reg.map((x) => ({ fecha: x.fecha, a: x.a ? String(x.a) : '' }));
  return o;
}
// El número de cambio desde el que pide el navegador, o null si hay que mandar todo (otra época, muy viejo o inválido).
function _desdeValido(db, desde, epoca) {
  if (epoca !== EPOCA || !/^\d{1,15}$/.test(String(desde))) return null;
  const d = Number(desde), rev = revActual(db);
  if (d > rev) return null;
  if (d < rev) {
    const min = db.prepare('SELECT MIN(seq) m FROM inaord_cambios').get().m;
    if (min === null || d < Number(min) - 1) return null;
  }
  return d;
}
const enPartes = (lista, fn) => { for (let i = 0; i < lista.length; i += 500) fn(lista.slice(i, i + 500)); };
// Los festivos de la Malla, para las gráficas por día (public/js/orlant-dias-habiles.js). Van solo en los estados completos: con una
// lectura parcial, la app conserva los que ya tiene.
const festivos = (db) => require('./malla-casos').festivosGraficas(db, ahora());
// Supervisor y administrador: todos los registros, solo con los campos que usa su pantalla. Con `desde`, los que cambiaron.
function estadoSupervisor(db, mod, pide) {
  const m = modulo(mod);
  asegurarTablas(db);
  let out;
  db.transaction(() => {
    const base = { rev: revActual(db), epoca: EPOCA, cargas: cargas(db, mod), agentes: asesoras(db, mod), candidatas: candidatas(db, mod), config: config(db, mod), ahora: ahora() };
    const d = pide && pide.desde !== undefined ? _desdeValido(db, pide.desde, pide.epoca) : null;
    if (d !== null) {
      const ids = db.prepare('SELECT DISTINCT casoId FROM inaord_cambios WHERE modulo = ? AND seq > ? LIMIT ?').all(mod, d, MAX_PARCIAL + 1).map((r) => r.casoId);
      if (ids.length <= MAX_PARCIAL) {
        const casos = [], hay = new Set();
        enPartes(ids, (p) => { for (const r of db.prepare(`SELECT * FROM inaord_casos WHERE id IN (${p.map(() => '?').join(',')})`).all(...p)) { hay.add(r.id); casos.push(filaCaso(r, m.campos_supervisor)); } });
        out = Object.assign(base, { parcial: true, desde: d, casos, borrados: ids.filter((id) => !hay.has(id)).map(String) });
        return;
      }
    }
    out = Object.assign(base, { festivos: festivos(db), casos: db.prepare('SELECT * FROM inaord_casos WHERE modulo = ? ORDER BY id').all(mod).map((r) => filaCaso(r, m.campos_supervisor)) });
  })();
  return out;
}
// Sus gestiones anteriores que cuentan (la última de cada mes), aunque el registro esté disponible o lo tenga otra: son de quien las hizo.
// Van SOLO el registro, la codificación, la fecha y las agendas: del paciente, nada.
function histCuentaDe(db, mod, ag) {
  return db.prepare('SELECT id, estado, fg, prev FROM inaord_casos WHERE modulo = ? AND prev IS NOT NULL ORDER BY id').all(mod)
    .flatMap((r) => prevDe(r).filter((p) => p.cuenta && p.ag === ag).map((p) => ({ id: String(r.id), tipi: p.tipi, fg: p.fg, citas: p.citas || 0 })));
}
// Asesora: sus registros y los demás de las mismas cédulas (la trazabilidad del paciente), nada más. Con `desde`, los pacientes
// que cambiaron: el navegador quita todo lo de cada documento de `docs` y pone lo que llega en `casos`.
function estadoAsesora(db, mod, userId, pide) {
  const m = modulo(mod);
  asegurarTablas(db);
  const ag = Number(userId);
  let out;
  db.transaction(() => {
    const base = { rev: revActual(db), epoca: EPOCA, config: config(db, mod), ahora: ahora(), histCuenta: histCuentaDe(db, mod, ag) };
    const suyos = '(SELECT documento FROM inaord_casos WHERE modulo = ? AND agenteId = ?)';
    const d = pide && pide.desde !== undefined ? _desdeValido(db, pide.desde, pide.epoca) : null;
    let filas;
    if (d !== null) {
      const docs = db.prepare(`SELECT DISTINCT documento FROM inaord_cambios WHERE modulo = ? AND seq > ? AND (agAntes = ? OR agDespues = ? OR documento IN ${suyos})`)
        .all(mod, d, ag, ag, mod, ag).map((r) => r.documento);
      filas = [];
      enPartes(docs, (p) => filas.push(...db.prepare(`SELECT * FROM inaord_casos WHERE modulo = ? AND documento IN (${p.map(() => '?').join(',')}) AND documento IN ${suyos}`).all(mod, ...p, mod, ag)));
      Object.assign(base, { parcial: true, desde: d, docs });
    } else {
      filas = db.prepare(`SELECT * FROM inaord_casos WHERE modulo = ? AND documento IN ${suyos} ORDER BY id`).all(mod, mod, ag);
      base.festivos = festivos(db);
    }
    const casos = filas.map((r) => filaCaso(r, m.campos_asesora));
    // Los nombres de quienes aparecen en esos registros (quien lo tiene, quien lo gestionó antes, a quién se regresó).
    const ids = new Set([String(ag)]);
    for (const c of casos) { if (c._agente) ids.add(c._agente); for (const p of c._prev || []) if (p.ag) ids.add(p.ag); for (const x of c._regresado || []) if (x.a) ids.add(x.a); }
    out = Object.assign(base, { casos, agentes: asesoras(db, mod).filter((a) => ids.has(a.id)) });
  })();
  return out;
}

// ── Totales: lo único que ve el cliente (22/12/2026) ──
// Las cuentas de «Gráficas» del supervisor, ya sumadas. De cada registro se lee solo la entidad, la especialidad y la sede: documento,
// nombre, contacto, observación, examen, diagnóstico, médico y asesora nunca salen de la tabla. Entidad y especialidad van en todo; las
// fechas (de gestión), solo en lo gestionado.
const SIN_DATO = '(vacío)';
function hayCasos(db, mod) {
  modulo(mod);
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM inaord_casos WHERE modulo = ? LIMIT 1').get(mod);
}
// Un renglón por registro, con esos tres campos, y uno por gestión que cuenta: la última de cada mes. Los tres campos salen de «datos», que
// no cambia después de la carga: se leen una sola vez y quedan en memoria; lo demás se vuelve a leer solo si algo cambió (revActual lo
// llevan los disparadores de la tabla).
const _leido = new WeakMap(); // por base de datos: módulo → { rev, hasta: el último id leído, tres: id → [entidad, especialidad, sede], filas }
function _filas(db, mod) {
  if (!_leido.has(db)) _leido.set(db, new Map());
  const de = _leido.get(db), rev = revActual(db);
  if (!de.has(mod)) de.set(mod, { rev: -1, hasta: 0, tres: new Map(), filas: null });
  const L = de.get(mod);
  if (L.rev === rev) return L.filas;
  const campo = (c) => `COALESCE(NULLIF(TRIM(json_extract(datos, '$.${c}')), ''), '${SIN_DATO}')`;
  const nuevos = db.prepare(`SELECT id, ${campo('NOMBRE_ENTIDAD')}, ${campo('ESPNOM')}, ${campo('CODIGO_SEDE')} FROM inaord_casos WHERE modulo = ? AND id > ? ORDER BY id`).raw().all(mod, L.hasta);
  for (const [id, ...tres] of nuevos) { L.tres.set(id, tres); L.hasta = id; }
  const vivos = new Map(); // lo de una carga eliminada tampoco se queda en memoria
  const gestiones = [];
  const registros = db.prepare('SELECT id, estado, agenteId, tipi, fg, citas, prev FROM inaord_casos WHERE modulo = ?').all(mod).map((r) => {
    const tres = L.tres.get(r.id), [entidad, especialidad, sede] = tres, hecho = r.estado === 'gestionado', agente = r.agenteId == null ? '' : String(r.agenteId);
    vivos.set(r.id, tres);
    for (const g of gestionesDe(r)) gestiones.push({ id: r.id, entidad, especialidad, agente: g.agente, tipi: g.tipi, fg: g.fg, dia: g.dia, agendas: g.agendas });
    return { entidad, especialidad, sede, agente, parte: hecho ? 0 : agente ? 1 : 2 };
  });
  L.filas = { registros, gestiones };
  L.tres = vivos; L.rev = rev;
  return L.filas;
}
// Las gestiones que suman con esos filtros: de aquí salen las cifras y, de cada cifra, «Ver gestiones» y los exámenes.
function _suman(db, mod, f) {
  return _filas(db, mod).gestiones.filter((x) => (!f.entidad || x.entidad === f.entidad) && (!f.especialidad || x.especialidad === f.especialidad) && (!f.asesor || x.agente === f.asesor) &&
    (!f.desde || x.dia >= f.desde) && (!f.hasta || x.dia <= f.hasta));
}
// asesor (23/12/2026): solo lo manda la ruta de quien gestiona; va en las gestiones y en los pendientes, como en «Gráficas».
function totales(db, mod, filtros, d) {
  const m = modulo(mod), f = filtros || {};
  asegurarTablas(db);
  const entidad = corto(f.entidad, MAX_TEXTO), especialidad = corto(f.especialidad, MAX_TEXTO), desde = _dia(f.desde), hasta = _dia(f.hasta), asesor = corto(f.asesor, 15);
  const { registros, gestiones: todas } = _filas(db, mod);
  // Las filas de `l` juntas por `clave`, en un Map: cada grupo lo arma `nuevo` y lo llena `sumarle`.
  const juntar = (l, clave, nuevo, sumarle) => {
    const g = new Map();
    for (const x of l) { const k = x[clave]; if (!g.has(k)) g.set(k, nuevo(k)); sumarle(g.get(k), x); }
    return [...g.values()];
  };
  const deMayorAMenor = (cuanto) => (a, b) => cuanto(b) - cuanto(a) || a.nombre.localeCompare(b.nombre, 'es');
  const elegido = (x) => (!entidad || x.entidad === entidad) && (!especialidad || x.especialidad === especialidad);
  const suyo = (x) => !asesor || x.agente === asesor;
  const base = registros.filter(elegido);
  const gestiones = _suman(db, mod, { entidad, especialidad, asesor, desde, hasta });
  const gestionesPor = (clave) => juntar(gestiones, clave, (nombre) => ({ nombre, gestiones: 0, agendas: 0 }), (o, x) => { o.gestiones++; o.agendas += x.agendas; })
    .sort(deMayorAMenor((o) => o.gestiones));
  const basePor = (clave) => juntar(base, clave, (nombre) => ({ nombre, partes: [0, 0, 0] }), (o, x) => { o.partes[x.parte]++; })
    .sort(deMayorAMenor((o) => o.partes[0] + o.partes[1] + o.partes[2]));
  const nombres = (clave) => [...new Set(registros.map((x) => x[clave]))].sort((a, b) => a.localeCompare(b, 'es'));
  const dias = juntar(gestiones, 'dia', (dia) => ({ dia, gestiones: 0, agendas: 0 }), (o, x) => { o.gestiones++; o.agendas += x.agendas; }).sort((a, b) => (a.dia < b.dia ? -1 : 1));
  return {
    modulo: mod, nombre: m.nombre, hoy: ahora(d).slice(0, 10),
    festivos: festivos(db),
    // Para los filtros: lo que hay en toda la base, y los meses con gestión, del más nuevo al más viejo.
    entidades: nombres('entidad'), especialidades: nombres('especialidad'),
    meses: juntar(todas.map((x) => ({ mes: GM.mesDe(x.dia) })), 'mes', (mes) => ({ mes, gestiones: 0 }), (o) => { o.gestiones++; }).sort((a, b) => (a.mes < b.mes ? 1 : -1)),
    resumen: {
      registros: base.length, gestiones: gestiones.length, agendas: gestiones.reduce((t, x) => t + x.agendas, 0),
      pendientes: base.filter((x) => x.parte === 1 && suyo(x)).length, sinAsignar: base.filter((x) => x.parte === 2).length,
    },
    dias,
    codificacion: juntar(gestiones, 'tipi', (nombre) => ({ nombre, gestiones: 0, agendas: 0, filas: [] }), (o, x) => { o.gestiones++; o.agendas += x.agendas; o.filas.push(x); })
      .map(({ filas, ...o }) => ({ ...o, especialidades: juntar(filas, 'especialidad', (nombre) => ({ nombre, gestiones: 0 }), (e) => { e.gestiones++; }).sort(deMayorAMenor((e) => e.gestiones)) }))
      .sort(deMayorAMenor((o) => o.gestiones)),
    porEspecialidad: gestionesPor('especialidad'), porEntidad: gestionesPor('entidad'),
    base: { especialidad: basePor('especialidad'), entidad: basePor('entidad'), sede: basePor('sede') }, // partes: gestionado, pendiente y sin asignar
  };
}

// ── «Ver gestiones» y los exámenes (en 3P, órdenes) de una codificación en una especialidad (23/12/2026, pedido de Edwin: como en la STA) ──
// b: { codificacion, especialidad, entidad, asesor, desde, hasta, buscar, pagina }. Las gestiones son las de la cifra que se tocó (_suman).
function _deLaCifra(db, mod, b) {
  modulo(mod);
  asegurarTablas(db);
  const p = leerPedidoGestiones(b, 'especialidad');
  return { p, suman: _suman(db, mod, { entidad: p.ent, especialidad: p.grupo, asesor: p.ag, desde: p.desde, hasta: p.hasta }).filter((x) => x.tipi === p.cod) };
}
function _porCaso(db, sql, ids) { // sql con «IN (?)»: por tandas, un id por signo
  const out = [];
  for (let i = 0; i < ids.length; i += 500) { const l = ids.slice(i, i + 500); out.push(...db.prepare(sql.replace('(?)', '(' + l.map(() => '?').join(',') + ')')).all(...l)); }
  return out;
}
const _examenes = (db, ids) => new Map(_porCaso(db, `SELECT id, COALESCE(NULLIF(TRIM(json_extract(datos, '$.NOMBRE_EXAMEN')), ''), '${SIN_DATO}') examen FROM inaord_casos WHERE id IN (?)`, ids).map((r) => [r.id, r.examen]));
// Esta base no trae N.º de autorización: el caso se busca en el módulo por su N.º de registro (el id).
function casosDeCodificacion(db, mod, b, vista) {
  const { p, suman } = _deLaCifra(db, mod, b), de = new Map(suman.map((x) => [x.id, x]));
  return VER_GESTIONES.listar(vista, suman.map((x) => ({ caso: x.id, fg: x.fg })), (ids) => {
    const examen = _examenes(db, ids), ges = new Map(ids.map((id) => [id, []]));
    for (const g of _porCaso(db, 'SELECT casoId, fg, asesora, tipi, obs FROM inaord_gestiones WHERE casoId IN (?) ORDER BY casoId, fg, id', ids)) ges.get(g.casoId).push(g);
    return ids.map((id) => ({ numero: String(id), servicio: p.grupo, entidad: de.get(id).entidad, cups: examen.get(id), gestiones: ges.get(id) }));
  }, p);
}
// Lo que en la STA es «Descripción CUPS»: cuántas de esas gestiones hay de cada examen u orden, de mayor a menor. Solo nombres y cantidades.
function examenesDeCodificacion(db, mod, b) {
  const { suman } = _deLaCifra(db, mod, b), examen = _examenes(db, [...new Set(suman.map((x) => x.id))]), n = new Map();
  for (const x of suman) { const k = examen.get(x.id); n.set(k, (n.get(k) || 0) + 1); }
  return { gestiones: suman.length, lista: [...n].map(([nombre, c]) => ({ nombre, n: c })).sort((a, z) => z.n - a.n || a.nombre.localeCompare(z.nombre, 'es')) };
}

module.exports = {
  CAMPANA, MODULOS, TABLAS, EPOCA, CAMBIOS_GUARDADOS, MAX_PARCIAL, StaError, modulo, asegurarTablas, revActual, claveDe,
  config, cambiarTipi, esAsesora, asesoras, candidatas, habilitarAsesora, quitarAsesora,
  cargar, cargas, borrarCarga, libres, asignar, devolver, pasar, regresar, codificar, avisoRellamada, estadoSupervisor, estadoAsesora, hayCasos, totales, gestionesDe,
  casosDeCodificacion, examenesDeCodificacion,
};
