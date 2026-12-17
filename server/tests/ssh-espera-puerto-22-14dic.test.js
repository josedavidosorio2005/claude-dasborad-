// ssh-espera-puerto-22-14dic.test.js — aprobado por el usuario el 14/12/2026 (docs/pendientes.md, «SSH de los
// workflows»): justo después de que `puerto-22` abre el firewall de Lightsail, la regla tarda unos segundos en aplicarse
// y un `ssh` de un solo intento (30 s, con el retroceso de reintentos de TCP) a veces se cortaba por tiempo (4 deploys de
// octubre y «Salud del servidor» del 14/12). Ahora `ssh-servidor` espera hasta 60 s a que el 22 acepte conexión (una
// conexión TCP nueva por intento, que se cierra enseguida) y el ssh hace hasta 2 intentos de conexión. Nunca imprime el
// servidor. El script nunca corre dos veces: ConnectionAttempts solo repite la conexión, antes de autenticar.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ACCION = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'actions', 'ssh-servidor', 'action.yml'), 'utf8');
const CODIGO = ACCION.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

function funcionEspera() {
  const m = ACCION.match(/^( *)esperar_puerto\(\) \{\n[\s\S]*?\n\1\}$/m);
  assert.ok(m, 'la función esperar_puerto está en la acción');
  return m[0].split('\n').map((l) => l.slice(m[1].length)).join('\n');
}

test('espera el 22 antes del ssh, con el servidor como argumento y sin imprimirlo', () => {
  const fn = funcionEspera();
  assert.match(fn, /timeout 4 bash -c 'exec 3<>"\/dev\/tcp\/\$1\/\$2"' _ "\$1" "\$2" 2>\/dev\/null/, 'el servidor va como argumento, nunca dentro del código; los errores (traen el servidor) no se imprimen');
  const espera = CODIGO.indexOf('if esperar_puerto "$SSH_SERVIDOR" 22 60; then');
  const ssh = CODIGO.indexOf('ssh "${opciones[@]}"');
  assert.ok(espera > 0 && ssh > espera, 'la espera va antes del primer ssh');
  assert.match(CODIGO, /-o ConnectionAttempts=2/);
  assert.match(CODIGO, /-o ConnectTimeout=30/, 'los 30 s de siempre por intento');
  assert.match(CODIGO, /echo "::warning::El puerto 22 no aceptó conexión en \$\(\(SECONDS - inicio\)\) s; se intenta el ssh igual\."/);
  for (const l of CODIGO.split('\n').filter((x) => /\becho\b|printf/.test(x) && !/known_hosts|\$dir\/(clave|llaves|salida)|GITHUB_OUTPUT/.test(x))) {
    assert.doesNotMatch(l, /\$\{?SSH_SERVIDOR\b|\$\{?1\b/, 'ninguna línea del log imprime el servidor: ' + l.trim());
  }
});

const hayBash = (() => {
  const r = spawnSync('bash', ['-c', 'command -v timeout >/dev/null && echo ok'], { encoding: 'utf8' });
  return r.status === 0 && /ok/.test(r.stdout);
})();

// 16/12/2026: estas pruebas ya no dependen del reloj. La del máximo exigía 1,5 s con un máximo de 2, pero SECONDS cuenta
// segundos enteros: 2 pueden cumplirse a 1,02 s reales, y fallaba al azar (CI de main del 16/12). Ahora se cuentan las
// pausas de la función (cada `sleep` avisa y después duerme de verdad). `alPausar`: lo que se hace en la primera.
const AVISA_PAUSA = 'sleep() { echo pausa; command sleep "$@"; }\n';
function correr(fn, host, puerto, max, alPausar) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn('bash', ['-c', AVISA_PAUSA + fn + '\nesperar_puerto "$0" "$1" "$2"; echo "rc=$?"', host, String(puerto), String(max)]);
    let out = '', err = '';
    const pausas = () => (out.match(/^pausa$/gm) || []).length;
    p.stdout.on('data', (d) => { out += d; if (alPausar && pausas()) { alPausar(); alPausar = null; } });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', () => resolve({ out, err, pausas: pausas(), ms: Date.now() - t0 }));
  });
}
// 17/12/2026: fuera del rango que el sistema reparte con listen(0) (32768+ en Linux, 49152+ en Windows). Con uno de ese rango,
// otra prueba en paralelo podía tomarlo justo después de soltarlo, y «nunca se abre» daba rc=0 (CI de main del 17/12).
const puertoLibre = () => new Promise((resolve, reject) => {
  const probar = (quedan) => {
    const port = 20000 + Math.floor(Math.random() * 10000);
    const s = net.createServer();
    s.once('error', (e) => (quedan ? probar(quedan - 1) : reject(e)));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(port)));
  };
  probar(20);
});

test('con el puerto abierto, sigue enseguida', { skip: !hayBash && 'sin bash' }, async () => {
  const s = net.createServer((c) => c.destroy());
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  try {
    const r = await correr(funcionEspera(), '127.0.0.1', s.address().port, 30);
    assert.match(r.out, /rc=0/);
    // Lo normal son 0 pausas; con el equipo muy cargado puede fallar algún intento. Si agotara la espera serían unas 30.
    assert.ok(r.pausas <= 5, 'sin agotar la espera: ' + r.pausas + ' pausas');
    assert.equal(r.err, '', 'no imprime nada');
  } finally { s.close(); }
});

test('si el puerto se abre después (la regla tarda en aplicarse), espera y sigue', { skip: !hayBash && 'sin bash' }, async () => {
  const port = await puertoLibre();
  const s = net.createServer((c) => c.destroy());
  try {
    // El puerto se abre cuando la función ya hizo su primera pausa: siempre después del primer intento fallido.
    const r = await correr(funcionEspera(), '127.0.0.1', port, 30, () => s.listen(port, '127.0.0.1'));
    assert.match(r.out, /rc=0/);
    assert.ok(r.pausas >= 1, 'esperó antes de seguir: ' + r.pausas + ' pausas');
    assert.equal(r.err, '', 'los intentos fallidos no imprimen nada (ni el servidor)');
  } finally { s.close(); }
});

test('si el puerto nunca se abre, se rinde al llegar al máximo (sin colgarse)', { skip: !hayBash && 'sin bash', timeout: 60000 }, async () => {
  const port = await puertoLibre();
  const r = await correr(funcionEspera(), '127.0.0.1', port, 3);
  assert.match(r.out, /rc=1/, 'se rinde: si se colgara, la prueba se corta a los 60 s');
  // Con segundos enteros, un máximo de 3 son más de 2 s reales: 1,5 s deja margen. (Sin contar pausas: con el equipo muy
  // cargado, un solo intento puede gastar los 3 s.)
  assert.ok(r.ms >= 1500, 'insistió hasta el máximo: ' + r.ms + ' ms');
  assert.equal(r.err, '');
});
