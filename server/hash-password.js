// Utilidad: genera el hash bcrypt de una contrasena para pegarlo en .env
// Uso:  node hash-password.js "miContrasenaSegura"
const bcrypt = require('bcryptjs');
// Costo 12 = COSTO_PRODUCCION de contrasenas.js (no se importa: ese modulo carga
// la configuracion, que exige justo el hash que este script genera).
const COSTO = 12;
const pw = process.argv[2];
if (!pw) {
  console.log('Uso: node hash-password.js "tu-contrasena"');
  process.exit(1);
}
if (Buffer.byteLength(pw, 'utf8') > 72) {
  console.log('La contrasena supera 72 bytes: bcrypt ignoraria el resto. Usa una mas corta.');
  process.exit(1);
}
console.log(bcrypt.hashSync(pw, COSTO));
