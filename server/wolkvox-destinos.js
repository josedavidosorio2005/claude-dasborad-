// wolkvox-destinos.js — Fase A24 (20/11/2026): a qué campaña escribe la consulta automática de
// Wolkvox. LISTA CERRADA de destinos (tres desde la Fase N6: + la réplica de ORLANT); cualquier otro valor lanza un error (nunca se escribe en
// otra campaña por un parámetro mal puesto).
//
//  - (Fase W10, 26/11/2026: la réplica «MOBILIZE PRUEBAS API» se BORRÓ por pedido del usuario; su destino
//    `replica` ya no existe. El MOBILIZE real se actualiza solo con su destino `real`.)
//  - real: el MOBILIZE real (autorización escrita del usuario, 20/11/2026, ver CLAUDE.md y
//    docs/plan-api-wolkvox.md §10.19). Solo desde NOVIEMBRE de 2026 (Fase A29: el usuario adelantó el
//    corte de diciembre a noviembre el 20/11; nunca toca octubre ni meses anteriores) y solo desde el
//    programador: «Ejecutar ahora» nunca escribe aquí. Interruptor propio
//    WOLKVOX_REAL_ACTIVO=1 (SSM, leído fresco antes de cada franja) y lista de módulos propia
//    WOLKVOX_REAL_MODULOS. Sin el parámetro, o con otro valor que «1», no corre ni deja rastro.
'use strict';

// Fase N6 (autorización escrita del usuario, 23/11/2026, CLAUDE.md): réplica oculta de ORLANT.
const CAMPANA_REPLICA_ORLANT = 'ORLANT PRUEBAS API';
const CAMPANA_REAL = 'MOBILIZE';
// Fase AU2 (autorización escrita del usuario, 26/11/2026, CLAUDE.md): réplica oculta de Clínica Aurora.
const CAMPANA_REPLICA_AURORA = 'CLINICA AURORA PRUEBAS API';
// Fase AUR1 (Edwin aprobó, transmitido por el usuario el 03/12/2026; plan: docs/plan-aurora-real-api.md): la Aurora REAL.
const CAMPANA_AURORA = 'CLINICA AURORA';
const DESDE_MES_AURORA_REAL = '2026-12'; // corte en diciembre (recomendado): noviembre y antes quedan con la carga manual
// Mapeo de Edwin (26/11): qué skills entran en cada reporte de Aurora (nombres tal como los da Wolkvox; en el
// «Probar» del 25/11 la skill de entrada se llama «LINEA DE ENTRADA»). «-» = salida (cdr_1 la trae sin skill).
// Tipificación (llamadas y WhatsApp) solo con los agentes de Inconexión de la lista editable (wolkvox-agentes.js).
const FILTROS_AURORA = Object.freeze({
  flujoSkills: Object.freeze(['LINEA DE ENTRADA']),
  cdrSkills: Object.freeze(['LINEA DE ENTRADA', '-']),
  waSkills: Object.freeze(['CONFIRMACIONES WHATSAPP', 'RECORDACIONES 3 DIAS', 'WHATSAPP']),
  agentes: true,
});
const DESDE_MES_REAL = '2026-11'; // Fase A29 (20/11/2026): antes '2026-12'

// HLM real por API (pedido escrito del usuario, 09/12/2026; plan: docs/plan-hlm-real-api.md): Hospital La María con
// la API de Wolkvox, como la Aurora real. Operación de Wolkvox «inconexion-hospital-lamaria» (servidor wv0063); en
// SSM: WOLKVOX_HLM_TOKEN / WOLKVOX_HLM_SERVIDOR. Cada sede es su campaña hija (Fase 354) y su propio destino, con sus
// skills de llamadas (por skill_id: 4032 = Castilla, 4316 = Sede 33). Decisiones del usuario (09/12/2026):
//  - las colas de WhatsApp de cada sede arrancan VACÍAS: los módulos whatsapp y whatsapp_nivel no consultan ni
//    escriben nada hasta que Edwin diga cuáles son (se agregan aquí, en `codigosWhatsapp`);
//  - Tipificación de llamadas: solo las de ENTRADA del skill de la sede, de todos los agentes (como ORLANT); la
//    salida (sin skill) no se asigna a ninguna sede hasta que Edwin diga cómo.
// Arranca APAGADA: solo corre con WOLKVOX_HLM_REAL_ACTIVO=1 en SSM (lo crea el usuario). Nunca skill_7.
const CAMPANA_HLM_CASTILLA = 'HOSPITAL LA MARIA - CASTILLA';
const CAMPANA_HLM_SEDE33 = 'HOSPITAL LA MARIA - SEDE 33';
const DESDE_MES_HLM_REAL = '2026-12'; // corte en diciembre (recomendado): noviembre y antes quedan con la carga manual
const SEDES_HLM = Object.freeze({
  castilla: Object.freeze({ etiqueta: 'Sede Castilla', codigosLlamadas: Object.freeze(['4032']), codigosWhatsapp: Object.freeze([]) }),
  sede33: Object.freeze({ etiqueta: 'Sede 33', codigosLlamadas: Object.freeze(['4316']), codigosWhatsapp: Object.freeze([]) }),
});

// Infondo y Clínica Bivett (21/12/2026; docs/plan-campanas-api.md): el mismo camino de HLM (skills por skill_id, la entrada
// de todos los agentes, sin salida), cada una con SU operación, interruptor y lista. Los módulos, acordados con el usuario:
// «flujo,cdr». Bivett: la skill 4398 «PRUEBA» queda fuera. Sin WhatsApp (skill_1 no mostró colas). APAGADAS: solo corren con
// WOLKVOX_<OP>_REAL_ACTIVO=1 en SSM (lo crea el usuario). Nunca skill_7.
const CAMPANA_INFONDO = 'INFONDO';
const CAMPANA_BIVETT = 'CLINICA BIVETT';
const DESDE_MES_INFONDO_BIVETT = '2026-12';
// `salida` (28/12/2026, autorización escrita del usuario; pedido de Edwin): de la MISMA descarga de cdr_1 se guardan también las llamadas de salida, que
// llegan sin skill (en el Excel, con «-»). Un skill que no es el suyo, como «PRUEBA», no entra ni de entrada ni de salida.
const SKILLS_INFONDO = Object.freeze({ etiqueta: 'Infondo', codigosLlamadas: Object.freeze(['4157']), codigosWhatsapp: Object.freeze([]), salida: true });
const SKILLS_BIVETT = Object.freeze({ etiqueta: 'Clínica Bivett', codigosLlamadas: Object.freeze(['4343']), codigosWhatsapp: Object.freeze([]), salida: true });
// Consultorio Dr. Julián Molano (21/12/2026; destino autorizado por escrito, APAGADO): igual que ellas, con la skill 4054 «linea entrada».
// Su «Probar» mostró dos colas de WhatsApp (4044 y 4371): quedan fuera hasta que el usuario las autorice (colas nuevas = OK nuevo).
const CAMPANA_MOLANO = 'CONSULTORIO DR. JULIAN MOLANO';
const SKILLS_MOLANO = Object.freeze({ etiqueta: 'Consultorio Dr. Julián Molano', codigosLlamadas: Object.freeze(['4054']), codigosWhatsapp: Object.freeze([]) });

// Fase N15 (decisión de Edwin, 01/12/2026, por escrito del usuario; CLAUDE.md): la API de Wolkvox va DIRECTO al
// ORLANT real (operación inconexion-orlant), sin pasar por la réplica. Fuentes exactas de Edwin:
//  1. Tráfico de llamadas: skill_1 («3. Llamadas y nivel de servicio por día»), skills CALL INBOUND ORLANT 3P,
//     CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES.
//  2. Tráfico de WhatsApp: el mismo skill_1, CONFIRMACIONES y todos los skills cuyo nombre diga WHATSAPP.
//  3. Nivel de servicio de WhatsApp (pestaña aparte): skill_10 («10. Detalle de llamadas contestadas»), cada skill
//     que diga WHATSAPP (sin Confirmaciones), con ANSWER_TIME en segundos (los rangos de la pestaña, por cola).
//  4. Tipificación de llamadas: cdr_1. 5. Tipificación de WhatsApp: chat_1 («Interacciones y Chats, 1. Chats»).
//  6. Sin filtro de agentes: en ORLANT todos son de Inconexión (el filtro de agentes propios es solo de Aurora).
const CAMPANA_ORLANT = 'ORLANT';
const { esParticulares } = require('./orlant-colas');
// Fase N19 (usuario, 01/12/2026, por escrito): el ORLANT real con la API desde el 1 de agosto de 2026, todos los módulos
// (antes noviembre). Enero y abril de 2026: Wolkvox rechaza el reporte 10, Chats y CDR («Validate dates entered»);
// lo de antes de agosto se queda manual.
const DESDE_MES_ORLANT = '2026-08';
const FILTROS_ORLANT = Object.freeze({
  flujoContiene: Object.freeze(['INBOUND ORLANT 3P', 'INBOUND ORLANT GENERAL', 'REGIMEN ESPECIAL']),
  agentes: false,
});
function _norm(v) { return String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
// ¿La skill del Flujo es de las de Edwin? (contiene alguno de los nombres, sin tildes ni mayúsculas)
function skillFlujoOrlant(nombre) { const n = _norm(nombre); return FILTROS_ORLANT.flujoContiene.some((x) => n.includes(x)); }
// Tráfico de WhatsApp: CONFIRMACIONES y todo skill que diga WHATSAPP.
// 29/12/2026 (Edwin, por escrito del usuario): + «PACIENTES PARTICULARES» (4324), en las dos (orlant-colas.js).
function colaTraficoWaOrlant(nombre) { const n = _norm(nombre); return n.includes('WHATSAPP') || n.includes('CONFIRMACION') || esParticulares(nombre); }
// Nivel de servicio de WhatsApp: lo que diga WHATSAPP, sin Confirmaciones.
function colaNivelWaOrlant(nombre) { const n = _norm(nombre); return (n.includes('WHATSAPP') && !n.includes('CONFIRMACION')) || esParticulares(nombre); }
// Fase AU16 (usuario, 01/12/2026, por escrito): la réplica de Aurora como el ORLANT real. Flujo: solo reemplaza sus
// skills (LINEA DE ENTRADA); Nivel de servicio de WhatsApp desde skill_10 (ANSWER_TIME): los skills de WhatsApp de
// Edwin que digan WHATSAPP, sin Confirmaciones (como ORLANT).
function skillFlujoAurora(nombre) { return FILTROS_AURORA.flujoSkills.map(_norm).includes(_norm(nombre)); }
// Las colas de WhatsApp de la réplica (sus 3 skills): las únicas cuyos tiempos reemplaza la API (también los que dejó chat_1).
function colaPropiaWaAurora(nombre) { return FILTROS_AURORA.waSkills.map(_norm).includes(_norm(nombre)); }
function colaNivelWaAurora(nombre) { const n = _norm(nombre); return FILTROS_AURORA.waSkills.map(_norm).includes(n) && n.includes('WHATSAPP') && !n.includes('CONFIRMACION'); }

// Fase N3 (autorización escrita del usuario, 24/11/2026): WhatsApp por API (chat_1) SOLO en la réplica de
// ORLANT. Por eso MOBILIZE pasa de «todos» (null) a su lista cerrada de siempre: ningún módulo
// nuevo le llega solo. MOBILIZE no maneja WhatsApp (usuario, 19/11).
const MODULOS_MOBILIZE = Object.freeze(['flujo_hora', 'cdr', 'encuesta', 'no_conectadas', 'abandonadas']);

const DESTINOS = Object.freeze({
  // `modulosPermitidos`: null = todos los de MODULOS. `cuentasPrueba`: quitar la cuenta de pruebas de
  // MOBILIZE (agent_id/huella, Fase A26; es de esa operación). `perfilCdr`: opciones del lector del CDR,
  // las mismas de la carga manual de cada cliente (public/js/cargas.js).
  // Fase A33 (autorización escrita del usuario, 24/11/2026): `encuestaConnId` = la Encuesta (diagram_4) guarda el
  // CONN_ID (solo el ID de la llamada, para Calidad de encuestas). SOLO el MOBILIZE real.
  real: Object.freeze({ clave: 'real', campana: CAMPANA_REAL, operacion: 'MOBILIZE', interna: false, interruptor: 'WOLKVOX_REAL_ACTIVO', modulos: 'WOLKVOX_REAL_MODULOS', desdeMes: DESDE_MES_REAL, sufijoFranja: ' real', modulosPermitidos: MODULOS_MOBILIZE, cuentasPrueba: true, perfilCdr: 'mobilize', encuestaConnId: true }),
  // Fase N3 (24/11/2026): + WhatsApp (chat_1), sin datos del cliente.
  // Fase N6 (23/11/2026): SOLO la réplica de ORLANT, y solo Flujo (skill_1), Flujo por hora (skill_7),
  // Tipificación (cdr_1, sin datos sensibles) y No conectadas (cdr_5). Encuesta y abandonadas no están
  // autorizadas para ORLANT. Interruptor y lista de módulos propios; arranca apagada.
  // Fase N15 (01/12/2026): la réplica ya NO corre en el programador (lo hace el ORLANT real con este interruptor);
  // queda para «Probar», el diagnóstico y «Ejecutar ahora» de meses cerrados. Sus datos no se tocan.
  orlant_replica: Object.freeze({ clave: 'orlant_replica', campana: CAMPANA_REPLICA_ORLANT, operacion: 'ORLANT', interna: true, interruptor: 'WOLKVOX_ORLANT_AUTO_ACTIVO', modulos: 'WOLKVOX_ORLANT_AUTO_MODULOS', desdeMes: null, sufijoFranja: ' orlant', modulosPermitidos: Object.freeze(['cdr', 'no_conectadas', 'whatsapp']), cuentasPrueba: false, perfilCdr: 'orlant', encuestaConnId: false, flujoPorModulos: true,
    // Fase N12 (OK escrito del usuario, 30/11/2026): cada 2 horas, día por día (hoy; a las 00:05, ayer), 5 s entre
    // consultas; sin skill_7 (flujo_hora fuera: bloquea el token); espera = ASA de skill_1 y AHT desde cdr_1 por skill.
    cadaDosHoras: true, porDia: true, esperaEntreConsultasMs: 5000, cdrEsperaMs: 5000, esperaDesdeAsa: true, ahtDesdeCdr: true, ahtPorSkill: true }), // Fase N3b: el Flujo también va por la lista («flujo»)
  // Fase N15 (decisión de Edwin, 01/12/2026, CLAUDE.md): el ORLANT REAL, con el reloj de la N12 (cada 2 horas, día
  // por día, 5 s entre consultas, sin skill_7; al primer 403 se para y no se vuelve a consultar ese día) y el mismo
  // interruptor y lista que tenía la réplica (WOLKVOX_ORLANT_AUTO_ACTIVO y WOLKVOX_ORLANT_AUTO_MODULOS: la réplica ya no
  // corre en el programador). Desde noviembre de 2026 (nunca octubre ni antes). La carga manual sigue igual: la API
  // solo reemplaza el día (o el rango de «Ejecutar ahora») que pide. «Ejecutar ahora»: un mes cerrado o una tanda de
  // días de ese mes, solo el administrador completo.
  orlant_real: Object.freeze({ clave: 'orlant_real', campana: CAMPANA_ORLANT, operacion: 'ORLANT', interna: false, interruptor: 'WOLKVOX_ORLANT_AUTO_ACTIVO', modulos: 'WOLKVOX_ORLANT_AUTO_MODULOS', desdeMes: DESDE_MES_ORLANT, sufijoFranja: ' orlant real', modulosPermitidos: Object.freeze(['cdr', 'no_conectadas', 'whatsapp', 'whatsapp_nivel', 'ocupacion', 'ocupacion_whatsapp', 'ivr']), cuentasPrueba: false, perfilCdr: 'orlant', encuestaConnId: false, flujoPorModulos: true, // Fase OC1: + ocupacion (agent_1)
    filtros: FILTROS_ORLANT, skillFlujo: skillFlujoOrlant, colaTraficoWa: colaTraficoWaOrlant, colaNivelWa: colaNivelWaOrlant, chatSoloTipificacion: true, ejecutarAhora: true, pararEn403: true, saltarDiaValidate: true /* Fase N20 */, cdrDiasPorConsulta: 1,
    // 18/12/2026: recontacto en 24 h desde el mismo cdr_1 (solo conteos). APAGADO por pedido del usuario (definición de
    // Jhojan, 18/12: no aplica por ahora): el teléfono no se usa. Encenderlo = true, con OK nuevo.
    recontactoCdr: false,
    // 18/12/2026 (autorización escrita del usuario): módulo `ivr`, diagram_1 un día por consulta, solo conteos (wolkvox-ivr.js).
    ivrDiagram: true,
    // 28/12/2026 (OK del usuario): el chat que se abrió un día y se cerró otro se suma al día en que se abrió (chats-cierre.js). Llega en la
    // descarga del día en que se cerró: sin consultas nuevas. También en la Aurora real.
    sumarCierres: true,
    // Fase N17: CDR de un día por consulta (7 días pasó los 30 s)
    // Fase N22 (Edwin, 01/12/2026): una sola corrida al día, a las 7:00, con el día ANTERIOR completo (antes cada 2 h).
    // Fase N24 (OK del usuario, 07/12/2026): `ahtDesdeCdrGuardado`: si el Flujo crea un día sin AHT y el CDR de ese día ya
    // está guardado (se cargó ANTES que el Flujo, como el 01/12), el AHT sale de ese CDR. Solo aquí: el CDR guardado del
    // ORLANT real tiene todos los agentes y todas las colas. En Aurora NO sirve: su Tipificación guardada solo tiene los
    // agentes de Inconexión, y su AHT es de todas las llamadas de la línea.
    horasProgramadas: Object.freeze([7]), diaAnterior: true, porDia: true, esperaEntreConsultasMs: 5000, cdrEsperaMs: 5000, esperaDesdeAsa: true, ahtDesdeCdr: true, ahtPorSkill: true, ahtDesdeCdrGuardado: true }),
  // Fase AU2 (26/11/2026): SOLO la réplica de Aurora: Flujo (skill_1), Tipificación de llamadas (cdr_1) y WhatsApp
  // (chat_1: tráfico, tiempos y Tipificación de WhatsApp). Con los filtros de Edwin. Arranca apagada; el Flujo
  // también va por la lista («flujo»). El CDR con el perfil de ORLANT (Aurora usa su regla, provisional).
  // Fase AU3 (26/11/2026): el cdr_1 del mes completo de Aurora pasa los 30 s (octubre): se pide por semanas
  // (cdrDiasPorConsulta: 7 → 5 consultas en un mes de 31 días) y el mes se escribe solo si llegaron todas.
  // Fase AU4 (autorización escrita del usuario, 26/11/2026): «Ejecutar ahora» de esta réplica espera 2 min (no 10).
  // Fase AU7 (AU7-autorización, escrita del usuario, 30/11/2026, CLAUDE.md): + `flujo_hora` (skill_7, una consulta al
  // mes) SOLO para el AHT y la espera del Flujo de llamadas (`flujoHoraSoloAht`: no escribe la tabla de flujo por
  // hora y solo toma las skills del Flujo de Edwin). Nunca el Aurora real.
  // Fase AU9 (ampliación escrita de la AU7-autorización, 30/11/2026): `skill7PorDia`: skill_7 un día por consulta
  // (más de un día, Wolkvox responde algo que no es JSON en esta operación).
  // Fase AU10 (usuario, 30/11/2026, dentro de la AU7-autorización): `skill7EsperaMs`, 2 s entre días, y
  // `skill7ReintentosMs`, hasta 3 reintentos por día que no es JSON; si sigue fallando, el día queda «sin dato skill_7».
  // Fase AU11 (usuario, 30/11/2026): `esperaDesdeAsa`: la espera del Flujo = ASA de skill_1 sin decimales (en jul–nov es
  // idéntica a la de la Aurora real los 114 días); skill_7 ya solo completa el AHT. 5 s entre días de skill_7 (pedido
  // del usuario: mínimo 5 s entre consultas). `diagnosticoAhtCdr`: diagnóstico del AHT con cdr_1, en memoria, sin guardar.
  // Fase AU12 (decisión escrita del usuario, 30/11/2026): `ahtDesdeCdr`: el AHT del Flujo sale de cdr_1 (módulo cdr);
  // skill_7 (flujo_hora) queda fuera de la carga automática (el usuario lo quitó de WOLKVOX_AURORA_AUTO_MODULOS).
  aurora_replica: Object.freeze({ clave: 'aurora_replica', campana: CAMPANA_REPLICA_AURORA, operacion: 'AURORA', interna: true, interruptor: 'WOLKVOX_AURORA_AUTO_ACTIVO', modulos: 'WOLKVOX_AURORA_AUTO_MODULOS', desdeMes: null, sufijoFranja: ' aurora', modulosPermitidos: Object.freeze(['cdr', 'whatsapp', 'flujo_hora', 'whatsapp_nivel']), cuentasPrueba: false, perfilCdr: 'orlant', encuestaConnId: false, flujoPorModulos: true, filtros: FILTROS_AURORA,
    // Fase AU16: nivel de WhatsApp desde skill_10 (chat_1 ya no escribe los tiempos), festivos del CDR saltados, y la API solo
    // reemplaza las filas de sus skills (Flujo y tiempos).
    colaNivelWa: colaNivelWaAurora, colasPropiasWa: colaPropiaWaAurora, tiemposDesdeSkill10: true, saltarDiaValidate: true, soloSkillFlujo: skillFlujoAurora, cdrDiasPorConsulta: 7, esperaEjecutarMs: 2 * 60 * 1000, flujoHoraSoloAht: true, skill7PorDia: true, skill7EsperaMs: 5000, skill7ReintentosMs: Object.freeze([5000, 15000, 30000]), esperaDesdeAsa: true, diagnosticoAhtCdr: true, ahtDesdeCdr: true, cdrEsperaMs: 5000 }),
  // Fase AUR1 (Edwin aprobó, transmitido por el usuario el 03/12/2026): la Aurora REAL con la API, igual que la réplica
  // (mapeo de Edwin AU2–AU16: Flujo de LINEA DE ENTRADA con espera = ASA y AHT desde cdr_1; WhatsApp de sus 3 colas;
  // nivel de WhatsApp desde skill_10; Tipificación solo con los agentes de Inconexión) y con el reloj del ORLANT real
  // (una corrida a las 7:00 con el día anterior, 5 s entre consultas, nunca skill_7, al primer 403 se para).
  // Interruptor y lista PROPIOS: arranca APAGADA; solo corre con WOLKVOX_AURORA_REAL_ACTIVO=1 en SSM (lo crea el usuario).
  // Desde diciembre de 2026: noviembre y antes no se tocan. La carga manual sigue funcionando.
  aurora_real: Object.freeze({ clave: 'aurora_real', campana: CAMPANA_AURORA, operacion: 'AURORA', interna: false, interruptor: 'WOLKVOX_AURORA_REAL_ACTIVO', modulos: 'WOLKVOX_AURORA_REAL_MODULOS', desdeMes: DESDE_MES_AURORA_REAL, sufijoFranja: ' aurora real', modulosPermitidos: Object.freeze(['cdr', 'whatsapp', 'whatsapp_nivel', 'tipificacion_whatsapp']), cuentasPrueba: false, perfilCdr: 'orlant', encuestaConnId: false, flujoPorModulos: true, filtros: FILTROS_AURORA,
    colaNivelWa: colaNivelWaAurora, colasPropiasWa: colaPropiaWaAurora, tiemposDesdeSkill10: true, saltarDiaValidate: true, soloSkillFlujo: skillFlujoAurora, cdrDiasPorConsulta: 7, ejecutarAhora: true, pararEn403: true,
    horasProgramadas: Object.freeze([7]), diaAnterior: true, porDia: true, esperaEntreConsultasMs: 5000, cdrEsperaMs: 5000, esperaDesdeAsa: true, ahtDesdeCdr: true,
    sumarCierres: true, // 28/12/2026: ver el ORLANT real
    // Pedidos de Edwin (04/12/2026): «Gestión líneas internas» desde las mismas descargas (sin consultas nuevas), con
    // «lineas_internas» en WOLKVOX_AURORA_REAL_MODULOS (wolkvox-lineas-internas.js). Flujo: las skills que empiezan por «AREA».
    lineasInternas: Object.freeze({ prefijoFlujo: 'AREA' }) }),
  // HLM real (09/12/2026): una por sede, con el reloj de la Aurora real (7:00, día anterior, después de ORLANT y Aurora),
  // interruptor y lista compartidos. `sufijo403`: un 403 en una sede también para la otra ese día (mismo token).
  hlm_castilla: _destinoHlm('hlm_castilla', CAMPANA_HLM_CASTILLA, ' hlm real castilla', SEDES_HLM.castilla),
  hlm_sede33: _destinoHlm('hlm_sede33', CAMPANA_HLM_SEDE33, ' hlm real sede33', SEDES_HLM.sede33),
  infondo_real: _destinoPorSkill('INFONDO', { clave: 'infondo_real', campana: CAMPANA_INFONDO, sufijoFranja: ' infondo real', sedeHlm: SKILLS_INFONDO }),
  bivett_real: _destinoPorSkill('BIVETT', { clave: 'bivett_real', campana: CAMPANA_BIVETT, sufijoFranja: ' bivett real', sedeHlm: SKILLS_BIVETT }),
  molano_real: _destinoPorSkill('MOLANO', { clave: 'molano_real', campana: CAMPANA_MOLANO, sufijoFranja: ' molano real', sedeHlm: SKILLS_MOLANO }),
});
// Infondo, Bivett y Molano: lo de HLM con otra operación; solo «flujo» y «cdr» (WhatsApp = autorización nueva).
function _destinoPorSkill(op, propio) {
  return Object.freeze(Object.assign({}, _destinoHlm(propio.clave, propio.campana, propio.sufijoFranja, propio.sedeHlm), {
    operacion: op, interruptor: 'WOLKVOX_' + op + '_REAL_ACTIVO', modulos: 'WOLKVOX_' + op + '_REAL_MODULOS', pruebaDia: 'WOLKVOX_' + op + '_PRUEBA_DIA',
    sufijo403: propio.sufijoFranja, desdeMes: DESDE_MES_INFONDO_BIVETT, modulosPermitidos: Object.freeze(['cdr']), perfilCdr: propio.sedeHlm.salida ? 'salida' : 'orlant',
  }));
}
function _destinoHlm(clave, campana, sufijoFranja, sede) {
  return Object.freeze({ clave, campana, operacion: 'HLM', interna: false, interruptor: 'WOLKVOX_HLM_REAL_ACTIVO', modulos: 'WOLKVOX_HLM_REAL_MODULOS', desdeMes: DESDE_MES_HLM_REAL, sufijoFranja, sufijo403: ' hlm real ',
    modulosPermitidos: Object.freeze(['cdr', 'whatsapp', 'whatsapp_nivel']), cuentasPrueba: false, perfilCdr: 'orlant', encuestaConnId: false, flujoPorModulos: true, sedeHlm: sede,
    chatSoloTipificacion: true, saltarDiaValidate: true, cdrDiasPorConsulta: 7, ejecutarAhora: true, pararEn403: true,
    horasProgramadas: Object.freeze([7]), diaAnterior: true, porDia: true, esperaEntreConsultasMs: 5000, cdrEsperaMs: 5000, esperaDesdeAsa: true, ahtDesdeCdr: true, ahtPorSkill: true,
    // Decisión del usuario (09/12/2026): prueba de UN día del mes en curso con «Ejecutar ahora», sin el interruptor, solo si
    // este parámetro de SSM trae ese mismo día (lo crea y lo borra el usuario). El programador de las 7:00 sigue apagado.
    pruebaDia: 'WOLKVOX_HLM_PRUEBA_DIA' });
}
const CAMPANAS_PERMITIDAS = Object.freeze([CAMPANA_REAL, CAMPANA_REPLICA_ORLANT, CAMPANA_REPLICA_AURORA, CAMPANA_ORLANT, CAMPANA_AURORA, CAMPANA_HLM_CASTILLA, CAMPANA_HLM_SEDE33, CAMPANA_INFONDO, CAMPANA_BIVETT, CAMPANA_MOLANO]);

// Acepta la clave ('real' | 'orlant_replica' | 'aurora_replica') o el objeto de la lista.
// Fase W10: SIN destino ya no hay valor por defecto (antes era la réplica de MOBILIZE, que se borró): lanza, así
// ninguna llamada puede escribir en una campaña que no nombró.
function destino(d) {
  if (d === undefined || d === null) throw new Error('Falta el destino de Wolkvox');
  if (Object.values(DESTINOS).includes(d)) return d;
  if (typeof d === 'string' && Object.prototype.hasOwnProperty.call(DESTINOS, d)) return DESTINOS[d];
  throw new Error('Destino de Wolkvox no permitido');
}

// Quita del plan los meses anteriores al corte del destino (el real: antes de 2026-11).
function recortarPlan(dest, meses) {
  const d = destino(dest);
  return d.desdeMes ? meses.filter((m) => m.mes >= d.desdeMes) : meses;
}

// Fase N5 (23/11/2026): la operación de Wolkvox (de quién es el token y el contador del día) sale
// del destino, no de una constante. Hoy los dos destinos son de MOBILIZE: nada cambia para ellos.
function operacionDe(dest) { return destino(dest).operacion; }
// ¿El destino puede correr ese módulo? (el Flujo, 'flujo', siempre).
function moduloPermitido(dest, modulo) {
  const d = destino(dest);
  return modulo === 'flujo' || !d.modulosPermitidos || d.modulosPermitidos.includes(modulo);
}
// Fase N3b (26/11/2026, pedido del usuario): en la réplica de ORLANT el Flujo (skill_1) se enciende como
// un módulo más: solo corre si «flujo» está en su lista (WOLKVOX_ORLANT_AUTO_MODULOS), además del
// interruptor. Así WhatsApp puede correr solo. MOBILIZE no cambia: su Flujo va con el interruptor.
function flujoEnLista(dest, valor) {
  const d = destino(dest);
  if (!d.flujoPorModulos) return true;
  return String(valor == null ? '' : valor).split(',').some((x) => x.trim().toLowerCase() === 'flujo');
}
// Fase N6: el destino INTERNO (réplica) de una campaña, o null. Lo usan «Ejecutar ahora» y el estado.
function destinoInterno(campana) {
  return Object.values(DESTINOS).find((d) => d.interna && d.campana === campana) || null;
}

// Fase N15: el destino con consulta automática y «Ejecutar ahora» de una campaña: su réplica, o el ORLANT real.
function destinoAuto(campana) {
  return destinoInterno(campana) || (campana === CAMPANA_ORLANT ? DESTINOS.orlant_real : null) || (campana === CAMPANA_AURORA ? DESTINOS.aurora_real : null) // Fase AUR1: + Aurora real
    || (campana === CAMPANA_HLM_CASTILLA ? DESTINOS.hlm_castilla : null) || (campana === CAMPANA_HLM_SEDE33 ? DESTINOS.hlm_sede33 : null) // HLM real (09/12/2026)
    || (campana === CAMPANA_INFONDO ? DESTINOS.infondo_real : null) || (campana === CAMPANA_BIVETT ? DESTINOS.bivett_real : null) || (campana === CAMPANA_MOLANO ? DESTINOS.molano_real : null); // 21/12/2026
}

// ¿La campaña destino está lista para recibir datos? La réplica tiene que existir y ser INTERNA;
// el real tiene que existir y NO ser interno (así una confusión de nombres nunca cruza los dos).
function campanaLista(db, dest) {
  const d = destino(dest);
  const { esCampanaInterna } = require('./clientes-registro');
  if (d.interna) return esCampanaInterna(db, d.campana);
  return !!db.prepare('SELECT 1 FROM clientes_registro WHERE nombre = ?').get(d.campana) && !esCampanaInterna(db, d.campana);
}

// Para el Flujo del real: solo las skills que el mapeo de tráfico ya tiene a nombre de MOBILIZE (sin
// sede). El mapeo nunca se toca: una skill nueva o de otra campaña no entra (se cuenta en el Historial).
function skillsMapeadas(db, campana) {
  return new Set(db.prepare("SELECT skillName FROM trafico_skill_mapeo WHERE campana = ? AND (sede IS NULL OR sede = '')").all(campana).map((r) => r.skillName));
}

// ── Fase A30 (20/11/2026): HUECOS del MOBILIZE real ──
// Autorización escrita del usuario (20/11/2026, CLAUDE.md): un administrador puede llenar a mano, UNA
// vez por pestaña, SOLO estos meses y pestañas del real, y SOLO si la pestaña no tiene ninguna fila en
// ese mes (se revisa antes de consultar y otra vez justo antes de escribir). LISTA CERRADA: ampliarla
// es una autorización nueva por escrito. Nov/2025–jun/2026: Wolkvox los rechaza («Validate dates entered»).
// Fase A32 (autorización escrita del usuario, 21/11/2026): + no_conectadas (cdr_5) de julio de 2026.
const HUECOS_REAL = Object.freeze({ '2026-07': Object.freeze(['flujo', 'flujo_hora', 'cdr', 'no_conectadas', 'abandonadas']) });
// Pestaña -> tabla (y filtro) donde se mira si el real ya tiene datos de ese mes.
const TABLA_HUECO = Object.freeze({
  flujo: { tabla: 'calidad_nivel_servicio_diario', extra: '' },
  flujo_hora: { tabla: 'flujo_hora', extra: '' },
  cdr: { tabla: 'tipificaciones', extra: " AND canal = 'LLAMADAS'" },
  abandonadas: { tabla: 'llamadas_abandonadas', extra: '' },
  no_conectadas: { tabla: 'llamadas_no_conectadas', extra: '' }, // Fase A32
});
function huecoPermitido(mes, modulo) {
  return typeof mes === 'string' && Object.prototype.hasOwnProperty.call(HUECOS_REAL, mes) && HUECOS_REAL[mes].includes(modulo);
}
// Filas que el MOBILIZE real YA tiene en esa pestaña y mes (0 = hueco). Lanza si no es de la lista.
function filasEnHueco(db, mes, modulo) {
  if (!huecoPermitido(mes, modulo)) throw new Error('Hueco no permitido');
  const t = TABLA_HUECO[modulo];
  const hasta = mes + '-31';
  return db.prepare('SELECT COUNT(*) n FROM ' + t.tabla + ' WHERE campana = ? AND substr(fecha, 1, 10) BETWEEN ? AND ?' + t.extra).get(CAMPANA_REAL, mes + '-01', hasta).n;
}
// ¿El Flujo del real en ese mes tiene alguna fila que NO vino de la consulta automática? (carga manual)
function flujoConCargaManual(db, mes, archivoApi) {
  return db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND substr(fecha, 1, 7) = ? AND COALESCE(archivoNombre, '') <> ?").get(CAMPANA_REAL, mes, archivoApi).n > 0;
}

// ── Backfill de meses anteriores al corte (autorización escrita del usuario, 14/12/2026) ──
// LISTA CERRADA: solo «Ejecutar ahora» de un administrador, solo estos meses y módulos, y SOLO las pestañas que no
// tienen ninguna fila de ese mes al empezar (y sin filas cargadas a mano justo antes de escribir). Nunca reemplaza ni
// modifica una carga manual. Ampliarla = autorización nueva por escrito. Junio de 2026 de ORLANT: Wolkvox lo rechaza
// («Validate dates entered», sondeo del 14/12); julio de Aurora respondió 200 (sondeo del 14/12).
const BACKFILL = Object.freeze({
  orlant_real: Object.freeze({ '2026-07': Object.freeze(['flujo', 'cdr', 'no_conectadas', 'whatsapp_nivel', 'whatsapp', 'ocupacion', 'ocupacion_whatsapp']) }),
  aurora_real: Object.freeze({ '2026-07': Object.freeze(['flujo', 'cdr', 'whatsapp_nivel', 'whatsapp']) }),
  infondo_real: _historico(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']),
  bivett_real: _historico(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']),
});
// Infondo y Clínica Bivett (21/12/2026): su histórico, solo Flujo y CDR, mes por mes y solo si el mes está vacío.
function _historico(meses) {
  const o = {};
  for (const m of meses) o[m] = Object.freeze(['flujo', 'cdr']);
  return Object.freeze(o);
}
// La salida de esos mismos meses (28/12/2026, autorización escrita del usuario): cuando se cargaron, la salida se descartaba. LISTA CERRADA: su cdr_1 se
// puede volver a pedir solo si todas sus llamadas vinieron de la API y todavía no hay ninguna de salida. Una carga manual nunca se toca.
const RECARGA_SALIDA = Object.freeze({ infondo_real: Object.freeze(Object.keys(BACKFILL.infondo_real)), bivett_real: Object.freeze(Object.keys(BACKFILL.bivett_real)) });
function faltaSalida(db, dest, mes) {
  const d = destino(dest);
  if (!Object.prototype.hasOwnProperty.call(RECARGA_SALIDA, d.clave) || !RECARGA_SALIDA[d.clave].includes(mes)) return false;
  const r = db.prepare("SELECT COUNT(*) n, SUM(COALESCE(tipoInteraccion, '') = 'outbound_ma') salida, SUM(COALESCE(archivoNombre, '') NOT LIKE 'API Wolkvox%') manual FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND substr(fecha, 1, 7) = ?").get(d.campana, mes);
  return r.n > 0 && !r.salida && !r.manual;
}
// Pestaña -> tablas donde se mira si la campaña ya tiene datos de ese mes (columna de fecha y filtro).
const _T = (tabla, col, extra) => Object.freeze({ tabla, col: col || 'fecha', extra: extra || '' });
const TABLAS_BACKFILL = Object.freeze({
  flujo: [_T('calidad_nivel_servicio_diario')],
  cdr: [_T('tipificaciones', 'fecha', " AND canal = 'LLAMADAS'")],
  no_conectadas: [_T('llamadas_no_conectadas')],
  whatsapp_nivel: [_T('whatsapp_tiempos')],
  whatsapp: [_T('trafico_whatsapp', 'fechaInicio'), _T('tipificaciones', 'fecha', " AND canal = 'WHATSAPP'")],
  ocupacion: [_T('wolkvox_ocupacion')],
  ocupacion_whatsapp: [_T('wolkvox_ocupacion_chats', 'cierre')],
});
function _backfillDe(dest) { try { return BACKFILL[destino(dest).clave] || null; } catch (e) { return null; } }
// ¿Ese mes (y ese módulo, si se da) está en la lista de backfill del destino?
function backfillPermitido(dest, mes, modulo) {
  const m = _backfillDe(dest);
  return !!(m && typeof mes === 'string' && Object.prototype.hasOwnProperty.call(m, mes) && (modulo === undefined || m[mes].includes(modulo)));
}
function modulosBackfill(dest, mes) { return backfillPermitido(dest, mes) ? _backfillDe(dest)[mes].slice() : []; }
// Filas que la campaña YA tiene de ese mes en las tablas de esa pestaña (0 = vacía). `soloManual`: solo las que no
// escribió la API (para volver a mirar justo antes de escribir, sin contar lo que esta misma corrida ya trajo).
function filasEnBackfill(db, dest, mes, modulo, o) {
  if (!backfillPermitido(dest, mes) || !Object.prototype.hasOwnProperty.call(TABLAS_BACKFILL, modulo)) throw new Error('Backfill no permitido');
  const d = destino(dest);
  const manual = o && o.soloManual ? " AND COALESCE(archivoNombre, '') NOT LIKE 'API Wolkvox%'" : '';
  let n = 0;
  for (const t of TABLAS_BACKFILL[modulo]) {
    try {
      n += db.prepare('SELECT COUNT(*) n FROM ' + t.tabla + ' WHERE campana = ? AND substr(' + t.col + ', 1, 7) = ?' + t.extra + manual).get(d.campana, mes).n;
    } catch (e) {
      if (!/no such table/i.test(String(e && e.message))) throw e; // una tabla que aún no existe = vacía
    }
  }
  return n;
}
// ¿El Flujo de esa campaña y mes tiene filas que no vinieron de la API? (para no tocar el AHT de una carga manual)
function flujoManualEn(db, campana, mes) {
  return db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND substr(fecha, 1, 7) = ? AND COALESCE(archivoNombre, '') NOT LIKE 'API Wolkvox%'").get(campana, mes).n > 0;
}

// Recuperar una cola (autorización escrita del usuario, 29/12/2026): los días en que «PACIENTES PARTICULARES» (4324) llegó y no se guardó su Tráfico ni su
// Nivel de servicio. Lista CERRADA; 7 consultas (un skill_1 por día y un skill_10). Otro rango, otra cola u otra campaña = autorización nueva.
// + (segunda autorización escrita, el mismo día) julio de 2026 de Vestibular y Tinnitus, por sus códigos 4346 y 4345: 24 consultas, un skill_1 por cada uno de
// los 23 días con chats de esas colas y un skill_10. Va por pasos: primero un solo día, que tiene que parecerse a la Tipificación.
const RECUPERAR_COLA = Object.freeze({ orlant_real: Object.freeze({
  particulares: Object.freeze({ mes: '2026-12', desde: '2026-12-23', hasta: '2026-12-28', maxConsultas: 7 }),
  julio: Object.freeze({ mes: '2026-07', desde: '2026-07-01', hasta: '2026-07-31', maxConsultas: 24, maxDias: 23, diaPrueba: '2026-07-16' }),
}) });
module.exports = { RECUPERAR_COLA, CAMPANA_INFONDO, CAMPANA_BIVETT, CAMPANA_MOLANO, BACKFILL, RECARGA_SALIDA, faltaSalida, TABLAS_BACKFILL, backfillPermitido, modulosBackfill, filasEnBackfill, flujoManualEn, CAMPANA_HLM_CASTILLA, CAMPANA_HLM_SEDE33, DESDE_MES_HLM_REAL, SEDES_HLM, CAMPANA_AURORA, DESDE_MES_AURORA_REAL, DESDE_MES_ORLANT, CAMPANA_ORLANT, FILTROS_ORLANT, skillFlujoOrlant, colaTraficoWaOrlant, colaNivelWaOrlant, skillFlujoAurora, colaNivelWaAurora, DESTINOS, CAMPANAS_PERMITIDAS, flujoEnLista, CAMPANA_REPLICA_ORLANT, CAMPANA_REPLICA_AURORA, FILTROS_AURORA, CAMPANA_REAL, DESDE_MES_REAL, destino, operacionDe, moduloPermitido, destinoInterno, destinoAuto, recortarPlan, campanaLista, skillsMapeadas, HUECOS_REAL, huecoPermitido, filasEnHueco, flujoConCargaManual };
