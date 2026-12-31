// inv-estado.js — P2 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el Inventario de activos tecnológicos de
// Edwin guarda en el servidor en vez del navegador. Su documento se parte por secciones (cada tipo de elemento,
// agentes, asignaciones, actas, historial, listas…), cada una con su `version`:
//   - un guardado trae todas las secciones que cambiaron y se hace completo o no se hace (una entrega toca 4 o 5);
//   - si otra persona guardó antes alguna, responde 409 con lo que hay y no guarda nada;
//   - inv_bitacora dice quién guardó, cuándo y cuántos registros quedaron, NUNCA el contenido;
//   - antes de un cambio grande («Borrar todo», «Restaurar», importar un Excel) queda una copia en inv_respaldo.
// Las secciones y la revisión de los códigos internos son las mismas del navegador (inventario-api.js).
// Quién: el administrador completo y el rol SISTEMAS, como el inventario de antes.
'use strict';

const { esSeccion, esObjeto, vacio, revisarCopia } = require('../public/gestion-humana/inventario-api.js');
const R = require('../public/gestion-humana/inventario-rangos.js');
const C = require('./inv-codigos'); // 23/12/2026: el código de cada activo lo pone el servidor
const V = require('./inv-vinculo');
const { dice } = require('../public/gestion-humana/inventario-acta.js');

const TABLAS = Object.freeze(['inv_estado', 'inv_bitacora', 'inv_respaldo', 'inv_archivos', 'inv_codigos', 'inv_codigos_previos', 'inv_codigos_proveedor', 'inv_cargas', 'inv_actas_mayor', 'inv_soportes', 'inv_preferencias', 'inv_enlaces']);
const MAX_BYTES = 6 * 1024 * 1024; // por sección (el cuerpo de esta ruta admite 8 MB)
const MAX_SECCIONES = 100;
const CAMBIO_GRANDE = 20; // registros que se quitan o se cambian en un solo guardado

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_estado (
  seccion TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  version INTEGER NOT NULL,
  actualizadoPor TEXT NOT NULL DEFAULT '',
  actualizadoAt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_bitacora (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT '',
  secciones TEXT NOT NULL,
  bytes INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_respaldo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT '',
  afectados INTEGER NOT NULL,
  valor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_actas_mayor (
  anio TEXT PRIMARY KEY,
  mayor INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inv_preferencias (
  usuario TEXT PRIMARY KEY,
  descargarActa INTEGER NOT NULL
);
`);
  C.crearTablas(db);
}

// auth se carga aquí (no arriba): db.js carga este archivo y auth.js necesita db.js.
function puede(actor) { return !!actor && (require('./auth').isFullAdmin(actor) || actor.rol === 'SISTEMAS'); }

// «Descargar el acta al guardar» (pedido de Sistemas, 29/12/2026): lo último que eligió cada cuenta; quien no ha elegido, sí.
function descargaActa(db, usuario) {
  const f = db.prepare('SELECT descargarActa FROM inv_preferencias WHERE usuario = ?').get(usuario);
  return !f || f.descargarActa === 1;
}
function elegirDescargaActa(db, usuario, si) {
  db.prepare('INSERT INTO inv_preferencias (usuario, descargarActa) VALUES (?,?) ON CONFLICT(usuario) DO UPDATE SET descargarActa = excluded.descargarActa').run(usuario, si ? 1 : 0);
}

function leerTodo(db) {
  const out = {};
  for (const r of db.prepare('SELECT seccion, valor, version FROM inv_estado').all()) {
    if (esSeccion(r.seccion)) out[r.seccion] = { valor: r.valor, version: r.version };
  }
  return out;
}

// Sube con cada guardado: si no cambió, nadie ha guardado nada.
function revision(secciones) { return Object.values(secciones).reduce((n, s) => n + s.version, 0); }

// El documento completo, con la forma de la copia .json de Edwin (se puede volver a cargar con «Restaurar copia»).
function documento(db) {
  const d = { v: 2 };
  for (const [k, s] of Object.entries(leerTodo(db))) d[k] = JSON.parse(s.valor);
  return d;
}

const clave = (x) => (x && typeof x === 'object' ? x.id || x.key : undefined);
// Cuántos de los registros que había se quitan o quedan distintos (los nuevos no cuentan).
function afectados(antes, ahora) {
  if (!Array.isArray(antes) || !Array.isArray(ahora)) return 0;
  const m = new Map(ahora.map((x) => [clave(x), JSON.stringify(x)]));
  return antes.filter((x) => m.get(clave(x)) !== JSON.stringify(x)).length;
}

function leerCambios(cuerpo) {
  const cambios = cuerpo && cuerpo.cambios;
  if (!cambios || typeof cambios !== 'object' || Array.isArray(cambios)) return { error: 'Faltan los cambios' };
  const secciones = Object.keys(cambios);
  if (!secciones.length || secciones.length > MAX_SECCIONES) return { error: 'Faltan los cambios' };
  const lista = [], datos = {};
  for (const k of secciones) {
    const c = cambios[k] || {};
    if (!esSeccion(k)) return { error: 'Sección no permitida' };
    if (!Number.isInteger(c.version) || c.version < 0) return { error: 'Falta la versión' };
    if (typeof c.valor !== 'string') return { error: 'El valor debe ser texto' };
    const bytes = Buffer.byteLength(c.valor, 'utf8');
    if (bytes > MAX_BYTES) return { status: 413, error: 'Demasiado grande para guardar (máximo 6 MB por sección)' };
    let dato;
    try { dato = JSON.parse(c.valor); } catch (e) { return { error: 'El valor no es JSON válido' }; }
    if (dato === null || typeof dato !== 'object' || Array.isArray(dato) === esObjeto(k)) return { error: 'El valor no es de esa sección' };
    datos[k] = dato;
    lista.push({ k, valor: c.valor, version: c.version, dato, bytes });
  }
  try { revisarCopia(datos); } catch (e) { return { error: 'Hay códigos internos que no son válidos' }; }
  const carga = leerCarga(cuerpo.carga);
  if (carga && carga.error) return carga;
  return { lista, carga, copia: cuerpo.copia === true && !carga }; // `copia`: se restauró una copia, y cada cosa vuelve como estaba
}
// Lo que se anota de una carga de Excel (para poder revertirla). Las filas siempre cuadran: cargadas + rechazadas.
function leerCarga(c) {
  if (c === undefined || c === null) return null;
  const n = (v) => Number.isInteger(v) && v >= 0 && v <= 100000;
  if (typeof c !== 'object' || !['agregar', 'combinar', 'reemplazar'].includes(c.modo) || !n(c.filas) || !n(c.cargadas) || !n(c.rechazadas) || c.filas !== c.cargadas + c.rechazadas || !Array.isArray(c.orden) || c.orden.length > 100000) return { error: 'La carga no es válida' };
  return { archivo: String(c.archivo || '').slice(0, 200), modo: c.modo, filas: c.filas, cargadas: c.cargadas, rechazadas: c.rechazadas, orden: c.orden.map(String) };
}

// Guarda las secciones que cambiaron si cada `version` es la que hay (0 = todavía no existe). Todo o nada. `vuelven`: al revertir una
// carga, los que quedan como estaban antes (en una copia son todos).
function guardar(db, cuerpo, quien, vuelven) {
  const r = leerCambios(cuerpo);
  if (r.error) return { status: r.status || 400, error: r.error };
  r.vuelven = vuelven;
  try { return guardarYa(db, r, quien); } catch (e) {
    if (!e.invCodigos) throw e;
    return { status: 422, error: e.message, codigos: e.invCodigos }; // un código no cumple: no se guardó nada
  }
}
function guardarYa(db, r, quien) {
  const ahora = new Date().toISOString();
  return db.transaction(() => {
    const leer = db.prepare('SELECT valor, version FROM inv_estado WHERE seccion = ?');
    const choques = {};
    for (const c of r.lista) {
      c.fila = leer.get(c.k) || { valor: vacio(c.k), version: 0 };
      if (c.fila.version !== c.version) choques[c.k] = { valor: c.fila.valor, version: c.fila.version };
    }
    if (Object.keys(choques).length) return { status: 409, error: 'Otra persona guardó cambios antes', secciones: choques };
    revisarEntregas(db, r);
    revisarFirmadas(r);
    const asignados = ponerCodigos(db, r, quien, ahora);

    const anterior = {};
    let n = 0;
    for (const c of r.lista) { anterior[c.k] = JSON.parse(c.fila.valor); n += afectados(anterior[c.k], c.dato); }
    let respaldo = null;
    if (n >= CAMBIO_GRANDE) {
      respaldo = Number(db.prepare('INSERT INTO inv_respaldo (fecha, usuario, afectados, valor) VALUES (?,?,?,?)').run(ahora, quien || '', n, JSON.stringify(documento(db))).lastInsertRowid);
    }
    const poner = db.prepare(`INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,?,?,?)
      ON CONFLICT(seccion) DO UPDATE SET valor = excluded.valor, version = excluded.version, actualizadoPor = excluded.actualizadoPor, actualizadoAt = excluded.actualizadoAt`);
    const versiones = {}, resumen = {};
    const cuantos = (x) => Object.keys(x).length;
    for (const c of r.lista) {
      versiones[c.k] = c.fila.version + 1;
      poner.run(c.k, c.valor, versiones[c.k], quien || '', ahora);
      resumen[c.k] = { version: versiones[c.k], antes: cuantos(anterior[c.k]), ahora: cuantos(c.dato) };
    }
    db.prepare('INSERT INTO inv_bitacora (fecha, usuario, secciones, bytes) VALUES (?,?,?,?)')
      .run(ahora, quien || '', JSON.stringify(resumen), r.lista.reduce((t, c) => t + c.bytes, 0));
    const carga = r.carga ? anotarCarga(db, r, anterior, quien, ahora) : null;
    return { status: 200, versiones, respaldo, afectados: n, codigos: asignados, carga };
  })();
}

// Lo que se entrega (pedido de Jhojan, 23/12/2026: varios elementos a una persona, también del mismo tipo). La pantalla solo deja
// entregar lo que está libre a quien está activo en Gestión humana; aquí se vuelve a mirar, por si algo cambió mientras tanto. Un
// Excel y una copia traen las asignaciones que ya tenían: no se miran, ni un elemento que solo se enlaza con la persona que ya decía.
const NO_SE_ENTREGA = { 'En reparación': 'está en reparación', Malo: 'está malo', 'Dado de baja': 'está dado de baja' };
function revisarEntregas(db, r) {
  if (r.carga || r.copia) return;
  const leer = db.prepare('SELECT valor FROM inv_estado WHERE seccion = ?'), ced = (v) => String(v || '').replace(/[^0-9A-Za-z]/g, ''), igual = (a, b) => !!a && a === b;
  const enBase = (k) => { const f = leer.get(k); return f ? JSON.parse(f.valor) : []; };
  const de = (k) => (r.lista.find((c) => c.k === k) || { dato: null }).dato || enBase(k);
  let antes = null, agentes = null, gente = null;
  const entregas = r.lista.filter((c) => R.seccionesDe({ [c.k]: 1 }).includes(c.k)).flatMap((c) => c.dato.filter((x) => x && x.agenteId).map((x) => ({ k: c.k, x })));
  if (!entregas.length) return;
  const guardado = (id) => {
    if (!antes) { antes = new Map(); for (const f of db.prepare('SELECT seccion FROM inv_estado').all()) if (R.seccionesDe({ [f.seccion]: 1 }).includes(f.seccion)) for (const x of enBase(f.seccion)) if (x) antes.set(x.id, x); }
    return antes.get(id);
  };
  for (const { k, x } of entregas) {
    const g = guardado(x.id);
    if (g && (g.agenteId === x.agenteId || igual(ced(g.identificacion), ced(x.identificacion)) || (!g.agenteId && igual(R.clave(g.persona), R.clave(x.persona))))) continue;
    if (!agentes) { agentes = new Map(de('agentes').filter(Boolean).map((a) => [a.id, a])); gente = V.paraInventario(db).empleados.filter((e) => e.estado !== 'Retirado'); }
    const a = agentes.get(x.agenteId), que = R.nombreDe(k, x, de('tipos'));
    const no = !a || !gente.some((e) => e.id === a.ghId || igual(ced(e.numId), ced(a.cedula))) ? 'la persona no está activa en Gestión humana'
      : g && g.agenteId ? 'ya lo tiene otra persona: primero recíbelo' : g && NO_SE_ENTREGA[g.estado] ? NO_SE_ENTREGA[g.estado] : '';
    if (no) throw C.fallo('No se puede entregar ' + que + ': ' + no + '. Si acabas de generar un acta, no la uses.');
  }
}

// 31/12/2026: un acta firmada en SinCo no se edita: ni lo que dice ni su archivo firmado. Quitarle la firma o eliminarla sigue igual, y «Restaurar copia» vuelve a lo que había.
function revisarFirmadas(r) {
  const c = r.lista.find((x) => x.k === 'actas'); if (!c || r.copia) return;
  const hoy = new Map(c.dato.filter(Boolean).map((a) => [a.id, a])), todo = (a) => JSON.stringify([dice(a), a.agenteId, a.firmada]);
  for (const a of JSON.parse(c.fila.valor)) if (a && a.firmada && a.firmada.sinco && hoy.has(a.id) && hoy.get(a.id).firmada && todo(a) !== todo(hoy.get(a.id))) throw C.fallo('El acta ' + a.numero + ' ya está firmada en SinCo y no se puede cambiar.');
}

// 23/12/2026: los códigos de los activos nuevos (inv-codigos.js) y el número de las actas, en esta misma transacción. Cambia la marca
// «Por asignar (<id>)» por el código definitivo en todo lo que se guarda. Si algo no cumple, lanza y no queda nada guardado.
function ponerCodigos(db, r, quien, ahora) {
  const cambiadas = r.lista.map((c) => c.k), D = {};
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) if (f.seccion === 'tipos' || R.seccionesDe({ [f.seccion]: 1 }).includes(f.seccion)) D[f.seccion] = cambiadas.includes(f.seccion) ? null : f.seccion === 'tipos' ? JSON.parse(f.valor) : [];
  for (const c of r.lista) D[c.k] = c.dato;
  const { asignados } = C.asignar(db, D, cambiadas, quien, ahora, r.carga && r.carga.orden, r.carga ? 'excel' : r.copia ? 'copia' : '', r.vuelven);
  const llegan = r.lista.find((c) => c.k === 'actas');
  if (llegan) numerarActas(db, llegan.dato, asignados, r.copia && r.lista.find((c) => c.k === 'log'), r.copia);
  // Todas las marcas de lo que llegó: la de un activo o un acta que ya estaban guardados (por ejemplo, en el historial) toma el código que
  // tienen; la de uno que se quitó antes de guardar queda vacía. El navegador cambia las mismas en su pantalla.
  const suyo = db.prepare('SELECT codigo FROM inv_codigos WHERE activoId = @id AND hasta IS NULL UNION ALL SELECT codigo FROM inv_codigos_proveedor WHERE activoId = @id AND hasta IS NULL'), codigos = {};
  let actas = null; // las que ya estaban
  const deActa = (id) => {
    if (!actas) { const f = db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'actas'").get(); actas = new Map((f ? JSON.parse(f.valor) : []).filter(Boolean).map((a) => [a.id, a.numero])); }
    return actas.get(id);
  };
  for (const c of r.lista) {
    const ids = R.marcasDe(c.valor);
    if (!ids.length) continue;
    for (const id of ids) if (!(id in codigos)) codigos[id] = id in asignados ? asignados[id] : String((suyo.get({ id }) || { codigo: deActa(id) || '' }).codigo);
    c.valor = R.ponerCodigos(c.valor, codigos, true); c.dato = JSON.parse(c.valor);
  }
  return codigos;
}

// 24/12/2026: el número de cada acta nueva (ACT-<año>-<el que sigue>). Lo pone el servidor en la misma transacción: dos personas a la vez
// generaban dos actas con el mismo número, y al volver a abrir le cambiaba a una que ya estaba impresa. Llegan de la más nueva a la más vieja.
// El de un acta eliminada no se vuelve a usar nunca (aprobado por el usuario, 24/12/2026): `inv_actas_mayor` guarda el mayor que ha tenido
// cada año y nunca baja, tampoco con «Borrar todo», con «Restaurar copia» ni al revertir una carga.
const NUMERO = /^ACT-(\d{4})-(\d{1,9})$/;
const numerosDe = (actas, log) => (actas || []).map((a) => a && a.numero).concat((log || []).filter((l) => l && /^Acta (generada|eliminada)$/.test(l.accion)).map((l) => String(l.detalle).split(' · ')[0]));
function subirMayor(db, numeros) {
  const mayor = {}, poner = db.prepare('INSERT INTO inv_actas_mayor (anio, mayor) VALUES (?,?) ON CONFLICT(anio) DO UPDATE SET mayor = MAX(mayor, excluded.mayor)');
  for (const n of numeros) { const m = NUMERO.exec(String(n)); if (m) mayor[m[1]] = Math.max(mayor[m[1]] || 0, Number(m[2])); }
  for (const y of Object.keys(mayor)) poner.run(y, mayor[y]);
}
function numerarActas(db, actas, asignados, log, copia) {
  const mayor = db.prepare('SELECT mayor FROM inv_actas_mayor WHERE anio = ?'), sigue = db.prepare('UPDATE inv_actas_mayor SET mayor = mayor + 1 WHERE anio = ? RETURNING mayor');
  if (!copia) { // una copia trae las suyas con su número. Si no, el navegador nunca escribe uno: solo lo hacía una página abierta desde antes
    const f = db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'actas'").get(), tienen = new Map((f ? JSON.parse(f.valor) : []).filter(Boolean).map((a) => [a.id, a.numero]));
    for (const a of actas) {
      const m = a && a.numero !== tienen.get(a.id) && NUMERO.exec(String(a.numero));
      if (m && Number(m[2]) <= (mayor.get(m[1]) || { mayor: 0 }).mayor) throw C.fallo('El número ' + a.numero + ' ya es de otra acta. Recarga la página y vuelve a hacer el movimiento. Si acabas de generar un acta, no la uses.');
    }
  }
  subirMayor(db, numerosDe(actas, log && log.dato));
  for (const a of actas.slice().reverse()) {
    if (!a || !a.id || a.numero !== R.marca(a.id)) continue;
    const y = (/^\d{4}(?=-)/.exec(String(a.creada)) || [String(new Date(Date.now() - 5 * 3600000).getUTCFullYear())])[0]; // la hora de Colombia
    subirMayor(db, ['ACT-' + y + '-0']);
    asignados[a.id] = `ACT-${y}-${String(sigue.get(y).mayor).padStart(4, '0')}`;
  }
}
// Los números que ya se usaron antes de esta regla: los de las actas que hay y los que quedaron en el historial, en las copias de respaldo y en
// las cargas de Excel. Corre una sola vez (migración), sin tocar ninguna acta.
function anotarActas(db) {
  const leer = (t) => { try { return JSON.parse(t) || {}; } catch (e) { return {}; } }; // lo que no se puede leer no se toca
  const lista = (v) => (Array.isArray(v) ? v : []), numeros = [], ver = (d) => numeros.push(...numerosDe(lista(d.actas), lista(d.log)));
  for (const f of db.prepare("SELECT seccion, valor FROM inv_estado WHERE seccion IN ('actas', 'log')").all()) ver({ [f.seccion]: leer(f.valor) });
  for (const f of db.prepare('SELECT valor FROM inv_respaldo').iterate()) ver(leer(f.valor));
  for (const f of db.prepare('SELECT cambios FROM inv_cargas').iterate()) ver({ actas: Object.values(leer(f.cambios).actas || {}).flat() });
  subirMayor(db, numeros);
  return db.prepare('SELECT anio, mayor FROM inv_actas_mayor ORDER BY anio').all();
}

// ── Cargas de Excel que se pueden revertir ──
// Por sección (menos el historial), cómo estaba cada registro que cambió y cómo quedó: { sección: { id: [antes, después] } }.
function anotarCarga(db, r, anterior, quien, ahora) {
  const cambios = {};
  for (const c of r.lista) {
    if (c.k === 'log' || !Array.isArray(c.dato)) continue;
    const A = new Map(anterior[c.k].map((x) => [clave(x), x])), B = new Map(c.dato.map((x) => [clave(x), x])), d = {};
    for (const [id, x] of B) if (JSON.stringify(A.get(id)) !== JSON.stringify(x)) d[id] = [A.get(id) || null, x];
    for (const [id, x] of A) if (!B.has(id)) d[id] = [x, null];
    if (Object.keys(d).length) cambios[c.k] = d;
  }
  const g = r.carga;
  return Number(db.prepare('INSERT INTO inv_cargas (fecha, usuario, archivo, modo, filas, cargadas, rechazadas, cambios) VALUES (?,?,?,?,?,?,?,?)')
    .run(ahora, quien || '', g.archivo, g.modo, g.filas, g.cargadas, g.rechazadas, JSON.stringify(cambios)).lastInsertRowid);
}
function cargas(db) {
  return db.prepare('SELECT id, fecha, usuario, archivo, modo, filas, cargadas, rechazadas, revertidaAt, revertidaPor FROM inv_cargas ORDER BY id DESC LIMIT 100').all();
}
// Para saber si alguien cambió un registro después de la carga. No cuentan los datos que el Inventario trae solo de Gestión
// humana (inventario-gh.js, syncGH) en los elementos que tienen una persona asignada.
function firma(x) {
  if (!x) return 'null';
  const y = Object.assign({}, x);
  if (y.agenteId) for (const k of ['persona', 'identificacion', 'operacion']) delete y[k];
  return JSON.stringify(Object.keys(y).sort().map((k) => [k, y[k]]));
}
// Deja lo de esa carga como estaba. Si alguien ya cambió algo de lo que trajo, no revierte nada y dice qué. Los códigos que
// usó quedan usados: nunca se reutilizan.
function revertirCarga(db, id, quien) {
  try { return revertirYa(db, id, quien); } catch (e) {
    if (!e.invCodigos) throw e;
    return { status: 409, error: 'No se puede revertir: ' + e.message };
  }
}
function revertirYa(db, id, quien) {
  return db.transaction(() => {
    const g = db.prepare('SELECT * FROM inv_cargas WHERE id = ?').get(id);
    if (!g) return { status: 404, error: 'No existe esa carga' };
    if (g.revertidaAt) return { status: 409, error: 'Esa carga ya se revirtió' };
    const hay = leerTodo(db), cambios = {}, tocados = [], activos = R.seccionesDe(hay), deAntes = new Set();
    for (const [k, d] of Object.entries(JSON.parse(g.cambios))) {
      const ahora = JSON.parse(hay[k] ? hay[k].valor : vacio(k)), por = new Map(ahora.map((x) => [clave(x), x])), vuelven = [];
      for (const [rid, [antes, despues]] of Object.entries(d)) {
        if (firma(por.get(rid)) !== firma(despues)) {
          if (!activos.includes(k)) { delete d[rid]; continue; } // una persona o un acta que cambió después se deja como está
          tocados.push(String((despues || antes)[R.llave(k)] || 'un elemento sin código'));
        }
        if (antes && !despues) vuelven.push(antes);
        if (antes) deAntes.add(String(rid));
      }
      const queda = ahora.filter((x) => !d[clave(x)] || d[clave(x)][0]).map((x) => (d[clave(x)] ? d[clave(x)][0] : x)).concat(vuelven);
      cambios[k] = { valor: JSON.stringify(queda), version: hay[k] ? hay[k].version : 0 };
    }
    if (tocados.length) return { status: 409, error: 'No se puede revertir: después de la carga cambiaron ' + tocados.length + ' elemento(s): ' + tocados.slice(0, 10).join(', ') + (tocados.length > 10 ? '…' : '') + '.' };
    const d = new Date(), p = (n) => String(n).padStart(2, '0'), log = JSON.parse(hay.log ? hay.log.valor : '[]');
    const co = new Date(d.getTime() - 5 * 3600000); // la hora de Colombia, como la del navegador
    log.unshift({ id: 'rev' + g.id + '-' + d.getTime().toString(36), ts: `${co.getUTCFullYear()}-${p(co.getUTCMonth() + 1)}-${p(co.getUTCDate())}T${p(co.getUTCHours())}:${p(co.getUTCMinutes())}`, usuario: quien || '', accion: 'Carga de Excel revertida', tipo: '', codigo: '', detalle: g.archivo + ' · ' + g.cargadas + ' filas cargadas' });
    cambios.log = { valor: JSON.stringify(log.slice(0, 5000)), version: hay.log ? hay.log.version : 0 };
    const r = guardar(db, { cambios, copia: true }, quien, deAntes);
    if (r.status !== 200) throw C.fallo(r.error || 'No se pudo revertir'); // deshace todo
    db.prepare('UPDATE inv_cargas SET revertidaAt = ?, revertidaPor = ? WHERE id = ?').run(d.toISOString(), quien || '', g.id);
    return { status: 200, respaldo: r.respaldo, afectados: r.afectados };
  })();
}

// Agrega al final de «Departamentos / operaciones» las que falten, como lo haría Sistemas en «Ajustes y datos». Si ya está, aunque sea con otras
// mayúsculas o tildes, no la repite; las demás, los equipos y las asignaciones no se tocan. Sin una lista guardada vale la de inventario-app.js.
function agregarOperaciones(db, nombres) {
  const s = leerTodo(db).lists; let L = null;
  try { L = JSON.parse(s.valor); } catch (e) { return []; }
  if (!L || !Array.isArray(L.operaciones)) return [];
  const hay = L.operaciones.map(R.clave), faltan = nombres.filter((n) => !hay.includes(R.clave(n)));
  if (!faltan.length) return [];
  L.operaciones.push(...faltan);
  const r = guardar(db, { cambios: { lists: { valor: JSON.stringify(L), version: s.version } } }, 'SinCo');
  if (r.status !== 200) throw new Error(r.error);
  return faltan;
}

// 28/12/2026 (Bryan): en «Torre / Todo en uno» todo es opcional. A los tipos propios del rango de torres («Equipos Todo en Uno (AIO)») les quita la marca de
// «Obligatorio» del serial, que Sistemas les había puesto; en «Editar formulario» se puede volver a poner. Los equipos no se tocan. Devuelve los tipos que cambió.
function serialTorreOpcional(db) {
  const S = leerTodo(db); if (!S.tipos || !S.baseMods) return [];
  const M = JSON.parse(S.baseMods.valor), son = JSON.parse(S.tipos.valor).filter((t) => t && t.rango === 'torres' && M[t.key] && M[t.key].serial && M[t.key].serial.req);
  if (!son.length) return [];
  for (const t of son) delete M[t.key].serial.req;
  const r = guardar(db, { cambios: { baseMods: { valor: JSON.stringify(M), version: S.baseMods.version } } }, 'SinCo');
  if (r.status !== 200) throw new Error(r.error);
  return son.map((t) => t.label);
}

// Lo que pasa con los PDF firmados también queda en la bitácora (sin el nombre del archivo).
function anotar(db, que, quien, bytes) {
  db.prepare('INSERT INTO inv_bitacora (fecha, usuario, secciones, bytes) VALUES (?,?,?,?)').run(new Date().toISOString(), quien || '', JSON.stringify({ [que]: {} }), bytes || 0);
}

function bitacora(db, limite) {
  const n = Math.min(Math.max(Number(limite) || 200, 1), 500);
  return db.prepare('SELECT fecha, usuario, secciones, bytes FROM inv_bitacora ORDER BY id DESC LIMIT ?').all(n)
    .map((f) => Object.assign(f, { secciones: JSON.parse(f.secciones) }));
}

function respaldos(db) { return db.prepare('SELECT id, fecha, usuario, afectados, length(valor) AS letras FROM inv_respaldo ORDER BY id DESC LIMIT 200').all(); }
function respaldo(db, id) {
  const f = db.prepare('SELECT valor FROM inv_respaldo WHERE id = ?').get(id);
  return f ? JSON.parse(f.valor) : null;
}

module.exports = { TABLAS, MAX_BYTES, CAMBIO_GRANDE, crearTablas, anotarActas, agregarOperaciones, serialTorreOpcional, cargas, revertirCarga, puede, descargaActa, elegirDescargaActa, leerTodo, revision, documento, guardar, anotar, bitacora, respaldos, respaldo };
