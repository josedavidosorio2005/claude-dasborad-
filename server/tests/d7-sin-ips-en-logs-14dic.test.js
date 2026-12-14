// d7-sin-ips-en-logs-14dic.test.js — revisión de seguridad del 11/12/2026, hallazgo D7 (14/12/2026).
// El repo es público y cualquiera lee los logs de sus workflows. Los 9 workflows con SSH imprimían ahí la IP del
// runner y la del operador (la única que entra por el 22) por cuatro lados: `echo "IP del runner"`/`"Nuevo set"`, la
// respuesta de `put-instance-public-ports` (trae los CIDR en operationDetails), el encabezado `env:` del paso de
// cerrar (el estado previo iba por FW_BEFORE) y el «Puerto 22 tras revertir». Ahora abren y cierran el 22 con la
// acción del repo `.github/actions/puerto-22`, que no imprime ninguna IP. Y `dominio-produccion.yml` (modo revisar)
// ya no imprime los logs crudos de Caddy, que traen la IP de cada visitante: solo conteos.
// La prueba lee los archivos (sin YAML: formato uniforme) y, si hay bash y jq (CI), corre los scripts de la acción con
// un `aws` y un `curl` falsos y IPs inventadas (RFC 5737).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const GH = path.join(__dirname, '..', '..', '.github');
const WF = path.join(GH, 'workflows');
const ACCION = path.join(GH, 'actions', 'puerto-22', 'action.yml');
const leer = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const workflows = fs.readdirSync(WF).filter((f) => /\.ya?ml$/.test(f)).map((f) => ({ f, s: leer(path.join(WF, f)) }));
const accion = fs.existsSync(ACCION) ? leer(ACCION) : ''; // sin la acción (antes de D7) fallan las pruebas, no la carga
const USO = 'uses: ./.github/actions/puerto-22';
const SSH = 'uses: ./.github/actions/ssh-servidor';

// El bloque de un paso: desde su `- ` hasta el próximo paso con la misma sangría (o una línea sin sangría).
function bloquesCon(s, marca) {
  const lineas = s.split('\n');
  const fuera = [];
  lineas.forEach((l, i) => {
    if (!l.includes(marca)) return;
    let ini = i;
    while (ini > 0 && !/^\s*- /.test(lineas[ini])) ini--;
    const sangria = lineas[ini].indexOf('-');
    let fin = i + 1;
    while (fin < lineas.length && !(lineas[fin].indexOf('- ') === sangria && /^\s*- /.test(lineas[fin])) && !/^\S/.test(lineas[fin])) fin++;
    fuera.push({ ini, texto: lineas.slice(ini, fin).join('\n') });
  });
  return fuera;
}

const CON_SSH = [
  'audit-instance.yml', 'deploy.yml', 'dominio-produccion.yml', 'fase134-inventario.yml',
  'limpieza-fase115-residuo-trafico.yml', 'respaldo-produccion.yml', 'salud-servidor.yml', 'seed-demo.yml',
  'verificar-restore-backup-produccion.yml',
];

test('D7: ningún workflow toca el firewall a mano ni imprime la IP del runner o el estado del 22', () => {
  for (const { f, s } of workflows) {
    assert.doesNotMatch(s, /RUNNER_IP|FW_BEFORE|IP del runner:|Nuevo set|steps\.fw\.outputs\.before/, f);
    assert.doesNotMatch(s, /put-instance-public-ports|get-instance-port-states/, f + ': el 22 se abre y cierra solo con la acción');
  }
});

test('D7: los 9 workflows con SSH abren el 22 con la acción antes del SSH y lo cierran después, con always()', () => {
  const conAccion = workflows.filter(({ s }) => s.includes(USO)).map(({ f }) => f).sort();
  assert.deepEqual(conAccion, CON_SSH);
  for (const { f, s } of workflows.filter(({ f }) => CON_SSH.includes(f))) {
    const usos = bloquesCon(s, USO);
    assert.equal(usos.length, 2, f + ': un abrir y un cerrar');
    const [abrir, cerrar] = usos;
    assert.match(abrir.texto, /^\s+id: fw$/m, f);
    assert.match(abrir.texto, /^\s+accion: abrir$/m, f);
    assert.doesNotMatch(abrir.texto, /^\s+if:/m, f + ': el abrir corre solo si todo lo anterior salió bien');
    assert.match(cerrar.texto, /^\s+if: always\(\) && steps\.fw\.outcome != 'skipped'$/m, f);
    assert.match(cerrar.texto, /^\s+accion: cerrar$/m, f);
    const ssh = bloquesCon(s, SSH);
    assert.ok(ssh.length >= 1, f + ': tiene pasos SSH');
    assert.ok(abrir.ini < Math.min(...ssh.map((b) => b.ini)), f + ': abre antes del primer SSH');
    assert.ok(cerrar.ini > Math.max(...ssh.map((b) => b.ini)), f + ': cierra después del último SSH');
    const checkout = s.search(/uses: actions\/checkout@/);
    assert.ok(checkout >= 0 && checkout < s.indexOf(USO), f + ': checkout antes de usar la acción local');
  }
});

test('D7: la acción no imprime IPs: respuestas de AWS a /dev/null, máscaras y estado en un archivo del runner', () => {
  const llamadasPut = accion.match(/put-instance-public-ports[\s\S]*?--port-infos "\$NEW"[^\n]*/g) || [];
  assert.equal(llamadasPut.length, 2, 'abrir y cerrar');
  for (const l of llamadasPut) assert.match(l, /> \/dev\/null$/, 'la respuesta (con los CIDR en operationDetails) va a /dev/null');
  assert.match(accion, /echo "::add-mask::\$RUNNER_IP"/);
  assert.match(accion, /echo "::add-mask::\$CIDR"/);
  assert.match(accion, /\$RUNNER_TEMP\/puerto-22-antes\.json/);
  assert.doesNotMatch(accion, /GITHUB_OUTPUT|GITHUB_ENV/, 'el estado no va a outputs ni a env (GitHub los imprime)');
  // Ningún echo/printf al log con una variable que lleve IPs (salvo las máscaras y los archivos).
  for (const l of accion.split('\n').filter((x) => /^\s*(echo|printf)\b/.test(x) && !/::add-mask::/.test(x))) {
    if (/>\s*"\$RUNNER_TEMP/.test(l)) continue;
    assert.doesNotMatch(l, /\$(RUNNER_IP|BEFORE|NEW|CIDR|DESPUES)\b|\$\{(RUNNER_IP|BEFORE|NEW|CIDR|DESPUES)\b/, l.trim());
  }
  assert.match(accion, /- name: Devolver el 22 a como estaba\n\s+if: always\(\) && inputs\.accion == 'cerrar'/, 'el cerrar corre aunque el job haya fallado');
});

test('D7: dominio-produccion (revisar) ya no imprime los logs crudos de Caddy, solo conteos', () => {
  const s = workflows.find(({ f }) => f === 'dominio-produccion.yml').s;
  for (const l of s.split('\n').filter((x) => /docker compose logs/.test(x) && !/^\s*#/.test(x))) {
    assert.ok(/^\s*LOGS_DOM="\$\(docker compose logs/.test(l) || /grep -q/.test(l), 'sin imprimir líneas crudas: ' + l.trim());
  }
  assert.match(s, /echo "lineas: \$\(printf '%s' "\$LOGS_DOM" \| grep -c \.\)"/);
});

// El `run: |` de un paso de la acción, sin la sangría.
function runDe(nombre) {
  const lineas = accion.split('\n');
  const i = lineas.findIndex((l) => l.trim() === '- name: ' + nombre);
  assert.ok(i >= 0, nombre);
  const j = lineas.findIndex((l, k) => k > i && /^\s+run: \|$/.test(l));
  const sangria = lineas[j + 1].match(/^ */)[0].length;
  const fuera = [];
  for (let k = j + 1; k < lineas.length; k++) {
    if (lineas[k].trim() && lineas[k].match(/^ */)[0].length < sangria) break;
    fuera.push(lineas[k].slice(sangria));
  }
  return fuera.join('\n');
}

const hay = (bin) => spawnSync('bash', ['-c', `command -v ${bin}`]).status === 0;
const puedeCorrer = hay('bash') && hay('jq');

test('D7: abrir y cerrar con un aws falso: el 22 vuelve a como estaba y el log no muestra ninguna IP', { skip: !puedeCorrer && 'sin bash o jq' }, () => {
  const OFI = '203.0.113.7';    // inventada (RFC 5737): hace de la IP del operador
  const RUN = '198.51.100.23';  // inventada: hace de la IP del runner
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7-'));
  try {
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'aws'), [
      '#!/usr/bin/env bash', 'set -euo pipefail', 'op="$1 $2"; shift 2; q=""; pi=""',
      'while [ $# -gt 0 ]; do case "$1" in --query) q="$2"; shift 2;; --port-infos) pi="$2"; shift 2;; *) shift;; esac; done',
      'case "$op" in',
      '  "lightsail get-instance-port-states") [ "$q" = portStates ] && cat "$FAKE_LS_ESTADO" ;;',
      '  "lightsail put-instance-public-ports")',
      '    [ "${FAKE_LS_NO_APLICA:-}" = 1 ] || printf \'%s\' "$pi" | jq -c \'map(. + {state: "open"})\' > "$FAKE_LS_ESTADO"',
      '    printf \'{"operation":{"operationDetails":"%s"}}\\n\' "$(printf \'%s\' "$pi" | jq -r \'[.[] | (.cidrs // [])[]] | join(",")\')" ;;',
      '  *) echo "aws falso: $op" >&2; exit 2 ;;',
      'esac', '',
    ].join('\n'), { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'curl'), '#!/usr/bin/env bash\necho "$FAKE_RUNNER_IP"\n', { mode: 0o755 });
    const estado = path.join(dir, 'estado.json');
    const inicial = JSON.stringify([
      { fromPort: 22, toPort: 22, protocol: 'tcp', state: 'open', cidrs: [OFI + '/32'], ipv6Cidrs: [], cidrListAliases: [] },
      { fromPort: 443, toPort: 443, protocol: 'tcp', state: 'open', cidrs: ['0.0.0.0/0'], ipv6Cidrs: ['::/0'], cidrListAliases: [] },
    ]);
    const sinState = (j) => JSON.stringify(JSON.parse(j).map(({ state, ...r }) => r));
    const correr = (nombre, extra = {}) => {
      const r = spawnSync('bash', ['-c', runDe(nombre)], {
        encoding: 'utf8',
        env: {
          ...process.env, PATH: bin + path.delimiter + process.env.PATH, AWS_REGION: 'us-east-1', LS_INSTANCE: 'inconexion-prod',
          RUNNER_TEMP: path.join(dir, 'rt'), FAKE_LS_ESTADO: estado, FAKE_RUNNER_IP: RUN, ...extra,
        },
      });
      const salida = (r.stdout || '') + (r.stderr || '');
      // Lo que mostraría el log: GitHub se come las líneas ::add-mask::.
      const visible = salida.split('\n').filter((l) => !l.startsWith('::add-mask::')).join('\n');
      return { status: r.status, salida, visible };
    };
    const reiniciar = () => { fs.writeFileSync(estado, inicial); fs.rmSync(path.join(dir, 'rt'), { recursive: true, force: true }); fs.mkdirSync(path.join(dir, 'rt')); };

    reiniciar();
    const a = correr('Abrir el 22 para la IP de este runner');
    assert.equal(a.status, 0, a.salida);
    assert.ok(JSON.parse(fs.readFileSync(estado, 'utf8'))[0].cidrs.includes(RUN + '/32'), 'el runner queda permitido en el 22');
    for (const m of [RUN, OFI + '/32', OFI]) assert.ok(a.salida.split('\n').includes('::add-mask::' + m), 'enmascara ' + m);
    assert.doesNotMatch(a.salida, /::add-mask::(0\.0\.0\.0|::)/, 'no enmascara comodines');
    const c = correr('Devolver el 22 a como estaba');
    assert.equal(c.status, 0, c.salida);
    assert.equal(sinState(fs.readFileSync(estado, 'utf8')), sinState(inicial), 'el 22 queda igual que antes');
    for (const v of [a.visible, c.visible]) {
      assert.ok(!v.includes(OFI) && !v.includes(RUN), 'ninguna IP visible en el log');
    }
    assert.match(c.visible, /Puerto 22 tras revertir: igual que antes \(1 regla\(s\)/);

    // Si AWS no aplica la reversión, el cerrar falla (sin imprimir IPs).
    reiniciar();
    correr('Abrir el 22 para la IP de este runner');
    const noAplica = correr('Devolver el 22 a como estaba', { FAKE_LS_NO_APLICA: '1' });
    assert.equal(noAplica.status, 1);
    assert.match(noAplica.visible, /::error::El puerto 22 no quedó igual que antes de abrirlo/);
    assert.ok(!noAplica.visible.includes(OFI) && !noAplica.visible.includes(RUN));

    // Si el abrir falló antes de tocar el firewall (checkip roto), el cerrar no hace nada.
    reiniciar();
    const roto = correr('Abrir el 22 para la IP de este runner', { FAKE_RUNNER_IP: '<html>' });
    assert.equal(roto.status, 1);
    const nada = correr('Devolver el 22 a como estaba');
    assert.equal(nada.status, 0, nada.salida);
    assert.match(nada.visible, /nada que revertir/);
    assert.equal(sinState(fs.readFileSync(estado, 'utf8')), sinState(inicial));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
