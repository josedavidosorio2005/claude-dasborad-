// orlant-inaord-equipo.js — 23/12/2026 (pedido del usuario): lo que el ORLANT nuevo muestra de Inasistencia y de Ordenamiento 3P SOLO a
// quien ya lo ve en las «Gráficas» del módulo (administrador completo y supervisor de ORLANT; lo decide routes/orlant-totales.js): por
// asesor, por examen (u orden), por médico, por diagnóstico, por fechas y cuántos registros tiene cada paciente. Las cuentas son las de
// pintarGraficas (orlant-inaord-app.js). Salen cantidades y esos nombres: nunca un paciente, un documento, un teléfono ni una observación.
// El cliente y Gerencia siguen con INA.totales (orlant-inaord.js), que no lee nada de esto.
'use strict';
const INA = require('./orlant-inaord');

const SIN_DATO = '(vacío)', TOP = 10;
const unDecimal = (n) => Math.round(n * 10) / 10;

// Los datos de la base no cambian después de la carga: se leen una vez por registro. Lo de la gestión, solo si algo cambió.
// `registros`: uno por registro, con su bandeja; `gestiones`: una por caso y mes, la última (orlant-gestiones-mes.js), con quien la hizo.
const _leido = new WeakMap(); // por base de datos: módulo → { rev, hasta, fijo: id → […], filas }
function _filas(db, mod) {
  if (!_leido.has(db)) _leido.set(db, new Map());
  const de = _leido.get(db), rev = INA.revActual(db);
  if (!de.has(mod)) de.set(mod, { rev: -1, hasta: 0, fijo: new Map(), filas: null });
  const L = de.get(mod);
  if (L.rev === rev) return L.filas;
  const campo = (c) => `COALESCE(NULLIF(TRIM(json_extract(datos, '$.${c}')), ''), '${SIN_DATO}')`;
  const nuevos = db.prepare(`SELECT id, documento, ${['NOMBRE_ENTIDAD', 'ESPNOM', 'NOMBRE_EXAMEN', 'MEDNOM', 'DX_NOM'].map(campo).join(', ')},
    substr(COALESCE(json_extract(datos, '$.FECHA_CITA'), ''), 1, 10), substr(COALESCE(json_extract(datos, '$.FECHA_SOL'), ''), 1, 7)
    FROM inaord_casos WHERE modulo = ? AND id > ? ORDER BY id`).raw().all(mod, L.hasta);
  for (const [id, ...resto] of nuevos) { L.fijo.set(id, resto); L.hasta = id; }
  const vivos = new Map(), gestiones = [];
  const registros = db.prepare('SELECT id, estado, agenteId, tipi, fg, citas, prev FROM inaord_casos WHERE modulo = ?').all(mod).map((r) => {
    const x = L.fijo.get(r.id), [documento, entidad, especialidad, examen, medico, dx, cita, solicitud] = x;
    vivos.set(r.id, x);
    for (const g of INA.gestionesDe(r)) gestiones.push({ entidad, especialidad, examen, agente: g.agente, dia: g.dia, agendas: g.agendas });
    return { documento, entidad, especialidad, examen, medico, dx, cita, solicitud, parte: r.estado === 'gestionado' ? 0 : r.agenteId == null ? 2 : 1 };
  });
  L.filas = { registros, gestiones };
  L.fijo = vivos; L.rev = rev;
  return L.filas;
}

// Los días hábiles del periodo hasta hoy, más los que tengan gestiones (diasPeriodoGr del módulo).
function _diasDelPeriodo(dias, f, hoy, festivos) {
  const con = [...new Set(dias)].sort(), ini = f.desde || con[0], fin = f.hasta && f.hasta < hoy ? f.hasta : hoy, fest = new Set(festivos), out = new Set();
  if (!ini || ini > fin) return 0;
  for (let t = Date.parse(ini + 'T00:00:00Z'), i = 0; i < 4000; i++, t += 864e5) {
    const d = new Date(t), dia = d.toISOString().slice(0, 10);
    if (dia > fin) break;
    if (d.getUTCDay() % 6 !== 0 && !fest.has(dia)) out.add(dia);
  }
  for (const d of con) if (d >= ini && d <= fin) out.add(d);
  return out.size;
}

// q: { entidad, especialidad, desde, hasta, asesor }, ya revisados por INA.totales. T: lo que respondió (de ahí salen hoy, los días y los festivos).
function detalle(db, mod, q, T) {
  const txt = (v) => String(v == null ? '' : v).trim().slice(0, 300), f = { entidad: txt(q.entidad), especialidad: txt(q.especialidad), desde: q.desde || '', hasta: q.hasta || '' };
  const agentes = INA.asesoras(db, mod), ag = txt(q.asesor);
  const { registros, gestiones } = _filas(db, mod), elegido = (x) => (!f.entidad || x.entidad === f.entidad) && (!f.especialidad || x.especialidad === f.especialidad);
  const base = registros.filter(elegido);
  const gs = gestiones.filter((x) => elegido(x) && (!ag || x.agente === ag) && (!f.desde || x.dia >= f.desde) && (!f.hasta || x.dia <= f.hasta));
  const juntar = (l, clave) => {
    const m = new Map();
    for (const x of l) { const k = x[clave]; if (!m.has(k)) m.set(k, { gestiones: 0, agendas: 0, partes: [0, 0, 0] }); const o = m.get(k); o.gestiones++; o.agendas += x.agendas || 0; if (x.parte !== undefined) o.partes[x.parte]++; }
    return m;
  };
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');
  const total = (x) => x.partes[0] + x.partes[1] + x.partes[2];
  const porAg = juntar(gs, 'agente'), nada = { gestiones: 0, agendas: 0 };
  const top = (clave) => [...juntar(base, clave)].map(([nombre, o]) => ({ nombre, partes: o.partes })).sort((a, b) => total(b) - total(a) || porNombre(a, b)).slice(0, TOP);
  const porFecha = (clave) => [...juntar(base.filter((x) => x[clave]), clave)].map(([k, o]) => ({ clave: k, partes: o.partes })).sort((a, b) => (a.clave < b.clave ? -1 : 1));
  const porDoc = new Map(), pacientes = [0, 0, 0];
  for (const x of base) porDoc.set(x.documento, (porDoc.get(x.documento) || 0) + 1);
  for (const n of porDoc.values()) pacientes[Math.min(n, 3) - 1]++;
  const dias = _diasDelPeriodo(gs.map((x) => x.dia), f, T.hoy, T.festivos), agendas = gs.reduce((t, x) => t + x.agendas, 0);
  const mejor = T.dias.reduce((a, x) => (!a || x.gestiones > a.gestiones ? x : a), null);
  return {
    asesores: agentes, // para el filtro
    porAsesor: agentes.filter((a) => (!ag || a.id === ag) && (a.activo || porAg.has(a.id))).map((a) => { const o = porAg.get(a.id) || nada; return { nombre: a.nombre, gestiones: o.gestiones, agendas: o.agendas }; })
      .sort((a, b) => b.agendas - a.agendas || b.gestiones - a.gestiones || porNombre(a, b)),
    indicadores: {
      asesores: porAg.size, dias, promedioDia: dias ? unDecimal(gs.length / dias) : 0, agendasPorAsesor: porAg.size ? unDecimal(agendas / porAg.size) : 0,
      mejorDia: mejor ? { dia: mejor.dia, gestiones: mejor.gestiones } : null,
    },
    porExamen: [...juntar(gs, 'examen')].map(([nombre, o]) => ({ nombre, gestiones: o.gestiones, agendas: o.agendas })).filter((x) => x.agendas > 0).sort((a, b) => b.agendas - a.agendas || porNombre(a, b)),
    base: Object.assign({ examen: top('examen'), medico: top('medico'), cita: porFecha('cita'), pacientes }, mod === 'ord' ? { diagnostico: top('dx') } : { solicitud: porFecha('solicitud') }),
  };
}

module.exports = { detalle };
