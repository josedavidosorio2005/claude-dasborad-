// orlant-ver-gestiones.js — «Ver gestiones» del ORLANT nuevo en la STA, Inasistencia y Ordenamiento 3P (pedidos de Edwin, 22 y 23/12/2026):
// los casos de una codificación, por páginas y con buscador; qué recibe cada quien, y el interruptor del cliente.
//  - 'equipo' (supervisor de ORLANT y administrador completo): el caso, con la observación tal como se escribió;
//  - 'gerencia': lo mismo, con los documentos, los teléfonos y los correos de la observación tapados;
//  - 'cliente': SOLO N.º de autorización (o de registro), fecha, servicio (o especialidad), codificación y observación, igual de tapada.
// Cada vista se arma campo por campo (_deCaso): lo que no está ahí no sale del servidor. El buscador lee ese mismo texto ya armado, así que
// buscando no se averigua nada que no se vea. Un nombre escrito a mano en la observación no se puede reconocer. Aquí solo se lee.
'use strict';
const { taparNumeros } = require('./datos-paciente');
const { onStaTxt } = require('../public/js/orlant-nuevo-sta-logic.js'); // el nombre de una codificación, como la agrupa el tablero

const CASOS_POR_PAGINA = 20;
const norm = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

// d: { numero, servicio, entidad, cups, gestiones: [{ fg, asesora, tipi, obs }] }. suma(g): si esa gestión está en la cifra.
function _deCaso(vista, d, suma) {
  const obs = (t) => (vista === 'equipo' ? String(t || '') : taparNumeros(t, d.numero));
  if (vista === 'cliente') return { numero: d.numero, servicio: d.servicio, gestiones: d.gestiones.map((g) => ({ fecha: g.fg.slice(0, 16), codificacion: g.tipi, observacion: obs(g.obs), suma: suma(g) })) };
  return { numero: d.numero, entidad: d.entidad, cups: d.cups, gestiones: d.gestiones.map((g) => ({ fecha: g.fg.slice(0, 16), asesora: g.asesora || '', codificacion: g.tipi, observacion: obs(g.obs), suma: suma(g) })) };
}
const _textoDe = (c) => norm([c.numero, c.servicio, c.entidad, c.cups].concat(...c.gestiones.map((g) => [g.fecha.slice(0, 10).split('-').reverse().join('/'), g.asesora, g.codificacion, g.observacion])).join(' '));

// suman: [{ caso, fg }], las gestiones de la cifra que se tocó. completar(casos): el `d` de cada uno, con TODAS sus gestiones, en orden.
// p: { cod, buscar, pagina }, ya revisado. Un caso puede sumar más de una vez; va primero el de la gestión más reciente.
function listar(vista, suman, completar, p) {
  const grupo = new Map();
  for (const g of suman) { const o = grupo.get(g.caso) || { caso: g.caso, fgs: new Set(), ult: '' }; o.fgs.add(g.fg); if (g.fg > o.ult) o.ult = g.fg; grupo.set(g.caso, o); }
  const casos = [...grupo.values()].sort((x, y) => (x.ult < y.ult ? 1 : x.ult > y.ult ? -1 : x.caso - y.caso)), cod = onStaTxt(p.cod);
  const armar = (l) => { const ds = completar(l.map((o) => o.caso)); return l.map((o, i) => _deCaso(vista, ds[i], (g) => o.fgs.has(g.fg) && onStaTxt(g.tipi) === cod)); };
  const palabras = norm(p.buscar).split(' ').filter(Boolean);
  const lista = !palabras.length ? casos : armar(casos).filter((c) => { const t = _textoDe(c); return palabras.every((x) => t.includes(x)); });
  const paginas = Math.max(1, Math.ceil(lista.length / CASOS_POR_PAGINA)), pagina = Math.min(p.pagina, paginas), desde = (pagina - 1) * CASOS_POR_PAGINA;
  const parte = lista.slice(desde, desde + CASOS_POR_PAGINA);
  return { gestiones: suman.length, casos: casos.length, encontrados: lista.length, pagina, paginas, desde, lista: palabras.length ? parte : armar(parte) };
}

// ── El interruptor del cliente ── Encendido mientras nadie lo apague. Se lee en cada consulta: apagarlo rige de inmediato.
const CLAVE = 'orlantVerGestionesCliente';
function clienteAbierto(db) {
  const f = db.prepare('SELECT valor FROM app_config WHERE clave = ?').get(CLAVE);
  return !f || f.valor !== 'no';
}
function abrirAlCliente(db, si) {
  db.prepare('INSERT INTO app_config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').run(CLAVE, si ? 'si' : 'no');
}

module.exports = { CASOS_POR_PAGINA, listar, clienteAbierto, abrirAlCliente };
