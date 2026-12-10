// orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026): el tablero de Edwin
// (Plataforma_Llamadas_Orlant.html, fuera del repo) dentro de la plataforma, con nuestro diseño y
// SOLO con datos reales que ya tenemos (la API de las 7:00 y lo cargado a mano). Nada nuevo se
// consulta a Wolkvox desde aquí: todo es lectura de tablas que ya existen.
//
// Fase 1 (llamadas de entrada):
//   - call: Flujo diario (calidad_nivel_servicio_diario), SOLO los 3 skills de entrada de ORLANT
//     (skillFlujoOrlant: 3P, General y Régimen especiales), como Tráfico de llamadas (Fase E7).
//   - mot:  CDR de llamadas (tipificaciones, canal LLAMADAS) de esos 3 skills, agrupado por skill, día y
//     tipificación. La entrada es TODO lo que no es salida: `inbound` + «otro» (internalcall), nunca
//     solo `inbound` (docs/plan-orlant-entrantes.md § 2.2).
//   - ocu:  ocupación por asesor y día (agent_1, wolkvox_ocupacion), con el ACW y las llamadas desde el
//     10/12/2026 (antes no se guardaban: sin dato, nunca 0).
//   - agd:  agendas (base de citas cargada a mano), por día, línea y asesor (para «Número de asesores»).
//
// Privacidad: la cuenta de cliente (CLIENTES_DASH) recibe los asesores como «Asesor N» (decisión del
// usuario, 10/12/2026), con un solo mapa para todo el tablero, así el mismo asesor tiene el mismo
// seudónimo en todas las secciones.
'use strict';

const { skillFlujoOrlant, CAMPANA_ORLANT } = require('./wolkvox-destinos');
const { traficoAbandonadasDe } = require('../public/js/trafico-logic.js');
const OC = require('./ocupacion');
const priv = require('./privacidad-cliente');

// Códigos del CDR que cuentan como agenda (tasa de agenda del HTML de Edwin).
const AGENDA_COD = Object.freeze(['AGENDADA_INCONEXION', 'AGENDADA_INCONEXION_2', 'AGENDA_NUTRICION']);

const _norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const _num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// Línea de cada skill de entrada: '3P', 'GENERAL' o 'REGIMEN' (en el HTML, General = General + Régimen especiales).
function lineaDeSkill(skill) {
  const n = _norm(skill);
  if (n.includes('3P')) return '3P';
  if (n.includes('REGIMEN')) return 'REGIMEN';
  if (n.includes('GENERAL')) return 'GENERAL';
  return null;
}

function flujo(db, campana) {
  return db.prepare('SELECT fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos FROM calidad_nivel_servicio_diario WHERE campana = ? ORDER BY fecha, skillName')
    .all(campana)
    .filter((r) => skillFlujoOrlant(r.skillName))
    .map((r) => ({
      s: r.skillName, d: String(r.fecha).slice(0, 10),
      i: Number(r.totalLlamadas) || 0, a: Number(r.contestadas) || 0, b: traficoAbandonadasDe(r),
      n10: _num(r.serviceLevel10secPct), n20: _num(r.serviceLevel20secPct), n30: _num(r.serviceLevel30secPct),
      asa: _num(r.asaSegundos), ata: _num(r.ataSegundos), aht: _num(r.ahtSegundos),
    }));
}

// CDR de llamadas de entrada: [skill, día, tipificación, llamadas, llamadas con duración, segundos].
// Fuera solo la salida (outbound_ma); `inbound` y «otro» cuentan las dos.
function cdrEntrada(db, campana) {
  const filas = db.prepare(`SELECT skill, substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN 1 ELSE 0 END) AS tn,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN duracionSeg ELSE 0 END) AS ts
    FROM tipificaciones
    WHERE campana = ? AND canal = 'LLAMADAS' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')
    GROUP BY skill, d, t ORDER BY d, skill, t`).all(campana);
  return filas.filter((r) => skillFlujoOrlant(r.skill)).map((r) => [r.skill, r.d, r.t, r.n, r.tn, r.ts]);
}

function agendasPorDia(db, campana) {
  return db.prepare(`SELECT substr(fechaSolicitud,1,10) AS d, tipoLinea AS l, asesor AS a, COUNT(*) AS n
    FROM agendas WHERE campana = ? GROUP BY d, l, a ORDER BY d, l, a`).all(campana)
    .map((r) => [r.d, r.l === 'GENERAL' ? 'GENERAL' : '3P', r.a, r.n]);
}

function ocupacion(db, campana) {
  return OC.listar(db, campana).map((f) => ({
    d: f.fecha, n: f.agente, oc: f.ocupacion, lg: f.loginSeg, busy: f.ocupadoSeg, base: f.baseSeg,
    acw: f.acwSeg == null ? null : f.acwSeg, c: f.llamadas == null ? null : f.llamadas,
  }));
}

// Todo lo que pinta el tablero. `actor` decide si los asesores van con seudónimo.
function datos(db, actor, campana) {
  campana = campana || CAMPANA_ORLANT;
  const out = {
    campana,
    call: flujo(db, campana),
    mot: cdrEntrada(db, campana),
    ocu: ocupacion(db, campana),
    agd: agendasPorDia(db, campana),
    agendaCodigos: AGENDA_COD.slice(),
    seudonimos: false,
  };
  if (priv.esCuentaCliente(actor)) {
    const alias = priv.seudonimos(out.ocu.map((f) => f.n).concat(out.agd.map((r) => r[2])));
    out.ocu = out.ocu.map((f) => Object.assign({}, f, { n: alias(f.n) }));
    out.agd = out.agd.map((r) => [r[0], r[1], alias(r[2]), r[3]]);
    out.seudonimos = true;
  }
  return out;
}

module.exports = { datos, lineaDeSkill, AGENDA_COD };
