// cache-opciones.js — Fase 158: cache en memoria de las consultas de
// "opciones" de los dashboards (los valores de cada desplegable de filtro:
// meses, asesores, skills, sedes...). Esas consultas leen TODO el historial
// del cliente a proposito (un desplegable muestra todo lo cargado, no solo
// el mes elegido), tardan de 1 a 4 s con 12 meses y bloquean el unico hilo
// de Node; se piden cada vez que alguien abre una pestana.
//
// Clave: modulo + cliente (+ canal o permiso de ver asesores, segun la
// ruta) -- nunca se comparte una respuesta entre clientes ni entre quien
// ve asesores y quien no.
//
// Invalidacion (Fase 161): cualquier escritura de DATOS borra TODA la cache,
// sin depender de que cada ruta se acuerde de avisar. La firma es
// datos_version.n, que suben los triggers de cada tabla de datos (ver
// asegurarDatosVersion en db.js): cargar, eliminar, deshacer, borrado por
// rango, remapeo de skills o un script en otra conexion. Iniciar sesion
// (users), la auditoria (historial) y cerrar sesion (tokens_revocados) ya no
// la vacian.
//
// Respaldo (una base sin datos_version, p. ej. una en memoria de las
// pruebas): la firma de la Fase 158, con dos contadores de SQLite:
//   - total_changes(): sube con cada fila insertada, cambiada o borrada por
//     ESTA conexion (cargar, eliminar, deshacer, borrado por rango, remapeo,
//     y cualquier ruta de escritura futura);
//   - PRAGMA data_version: cambia cuando OTRA conexion confirma cambios (un
//     script aparte contra la misma base).
// Si la firma cambio, se vacia la cache y se vuelve a calcular. Las
// escrituras de la plataforma son pocas (cargas, inicios de sesion), asi
// que la cache casi siempre acierta, y cuando no, el costo es el de antes.
'use strict';

const MAX_ENTRADAS = 1000; // tope de memoria: al pasarlo se vacia entera

const porDb = new WeakMap();

function estadoDe(db) {
  let e = porDb.get(db);
  if (!e) {
    let stmtVersion = null;
    try {
      stmtVersion = db.prepare('SELECT n FROM datos_version WHERE id = 1');
    } catch (_) {
      /* sin datos_version: firma de respaldo */
    }
    e = { entradas: new Map(), firma: null, stmtVersion, stmtCambios: db.prepare('SELECT total_changes() AS n') };
    porDb.set(db, e);
  }
  return e;
}

function firmaActual(db, e) {
  if (e.stmtVersion) return 'v' + e.stmtVersion.get().n;
  return db.pragma('data_version', { simple: true }) + ':' + e.stmtCambios.get().n;
}

// Devuelve una COPIA del valor guardado para `clave`, o lo calcula con
// `calcular()` si no esta o si la base cambio desde que se guardo.
function opcionesConCache(db, clave, calcular) {
  const e = estadoDe(db);
  const firma = firmaActual(db, e);
  if (firma !== e.firma) {
    e.entradas.clear();
    e.firma = firma;
  }
  if (!e.entradas.has(clave)) {
    if (e.entradas.size >= MAX_ENTRADAS) e.entradas.clear();
    e.entradas.set(clave, calcular());
  }
  const valor = e.entradas.get(clave);
  // Un texto no se puede modificar: se devuelve tal cual (copiar los 1,8 MB del ORLANT nuevo no protegeria nada).
  return typeof valor === 'string' ? valor : structuredClone(valor);
}

// Precalentado en un hilo aparte (07/12/2026): guarda resultados calculados FUERA de este hilo
// (opciones-precalentar-hilo.js, con una conexion de solo lectura) solo si la firma de los datos
// sigue siendo la misma con la que se calcularon; si cambio algo mientras tanto, no guarda nada.
// Una clave que ya calculo una ruta se deja como esta. Devuelve cuantas guardo.
function guardarOpciones(db, firma, pares) {
  const e = estadoDe(db);
  const actual = firmaActual(db, e);
  if (actual !== firma) return 0;
  if (e.firma !== actual) {
    e.entradas.clear();
    e.firma = actual;
  }
  let n = 0;
  for (const [clave, valor] of pares) {
    if (e.entradas.has(clave)) continue;
    if (e.entradas.size >= MAX_ENTRADAS) break;
    e.entradas.set(clave, valor);
    n++;
  }
  return n;
}

// Lo guardado para `clave` con los datos de ahora, SIN calcular nada: undefined si no esta (v1.359.3, 15/12/2026: la
// ruta del ORLANT nuevo lo mira antes de decidir si espera lo que trae el hilo aparte o lo arma ella).
function opcionGuardada(db, clave) {
  const e = estadoDe(db);
  const firma = firmaActual(db, e);
  if (firma !== e.firma) {
    e.entradas.clear();
    e.firma = firma;
  }
  if (!e.entradas.has(clave)) return undefined;
  const valor = e.entradas.get(clave);
  return typeof valor === 'string' ? valor : structuredClone(valor);
}

// Fase 161: la misma firma la usa la cache de respuestas de datos
// (cache-datos.js), asi las dos se invalidan juntas.
function firmaDatos(db) {
  return firmaActual(db, estadoDe(db));
}

// Fase 294: cuantas entradas hay (solo lo usan las pruebas del precalentado).
function tamanoCache(db) {
  return estadoDe(db).entradas.size;
}

module.exports = { opcionesConCache, opcionGuardada, firmaDatos, tamanoCache, guardarOpciones };
