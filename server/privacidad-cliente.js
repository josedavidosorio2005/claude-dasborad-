// privacidad-cliente.js — Fase 287 (revision del 07/11, hallazgo #5): lo que recibe una
// cuenta de cliente (rol CLIENTES_DASH).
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
// Los roles internos y el administrador reciben todo, como siempre.
'use strict';

const clientesRegistro = require('./clientes-registro');

function esCuentaCliente(actor) {
  return !!actor && !actor.isMasterAdmin && actor.rol === 'CLIENTES_DASH';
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

// Lista de monitoreos (ya sin telefono) para una cuenta de cliente.
function monitoreosParaCliente(lista, ocultarAsesor) {
  const alias = ocultarAsesor ? seudonimos(lista.map((m) => m.asesor)) : null;
  return lista.map((m) => {
    const out = { ...m };
    delete out.evaluador;
    delete out.evaluadorUserId;
    delete out.observaciones;
    if (out.extras && typeof out.extras === 'object') {
      out.extras = Object.fromEntries(EXTRAS_PARA_CLIENTE.filter((k) => m.extras[k] !== undefined).map((k) => [k, m.extras[k]]));
    }
    if (alias) { out.asesor = alias(m.asesor); out.asesorUserId = null; }
    return out;
  });
}

module.exports = { esCuentaCliente, ocultaAsesores, seudonimos, monitoreosParaCliente, EXTRAS_PARA_CLIENTE };
