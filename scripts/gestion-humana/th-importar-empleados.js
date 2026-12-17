// scripts/gestion-humana/th-importar-empleados.js — pedido del usuario (17/12/2026): el botón «Importar Excel» en Talento
// humano › Empleados, con vista previa obligatoria (nuevos, ya existen, rechazados y por qué).
//
// Por qué: el HTML de Edwin trae importX, pero ningún botón la llamaba («Importar desde Excel» del Panel vacío llevaba a Copias
// de seguridad, que no importa). Y guardaba al elegir el archivo: sobrescribía las fichas existentes, dejaba un texto en los
// soportes del retiro, leía 31/02 como 3 de marzo y «1.600.000,00» como 160 millones. Se reemplaza entera por
// th-importar-empleados.app.js, que usa las reglas de la ficha (validate) y las listas de Administrativo.
//
// Quién la ve: quien entra a Talento humano, que el servidor limita al administrador completo y a GESTION_HUMANA (gh-estado.js).
// Lo aplica scripts/gestion-humana/generar-talento-humano.js. Prueba: server/tests/th-importar-empleados-17dic.test.js.
'use strict';
const fs = require('fs');
const path = require('path');

// [inicio (incluido), fin (excluido), lo nuevo]
const IMPORTX = ['function importX(file){', 'const serial=s=>',
  fs.readFileSync(path.join(__dirname, 'th-importar-empleados.app.js'), 'utf8').replace(/\r\n/g, '\n')];

const IMPORTAR_EMPLEADOS = [
  ['<div style="display:flex;gap:8px"><button class="btn" onclick="exportXlsx(true)">⬇ Exportar vista</button>',
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" onclick="openImpX()">⬆ Importar Excel</button><button class="btn" onclick="exportXlsx(true)">⬇ Exportar vista</button>'],
  ["onclick=\"go('datos')\">Importar desde Excel</button>", 'onclick="openImpX()">Importar desde Excel</button>'],
  ["else{['ovRet','ovVac',", "else{['ovImpX','ovRet','ovVac',"],
];

const CSS_IMPORTAR = `
/* SinCo (17/12): importar empleados desde Excel. */
.impx-av{font-size:12.5px;color:#f6c38f}td.impx-av{min-width:230px}
.impx-ch{font-size:12.5px;min-width:230px}.impx-ch small{color:var(--muted);font-size:11px}
th .chk{text-transform:none;letter-spacing:0;font-size:12px;padding:0}
.impx-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (max-width:768px){#ovImpX .chk{min-height:44px}#ovImpX .mf{flex-wrap:wrap}}`;

module.exports = { IMPORTX, IMPORTAR_EMPLEADOS, CSS_IMPORTAR };
