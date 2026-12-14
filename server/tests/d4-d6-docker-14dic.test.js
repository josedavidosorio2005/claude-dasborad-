// d4-d6-docker-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgos D4, D5, D6 y D16 (14/12/2026).
//  - D4: Caddy iba como `caddy:2` (la 2.x del día en cada deploy). Ahora versión y digest fijos, iguales en los 3
//    compose.
//  - D5: las bases de Node iban por etiqueta (`node:24-bookworm`). Ahora versión y digest en las líneas FROM del
//    Dockerfile, y ci.yml y deploy.yml las leen de ahí.
//  - D6: sin límites ni endurecimiento. Ahora deploy/docker-compose.override.yml (memoria para 1 GB de RAM,
//    no-new-privileges, cap_drop), que el deploy copia a la instancia sin tocar su docker-compose.yml, con respaldo,
//    validación y vuelta al anterior si la app o Caddy no quedan estables.
//  - D16: la imagen final daba al usuario `node` escritura sobre el código y traía npm y curl.
// Las pruebas leen los archivos (sin librería de YAML: formato uniforme, 2 espacios por nivel) y corren el script
// real del deploy con bash y un `docker`, `curl` y `aws` falsos.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.join(__dirname, '..', '..');
const leer = (r) => (fs.existsSync(path.join(RAIZ, r)) ? fs.readFileSync(path.join(RAIZ, r), 'utf8').replace(/\r\n/g, '\n') : '');
const DOCKERFILE = leer('server/Dockerfile');
const PLANTILLA = leer('deploy/docker-compose.prod.yml');
const RAIZ_COMPOSE = leer('docker-compose.yml');
const OVERRIDE = leer('deploy/docker-compose.override.yml');
const DEPLOY = leer('.github/workflows/deploy.yml');
const CI = leer('.github/workflows/ci.yml');

// Las líneas de un servicio (sangría 2) de un compose.
function servicio(compose, nombre) {
  const L = compose.split('\n');
  const i = L.indexOf(`  ${nombre}:`);
  if (i < 0) return [];
  const fuera = [];
  for (const l of L.slice(i + 1)) {
    if (/^ {0,2}\S/.test(l)) break;
    fuera.push(l);
  }
  return fuera;
}
const valor = (lineas, clave) => {
  const l = lineas.find((x) => x.startsWith(`    ${clave}:`));
  return l ? l.slice(`    ${clave}:`.length).replace(/\s+#.*$/, '').trim() : null;
};
function lista(lineas, clave) {
  const i = lineas.findIndex((x) => x === `    ${clave}:`);
  if (i < 0) return [];
  const fuera = [];
  for (const l of lineas.slice(i + 1)) {
    if (/^\s*#/.test(l)) continue;
    const m = l.match(/^ {6}- (.+)$/);
    if (!m) break;
    fuera.push(m[1].trim());
  }
  return fuera;
}
const megas = (v) => {
  const m = String(v || '').match(/^(\d+)([mg])$/);
  return m ? Number(m[1]) * (m[2] === 'g' ? 1024 : 1) : NaN;
};

test('D5: las 2 bases de Node van fijadas a la misma versión y a digest', () => {
  const froms = DOCKERFILE.split('\n').filter((l) => l.startsWith('FROM '));
  assert.equal(froms.length, 2, 'el Dockerfile tiene 2 etapas');
  const re = /^FROM \$\{NODE_REGISTRY\}\/node:(24\.\d+\.\d+)-bookworm(-slim)?@sha256:[0-9a-f]{64} AS (deps|runtime)$/;
  const m = froms.map((l) => l.match(re));
  assert.ok(m.every(Boolean), `FROM sin versión y digest: ${froms.join(' | ')}`);
  assert.equal(m[0][1], m[1][1], 'deps y runtime con la misma versión de Node');
  assert.equal(m[0][2], undefined, 'deps: imagen completa (compila si hiciera falta)');
  assert.equal(m[1][2], '-slim', 'runtime: imagen slim');
});

test('D5: ci.yml y deploy.yml bajan las bases que dice el Dockerfile (por digest), sin etiquetas propias', () => {
  for (const [nombre, wf] of [['ci.yml', CI], ['deploy.yml', DEPLOY]]) {
    assert.match(wf, /BASES="\$\(sed -nE .*server\/Dockerfile\)"/, `${nombre}: lee las bases del Dockerfile`);
    assert.match(wf, /for IMG in \$BASES; do/, `${nombre}: baja esas bases`);
    const codigo = wf.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    assert.doesNotMatch(codigo, /node:24-bookworm/, `${nombre}: sin la etiqueta flotante (fuera de comentarios)`);
  }
  // El sed de los workflows saca exactamente las 2 referencias del Dockerfile.
  const sed = DEPLOY.match(/sed -nE '([^']+)' server\/Dockerfile/)[1];
  const m = sed.match(/^s\|(.+)\|\\1\|p$/);
  assert.ok(m, 'el sed es s|...|\\1|p');
  const re = new RegExp(m[1].replace(/\\\$\\\{/g, '\\$\\{').replace(/\\\}/g, '\\}'));
  const sacadas = DOCKERFILE.split('\n').map((l) => l.match(re)).filter(Boolean).map((x) => x[1]);
  assert.equal(sacadas.length, 2);
  assert.ok(sacadas.every((s) => /^node:24\.\d+\.\d+-bookworm(-slim)?@sha256:[0-9a-f]{64}$/.test(s)), sacadas.join(' '));
});

test('D16: imagen final sin curl ni npm, código de root y solo data/ para node, healthcheck con node', () => {
  const runtime = DOCKERFILE.slice(DOCKERFILE.indexOf(' AS runtime'));
  assert.doesNotMatch(runtime, /apt-get install[^\n]*curl/, 'no instala curl');
  assert.match(runtime, /rm -rf \/usr\/local\/lib\/node_modules \/usr\/local\/bin\/npm \/usr\/local\/bin\/npx/, 'quita npm y npx');
  assert.doesNotMatch(DOCKERFILE, /chown -R/, 'ningún chown recursivo');
  assert.match(runtime, /\nRUN mkdir -p \/app\/server\/data && chown node:node \/app\/server\/data\nUSER node\n/);
  const hc = (runtime.match(/\nHEALTHCHECK [^\n]*\\\n[^\n]*\n/) || [''])[0];
  assert.match(hc, /CMD \["node", "-e", "fetch\('http:\/\/127\.0\.0\.1:/, 'healthcheck con node');
  assert.doesNotMatch(hc, /curl/);
});

test('D4: Caddy con la misma versión y digest en los 3 compose; ningún healthcheck usa curl', () => {
  const imagenes = [PLANTILLA, RAIZ_COMPOSE, OVERRIDE].map((c) => valor(servicio(c, 'caddy'), 'image'));
  assert.ok(/^caddy:2\.\d+\.\d+@sha256:[0-9a-f]{64}$/.test(imagenes[2] || ''), `override: ${imagenes[2]}`);
  assert.deepEqual(imagenes, [imagenes[2], imagenes[2], imagenes[2]], 'plantilla, raíz y override iguales');
  for (const c of [PLANTILLA, RAIZ_COMPOSE, OVERRIDE]) {
    const tests = c.split('\n').filter((l) => /^\s+test: \[/.test(l));
    assert.ok(tests.length >= 1);
    for (const t of tests) assert.match(t, /^\s+test: \["CMD", "node", "-e", /, t);
  }
});

test('D6: límites para 1 GB de RAM y endurecimiento de app y Caddy en el override; CI arranca la app igual', () => {
  const app = servicio(OVERRIDE, 'app');
  const caddy = servicio(OVERRIDE, 'caddy');
  const memApp = megas(valor(app, 'mem_limit'));
  const swapApp = megas(valor(app, 'memswap_limit'));
  const memCaddy = megas(valor(caddy, 'mem_limit'));
  const swapCaddy = megas(valor(caddy, 'memswap_limit'));
  assert.ok(memApp >= 512 && swapApp >= memApp, `app: ${memApp} MB y ${swapApp} MB con swap`);
  assert.ok(memCaddy >= 128 && swapCaddy >= memCaddy, `caddy: ${memCaddy} MB y ${swapCaddy} MB con swap`);
  assert.ok(memApp + memCaddy <= 913, 'entre los dos, nunca más que la RAM de la instancia (913 MB)');
  const opciones = (app.find((l) => /^\s+NODE_OPTIONS:/.test(l)) || '').split(':').slice(1).join(':').trim();
  const heap = Number((opciones.match(/^--max-old-space-size=(\d+)$/) || [])[1]);
  assert.ok(heap >= 384 && heap < memApp - 128, `tope de JavaScript ${heap} MB, por debajo del límite con margen`);
  for (const [nombre, s] of [['app', app], ['caddy', caddy]]) {
    assert.deepEqual(lista(s, 'security_opt'), ['no-new-privileges:true'], `${nombre}: no-new-privileges`);
    assert.deepEqual(lista(s, 'cap_drop'), ['ALL'], `${nombre}: cap_drop ALL`);
  }
  assert.deepEqual(lista(app, 'cap_add'), [], 'la app no necesita ninguna capacidad');
  assert.deepEqual(lista(caddy, 'cap_add'), ['NET_BIND_SERVICE'], 'Caddy solo abre 80 y 443');
  // El smoke test de CI arranca la imagen con lo mismo.
  const corrida = CI.slice(CI.indexOf('docker run -d --name inconexion-ci'), CI.indexOf('inconexion:ci\n', CI.indexOf('docker run -d --name inconexion-ci')));
  assert.match(corrida, new RegExp(`--memory ${valor(app, 'mem_limit')} --memory-swap ${valor(app, 'memswap_limit')} --cap-drop ALL --security-opt no-new-privileges:true`));
  assert.match(corrida, new RegExp(`-e NODE_OPTIONS=${opciones}\\b`));
  assert.match(CI, /\[ "\$ESTADO" = healthy \]/, 'CI exige que el HEALTHCHECK de la imagen quede en healthy');
  assert.match(CI, /for b in curl npm npx corepack yarn yarnpkg; do/, 'CI revisa D16 en la imagen');
});

test('D6: el deploy manda el override en base64 con su sha256 y nunca escribe el docker-compose.yml de la instancia', () => {
  assert.match(DEPLOY, /echo "b64=\$\(base64 -w0 deploy\/docker-compose\.override\.yml\)" >> "\$GITHUB_OUTPUT"/);
  assert.match(DEPLOY, /variables: COMPOSE_OVERRIDE_B64,COMPOSE_OVERRIDE_SHA\n/);
  assert.doesNotMatch(DEPLOY, />\s*docker-compose\.yml\b|(cp|mv)\s[^\n]*\sdocker-compose\.yml\s*$/m, 'no escribe docker-compose.yml');
});

// ── El script real del deploy, con docker, curl y aws falsos ──
function scriptDeploy() {
  const L = DEPLOY.split('\n');
  const paso = L.findIndex((l) => l === '      - name: Desplegar en la instancia por SSH');
  const ini = L.findIndex((l, i) => i > paso && l === '          script: |');
  if (paso < 0 || ini < 0) return null;
  const fuera = [];
  for (const l of L.slice(ini + 1)) {
    if (l.trim() !== '' && !l.startsWith('            ')) break;
    fuera.push(l.slice(12));
  }
  return fuera.join('\n')
    .replace(/\$\{\{ env\.AWS_REGION \}\}/g, 'us-east-1')
    .replace(/\$\{\{ steps\.ecr\.outputs\.registry \}\}/g, 'registro.example')
    .replace(/\$\{\{ env\.IMAGE \}\}/g, 'registro.example/inconexion:abc')
    .replace(/^cd \/opt\/inconexion$/m, 'cd instancia');
}

const DOCKER_FALSO = `#!/usr/bin/env bash
# docker falso: anota cada llamada y responde según el override que haya en la carpeta de la "instancia".
echo "docker $*" >> ../llamadas.log
case "$1" in
  login) cat > /dev/null ;;
  stats) echo "inconexion-app-1 50MiB / 640MiB" ;;
  inspect)
    id="\${@: -1}"
    case "$3" in
      *RestartCount*)
        if [ "$id" = caddy1 ] && grep -q CADDY_INESTABLE docker-compose.override.yml 2> /dev/null; then
          n=$(( $(cat ../reinicios 2> /dev/null || echo 0) + 1 )); echo "$n" > ../reinicios; echo "true/false/$n"
        else echo "true/false/0"; fi ;;
      *) echo "memoria=1 memoria+swap=2" ;;
    esac ;;
  compose)
    shift; archivos=()
    while [ "$1" = "-f" ]; do archivos+=("$2"); shift 2; done
    case "$1" in
      config) for f in "\${archivos[@]}"; do if grep -q INVALIDO "$f"; then echo "no valido" >&2; exit 1; fi; done ;;
      pull) [ -f ../pull-falla ] && exit 1 ;;
      up) { [ -f docker-compose.override.yml ] && cat docker-compose.override.yml || echo "(sin override)"; echo "-- up"; } >> ../aplicado.log ;;
      ps) case "\${@: -1}" in app) echo app1 ;; caddy) echo caddy1 ;; *) printf 'app1\\ncaddy1\\n' ;; esac ;;
    esac ;;
esac
exit 0
`;
const CURL_FALSO = `#!/usr/bin/env bash
# curl falso: la app responde salvo que el override de la "instancia" diga APP_ROTA.
if grep -q APP_ROTA docker-compose.override.yml 2> /dev/null; then exit 7; fi
echo '{"ok":true}'
`;

const hayBash = spawnSync('bash', ['-c', 'command -v base64 && command -v sha256sum && command -v cmp'], { encoding: 'utf8' }).status === 0;

test('D6: el script del deploy aplica el override con respaldo y vuelve al anterior si algo falla', { skip: !hayBash && 'sin bash' }, () => {
  const script = scriptDeploy();
  assert.ok(script, 'el paso de deploy tiene su script');
  assert.doesNotMatch(script, /\$\{\{/, 'sin expresiones de GitHub sin reemplazar');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd6-deploy-'));
  try {
    fs.mkdirSync(path.join(dir, 'bin'));
    for (const [n, c] of [['docker', DOCKER_FALSO], ['curl', CURL_FALSO], ['aws', '#!/usr/bin/env bash\necho token\n'], ['sleep', '#!/usr/bin/env bash\nexit 0\n']]) {
      fs.writeFileSync(path.join(dir, 'bin', n), c, { mode: 0o755 });
    }
    fs.writeFileSync(path.join(dir, 'deploy.sh'), script);
    const inst = (...p) => path.join(dir, 'instancia', ...p);
    const nuevaInstancia = () => {
      fs.rmSync(path.join(dir, 'instancia'), { recursive: true, force: true });
      fs.mkdirSync(inst());
      fs.writeFileSync(inst('docker-compose.yml'), 'BASE-DE-LA-INSTANCIA\n');
    };
    const correr = (contenido, { sha, pullFalla } = {}) => {
      for (const f of ['llamadas.log', 'aplicado.log', 'reinicios', 'pull-falla']) fs.rmSync(path.join(dir, f), { force: true });
      if (pullFalla) fs.writeFileSync(path.join(dir, 'pull-falla'), '');
      const env = { ...process.env,
        COMPOSE_OVERRIDE_B64: Buffer.from(contenido).toString('base64'),
        COMPOSE_OVERRIDE_SHA: sha || crypto.createHash('sha256').update(contenido).digest('hex') };
      const r = spawnSync('bash', ['-c', 'export PATH="$PWD/bin:$PATH"; bash deploy.sh'], { cwd: dir, env, encoding: 'utf8' });
      const log = (f) => (fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '');
      return { codigo: r.status, salida: r.stdout + r.stderr, llamadas: log('llamadas.log'), aplicado: log('aplicado.log') };
    };
    const override = () => (fs.existsSync(inst('docker-compose.override.yml')) ? fs.readFileSync(inst('docker-compose.override.yml'), 'utf8') : null);
    const respaldos = () => fs.existsSync(inst('respaldos-config')) ? fs.readdirSync(inst('respaldos-config')) : [];
    const sinRastros = () => assert.ok(!fs.existsSync(inst('docker-compose.override.yml.nuevo')), 'no queda el .nuevo');
    const O1 = OVERRIDE;

    // 1. Primer deploy: el override se crea, se valida y se aplica; el compose base no cambia.
    nuevaInstancia();
    let r = correr(O1);
    assert.equal(r.codigo, 0, r.salida);
    assert.equal(override(), O1);
    assert.match(r.salida, /Override de compose: nuevo\./);
    assert.match(r.salida, /OK healthy/);
    assert.match(r.llamadas, /docker compose -f docker-compose\.yml -f docker-compose\.override\.yml\.nuevo config -q/);
    assert.deepEqual(respaldos(), []);
    assert.equal(fs.readFileSync(inst('docker-compose.yml'), 'utf8'), 'BASE-DE-LA-INSTANCIA\n');
    sinRastros();

    // 2. Mismo override: sin cambios, sin validar ni respaldar.
    r = correr(O1);
    assert.equal(r.codigo, 0, r.salida);
    assert.match(r.salida, /Override de compose: sin cambios\./);
    assert.doesNotMatch(r.llamadas, /config -q/);
    assert.deepEqual(respaldos(), []);
    sinRastros();

    // 3. Override nuevo con la app rota: respaldo, se aplica, no queda estable → vuelve al anterior, en rojo.
    r = correr(O1 + '# APP_ROTA\n');
    assert.equal(r.codigo, 1, r.salida);
    assert.match(r.salida, /se vuelve al anterior/);
    assert.match(r.salida, /Con el override anterior, la app y Caddy responden\./);
    assert.equal(override(), O1, 'quedó el override anterior');
    assert.equal(respaldos().length, 1);
    assert.equal(fs.readFileSync(inst('respaldos-config', respaldos()[0]), 'utf8'), O1);
    assert.equal((r.aplicado.match(/-- up/g) || []).length, 2, 'up con el nuevo y otra vez con el anterior');
    sinRastros();

    // 4. Override no válido con el compose de la instancia: no se toca nada.
    r = correr(O1 + '# INVALIDO\n');
    assert.equal(r.codigo, 1, r.salida);
    assert.match(r.salida, /no es valido con el compose de la instancia: no se cambio nada/);
    assert.equal(override(), O1);
    assert.equal(r.aplicado, '', 'sin up');
    sinRastros();

    // 5. Llegó incompleto (sha256 distinto): no se toca nada.
    r = correr(O1 + '# otro\n', { sha: '0'.repeat(64) });
    assert.equal(r.codigo, 1, r.salida);
    assert.match(r.salida, /no llego completo/);
    assert.equal(override(), O1);
    assert.doesNotMatch(r.llamadas, /compose/);
    sinRastros();

    // 6. Falla el pull: vuelve al override anterior antes de cualquier up.
    r = correr(O1 + '# cambio\n', { pullFalla: true });
    assert.equal(r.codigo, 1, r.salida);
    assert.equal(override(), O1);
    assert.equal(r.aplicado, '', 'sin up');

    // 7. Caddy se reinicia con el override nuevo: vuelve al anterior.
    r = correr(O1 + '# CADDY_INESTABLE\n');
    assert.equal(r.codigo, 1, r.salida);
    assert.match(r.salida, /se vuelve al anterior/);
    assert.equal(override(), O1);

    // 8. Primer deploy con la app rota: sin override anterior, se quita el nuevo.
    nuevaInstancia();
    r = correr(O1 + '# APP_ROTA\n');
    assert.equal(r.codigo, 1, r.salida);
    assert.equal(override(), null, 'sin override, como antes');
    assert.deepEqual(respaldos(), []);
    sinRastros();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
