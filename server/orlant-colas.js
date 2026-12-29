// orlant-colas.js — 29/12/2026 (Edwin, transmitido por escrito por el usuario): tres colas de WhatsApp de ORLANT que Wolkvox entrega con un nombre que
// no dice «WHATSAPP» y por eso no salían en ningún tablero. Se guardan con el nombre de su cola, y desde ahí todo (Tráfico, Nivel de servicio,
// Tipificación, agendas y Total tráfico) las trata como a las demás.
//
//  - «PACIENTES PARTICULARES» (código 4324, desde el 23/12/2026) → «WHATSAPP PARTICULARES 3P»: suma en 3P y tiene su propia opción («Particulares 3P»).
//    Va por su nombre: si Wolkvox reutiliza el código con otro nombre, no entra sola (sale en el aviso de colas nuevas).
//  - «LIBRE» con los códigos 4346 y 4345, SOLO en julio de 2026 → Vestibular y Tinnitus. Wolkvox ya las había renombrado cuando se cargó julio
//    (14/12/2026); desde agosto llegan con su nombre. Fuera de julio, «LIBRE» sigue sin contar.
'use strict';
const ORLANT = 'ORLANT';
const PARTICULARES = Object.freeze({ codigo: '4324', wolkvox: 'PACIENTES PARTICULARES', nombre: 'WHATSAPP PARTICULARES 3P' });
const LIBRE = Object.freeze({ mes: '2026-07', nombre: 'LIBRE', codigos: Object.freeze({ 4346: 'WHATSAPP VESTIBULAR', 4345: 'WHATSAPP TINNITUS' }) });

const _norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const esParticulares = (nombre) => { const n = _norm(nombre); return n === PARTICULARES.wolkvox || n === PARTICULARES.nombre; };

// El nombre con el que se guarda una cola de WhatsApp. Cualquier otra, y las de otra campaña, tal cual llega.
function nombreDeColaWa(campana, nombre, codigo, fecha) {
  if (campana !== ORLANT) return nombre;
  if (esParticulares(nombre)) return PARTICULARES.nombre;
  if (_norm(nombre) === LIBRE.nombre && String(fecha || '').slice(0, 7) === LIBRE.mes) return LIBRE.codigos[String(codigo == null ? '' : codigo).trim()] || nombre;
  return nombre;
}

// Migración (una sola vez): lo que ya estaba guardado, con la misma regla. Solo cambia el nombre de la cola; no agrega ni borra ningún chat. Se deshace
// por el código: esos nombres no existían antes en esos códigos y fechas. Del aviso salen los «LIBRE» ya explicados (hasta el 2/12, con el chat suelto
// que queda por fuera): si vuelve a llegar uno, avisa de nuevo.
function ponerNombres(db) {
  const n = { particulares: 0, vestibular: 0, tinnitus: 0 };
  const cambiar = db.prepare("UPDATE tipificaciones SET skill = @nuevo WHERE campana = @campana AND canal = 'WHATSAPP' AND TRIM(skillId) = @codigo AND UPPER(TRIM(skill)) = @antes AND fecha >= @desde AND fecha <= @hasta");
  const uno = (nuevo, codigo, antes, desde, hasta) => cambiar.run({ campana: ORLANT, nuevo, codigo, antes, desde, hasta }).changes;
  n.particulares = uno(PARTICULARES.nombre, PARTICULARES.codigo, PARTICULARES.wolkvox, '2026-01-01', '9999-12-31');
  n.vestibular = uno(LIBRE.codigos[4346], '4346', LIBRE.nombre, LIBRE.mes + '-01', LIBRE.mes + '-31');
  n.tinnitus = uno(LIBRE.codigos[4345], '4345', LIBRE.nombre, LIBRE.mes + '-01', LIBRE.mes + '-31');
  // La carga manual por código (HistChat) busca el nombre en esta lista.
  db.prepare('INSERT OR IGNORE INTO skills_whatsapp (campana, codigo, nombre, updatedAt) VALUES (?, ?, ?, ?)').run(ORLANT, PARTICULARES.codigo, PARTICULARES.nombre, new Date().toISOString());
  db.prepare("DELETE FROM wolkvox_colas_dia WHERE operacion = 'ORLANT' AND codigo IN ('4346', '4345') AND clave = ? AND dia <= '2026-12-02'").run(LIBRE.nombre);
  return n;
}

module.exports = { PARTICULARES, LIBRE, esParticulares, nombreDeColaWa, ponerNombres };
