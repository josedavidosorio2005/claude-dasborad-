// d11-d17-dependencias-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgos D11 y D17 (parches), 14/12/2026.
// D11: tar-fs 2.1.5 (lo usa prebuild-install, de better-sqlite3, para descomprimir el binario en `npm ci`) tenía un
// salto en la validación de enlaces simbólicos que corrige 2.1.6: un override lo deja en ^2.1.6 aunque el lock se
// regenere. D17 (solo parches, sin versiones mayores): AWS SDK 3.1189, express-rate-limit 8.7.6 y helmet 8.3.1.
// Esta prueba lee package.json y el lock para que no se vuelva atrás sin querer: son mínimos, y se suben a propósito.
// AWS SDK a 3.1194 el 28/12/2026 (#1330, Dependabot): misma versión mayor, sin cambios incompatibles.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const pkg = require(path.join(__dirname, '..', 'package.json'));
const lock = require(path.join(__dirname, '..', 'package-lock.json'));

// a >= b, versiones x.y.z.
function alMenos(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return true;
}
const enLock = (nombre) => Object.entries(lock.packages)
  .filter(([ruta]) => ruta === `node_modules/${nombre}` || ruta.endsWith(`/node_modules/${nombre}`))
  .map(([ruta, info]) => ({ ruta, version: info.version }));

// D12 (21/12/2026): better-sqlite3 13 ya no usa prebuild-install, así que tar-fs salió del árbol y su override también.
test('D11: tar-fs ya no está (salió con prebuild-install, D12); si vuelve, que sea 2.1.6 o más', () => {
  assert.ok(!pkg.overrides || !('tar-fs' in pkg.overrides), 'sin override huérfano');
  assert.deepEqual(enLock('prebuild-install'), []);
  for (const { ruta, version } of enLock('tar-fs')) {
    assert.ok(alMenos(version, '2.1.6'), `${ruta}: ${version}`);
  }
});

test('D17: los parches de AWS SDK, express-rate-limit y helmet, sin versiones mayores nuevas', () => {
  const minimos = {
    '@aws-sdk/client-s3': '3.1194.0', '@aws-sdk/client-ssm': '3.1194.0',
    'express-rate-limit': '8.7.6', helmet: '8.3.1',
  };
  for (const [nombre, minimo] of Object.entries(minimos)) {
    assert.equal(pkg.dependencies[nombre], '^' + minimo, `package.json: ${nombre}`);
    const [{ version }] = enLock(nombre);
    assert.ok(alMenos(version, minimo), `${nombre}: ${version} < ${minimo}`);
    assert.equal(version.split('.')[0], minimo.split('.')[0], `${nombre}: sin cambiar de versión mayor`);
  }
  // Las mayores quedan para fases aparte, con pruebas (D17).
  assert.match(pkg.dependencies['better-sqlite3'], /^\^13\./); // D12, 21/12/2026: la 13, a propósito
  assert.match(pkg.dependencies.dotenv, /^\^17\./);
  assert.match(pkg.dependencies.helmet, /^\^8\./);
});
