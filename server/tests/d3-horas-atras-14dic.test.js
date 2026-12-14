// d3-horas-atras-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgo D3 (14/12/2026).
// `verificar-logs-produccion.yml` recibe `horas_atras` como texto libre. Antes iba directo a la aritmética de bash
// (`$(( … HORAS … ))`), que ejecuta lo que venga en un índice: `a[$(comando)]` corría el comando, con el rol de AWS
// ya asumido. Ahora un paso lo valida (entero de 1 a 9999) ANTES de autenticarse en AWS, y los pasos que buscan en
// CloudWatch solo usan el número validado. Esta prueba lee el workflow (sin YAML: formato uniforme) y corre el paso
// de validación con bash, con valores buenos y malos.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const WF = path.join(__dirname, '..', '..', '.github', 'workflows', 'verificar-logs-produccion.yml');
const s = fs.readFileSync(WF, 'utf8').replace(/\r\n/g, '\n');
const lineas = s.split('\n');

// Los pasos del job: cada `- name:`/`- uses:` con la sangría de los pasos, hasta el siguiente.
function pasos() {
  const fuera = [];
  let actual = null;
  for (const l of lineas) {
    if (/^ {6}- /.test(l)) { actual = { lineas: [l] }; fuera.push(actual); continue; }
    if (actual && (/^ {7,}/.test(l) || l.trim() === '')) actual.lineas.push(l);
    else actual = null;
  }
  return fuera.map((p) => {
    const texto = p.lineas.join('\n');
    const nombre = (texto.match(/^\s+- name: (.+)$/m) || [])[1] || (texto.match(/^\s+- uses: (.+)$/m) || [])[1] || '';
    return { nombre, texto };
  });
}

// El `run: |` de un paso, sin la sangría.
function scriptDe(texto) {
  const ls = texto.split('\n');
  const i = ls.findIndex((l) => /^\s+run: \|\s*$/.test(l));
  assert.ok(i >= 0, 'el paso tiene run: |');
  const cuerpo = ls.slice(i + 1);
  const sangria = cuerpo.find((l) => l.trim())?.match(/^ */)[0].length;
  return cuerpo.filter((l, k) => k < cuerpo.length && (l.trim() === '' || l.startsWith(' '.repeat(sangria))))
    .map((l) => l.slice(sangria)).join('\n');
}

const todos = pasos();
const validar = todos.find((p) => /Validar horas_atras/.test(p.nombre));
const iAws = todos.findIndex((p) => /Autenticar en AWS/.test(p.nombre));

test('D3: un paso valida horas_atras antes de autenticarse en AWS', () => {
  assert.ok(validar, 'existe el paso «Validar horas_atras»');
  assert.ok(iAws > 0 && todos.indexOf(validar) < iAws, 'la validación va antes de «Autenticar en AWS (OIDC)»');
});

test('D3: el texto libre solo llega al paso de validación, y la aritmética usa el número validado', () => {
  const usos = todos.filter((p) => /inputs\.horas_atras/.test(p.texto));
  assert.deepEqual(usos.map((p) => p.nombre), [validar.nombre], 'solo el paso de validación lee inputs.horas_atras');
  // En ningún paso el valor sin validar entra a `$(( ))` ni a `let`.
  assert.doesNotMatch(s, /\$\(\([^)]*HORAS_ATRAS_INPUT/, 'el valor sin validar no entra a la aritmética');
  for (const p of todos.filter((x) => /\$\(\(.*HORAS/.test(x.texto) && x !== validar)) {
    assert.match(p.texto, /\[\[ "\$\{HORAS:-\}" =~ \^\[0-9\]\{1,4\}\$ \]\]/, p.nombre + ': vuelve a comprobar HORAS antes de usarlo');
  }
});

const hayBash = spawnSync('bash', ['-c', 'exit 0']).status === 0;

test('D3: el paso de validación acepta enteros de 1 a 9999 y rechaza lo demás sin ejecutar nada', { skip: !hayBash && 'sin bash' }, () => {
  const script = scriptDe(validar.texto);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd3-'));
  try {
    const correr = (valor) => {
      const envFile = path.join(dir, 'github-env');
      fs.writeFileSync(envFile, '');
      const env = { ...process.env, GITHUB_ENV: envFile };
      if (valor === undefined) delete env.HORAS_ATRAS_INPUT; else env.HORAS_ATRAS_INPUT = valor;
      const r = spawnSync('bash', ['-c', script], { cwd: dir, env, encoding: 'utf8' });
      return { status: r.status, salida: (r.stdout || '') + (r.stderr || ''), escrito: fs.readFileSync(envFile, 'utf8') };
    };
    for (const [valor, esperado] of [['24', '24'], ['', '24'], [undefined, '24'], ['1', '1'], ['9999', '9999'], ['024', '24'], ['720', '720']]) {
      const r = correr(valor);
      assert.equal(r.status, 0, `«${valor}» es válido: ${r.salida}`);
      assert.equal(r.escrito, `HORAS=${esperado}\n`, `«${valor}» → HORAS=${esperado}`);
    }
    const marca = path.join(dir, 'EJECUTADO');
    for (const valor of ['0', '10000', '-1', '1e3', ' 24', '24 ', '24\n', 'abc', '2 4', '0x10',
      `a[$(touch ${marca.replace(/\\/g, '/')})]`, '`touch EJECUTADO`', '$(touch EJECUTADO)', 'HORAS', '24;touch EJECUTADO']) {
      const r = correr(valor);
      assert.notEqual(r.status, 0, `«${valor}» debe rechazarse`);
      assert.equal(r.escrito, '', `«${valor}» no escribe nada en GITHUB_ENV`);
      assert.match(r.salida, /::error::horas_atras debe ser un número entero de 1 a 9999/);
      assert.ok(!fs.existsSync(marca), `«${valor}» no ejecutó nada`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
