// d1-d2-ssh-workflows-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgos D1 y D2 (14/12/2026). Los
// workflows entran al servidor por SSH con la acción del repo `.github/actions/ssh-servidor` (el `ssh` del runner, con
// la llave del servidor verificada contra el secreto DEPLOY_SSH_HOST_KEY), nunca con appleboy/ssh-action, que bajaba
// un binario sin comprobar su huella (D1) y se conectaba sin verificar la llave del servidor (D2). Esta prueba lee los
// archivos (sin YAML: tienen formato uniforme) para que CI frene una vuelta atrás.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const GH = path.join(__dirname, '..', '..', '.github');
const WF = path.join(GH, 'workflows');
const ACCION = path.join(GH, 'actions', 'ssh-servidor', 'action.yml');
const workflows = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, s: fs.readFileSync(path.join(WF, f), 'utf8') }));
const USO = 'uses: ./.github/actions/ssh-servidor';

// El bloque de un paso: desde su `uses:` hasta el próximo paso (una línea `- ` con la sangría de los pasos) o el fin.
function bloquesDe(s) {
  const lineas = s.split('\n');
  const fuera = [];
  lineas.forEach((l, i) => {
    if (!l.includes(USO)) return;
    let ini = i;
    while (ini > 0 && !/^\s*- /.test(lineas[ini])) ini--;
    const sangria = lineas[ini].indexOf('-');
    let fin = i + 1;
    while (fin < lineas.length && !(lineas[fin].indexOf('- ') === sangria && /^\s*- /.test(lineas[fin])) && !/^\S/.test(lineas[fin])) fin++;
    fuera.push(lineas.slice(ini, fin).join('\n'));
  });
  return fuera;
}

test('D1/D2: ningún workflow usa appleboy/ssh-action; los 9 que entran al servidor usan la acción del repo', () => {
  for (const { f, s } of workflows) assert.doesNotMatch(s, /appleboy\/ssh-action|drone-ssh/, f);
  const conSsh = workflows.filter(({ s }) => s.includes(USO)).map(({ f }) => f).sort();
  assert.deepEqual(conSsh, [
    'audit-instance.yml', 'deploy.yml', 'dominio-produccion.yml', 'fase134-inventario.yml',
    'limpieza-fase115-residuo-trafico.yml', 'respaldo-produccion.yml', 'salud-servidor.yml', 'seed-demo.yml',
    'verificar-restore-backup-produccion.yml',
  ]);
  assert.equal(workflows.reduce((n, { s }) => n + bloquesDe(s).length, 0), 15, 'los 15 pasos SSH de antes');
});

test('D2: cada paso SSH verifica la llave del servidor (DEPLOY_SSH_HOST_KEY) y no trae entradas de ssh-action', () => {
  for (const { f, s } of workflows) {
    for (const b of bloquesDe(s)) {
      assert.match(b, /^\s+host: \$\{\{ secrets\.DEPLOY_SSH_HOST \}\}$/m, f);
      assert.match(b, /^\s+usuario: \$\{\{ secrets\.DEPLOY_SSH_USER \}\}$/m, f);
      assert.match(b, /^\s+clave: \$\{\{ secrets\.DEPLOY_SSH_KEY \}\}$/m, f);
      assert.match(b, /^\s+llave_host: \$\{\{ secrets\.DEPLOY_SSH_HOST_KEY \}\}$/m, f);
      assert.match(b, /^\s+script: \|$/m, f);
      assert.doesNotMatch(b, /^\s+(username|key|fingerprint|script_stop|envs|capture_stdout):/m, f + ': entrada vieja de ssh-action');
    }
  }
});

test('D1/D2: la acción local se lee del repo: cada workflow con SSH hace checkout antes del primer paso SSH', () => {
  for (const { f, s } of workflows) {
    if (!s.includes(USO)) continue;
    const chk = s.search(/uses: actions\/checkout@[0-9a-f]{40}\b/);
    assert.ok(chk >= 0 && chk < s.indexOf(USO), f);
  }
});

test('D1/D2: la acción usa el ssh del runner con StrictHostKeyChecking=yes y no descarga nada', () => {
  const a = fs.readFileSync(ACCION, 'utf8');
  assert.match(a, /using: composite/);
  assert.match(a, /StrictHostKeyChecking=yes/);
  assert.match(a, /UserKnownHostsFile="\$dir\/known_hosts"/);
  assert.match(a, /GlobalKnownHostsFile=\/dev\/null/);
  assert.match(a, /-F \/dev\/null/);
  assert.match(a, /Falta el secreto DEPLOY_SSH_HOST_KEY/, 'sin llave del servidor no se conecta');
  assert.doesNotMatch(a, /StrictHostKeyChecking=(no|accept-new)|ssh-keyscan/, 'nunca aceptar una llave nueva a ciegas');
  const codigo = a.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n'); // sin los comentarios (cuentan la historia)
  assert.doesNotMatch(codigo, /\b(curl|wget)\b|^\s*(- )?uses:/m, 'no baja binarios ni usa otras acciones');
});

test('Fase 109: toda acción de terceros en .github/ va fijada a un SHA completo', () => {
  const archivos = [...workflows.map(({ f, s }) => ({ f, s })), { f: 'actions/ssh-servidor/action.yml', s: fs.readFileSync(ACCION, 'utf8') }];
  for (const { f, s } of archivos) {
    for (const m of s.matchAll(/^\s*(?:- )?uses:\s*([^\s#]+)/gm)) {
      const u = m[1];
      if (u.startsWith('./')) continue;
      assert.match(u, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, f + ': ' + u);
    }
  }
});
