// wolkvox-hlm.js — HLM real por API (pedido escrito del usuario, 09/12/2026; docs/plan-hlm-real-api.md): qué skills
// de Wolkvox son de cada sede de Hospital La María. La sede se define por skill_id (4032 = Castilla, 4316 = Sede 33,
// en D.SEDES_HLM). Como skill_1 trae el nombre y la tabla del Flujo guarda el nombre, el nombre de cada skill_id sale
// del mapa id → nombre que anota cada corrida (wolkvox_skills_vistas, operación HLM). Si el nombre empieza por el
// código («4032 - …»), también vale. Solo nombres de skills: ningún dato de pacientes ni teléfonos.
'use strict';

const AG = require('./wolkvox-agentes');

function _codigos(dest, tipo) {
  const s = dest && dest.sedeHlm;
  if (!s) return [];
  return (tipo === 'whatsapp' ? s.codigosWhatsapp : s.codigosLlamadas) || [];
}
function _empiezaPorCodigo(nombre, codigos) {
  const n = AG.norm(nombre);
  return codigos.some((c) => n === c || new RegExp('^' + c + '(\\D|$)').test(n));
}

// Set de nombres NORMALIZADOS de las skills de la sede (tipo 'llamadas' | 'whatsapp'), con los nombres que se ven en
// esta corrida (`vistos`) y los del mapa id → nombre de la operación. Sin códigos, un Set vacío.
function nombresSkills(db, dest, tipo, vistos) {
  const codigos = _codigos(dest, tipo);
  const out = new Set();
  if (!codigos.length) return out;
  for (const [id, nombre] of AG.mapaSkills(db, dest.operacion)) if (codigos.includes(String(id).trim())) out.add(AG.norm(nombre));
  for (const v of vistos || []) if (_empiezaPorCodigo(v, codigos)) out.add(AG.norm(v));
  return out;
}

// ¿Esta fila cruda de Wolkvox (cdr_1, chat_1, skill_10) es de la sede? Por skill_id si viene; si no, por el nombre.
function filaDeSede(fila, codigos, nombres) {
  if (!fila || typeof fila !== 'object') return false;
  let id, nombre;
  for (const k of Object.keys(fila)) {
    const l = k.toLowerCase();
    if (l === 'skill_id') id = fila[k];
    else if (l === 'skill_name') nombre = fila[k];
  }
  const sid = id == null ? '' : String(id).trim();
  if (sid && sid !== '0') return codigos.includes(sid);
  return nombre != null && String(nombre).trim() !== '' && (nombres.has(AG.norm(nombre)) || _empiezaPorCodigo(nombre, codigos));
}

function hayColasWhatsapp(dest) { return _codigos(dest, 'whatsapp').length > 0; }
const TEXTO_SIN_COLAS_WA = 'sin colas de WhatsApp definidas para la sede (pendiente de Edwin), no se consultó';

module.exports = { nombresSkills, filaDeSede, hayColasWhatsapp, codigos: _codigos, TEXTO_SIN_COLAS_WA };
