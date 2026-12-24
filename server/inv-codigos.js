// inv-codigos.js — 23/12/2026 (pedido del usuario): el código de cada activo del Inventario de sistemas lo pone el
// SERVIDOR, consecutivo y sin repetidos, según el rango de su tipo (RANGOS, en public/gestion-humana/inventario-rangos.js:
// la misma tabla del navegador). Reglas:
//   - se asigna al guardar, dentro de la transacción de inv-estado.js; `inv_codigos.codigo` es la llave: dos personas a la
//     vez nunca reciben el mismo;
//   - el que sigue es el menor del rango que NUNCA se ha usado. Un código usado no se borra de aquí ni se reutiliza,
//     aunque el activo se retire, se elimine, se borre todo o se restaure una copia;
//   - un activo no cambia de código al editarse; si pasa a un tipo de otro rango recibe uno nuevo y el anterior queda
//     anotado a su nombre (`hasta`);
//   - los que ya existían antes de esto con un código que no cumple (o sin código) lo conservan tal cual (inv_codigos_previos):
//     «código anterior a los rangos». No se renumeran al editarlos ni al cambiarles el tipo, y no cuentan en el consecutivo
//     (decisión del usuario, 23/12/2026). Nadie más puede tener ese código; si es de algún rango, queda apartado;
//   - entre los equipos administrables, los de red (switch, router, access point) van en 50001 a 59999 y los demás en 70001
//     a 79999: el rango sale del tipo de cada uno, y pasar de un grupo al otro es cambiar de rango;
//   - los códigos de elementos eliminados antes de esto (solo quedan en el historial, las entregas, las actas y las copias)
//     también quedan usados (origen «historial»). Los recupera su elemento si se restaura una copia; un Excel, no.
// Pedido de Jhojan (23/12/2026): el código depende de «Propietario / proveedor» (R.esAlquilado).
//   - de InConexión: automático, como arriba. Alquilado (Alcom u otro): el que ya trae el equipo, escrito a mano y
//     obligatorio. Se anota en `inv_codigos_proveedor`, no gasta el consecutivo y, si cae en un rango, el automático se lo salta;
//   - es único en todo el inventario (sin mirar mayúsculas), contra los del sistema y los de otros proveedores. El de un
//     equipo que ya no está se puede volver a escribir: es el que trae pegado;
//   - si cambia de propietario, cambia de código: al pasar a alquilado se escribe el del proveedor; al volver a InConexión lo
//     pone el sistema. Lo que no se toca no se renumera: un alquilado que quedó con uno del sistema lo conserva hasta que lo
//     corrijan (`porCorregir`).
// El navegador manda «Por asignar (<id>)» donde va el código de un activo nuevo; aquí se cambia por el definitivo en todo
// lo que se guarda (el activo, el historial, las actas).
'use strict';

const R = require('../public/gestion-humana/inventario-rangos.js');

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_codigos (
  codigo INTEGER PRIMARY KEY CHECK (codigo BETWEEN 10001 AND 99999),
  rango TEXT NOT NULL,
  seccion TEXT NOT NULL,
  activoId TEXT NOT NULL,
  origen TEXT NOT NULL DEFAULT 'automatico',
  asignadoPor TEXT NOT NULL DEFAULT '',
  asignadoAt TEXT NOT NULL,
  hasta TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS inv_codigos_vigente ON inv_codigos (activoId) WHERE hasta IS NULL;
CREATE TABLE IF NOT EXISTS inv_codigos_previos (
  seccion TEXT NOT NULL,
  activoId TEXT NOT NULL,
  codigo TEXT NOT NULL,
  PRIMARY KEY (seccion, activoId)
);
CREATE TABLE IF NOT EXISTS inv_codigos_proveedor (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clave TEXT NOT NULL,
  codigo TEXT NOT NULL,
  seccion TEXT NOT NULL,
  activoId TEXT NOT NULL,
  asignadoPor TEXT NOT NULL DEFAULT '',
  asignadoAt TEXT NOT NULL,
  hasta TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS inv_codigos_proveedor_clave ON inv_codigos_proveedor (clave) WHERE hasta IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS inv_codigos_proveedor_activo ON inv_codigos_proveedor (activoId) WHERE hasta IS NULL;
CREATE TABLE IF NOT EXISTS inv_cargas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  usuario TEXT NOT NULL DEFAULT '',
  archivo TEXT NOT NULL DEFAULT '',
  modo TEXT NOT NULL,
  filas INTEGER NOT NULL,
  cargadas INTEGER NOT NULL,
  rechazadas INTEGER NOT NULL,
  cambios TEXT NOT NULL,
  revertidaAt TEXT,
  revertidaPor TEXT
);
`);
}

const lista = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const texto = (v) => (v === null || v === undefined ? '' : String(v).trim());
const fallo = (mensaje, codigos) => Object.assign(new Error(mensaje), { invCodigos: codigos || [] });
// Lo puso el sistema. Los demás los escribió una persona: antes del 23/12/2026, o en la columna del código de un Excel.
const delSistema = (f) => !!f && ['automatico', 'excel'].includes(f.origen);

// Los códigos con forma de código que aparecen en un documento, en cualquier parte (activos, historial, entregas, actas).
const CAMPOS = ['codigo', 'codigom', 'codigotcd', 'codigomouse', 'codigodiadema', 'eqCode'];
function codigosDe(v, out) {
  if (Array.isArray(v)) v.forEach((x) => codigosDe(x, out));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) { if (CAMPOS.includes(k)) { if (R.esCodigo(texto(v[k]))) out.add(texto(v[k])); } else codigosDe(v[k], out); }
  return out;
}

// Lo que ya estaba guardado cuando llegó esta regla. Un código válido y sin repetir entra a su consecutivo; cualquier otro
// queda anotado como estaba. Corre una sola vez (migración), sin tocar ningún activo.
function anotarExistentes(db, ahora) {
  const D = {};
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) { try { D[f.seccion] = JSON.parse(f.valor); } catch (e) { /* sección ilegible: no se toca */ } }
  const todos = [], veces = {}, ids = {};
  for (const sk of R.seccionesDe(D)) for (const r of lista(D[sk])) {
    if (!r.id) continue;
    const c = texto(r[R.llave(sk)]); todos.push({ sk, id: String(r.id), c, tipo: r.tipo });
    if (c) veces[c] = (veces[c] || 0) + 1;
    ids[r.id] = (ids[r.id] || 0) + 1;
  }
  const bueno = db.prepare("INSERT OR IGNORE INTO inv_codigos (codigo, rango, seccion, activoId, origen, asignadoPor, asignadoAt) VALUES (?,?,?,?,'anterior','',?)");
  const previo = db.prepare('INSERT OR IGNORE INTO inv_codigos_previos (seccion, activoId, codigo) VALUES (?,?,?)');
  const n = { buenos: 0, previos: 0, historial: 0 };
  for (const a of todos) {
    const rg = R.rangoDe(a.sk, D.tipos, a.tipo);
    if (rg && R.enRango(a.c, rg) && veces[a.c] === 1 && ids[a.id] === 1) { bueno.run(Number(a.c), rg.clave, a.sk, a.id, ahora); n.buenos += 1; } else { previo.run(a.sk, a.id, a.c); n.previos += 1; }
  }
  const usados = codigosDe(D, new Set());
  for (const f of db.prepare('SELECT valor FROM inv_respaldo').iterate()) { try { codigosDe(JSON.parse(f.valor), usados); } catch (e) { /* copia ilegible: no se toca */ } }
  const eliminado = db.prepare("INSERT OR IGNORE INTO inv_codigos (codigo, rango, seccion, activoId, origen, asignadoPor, asignadoAt, hasta) VALUES (?,?,'','','historial','',?,?)");
  for (const c of usados) { const rg = R.rangoDeCodigo(c); if (rg && !veces[c]) n.historial += eliminado.run(Number(c), rg.clave, ahora, ahora).changes; } // 20000, 30000… no son de ningún rango
  return n;
}

// Los alquilados que ya estaban cuando llegó la regla del proveedor: el código que alguien les escribió es el del proveedor. El
// que puso el sistema se queda igual, para corregirlo en la pantalla. Corre una sola vez (migración), sin tocar ningún activo.
function anotarAlquilados(db, ahora) {
  const D = {}, n = { proveedor: 0, sistema: 0, sinCodigo: 0 };
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) { try { D[f.seccion] = JSON.parse(f.valor); } catch (e) { /* sección ilegible: no se toca */ } }
  const suyo = db.prepare('SELECT codigo, origen FROM inv_codigos WHERE activoId = ? AND hasta IS NULL'), cerrar = db.prepare('UPDATE inv_codigos SET hasta = ? WHERE activoId = ? AND hasta IS NULL');
  const poner = db.prepare("INSERT OR IGNORE INTO inv_codigos_proveedor (clave, codigo, seccion, activoId, asignadoPor, asignadoAt) VALUES (?,?,?,?,'',?)");
  for (const sk of R.seccionesDe(D)) for (const r of lista(D[sk])) {
    if (!r.id || !R.esAlquilado(r.propiedad)) continue;
    const id = String(r.id), c = texto(r[R.llave(sk)]);
    if (!c) { n.sinCodigo += 1; continue; }
    if (delSistema(suyo.get(id))) { n.sistema += 1; continue; }
    poner.run(R.clave(c), c, sk, id, ahora); cerrar.run(ahora, id); n.proveedor += 1;
  }
  return n;
}

// Los códigos de una transacción: lo usado en la base más lo que se va asignando.
function libro(db) {
  const porCodigo = new Map(), porId = new Map(), previos = new Map(), previasDe = new Map(), deProveedor = new Map(), cursor = {};
  for (const f of db.prepare('SELECT codigo, seccion, activoId, hasta, origen FROM inv_codigos').all()) { porCodigo.set(String(f.codigo), f); if (!f.hasta) porId.set(f.activoId, f); }
  for (const f of db.prepare('SELECT seccion, activoId, codigo FROM inv_codigos_previos').all()) {
    previos.set(f.seccion + '|' + f.activoId, f.codigo);
    previasDe.set(f.activoId, (previasDe.get(f.activoId) || []).concat(f));
    if (!R.esCodigo(f.codigo)) continue; // el número de uno de antes queda apartado; si lo tienen varios, no es de ninguno
    const ya = porCodigo.get(f.codigo);
    if (!ya) porCodigo.set(f.codigo, { codigo: Number(f.codigo), seccion: f.seccion, activoId: f.activoId, previo: true });
    else if (ya.previo && ya.activoId !== f.activoId) ya.activoId = '';
  }
  // Los del proveedor, de hoy y de antes: el automático se los salta. `ajeno`: el sistema nunca lo puso. `proveedor`: no cuenta en «Asignados».
  for (const f of db.prepare('SELECT id, clave, codigo, seccion, activoId, hasta FROM inv_codigos_proveedor').all()) {
    if (!f.hasta) deProveedor.set(f.activoId, f);
    if (!R.esCodigo(f.clave)) continue;
    const ya = porCodigo.get(f.clave);
    if (!ya) porCodigo.set(f.clave, { codigo: Number(f.clave), seccion: f.seccion, activoId: f.activoId, ajeno: true, proveedor: true });
    else if (ya.activoId === f.activoId && !delSistema(ya)) ya.proveedor = true;
  }
  return {
    porCodigo, porId, previos, previasDe, deProveedor,
    // El código con el que venía un activo de antes, o ''.
    deAntes(id) { const c = new Set((previasDe.get(id) || []).map((f) => f.codigo)); return c.size === 1 ? [...c][0] : ''; },
    // El menor del rango que nunca se ha usado, o null si el rango está lleno.
    siguiente(rg) {
      let n = cursor[rg.clave] || rg.desde;
      while (n <= rg.hasta && porCodigo.has(String(n))) n += 1;
      cursor[rg.clave] = n;
      return n <= rg.hasta ? String(n) : null;
    },
  };
}

// Revisa los activos de lo que se va a guardar y les pone código. `D`: todas las secciones como van a quedar (solo se
// miran las de `cambiadas`). `orden`: ids en el orden de las filas de un Excel. `origen`: '' (la pantalla), 'excel' o 'copia' (una
// copia restaurada o una carga revertida: vuelve como estaba). Devuelve { asignados: {id: código} }; si algo no cumple, lanza
// un error con `invCodigos` y no se guarda nada.
function asignar(db, D, cambiadas, quien, ahora, orden, origen, vuelven) {
  const L = libro(db), problemas = [], asignados = {}, vistos = new Set(), pendientes = [], alquilados = [], copia = origen === 'copia';
  const puesto = db.prepare('INSERT INTO inv_codigos (codigo, rango, seccion, activoId, origen, asignadoPor, asignadoAt) VALUES (?,?,?,?,?,?,?)');
  const cerrar = db.prepare('UPDATE inv_codigos SET hasta = ? WHERE activoId = ? AND hasta IS NULL');
  const reabrir = db.prepare('UPDATE inv_codigos SET hasta = NULL, seccion = ?, activoId = ? WHERE codigo = ?');
  const mover = db.prepare('UPDATE inv_codigos SET seccion = ? WHERE codigo = ?');
  const previoEn = db.prepare('INSERT OR REPLACE INTO inv_codigos_previos (seccion, activoId, codigo) VALUES (?,?,?)');
  const proveedor = {
    poner: db.prepare('INSERT INTO inv_codigos_proveedor (clave, codigo, seccion, activoId, asignadoPor, asignadoAt) VALUES (?,?,?,?,?,?)'),
    cerrar: db.prepare('UPDATE inv_codigos_proveedor SET hasta = ? WHERE activoId = ? AND hasta IS NULL'),
    soltar: db.prepare('UPDATE inv_codigos_proveedor SET hasta = ? WHERE clave = ? AND hasta IS NULL'), // el de un equipo que ya no está
    mover: db.prepare('UPDATE inv_codigos_proveedor SET seccion = ? WHERE id = ?'),
  };
  const mal = (sk, codigo, motivo) => problemas.push({ seccion: sk, codigo, motivo });
  const base = {}, guardada = (s) => { // una sección como está en la base, antes de este guardado
    if (!base[s]) { const f = db.prepare('SELECT valor FROM inv_estado WHERE seccion = ?').get(s); try { base[s] = f ? lista(JSON.parse(f.valor)) : []; } catch (e) { base[s] = []; } }
    return base[s];
  };
  const como = (s) => (cambiadas.includes(s) ? lista(D[s]) : guardada(s)); // y como va a quedar
  let todos = null; // cada activo como está en la base: id → { s, r }
  const guardado = (id) => {
    if (!todos) { todos = new Map(); for (const s of R.seccionesDe(D)) for (const r of guardada(s)) todos.set(texto(r.id), { s, r }); }
    return todos.get(id);
  };
  // Otro elemento tiene ese mismo código: solo pasa con los de antes.
  const repetido = (c, id) => R.seccionesDe(D).some((s) => como(s).some((x) => texto(x[R.llave(s)]) === c && texto(x.id) !== id));
  const devolver = (sk, id, de) => { cerrar.run(ahora, id); reabrir.run(sk, id, de.codigo); L.porId.set(id, Object.assign(de, { hasta: null, seccion: sk, activoId: id })); };
  const usar = (sk, id, codigo, rg, de) => {
    cerrar.run(ahora, id);
    puesto.run(Number(codigo), rg.clave, sk, id, de, quien || '', ahora);
    const f = { codigo: Number(codigo), seccion: sk, activoId: id, hasta: null };
    L.porCodigo.set(codigo, f); L.porId.set(id, f);
  };
  for (const sk of R.seccionesDe(D).filter((k) => cambiadas.includes(k))) {
    const k = R.llave(sk);
    for (const r of lista(D[sk])) {
      const id = texto(r.id), c = texto(r[k]), rg = R.rangoDe(sk, D.tipos, r.tipo);
      if (!id) { mal(sk, c, 'Le falta el identificador interno'); continue; }
      if (vistos.has(id)) { mal(sk, c, 'El mismo activo está dos veces'); continue; }
      vistos.add(id);
      const suyo = L.porId.get(id), marca = R.esMarca(c), ant = guardado(id);
      // Pasó a otro tipo, pero lo que se guarda no lo quita del anterior: quedaría en los dos.
      if (ant && ant.s !== sk && !cambiadas.includes(ant.s)) { mal(sk, c, 'El mismo activo está dos veces'); continue; }
      if (marca && c !== R.marca(id)) { mal(sk, '', 'El código por asignar es de otro activo'); continue; }
      const cAnt = ant ? texto(ant.r[R.llave(ant.s)]) : '', eraAlquilado = !!ant && R.esAlquilado(ant.r.propiedad);
      if (R.esAlquilado(r.propiedad)) { // el código del proveedor. Lo que ya estaba así se queda como está
        if (!(eraAlquilado && !marca && c === cAnt) && !(copia && !marca)) {
          const no = (marca ? R.falta(r.propiedad) : R.motivoProveedor(c, r.propiedad)) ||
            (!eraAlquilado && delSistema(suyo) && c === String(suyo.codigo) ? 'El código ' + c + ' lo puso el sistema. ' + R.falta(r.propiedad) : '');
          if (no) { mal(sk, marca ? '' : c, no); continue; }
        }
        alquilados.push({ sk, id, c });
        const n = R.clave(c);
        if (R.esCodigo(n) && !L.porCodigo.has(n)) L.porCodigo.set(n, { codigo: Number(n), seccion: sk, activoId: id, ajeno: true, proveedor: true });
        continue;
      }
      const vuelve = eraAlquilado && !copia; // dejó de ser alquilado: el código del proveedor no le sirve
      if (vuelve && !marca && c === cAnt && !(suyo && c === String(suyo.codigo) && R.enRango(c, rg))) { mal(sk, c, 'Ahora es de InConexion: el código lo pone el sistema'); continue; }
      const previo = vuelve && marca ? undefined : L.previos.get(sk + '|' + id);
      // Un administrable de antes cuyo código sí es del rango del tipo que tenía, y pasa a un tipo de otro: como cualquiera, uno nuevo.
      const pasaDeRango = marca && sk === 'admin' && !!R.rangoDeCodigo(previo) && !R.enRango(previo, rg) &&
        guardada(sk).some((x) => texto(x.id) === id && R.enRango(previo, R.rangoDe(sk, D.tipos, x.tipo)));
      const de = L.porCodigo.get(c), fueSuyo = !!de && !de.previo && !de.ajeno && de.activoId === id; // un código que ya tuvo: una copia lo devuelve
      if (previo !== undefined && !pasaDeRango && (c === previo || (!suyo && !fueSuyo))) { // de antes de esta regla: conserva el que tenía, aunque sea vacío
        if (suyo) { cerrar.run(ahora, id); L.porId.delete(id); } // una copia de antes de cambiarle el tipo
        if (marca) asignados[id] = previo; else if (c !== previo) mal(sk, c, 'El código de un activo no se puede cambiar');
        continue;
      }
      const antes = suyo || pasaDeRango || (vuelve && marca) ? '' : L.deAntes(id);
      if (antes && (marca || c === antes) && !repetido(antes, id)) { // uno de antes que cambió de tipo: conserva su código
        const f = L.porCodigo.get(antes);
        if (marca) asignados[id] = antes;
        if (!R.enRango(antes, rg)) previoEn.run(sk, id, antes); else if (f.previo) usar(sk, id, antes, rg, 'anterior'); else devolver(sk, id, f);
        continue;
      }
      const mismoRango = suyo && ((suyo.seccion === sk && sk !== 'admin') || R.enRango(suyo.codigo, rg));
      if (suyo && !marca && c === String(suyo.codigo) && !mismoRango) { mal(sk, c, 'Al cambiar a un tipo de otro rango hay que asignarle un código nuevo'); continue; }
      if (suyo && (marca ? mismoRango : c === String(suyo.codigo))) { // el mismo de siempre
        if (marca) asignados[id] = String(suyo.codigo);
        if (suyo.seccion !== sk) mover.run(sk, suyo.codigo);
        continue;
      }
      if (!rg) { mal(sk, c, 'Este tipo todavía no tiene rango de códigos: elígelo en «Editar formulario»'); continue; }
      if (marca) { pendientes.push({ sk, id, rg }); continue; }
      const devuelto = R.enRango(c, rg) && (fueSuyo || (!!de && !de.previo && !de.ajeno && !de.activoId && origen !== 'excel'));
      if (devuelto) { devolver(sk, id, de); continue; } // una copia de antes de cambiarle el tipo o de eliminarlo
      if (suyo) { mal(sk, c, 'El código de un activo no se puede cambiar'); continue; }
      const motivo = R.motivoNo(c, rg) || (de ? 'El código ' + c + ' ya se usó en otro activo' : '');
      if (motivo) { mal(sk, c, motivo); continue; }
      usar(sk, id, c, rg, 'escrito');
    }
  }
  // El de un alquilado no puede ser el de ningún otro activo, con todo el inventario como va a quedar. Si ya estaban así desde antes, siguen.
  if (alquilados.length || L.deProveedor.size) {
    const por = new Map();
    for (const s of R.seccionesDe(D)) for (const x of como(s)) {
      const id = texto(x.id), c = id in asignados ? asignados[id] : texto(x[R.llave(s)]), k = R.clave(c);
      if (k && !R.esMarca(c)) por.set(k, (por.get(k) || []).concat({ s, x, id, c, k }));
    }
    for (const l of por.values()) {
      if (l.length < 2 || !l.some((o) => R.esAlquilado(o.x.propiedad))) continue;
      if (copia && l.every((o) => !vuelven || vuelven.has(o.id))) continue; // ya lo compartían en lo que se restaura: vuelve como estaba (24/12/2026)
      const nuevo = l.find((o) => { const g = guardado(o.id); return !g || R.clave(g.r[R.llave(g.s)]) !== o.k; });
      if (nuevo) mal(nuevo.s, nuevo.c, yaLoTiene(nuevo.c, l.find((o) => o !== nuevo), D.tipos));
    }
  }
  const siguen = new Set(alquilados.map((a) => a.id));
  for (const id of vistos) if (!siguen.has(id) && L.deProveedor.has(id)) proveedor.cerrar.run(ahora, id);
  for (const a of alquilados) {
    const suyo = L.porId.get(a.id), era = L.deProveedor.get(a.id), f = a.c && L.porCodigo.get(a.c);
    // Se quedó con uno del sistema (o volvió a él): sigue anotado como del sistema, en `porCorregir`.
    const sistema = !!f && !f.previo && !f.ajeno && f.activoId === a.id && delSistema(f);
    if (suyo && !(sistema && suyo === f)) { cerrar.run(ahora, a.id); L.porId.delete(a.id); }
    if (sistema) { if (suyo !== f) reabrir.run(f.seccion, a.id, f.codigo); if (era) proveedor.cerrar.run(ahora, a.id); continue; }
    if (era && era.codigo === a.c) { if (era.seccion !== a.sk) proveedor.mover.run(a.sk, era.id); continue; }
    if (era) proveedor.cerrar.run(ahora, a.id);
    if (!a.c) continue;
    proveedor.soltar.run(ahora, R.clave(a.c));
    proveedor.poner.run(R.clave(a.c), a.c, a.sk, a.id, quien || '', ahora);
  }
  const puestoDe = new Map((orden || []).map((id, i) => [String(id), i]));
  if (puestoDe.size) pendientes.sort((a, b) => (puestoDe.has(a.id) ? puestoDe.get(a.id) : Infinity) - (puestoDe.has(b.id) ? puestoDe.get(b.id) : Infinity) || 0);
  for (const p of pendientes) {
    const c = L.siguiente(p.rg);
    if (!c) { mal(p.sk, '', 'El rango de ' + p.rg.nombre + ' (' + p.rg.desde + ' a ' + p.rg.hasta + ') está lleno'); continue; }
    usar(p.sk, p.id, c, p.rg, origen === 'excel' ? 'excel' : 'automatico');
    asignados[p.id] = c;
  }
  if (problemas.length) throw fallo(problemas[0].motivo + (problemas.length > 1 ? ' (y ' + (problemas.length - 1) + ' más)' : '') + '.', problemas.slice(0, 50));
  return { asignados };
}

const yaLoTiene = (c, otro, tipos) => 'El código ' + c + ' ya lo tiene otro equipo: ' + R.nombreDe(otro.s, otro.x, tipos);

// Vista previa de un Excel, sin escribir: `piezas` = [{ n, seccion, codigo, tipo?, propiedad?, dicePropietario? }] en el orden de
// las filas (un `n` por fila; una fila puede traer varios elementos; `tipo`, el de un equipo administrable, si la fila lo
// dice; `propiedad`, de quién es, y `dicePropietario` si lo dice la fila). Devuelve por pieza { codigo } o { motivo }. En
// «agregar» un código que ya está en el sistema se rechaza; en «combinar» y «reemplazar», el del mismo tipo dice que es ese
// mismo activo ({ id }, y su `propiedad` si es alquilado). Un alquilado sin código se rechaza: el sistema no le pone uno.
// Un código repetido en el archivo se rechaza en todas sus filas: no se adivina cuál es la buena.
function revisar(db, piezas, modo) {
  const L = libro(db), D = {}, out = piezas.map(() => ({}));
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) D[f.seccion] = JSON.parse(f.valor);
  const tipos = D.tipos, tienen = new Map(); // código → los activos que lo tienen hoy
  for (const s of R.seccionesDe(D)) for (const x of lista(D[s])) { const k = R.clave(x[R.llave(s)]); if (k) tienen.set(k, (tienen.get(k) || []).concat({ s, x })); }
  const veces = {}, malas = new Set(), no = (i, motivo) => { out[i] = { motivo }; malas.add(piezas[i].n); };
  const SIN_RANGO = 'Este tipo todavía no tiene rango de códigos: elígelo en «Editar formulario»';
  const codigos = piezas.map((p) => (R.esAlquilado(p.propiedad) && R.motivoProveedor(p.codigo, p.propiedad) === R.falta(p.propiedad) ? '' : texto(p.codigo))); // «N/A» no es un código
  for (const c of codigos) if (c) veces[R.clave(c)] = (veces[R.clave(c)] || 0) + 1;
  piezas.forEach((p, i) => {
    const c = codigos[i], k = R.clave(c), rg = R.rangoDe(p.seccion, tipos, p.tipo), alquilado = R.esAlquilado(p.propiedad), hoy = tienen.get(k) || [];
    if (c && veces[k] > 1) return no(i, 'El código ' + c + ' está repetido en el archivo');
    const suyos = c && modo !== 'agregar' ? hoy.filter((o) => o.s === p.seccion) : [];
    if (suyos.length === 1) { // el mismo activo
      const x = suyos[0].x, id = String(x.id), era = R.esAlquilado(x.propiedad);
      if (p.dicePropietario && alquilado !== era) return no(i, 'El ' + c + ' es de ' + (era ? String(x.propiedad).trim() : 'InConexion') + ' en el sistema. Para cambiarle el propietario a ese equipo, edítalo en la plataforma');
      // Si la fila le pone un tipo de otro rango, tendría que dejar su código: eso se hace en la pantalla, confirmando.
      if (!era && p.seccion === 'admin' && p.tipo && !R.enRango(c, rg) && L.previos.get('admin|' + id) !== c) return no(i, R.motivoNo(c, rg) + '. Para cambiarle el tipo a ese equipo, edítalo en la plataforma');
      out[i] = { codigo: texto(x[R.llave(p.seccion)]), id, ...(era ? { propiedad: String(x.propiedad).trim() } : {}) }; return;
    }
    if (alquilado) {
      const motivo = R.motivoProveedor(c, p.propiedad) || (hoy.length ? yaLoTiene(c, hoy[0], tipos) : '');
      if (motivo) return no(i, motivo);
      out[i] = { codigo: c }; return;
    }
    if (!rg) return no(i, SIN_RANGO);
    if (!c) return;
    const motivo = R.motivoNo(c, rg);
    if (motivo) return no(i, motivo);
    if (L.porCodigo.has(c)) return no(i, hoy.length ? yaLoTiene(c, hoy[0], tipos) : 'El código ' + c + ' ya se usó en un equipo que ya no está en el inventario');
    out[i] = { codigo: c };
  });
  // Los que vienen vacíos, en el orden de las filas. Los escritos en el archivo que sí se aceptan quedan apartados.
  piezas.forEach((p, i) => { if (!malas.has(p.n) && out[i].codigo && !out[i].id) L.porCodigo.set(R.clave(out[i].codigo), {}); });
  piezas.forEach((p, i) => {
    if (malas.has(p.n) || out[i].codigo) return;
    const rg = R.rangoDe(p.seccion, tipos, p.tipo), c = L.siguiente(rg);
    if (!c) return no(i, 'El rango de ' + rg.nombre + ' (' + rg.desde + ' a ' + rg.hasta + ') está lleno');
    L.porCodigo.set(c, {}); out[i] = { codigo: c, nuevo: true };
  });
  return out;
}

// «Rangos de códigos»: asignados, siguiente y disponibles de cada rango, y el aviso cuando queda menos del 5 %. `proveedor`: los
// del rango que son de equipos alquilados; no cuentan en «Asignados», pero tampoco están disponibles.
function resumen(db) {
  const L = libro(db), usados = {}, ajenos = {};
  for (const [c, f] of L.porCodigo) { const rg = R.rangoDeCodigo(c), u = f.proveedor ? ajenos : usados; if (rg) u[rg.clave] = (u[rg.clave] || 0) + 1; }
  return R.RANGOS.map((rg) => {
    const total = rg.hasta - rg.desde + 1, asignados = usados[rg.clave] || 0, proveedor = ajenos[rg.clave] || 0, disponibles = total - asignados - proveedor;
    return { clave: rg.clave, nombre: rg.nombre, desde: rg.desde, hasta: rg.hasta, reservado: !!rg.reservado, total, asignados, proveedor, disponibles,
      siguiente: rg.reservado ? null : L.siguiente(rg), aviso: !rg.reservado && disponibles < total * R.AVISO };
  });
}

// Lo que la pantalla no puede saber sola, por id. `porCorregir`: alquilados a los que les falta el código del proveedor (tienen uno
// que puso el sistema, o ninguno). `escritos`: los de InConexion con un código de su rango que escribió una persona: si resulta
// que el equipo es alquilado, puede ser el del proveedor y lo conserva.
function origenes(db) {
  const L = libro(db), D = {}, out = { porCorregir: [], escritos: [] };
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) D[f.seccion] = JSON.parse(f.valor);
  for (const sk of R.seccionesDe(D)) for (const r of lista(D[sk])) {
    if (!r.id) continue;
    const c = texto(r[R.llave(sk)]), f = L.porId.get(String(r.id)), suyo = f && String(f.codigo) === c ? f : null;
    if (R.esAlquilado(r.propiedad) ? !c || delSistema(suyo) : suyo && !delSistema(suyo)) out[R.esAlquilado(r.propiedad) ? 'porCorregir' : 'escritos'].push(String(r.id));
  }
  return out;
}

module.exports = { crearTablas, anotarExistentes, anotarAlquilados, asignar, revisar, resumen, origenes, fallo };
