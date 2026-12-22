// scripts/gestion-humana/th-festivo-chiquinquira.js — pedido del usuario (22/12/2026): el festivo nuevo de la Virgen de Chiquinquirá,
// 13/07/2026 y 12/07/2027, en el calendario de Talento humano (días hábiles de las vacaciones y de las novedades, y la fecha de regreso).
//
// El calendario es del HTML de Edwin y calcula los festivos por regla. Este va por fecha, igual que en la Malla, porque la Ley 2578 de 2026
// está demandada: si la Corte la tumba, se borran las fechas de aquí y de MALLA_FESTIVOS_DEMANDADOS (public/js/malla-logic.js). La prueba
// compara los dos calendarios, así no se separan. El botón «Quitar» de los festivos de la Malla no cambia este calendario.
//
// Lo aplica scripts/gestion-humana/generar-talento-humano.js. Prueba: server/tests/th-festivo-chiquinquira-22dic.test.js.
'use strict';

const FESTIVO_CHIQUINQUIRA = [
  ['const _fest={};\n', "/* SinCo (22/12/2026): Virgen de Chiquinquirá (Ley 2578 de 2026, demandada). Las mismas fechas de la Malla. */\nconst FEST_DEMANDADOS=['2026-07-13','2027-07-12'];\nconst _fest={};\n"],
  ['  return _fest[y]=new Set(L.map(iso));\n', '  return _fest[y]=new Set(L.map(iso).concat(FEST_DEMANDADOS.filter(f=>f.slice(0,4)===String(y))));\n'],
];

module.exports = { FESTIVO_CHIQUINQUIRA };
