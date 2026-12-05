// errores-proceso.js — Qué hace el servidor con un error que nadie capturó (decisión del usuario, 05/12/2026).
//
// - Promesa rechazada sin capturar (`unhandledRejection`): se anota con detalle y el servidor SIGUE. Sin este
//   manejador, Node 24 trata el rechazo como una excepción y cierra el proceso, cortando a todos los usuarios.
// - Excepción sin capturar (`uncaughtException`): se anota con detalle y el proceso sale con código 1 (lo mismo que
//   ya hacía Node), para que Docker lo levante otra vez (`restart: unless-stopped`, deploy/docker-compose.prod.yml).
//
// Solo lo instala start() (server.js), al arrancar el servidor de verdad; cargar la app en las pruebas no lo instala.
'use strict';

const util = require('util');

// Error: nombre, mensaje, pila y propiedades propias (code, cause, ...). Otra cosa (texto, objeto): su representación.
function detalle(x) {
  try {
    return util.inspect(x, { depth: 4, breakLength: Infinity });
  } catch (e) {
    return '(no se pudo mostrar el error: ' + (e && e.name ? String(e.name).slice(0, 60) : 'error') + ')';
  }
}

function instalarManejadoresProceso(opciones = {}) {
  const proc = opciones.proc || process;
  const log = opciones.log || ((...partes) => console.error(...partes));
  const salir = opciones.salir || ((codigo) => process.exit(codigo));
  if (proc.__manejadoresInconexion) return proc.__manejadoresInconexion; // una sola vez por proceso

  const alRechazo = (razon) => {
    log('[proceso] Promesa rechazada sin capturar; el servidor sigue:', detalle(razon));
  };
  const alExcepcion = (err, origen) => {
    try {
      log('[proceso] Excepción sin capturar (' + (origen || 'uncaughtException') +
        '); el proceso sale con código 1 para que Docker lo reinicie:', detalle(err));
    } finally {
      salir(1);
    }
  };
  proc.on('unhandledRejection', alRechazo);
  proc.on('uncaughtException', alExcepcion);
  proc.__manejadoresInconexion = { alRechazo, alExcepcion };
  return proc.__manejadoresInconexion;
}

module.exports = { instalarManejadoresProceso, detalle };
