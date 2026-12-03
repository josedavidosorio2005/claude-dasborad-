// efectividad-citas.js — Efectividad de Citas Atendidas de ORLANT (Fase
// 111, pedido textual de InCo): reemplaza lo que antes leia de
// citas_para_mes/citas_atendidas de la hoja "resumen" (nunca tuvo datos
// reales) por un total real del mes (CITAS_ATENDIDAS.xlsx). Escritura
// (reemplazo por MES) y lectura. Mismo patron que
// efectividad-agendamiento.js/inasistencia.js.
'use strict';
const { respaldarAntesDeCambiar } = require('./cargas-versiones');
const { CAMPANA_ORLANT, skillFlujoOrlant } = require('./wolkvox-destinos'); // Revisión 03/12/2026 (como Fase E8)

function nowStr() {
  const d = new Date();
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// Orden FIJO del payload compacto (arrays) -- debe coincidir EXACTO con
// CITAS_ATENDIDAS_ORDEN_ARRAY (public/js/citas-atendidas-logic.js) y con
// efectividadCitasFilaArraySchema (validation.js).
const CAMPOS_FILA = ['mes', 'agendas', 'atendidas'];

function filaArrayAObjeto(arr) {
  const obj = {};
  CAMPOS_FILA.forEach((k, i) => { obj[k] = arr[i]; });
  return obj;
}

function mesesDelArchivo(filasObj) {
  const set = new Set(filasObj.map((f) => f.mes));
  return Array.from(set).sort();
}

function impactoEfectividadCitas(db, { campana, filas }) {
  const filasObj = filas.map(filaArrayAObjeto);
  const meses = mesesDelArchivo(filasObj);
  if (!meses.length) return { meses: [], filasExistentes: 0, filasNuevas: 0 };
  const placeholders = meses.map(() => '?').join(',');
  const existentes = db
    .prepare(`SELECT COUNT(*) AS n FROM efectividad_citas WHERE campana = ? AND mes IN (${placeholders})`)
    .get(campana, ...meses).n;
  return { meses, filasExistentes: existentes, filasNuevas: filasObj.length };
}

function cargarEfectividadCitas(db, { campana, archivoNombre, cargadoPorNombre, filas }) {
  const ts = nowStr();
  const filasObj = filas.map(filaArrayAObjeto);
  const meses = mesesDelArchivo(filasObj);

  const insert = db.prepare(
    `INSERT INTO efectividad_citas
       (campana, mes, agendas, atendidas, archivoNombre, cargadoPorNombre, createdAt)
     VALUES (@campana,@mes,@agendas,@atendidas,@archivoNombre,@cargadoPorNombre,@createdAt)`
  );

  let borradas = 0;
  const tx = db.transaction(() => {
    if (meses.length) {
      const placeholders = meses.map(() => '?').join(',');
      // Fase 153 (Centro de cargas, PR 2): guarda el/los mes(es) completo(s) antes de cambiarlos (Deshacer 30 dias).
      respaldarAntesDeCambiar(db, 'efectividad_citas', { campana, meses, guardadoPorNombre: cargadoPorNombre });
      borradas = db.prepare(`DELETE FROM efectividad_citas WHERE campana = ? AND mes IN (${placeholders})`).run(campana, ...meses).changes;
    }
    for (const f of filasObj) {
      insert.run({
        campana,
        mes: f.mes, agendas: f.agendas, atendidas: f.atendidas,
        archivoNombre: archivoNombre || '', cargadoPorNombre: cargadoPorNombre || '-', createdAt: ts,
      });
    }
  });
  tx();

  return { insertadas: filasObj.length, borradas, meses };
}

// Fase 212 (pedido de Edwin, 29/10, solo ORLANT): Efectividad de Citas =
// agendas del mes (3P + General, tabla agendas) / (llamadas contestadas de
// Trafico de Llamadas + WhatsApp contestados de Trafico de WhatsApp) del
// mismo mes. Sale de lo ya cargado: no hay archivo propio. Los demas clientes
// siguen con el archivo CITAS_ATENDIDAS (atendidas / agendas).
const CLIENTES_EFECTIVIDAD_DESDE_CONTACTOS = ['ORLANT'];
function usaEfectividadDesdeContactos(campana) { return CLIENTES_EFECTIVIDAD_DESDE_CONTACTOS.includes(campana); }

// Un mes entra si tiene agendas (el numerador); sin contactos ese mes, el %
// queda en null ("—"), nunca dividido entre 0.
function efectividadCitasDesdeContactos(db, campana) {
  const porMes = (sql) => new Map(db.prepare(sql).all(campana).map((r) => [r.mes, r.n]));
  const agendas = porMes('SELECT substr(fechaSolicitud,1,7) AS mes, COUNT(*) AS n FROM agendas WHERE campana = ? GROUP BY mes');
  // Revisión 03/12/2026: las llamadas contestadas son las de Tráfico de Llamadas. En ORLANT, desde la Fase E7, esa
  // pestaña cuenta solo CALL INBOUND ORLANT 3P, CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES (y Total tráfico
  // igual, Fase E8); aquí se sumaban todas las skills guardadas (noviembre: 8.605 contra 7.915). Las otras filas
  // siguen en la base: solo no se suman. Otros clientes no pasan por aquí (usan el archivo CITAS_ATENDIDAS).
  const llamadas = new Map();
  const soloSkills = campana === CAMPANA_ORLANT ? skillFlujoOrlant : null;
  for (const r of db.prepare('SELECT substr(fecha,1,7) AS mes, skillName, SUM(contestadas) AS n FROM calidad_nivel_servicio_diario WHERE campana = ? GROUP BY mes, skillName').all(campana)) {
    if (soloSkills && !soloSkills(r.skillName)) continue;
    llamadas.set(r.mes, (llamadas.get(r.mes) || 0) + (r.n || 0));
  }
  const whatsapp = porMes('SELECT substr(fechaInicio,1,7) AS mes, SUM(contestados) AS n FROM trafico_whatsapp WHERE campana = ? GROUP BY mes');
  return [...agendas.keys()].sort().map((mes) => {
    const l = llamadas.get(mes) || 0;
    const w = whatsapp.get(mes) || 0;
    return { mes, agendas: agendas.get(mes), llamadasContestadas: l, whatsappContestados: w, contactos: l + w };
  });
}

// Valores distintos de Mes + si hay datos -- tambien lo usa el dashboard
// para decidir si "Efectividad de Citas" tiene algo que mostrar.
function efectividadCitasOpciones(db, campana) {
  if (usaEfectividadDesdeContactos(campana)) return { meses: efectividadCitasDesdeContactos(db, campana).map((f) => f.mes) };
  return {
    meses: db.prepare('SELECT DISTINCT mes AS v FROM efectividad_citas WHERE campana = ? ORDER BY v').all(campana).map((r) => r.v),
  };
}

// Todos los meses con datos, ordenados -- sin filtros (no hay sede/
// especialidad en esta base, un total por mes). Fase 212: en ORLANT, las filas
// traen `contactos` (ver efectividadCitasDesdeContactos) en vez de `atendidas`.
function efectividadCitasPorMes(db, campana) {
  if (usaEfectividadDesdeContactos(campana)) return efectividadCitasDesdeContactos(db, campana);
  return db
    .prepare('SELECT mes, agendas, atendidas FROM efectividad_citas WHERE campana = ? ORDER BY mes ASC')
    .all(campana);
}

module.exports = {
  CAMPOS_FILA,
  filaArrayAObjeto,
  mesesDelArchivo,
  impactoEfectividadCitas,
  cargarEfectividadCitas,
  efectividadCitasOpciones,
  efectividadCitasPorMes,
  usaEfectividadDesdeContactos,
  efectividadCitasDesdeContactos,
};
