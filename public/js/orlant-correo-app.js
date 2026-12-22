// orlant-correo-app.js — «Gestión correo» de ORLANT (el HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-correo.js: no editar a mano. Las reglas, los textos y las gráficas son los del HTML; lo que
// guardaba el navegador va a /api/orlant/correo (objeto API, orlant-correo.js) y la vista (supervisor o asesora) la decide el
// servidor. Corre dentro de un Shadow DOM (ROOT) con los estilos de css/orlant-gestion-app.css. Los manejadores van en
// data-on…="COapp.<función>(…)" (js/acciones.js).
/* eslint-disable */
var CORREO_MARKUP = "<div class=\"ina-app\">\n<div class=\"vacio\" id=\"coCargando\" role=\"status\">Cargando…</div>\n<div id=\"coAsesor\" class=\"hidden\">\n    <div class=\"main\">\n      <div id=\"coPanelAs\">\n        <div class=\"co-grid\">\n          <div class=\"card\"><h3>Registrar correo</h3><div id=\"coForm\" tabindex=\"-1\"></div></div>\n          <div><div class=\"card fila filtros-gr\" style=\"padding:12px 16px\"><div class=\"f\" style=\"min-width:260px\">Mes<div id=\"coAMesBox\"></div></div></div>\n            <div class=\"kpis\" id=\"coKpisAs\"></div>\n            <div class=\"card\"><h3>Mis correos por día</h3><p class=\"nota\" id=\"coMiLineaN\">Mes actual, días hábiles</p><div id=\"coMiLinea\"></div></div>\n            <div class=\"card\"><h3>Mis registros</h3><p class=\"nota\" id=\"coMisRegN\"></p><div id=\"coMisReg\"></div></div></div>\n        </div>\n      </div>\n    </div>\n  </div>\n  <div id=\"coSup\" class=\"hidden\">\n    <nav class=\"tabs\" id=\"coTabs\" aria-label=\"Secciones del supervisor\">\n      <button data-t=\"asesores\" class=\"act\" data-onclick=\"COapp.coTab('asesores')\">Asesores</button>\n      <button data-t=\"campos\" data-onclick=\"COapp.coTab('campos')\">Campos</button>\n      <button data-t=\"registros\" data-onclick=\"COapp.coTab('registros')\">Registros</button>\n      <button data-t=\"gestiones\" data-onclick=\"COapp.coTab('gestiones')\">Gestiones</button>\n    </nav>\n    <div class=\"main\">\n      <div id=\"coTAsesores\"></div>\n      <div id=\"coTCampos\" class=\"hidden\"></div>\n      <div id=\"coTGestiones\" class=\"hidden\">\n        <div class=\"card fila filtros-gr\" style=\"padding:12px 16px\">\n          <div class=\"f\" style=\"min-width:230px\">Mes<div id=\"coMesBox\"></div></div>\n          <label class=\"f\">Asesor<select class=\"inp\" id=\"coGAs\" data-onchange=\"COapp.coPintarGestiones()\"></select></label>\n          <button class=\"btn\" style=\"align-self:flex-end\" data-onclick=\"COapp.coLimpiarG()\">Limpiar</button>\n        </div>\n        <div class=\"kpis\" id=\"coGKpis\"></div>\n        <div class=\"sec-gest\">\n          <div class=\"sec-h\"><span class=\"pill\">Línea de tiempo</span><div style=\"flex:1\"><h2>Gestiones de correo</h2><p id=\"coGNota1\"></p></div><div class=\"seg\" id=\"coGSeg\"><button class=\"act\" data-g=\"d\" aria-pressed=\"true\" data-onclick=\"COapp.coGran('d')\">Por día</button><button data-g=\"s\" aria-pressed=\"false\" data-onclick=\"COapp.coGran('s')\">Por semana</button><button data-g=\"m\" aria-pressed=\"false\" data-onclick=\"COapp.coGran('m')\">Por mes</button></div></div>\n          <div class=\"card\"><h3>Correos en el tiempo</h3><p class=\"nota\">Cantidad de correos registrados (suma del campo Cantidad); solo días hábiles</p><div id=\"coGTotal\"></div></div>\n          <div class=\"card\"><h3>Correos por asesor</h3><p class=\"nota\" id=\"coGAsesorN\">Una línea por asesor, de mayor a menor</p><div id=\"coGAsesor\"></div></div>\n        </div>\n      </div>\n      <div id=\"coTRegistros\" class=\"hidden\">\n        <div class=\"card fila filtros-gr\" style=\"padding:12px 16px\">\n          <div class=\"f\" style=\"min-width:230px\">Mes<div id=\"coRMesBox\"></div></div>\n          <label class=\"f\">Asesor<select class=\"inp\" id=\"coFAs\" data-onchange=\"COapp.coPintarRegistros()\"></select></label>\n          <label class=\"f co-medio\">Desde<input type=\"date\" class=\"inp\" id=\"coFD\" data-onchange=\"COapp.coFechaCambio()\"></label>\n          <label class=\"f co-medio\">Hasta<input type=\"date\" class=\"inp\" id=\"coFH\" data-onchange=\"COapp.coFechaCambio()\"></label>\n          <span id=\"coFCampos\" class=\"fila\"></span>\n          <span style=\"flex:1\"></span>\n          <button class=\"btn\" style=\"align-self:flex-end\" data-onclick=\"COapp.coLimpiarF()\">Limpiar</button>\n          <button class=\"btn pri\" style=\"align-self:flex-end\" data-onclick=\"COapp.coExportar()\">Exportar a Excel</button>\n        </div>\n        <div class=\"kpis\" id=\"coKpis\"></div>\n        <div class=\"gr-grid\" id=\"coResumen\"></div>\n        <div class=\"card\"><h3>Registros</h3><p class=\"nota\" id=\"coRegInfo\"></p><div id=\"coRegTabla\"></div></div>\n      </div>\n    </div>\n  </div>\n<div id=\"dlg\"></div>\n<div id=\"toast\" role=\"status\"></div>\n<div id=\"tip\" aria-hidden=\"true\"></div>\n</div>";

function correoCrearApp(ROOT, API, ABIERTO){
/* Plataforma: lo que guardaba IndexedDB vive en el servidor (/api/orlant/correo, server/orlant-correo.js). Los registros llegan por
   meses (TENGO: los que ya están aquí): abrir solo baja el mes actual. REV es la última lectura: si nada cambió desde ella, el
   servidor manda solo los meses que faltan. */
let CO={ asesores:[], porActivar:[], campos:[], registros:[], meses:[], version:0 };
let VISTA=null, REV='', TENGO=new Set(), FESTIVOS=new Set(), DESFASE=0, coAsesor=null;
let coTabAct='asesores', coClave='', guardando=false, enCurso=Promise.resolve();
let COFORM=null, COPINT=null; // la versión de los campos con la que se pintó el formulario, y los campos que muestra «Campos»
const coBusq={}, CO_MF_BIEN={}; // lo buscado en las opciones de cada campo; la última selección de meses que sí se leyó

/* ---------- Utilidades ---------- */
const $ = id => ROOT.getElementById(id);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2 = n => String(n).padStart(2,'0');
function isoLocal(d){ return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }
function verFecha(s, conHora){
  if(!s) return '';
  const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2})/); if(!m) return esc(s);
  const f=`${m[3]}/${m[2]}/${m[1]}`;
  return (conHora && !(m[4]==='00'&&m[5]==='00')) ? `${f} ${m[4]}:${m[5]}` : f;
}
let tt; function toast(t){ const e=$('toast'); e.textContent=t; e.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>e.classList.remove('on'),3200); }
const confirmar=(mensaje,o={})=>dialogo({mensaje:esc(mensaje),...o});
const pedirTexto=(titulo,valor,{mensaje,ok})=>dialogo({titulo,input:valor,mensaje:esc(mensaje),ok});
function marcarPestana(sel,t){
  ROOT.querySelectorAll(sel).forEach(b=>{ const on=b.dataset.t===t; b.classList.toggle('act',on); if(on) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
}
function tecla(e){
  const m=ROOT.querySelector('#dlg .modal')||ROOT.querySelector('#alertaRell .modal')||ROOT.querySelector('#modal .modal'); if(!m) return;
  if(e.key==='Escape'){ const x=m.querySelector('.x'); if(x){ e.stopPropagation(); x.click(); } return; }
  if(e.key!=='Tab') return;
  const l=[...m.querySelectorAll('button,input,select,textarea')].filter(x=>!x.disabled && x.offsetParent!==null), i=l.indexOf(ROOT.activeElement);
  if(!l.length || (e.shiftKey ? i>0 : i<l.length-1)) return;
  e.preventDefault(); l[e.shiftKey?l.length-1:0].focus();
}
function ubicarListas(){
  const borde=ROOT.querySelector('.ina-app').getBoundingClientRect().right-8;
  ROOT.querySelectorAll('.ms-pan:not(.hidden)').forEach(p=>{ p.style.left=p.style.right=''; if(p.getBoundingClientRect().right>borde){ p.style.left='auto'; p.style.right='0'; } });
}
/* ---------- Gráficas ---------- */
const PAL=[1,2,3,4,5,6,7,8].map(n=>'var(--serie-'+n+')');
const OTRO='var(--g-otros)', C_SUP='var(--c-surface)';
const G_LIN=PAL[0]; // correos
function kpiH(lbl,val,sub,tono){ return `<div class="kpi${tono?' t-'+tono:''}"><small>${lbl}</small><b>${val}</b>${sub?`<em>${sub}</em>`:''}</div>`; }
function tipShow(e,h){ const t=$('tip'); t.innerHTML=h; t.classList.add('on'); const x=e.clientX+14, y=e.clientY+14;
  t.style.left=Math.min(x,innerWidth-t.offsetWidth-10)+'px'; t.style.top=Math.min(y,innerHeight-t.offsetHeight-10)+'px'; }
const MESES_L=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const mesLargo=m=>`${MESES_L[+m.slice(5,7)-1]} ${m.slice(0,4)}`;
const dm=s=>`${s.slice(8,10)}/${s.slice(5,7)}`;
const MESES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const mesTxt=s=>`${MESES[+s.slice(5,7)-1]} ${s.slice(2,4)}`;
const pct=(a,b)=>b?Math.round(a*1000/b)/10:0;
const fmt=n=>Number(n).toLocaleString('es-CO');
const anchoDe=id=>Math.max(280,($(id).clientWidth||600));
const vacioG=t=>`<div class="vacio">${t||'Sin datos para estos filtros.'}</div>`;
function escala(m){ m=Math.max(1,m); const raw=m/4, mag=Math.pow(10,Math.floor(Math.log10(raw)));
  let paso=[1,2,5,10].map(k=>k*mag).find(v=>v>=raw); if(paso<1) paso=1; const max=Math.ceil(m/paso)*paso;
  const marcas=[]; for(let v=0; v<=max+1e-9; v+=paso) marcas.push(Math.round(v*100)/100); return {max,marcas}; }
function leyenda(items){ return `<div class="leyenda">${items.map(i=>`<span><i style="background:${i.color}"></i>${esc(i.nombre)}</span>`).join('')}</div>`; }
const leyendaRef=t=>`<div class="leyenda"><span><i class="ref"></i>${t}</span></div>`;
function lineaSVG(id,cats,series,{fmtX=dm,tipX=d=>`${dm(d)}/${d.slice(0,4)}`,ref=null}={}){
  const W=anchoDe(id),H=250,L=44,R=30,T=16,B=30, iw=W-L-R, ih=H-T-B;
  const esc_=escala(Math.max(1,...series.flatMap(s=>s.vals),ref&&ref.v||0)), max=esc_.max;
  const x=i=> L+(cats.length<2? iw/2 : i*iw/(cats.length-1)), y=v=> T+ih-v*ih/max;
  let g=`<rect x="${L-10}" y="${T-8}" width="${iw+20}" height="${ih+8}" rx="10" fill="var(--g-carril)"/>`;
  esc_.marcas.forEach((v,k)=>{ const yy=y(v); g+=`<line class="${k?'grid':'eje'}" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-14}" y="${yy+4}" text-anchor="end">${fmt(v)}</text>`; });
  const paso=Math.max(1,Math.ceil(cats.length/Math.max(4,Math.floor(iw/70))));
  cats.forEach((d,i)=>{ const ult=i===cats.length-1; if(ult||(i%paso===0&&cats.length-1-i>=Math.ceil(paso*0.6))) g+=`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${fmtX(d)}</text>`; });
  if(ref&&ref.v>0){ const yy=y(ref.v); g+=`<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" stroke="var(--c-text-2)" stroke-width="1.3" stroke-dasharray="6 5" opacity=".8"/>`; }
  // cruz y tooltip por columna (van debajo de las líneas para no taparlas)
  const cw=cats.length<2? iw : iw/(cats.length-1);
  cats.forEach((d,i)=>{ const tip=`<b>${tipX(d)}</b><br>`+series.map(s=>`<span style="color:${s.color}">●</span> ${esc(s.nombre)}: <b>${fmt(s.vals[i])}</b>`).join('<br>')+(ref&&ref.v>0?`<br><span style="opacity:.75">┄ ${esc(ref.txt)}: ${fmt(ref.v)}</span>`:'');
    g+=`<g class="hov" data-tip="${esc(tip)}"><rect x="${x(i)-cw/2}" y="${T-8}" width="${cw}" height="${ih+8}" fill="transparent"/><line class="cruz" x1="${x(i)}" x2="${x(i)}" y1="${T-4}" y2="${T+ih}"/></g>`; });
  series.forEach(s=>{ g+=`<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pointer-events="none" points="${s.vals.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`; });
  if(cats.length<=45) series.forEach(s=>s.vals.forEach((v,i)=>{ g+=`<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${s.color}" stroke="${C_SUP}" stroke-width="2" pointer-events="none"/>`; }));
  if(series.length<=4&&cats.length){ const et=series.map(s=>{ const v=s.vals[s.vals.length-1]; return {v,yy:y(v)-8,color:s.color}; }).sort((a,b)=>a.yy-b.yy);
    for(let i=1;i<et.length;i++) if(et[i].yy-et[i-1].yy<13) et[i].yy=et[i-1].yy+13;
    et.forEach(e=>{ g+=`<text x="${x(cats.length-1)+8}" y="${e.yy}" class="val">${fmt(e.v)}</text>`; }); }
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
/* ---------- Filtro de mes ---------- */
function coMF(k){ return CO_MF[k]||(CO_MF[k]={sel:new Set([ahora().slice(0,7)]),abierto:false}); }
function coMFReset(k){ CO_MF[k]={sel:new Set([ahora().slice(0,7)]),abierto:false}; }
function coMFTexto(k,largo){ const s=coMF(k).sel, act=ahora().slice(0,7); if(!s) return 'Todos los meses'; if(!s.size) return 'Ningún mes';
  if(s.size===1){ const m=[...s][0]; return mesLargo(m)+(!largo&&m===act?' (mes actual)':''); }
  return largo?[...s].sort().map(mesLargo).join(', '):`${s.size} meses`; }
function coMFCorto(k){ const s=coMF(k).sel; return !s?'todos los meses':!s.size?'ningún mes':s.size===1?mesLargo([...s][0]):`${s.size} meses`; }
function coMFPintar(k){ const f=coMF(k), ops=coMFOpciones(k), act=ahora().slice(0,7);
  $(CO_MF_BOX[k]).innerHTML=`<div class="ms coms" data-k="${k}"><button type="button" class="inp ms-btn" data-onclick="COapp.coMFToggle('${k}')"><span>${esc(coMFTexto(k))}</span><span aria-hidden="true">▾</span></button>
    <div class="ms-pan ${f.abierto?'':'hidden'}" style="min-width:330px"><div class="ms-list">${ops.map(([m,n])=>`<label><input type="checkbox" value="${m}" ${!f.sel||f.sel.has(m)?'checked':''} data-onchange="COapp.coMFMarcar('${k}',this)"> <span>${mesLargo(m)}${m===act?' <b>(mes actual)</b>':''} <span class="muted">(${fmt(n)} ${n===1?'correo':'correos'})</span></span></label>`).join('')}</div>
    <div class="ms-acc"><span><button type="button" class="enl" data-onclick="COapp.coMFSolo('${k}')">Solo mes actual</button> · <button type="button" class="enl" data-onclick="COapp.coMFTodos('${k}')">Todos los meses</button></span><button type="button" class="enl listo" data-onclick="COapp.coMFCerrar('${k}')">Listo</button></div></div></div>`; }
function coMFToggle(k){ const f=coMF(k); f.abierto=!f.abierto; coMFPintar(k); }
function coMFCerrar(k){ coMF(k).abierto=false; coMFPintar(k); }
function coFinMes(m){ const [y,mm]=m.split('-').map(Number); return `${m}-${p2(new Date(y,mm,0).getDate())}`; }
function coDiasPeriodo(l,sel){ const hoy=ahora().slice(0,10); let ini,fin;
  if(sel){ if(!sel.size) return []; const ms=[...sel].sort(); ini=ms[0]+'-01'; fin=coFinMes(ms[ms.length-1]); }
  else { const f=l.map(r=>r.fecha.slice(0,10)).sort(); if(!f.length) return []; ini=f[0]; fin=hoy; }
  if(fin>hoy) fin=hoy; if(ini>fin) return [];
  let dias=diasHabiles(ini,fin); l.forEach(r=>{ const d=r.fecha.slice(0,10); if(d>=ini&&d<=fin&&!dias.includes(d)) dias.push(d); }); dias.sort();
  if(sel) dias=dias.filter(d=>sel.has(d.slice(0,7))); return dias; }

/* ---------- Gestiones de correo: línea de tiempo ---------- */
/* Filtro de mes: g = Gestiones y r = Registros (supervisor), as = perfil del asesor. Arranca en el mes actual; sel = null son todos. */
const CO_MF={}, CO_MF_BOX={g:'coMesBox',r:'coRMesBox',as:'coAMesBox'};
// Cambió el periodo: si faltan meses, los pide y pinta cuando ya están. Si no se pudieron leer, el filtro vuelve a donde estaba.
async function coMFCb(k){
  if(coFaltanMeses() && !await refrescar()){ coMF(k).sel=k in CO_MF_BIEN?CO_MF_BIEN[k]:new Set([ahora().slice(0,7)]); return coMFPintar(k); }
  CO_MF_BIEN[k]=coMF(k).sel;
  if(k==='g') coPintarGestiones(); else if(k==='r'){ coLlenarCampos(); coPintarRegistros(); } else { coFormAlDia(); coPintarMios(); }
}
function coMFOpciones(k){ const m=new Map([[ahora().slice(0,7),0]]); CO.meses.forEach(x=>m.set(x.mes,x.correos));
  return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])); }
function coMFEn(k,r){ const s=coMF(k).sel; return !s||s.has(r.fecha.slice(0,7)); }
function coMFSolo(k){ coMF(k).sel=new Set([ahora().slice(0,7)]); coMFSinFechas(k); coMFPintar(k); coMFCb(k); }
function coMFTodos(k){ coMF(k).sel=null; coMFPintar(k); coMFCb(k); }
function coMFMarcar(k,el){ const f=coMF(k), s=new Set(f.sel||coMFOpciones(k).map(x=>x[0])); el.checked?s.add(el.value):s.delete(el.value); f.sel=s;
  coMFSinFechas(k); ROOT.querySelector(`#${CO_MF_BOX[k]} .ms-btn span`).textContent=coMFTexto(k); coMFCb(k); }
// En Registros, elegir meses reemplaza el rango Desde/Hasta, y escribir un rango pasa el mes a «Todos los meses».
function coMFSinFechas(k){ if(k==='r'){ $('coFD').value=''; $('coFH').value=''; } }
function coFechaCambio(){ if($('coFD').value||$('coFH').value){ coMF('r').sel=null; coMFPintar('r'); } coMFCb('r'); }
ROOT.addEventListener('click',e=>{ const box=e.target.closest('.coms');
  Object.keys(CO_MF).forEach(k=>{ const f=CO_MF[k]; if(f.abierto&&(!box||box.dataset.k!==k)){ f.abierto=false; coMFPintar(k); } }); });
function coLlenarGestiones(){ coLlenarAs('coGAs'); coMFPintar('g'); }
let CO_GRAN='d';
function coGranSel(g){ CO_GRAN=g; ROOT.querySelectorAll('#coGSeg button').forEach(b=>{ b.classList.toggle('act',b.dataset.g===g); b.setAttribute('aria-pressed',String(b.dataset.g===g)); }); }
function coGran(g){ coGranSel(g); coPintarGestiones(); }
// Color fijo por asesor según su volumen total (lo suma el servidor), para que no cambie al filtrar.
function coColoresAs(){ return new Map(CO.asesores.filter(a=>a.correos>0).sort((a,b)=>b.correos-a.correos).slice(0,PAL.length).map((a,i)=>[a.id,PAL[i]])); }
function coLimpiarG(){ $('coGAs').value=''; coGranSel('d'); coMFReset('g'); coMFPintar('g'); coMFCb('g'); }
function coLunes(f){ const d=new Date(f.slice(0,10)+'T00:00:00'); d.setDate(d.getDate()-((d.getDay()+6)%7)); return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`; }
function coRegsGestion(){ const as=$('coGAs').value; return CO.registros.filter(r=>(!as||r.asesor===as)&&coMFEn('g',r)); }
// días hábiles del periodo elegido (hasta hoy) + cualquier día con registros
function coPintarGestiones(){
  if(!$('coTGestiones')||$('coTGestiones').classList.contains('hidden')) return;
  const l=coRegsGestion(), dias=coDiasPeriodo(l,coMF('g').sel), gran=CO_GRAN, sum=x=>x.reduce((t,r)=>t+(r.cantidad||0),0), tot=sum(l);
  const porDia=new Map(); l.forEach(r=>{ const d=r.fecha.slice(0,10); porDia.set(d,(porDia.get(d)||0)+(r.cantidad||0)); });
  let mejor=null; porDia.forEach((n,d)=>{ if(!mejor||n>mejor[1]) mejor=[d,n]; });
  $('coGKpis').innerHTML=[kpiH('Correos (cantidad)',fmt(tot),'Suma del campo Cantidad'),kpiH('Registros',fmt(l.length),'Formularios guardados'),
    kpiH('Promedio por día hábil',dias.length?fmt(Math.round(tot/dias.length*10)/10):'0',`Correos ÷ ${fmt(dias.length)} días hábiles`),
    kpiH('Día con más correos',mejor?fmt(mejor[1]):'—',mejor?'el '+verFecha(mejor[0]+' 00:00'):'Sin registros'),kpiH('Asesores con registros',fmt(new Set(l.map(r=>r.asesor)).size),'Que registraron correos')].join('');
  $('coGNota1').innerHTML=`Correos de <b>${esc(coMFTexto('g',true))}</b>${$('coGAs').value?' · '+esc(coNomAs($('coGAs').value)):''} · agrupados por ${gran==='d'?'día':gran==='s'?'semana':'mes'}`;
  let cats,key,fmtX,tipX;
  if(gran==='s'){ cats=[...new Set(dias.map(coLunes))]; key=r=>coLunes(r.fecha); fmtX=x=>'Sem '+dm(x); tipX=x=>'Semana del '+verFecha(x+' 00:00'); }
  else if(gran==='m'){ cats=[...new Set(dias.map(d=>d.slice(0,7)))]; key=r=>r.fecha.slice(0,7); fmtX=mesTxt; tipX=mesLargo; }
  else { cats=dias; key=r=>r.fecha.slice(0,10); fmtX=dm; tipX=x=>verFecha(x+' 00:00')+(x===ahora().slice(0,10)?' · hoy (en curso)':''); }
  if(!cats.length||!l.length){ ['coGTotal','coGAsesor'].forEach(id=>$(id).innerHTML=vacioG('No hay registros de correo para este periodo.')); return; }
  const opts={fmtX,tipX};
  const serie=(nombre,color,fil)=>{ const m=new Map(); l.filter(fil).forEach(r=>{ const k=key(r); m.set(k,(m.get(k)||0)+(r.cantidad||0)); }); return {nombre,color,vals:cats.map(c=>m.get(c)||0)}; };
  { const uni=gran==='d'?'día hábil':gran==='s'?'semana':'mes', prom=Math.round(tot/cats.length*10)/10;
    $('coGTotal').innerHTML=lineaSVG('coGTotal',cats,[serie('Correos',G_LIN,()=>true)],{...opts,ref:{v:prom,txt:'Promedio por '+uni}})+leyendaRef(`Promedio por ${uni}: <b>${fmt(prom)}</b> correos`); }
  const asT=new Map(); l.forEach(r=>asT.set(r.asesor,(asT.get(r.asesor)||0)+(r.cantidad||0)));
  const ases=[...asT.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
  const colA=coColoresAs(), sA=ases.filter(id=>colA.has(id)).map(id=>serie(coNomAs(id),colA.get(id),r=>r.asesor===id)), resto=new Set(ases.filter(id=>!colA.has(id)));
  if(resto.size) sA.push(serie('Otros asesores',OTRO,r=>resto.has(r.asesor)));
  $('coGAsesorN').textContent=resto.size?'Cada asesor conserva su color; los de menos volumen se agrupan en "Otros asesores"':'Una línea por asesor, de mayor a menor';
  $('coGAsesor').innerHTML=lineaSVG('coGAsesor',cats,sA,opts)+leyenda(sA.map((x,i)=>({...x,nombre:`${x.nombre} (${fmt(x.vals.reduce((a,b)=>a+b,0))})`})));
}
let rzT; addEventListener('resize',()=>{ clearTimeout(rzT); rzT=setTimeout(()=>{ if(!ABIERTO()) return; if(VISTA==='asesor') coPintarMios(); else if(VISTA==='supervisor') coPintarGestiones(); },220); });
ROOT.addEventListener('mousemove',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(el) tipShow(e,el.dataset.tip); else $('tip').classList.remove('on'); });
ROOT.addEventListener('keydown',tecla);
ROOT.addEventListener('click',ubicarListas);
const coCampo=id=>CO.campos.find(c=>c.id===id);
const coNomAs=id=>{ const a=CO.asesores.find(x=>x.id===id); return a?a.nombre:'—'; };

/* ---------- Asesor ---------- */
// Un campo sin opciones todavía no se pide (el supervisor lo acaba de crear).
function coPintarForm(antes){
  const a=antes||{cant:'1',obs:'',valores:{}};
  COFORM=CO.version; if(!antes) coClave=API.clave();
  $('coForm').innerHTML = `<div class="co-form">
    <label class="f">Cantidad *<input type="number" min="1" step="1" inputmode="numeric" class="inp" id="coCant" value="${esc(a.cant)}"></label>
    ${CO.campos.filter(c=>c.opciones.length).map(c=>{ const v=c.opciones.includes(a.valores[c.id])?a.valores[c.id]:'';
      return `<label class="f" for="coV_${c.id}">${esc(c.nombre)}${c.obligatorio?' *':''}${c.opciones.length>25
        ? `<input class="inp coVal" id="coV_${c.id}" data-c="${c.id}" list="coList_${c.id}" placeholder="Escribe para buscar…" value="${esc(v)}"><datalist id="coList_${c.id}">${c.opciones.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`
        : `<select class="inp coVal" id="coV_${c.id}" data-c="${c.id}"><option value="">Selecciona…</option>${c.opciones.map(o=>`<option${o===v?' selected':''}>${esc(o)}</option>`).join('')}</select>`}</label>`; }).join('')}
    <label class="f">Observación (opcional)<textarea class="inp" id="coObs" rows="2" maxlength="2000">${esc(a.obs)}</textarea></label>
    <p class="muted co-nota">La fecha y hora se registran automáticamente al guardar.</p>
    <button class="btn ok" id="coBtnReg" data-onclick="COapp.coRegistrar()">Registrar correo</button></div>`;
}
async function coRegistrar(){
  const cant=Number($('coCant').value); if(!Number.isInteger(cant)||cant<1){ $('coCant').focus(); return toast('La cantidad debe ser un número entero, mínimo 1'); }
  const valores={};
  for(const el of ROOT.querySelectorAll('#coForm .coVal')){ const c=coCampo(el.dataset.c), v=el.value.trim();
    if(!v && c.obligatorio){ el.focus(); return toast(`Completa el campo ${c.nombre}`); }
    if(v && !c.opciones.includes(v)){ el.focus(); return toast(`"${v}" no está en la lista de ${c.nombre}. Elige una opción de la lista.`); }
    valores[c.id]=v; }
  if(guardando) return;
  guardando=true; $('coBtnReg').disabled=true;
  // «clave» es la misma mientras no se guarde: si la red falla y se vuelve a enviar, el servidor no lo cuenta dos veces.
  const {r,leyo}=await accion(()=>API.registrar({version:CO.version,clave:coClave,cantidad:cant,valores,obs:$('coObs').value.trim()}),'No se guardó');
  guardando=false; if(VISTA===null) return;
  $('coBtnReg').disabled=false;
  if(!r) return coPintarAsesora();
  if(!coMFEn('as',r)) coMFReset('as');
  coMFPintar('as'); coPintarForm(); coPintarMios(); $('coForm').focus();
  const n=`(${fmt(r.cantidad)} ${r.cantidad===1?'correo':'correos'})`;
  toast(r.repetido?`Ese registro ya había quedado guardado ${n}. Si cambiaste algo, elimínalo y vuelve a registrarlo.`:`Registro guardado ${n}`+(leyo?'':'. No se pudo actualizar la lista.'));
}
function coPintarMios(){
  const hoy=ahora().slice(0,10), sum=l=>l.reduce((t,r)=>t+(r.cantidad||0),0), sel=coMF('as').sel, per=coMFCorto('as');
  const todos=CO.registros.filter(r=>r.asesor===coAsesor), mios=todos.filter(r=>coMFEn('as',r)).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const tot=sum(mios), dias=coDiasPeriodo(mios,sel);
  const unMes=sel&&sel.size===1, perM=esc(per.charAt(0).toUpperCase()+per.slice(1)), prom=dias.length?Math.round(tot/dias.length*10)/10:0;
  $('coKpisAs').innerHTML=[kpiH(unMes?'Correos del mes':'Correos del periodo',fmt(tot),perM),kpiH(unMes?'Registros del mes':'Registros del periodo',fmt(mios.length),perM),
    kpiH('Promedio por día hábil',fmt(prom),`Mis correos ÷ ${fmt(dias.length)} días`),kpiH('Correos hoy',fmt(sum(todos.filter(r=>r.fecha.startsWith(hoy)))),verFecha(hoy+' 00:00'))].join('');
  { const m=new Map(); mios.forEach(r=>{ const d=r.fecha.slice(0,10); m.set(d,(m.get(d)||0)+(r.cantidad||0)); });
    $('coMiLineaN').textContent=`${per.charAt(0).toUpperCase()+per.slice(1)} · días hábiles`;
    $('coMiLinea').innerHTML = dias.length ? lineaSVG('coMiLinea',dias,[{nombre:'Mis correos',color:G_LIN,vals:dias.map(d=>m.get(d)||0)}],{tipX:x=>verFecha(x+' 00:00')+(x===hoy?' · hoy (en curso)':''),ref:{v:prom,txt:'Mi promedio por día hábil'}})+leyendaRef(`Mi promedio por día hábil: <b>${fmt(prom)}</b> correos`)
      : vacioG(sel&&!sel.size?'Elige al menos un mes.':'No tienes correos registrados en este periodo.'); }
  $('coMisRegN').textContent=(mios.length>50?`Últimos 50 de ${fmt(mios.length)} en ${per}.`:`Tus registros en ${per}.`)+' Puedes eliminar los de hoy si te equivocaste.';
  if(!mios.length){ $('coMisReg').innerHTML=`<div class="vacio">${todos.length?`No tienes correos registrados en ${esc(per)}.`:'Aún no has registrado correos.'}</div>`; return; }
  const cols=CO.campos;
  $('coMisReg').innerHTML=`<div class="tw"><table><thead><tr><th>Fecha y hora</th><th>Cant.</th>${cols.map(c=>`<th>${esc(c.nombre)}</th>`).join('')}</tr></thead><tbody>
    ${mios.slice(0,50).map(r=>`<tr><td class="nw">${verFecha(r.fecha)}<br><small class="muted">${r.fecha.slice(11,19)}</small>${r.fecha.startsWith(hoy)?`<br><button class="btn sm peligro" aria-label="Eliminar el registro de las ${r.fecha.slice(11,16)}" data-onclick="COapp.coBorrarReg('${r.id}')">Eliminar</button>`:''}</td><td>${r.cantidad}</td>${cols.map(c=>`<td>${esc(r.valores[c.id]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
async function coBorrarReg(id){
  if(!await confirmar('¿Eliminar este registro de correo?',{titulo:'Eliminar registro',ok:'Eliminar',peligro:true})) return;
  const {r}=await accion(()=>API.borrar(id),'No se eliminó'); if(VISTA===null) return;
  if(VISTA==='asesor') coPintarAsesora(); else coPintarTab(coTabAct);
  if(r) toast('Registro eliminado');
}

/* ---------- Supervisor ---------- */
function coTab(t,recienLeido){
  coTabAct=t; marcarPestana('#coTabs button',t);
  const m={asesores:'coTAsesores',campos:'coTCampos',registros:'coTRegistros',gestiones:'coTGestiones'};
  Object.entries(m).forEach(([k,id])=>$(id).classList.toggle('hidden',k!==t));
  coPintarTab(t);
  if(!recienLeido) ponerAlDia();
}
// Los asesores son usuarios ASESOR de ORLANT: el supervisor los activa aquí, no los crea ni les cambia el nombre.
function coPintarAsesores(){
  $('coTAsesores').innerHTML=`<div class="card co-asesores">
    <h3>Asesores de Gestión correo</h3>
    <p class="nota">Solo los asesores <b>activos</b> pueden entrar y llevar el registro de correos.</p>
    <div class="fila co-nuevo"><select class="inp" id="coNuevoAs" aria-label="Persona que vas a activar"><option value="">${CO.porActivar.length?'Elige a la persona…':'Ya están todas activadas'}</option>${CO.porActivar.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join('')}</select>
      <button class="btn pri" data-onclick="COapp.coActivarNueva()">Activar</button></div>
    ${CO.asesores.length?CO.asesores.map(a=>`<div class="tipi-row"><span><b>${esc(a.nombre)}</b> <small class="muted">· ${fmt(a.correos)} ${a.correos===1?'correo registrado':'correos registrados'}${a.enOrlant?'':' · ya no es asesor de ORLANT'}</small></span>
        <label class="chk"><input type="checkbox" id="coAs_${a.id}" ${a.activo?'checked':''} ${a.activo||a.enOrlant?'':'disabled'} aria-label="${esc(a.nombre)}, activo" data-onchange="COapp.coActivar('${a.id}',this.checked)"> <span class="tag${a.activo?' v':''}">${a.activo?'Activo':'Inactivo'}</span></label></div>`).join(''):'<p class="muted">Todavía no hay asesores.</p>'}
  </div>`;
}
async function coActivar(id,on){
  const n=(CO.asesores.concat(CO.porActivar).find(a=>a.id===id)||{nombre:'El asesor'}).nombre;
  const {r}=await accion(()=>API.activar(id,on===true),'No se guardó'); if(VISTA===null) return;
  coPintarAsesores(); const c=$('coAs_'+id); if(c) c.focus();
  if(r) toast(`${n} ${on?'ya puede':'ya no puede'} entrar a Gestión correo`);
}
function coFiltrarOps(id,q){ coBusq[id]=q; const t=q.toLowerCase(); ROOT.querySelectorAll(`#coOps_${id} .co-op`).forEach(e=>{ if(e.dataset.v!=null) e.classList.toggle('hidden',!e.dataset.v.includes(t)); }); }
function coPintarCampos(){
  const y=new Map([...ROOT.querySelectorAll('.co-ops')].map(e=>[e.id,e.scrollTop]));
  COPINT={version:CO.version,campos:CO.campos};
  $('coTCampos').innerHTML=`<div class="card"><div class="gr-tit"><div><h3 class="co-t">Campos del registro</h3>
      <p class="muted co-nota">La <b>Cantidad</b> siempre está y arranca en 1. Aquí agregas, editas o eliminas los demás campos y sus opciones.</p></div>
      <button class="btn pri" id="coNuevoC" data-onclick="COapp.coNuevoCampo()">+ Agregar campo</button></div></div>
    <div class="co-campos-grid">${CO.campos.map((c,i)=>{ const n=esc(c.nombre), fin=i===CO.campos.length-1;
      return `<section class="card co-campo" aria-label="${n}"><div class="co-campo-h"><h3 class="co-t">${n}</h3><small class="muted">${fmt(c.opciones.length)} ${c.opciones.length===1?'opción':'opciones'}</small></div>
        <div class="fila co-campo-b"><label class="chk"><input type="checkbox" id="coOb_${c.id}" ${c.obligatorio?'checked':''} aria-label="${n}, obligatorio" data-onchange="COapp.coObligatorio('${c.id}',this.checked)"> Obligatorio</label>
          <button class="btn sm" id="coSu_${c.id}" ${i===0?'disabled':''} aria-label="Subir ${n}" data-onclick="COapp.coMoverCampo('${c.id}',-1)">↑</button><button class="btn sm" id="coBa_${c.id}" ${fin?'disabled':''} aria-label="Bajar ${n}" data-onclick="COapp.coMoverCampo('${c.id}',1)">↓</button>
          <button class="btn sm" id="coNo_${c.id}" aria-label="Editar el nombre de ${n}" data-onclick="COapp.coRenombrarCampo('${c.id}')">Editar nombre</button><button class="btn sm peligro" aria-label="Eliminar el campo ${n}" data-onclick="COapp.coBorrarCampo('${c.id}')">Eliminar</button></div>
        <div class="fila co-nuevo"><input class="inp" id="coOpN_${c.id}" maxlength="150" placeholder="Nueva opción" aria-label="Nueva opción de ${n}" data-onkeydown="if(event.key==='Enter')COapp.coAgregarOp('${c.id}')"><button class="btn pri sm" data-onclick="COapp.coAgregarOp('${c.id}')">Agregar</button></div>
        ${c.opciones.length>10?`<input class="inp ancho co-buscar" placeholder="Buscar en ${esc(c.nombre.toLowerCase())}…" aria-label="Buscar en ${n}" value="${esc(coBusq[c.id]||'')}" data-oninput="COapp.coFiltrarOps('${c.id}',this.value)">`:''}
        <div class="co-ops" id="coOps_${c.id}">${c.opciones.length?c.opciones.map((o,j)=>`<div class="co-op" data-v="${esc(o.toLowerCase())}"><span>${esc(o)}</span><span class="acc-btns"><button class="btn sm" aria-label="Editar ${esc(o)}" data-onclick="COapp.coEditarOp('${c.id}',${j})">Editar</button><button class="btn sm peligro" aria-label="Eliminar ${esc(o)}" data-onclick="COapp.coBorrarOp('${c.id}',${j})">Eliminar</button></span></div>`).join(''):'<div class="co-op muted">Sin opciones: este campo no se pide todavía.</div>'}</div></section>`; }).join('')}</div>`;
  CO.campos.forEach(c=>{ if(c.opciones.length>10) coFiltrarOps(c.id,coBusq[c.id]||''); const e=$('coOps_'+c.id); e.scrollTop=y.get(e.id)||0; });
}
async function coNuevoCampo(){
  const n=await pedirTexto('Nuevo campo','',{mensaje:'Nombre del campo (por ejemplo: Canal, Prioridad, Sede):',ok:'Crear'}); if(!n||!n.trim()) return;
  if(await coCambiar({accion:'crearCampo',nombre:n.trim()},'coNuevoC')) toast('Campo creado: agrégale sus opciones');
}
async function coRenombrarCampo(id){
  const c=coVisto(id), n=await pedirTexto('Editar campo',c.nombre,{mensaje:'Nuevo nombre del campo:',ok:'Guardar'}); if(!n||!n.trim()||n.trim()===c.nombre) return;
  if(await coCambiar({accion:'renombrarCampo',campo:id,nombre:n.trim()},'coNo_'+id)) toast('Nombre actualizado');
}
async function coBorrarCampo(id){
  if(!await confirmar(`¿Eliminar el campo "${coVisto(id).nombre}"? Los registros ya guardados conservan su valor, pero el campo deja de pedirse y de mostrarse.`,{titulo:'Eliminar campo',ok:'Eliminar',peligro:true})) return;
  if(await coCambiar({accion:'eliminarCampo',campo:id},'coNuevoC')) toast('Campo eliminado');
}
async function coMoverCampo(id,d){ await coCambiar({accion:'moverCampo',campo:id,paso:d},(d<0?'coSu_':'coBa_')+id); }
async function coObligatorio(id,on){ if(await coCambiar({accion:'obligatorio',campo:id,obligatorio:on===true},'coOb_'+id)) toast(on?'Ahora es obligatorio':'Ahora es opcional'); }
async function coAgregarOp(id){
  const v=$('coOpN_'+id).value.trim(); if(!v) return;
  if(await coCambiar({accion:'agregarOpcion',campo:id,opcion:v},'coOpN_'+id)) toast(`"${v}" agregada`);
}
async function coEditarOp(id,j){
  const c=coVisto(id), viejo=c.opciones[j], n=await pedirTexto('Editar opción',viejo,{mensaje:`Nuevo texto para esta opción de ${c.nombre}:`,ok:'Guardar'}); if(!n||!n.trim()||n.trim()===viejo) return;
  const r=await coCambiar({accion:'editarOpcion',campo:id,opcion:viejo,nueva:n.trim()},'coOpN_'+id);
  if(r) toast(`Opción actualizada${r.registros?` (y ${fmt(r.registros)} ${r.registros===1?'registro':'registros'})`:''}`);
}
async function coBorrarOp(id,j){
  const c=coVisto(id), v=c.opciones[j];
  if(!await confirmar(`¿Eliminar "${v}" de ${c.nombre}? Los registros que ya la tienen la conservan.`,{titulo:'Eliminar opción',ok:'Eliminar',peligro:true})) return;
  if(await coCambiar({accion:'eliminarOpcion',campo:id,opcion:v},'coOpN_'+id)) toast('Opción eliminada');
}
// registros
function coLlenarFiltros(){ coMFPintar('r'); coLlenarAs('coFAs'); coLlenarCampos(); }
function coLimpiarF(){ ['coFAs','coFD','coFH'].forEach(id=>{ $(id).value=''; }); ROOT.querySelectorAll('#coFCampos select').forEach(s=>{ s.value=''; }); coMFReset('r'); coMFPintar('r'); coMFCb('r'); }
function coFiltrados(){ const as=$('coFAs').value, d=$('coFD').value, h=$('coFH').value, fc={}; ROOT.querySelectorAll('#coFCampos select').forEach(s=>{ if(s.value) fc[s.dataset.c]=s.value; });
  return CO.registros.filter(r=>coMFEn('r',r)&&(!as||r.asesor===as)&&(!d||r.fecha.slice(0,10)>=d)&&(!h||r.fecha.slice(0,10)<=h)&&Object.entries(fc).every(([k,v])=>r.valores[k]===v)).sort((a,b)=>b.fecha.localeCompare(a.fecha)); }
function coPintarRegistros(){
  const l=coFiltrados(), sum=x=>x.reduce((t,r)=>t+(r.cantidad||0),0), hoy=ahora().slice(0,10);
  const perR=($('coFD').value||$('coFH').value)?'Rango de fechas elegido':(p=>p.charAt(0).toUpperCase()+p.slice(1))(coMFCorto('r'));
  $('coKpis').innerHTML=[kpiH('Correos (cantidad)',fmt(sum(l)),esc(perR)),kpiH('Registros',fmt(l.length),esc(perR)),kpiH('Correos hoy',fmt(sum(l.filter(r=>r.fecha.startsWith(hoy)))),verFecha(hoy+' 00:00')),
    kpiH('Asesores con registros',fmt(new Set(l.map(r=>r.asesor)).size),'Con al menos un registro')].join('');
  const tabla=(tit,fn)=>{ const m=new Map(); l.forEach(r=>{ const k=fn(r)||'(sin dato)'; m.set(k,(m.get(k)||0)+(r.cantidad||0)); }); const a=[...m.entries()].sort((x,y)=>y[1]-x[1]); const t=sum(l);
    return `<div class="card"><h3>${esc(tit)}</h3>${a.length?`<div class="tw co-top"><table><thead><tr><th>${esc(tit.replace('Correos por ','').replace(/^./,x=>x.toUpperCase()))}</th><th>Correos</th><th>%</th></tr></thead><tbody>${a.slice(0,15).map(([k,n])=>`<tr><td>${esc(k)}</td><td><b>${fmt(n)}</b></td><td>${fmt(pct(n,t))} %</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Sin registros.</p>'}</div>`; };
  $('coResumen').innerHTML=tabla('Correos por asesor',r=>coNomAs(r.asesor))+CO.campos.slice(0,3).map(c=>tabla('Correos por '+c.nombre.toLowerCase(),r=>r.valores[c.id])).join('');
  const max=50; $('coRegInfo').textContent= l.length>max?`Se muestran los últimos ${max} de ${fmt(l.length)}. Usa Exportar a Excel para verlos todos.`:`${fmt(l.length)} ${l.length===1?'registro':'registros'}`;
  $('coRegTabla').innerHTML = l.length?`<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Asesor</th><th>Cant.</th>${CO.campos.map(c=>`<th>${esc(c.nombre)}</th>`).join('')}<th>Observación</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>
    ${l.slice(0,max).map(r=>`<tr><td class="nw">${verFecha(r.fecha)}</td><td class="nw">${r.fecha.slice(11,19)}</td><td>${esc(coNomAs(r.asesor))}</td><td>${r.cantidad}</td>${CO.campos.map(c=>`<td>${esc(r.valores[c.id]||'')}</td>`).join('')}<td>${esc(r.obs||'')}</td>
      <td><button class="btn sm peligro" aria-label="Eliminar el registro del ${verFecha(r.fecha)} a las ${r.fecha.slice(11,16)}" data-onclick="COapp.coBorrarReg('${r.id}')">Eliminar</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="vacio">No hay registros con estos filtros.</div>'; }
async function coExportar(){ const l=coFiltrados(); if(!l.length) return toast('No hay registros para exportar');
  try{ await API.excel(); }catch(e){ return toast(e.message); }
  const ws=XLSX.utils.json_to_sheet(l.map(r=>{ const o={'Fecha':verFecha(r.fecha),'Hora':r.fecha.slice(11,19),'Asesor':coNomAs(r.asesor),'Cantidad':r.cantidad}; CO.campos.forEach(c=>o[c.nombre]=r.valores[c.id]||''); o['Observación']=r.obs||''; return o; }));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Gestión correo'); XLSX.writeFile(wb,`Gestion_correo_${ahora().slice(0,10)}.xlsx`); }

/* ---------- Plataforma ---------- */
// Una lectura a la vez: dos juntas repetirían registros. Devuelve true si cambió algo.
function cargarEstado(){ const p=enCurso.then(leerEstado); enCurso=p.catch(()=>{}); return p; }
async function leerEstado(){
  const r=await API.estado(coMesesPedidos(),[...TENGO].join(','),REV), texto=l=>l.map(x=>({...x,asesor:String(x.asesor)}));
  const dif=new Date(String(r.ahora||'').replace(' ','T')).getTime()-Date.now();
  DESFASE = Math.abs(dif)>90000 ? dif : 0; // el reloj o la zona horaria de ese equipo no es la de Colombia
  if(r.igual){ CO.registros=CO.registros.concat(texto(r.registros)); r.traidos.forEach(m=>TENGO.add(m)); return r.traidos.length>0; }
  const personas=l=>(l||[]).map(a=>({...a,id:String(a.id)}));
  VISTA=r.vista; REV=r.rev; TENGO=new Set(r.traidos); FESTIVOS=new Set(r.festivos); coAsesor=r.yo?String(r.yo.id):null;
  CO={ asesores:personas(r.asesores||[r.yo]), porActivar:personas(r.porActivar), campos:r.config.campos, registros:texto(r.registros), meses:r.meses, version:r.config.version };
  return true;
}
// Los meses que la pantalla va a mostrar. Con un rango de fechas en Registros, solo los meses de ese rango.
function coMesesPedidos(){
  const out=new Set([ahora().slice(0,7)]);
  for(const k of VISTA==='asesor'?['as']:['g','r']){
    const s=coMF(k).sel; if(s){ s.forEach(m=>out.add(m)); continue; }
    const d=k==='r'?$('coFD').value.slice(0,7):'', h=k==='r'?$('coFH').value.slice(0,7):'';
    if(!d&&!h) return 'todos';
    CO.meses.forEach(x=>{ if((!d||x.mes>=d)&&(!h||x.mes<=h)) out.add(x.mes); });
  }
  return [...out].sort().join(',');
}
function coFaltanMeses(){ const p=coMesesPedidos(); return (p==='todos'?CO.meses.map(x=>x.mes):p.split(',')).some(m=>!TENGO.has(m)); }
async function refrescar(){
  try{ await cargarEstado(); return true; }
  catch(e){ if(e.status===403) API.sinAcceso(); else toast('No se pudo leer Gestión correo: '+e.message); return false; }
}
// Una acción y después la lectura: si algo falla, el mensaje que queda es el de la acción. VISTA es null si le quitaron el acceso.
async function accion(fn,msg){
  let r=null, e=null;
  try{ r=await fn(); }catch(x){ e=x; }
  const leyo=await refrescar();
  if(e && VISTA!==null) toast(msg+': '+e.message);
  return {r,leyo};
}
function ahora(){ return isoLocal(new Date(Date.now()+DESFASE)); }
function diasHabiles(a,b){ const out=[]; const d=new Date(a+'T00:00:00'), f=new Date(b+'T00:00:00');
  while(d<=f){ const w=d.getDay(), k=isoLocal(d).slice(0,10); if(w!==0&&w!==6&&!FESTIVOS.has(k)) out.push(k); d.setDate(d.getDate()+1); } return out; }
async function iniciar(){
  await cargarEstado();
  $('coCargando').classList.add('hidden');
  $('coAsesor').classList.toggle('hidden',VISTA!=='asesor'); $('coSup').classList.toggle('hidden',VISTA==='asesor');
  if(VISTA==='asesor'){ coMFPintar('as'); coPintarForm(); coPintarMios(); } else coTab('asesores',true);
}
// Se vuelve a abrir la ventana: al día, y pintada con el ancho de ahora.
async function alMostrar(){
  if(VISTA===null || !await refrescar()) return;
  if(VISTA==='asesor') coPintarAsesora(); else if(!$('dlg').innerHTML) coPintarTab(coTabAct);
}
// Confirmación o texto corto, con el foco adentro. El mensaje ya viene escapado (confirmar y pedirTexto).
function dialogo({titulo='Confirmar',mensaje='',ok='Aceptar',peligro=false,input=null}){
  return new Promise(res=>{
    const box=$('dlg'), antes=ROOT.activeElement;
    box.innerHTML=`<div class="modal-bg dialogo"><div class="modal" role="${input===null?'alertdialog':'dialog'}" aria-modal="true" aria-labelledby="dlgT" aria-describedby="dlgM" tabindex="-1">
      <header><h3 id="dlgT">${esc(titulo)}</h3><button class="x" data-r="no" aria-label="Cerrar">×</button></header>
      <div class="bd"><p id="dlgM">${mensaje}</p>${input===null?'':`<input class="inp ancho" id="dlgIn" aria-labelledby="dlgM" maxlength="150" value="${esc(input)}">`}</div>
      <footer><button class="btn" data-r="no">Cancelar</button><button class="btn ${peligro?'rojo':'pri'}" data-r="si">${esc(ok)}</button></footer></div></div>`;
    const campo=input===null?null:$('dlgIn');
    const fin=si=>{ const v=si?(campo?campo.value:true):false; box.innerHTML=''; if(antes && antes.isConnected) antes.focus(); res(v); };
    box.querySelectorAll('[data-r]').forEach(b=>{ b.onclick=()=>fin(b.dataset.r==='si'); });
    if(!campo) return box.querySelector('[data-r=si]').focus();
    // Sin preventDefault, el mismo Enter activaría el botón que recibe el foco y el cuadro se volvería a abrir.
    campo.onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); fin(true); } };
    campo.focus(); campo.select();
  });
}
function apagar(){ clearTimeout(tt); clearTimeout(rzT); VISTA=null; CO={ asesores:[], porActivar:[], campos:[], registros:[], meses:[], version:0 }; COPINT=null; }
function coPintarAsesora(){ coFormAlDia(); coMFPintar('as'); coPintarMios(); }
// El formulario solo se rehace si el supervisor cambió los campos; lo que ya estaba escrito y sigue sirviendo se conserva.
function coFormAlDia(){
  if(COFORM===CO.version) return;
  const v={}; ROOT.querySelectorAll('#coForm .coVal').forEach(e=>{ v[e.dataset.c]=e.value; });
  coPintarForm({cant:$('coCant').value,obs:$('coObs').value,valores:v});
}
function coPintarTab(t){
  if(t==='asesores') coPintarAsesores(); if(t==='campos') coPintarCampos();
  if(t==='registros'){ coLlenarFiltros(); coPintarRegistros(); } if(t==='gestiones'){ coLlenarGestiones(); coPintarGestiones(); }
}
// Lo que hicieron los demás mientras tanto: relee y repinta solo si algo cambió, sin tapar una ventana ni lo que se escribe.
async function ponerAlDia(){
  const t=coTabAct; let cambio=false;
  try{ cambio=await cargarEstado(); }catch(e){ if(e.status===403) API.sinAcceso(); return; }
  const a=ROOT.activeElement, escribe=!!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName);
  if(cambio && coTabAct===t && !escribe && !$('dlg').innerHTML) coPintarTab(t);
}
async function coActivarNueva(){ const id=$('coNuevoAs').value; if(!id) return toast('Elige a la persona que vas a activar'); await coActivar(id,true); }
// Con un rechazo por el texto (repetido, muy largo) la pantalla se queda como está, para corregirlo.
async function coCambiar(cuerpo,foco){
  let r=null, e=null;
  try{ r=await API.campos({...cuerpo,version:COPINT.version}); }catch(x){ e=x; }
  if(!e || [403,404,409].includes(e.status)){ if(!await refrescar()) return null; coPintarCampos(); }
  if(e) toast('No se guardó: '+e.message); else { const f=foco&&$(foco); if(f) f.focus(); }
  return r;
}
function coVisto(id){ return COPINT.campos.find(c=>c.id===id); }
function coLlenarAs(id){ const v=$(id).value; $(id).innerHTML='<option value="">Todos</option>'+CO.asesores.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join(''); $(id).value=v; if(!$(id).value) $(id).value=''; }
// Un filtro por campo, con los valores que traen los registros de los meses elegidos.
function coLlenarCampos(){
  const prev={}; ROOT.querySelectorAll('#coFCampos select').forEach(s=>{ prev[s.dataset.c]=s.value; });
  $('coFCampos').innerHTML=CO.campos.map(c=>{ const vals=[...new Set(CO.registros.map(r=>r.valores[c.id]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    return `<label class="f">${esc(c.nombre)}<select class="inp co-filtro" data-c="${c.id}" data-onchange="COapp.coPintarRegistros()"><option value="">Todos</option>${vals.map(v=>`<option value="${esc(v)}"${prev[c.id]===v?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`; }).join('');
}

const COapp = { isoLocal, verFecha, marcarPestana, tecla, ubicarListas, kpiH, tipShow, escala, leyenda, lineaSVG, coMF, coMFReset, coMFTexto, coMFCorto, coMFPintar, coMFToggle, coMFCerrar, coFinMes, coDiasPeriodo, coMFCb, coMFOpciones, coMFEn, coMFSolo, coMFTodos, coMFMarcar, coMFSinFechas, coFechaCambio, coLlenarGestiones, coGranSel, coGran, coColoresAs, coLimpiarG, coLunes, coRegsGestion, coPintarGestiones, coPintarForm, coRegistrar, coPintarMios, coBorrarReg, coTab, coPintarAsesores, coActivar, coFiltrarOps, coPintarCampos, coNuevoCampo, coRenombrarCampo, coBorrarCampo, coMoverCampo, coObligatorio, coAgregarOp, coEditarOp, coBorrarOp, coLlenarFiltros, coLimpiarF, coFiltrados, coPintarRegistros, coExportar, cargarEstado, leerEstado, coMesesPedidos, coFaltanMeses, refrescar, accion, ahora, diasHabiles, iniciar, alMostrar, dialogo, apagar, coPintarAsesora, coFormAlDia, coPintarTab, ponerAlDia, coActivarNueva, coCambiar, coVisto, coLlenarAs, coLlenarCampos };
if (typeof window !== 'undefined') window.COapp = COapp;
return { iniciar: iniciar, alMostrar: alMostrar, apagar: apagar, vista: function(){ return VISTA; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { CORREO_MARKUP: CORREO_MARKUP, correoCrearApp: correoCrearApp };
