// csp-modo.js — SGSI S8 (21/12/2026, OK del usuario): la CSP estricta (ningún manejador en línea) es obligatoria, y este
// interruptor la devuelve a «solo informe» sin tocar código ni desplegar.
//
// Dos llaves; basta UNA en «informe» para revertir:
//   1. CSP_ESTRICTA en SSM (en local, en el entorno): «0» = solo informe. Se vuelve a leer cada minuto, sin reiniciar.
//      Funciona aunque la página no abra.
//   2. PUT /api/seguridad/csp-modo { modo: 'informe' | 'obligatoria' } (administrador completo, queda en el Historial).
//      Es inmediata y se guarda en app_config.
// Sin ninguna de las dos, la CSP estricta es obligatoria. Si SSM no responde, sigue lo último leído.
// Quien ya tiene la página abierta conserva la política con la que la abrió: el cambio le llega al recargar.
'use strict';

const CLAVE_DB = 'cspModo';
const PARAMETRO = 'CSP_ESTRICTA';
const CADA_MS = 60 * 1000;

let ssmInforme = String(process.env[PARAMETRO] || '').trim() === '0';
let dbInforme = null; // null = sin leer

function _leerDb(db) {
  const f = db.prepare('SELECT valor FROM app_config WHERE clave = ?').get(CLAVE_DB);
  return !!f && f.valor === 'informe';
}
function estricta(db) {
  if (dbInforme === null) dbInforme = _leerDb(db);
  return !ssmInforme && !dbInforme;
}
function estado(db) {
  return { modo: estricta(db) ? 'obligatoria' : 'informe', porParametro: ssmInforme, porAdministrador: dbInforme };
}
function guardar(db, modo) {
  db.prepare('INSERT INTO app_config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(CLAVE_DB, modo);
  dbInforme = modo === 'informe';
  return estado(db);
}

// Lee solo ese parámetro, por prefijo (el permiso que ya tiene el servidor). undefined = no existe.
async function _leerSsm(env) {
  const prefijo = env.SSM_PARAM_PREFIX;
  if (!prefijo) return env[PARAMETRO];
  const { SSMClient, GetParametersByPathCommand } = require('@aws-sdk/client-ssm');
  _leerSsm.cliente = _leerSsm.cliente || new SSMClient({ region: env.AWS_REGION || env.AWS_DEFAULT_REGION || 'us-east-1' });
  const ruta = prefijo.endsWith('/') ? prefijo : prefijo + '/';
  let siguiente;
  do {
    // Sin descifrar: es un texto simple y así los secretos de la misma ruta no pasan en claro por aquí.
    const r = await _leerSsm.cliente.send(new GetParametersByPathCommand({ Path: ruta, WithDecryption: false, Recursive: false, MaxResults: 10, NextToken: siguiente }));
    const p = (r.Parameters || []).find((x) => x.Name === ruta + PARAMETRO);
    if (p) return p.Value;
    siguiente = r.NextToken;
  } while (siguiente);
  return undefined;
}
async function refrescar(leer = () => _leerSsm(process.env)) {
  let valor;
  try { valor = await leer(); } catch (e) { return false; } // SSM no respondió: sigue lo último leído
  const informe = String(valor === undefined ? '' : valor).trim() === '0';
  if (informe !== ssmInforme) console.log(`[csp] ${PARAMETRO}: la CSP estricta pasa a ${informe ? 'solo informe' : 'obligatoria'}.`);
  ssmInforme = informe;
  return true;
}
function vigilar() {
  refrescar();
  const t = setInterval(() => { refrescar(); }, CADA_MS);
  t.unref();
  return { detener: () => clearInterval(t) };
}

module.exports = { estricta, estado, guardar, refrescar, vigilar, PARAMETRO };
