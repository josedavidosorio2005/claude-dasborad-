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
//
// v1.359.3 (15/12/2026): las tareas `primero` (el ORLANT nuevo, que la ruta espera justo despues de un deploy) van al
// principio de la lista y cada una se manda apenas esta, en un mensaje aparte ({ firma, parcial: true, pares,
// fallidas }), de la MISMA lectura; si falla, se avisa igual (fallidas) para que quien la espera la arme sin esperar al
// final. El mensaje final trae las demas, como antes.
'use strict';
const { parentPort, workerData } = require('worker_threads');
const Database = require('better-sqlite3');
const { claveNombre } = require('./enlace-asesor');
const { tareas } = require('./opciones-precalentar');

// v1.371.2 (17/12/2026): `omitir` = { firma, claves }: lo que ya se cargó del disco (orlant-nuevo-disco.js) no se arma otra vez,
// solo si los datos siguen siendo los mismos.
const omitir = workerData.omitir || { claves: [] };

const db = new Database(workerData.archivo, { readonly: true, fileMustExist: true, timeout: 5000 });
try {
  db.function('nombre_clave', { deterministic: true }, (s) => (s == null ? null : claveNombre(s)));
  const resultado = db.transaction(() => {
    const firma = 'v' + db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n;
    const pares = [];
    let errores = 0;
    for (const t of tareas(db)) {
      if (omitir.firma === firma && omitir.claves.includes(t.clave)) continue;
      let par = null;
      try {
        par = [t.clave, t.calcular()];
      } catch (e) {
        errores++;
      }
      if (t.primero) parentPort.postMessage({ firma, parcial: true, pares: par ? [par] : [], fallidas: par ? [] : [t.clave] });
      else if (par) pares.push(par);
    }
    return { firma, pares, errores };
  })();
  parentPort.postMessage(resultado);
} finally {
  db.close();
}
