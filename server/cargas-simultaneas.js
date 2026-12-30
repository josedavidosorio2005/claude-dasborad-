// cargas-simultaneas.js — Fase 154: tope de cargas de datos al mismo tiempo.
//
// Cada carga (subir un archivo, su vista previa de impacto, Eliminar un mes,
// Deshacer, el borrado por rango) se procesa entera en el unico hilo del
// servidor, y su cuerpo (hasta 8 MB) queda en memoria mientras espera. Sin
// tope, muchas a la vez podian dejar a los dashboards esperando o quedarse
// sin memoria. Pasado el tope se responde 503 ANTES de leer el cuerpo
// (codigo CARGAS_EN_CURSO + Retry-After) y el navegador reintenta solo
// (public/js/cargas-turno-logic.js): nada se escribio, reintentar es seguro.
//
// Reglas del turno:
//   1. Solo lo toma quien puede intentar esa carga (puede(), abajo); el que
//      no puede recibe su 403 sin ocupar turno. Es un filtro previo, igual
//      o mas amplio que el de cada ruta: la ruta sigue revisando el permiso
//      exacto (campana, modulo...).
//   2. Maximo 1 turno por persona a la vez.
//   3. El cuerpo tiene que terminar de llegar en `tiempoCuerpoMs`: una
//      subida que no termina se corta (408) y libera el turno. Una ruta con
//      archivos grandes puede pedir mas (su propio `tiempoCuerpoMs`).
'use strict';

const { actorDeLaPeticion, isFullAdmin, can, canLoadData, canLoadAnyModule, supervisorCarga, identidadParaLimiteDeTasa } = require('./auth');
// Fase 299: filtro previo de las cargas de una campana (admin o SUPERVISOR con
// clientes); la ruta revisa despues que sea SU campana (canLoadCampaign).
const adminOSupervisor = (a) => isFullAdmin(a) || supervisorCarga(a);

// 30/12/2026 (internet lento): un Excel de ventas de SURA pesa de 5 a 7,5 MB y viaja en base64 (7 a 11 MB). En 60 s solo entraba con mas de
// 1,5 Mb/s de subida; con menos, no habia forma de montarlo. Va por debajo de los 5 min que Node le da a toda la peticion.
const TIEMPO_CUERPO_SURA_MS = 290 * 1000;

const CODIGO = 'CARGAS_EN_CURSO';
const ESPERA_SUGERIDA_S = 3;

// POST/DELETE que cargan, reemplazan o borran datos en bloque, con quien
// puede intentarlas. El orden importa: la primera que calza decide. Una
// ruta de carga nueva que no calce aqui la detecta fase154-tope-cargas.test.js.
const RUTAS_DE_CARGA = [
  { re: /^\/api\/inventario\/carga-(items|movimientos)$/, puede: (a) => can(a, 'Inventario') },
  { re: /^\/api\/gerencia\/carga$/, puede: (a) => canLoadData(a) },
  { re: /^\/api\/monitoreos\/bulk$/, puede: (a) => isFullAdmin(a) || a.rol === 'CALIDAD' || a.rol === 'SUPERVISOR' },
  { re: /^\/api\/calidad\/codificaciones\/bulk$/, puede: adminOSupervisor }, // Fase 299
  { re: /^\/api\/calidad\/nivel-servicio\/carga-diaria$/, puede: adminOSupervisor }, // Fase 299
  { re: /^\/api\/admin\/borrado-rango$/, puede: (a) => isFullAdmin(a) },
  { re: /^\/api\/sura-televentas\/[^/]+\/bases\/[^/]+\/[^/]+$/, puede: adminOSupervisor, tiempoCuerpoMs: TIEMPO_CUERPO_SURA_MS }, // Fase 215; Fase 299: + supervisor
  { re: /^\/api\/orlant\/sta\/cargas(\/\d+(\/(revertir-reactivados|revisar-eliminar))?)?$/, puede: (a) => isFullAdmin(a) || a.rol === 'SUPERVISOR' }, // Fase STA (la ruta exige ORLANT); 25/11: sin GERENCIA; 22/12: + revertir reactivados; 28/12: + revisar antes de eliminar
  { re: /^\/api\/orlant\/gestion\/[^/]+\/cargas(\/\d+)?$/, puede: (a) => isFullAdmin(a) || a.rol === 'SUPERVISOR' }, // 22/12: Inasistencia y Ordenamiento 3P (la ruta exige ORLANT)
  { re: /^\/api\/orlant\/equidad\/cargas\/[^/]+$/, puede: (a) => isFullAdmin(a) || canLoadData(a) || a.rol === 'SUPERVISOR' }, // Equidad (24/11; la ruta exige ORLANT)
  { re: /^\/api\/inv\/cargas\/\d+\/revertir$/, puede: (a) => isFullAdmin(a) || a.rol === 'SISTEMAS' }, // 23/12: revertir una carga de Excel del Inventario
  { re: /\/carga(\/impacto)?$/, puede: (a) => canLoadAnyModule(a) },
  { re: /^\/api\/dashboard\/cargas(\/\d+)?$/, puede: (a) => canLoadAnyModule(a) },
  { re: /^\/api\/centro-cargas\/versiones\/[^/]+\/deshacer$/, puede: (a) => canLoadAnyModule(a) },
  { re: /^\/api\/centro-cargas\/[^/]+\/[^/]+\/[^/]+$/, puede: (a) => canLoadAnyModule(a) },
];

// Fase 157: la ruta como la compara Express (sin distinguir mayusculas y
// con barra final opcional), para que otra forma de escribir la misma ruta
// no se salte el tope.
function rutaNormalizada(req) {
  return String(req.path || '').toLowerCase().replace(/(.)\/+$/, '$1');
}

function reglaDeCarga(req) {
  if (req.method !== 'POST' && req.method !== 'DELETE') return null;
  const ruta = rutaNormalizada(req);
  return RUTAS_DE_CARGA.find((r) => r.re.test(ruta)) || null;
}
function esRutaDeCarga(req) {
  return !!reglaDeCarga(req);
}

// `responderSinLeerCuerpo(req, res, status, cuerpo)` lo pone server.js (el
// mismo que usan el 401 y el 429: descarta el cuerpo sin procesarlo).
function crearTopeCargas({ max, tiempoCuerpoMs, responderSinLeerCuerpo }) {
  let enCurso = 0;
  const porPersona = new Map();
  function middleware(req, res, next) {
    const regla = reglaDeCarga(req);
    if (!regla) return next();
    const actor = actorDeLaPeticion(req);
    // Sin sesion valida (o suspendido): la ruta responde su 401/403, sin turno.
    if (!actor || (!actor.isMasterAdmin && !actor.active)) return next();
    if (!regla.puede(actor)) {
      return responderSinLeerCuerpo(req, res, 403, { error: 'Sin permiso para cargar estos datos' });
    }
    const persona = identidadParaLimiteDeTasa(req);
    if (porPersona.has(persona)) {
      res.set('Retry-After', String(ESPERA_SUGERIDA_S));
      return responderSinLeerCuerpo(req, res, 503, {
        error: 'Ya tienes una carga en curso. Esta espera su turno y sigue sola cuando termine la anterior.',
        codigo: CODIGO,
      });
    }
    if (enCurso >= max) {
      res.set('Retry-After', String(ESPERA_SUGERIDA_S));
      return responderSinLeerCuerpo(req, res, 503, {
        error: 'Hay otras cargas en curso. Tu carga espera su turno y sigue sola en unos segundos.',
        codigo: CODIGO,
      });
    }
    enCurso += 1;
    porPersona.set(persona, true);
    let liberada = false;
    const liberar = () => {
      if (liberada) return;
      liberada = true;
      clearTimeout(reloj);
      enCurso -= 1;
      porPersona.delete(persona);
    };
    // Regla 3: si el cuerpo no termina de llegar a tiempo, se corta.
    const reloj = setTimeout(() => {
      if (req.complete || res.headersSent) return;
      res.set('Connection', 'close');
      res.status(408).json({ error: 'La subida del archivo tardó demasiado. Revisa tu conexión e intenta de nuevo.' });
      req.destroy();
      liberar();
    }, Math.max(tiempoCuerpoMs, regla.tiempoCuerpoMs || 0));
    reloj.unref();
    res.on('finish', liberar);
    res.on('close', liberar);
    next();
  }
  return { middleware, enCurso: () => enCurso };
}

module.exports = { CODIGO, ESPERA_SUGERIDA_S, RUTAS_DE_CARGA, rutaNormalizada, esRutaDeCarga, crearTopeCargas };
