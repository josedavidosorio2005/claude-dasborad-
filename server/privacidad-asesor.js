// privacidad-asesor.js — 16/12/2026 (ticket #8, aprobado por Edwin para todas las campañas): lo que recibe el asesor de
// sus propios monitoreos («Mis resultados»: GET /monitoreos/mios y PUT /monitoreos/:id/visto).
//
// Son dos listas CERRADAS, como la del cliente (privacidad-cliente.js): un campo nuevo del monitoreo o de la plantilla no le
// llega hasta que alguien lo agregue aquí a propósito. De los campos de la plantilla, solo su retroalimentación: el motivo
// de afectación (el automático y el que escribe quien califica) y la causa. Nunca el teléfono (Fase 343), la cédula, el
// ID de contacto, la estrategia ni la tipificación del sistema.
'use strict';

// Los que usa public/js/mis-resultados.js. `vistoPorAsesorAt` es su propia marca de «visto».
const CAMPOS_PARA_ASESOR = [
  'id', 'campana', 'asesor', 'fecha', 'mes', 'canal', 'idLlamada', 'codificacion', 'evaluador', 'plantillaId', 'answers',
  'puntaje', 'clasificacion', 'fallos', 'nivelCritico', 'observaciones', 'vistoPorAsesorAt',
];
const EXTRAS_PARA_ASESOR = ['motivo', 'motivoTexto', 'causa'];

const soloClaves = (objeto, claves) => Object.fromEntries(claves.filter((k) => objeto[k] !== undefined).map((k) => [k, objeto[k]]));

// Un monitoreo (toMonitoreo, routes/calidad.js) tal como lo recibe su asesor.
function monitoreoParaAsesor(m) {
  const out = soloClaves(m, CAMPOS_PARA_ASESOR);
  out.extras = m.extras && typeof m.extras === 'object' ? soloClaves(m.extras, EXTRAS_PARA_ASESOR) : null;
  return out;
}

module.exports = { monitoreoParaAsesor, CAMPOS_PARA_ASESOR, EXTRAS_PARA_ASESOR };
