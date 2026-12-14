// d9-permisos-por-job-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgo D9 (14/12/2026).
// `salud-servidor.yml` daba `id-token: write` (asumir el rol de AWS) e `issues: write` a todo el workflow: el paso que
// escribe issues tenía acceso al rol de AWS, y los pasos con AWS y SSH podían escribir issues. Ahora hay dos jobs, cada
// uno con lo suyo, y nada a nivel de workflow; en `deploy.yml`, el job `vigente` (solo lee la cabeza de main) ya no
// recibe el rol. Regla general: ningún job junta `id-token: write` con `issues: write`. La prueba lee los workflows
// (sin YAML: formato uniforme, 2 espacios por nivel).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const WF = path.join(__dirname, '..', '..', '.github', 'workflows');
const leer = (f) => fs.readFileSync(path.join(WF, f), 'utf8').replace(/\r\n/g, '\n');
const workflows = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, s: leer(f) }));

// `permissions` en una sangría dada: null si no está, {} si es `{}`, o { permiso: nivel }.
function permisosEn(lineas, sangria) {
  const pre = ' '.repeat(sangria);
  const i = lineas.findIndex((l) => l.startsWith(pre + 'permissions:') && !l.startsWith(pre + ' '));
  if (i < 0) return null;
  const resto = lineas[i].slice(pre.length + 'permissions:'.length).replace(/#.*/, '').trim();
  if (resto === '{}') return {};
  if (resto) return { todo: resto }; // read-all / write-all
  const fuera = {};
  for (let k = i + 1; k < lineas.length; k++) {
    const m = lineas[k].match(new RegExp(`^${pre}  ([a-z-]+): *([a-z]+)`));
    if (!m) { if (lineas[k].trim() === '' || /^\s*#/.test(lineas[k])) continue; break; }
    fuera[m[1]] = m[2];
  }
  return fuera;
}

// Los jobs: { nombre: lineas del job }.
function jobs(s) {
  const L = s.split('\n');
  const ini = L.findIndex((l) => l === 'jobs:');
  const fuera = {};
  let actual = null;
  for (const l of L.slice(ini + 1)) {
    const m = l.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (m) { actual = m[1]; fuera[actual] = []; continue; }
    if (/^\S/.test(l)) break;
    if (actual) fuera[actual].push(l);
  }
  return fuera;
}

// Permisos efectivos de cada job: los suyos o, si no tiene, los del workflow.
function efectivos(s) {
  const wf = permisosEn(s.split('\n'), 0);
  return Object.entries(jobs(s)).map(([nombre, ls]) => ({ nombre, ls, permisos: permisosEn(ls, 4) ?? wf }));
}

test('D9: ningún job junta el rol de AWS (id-token: write) con escribir issues', () => {
  for (const { f, s } of workflows) {
    for (const { nombre, permisos } of efectivos(s)) {
      const p = permisos || {};
      assert.ok(!(p['id-token'] === 'write' && p.issues === 'write'), `${f} · ${nombre}: id-token e issues juntos`);
      assert.ok(!p.todo || p.todo === 'read-all', `${f} · ${nombre}: sin write-all`);
    }
  }
});

test('D9: salud-servidor en dos jobs: el que entra al servidor sin issues, el del aviso solo con issues', () => {
  const s = leer('salud-servidor.yml');
  assert.match(s, /^permissions: \{\}$/m, 'nada a nivel de workflow');
  const js = efectivos(s);
  assert.deepEqual(js.map((j) => j.nombre), ['salud', 'aviso']);
  const [salud, aviso] = js;
  assert.deepEqual(salud.permisos, { 'id-token': 'write', contents: 'read' });
  assert.deepEqual(aviso.permisos, { issues: 'write' });
  const textoSalud = salud.ls.join('\n');
  const textoAviso = aviso.ls.join('\n');
  assert.match(textoAviso, /^ {4}needs: salud$/m);
  assert.doesNotMatch(textoSalud, /actions\/github-script@/, 'el job con AWS no escribe issues');
  assert.match(textoAviso, /actions\/github-script@/);
  assert.doesNotMatch(textoAviso, /configure-aws-credentials|puerto-22|ssh-servidor|secrets\./, 'el aviso no toca AWS ni SSH');
  for (const o of ['problema', 'motivos', 'resumen']) {
    assert.match(textoSalud, new RegExp(`^ {6}${o}: \\$\\{\\{ steps\\.evaluar\\.outputs\\.${o} \\}\\}$`, 'm'), 'output ' + o);
    assert.match(textoAviso, new RegExp(`needs\\.salud\\.outputs\\.${o}`), 'el aviso lee ' + o);
  }
});

test('D9: sin veredicto del job de salud, el aviso cuenta problema y el job falla (nunca verde sin medir)', () => {
  const aviso = efectivos(leer('salud-servidor.yml')).find((j) => j.nombre === 'aviso').ls.join('\n');
  assert.match(aviso, /const problema = veredicto !== '0';/);
  assert.match(aviso, /if \(veredicto !== '0' && veredicto !== '1'\) motivos = 'sin veredicto del job de salud';/);
  assert.match(aviso, /- name: Fallar el job si hay un problema[^\n]*\n(?:\s+#[^\n]*\n)*\s+if: needs\.salud\.outputs\.problema != '0'$/m);
});

test('D9: deploy.yml da el rol de AWS solo al job que despliega', () => {
  const s = leer('deploy.yml');
  assert.match(s, /^permissions: \{\}$/m, 'nada a nivel de workflow');
  const js = Object.fromEntries(efectivos(s).map((j) => [j.nombre, j.permisos]));
  assert.deepEqual(js.vigente, {}, 'vigente solo hace git ls-remote del repo público');
  assert.deepEqual(js.deploy, { 'id-token': 'write', contents: 'read' });
});

test('D9: el aviso corre con el veredicto que llega (y sin veredicto abre el issue)', async () => {
  const aviso = efectivos(leer('salud-servidor.yml')).find((j) => j.nombre === 'aviso').ls;
  const i = aviso.findIndex((l) => /^\s+script: \|$/.test(l));
  const sangria = aviso[i + 1].match(/^ */)[0].length;
  const js = [];
  for (let k = i + 1; k < aviso.length && (!aviso[k].trim() || aviso[k].match(/^ */)[0].length >= sangria); k++) js.push(aviso[k].slice(sangria));
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const correr = async (env) => {
    const escrito = [];
    const github = { rest: { issues: {
      createLabel: async () => ({}), listForRepo: async () => ({ data: [] }), update: async () => ({}),
      create: async ({ body }) => { escrito.push(body); return { data: { number: 1 } }; },
      createComment: async ({ body }) => { escrito.push(body); },
    } } };
    const antes = { ...process.env };
    Object.assign(process.env, { ISSUE_TITULO: 'Titulo', ISSUE_LABEL: 'servidor', MOTIVOS: '', RESUMEN: '' }, env);
    const log = console.log;
    console.log = () => {};
    try {
      await new AsyncFunction('github', 'context', 'core', js.join('\n'))(github, { repo: { owner: 'o', repo: 'r' }, runId: 1 }, {});
    } finally {
      console.log = log;
      for (const k of ['ISSUE_TITULO', 'ISSUE_LABEL', 'MOTIVOS', 'RESUMEN', 'PROBLEMA']) { if (k in antes) process.env[k] = antes[k]; else delete process.env[k]; }
    }
    return escrito;
  };
  assert.deepEqual(await correr({ PROBLEMA: '0', RESUMEN: 'Disco sistema (/): 13%' }), [], 'todo bien: sin issue');
  const conProblema = await correr({ PROBLEMA: '1', MOTIVOS: ' disco-datos(85%)', RESUMEN: 'Disco de datos: 85%' });
  assert.match(conProblema[0], /Motivo\(s\): disco-datos\(85%\)/);
  const sinVeredicto = await correr({ PROBLEMA: '' });
  assert.equal(sinVeredicto.length, 1, 'sin veredicto también abre el issue');
  assert.match(sinVeredicto[0], /Motivo\(s\): sin veredicto del job de salud/);
});
