// centro-cargas-estado.js — Cargar datos: qué tan al día está cada carga (28/12/2026, pedido de Edwin). Solo lectura.
// Antes la tarjeta decía «Última carga» con la fecha de la última fila guardada: si la consulta automática pedía un domingo o un festivo sin
// llamadas no guardaba nada, y la fecha quedaba en un día anterior aunque la consulta hubiera salido bien. Ahora cada carga dice si se carga
// sola o a mano, cuándo se consultó o se cargó, hasta qué día hay datos, y si la última consulta falló.
'use strict';

const { fechaLimitesHoyColombia } = require('./fecha-limites');

// Carga del Centro → el módulo de la consulta automática que la llena (wolkvox-modulos.js; «flujo» es skill_1). `por`: en esa campaña, otro.
// `dice`: solo si el detalle de sus corridas lo nombra (las líneas internas van dentro de los módulos de Aurora, con su propio interruptor).
const MODULO_DE_CARGA = {
  flujo_llamadas: { modulo: 'flujo' },
  flujo_whatsapp: { modulo: 'whatsapp', por: { ORLANT: 'flujo' } },
  whatsapp_tiempos: { modulo: 'whatsapp_nivel' },
  flujo_hora: { modulo: 'flujo_hora' },
  tipificacion_llamadas: { modulo: 'cdr' },
  tipificacion_whatsapp: { modulo: 'whatsapp' },
  llamadas_abandonadas: { modulo: 'abandonadas' },
  llamadas_no_conectadas: { modulo: 'no_conectadas' },
  encuesta: { modulo: 'encuesta' },
  flujo_li: { modulo: 'flujo', dice: 'líneas internas' },
  cdr_li: { modulo: 'cdr', dice: 'líneas internas' },
  whatsapp_li: { modulo: 'whatsapp', dice: 'líneas internas' },
};
// Las tablas mensuales que también guardan el día. De las demás solo se sabe el mes.
const DIA_DE_TABLA = { aurora_li_flujo: 'fecha', aurora_encuestas: 'fecha' };
const DIAS_ATRAS = 15; // corridas que se miran
const HORAS_ACTIVA = 72; // sin ninguna corrida en este tiempo, la consulta está apagada: la carga es a mano
const MINUTOS_MARGEN = 30; // lo que se espera a que una corrida termine antes de decir que no se hizo

const _sumarDias = (dia, n) => { const t = new Date(dia + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const _instante = (hora) => Date.parse(hora.slice(0, 10) + 'T' + hora.slice(11, 13) + ':00:00-05:00'); // 'AAAA-MM-DD HH', hora de Colombia

// Las corridas programadas de una campaña, la más reciente primero: [{ hora, modulo, estado, consultas, fin, detalle }]. «Ejecutar ahora» no cuenta.
function corridasDe(db, campana, ahora) {
  let filas;
  try {
    filas = db.prepare("SELECT franja, inicio, fin, estado, consultas, detalle FROM wolkvox_auto_corridas WHERE franja GLOB '20[0-9][0-9]-*' AND franja >= ? ORDER BY franja DESC").all(_sumarDias(fechaLimitesHoyColombia(ahora), -DIAS_ATRAS));
  } catch (e) {
    return []; // la tabla se crea con la primera corrida
  }
  if (!filas.length) return [];
  const { campanaDeFranja } = require('./wolkvox-auto'); // perezoso: solo si hay corridas
  const { MODULOS } = require('./wolkvox-modulos');
  return filas.filter((f) => campanaDeFranja(f.franja) === campana).map((f) => {
    const u = f.franja.split(' ').pop();
    return { hora: f.franja.slice(0, 13), modulo: MODULOS[u] ? u : 'flujo', estado: f.estado, consultas: f.consultas, fin: f.fin || f.inicio, detalle: f.detalle || '' };
  });
}

function _destinoDe(campana) {
  const D = require('./wolkvox-destinos');
  return Object.values(D.DESTINOS).find((d) => d && d.campana === campana && !d.interna) || null;
}
// El último día que trae una corrida, o null si no pide ninguno. Sale del MISMO plan de la consulta automática (planDe, wolkvox-auto.js) y no de una
// regla aparte: así la pantalla nunca dice «no hubo datos» de un día que no se ha preguntado. Hoy todas piden hasta ayer, también las de las 13:00.
function _pide(dest, hora) {
  const p = require('./wolkvox-auto').planDe({ destino: dest, ahora: new Date(_instante(hora)), programada: true }), u = p[p.length - 1];
  return u ? u.dias[u.dias.length - 1] : null;
}
function _ultimaEsperada(dest, ahora) {
  const { HORAS_COLOMBIA, HORAS_CADA_2H } = require('./wolkvox-auto');
  const horas = (dest.horasProgramadas || (dest.cadaDosHoras ? HORAS_CADA_2H : HORAS_COLOMBIA)).slice().sort((a, b) => b - a), hoy = fechaLimitesHoyColombia(ahora);
  for (const dia of [hoy, _sumarDias(hoy, -1)]) for (const h of horas) {
    const hora = dia + ' ' + String(h).padStart(2, '0');
    if (_instante(hora) + MINUTOS_MARGEN * 60000 <= ahora.getTime()) return hora;
  }
  return null;
}

// El último día con datos de una carga ('AAAA-MM-DD'), o su último mes ('AAAA-MM') si la tabla no guarda el día. null: sin datos.
function _donde(carga) {
  const claves = Object.keys(carga.filtro || {});
  return { col: carga.fecha === 'mes' ? DIA_DE_TABLA[carga.tabla] || 'mes' : carga.fecha, sql: `FROM ${carga.tabla} WHERE campana = ?${claves.map((k) => ` AND ${k} = ?`).join('')}`, vals: claves.map((k) => carga.filtro[k]) };
}
function datosHasta(db, campana, carga) {
  const q = _donde(carga), r = db.prepare(`SELECT MAX(${q.col}) AS f ${q.sql}`).get(campana, ...q.vals);
  return r && r.f ? String(r.f).slice(0, q.col === 'mes' ? 7 : 10) : null;
}
function _hayDatos(db, campana, carga, dia) {
  const q = _donde(carga);
  return !!db.prepare(`SELECT 1 ${q.sql} AND ${q.col} >= ? AND ${q.col} < ? LIMIT 1`).get(campana, ...q.vals, dia, _sumarDias(dia, 1));
}

// ¿La carga tiene algo de ese mes ('AAAA-MM')? Vale igual para las tablas con día y las que solo guardan el mes.
function hayMes(db, campana, carga, mes) {
  const q = _donde(carga), sigue = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 1)).toISOString().slice(0, 7);
  return !!db.prepare(`SELECT 1 ${q.sql} AND ${q.col} >= ? AND ${q.col} < ? LIMIT 1`).get(campana, ...q.vals, mes, sigue);
}

// Cómo va la consulta automática de una carga, o null si se carga a mano:
//   { consulta: cuándo terminó la última (ISO), pide: el último día que pidió, fallo: null | 'error' | 'no_se_hizo', faltan: [días] }
// `faltan`: con una consulta al día, los días cuya consulta falló o no se hizo y que siguen sin datos (la siguiente no los vuelve a pedir). Un día que
// se consultó bien y no trajo nada (domingo, festivo) no falta. MOBILIZE pide el mes entero cada vez: la siguiente consulta trae lo que faltó.
function automatica(db, campana, carga, corridas, ahora) {
  const cfg = MODULO_DE_CARGA[carga.id], dest = cfg && corridas.length ? _destinoDe(campana) : null;
  if (!dest) return null;
  const modulo = (cfg.por && cfg.por[campana]) || cfg.modulo, suyas = corridas.filter((c) => c.modulo === modulo);
  if (!suyas.some((c) => c.consultas > 0) || (cfg.dice && !suyas.some((c) => c.detalle.includes(cfg.dice)))) return null;
  if (ahora.getTime() - _instante(suyas[0].hora) > HORAS_ACTIVA * 3600000) return null;
  const esperada = _ultimaEsperada(dest, ahora), u = suyas.find((c) => c.estado !== 'corriendo') || suyas[0];
  const fallo = esperada && u.hora < esperada ? 'no_se_hizo' : u.estado === 'ok' ? null : 'error', faltan = [];
  if (dest.diaAnterior && _donde(carga).col !== 'mes') { // de una tabla sin día no se sabe cuál falta
    const bien = new Set(suyas.filter((c) => c.estado === 'ok').map((c) => _pide(dest, c.hora))), fin = _pide(dest, esperada && esperada > u.hora ? esperada : u.hora);
    for (let d = suyas.map((c) => _pide(dest, c.hora)).filter(Boolean).pop(); d && fin && d <= fin; d = _sumarDias(d, 1)) if (!bien.has(d) && !_hayDatos(db, campana, carga, d)) faltan.push(d);
  }
  return { consulta: u.fin, pide: _pide(dest, u.hora), fallo, faltan };
}

function estadoCarga(db, campana, carga, corridas, ahora) {
  return { hasta: datosHasta(db, campana, carga), auto: automatica(db, campana, carga, corridas, ahora) };
}

module.exports = { MODULO_DE_CARGA, corridasDe, automatica, datosHasta, hayMes, estadoCarga };
