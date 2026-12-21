// scripts/gestion-humana/th-acciones-csp.js — revisión del SGSI, S8 (CSP), 21/12/2026.
// La CSP estricta no deja correr los manejadores en línea (onclick=…). En Talento humano pasan a data-onclick=… y los
// atiende public/js/acciones.js, que solo entiende llamadas a funciones con valores simples (sin eval). Los que asignaban
// variables de la app (FIL.page--, TAB='…', …) pasan a una función con nombre que hace exactamente lo mismo, y que se
// agrega al final de la app (en su mismo alcance: ve sus `let`).
// Lo usa generar-talento-humano.js al final (después de los demás reemplazos) y se aplicó una sola vez al archivo generado
// (el HTML de Edwin no está en este equipo). Cada `antes` debe aparecer el número de veces indicado.
'use strict';

// [antes, después, veces] (sobre talento-humano-app.js ya armado)
const CSP_REEMPLAZOS = [
  [`onclick="IMPF['\${q.k}']=\${JSON.stringify(o).replace(/"/g,'&quot;')};drawImp()"`, `onclick="thImpf('\${q.k}',\${JSON.stringify(o).replace(/"/g,'&quot;')})"`, 1],
  [`oninput="IMPF.numHijos=this.value"`, `oninput="thImpfNumHijos(this.value)"`, 1],
  [`onclick="FIL.page--;drawTable()"`, `onclick="thFilPagina(-1)"`, 1],
  [`onclick="FIL.page++;drawTable()"`, `onclick="thFilPagina(1)"`, 1],
  [`onclick="TAB='\${k}';drawForm(lastErrs)"`, `onclick="thTab('\${k}')"`, 1],
  [`onclick="RET.recon=RET.recon==='\${o}'?'':'\${o}';syncRet();drawRet()"`, `onclick="thRetRecon('\${o}')"`, 1],
  [`onclick="FR.motivo=FR.motivo===\${JSON.stringify(m).replace(/"/g,'&quot;')}?'':\${JSON.stringify(m).replace(/"/g,'&quot;')};vRetirados()"`, `onclick="thFrMotivo(\${JSON.stringify(m).replace(/"/g,'&quot;')})"`, 1],
  [`onclick="FR.dir=FR.sort==='\${k}'?-FR.dir:1;FR.sort='\${k}';drawRet2()"`, `onclick="thOrdenar('FR','\${k}')"`, 1],
  [`onclick="FV.dir=FV.sort==='\${k}'?-FV.dir:1;FV.sort='\${k}';drawVac()"`, `onclick="thOrdenar('FV','\${k}')"`, 1],
  [`onclick="syncPV();PV.tipo='\${o}';drawPV()"`, `onclick="thPvTipo('\${o}')"`, 1],
  [`onclick="FN.cat='';vNovedades()"`, `onclick="thFnCat('')"`, 1],
  [`onclick="FN.cat=FN.cat==='\${c}'?'':'\${c}';vNovedades()"`, `onclick="thFnCatAlternar('\${c}')"`, 1],
  [`onclick="FN.dir=FN.sort==='\${k}'?-FN.dir:1;FN.sort='\${k}';drawNov()"`, `onclick="thOrdenar('FN','\${k}')"`, 1],
  [`onclick="syncRN();RN.fFin=finSugerido(RN.tipo,RN.fIni).fin;drawRN()"`, `onclick="thRnFinSugerido()"`, 1],
  [`onclick="syncRN();const f=RN.files.splice(\${i},1)[0];if(!f.nuevo)RN.quitar.push(f.id);drawRN()"`, `onclick="thRnQuitarArchivo(\${i})"`, 1],
  [`onclick="go(PVOLVER)"`, `onclick="thVolverPerfil()"`, 1],
  [`onclick="PTAB='\${k}';vPerfil()"`, `onclick="thPtab('\${k}')"`, 1],
  [`onclick="PFILT='\${k}';vPerfil()"`, `onclick="thPfilt('\${k}')"`, 1],
  [`onclick="Object.assign(FA,{anio:'',mes:'',area:'',causa:'',cargo:'',fuente:'',q:'',page:0});vAusentismo()"`, `onclick="thFaLimpiar()"`, 1],
  [`onclick="FA.tq='';FA.page=0;ausTabla(AUS_C);$('#ausTQ').value=''"`, `onclick="thFaLimpiarBusqueda()"`, 1],
  [`onclick="FA.dir=FA.sort==='\${c}'?-FA.dir:1;FA.sort='\${c}';vAusentismo()"`, `onclick="thOrdenar('FA','\${c}')"`, 1],
  [`onclick="FA.page--;ausTabla(AUS_C)"`, `onclick="thFaPagina(-1)"`, 1],
  [`onclick="FA.page++;ausTabla(AUS_C)"`, `onclick="thFaPagina(1)"`, 1],
  [`onclick="AUSCFG=Object.assign(AUSCFG,{div:30,diasEmp:2,pEmpInc:66.67,pEPS:66.67,pARL:100,pOtras:100});saveAus();ausParam();toast('Valores restablecidos')"`, `onclick="thAusRestablecer()"`, 1],
  [`onchange="MES=+this.value;vCumple()"`, `onchange="thMes(this.value)"`, 1],
  [`onclick="ASUB='\${k}';vAdmin()"`, `onclick="thAsub('\${k}')"`, 1],
  [`onclick="ACAT='\${x.k}';vAdmin()"`, `onclick="thAcat('\${x.k}')"`, 1],
  [`onchange="impxElegir(this.files[0]);this.value=''"`, `onchange="thImpxElegir(this)"`, 1],
  [`onclick="$('#impxF').click()"`, `onclick="thImpxAbrir()"`, 2],
  [`onclick="IMPX.tab='\${k}';drawImpX()"`, `onclick="thImpxTab('\${k}')"`, 1],
  [`onchange="IMPX.cc.f=this.value"`, `onchange="thImpxCc('f',this.value)"`, 1],
  [`onchange="IMPX.cc.m=this.value"`, `onchange="thImpxCc('m',this.value)"`, 1],
  [`oninput="IMPX.cc.o=this.value"`, `oninput="thImpxCc('o',this.value)"`, 1],
];

// Las funciones nuevas: cada una hace lo mismo que el manejador que reemplaza.
const CSP_FUNCIONES = `
/* SinCo (S8, CSP 21/12/2026): lo que hacían los manejadores en línea que asignaban variables (ver th-acciones-csp.js). */
function thImpf(k,v){IMPF[k]=v;drawImp()}
function thImpfNumHijos(v){IMPF.numHijos=v}
function thFilPagina(d){d<0?FIL.page--:FIL.page++;drawTable()}
function thTab(k){TAB=k;drawForm(lastErrs)}
function thRetRecon(o){RET.recon=RET.recon===o?'':o;syncRet();drawRet()}
function thFrMotivo(m){FR.motivo=FR.motivo===m?'':m;vRetirados()}
function thOrdenar(cual,k){const F=cual==='FR'?FR:cual==='FV'?FV:cual==='FN'?FN:FA;F.dir=F.sort===k?-F.dir:1;F.sort=k;if(cual==='FR')drawRet2();else if(cual==='FV')drawVac();else if(cual==='FN')drawNov();else vAusentismo()}
function thPvTipo(o){syncPV();PV.tipo=o;drawPV()}
function thFnCat(c){FN.cat=c;vNovedades()}
function thFnCatAlternar(c){FN.cat=FN.cat===c?'':c;vNovedades()}
function thRnFinSugerido(){syncRN();RN.fFin=finSugerido(RN.tipo,RN.fIni).fin;drawRN()}
function thRnQuitarArchivo(i){syncRN();const f=RN.files.splice(i,1)[0];if(!f.nuevo)RN.quitar.push(f.id);drawRN()}
function thVolverPerfil(){go(PVOLVER)}
function thPtab(k){PTAB=k;vPerfil()}
function thPfilt(k){PFILT=k;vPerfil()}
function thFaLimpiar(){Object.assign(FA,{anio:'',mes:'',area:'',causa:'',cargo:'',fuente:'',q:'',page:0});vAusentismo()}
function thFaLimpiarBusqueda(){FA.tq='';FA.page=0;ausTabla(AUS_C);$('#ausTQ').value=''}
function thFaPagina(d){d<0?FA.page--:FA.page++;ausTabla(AUS_C)}
function thAusRestablecer(){AUSCFG=Object.assign(AUSCFG,{div:30,diasEmp:2,pEmpInc:66.67,pEPS:66.67,pARL:100,pOtras:100});saveAus();ausParam();toast('Valores restablecidos')}
function thMes(v){MES=+v;vCumple()}
function thAsub(k){ASUB=k;vAdmin()}
function thAcat(k){ACAT=k;vAdmin()}
function thImpxElegir(inp){impxElegir(inp.files[0]);inp.value=''}
function thImpxAbrir(){$('#impxF').click()}
function thImpxTab(k){IMPX.tab=k;drawImpX()}
function thImpxCc(c,v){IMPX.cc[c]=v}
`;

// on<evento>=" → data-on<evento>=" (mismo texto), solo como atributo de HTML (precedido de espacio, o de ` cuando el
// atributo sale de una plantilla: ${x?`onclick="…"`:''}).
const aData = (s) => s.replace(/([\s`])on(click|change|input|keydown|submit)=(\\?["'])/g, '$1data-on$2=$3');

// El <script> que atiende los data-on*: primero en el <head> de la página, antes de la hoja de estilos.
const LINK_CSS = '<link rel="stylesheet" href="talento-humano.css">';
const SCRIPT_ACCIONES = '<!-- S8 (CSP): atiende los data-onclick=… (sin eval). -->\n<script src="../js/acciones.js"></script>';

// Lo que no puede quedar: un manejador en línea (la CSP estricta no lo deja correr).
const RE_EN_LINEA = /[\s"'`]on(?:click|change|input|keydown|submit|load|error|focus|blur)\s*=\s*\\?["']/;

function contar(texto, buscado) { return texto.split(buscado).length - 1; }

// pagina = talento-humano.html, app = talento-humano-app.js (los dos ya armados). Devuelve los dos sin manejadores en
// línea. Falla si algo no está como se espera (el HTML de Edwin cambió): mejor parar que publicar una app rota.
function aplicarCsp(pagina, app) {
  for (const [antes, despues, veces] of CSP_REEMPLAZOS) {
    const n = contar(app, antes);
    if (n !== veces) throw new Error(`th-acciones-csp: «${antes.slice(0, 60)}» aparece ${n} veces (se esperaban ${veces})`);
    app = app.split(antes).join(despues);
  }
  app = aData(app).trim() + '\n' + CSP_FUNCIONES.trim() + '\n';
  if (contar(pagina, LINK_CSS) !== 1) throw new Error('th-acciones-csp: no encontré la hoja de estilos en la página');
  pagina = aData(pagina).replace(LINK_CSS, SCRIPT_ACCIONES + '\n' + LINK_CSS);
  for (const [nombre, t] of [['talento-humano.html', pagina], ['talento-humano-app.js', app]]) {
    const m = t.match(RE_EN_LINEA);
    if (m) throw new Error(`th-acciones-csp: quedó un manejador en línea en ${nombre}: ${t.slice(m.index, m.index + 60)}`);
  }
  return { pagina, app };
}

module.exports = { CSP_REEMPLAZOS, CSP_FUNCIONES, aData, aplicarCsp, RE_EN_LINEA };
