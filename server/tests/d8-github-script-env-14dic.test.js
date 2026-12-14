// d8-github-script-env-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgo D8 (14/12/2026).
// `monitor-produccion.yml` y `salud-servidor.yml` metían datos de afuera dentro del JS de `github-script` con
// `${{ }}` (GitHub los pega como texto ANTES de correr el JS), en jobs con `issues: write`: la versión que devuelve
// /api/health y lo que manda el servidor por SSH. Un servidor comprometido podía cerrar la comilla y correr JS con el
// token del job (crear o editar issues). Ahora entran por `env:` y el JS los lee con `process.env` (texto, nunca
// código), validados; el servidor además se limpia en el origen. La prueba lee los workflows (sin YAML) y corre el JS
// de `github-script` con un `github` falso, emulando cómo GitHub sustituye `${{ }}`, con valores maliciosos.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const WF = path.join(__dirname, '..', '..', '.github', 'workflows');
const leer = (f) => fs.readFileSync(path.join(WF, f), 'utf8').replace(/\r\n/g, '\n');
const workflows = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, s: leer(f) }));

// Los pasos de un workflow: cada `- ` con la sangría de los pasos (6 espacios), hasta el siguiente.
function pasos(s) {
  const fuera = [];
  let actual = null;
  for (const l of s.split('\n')) {
    if (/^ {6}- /.test(l)) { actual = [l]; fuera.push(actual); continue; }
    if (actual && (/^ {7,}/.test(l) || l.trim() === '')) actual.push(l);
    else actual = null;
  }
  return fuera.map((ls) => {
    const texto = ls.join('\n');
    return { texto, nombre: (texto.match(/- name: (.+)/) || [])[1] || '' };
  });
}

// Un bloque literal `clave: |` del paso, sin la sangría.
function bloque(texto, clave) {
  const ls = texto.split('\n');
  const i = ls.findIndex((l) => new RegExp(`^\\s+${clave}: \\|\\s*$`).test(l));
  if (i < 0) return null;
  const sangria = ls.slice(i + 1).find((l) => l.trim()).match(/^ */)[0].length;
  const fuera = [];
  for (let k = i + 1; k < ls.length; k++) {
    if (ls[k].trim() && ls[k].match(/^ */)[0].length < sangria) break;
    fuera.push(ls[k].slice(sangria));
  }
  return fuera.join('\n');
}

// El `env:` del paso: { NOMBRE: 'steps.x.outputs.y' | 'env.X' | texto }.
function envDe(texto) {
  const ls = texto.split('\n');
  const i = ls.findIndex((l) => /^ {8}env:\s*$/.test(l));
  const fuera = {};
  if (i < 0) return fuera;
  for (let k = i + 1; k < ls.length && /^ {10}\S/.test(ls[k]); k++) {
    const m = ls[k].match(/^ {10}([A-Z_]+): (.*)$/);
    if (m) fuera[m[1]] = (m[2].match(/^\$\{\{ *(.+?) *\}\}$/) || [null, m[2]])[1];
  }
  return fuera;
}

const conScript = workflows.flatMap(({ f, s }) => pasos(s)
  .filter((p) => /uses: actions\/github-script@/.test(p.texto))
  .map((p) => ({ f, ...p, script: bloque(p.texto, 'script') })));

test('D8: ningún github-script pega datos con ${{ }} dentro del JS', () => {
  assert.ok(conScript.length >= 2, 'monitor y salud tienen github-script');
  for (const p of conScript) assert.doesNotMatch(p.script, /\$\{\{/, `${p.f} · ${p.nombre}`);
});

test('D8: monitor y salud no pegan outputs con ${{ }} dentro de un run:', () => {
  for (const f of ['monitor-produccion.yml', 'salud-servidor.yml']) {
    for (const p of pasos(leer(f))) {
      const run = bloque(p.texto, 'run');
      if (run) assert.doesNotMatch(run, /\$\{\{/, `${f} · ${p.nombre}`);
    }
  }
});

test('D8: la versión de /api/health y lo que manda el servidor se limpian en el origen', () => {
  const monitor = leer('monitor-produccion.yml');
  assert.match(monitor, /\[\[ "\$VERSION" =~ \^\[0-9\]\[0-9\.\]\{0,19\}\$ \]\] \|\| VERSION="desconocida"/);
  const salud = leer('salud-servidor.yml');
  assert.match(salud, /val\(\) \{ grep -m1 "\^\$1=" \/tmp\/salud\.txt \| cut -d= -f2- \| tr -cd '[^']+' \| cut -c1-40; \}/);
  assert.match(salud, /DELIM="__RESUMEN_\$\(openssl rand -hex 8\)__"/, 'delimitador al azar para el resumen');
});

// Corre el JS de un github-script como lo haría GitHub: primero sustituye `${{ }}` por los valores (texto pegado), con
// el env del paso en process.env, y un `github` falso que guarda lo que se escribiría en los issues.
async function correrScript(p, valores) {
  const sustituir = (expr) => {
    const m = expr.match(/^steps\.(\w+)\.outputs\.(\w+)$/);
    if (m) return valores[`${m[1]}.${m[2]}`] ?? '';
    const n = expr.match(/^needs\.salud\.outputs\.(\w+)$/); // D9: el aviso lee los outputs del job de salud
    if (n) return valores[`evaluar.${n[1]}`] ?? '';
    if (expr === 'env.ISSUE_TITULO') return 'Titulo';
    if (expr === 'env.ISSUE_LABEL') return 'etiqueta';
    return '';
  };
  const js = p.script.replace(/\$\{\{ *(.+?) *\}\}/g, (_, e) => sustituir(e));
  const env = {};
  for (const [k, v] of Object.entries(envDe(p.texto))) env[k] = /^(steps|needs|env)\./.test(v) ? sustituir(v) : v;
  const escrito = [];
  const github = { rest: { issues: {
    createLabel: async () => ({}),
    listForRepo: async () => ({ data: [] }),
    create: async ({ body }) => { escrito.push(body); return { data: { number: 1 } }; },
    createComment: async ({ body }) => { escrito.push(body); },
    update: async () => ({}),
  } } };
  const context = { repo: { owner: 'o', repo: 'r' }, runId: 1 };
  const antes = { ...process.env };
  Object.assign(process.env, env);
  delete globalThis.__D8_INYECTADO;
  const log = console.log;
  console.log = () => {};
  let error = null;
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    await new AsyncFunction('github', 'context', 'core', js)(github, context, {});
  } catch (e) {
    error = e;
  } finally {
    console.log = log;
    for (const k of Object.keys(env)) { if (k in antes) process.env[k] = antes[k]; else delete process.env[k]; }
  }
  const inyectado = globalThis.__D8_INYECTADO === 1;
  delete globalThis.__D8_INYECTADO;
  return { escrito, inyectado, error };
}

const MALO = {
  comilla: "x'; globalThis.__D8_INYECTADO = 1; '",
  backtick: '`; globalThis.__D8_INYECTADO = 1; `',
  plantilla: '${globalThis.__D8_INYECTADO = 1}',
};

test('D8: el github-script de salud con un servidor que manda JS: no lo corre y el issue sale limpio', async () => {
  const p = conScript.find((x) => x.f === 'salud-servidor.yml');
  for (const [tipo, malo] of Object.entries(MALO)) {
    const r = await correrScript(p, {
      'evaluar.problema': '1',
      'evaluar.motivos': ` servicio-backup-fallo(${malo})`,
      'evaluar.resumen': `Disco sistema (/): 13%\nUltima corrida del servicio: ${malo}`,
    });
    assert.equal(r.inyectado, false, `${tipo}: no corre el JS que manda el servidor`);
    assert.equal(r.error, null, `${tipo}: el script no se rompe (${r.error && r.error.message})`);
    assert.equal(r.escrito.length, 1, `${tipo}: abre el issue`);
    assert.doesNotMatch(r.escrito[0].split('\n\nCorrida:')[0], /[`'$;={}]/, `${tipo}: sin signos de código en el issue`);
    assert.match(r.escrito[0], /Disco sistema \(\/\): 13%/);
  }
});

test('D8: el github-script del monitor con una versión maliciosa: no la corre y no la publica', async () => {
  const p = conScript.find((x) => x.f === 'monitor-produccion.yml');
  for (const [tipo, malo] of Object.entries(MALO)) {
    const r = await correrScript(p, {
      'evaluar.problema': '1', 'evaluar.motivos': ' health', 'health.ok': '0', 'health.tiempo_ms': '120',
      'health.version': `1.354.11${malo}`, 'cert.dias': '80',
    });
    assert.equal(r.inyectado, false, `${tipo}: no corre el JS de la versión`);
    assert.equal(r.error, null, `${tipo}: el script no se rompe (${r.error && r.error.message})`);
    assert.match(r.escrito[0], /Version: desconocida/, `${tipo}: una versión que no es versión no se publica`);
  }
  const ok = await correrScript(p, {
    'evaluar.problema': '1', 'evaluar.motivos': ' certificado(10d)', 'health.ok': '1', 'health.tiempo_ms': '95',
    'health.version': '1.354.11', 'cert.dias': '10',
  });
  assert.match(ok.escrito[0], /Version: 1\.354\.11/);
  assert.match(ok.escrito[0], /Motivo\(s\): certificado\(10d\)/);
});

const hayBash = spawnSync('bash', ['-c', 'command -v openssl']).status === 0;

test('D8: «Evaluar umbrales» de salud limpia lo que manda el servidor y no deja que cierre el resumen', { skip: !hayBash && 'sin bash u openssl' }, () => {
  const p = pasos(leer('salud-servidor.yml')).find((x) => /Evaluar umbrales/.test(x.nombre));
  const run = bloque(p.texto, 'run');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd8-'));
  try {
    const out = path.join(dir, 'out');
    fs.writeFileSync(out, '');
    const stdout = [
      'DISCO_SISTEMA_PCT=13', 'DISCO_DATOS_PCT=16', 'MEM_USADA_PCT=53', 'MEM_TOTAL_MB=913', 'MEM_USADA_MB=492',
      'DOCKER_IMAGENES=3', 'DOCKER_IMAGENES_SIZE=815.1MB', 'DB_SIZE_MB=198.0', 'BACKUP_FECHA=2026-12-14 03:19',
      'BACKUP_HORAS=13', 'BACKUP_TAMANO_MB=197.9', 'TIMER_ESTADO=active', 'TIMER_ENABLED=enabled',
      'SERVICIO_RESULT=fail`id`$(id)\'";{}=x' + 'A'.repeat(80), 'BACKUP_S3=OK',
    ].join('\n');
    const r = spawnSync('bash', ['-c', run], {
      encoding: 'utf8', env: { ...process.env, SALUD_STDOUT: stdout, DIAS_CERT: '83', GITHUB_OUTPUT: out },
    });
    assert.equal(r.status, 0, r.stderr);
    const texto = fs.readFileSync(out, 'utf8');
    // Las claves de primer nivel del archivo de outputs: problema, motivos y resumen (con su delimitador al azar).
    const m = texto.match(/^resumen<<(__RESUMEN_[0-9a-f]{16}__)$/m);
    assert.ok(m, 'resumen con delimitador al azar');
    const claves = texto.replace(new RegExp(`resumen<<${m[1]}\\n[\\s\\S]*?\\n${m[1]}\\n`), '').split('\n').filter(Boolean).map((l) => l.split('=')[0]);
    assert.deepEqual(claves, ['problema', 'motivos']);
    assert.match(texto, /^problema=1$/m, 'un servicio que no es success es un problema');
    assert.doesNotMatch(texto, /[`'";{}]|\$\(/, 'sin signos de código en los outputs');
    const linea = texto.split('\n').find((l) => l.startsWith('Ultima corrida del servicio: '));
    assert.ok(linea.length <= 'Ultima corrida del servicio: '.length + 40, 'cortado a 40 caracteres');
    assert.doesNotMatch(r.stdout, /`|\$\(/, 'el log tampoco muestra los signos');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
