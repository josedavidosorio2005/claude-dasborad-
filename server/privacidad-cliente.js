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
// Desde el 28/12/2026, tampoco el celular ni la cédula que a veces trae el ID de la llamada (monitoreoSistemas, idPara).
//
// GERENCIA y AUX_ADMIN (pedido del usuario, 28/12/2026): leen los mismos textos, con los documentos, los teléfonos y los correos tapados
// («•••»), como ya pasaba con el teléfono del cliente final (puedeVerTelefono, auth.js). De un ID se tapa solo lo que tiene forma de
// teléfono o de cédula, y el correo: uno normal se ve, porque sirve para ubicar la llamada (datos-paciente.js). Cambia lo que se les envía,
// nunca lo guardado; ni ellos ni SISTEMAS editan un monitoreo, así que lo tapado no puede volver a la base.
// La asesora y el cliente leen el ID completo; los demás roles internos y el administrador reciben todo, como siempre.
'use strict';

const clientesRegistro = require('./clientes-registro');
const { taparNumeros, taparNumeroEnId, taparCorreoEnId, TAPADO } = require('./datos-paciente');

function esCuentaCliente(actor) {
  return !!actor && !actor.isMasterAdmin && actor.rol === 'CLIENTES_DASH';
}

// ¿A este actor no le llegan los textos libres de Calidad ni de «Errores»? Va por el rol, aunque la cuenta tenga más permisos.
function sinTextosLibres(actor) {
  return !!actor && !actor.isMasterAdmin && actor.rol === 'SISTEMAS';
}

// ¿Este actor lee los textos libres con los números tapados? También va por el rol.
const ROLES_SIN_NUMEROS = ['GERENCIA', 'AUX_ADMIN'];
function sinNumeros(actor) {
  return !!actor && !actor.isMasterAdmin && ROLES_SIN_NUMEROS.includes(actor.rol);
}
const _taparTexto = (t, propio) => (typeof t === 'string' ? taparNumeros(t, propio) : t);
const _idSinDatos = (id) => taparCorreoEnId(taparNumeroEnId(id));
const _idNormal = (id) => String(_idSinDatos(id) ?? '').replaceAll(TAPADO, '').replace(/[^\p{N}]+$/u, ''); // lo que se ve del ID se queda también donde un texto lo mencione

// El ID de una llamada como lo lee este actor.
function idPara(actor, id) {
  if (sinNumeros(actor)) return _idSinDatos(id);
  return sinTextosLibres(actor) ? taparNumeroEnId(id) : id;
}
const IDS_DE_LLAMADA = ['idLlamada', 'encuestaConnId']; // el que escribe Calidad y el de la encuesta que originó el monitoreo
function _conIds(m, tapar) {
  for (const k of IDS_DE_LLAMADA) if (m[k] !== undefined) m[k] = tapar(m[k]);
  return m;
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

// El de SISTEMAS: sin los textos y con el celular y la cédula de sus ID tapados.
function monitoreoSistemas(m) { return _conIds(monitoreoSinTextos(m), taparNumeroEnId); }

// Un monitoreo con los números tapados (`id`: el de su llamada).
function monitoreoSinNumeros(m, id = m.idLlamada) {
  const propio = _idNormal(id), out = _conIds({ ...m }, _idSinDatos);
  if (m.observaciones !== undefined) out.observaciones = _taparTexto(m.observaciones, propio);
  if (m.extras && typeof m.extras === 'object') {
    out.extras = Object.fromEntries(Object.entries(m.extras).map(([k, v]) => [k, EXTRAS_PARA_CLIENTE.includes(k) ? v : k === 'idContacto' ? _idSinDatos(v) : _taparTexto(v, propio)]));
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
// «Errores» con los números tapados en la observación de cada registro y en el plan de acción.
function erroresSinNumeros(r) {
  const porAsesor = Object.fromEntries(Object.entries(r.porAsesor || {}).map(([mes, lista]) => [mes, lista.map((a) => ({
    ...a, registros: (a.registros || []).map((f) => ({ ...f, observacion: _taparTexto(f.observacion) })),
  }))]));
  return { ...r, porAsesor, planes: Object.fromEntries(Object.entries(r.planes || {}).map(([mes, p]) => [mes, { ...p, texto: _taparTexto(p.texto) }])) };
}
// Los comentarios de la encuesta (texto del cliente final) con los números tapados.
function comentariosSinNumeros(filas) { return filas.map((f) => ({ ...f, comentario: _taparTexto(f.comentario, _idNormal(f.connId)) })); }

module.exports = { esCuentaCliente, sinTextosLibres, sinNumeros, idPara, ocultaAsesores, seudonimos, monitoreoSinTextos, monitoreoSistemas, monitoreoSinNumeros, monitoreosParaCliente, erroresSinTextos, erroresSinNumeros, comentariosSinNumeros, EXTRAS_PARA_CLIENTE };
