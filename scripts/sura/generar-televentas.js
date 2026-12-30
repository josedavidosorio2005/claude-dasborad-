// scripts/sura/generar-televentas.js — Fase 215. Genera el tablero Televentas
// de SURA (public/js/sura-televentas-app.js y public/css/sura-televentas-app.css)
// desde el HTML de una sola pagina que hizo Edwin (seguimiento_ventas_offline.html),
// que vive FUERA del repo porque trae datos reales embebidos.
//
//   node scripts/sura/generar-televentas.js <ruta del HTML de Edwin> <raiz del repo>
//
// Nunca copia SheetJS (la plataforma ya trae js/vendor/xlsx-0.20.3) ni las
// constantes SEED* (datos reales); cambia IndexedDB por la API y corre la
// logica en un Shadow DOM. Falla si un reemplazo no encuentra su texto exacto
// (el HTML cambio): revisar el reemplazo antes de forzarlo. No imprime datos,
// solo tamanos. Prueba guardiana: server/tests/fase215-sura-televentas.test.js.
'use strict';
const fs = require('fs');
const path = require('path');
const [, , origen, repo] = process.argv;
const html = fs.readFileSync(origen, 'utf8');

function una(s, a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`"${a.slice(0, 60)}" aparece ${n} veces`);
  return s.replace(a, () => b);
}
function todas(s, a, b, min = 1) {
  const n = s.split(a).length - 1;
  if (n < min) throw new Error(`"${a.slice(0, 60)}" aparece ${n} veces`);
  return s.split(a).join(b);
}

// ── CSS ───────────────────────────────────────────────────────────────────
let css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/^\n/, '');
const lineas = css.split('\n');
// 1) tokens: la primera regla :root{...} (2 lineas) y las 2 de tema oscuro de tokens
const iTok = lineas.findIndex((l) => l.startsWith(':root{--bg:'));
if (iTok !== 0) throw new Error('no encontre los tokens');
lineas.splice(0, 4); // :root{..}, linea de box-sizing/padding, media dark tokens, :root[data-theme=dark] tokens
css = lineas.join('\n');
css = css.replace(/@media \(prefers-color-scheme:dark\)\{:root:not\(\[data-theme="light"\]\)[^\n]*\}\}\n/g, '');
css = todas(css, ':root[data-theme="dark"]', ':host([data-theme="dark"])');
if (/prefers-color-scheme|:root/.test(css)) throw new Error('quedo :root o prefers-color-scheme en el CSS');
css = una(css, 'html{scroll-padding-top:env(safe-area-inset-top,0px)}\n', '');
css = una(css, 'body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}\n', '');
css = una(css, 'h1{font-size:22px;margin:0;letter-spacing:-.2px}', '');
// menu lateral: fijo en la ventana -> columna pegajosa dentro del tablero
const iMenu = css.indexOf('/* menú lateral izquierdo */');
const iFinMenu = css.indexOf('#dicbox table');
if (iMenu < 0 || iFinMenu < iMenu) throw new Error('no encontre el bloque del menu lateral');
css = css.slice(0, iMenu) + css.slice(iFinMenu);
// Fase 216 (llevado al generador en la Fase 360; antes solo estaba a mano en el CSS publicado):
// nombres de archivo largos y selectores no desbordan, dentro de la misma regla del HTML.
css = una(css, '.m small{color:var(--mut);display:block;min-height:34px}', '.m small{color:var(--mut);display:block;min-height:34px;overflow-wrap:anywhere} /* Fase 216: nombres de archivo largos no se salen de la tarjeta */');
css = una(css, '.row label{display:flex;flex-direction:column;font-size:12px;color:var(--mut);gap:3px}', '.row label{display:flex;flex-direction:column;font-size:12px;color:var(--mut);gap:3px;max-width:100%;min-width:0}\n.row label select{max-width:100%} /* Fase 216: opciones largas no ensanchan el tablero en el celular */');

const tokens = `/* sura-televentas-app.css — Fase 215. Estilos del tablero Televentas (HTML
   de Edwin) dentro de su Shadow DOM. Generado desde el HTML original por el
   script de la Fase 215 (sin la libreria ni datos); los colores base salen de
   los tokens de la plataforma (docs/sistema-de-diseno.md), asi el tema
   claro/oscuro y la marca son los de InConexion. */
:host{--bg:var(--c-bg);--card:var(--c-surface);--tx:var(--c-text);--mut:var(--c-text-muted);--bd:var(--c-border);
  --ac:var(--c-primary-mid);--ac2:#12a37f;--bar:var(--c-primary-mid);--bar2:#12a37f;--dng:var(--c-danger-text);
  display:block;background:var(--bg);color:var(--tx);font-size:15px;line-height:1.45;color-scheme:light}
:host([data-theme="dark"]){--ac2:#2fc79f;--bar2:#2fc79f;color-scheme:dark}
`;
const layout = `
/* menu lateral (Fase 215): columna pegajosa bajo el encabezado del tablero */
.tab svg.icono{width:18px;height:18px;flex:0 0 18px}
.tab[hidden]{display:none!important}
#mtog{display:none}
@media(min-width:901px){
  .wrap{max-width:none;display:grid;grid-template-columns:206px minmax(0,1fr);column-gap:24px;padding:16px 24px 24px 0;align-items:start}
  .wrap>*{grid-column:2;max-width:1180px;width:100%}
  .wrap>.mdl{max-width:none} /* 17/12/2026: el fondo de los cuadros cubre toda la pantalla, no solo 1180px */
  .wrap>header{grid-column:1;grid-row:1/span 200;margin:-16px 0 0;position:sticky;top:var(--stv-header-h,0px);align-self:start;gap:8px;max-width:none}
  .tabs::before{content:"MENÚ";font-size:11px;font-weight:700;letter-spacing:.12em;color:var(--mut);padding:0 12px 8px}
  .tabs{flex-direction:column;flex-wrap:nowrap;justify-content:flex-start;gap:6px;padding:16px 10px;border-radius:0 0 14px 0;border-left:0;border-top:0;max-height:calc(100dvh - var(--stv-header-h,96px));overflow-y:auto}
  .tab{font-size:14px;padding:0 12px;height:44px;flex:0 0 44px;gap:10px;width:100%;justify-content:flex-start;margin:0}
  .tab:hover{background:var(--bg);color:var(--tx);transform:none}
  #mtog{display:flex;align-items:center;gap:6px;margin:12px 0 0 10px;align-self:flex-start;border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:9px;height:32px;padding:0 10px;cursor:pointer;font:inherit;font-size:13px;font-weight:600}
  #mtog:hover{border-color:var(--ac)}
  .wrap.mcol{grid-template-columns:auto minmax(0,1fr)}
  .wrap.mcol .tabs{display:none}
}
@media(max-width:900px){.wrap>header{margin-top:4px}}
@media(max-width:600px){.seg{display:flex;flex-wrap:wrap;max-width:100%}}
/* Fase 217: iconos de campaña con la misma altura visible (~18 px) que el logo de InConexion del encabezado */
.camp-ico{display:inline-block;font-size:20px;line-height:1;vertical-align:middle}
/* Fase 218: en el Centro de cargas solo se ve «Cargar información» (la misma app) */
.wrap.stv-solo-carga>header,.wrap.stv-solo-carga>#gfbar,.wrap.stv-solo-carga>#dhbar,.wrap.stv-solo-carga>section:not(#p1){display:none!important}
.wrap.stv-solo-carga>#p1{display:block!important}
.wrap.stv-solo-carga{display:block;max-width:none;padding:0}
.wrap.stv-solo-carga>*{max-width:none}
/* Fase 218: el recuadro emergente (tooltip) no toma el ancho del tablero (.wrap>*) y cabe en la pantalla */
/* width:max-content (no auto): si el recuadro quedo pegado al borde, su ancho no se encoge al medirlo (tipPos) */
.wrap>.mtip{width:max-content;grid-column:auto;max-width:min(420px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:hidden;font-size:12px;line-height:1.35;padding:8px 10px}
.mtip table{font-size:12px}
.mtip td,.mtip th{padding:2px 6px}
.mtip .tt:has(tr>:nth-child(5)){table-layout:fixed;width:100%}
.mtip .tt th{font-size:11px}
@media(max-width:480px){.wrap>.mtip,.mtip table{font-size:11px}.mtip td,.mtip th{padding:2px 3px}}
.mtip .tt:has(tr>:nth-child(5)) :is(th,td):first-child{width:36%;overflow:hidden;text-overflow:ellipsis}
/* el cliente (solo lectura) no ve botones para cambiar datos */
.stv-lectura [data-ga],.stv-lectura [data-up],.stv-lectura [data-del],.stv-lectura [data-eup],.stv-lectura [data-edel],.stv-lectura [data-iup],.stv-lectura [data-idel]{display:none!important}
.stv-cargando{padding:40px 16px;text-align:center;color:var(--mut)}
/* Fase 293 (revision del 07/11, #10): tarjetas de Agentes nunca mas anchas que el panel (375 px) */
.agrid{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))}
/* Revision del 03/12 (arreglo del 04/12): Tipificaciones en el celular, el nombre completo arriba (sin «…») y la barra con su cifra debajo */
@media(max-width:600px){#rc .bar{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"n n" "t v";row-gap:4px}#rc .bar .n{grid-area:n;white-space:normal;overflow-wrap:anywhere}#rc .bar .t{grid-area:t}#rc .bar .v{grid-area:v}}
`;
css = tokens + css.trim() + '\n' + layout;

// ── Marcado ───────────────────────────────────────────────────────────────
let markup = html.slice(html.indexOf('<div class="wrap">'), html.lastIndexOf('<script>'));
markup = una(markup, '<div class="brand"><div><h1>TELEVENTAS SURA</h1></div></div>\n', '');
const ICONOS = { p1: 'upload', p9: 'target', p2: 'users', p5: 'phone', p7: 'chart-column', p3: 'trending-up', p10: 'file-spreadsheet' };
markup = markup.replace(/<button class="tab( on)?" data-p="(p\d+)"><i>[^<]*<\/i>/g, (m, on, p) => {
  if (!ICONOS[p]) throw new Error('pestana sin icono ' + p);
  return `<button class="tab${on || ''}" type="button" data-p="${p}"><svg class="icono" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-${ICONOS[p]}"></use></svg>`;
});
if (/<i>/.test(markup.slice(0, markup.indexOf('</header>')))) throw new Error('quedo un emoji en las pestanas');
markup = markup.trim();

// ── Logica ────────────────────────────────────────────────────────────────
let js = html.slice(html.indexOf('const MESES=['), html.lastIndexOf('</script>'));
js = js.split('\n').filter((l) => !/^const (SEED|SEED_INI|SEED_EST|SEED_OLD|SEED_METAS|SEED_EST_OLD)=/.test(l)).join('\n');
if (/^const SEED/m.test(js)) throw new Error('quedo una constante SEED');
js = una(js, 'const $=id=>document.getElementById(id);', 'const $=id=>ROOT.getElementById(id);');
js = todas(js, 'document.querySelectorAll(', 'ROOT.querySelectorAll(');
js = una(js, 'const DHHOME=document.getElementById("dhhome");', 'const DHHOME=ROOT.getElementById("dhhome");');
js = todas(js, 'document.body.style.overflow=', 'BLOQUEO.overflow=');
js = todas(js, 'document.addEventListener("keydown",e=>{', 'document.addEventListener("keydown",e=>{if(!ABIERTO())return;');
{
  const resto = js.replace(/\/\* ocultar \/ mostrar menú lateral \*\/[\s\S]*$/, '').replace('document.body.appendChild(a)', '');
  const m = resto.match(/.{0,40}document\.(getElementById|querySelector|body).{0,40}/g);
  if (m) throw new Error('quedo una referencia a document fuera del Shadow DOM: ' + m.join(' | '));
}
// ── Almacenamiento: IndexedDB -> API de la plataforma ──────────────────────
const L = (a, b) => { js = una(js, a, b); };
L(js.slice(js.indexOf('function idb(){'), js.indexOf('\n', js.indexOf('async function save(){')) + 1),
  '/* Fase 215: lo que guardaba IndexedDB vive en el servidor (API, ver sura-televentas.js).\n   Cada cambio se guarda con su propia llamada (API.guardar / API.eliminar / API.config). */\n');
// tarjetas de mes: sin "precargada" ni "Actualizar a la version precargada"
L('${d.at===(SEED[k]||{}).at||SEED_OLD.includes(d.at)?"precargada":"montada el "+', '${"montada el "+');
L(js.slice(js.indexOf('      ${d&&SEED[k]&&d.at!==SEED[k].at'), js.indexOf('\n', js.indexOf('      ${d&&SEED[k]&&d.at!==SEED[k].at')) + 1), '');
L(js.slice(js.indexOf('  const sd=e.target.dataset.seed;'), js.indexOf('\n', js.indexOf('  const sd=e.target.dataset.seed;')) + 1), '');
L('{delete DB[d];await save();origDel("v",d);', '{if(!await API.eliminar("ventas",d,$("msg")))return;delete DB[d];');
L('const buf=await f.arrayBuffer(),r=parseBook(buf);origPut("v",pending,f.name,buf);', 'const k=pending,buf=await f.arrayBuffer(),r=parseBook(buf);');
L('const bad=r.rows.filter(x=>x[1].slice(0,7)!==pending).length;', 'const bad=r.rows.filter(x=>x[1].slice(0,7)!==k).length;');
L('    DB[pending]={file:f.name,at:new Date().toISOString(),rows:r.rows,strat:r.strat,ag:r.ag,geo:r.geo,pr:r.pr,ct:r.ct,sh:r.sh,x12:r.x12,mixta:r.mixta,v:18};\n    await save();renderMonths();refresh();\n    $("msg").textContent=`${MESES[+pending.slice(5)-1]}:',
  '    const nuevo={rows:r.rows,total:r.total,sheet:r.sheet,strat:r.strat,ag:r.ag,geo:r.geo,pr:r.pr,ct:r.ct,sh:r.sh,x12:r.x12,mixta:r.mixta};\n    $("msg").textContent="Guardando "+f.name+" en la plataforma…";\n    const meta=await API.guardar("ventas",k,f.name,buf,nuevo);\n    DB[k]=Object.assign(nuevo,{file:meta.archivoNombre,at:meta.cargadoEn,v:18});delete DB[k].total;delete DB[k].sheet;\n    renderMonths();refresh();\n    $("msg").textContent=`${MESES[+k.slice(5)-1]}:');
L('}catch(err){$("msg").textContent="No pude leer el archivo: "+err.message}\n  pending=null;', '}catch(err){$("msg").textContent=(err.guardando?"No se pudo guardar: ":"No pude leer el archivo: ")+err.message}\n  pending=null;');
L('${SEED_EST[k]&&(d.at===SEED_EST[k].at)?"precargada":"montada el "+', '${"montada el "+');
L(js.slice(js.indexOf('      ${d&&SEED_EST[k]&&d.at!==SEED_EST[k].at'), js.indexOf('\n', js.indexOf('      ${d&&SEED_EST[k]&&d.at!==SEED_EST[k].at')) + 1), '');
L(js.slice(js.indexOf('  const es=e.target.dataset.eseed;'), js.indexOf('\n', js.indexOf('  const es=e.target.dataset.eseed;')) + 1), '');
L('{delete EST()[d];await save();origDel("e",d);', '{if(!await API.eliminar("estrategias",d,$("emsg")))return;delete EST()[d];');
L('r=parseEst(buf);EST()[k]=Object.assign({file:f.name,at:new Date().toISOString()},r);await save();origPut("e",k,f.name,buf);',
  'r=parseEst(buf);$("emsg").textContent="Guardando "+f.name+" en la plataforma…";const meta=await API.guardar("estrategias",k,f.name,buf,r);EST()[k]=Object.assign({file:meta.archivoNombre,at:meta.cargadoEn},r);');
L('  catch(err){$("emsg").textContent="No pude leer el archivo: "+err.message}', '  catch(err){$("emsg").textContent=(err.guardando?"No se pudo guardar: ":"No pude leer el archivo: ")+err.message}');
L('${SEED_INI[k]&&d.at===SEED_INI[k].at?"precargada":"montada el "+', '${"montada el "+');
L('{delete INI()[d];await save();origDel("i",d);', '{if(!await API.eliminar("inicial",d,$("imsg")))return;delete INI()[d];');
L('r=parseIni(buf);INI()[k]=Object.assign({file:f.name,at:new Date().toISOString()},r);await save();origPut("i",k,f.name,buf);',
  'r=parseIni(buf);$("imsg").textContent="Guardando "+f.name+" en la plataforma…";const meta=await API.guardar("inicial",k,f.name,buf,r);INI()[k]=Object.assign({file:meta.archivoNombre,at:meta.cargadoEn},r);');
L('  catch(err){$("imsg").textContent="No pude leer el archivo: "+err.message}});', '  catch(err){$("imsg").textContent=(err.guardando?"No se pudo guardar: ":"No pude leer el archivo: ")+err.message}});');
// Excel original: del servidor (solo administrador)
L(js.slice(js.indexOf('async function origPut('), js.indexOf('\n', js.indexOf('async function origDel(')) + 1),
  'const ORIGT={v:"ventas",e:"estrategias",i:"inicial"};\nasync function origGet(t,k){return await API.archivo(ORIGT[t],k)}\n');
js = todas(js, 'no está guardado en este navegador', 'no está guardado en la plataforma', 3);
// configuracion (metas, asesores, codigos)
L('else c[t.dataset.mf]=n;await save();renderMetas();draw9();', 'else c[t.dataset.mf]=n;await API.config("metas",METAS());renderMetas();draw9();');
L('  await save();drawAgc();draw()});', '  await API.config("agc",AGC());drawAgc();draw()});');
L('DB.__dic[k]=m;await save();', 'DB.__dic[k]=m;await API.config("dic",DB.__dic);');
L('delete DB.__dic;delete DB.__tip;renderTip();await save();', 'delete DB.__dic;delete DB.__tip;renderTip();await API.config("dic",null);await API.config("tip",null);');
L('async function tipSave(T){DB.__tip=T;await save();', 'async function tipSave(T){DB.__tip=T;await API.config("tip",T);');
L('else c[t.dataset.mf]=n;await save();renderMetaA();', 'else c[t.dataset.mf]=n;await API.config("metasI",METAI());renderMetaA();');
// alias de asesores: del servidor (nunca nombres reales en el codigo)
L(js.slice(js.indexOf('const AGALIAS={'), js.indexOf('\n', js.indexOf('const AGALIAS={')) + 1),
  'let AGALIAS={}; // Fase 215: alias de asesores, del servidor (config "agalias")\n');
// arranque: del servidor, sin semillas
L(js.slice(js.indexOf('(async()=>{DB=await load();'), js.indexOf('\n', js.indexOf('  agFixDB();if(ch)await save();')) + 1),
  `async function cargar(){ // Fase 215: todo sale de la API (resumen + cada base por mes)
  const R=await API.resumen(),cfg=R.config||{};PERM=R;
  DB={};if(cfg.metas)DB.__metas=cfg.metas;if(cfg.metasI)DB.__metasI=cfg.metasI;if(cfg.agc)DB.__agc=cfg.agc;if(cfg.dic)DB.__dic=cfg.dic;if(cfg.tip)DB.__tip=cfg.tip;AGALIAS=cfg.agalias||{};
  const L=R.bases.slice();
  await Promise.all([0,1,2,3].map(async()=>{while(L.length){const b=L.shift(),d=await API.base(b.tipo,b.mes);if(b.tipo==="ventas")DB[b.mes]=d;else if(b.tipo==="inicial")INI()[b.mes]=d;else EST()[b.mes]=d}}));
  agFixDB();renderMonths();renderEst();renderIni();refresh();
  return R;
}
`);
L('const b=document.getElementById("mtog"),set=c=>{document.body.classList.toggle("mcol",c);', 'const b=$("mtog"),W=ROOT.querySelector(".wrap"),set=c=>{W.classList.toggle("mcol",c);');
L('localStorage.setItem("menuOculto",', 'localStorage.setItem("stvMenuOculto",');
L('c=localStorage.getItem("menuOculto")==="1"', 'c=localStorage.getItem("stvMenuOculto")==="1"');
L('b.addEventListener("click",()=>set(!document.body.classList.contains("mcol")))', 'b.addEventListener("click",()=>set(!W.classList.contains("mcol")))');
// Fase 217: los iconos de campaña (🦷 💙) van en un span con tamaño propio (.camp-ico).
L('function cfBtns(){', 'const CICO=c=>`<span class="camp-ico" aria-hidden="true">${c==="odontologico"?"🦷":"💙"}</span>`; // Fase 217: icono de campaña con tamaño propio\nfunction cfBtns(){');
L('${o.value==="odontologico"?"🦷 ":o.value==="salud_para_ti"?"💙 ":""}', '${o.value==="odontologico"||o.value==="salud_para_ti"?CICO(o.value)+" ":""}');
L('<h4>${c==="odontologico"?"🦷":"💙"} Campaña', '<h4>${CICO(c)} Campaña');
L('data-cc="${c}">${c==="odontologico"?"🦷":"💙"} ${n}', 'data-cc="${c}">${CICO(c)} ${n}');
L('ico=x=>x==="odontologico"?"🦷":"💙";', 'ico=CICO;');
// Fase 218: una sola funcion posiciona el recuadro emergente (tooltip), siempre dentro de la pantalla
// (primero se reemplazan las 9 copias y despues se agrega tipPos, que lleva el mismo texto).
js = todas(js, "m.style.left=x+\"px\";m.style.top=y+\"px\"", 'tipPos(m,x,y)', 8);
js = todas(js, "m.style.left=X+\"px\";m.style.top=Y+\"px\"", 'tipPos(m,X,Y)', 1);
L("const $=id=>ROOT.getElementById(id);", "const $=id=>ROOT.getElementById(id);\n// Fase 218: el recuadro emergente nunca se sale de la pantalla (8 px de margen).\nconst tipPos=(m,x,y)=>{x=Math.max(8,Math.min(x,innerWidth-m.offsetWidth-8));y=Math.max(8,Math.min(y,innerHeight-m.offsetHeight-8));m.style.left=x+\"px\";m.style.top=y+\"px\"};");
// ── Sistema de diseno: Quicksand trae 400-700 (Fase 132) y todo campo con nombre accesible (Fase 144, D13) ──
js = todas(js, 'font-weight:800', 'font-weight:700');
css = css.replace(/font-weight:\s*(800|900)/g, 'font-weight:700');
markup = markup.replace(/font-weight:\s*(800|900)/g, 'font-weight:700');
const M = (a, b) => { markup = una(markup, a, b); };
M('<select id="cf" hidden>', '<select id="cf" hidden aria-label="Campaña">');
M('<input type="date" id="fd">', '<input type="date" id="fd" aria-label="Desde">');
M('<input type="date" id="fh">', '<input type="date" id="fh" aria-label="Hasta">');
M('<select id="fp">', '<select id="fp" aria-label="Producto">');
// Fase 326 (pedido de Edwin): en SURA no hay «agendas»: el titulo es «Ventas por mes».
M('>Agendas (ventas) por mes</h2>', '>Ventas por mes</h2>');
// Fase 327 (pedido de Edwin): el encabezado de la seccion, tambien «Ventas por mes».
M('📅 Agendas</h2>', '📅 Ventas por mes</h2>');
for (const [id, que] of [['ric', 'ciudades'], ['rid', 'departamentos'], ['tic', 'ciudades'], ['tid', 'departamentos'], ['tip', 'productos']]) {
  M(`<input id="${id}" `, `<input id="${id}" aria-label="Agregar ${que}" `);
}
L('<input id="mic" ', '<input id="mic" aria-label="Agregar ciudades" ');
L('<input id="mid" ', '<input id="mid" aria-label="Agregar departamentos" ');
L('<input data-mk="${k}" data-mc="${c}" data-mf="p" ', '<input aria-label="Meta de producción ${nm} ${cName(c)}" data-mk="${k}" data-mc="${c}" data-mf="p" ');
L('<input data-mk="${k}" data-mc="${c}" data-mf="v" ', '<input aria-label="Meta de ventas ${nm} ${cName(c)}" data-mk="${k}" data-mc="${c}" data-mf="v" ');
L('<input data-mi="${k}" data-mc="${c}" data-mf="v" ', '<input aria-label="Meta individual de ventas ${nm} ${cName(c)}" data-mi="${k}" data-mc="${c}" data-mf="v" ');
L('<input data-mi="${k}" data-mc="${c}" data-mf="p" ', '<input aria-label="Meta individual de producción ${nm} ${cName(c)}" data-mi="${k}" data-mc="${c}" data-mf="p" ');
L('<input data-dk="${k}" data-dc="${c}" ', '<input aria-label="Significado del código ${c}" data-dk="${k}" data-dc="${c}" ');
L('<input data-nk="${k}" ', '<input aria-label="Código nuevo" data-nk="${k}" ');
L('<input data-nv="${k}" ', '<input aria-label="Significado nuevo" data-nv="${k}" ');
L('<input data-ti="${i}" data-tj="${j}" ', '<input aria-label="${TIPH[j]}, fila ${i+1}" data-ti="${i}" data-tj="${j}" ');
L('<input data-tn="${j}" ', '<input aria-label="${h}, fila nueva" data-tn="${j}" ');
// ── Fase 224 (XSS): un solo esc, todo texto que entra pasa por stvLimpiarTexto
// (definida abajo, en la plantilla) y esc() en los datos que se pintan ──
const X = (a, b, n) => { const k = js.split(a).length - 1; if (k !== n) throw new Error(`"${a.slice(0, 60)}" aparece ${k} veces (se esperaban ${n})`); js = js.split(a).join(b); };
X('  const esc=t=>t.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");\n', '', 1);
X('  const esc=t=>String(t).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");\n', '', 1);
X('    const esc=t=>t.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");\n', '', 1);
X('const $=id=>ROOT.getElementById(id);\n', 'const $=id=>ROOT.getElementById(id);\n// Fase 224 (XSS): un solo esc para todo dato que va a HTML (contenido o atributo).\nconst esc=t=>String(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\'/g,"&#39;");\n', 1);
X('const R=await API.resumen(),cfg=R.config||{};PERM=R;', 'const R=stvLimpiarTexto(await API.resumen()),cfg=R.config||{};PERM=R;', 1);
X('const b=L.shift(),d=await API.base(b.tipo,b.mes);', 'const b=L.shift(),d=stvLimpiarTexto(await API.base(b.tipo,b.mes));', 1);
X('r=parseBook(buf);', 'r=stvLimpiarTexto(parseBook(buf));', 1);
X('r=parseEst(buf);', 'r=stvLimpiarTexto(parseEst(buf));', 1);
X('r=parseIni(buf);', 'r=stvLimpiarTexto(parseIni(buf));', 1);
X('async function dicSave(k,m){DB.__dic=DB.__dic||{};DB.__dic[k]=m;', 'async function dicSave(k,m){DB.__dic=DB.__dic||{};DB.__dic[k]=stvLimpiarTexto(m);', 1);
X('async function tipSave(T){DB.__tip=T;', 'async function tipSave(T){DB.__tip=T=stvLimpiarTexto(T);', 1);
X('${d.file}', '${esc(d.file)}', 3);
X('"Agendas (ventas)")+" por mes"', '"Ventas")+" por mes"', 1); // Fase 326: «Ventas por mes»
X('/* ---------- Página 4: Agendas ---------- */', '/* ---------- Página 4: Ventas por mes ---------- */', 1); // Fase 327
X('/* ---------- Filtro por ciudades y departamentos (Agendas) ---------- */', '/* ---------- Filtro por ciudades y departamentos (Ventas por mes) ---------- */', 1); // Fase 327
X('${x.n}', '${esc(x.n)}', 19);
X('${g.name}', '${esc(g.name)}', 7);
X('`Estrategia # ${g.num} · ${esc(g.name)}`]', '`Estrategia # ${g.num} · ${g.name}`]', 1); // va a sel(), que ya escapa
X('${o.n}', '${esc(o.n)}', 6);
X('${s.n}', '${esc(s.n)}', 4);
X('${L.n}', '${esc(L.n)}', 2);
X('${t==="p"?k:pretty(k)}', '${esc(t==="p"?k:pretty(k))}', 1);
X('${pretty(k)}', '${esc(pretty(k))}', 11);
X('data-k="${k}"', 'data-k="${esc(k)}"', 2);
X('`<option value="${v}" ${v===c?"selected":""}>${t}<', '`<option value="${esc(v)}" ${v===c?"selected":""}>${esc(t)}<', 1);
X('${cName(c)}', '${esc(cName(c))}', 11);
// ── Fase 359 (pedido de Edwin, 17/11): filtro por año desde el encabezado de la plataforma.
// El año deja de estar fijo en 2026: MK() da solo los meses del año elegido (todas las pestañas
// suman ese año, sin mezclar «Enero 2026» con «Enero 2027»), y MKT() todos los meses para lo que
// debe mirar toda la historia (alias, clientes que ya compraron, última venta de cada asesor).
// El año lo elige sura-televentas.js con anio() (ver el return de abajo).
// Fase 360 (llevado al generador; antes solo estaba a mano en el tablero publicado): «Descargar»
// el Excel original solo si el servidor lo permite (PERM.puedeDescargar), en ventas, estrategias
// e iniciales.
for (const t of ['dl', 'edl', 'idl']) {
  X('<button class="btn dl" data-' + t + '="${k}">⬇ Descargar</button>', '${PERM&&PERM.puedeDescargar===false?"":`<button class="btn dl" data-' + t + '="${k}">⬇ Descargar</button>`}', 1);
}
X('const YEAR=2026;', 'let YEAR=2026; // Fase 359: el año lo elige el encabezado de la plataforma (anio())', 1);
X('const MK=()=>Object.keys(DB).filter(k=>!k.startsWith("__")).sort(),MKF=', 'const MKT=()=>Object.keys(DB).filter(k=>!k.startsWith("__")).sort(),MK=()=>MKT().filter(k=>k.startsWith(YEAR+"-")),MKF=', 1);
X('function agFixDB(){for(const k of MK()){', 'function agFixDB(){for(const k of MKT()){', 1);
X('MK().filter(k=>k<T).forEach', 'MKT().filter(k=>k<T).forEach', 1);
X('MK().filter(x=>x<k).forEach', 'MKT().filter(x=>x<k).forEach', 1);
X('const all=MK(),LM=all[all.length-1],last={};', 'const all=MKT(),LM=all[all.length-1],last={};', 1);

// ── Fase 375 (pedido de Edwin, 19/11): «📅 Ventas por día» en Agentes, en un recuadro aparte que se
// abre con un botón (para no saturar la pantalla): elegir el mes y ver las ventas por día de cada
// asesor (tabla) y un gráfico de barras por día (todos o una asesora). La fecha es fecha_venta («Fecha
// evento», decidido con el usuario). Mismos filtros que «Ventas por agente» (campaña y validación). Sin
// estilos nuevos en la hoja del tablero (fase345): clases que ya existen y estilos en línea.
M('<div id="c1" style="margin-top:8px"></div></div>', '<div id="c1" style="margin-top:8px"></div></div>\n  <div class="card" id="vpdc"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0">📅 Ventas por día</h2><button class="btn" id="vpdb" type="button" aria-expanded="false" aria-controls="vpd">Ver ventas por día</button></div>' +
  '<div id="vpd" hidden><div class="row fx" style="margin-top:10px"><label>Mes<select id="vpdm"></select></label><label>Asesor<select id="vpda"></select></label><label>Medida<select id="vpdx"><option value="v">Ventas (pólizas)</option><option value="p">Producción</option></select></label></div>' +
  '<div id="vpdg" style="margin-top:10px"></div><div class="tbl" id="vpdt" style="margin-top:12px"></div></div></div>');
X('function draw8(){', [
  '/* ---------- Fase 375: Ventas por día (fecha_venta) ---------- */',
  'function vpdDatos(k,med){const d=DB[k],n=new Date(+k.slice(0,4),+k.slice(5,7),0).getDate(),A={},tot=new Array(n).fill(0);',
  '  if(!d||!d.rows)return {n,A,tot};',
  '  d.rows.filter(r=>!VOFF.has(r[6]||NV)&&cOK(campOf(r))).forEach(r=>{const f=String(r[1]||"");if(!f.startsWith(k))return;const i=+f.slice(8,10)-1;if(!(i>=0&&i<n))return;',
  '    const a=r[0]||"(sin agente)",v=med==="p"?(+r[3]||0):(+r[2]||0);(A[a]||(A[a]=new Array(n).fill(0)))[i]+=v;tot[i]+=v});',
  '  return {n,A,tot}}',
  'function drawVPD(){if($("vpd").hidden)return;const ks=MK().filter(k=>DB[k]&&DB[k].rows);',
  '  if(!ks.length){$("vpdg").innerHTML=\'<div class="msg">No hay bases de ventas en este año.</div>\';$("vpdt").innerHTML="";return}',
  '  const sm=$("vpdm"),cur=ks.includes(sm.value)?sm.value:ks[ks.length-1];',
  '  sm.innerHTML=ks.map(k=>`<option value="${esc(k)}" ${k===cur?"selected":""}>${esc(mname(k)+" "+k.slice(0,4))}</option>`).join("");',
  '  const med=$("vpdx").value,D=vpdDatos(cur,med),f=med==="p"?(v=>v?money(v):"·"):(v=>v?fmt(v):"·");',
  '  const ags=Object.keys(D.A).map(a=>({a,v:D.A[a],t:D.A[a].reduce((s,x)=>s+x,0)})).sort((x,y)=>y.t-x.t||pretty(x.a).localeCompare(pretty(y.a)));',
  '  const sa=$("vpda"),ag=ags.some(x=>x.a===sa.value)?sa.value:"";',
  '  sa.innerHTML=\'<option value="">Todos los asesores</option>\'+ags.map(x=>`<option value="${esc(x.a)}" ${x.a===ag?"selected":""}>${esc(pretty(x.a))}</option>`).join("");',
  '  const serie=ag?D.A[ag]:D.tot,mx=Math.max(1,...serie),tot=serie.reduce((s,x)=>s+x,0),lab=(ag?pretty(ag):"Todos los asesores")+" · "+mname(cur);',
  '  $("vpdg").innerHTML=`<div class="msg" style="margin:0 0 6px">${esc(lab)}: <b>${med==="p"?money(tot):fmt(tot)}</b> ${med==="p"?"de producción":"pólizas"} en el mes</div>`+',
  '    `<div role="img" aria-label="${esc(lab)}: ${esc(med==="p"?money(tot):fmt(tot))} en el mes, por día" style="display:flex;align-items:flex-end;gap:2px;height:150px;padding:4px 0;border-bottom:1px solid var(--bd)">`+',
  '    serie.map((v,i)=>`<div title="Día ${i+1}: ${esc(f(v))}" style="flex:1 1 0;min-width:4px;height:${v?Math.max(3,Math.round(v/mx*100)):0}%;background:var(--ac);border-radius:3px 3px 0 0"></div>`).join("")+"</div>"+',
  '    `<div aria-hidden="true" style="display:flex;gap:2px;font-size:12px;color:var(--mu)">${serie.map((v,i)=>`<span style="flex:1 1 0;min-width:4px;text-align:center">${(i+1)%5===0||i===0?i+1:""}</span>`).join("")}</div>`;',
  '  const dias=Array.from({length:D.n},(_,i)=>i+1),stk="position:sticky;left:0;background:var(--card);text-align:left;z-index:1";',
  '  $("vpdt").innerHTML=ags.length?`<table class="tt" style="table-layout:auto"><caption style="text-align:left;font-weight:600;padding:4px 0">${esc(med==="p"?"Producción":"Ventas (pólizas)")} por día · ${esc(mname(cur)+" "+cur.slice(0,4))}</caption><thead><tr><th scope="col" style="${stk}">Asesor</th>${dias.map(d=>`<th scope="col">${d}</th>`).join("")}<th scope="col">Total</th></tr></thead><tbody>`+',
  '    ags.map(x=>`<tr${x.a===ag?\' style="font-weight:700"\':""}><th scope="row" style="${stk}">${esc(pretty(x.a))}</th>${x.v.map(v=>`<td>${f(v)}</td>`).join("")}<td><b>${f(x.t)}</b></td></tr>`).join("")+',
  '    `<tr><th scope="row" style="${stk}">Total</th>${D.tot.map(v=>`<td><b>${f(v)}</b></td>`).join("")}<td><b>${f(D.tot.reduce((s,v)=>s+v,0))}</b></td></tr></tbody></table>`:\'<div class="msg">Ninguna venta con estos filtros en el mes.</div>\'}',
  '$("vpdb").addEventListener("click",()=>{const p=$("vpd"),ab=p.hidden;p.hidden=!ab;$("vpdb").setAttribute("aria-expanded",String(ab));$("vpdb").textContent=ab?"Ocultar ventas por día":"Ver ventas por día";if(ab)drawVPD()});',
  '["vpdm","vpda","vpdx"].forEach(i=>$(i).addEventListener("change",drawVPD));',
  'function draw8(){drawVPD(); // Fase 375: el recuadro de ventas por día sigue los filtros de la página',
].join('\n'), 1);

// ── Pedido de Edwin (reunión 23/11/2026; lo pregunta el cliente): en Cumplimiento › «📅 Ventas por mes»,
// «Ver por: Mes / Día». Con «Día» se elige un mes y se ven las ventas día a día por fecha_venta («Fecha
// evento», la misma fecha de la Fase 375), con los MISMOS filtros de la sección (agente, medida,
// campaña, validación, ciudades/departamentos/productos y días hábiles). Mismo gráfico de líneas de Edwin.
M('<div class="row fx" style="--fc:#1f6feb;margin:0;padding:6px 10px"><label>Agente<select id="ga"></select></label>',
  '<div class="row fx" style="--fc:#1f6feb;margin:0;padding:6px 10px"><label>Ver por<select id="g4p"><option value="m">Mes</option><option value="d">Día</option></select></label><label id="g4ml" hidden>Mes<select id="g4mes"></select></label><label>Agente<select id="ga"></select></label>');
X('function draw4(){', [
  '/* ---------- Pedido de Edwin (23/11): Ventas por día en Cumplimiento (fecha_venta) ---------- */',
  'function draw4dia(){const a=$("ga").value||"__total",med=$("gm").value,R=rows(true).filter(geoOK),f=med==="p"?fmon:fmt,fl=med==="p"?money:fmt;',
  '  const ks=MKF().filter(k=>DB[k]&&DB[k].rows),sm=$("g4mes"),cur=ks.includes(sm.value)?sm.value:ks[ks.length-1];',
  '  $("g4ml").hidden=false;sm.innerHTML=ks.map(k=>`<option value="${esc(k)}" ${k===cur?"selected":""}>${esc(mname(k)+" "+k.slice(0,4))}</option>`).join("");',
  '  $("g4t").textContent=(med==="p"?"Producción":"Ventas")+" por día"+(cur?" · "+mname(cur)+" "+cur.slice(0,4):"");$("g4s").innerHTML="";',
  '  const RM=cur?R.filter(r=>String(r[1]||"").startsWith(cur)):[];',
  '  if(!RM.length){$("gl").innerHTML=\'<div class="empty">Sin ventas con los filtros actuales en este mes.</div>\';$("gt").innerHTML="";return}',
  '  const n=new Date(+cur.slice(0,4),+cur.slice(5,7),0).getDate(),m={};',
  '  RM.forEach(r=>{const i=+String(r[1]).slice(8,10)-1;if(!(i>=0&&i<n))return;const o=m[r[0]]||(m[r[0]]=new Array(n).fill(0));o[i]+=(med==="p"?r[3]:r[2])});',
  '  const names=Object.keys(m),sum=v=>v.reduce((p,q)=>p+q,0);let S;',
  '  if(a==="__total")S=[{n:"Total equipo",v:Array.from({length:n},(_,i)=>names.reduce((s,x)=>s+m[x][i],0))}];',
  '  else S=(a==="__all"?names:[a]).map(x=>({n:pretty(x),v:m[x]||new Array(n).fill(0)})).sort((p,q)=>sum(q.v)-sum(p.v));',
  '  const X=Array.from({length:n},(_,i)=>String(i+1));',
  // Pedido de Edwin (24/11): con «Ver por = Día» la gráfica NO muestra los porcentajes de crecimiento/caída
  // (pct=false); con «Mes» se quedan (draw4 de siempre, sin cambio).
  '  $("gl").innerHTML=line(S,X,f,false);drawX4(RM,a,med);',
  '  $("gt").innerHTML=`<table><tr><th>Agente</th>${X.map(x=>`<th>${x}</th>`).join("")}<th>Total</th></tr>`+S.map(s=>`<tr><td>${esc(s.n)}</td>${s.v.map(v=>`<td>${fl(v)}</td>`).join("")}<td><b>${fl(sum(s.v))}</b></td></tr>`).join("")+`</table>`;',
  '}',
  '["g4p","g4mes"].forEach(i=>$(i).addEventListener("change",draw4));',
  'function draw4(){if($("g4p").value==="d")return draw4dia();$("g4ml").hidden=true;',
].join('\n'), 1);

// ── 09/12/2026 (lentitud de SURA): la misma vista con menos trabajo al abrir. No cambia ningún dato ni ningún número.
//  1) Un solo formateador de números: antes se creaba un Intl.NumberFormat por cada número que se pintaba
//     (unos 110 ms por apertura, medido con el perfilador en producción). Mismo resultado: «es-CO», sin opciones.
//  2) «Detalle de ventas» (drawDvIni) y «Base inicial» (drawIni) leen el filtro de campaña una vez, no una vez por
//     registro de la base inicial (miles por mes).
//  3) cargar() anota con qué año dibujó todo (PINTADO). Al abrir, sura-televentas.js llama anio() con ese mismo
//     año (stvAnioPreparar) y se dibujaba todo otra vez, igual: ahora anio() con el año ya dibujado solo pinta las
//     metas (como antes). Con otro año, o si cargar() no terminó, dibuja todo como siempre.
X('const fmt=n=>new Intl.NumberFormat("es-CO").format(Math.round(n));', 'const NFCO=new Intl.NumberFormat("es-CO"),fmt=n=>NFCO.format(Math.round(n)); // 09/12/2026: un solo formateador', 1);
X('function drawDvIni(){\n  const ks=MKF().filter(k=>INI()[k]);', 'function drawDvIni(){\n  const CFV=$("cf").value; // 09/12/2026: el filtro de campaña se lee una vez\n  const ks=MKF().filter(k=>INI()[k]);', 1);
X('d.ids.forEach((id,i)=>{if($("cf").value&&camp.get(id)!==$("cf").value)return;', 'd.ids.forEach((id,i)=>{if(CFV&&camp.get(id)!==CFV)return;', 1);
X('function drawIni(){\n  const ks=MKF().filter(k=>INI()[k]);', 'function drawIni(){\n  const CFV=$("cf").value; // 09/12/2026: el filtro de campaña se lee una vez\n  const ks=MKF().filter(k=>INI()[k]);', 1);
X('d.ids.forEach((id,i)=>{const cp=camp.get(id);if($("cf").value&&cp!==$("cf").value)return;', 'd.ids.forEach((id,i)=>{const cp=camp.get(id);if(CFV&&cp!==CFV)return;', 1);
X('const R=stvLimpiarTexto(await API.resumen()),cfg=R.config||{};PERM=R;', 'PINTADO=null;const R=stvLimpiarTexto(await API.resumen()),cfg=R.config||{};PERM=R;', 1);
X('  agFixDB();renderMonths();renderEst();renderIni();refresh();\n  return R;', '  agFixDB();renderMonths();renderEst();renderIni();refresh();PINTADO=YEAR; // 09/12/2026: año con el que quedó dibujado\n  return R;', 1);

// ── 16/12/2026 (pedidos de Edwin): en «Cumplimiento de la meta individual» los asesores van por ventas (pólizas), de
// mayor a menor, y no por producción (con las mismas ventas, primero el de más producción). En el cuadro de aptos por
// asesor, los «Contactos» (tipificación con Contacto = 1 en «Códigos», igual que los aptos con APTO = 1) y dos
// efectividades: ventas ÷ aptos (la de siempre) y ventas ÷ contactos.
X('  X.sort((a,b)=>(b.pp??b.pv??-1)-(a.pp??a.pv??-1)||b.v-a.v);\n', '  X.sort((a,b)=>b.v-a.v||b.p-a.p||pretty(a.a).localeCompare(pretty(b.a))); // 16/12/2026: por ventas, no por producción\n', 1);
X('[...X].sort((a,b)=>(b.pp??-1)-(a.pp??-1)||(b.pv??-1)-(a.pv??-1)).map(x=>{const cell=', 'X.map(x=>{const cell=', 1);
X('Este cuadro no depende del filtro de campaña de arriba. <b>', 'Este cuadro no depende del filtro de campaña de arriba. Van en orden de ventas (pólizas), de mayor a menor. <b>', 1);
M('👥 Aptos y efectividad por asesor</button>', '👥 Contactos, aptos y efectividad por asesor</button>');
X('/* ---------- Tipificaciones › aptos y efectividad por asesor ---------- */', '/* ---------- Tipificaciones › contactos, aptos y efectividad por asesor ---------- */', 1);
X('const T=TIPS(),ap=new Set(T.filter(r=>String(r[5])==="1").map(r=>tipKey(r[1]))),a0=$("ra").value,M={},get=a=>M[a]||(M[a]={a,ap:0,reg:0,v:0});',
  'const T=TIPS(),con=j=>new Set(T.filter(r=>String(r[j])==="1").map(r=>tipKey(r[1]))),ap=con(5),ct=con(3),a0=$("ra").value,M={},get=a=>M[a]||(M[a]={a,ct:0,ap:0,reg:0,v:0}); // 3 = Contacto, 5 = APTO (TIPH)', 1);
X('o.reg+=n;if(ap.has(tipKey(res)))o.ap+=n}', 'o.reg+=n;const tk=tipKey(res);if(ap.has(tk))o.ap+=n;if(ct.has(tk))o.ct+=n}', 1);
X('Object.assign(x,{ef:x.ap?x.v/x.ap*100:0})).sort((a,b)=>b.ef-a.ef||b.v-a.v),P=X.filter(x=>x.ap).map(x=>x.ef);',
  'Object.assign(x,{ef:x.ap?x.v/x.ap*100:0,ec:x.ct?x.v/x.ct*100:0})).sort((a,b)=>b.ef-a.ef||b.v-a.v),P=X.filter(x=>x.ap).map(x=>x.ef),PC=X.filter(x=>x.ct).map(x=>x.ec);', 1);
X('({ap:s.ap+x.ap,v:s.v+x.v,reg:s.reg+x.reg}),{ap:0,v:0,reg:0});', '({ct:s.ct+x.ct,ap:s.ap+x.ap,v:s.v+x.v,reg:s.reg+x.reg}),{ct:0,ap:0,v:0,reg:0});', 1);
X('<h3>👥 Aptos y efectividad por asesor</h3>', '<h3>👥 Contactos, aptos y efectividad por asesor</h3>', 1);
X('<b>Aptos</b> = registros gestionados con una tipificación marcada APTO = 1 en «Cargar información › Códigos» · <b>Efectividad = ventas ÷ aptos</b>.</div>',
  '<b>Contactos</b> y <b>Aptos</b> = registros gestionados con una tipificación marcada Contacto = 1 o APTO = 1 en «Cargar información › Códigos» · <b>Efectividad de aptos</b> = ventas ÷ aptos · <b>Efectividad de contacto</b> = ventas ÷ contactos. El orden es por efectividad de aptos.</div>', 1);
X('<tr><th>Agente</th><th>Aptos</th><th>Ventas (pólizas)</th><th>Efectividad</th></tr>`+\n      X.map(x=>{const c=x.ap?semRank(x.ef,P):"r";',
  '<tr><th>Agente</th><th>Contactos</th><th>Aptos</th><th>Ventas (pólizas)</th><th>Efectividad de aptos</th><th>Efectividad de contacto</th></tr>`+\n      X.map(x=>{const c=x.ap?semRank(x.ef,P):"r",cc=x.ct?semRank(x.ec,PC):"r";', 1);
X('</span>${pretty(x.a)}</td><td>${fmt(x.ap)}</td><td><b>${fmt(x.v)}</b></td><td><b class="semt ${c}">${x.ap?efs(x.ef):"—"}</b></td></tr>`}',
  '</span>${pretty(x.a)}</td><td>${fmt(x.ct)}</td><td>${fmt(x.ap)}</td><td><b>${fmt(x.v)}</b></td><td><b class="semt ${c}">${x.ap?efs(x.ef):"—"}</b></td><td><b class="semt ${cc}">${x.ct?efs(x.ec):"—"}</b></td></tr>`}', 1);
X('<th>${fmt(S.ap)}</th><th>${fmt(S.v)}</th><th>${efs(S.ap?S.v/S.ap*100:0)}</th></tr></table>`',
  '<th>${fmt(S.ct)}</th><th>${fmt(S.ap)}</th><th>${fmt(S.v)}</th><th>${S.ap?efs(S.v/S.ap*100):"—"}</th><th>${S.ct?efs(S.v/S.ct*100):"—"}</th></tr></table>`', 1);

// ── 17/12/2026 (auditoría): si el servidor rechaza una meta (p. ej. negativa) o falla la red, la casilla vuelve a la meta
// anterior. Antes la meta mala quedaba en memoria y ninguna otra se podía guardar hasta recargar.
X('if(n==null)delete c[t.dataset.mf];else c[t.dataset.mf]=n;await API.config("metas",METAS());renderMetas();draw9();',
  'const old=c[t.dataset.mf];if(n==null)delete c[t.dataset.mf];else c[t.dataset.mf]=n;\n  try{await API.config("metas",METAS())}catch(err){if(old===undefined)delete c[t.dataset.mf];else c[t.dataset.mf]=old;renderMetas();$("mmsg").textContent="No se guardó, queda la meta anterior: "+err.message;return}\n  renderMetas();draw9();', 1);
X('if(n==null)delete c[t.dataset.mf];else c[t.dataset.mf]=n;await API.config("metasI",METAI());renderMetaA();',
  'const old=c[t.dataset.mf];if(n==null)delete c[t.dataset.mf];else c[t.dataset.mf]=n;\n  try{await API.config("metasI",METAI())}catch(err){if(old===undefined)delete c[t.dataset.mf];else c[t.dataset.mf]=old;renderMetaA();$("mamsg").textContent="No se guardó, queda la meta anterior: "+err.message;return}\n  renderMetaA();', 1);

// ── 30/12/2026 (pendiente 56: internet lento). No cambia ninguna cifra, fórmula, permiso ni diseño:
//  1) cargar(): lo que llega se arma aparte (N) y reemplaza lo que se ve solo cuando está completo. Antes la base se vaciaba al empezar y, con
//     la descarga a medias, tocar un filtro daba cifras parciales. Si se vuelve a cargar antes de terminar, vale la última vez (la otra
//     devuelve null). La configuración es la misma en las dos etapas, así un cambio hecho mientras tanto no se pierde.
//       al.primero(R): con las ventas livianas (sin datos de los clientes) ya están Cumplimiento, Agentes y Tipificaciones.
//       al.avance(n, total): llegó la base n de total.
//  2) Los 3 Excel se leen cuando el lector (SheetJS) ya está (API.leer; antes: «XLSX is not defined»), y al exportar se espera (API.excel).
//  3) Al terminar de guardar una meta o un código, la tabla se pone al día sin borrar lo que se está escribiendo (pintarTabla). Al agregar o
//     quitar una fila, esa tabla espera a que se guarde (conFilas): antes se borraba lo escrito, o quedaba en otra fila.
//  4) Dos clics seguidos en «Quitar» o «Agregar» un asesor cuentan una vez.
//  5) Al cerrar sesión el tablero se desarma (stvAlSalir): sus dos escuchas del teclado se sueltan con API.fin y no queda en memoria.
X(['async function cargar(){ // Fase 215: todo sale de la API (resumen + cada base por mes)',
  '  PINTADO=null;const R=stvLimpiarTexto(await API.resumen()),cfg=R.config||{};PERM=R;',
  '  DB={};if(cfg.metas)DB.__metas=cfg.metas;if(cfg.metasI)DB.__metasI=cfg.metasI;if(cfg.agc)DB.__agc=cfg.agc;if(cfg.dic)DB.__dic=cfg.dic;if(cfg.tip)DB.__tip=cfg.tip;AGALIAS=cfg.agalias||{};',
  '  const L=R.bases.slice();',
  '  await Promise.all([0,1,2,3].map(async()=>{while(L.length){const b=L.shift(),d=stvLimpiarTexto(await API.base(b.tipo,b.mes));if(b.tipo==="ventas")DB[b.mes]=d;else if(b.tipo==="inicial")INI()[b.mes]=d;else EST()[b.mes]=d}}));',
  '  agFixDB();renderMonths();renderEst();renderIni();refresh();PINTADO=YEAR; // 09/12/2026: año con el que quedó dibujado',
  '  return R;',
  '}'].join('\n'),
[ '// 30/12/2026: al salir de una casilla lo escrito ya va a guardarse, y pintarTabla la puede cambiar (las filas para agregar no: esperan su ＋).',
  '["mtab","matab","dicbox","tipbox"].forEach(id=>$(id).addEventListener("change",e=>{const i=e.target;if(!i.matches("[data-nk],[data-nv],[data-tn]"))i.defaultValue=i.value},true));',
  'let CARGA=0;',
  'async function cargar(al){ // Fase 215: todo sale de la API (resumen + cada base por mes); 30/12/2026: por etapas y sin cifras a medias',
  '  al=al||{};const yo=++CARGA,liv=al.primero?API.livianas():null;if(liv)liv.catch(()=>{}); // las dos a la vez; si falla, se sabe al esperarla',
  '  const R=stvLimpiarTexto(await API.resumen()),V=stvLimpiarTexto(await liv);if(yo!==CARGA)return null;',
  '  const cfg=R.config||{},N={__agc:cfg.agc||{},__ini:{},__est:{}},L=R.bases.slice(),T=L.length;let n=0;',
  '  ["metas","metasI","dic","tip"].forEach(c=>{if(cfg[c])N["__"+c]=cfg[c]});',
  '  const poner=D=>{PINTADO=null;PERM=R;AGALIAS=cfg.agalias||{};DB=D;agFixDB();renderMonths();renderEst();renderIni();refresh();PINTADO=YEAR;}; // 09/12/2026: año con el que quedó dibujado',
  '  if(V){poner({...N,...V,__ini:{},__est:{}});al.primero(R)}else DB.__agc=N.__agc;',
  '  try{await Promise.all([0,1,2,3].map(async()=>{while(L.length&&yo===CARGA){const b=L.shift(),d=stvLimpiarTexto(await API.base(b.tipo,b.mes));',
  '    (b.tipo==="ventas"?N:b.tipo==="inicial"?N.__ini:N.__est)[b.mes]=d;if(al.avance&&yo===CARGA)al.avance(++n,T)}}))}catch(e){if(yo===CARGA)CARGA++;throw e} // con la primera que falla se acaba: lo que siga llegando no cuenta',
  '  if(yo!==CARGA)return null;',
  '  poner(N);return R;',
  '}'].join('\n'), 1);
X('buf=await f.arrayBuffer(),r=', 'buf=await API.leer(f),r=', 3);
X('function bajarAOA(name,aoa,hoja){const wb=', 'async function bajarAOA(name,aoa,hoja){await API.excel();const wb=', 1);
X('  bajarAOA(`ventas_${', '  await bajarAOA(`ventas_${', 1);
X('const METAS=()=>DB.__metas||(DB.__metas={});', [
  '// 30/12/2026 (internet lento): guardar tarda y al terminar se vuelve a dibujar la tabla. Solo se cambian las casillas que quedaron distintas y',
  '// nunca una con algo escrito sin guardar: antes se borraba lo escrito y se perdía el cursor. Con más o menos filas, se dibuja entera.',
  'function pintarTabla(el,html){const t=document.createElement("div");t.innerHTML=html;',
  '  const A=[...el.querySelectorAll("td,th")],B=[...t.querySelectorAll("td,th")],a=ROOT.activeElement,sin=a&&a.value!==a.defaultValue?a:null;',
  '  if(!A.length||A.length!==B.length){el.innerHTML=html;return}',
  '  A.forEach((x,i)=>{if(x.innerHTML!==B[i].innerHTML&&!(sin&&x.contains(sin)))x.replaceWith(B[i])})}',
  'const TABLA=id=>({set html(h){pintarTabla($(id),h)}});',
  '// Agregar o quitar una fila mueve las demás: esa tabla no recibe nada hasta que quede guardado.',
  'const conFilas=async(id,p,pinta)=>{$(id).inert=true;try{await p;pinta()}finally{$(id).inert=false}};',
  'const METAS=()=>DB.__metas||(DB.__metas={});'].join('\n'), 1);
for (const id of ['mtab', 'matab', 'dicbox', 'tipbox']) X(`$("${id}").innerHTML=`, `TABLA("${id}").html=`, 1);
X('delete m[b.dataset.dc];dicSave(k,m).then(renderDic)}', 'delete m[b.dataset.dc];conFilas("dicbox",dicSave(k,m),renderDic)}', 1);
X('m[c]=v;dicSave(k,m).then(renderDic)}});', 'm[c]=v;conFilas("dicbox",dicSave(k,m),renderDic)}});', 1);
X('T.splice(+b.dataset.tx,1);tipSave(T).then(renderTip)}', 'T.splice(+b.dataset.tx,1);conFilas("tipbox",tipSave(T),renderTip)}', 1);
X('T.push(v);tipSave(T).then(renderTip)}});', 'T.push(v);conFilas("tipbox",tipSave(T),renderTip)}});', 1);
X('if(g==="out")o.out.push(a);', 'if(g==="out"&&!o.out.includes(a))o.out.push(a);', 1);
X('if(g==="in")o.in.push(a);', 'if(g==="in"&&!o.in.includes(a))o.in.push(a);', 1);
X('if(e.key==="Escape"&&!$("mdl").hidden)cerrarM()});', 'if(e.key==="Escape"&&!$("mdl").hidden)cerrarM()},{signal:API.fin});', 1);
X('else if(G4V){G4V="";draw4()}});', 'else if(G4V){G4V="";draw4()}},{signal:API.fin});', 1);

{
  // sin imprimir contexto (podria traer datos): solo cual quedo
  const m = js.match(/SEED|save\(\)|idb\(|origPut|origDel|load\(\)|document\.body\.classList/i);
  if (m || !js.includes('let AGALIAS={};')) throw new Error('quedo algo del almacenamiento viejo: ' + (m ? m[0] : 'AGALIAS con valores'));
}

// Fase 224 (XSS): va antes de stvCrearApp (tambien se exporta para las pruebas).
const LIMPIAR = [
  '// Fase 224 (XSS): todo texto que entra al tablero (bases y configuracion del',
  '// servidor, o un Excel recien leido) cambia < > " \' ` por sus parecidos',
  '// tipograficos. Asi ningun dato puede abrir una etiqueta ni salirse de un',
  '// atributo aunque alguna plantilla no lo escape. Numeros y estructura no',
  '// cambian; se recorre en el sitio (bases de cientos de miles de valores).',
  'var STV_TXT_HAY = /[<>"\'`]/;',
  'var STV_TXT_RE = /[<>"\'`]/g;',
  'var STV_TXT_MAP = { \'<\': \'‹\', \'>\': \'›\', \'"\': \'”\', "\'": \'’\', \'`\': \'ˋ\' };',
  'function stvLimpiarTexto(o) {',
  '  if (typeof o === \'string\') return STV_TXT_HAY.test(o) ? o.replace(STV_TXT_RE, function (c) { return STV_TXT_MAP[c]; }) : o;',
  '  if (Array.isArray(o)) {',
  '    for (var i = 0; i < o.length; i++) { var v = o[i]; if (v !== null && typeof v !== \'number\') o[i] = stvLimpiarTexto(v); }',
  '    return o;',
  '  }',
  '  if (o && typeof o === \'object\') {',
  '    Object.keys(o).forEach(function (k) {',
  '      var v = stvLimpiarTexto(o[k]), k2 = stvLimpiarTexto(k);',
  '      if (k2 !== k) delete o[k];',
  '      o[k2] = v;',
  '    });',
  '  }',
  '  return o;',
  '}',
].join('\n');

const app = `// sura-televentas-app.js — Fase 215: logica del tablero "Televentas" de SURA.
// Es el HTML de una sola pagina que hizo Edwin (lectura de los 3 Excel por
// mes con SheetJS, calculos y graficas), sin cambiar sus formulas: lo genera
// el script de la Fase 215 desde el HTML original, con estos cambios y nada
// mas:
//   - sin SheetJS embebido (usa js/vendor/xlsx-0.20.3.full.min.js de la
//     plataforma) y SIN las constantes SEED* (datos reales precargados);
//   - corre dentro de un Shadow DOM (ROOT): sus ids y estilos no chocan con
//     los de la plataforma;
//   - lo que guardaba IndexedDB (DB, save(), Excel original) va a la API
//     (objeto API, sura-televentas.js) y el arranque lee del servidor;
//   - los alias de asesores salen del servidor (nunca nombres en el codigo).
// Quien abre el tablero y que pestanas ve: sura-televentas.js.
/* eslint-disable */
var STV_MARKUP = ${JSON.stringify(markup)};

${LIMPIAR}

function stvCrearApp(ROOT, API, ABIERTO){
const BLOQUEO = {}; // el overlay de la plataforma ya bloquea el scroll del fondo
let PERM = null;
let PINTADO = null; // 09/12/2026: año con el que cargar() o anio() dibujaron todo (null: hay que dibujar)
${js.trim()}

// leer: las 3 lecturas de Excel del HTML, para las pruebas con archivos sinteticos.
// Fase 359: años con bases (todas) y elegir el año que se ve; los meses de otros años no se mezclan.
function anios(){return [...new Set(MKT().map(k=>k.slice(0,4)))].sort()}
// 09/12/2026: con el año que ya está dibujado no se vuelve a dibujar todo (al abrir pasaba dos veces seguidas).
function anio(a){if(a===undefined)return YEAR;const n=Number(a);if(!(n>=2000&&n<=2099))return YEAR;if(n!==YEAR||PINTADO!==n){YEAR=n;renderMonths();renderEst();renderIni();refresh();PINTADO=n}try{renderMetas();renderMetaA()}catch(e){}return YEAR}
return { cargar: cargar, anios: anios, anio: anio, leer: { parseBook: parseBook, parseIni: parseIni, parseEst: parseEst } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { STV_MARKUP: STV_MARKUP, stvCrearApp: stvCrearApp, stvLimpiarTexto: stvLimpiarTexto };
`;
fs.writeFileSync(path.join(repo, 'public/js/sura-televentas-app.js'), app);
fs.writeFileSync(path.join(repo, 'public/css/sura-televentas-app.css'), css);
console.log('css', css.length, 'markup', markup.length, 'js', js.length);
