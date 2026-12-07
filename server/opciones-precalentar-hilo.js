// opciones-precalentar-hilo.js — Precalentado de la cache de opciones en un hilo aparte (pedido del usuario,
// 07/12/2026): la primera apertura de ORLANT despues de un cambio de datos calculaba en el unico hilo del servidor
// `efectividad-agendamiento/opciones` (~1,6 s en produccion) y `salida/opciones` (~0,7 s), y mientras tanto nadie mas
// era atendido.
//
// Este archivo corre dentro de un Worker (worker_threads). Abre la MISMA base en SOLO LECTURA (no escribe nada, no
// corre migraciones: no carga db.js), registra `nombre_clave` igual que db.js, y calcula todas las opciones con las
// MISMAS funciones y claves que las rutas (tareas() de opciones-precalentar.js) dentro de UNA lectura: todas salen de
// la misma foto de la base, junto con su version de datos. El hilo principal las guarda solo si esa version sigue
// siendo la actual (cache-opciones.js, guardarOpciones). No toca STA: ninguna tarea lee sus tablas.
'use strict';
const { parentPort, workerData } = require('worker_threads');
const Database = require('better-sqlite3');
const { claveNombre } = require('./enlace-asesor');
const { tareas } = require('./opciones-precalentar');

const db = new Database(workerData.archivo, { readonly: true, fileMustExist: true, timeout: 5000 });
try {
  db.function('nombre_clave', { deterministic: true }, (s) => (s == null ? null : claveNombre(s)));
  const resultado = db.transaction(() => {
    const version = db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n;
    const pares = [];
    let errores = 0;
    for (const t of tareas(db)) {
      try {
        pares.push([t.clave, t.calcular()]);
      } catch (e) {
        errores++;
      }
    }
    return { firma: 'v' + version, pares, errores };
  })();
  parentPort.postMessage(resultado);
} finally {
  db.close();
}
