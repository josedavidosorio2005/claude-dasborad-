// d11-d17-dependencias-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgos D11 y D17 (parches), 14/12/2026.
// D11: tar-fs 2.1.5 (lo usa prebuild-install, de better-sqlite3, para descomprimir el binario en `npm ci`) tenía un
// salto en la validación de enlaces simbólicos que corrige 2.1.6: un override lo deja en ^2.1.6 aunque el lock se
// regenere. D17 (solo parches, sin versiones mayores): AWS SDK 3.1189, express-rate-limit 8.7.6 y helmet 8.3.1.
// Esta prueba lee package.json y el lock para que no se vuelva atrás sin querer: son mínimos. Desde el 28/12/2026 acepta
// también una versión más nueva de la misma mayor (así un PR de Dependabot no sale en rojo solo por subirla); una más
// vieja, otra mayor o un rango abierto siguen fallando. AWS SDK a 3.1194 el 28/12/2026 (#1330).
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
// null si `rango` (package.json) y las versiones del lock cumplen el mínimo; si no, el motivo. Solo vale «^x.y.z»: un rango
// abierto («*», «>=», «latest») o una versión de prueba («-beta») dejarían entrar lo que nadie revisó.
function faltaAlMinimo(rango, versiones, minimo) {
  const mayor = (v) => v.split('.')[0];
  const [, base] = /^\^(\d+\.\d+\.\d+)$/.exec(rango || '') || [];
  if (!base) return `package.json: «${rango}» no es ^x.y.z`;
  if (mayor(base) !== mayor(minimo)) return `package.json: ${base} cambia de versión mayor`;
  if (!alMenos(base, minimo)) return `package.json: ${base} < ${minimo}`;
  if (!versiones.length) return 'no está en el lock';
  for (const v of versiones) {
    if (!/^\d+\.\d+\.\d+$/.test(v)) return `lock: «${v}» no es x.y.z`;
    if (mayor(v) !== mayor(minimo)) return `lock: ${v} cambia de versión mayor`;
    if (!alMenos(v, base)) return `lock: ${v} < ${base}`;
  }
  return null;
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
    assert.equal(faltaAlMinimo(pkg.dependencies[nombre], enLock(nombre).map((x) => x.version), minimo), null, nombre);
  }
  // Las mayores quedan para fases aparte, con pruebas (D17).
  assert.match(pkg.dependencies['better-sqlite3'], /^\^13\./); // D12, 21/12/2026: la 13, a propósito
  assert.match(pkg.dependencies.dotenv, /^\^17\./);
  assert.match(pkg.dependencies.helmet, /^\^8\./);
});

test('el mínimo acepta esa versión o una más nueva de la misma mayor, y nunca una más vieja', () => {
  const min = '3.1194.0';
  const bien = [['^3.1194.0', ['3.1194.0']], ['^3.1194.0', ['3.1200.3']], ['^3.1194.1', ['3.1194.1']], ['^3.1200.0', ['3.1200.0', '3.1201.0']]];
  for (const [rango, enElLock] of bien) assert.equal(faltaAlMinimo(rango, enElLock, min), null, `${rango} ${enElLock}`);
  const mal = [
    ['^3.1189.0', ['3.1189.0'], /3\.1189\.0 < 3\.1194\.0/], // volver atrás en los dos
    ['^3.1189.0', ['3.1194.0'], /package\.json: 3\.1189\.0 </], // solo package.json: el próximo lock podría bajar
    ['^3.1194.0', ['3.1193.9'], /lock: 3\.1193\.9 </], // solo el lock
    ['^3.1200.0', ['3.1194.0'], /lock: 3\.1194\.0 < 3\.1200\.0/], // el lock no sigue a package.json
    ['^3.1194.0', ['3.1194.0', '3.1100.0'], /lock: 3\.1100\.0 </], // una copia vieja escondida en el árbol
    ['^4.0.0', ['4.0.0'], /cambia de versión mayor/], ['^2.9999.0', ['2.9999.0'], /cambia de versión mayor/],
    ['^3.1194.0', ['4.0.0'], /lock: 4\.0\.0 cambia de versión mayor/],
    ['*', ['3.1194.0'], /no es \^x\.y\.z/], ['>=3.1194.0', ['3.1194.0'], /no es \^x\.y\.z/], ['latest', ['3.1194.0'], /no es \^x\.y\.z/],
    ['^3.1195.0-beta.1', ['3.1195.0-beta.1'], /no es \^x\.y\.z/], ['^3.1194.0', ['3.1195.0-beta.1'], /no es x\.y\.z/],
    [undefined, ['3.1194.0'], /no es \^x\.y\.z/], ['^3.1194.0', [], /no está en el lock/],
  ];
  for (const [rango, enElLock, motivo] of mal) assert.match(faltaAlMinimo(rango, enElLock, min) || 'pasó', motivo, `${rango} ${enElLock}`);
});
