// cache-datos.js — Fase 161: cache en memoria de las respuestas de datos de
// los dashboards (resumenes, por mes, detalle...). Mismo criterio que
// cache-opciones.js: se vacia entera cuando cambian DATOS (firma
// datos_version, ver asegurarDatosVersion en db.js), nunca con un inicio de
// sesion.
//
// Clave: ruta + filtros (la query, con las claves ordenadas) + QUIEN pide:
// id, rol, permisos, version del token y si esta activo. La cache es por
// usuario: todo lo que cambie la respuesta segun quien la pide (rol, ver
// asesores, ver telefono, acceso a campanas...) queda cubierto sin tener que
// enumerarlo, y si a alguien le cambian los permisos, cambia su clave.
//
// Solo GET, solo las rutas de la lista y solo respuestas 200. Sin sesion
// vigente, usuario suspendido o con cambio de clave pendiente, no se toca la
// cache: la ruta responde como siempre (401/403). Se guarda el JSON ya
// serializado (no hay que copiarlo), con un tope por respuesta, de entradas
// y (Fase 162) de memoria total: CACHE_DATOS_MAX_MB, 64 por defecto. Al pasar
// el tope total salen las entradas mas viejas (el Map guarda el orden de
// llegada). Los bytes se cuentan como el largo del JSON, igual que el tope
// por respuesta.
'use strict';

const { firmaDatos } = require('./cache-opciones');
const { selloCorridas } = require('./ultima-actualizacion');

// Rutas de datos (relativas a /api). No entran: opciones (tienen su cache),
// cargas, plantillas, metas, monitoreos, umbrales ni nada de administracion.
const RUTAS = [
  /^\/calidad\/agendas\/(especialidad|linea|mensual|ranking)$/,
  /^\/calidad\/efectividad-agendamiento\/ranking$/,
  /^\/calidad\/efectividad-citas\/mensual$/,
  /^\/calidad\/encuestas\/(resumen|fcr|comentarios)$/,
  /^\/calidad\/inasistencia\/(especialidad|mensual)$/,
  /^\/calidad\/llamadas-salida\/(resumen|por-mes|detalle)$/,
  /^\/calidad\/llamadas-unicas\/(resumen|por-mes)$/,
  /^\/calidad\/nivel-servicio\/diario$/,
  /^\/calidad\/salida\/mensual$/,
  /^\/calidad\/tipificacion\/(por-tipo|resumen-salida|totales)$/, // Fase 267: totales
  /^\/calidad\/trafico\/whatsapp$/,
  /^\/calidad\/whatsapp-tiempos\/(rangos|resumen)$/,
  /^\/calidad\/calidad-resumen\/mensual$/, // Fase 172
  /^\/calidad\/total-trafico\/mensual$/, // Lentitud (pedido del usuario, 04/12/2026, punto 7): Total tráfico
  // Lentitud 07/12/2026: «Última actualización» (la espera el primer dibujo del tablero) leía 24 tablas y ordenaba todas
  // las filas del cliente en cada apertura. Sus 24 tablas tienen disparadores de datos_version (prueba lentitud3-07dic).
  /^\/dashboard\/ultima-actualizacion$/,
];
const MAX_ENTRADAS = 2000;
const MAX_BYTES_RESPUESTA = 2 * 1024 * 1024;
const MAX_BYTES_TOTAL = 64 * 1024 * 1024;

function topeTotal() {
  const mb = Number(process.env.CACHE_DATOS_MAX_MB);
  return mb > 0 ? Math.floor(mb * 1024 * 1024) : MAX_BYTES_TOTAL;
}

function claveDe(ruta, query, actor) {
  const q = Object.keys(query || {}).sort().map((k) => [k, query[k]]);
  const quien = actor.isMasterAdmin
    ? ['master']
    : [actor.id, actor.rol, actor.token_version, actor.active, JSON.stringify(actor.perms || {})];
  return JSON.stringify([ruta, q, quien]);
}

function crearCacheDatos(db, { actorDeLaPeticion, maxBytesTotal = topeTotal() }) {
  const entradas = new Map();
  let bytes = 0;
  let firma = null;
  function vaciar() {
    entradas.clear();
    bytes = 0;
  }
  function guardar(clave, texto) {
    if (texto.length > maxBytesTotal) return;
    if (entradas.has(clave)) {
      bytes -= entradas.get(clave).length;
      entradas.delete(clave);
    }
    if (entradas.size >= MAX_ENTRADAS) vaciar();
    for (const [k, v] of entradas) {
      if (bytes + texto.length <= maxBytesTotal) break;
      entradas.delete(k);
      bytes -= v.length;
    }
    entradas.set(clave, texto);
    bytes += texto.length;
  }
  function cacheDatos(req, res, next) {
    if (req.method !== 'GET' || !RUTAS.some((r) => r.test(req.path))) return next();
    const actor = actorDeLaPeticion(req);
    if (!actor || (!actor.isMasterAdmin && (!actor.active || actor.debe_cambiar_password))) return next();
    const actual = firmaDatos(db);
    if (actual !== firma) {
      vaciar();
      firma = actual;
    }
    // 21/12/2026: «Consultado: … sin datos nuevos» cambia con una corrida que no toca los datos: va en la clave.
    const clave = claveDe(req.path, req.query, actor) + (req.path === '/dashboard/ultima-actualizacion' ? selloCorridas(db) : '');
    const guardada = entradas.get(clave);
    if (guardada !== undefined) {
      // Mismo encabezado que pone routes/calidad.js a todo /calidad.
      res.set('Cache-Control', 'no-store');
      return res.type('application/json').send(guardada);
    }
    const json = res.json.bind(res);
    res.json = (cuerpo) => {
      if (res.statusCode === 200 && firmaDatos(db) === firma) {
        const texto = JSON.stringify(cuerpo);
        if (texto !== undefined && texto.length <= MAX_BYTES_RESPUESTA) guardar(clave, texto);
      }
      return json(cuerpo);
    };
    next();
  }
  cacheDatos.limpiar = vaciar;
  cacheDatos.tamano = () => entradas.size;
  cacheDatos.bytes = () => bytes;
  return cacheDatos;
}

module.exports = { crearCacheDatos, RUTAS, claveDe, MAX_BYTES_TOTAL };
