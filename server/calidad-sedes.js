// calidad-sedes.js — 17/12/2026 (decisión del usuario): la pestaña Calidad también en cada sede de Hospital La María.
// Los monitoreos se califican en el padre (HOSPITAL LA MARIA) con la plantilla de su sede; aquí SOLO se filtran al leer:
//  - pedir los de una sede devuelve los del padre hechos con una plantilla de ESA sede (cualquier versión, también las
//    inactivas), más los de la propia sede si los hubiera;
//  - pedir los del padre sigue devolviendo todos.
// No mueve ni reescribe ningún monitoreo. La plantilla es de una sede si su nombre trae la etiqueta de esa sede en el
// registro («Hospital La María · Sede Castilla»). Si no trae ninguna, o trae más de una, no es de ninguna: se ve solo en el
// padre, nunca en la sede equivocada.
// El filtro vive en el servidor: quien solo tiene una sede nunca recibe los monitoreos de la otra.
'use strict';

const clientesRegistro = require('./clientes-registro');
const { sedesDe, padreDeSede } = require('../public/js/sedes-logic.js');

const clave = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// La sede (campaña hija) a la que pertenece una plantilla del padre, o null. Por palabras completas: «Sede 33» no es «Sede 331».
function _sedeDeNombre(nombre, sedes) {
  const n = ' ' + clave(nombre) + ' ';
  const van = sedes.filter((s) => clave(s.etiqueta) && n.includes(' ' + clave(s.etiqueta) + ' '));
  return van.length === 1 ? van[0].campana : null;
}

// Función para muchas plantillas con una sola lectura del registro: fila de calidad_plantillas -> campaña de la sede o null.
function sedeDePlantilla(db) {
  const registro = clientesRegistro.leerRegistro(db);
  const porPadre = new Map();
  return (row) => {
    if (!porPadre.has(row.campana)) porPadre.set(row.campana, sedesDe(registro, row.campana));
    return _sedeDeNombre(row.nombre, porPadre.get(row.campana));
  };
}

// El padre de una sede, o null si la campaña no es una sede.
function padreDe(db, campana) { return padreDeSede(clientesRegistro.leerRegistro(db), campana); }

// Condición SQL de «los monitoreos de esta campaña» (usa @campana). En una campaña sin padre es la de siempre. Un monitoreo
// viejo sin plantillaId usa la principal del padre (la misma regla de caPlantillaDe, en el navegador).
function condicionMonitoreos(db, campana) {
  const normal = { sql: 'campana = @campana', params: {} };
  const padre = padreDe(db, campana);
  if (!padre) return normal;
  const sedeDe = sedeDePlantilla(db);
  const filas = db.prepare('SELECT id, campana, nombre, principal FROM calidad_plantillas WHERE campana = ?').all(padre).filter((r) => sedeDe(r) === campana);
  if (!filas.length) return normal;
  const ids = filas.map((r) => Number(r.id)).join(',');
  const sinPlantilla = filas.some((r) => r.principal) ? ' OR plantillaId IS NULL' : '';
  return { sql: '(campana = @campana OR (campana = @padreSede AND (plantillaId IN (' + ids + ')' + sinPlantilla + ')))', params: { padreSede: padre } };
}

module.exports = { sedeDePlantilla, padreDe, condicionMonitoreos };
