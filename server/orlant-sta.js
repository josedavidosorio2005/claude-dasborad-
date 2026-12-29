// orlant-sta.js — Fase STA (20/11/2026, pedido de Edwin): «Gestión STA» de ORLANT.
//
// Nace del HTML de una sola página de Edwin (docs/orlant/sta/Gestion_STA.html, NUNCA se edita):
// allí todo el estado vivía en IndexedDB del navegador; aquí vive en SQLite, caso por caso, para
// que supervisor y asesores trabajen sobre los mismos datos. Las reglas son las del HTML:
//  - el Numero Autorizacion es la llave: si ya existe no se duplica; si llega con otro Estado,
//    se actualiza el Estado y se guarda el cambio (procesarCarga);
//  - asignar = los N casos libres más antiguos por Fecha Ingreso Sta, con filtros (filtrar);
//  - devolver / pasar = solo casos PENDIENTES del asesor (devolverSel / pasarSel);
//  - codificar = tipificación obligatoria, observación obligatoria, citas >= 1 si la
//    tipificación es efectiva, fecha y hora futuras si es «volver a llamar»; una rellamada
//    pendiente se cierra al gestionarla y la gestión anterior pasa a «prev» (guardarCodificacion);
//  - eliminar una carga borra sus casos, con la opción de conservar los ya gestionados (borrarCarga).
// Los agentes son los usuarios ASESOR de ORLANT que ya existen (no se crean agentes aparte).
// El Excel lo lee el navegador (mismas funciones del HTML); el servidor recibe filas ya leídas.
'use strict';

const zlib = require('zlib');
const crypto = require('crypto');
const VER_GESTIONES = require('./orlant-ver-gestiones');
const MOV = require('./orlant-sta-movimientos');
const { marcar } = require('./orlant-gestiones-mes'); // cuáles cuentan: una por caso y mes, la última
const TABLERO = require('../public/js/orlant-nuevo-sta-logic.js'); // las cuentas del ORLANT nuevo («Ver gestiones»)

const CAMPANA = 'ORLANT';
const CAMPOS = ['Fecha Ingreso Sta', 'Entidad', 'Numero Autorizacion', 'Estado', 'Descripcion Cups', 'Fecha Autorizacion', 'Fecha Expiracion', 'Servicio'];
const CAMPOS_FECHA = ['Fecha Ingreso Sta', 'Fecha Autorizacion', 'Fecha Expiracion'];
const TIPIS_BASE = ['Agendado', 'No contesta', 'Número errado', 'Rechaza', 'Volver a llamar', 'Ya agendado'];
const MAX_FILAS = 50000;
const MAX_COLUMNAS = 40;
const MAX_TEXTO = 500;
const MAX_OBS = 2000;
const HIST_ASESOR = 50; // «histórico de 50» del asesor (pintarGestionados)

function asegurarTablas(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sta_cargas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      archivo TEXT NOT NULL,
      leidas INTEGER NOT NULL DEFAULT 0,
      nuevos INTEGER NOT NULL DEFAULT 0,
      dup INTEGER NOT NULL DEFAULT 0,
      sinNum INTEGER NOT NULL DEFAULT 0,
      actEst INTEGER NOT NULL DEFAULT 0,
      eliminados INTEGER NOT NULL DEFAULT 0,
      archivoGz BLOB,
      cargadoPorNombre TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sta_casos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      numero TEXT NOT NULL,
      datos TEXT NOT NULL,
      cargaId INTEGER,
      cargaFecha TEXT,
      agenteId INTEGER,
      asignado TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'pendiente',
      tipi TEXT NOT NULL DEFAULT '',
      obs TEXT NOT NULL DEFAULT '',
      fg TEXT NOT NULL DEFAULT '',
      citas INTEGER NOT NULL DEFAULT 0,
      rell TEXT,
      prev TEXT,
      hist TEXT,
      UNIQUE (campana, numero)
    );
    CREATE INDEX IF NOT EXISTS idx_sta_casos_agente ON sta_casos (campana, agenteId, estado);
    CREATE INDEX IF NOT EXISTS idx_sta_casos_carga ON sta_casos (cargaId);
    -- (pedido 3 de Edwin, 23/11: eliminadaAt / eliminadaPor se agregan abajo si faltan)
    -- Fase STA17 (pedido de Edwin, 30/11/2026): una fila por gestión, SOLO DE AGREGAR (nada la borra ni la
    -- reescribe; regresar a disponibles no la toca). asesora = nombre en ese momento ('' = sin dato).
    CREATE TABLE IF NOT EXISTS sta_gestiones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      numero TEXT NOT NULL,
      fg TEXT NOT NULL,
      agenteId INTEGER,
      asesora TEXT NOT NULL DEFAULT '',
      tipi TEXT NOT NULL,
      obs TEXT NOT NULL DEFAULT '',
      citas INTEGER NOT NULL DEFAULT 0,
      origen TEXT NOT NULL,
      createdAt TEXT NOT NULL
    ); -- sin clave única: dos gestiones iguales el mismo día (p. ej. del histórico, sin hora) son dos gestiones
    CREATE INDEX IF NOT EXISTS idx_sta_gestiones_numero ON sta_gestiones (campana, numero);
    CREATE TABLE IF NOT EXISTS sta_config (
      campana TEXT PRIMARY KEY,
      tipis TEXT NOT NULL,
      efectivas TEXT NOT NULL,
      columnas TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
  `);
  // Pedido 3 de Edwin (23/11/2026): una carga eliminada queda en el registro como «Eliminada».
  const cols = new Set(db.prepare('PRAGMA table_info(sta_cargas)').all().map((c) => c.name));
  if (!cols.has('eliminadaAt')) db.exec('ALTER TABLE sta_cargas ADD COLUMN eliminadaAt TEXT');
  if (!cols.has('eliminadaPor')) db.exec('ALTER TABLE sta_cargas ADD COLUMN eliminadaPor TEXT');
  // Reactivar retirados (pedido de Edwin, 22/12/2026): cuántos reactivó la carga y, si se revirtió, cuántos, cuándo y quién.
  if (!cols.has('reactivados')) db.exec('ALTER TABLE sta_cargas ADD COLUMN reactivados INTEGER NOT NULL DEFAULT 0');
  if (!cols.has('revertidos')) db.exec('ALTER TABLE sta_cargas ADD COLUMN revertidos INTEGER NOT NULL DEFAULT 0');
  if (!cols.has('revertidosAt')) db.exec('ALTER TABLE sta_cargas ADD COLUMN revertidosAt TEXT');
  if (!cols.has('revertidosPor')) db.exec('ALTER TABLE sta_cargas ADD COLUMN revertidosPor TEXT');
  if (!cols.has('redondeados')) db.exec('ALTER TABLE sta_cargas ADD COLUMN redondeados INTEGER NOT NULL DEFAULT 0'); // 24/12/2026: filas rechazadas (ver `redondeado`)
  if (!cols.has('aparte')) db.exec('ALTER TABLE sta_cargas ADD COLUMN aparte INTEGER NOT NULL DEFAULT 0'); // 28/12/2026: su número es el de más de un caso (ver `varios`)
  asegurarCambios(db);
  asegurarRetiros(db);
  MOV.asegurar(db); // 28/12/2026: de qué asesora salió cada caso y a cuál llegó
}

// Retirar autorizaciones (pedido de Edwin, 16/12/2026): casos que no debían estar en la STA salen de TODA la plataforma
// (disponibles, bandejas, Gestionados, gráficas, tablero del cliente, resúmenes y descargas) con una marca reversible:
// sta_casos.retiroId apunta al retiro (sta_retiros) que los sacó; NULL = el caso está activo. No se borra nada: el caso
// conserva sus datos, su asesora y su gestión, y sta_gestiones (solo de agregar) no se toca, solo se oculta. «Devolver»
// un retiro le quita la marca y el caso vuelve tal como estaba.
// Toda consulta de casos activos lleva `retiroId IS NULL` (lo cuida server/tests/sta-retirar-autorizaciones.test.js).
// Reactivar (pedido de Edwin, 22/12/2026): si una carga trae un número retirado, ese caso vuelve a estar activo con los datos
// de la carga y con la gestión que ya tenía. sta_reactivaciones guarda, por caso, de qué retiro salió, cómo estaba la fila
// («antes») y cuál era su última gestión, para poder revertir la carga (revertirReactivados).
const _conRetiros = new WeakSet();
function asegurarRetiros(db) {
  if (_conRetiros.has(db)) return;
  const cols = new Set(db.prepare('PRAGMA table_info(sta_casos)').all().map((c) => c.name));
  if (!cols.has('retiroId')) db.exec('ALTER TABLE sta_casos ADD COLUMN retiroId INTEGER');
  db.exec(`
    CREATE TABLE IF NOT EXISTS sta_retiros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      archivo TEXT NOT NULL,
      motivo TEXT NOT NULL DEFAULT '',
      por TEXT NOT NULL DEFAULT '',
      conservarGestionados INTEGER NOT NULL DEFAULT 0,
      pedidos INTEGER NOT NULL DEFAULT 0,
      retirados INTEGER NOT NULL DEFAULT 0,
      respaldo TEXT,
      devueltoAt TEXT,
      devueltoPor TEXT,
      devueltos INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sta_casos_retiro ON sta_casos (retiroId);
    CREATE TABLE IF NOT EXISTS sta_reactivaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      cargaId INTEGER NOT NULL,
      casoId INTEGER NOT NULL,
      retiroId INTEGER NOT NULL,
      antes TEXT NOT NULL,
      ultGestion INTEGER NOT NULL DEFAULT 0,
      fecha TEXT NOT NULL,
      revertidaAt TEXT,
      UNIQUE (cargaId, casoId)
    );
    CREATE INDEX IF NOT EXISTS idx_sta_reactivaciones_retiro ON sta_reactivaciones (retiroId);
    -- Corregir números de autorización (pedido de Edwin, 24/12/2026; orlant-sta-corregir.js): quién, cuándo y qué número tenía cada caso.
    CREATE TABLE IF NOT EXISTS sta_correcciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      archivo TEXT NOT NULL,
      motivo TEXT NOT NULL DEFAULT '',
      por TEXT NOT NULL DEFAULT '',
      pedidos INTEGER NOT NULL DEFAULT 0,
      corregidos INTEGER NOT NULL DEFAULT 0,
      respaldo TEXT,
      revertidaAt TEXT,
      revertidaPor TEXT,
      revertidos INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sta_correcciones_casos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      correccionId INTEGER NOT NULL,
      campana TEXT NOT NULL,
      casoId INTEGER NOT NULL,
      antes TEXT NOT NULL,
      despues TEXT NOT NULL,
      gestiones INTEGER NOT NULL DEFAULT 0,
      revertidoAt TEXT,
      UNIQUE (correccionId, casoId)
    );
    CREATE INDEX IF NOT EXISTS idx_sta_correcciones_antes ON sta_correcciones_casos (campana, antes);
    -- Unir autorizaciones repetidas (Edwin, 29/12/2026; orlant-sta-unir.js): cómo estaban los dos casos, cómo quedó el que se quedó y qué gestiones pasaron.
    CREATE TABLE IF NOT EXISTS sta_uniones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      motivo TEXT NOT NULL DEFAULT '',
      por TEXT NOT NULL DEFAULT '',
      respaldo TEXT,
      quedaId INTEGER NOT NULL,
      queda TEXT NOT NULL,
      quedaAntes TEXT NOT NULL,
      quedaDespues TEXT NOT NULL,
      seVaId INTEGER NOT NULL,
      seVa TEXT NOT NULL,
      seVaAntes TEXT NOT NULL,
      retiroId INTEGER NOT NULL,
      gestiones TEXT NOT NULL,
      ultGestion INTEGER NOT NULL DEFAULT 0,
      revertidaAt TEXT,
      revertidaPor TEXT,
      createdAt TEXT NOT NULL
    );
  `);
  _conRetiros.add(db);
}

// Lentitud de Gestión STA (pedido del usuario, 09/12/2026): después de cada acción la app del supervisor volvía a
// descargar todos los casos (~7 MB de JSON). Ahora el servidor anota en sta_cambios el número de cada caso que cambia
// (disparadores: valen para cualquier ruta, migración o carga) y /estado?desde=<rev> devuelve solo esos casos.
//   op: 'i' alta, 'u' cambio, 'd' baja (de sta_casos), 'g' gestión (sta_gestiones: cambia _ng y _ult) y 'r' volvieron casos
//   retirados (16/12/2026 y 22/12/2026: la lectura siguiente es la completa).
// La tabla no cuenta para datos_version (db.js, TABLAS_STA_SIN_VERSION): como el resto de STA, no vacía la caché de
// los tableros. Solo guarda números de autorización, nunca datos del caso, y se poda sola: queda con los últimos
// CAMBIOS_GUARDADOS; quien pida desde antes recibe el estado completo.
const CAMBIOS_GUARDADOS = 100000;
const MAX_PARCIAL = 20000; // más casos cambiados que esto: mejor el estado completo
// Cambia en cada arranque del servidor. Si la base se restaurara de un respaldo, los números de cambio podrían repetirse
// con otros datos: con otra época la app recibe el estado completo (una vez por arranque).
const EPOCA = crypto.randomBytes(6).toString('hex');
function asegurarCambios(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sta_cambios (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      numero TEXT NOT NULL,
      op TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS sta_cambios_casos_i AFTER INSERT ON sta_casos BEGIN
      INSERT INTO sta_cambios (campana, numero, op) VALUES (NEW.campana, NEW.numero, 'i');
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_casos_u AFTER UPDATE ON sta_casos BEGIN
      INSERT INTO sta_cambios (campana, numero, op) SELECT OLD.campana, OLD.numero, 'd' WHERE OLD.numero <> NEW.numero OR OLD.campana <> NEW.campana;
      INSERT INTO sta_cambios (campana, numero, op) SELECT NEW.campana, NEW.numero, CASE WHEN OLD.numero <> NEW.numero OR OLD.campana <> NEW.campana THEN 'i' ELSE 'u' END;
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_casos_d AFTER DELETE ON sta_casos BEGIN
      INSERT INTO sta_cambios (campana, numero, op) VALUES (OLD.campana, OLD.numero, 'd');
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_gestiones_i AFTER INSERT ON sta_gestiones BEGIN
      INSERT INTO sta_cambios (campana, numero, op) VALUES (NEW.campana, NEW.numero, 'g');
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_gestiones_u AFTER UPDATE ON sta_gestiones BEGIN
      INSERT INTO sta_cambios (campana, numero, op) SELECT OLD.campana, OLD.numero, 'g' WHERE OLD.numero <> NEW.numero OR OLD.campana <> NEW.campana;
      INSERT INTO sta_cambios (campana, numero, op) VALUES (NEW.campana, NEW.numero, 'g');
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_gestiones_d AFTER DELETE ON sta_gestiones BEGIN
      INSERT INTO sta_cambios (campana, numero, op) VALUES (OLD.campana, OLD.numero, 'g');
    END;
    CREATE TRIGGER IF NOT EXISTS sta_cambios_poda AFTER INSERT ON sta_cambios WHEN NEW.seq % 1000 = 0 BEGIN
      DELETE FROM sta_cambios WHERE seq <= NEW.seq - ${CAMBIOS_GUARDADOS};
    END;
  `);
}
// Casos retirados que vuelven a estar activos (se devolvió su retiro o una carga los reactivó): conservan su id, así que su
// lugar no es el final de la lista. Con esta marca la próxima lectura del supervisor es la completa (estadoSupervisorDesde)
// y el orden queda igual que en una pantalla recién abierta.
function _marcarCompleta(db) { db.prepare("INSERT INTO sta_cambios (campana, numero, op) VALUES (?, '', 'r')").run(CAMPANA); }
// Último número de cambio (0 si nunca cambió nada). sqlite_sequence sigue aunque la poda borre filas.
function revActual(db) {
  const r = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'sta_cambios'").get();
  return r ? Number(r.seq) : 0;
}

// ── utilidades (las del HTML) ──
const p2 = (n) => String(n).padStart(2, '0');
// Hora de Colombia (UTC−5, sin horario de verano) en el formato del HTML: «AAAA-MM-DD HH:MM:SS».
function ahora(d) {
  const x = new Date((d ? d.getTime() : Date.now()) - 5 * 3600e3);
  return `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())} ${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}:${p2(x.getUTCSeconds())}`;
}
function normClave(v) { return String(v == null ? '' : v).trim().replace(/\.0+$/, ''); }
// Ceros de adelante (decisión del usuario, 24/12/2026; docs/plan-sta-numeros.md): cuando la columna viene como número, Excel los borra. El mismo
// número con ellos o sin ellos es el MISMO caso: se actualiza y no se crea otro. Solo si son puros dígitos.
const COL_NUMERO = 'Numero Autorizacion';
const DIGITOS = /^\d+$/;
function sinCeros(k) { return DIGITOS.test(k) ? k.replace(/^0+(?=\d)/, '') : k; }
// Excel guarda 15 cifras: a un número más largo que viene como número le cambió las últimas por ceros, y el que viene como «7,9E+15» perdió las
// suyas. El real no se puede recuperar: esa fila se rechaza.
function redondeado(v) { return typeof v === 'number' ? Math.abs(v) >= 1e15 : typeof v === 'string' && /^\d+([.,]\d+)?e\+\d+$/i.test(v.trim()); }
// Para leer un archivo. caso(k) = el caso con ese número o, si nadie lo tiene igual, el que es el mismo sin contar los ceros de adelante (si hay
// varios, el más completo). Un activo va antes que un retirado: el doble que se retiró no vuelve porque la base traiga su número. Al retirar
// (igualPrimero) manda el que tiene ese número. nuevo(k) = con qué número entra un caso nuevo: si ya tuvo gestiones (se eliminó su carga), con el
// de ellas, para que conserve su historial. anotar(n) suma un caso que entró en el mismo archivo.
// 29/12/2026: un caso que se unió a otro ya no cuenta: su número, con los ceros o sin ellos, es el del caso que se quedó (orlant-sta-unir.js).
const SIN_UNIDOS = 'id NOT IN (SELECT seVaId FROM sta_uniones WHERE revertidaAt IS NULL)';
function _buscador(db) {
  const leer = db.prepare(`SELECT * FROM sta_casos WHERE campana = ? AND numero = ? AND ${SIN_UNIDOS}`);
  const mapa = (sql) => { // número sin los ceros de adelante → los que hay, el más completo primero
    const m = new Map(), anotar = (n) => { if (DIGITOS.test(n)) m.set(sinCeros(n), [...(m.get(sinCeros(n)) || []), n].sort((a, b) => b.length - a.length)); };
    for (const r of db.prepare(sql).all(CAMPANA)) anotar(r.numero);
    return { anotar, iguales: (k) => m.get(sinCeros(k)) || [] };
  };
  const casos = mapa(`SELECT numero FROM sta_casos WHERE campana = ? AND ${SIN_UNIDOS}`), gestiones = mapa('SELECT DISTINCT numero FROM sta_gestiones WHERE campana = ?');
  // Si se eliminó la carga del que se quedó, entra otra vez con el número de él: el del que se unió sigue ocupado por su fila retirada.
  const unidos = new Map(db.prepare('SELECT s.numero, u.queda FROM sta_uniones u JOIN sta_casos s ON s.id = u.seVaId WHERE u.campana = ? AND u.revertidaAt IS NULL').all(CAMPANA).map((u) => [sinCeros(u.numero), u.queda]));
  const caso = (k, igualPrimero) => {
    const igual = leer.get(CAMPANA, k);
    if (igual && (igualPrimero || igual.retiroId == null)) return igual;
    const otros = casos.iguales(k).map((n) => leer.get(CAMPANA, n));
    return otros.find((r) => r.retiroId == null) || igual || otros[0];
  };
  // 28/12/2026 (pedido del usuario): si el número, sin contar los ceros de adelante, es el de más de un caso, no se adivina cuál es. Devuelve los
  // números de esos casos, o null si es uno solo o ninguno. Con un solo caso activo no hay duda: los retirados ya salieron de la STA.
  const varios = (k) => {
    const son = casos.iguales(k); if (son.length < 2) return null;
    const activos = son.filter((n) => leer.get(CAMPANA, n).retiroId == null);
    return activos.length > 1 ? activos : activos.length === 1 ? null : son;
  };
  return { anotar: casos.anotar, caso, varios, nuevo: (k) => gestiones.iguales(k)[0] || unidos.get(sinCeros(k)) || k };
}
// Lo que se cuenta de los números de un archivo. La fila venía sin los ceros del caso (sinCeros) o los trae y el caso está guardado sin ellos (conCeros,
// con los dos números: se arregla con «Corregir números de autorización»).
const _cuentaNumeros = () => ({ sinCeros: 0, conCeros: 0, conCerosLista: [], redondeados: 0, redondeadosLista: [], aparte: 0, aparteLista: [] });
function _anotarAparte(res, k, casos) { res.aparte++; if (res.aparteLista.length < MAX_NO_EXISTEN) res.aparteLista.push([k, casos]); }
function _anotarCeros(res, k, guardado) {
  if (k.length < guardado.length) res.sinCeros++;
  else if (k !== guardado) { res.conCeros++; if (res.conCerosLista.length < MAX_NO_EXISTEN) res.conCerosLista.push([k, guardado]); }
}
function _anotarRedondeado(res, v) { res.redondeados++; if (res.redondeadosLista.length < MAX_NO_EXISTEN) res.redondeadosLista.push(String(v).trim().slice(0, 80)); }
function _mensajeNumeros(res, que) {
  return (res.sinCeros ? `; ${res.sinCeros} ${res.sinCeros === 1 ? 'vino sin los ceros de adelante y se reconoció' : 'vinieron sin los ceros de adelante y se reconocieron'}` : '')
    + (res.redondeados ? `; ${res.redondeados} no se ${que[res.redondeados === 1 ? 0 : 1]}: Excel redondeó ${res.redondeados === 1 ? 'su número' : 'sus números'}` : '')
    + (res.aparte ? `; ${res.aparte} ${res.aparte === 1 ? 'quedó aparte porque su número es el' : 'quedaron aparte porque su número es el'} de más de un caso` : '');
}
function normHeader(h) { return String(h == null ? '' : h).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' '); }
function esVolver(t) { return normHeader(t).includes('volver a llamar'); }
const RE_FECHA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

// ── Pedido de Edwin (llamada del 25/11/2026): solo se gestionan los casos «En proceso» y «Sin contacto» ──
// Con otro Estado (agendada, cumplida, anulada, facturado…) el caso sale de la gestión: estado 'fuera'
// («Fuera de gestión»), sin asesora, y no cuenta en asignados, pendientes ni sin asignar. Si una carga
// posterior lo trae otra vez «En proceso» o «Sin contacto», vuelve a quedar disponible (siempre por
// Numero Autorizacion). Un caso ya GESTIONADO conserva su gestión (es trabajo hecho); solo se cierra su
// «volver a llamar» pendiente. Estado vacío: no decide nada (el caso sigue como está).
const ESTADOS_GESTION = ['en proceso', 'sin contacto'];
function esGestionable(estado) { const n = normHeader(estado); return !n || ESTADOS_GESTION.includes(n); }
// Cambios de la fila según el Estado nuevo. r: fila de sta_casos. Devuelve null si no cambia la gestión.
function efectoEstado(r, nuevoEstado) {
  const n = normHeader(nuevoEstado);
  if (!n) return null;
  const gestionable = ESTADOS_GESTION.includes(n);
  if (!gestionable && r.estado === 'pendiente') return { estado: 'fuera', agenteId: null, asignado: '', rell: r.rell, sale: true, agenteAntes: r.agenteId };
  if (!gestionable && r.estado === 'gestionado' && r.rell) {
    const rell = JSON.parse(r.rell);
    if (rell && rell.estado === 'pendiente') return { estado: r.estado, agenteId: r.agenteId, asignado: r.asignado, rell: JSON.stringify(Object.assign(rell, { estado: 'cerrada' })), rellCerrada: true };
  }
  if (gestionable && r.estado === 'fuera') return { estado: 'pendiente', agenteId: null, asignado: '', rell: r.rell, vuelve: true };
  return null;
}
// Aplica un Estado nuevo a una fila existente (dato de la base + gestión). Devuelve { cambio, efecto } o null.
function aplicarEstado(db, r, nuevoEstado, hoy, origen, por) {
  const d = JSON.parse(r.datos);
  const antes = String(d['Estado'] == null ? '' : d['Estado']).trim();
  const nuevo = String(nuevoEstado == null ? '' : nuevoEstado).trim();
  const cambio = !!nuevo && antes !== nuevo;
  const ef = efectoEstado(r, nuevo);
  if (!cambio && !ef) return null;
  const h = { fecha: hoy, de: antes, a: nuevo || antes, origen };
  if (por) h.por = String(por).slice(0, 120); // quién lo hizo (líder o administrador), nunca la asesora
  if (ef && ef.sale) { h.sale = true; if (ef.agenteAntes) h.agente = ef.agenteAntes; }
  if (ef && ef.vuelve) h.vuelve = true;
  const hist = (r.hist ? JSON.parse(r.hist) : []).concat([h]);
  if (cambio) d['Estado'] = nuevo;
  const e = ef || { estado: r.estado, agenteId: r.agenteId, asignado: r.asignado, rell: r.rell };
  db.prepare('UPDATE sta_casos SET datos = ?, hist = ?, estado = ?, agenteId = ?, asignado = ?, rell = ? WHERE id = ?')
    .run(JSON.stringify(d), JSON.stringify(hist), e.estado, e.agenteId, e.asignado, e.rell || null, r.id);
  return { cambio, antes, nuevo, efecto: ef };
}
class StaError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function config(db) {
  asegurarTablas(db);
  const r = db.prepare('SELECT tipis, efectivas, columnas FROM sta_config WHERE campana = ?').get(CAMPANA);
  if (!r) return { tipis: TIPIS_BASE.slice(), efectivas: ['Agendado'], columnas: CAMPOS.slice() };
  return { tipis: JSON.parse(r.tipis), efectivas: JSON.parse(r.efectivas), columnas: JSON.parse(r.columnas) };
}
function guardarConfig(db, c) {
  db.prepare(`INSERT INTO sta_config (campana, tipis, efectivas, columnas, updatedAt) VALUES (?,?,?,?,?)
              ON CONFLICT(campana) DO UPDATE SET tipis = excluded.tipis, efectivas = excluded.efectivas, columnas = excluded.columnas, updatedAt = excluded.updatedAt`)
    .run(CAMPANA, JSON.stringify(c.tipis), JSON.stringify(c.efectivas), JSON.stringify(c.columnas), new Date().toISOString());
}

// Tipificaciones que crea el líder: lista ordenada + cuáles son efectivas (pintarTipis y vecinas).
function cambiarTipis(db, body) {
  const b = body || {};
  if (!Array.isArray(b.tipis) || !Array.isArray(b.efectivas) || b.tipis.length > 60) throw new StaError(400, 'Lista de tipificaciones inválida');
  const tipis = [];
  for (const t of b.tipis) {
    const s = String(t == null ? '' : t).trim();
    if (!s || s.length > 80) throw new StaError(400, 'Tipificación vacía o muy larga');
    if (tipis.some((x) => x.toLowerCase() === s.toLowerCase())) throw new StaError(400, 'Tipificación repetida: ' + s);
    tipis.push(s);
  }
  const efectivas = b.efectivas.map((t) => String(t)).filter((t) => tipis.includes(t));
  const c = config(db);
  c.tipis = tipis; c.efectivas = [...new Set(efectivas)];
  guardarConfig(db, c);
  return c;
}

// Agentes = usuarios ASESOR activos de ORLANT (los que ya existen en la plataforma).
function asesores(db, { incluirInactivos } = {}) {
  return db.prepare(`SELECT id, nombre, active FROM users WHERE rol = 'ASESOR' AND asesorCampana = ?${incluirInactivos ? '' : ' AND active = 1'} ORDER BY nombre`).all(CAMPANA)
    .map((u) => ({ id: u.id, nombre: u.nombre, activo: u.active === 1 }));
}
// Las de la lista, con las inactivas, más quien hizo alguna gestión y ya no tiene cuenta de asesora de ORLANT: sale con el nombre que quedó
// en el historial, para que las tablas por asesora sumen lo mismo que las tarjetas (22/12/2026).
function _asesorasConGestion(db) {
  const l = asesores(db, { incluirInactivos: true }), estan = new Set(l.map((a) => a.id));
  return l.concat(db.prepare("SELECT agenteId id, MAX(asesora) nombre FROM sta_gestiones WHERE campana = ? AND agenteId IS NOT NULL GROUP BY agenteId").all(CAMPANA)
    .filter((a) => !estan.has(a.id)).map((a) => ({ id: a.id, nombre: a.nombre || 'Cuenta eliminada', activo: false })));
}
function esAsesorSta(db, id) {
  return !!db.prepare("SELECT 1 FROM users WHERE id = ? AND rol = 'ASESOR' AND asesorCampana = ? AND active = 1").get(Number(id), CAMPANA);
}

// Las gestiones anteriores de un caso: su lista `prev`, con las que cuentan marcadas (orlant-gestiones-mes.js).
function _prevDe(r) {
  if (!r.prev) return [];
  let l; try { l = JSON.parse(r.prev); } catch { return []; }
  return marcar(l, r.estado === 'gestionado' ? r.fg : '');
}
const prevQueCuenta = (r) => _prevDe(r).filter((p) => p.cuenta);
function filaCaso(r) {
  return Object.assign(JSON.parse(r.datos), {
    _id: r.numero, _cargaId: r.cargaId, _carga: r.cargaFecha || '', _agente: r.agenteId, _asignado: r.asignado, _estado: r.estado,
    _tipi: r.tipi, _obs: r.obs, _fg: r.fg, _citas: r.citas, _rell: r.rell ? JSON.parse(r.rell) : null, _prev: _prevDe(r), _hist: r.hist ? JSON.parse(r.hist) : [],
  });
}

// ── Carga (procesarCarga del HTML, del lado del servidor) ──
// Pedido de Edwin (22/12/2026): los días en que se habían retirado los casos que la carga reactivó, «el 16/12» (con el año
// solo si no es el de hoy); si salieron de varios retiros, cada día una vez: «el 16/12 y el 20/12».
function _diasDeRetiro(db, ids, hoy) {
  const leer = db.prepare('SELECT fecha FROM sta_retiros WHERE campana = ? AND id = ?');
  const dias = [...new Set([...ids].map((id) => leer.get(CAMPANA, id)).filter(Boolean).map((r) => String(r.fecha).slice(0, 10)))].sort()
    .map((d) => 'el ' + d.slice(8, 10) + '/' + d.slice(5, 7) + (d.slice(0, 4) === hoy.slice(0, 4) ? '' : '/' + d.slice(0, 4)));
  return dias.length > 1 ? dias.slice(0, -1).join(', ') + ' y ' + dias[dias.length - 1] : dias.join('');
}
// Lo que cambia en la fila de un caso al reactivarlo o gestionarlo: se guarda en «antes» y se repone al revertir. Todas las
// columnas de sta_casos menos id, campana y numero (lo cuida sta-reactivar-retirados-22dic.test.js).
const COLS_CASO = ['datos', 'cargaId', 'cargaFecha', 'agenteId', 'asignado', 'estado', 'tipi', 'obs', 'fg', 'citas', 'rell', 'prev', 'hist', 'retiroId'];
// Devuelve la función que reactiva un caso retirado (ex: su fila) con la fila «o» de la carga. Los valores de la carga mandan; una celda vacía o una
// columna que no trae no borra lo que había. La gestión, su historial y su asesora se conservan; el Estado nuevo sigue la
// regla de siempre (aplicarEstado). Si estaba pendiente con una asesora que ya no está activa, queda disponible: en la
// bandeja de una cuenta inactiva nadie lo ve. Esa función dice en qué parte quedó (_parteCaso).
function _reactivador(db, { cargaId, hoy, por }) {
  const foto = db.prepare('INSERT INTO sta_reactivaciones (campana, cargaId, casoId, retiroId, antes, ultGestion, fecha) VALUES (?,?,?,?,?,?,?)');
  const ultima = db.prepare('SELECT COALESCE(MAX(id), 0) n FROM sta_gestiones WHERE campana = ? AND numero = ?');
  const volver = db.prepare('UPDATE sta_casos SET retiroId = NULL, datos = ?, cargaId = ?, cargaFecha = ?, agenteId = ?, asignado = ? WHERE id = ? AND retiroId IS NOT NULL');
  const leer = db.prepare('SELECT * FROM sta_casos WHERE id = ? AND retiroId IS NULL');
  return (ex, o) => {
    foto.run(CAMPANA, cargaId, ex.id, ex.retiroId, JSON.stringify(Object.fromEntries(COLS_CASO.map((c) => [c, ex[c]]))), ultima.get(CAMPANA, ex.numero).n, hoy);
    const d = JSON.parse(ex.datos);
    for (const [k, v] of Object.entries(o)) if (k !== 'Estado' && v !== '') d[k] = v;
    const sinAsesora = ex.estado === 'pendiente' && ex.agenteId != null && !esAsesorSta(db, ex.agenteId);
    volver.run(JSON.stringify(d), cargaId, hoy, sinAsesora ? null : ex.agenteId, sinAsesora ? '' : ex.asignado, ex.id);
    aplicarEstado(db, leer.get(ex.id), o['Estado'], hoy, 'carga', por);
    return _parteCaso(leer.get(ex.id));
  };
}
// Revisar antes de guardar (28/12/2026, pedido del usuario): `dryRun` hace la MISMA carga y la deshace entera, así el resumen no puede decir algo
// distinto de lo que se guarda. Devuelve `firma`, que amarra las filas con lo que se decidió para cada una; al guardar se manda esa firma y, si la
// base cambió desde la revisión (otra persona cargó, por ejemplo), no se guarda nada. Las usan la STA y orlant-inaord.js.
const REVISADA = new Error('revisión: no se guarda');
function transaccionRevisable(db, dryRun, fn) {
  try { db.transaction(() => { fn(); if (dryRun) throw REVISADA; })(); } catch (e) { if (e !== REVISADA) throw e; }
}
function firmaDe(filas, decisiones) { return crypto.createHash('sha256').update(JSON.stringify([filas, decisiones])).digest('hex'); }
function exigirFirma(firma, esperada, mensaje) {
  if (firma !== undefined && firma !== esperada) throw new StaError(409, mensaje || 'La base cambió desde la revisión: no se guardó nada. Vuelve a subir el archivo para revisarlo.');
}
// 28/12/2026: los movimientos entre asesoras que dejó una acción, para el Historial. No viajan a la pantalla (JSON no los incluye).
function _conMovimientos(r, lista) { return Object.defineProperty(r, 'movimientos', { value: lista || [], enumerable: false }); }
// filas: objetos ya leídos por el navegador (claves = columnas del Excel, fechas en «AAAA-MM-DD HH:MM:SS»).
// reactivar y sacar (28/12/2026, pedido del usuario): quien carga elige si los retirados que vienen en la base vuelven a la STA y si salen de las
// bandejas los casos que ya no están «En proceso» o «Sin contacto». Sin decir nada, las dos cosas, como pidió Edwin. Con `false`, esos casos
// quedan tal cual: ni sus datos ni su Estado cambian, y la próxima carga vuelve a preguntar.
function cargar(db, { archivo, filas, columnas, archivoB64, por, dryRun, firma, reactivar, sacar }) {
  asegurarTablas(db);
  const nombre = String(archivo || '').trim().slice(0, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(filas) || !filas.length) throw new StaError(400, 'El archivo está vacío');
  if (filas.length > MAX_FILAS) throw new StaError(400, 'Máximo ' + MAX_FILAS + ' filas por carga');
  const cols = Array.isArray(columnas) ? columnas.map((c) => String(c).trim().slice(0, 80)).filter(Boolean).slice(0, MAX_COLUMNAS) : [];
  if (!cols.includes('Numero Autorizacion')) throw new StaError(400, 'No encontré la columna Numero Autorizacion en el archivo.');
  const faltan = CAMPOS.filter((c) => !cols.includes(c));
  let gz = null;
  if (archivoB64 !== undefined && archivoB64 !== null) {
    if (typeof archivoB64 !== 'string' || archivoB64.length > 30 * 1024 * 1024) throw new StaError(400, 'Archivo original inválido');
    gz = zlib.gzipSync(Buffer.from(archivoB64, 'base64'));
  }
  const hoy = ahora();
  const res = { leidas: 0, nuevos: 0, dup: 0, sinNum: 0, actEst: 0, cambios: {}, faltan, salieron: 0, volvieron: 0, nuevosFuera: 0,
    reactivados: 0, reactivadosEn: { sinAsignar: 0, asignadoPendiente: 0, gestionado: 0, fuera: 0 }, comoNumero: 0, comoNumeroEn: {}, repetidas: 0, dryRun: !!dryRun, ..._cuentaNumeros() };
  const reactiva = reactivar !== false, saca = sacar !== false;
  const deRetiros = new Set(), decisiones = [['opciones', reactiva, saca]], porRetiro = new Map(), porBandeja = new Map(), sumar = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  Object.assign(res, { retirados: { vienen: 0, reactiva, porDia: [] }, bandejas: { salen: 0, saca, porAsesora: [], porEstado: {} } });
  let mov;
  transaccionRevisable(db, dryRun, () => { mov = MOV.anotar(db, { motivo: 'carga', por, detalle: nombre }, () => {
    const c = config(db);
    for (const k of cols) if (!c.columnas.includes(k)) c.columnas.push(k);
    c.columnas = c.columnas.slice(0, MAX_COLUMNAS);
    guardarConfig(db, c);
    const cargaId = db.prepare('INSERT INTO sta_cargas (campana, fecha, archivo, archivoGz, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?)')
      .run(CAMPANA, hoy, nombre, gz, por || null, new Date().toISOString()).lastInsertRowid;
    const buscar = _buscador(db);
    // El mismo número puede venir en dos filas, con los ceros y sin ellos: si es un caso nuevo, entra con el más completo.
    const completo = new Map();
    for (const f of filas) {
      const k = normClave(f && typeof f === 'object' ? f[COL_NUMERO] : '');
      if (DIGITOS.test(k) && k.length <= 80 && k.length > (completo.get(sinCeros(k)) || '').length) completo.set(sinCeros(k), k);
    }
    const insertar = db.prepare('INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES (?,?,?,?,?,?)');
    const volver = _reactivador(db, { cargaId, hoy, por });
    const conEstado = cols.includes('Estado');
    const vistos = new Set(); // los casos (su id) que ya trajo el archivo
    for (const f of filas) {
      if (!f || typeof f !== 'object' || Array.isArray(f)) continue;
      const o = {};
      for (const k of cols) {
        let v = f[k];
        if (v === undefined || v === null) v = '';
        if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') v = '';
        o[k] = typeof v === 'string' ? v.trim().slice(0, MAX_TEXTO) : v;
      }
      if (cols.every((k) => o[k] === '')) continue;
      res.leidas++;
      const viene = o[COL_NUMERO];
      if (redondeado(viene)) { _anotarRedondeado(res, viene); continue; }
      const k = normClave(viene);
      if (!k || k.length > 80) { res.sinNum++; continue; }
      if (typeof viene === 'number') { const e = String(o['Entidad'] || '(vacía)'); res.comoNumero++; res.comoNumeroEn[e] = (res.comoNumeroEn[e] || 0) + 1; }
      const dudosos = buscar.varios(k);
      if (dudosos) {
        decisiones.push(['aparte', dudosos]);
        if (vistos.has(sinCeros(k))) { res.dup++; res.repetidas++; } else { vistos.add(sinCeros(k)); _anotarAparte(res, k, dudosos); }
        continue;
      }
      const ex = buscar.caso(k), repetido = !!ex && vistos.has(ex.id);
      const num = ex ? ex.numero : buscar.nuevo(completo.get(sinCeros(k)) || k);
      if (ex && !repetido) vistos.add(ex.id);
      if (!repetido) _anotarCeros(res, k, num);
      o[COL_NUMERO] = num;
      const retirado = !!ex && ex.retiroId != null;
      decisiones.push([repetido ? 'repetida' : !ex ? 'nuevo' : retirado ? (reactiva ? 'reactivar' : 'sigue_retirado') : 'existe', num]);
      // Pedido de Edwin (22/12/2026): un número retirado que viene en la carga se reactiva (no se crea otro caso). Los
      // retirados que no vienen siguen retirados. Repetido en el archivo: la primera fila lo reactiva y las demás «ya existían».
      if (retirado && !repetido) { res.retirados.vienen++; sumar(porRetiro, ex.retiroId); }
      if (retirado && !reactiva) { res.dup++; if (repetido) res.repetidas++; continue; } // ya existe y no se carga
      if (retirado) {
        res.reactivadosEn[volver(ex, o)]++;
        res.reactivados++;
        deRetiros.add(ex.retiroId);
        continue;
      }
      if (ex) {
        res.dup++;
        if (repetido) res.repetidas++;
        const nuevoEst = String(o['Estado'] == null ? '' : o['Estado']).trim();
        if (!repetido && conEstado && nuevoEst && ex.agenteId != null && ex.estado === 'pendiente' && !esGestionable(nuevoEst)) { // saldría de una bandeja
          res.bandejas.salen++; sumar(porBandeja, ex.agenteId);
          res.bandejas.porEstado[nuevoEst] = (res.bandejas.porEstado[nuevoEst] || 0) + 1;
          decisiones.push(['bandeja', ex.id, ex.agenteId]);
          if (!saca) continue;
        }
        if (!repetido && conEstado && nuevoEst) {
          // Pedido de Edwin (25/11): también sin cambio de Estado, para que la regla se cumpla con la base del día.
          const a = aplicarEstado(db, ex, nuevoEst, hoy, 'carga', por);
          if (a && a.cambio) {
            const clave = `${a.antes || '(vacío)'} → ${a.nuevo}`;
            res.cambios[clave] = (res.cambios[clave] || 0) + 1;
            res.actEst++;
          }
          if (a && a.efecto && a.efecto.sale) res.salieron++;
          if (a && a.efecto && a.efecto.vuelve) res.volvieron++;
        }
        continue;
      }
      const fuera = conEstado && !esGestionable(o['Estado']);
      vistos.add(Number(insertar.run(CAMPANA, o[COL_NUMERO], JSON.stringify(o), cargaId, hoy, fuera ? 'fuera' : 'pendiente').lastInsertRowid));
      buscar.anotar(o[COL_NUMERO]);
      res.nuevos++;
      if (fuera) res.nuevosFuera++;
    }
    db.prepare('UPDATE sta_cargas SET leidas = ?, nuevos = ?, dup = ?, sinNum = ?, actEst = ?, reactivados = ?, redondeados = ?, aparte = ? WHERE id = ?')
      .run(res.leidas, res.nuevos, res.dup, res.sinNum, res.actEst, res.reactivados, res.redondeados, res.aparte, cargaId);
    // Vuelven con su id de antes: como al devolver un retiro, la próxima lectura del supervisor es la completa.
    if (res.reactivados) _marcarCompleta(db);
    res.firma = firmaDe(filas, decisiones);
    exigirFirma(firma, res.firma);
    if (!dryRun) res.cargaId = Number(cargaId);
  }); });
  const dias = new Map(), nombres = new Map(asesores(db, { incluirInactivos: true }).map((a) => [a.id, a.nombre])), fechaDe = db.prepare('SELECT fecha FROM sta_retiros WHERE campana = ? AND id = ?');
  for (const [id, n] of porRetiro) { const d = String((fechaDe.get(CAMPANA, id) || {}).fecha || '').slice(0, 10); dias.set(d, (dias.get(d) || 0) + n); }
  res.retirados.porDia = [...dias].sort().map(([dia, n]) => ({ dia, n }));
  res.bandejas.porAsesora = [...porBandeja].map(([id, n]) => ({ nombre: nombres.get(id) || 'Cuenta ' + id, n })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'));
  res.retiradosEl = _diasDeRetiro(db, deRetiros, hoy);
  // La pantalla le pone el punto final.
  res.mensaje = (dryRun ? 'Revisión (no se guardó nada): ' : '') + (res.nuevos === 1 ? 'Entró 1 caso nuevo' : res.nuevos ? `Entraron ${res.nuevos} casos nuevos` : 'No entró ningún caso nuevo')
    + (res.dup ? `; ${res.dup} ya existían, ${res.actEst} actualizados` : '')
    + (res.salieron || res.nuevosFuera ? `; ${res.salieron + res.nuevosFuera} fuera de gestión (Estado distinto de «En proceso» o «Sin contacto»)` : '')
    + (res.volvieron ? `; ${res.volvieron} volvieron a quedar disponibles` : '')
    + (res.reactivados ? `; ${res.reactivados} ${res.reactivados === 1 ? 'reactivado (se había retirado' : 'reactivados (se habían retirado'} ${res.retiradosEl})` : '')
    + (!reactiva && res.retirados.vienen ? `; ${res.retirados.vienen} ${res.retirados.vienen === 1 ? 'sigue retirado' : 'siguen retirados'} (se eligió no reactivar)` : '')
    + (!saca && res.bandejas.salen ? `; ${res.bandejas.salen} ${res.bandejas.salen === 1 ? 'se quedó' : 'se quedaron'} en la bandeja de su asesora, sin cambiar de Estado (se eligió no sacarlos)` : '')
    + _mensajeNumeros(res, ['cargó', 'cargaron']);
  return _conMovimientos(res, mov);
}

// ── Pedido de Edwin (25/11/2026): «Actualizar estado» ──
// filas: [{ numero, estado }] leídas por el navegador. Cada fila busca su caso por Numero Autorizacion y le
// cambia el Estado (con la regla de arriba). Las que no existan se reportan y NO se crean.
const MAX_NO_EXISTEN = 500;
function actualizarEstados(db, { archivo, filas, por }) {
  asegurarTablas(db);
  const nombre = String(archivo || '').trim().slice(0, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(filas) || !filas.length) throw new StaError(400, 'El archivo está vacío');
  if (filas.length > MAX_FILAS) throw new StaError(400, 'Máximo ' + MAX_FILAS + ' filas por archivo');
  const hoy = ahora();
  const res = { leidas: 0, actualizados: 0, sinCambio: 0, sinNum: 0, sinEstado: 0, repetidos: 0, noExisten: 0, noExistenLista: [], salieron: 0, volvieron: 0, cambios: {}, retirados: 0, ..._cuentaNumeros() };
  const texto = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
  let mov;
  db.transaction(() => { mov = MOV.anotar(db, { motivo: 'estado', por, detalle: nombre }, () => {
    const buscar = _buscador(db);
    const vistos = new Set(); // por caso (su id) o, si no existe, por su número sin los ceros de adelante
    for (const f of filas) {
      if (!f || typeof f !== 'object' || Array.isArray(f)) continue;
      if (redondeado(f.numero)) { res.leidas++; _anotarRedondeado(res, f.numero); continue; }
      const k = normClave(texto(f.numero));
      const est = texto(f.estado).trim().slice(0, 80);
      if (!k && !est) continue;
      res.leidas++;
      if (!k || k.length > 80) { res.sinNum++; continue; }
      if (!est) { res.sinEstado++; continue; }
      const dudosos = buscar.varios(k), r = dudosos ? null : buscar.caso(k), cual = r ? r.id : sinCeros(k);
      if (vistos.has(cual)) { res.repetidos++; continue; }
      vistos.add(cual);
      if (dudosos) { _anotarAparte(res, k, dudosos); continue; }
      if (!r) { res.noExisten++; if (res.noExistenLista.length < MAX_NO_EXISTEN) res.noExistenLista.push(k); continue; }
      _anotarCeros(res, k, r.numero);
      if (r.retiroId != null) { res.retirados++; continue; } // retirado (16/12/2026): no se toca
      const a = aplicarEstado(db, r, est, hoy, 'actualizar', por);
      if (!a) { res.sinCambio++; continue; }
      res.actualizados++;
      if (a.cambio) { const clave = `${a.antes || '(vacío)'} → ${a.nuevo}`; res.cambios[clave] = (res.cambios[clave] || 0) + 1; }
      if (a.efecto && a.efecto.sale) res.salieron++;
      if (a.efecto && a.efecto.vuelve) res.volvieron++;
    }
  }); })();
  res.mensaje = `${res.actualizados} casos actualizados, ${res.sinCambio} sin cambio`
    + (res.salieron ? `; ${res.salieron} salieron de la gestión` : '') + (res.volvieron ? `; ${res.volvieron} volvieron a quedar disponibles` : '')
    + (res.noExisten ? `; ${res.noExisten} no existen en la base (no se crearon)` : '')
    + (res.retirados ? `; ${res.retirados} están retirados (no se cambiaron)` : '') + _mensajeNumeros(res, ['actualizó', 'actualizaron']);
  return _conMovimientos(res, mov);
}

// ── Pedido de Edwin (25/11/2026, 2:45 p. m.): histórico con gestión (STA - SEPTIEMBRE / OCTUBRE / NOVIEMBRE) ──
// filas: los campos de la base más { codificacion, observacion, fechaGestion: 'AAAA-MM-DD', asesor: nombre }.
// Reglas (decisión del usuario, 26/11):
//  - una autorización que ya existe se rechaza (sin duplicados). Se cargan en orden NOVIEMBRE → OCTUBRE →
//    SEPTIEMBRE, así gana la más reciente; dentro de un archivo, la de fecha de gestión más reciente;
//  - «En proceso» / «Sin contacto»: quedan disponibles (sin asesora) y la gestión vieja va a «Gestiones
//    anteriores». Ajuste del usuario (25/11): si la fila trae codificación, esa gestión CUENTA (gráficas,
//    Gestionados y productividad de su asesora, en su fecha) con la marca `cuenta`; sin codificación no suma;
//  - otro estado: entran GESTIONADOS a nombre de su asesora, en su fecha y sin hora (00:00:00), y suman en las
//    gráficas con su estado; «Agenda InConexion» (efectiva) cuenta 1 cita;
//  - el asesor se reconoce por el nombre de su usuario ASESOR de ORLANT; si no coincide, la fila no entra;
//  - todo o nada por archivo, con su propio registro de carga (se puede eliminar como cualquier carga);
//  - dryRun: hace las mismas cuentas sin escribir nada.
const RE_DIA_HIST = /^\d{4}-\d{2}-\d{2}$/;
function cargarHistorico(db, { archivo, filas, por, dryRun }) {
  asegurarTablas(db);
  const nombre = String(archivo || '').trim().slice(0, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(filas) || !filas.length) throw new StaError(400, 'El archivo está vacío');
  if (filas.length > MAX_FILAS) throw new StaError(400, 'Máximo ' + MAX_FILAS + ' filas por carga');
  const c = config(db);
  const ef = new Set(c.efectivas);
  const tipisNorm = new Map(c.tipis.map((t) => [normHeader(t), t]));
  const ases = new Map();
  db.prepare("SELECT id, nombre, user FROM users WHERE rol = 'ASESOR' AND asesorCampana = ?").all(CAMPANA)
    .forEach((u) => { ases.set(normHeader(u.nombre), u.id); if (u.user) ases.set(normHeader(u.user), u.id); });
  const txt = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '');
  const res = { leidas: 0, nuevos: 0, disponibles: 0, gestionados: 0, citas: 0, existen: 0, repetidasArchivo: 0, sinNum: 0, sinFecha: 0,
    sinAsesor: 0, cuentanDisponibles: 0, asesoresSinUsuario: {}, codificacionDesconocida: {}, porEstado: {}, dryRun: !!dryRun, retirados: 0, ..._cuentaNumeros() };
  // 1) Filas válidas; dentro del archivo, la de fecha de gestión más reciente.
  const elegidas = new Map();
  for (const f of filas) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) continue;
    res.leidas++;
    if (redondeado(f[COL_NUMERO])) { _anotarRedondeado(res, f[COL_NUMERO]); continue; }
    const k = normClave(txt(f[COL_NUMERO], 80));
    if (!k) { res.sinNum++; continue; }
    const fg = txt(f.fechaGestion, 10);
    if (!RE_DIA_HIST.test(fg)) { res.sinFecha++; continue; }
    const prev = elegidas.get(sinCeros(k)), num = prev && prev.num.length > k.length ? prev.num : k; // con y sin los ceros: el más completo
    if (prev) { res.repetidasArchivo++; prev.num = num; if (prev.fg >= fg) continue; }
    elegidas.set(sinCeros(k), { f, fg, num });
  }
  const hoy = ahora();
  const quien = String(por || '').slice(0, 120);
  const trabajo = () => {
    const buscar = _buscador(db);
    let cargaId = null;
    if (!dryRun) {
      cargaId = db.prepare('INSERT INTO sta_cargas (campana, fecha, archivo, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?)')
        .run(CAMPANA, hoy, 'Histórico · ' + nombre, quien || null, new Date().toISOString()).lastInsertRowid;
    }
    const ins = db.prepare('INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, agenteId, asignado, estado, tipi, obs, fg, citas, prev, hist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    for (const { f, fg, num } of elegidas.values()) {
      const ya = buscar.caso(num), k = ya ? ya.numero : buscar.nuevo(num);
      _anotarCeros(res, num, k);
      if (ya) { res.existen++; if (ya.retiroId != null) res.retirados++; continue; } // retirado (16/12/2026): tampoco entra
      const asesorTxt = txt(f.asesor, 120);
      const agenteId = ases.get(normHeader(asesorTxt));
      if (!agenteId) { res.sinAsesor++; res.asesoresSinUsuario[asesorTxt || '(vacío)'] = (res.asesoresSinUsuario[asesorTxt || '(vacío)'] || 0) + 1; continue; }
      const codTxt = txt(f.codificacion, 200);
      const tipi = tipisNorm.get(normHeader(codTxt)) || codTxt;
      if (codTxt && !tipisNorm.has(normHeader(codTxt))) res.codificacionDesconocida[codTxt] = (res.codificacionDesconocida[codTxt] || 0) + 1;
      const d = {};
      for (const col of CAMPOS) d[col] = txt(f[col], MAX_TEXTO);
      d['Numero Autorizacion'] = k;
      const estadoBase = d['Estado'];
      const obs = txt(f.observacion, MAX_OBS);
      const fgHora = fg + ' 00:00:00';
      const citas = ef.has(tipi) ? 1 : 0;
      const hist = JSON.stringify([{ fecha: hoy, de: '', a: estadoBase, origen: 'historico', por: quien }]);
      res.porEstado[estadoBase || '(vacío)'] = (res.porEstado[estadoBase || '(vacío)'] || 0) + 1;
      res.nuevos++;
      if (esGestionable(estadoBase)) {
        res.disponibles++;
        const cuenta = !!tipi;
        if (cuenta) { res.cuentanDisponibles++; res.citas += citas; }
        const prev = JSON.stringify([Object.assign({ tipi, obs, fg: fgHora, citas: cuenta ? citas : 0, agente: agenteId, historico: true }, cuenta ? { cuenta: true } : {})]);
        if (!dryRun) ins.run(CAMPANA, k, JSON.stringify(d), cargaId, hoy, null, '', 'pendiente', '', '', '', 0, prev, hist);
        if (!dryRun && tipi) registrarGestion(db, { numero: k, fg: fgHora, agenteId, tipi, obs, citas: cuenta ? citas : 0, origen: 'historico' }); // Fase STA17
      } else {
        res.gestionados++; res.citas += citas;
        if (!dryRun) ins.run(CAMPANA, k, JSON.stringify(d), cargaId, hoy, agenteId, fgHora, 'gestionado', tipi, obs, fgHora, citas, null, hist);
        if (!dryRun && tipi) registrarGestion(db, { numero: k, fg: fgHora, agenteId, tipi, obs, citas, origen: 'historico' }); // Fase STA17
      }
    }
    if (!dryRun) {
      db.prepare('UPDATE sta_cargas SET leidas = ?, nuevos = ?, dup = ?, sinNum = ? WHERE id = ?').run(res.leidas, res.nuevos, res.existen + res.repetidasArchivo, res.sinNum, cargaId);
      res.cargaId = Number(cargaId);
    }
  };
  db.transaction(trabajo)();
  res.mensaje = (dryRun ? 'Revisión (no se cargó nada): ' : '') + `${res.nuevos} casos nuevos (${res.gestionados} gestionados, ${res.disponibles} disponibles`
    + (res.cuentanDisponibles ? `, de ellos ${res.cuentanDisponibles} con su gestión contada` : '') + `), ${res.existen} ya existían (rechazados${res.retirados ? `; ${res.retirados} de ellos están retirados` : ''})`
    + (res.repetidasArchivo ? `, ${res.repetidasArchivo} repetidas en el archivo` : '') + (res.sinAsesor ? `, ${res.sinAsesor} sin asesora reconocida` : '') + _mensajeNumeros(res, ['carga', 'cargan']);
  return res;
}

function cargas(db) {
  asegurarTablas(db);
  return db.prepare(`SELECT c.id, c.fecha, c.archivo, c.leidas, c.nuevos, c.dup, c.sinNum, c.actEst, c.eliminados, c.cargadoPorNombre, c.eliminadaAt, c.eliminadaPor,
                            c.reactivados, c.revertidos, c.revertidosAt, c.revertidosPor, c.redondeados, c.aparte,
                            (c.archivoGz IS NOT NULL) tieneArchivo, (SELECT COUNT(*) FROM sta_casos s WHERE s.cargaId = c.id AND s.retiroId IS NULL) casosActuales,
                            (SELECT COUNT(*) FROM sta_casos s WHERE s.cargaId = c.id AND s.retiroId IS NULL AND s.agenteId IS NULL) sinAsignar,
                            (SELECT COUNT(*) FROM sta_casos s WHERE s.cargaId = c.id AND s.retiroId IS NULL AND s.agenteId IS NOT NULL AND s.estado = 'pendiente') pendientes,
                            (SELECT COUNT(*) FROM sta_casos s WHERE s.cargaId = c.id AND s.retiroId IS NULL AND s.estado = 'gestionado') gestionados,
                            (SELECT COUNT(*) FROM sta_casos s WHERE s.cargaId = c.id AND s.retiroId IS NOT NULL) retirados
                     FROM sta_cargas c WHERE c.campana = ? ORDER BY c.id DESC`).all(CAMPANA)
    .map((r) => Object.assign(r, { tieneArchivo: !!r.tieneArchivo, porRevertir: r.reactivados && !r.eliminadaAt ? _reactivadosDe(db, r.id).filter(_seRevierte).length : 0 }));
}
function archivoDeCarga(db, id) {
  asegurarTablas(db);
  const r = db.prepare('SELECT archivo, archivoGz FROM sta_cargas WHERE campana = ? AND id = ?').get(CAMPANA, Number(id));
  if (!r) throw new StaError(404, 'Esa carga no existe');
  if (!r.archivoGz) throw new StaError(404, 'Esa carga no guardó el archivo original');
  return { nombre: r.archivo, contenido: zlib.gunzipSync(r.archivoGz) };
}
// borrarCarga del HTML: se borran los casos que entraron con esa carga (también los de las bandejas);
// con conservar=true se quedan los gestionados.
// Pedido 3 de Edwin (23/11/2026): la carga YA NO desaparece del registro: queda «Eliminada» (fecha y
// quién), con «eliminados» sumados, y sin el Excel original (eliminar la base es quitar sus datos).
// Reactivar (22/12/2026): los casos que la carga reactivó ya estaban en la STA antes de ella, así que nunca se borran:
// vuelven a quedar retirados (_volverARetirar), con o sin «conservar», y los que ya tienen una gestión nueva se quedan.
// Revisar antes (28/12/2026, pedido del usuario): `dryRun` hace lo mismo y lo deshace, y dice de qué bandejas salen los casos. Al eliminar se manda
// la firma de esa revisión: si entretanto alguien gestionó, asignó o retiró un caso de la carga, no se elimina nada. firma null = la pidió una
// página abierta con la versión anterior.
const SIN_REVISAR_ELIMINAR = 'Ahora eliminar una carga se revisa antes: recarga la página (F5) y vuelve a intentarlo. No se eliminó nada.';
const CAMBIO_AL_ELIMINAR = 'Los casos de esta carga cambiaron desde la revisión: no se eliminó nada. Revisa las cifras nuevas.';
function borrarCarga(db, id, conservar, por, { dryRun, firma } = {}) {
  asegurarTablas(db);
  const cg = db.prepare('SELECT id, archivo, eliminadaAt FROM sta_cargas WHERE campana = ? AND id = ?').get(CAMPANA, Number(id));
  if (!cg) throw new StaError(404, 'Esa carga no existe');
  if (cg.eliminadaAt) throw new StaError(409, 'Esa carga ya fue eliminada');
  let n = 0, k = 0, rv, mov;
  const rev = { dryRun: true };
  transaccionRevisable(db, dryRun, () => { mov = MOV.anotar(db, { motivo: 'eliminar_carga', por, detalle: cg.archivo }, () => {
    const suyos = new Set(db.prepare('SELECT casoId FROM sta_reactivaciones WHERE cargaId = ?').all(cg.id).map((x) => x.casoId));
    const casos = db.prepare('SELECT id, agenteId, estado FROM sta_casos WHERE cargaId = ? AND retiroId IS NULL ORDER BY id').all(cg.id), van = casos.filter((c) => !suyos.has(c.id));
    rev.firma = firmaDe([cg.id, !!conservar], [casos, _reactivadosDe(db, cg.id)]);
    exigirFirma(firma, rev.firma, firma === null ? SIN_REVISAR_ELIMINAR : CAMBIO_AL_ELIMINAR);
    rev.porParte = { sinAsignar: 0, asignadoPendiente: 0, gestionado: 0, fuera: 0 };
    for (const c of van) rev.porParte[_parteCaso(c)]++;
    rv = _volverARetirar(db, cg.id, por);
    // Retirar autorizaciones (16/12/2026): los casos retirados de la carga se quedan (con su marca), para que el retiro
    // se pueda devolver y para que una carga nueva los pueda reactivar con su gestión.
    const entraron = 'cargaId = ? AND id NOT IN (SELECT casoId FROM sta_reactivaciones WHERE cargaId = ?)'; // con ella, como nuevos
    if (conservar) {
      k = db.prepare(`SELECT COUNT(*) n FROM sta_casos WHERE ${entraron} AND retiroId IS NULL AND estado = 'gestionado'`).get(cg.id, cg.id).n;
      n = db.prepare(`DELETE FROM sta_casos WHERE ${entraron} AND retiroId IS NULL AND estado <> 'gestionado'`).run(cg.id, cg.id).changes;
    } else {
      n = db.prepare(`DELETE FROM sta_casos WHERE ${entraron} AND retiroId IS NULL`).run(cg.id, cg.id).changes;
    }
    db.prepare('UPDATE sta_cargas SET eliminados = eliminados + ?, eliminadaAt = ?, eliminadaPor = ?, archivoGz = NULL WHERE id = ?').run(n, ahora(), String(por || '').slice(0, 120), cg.id);
  }); });
  const de = (estaba) => { const m = new Map(); for (const x of mov) if (x.deId != null && x.estaba === estaba) m.set(x.deId, { nombre: x.de, n: (m.get(x.deId) || { n: 0 }).n + x.n }); return [...m.values()].sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, 'es')); };
  if (dryRun) Object.assign(rev, { bandejas: de('pendiente'), gestionadosDe: de('gestionado') });
  return _conMovimientos(Object.assign({ eliminados: n, conservados: k, vuelvenARetirados: rv.revertidos, seQuedan: rv.seQuedan }, dryRun ? rev : {}), mov);
}

// Los datos de la base de un caso (su JSON) con ese número de autorización. Si ya lo tenían, el mismo texto.
function conNumero(datos, numero) {
  const d = JSON.parse(datos);
  if (d['Numero Autorizacion'] === numero) return datos;
  d['Numero Autorizacion'] = numero;
  return JSON.stringify(d);
}

// ── Reactivar retirados: revertir (pedido de Edwin, 22/12/2026) ──
// Los casos que la carga reactivó y que siguen activos con ella. «nueva»: ya los gestionaron después de reactivarlos;
// «devuelto»: su retiro ya se devolvió completo, así que no hay a dónde regresarlos.
function _reactivadosDe(db, cargaId) {
  return db.prepare(`SELECT x.id, x.casoId, s.estado, s.agenteId,
                            (SELECT COALESCE(MAX(g.id), 0) FROM sta_gestiones g WHERE g.campana = s.campana AND g.numero = s.numero) > x.ultGestion nueva,
                            (SELECT r.devueltoAt FROM sta_retiros r WHERE r.id = x.retiroId) IS NOT NULL devuelto
                     FROM sta_reactivaciones x JOIN sta_casos s ON s.id = x.casoId AND s.cargaId = x.cargaId AND s.retiroId IS NULL
                     WHERE x.cargaId = ? ORDER BY x.casoId`).all(Number(cargaId));
}
function _seRevierte(x) { return !x.nueva && !x.devuelto; }
// Dentro de una transacción: los reactivados de la carga vuelven a su retiro con la fila tal como estaba antes de ella
// (datos, gestión, asesora, carga). Los que ya tienen una gestión nueva se quedan: ese trabajo no se pierde ni se oculta.
function _volverARetirar(db, cargaId, por) {
  const todos = _reactivadosDe(db, cargaId), van = todos.filter(_seRevierte), hoy = ahora();
  const up = db.prepare(`UPDATE sta_casos SET ${COLS_CASO.map((c) => c + ' = ?').join(', ')} WHERE id = ? AND retiroId IS NULL`);
  const leer = db.prepare('SELECT antes FROM sta_reactivaciones WHERE id = ?');
  const marcar = db.prepare('UPDATE sta_reactivaciones SET revertidaAt = ? WHERE id = ?');
  const numero = db.prepare('SELECT numero FROM sta_casos WHERE id = ? AND retiroId IS NULL');
  for (const x of van) {
    const antes = JSON.parse(leer.get(x.id).antes);
    antes.datos = conNumero(antes.datos, numero.get(x.casoId).numero); // 24/12/2026: pudo corregirse después de reactivarlo
    up.run(...COLS_CASO.map((c) => antes[c]), x.casoId);
    marcar.run(hoy, x.id);
  }
  if (van.length) {
    db.prepare('UPDATE sta_cargas SET revertidos = revertidos + ?, revertidosAt = ?, revertidosPor = ? WHERE id = ?')
      .run(van.length, hoy, String(por || '').slice(0, 120), Number(cargaId));
  }
  return { revertidos: van.length, seQuedan: todos.length - van.length };
}
// «Revertir» del historial de cargas: vuelve a retirar solo lo que esa carga reactivó. Sus casos nuevos no cambian.
// dryRun = las mismas cuentas, sin escribir.
function revertirReactivados(db, { cargaId, por, dryRun }) {
  asegurarTablas(db);
  const cg = db.prepare('SELECT id, eliminadaAt FROM sta_cargas WHERE campana = ? AND id = ?').get(CAMPANA, Number(cargaId));
  if (!cg) throw new StaError(404, 'Esa carga no existe');
  if (cg.eliminadaAt) throw new StaError(409, 'Esa carga ya fue eliminada');
  const res = { dryRun: !!dryRun, cargaId: cg.id };
  db.transaction(() => {
    const todos = _reactivadosDe(db, cg.id), van = todos.filter(_seRevierte);
    res.aRevertir = van.length;
    res.conGestionNueva = todos.filter((x) => x.nueva).length;
    res.retiroDevuelto = todos.filter((x) => !x.nueva && x.devuelto).length;
    res.enBandeja = van.filter((x) => _parteCaso(x) === 'asignadoPendiente').length;
    res.totalAntes = _activos(db);
    res.totalDespues = res.totalAntes - van.length;
    if (dryRun || !van.length) return;
    _conMovimientos(res, MOV.anotar(db, { motivo: 'revertir', por }, () => { _volverARetirar(db, cg.id, por); }));
    res.totalDespues = _activos(db);
  })();
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '')
    + plural(res.aRevertir, dryRun ? 'caso volvería a quedar retirado' : 'caso volvió a quedar retirado', dryRun ? 'casos volverían a quedar retirados' : 'casos volvieron a quedar retirados')
    + (res.conGestionNueva ? '; ' + plural(res.conGestionNueva, 'se queda porque ya tiene', 'se quedan porque ya tienen') + ' una gestión nueva' : '')
    + (res.retiroDevuelto ? '; ' + plural(res.retiroDevuelto, 'se queda porque su retiro ya se devolvió', 'se quedan porque su retiro ya se devolvió') : '')
    + `. Casos en la STA: ${res.totalAntes} → ${res.totalDespues}`;
  return res;
}

// ── Asignación (filtrar / asignar / aceptarExistentes / devolverSel / pasarSel) ──
function _lista(v) {
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v) || v.length > 2000) throw new StaError(400, 'Filtro inválido');
  return new Set(v.map((x) => String(x == null ? '' : x)));
}
const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
function _dia(v) { if (v === undefined || v === null || v === '') return ''; if (!RE_DIA.test(String(v))) throw new StaError(400, 'Fecha inválida'); return String(v); }
// «Última codificación» (pedido de Edwin, 29/12/2026): la misma de la columna (_ult), de cualquier mes. 'sin' = sin gestiones,
// '|codificación' = de cualquier mes, 'AAAA-MM|codificación' = de ese mes. Igual que pasaUltima (generar-sta.js).
function _pasaUltima(db, v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || v.length > 220 || !/^(sin|(\d{4}-\d{2})?\|[^]+)$/.test(v)) throw new StaError(400, 'Filtro inválido');
  const m = resumenGestiones(db), i = v.indexOf('|'), tipi = v.slice(i + 1), mes = v.slice(0, Math.max(i, 0));
  return (numero) => { const u = m.get(numero); return v === 'sin' ? !u : !!u && u.tipi === tipi && (!mes || String(u.fg).slice(0, 7) === mes); };
}
function disponiblesFiltrados(db, filtros) {
  const f = filtros || {}, pasaUltima = _pasaUltima(db, f.ultima);
  const ent = _lista(f.entidad), serv = _lista(f.servicio), cups = _lista(f.cups);
  const rangos = [['Fecha Ingreso Sta', _dia(f.ingD), _dia(f.ingH)], ['Fecha Autorizacion', _dia(f.autD), _dia(f.autH)], ['Fecha Expiracion', _dia(f.expD), _dia(f.expH)]];
  return db.prepare("SELECT numero, datos FROM sta_casos WHERE campana = ? AND retiroId IS NULL AND agenteId IS NULL AND estado = 'pendiente'").all(CAMPANA)
    .map((r) => ({ numero: r.numero, d: JSON.parse(r.datos) }))
    .filter(({ numero, d }) => {
      if (pasaUltima && !pasaUltima(numero)) return false;
      if (ent && !ent.has(String(d['Entidad'] || ''))) return false;
      if (serv && !serv.has(String(d['Servicio'] || ''))) return false;
      if (cups && !cups.has(String(d['Descripcion Cups'] || ''))) return false;
      return rangos.every(([c, a, b]) => { const s = String(d[c] || '').slice(0, 10); if (a && (!s || s < a)) return false; if (b && (!s || s > b)) return false; return true; });
    })
    .sort((a, b) => String(a.d['Fecha Ingreso Sta'] || '').localeCompare(String(b.d['Fecha Ingreso Sta'] || '')));
}
function _cantidad(n) { const c = Number(n); if (!Number.isInteger(c) || c < 1 || c > MAX_FILAS) throw new StaError(400, 'Indica la cantidad (entero de 1 en adelante)'); return c; }
// Asigna los N más antiguos; si hay menos, los disponibles (decisión del usuario: sin preguntar).
function asignar(db, { agenteId, cantidad, filtros, por }) {
  asegurarTablas(db);
  if (!esAsesorSta(db, agenteId)) throw new StaError(400, 'Ese asesor no es de ORLANT o está inactivo');
  const c = _cantidad(cantidad);
  const h = ahora();
  let asignados = 0, disponibles = 0, mov;
  db.transaction(() => { mov = MOV.anotar(db, { motivo: 'asignar', por }, () => {
    const disp = disponiblesFiltrados(db, filtros);
    disponibles = disp.length;
    const up = db.prepare('UPDATE sta_casos SET agenteId = ?, asignado = ? WHERE campana = ? AND numero = ? AND agenteId IS NULL AND retiroId IS NULL');
    for (const x of disp.slice(0, c)) asignados += up.run(Number(agenteId), h, CAMPANA, x.numero).changes;
  }); })();
  return _conMovimientos({ pedidos: c, disponibles, asignados }, mov);
}
// Los N pendientes más antiguos del asesor (o los números dados), como pendDe/selCantidad del HTML.
function _pendientesDe(db, agenteId, cantidad, numeros) {
  const pend = db.prepare("SELECT numero, datos FROM sta_casos WHERE campana = ? AND agenteId = ? AND estado = 'pendiente' AND retiroId IS NULL").all(CAMPANA, Number(agenteId))
    .map((r) => ({ numero: r.numero, f: String(JSON.parse(r.datos)['Fecha Ingreso Sta'] || '') }))
    .sort((a, b) => a.f.localeCompare(b.f));
  if (Array.isArray(numeros)) { const s = new Set(numeros.map(normClave)); return pend.filter((p) => s.has(p.numero)).map((p) => p.numero); }
  return pend.slice(0, _cantidad(cantidad)).map((p) => p.numero);
}
function devolver(db, { agenteId, cantidad, numeros, por }) {
  asegurarTablas(db);
  let n = 0, mov;
  db.transaction(() => { mov = MOV.anotar(db, { motivo: 'devolver', por }, () => {
    const up = db.prepare("UPDATE sta_casos SET agenteId = NULL, asignado = '' WHERE campana = ? AND numero = ? AND agenteId = ? AND estado = 'pendiente' AND retiroId IS NULL");
    for (const k of _pendientesDe(db, agenteId, cantidad, numeros)) n += up.run(CAMPANA, k, Number(agenteId)).changes;
  }); })();
  return _conMovimientos({ devueltos: n }, mov);
}
function pasar(db, { agenteId, destinoId, cantidad, numeros, por }) {
  asegurarTablas(db);
  if (Number(agenteId) === Number(destinoId)) throw new StaError(400, 'Elige otro asesor');
  if (!esAsesorSta(db, destinoId)) throw new StaError(400, 'El asesor destino no es de ORLANT o está inactivo');
  const h = ahora();
  let n = 0, mov;
  db.transaction(() => { mov = MOV.anotar(db, { motivo: 'pasar', por }, () => {
    const up = db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = ? WHERE campana = ? AND numero = ? AND agenteId = ? AND estado = 'pendiente' AND retiroId IS NULL");
    for (const k of _pendientesDe(db, agenteId, cantidad, numeros)) n += up.run(Number(destinoId), h, CAMPANA, k, Number(agenteId)).changes;
  }); })();
  return _conMovimientos({ pasados: n }, mov);
}

// Los movimientos entre asesoras (28/12/2026; orlant-sta-movimientos.js). Solo lee.
function movimientos(db, b) {
  asegurarTablas(db);
  const p = b || {}, buscar = p.buscar === undefined || p.buscar === null ? '' : p.buscar, pagina = p.pagina === undefined ? 1 : p.pagina;
  if (typeof buscar !== 'string' || buscar.length > 80) throw new StaError(400, 'Filtro inválido');
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 100000) throw new StaError(400, 'Página inválida');
  return MOV.listar(db, CAMPANA, { buscar, igual: sinCeros(buscar.trim()), desde: _dia(p.desde), hasta: _dia(p.hasta), pagina });
}

// ── Fase STA17 (pedido de Edwin, 30/11/2026): historial de gestiones que NUNCA se pierde ──
// Cada gestión queda en sta_gestiones (solo se agrega). Nombre de la asesora del momento; sin asesora conocida, ''.
function _nombreAsesora(db, agenteId) {
  if (agenteId === null || agenteId === undefined || agenteId === '') return '';
  const u = db.prepare('SELECT nombre FROM users WHERE id = ?').get(Number(agenteId));
  return u && u.nombre ? String(u.nombre).slice(0, 120) : '';
}
function registrarGestion(db, { numero, fg, agenteId, tipi, obs, citas, origen }, soloSiNoExiste) {
  if (!numero || !fg || !tipi) return false;
  const ag = agenteId === null || agenteId === undefined || agenteId === '' || !Number.isFinite(Number(agenteId)) ? null : Number(agenteId);
  // La migración no duplica (misma gestión: caso, fecha y hora, codificación); lo nuevo siempre se agrega.
  if (soloSiNoExiste && db.prepare('SELECT 1 FROM sta_gestiones WHERE campana = ? AND numero = ? AND fg = ? AND tipi = ?').get(CAMPANA, String(numero), String(fg), String(tipi).slice(0, 200))) return false;
  return db.prepare('INSERT INTO sta_gestiones (campana, numero, fg, agenteId, asesora, tipi, obs, citas, origen, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(CAMPANA, String(numero), String(fg), ag, _nombreAsesora(db, ag), String(tipi).slice(0, 200), String(obs || '').slice(0, MAX_OBS), Number(citas) || 0, String(origen), new Date().toISOString()).changes === 1;
}
// Migración (una vez, idempotente): lo que ya existe en sta_casos (gestiones anteriores «prev» y la gestión actual)
// pasa a sta_gestiones. No inventa nada: sin asesora guardada queda '' («sin dato»). No cambia sta_casos.
function migrarGestiones(db) {
  asegurarTablas(db);
  const out = { casos: 0, desdeAnteriores: 0, actuales: 0, sinAsesora: 0, yaEstaban: 0 };
  db.transaction(() => {
    for (const r of db.prepare('SELECT numero, agenteId, tipi, obs, fg, citas, prev FROM sta_casos WHERE campana = ? ORDER BY id').all(CAMPANA)) {
      out.casos++;
      let prev = [];
      try { prev = r.prev ? JSON.parse(r.prev) || [] : []; } catch (e) { prev = []; }
      for (const g of prev) {
        if (!g || !g.fg || !g.tipi) continue;
        const ag = g.agente === undefined ? null : g.agente;
        if (ag === null) out.sinAsesora++;
        if (registrarGestion(db, { numero: r.numero, fg: g.fg, agenteId: ag, tipi: g.tipi, obs: g.obs, citas: g.citas, origen: g.historico ? 'historico' : 'anterior' }, true)) out.desdeAnteriores++; else out.yaEstaban++;
      }
      if (r.fg && r.tipi) {
        if (registrarGestion(db, { numero: r.numero, fg: r.fg, agenteId: r.agenteId, tipi: r.tipi, obs: r.obs, citas: r.citas, origen: 'asesora' }, true)) out.actuales++; else out.yaEstaban++;
      }
    }
  })();
  return out;
}
// Fase STA18 (pedido de Edwin, 30/11/2026): para las tablas, cuántas gestiones tiene cada caso y la última
// (codificación y fecha). Con agenteId, solo los casos de esa asesora.
function resumenGestiones(db, agenteId) {
  asegurarTablas(db);
  const filas = agenteId === undefined
    ? db.prepare('SELECT numero, fg, tipi FROM sta_gestiones WHERE campana = ? ORDER BY fg, id').all(CAMPANA)
    : db.prepare('SELECT g.numero, g.fg, g.tipi FROM sta_gestiones g JOIN sta_casos c ON c.campana = g.campana AND c.numero = g.numero WHERE g.campana = ? AND c.agenteId = ? AND c.retiroId IS NULL ORDER BY g.fg, g.id').all(CAMPANA, Number(agenteId));
  const m = new Map();
  for (const r of filas) { const o = m.get(r.numero) || { n: 0 }; o.n++; o.tipi = r.tipi; o.fg = r.fg; m.set(r.numero, o); }
  return m;
}
// 09/12/2026 (lectura parcial): lo mismo que resumenGestiones, solo para esos números (mismo orden: fg, id).
function resumenGestionesDe(db, numeros) {
  const m = new Map();
  const lista = [...numeros];
  for (let i = 0; i < lista.length; i += 500) {
    const parte = lista.slice(i, i + 500);
    const filas = db.prepare(`SELECT numero, fg, tipi FROM sta_gestiones WHERE campana = ? AND numero IN (${parte.map(() => '?').join(',')}) ORDER BY fg, id`).all(CAMPANA, ...parte);
    for (const r of filas) { const o = m.get(r.numero) || { n: 0 }; o.n++; o.tipi = r.tipi; o.fg = r.fg; m.set(r.numero, o); }
  }
  return m;
}
// Fase STA19 (pedido de Edwin, 30/11/2026): todas las gestiones, en orden, para los Excel (solo el gestor).
function todasLasGestiones(db) {
  asegurarTablas(db);
  // Retirar autorizaciones (16/12/2026): las gestiones de un caso retirado se quedan en sta_gestiones, pero no salen.
  return db.prepare(`SELECT numero, fg, asesora, tipi FROM sta_gestiones WHERE campana = ?
                     AND numero NOT IN (SELECT numero FROM sta_casos WHERE campana = ? AND retiroId IS NOT NULL) ORDER BY fg, id`).all(CAMPANA, CAMPANA);
}
function conResumenGestiones(casos, m) {
  for (const c of casos) { const o = m.get(c._id); c._ng = o ? o.n : 0; c._ult = o ? { tipi: o.tipi, fg: o.fg } : null; }
  return casos;
}
// Historial de un caso, en orden (la primera gestión primero).
function gestionesDe(db, numero) {
  asegurarTablas(db);
  return db.prepare('SELECT fg, agenteId, asesora, tipi, obs, citas, origen FROM sta_gestiones WHERE campana = ? AND numero = ? ORDER BY fg, id')
    .all(CAMPANA, normClave(numero));
}

// Lo mismo para varios casos a la vez: número → sus gestiones, en orden («Ver gestiones» del ORLANT nuevo).
function _gestionesDeVarios(db, numeros) {
  const m = new Map();
  for (let i = 0; i < numeros.length; i += 500) {
    const parte = numeros.slice(i, i + 500);
    for (const g of db.prepare(`SELECT numero, fg, asesora, tipi, obs FROM sta_gestiones WHERE campana = ? AND numero IN (${parte.map(() => '?').join(',')}) ORDER BY fg, id`).all(CAMPANA, ...parte)) {
      const l = m.get(g.numero); if (l) l.push(g); else m.set(g.numero, [g]);
    }
  }
  return m;
}

// ── Pedido de Edwin (23/11/2026): «Regresar a disponibles» desde Gestionados ──
// Por codificación (todos los gestionados con esa tipificación, también las efectivas como «Agendado»)
// o por casos marcados uno a uno. Cada caso vuelve a la bolsa libre (sin asesor, pendiente) para
// reasignarlo; la gestión que tenía NO se pierde: pasa a «Gestiones anteriores» (prev), con la fecha y
// quién lo regresó. Una rellamada pendiente queda cerrada («regresado»).
const MAX_REGRESAR = 5000;
function regresarGestionados(db, { tipi, numeros, servicio, cups, desde, hasta, agenteId, por }) {
  asegurarTablas(db);
  const porTipi = tipi !== undefined && tipi !== null && tipi !== '';
  const porLista = Array.isArray(numeros);
  if (porTipi === porLista) throw new StaError(400, 'Elige una codificación o marca los casos');
  // Fase E5 (Edwin, 02/12/2026): con la codificación, opcionalmente solo un servicio (columna Servicio de la base).
  const conServicio = servicio !== undefined && servicio !== null && servicio !== '';
  if (conServicio && (!porTipi || typeof servicio !== 'string' || !servicio.trim() || servicio.length > 200)) throw new StaError(400, 'Servicio inválido');
  // Fase E13 (usuario, 03/12/2026): con la codificación, opcionalmente solo unas «Descripcion Cups» (selección múltiple;
  // la pantalla arma sus opciones según el servicio elegido). Lista vacía = ninguna.
  const conCups = cups !== undefined && cups !== null;
  if (conCups && (!porTipi || !Array.isArray(cups) || cups.length > 2000 || cups.some((x) => typeof x !== 'string' || x.length > MAX_TEXTO))) throw new StaError(400, 'Descripción CUPS inválida');
  // Fase E13: opcionalmente, en vez de dejarlos en la bolsa libre, se asignan de una vez a un asesor ACTIVO de ORLANT.
  const conAgente = agenteId !== undefined && agenteId !== null && agenteId !== '';
  const agId = conAgente && (typeof agenteId === 'number' || (typeof agenteId === 'string' && /^\d{1,12}$/.test(agenteId))) ? Number(agenteId) : NaN;
  if (conAgente && (!Number.isInteger(agId) || !esAsesorSta(db, agId))) throw new StaError(400, 'Ese asesor no es de ORLANT o está inactivo');
  // Fase E12 (Edwin, reunión 03/12/2026): con la codificación, opcionalmente solo los gestionados en un rango de FECHA DE
  // GESTIÓN (desde/hasta, AAAA-MM-DD, cada uno opcional), para no regresar —y volver a llamar— a los gestionados ayer.
  const fechaOk = (v) => v === undefined || v === null || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
  const conFecha = !!(desde || hasta);
  if (!fechaOk(desde) || !fechaOk(hasta) || (conFecha && !porTipi)) throw new StaError(400, 'Fecha de gestión inválida');
  if (desde && hasta && desde > hasta) throw new StaError(400, 'La fecha «desde» es posterior a «hasta»');
  let filas;
  if (porTipi) {
    const t = String(tipi).trim();
    if (!t || t.length > 200) throw new StaError(400, 'Codificación inválida');
    filas = db.prepare("SELECT * FROM sta_casos WHERE campana = ? AND estado = 'gestionado' AND tipi = ? AND retiroId IS NULL").all(CAMPANA, t);
    if (conServicio) { const sv = servicio.trim(); filas = filas.filter((r) => { try { return String(JSON.parse(r.datos)['Servicio'] || '').trim() === sv; } catch (e) { return false; } }); }
    if (conFecha) filas = filas.filter((r) => { const f = String(r.fg || '').slice(0, 10); return !!f && (!desde || f >= desde) && (!hasta || f <= hasta); }); // Fase E12
    if (conCups) { const cs = new Set(cups.map((x) => x.trim())); filas = filas.filter((r) => { try { return cs.has(String(JSON.parse(r.datos)['Descripcion Cups'] || '').trim()); } catch (e) { return false; } }); } // Fase E13
  } else {
    if (!numeros.length || numeros.length > MAX_REGRESAR) throw new StaError(400, 'Marca de 1 a ' + MAX_REGRESAR + ' casos');
    const sel = db.prepare("SELECT * FROM sta_casos WHERE campana = ? AND numero = ? AND estado = 'gestionado' AND retiroId IS NULL");
    filas = [...new Set(numeros.map(normClave))].map((n) => sel.get(CAMPANA, n)).filter(Boolean);
  }
  const hoy = ahora();
  const quien = String(por || '').slice(0, 120);
  let n = 0, asignados = 0, mov;
  db.transaction(() => { mov = MOV.anotar(db, { motivo: 'regresar', por, detalle: porTipi ? '«' + String(tipi).trim() + '»' : 'marcados uno a uno' }, () => {
    const up = db.prepare("UPDATE sta_casos SET estado = ?, agenteId = ?, asignado = ?, tipi = '', obs = '', fg = '', citas = 0, rell = NULL, prev = ? WHERE id = ? AND estado = 'gestionado' AND retiroId IS NULL");
    for (const r of filas) {
      const prev = r.prev ? JSON.parse(r.prev) : [];
      const rell = r.rell ? JSON.parse(r.rell) : null;
      prev.push(Object.assign({ tipi: r.tipi, obs: r.obs, fg: r.fg, citas: r.citas || 0, agente: r.agenteId, regresado: hoy, por: quien },
        rell ? { rell: rell.cuando, rellEstado: rell.estado === 'pendiente' ? 'regresado' : rell.estado } : {}));
      const nuevo = esGestionable(JSON.parse(r.datos)['Estado']) ? 'pendiente' : 'fuera'; // 25/11: si ya no se gestiona, «fuera»
      const aAsesor = conAgente && nuevo === 'pendiente'; // Fase E13: un caso «fuera» de gestión no se asigna a nadie
      const c = up.run(nuevo, aAsesor ? agId : null, aAsesor ? hoy : '', JSON.stringify(prev), r.id).changes;
      n += c; if (aAsesor) asignados += c;
    }
  }); })();
  return _conMovimientos(Object.assign({ regresados: n, pedidos: porLista ? numeros.length : n }, conAgente ? { asignados, agente: _nombreAsesora(db, agId) } : {}), mov);
}

// ── Codificar (guardarCodificacion del HTML) ── solo el asesor dueño del caso.
function codificar(db, agenteId, numero, body, d) {
  asegurarTablas(db);
  const b = body || {};
  const c = config(db);
  const tipi = String(b.tipi == null ? '' : b.tipi).trim();
  const obs = String(b.obs == null ? '' : b.obs).trim();
  if (!tipi) throw new StaError(400, 'Selecciona una tipificación');
  if (!c.tipis.includes(tipi)) throw new StaError(400, 'Esa tipificación no existe');
  const hoy = ahora(d);
  let cuando = '';
  if (esVolver(tipi)) {
    cuando = String(b.cuando == null ? '' : b.cuando).trim();
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cuando)) cuando += ':00';
    if (!RE_FECHA.test(cuando)) throw new StaError(400, 'Indica la fecha y la hora para volver a llamar');
    if (cuando <= hoy) throw new StaError(400, 'La hora para volver a llamar debe ser posterior a la hora actual');
  }
  if (!obs) throw new StaError(400, 'La observación es obligatoria');
  if (obs.length > MAX_OBS) throw new StaError(400, 'La observación es muy larga');
  let citas = 0;
  if (c.efectivas.includes(tipi)) {
    citas = Number(b.citas);
    if (!Number.isInteger(citas) || citas < 1 || citas > 1000) throw new StaError(400, 'Escribe la cantidad de citas agendadas (mínimo 1)');
  }
  let out;
  db.transaction(() => {
    const r = db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND numero = ?').get(CAMPANA, numeroVigente(db, numero));
    const rell = r && r.rell ? JSON.parse(r.rell) : null;
    const esRell = !!(rell && rell.estado === 'pendiente');
    if (!r || r.retiroId != null || r.agenteId !== Number(agenteId) || (r.estado !== 'pendiente' && !esRell)) throw new StaError(409, 'Este caso ya no está en tu bandeja');
    let prev = r.prev ? JSON.parse(r.prev) : [];
    let nuevaRell = rell;
    if (esRell) { prev = prev.concat([{ tipi: r.tipi, obs: r.obs, fg: r.fg, citas: r.citas || 0, rell: rell.cuando, agente: r.agenteId }]); nuevaRell = Object.assign({}, rell, { estado: 'hecha' }); } // Fase STA17: + asesora
    if (cuando) nuevaRell = { cuando, estado: 'pendiente', avisado: false };
    db.prepare("UPDATE sta_casos SET estado = 'gestionado', tipi = ?, obs = ?, fg = ?, citas = ?, rell = ?, prev = ? WHERE id = ?")
      .run(tipi, obs, hoy, citas, nuevaRell ? JSON.stringify(nuevaRell) : null, prev.length ? JSON.stringify(prev) : null, r.id);
    registrarGestion(db, { numero: r.numero, fg: hoy, agenteId: Number(agenteId), tipi, obs, citas, origen: 'asesora' }); // Fase STA17
    out = filaCaso(db.prepare('SELECT * FROM sta_casos WHERE id = ?').get(r.id));
  })();
  return out;
}
// Alerta de «volver a llamar»: «pos» = recordar en 10 min; «ya» = avisado (el asesor la gestiona).
function avisoRellamada(db, agenteId, numero, accion, d) {
  asegurarTablas(db);
  if (accion !== 'pos' && accion !== 'ya') throw new StaError(400, 'Acción inválida');
  const r = db.prepare('SELECT id, agenteId, rell FROM sta_casos WHERE campana = ? AND numero = ? AND retiroId IS NULL').get(CAMPANA, numeroVigente(db, numero));
  const rell = r && r.rell ? JSON.parse(r.rell) : null;
  if (!r || r.agenteId !== Number(agenteId) || !rell || rell.estado !== 'pendiente') throw new StaError(409, 'Esa rellamada ya no está pendiente');
  if (accion === 'pos') { rell.cuando = ahora(new Date((d ? d.getTime() : Date.now()) + 10 * 60000)).slice(0, 17) + '00'; rell.avisado = false; } else rell.avisado = true;
  db.prepare('UPDATE sta_casos SET rell = ? WHERE id = ?').run(JSON.stringify(rell), r.id);
  return { cuando: rell.cuando, avisado: rell.avisado };
}

// ── Retirar autorizaciones (pedido de Edwin, 16/12/2026) ──
// numeros: los «Numero Autorizacion» que leyó el navegador del Excel. dryRun = «Revisar»: las mismas cuentas, sin escribir.
// conservarGestionados = los casos ya gestionados (con codificación) se quedan. Todo o nada, en una transacción.
// `respaldo` = nombre del respaldo completo que hizo la ruta justo antes (queda en sta_retiros).
const MAX_MOTIVO = 300;
const MAX_LISTA_INFORME = 500;
function _parteCaso(r) { return r.estado === 'gestionado' ? 'gestionado' : r.estado === 'fuera' ? 'fuera' : r.agenteId ? 'asignadoPendiente' : 'sinAsignar'; }
function _activos(db) { return db.prepare('SELECT COUNT(*) n FROM sta_casos WHERE campana = ? AND retiroId IS NULL').get(CAMPANA).n; }
function retirar(db, { archivo, numeros, motivo, conservarGestionados, por, dryRun, respaldo }) {
  asegurarTablas(db);
  const nombre = String(archivo || '').trim().slice(0, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(numeros) || !numeros.length) throw new StaError(400, 'El archivo no trae números de autorización');
  if (numeros.length > MAX_FILAS) throw new StaError(400, 'Máximo ' + MAX_FILAS + ' filas por archivo');
  const mot = typeof motivo === 'string' ? motivo.trim() : '';
  if (mot.length > MAX_MOTIVO) throw new StaError(400, 'El motivo es muy largo (máximo ' + MAX_MOTIVO + ' caracteres)');
  if (!dryRun && !mot) throw new StaError(400, 'Escribe el motivo del retiro');
  const conservar = conservarGestionados === true;
  const quien = String(por || '').slice(0, 120);
  const res = { dryRun: !!dryRun, conservarGestionados: conservar, leidos: 0, sinNum: 0, repetidos: 0, noExisten: 0, noExistenLista: [],
    yaRetirados: 0, conservados: 0, aRetirar: 0, porParte: { sinAsignar: 0, asignadoPendiente: 0, gestionado: 0, fuera: 0 },
    porAsesora: {}, rellamadasPendientes: 0, gestiones: 0, citas: 0, porCarga: {}, totalAntes: 0, totalDespues: 0, ..._cuentaNumeros() };
  const nGest = db.prepare('SELECT COUNT(*) n FROM sta_gestiones WHERE campana = ? AND numero = ?');
  const nombres = new Map(asesores(db, { incluirInactivos: true }).map((a) => [a.id, a.nombre]));
  const archivos = new Map(db.prepare('SELECT id, archivo FROM sta_cargas WHERE campana = ?').all(CAMPANA).map((c) => [c.id, c.archivo]));
  const sumar = (m, k) => { m[k] = (m[k] || 0) + 1; };
  db.transaction(() => {
    res.totalAntes = _activos(db);
    const buscar = _buscador(db);
    const vistos = new Set(); // por caso (su id) o, si no existe, por su número sin los ceros de adelante
    const elegidos = [];
    for (const v of numeros) {
      res.leidos++;
      if (redondeado(v)) { _anotarRedondeado(res, v); continue; }
      const k = typeof v === 'string' || typeof v === 'number' ? normClave(v) : '';
      if (!k || k.length > 80) { res.sinNum++; continue; }
      const r = buscar.caso(k, true), cual = r ? r.id : sinCeros(k);
      if (vistos.has(cual)) { res.repetidos++; continue; }
      vistos.add(cual);
      // El número tal cual está señala ese caso (así se retira un doble); si ninguno lo tiene igual y es el de varios, no se retira ninguno.
      const dudosos = r && r.numero !== k ? buscar.varios(k) : null;
      if (dudosos) { _anotarAparte(res, k, dudosos); continue; }
      if (!r) { res.noExisten++; if (res.noExistenLista.length < MAX_LISTA_INFORME) res.noExistenLista.push(k); continue; }
      _anotarCeros(res, k, r.numero);
      if (r.retiroId != null) { res.yaRetirados++; continue; }
      if (conservar && r.estado === 'gestionado') { res.conservados++; continue; }
      elegidos.push(r);
      const parte = _parteCaso(r);
      res.porParte[parte]++;
      if (parte === 'asignadoPendiente') sumar(res.porAsesora, nombres.get(r.agenteId) || 'asesora ' + r.agenteId);
      // Las citas que salen de las gráficas: la gestión actual y las anteriores que cuentan, como resumen().
      if (r.estado === 'gestionado') res.citas += r.citas || 0;
      for (const p of prevQueCuenta(r)) res.citas += p.citas || 0;
      try { if (r.rell && JSON.parse(r.rell).estado === 'pendiente') res.rellamadasPendientes++; } catch (e) { /* rell ilegible: no cuenta */ }
      res.gestiones += nGest.get(CAMPANA, r.numero).n;
      sumar(res.porCarga, r.cargaId == null ? '(sin carga)' : archivos.get(r.cargaId) || 'carga ' + r.cargaId);
    }
    res.aRetirar = elegidos.length;
    res.totalDespues = res.totalAntes - res.aRetirar;
    if (dryRun || !elegidos.length) return;
    const id = db.prepare(`INSERT INTO sta_retiros (campana, fecha, archivo, motivo, por, conservarGestionados, pedidos, retirados, respaldo, createdAt)
                           VALUES (?,?,?,?,?,?,?,?,?,?)`)
      .run(CAMPANA, ahora(), nombre, mot, quien, conservar ? 1 : 0, res.leidos, elegidos.length, respaldo ? String(respaldo).slice(0, 200) : null, new Date().toISOString()).lastInsertRowid;
    const up = db.prepare('UPDATE sta_casos SET retiroId = ? WHERE id = ? AND retiroId IS NULL');
    let n = 0;
    _conMovimientos(res, MOV.anotar(db, { motivo: 'retirar', por, detalle: mot }, () => { for (const r of elegidos) n += up.run(id, r.id).changes; }));
    if (n !== elegidos.length) throw new StaError(409, 'La base cambió mientras se retiraba: no se retiró nada. Vuelve a revisar.');
    res.retiroId = Number(id);
    res.retirados = n;
    res.totalDespues = _activos(db);
  })();
  res.mensaje = (dryRun ? 'Revisión (no se retiró nada): ' : '') + `${res.dryRun ? 'se retirarían' : 'se retiraron'} ${res.aRetirar} casos`
    + ` (${res.porParte.sinAsignar} sin asignar, ${res.porParte.asignadoPendiente} asignados pendientes, ${res.porParte.gestionado} gestionados, ${res.porParte.fuera} fuera de gestión)`
    + (res.conservados ? `; ${res.conservados} gestionados se conservan` : '') + (res.yaRetirados ? `; ${res.yaRetirados} ya estaban retirados` : '')
    + (res.noExisten ? `; ${res.noExisten} no existen en la base` : '') + (res.repetidos ? `; ${res.repetidos} repetidos en el archivo` : '')
    + _mensajeNumeros(res, ['retira', 'retiran']) + `. Casos en la STA: ${res.totalAntes} → ${res.totalDespues}`;
  return res;
}
// «Devolver» un retiro: les quita la marca a sus casos, que vuelven tal como estaban (asesora, gestión y estado).
function devolverRetiro(db, { retiroId, por, dryRun }) {
  asegurarTablas(db);
  const idTxt = typeof retiroId === 'number' || typeof retiroId === 'string' ? String(retiroId) : '';
  if (!/^\d{1,12}$/.test(idTxt)) throw new StaError(400, 'Retiro inválido');
  const res = { dryRun: !!dryRun, retiroId: Number(idTxt), aDevolver: 0, totalAntes: 0, totalDespues: 0 };
  db.transaction(() => {
    const rt = db.prepare('SELECT id, devueltoAt FROM sta_retiros WHERE campana = ? AND id = ?').get(CAMPANA, res.retiroId);
    if (!rt) throw new StaError(404, 'Ese retiro no existe');
    if (rt.devueltoAt) throw new StaError(409, 'Ese retiro ya se devolvió');
    // 29/12/2026: sus gestiones están en el caso al que se unió; devolver solo la fila la dejaría sin ellas.
    if (db.prepare('SELECT 1 FROM sta_uniones WHERE retiroId = ? AND revertidaAt IS NULL').get(rt.id)) throw new StaError(409, 'Ese caso se unió a otro: se devuelve con «Revertir», en la lista de uniones');
    const filas = db.prepare('SELECT numero FROM sta_casos WHERE campana = ? AND retiroId = ?').all(CAMPANA, rt.id);
    res.totalAntes = _activos(db);
    res.aDevolver = filas.length;
    res.totalDespues = res.totalAntes + filas.length;
    if (dryRun) return;
    _conMovimientos(res, MOV.anotar(db, { motivo: 'devolver_retiro', por }, () => { db.prepare('UPDATE sta_casos SET retiroId = NULL WHERE campana = ? AND retiroId = ?').run(CAMPANA, rt.id); }));
    if (filas.length) _marcarCompleta(db);
    db.prepare('UPDATE sta_retiros SET devueltoAt = ?, devueltoPor = ?, devueltos = ? WHERE id = ?').run(ahora(), String(por || '').slice(0, 120), filas.length, rt.id);
    res.totalDespues = _activos(db);
  })();
  res.mensaje = (dryRun ? 'Revisión (no se devolvió nada): ' : '') + `${dryRun ? 'volverían' : 'volvieron'} ${res.aDevolver} casos a la STA. Casos en la STA: ${res.totalAntes} → ${res.totalDespues}`;
  return res;
}
// Los retiros (del más nuevo al más viejo), con cuántos casos siguen retirados por cada uno y a cuántos los reactivó una carga.
function retiros(db) {
  asegurarTablas(db);
  return db.prepare(`SELECT r.id, r.fecha, r.archivo, r.motivo, r.por, r.conservarGestionados, r.pedidos, r.retirados, r.devueltoAt, r.devueltoPor, r.devueltos,
                            (SELECT COUNT(*) FROM sta_casos s WHERE s.retiroId = r.id) actuales,
                            (SELECT COUNT(*) FROM sta_reactivaciones x WHERE x.retiroId = r.id AND x.revertidaAt IS NULL) reactivados,
                            EXISTS (SELECT 1 FROM sta_uniones u WHERE u.retiroId = r.id) deUnion
                     FROM sta_retiros r WHERE r.campana = ? ORDER BY r.id DESC`).all(CAMPANA)
    .map((r) => Object.assign(r, { conservarGestionados: !!r.conservarGestionados, deUnion: !!r.deUnion }));
}
// Números retirados: la app los quita del Excel original de una carga antes de descargarlo. De un caso al que se le corrigió el número
// (24/12/2026) va también el que tenía: es el que trae ese Excel.
function numerosRetirados(db) {
  asegurarTablas(db);
  return db.prepare('SELECT numero FROM sta_casos WHERE campana = ? AND retiroId IS NOT NULL ORDER BY numero').all(CAMPANA).map((r) => r.numero)
    .concat(_corregidos(db).filter((x) => x.retiroId != null).map((x) => x.antes));
}
// Corregir números de autorización (24/12/2026; orlant-sta-corregir.js): los casos que siguen corregidos, con el número que tenían. Si hoy
// otro caso tiene ese número viejo, no cuenta: el número es del otro.
function _corregidos(db, antes) {
  return db.prepare(`SELECT x.antes, x.despues, s.retiroId FROM sta_correcciones_casos x JOIN sta_casos s ON s.id = x.casoId AND s.numero = x.despues
                     WHERE x.campana = ? AND x.revertidoAt IS NULL${antes === undefined ? '' : ' AND x.antes = ?'}
                     AND NOT EXISTS (SELECT 1 FROM sta_casos o WHERE o.campana = x.campana AND o.numero = x.antes) ORDER BY x.id`).all(...[CAMPANA].concat(antes === undefined ? [] : [antes]));
}
// [número que tenía, número real]: el Excel original de una carga trae el viejo, y con esto encuentra el historial de sus casos.
function numerosCorregidos(db) { asegurarTablas(db); return _corregidos(db).map((x) => [x.antes, x.despues]); }
// Una pantalla abierta desde antes de la corrección pide el caso por el número que tenía; y si después se revirtió, por el real: la asesora no
// pierde lo que escribió.
function numeroVigente(db, numero) {
  asegurarTablas(db);
  const k = normClave(numero), x = k ? _corregidos(db, k)[0] : null;
  if (x || !k) return x ? x.despues : k;
  const u = db.prepare(`SELECT q.numero FROM sta_uniones u JOIN sta_casos s ON s.id = u.seVaId AND s.numero = ? JOIN sta_casos q ON q.id = u.quedaId
                        WHERE u.campana = ? AND u.revertidaAt IS NULL`).get(k, CAMPANA); // 29/12/2026: se unió a otro caso
  if (u) return u.numero;
  const r = db.prepare(`SELECT x.antes FROM sta_correcciones_casos x JOIN sta_casos s ON s.id = x.casoId AND s.numero = x.antes AND s.retiroId IS NULL
                        WHERE x.campana = ? AND x.despues = ? AND x.revertidoAt IS NOT NULL
                        AND NOT EXISTS (SELECT 1 FROM sta_casos o WHERE o.campana = x.campana AND o.numero = x.despues)`).get(CAMPANA, k);
  return r ? r.antes : k;
}
function estaRetirado(db, numero) {
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM sta_casos WHERE campana = ? AND numero = ? AND retiroId IS NOT NULL').get(CAMPANA, normClave(numero));
}

// ── Lecturas ──
// Los festivos de la Malla, para las gráficas por día (pedido de Edwin y Jairo, 22/12/2026; public/js/orlant-dias-habiles.js). Van solo
// en los estados completos: con una lectura parcial, la app conserva los que ya tiene.
const festivos = (db) => require('./malla-casos').festivosGraficas(db, ahora());
// 22/12/2026: marca (_react) los casos que están activos porque su carga los reactivó: «Eliminar carga» no los borra.
function _conReactivados(db, casos) {
  const react = new Set(db.prepare(`SELECT s.numero FROM sta_reactivaciones x
                                    JOIN sta_casos s ON s.id = x.casoId AND s.cargaId = x.cargaId AND s.retiroId IS NULL
                                    WHERE x.campana = ?`).all(CAMPANA).map((r) => r.numero));
  if (react.size) for (const c of casos) if (react.has(c._id)) c._react = true;
  return casos;
}
// Supervisor/administrativos: todo (casos, asesores, cargas y configuración).
function estadoSupervisor(db) {
  asegurarTablas(db);
  return {
    casos: _conReactivados(db, conResumenGestiones(db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND retiroId IS NULL ORDER BY id').all(CAMPANA).map(filaCaso), resumenGestiones(db))), // + STA18
    agentes: _asesorasConGestion(db), cargas: cargas(db), config: config(db), ahora: ahora(), festivos: festivos(db),
    rev: revActual(db), epoca: EPOCA, // 09/12/2026: desde aquí pide la app la próxima vez (estadoSupervisorDesde)
  };
}
// 09/12/2026 (lentitud de Gestión STA): lo que cambió desde «desde» (un rev que dio este servidor). null = no se
// puede (rev inválido, de otro arranque del servidor o ya podado, o demasiados cambios): la ruta manda el estado completo.
//   casos: los que cambiaron y siguen en la base, en orden de id y con el mismo formato que estadoSupervisor;
//   borrados: los que ya no están; mover: los que entraron (nuevos o borrados y vueltos a cargar), que la app quita y
//   vuelve a poner al final para que el orden quede igual que en el estado completo.
// Lo demás (asesores, cargas, configuración y hora) va completo: es poco.
function estadoSupervisorDesde(db, desde, epoca) {
  asegurarTablas(db);
  if (epoca !== EPOCA) return null;
  const txt = typeof desde === 'string' || typeof desde === 'number' ? String(desde) : '';
  if (!/^\d{1,15}$/.test(txt)) return null;
  const d = Number(txt);
  const rev = revActual(db);
  if (d > rev) return null;
  if (d < rev) {
    const min = db.prepare('SELECT MIN(seq) AS m FROM sta_cambios').get().m;
    if (min === null || d < Number(min) - 1) return null;
  }
  const ops = new Map();
  for (const c of db.prepare('SELECT numero, op FROM sta_cambios WHERE campana = ? AND seq > ? ORDER BY seq').iterate(CAMPANA, d)) {
    if (c.op === 'r') return null; // volvieron casos retirados (devueltos o reactivados): el estado completo
    const o = ops.get(c.numero) || { entro: false };
    if (c.op === 'i' || c.op === 'd') o.entro = true;
    ops.set(c.numero, o);
    if (ops.size > MAX_PARCIAL) return null;
  }
  const lista = [...ops.keys()];
  const filas = [];
  for (let i = 0; i < lista.length; i += 500) {
    const parte = lista.slice(i, i + 500);
    // Un caso retirado no se manda: queda en «borrados» y la app lo quita (16/12/2026).
    filas.push(...db.prepare(`SELECT * FROM sta_casos WHERE campana = ? AND retiroId IS NULL AND numero IN (${parte.map(() => '?').join(',')})`).all(CAMPANA, ...parte));
  }
  filas.sort((a, b) => a.id - b.id);
  const siguen = new Set(filas.map((r) => r.numero));
  return {
    parcial: true, desde: d, rev, epoca: EPOCA,
    casos: _conReactivados(db, conResumenGestiones(filas.map(filaCaso), resumenGestionesDe(db, siguen))),
    borrados: lista.filter((n) => !siguen.has(n)),
    mover: filas.filter((r) => ops.get(r.numero).entro).map((r) => r.numero),
    agentes: _asesorasConGestion(db), cargas: cargas(db), config: config(db), ahora: ahora(),
  };
}
// Asesor: SOLO sus casos (pendientes, gestionados y rellamadas), sin los de nadie más.
function estadoAsesor(db, agenteId) {
  asegurarTablas(db);
  return {
    casos: conResumenGestiones(db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND agenteId = ? AND retiroId IS NULL ORDER BY id').all(CAMPANA, Number(agenteId)).map(filaCaso), resumenGestiones(db, agenteId)), // + STA18
    config: config(db), ahora: ahora(), histMax: HIST_ASESOR, histCuenta: histCuentaDe(db, agenteId),
  };
}
// STA14 (25/11) y 22/12/2026: las gestiones anteriores que cuentan (la última de cada mes) son de quien las hizo, aunque el
// caso esté disponible o lo tenga otra asesora. Para su «Gestionados» y «Mi efectividad» van SOLO el número de autorización,
// la codificación, la fecha y las citas (nada más del caso ni la observación).
function histCuentaDe(db, agenteId) {
  const out = [];
  for (const r of db.prepare('SELECT numero, estado, fg, prev FROM sta_casos WHERE campana = ? AND retiroId IS NULL AND prev IS NOT NULL ORDER BY id').all(CAMPANA)) {
    for (const p of prevQueCuenta(r)) if (p.agente != null && String(p.agente) === String(agenteId)) out.push({ numero: r.numero, tipi: p.tipi || '', fg: p.fg, citas: p.citas || 0 });
  }
  return out;
}
// Pedido de Edwin (23/11/2026): la pestaña STA del CLIENTE de ORLANT muestra la MISMA visual de
// «Gráficas» del supervisor (el código de Edwin), de solo lectura. Para eso el navegador necesita los
// casos, pero RECORTADOS a lo que usan las gráficas: los 7 campos de la base que se grafican y estado,
// asesor, codificación, fecha de gestión y citas. NUNCA el número de autorización, otras columnas de
// la base (pueden traer datos del paciente), observaciones, rellamadas ni historial; el id es un
// consecutivo sin relación con el caso. Los nombres de las asesoras sí van (decisión del usuario,
// 23/11/2026: como en el panel de Edwin).
const CAMPOS_CLIENTE = ['Entidad', 'Servicio', 'Estado', 'Descripcion Cups', 'Fecha Ingreso Sta', 'Fecha Autorizacion', 'Fecha Expiracion'];
function _casoCliente(r, i) {
  const d = JSON.parse(r.datos);
  const o = { _id: 'c' + (i + 1), _agente: r.agenteId, _estado: r.estado, _tipi: r.estado === 'gestionado' ? r.tipi : '', _fg: r.estado === 'gestionado' ? r.fg : '', _citas: r.estado === 'gestionado' ? r.citas || 0 : 0 };
  for (const k of CAMPOS_CLIENTE) o[k] = d[k] === undefined ? '' : d[k];
  const gh = prevQueCuenta(r).map((p) => ({ cuenta: true, agente: p.agente, tipi: p.tipi, fg: p.fg, citas: p.citas || 0 }));
  if (gh.length) o._prev = gh;
  return o;
}
function estadoCliente(db) {
  asegurarTablas(db);
  const c = config(db);
  const casos = db.prepare('SELECT datos, agenteId, estado, tipi, fg, citas, prev FROM sta_casos WHERE campana = ? AND retiroId IS NULL ORDER BY id').all(CAMPANA).map(_casoCliente);
  return { casos, agentes: _asesorasConGestion(db), config: { tipis: c.tipis, efectivas: c.efectivas, columnas: CAMPOS_CLIENTE }, ahora: ahora(), festivos: festivos(db) };
}

// ── «Ver gestiones» del ORLANT nuevo (pedido de Edwin y Jairo, 22/12/2026) ──
// Los casos de una codificación en un servicio, con TODAS las gestiones de cada uno (también las que no suman en la cifra). Son los
// casos que cuenta el tablero: salen de su misma función (onStaDelServicio) y con sus mismos filtros. De la base solo se leen el número de
// autorización, la entidad, el servicio y la descripción CUPS: ninguna otra columna. Quién lo ve lo decide la ruta (routes/orlant-sta.js) y
// qué recibe cada quien, orlant-ver-gestiones.js.
// Lo que pide la ventana, ya revisado. grupo: 'servicio' o, en Inasistencia y Ordenamiento 3P, 'especialidad'.
function leerPedidoGestiones(b, grupo) {
  const txt = (k, max) => { const v = b[k]; if (v === undefined || v === null) return ''; if (typeof v !== 'string' || v.length > max) throw new StaError(400, 'Filtro inválido'); return v; };
  const p = { cod: txt('codificacion', 200), grupo: txt(grupo, MAX_TEXTO), ag: txt('asesor', 20), ent: txt('entidad', MAX_TEXTO), desde: _dia(b.desde), hasta: _dia(b.hasta), buscar: txt('buscar', 100), pagina: b.pagina === undefined ? 1 : b.pagina };
  if (!p.cod || !p.grupo) throw new StaError(400, 'Elige una codificación y ' + (grupo === 'servicio' ? 'un servicio' : 'una especialidad'));
  if (!Number.isInteger(p.pagina) || p.pagina < 1) throw new StaError(400, 'Página inválida');
  return p;
}
function casosDeCodificacion(db, b, vista) {
  asegurarTablas(db);
  const p = leerPedidoGestiones(b, 'servicio');
  const filas = db.prepare(`SELECT numero, datos, agenteId, estado, tipi, fg, citas, prev
                            FROM sta_casos WHERE campana = ? AND retiroId IS NULL AND (estado = 'gestionado' OR prev IS NOT NULL) ORDER BY id`).all(CAMPANA);
  const S = TABLERO.onStaPreparar({ casos: filas.map(_casoCliente) });
  const suman = TABLERO.onStaDelServicio(S, { ag: p.ag, ent: p.ent, serv: '', desde: p.desde, hasta: p.hasta }, p.cod, p.grupo);
  return VER_GESTIONES.listar(vista, suman, (casos) => {
    const g = _gestionesDeVarios(db, casos.map((i) => filas[i].numero));
    return casos.map((i) => ({ numero: filas[i].numero, servicio: S.casos[i].serv, entidad: S.casos[i].ent, cups: S.casos[i].cups, gestiones: g.get(filas[i].numero) || [] }));
  }, p);
}

// Cliente de ORLANT (gráficas del STA en su Dashboard): SOLO agregados, sin números de
// autorización, observaciones ni nombres de asesor.
// Lentitud 04/12 (parte 2): ¿la base tiene casos? Lo mismo que resumen(db).total > 0, sin leer la base: el
// tablero de ORLANT solo lo usa para decidir si muestra la pestaña.
function hayCasos(db) {
  asegurarTablas(db);
  return !!db.prepare('SELECT 1 FROM sta_casos WHERE campana = ? AND retiroId IS NULL LIMIT 1').get(CAMPANA);
}

function resumen(db) {
  asegurarTablas(db);
  const c = config(db);
  const ef = new Set(c.efectivas);
  const rows = db.prepare('SELECT datos, agenteId, estado, tipi, fg, citas, prev FROM sta_casos WHERE campana = ? AND retiroId IS NULL').all(CAMPANA);
  const out = { total: rows.length, sinAsignar: 0, pendientes: 0, gestionados: 0, fueraGestion: 0, agendas: 0, citas: 0, porTipi: {}, porDia: {}, porEntidad: {}, porServicio: {}, porEstado: {}, efectivas: c.efectivas };
  const parte = (r) => (r.estado === 'gestionado' ? 'gestionado' : r.estado === 'fuera' ? 'fuera' : r.agenteId ? 'pendiente' : 'sinAsignar');
  const sumar = (m, k, p) => { const x = m[k] || (m[k] = { gestionado: 0, pendiente: 0, sinAsignar: 0, fuera: 0 }); x[p]++; };
  for (const r of rows) {
    const d = JSON.parse(r.datos);
    const p = parte(r);
    out[p === 'gestionado' ? 'gestionados' : p === 'pendiente' ? 'pendientes' : p === 'fuera' ? 'fueraGestion' : 'sinAsignar']++;
    sumar(out.porEntidad, String(d['Entidad'] || '(vacío)'), p);
    sumar(out.porServicio, String(d['Servicio'] || '(vacío)'), p);
    sumar(out.porEstado, String(d['Estado'] || '(vacío)'), p);
    if (r.estado === 'gestionado') {
      out.porTipi[r.tipi] = (out.porTipi[r.tipi] || 0) + 1;
      const dia = r.fg.slice(0, 10);
      const x = out.porDia[dia] || (out.porDia[dia] = { gestiones: 0, citas: 0 });
      x.gestiones++; x.citas += r.citas || 0;
      if (ef.has(r.tipi)) out.agendas++;
      out.citas += r.citas || 0;
    }
    for (const p of prevQueCuenta(r)) {
      out.gestionesHistorico = (out.gestionesHistorico || 0) + 1; // las que no son la actual: de otros meses, de un caso regresado o del Excel histórico
      out.porTipi[p.tipi] = (out.porTipi[p.tipi] || 0) + 1;
      const x = out.porDia[p.fg.slice(0, 10)] || (out.porDia[p.fg.slice(0, 10)] = { gestiones: 0, citas: 0 });
      x.gestiones++; x.citas += p.citas || 0;
      if (ef.has(p.tipi)) out.agendas++;
      out.citas += p.citas || 0;
    }
  }
  const gestiones = out.gestionados + (out.gestionesHistorico || 0);
  out.efectividad = gestiones ? Math.round(out.citas * 1000 / gestiones) / 10 : 0;
  return out;
}

module.exports = {
  CAMPANA, CAMPOS, CAMPOS_FECHA, TIPIS_BASE, HIST_ASESOR, StaError, asegurarTablas, ahora, transaccionRevisable, firmaDe, exigirFirma, normClave, sinCeros, redondeado, esVolver,
  textoMovimientos: MOV.texto, movimientos,
  registrarGestion, migrarGestiones, gestionesDe, resumenGestiones, todasLasGestiones, // Fases STA17, STA18 y STA19
  config, cambiarTipis, asesores, esAsesorSta, cargar, cargas, archivoDeCarga, borrarCarga, disponiblesFiltrados,
  asignar, devolver, pasar, codificar, avisoRellamada, estadoSupervisor, estadoAsesor, resumen, hayCasos, estadoCliente, CAMPOS_CLIENTE, regresarGestionados,
  ESTADOS_GESTION, esGestionable, actualizarEstados, cargarHistorico,
  casosDeCodificacion, leerPedidoGestiones, // 22/12/2026: «Ver gestiones» del ORLANT nuevo
  estadoSupervisorDesde, revActual, CAMBIOS_GUARDADOS, MAX_PARCIAL, EPOCA, // 09/12/2026: lectura parcial del supervisor
  retirar, devolverRetiro, retiros, numerosRetirados, estaRetirado, // 16/12/2026: retirar autorizaciones
  revertirReactivados, COLS_CASO, // 22/12/2026: una carga reactiva los retirados que trae
  numerosCorregidos, numeroVigente, conNumero, parteCaso: _parteCaso, marcarCompleta: _marcarCompleta, // 24/12/2026: corregir números (orlant-sta-corregir.js)
  efectoEstado, nombreAsesora: _nombreAsesora, conMovimientos: _conMovimientos, // 29/12/2026: unir repetidas (orlant-sta-unir.js)
};
