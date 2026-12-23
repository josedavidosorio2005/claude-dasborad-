// opciones-precalentar.js — Fase 294 (revision del 07/11, hallazgo #7): al arrancar el
// servidor (despues de cada deploy) la cache de "opciones" (cache-opciones.js) esta
// vacia, y la primera persona que abre un tablero espera a que se calculen TODAS sus
// opciones una tras otra en el unico hilo de Node (ORLANT: ~4 s; la segunda vez,
// 0,5 s). Aqui se llena esa cache EN SEGUNDO PLANO al arrancar, con las MISMAS
// funciones y las MISMAS claves de cada ruta (routes/*.js: JSON.stringify([...])), asi
// que ningun resultado cambia: solo se calcula antes.
//
// No bloquea el arranque ni /api/health: empieza unos segundos despues de escuchar y
// calcula UNA consulta por turno del event loop (setTimeout entre cada una), para que
// los pedidos que lleguen se atiendan entre consulta y consulta. Si una falla, se
// registra y se sigue con la siguiente. Si los datos cambian mientras tanto, la cache
// se vacia sola (firma de datos_version) como siempre.
'use strict';

const { opcionesConCache } = require('./cache-opciones');

// Cada entrada: la clave EXACTA de su ruta y la misma funcion que la ruta.
// (La prueba fase294 comprueba que, ya precalentado, llamar cada ruta no agrega claves.)
function tareasDe(db, campana) {
  const m = (archivo) => require('./' + archivo);
  const t = [];
  const add = (partes, calcular) => t.push({ clave: JSON.stringify(partes), calcular });
  add(['agendas', campana], () => m('agendas').agendasOpciones(db, campana));
  add(['agendas-usuaria', campana], () => m('agendas-usuaria').agendasUsuariaOpciones(db, campana));
  add(['calidad-resumen', campana], () => m('calidad-resumen').calidadResumenOpciones(db, campana));
  add(['efectividad-agendamiento', campana], () => m('efectividad-agendamiento').efectividadAgendamientoOpciones(db, campana));
  add(['efectividad-citas', campana], () => m('efectividad-citas').efectividadCitasOpciones(db, campana));
  add(['flujo-hora', campana], () => m('flujo-hora').flujoHoraOpciones(db, campana));
  add(['inasistencia', campana], () => m('inasistencia').inasistenciaOpciones(db, campana));
  add(['salida', campana], () => m('salida').salidaOpciones(db, campana));
  add(['tipificacion-meses', campana], () => m('tipificaciones').tipificacionesMeses(db, campana));
  for (const canal of m('tipificaciones').CANALES) {
    add(['tipificacion', campana, canal], () => m('tipificaciones').tipificacionesOpciones(db, campana, canal));
  }
  add(['whatsapp-tiempos', campana], () => m('whatsapp-tiempos').whatsappTiemposOpciones(db, campana));
  // Estas 3 dependen de si quien mira ve los nombres de asesor (puedeVerAsesores): las 2 variantes.
  for (const incluirAgentes of [true, false]) {
    add(['encuestas', campana, incluirAgentes], () => m('encuestas').encuestasOpciones(db, campana, { incluirAgentes }));
    add(['llamadas-salida', campana, incluirAgentes], () => m('llamadas-salida').llamadasSalidaOpciones(db, campana, { incluirAgentes }));
    add(['llamadas-unicas', campana, incluirAgentes], () => m('llamadas-unicas').llamadasUnicasOpciones(db, campana, { incluirAgentes }));
  }
  // ORLANT nuevo (15/12/2026): la respuesta entera de GET /orlant/nuevo/datos, ya en texto, con la clave y la funcion de la
  // ruta (orlant-nuevo.js, datosConCache). Solo las campanas con ficha (tablero-campanas.js: ORLANT, Infondo, Bivett y Aurora).
  // `primero` (v1.359.3): va antes que todas las demas y el hilo aparte la entrega apenas la tiene (la ruta la espera).
  if (m('tablero-campanas').tiene(campana)) {
    const ON = m('orlant-nuevo');
    // Un piloto que solo ve el administrador no se le adelanta a lo que ven los clientes.
    t.push({ clave: ON.claveDatos(campana), calcular: () => ON.datosTexto(db, campana), primero: !m('tablero-campanas').ficha(campana).soloAdmin });
  }
  return t;
}

// Todas las tareas: los clientes del registro, en su orden (ORLANT primero). Las marcadas `primero` (el ORLANT nuevo) van
// adelante de todas (v1.359.3); las demas, en el orden de siempre.
function tareas(db) {
  const clientes = require('./clientes-registro').leerRegistro(db).map((c) => c.nombre);
  const todas = clientes.flatMap((c) => tareasDe(db, c));
  return todas.filter((x) => x.primero).concat(todas.filter((x) => !x.primero));
}

// Corre una tarea (sincronica). Devuelve los ms o null si fallo.
function correr(db, tarea, avisar) {
  const t0 = Date.now();
  try {
    opcionesConCache(db, tarea.clave, tarea.calcular);
    return Date.now() - t0;
  } catch (e) {
    if (avisar) avisar(tarea.clave, e);
    return null;
  }
}

// Todas de una vez (para las pruebas).
function precalentarYa(db) {
  const lista = tareas(db);
  lista.forEach((t) => correr(db, t));
  return lista.length;
}

// En segundo plano: espera `demoraMs` y luego una tarea por turno, con `pausaMs`
// entre una y otra. Devuelve una funcion para cancelarlo (cierre del servidor).
// `lista` solo para las pruebas (por defecto, tareas(db) al momento de empezar).
function precalentarEnSegundoPlano(db, { demoraMs = 3000, pausaMs = 20, log = console, lista: listaFija = null } = {}) {
  let cancelado = false;
  let timer = null;
  const programar = (fn, ms) => { timer = setTimeout(fn, ms); if (timer.unref) timer.unref(); };
  programar(() => {
    let lista;
    try { lista = listaFija || tareas(db); } catch (e) { log.error('[precalentar] no se pudo armar la lista:', e.message); return; }
    const t0 = Date.now();
    let i = 0, errores = 0;
    const siguiente = () => {
      if (cancelado) return;
      if (i >= lista.length) {
        log.log(`[precalentar] cache de opciones lista: ${lista.length} consultas en ${Date.now() - t0} ms${errores ? ', ' + errores + ' con error' : ''}.`);
        return;
      }
      correr(db, lista[i++], (clave, e) => { errores++; log.error('[precalentar] ' + clave + ': ' + e.message); });
      programar(siguiente, pausaMs);
    };
    siguiente();
  }, demoraMs);
  return () => { cancelado = true; if (timer) clearTimeout(timer); };
}

// Pedido del usuario (07/12/2026): precalentar SOLO cuando haga falta (despues del arranque y despues de cada cambio
// de datos, como una carga de Wolkvox o de Excel) y sin bloquear a nadie. La firma de datos (datos_version) sube con
// cualquier escritura de datos y vacia la cache de opciones; STA y el Inventario no la suben, asi que no lo disparan.
// Cada `cadaMs` se mira la firma (una lectura de una fila). Si cambio desde el ultimo precalentado y lleva `quietoMs`
// sin cambiar (una carga escribe en rafagas), se calcula en un hilo aparte (opciones-precalentar-hilo.js, solo
// lectura) y se guarda con guardarOpciones, que no guarda nada si los datos cambiaron mientras tanto (entonces se
// vuelve a intentar cuando se queden quietos). Uno a la vez. Al arrancar corre a los `demoraMs` (500 ms desde la
// v1.359.3: el hilo no frena a nadie; antes, 3 s). Si el hilo falla, se registra y no se reintenta hasta el siguiente
// cambio de datos. Una base en memoria (sin archivo) no puede abrirse desde otro hilo: ahi se usa el precalentado de
// antes, en este hilo, solo al arrancar (a los 3 s).
// `crearHilo` solo para las pruebas. Devuelve una funcion para cancelarlo (cierre del servidor).
//
// Arranque (v1.359.3, 15/12/2026, pedido del usuario): justo despues de un deploy la cache esta vacia, y la primera
// apertura del ORLANT nuevo la armaba en el hilo principal (8,2 s el 15/12; mientras tanto el servidor no atendia a
// nadie). Ahora:
//   - el hilo arma primero las tareas `primero` (el ORLANT nuevo) y las manda apenas las tiene, en un mensaje aparte
//     (`parcial`) que se guarda enseguida; el resto llega al final, como antes;
//   - la ruta, si no la encuentra en la cache, la pide con esperarDelHilo. Si el hilo la va a traer (esta armando con los
//     datos de ahora, o le toca empezar, como al arrancar), espera sin frenar a nadie. Si no (un cambio de datos reciente
//     que todavia no se queda quieto, sin hilo, o si falla), recibe null y la arma como antes.
//
// Copia en el disco (17/12/2026, orlant-nuevo-disco.js; `disco`, lo pasa server.js): con el disco frío, el hilo tardaba ~10 s
// en armar el ORLANT nuevo. Al arrancar se carga la copia que dejó el proceso anterior, si los datos y el código no
// cambiaron, y el hilo ya no lo arma. Se lee en segundo plano: quien abra el tablero espera esa lectura (tope `discoMs`) y,
// si la copia no sirve, sigue como antes. Cada vez que el hilo lo arma, se guarda para el próximo arranque.
let activo = null; // el programador en marcha (server.js arranca uno): esperarDelHilo le pide las claves

function precalentarCuandoHagaFalta(db, { archivo = db.name, demoraMs, cadaMs = 5000, quietoMs = 15000, log = console, crearHilo = null, disco = null, discoMs = 5000 } = {}) {
  if (!crearHilo && (!archivo || archivo === ':memory:' || db.memory)) return precalentarEnSegundoPlano(db, { demoraMs: demoraMs == null ? 3000 : demoraMs, log });
  if (demoraMs == null) demoraMs = 500;
  const path = require('path');
  const { firmaDatos, guardarOpciones, opcionGuardada } = require('./cache-opciones');
  const nuevoHilo = crearHilo || ((datos) => new (require('worker_threads').Worker)(path.join(__dirname, 'opciones-precalentar-hilo.js'), { workerData: datos }));
  let cancelado = false;
  let hilo = null;
  let hiloFirma = null; // con que datos se lanzo el hilo en marcha
  let entregadas = new Set(); // claves que ya mando el hilo en marcha
  let hecha = null; // firma ya precalentada (o que fallo: no se reintenta hasta que cambie)
  let vista = null;
  let vistaDesde = -Infinity; // al arrancar no se espera a que se quede quieta
  let intervalo = null;
  let cargando = null; // la lectura de la copia del disco, mientras dura
  let deDisco = null; // con qué datos se cargó esa copia: el hilo no la vuelve a armar
  const esperas = new Map(); // clave -> funciones que esperan su valor (o null)

  const soltar = (clave, valor) => {
    const fns = esperas.get(clave);
    if (!fns) return;
    esperas.delete(clave);
    for (const fn of fns) fn(valor);
  };
  const soltarTodas = () => { for (const clave of [...esperas.keys()]) soltar(clave, null); };

  const lanzar = (firmaInicio) => {
    const t0 = Date.now();
    let fin = false;
    let guardadas = 0;
    let recibidas = 0;
    // Al terminar, bien o mal, quien siga esperando recibe null y la arma el.
    const terminar = () => { fin = true; hilo = null; hiloFirma = null; soltarTodas(); };
    try {
      hilo = nuevoHilo(disco && deDisco === firmaInicio ? { archivo, omitir: { firma: deDisco, claves: [disco.clave] } } : { archivo });
      if (hilo.unref) hilo.unref();
    } catch (e) {
      hecha = firmaInicio;
      hilo = null;
      log.error('[precalentar] no se pudo crear el hilo: ' + e.message);
      return;
    }
    hiloFirma = firmaInicio;
    entregadas = new Set();
    hilo.on('message', (r) => {
      if (fin || cancelado || !r) return; // cancelado: el servidor se esta cerrando, ya no se toca la base
      const pares = r.pares || [];
      guardadas += guardarOpciones(db, r.firma, pares);
      recibidas += pares.length;
      const paraDisco = disco && pares.find(([clave]) => clave === disco.clave);
      if (paraDisco) disco.guardar(r.firma, paraDisco[1]);
      // Quien esperaba una de estas claves recibe lo guardado; si no se guardo (los datos cambiaron mientras tanto) o si
      // fallo en el hilo, null: la arma el.
      for (const [clave] of pares) {
        entregadas.add(clave);
        if (esperas.has(clave)) {
          const v = opcionGuardada(db, clave);
          soltar(clave, v === undefined ? null : v);
        }
      }
      for (const clave of r.fallidas || []) {
        entregadas.add(clave);
        soltar(clave, null);
      }
      if (r.parcial) return; // falta el resto
      if (r.firma === firmaDatos(db)) hecha = r.firma; // si cambio mientras tanto, se repite cuando se quede quieta
      log.log(`[precalentar] hilo aparte: ${guardadas} de ${recibidas} opciones guardadas en ${Date.now() - t0} ms${r.errores ? ', ' + r.errores + ' con error' : ''}${guardadas ? '' : ' (los datos cambiaron mientras tanto o ya estaban)'}.`);
      terminar();
    });
    hilo.once('error', (e) => {
      if (fin) return;
      hecha = firmaInicio;
      log.error('[precalentar] el hilo fallo: ' + e.message);
      terminar();
    });
    hilo.once('exit', () => { if (!fin) { if (hecha !== firmaInicio) hecha = firmaInicio; terminar(); } });
  };

  const revisar = () => {
    if (cancelado || hilo || cargando) return;
    let firma;
    try { firma = firmaDatos(db); } catch (e) { return; }
    const ahora = Date.now();
    if (firma !== vista) {
      // Al arrancar (vista === null) no se espera; despues de un cambio, se espera a que se quede quieta.
      if (vista !== null) vistaDesde = ahora;
      vista = firma;
    }
    if (firma !== hecha && ahora - vistaDesde >= quietoMs) lanzar(firma);
  };

  // Lo que pide esperarDelHilo. Nunca rechaza: null si el hilo no la va a traer.
  const esperar = (clave, timeoutMs) => new Promise((ok) => {
    if (cancelado) return ok(null);
    // Recien arrancado: primero la copia del disco; si no sirve, el hilo.
    if (cargando) {
      return cargando.then(() => {
        const v = cancelado ? null : opcionGuardada(db, clave);
        ok(v === undefined ? esperar(clave, timeoutMs) : v);
      });
    }
    if (!hilo) revisar(); // si al hilo le toca empezar (al arrancar), empieza ya, sin esperar la demora
    let firma;
    try { firma = firmaDatos(db); } catch (e) { return ok(null); }
    if (!hilo || hiloFirma !== firma || entregadas.has(clave)) return ok(null);
    let listo = false;
    let tm = null;
    const fin = (v) => {
      if (listo) return;
      listo = true;
      clearTimeout(tm);
      const fns = esperas.get(clave);
      if (fns) {
        fns.delete(fin);
        if (!fns.size) esperas.delete(clave);
      }
      ok(v);
    };
    tm = setTimeout(() => fin(null), timeoutMs); // un hilo trabado no deja a nadie esperando para siempre
    if (tm.unref) tm.unref();
    if (!esperas.has(clave)) esperas.set(clave, new Set());
    esperas.get(clave).add(fin);
  });

  const yo = { db, esperar };
  activo = yo;
  if (disco) {
    let tope = null;
    const lectura = disco.leer().then((c) => {
      if (cancelado || !c) return;
      guardarOpciones(db, c.firma, [[disco.clave, c.texto]]); // no guarda nada si los datos ya cambiaron
      deDisco = c.firma;
    }).catch((e) => log.error('[precalentar] no se pudo cargar la copia del disco: ' + e.message));
    cargando = Promise.race([lectura, new Promise((ok) => { tope = setTimeout(ok, discoMs); if (tope.unref) tope.unref(); })])
      .then(() => { clearTimeout(tope); cargando = null; });
  }
  const inicio = setTimeout(async () => {
    if (cargando) await cargando;
    if (cancelado) return;
    revisar();
    intervalo = setInterval(revisar, cadaMs);
    if (intervalo.unref) intervalo.unref();
  }, demoraMs);
  if (inicio.unref) inicio.unref();
  return () => {
    cancelado = true;
    if (activo === yo) activo = null;
    clearTimeout(inicio);
    if (intervalo) clearInterval(intervalo);
    if (hilo && hilo.terminate) hilo.terminate().catch(() => {});
    soltarTodas();
  };
}

// La opcion `clave` que trae el hilo aparte, sin armarla en el hilo principal (v1.359.3). Resuelve con el valor, o con null
// si no hay programador (pruebas, base en memoria) o si el hilo no la va a traer: entonces quien la pide la arma como antes.
// Nunca rechaza. `timeoutMs`: el tope por si el hilo se traba.
function esperarDelHilo(db, clave, { timeoutMs = 30000 } = {}) {
  if (!activo || activo.db !== db) return Promise.resolve(null);
  return activo.esperar(clave, timeoutMs);
}

module.exports = { tareas, tareasDe, precalentarYa, precalentarEnSegundoPlano, precalentarCuandoHagaFalta, esperarDelHilo };
