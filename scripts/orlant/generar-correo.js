// scripts/orlant/generar-correo.js — 22/12/2026 (pedido de Edwin). Genera la pantalla de «Gestión correo» de ORLANT
// (public/js/orlant-correo-app.js) desde el HTML de una sola página que hizo Edwin.
//
//   node scripts/orlant/generar-correo.js [ruta del HTML] [raiz del repo]
//
// El HTML trae registros de ejemplo y nombres de personas: vive FUERA del repo (por defecto, en Descargas) y NUNCA se copia ni se
// imprime. De él salen los textos, las reglas y las gráficas. No salen: el menú, elegir perfil y nombre, los ejemplos ni sus
// colores. Lo que comparte con Inasistencia (utilidades, línea de tiempo, filtro de mes) se toma de orlant-inaord-app.js, ya
// adaptado: si cambia allá, hay que volver a correr este generador. Lo que cambia de «Gestión correo» para vivir en el servidor
// está en correo-funciones.js, al lado de este archivo.
//
// También compara las listas de entidades y exámenes del HTML con las de server/orlant-correo-listas.js. Falla si un reemplazo no
// encuentra su texto exacto o si queda algo que no debe quedar (generador-comun.js). Prueba: orlant-correo-pantalla-22dic.
'use strict';
const fs = require('fs');
const path = require('path');
const repo = process.argv[3] || path.join(__dirname, '..', '..');
const origen = process.argv[2] || path.join(process.env.USERPROFILE || process.env.HOME || '', 'Downloads', 'Gestion_Inasistencia_y_Ordenamiento3P (1).html');
const html = fs.readFileSync(origen, 'utf8').replace(/\r\n/g, '\n');
const nuestro = fs.readFileSync(path.join(__dirname, 'correo-funciones.js'), 'utf8').replace(/\r\n/g, '\n');
const { falla, una, todas, entre, trozo, funciones, ponerPropias, porcentajes, quitarSinUso, manejadores, revisar } = require('./generador-comun')('generar-correo');

// ── Listas ── las del servidor son las del HTML, menos el valor que era el nombre de una persona (nunca se imprime cuál).
{
  const limpia = (l) => l.map((x) => String(x).normalize('NFC').replace(/\s+/g, ' ').trim());
  const lista = (n) => { const m = new RegExp('const ' + n + '=(\\[.*\\]);').exec(html); if (!m) falla('no encontré ' + n); return limpia(JSON.parse(m[1])); };
  const L = require(path.join(repo, 'server/orlant-correo-listas.js'));
  const ent = lista('CO_ENT'), ex = lista('CO_EX'), menos = ent.filter((x) => !L.ENTIDADES.includes(x));
  if (menos.length !== 1 || L.ENTIDADES.some((x) => !ent.includes(x))) falla(`la lista de entidades cambió: ${menos.length} del HTML no están en el servidor (se esperaba 1)`);
  if (JSON.stringify(ex) !== JSON.stringify(L.EXAMENES)) falla('la lista de exámenes cambió');
}

// ── Pantallas ─────────────────────────────────────────────────────────
let markup = entre(html, '<section id="correoApp" class="hidden">', '<div id="modal"></div>');
const M = (a, b) => { markup = una(markup, a, b); };
// Sin «¿cómo vas a ingresar?», «¿Quién eres?» ni encabezados propios: la ventana ya tiene título y el servidor sabe quién entra.
M(entre(markup, '<section id="correoApp" class="hidden">', '  <div id="coAsesor" class="hidden">'), '');
M(entre(markup, '    <header class="top"><div><div class="tit">Gestión correo · Asesor', '    <main>\n      <div id="coElegir"'), '');
M(entre(markup, '      <div id="coElegir"', '      <div id="coPanelAs" class="hidden">'), '');
M(entre(markup, '    <header class="top"><div><div class="tit">Gestión correo · Supervisor', '    <nav class="tabs" id="coTabs">'), '');
M('</section>', '');
M('<div id="coPanelAs" class="hidden">', '<div id="coPanelAs">');
markup = todas(markup, '<main>', '<div class="main">', 2);
markup = todas(markup, '</main>', '</div>', 2);
M('<nav class="tabs" id="coTabs">', '<nav class="tabs" id="coTabs" aria-label="Secciones del supervisor">');
M('<div id="coForm"></div>', '<div id="coForm" tabindex="-1"></div>');
M('<div class="kpis" id="coKpisAs" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">', '<div class="kpis" id="coKpisAs">');
M('<p class="nota" id="coMiLineaN" style="color:var(--muted);font-size:12px;margin:-6px 0 10px">', '<p class="nota" id="coMiLineaN">');
M('<p class="muted" id="coMisRegN" style="margin:-6px 0 10px;font-size:12px">Últimos 50. Puedes eliminar los de hoy si te equivocaste.', '<p class="nota" id="coMisRegN">');
M('<p class="muted" id="coRegInfo" style="margin:-6px 0 10px;font-size:12px">', '<p class="nota" id="coRegInfo">');
M(entre(markup, '          <span style="flex:1"></span>\n          <button class="btn peligro hidden" id="coBtnEj"', '        </div>\n        <div class="kpis" id="coGKpis">'), '');
// Registros: los mismos filtros que las demás pantallas; en el celular, las fechas y los campos van de a dos.
M(`<div class="card fila" style="padding:12px 16px">\n          <div class="f" style="min-width:230px">Mes<div id="coRMesBox">`, `<div class="card fila filtros-gr" style="padding:12px 16px">\n          <div class="f" style="min-width:230px">Mes<div id="coRMesBox">`);
M('<label class="f">Desde<', '<label class="f co-medio">Desde<'); M('<label class="f">Hasta<', '<label class="f co-medio">Hasta<');
M('<button class="act" data-g="d" onclick="coGran(\'d\')">', '<button class="act" data-g="d" aria-pressed="true" onclick="coGran(\'d\')">');
M('<button data-g="s"', '<button data-g="s" aria-pressed="false"'); M('<button data-g="m"', '<button data-g="m" aria-pressed="false"');
markup = `<div class="ina-app">
<div class="vacio" id="coCargando" role="status">Cargando…</div>
${markup.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/\n\s*\n/g, '\n').trim()}
<div id="dlg"></div>
<div id="toast" role="status"></div>
<div id="tip" aria-hidden="true"></div>
</div>`;

// ── Lógica ────────────────────────────────────────────────────────────
// Lo compartido, de la app de Inasistencia, con los manejadores como en el HTML (al final se vuelven a pasar todos juntos).
const base = fs.readFileSync(path.join(repo, 'public/js/orlant-inaord-app.js'), 'utf8').replace(/\r\n/g, '\n')
  .replace(/ data-on(click|change|input|keydown)="([^"]*)"/g, (t, ev, c) => ` on${ev}="${c.replace(/\bIOapp\./g, '')}"`);
const linea = (ini) => { const l = base.split('\n').filter((x) => x.startsWith(ini)); if (l.length !== 1) falla(`«${ini}» aparece ${l.length} veces en orlant-inaord-app.js`); return l[0]; };
const deBase = (...n) => n.map((x) => trozo(base, x)).join('\n');
const compartido = [
  '/* ---------- Utilidades ---------- */',
  ...['const $ = ', 'const esc = ', 'const p2 = '].map(linea), deBase('isoLocal', 'verFecha'), linea('let tt; function toast('), linea('const confirmar='),
  'const pedirTexto=(titulo,valor,{mensaje,ok})=>dialogo({titulo,input:valor,mensaje:esc(mensaje),ok});',
  deBase('marcarPestana', 'tecla', 'ubicarListas'),
  '/* ---------- Gráficas ---------- */',
  ...['const PAL=', 'const OTRO='].map(linea), "const G_LIN=PAL[0]; // correos",
  deBase('kpiH', 'tipShow'), ...['const MESES_L=', 'const mesLargo=', 'const dm=', 'const MESES=', 'const mesTxt=', 'const pct=', 'const fmt=', 'const anchoDe=', 'const vacioG='].map(linea),
  deBase('escala', 'leyenda'), 'const leyendaRef=t=>`<div class="leyenda"><span><i class="ref"></i>${t}</span></div>`;', deBase('lineaSVG'),
  '/* ---------- Filtro de mes ---------- */', deBase('coMF', 'coMFReset', 'coMFTexto', 'coMFCorto', 'coMFPintar', 'coMFToggle', 'coMFCerrar', 'coFinMes', 'coDiasPeriodo'),
].join('\n');

let js = entre(html, '/* ---------- Gestiones de correo: línea de tiempo ---------- */', '\n/* ---------- arranque ---------- */');
const L = (a, b) => { js = una(js, a, b); };
const quitar = (n) => { js = js.replace(trozo(js, n) + '\n', () => ''); };
// El filtro de mes y las utilidades vienen de lo compartido; perfiles, nombres y guardado local no pasan.
['coMF', 'coMFReset', 'coMFTexto', 'coMFCorto', 'coMFPintar', 'coMFToggle', 'coMFCerrar', 'coFinMes', 'coDiasPeriodo',
  'coGuardar', 'coAbrir', 'coVer', 'coSalir', 'coIr', 'coElegirAsesor', 'coEntrar', 'coPanelAsesor', 'coAgentesOtros', 'coCrearAs', 'coRenombrarAs'].forEach(quitar);
L("/* Filtro de mes reutilizable en Gestión correo: g = Gestiones y r = Registros (supervisor), as = perfil del asesor.\n   Arranca en el mes actual; se pueden marcar otros meses o todos (sel = null). */\nconst CO_MF={}, CO_MF_BOX={g:'coMesBox',r:'coRMesBox',as:'coAMesBox',ag:'agMesBox'};",
  "/* Filtro de mes: g = Gestiones y r = Registros (supervisor), as = perfil del asesor. Arranca en el mes actual; sel = null son todos. */\nconst CO_MF={}, CO_MF_BOX={g:'coMesBox',r:'coRMesBox',as:'coAMesBox'};");
L("document.addEventListener('click',e=>{ const box=e.target.closest('.coms');", "ROOT.addEventListener('click',e=>{ const box=e.target.closest('.coms');");
L(entre(js, "addEventListener('resize',", 'const coCampo='), `let rzT; addEventListener('resize',()=>{ clearTimeout(rzT); rzT=setTimeout(()=>{ if(!ABIERTO()) return; if(VISTA==='asesor') coPintarMios(); else if(VISTA==='supervisor') coPintarGestiones(); },220); });
ROOT.addEventListener('mousemove',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(el) tipShow(e,el.dataset.tip); else $('tip').classList.remove('on'); });
ROOT.addEventListener('keydown',tecla);
ROOT.addEventListener('click',ubicarListas);
`);
L('// campos configurables\nconst coBusq={};\n', '');
L('// nombres de agentes de los otros sistemas, para activarlos sin volver a escribirlos\n', '');
L('// color fijo por asesor (según su volumen total), para que no cambie al filtrar\n', '');
L("// En Registros: elegir meses reemplaza el rango Desde/Hasta, y escribir un rango pasa el mes a \"Todos los meses\" (igual que en Gráficas)", '// En Registros, elegir meses reemplaza el rango Desde/Hasta, y escribir un rango pasa el mes a «Todos los meses».');
{ // las funciones de correo-funciones.js y la sección «Plataforma»
  const r = ponerPropias(js, nuestro, 'correo-funciones.js');
  js = r.js + '\n\n/* ---------- Plataforma ---------- */\n' + r.nuevas.join('\n');
}
js = entre(nuestro, '//# ESTADO\n', '\n//# FUNCIONES').slice('//# ESTADO\n'.length) + '\n\n' + compartido + '\n\n' + js;
L("${n===1?'gestión':'gestiones'}", "${n===1?'correo':'correos'}");
// Tablas
js = todas(js, '<div class="muted" style="font-size:12px">${r.fecha.slice(11,19)}</div>', '<br><small class="muted">${r.fecha.slice(11,19)}</small>', 1);
L("<button class=\"btn sm peligro\" style=\"margin-top:6px\" onclick=\"coBorrarReg('${r.id}')\">Eliminar</button>", "<br><button class=\"btn sm peligro\" aria-label=\"Eliminar el registro de las ${r.fecha.slice(11,16)}\" onclick=\"coBorrarReg('${r.id}')\">Eliminar</button>");
L("<td><button class=\"btn sm peligro\" onclick=\"coBorrarReg('${r.id}')\">Eliminar</button></td>", "<td><button class=\"btn sm peligro\" aria-label=\"Eliminar el registro del ${verFecha(r.fecha)} a las ${r.fecha.slice(11,16)}\" onclick=\"coBorrarReg('${r.id}')\">Eliminar</button></td>");
L('<th>Observación</th><th></th></tr>', '<th>Observación</th><th><span class="sr">Acciones</span></th></tr>');
L('<div class="tw" style="max-height:260px">', '<div class="tw co-top">');
L("<th>${esc(tit.replace('Correos por ',''))}</th>", "<th>${esc(tit.replace('Correos por ','').replace(/^./,x=>x.toUpperCase()))}</th>");
// «1 registro», no «1 registros»
L("`${fmt(l.length)} registros`;", "`${fmt(l.length)} ${l.length===1?'registro':'registros'}`;");
// Excel: SheetJS se carga solo cuando hace falta.
L("function coExportar(){ const l=coFiltrados(); if(!l.length) return toast('No hay registros para exportar');", "async function coExportar(){ const l=coFiltrados(); if(!l.length) return toast('No hay registros para exportar');\n  try{ await API.excel(); }catch(e){ return toast(e.message); }");
js = js.split('document.querySelectorAll(').join('ROOT.querySelectorAll(').split('document.querySelector(').join('ROOT.querySelector(');
js = quitarSinUso(porcentajes(js), markup, [], ['iniciar', 'alMostrar', 'apagar']);
js = js.replace(/\n{3,}/g, '\n\n').trim();

const nombres = [...funciones('\n' + js)];
({ markup, js } = manejadores(markup, js, 'COapp', nombres));
revisar(repo, markup, js, { prohibido: /indexedDB|localStorage|sessionStorage|CO_DB|CO_EJ|CO_ENT|CO_EX|[Ee]jemplos|coSembrar|\bej:|Edwin/g, sinEstilo: ['coms', 'coVal'] });

const app = `// orlant-correo-app.js — «Gestión correo» de ORLANT (el HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-correo.js: no editar a mano. Las reglas, los textos y las gráficas son los del HTML; lo que
// guardaba el navegador va a /api/orlant/correo (objeto API, orlant-correo.js) y la vista (supervisor o asesora) la decide el
// servidor. Corre dentro de un Shadow DOM (ROOT) con los estilos de css/orlant-gestion-app.css. Los manejadores van en
// data-on…="COapp.<función>(…)" (js/acciones.js).
/* eslint-disable */
var CORREO_MARKUP = ${JSON.stringify(markup)};

function correoCrearApp(ROOT, API, ABIERTO){
${js}

const COapp = { ${nombres.join(', ')} };
if (typeof window !== 'undefined') window.COapp = COapp;
return { iniciar: iniciar, alMostrar: alMostrar, apagar: apagar, vista: function(){ return VISTA; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CORREO_MARKUP: CORREO_MARKUP, correoCrearApp: correoCrearApp };
`;
fs.writeFileSync(path.join(repo, 'public/js/orlant-correo-app.js'), app);
console.log('pantallas', markup.length, 'lógica', js.length, 'funciones', nombres.length);
