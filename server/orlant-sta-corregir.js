// orlant-sta-corregir.js — Corregir números de autorización de la Gestión STA de ORLANT (pedido de Edwin, 24/12/2026).
//
// Hay casos que entraron sin los ceros de adelante: en el Excel de la base el número venía como número y no como texto. Aquí
// se les pone el número real, y NADA más: el caso es la misma fila, con sus gestiones, citas, asesora, fechas e historial.
//  - Cada pareja [número guardado, número real] tiene que ser el mismo número sin los ceros de adelante. Con una sola fila
//    que no lo sea, el archivo entero se rechaza: puede traer las filas corridas.
//  - Si el número real ya es de otro caso, no se toca ninguno de los dos: salen aparte (chocan). Nunca se unen ni se borran.
//  - Primero se revisa sin escribir (dryRun) y se corrige lo que se revisó: `firma` amarra las dos cosas. Todo o nada.
//  - Queda quién, cuándo, el respaldo y el antes y el después de cada caso; «Revertir» les devuelve el número que tenían.
// El número vive en tres lugares: sta_casos.numero, el dato «Numero Autorizacion» de la base (sta_casos.datos) y
// sta_gestiones.numero, que es lo que une cada gestión con su caso.
'use strict';
const crypto = require('crypto');
const STA = require('./orlant-sta');
const { StaError, CAMPANA } = STA;

const MAX_PARES = 20000;
const MAX_LISTA = 500;
const COL = 'Numero Autorizacion';

const quienes = (por) => String(por || '').slice(0, 120);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Una fila del archivo. Devuelve por qué no sirve, o '' si las dos columnas son el mismo número sin los ceros de adelante.
function motivoRechazo(antes, real) {
  if (typeof antes !== 'string' || typeof real !== 'string') return 'los números tienen que venir como texto';
  if (!antes || !real) return antes ? 'falta el número real' : 'falta el número guardado';
  if (antes.length > 80 || real.length > 80) return 'el número es muy largo';
  if (!/^\d+$/.test(antes) || !/^\d+$/.test(real)) return 'trae algo que no son dígitos';
  if (antes === real) return 'los dos números son iguales';
  if (real[0] !== '0') return 'el número real no empieza por cero';
  if (real.replace(/^0+/, '') !== antes) return 'no es el mismo número sin los ceros de adelante';
  return '';
}

// Lo que se muestra de un caso: dónde está, su Estado y lo que se conserva (gestiones, citas y asesora).
function _lector(db) {
  const caso = db.prepare('SELECT id, numero, datos, agenteId, estado, fg, citas, prev, cargaId, cargaFecha, retiroId FROM sta_casos WHERE campana = ? AND numero = ?');
  const nGest = db.prepare('SELECT COUNT(*) n FROM sta_gestiones WHERE campana = ? AND numero = ?');
  const nombres = new Map(STA.asesores(db, { incluirInactivos: true }).map((a) => [a.id, a.nombre]));
  return {
    caso: (n) => caso.get(CAMPANA, n),
    gestiones: (n) => nGest.get(CAMPANA, n).n,
    ficha(r) {
      let prev = [];
      try { prev = r.prev ? JSON.parse(r.prev) : []; } catch (e) { /* ilegible: no cuenta */ }
      return { parte: r.retiroId != null ? 'retirado' : STA.parteCaso(r), estado: String(JSON.parse(r.datos)['Estado'] || ''), entidad: String(JSON.parse(r.datos)['Entidad'] || ''),
        carga: r.cargaFecha || '', asesora: r.agenteId == null ? '' : nombres.get(r.agenteId) || 'asesora ' + r.agenteId,
        gestiones: nGest.get(CAMPANA, r.numero).n, citas: (r.citas || 0) + prev.reduce((s, p) => s + (Number(p && p.citas) || 0), 0) };
    },
  };
}
const _cuentas = (db) => ({ casos: db.prepare('SELECT COUNT(*) n, COUNT(retiroId) r FROM sta_casos WHERE campana = ?').get(CAMPANA),
  gestiones: db.prepare('SELECT COUNT(*) n, COUNT(DISTINCT numero) d FROM sta_gestiones WHERE campana = ?').get(CAMPANA) });
// Cambia el número de un caso en los tres lugares. Devuelve cuántas gestiones siguieron a su caso.
function _renombrar(db) {
  const deCaso = db.prepare('UPDATE sta_casos SET numero = ?, datos = ? WHERE id = ? AND campana = ? AND numero = ?'); // activo o retirado: sigue como estaba
  const deGestiones = db.prepare('UPDATE sta_gestiones SET numero = ? WHERE campana = ? AND numero = ?');
  return (r, a) => {
    if (deCaso.run(a, STA.conNumero(r.datos, a), r.id, CAMPANA, r.numero).changes !== 1) throw new StaError(409, 'La base cambió: no se cambió ningún número. Vuelve a revisar.');
    return deGestiones.run(a, CAMPANA, r.numero).changes;
  };
}

// pares: [{ fila, antes, real }] (fila = la del Excel, para poder buscarla). dryRun = «Revisar». `respaldo` = la copia completa que
// hizo la ruta justo antes. `firma` = la que devolvió la revisión: si la base o el archivo cambiaron desde entonces, no se corrige.
function corregirNumeros(db, { archivo, pares, motivo, por, dryRun, respaldo, firma }) {
  STA.asegurarTablas(db);
  const nombre = String(archivo || '').trim().slice(0, 200);
  if (!nombre) throw new StaError(400, 'Falta el nombre del archivo');
  if (!Array.isArray(pares) || !pares.length) throw new StaError(400, 'El archivo no trae números para corregir');
  if (pares.length > MAX_PARES) throw new StaError(400, 'Máximo ' + MAX_PARES + ' filas por archivo');
  const mot = typeof motivo === 'string' ? motivo.trim() : '';
  if (mot.length > 300) throw new StaError(400, 'El motivo es muy largo (máximo 300 caracteres)');
  if (!dryRun && !mot) throw new StaError(400, 'Escribe el motivo de la corrección');
  const res = { dryRun: !!dryRun, leidos: pares.length, invalidos: 0, invalidosLista: [], repetidos: 0, noAparecen: 0, noAparecenLista: [], yaReales: 0, chocan: 0, chocanLista: [],
    aCorregir: 0, activos: 0, retirados: 0, porParte: { sinAsignar: 0, asignadoPendiente: 0, gestionado: 0, fuera: 0 }, conGestiones: 0, gestiones: 0, conCitas: 0, citas: 0, conAsesora: 0, porEntidad: {} };
  const guardar = (lista, x) => { if (lista.length < MAX_LISTA) lista.push(x); };
  db.transaction(() => {
    const leer = _lector(db), van = [], vistos = new Map();
    for (const p of pares) {
      const f = p && typeof p === 'object' ? p : {}, limpio = (v) => (typeof v === 'string' ? v.trim() : v);
      const antes = limpio(f.antes), real = limpio(f.real);
      let porQue = motivoRechazo(antes, real);
      if (!porQue && vistos.has(antes)) { if (vistos.get(antes) === real) { res.repetidos++; continue; } porQue = 'el mismo número guardado viene con otro número real'; }
      if (porQue) { res.invalidos++; guardar(res.invalidosLista, { fila: Number.isInteger(f.fila) ? f.fila : null, antes: String(antes == null ? '' : antes).slice(0, 80), real: String(real == null ? '' : real).slice(0, 80), motivo: porQue }); continue; }
      vistos.set(antes, real);
      const r = leer.caso(antes), otro = leer.caso(real);
      if (!r) { if (otro) res.yaReales++; else { res.noAparecen++; guardar(res.noAparecenLista, antes); } continue; }
      const ficha = leer.ficha(r), sueltas = otro ? 0 : leer.gestiones(real);
      // Gestiones de un caso con ese número real que ya se eliminó con su carga: tampoco se mezclan.
      if (otro || sueltas) { res.chocan++; guardar(res.chocanLista, { antes, real, guardado: ficha, otro: otro ? leer.ficha(otro) : { parte: 'eliminado', gestiones: sueltas } }); continue; }
      van.push({ r, real });
      if (ficha.parte === 'retirado') res.retirados++; else { res.activos++; res.porParte[ficha.parte]++; }
      if (ficha.gestiones) { res.conGestiones++; res.gestiones += ficha.gestiones; }
      if (ficha.citas) { res.conCitas++; res.citas += ficha.citas; }
      if (ficha.asesora) res.conAsesora++;
      res.porEntidad[ficha.entidad || '(vacía)'] = (res.porEntidad[ficha.entidad || '(vacía)'] || 0) + 1;
    }
    res.aCorregir = van.length;
    van.sort((a, b) => a.r.id - b.r.id);
    res.firma = crypto.createHash('sha256').update(JSON.stringify([res.invalidos, res.chocan, van.map((x) => [x.r.id, x.r.numero, x.real])])).digest('hex');
    if (dryRun) return;
    if (res.invalidos) throw new StaError(400, `El archivo trae ${plural(res.invalidos, 'fila que no es', 'filas que no son')} el mismo número sin los ceros de adelante: no se corrigió nada`);
    if (firma !== res.firma) throw new StaError(409, 'La base o el archivo cambiaron desde la revisión: no se corrigió nada. Vuelve a revisar.');
    if (!van.length) return;
    const antesDe = _cuentas(db), renombrar = _renombrar(db);
    const id = db.prepare('INSERT INTO sta_correcciones (campana, fecha, archivo, motivo, por, pedidos, corregidos, respaldo, createdAt) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(CAMPANA, STA.ahora(), nombre, mot, quienes(por), res.leidos, van.length, respaldo ? String(respaldo).slice(0, 200) : null, new Date().toISOString()).lastInsertRowid;
    const anotar = db.prepare('INSERT INTO sta_correcciones_casos (correccionId, campana, casoId, antes, despues, gestiones) VALUES (?,?,?,?,?,?)');
    let g = 0;
    for (const x of van) { const n = renombrar(x.r, x.real); g += n; anotar.run(id, CAMPANA, x.r.id, x.r.numero, x.real, n); }
    // Nada se perdió ni se juntó: los mismos casos, los mismos retirados y las mismas gestiones, repartidas igual.
    if (g !== res.gestiones || JSON.stringify(_cuentas(db)) !== JSON.stringify(antesDe)) throw new StaError(500, 'Las cuentas no cuadraron: no se corrigió nada');
    STA.marcarCompleta(db); // conservan su id: la próxima lectura del supervisor es la completa
    res.correccionId = Number(id);
  })();
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '') + (dryRun ? plural(res.aCorregir, 'número se corregiría', 'números se corregirían') : plural(res.aCorregir, 'número corregido', 'números corregidos'))
    + ` (${plural(res.activos, 'caso activo', 'casos activos')} y ${plural(res.retirados, 'retirado', 'retirados')})`
    + (res.chocan ? `; ${plural(res.chocan, 'queda aparte porque el número real ya existe', 'quedan aparte porque el número real ya existe')}` : '')
    + (res.yaReales ? `; ${plural(res.yaReales, 'ya tenía', 'ya tenían')} el número real` : '')
    + (res.noAparecen ? `; ${plural(res.noAparecen, 'no aparece', 'no aparecen')} en la base` : '')
    + (res.repetidos ? `; ${plural(res.repetidos, 'repetido', 'repetidos')} en el archivo` : '')
    + (res.invalidos ? `; ${plural(res.invalidos, 'fila rechazada', 'filas rechazadas')}` : '');
  return res;
}

// «Revertir»: los casos de esa corrección vuelven a tener el número que tenían, con las gestiones que hayan recibido después. Si
// entretanto entró otro caso con el número viejo, ese no se toca y el corregido se queda con su número real.
function revertirCorreccion(db, { correccionId, por, dryRun }) {
  STA.asegurarTablas(db);
  const txt = typeof correccionId === 'number' || typeof correccionId === 'string' ? String(correccionId) : '';
  if (!/^\d{1,12}$/.test(txt)) throw new StaError(400, 'Corrección inválida');
  const res = { dryRun: !!dryRun, correccionId: Number(txt), aRevertir: 0, gestiones: 0, yaNoEstan: 0, chocan: 0, chocanLista: [] };
  db.transaction(() => {
    const c = db.prepare('SELECT id, revertidaAt FROM sta_correcciones WHERE campana = ? AND id = ?').get(CAMPANA, res.correccionId);
    if (!c) throw new StaError(404, 'Esa corrección no existe');
    if (c.revertidaAt) throw new StaError(409, 'Esa corrección ya se revirtió');
    const leer = _lector(db), van = [];
    for (const x of db.prepare('SELECT id, casoId, antes, despues FROM sta_correcciones_casos WHERE correccionId = ? AND revertidoAt IS NULL ORDER BY id').all(c.id)) {
      const r = leer.caso(x.despues);
      if (!r || r.id !== x.casoId) { res.yaNoEstan++; continue; }
      if (leer.caso(x.antes) || leer.gestiones(x.antes)) { res.chocan++; if (res.chocanLista.length < MAX_LISTA) res.chocanLista.push({ antes: x.antes, real: x.despues }); continue; }
      van.push({ x, r });
      res.gestiones += leer.gestiones(x.despues);
    }
    res.aRevertir = van.length;
    if (dryRun) return;
    // Sin nada que devolver no se marca como revertida: si después vuelve a haberlo, todavía se puede.
    if (!van.length) throw new StaError(409, 'No hay ningún caso para devolver: ya no están en la base, o su número anterior ya es de otro caso');
    const antesDe = _cuentas(db), renombrar = _renombrar(db), hoy = STA.ahora();
    const marcar = db.prepare('UPDATE sta_correcciones_casos SET revertidoAt = ? WHERE id = ?');
    for (const v of van) { renombrar(v.r, v.x.antes); marcar.run(hoy, v.x.id); }
    if (JSON.stringify(_cuentas(db)) !== JSON.stringify(antesDe)) throw new StaError(500, 'Las cuentas no cuadraron: no se revirtió nada');
    db.prepare('UPDATE sta_correcciones SET revertidaAt = ?, revertidaPor = ?, revertidos = ? WHERE id = ?').run(hoy, quienes(por), van.length, c.id);
    STA.marcarCompleta(db);
  })();
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '') + (dryRun ? plural(res.aRevertir, 'caso volvería', 'casos volverían') : plural(res.aRevertir, 'caso volvió', 'casos volvieron')) + ' a su número anterior'
    + (res.chocan ? `; ${plural(res.chocan, 'se queda', 'se quedan')} con el número real porque el anterior ya es de otro caso` : '')
    + (res.yaNoEstan ? `; ${plural(res.yaNoEstan, 'ya no está', 'ya no están')} en la base` : '');
  return res;
}

// Las correcciones hechas, de la más nueva a la más vieja.
function correcciones(db) {
  STA.asegurarTablas(db);
  return db.prepare('SELECT id, fecha, archivo, motivo, por, pedidos, corregidos, respaldo, revertidaAt, revertidaPor, revertidos FROM sta_correcciones WHERE campana = ? ORDER BY id DESC').all(CAMPANA);
}

// Cambiar la entidad de UN caso (Edwin, 29/12/2026): la base la trajo mal. Cambia solo ese dato, por una entidad que ya esté en la base; el número, las
// gestiones, las citas, la asesora y el Estado no se tocan. Se revisa antes y queda en el Historial; se devuelve igual, eligiendo la entidad de antes.
// Una carga no lo deshace: de un caso que ya existe solo actualiza el Estado (orlant-sta.js, cargar). Si se retira y una carga lo reactiva, ahí sí
// entra con los datos del archivo.
function corregirEntidad(db, { numero, entidad, motivo, dryRun, firma }) {
  STA.asegurarTablas(db);
  const k = typeof numero === 'string' ? STA.normClave(numero) : '', ent = typeof entidad === 'string' ? entidad.trim() : '', mot = typeof motivo === 'string' ? motivo.trim() : '';
  if (!k || k.length > 80) throw new StaError(400, 'Escribe el número de autorización');
  if (!ent) throw new StaError(400, 'Elige la entidad correcta');
  if (mot.length > 300) throw new StaError(400, 'El motivo es muy largo (máximo 300 caracteres)');
  if (!dryRun && !mot) throw new StaError(400, 'Escribe el motivo del cambio');
  let res;
  db.transaction(() => {
    const leer = _lector(db), r = leer.caso(STA.numeroVigente(db, k));
    if (!r || r.retiroId != null) throw new StaError(404, r ? 'Ese caso está retirado de la STA' : 'Ese número no está en la base: escríbelo completo, como aparece en la tabla');
    const entidades = new Set(db.prepare('SELECT datos FROM sta_casos WHERE campana = ? AND retiroId IS NULL').all(CAMPANA).map((x) => String(JSON.parse(x.datos)['Entidad'] || '')));
    if (!entidades.has(ent)) throw new StaError(400, 'Esa entidad no está en la base: elige una de la lista');
    const d = JSON.parse(r.datos), ficha = leer.ficha(r);
    if (ficha.entidad === ent) throw new StaError(409, `Ese caso ya tiene la entidad «${ent}»`);
    res = { dryRun: !!dryRun, numero: r.numero, antes: ficha.entidad, despues: ent, servicio: String(d['Servicio'] || ''), caso: ficha,
      firma: crypto.createHash('sha256').update(JSON.stringify([r.id, r.numero, r.datos, ent])).digest('hex') };
    if (dryRun) return;
    if (firma !== res.firma) throw new StaError(409, 'El caso cambió desde la revisión: no se cambió nada. Vuelve a revisar.');
    d['Entidad'] = ent;
    if (db.prepare('UPDATE sta_casos SET datos = ? WHERE id = ? AND retiroId IS NULL').run(JSON.stringify(d), r.id).changes !== 1) throw new StaError(409, 'La base cambió: no se cambió nada. Vuelve a revisar.');
  })();
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '') + `la entidad de ${res.numero} ${dryRun ? 'pasaría' : 'pasó'} de «${res.antes || '(vacía)'}» a «${ent}»`;
  return res;
}

module.exports = { corregirNumeros, revertirCorreccion, correcciones, corregirEntidad, motivoRechazo, MAX_PARES };
