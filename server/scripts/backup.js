#!/usr/bin/env node
// scripts/backup.js — Copia de seguridad del archivo SQLite.
//
// Uso:
//   node scripts/backup.js                 -> copia a <BACKUP_DIR>/inconexion-<timestamp>.db
//   node scripts/backup.js --keep 14       -> ademas borra backups mas alla de los 14 mas recientes
//   BACKUP_DIR=/ruta/backups node scripts/backup.js
//
// Subida a S3 (Fase B5): si BACKUP_S3_BUCKET esta definido, ademas de la copia
// local sube el respaldo a  s3://$BACKUP_S3_BUCKET/$BACKUP_S3_PREFIX/inconexion-<ts>.db
// (el bucket debe tener versionado activado). Usa el rol IAM de la instancia.
//
// Retencion en S3 (decision del usuario, 17/12/2026): diarios 90 dias y uno mensual 24 meses. El respaldo del dia 1 se
// sube ademas a db-backups-mensual/; lo que vence lo borra la regla de ciclo de vida del bucket, nunca este script
// (docs/infraestructura.md).
//
// Pensado para systemd timer o cron, por ejemplo (todos los dias a las 03:00,
// reteniendo 14 locales):
//   0 3 * * * cd /app/server && node scripts/backup.js --keep 14 >> /var/log/inconexion-backup.log 2>&1
//
// Usa la API de backup online de better-sqlite3: es consistente aunque el
// servidor este escribiendo en ese momento (no hace falta detener la app).
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const PREFIJO_MENSUAL = 'db-backups-mensual';

async function uploadToS3(filePath, prefijo) {
  const bucket = process.env.BACKUP_S3_BUCKET;
  if (!bucket) return null;
  let S3Client, PutObjectCommand;
  try {
    ({ S3Client, PutObjectCommand } = require('@aws-sdk/client-s3'));
  } catch (e) {
    console.error('[backup] BACKUP_S3_BUCKET definido pero @aws-sdk/client-s3 no esta instalado.');
    process.exit(1);
  }
  const region = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1';
  const prefix = (prefijo || process.env.BACKUP_S3_PREFIX || 'db-backups').replace(/^\/+|\/+$/g, '');
  const key = `${prefix}/${path.basename(filePath)}`;
  const client = new S3Client({ region });
  await client.send(new PutObjectCommand(parametrosSubida(bucket, key, filePath)));
  return `s3://${bucket}/${key}`;
}

// Cifrado en reposo del lado de S3 (AES256), igual que las actas y los
// soportes de Talento Humano: se pide en cada subida, sin depender de la
// configuracion del bucket.
function parametrosSubida(bucket, key, filePath) {
  return {
    Bucket: bucket,
    Key: key,
    Body: fs.createReadStream(filePath),
    ContentType: 'application/x-sqlite3',
    ServerSideEncryption: 'AES256',
  };
}

// El dia sale del nombre del archivo (hora del servidor, UTC): el del dia 1 a las 03:15 es el cierre del mes anterior en Colombia.
const esDelDiaUno = (filePath) => /^inconexion-\d{6}01-\d{6}\.db$/.test(path.basename(filePath));

// Sube el diario y, el dia 1, la copia mensual. Van por separado: si una falla, la otra se intenta igual. Las dos fallas
// empiezan con la misma frase porque «Salud del servidor» la busca en el log para avisar. Devuelve false si algo fallo.
async function subirRespaldo(filePath) {
  let ok = true;
  for (const [prefijo, nota] of esDelDiaUno(filePath) ? [[undefined, ''], [PREFIJO_MENSUAL, ' (copia mensual)']] : [[undefined, '']]) {
    try {
      const s3uri = await uploadToS3(filePath, prefijo);
      if (s3uri) console.log(`[backup] Subido a ${s3uri}`);
    } catch (err) {
      console.error(`[backup] Fallo la subida a S3${nota}: ${err.message}`);
      ok = false;
    }
  }
  return ok;
}

function parseArgs(argv) {
  const args = { keep: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--keep') {
      args.keep = parseInt(argv[++i], 10);
      if (!Number.isInteger(args.keep) || args.keep < 1) {
        console.error('--keep requiere un entero >= 1');
        process.exit(1);
      }
    }
  }
  return args;
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function main() {
  const args = parseArgs(process.argv);

  const dbPath =
    process.env.DB_PATH || path.join(__dirname, '..', 'data', 'inconexion.db');
  const backupDir =
    process.env.BACKUP_DIR || path.join(path.dirname(dbPath), 'backups');

  if (!fs.existsSync(dbPath)) {
    console.error(`[backup] No existe la base de datos en: ${dbPath}`);
    process.exit(1);
  }

  fs.mkdirSync(backupDir, { recursive: true });
  const dest = path.join(backupDir, `inconexion-${timestamp()}.db`);

  const db = new Database(dbPath, { readonly: true });
  try {
    await db.backup(dest);
  } finally {
    db.close();
  }

  const { size } = fs.statSync(dest);
  console.log(`[backup] OK -> ${dest} (${(size / 1024).toFixed(1)} KiB)`);

  if (!(await subirRespaldo(dest))) process.exitCode = 2; // la copia local si quedo; señalamos el fallo de S3

  if (args.keep) {
    const files = fs
      .readdirSync(backupDir)
      .filter((f) => /^inconexion-\d{8}-\d{6}\.db$/.test(f))
      .sort()
      .reverse();
    const toDelete = files.slice(args.keep);
    for (const f of toDelete) {
      fs.unlinkSync(path.join(backupDir, f));
      console.log(`[backup] retencion: borrado ${f}`);
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[backup] Fallo:', err.message);
    process.exit(1);
  });
}

module.exports = { parametrosSubida, uploadToS3, subirRespaldo };
