// tipificaciones.js — Tipificacion de ORLANT (Fase 77, pedido de Edwin/
// Jairo): escritura (reemplazo por periodo, por canal) y agregacion
// filtrada. Mismo patron que agendas.js (Fase 78), pero con un canal
// (LLAMADAS/WHATSAPP) explicito en cada fila/consulta -- las dos comparten
// una sola tabla (`tipificaciones`) porque tienen el mismo grano exacto,
// solo cambia el canal. El servidor NUNCA descarga filas crudas al
// dashboard -- todo lo que sale de aqui hacia el navegador ya viene
// agrupado (ver routes/tipificaciones.js). Volumen (~15.000 filas/mes solo
// Llamadas) obliga a esto mas que en Agendas: una fila por fila nunca debe
// llegar al navegador.
'use strict';

const { fechaLimitesRangoDeMes } = require('./fecha-limites');
const { aplicarAliasAFilas } = require('./alias-asesores');
const { respaldarAntesDeCambiar } = require('./cargas-versiones');
const { leerRegistro } = require('./clientes-registro');
const { nombreDeColaWa } = require('./orlant-colas');

const CANALES = ['LLAMADAS', 'WHATSAPP'];

function nowStr() {
  const d = new Date();
  const pad = (n) => (n < 10 ? '0' + n : '' + n);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// Orden FIJO del payload compacto (arrays, no objetos) -- debe coincidir
// EXACTO con TIPIFICACION_ORDEN_ARRAY (public/js/tipificacion-logic.js) y
// con tipificacionFilaArraySchema (validation.js). Los 3 definen el mismo
// contrato; cambiar el orden en uno sin los otros 2 mezclaria columnas en
// silencio. Las 5 ultimas (Fase 131, Parte 3) son del CDR de Mobilize,
// todas opcionales -- ORLANT las guarda como null, igual que siempre.
// Fase 191: unicaDia (0/1, Llamadas Unicas de Mobilize), null si no se marco.
const CAMPOS_FILA = ['agente', 'fecha', 'hora', 'duracionMin', 'tipificacion', 'skill', 'duracionSeg', 'codAct', 'tipoInteraccion', 'hungUp', 'skillId', 'unicaDia'];

// Fase 131, Parte 3 (configurable, mismo criterio que
// TIPIFICACION_CDR_NO_CONECTADA_POR_DEFECTO en tipificacion-logic.js -- el
// servidor nunca requiere ese archivo, asi que la lista se repite aqui,
// literal, a proposito): codificaciones que, en una llamada SALIENTE
// (tipoInteraccion='outbound_ma'), cuentan como "NO conectada". Cualquier
// otra codificacion en una saliente cuenta como "conectada".
// Fase 174: es solo el valor por defecto; cada cliente tiene el suyo en el
// registro (parametros.salidaNoConectada, ver salidaNoConectadaDe).
const SALIDA_NO_CONECTADA = ['Cliente_no_contesta'];
function salidaNoConectadaDe(db, campana) {
  const c = leerRegistro(db).find((x) => x.nombre === campana);
  const l = c && c.parametros && c.parametros.salidaNoConectada;
  return Array.isArray(l) && l.length ? l : SALIDA_NO_CONECTADA;
}

// Fase 169: en Tipificacion de LLAMADAS, los meses cargados antes de la Fase
// 168 guardan las llamadas de salida con el skill "LINEA DE SALIDA" (o con
// otra mayuscula); desde la Fase 168 se guardan como "LLAMADAS DE SALIDA".
// Son el mismo skill: en el filtro salen una sola vez (SKILL_SALIDA) y
// filtrar por cualquiera de los nombres trae todos. Solo cambia como se
// agrupan y muestran; los datos guardados no se tocan.
const SKILL_SALIDA = 'LLAMADAS DE SALIDA';
const SKILLS_SALIDA_EQUIVALENTES = ['LLAMADAS DE SALIDA', 'LINEA DE SALIDA'];
// Fase 171 (Mobilize): el CDR guarda la salida con SKILL_NAME "-" y
// TYPE_INTERACTION outbound_ma (filas cargadas antes de la Fase 168). Esas
// tambien son "Llamadas de salida"; un "-" que no es outbound_ma (internalcall,
// sin tipo) sigue como "-".
const COND_SALIDA_SQL = "(UPPER(TRIM(skill)) IN (" + SKILLS_SALIDA_EQUIVALENTES.map((s) => "'" + s + "'").join(', ') + ") OR (TRIM(skill) = '-' AND tipoInteraccion = 'outbound_ma'))";
// Fase 183 (pedido de Edwin, 26/10, solo ORLANT): en el CDR de llamadas,
// SKILL_NAME "-" es llamada de salida con cualquier TYPE_INTERACTION
// (agosto: 6.560 filas), y las out_pre que llegan con skill propio (4070
// CANCELACIONES Y REPROGRAMACION) cuentan en su skill, no como salida. Las
// filas ya guardadas no se tocan: el parser las guardo como LLAMADAS DE
// SALIDA con su SKILL_ID original, y aqui se leen con su skill.
//
// Fase 220: UN SOLO LUGAR con la regla de salida de cada cliente.
//   regla 'guion' = la de ORLANT (arriba); sin entrada aqui, la regla general
//   (COND_SALIDA_SQL, la de Mobilize).
//   clasificacionAsesores (Fase 186) = la salida se reparte en General / 3P por
//   la clasificacion de cada asesor (Tipificacion › Clasificacion de asesores);
//   un asesor sin clasificar va a "Sin clasificar" y cuenta en el Total.
// CLINICA AURORA y HOSPITAL LA MARIA (Fase 229) usan la regla de ORLANT SOLO MIENTRAS Edwin confirma la suya
// (docs/pendientes.md). Para cambiarla, se cambia esta linea.
const SALIDA_POR_CLIENTE = {
  // Fase E10 (Edwin, reunión 03/12/2026): la Tipificación de WhatsApp muestra solo colas de WhatsApp (ver waSoloColasSql).
  ORLANT: { regla: 'guion', clasificacionAsesores: true, waSoloColasWhatsapp: true },
  // Fase 277 (pedido de Edwin, 06/11): en Aurora no hay lineas General / 3P (sin filtro
  // Linea ni tarjetas por linea en Tipificacion). La regla de salida sigue igual.
  // Fase 278 (pedido de Edwin, 06/11): en "Llamadas y WhatsApp de salida" de Aurora,
  // solo el total (sinLineas) y el WhatsApp de salida suma las colas 4062
  // (Confirmaciones whatsapp) y 4063 (Recordaciones 3 dias) ademas del SKILL_ID 0.
  // 4019 (Whatsapp de entrada) no es salida. Llamadas igual.
  // Pedido de Edwin (reunión 04/12/2026): la Tipificación de WhatsApp de la Aurora real muestra solo las 3 colas del Tráfico
  // de WhatsApp (los nombres de FILTROS_AURORA.waSkills, wolkvox-destinos.js, o sus códigos) y la salida (ver waSoloColasSql).
  // Respuestas de Edwin (23/12/2026): Confirmaciones y Recordaciones cuentan SOLO como salida (`colasDeSalida`: con esos nombres están en
  // el Tráfico de WhatsApp, y Total tráfico no las suma como entrada), y la codificación «PRUEBA» no cuenta en la Tipificación ni en lo que
  // sale de ella, la salida y Total tráfico (`sinCodificaciones`).
  'CLINICA AURORA': {
    regla: 'guion', clasificacionAsesores: false, sinLineas: true, whatsappSalidaSkillIds: ['0', '4062', '4063'], waSoloColasTrafico: { skillIds: ['4019', '4062', '4063'] },
    colasDeSalida: ['CONFIRMACIONES WHATSAPP', 'RECORDACIONES 3 DIAS'], sinCodificaciones: ['PRUEBA'],
  },
  // Fase AU13 (pedido del usuario, 30/11/2026): la réplica «CLINICA AURORA PRUEBAS API» con la misma regla de
  // llamadas de salida que Aurora (solo el total), pero el WhatsApp de salida queda en 0 («pendiente definición de
  // colas») hasta que Edwin diga qué colas cuentan: no se infiere nada de la Tipificación de WhatsApp de la API.
  // Fase AU17 (Edwin, 02/12/2026): sin «pendiente»: el WhatsApp de salida es el código de skill 0, como el ORLANT real (#1028).
  'CLINICA AURORA PRUEBAS API': { regla: 'guion', clasificacionAsesores: false, sinLineas: true },
  'HOSPITAL LA MARIA': { regla: 'guion', clasificacionAsesores: true }, // provisional (Fase 229)
  // Fase 354: cada sede de Hospital La Maria, la misma regla que el padre.
  'HOSPITAL LA MARIA - CASTILLA': { regla: 'guion', clasificacionAsesores: true },
  'HOSPITAL LA MARIA - SEDE 33': { regla: 'guion', clasificacionAsesores: true },
  // 28/12/2026 (pedido de Edwin, reunión): la misma regla, solo el total, sin líneas General / 3P. Y la codificación «PRUEBA» no cuenta, ni de
  // entrada ni de salida, como en Aurora.
  INFONDO: { regla: 'guion', clasificacionAsesores: false, sinLineas: true, sinCodificaciones: ['PRUEBA'] },
  'CLINICA BIVETT': { regla: 'guion', clasificacionAsesores: false, sinLineas: true, sinCodificaciones: ['PRUEBA'] },
};
const SKILLS_LLAMADAS_POR_ID = { '4070': 'CANCELACIONES Y REPROGRAMACION' };
const SKILLS_SALIDA_SQL = SKILLS_SALIDA_EQUIVALENTES.map((s) => "'" + s + "'").join(', ');
const SALIDA_CON_SKILL_PROPIO_SQL = `(UPPER(TRIM(skill)) IN (${SKILLS_SALIDA_SQL}) AND skillId IS NOT NULL AND TRIM(skillId) NOT IN ('', '-', '0'))`;
// Un skill de salida con un tipo de entrada no cuenta (Fase 177); el "-" si, con cualquier tipo.
const COND_SALIDA_GUION_SQL = `((UPPER(TRIM(skill)) IN (${SKILLS_SALIDA_SQL}) AND (tipoInteraccion IS NULL OR tipoInteraccion = 'outbound_ma') AND NOT ${SALIDA_CON_SKILL_PROPIO_SQL}) OR TRIM(skill) = '-')`;
const SKILL_GUION_SQL = `CASE WHEN ${SALIDA_CON_SKILL_PROPIO_SQL} THEN CASE TRIM(skillId) ` +
  Object.keys(SKILLS_LLAMADAS_POR_ID).map((id) => `WHEN '${id}' THEN '${SKILLS_LLAMADAS_POR_ID[id]}' `).join('') +
  `ELSE 'Skill ' || TRIM(skillId) END WHEN ${COND_SALIDA_GUION_SQL} THEN '${SKILL_SALIDA}' ELSE skill END`;
function salidaPorGuion(campana) { return !!(SALIDA_POR_CLIENTE[campana] && SALIDA_POR_CLIENTE[campana].regla === 'guion'); }
// Condicion SQL de "llamada de salida" (canal LLAMADAS) de este cliente.
function condSalidaLlamadasSql(campana) { return salidaPorGuion(campana) ? COND_SALIDA_GUION_SQL : COND_SALIDA_SQL; }
// Fase 186: salida de un canal (llamadas: la regla del cliente; WhatsApp: SKILL_ID 0, guardado como outbound_ma).
// Fase 278: WhatsApp de salida de un cliente. Por defecto, el SKILL_ID 0 (se guarda
// como outbound_ma). Con whatsappSalidaSkillIds, tambien esas colas (por SKILL_ID,
// o por "Skill <ID>" si la fila no trae el SKILL_ID).
// Fase E4 (Edwin, reunión 02/12/2026): el SKILL_ID 0 también cuenta como salida aunque la fila no venga marcada como
// outbound_ma. La API (chat_1) arma la hoja CON el nombre del skill y el lector solo marcaba la salida por SKILL_ID
// cuando faltaba SKILL_NAME (HistChat): desde la carga por API, el WhatsApp de salida de ORLANT salía en 0 en todos
// los meses. Cada chat guarda su SKILL_ID, así que esto corrige también los meses ya cargados, sin recargar nada.
const SALIDA_WA_SKILL_ID_0_SQL = "TRIM(COALESCE(skillId, '')) = '0'";
// Los códigos que ese cliente cuenta como WhatsApp de salida además del 0 (Aurora: 4062 y 4063).
function whatsappSalidaIds(campana) { return ((SALIDA_POR_CLIENTE[campana] || {}).whatsappSalidaSkillIds || []).map((x) => String(x).replace(/[^0-9]/g, '')).filter((x) => x && x !== '0'); }
function condSalidaWhatsappSql(campana) {
  if ((SALIDA_POR_CLIENTE[campana] || {}).whatsappSalidaPendiente) return '(1 = 0)'; // Fase AU13: 0 hasta definir colas
  const ids = whatsappSalidaIds(campana);
  if (!ids.length) return `(tipoInteraccion = 'outbound_ma' OR ${SALIDA_WA_SKILL_ID_0_SQL})`;
  const lista = ids.map((x) => "'" + x + "'").join(', ');
  const nombres = ids.map((x) => "'Skill " + x + "'").join(', ');
  return `(tipoInteraccion = 'outbound_ma' OR ${SALIDA_WA_SKILL_ID_0_SQL} OR TRIM(COALESCE(skillId, '')) IN (${lista}) OR TRIM(skill) IN (${nombres}))`;
}
// Fase E10 (Edwin, reunión 03/12/2026): chat_1 de Wolkvox trae unos pocos chats con el SKILL_NAME de una cola de
// LLAMADAS (ATENCION TUTELAS, CALL INBOUND ORLANT 3P / GENERAL, CANCELACIONES Y REPROGRAMACION) y salían en el selector
// de cola y en las cifras de la Tipificación de WhatsApp. En ORLANT, el canal WhatsApp lee solo las colas que dicen
// WHATSAPP, la salida (la regla del cliente: código de skill 0) y las colas sin mapear de una carga manual («Skill
// <código>», para que no se pierdan antes de agregarlas a «Skills de WhatsApp»). Es un filtro de lectura: la base no
// cambia (nada se borra ni se recarga).
// Pedido de Edwin (reunión 04/12/2026), igual que la E10: en la Aurora real el canal WhatsApp lee solo las 3 colas del
// Tráfico de WhatsApp (Confirmaciones, Recordaciones 3 días y WhatsApp: por nombre, sin distinguir mayúsculas ni tildes,
// o por su código, también «Skill <código>» de una carga manual sin mapear) y la salida (la regla del cliente). Las
// demás colas (por ejemplo las de líneas internas) no salen. Filtro de lectura: la base no cambia.
function _sqlTexto(v) { return "'" + String(v).replace(/'/g, "''") + "'"; }
function waSoloColasSql(campana, canal) {
  const cfg = SALIDA_POR_CLIENTE[campana] || {};
  if (canal !== 'WHATSAPP') return '';
  if (cfg.waSoloColasWhatsapp) {
    return "(UPPER(COALESCE(skill, '')) LIKE '%WHATSAPP%' OR TRIM(COALESCE(skill, '')) LIKE 'Skill %' OR " + condSalidaWhatsappSql(campana) + ')';
  }
  if (cfg.waSoloColasTrafico) {
    const { claveNombre } = require('./enlace-asesor');
    const nombres = require('./wolkvox-destinos').FILTROS_AURORA.waSkills.map((n) => _sqlTexto(claveNombre(n))).join(', ');
    const ids = cfg.waSoloColasTrafico.skillIds.map((x) => String(x).replace(/[^0-9]/g, '')).filter(Boolean);
    return '(nombre_clave(skill) IN (' + nombres + ") OR TRIM(COALESCE(skillId, '')) IN (" + ids.map(_sqlTexto).join(', ') +
      ") OR TRIM(COALESCE(skill, '')) IN (" + ids.map((x) => _sqlTexto('Skill ' + x)).join(', ') + ') OR ' + condSalidaWhatsappSql(campana) + ')';
  }
  return '';
}
// ¿Esta cola del Tráfico de WhatsApp es de salida? Por nombre, sin distinguir mayúsculas, tildes ni espacios de más.
function colaEsDeSalida(campana, cola) {
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
  return ((SALIDA_POR_CLIENTE[campana] || {}).colasDeSalida || []).includes(norm(cola));
}
// Codificaciones que este cliente no cuenta. Filtro de lectura: las filas siguen en la base. '' si no tiene ninguna.
function sinCodificacionesSql(campana) {
  const l = (SALIDA_POR_CLIENTE[campana] || {}).sinCodificaciones || [];
  return l.length ? "UPPER(TRIM(COALESCE(tipificacion, ''))) NOT IN (" + l.map(_sqlTexto).join(', ') + ')' : '';
}
function condSalidaCanalSql(campana, canal) { return canal === 'WHATSAPP' ? condSalidaWhatsappSql(campana) : condSalidaLlamadasSql(campana); }
// Fase 278: el cliente muestra solo el total de salida (sin lineas General / 3P).
function salidaSinLineas(campana) { return !!(SALIDA_POR_CLIENTE[campana] && SALIDA_POR_CLIENTE[campana].sinLineas); }
// Fase 186: la salida se reparte por la clasificacion del asesor (tabla
// asesor_clasificacion, por cliente). Fase 220: sale de SALIDA_POR_CLIENTE.
function usaClasificacionAsesores(campana) { return !!(SALIDA_POR_CLIENTE[campana] && SALIDA_POR_CLIENTE[campana].clasificacionAsesores); }
// linea: 'GENERAL' | '3P' | 'SIN' (asesor sin clasificar).
function condLineaClasificacionSql(linea) {
  return linea === 'SIN'
    ? 'agente NOT IN (SELECT c.agente FROM asesor_clasificacion c WHERE c.campana = @campana)'
    : 'agente IN (SELECT c.agente FROM asesor_clasificacion c WHERE c.campana = @campana AND c.linea = @lineaClasif)';
}

function esSkillSalida(skill) {
  return SKILLS_SALIDA_EQUIVALENTES.includes(String(skill == null ? '' : skill).trim().replace(/\s+/g, ' ').toUpperCase());
}

function filaArrayAObjeto(arr) {
  const obj = {};
  CAMPOS_FILA.forEach((k, i) => { obj[k] = arr[i]; });
  return obj;
}

// Primera y ultima fecha entre las filas del archivo que se esta subiendo
// -- define el periodo (dia a dia, sin hora) que la carga va a REEMPLAZAR
// para ESTE canal (nunca el otro: subir Llamadas nunca toca WhatsApp).
function rangoFechas(filasObj) {
  let min = filasObj[0].fecha;
  let max = filasObj[0].fecha;
  for (const f of filasObj) {
    if (f.fecha < min) min = f.fecha;
    if (f.fecha > max) max = f.fecha;
  }
  return { desde: min, hasta: max };
}

// Cuenta cuantas filas YA EXISTEN (de este canal) en el rango que este
// archivo reemplazaria -- no escribe nada. El frontend lo usa para pedir
// confirmacion explicita ("se reemplazaran N registros del dd/mm al
// dd/mm") antes de guardar, mismo patron que Agendas/WhatsApp de Trafico.
function impactoTipificaciones(db, { campana, canal, filas }) {
  const filasObj = filas.map(filaArrayAObjeto);
  const { desde, hasta } = rangoFechas(filasObj);
  const existentes = db
    .prepare('SELECT COUNT(*) AS n FROM tipificaciones WHERE campana = ? AND canal = ? AND fecha >= ? AND fecha <= ?')
    .get(campana, canal, desde, hasta).n;
  // Fase 122: transparencia del alias de asesor ANTES de confirmar la carga
  // -- cuantas filas/asesores distintos se van a unificar, nunca el nombre
  // real (ver aplicarAliasAFilas).
  const alias = aplicarAliasAFilas(db, campana, filasObj, 'agente');
  return {
    desde, hasta, filasExistentes: existentes, filasNuevas: filasObj.length,
    filasUnificadasPorAlias: alias.filasUnificadas, asesoresUnificadosPorAlias: alias.asesoresUnificados,
  };
}

// Guarda una fila ya leída. `conCierre`: también el día en que se cerró el chat (chats-cierre.js; en las demás cargas queda NULL).
function insertadorFilas(db, { campana, canal, archivoNombre, cargadoPorNombre }, conCierre) {
  const ts = nowStr();
  const insert = db.prepare(
    `INSERT INTO tipificaciones
       (campana, canal, agente, fecha, hora, duracionMin, tipificacion, skill,
        duracionSeg, codAct, tipoInteraccion, hungUp, skillId, unicaDia, archivoNombre, cargadoPorNombre, createdAt${conCierre ? ', cierre' : ''})
     VALUES (@campana,@canal,@agente,@fecha,@hora,@duracionMin,@tipificacion,@skill,
             @duracionSeg,@codAct,@tipoInteraccion,@hungUp,@skillId,@unicaDia,@archivoNombre,@cargadoPorNombre,@createdAt${conCierre ? ',@cierre' : ''})`
  );
  return (f, cierre) => insert.run(Object.assign({
    campana, canal,
    agente: f.agente, fecha: f.fecha, hora: f.hora == null ? null : f.hora,
    duracionMin: f.duracionMin == null ? null : f.duracionMin,
    tipificacion: f.tipificacion, skill: canal === 'WHATSAPP' ? nombreDeColaWa(campana, f.skill, f.skillId, f.fecha) : f.skill, // orlant-colas.js
    duracionSeg: f.duracionSeg == null ? null : f.duracionSeg,
    codAct: f.codAct == null ? null : f.codAct,
    tipoInteraccion: f.tipoInteraccion == null ? null : f.tipoInteraccion,
    hungUp: f.hungUp == null ? null : f.hungUp,
    skillId: f.skillId == null ? null : f.skillId,
    unicaDia: f.unicaDia === 0 || f.unicaDia === 1 ? f.unicaDia : null,
    archivoNombre: archivoNombre || '', cargadoPorNombre: cargadoPorNombre || '-', createdAt: ts,
  }, conCierre ? { cierre: cierre || null } : null));
}

// Reemplaza por PERIODO Y CANAL: borra todo lo que haya de este canal en
// [desde,hasta], despues inserta las filas nuevas -- una sola transaccion.
// Volver a subir el MISMO archivo deja el mismo conteo total (nunca
// duplica). Subir Llamadas nunca borra ni un solo registro de WhatsApp (la
// clausula WHERE siempre incluye canal = ?).
// Fase A8 (réplica con la API): `desde`/`hasta` opcionales fijan el periodo a reemplazar (el mes
// completo), en vez de la primera y la última fecha de las filas.
function cargarTipificaciones(db, { campana, canal, archivoNombre, cargadoPorNombre, filas, desde: desdeFijo, hasta: hastaFijo }) {
  let filasObj = filas.map(filaArrayAObjeto);
  // Fase 122: alias de nombre de asesor ANTES de guardar -- el nombre que
  // queda en la base es siempre el canonico (ver alias-asesores.js). El
  // rango de fechas a reemplazar no cambia (sale de `fecha`, nunca de
  // `agente`).
  filasObj = aplicarAliasAFilas(db, campana, filasObj, 'agente').filas;
  const r0 = rangoFechas(filasObj);
  const desde = desdeFijo && desdeFijo < r0.desde ? desdeFijo : r0.desde;
  const hasta = hastaFijo && hastaFijo > r0.hasta ? hastaFijo : r0.hasta;

  const del = db.prepare('DELETE FROM tipificaciones WHERE campana = ? AND canal = ? AND fecha >= ? AND fecha <= ?');
  const insertar = insertadorFilas(db, { campana, canal, archivoNombre, cargadoPorNombre });

  let borradas = 0;
  const tx = db.transaction(() => {
    // Fase 153 (Centro de cargas, PR 2): guarda el/los mes(es) completo(s) antes de cambiarlos (Deshacer 30 dias).
    respaldarAntesDeCambiar(db, 'tipificaciones', { campana, desde, hasta, filtro: { canal }, guardadoPorNombre: cargadoPorNombre });
    borradas = del.run(campana, canal, desde, hasta).changes;
    for (const f of filasObj) insertar(f);
  });
  tx();

  return { insertadas: filasObj.length, borradas, desde, hasta };
}

function tipificacionesWhereClausulas(q) {
  const clausulas = ['campana = @campana', 'canal = @canal'];
  const params = { campana: q.campana, canal: q.canal };
  if (waSoloColasSql(q.campana, q.canal)) clausulas.push(waSoloColasSql(q.campana, q.canal)); // Fase E10
  if (sinCodificacionesSql(q.campana)) clausulas.push(sinCodificacionesSql(q.campana));
  if (q.mes) {
    // Fase 88: rango directo sobre `fecha` (columna sin hora, 'AAAA-MM-DD')
    // en vez de `substr(fecha,1,7) = @mes` -- mismo resultado, pero ahora
    // aprovecha idx_tipificaciones_campana_canal_fecha en vez de escanear
    // TODO el historico de esa campana+canal en cada apertura del tab.
    const rango = fechaLimitesRangoDeMes(q.mes);
    clausulas.push('fecha >= @mesDesde AND fecha <= @mesHasta');
    params.mesDesde = rango.desde;
    params.mesHasta = rango.hasta;
  }
  if (q.desde) {
    clausulas.push('fecha >= @desde');
    params.desde = q.desde;
  }
  if (q.hasta) {
    clausulas.push('fecha <= @hasta');
    params.hasta = q.hasta;
  }
  if (q.agente) {
    clausulas.push('agente = @agente');
    params.agente = q.agente;
  }
  if (q.skill && q.canal === 'LLAMADAS' && salidaPorGuion(q.campana)) {
    // Fase 183: ORLANT filtra por el skill ya leido (salida, o el skill propio de las out_pre).
    if (esSkillSalida(q.skill)) {
      clausulas.push(COND_SALIDA_GUION_SQL);
    } else {
      clausulas.push(`(${SKILL_GUION_SQL}) = @skill`);
      params.skill = q.skill;
    }
  } else if (q.skill && q.canal === 'LLAMADAS' && esSkillSalida(q.skill)) {
    // Fase 169: cualquiera de los nombres de salida trae los de todos los meses
    // (Fase 171: tambien el "-" de salida de Mobilize).
    clausulas.push(COND_SALIDA_SQL);
  } else if (q.skill && q.canal === 'LLAMADAS' && String(q.skill).trim() === '-') {
    // Fase 171: "-" queda solo para lo que no es salida (internalcall, sin tipo).
    clausulas.push("TRIM(skill) = '-' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')");
  } else if (q.skill) {
    clausulas.push('skill = @skill');
    params.skill = q.skill;
  }
  // Fase 131, Parte 3 (Mobilize): filtro Entrante/Saliente -- ORLANT nunca
  // lo manda (su archivo no trae TYPE_INTERACTION), sin cambio alguno.
  if (q.tipoInteraccion) {
    clausulas.push('tipoInteraccion = @tipoInteraccion');
    params.tipoInteraccion = q.tipoInteraccion;
  }
  // Fase 219 (pedido de Edwin, ORLANT): "Entrada o salida" con la MISMA regla
  // de las tarjetas (condSalidaCanalSql), no el TYPE_INTERACTION crudo.
  // COALESCE: un TYPE_INTERACTION vacio da NULL y la fila se perderia de los
  // dos lados; asi cada registro es de entrada o de salida, nunca de ninguno.
  if (q.sentido) {
    const esSalida = `COALESCE((${condSalidaCanalSql(q.campana, q.canal)}), 0)`;
    clausulas.push(q.sentido === 'salida' ? `${esSalida} = 1` : `${esSalida} = 0`);
  }
  // Fase 186: filtro "Línea de salida" -- deja solo la salida del canal de los
  // asesores de esa linea (o de los sin clasificar).
  if (q.linea && usaClasificacionAsesores(q.campana)) {
    clausulas.push(condSalidaCanalSql(q.campana, q.canal));
    clausulas.push(condLineaClasificacionSql(q.linea));
    if (q.linea !== 'SIN') params.lineaClasif = q.linea;
  }
  return { where: clausulas.join(' AND '), params };
}

const TOP_N = 10;

// Agrupa un conteo por tipificacion (ya agregado en SQL, orden desc) en las
// TOP_N categorias mas grandes + una sola "Otras (N tipificaciones)" -- N es
// la cantidad de categorias DISTINTAS agrupadas ahi (no la suma de filas).
// Con 62 categorias reales en un solo mes, un pie sin agrupar es ilegible;
// el TOP_N ya cubre la gran mayoria del volumen. Pura (sin DB), facil de
// probar con datos inventados.
function agruparTop10YOtras(conteoPorTipificacion) {
  const ordenado = (conteoPorTipificacion || []).slice().sort((a, b) => b.cantidad - a.cantidad);
  const top = ordenado.slice(0, TOP_N);
  const resto = ordenado.slice(TOP_N);
  const total = ordenado.reduce((a, r) => a + r.cantidad, 0);
  const otrasCantidad = resto.reduce((a, r) => a + r.cantidad, 0);
  const resultado = top.map((r) => ({ tipificacion: r.tipificacion, cantidad: r.cantidad }));
  if (resto.length) {
    // Fase 205: `incluye` dice cuales van en "Otras" (antes no se sabia).
    resultado.push({ tipificacion: 'Otras (' + resto.length + ' tipificaciones)', cantidad: otrasCantidad, esOtras: true, distintas: resto.length,
      incluye: resto.map((r) => ({ tipificacion: r.tipificacion, cantidad: r.cantidad })) });
  }
  // Fase 205 (pedido de Edwin): `todas` = el listado completo, una por fila,
  // de mayor a menor (Ver datos, tabla de detalle, Excel y la torta, que
  // agrupa en el navegador segun el ancho de pantalla).
  return { datos: resultado, total, todas: ordenado.map((r) => ({ tipificacion: r.tipificacion, cantidad: r.cantidad })) };
}

// Grafica principal: conteo por tipificacion (respeta todos los filtros),
// ya agrupado top10+Otras -- el navegador NUNCA ve las filas crudas.
function tipificacionesPorTipo(db, q) {
  const { where, params } = tipificacionesWhereClausulas(q);
  const conteo = db
    .prepare(`SELECT tipificacion, COUNT(*) AS cantidad FROM tipificaciones WHERE ${where} GROUP BY tipificacion ORDER BY cantidad DESC`)
    .all(params);
  return agruparTop10YOtras(conteo);
}

// Fase 131, Parte 3 (Mobilize): tarjetas de SALIDA -- total/conectadas/no
// conectadas de las llamadas SALIENTES (tipoInteraccion='outbound_ma') que
// respetan los filtros de mes/rango/agente/skill (nunca el filtro de
// Entrante/Saliente del panel -- esta tarjeta es SIEMPRE sobre salientes).
// "Conectada" = Regla B (ver SALIDA_NO_CONECTADA arriba): su codificacion
// NO esta en la lista de "no conectada". Canal siempre 'LLAMADAS' (Mobilize
// no tiene WhatsApp).
function tipificacionesResumenSalida(db, q) {
  // Fase 183: totalLlamadas = todas las llamadas (entrada y salida) con los
  // mismos filtros -- la tarjeta "Total llamadas" de ORLANT.
  const todas = tipificacionesWhereClausulas({ ...q, canal: 'LLAMADAS', tipoInteraccion: undefined, sentido: undefined });
  const totalLlamadas = db.prepare(`SELECT COUNT(*) AS n FROM tipificaciones WHERE ${todas.where}`).get(todas.params).n;
  const { where, params } = salidaPorGuion(q.campana)
    ? (() => { const w = tipificacionesWhereClausulas({ ...q, canal: 'LLAMADAS', tipoInteraccion: undefined, sentido: undefined }); return { where: `${w.where} AND ${COND_SALIDA_GUION_SQL}`, params: w.params }; })()
    : tipificacionesWhereClausulas({ ...q, canal: 'LLAMADAS', tipoInteraccion: 'outbound_ma', sentido: undefined });
  const total = db.prepare(`SELECT COUNT(*) AS n FROM tipificaciones WHERE ${where}`).get(params).n;
  const soloTotal = salidaPorGuion(q.campana); // ORLANT: una sola tarjeta, Total llamadas
  const extra = soloTotal ? { totalLlamadas, soloTotal } : {};
  if (!total) return { total: 0, conectadas: 0, noConectadas: 0, ...extra };
  const noConectada = salidaNoConectadaDe(db, q.campana);
  const placeholders = noConectada.map((_, i) => `@noConectada${i}`).join(', ');
  const paramsNoConectadas = { ...params };
  noConectada.forEach((v, i) => { paramsNoConectadas['noConectada' + i] = v; });
  const noConectadas = db
    .prepare(`SELECT COUNT(*) AS n FROM tipificaciones WHERE ${where} AND tipificacion IN (${placeholders})`)
    .get(paramsNoConectadas).n;
  return { total, conectadas: total - noConectadas, noConectadas, ...extra };
}

// Valores distintos para los filtros ("Todos" + seleccion) + si hay datos
// (meses.length) -- tambien lo usa dashboard-generic.js para decidir si el
// tab "Tipificacion" se destapa (ver _gdBootstrap): SIN filtrar por canal,
// asi que basta con tipificaciones de CUALQUIER canal para destaparlo.
// Skill que se muestra en el filtro de Llamadas (salida unificada). Solo lee
// skill, skillId y tipoInteraccion (Fase 267).
function skillOpcionesSql(campana) {
  return salidaPorGuion(campana) ? SKILL_GUION_SQL : `CASE WHEN ${COND_SALIDA_SQL} THEN '${SKILL_SALIDA}' ELSE skill END`;
}
function tipificacionesOpciones(db, campana, canal) {
  const soloWa = [waSoloColasSql(campana, canal), sinCodificacionesSql(campana)].filter(Boolean).map((x) => ' AND ' + x).join(''); // Fase E10
  const distintos = (columna) =>
    db.prepare(`SELECT DISTINCT ${columna} AS v FROM tipificaciones WHERE campana = ? AND canal = ?${soloWa} ORDER BY v`).all(campana, canal).map((r) => r.v);
  return {
    meses: db.prepare(`SELECT DISTINCT substr(fecha,1,7) AS v FROM tipificaciones WHERE campana = ? AND canal = ?${soloWa} ORDER BY v`).all(campana, canal).map((r) => r.v),
    agentes: distintos('agente'),
    // Fase 169: en Llamadas, los nombres de salida de meses anteriores se
    // muestran una sola vez, como LLAMADAS DE SALIDA.
    // Fase 186: el panel muestra el filtro "Línea de salida" y las tarjetas por linea.
    clasificacionAsesores: usaClasificacionAsesores(campana),
    // Fase 277: vista de salida como ORLANT (cabecera sin Mes/Desde/Hasta y filtro
    // "Entrada o salida") aunque el cliente no reparta en General / 3P (Aurora).
    vistaSalida: salidaPorGuion(campana),
    ...skillsOpciones(db, campana, canal, soloWa),
  };
}
// Los skills del filtro y, de cada sentido, los suyos (28/12/2026, pedido de Edwin): la misma regla de «Entrada o salida»
// (tipificacionesWhereClausulas), así la lista nunca ofrece uno que no tenga nada en ese sentido.
// Fase 267: las reglas solo leen skill, skillId y tipoInteraccion, asi que se evaluan sobre sus combinaciones distintas
// (decenas) y no fila por fila (todo el historial): el mismo resultado, sin el costo.
function skillsOpciones(db, campana, canal, soloWa) {
  const filas = db.prepare(`SELECT DISTINCT ${canal === 'LLAMADAS' ? skillOpcionesSql(campana) : 'skill'} AS v, COALESCE((${condSalidaCanalSql(campana, canal)}), 0) AS salida, tipoInteraccion AS tipo
    FROM (SELECT DISTINCT skill, skillId, tipoInteraccion FROM tipificaciones WHERE campana = ? AND canal = ?${soloWa}) ORDER BY v`).all(campana, canal);
  const de = (cuales) => [...new Set(filas.filter(cuales).map((r) => r.v))];
  const l = { skills: de(() => true), skillsPorSentido: { entrada: de((r) => !r.salida), salida: de((r) => !!r.salida) } };
  // 29/12/2026: en MOBILIZE ese filtro manda el tipo guardado (tipoInteraccion), no la regla de salida. Su lista, con esa misma columna.
  if (!salidaPorGuion(campana)) l.skillsPorTipo = Object.fromEntries(['inbound', 'outbound_ma', 'otro'].map((t) => [t, de((r) => r.tipo === t)]));
  return l;
}

// Fase 267: solo los meses con datos de cada canal (lo unico que necesita el
// tablero al abrirse para destapar la pestaña y armar MESES). Lee solo el
// indice (campana, canal, fecha): no recorre agentes ni skills.
function tipificacionesMeses(db, campana) {
  const fuera = sinCodificacionesSql(campana);
  const st = db.prepare(`SELECT DISTINCT substr(fecha,1,7) AS v FROM tipificaciones WHERE campana = ? AND canal = ?${fuera && ' AND ' + fuera} ORDER BY v`);
  const out = {};
  CANALES.forEach((canal) => { out[canal] = st.all(campana, canal).map((r) => r.v); });
  return out;
}

// Si ORLANT tiene ALGUNA tipificacion cargada (cualquier canal) -- usado
// SOLO para decidir si el tab se destapa en memoria (dashboard-generic.js).
function tieneAlgunaTipificacion(db, campana) {
  const n = db.prepare('SELECT COUNT(*) AS n FROM tipificaciones WHERE campana = ?').get(campana).n;
  return n > 0;
}

module.exports = {
  filaArrayAObjeto, insertadorFilas, // chats-cierre.js
  SALIDA_POR_CLIENTE,
  CANALES,
  condSalidaLlamadasSql,
  condSalidaCanalSql,
  condSalidaWhatsappSql,
  whatsappSalidaIds,
  salidaSinLineas,
  usaClasificacionAsesores,
  tipificacionesWhereClausulas,
  waSoloColasSql,
  colaEsDeSalida,
  sinCodificacionesSql,
  salidaPorGuion,
  SKILL_SALIDA,
  esSkillSalida,
  CAMPOS_FILA,
  filaArrayAObjeto,
  impactoTipificaciones,
  cargarTipificaciones,
  tipificacionesPorTipo,
  tipificacionesResumenSalida,
  salidaNoConectadaDe,
  tipificacionesOpciones,
  tipificacionesMeses,
  skillOpcionesSql,
  tieneAlgunaTipificacion,
  agruparTop10YOtras,
};
