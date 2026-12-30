// inv-firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): qué actas del Inventario se firman en SinCo y quién las firma. El pedido, en firmas.js.
//   - solo las de una persona: entrega (también «Una sola acta con todo»), devolución y cambio;
//   - la firma la cuenta que Sistemas confirmó para esa persona (inv-enlace.js). Sin ella, el acta se sigue firmando en papel;
//   - el acta y la ficha tienen que ser de la misma persona.
'use strict';

const F = require('./firmas');
const EN = require('./inv-enlace');

const MODULO = 'inventario';
const TITULO = Object.freeze({ entrega: 'Acta de entrega', devolucion: 'Acta de devolución', cambio: 'Acta de cambio de equipo' });
const CAMPOS = ['id', 'numero', 'tipo', 'todo', 'fecha', 'nombre', 'cedula', 'operacion', 'sede', 'entrega', 'motivo', 'obs', 'cubre', 'generadaEn'];
const DE_CADA_UNO = ['elem', 'codigo', 'desc', 'serial', 'eqCode', 'comp', 'dir'];
const tomar = (o, campos) => campos.map((c) => [c, o[c] === undefined ? null : o[c]]);

const actas = (db) => { const f = db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'actas'").get(); return new Map((f ? JSON.parse(f.valor) : []).filter(Boolean).map((a) => [a.id, a])); };
// Lo que dice el acta, siempre en el mismo orden: de aquí sale la huella.
const copia = (a) => Object.fromEntries([...tomar(a, CAMPOS), ['items', (a.items || []).map((i) => Object.fromEntries(tomar(i, DE_CADA_UNO)))]]);

function actual(db, ref, memo) {
  const a = (memo.actas || (memo.actas = actas(db))).get(ref);
  if (!a) return { status: 404, no: 'Esa acta ya no está' };
  if (a.firmada) return { no: 'Esta acta ya está firmada' };
  if (!TITULO[a.tipo] || !a.agenteId) return { no: 'Esta acta no la firma una persona en SinCo' };
  if (a.generada === false || !a.numero || !(a.items || []).length) return { no: 'Primero genera el acta' };
  const cuenta = EN.cuentaDePersona(db, a.agenteId, a, memo.personas || (memo.personas = EN.personas(db)));
  if (!cuenta) return { no: 'Esta persona no tiene su usuario de SinCo confirmado. Confírmelo en «Agentes», «Usuarios de SinCo», o hágale firmar el acta en papel.' };
  return { cuenta, titulo: TITULO[a.tipo] + ' ' + a.numero, contenido: copia(a) };
}
F.registrar(MODULO, actual);

module.exports = {
  pedir: (db, id, quien, ahora) => F.pedir(db, MODULO, id, quien, ahora),
  anular: (db, id, motivo, quien, ahora) => F.anular(db, MODULO, id, motivo, quien, ahora),
  estados: (db) => F.estados(db, MODULO),
};
