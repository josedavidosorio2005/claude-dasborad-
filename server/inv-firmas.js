// inv-firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): qué actas del Inventario se firman en SinCo, quién las firma, cómo se leen y qué pasa al firmarlas. El pedido y la firma, en firmas.js.
//   - solo las de una persona: entrega (también «Una sola acta con todo»), devolución y cambio;
//   - la firma la cuenta que Sistemas confirmó para esa persona (inv-enlace.js). Sin ella, el acta se sigue firmando en papel;
//   - el acta y la ficha tienen que ser de la misma persona;
//   - al firmarla queda como al subir el PDF firmado a mano: el acta «Firmada», el PDF en cada elemento que recibe y, si es la única, cerradas las pendientes que cubre;
//   - la hoja es la misma que descarga Sistemas (inventario-acta.js).
'use strict';

const crypto = require('crypto');
const F = require('./firmas');
const EN = require('./inv-enlace');
const E = require('./inv-estado');
const AR = require('./inv-archivos');
const ACTA = require('../public/gestion-humana/inventario-acta.js');

const MODULO = 'inventario';
const TITULO = Object.freeze({ entrega: 'Acta de entrega', devolucion: 'Acta de devolución', cambio: 'Acta de cambio de equipo' });
const leer = (db, seccion) => { const f = db.prepare('SELECT valor, version FROM inv_estado WHERE seccion = ?').get(seccion); return { dato: f ? JSON.parse(f.valor) : [], version: f ? f.version : 0 }; };

function actual(db, ref, memo) {
  const actas = memo.actas || (memo.actas = leer(db, 'actas').dato.filter(Boolean)), a = (memo.porId || (memo.porId = new Map(actas.map((x) => [x.id, x])))).get(ref);
  if (!a) return { status: 404, no: 'Esa acta ya no está' };
  if (a.firmada) return { no: 'Esta acta ya está firmada' };
  if (!TITULO[a.tipo] || !a.agenteId) return { no: 'Esta acta no la firma una persona en SinCo' };
  if (a.generada === false || !a.numero || !(a.items || []).length) return { no: 'Primero genera el acta' };
  const cuenta = EN.cuentaDePersona(db, a.agenteId, a, memo.personas || (memo.personas = EN.personas(db)));
  if (!cuenta) return { no: 'Esta persona no tiene su usuario de SinCo confirmado. Confírmelo en «Agentes», «Usuarios de SinCo», o hágale firmar el acta en papel.' };
  // Las que reúne «Una sola acta con todo», como salen en su hoja: quien firma las lee.
  const reune = a.todo ? ACTA.reune(actas, a).map((x) => ({ numero: x.numero, fecha: x.fecha })) : [];
  return { cuenta, titulo: TITULO[a.tipo] + ' ' + a.numero, contenido: { ...ACTA.dice(a), reune } };
}

// Lo mismo que dice la hoja, para leerlo en el celular.
function lectura(c) {
  const fila = (i) => ({ titulo: `${i.elem} · ${i.codigo}`, detalle: [i.desc, i.serial && 'Serial ' + i.serial, i.comp !== 'equipo' && i.eqCode && 'Del equipo ' + i.eqCode].filter(Boolean).join(' · ') });
  const de = (titulo, L) => ({ titulo, filas: L.map(fila) }), sale = (si) => c.items.filter((i) => (i.dir === 'devuelve') === si);
  const secciones = c.tipo === 'cambio' ? [de('Elementos que devuelves', sale(true)), de('Elementos que recibes', sale(false))] : [de(c.tipo === 'devolucion' ? 'Elementos que devuelves' : 'Elementos que recibes', c.items)];
  if (c.reune.length) secciones.push({ titulo: 'Actas de entrega que reúne', nota: `Con tu firma ${c.reune.length === 1 ? 'queda firmada también esta' : 'quedan firmadas también estas'}:`, filas: c.reune.map((a) => ({ titulo: a.numero, detalle: ACTA.fmtDT(a.fecha) })) });
  return {
    datos: [['Nombre', c.nombre], ['Cédula', c.cedula], ['Operación', c.operacion], ['Sede', c.sede], ['Fecha del acta', ACTA.fmtDT(c.fecha)], [c.tipo === 'devolucion' ? 'Recibe (Tecnología)' : 'Entrega (Tecnología)', c.entrega]].filter((d) => d[1]),
    secciones: secciones.filter((s) => s.filas.length), observaciones: c.obs || 'Sin observaciones.', texto: ACTA.TEXTOS[c.tipo](c),
    casilla: c.tipo === 'devolucion' ? 'Leí y devolví estos elementos' : 'Leí y recibí estos elementos',
  };
}

// La hoja, con la firma de la persona en su sitio. La librería es la misma que usa el navegador; se carga con la primera firma.
function pdf(c, firma) {
  const { jsPDF } = require('../public/js/vendor/jspdf-4.2.1.umd.min.js');
  return { nombre: ACTA.nombre(c).replace(/\.pdf$/, '_firmada.pdf'), buf: Buffer.from(ACTA.dibujar(jsPDF, c, { reune: c.reune, firma }).output('arraybuffer')) };
}

// Lo mismo que hace la pantalla de Sistemas al subir el PDF firmado (onPdf, inventario-app.js), con las mismas reglas (inventario-acta.js).
function firmada(db, ref, archivo, quien, hora) {
  const D = { actas: leer(db, 'actas'), firmas: leer(db, 'firmas'), log: leer(db, 'log') }, nuevo = () => crypto.randomBytes(8).toString('hex');
  const a = D.actas.dato.find((x) => x && x.id === ref), dato = { fileId: archivo.id, fileName: archivo.name, size: archivo.size, fecha: hora };
  a.firmada = { ...dato, sinco: true, nota: 'Firmada en SinCo' };
  const con = a.todo ? ACTA.cerrar(D.actas.dato, a, a.cubre || []) : [], suyos = ACTA.firmados(a);
  D.firmas.dato.push(...suyos.map((i) => ({ id: nuevo(), agenteId: a.agenteId, itemKey: i.key, ...dato, actaId: a.id })));
  D.log.dato.unshift({ id: nuevo(), ts: hora, usuario: quien, accion: 'Acta firmada en SinCo', tipo: 'agente', codigo: a.cedula || '', detalle: `${a.numero} · ${suyos.length} elemento(s)${con.length ? ' · cierra ' + con.map((x) => x.numero).join(', ') : ''}` });
  D.log.dato.length = Math.min(D.log.dato.length, 5000); // el tope de su HTML
  const r = E.guardar(db, { cambios: Object.fromEntries(Object.entries(D).map(([k, s]) => [k, { valor: JSON.stringify(s.dato), version: s.version }])) }, quien);
  if (r.status !== 200) throw new Error('El acta no quedó guardada (' + r.status + ')');
  return TITULO[a.tipo] + ' ' + a.numero + (con.length ? '. Con ella quedaron firmadas ' + con.map((x) => x.numero).join(', ') : '');
}

const archivos = { subir: (db, a, quien, opts) => AR.subir(db, { id: a.id, nombre: a.nombre, base64: a.buf.toString('base64') }, quien, opts), leer: AR.leerArchivo, borrar: AR.borrar };
F.registrar(MODULO, { actual, lectura, pdf, archivos, firmada, atiende: E.puede });

module.exports = {
  pedir: (db, id, quien, ahora) => F.pedir(db, MODULO, id, quien, ahora),
  anular: (db, id, motivo, quien, ahora) => F.anular(db, MODULO, id, motivo, quien, ahora),
  estados: (db) => F.estados(db, MODULO),
};
