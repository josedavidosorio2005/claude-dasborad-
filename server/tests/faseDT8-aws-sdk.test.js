// faseDT8-aws-sdk.test.js — @aws-sdk 3.1185 (deuda técnica, 05/12/2026): el SDK nuevo arma, firma, envía y lee las
// mismas peticiones que usa la app (SSM al arrancar y antes de cada corrida de Wolkvox; S3 de actas, soportes y
// respaldo), contra servidores FALSOS locales: nunca AWS, nunca el SSM real. Datos y claves INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');

const SECRETS = path.join(__dirname, '..', 'secrets.js');
const WOLKVOX_AUTO = path.join(__dirname, '..', 'wolkvox-auto.js');

function servidorFalso(responder) {
  const pedidos = [];
  const srv = http.createServer((req, res) => {
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', () => {
      const p = { metodo: req.method, url: req.url, cabeceras: req.headers, cuerpo: Buffer.concat(partes) };
      pedidos.push(p);
      responder(p, res);
    });
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, pedidos, url: 'http://127.0.0.1:' + srv.address().port })));
}
// Cuerpo con content-encoding aws-chunked (flujos con suma de verificación al final): solo los datos.
function sinTrozos(buf) {
  const out = [];
  let i = 0;
  while (i < buf.length) {
    const fin = buf.indexOf('\r\n', i);
    const tam = parseInt(buf.subarray(i, fin).toString('latin1').split(';')[0], 16);
    if (!tam) break;
    out.push(buf.subarray(fin + 2, fin + 2 + tam));
    i = fin + 2 + tam + 2;
  }
  return Buffer.concat(out);
}
const CREDENCIALES = { AWS_REGION: 'us-east-1', AWS_ACCESS_KEY_ID: 'AKIDINVENTADA', AWS_SECRET_ACCESS_KEY: 'clave-inventada' };
function hijo(codigo, args, extra) {
  const env = Object.assign({
    PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
    NODE_ENV: 'test', DB_PATH: path.join(os.tmpdir(), 'dt8-nunca-' + process.pid + '.db'),
    AWS_CONFIG_FILE: path.join(os.tmpdir(), 'dt8-no-existe-config'), AWS_SHARED_CREDENTIALS_FILE: path.join(os.tmpdir(), 'dt8-no-existe-cred'),
    AWS_EC2_METADATA_DISABLED: 'true',
  }, CREDENCIALES, extra);
  return new Promise((ok) => {
    const h = spawn(process.execPath, ['-e', codigo, ...args], { env });
    let out = '', err = '';
    h.stdout.on('data', (d) => { out += d; });
    h.stderr.on('data', (d) => { err += d; });
    h.on('close', (status) => ok({ status, out, err }));
  });
}

test('SSM: el arranque (secrets.js) y la consulta de Wolkvox leen, con páginas, solo lo permitido', async () => {
  const ssm = await servidorFalso((p, res) => {
    const pide = JSON.parse(p.cuerpo.toString('utf8') || '{}');
    const pagina = pide.NextToken === 'pagina-2'
      ? { Parameters: [{ Name: '/prueba-dt8/WOLKVOX_ORLANT_AUTO_ACTIVO', Value: '0' }, { Name: '/prueba-dt8/NO_PERMITIDA', Value: 'x' }] }
      : { Parameters: [{ Name: '/prueba-dt8/OCUPACION_EXCLUIDOS', Value: 'usuario inventado' }], NextToken: 'pagina-2' };
    res.writeHead(200, { 'content-type': 'application/x-amz-json-1.1' });
    res.end(JSON.stringify(pagina));
  });
  try {
    const r = await hijo(
      '(async () => { const r = await require(process.argv[1]).hydrateEnv(); ' +
      "const valor = await require(process.argv[2]).leerValor(process.env, 'WOLKVOX_ORLANT_AUTO_ACTIVO'); " +
      "console.log('RES ' + JSON.stringify({ fuente: r.source, cargadas: r.loaded.slice().sort(), ocup: process.env.OCUPACION_EXCLUIDOS, " +
      "wv: process.env.WOLKVOX_ORLANT_AUTO_ACTIVO, sinNoPermitida: process.env.NO_PERMITIDA === undefined, valor })); })()" +
      ".catch((e) => { console.error('FALLO ' + (e && e.name) + ': ' + (e && e.message)); process.exit(1); });",
      [SECRETS, WOLKVOX_AUTO], { SSM_PARAM_PREFIX: '/prueba-dt8', AWS_ENDPOINT_URL_SSM: ssm.url });
    assert.equal(r.status, 0, r.err);
    const linea = r.out.split('\n').find((l) => l.startsWith('RES '));
    assert.deepEqual(JSON.parse(linea.slice(4)), {
      fuente: 'ssm', cargadas: ['OCUPACION_EXCLUIDOS', 'WOLKVOX_ORLANT_AUTO_ACTIVO'], ocup: 'usuario inventado', wv: '0',
      sinNoPermitida: true, valor: '0',
    });
    assert.equal(ssm.pedidos.length, 4, 'dos páginas al arrancar y dos para el interruptor');
    for (const p of ssm.pedidos) {
      assert.equal(p.metodo, 'POST');
      assert.equal(p.cabeceras['x-amz-target'], 'AmazonSSM.GetParametersByPath');
      assert.match(p.cabeceras.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDINVENTADA\/\d{8}\/us-east-1\/ssm\/aws4_request/);
      const pide = JSON.parse(p.cuerpo.toString('utf8'));
      assert.deepEqual([pide.Path, pide.WithDecryption, pide.Recursive, pide.MaxResults], ['/prueba-dt8/', true, false, 10]);
    }
    assert.deepEqual(ssm.pedidos.map((p) => JSON.parse(p.cuerpo.toString('utf8')).NextToken || null), [null, 'pagina-2', null, 'pagina-2']);
  } finally { ssm.srv.close(); }
});

test('S3: sube y lee de vuelta un acta (Buffer, cifrada) y un respaldo (flujo de archivo), byte por byte', async () => {
  const guardado = new Map();
  const s3 = await servidorFalso((p, res) => {
    const clave = p.url.split('?')[0];
    if (p.metodo === 'PUT') {
      const cuerpo = /aws-chunked/.test(p.cabeceras['content-encoding'] || '') ? sinTrozos(p.cuerpo) : p.cuerpo;
      guardado.set(clave, { cuerpo, tipo: p.cabeceras['content-type'] });
      res.writeHead(200, { ETag: '"etag-inventado"' });
      return res.end();
    }
    const o = p.metodo === 'GET' && guardado.get(clave);
    if (!o) { res.writeHead(404, { 'content-type': 'application/xml' }); return res.end('<Error><Code>NoSuchKey</Code><Message>no</Message></Error>'); }
    res.writeHead(200, { 'content-type': o.tipo, 'content-length': o.cuerpo.length, ETag: '"etag-inventado"' });
    return res.end(o.cuerpo);
  });
  const tmp = path.join(os.tmpdir(), 'dt8-respaldo-' + process.pid + '.db');
  try {
    const cliente = new S3Client({ region: 'us-east-1', endpoint: s3.url, forcePathStyle: true,
      credentials: { accessKeyId: 'AKIDINVENTADA', secretAccessKey: 'clave-inventada' } });
    // Acta firmada (activos-actas.js) y soporte de Talento humano (gh-archivos.js): Buffer con tipo y cifrado.
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), crypto.randomBytes(4096)]);
    await cliente.send(new PutObjectCommand({ Bucket: 'bucket-inventado', Key: 'actas/000001-ENTREGA-1.pdf', Body: pdf,
      ContentType: 'application/pdf', ServerSideEncryption: 'AES256' }));
    const put = s3.pedidos[0];
    assert.equal(put.url.split('?')[0], '/bucket-inventado/actas/000001-ENTREGA-1.pdf');
    assert.equal(put.cabeceras['x-amz-server-side-encryption'], 'AES256');
    assert.equal(put.cabeceras['content-type'], 'application/pdf');
    assert.match(put.cabeceras.authorization, /^AWS4-HMAC-SHA256 Credential=AKIDINVENTADA\/\d{8}\/us-east-1\/s3\/aws4_request/);
    const leida = await cliente.send(new GetObjectCommand({ Bucket: 'bucket-inventado', Key: 'actas/000001-ENTREGA-1.pdf' }));
    assert.ok(Buffer.from(await leida.Body.transformToByteArray()).equals(pdf), 'el acta vuelve igual');
    // Respaldo (scripts/backup.js): el archivo como flujo.
    fs.writeFileSync(tmp, crypto.randomBytes(300 * 1024));
    await cliente.send(new PutObjectCommand({ Bucket: 'bucket-inventado', Key: 'db-backups/respaldo-inventado.db',
      Body: fs.createReadStream(tmp), ContentType: 'application/x-sqlite3' }));
    const r2 = await cliente.send(new GetObjectCommand({ Bucket: 'bucket-inventado', Key: 'db-backups/respaldo-inventado.db' }));
    assert.ok(Buffer.from(await r2.Body.transformToByteArray()).equals(fs.readFileSync(tmp)), 'el respaldo vuelve igual');
    // Una clave que no existe da el error de S3 (las rutas lo muestran como «no se encontró»).
    await assert.rejects(cliente.send(new GetObjectCommand({ Bucket: 'bucket-inventado', Key: 'no/existe.pdf' })), (e) => e.name === 'NoSuchKey');
  } finally {
    s3.srv.close();
    fs.rmSync(tmp, { force: true });
  }
});
