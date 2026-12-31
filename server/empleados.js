// empleados.js — 30/12/2026: qué roles son de una persona de InConexión. Lista cerrada: un rol nuevo no entra solo, y un cliente nunca.
// La usan el soporte a Sistemas (tickets-soporte.js) y el enlace de cada cuenta con su persona (inv-enlace.js).
'use strict';

module.exports = new Set(['ADMIN', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'GERENCIA', 'GESTION_HUMANA', 'SISTEMAS', 'INVENTARIO', 'ASESOR']);
