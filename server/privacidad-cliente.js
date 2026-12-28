// privacidad-cliente.js — Fase 287 (revision del 07/11, hallazgo #5): lo que recibe una
// cuenta de cliente (rol CLIENTES_DASH) y, desde el 24/12/2026, una de SISTEMAS (abajo).
//  - Monitoreos de Calidad: NUNCA el evaluador, las observaciones ni los textos libres
//    del equipo (motivo, causa, estrategia, tipificación del sistema). Desde el 16/12/2026
//    esos textos pueden traer el documento o el teléfono del paciente (ya no se rechazan al
//    guardar, salvo en SURA), así que este filtro es lo que los separa del cliente (en el «ORLANT nuevo», el
//    suyo: _monitoreoNuevo, orlant-nuevo.js). Por eso `extras` sale por una lista cerrada
//    (EXTRAS_PARA_CLIENTE): un campo nuevo queda oculto hasta que alguien lo agregue ahí a
//    propósito. El telefono ya no llegaba (Fase 151).
//  - En las campañas con asesorOcultoCliente (registro de clientes: Aurora y HLM),
//    tampoco el nombre del asesor en ninguna respuesta: se cambia por "Asesor 1, 2..."
//    (orden alfabetico del nombre real dentro de cada respuesta), asi los conteos por
//    asesor siguen cuadrando sin decir quien es.
//
// SISTEMAS (pedido del usuario, 24/12/2026): consulta los tableros de los clientes que se le marquen, pero las observaciones
// de un monitoreo y las de «Errores» son texto libre y pueden traer datos de un paciente. No le llega ninguno de los textos
// que tampoco le llegan al cliente en un monitoreo (monitoreoSinTextos) ni los de «Errores»: la observación y el plan de
// acción (erroresSinTextos; el cliente sí los ve: son sus pacientes). Los nombres del asesor y del evaluador, sí.
// Los demás roles internos y el administrador reciben todo, como siempre.
'use strict';

const clientesRegistro = require('./clientes-registro');

function esCuentaCliente(actor) {
  return !!actor && !actor.isMasterAdmin && actor.rol === 'CLIENTES_DASH';
}

// ¿A este actor no le llegan los textos libres de Calidad ni de «Errores»? Va por el rol, aunque la cuenta tenga más permisos.
function sinTextosLibres(actor) {
  return !!actor && !actor.isMasterAdmin && actor.rol === 'SISTEMAS';
}

// ¿A este actor hay que esconderle los nombres de asesor de esta campaña?
// `modulo` (Fase 317, opcional): si la campaña lo tiene en asesorVisibleClienteModulos
// (registro de clientes), en ESE modulo el cliente ve los nombres reales.
function ocultaAsesores(db, actor, campana, modulo) {
  if (!esCuentaCliente(actor) || !clientesRegistro.asesorOcultoCliente(db, campana)) return false;
  return !(modulo && clientesRegistro.asesorVisibleClienteEnModulo(db, campana, modulo));
}

// Mapa nombre real -> "Asesor N" (alfabetico, sin distinguir mayusculas ni espacios).
function seudonimos(nombres) {
  const clave = (n) => String(n == null ? '' : n).trim().toLowerCase();
  const distintos = [...new Set((nombres || []).map(clave).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const porClave = new Map(distintos.map((c, i) => [c, 'Asesor ' + (i + 1)]));
  return (n) => porClave.get(clave(n)) || '';
}

// Campos propios de la plantilla (calidad-campos.js) que sí ve el cliente: los que pinta su detalle del monitoreo
// (caDetalleHtml, calidad-analisis.js). Nunca un texto libre del equipo ni la cédula (aunque vaya enmascarada, Fase 322).
const EXTRAS_PARA_CLIENTE = ['placa', 'tipoLlamada', 'idAgente'];

// Un monitoreo sin los textos libres del equipo: ni la observación ni los campos de la plantilla que no estén en la lista.
function monitoreoSinTextos(m) {
  const out = { ...m };
  delete out.observaciones;
  if (out.extras && typeof out.extras === 'object') {
    out.extras = Object.fromEntries(EXTRAS_PARA_CLIENTE.filter((k) => m.extras[k] !== undefined).map((k) => [k, m.extras[k]]));
  }
  return out;
}

// Lista de monitoreos (ya sin telefono) para una cuenta de cliente.
function monitoreosParaCliente(lista, ocultarAsesor) {
  const alias = ocultarAsesor ? seudonimos(lista.map((m) => m.asesor)) : null;
  return lista.map((m) => {
    const out = monitoreoSinTextos(m);
    delete out.evaluador;
    delete out.evaluadorUserId;
    if (alias) { out.asesor = alias(m.asesor); out.asesorUserId = null; }
    return out;
  });
}

// «Errores» (errores.resumen) sin la observación de cada registro ni el plan de acción. `sinTextos` le dice a la pantalla que
// no pinte la columna ni «Sin plan de acción»: no es que falten.
function erroresSinTextos(r) {
  const porAsesor = Object.fromEntries(Object.entries(r.porAsesor || {}).map(([mes, lista]) => [mes, lista.map((a) => ({
    ...a, registros: (a.registros || []).map(({ observacion, ...f }) => f),
  }))]));
  return { ...r, porAsesor, planes: {}, sinTextos: true };
}

module.exports = { esCuentaCliente, sinTextosLibres, ocultaAsesores, seudonimos, monitoreoSinTextos, monitoreosParaCliente, erroresSinTextos, EXTRAS_PARA_CLIENTE };
