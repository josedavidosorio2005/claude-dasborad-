// csp-informes.js — revisión del SGSI, S8 segunda etapa (21/12/2026, OK del usuario).
//
// La app manda, además de su CSP obligatoria, una CSP estricta en modo Content-Security-Policy-Report-Only
// (script-src-attr 'none': ningún onclick=, onchange=… en línea). El navegador no bloquea nada con ella: solo
// avisa aquí (report-uri) de lo que bloquearía, para encontrar las pantallas que faltan antes de volverla
// obligatoria (eso necesita el OK del usuario).
//
// Qué se guarda: SOLO conteos por día de (modo, directiva, qué se bloqueó, página, archivo, línea, columna).
//   - página y archivo: solo la ruta, y solo si son de este mismo sitio (sin consulta, sin #, sin dominio);
//     lo de afuera queda como «externo»;
//   - qué se bloqueó: una palabra (inline, eval, data, propio, externo), nunca la dirección;
//   - nunca la IP, el navegador, el usuario, la muestra del código (no se pide 'report-sample') ni el cuerpo.
// Topes: 16 KB por informe, 500 combinaciones distintas por día (lo demás se descarta) y 90 días de historia.
'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');

const RUTA = '/api/csp-informe';
const MAX_CLAVES_DIA = 500;
const DIAS_HISTORIA = 90;
const TIPOS = ['application/csp-report', 'application/reports+json', 'application/json'];

function crearTabla(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS csp_infracciones (
      dia TEXT NOT NULL,
      modo TEXT NOT NULL,
      directiva TEXT NOT NULL,
      bloqueado TEXT NOT NULL,
      pagina TEXT NOT NULL,
      archivo TEXT NOT NULL,
      linea INTEGER NOT NULL,
      columna INTEGER NOT NULL,
      n INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (dia, modo, directiva, bloqueado, pagina, archivo, linea, columna)
    ) WITHOUT ROWID
  `);
}

// 'AAAA-MM-DD' en Colombia (UTC-5 fijo).
const diaColombia = (ms = Date.now()) => new Date(ms - 5 * 3600 * 1000).toISOString().slice(0, 10);

// Solo la ruta de una dirección de este mismo sitio; lo demás, «externo»; vacío o raro, «».
function rutaPropia(valor, host) {
  const s = typeof valor === 'string' ? valor.trim() : '';
  if (!s) return '';
  let u;
  try {
    u = new URL(s, 'http://' + (host || 'x.invalid'));
  } catch (_) {
    return '';
  }
  if (!/^https?:$/.test(u.protocol) || !host || u.host !== host) return 'externo';
  const ruta = u.pathname.slice(0, 120);
  return /^\/[A-Za-z0-9/._-]*$/.test(ruta) ? ruta : 'externo';
}

function queSeBloqueo(valor, host) {
  const s = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
  if (s === 'inline' || s === 'eval' || s === 'wasm-eval' || s === 'trusted-types-policy' || s === 'trusted-types-sink') return s;
  if (s.startsWith('data:') || s === 'data') return 'data';
  if (s.startsWith('blob:') || s === 'blob') return 'blob';
  const r = rutaPropia(s, host);
  return r === 'externo' ? 'externo' : r ? 'propio' : 'otro';
}

const entero = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < 1e7 ? n : 0;
};
const palabra = (v) => (typeof v === 'string' && /^[a-z][a-z-]{1,39}$/.test(v.trim()) ? v.trim() : 'otra');

// Un informe (formato viejo report-uri o nuevo Reporting API) -> la fila a contar, o null si no es una infracción de CSP.
function normalizar(inf, host) {
  if (!inf || typeof inf !== 'object') return null;
  if (inf['csp-report'] && typeof inf['csp-report'] === 'object') {
    const r = inf['csp-report'];
    return {
      modo: r.disposition === 'enforce' ? 'obligatoria' : 'informe',
      directiva: palabra(r['effective-directive'] || String(r['violated-directive'] || '').split(' ')[0]),
      bloqueado: queSeBloqueo(r['blocked-uri'], host),
      pagina: rutaPropia(r['document-uri'], host) || 'otro',
      archivo: rutaPropia(r['source-file'], host) || '-',
      linea: entero(r['line-number']),
      columna: entero(r['column-number']),
    };
  }
  if (inf.type === 'csp-violation' && inf.body && typeof inf.body === 'object') {
    const b = inf.body;
    return {
      modo: b.disposition === 'enforce' ? 'obligatoria' : 'informe',
      directiva: palabra(b.effectiveDirective),
      bloqueado: queSeBloqueo(b.blockedURL, host),
      pagina: rutaPropia(b.documentURL || inf.url, host) || 'otro',
      archivo: rutaPropia(b.sourceFile, host) || '-',
      linea: entero(b.lineNumber),
      columna: entero(b.columnNumber),
    };
  }
  return null;
}

function crearContador(db) {
  crearTabla(db);
  const existe = db.prepare(`SELECT 1 FROM csp_infracciones WHERE dia = ? AND modo = ? AND directiva = ? AND bloqueado = ?
    AND pagina = ? AND archivo = ? AND linea = ? AND columna = ?`);
  const sumar = db.prepare(`UPDATE csp_infracciones SET n = n + 1 WHERE dia = ? AND modo = ? AND directiva = ? AND bloqueado = ?
    AND pagina = ? AND archivo = ? AND linea = ? AND columna = ?`);
  const nuevas = db.prepare('SELECT COUNT(*) AS c FROM csp_infracciones WHERE dia = ?');
  const insertar = db.prepare(`INSERT INTO csp_infracciones (dia, modo, directiva, bloqueado, pagina, archivo, linea, columna, n)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`);
  const viejas = db.prepare('DELETE FROM csp_infracciones WHERE dia < ?');
  let ultimaLimpieza = '';
  const contar = db.transaction((filas, dia) => {
    if (ultimaLimpieza !== dia) {
      viejas.run(diaColombia(Date.now() - DIAS_HISTORIA * 86400000));
      ultimaLimpieza = dia;
    }
    let guardadas = 0;
    for (const f of filas) {
      const clave = [dia, f.modo, f.directiva, f.bloqueado, f.pagina, f.archivo, f.linea, f.columna];
      if (existe.get(...clave)) sumar.run(...clave);
      else if (nuevas.get(dia).c < MAX_CLAVES_DIA) insertar.run(...clave);
      else continue;
      guardadas++;
    }
    return guardadas;
  });
  return (cuerpo, host) => {
    const lista = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).slice(0, 50);
    const filas = lista.map((i) => normalizar(i, host)).filter(Boolean);
    return filas.length ? contar(filas, diaColombia()) : 0;
  };
}

// Se monta ANTES de los límites de tasa generales y de exigir sesión: el navegador manda el informe sin sesión, y no
// debe gastar el cupo anónimo por IP del que también depende el login (una oficina entera comparte IP). Tiene su propio
// límite por IP, aparte.
function montar(app, db, { maxPorVentana = 600, ventanaMs = 15 * 60 * 1000 } = {}) {
  const contar = crearContador(db);
  const limite = rateLimit({
    windowMs: ventanaMs,
    max: maxPorVentana,
    standardHeaders: false,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).end(),
  });
  const cuerpo = express.json({ limit: '16kb', type: TIPOS });
  app.post(RUTA, limite, (req, res, next) => (req.is(TIPOS) ? next() : res.status(415).end()), cuerpo, (req, res) => {
    try {
      contar(req.body, req.headers.host);
    } catch (_) {
      // Un informe que no se pudo contar no le importa al navegador: no se reintenta.
    }
    res.status(204).end();
  });
  // Un cuerpo mal formado (400) o de más de 16 KB (413): sin detalle y sin pasar al manejador de errores de la app.
  app.use(RUTA, (err, req, res, next) => (err ? res.status(err.status === 413 ? 413 : 400).end() : next()));
}

function resumen(db, { dias = 14 } = {}) {
  crearTabla(db);
  const desde = diaColombia(Date.now() - (dias - 1) * 86400000);
  return db.prepare(`SELECT modo, directiva, bloqueado, pagina, archivo, linea, columna, SUM(n) AS n, MIN(dia) AS desde, MAX(dia) AS hasta
    FROM csp_infracciones WHERE dia >= ? GROUP BY modo, directiva, bloqueado, pagina, archivo, linea, columna
    ORDER BY n DESC LIMIT 500`).all(desde);
}

module.exports = { RUTA, MAX_CLAVES_DIA, montar, resumen, normalizar, rutaPropia, queSeBloqueo, diaColombia };
