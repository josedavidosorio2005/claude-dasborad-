// cuentas-version.js — 2/1/2027 (punto 55, pedido del usuario). Con la misma cuenta abierta por dos administradores, el segundo que guardaba
// pisaba lo del primero sin saberlo. Cada cuenta sale del servidor con su `version`; para cambiarla hay que devolver la que se vio, y si ya no
// es la misma no se guarda nada (routes/usuarios.js).
//
// La versión son dos partes: cuándo la cambió un administrador por última vez y una huella de lo que se ve de ella en Administración. Con la
// primera también se nota una contraseña nueva, que no se ve; con la segunda, un ajuste hecho por una migración. Lo que hace la propia persona
// (entrar, cambiar su contraseña) no cuenta: no es otro administrador y guardar no lo pisa.
'use strict';
const crypto = require('crypto');
const { fechaLimitesAhoraColombiaStr } = require('./fecha-limites');

// El módulo propio de cada rol, el mismo de public/js/constants.js (lo cuida una prueba, s2-usuarios-delegados-14dic).
const ROLE_DEFAULT = { CALIDAD: 'Calidad', INVENTARIO: 'Inventario', GERENCIA: 'Gerencia', GESTION_HUMANA: 'GestionHumana', CLIENTES_DASH: 'ClientesDash', REPORTES: 'Calidad' };

// Los permisos como los muestra la pantalla: uno apagado y uno que no está son lo mismo, salvo el módulo del rol, que si no está se ve encendido.
function permisosVistos(row) {
  const p = JSON.parse(row.perms || '{}'), propio = ROLE_DEFAULT[row.rol];
  return Object.keys(p).filter((k) => p[k] === true).concat(propio && p[propio] === undefined ? [propio] : []).sort();
}
const momento = (row) => (Date.parse(row.cambiada_at || '') || 0).toString(36);
const huella = (row) => crypto.createHash('sha256')
  .update(JSON.stringify([row.nombre, row.user, row.rol, !!row.active, permisosVistos(row), row.asesorCampana || null])).digest('hex').slice(0, 16);
const versionCuenta = (row) => momento(row) + '.' + huella(row);

// Después de cambiar una cuenta: deja quién y cuándo, y devuelve la fila como quedó. Guardar lo mismo que ya había no es un cambio (no debe
// avisarle a nadie); `siempre` es para lo que no se ve, una contraseña nueva.
function anotarCambio(db, antes, actor, siempre) {
  const leer = () => db.prepare('SELECT * FROM users WHERE id = ?').get(antes.id), despues = leer();
  if (!siempre && huella(antes) === huella(despues)) return despues;
  db.prepare('UPDATE users SET cambiada_at = ?, cambiada_por = ? WHERE id = ?').run(new Date().toISOString(), actor.nombre, antes.id);
  return leer();
}

// «hoy a las 10:05 a. m.» o «el 31/12/2026 a la 1:20 p. m.», en hora de Colombia.
function cuandoTexto(iso, ahora) {
  const [dia, hora] = fechaLimitesAhoraColombiaStr(new Date(iso)).split(' '), h = Number(hora.slice(0, 2)), h12 = h % 12 || 12;
  const hoy = fechaLimitesAhoraColombiaStr(ahora).slice(0, 10) === dia;
  return `${hoy ? 'hoy' : 'el ' + dia} a la${h12 === 1 ? '' : 's'} ${h12}:${hora.slice(3, 5)} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

// Quién y cuándo, para quien trae una versión vieja. null: no fue un administrador (un ajuste de la plataforma), o no se sabe.
function cambioDesde(row, vista) {
  if (!row.cambiada_at || String(vista).split('.')[0] === momento(row)) return null;
  return { por: row.cambiada_por, cuando: cuandoTexto(row.cambiada_at) };
}

module.exports = { ROLE_DEFAULT, versionCuenta, anotarCambio, cambioDesde, cuandoTexto };
