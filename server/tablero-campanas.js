// tablero-campanas.js — El tablero nuevo, por campaña (21/12/2026, docs/plan-campanas-api.md §6): qué skills y colas cuentan
// en cada una. El tablero es uno solo (server/orlant-nuevo.js y public/js/orlant-nuevo*.js); una campaña nueva es una ficha
// aquí y otra en ON_CAMPANAS (public/js/orlant-nuevo-logic.js: nombre, logo, secciones, metas, líneas). Lista CERRADA: una
// campaña sin ficha no tiene ruta y pedir sus datos es un error, nunca se calcula con las reglas de otra.
// Hoy: ORLANT (completo); desde el 21/12/2026, Infondo y Clínica Bivett (básico: solo llamadas de entrada); y Clínica Aurora, en piloto.
'use strict';
const { skillFlujoOrlant, CAMPANA_ORLANT, CAMPANA_INFONDO, CAMPANA_BIVETT, CAMPANA_AURORA } = require('./wolkvox-destinos');

const _norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

// Tablero básico (pedido del usuario, 21/12/2026): llamadas de entrada con los indicadores de Hospital La María. Cuenta solo el
// skill «LINEA DE ENTRADA» de la campaña. No trae salida, WhatsApp ni asesores. Quién lo ve: routes/orlant-nuevo.js, puedeVer.
const fichaBasica = (ruta, nombre) => Object.freeze({ ruta, nombre, basico: true, skillEntrada: (s) => _norm(s) === 'LINEA DE ENTRADA' });

const CAMPANAS = Object.freeze({
  [CAMPANA_ORLANT]: Object.freeze({
    ruta: '/orlant/nuevo', // la misma de su ficha en el navegador
    nombre: 'ORLANT',
    // Los 3 skills de entrada de llamadas (3P, General y Régimen especiales), como Tráfico de llamadas (Fase E7).
    skillEntrada: skillFlujoOrlant,
    // Colas de WhatsApp de ENTRADA (como el HTML): dicen WHATSAPP y no son Confirmaciones ni la salida («WHATSAPP DE SALIDA»).
    colaEntrada(cola) {
      const n = _norm(cola);
      return n.includes('WHATSAPP') && !n.includes('CONFIRMACION') && !n.includes('SALIDA');
    },
    // La misma cola llega con dos nombres: skill_1 y skill_10 (Tráfico y tiempos) dicen «WHATSAPP ORLANT 3P»; la Tipificación
    // (tabla «Skills de WhatsApp») dice «WHATSAPP 3P». Sin igualarlos, los motivos, las agendas, los asesores, el TMO y los
    // chats al mismo tiempo dejaban por fuera 3P y General, casi todos los chats (revisión final, 10/12/2026).
    claveCola: (cola) => _norm(cola).replace(/\bORLANT\b/g, ' ').replace(/\s+/g, ' ').trim(),
    // Códigos del CDR que cuentan como agenda (tasa de agenda del HTML de Edwin).
    agendaCodigos: Object.freeze(['AGENDADA_INCONEXION', 'AGENDADA_INCONEXION_2', 'AGENDA_NUTRICION']),
  }),
  [CAMPANA_INFONDO]: fichaBasica('/infondo/nuevo', 'Infondo'),
  [CAMPANA_BIVETT]: fichaBasica('/bivett/nuevo', 'Clínica Bivett'),
  // Clínica Aurora, piloto (OK del usuario, 22/12/2026, docs/plan-aurora-nuevo.md), por partes. Hoy, las llamadas y, desde el 23/12,
  // WhatsApp, la salida y Calidad; las demás secciones leen las rutas de su tablero de siempre. `soloAdmin`: solo el administrador completo, con el botón «Nuevo» de su tablero de siempre, que sigue igual
  // para todos. Cuenta las mismas filas que ese tablero: todo el Flujo de llamadas y todas las colas del Tráfico de WhatsApp (`whatsapp`),
  // y la salida por mes con la regla de Aurora (`salidaMensual`, salida-cdr.js). `claveCola`: una cola se llama igual en el Tráfico y en los tiempos.
  [CAMPANA_AURORA]: Object.freeze({ ruta: '/aurora/nuevo', nombre: 'Clínica Aurora', basico: true, soloAdmin: true, comoSiempre: true, whatsapp: true, salidaMensual: true, skillEntrada: () => true, claveCola: _norm }),
});

const tiene = (campana) => Object.prototype.hasOwnProperty.call(CAMPANAS, campana);
function ficha(campana) {
  if (!tiene(campana)) throw new Error('Esta campaña no tiene el tablero nuevo');
  return CAMPANAS[campana];
}

module.exports = { CAMPANAS, tiene, ficha };
