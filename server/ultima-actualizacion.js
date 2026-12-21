// ultima-actualizacion.js — Fase 131 (Parte 4, pedido explicito: "Ultima
// actualizacion: <fecha> <hora>" hora Colombia, visible en cada dashboard
// = la carga mas reciente de ESE cliente).
//
// No hay una sola tabla con "la ultima carga de cada cliente": cada tipo
// de dato real vive en su propia tabla (Trafico, Tipificacion, Agendas,
// Calidad, etc, cada una con su propio `campana`/`cliente` + createdAt),
// y "Gestion de base" (secciones genericas) vive aparte en
// `dashboard_cargas` (columna `cargadoEn`, no `createdAt`). Este archivo
// junta las 14 fuentes (10 hasta la Fase 149) y devuelve la MAS RECIENTE para un cliente dado.
//
// `createdAt`/`cargadoEn` se guardan con la hora LOCAL DEL PROCESO
// (nowStr(), duplicado en cada modulo de carga -- ver agendas.js/
// tipificaciones.js/etc) -- en produccion (AWS) eso es UTC, NUNCA
// Colombia (mismo comentario que fechaLimitesAhoraColombiaStr,
// fecha-limites.js). Por eso cada fila se interpreta como UTC antes de
// convertirla a Colombia para mostrarla.
'use strict';

const { fechaLimitesAhoraColombiaStr } = require('./fecha-limites');

// {tabla, campoCampana, campoFecha} -- ORDER BY id DESC (nunca MAX(fecha)
// en SQL: 'DD/MM/AAAA HH:MM:SS' no ordena lexicograficamente por fecha
// real, ej. "05/10/2026..." > "20/09/2026..." como texto aunque octubre
// sea despues -- el id autoincremental SI refleja el orden real de
// inserción, que es lo que de verdad importa aqui ("la ultima carga").
const FUENTES = [
  { tabla: 'monitoreos', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'calidad_nivel_servicio_diario', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'trafico_whatsapp', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'agendas', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'tipificaciones', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'inasistencias', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'efectividad_agendamiento', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'efectividad_citas', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'salida_mensual', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'dashboard_cargas', campoCampana: 'cliente', campoFecha: 'cargadoEn' },
  // Fase 150 (OK del usuario, 15/10/2026): las bases nuevas de Mobilize y la
  // de WhatsApp por rangos de ORLANT tambien cuentan -- antes la Encuesta del
  // 15/10 no movia la fecha de Mobilize (seguia en 08/10). Mismo createdAt
  // con nowStr() que el resto.
  { tabla: 'encuestas', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'llamadas_unicas', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'llamadas_salida', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'llamadas_abandonadas', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 191
  { tabla: 'llamadas_no_conectadas', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 194
  { tabla: 'flujo_hora', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 196
  { tabla: 'whatsapp_tiempos', campoCampana: 'campana', campoFecha: 'createdAt' },
  { tabla: 'calidad_resumen_asesor', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 172
  { tabla: 'agendas_usuaria', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 259
  { tabla: 'aurora_inasistencia', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 306
  { tabla: 'aurora_encuestas', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 306
  { tabla: 'aurora_li_flujo', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 311
  { tabla: 'aurora_li_cdr', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 311
  { tabla: 'aurora_li_whatsapp', campoCampana: 'campana', campoFecha: 'createdAt' }, // Fase 311
];

const RE_FECHA_PROCESO = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/;

// Interpreta 'DD/MM/AAAA HH:MM:SS' (hora local DEL PROCESO, ver nowStr())
// como UTC -- null si no calza el formato (defensivo, nunca deberia pasar
// con datos propios de la plataforma).
function parseFechaProcesoComoUtc(str) {
  const m = RE_FECHA_PROCESO.exec(String(str || ''));
  if (!m) return null;
  const [, dd, mm, aaaa, hh, min, ss] = m;
  return new Date(Date.UTC(+aaaa, +mm - 1, +dd, +hh, +min, +ss));
}

// Fecha/hora de la carga mas reciente de `cliente`, ya en hora Colombia
// ('DD/MM/AAAA HH:MM:SS'), o null si el cliente no tiene ninguna carga
// todavia en ninguna de las fuentes.
function obtenerUltimaActualizacion(db, cliente) {
  let masReciente = null; // Date (UTC)
  for (const f of FUENTES) {
    const row = db
      .prepare(`SELECT ${f.campoFecha} AS f FROM ${f.tabla} WHERE ${f.campoCampana} = ? ORDER BY id DESC LIMIT 1`)
      .get(cliente);
    if (!row) continue;
    const fecha = parseFechaProcesoComoUtc(row.f);
    if (fecha && (!masReciente || fecha > masReciente)) masReciente = fecha;
  }
  if (!masReciente) return { fechaColombia: null };
  const out = { fechaColombia: fechaLimitesAhoraColombiaStr(masReciente) };
  const consulta = consultaSinDatosNuevos(db, cliente, masReciente);
  if (consulta) out.consultado = fechaLimitesAhoraColombiaStr(consulta);
  return out;
}

// 21/12/2026 (OK del usuario): el lunes ORLANT decía «Última actualización: 20/12 07:01» y parecía que la corrida de las
// 7:00 no se había hecho. Sí se hizo, pero pidió un domingo sin llamadas. Si la ÚLTIMA corrida programada de la campaña
// terminó bien, consultó y no trajo nada (la última carga es anterior a su inicio), devuelve cuándo terminó. Con un
// error, una corrida a medias o datos nuevos: null (nunca se tapa una falla). «Ejecutar ahora» no cuenta.
function consultaSinDatosNuevos(db, cliente, ultimaCarga) {
  let filas;
  try {
    filas = db.prepare("SELECT franja, inicio, fin, estado, consultas FROM wolkvox_auto_corridas WHERE franja GLOB '20[0-9][0-9]-*' ORDER BY franja DESC LIMIT 400").all();
  } catch (e) {
    return null; // la tabla se crea con la primera corrida
  }
  const { campanaDeFranja } = require('./wolkvox-auto'); // perezoso: solo si hay corridas
  const suyas = filas.filter((f) => campanaDeFranja(f.franja) === cliente);
  if (!suyas.length) return null;
  const hora = suyas[0].franja.slice(0, 13); // 'AAAA-MM-DD HH'
  const corrida = suyas.filter((f) => f.franja.slice(0, 13) === hora);
  if (corrida.some((f) => f.estado !== 'ok' || !f.fin) || !corrida.some((f) => f.consultas > 0)) return null;
  const inicio = Math.min(...corrida.map((f) => Date.parse(f.inicio)));
  const fin = Math.max(...corrida.map((f) => Date.parse(f.fin)));
  // createdAt va en segundos: una carga del mismo segundo del inicio es de la corrida.
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || ultimaCarga.getTime() >= Math.floor(inicio / 1000) * 1000) return null;
  return new Date(fin);
}
// Sello para la caché (cache-datos.js): una corrida sin datos nuevos no cambia datos_version, pero sí este texto.
function selloCorridas(db) {
  try {
    const r = db.prepare('SELECT COUNT(*) AS n, MAX(fin) AS f FROM wolkvox_auto_corridas').get();
    return r.n + '|' + (r.f || '');
  } catch (e) {
    return '';
  }
}

module.exports = {
  FUENTES,
  parseFechaProcesoComoUtc,
  obtenerUltimaActualizacion,
  selloCorridas,
};
