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

// Los códigos de una transacción: lo usado en la base más lo que se va asignando.
function libro(db) {
  const porCodigo = new Map(), porId = new Map(), previos = new Map(), previasDe = new Map(), cursor = {};
  for (const f of db.prepare('SELECT codigo, seccion, activoId, hasta, origen FROM inv_codigos').all()) { porCodigo.set(String(f.codigo), f); if (!f.hasta) porId.set(f.activoId, f); }
  for (const f of db.prepare('SELECT seccion, activoId, codigo FROM inv_codigos_previos').all()) {
    previos.set(f.seccion + '|' + f.activoId, f.codigo);
    previasDe.set(f.activoId, (previasDe.get(f.activoId) || []).concat(f));
    if (!R.esCodigo(f.codigo)) continue; // el número de uno de antes queda apartado; si lo tienen varios, no es de ninguno
    const ya = porCodigo.get(f.codigo);
    if (!ya) porCodigo.set(f.codigo, { codigo: Number(f.codigo), seccion: f.seccion, activoId: f.activoId, previo: true });
    else if (ya.previo && ya.activoId !== f.activoId) ya.activoId = '';
  }
  return {
    porCodigo, porId, previos, previasDe,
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
// miran las de `cambiadas`). `orden`: ids en el orden de las filas de un Excel. Devuelve { asignados: {id: código} };
// si algo no cumple, lanza un error con `invCodigos` y no se guarda nada.
function asignar(db, D, cambiadas, quien, ahora, orden, origen) {
  const L = libro(db), problemas = [], asignados = {}, vistos = new Set(), pendientes = [];
  const puesto = db.prepare('INSERT INTO inv_codigos (codigo, rango, seccion, activoId, origen, asignadoPor, asignadoAt) VALUES (?,?,?,?,?,?,?)');
  const cerrar = db.prepare('UPDATE inv_codigos SET hasta = ? WHERE activoId = ? AND hasta IS NULL');
  const reabrir = db.prepare('UPDATE inv_codigos SET hasta = NULL, seccion = ?, activoId = ? WHERE codigo = ?');
  const mover = db.prepare('UPDATE inv_codigos SET seccion = ? WHERE codigo = ?');
  const previoEn = db.prepare('INSERT OR REPLACE INTO inv_codigos_previos (seccion, activoId, codigo) VALUES (?,?,?)');
  const mal = (sk, codigo, motivo) => problemas.push({ seccion: sk, codigo, motivo });
  const base = {}, guardada = (s) => { // una sección como está en la base, antes de este guardado
    if (!base[s]) { const f = db.prepare('SELECT valor FROM inv_estado WHERE seccion = ?').get(s); base[s] = f ? lista(JSON.parse(f.valor)) : []; }
    return base[s];
  };
  const como = (s) => (cambiadas.includes(s) ? lista(D[s]) : guardada(s)); // y como va a quedar
  // Pasó a otro tipo, pero lo que se guarda no lo quita del anterior: quedaría en los dos.
  const sigueAlla = (otra, sk, id) => otra !== sk && !cambiadas.includes(otra) && guardada(otra).some((x) => texto(x.id) === id);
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
      const suyo = L.porId.get(id), previo = L.previos.get(sk + '|' + id), marca = R.esMarca(c);
      if ((suyo ? [suyo] : L.previasDe.get(id) || []).some((f) => sigueAlla(f.seccion, sk, id))) { mal(sk, c, 'El mismo activo está dos veces'); continue; }
      if (marca && c !== R.marca(id)) { mal(sk, '', 'El código por asignar es de otro activo'); continue; }
      // Un administrable de antes cuyo código sí es del rango del tipo que tenía, y pasa a un tipo de otro: como cualquiera, uno nuevo.
      const pasaDeRango = marca && sk === 'admin' && !!R.rangoDeCodigo(previo) && !R.enRango(previo, rg) &&
        guardada(sk).some((x) => texto(x.id) === id && R.enRango(previo, R.rangoDe(sk, D.tipos, x.tipo)));
      const de = L.porCodigo.get(c), fueSuyo = !!de && !de.previo && de.activoId === id; // un código que ya tuvo: una copia lo devuelve
      if (previo !== undefined && !pasaDeRango && (c === previo || (!suyo && !fueSuyo))) { // de antes de esta regla: conserva el que tenía, aunque sea vacío
        if (suyo) { cerrar.run(ahora, id); L.porId.delete(id); } // una copia de antes de cambiarle el tipo
        if (marca) asignados[id] = previo; else if (c !== previo) mal(sk, c, 'El código de un activo no se puede cambiar');
        continue;
      }
      const antes = suyo || pasaDeRango ? '' : L.deAntes(id);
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
      const devuelto = R.enRango(c, rg) && (fueSuyo || (!!de && !de.previo && !de.activoId && origen !== 'excel'));
      if (devuelto) { devolver(sk, id, de); continue; } // una copia de antes de cambiarle el tipo o de eliminarlo
      if (suyo) { mal(sk, c, 'El código de un activo no se puede cambiar'); continue; }
      const motivo = R.motivoNo(c, rg) || (de ? 'El código ' + c + ' ya se usó en otro activo' : '');
      if (motivo) { mal(sk, c, motivo); continue; }
      usar(sk, id, c, rg, origen || 'escrito');
    }
  }
  const puestoDe = new Map((orden || []).map((id, i) => [String(id), i]));
  if (puestoDe.size) pendientes.sort((a, b) => (puestoDe.has(a.id) ? puestoDe.get(a.id) : Infinity) - (puestoDe.has(b.id) ? puestoDe.get(b.id) : Infinity) || 0);
  for (const p of pendientes) {
    const c = L.siguiente(p.rg);
    if (!c) { mal(p.sk, '', 'El rango de ' + p.rg.nombre + ' (' + p.rg.desde + ' a ' + p.rg.hasta + ') está lleno'); continue; }
    usar(p.sk, p.id, c, p.rg, origen || 'automatico');
    asignados[p.id] = c;
  }
  if (problemas.length) throw fallo(problemas[0].motivo + (problemas.length > 1 ? ' (y ' + (problemas.length - 1) + ' más)' : '') + '.', problemas.slice(0, 50));
  return { asignados };
}

// Vista previa de un Excel, sin escribir: `piezas` = [{ n, seccion, codigo, tipo? }] en el orden de las filas (un `n` por
// fila; una fila puede traer varios elementos; `tipo`, el de un equipo administrable, si la fila lo dice). Devuelve por
// pieza { codigo } o { motivo }. En «agregar» un código que ya está en el sistema se rechaza; en «combinar» y
// «reemplazar», el del mismo tipo dice que es ese mismo activo ({ id }).
// Un código repetido en el archivo se rechaza en todas sus filas: no se adivina cuál es la buena.
function revisar(db, piezas, modo) {
  const L = libro(db), D = {}, out = piezas.map(() => ({}));
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) D[f.seccion] = JSON.parse(f.valor);
  const tipos = D.tipos, actual = new Map(); // tipo + código → id, de los que están hoy en el Inventario
  for (const sk of R.seccionesDe(D)) for (const r of lista(D[sk])) { const c = texto(r[R.llave(sk)]); if (c) actual.set(sk + '|' + c, actual.has(sk + '|' + c) ? null : String(r.id)); }
  const veces = {}, malas = new Set(), no = (i, motivo) => { out[i] = { motivo }; malas.add(piezas[i].n); };
  for (const p of piezas) { const c = texto(p.codigo); if (c) veces[c] = (veces[c] || 0) + 1; }
  piezas.forEach((p, i) => {
    const c = texto(p.codigo), rg = R.rangoDe(p.seccion, tipos, p.tipo);
    if (!c) { if (!rg) no(i, 'Este tipo todavía no tiene rango de códigos: elígelo en «Editar formulario»'); return; }
    if (veces[c] > 1) return no(i, 'El código ' + c + ' está repetido en el archivo');
    const mismo = modo === 'agregar' ? undefined : actual.get(p.seccion + '|' + c);
    // El mismo activo. Si la fila le pone un tipo de otro rango, tendría que dejar su código: eso se hace en la pantalla, confirmando.
    if (mismo && p.seccion === 'admin' && p.tipo && !R.enRango(c, rg) && L.previos.get('admin|' + mismo) !== c) return no(i, R.motivoNo(c, rg) + '. Para cambiarle el tipo a ese equipo, edítalo en la plataforma');
    if (mismo) { out[i] = { codigo: c, id: mismo }; return; }
    if (!rg) return no(i, 'Este tipo todavía no tiene rango de códigos: elígelo en «Editar formulario»');
    const motivo = R.motivoNo(c, rg);
    if (motivo) return no(i, motivo);
    if (L.porCodigo.has(c)) return no(i, 'El código ' + c + ' ya existe en el sistema o ya se usó');
    out[i] = { codigo: c };
  });
  // Los que vienen vacíos, en el orden de las filas. Los escritos en el archivo que sí se aceptan quedan apartados.
  piezas.forEach((p, i) => { if (!malas.has(p.n) && out[i].codigo && !out[i].id) L.porCodigo.set(out[i].codigo, {}); });
  piezas.forEach((p, i) => {
    if (malas.has(p.n) || out[i].codigo) return;
    const rg = R.rangoDe(p.seccion, tipos, p.tipo), c = L.siguiente(rg);
    if (!c) return no(i, 'El rango de ' + rg.nombre + ' (' + rg.desde + ' a ' + rg.hasta + ') está lleno');
    L.porCodigo.set(c, {}); out[i] = { codigo: c, nuevo: true };
  });
  return out;
}

// «Rangos de códigos»: asignados, siguiente y disponibles de cada rango, y el aviso cuando queda menos del 5 %.
function resumen(db) {
  const L = libro(db), usados = {};
  for (const c of L.porCodigo.keys()) { const rg = R.rangoDeCodigo(c); if (rg) usados[rg.clave] = (usados[rg.clave] || 0) + 1; }
  return R.RANGOS.map((rg) => {
    const total = rg.hasta - rg.desde + 1, asignados = usados[rg.clave] || 0, disponibles = total - asignados;
    return { clave: rg.clave, nombre: rg.nombre, desde: rg.desde, hasta: rg.hasta, reservado: !!rg.reservado, total, asignados, disponibles,
      siguiente: rg.reservado ? null : L.siguiente(rg), aviso: !rg.reservado && disponibles < total * R.AVISO };
  });
}

module.exports = { crearTablas, anotarExistentes, asignar, revisar, resumen, fallo };
