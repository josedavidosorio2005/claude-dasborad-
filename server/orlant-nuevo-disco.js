// orlant-nuevo-disco.js — La respuesta del ORLANT nuevo, guardada en el disco para el próximo arranque (OK del usuario,
// 17/12/2026; propuesta del 15/12 en docs/pendientes.md).
//
// Por qué: la caché vive en la memoria del proceso y un deploy la vacía. Con el disco frío, armar la respuesta leyendo la base
// tardaba ~10 s (medido el 15/12), así que la primera apertura de ORLANT después de un deploy tardaba eso. Aquí se guarda la
// respuesta ya armada en UN archivo, junto a la base, y al arrancar se carga con una sola lectura (~1,8 MB).
//
// Nunca se usa una copia vieja. La primera línea del archivo dice con qué se armó, y tiene que coincidir TODO:
//   - datos: datos_version (cualquier escritura de datos la sube; la misma firma de cache-opciones.js);
//   - esquema: PRAGMA schema_version. Rehacer una tabla en una migración le quita los disparadores de datos_version (ver
//     asegurarDatosVersion en db.js): los datos podrían cambiar sin subirla, pero el esquema siempre cambia;
//   - código: huella de orlant-nuevo.js y de todo lo que usa para armarla, y la versión de Node. No es la versión de la app,
//     que cambia en casi todos los deploys;
//   - el propio archivo: su largo y su sha256 (un archivo a medias no pasa).
// Si algo no coincide, o si falla, queda en el registro y todo sigue como antes: lo arma el hilo aparte.
//
// No frena a nadie: lee y escribe en segundo plano. Se escribe entero o nada (archivo temporal y cambio de nombre). Va en la
// carpeta de datos (nunca en el repo), solo lo lee el usuario del servidor, y se puede borrar en cualquier momento: se vuelve
// a armar solo. Los respaldos no lo copian. Lo usa opciones-precalentar.js (precalentarCuandoHagaFalta).
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { firmaDatos } = require('./cache-opciones');

const FORMATO = 1;
const ENTRADA = path.join(__dirname, 'orlant-nuevo.js');
// Se cargan desde orlant-nuevo.js o lo que usa, pero no para armar la respuesta: el permiso de Calidad, y el precalentado.
// (La prueba comprueba que todo módulo que se carga al armarla está en la huella.)
const FUERA = new Set(['auth.js', 'opciones-precalentar.js'].map((f) => path.join(__dirname, f)));
const sha256 = (x) => crypto.createHash('sha256').update(x).digest('hex');

// Los archivos de la app de los que sale la respuesta: orlant-nuevo.js y sus require('./…'), uno tras otro.
async function archivosDelCodigo() {
  const vistos = new Map(); // ruta -> contenido
  const faltan = [ENTRADA];
  while (faltan.length) {
    const archivo = faltan.pop();
    if (vistos.has(archivo) || FUERA.has(archivo)) continue;
    const texto = await fsp.readFile(archivo, 'utf8');
    vistos.set(archivo, texto);
    for (const m of texto.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const ruta = path.resolve(path.dirname(archivo), m[1]);
      faltan.push(path.extname(ruta) ? ruta : ruta + '.js');
    }
  }
  return vistos;
}
async function huellaCodigo() {
  const h = crypto.createHash('sha256').update(process.version);
  const archivos = await archivosDelCodigo();
  for (const a of [...archivos.keys()].sort()) h.update('\0' + path.relative(__dirname, a).replace(/\\/g, '/') + '\0' + archivos.get(a));
  return h.digest('hex');
}

// `archivo` y `huella` solo para las pruebas.
function abrir(db, { archivo = db.name + '.orlant-nuevo', log = console, huella = huellaCodigo } = {}) {
  const ON = require('./orlant-nuevo');
  const clave = ON.claveDatos('ORLANT');
  const tmp = archivo + '.tmp';
  let pHuella = null;
  const codigo = () => (pHuella = pHuella || huella());
  const esquema = () => db.pragma('schema_version', { simple: true });
  const aviso = (m) => log.log('[precalentar] ORLANT nuevo: ' + m);
  const falla = (que, e) => log.error(`[precalentar] ORLANT nuevo: ${que}: ${e.message}`);

  // La copia guardada, si sirve con los datos y el código de ahora: { firma, texto }. Si no, null. Nunca rechaza.
  async function leer() {
    const t0 = Date.now();
    try {
      let todo;
      try { todo = await fsp.readFile(archivo); } catch (e) {
        if (e.code !== 'ENOENT') throw e;
        aviso('no hay copia en el disco; lo arma el hilo aparte.');
        return null;
      }
      const corte = todo.indexOf(10);
      const c = JSON.parse(todo.subarray(0, Math.max(corte, 0)).toString('utf8'));
      const cuerpo = todo.subarray(corte + 1);
      const actual = await codigo();
      const motivo = c.formato !== FORMATO || c.clave !== clave ? 'es de otro formato'
        : c.codigo !== actual ? 'cambió el código que la arma'
        : c.firma !== firmaDatos(db) ? 'cambiaron los datos'
        : c.esquema !== esquema() ? 'cambió la estructura de la base'
        : c.bytes !== cuerpo.length || c.sha256 !== sha256(cuerpo) ? 'el archivo está dañado' : '';
      if (motivo) {
        aviso(`la copia del disco no se usa (${motivo}); lo arma el hilo aparte.`);
        return null;
      }
      aviso(`copia del disco lista en ${Date.now() - t0} ms (${Math.round(cuerpo.length / 1024)} KB).`);
      return { firma: c.firma, texto: cuerpo.toString('utf8') };
    } catch (e) {
      falla('no se pudo leer la copia del disco', e);
      return null;
    }
  }

  async function escribir({ firma, esq, texto }) {
    const cuerpo = Buffer.from(texto, 'utf8');
    const cabecera = JSON.stringify({ formato: FORMATO, clave, firma, esquema: esq, codigo: await codigo(), bytes: cuerpo.length, sha256: sha256(cuerpo) });
    const f = await fsp.open(tmp, 'w', 0o600);
    try {
      await f.writeFile(Buffer.concat([Buffer.from(cabecera + '\n', 'utf8'), cuerpo]));
      await f.sync();
    } finally {
      await f.close();
    }
    await fsp.rename(tmp, archivo);
  }

  // Guarda lo que armó el hilo con esos datos. Una escritura a la vez; si llegan varias, vale la última. Nunca rechaza
  // (la promesa es para las pruebas).
  let pendiente = null;
  let enMarcha = null;
  function guardar(firma, texto) {
    try {
      if (typeof texto !== 'string' || firma !== firmaDatos(db)) return enMarcha || Promise.resolve();
      pendiente = { firma, esq: esquema(), texto };
    } catch (e) {
      falla('no se pudo guardar la copia en el disco', e);
      return Promise.resolve();
    }
    if (!enMarcha) {
      enMarcha = (async () => {
        while (pendiente) {
          const p = pendiente;
          pendiente = null;
          try { await escribir(p); } catch (e) {
            falla('no se pudo guardar la copia en el disco', e);
            await fsp.unlink(tmp).catch(() => {});
          }
        }
        enMarcha = null;
      })();
    }
    return enMarcha;
  }

  return { clave, archivo, leer, guardar };
}

module.exports = { abrir, huellaCodigo, archivosDelCodigo, FUERA };
