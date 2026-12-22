// scripts/gestion-humana/generar-talento-humano.js — Fase GH1 (pedido de Edwin, reunión 23/11/2026).
// Genera «Talento humano» (la app de Gestión humana de la «Plataforma InConexion» de Edwin) para
// abrirla DENTRO de SinCo, con su visual tal cual:
//   public/gestion-humana/talento-humano.html   (marcado de Edwin)
//   public/gestion-humana/talento-humano.css    (su hoja)
//   public/gestion-humana/talento-humano-app.js (su lógica)
// desde el HTML original, que vive FUERA del repo o en docs/gestion-humana/ (ignorado por git):
// su otra mitad, el Inventario, trae datos reales (plantilla SEED_RAW). De ese HTML solo se toma la
// app de Gestión humana (`app-gh`), que no trae personas reales; el Inventario NUNCA se lee aquí.
//
//   node scripts/gestion-humana/generar-talento-humano.js <ruta del HTML de Edwin> <raíz del repo>
//
// Cambios (y nada más; las fórmulas y pantallas de Edwin no se tocan):
//   - sin su «inicio» ni el aviso de «vista previa» (SinCo pone el menú y la barra);
//   - sin SheetJS embebido: usa el de SinCo (js/vendor/xlsx-0.20.3.full.min.js);
//   - SIN datos de prueba: los generadores (empleados, vacaciones y novedades, ausentismo e
//     indicadores de impacto «ficticios») quedan vacíos y salen los botones «Cargar datos de prueba»;
//   - «⌂ Menú principal» cierra la ventana y vuelve al menú de SinCo.
//   - GH2: todo localStorage pasa a GH_STORE (public/gestion-humana/talento-humano-api.js, a mano), que
//     guarda en el servidor (/api/gh/estado); las marcas internas de la app siguen en el navegador.
//   - GH3: los soportes adjuntos (su IndexedDB `IDB`) pasan por ghArchivos (mismo archivo a mano): a S3
//     privado por /api/gh/archivos cuando está encendido; si no, siguen en el navegador como antes.
//   - GH6: salario (> 0) y sede obligatorios con aviso claro en el campo; gráficas y listas que no
//     fallan con registros viejos sin salario o sede.
//   - 16/12/2026 (Edwin): «Registrar evento» de Costos de ausentismo busca la persona en los empleados
//     creados, por nombre o por cédula (th-ausentismo-empleados.js).
//   - 17/12/2026: «Importar Excel» en Empleados, con vista previa (th-importar-empleados.js).
//   - 18/12/2026: «Indicadores de impacto» desde las fichas; 🌱 solo para lo que falta (th-indicadores-impacto.js).
// Corre en un iframe del mismo origen (sus 135 onclick en línea llaman funciones globales: en un
// Shadow DOM habría que reescribirlos). Falla si un reemplazo no encuentra su texto exacto (el HTML
// cambió): revisar el reemplazo antes de forzarlo. No imprime datos, solo tamaños.
// Prueba guardiana: server/tests/faseGH1-talento-humano.test.js.
'use strict';
const fs = require('fs');
const path = require('path');
const [, , origen, repo] = process.argv;
if (!origen || !repo) { console.error('uso: node generar-talento-humano.js <HTML de Edwin> <raíz del repo>'); process.exit(1); }
const html = fs.readFileSync(origen, 'utf8');

function una(s, a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`"${a.slice(0, 60)}" aparece ${n} veces`);
  return s.replace(a, () => b);
}
// Reemplaza desde `ini` (incluido) hasta `fin` (excluido); los dos deben aparecer una sola vez.
function tramo(s, ini, fin, nuevo) {
  const a = s.indexOf(ini), b = s.indexOf(fin);
  if (a < 0 || s.indexOf(ini, a + 1) >= 0) throw new Error(`inicio "${ini.slice(0, 60)}" no aparece una sola vez`);
  if (b < 0 || s.indexOf(fin, b + 1) >= 0) throw new Error(`fin "${fin.slice(0, 60)}" no aparece una sola vez`);
  if (b <= a) throw new Error(`fin antes del inicio: "${ini.slice(0, 40)}"`);
  return s.slice(0, a) + nuevo + s.slice(b);
}
function entre(s, a, b) {
  const i = s.indexOf(a); if (i < 0) throw new Error(`no encontré "${a.slice(0, 50)}"`);
  const j = s.indexOf(b, i + a.length); if (j < 0) throw new Error(`no encontré "${b.slice(0, 50)}"`);
  return s.slice(i + a.length, j);
}

// ── Solo la app de Gestión humana (`app-gh`); el inventario (`app-inv`, con datos reales) no se lee ──
const marca = '<script type="application/json" id="app-gh">';
const iApp = html.indexOf(marca);
if (iApp < 0) throw new Error('no encontré la app de Gestión humana (app-gh)');
const gh = JSON.parse(html.slice(iApp + marca.length, html.indexOf('</script>', iApp)));

// ── CSS ──
const css = entre(gh, '</script>\n<style>\n', '\n</style>\n</head>');
if (!css.startsWith(':root{\n  color-scheme:dark;')) throw new Error('la hoja no empieza como se esperaba');

// ── Marcado ──
let markup = entre(gh, '</style>\n</head>\n<body>\n', '\n\n<script>\n/* ===================== CATÁLOGOS');
if (!markup.includes('<button class="home-btn" onclick="volverMenu()"')) throw new Error('no encontré «⌂ Menú principal»');
// Fase GH2: los datos ya no quedan en el navegador (los soportes adjuntos sí, hasta GH3).
markup = una(markup, 'Los datos se guardan en este navegador. Descarga una copia de respaldo con frecuencia.',
  'Los datos se guardan en la plataforma (SinCo). Descarga una copia de respaldo con frecuencia.');

// Pedido de Edwin (09/12/2026): el logo oficial de InConexion arriba del menú (en vez del texto «InConexion»), con el
// nombre del módulo en la tipografía de la marca (Quicksand).
markup = una(markup, '<div class="brand"><b>InConexion</b><span>Módulo de Gestión Humana</span></div>',
  '<div class="brand"><img class="brand-logo" src="../img/marca/logo-horizontal-blanco.png" srcset="../img/marca/logo-horizontal-blanco.png 1x, ../img/marca/logo-horizontal-blanco@2x.png 2x" alt="InConexion" width="170" height="34"><span>Módulo de Gestión Humana</span></div>');

// ── Lógica ──
let js = entre(gh, '</defs></svg>\n\n<script>', '</script>\n<script>window.volverMenu=');
// 1) Datos de prueba fuera (Edwin, 23/11: «SIN los datos de prueba»). Las funciones quedan vacías
//    (el arranque las sigue llamando: con la base vacía no siembra nada).
js = tramo(js, '/* ===================== DATOS DE EJEMPLO (ficticios) ===================== */', '\nconst isDemo=',
  '/* SinCo (GH1): sin empleados de ejemplo. */\nfunction demoData(){return []}');
js = tramo(js, '/* ===================== DATOS DE PRUEBA (vacaciones y novedades) ===================== */', '/* ===================== HISTORIAL DEL EMPLEADO',
  '/* SinCo (GH1): sin vacaciones ni novedades de prueba. */\nfunction demoVN(){return {V:[],N:[]}}\n\n');
js = tramo(js, '/* --- datos de prueba --- */\nfunction ausDemo(){', '/* --- registro / edición --- */',
  '/* SinCo (GH1): sin eventos de ausentismo de prueba. */\nfunction ausDemo(){return []}\nfunction ausCargarDemo(){}\nfunction ausQuitarDemo(){}\n');
js = tramo(js, 'function impDemo(){', '\n/* ===================== EMPLEADOS =====================',
  '/* SinCo (GH1): sin indicadores de impacto de prueba. */\nfunction impDemo(){}\n');
// 2) Sin botones para cargar datos de prueba.
js = una(js, '<button class="btn big" style="box-shadow:none" onclick="ausCargarDemo()">🧪 Cargar datos de prueba</button>', '');
js = una(js, '${AUS.some(r=>r.demo&&!r.anulado)?`<button class="btn dan" onclick="ausQuitarDemo()">Quitar datos de prueba</button>`:`<button class="btn" onclick="ausCargarDemo()">🧪 Cargar datos de prueba</button>`}', '');
// 3) Fase GH2: guarda en el servidor. Todo `localStorage.` pasa a GH_STORE (talento-humano-api.js, a
//    mano): las secciones de datos van a /api/gh/estado; las marcas internas siguen en el navegador.
{
  const n = js.split('localStorage.').length - 1;
  if (n !== 22) throw new Error(`localStorage aparece ${n} veces (se esperaban 22): revisar el HTML`);
  js = js.split('localStorage.').join('GH_STORE.');
  if (/localStorage/.test(js)) throw new Error('quedó un localStorage sin pasar a GH_STORE');
}
// 4) Fase GH3: soportes adjuntos. Su objeto IDB (IndexedDB del navegador) queda como IDB_LOCAL y IDB
//    pasa a ser ghArchivos(IDB_LOCAL) (talento-humano-api.js): con S3 encendido, sube y trae del
//    servidor; apagado, sigue en el navegador. Las llamadas IDB.put/get/del de la app no cambian.
js = una(js, 'const IDB={db:null,', 'const IDB_LOCAL={db:null,');
js = una(js, '\nconst MAXF=8*1024*1024;', '\nconst IDB=ghArchivos(IDB_LOCAL);\nconst MAXF=8*1024*1024;');
{
  const a = "toast('No se encontró el archivo en este equipo')";
  if (js.split(a).length - 1 !== 2) throw new Error('texto de archivo no encontrado: revisar el HTML');
  js = js.split(a).join("toast('No se encontró el soporte')");
}
// 5) Fase GH6 (Edwin, 23/11): salario y sede OBLIGATORIOS en la ficha del empleado, con un aviso claro
//    en el campo (la app ya los pedía, pero un salario 0 pasaba y el aviso era «Campo obligatorio»).
//    Y las gráficas no fallan con registros viejos que no los tengan: «Nómina mensual por cargo» con
//    todos los salarios en 0 dividía por 0 (NaN en el SVG), y una sede o cargo guardado como número
//    (importaciones viejas) rompía el orden de las listas (localeCompare de un número).
js = una(js, "F.forEach(f=>{if(f[5]&&!String(e[f[0]]??'').trim())er[f[0]]='Campo obligatorio'});",
  "F.forEach(f=>{if(f[5]&&!String(e[f[0]]??'').trim())er[f[0]]='Campo obligatorio'});\n" +
  "  /* SinCo (GH6): salario y sede obligatorios, con aviso claro. */\n" +
  "  if(!(+e.salario>0))er.salario='El salario es obligatorio: escriba el salario mensual (mayor que 0)';\n" +
  "  if(!String(e.sede??'').trim())er.sede='La sede es obligatoria: elija la sede donde trabaja';");
js = una(js, 'const mx=Math.max(...arr.map(x=>x[1])),W=', 'const mx=Math.max(...arr.map(x=>x[1]))||1/* SinCo (GH6): sin dividir por 0 */,W=');
{
  const a = ".sort((a,b)=>a.localeCompare(b,'es'))";
  if (js.split(a).length - 1 !== 2) throw new Error('orden de listas (uniq/uniqA) no encontrado 2 veces: revisar el HTML');
  js = js.split(a).join(".sort((a,b)=>String(a).localeCompare(String(b),'es'))/* SinCo (GH6) */");
}
for (const k of ['demoData()', 'ausDemo()', 'demoVN()']) {
  const def = js.indexOf('function ' + k.replace('()', '(){return'));
  if (def < 0) throw new Error('quedó sin vaciar ' + k);
}
if (/onclick="ausCargarDemo\(\)"|let seed=7|correo-ejemplo\.com'|DATOS DE EJEMPLO/.test(js)) throw new Error('quedaron datos o botones de prueba');
// 6) Pedido de Edwin (09/12/2026): sin el encabezado «InConexion · Gestión Humana» del Panel (repetía el del menú).
js = una(js, '\n      <div class="eyebrow">InConexion · Gestión Humana</div>', '');
// 7) Pedido de Edwin (16/12/2026): «Registrar evento» de Costos de ausentismo busca en los empleados creados, por nombre
//    o por cédula (ver th-ausentismo-empleados.js).
for (const [antes, despues] of require('./th-ausentismo-empleados').AUSENTISMO_EMPLEADOS) js = una(js, antes, despues);
// 8) Pedido del usuario (17/12/2026): «Fichas incompletas» revisa lo mismo que exige la ficha para guardar, una sola regla
//    (ver th-fichas-incompletas.js).
for (const [antes, despues] of require('./th-fichas-incompletas').FICHAS_INCOMPLETAS) js = una(js, antes, despues);
if (/\bCLAVE\b|CFG\.clave/.test(js)) throw new Error('quedó la segunda lista de campos de la ficha');
// 9) Pedido del usuario (17/12/2026): «Importar Excel» en Empleados, con vista previa (ver th-importar-empleados.js).
const { IMPORTX, IMPORTAR_EMPLEADOS, CSS_IMPORTAR } = require('./th-importar-empleados');
js = tramo(js, ...IMPORTX);
for (const [antes, despues] of IMPORTAR_EMPLEADOS) js = una(js, antes, despues);
// 10) Pedido del usuario (18/12/2026): los «Indicadores de impacto» se calculan solos desde las fichas; 🌱 manda (ver
//     th-indicadores-impacto.js).
for (const [antes, despues] of require('./th-indicadores-impacto').INDICADORES_IMPACTO) js = una(js, antes, despues);
// 11) Pedido del usuario (22/12/2026): el festivo de la Virgen de Chiquinquirá (ver th-festivo-chiquinquira.js).
for (const [antes, despues] of require('./th-festivo-chiquinquira').FESTIVO_CHIQUINQUIRA) js = una(js, antes, despues);

// ── Página (dentro de SinCo, en un iframe del mismo origen) ──
const pagina = `<!DOCTYPE html>
<html lang="es">
<head>
<!-- GENERADO por scripts/gestion-humana/generar-talento-humano.js desde el HTML de Edwin. No editar a mano. -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Talento humano · InConexion</title>
<link rel="stylesheet" href="talento-humano.css">
</head>
<body>
${markup}

<script src="../js/vendor/xlsx-0.20.3.full.min.js" integrity="sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT"></script>
<!-- Fase GH2: lee los datos del servidor y después carga talento-humano-app.js -->
<script src="talento-humano-api.js"></script>
</body>
</html>
`;
const app = `// talento-humano-app.js — GENERADO por scripts/gestion-humana/generar-talento-humano.js (Fase GH1)
// desde la app de Gestión humana de Edwin, sin cambiar sus fórmulas: sin datos de prueba, con el
// SheetJS de SinCo y «⌂ Menú principal» que vuelve al menú de SinCo. No editar a mano.
/* eslint-disable */
// «⌂ Menú principal»: cierra la ventana de SinCo que contiene esta página.
window.volverMenu = function () {
  try { if (window.parent && window.parent !== window && typeof window.parent.talentoHumanoCerrar === 'function') window.parent.talentoHumanoCerrar(); } catch (e) { /* otro origen: nada */ }
};
${js.trim()}
`;
const dir = path.join(repo, 'public', 'gestion-humana');
fs.mkdirSync(dir, { recursive: true });
// 11) Revisión del SGSI, S8 (CSP, 21/12/2026): sin manejadores en línea; los atiende js/acciones.js (ver th-acciones-csp.js).
const conCsp = require('./th-acciones-csp').aplicarCsp(pagina, app);
fs.writeFileSync(path.join(dir, 'talento-humano.html'), conCsp.pagina);
// Auditoría del 24/11 (bajo): en el celular las pestañas medían 41 px y los botones 35 px. Objetivo táctil de
// 44 px en ≤768 px (docs/sistema-de-diseno.md), solo añadido al final de su hoja; el HTML de Edwin no cambia.
const CSS_TACTIL = `
/* SinCo (auditoría 24/11): objetivos táctiles de 44 px en el celular. */
@media (max-width:768px){
  .tabs button,.ptabs button{display:inline-flex;align-items:center;min-height:44px;box-sizing:border-box}
  .btn,.filters input,.filters select,select.btn{min-height:44px;box-sizing:border-box}
  .btn.sm,.btn.ic{min-width:44px;justify-content:center}
}`;
// Pedido de Edwin (09/12/2026): el logo de InConexion y la tipografía de la marca (Quicksand, la misma de SinCo) en el
// nombre del módulo.
const CSS_MARCA = `
/* SinCo (09/12): logo de InConexion y tipografía de la marca. */
@font-face{font-family:'Quicksand';font-style:normal;font-weight:500;font-display:swap;src:url('../fonts/quicksand-latin-500.woff2') format('woff2')}
@font-face{font-family:'Quicksand';font-style:normal;font-weight:700;font-display:swap;src:url('../fonts/quicksand-latin-700.woff2') format('woff2')}
.brand-logo{display:block;width:170px;max-width:100%;height:auto;margin-bottom:8px}
.brand span{font-family:'Quicksand',"Segoe UI",system-ui,sans-serif;font-weight:500;font-size:13px;letter-spacing:.2px}
.foot-aviso{margin:8px 0 0;color:var(--muted)}`;
fs.writeFileSync(path.join(dir, 'talento-humano.css'), css.trim() + '\n' + CSS_TACTIL.trim() + '\n' + CSS_MARCA.trim() + '\n' + CSS_IMPORTAR.trim() + '\n');
fs.writeFileSync(path.join(dir, 'talento-humano-app.js'), conCsp.app);
console.log('css', css.length, 'marcado', markup.length, 'js', app.length);
