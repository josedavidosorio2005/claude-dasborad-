// inventario-gh.js — GENERADO por scripts/gestion-humana/generar-inventario.js (P1, 07/12/2026) desde el Inventario
// de Edwin: su integración con Gestión humana y su entrega desde Agentes. Sin los datos de su plantilla. No editar a mano.
/* eslint-disable */
/* ===== Integración con Gestión Humana (agregado por la plataforma) =====
   Las personas se registran en Gestión Humana. Sistemas solo puede asignar equipos
   a empleados ACTIVOS de GH y recibe alertas de retiros, vacaciones y novedades. */
(function(){
const GHK='inconexion_gh_empleados_v1';
const rd=k=>{try{return JSON.parse(INV_STORE.getItem(k)||'[]')}catch(e){return []}};
const ced_=c=>String(c||'').replace(/[^0-9A-Za-z]/g,'');
const hoyISO=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const fD=s=>{if(!s)return '';const [y,m,d]=String(s).slice(0,10).split('-');return `${d}/${m}/${y}`};
window.GH={
  todos:()=>rd(GHK),
  activos:()=>rd(GHK).filter(e=>e.estado!=='Retirado'),
  buscar(ced,nom){const L=rd(GHK),c=ced_(ced);return (c&&L.find(e=>ced_(e.numId)===c))||(!c&&nom&&L.find(e=>norm(e.nombre)===norm(nom)))||null},
  deAgente(a){return a?GH.buscar(a.cedula,a.cedula?'':a.nombre)||(a.nombre&&rd(GHK).find(e=>norm(e.nombre)===norm(a.nombre)))||null:null},
  label:e=>`${e.nombre} · CC ${e.numId} · ${e.centro||e.cargo||''}`,
  estadoHoy(e){if(!e)return null;const h=hoyISO();
    if(e.estado==='Retirado')return {t:'retiro',c:'bad',ic:'🚪',txt:`Retirado de la empresa desde el ${fD(e.fRetiro)}`};
    const v=rd(GHK+'_vac').find(x=>x.empId===e.id&&!x.anulada&&x.tipo==='Disfrute'&&x.fIni<=h&&x.fFin>=h);
    if(v)return {t:'vac',c:'info',ic:'🏖',txt:`De vacaciones hasta el ${fD(v.fFin)}`};
    const n=rd(GHK+'_nov').find(x=>x.empId===e.id&&!x.anulada&&x.fIni<=h&&x.fFin>=h);
    if(n)return {t:'nov',c:'warn',ic:'📅',txt:`Ausente hasta el ${fD(n.fFin)} (novedad registrada en Gestión Humana)`};
    return null},
  proxima(e,dias){if(!e||e.estado==='Retirado')return null;const h=hoyISO(),lim=(()=>{const d=new Date();d.setDate(d.getDate()+(dias||7));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})();
    const v=rd(GHK+'_vac').filter(x=>x.empId===e.id&&!x.anulada&&x.tipo==='Disfrute'&&x.fIni>h&&x.fIni<=lim).sort((a,b)=>a.fIni.localeCompare(b.fIni))[0];
    if(v)return {ic:'🏖',txt:`Sale a vacaciones el ${fD(v.fIni)} hasta el ${fD(v.fFin)}`};
    const n=rd(GHK+'_nov').filter(x=>x.empId===e.id&&!x.anulada&&x.fIni>h&&x.fIni<=lim).sort((a,b)=>a.fIni.localeCompare(b.fIni))[0];
    return n?{ic:'📅',txt:`Ausente del ${fD(n.fIni)} al ${fD(n.fFin)}`}:null}
};
// --- buscador del formulario de asignación: solo personas activas de GH
window.agDatalist=function(){const L=GH.activos().sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  return `<datalist id="dlAg">${L.map(e=>`<option value="${esc(GH.label(e))}">`).join('')}<\/datalist>`};
window.bindAgSearch=function(inp,nom,ced){
  const L=GH.activos();
  nom.readOnly=true;ced.readOnly=true;nom.placeholder='Se llena desde Gestión Humana';ced.placeholder='Se llena desde Gestión Humana';
  const opSel=document.getElementById('asOp');if(opSel){opSel.disabled=true;if(![...opSel.options].some(o=>o.value===''))opSel.add(new Option('',''),0);opSel.value=''}
  // cédula primero, luego nombre; todos bloqueados
  const fN=nom.closest('.f'),fC=ced.closest('.f');if(fN&&fC&&fN.parentNode===fC.parentNode)fN.parentNode.insertBefore(fC,fN);
  [fC,fN,opSel&&opSel.closest('.f')].forEach(f=>{if(!f)return;f.classList.add('ghlock');const l=f.querySelector('label');if(l&&!l.querySelector('.lk'))l.insertAdjacentHTML('afterbegin','<span class="lk">🔒<\/span> ')});
  inp.placeholder=L.length?'Escribe nombre o cédula de una persona activa en Gestión Humana…':'No hay personas activas en Gestión Humana';
  const box=inp.closest('.mbody')||document;
  box.querySelectorAll('.note,p').forEach(p=>{if(/no existe/i.test(p.textContent))p.innerHTML='🔗 Solo aparecen las personas <b>activas<\/b> registradas en <b>Gestión Humana<\/b>. Para agregar a alguien nuevo, regístrelo primero en Gestión Humana.'});
  const pick=e=>{nom.value=e.nombre;ced.value=e.numId;inp.value='';const op=document.getElementById('asOp');
    if(op){if(e.centro){let o=[...op.options].find(x=>norm(x.value||x.text)===norm(e.centro));if(!o){o=new Option(e.centro,e.centro);op.add(o)}op.value=o.value||o.text}else op.value=''}
    const st=GH.estadoHoy(e);toast(st?`${e.nombre}: ${st.txt}`:'Persona seleccionada: '+e.nombre,!!st)};
  inp.addEventListener('input',()=>{const v=inp.value.trim();if(!v)return;
    const e=L.find(x=>GH.label(x)===v)||L.find(x=>ced_(x.numId)===ced_(v)&&ced_(v).length>=5);if(e)pick(e)});
  inp.addEventListener('change',()=>{const v=norm(inp.value);if(!v)return;const m=L.filter(x=>norm(x.nombre).includes(v)||ced_(x.numId).includes(ced_(inp.value)));if(m.length===1)pick(m[0])});
};
// --- asignar: validar contra GH y sincronizar el agente
const _doAsignar=window.doAsignar;
window.doAsignar=function(sk,id){
  const e=GH.buscar($('#asCed').value,$('#asNom').value);
  if(!e){toast('Seleccione una persona activa registrada en Gestión Humana.',true);return}
  if(e.estado==='Retirado'){toast(`${e.nombre} está retirado(a) en Gestión Humana. No se le pueden asignar equipos.`,true);return}
  const r0=find(sk,id);if(r0&&(r0.agenteId||realV(r0.persona))){toast('Este equipo ya está asignado. Primero quite la asignación.',true);return}
  const cat=k=>k==='portatil'?'torre':k,ag0=DB.agentes.find(x=>cleanCed(x.cedula)===ced_(e.numId));
  if(ag0){const ya=equiposDe(ag0.id).find(x=>cat(x.sk)===cat(sk));if(ya){toast(`${e.nombre} ya tiene asignado ${S[ya.sk].one==='torre'||S[ya.sk].one==='portátil'?'un equipo de cómputo':'un(a) '+S[ya.sk].one} (${title(ya.sk,ya.r)}). Primero quite esa asignación; no puede tener dos de la misma categoría.`,true);return}}
  $('#asCed').value=ced_(e.numId);$('#asNom').value=e.nombre;
  const op=document.getElementById('asOp');if(op&&e.centro){let o=[...op.options].find(x=>norm(x.value||x.text)===norm(e.centro));if(!o){o=new Option(e.centro,e.centro);op.add(o)}op.value=o.value||o.text}
  _doAsignar(sk,id);
  const a=DB.agentes.find(x=>cleanCed(x.cedula)===ced_(e.numId));
  if(a){a.nombre=e.nombre;a.ghId=e.id;a.cargo=e.cargo||a.cargo;a.sede=e.sede||a.sede;if(e.centro)a.operacion=e.centro;a.estado='Activo';save();render()}
};
if(typeof ACT!=='undefined')ACT.doAsignar=window.doAsignar;
// asignar equipo desde la ficha del agente
// asignar solo desde Libres
window.openAsignarEquipo=function(aid){closeModal();go('libres');toast('Para asignar un equipo, búsquelo en Libres y use “Asignar”.')};if(typeof ACT!=='undefined')ACT.openAsignarEquipo=window.openAsignarEquipo;
// nuevo agente: se registra en Gestión Humana
const _openAgForm=window.openAgForm;
window.openAgForm=function(id){if(!id){modal('Las personas se registran en Gestión Humana',`<p>Para que una persona pueda recibir equipos, primero debe <b>crearse en Gestión Humana<\/b>. Una vez esté activa allá, aparecerá automáticamente en el buscador de <b>Asignar a un agente<\/b> (por nombre o cédula).<\/p><p class="note">Así Sistemas siempre trabaja con la misma información de la empresa y se entera de retiros, vacaciones e incapacidades.<\/p>`,`<button class="btn ghost" ${A('closeModal')}>Cerrar<\/button><button class="btn pri" data-onclick="volverMenu()">Ir al menú principal<\/button>`);return}return _openAgForm(id)};
if(typeof ACT!=='undefined')ACT.openAgForm=window.openAgForm;
// --- estado de GH en la ficha del agente
const _openAgDetail=window.openAgDetail;
window.openAgDetail=function(id){_openAgDetail(id);const a=findAg(id),e=GH.deAgente(a),mb=document.getElementById('mbody');if(!mb)return;
  const st=GH.estadoHoy(e),div=document.createElement('div');
  div.className='ghbox '+(!e?'warn':st?st.c:'ok');
  div.innerHTML=!e?'⚠ <b>No está registrado en Gestión Humana.<\/b> Verifique la cédula o regístrelo allá.':st?`${st.ic} <b>Gestión Humana:<\/b> ${esc(st.txt)}${st.t==='retiro'&&equiposDe(id).length?` · <b>tiene ${equiposDe(id).length} equipo(s) a su nombre<\/b>, revise su devolución.`:''}`:`✓ <b>Activo en Gestión Humana<\/b> · ${esc(e.cargo||'')} · ${esc(e.centro||'')} · ${esc(e.sede||'')}`;
  mb.prepend(div);
  document.querySelectorAll('#mbody [data-act="openAsignarEquipo"],#mfoot [data-act="openAsignarEquipo"]').forEach(b=>{b.outerHTML=`<button class="btn sm ghost" data-act="openAsignarEquipo" data-a="${esc(id)}" title="Se asigna desde Libres">Asignar desde Libres →<\/button>`})};
if(typeof ACT!=='undefined')ACT.openAgDetail=window.openAgDetail;
// --- alertas en el panel
function alertasGH(){
  const R={ret:[],aus:[],sin:[],prox:[]};
  DB.agentes.forEach(a=>{const eq=equiposDe(a.id);if(!eq.length)return;const e=GH.deAgente(a),st=GH.estadoHoy(e);
    if(!e)R.sin.push({a,eq});else if(st&&st.t==='retiro')R.ret.push({a,e,st,eq});else if(st)R.aus.push({a,e,st,eq});else{const pr=GH.proxima(e,7);if(pr)R.prox.push({a,e,st:pr,eq})}});
  return R}
window.alertasGH=alertasGH;
function vNovGH(){const v=document.getElementById('view');if(!v)return;v.innerHTML='';v.appendChild(novGHCard());window.scrollTo(0,0)}
function novGHCard(){const R=alertasGH(),n=R.ret.length+R.aus.length;
  const eqTxt=eq=>eq.map(({sk,r})=>`${esc(cap(S[sk]?S[sk].one:sk))} ${esc(title(sk,r))}`).join(' · ');
  const row=(x,cls)=>`<div class="ghrow ${cls}"><div class="ghav">${esc((x.a.nombre||'?').split(' ').slice(0,2).map(w=>w[0]).join(''))}<\/div><div class="ghm"><b>${esc(x.a.nombre)}<\/b> <span>CC ${esc(x.a.cedula||'—')}<\/span><em>${x.st?x.st.ic+' '+esc(x.st.txt):'No aparece en Gestión Humana'}<\/em><small>${x.eq.length} elemento(s): ${eqTxt(x.eq)}<\/small>${cls==='warn'?`<small class="mto">🔧 Equipo sin uso mientras está ausente: oportunidad para mantenimiento. No requiere acta.<\/small>`:''}<\/div>${cls==='bad'?`<button class="btn sm pri" ${A('openReciboTodo',x.a.id)}>📥 Recibir todo con una acta<\/button>`:`<button class="btn sm" ${A('openAgDetail',x.a.id)}>Ver agente<\/button>`}<\/div>`;
  const lista=(L,c)=>L.slice(0,5).map(x=>row(x,c)).join('')+(L.length>5?`<details class="ghmore"><summary>Ver ${L.length-5} más<\/summary>${L.slice(5).map(x=>row(x,c)).join('')}<\/details>`:'');
  const card=document.createElement('div');card.className='card ghcard';card.style.marginTop='0';
  card.innerHTML=`<div class="ghhead"><h3>🔗 Novedades desde Gestión Humana<\/h3><span class="ghn ${R.ret.length?'bad':n?'warn':'ok'}">${n?n+' alerta(s)':'Sin novedades'}<\/span><\/div>
   ${R.ret.length?`<div class="ghsec bad"><h4>🔴 Personas retiradas con equipos o insumos a su nombre (${R.ret.length})<\/h4><p>Ya no están en la empresa: solicite la entrega de estos elementos y regístrela con <b>📥 Recibir todo con una acta<\/b> (un solo documento con todos sus elementos). Este es el único caso de novedad que requiere acta.<\/p>${lista(R.ret,'bad')}<\/div>`:''}
   ${R.aus.length?`<div class="ghsec warn"><h4>🟠 Ausentes hoy con equipo asignado (${R.aus.length})<\/h4><p>Solo informativo: el equipo sigue asignado y <b>no se genera acta<\/b>. Sistemas puede aprovechar para hacer mantenimiento mientras no está en uso.<\/p>${lista(R.aus,'warn')}<\/div>`:''}
   ${R.prox.length?`<div class="ghsec info"><h4>🔵 Se ausentarán en los próximos 7 días (${R.prox.length})<\/h4><p>Para planear mantenimientos: el equipo quedará sin uso. No requiere acta.<\/p>${lista(R.prox,'warn').replace(/ghrow warn/g,'ghrow info')}<\/div>`:''}
   ${R.sin.length?`<details class="ghsec gray"><summary><h4>⚪ Con equipo pero sin registro en Gestión Humana (${R.sin.length})<\/h4><span>Ver lista<\/span><\/summary><p>Verifique la cédula del agente o solicite su registro en Gestión Humana.<\/p>${R.sin.map(x=>row(x,'gray')).join('')}<\/details>`:''}
   ${!n?'<p class="ghok">✓ Ninguna persona con equipos asignados está retirada ni ausente hoy.<\/p>':''}`;
  return card}

VALID.push('novedadesgh');
// menú: Agentes justo después de Registrar ingreso (paso 2); Novedades de GH queda dentro de Actas
(function(){const i=MENU.findIndex(x=>x[0]==='agentes');if(i>-1)MENU.splice(i,1);const j=MENU.findIndex(x=>x[0]==='ingreso');MENU.splice(j+1,0,['agentes','Agentes']);
  let n=0;MENU.forEach(x=>{if(['ingreso','agentes','libres','asignados','reparacion','malos'].includes(x[0])){x[2]=String(++n)}})})();
IC.novedadesgh='<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>';
const _render=window.render;
window.render=function(){if(CUR==='novedadesgh'){drawNav();vNovGH();marcarNav();return}_render();marcarNav()};
function marcarNav(){const b=document.querySelector('#menu [data-a="novedadesgh"]');if(!b)return;const R=alertasGH(),n=R.ret.length+R.aus.length;b.classList.toggle('on',CUR==='novedadesgh');
  if(!b.querySelector('.n')&&n)b.insertAdjacentHTML('beforeend',`<span class="n" style="background:${R.ret.length?'#ef7070':'#f0a35a'};color:#0a171e">${n}<\/span>`)}
// --- Gestión de un equipo asignado: solo "Cambiar equipo" y "Recibir equipo", ambos con acta firmada
const _openGestion=window.openGestion;
window.openGestion=function(sk,id,tab){const r=find(sk,id),asg=!!(r.agenteId||realV(r.persona));
  if(asg)tab='quitar';
  _openGestion(sk,id,tab);if(!asg)return;
  const pills=document.querySelector('[data-gt]');if(pills&&pills.parentNode)pills.parentNode.style.display='none';
  const mt=document.getElementById('mtitle');if(mt)mt.textContent='Quitar asignación · '+cap(S[sk].one)+' '+title(sk,r);
  const acta=(pid)=>`<div class="f req ghacta"><label>Acta firmada (PDF)<\/label><label class="ghdrop"><input type="file" id="${pid}" accept="application/pdf,.pdf" hidden>📎 <b>Seleccionar el acta firmada<\/b><span id="${pid}N">Obligatoria para continuar · máximo 8 MB<\/span><\/label><\/div>`;
  const wire=pid=>{const i=document.getElementById(pid);if(i)i.onchange=()=>{const f=i.files[0];document.getElementById(pid+'N').innerHTML=f?`✓ <b>${esc(f.name)}<\/b> (${Math.round(f.size/1024)} KB)`:'Obligatoria para continuar';const d=i.closest('.ghdrop');d.classList.toggle('ok',!!f);d.classList.remove('bad')}};
  const q=document.querySelector('[data-pane="quitar"]');
  if(q){q.innerHTML=`<p style="margin-top:0">El agente <b>entrega<\/b> este equipo a Sistemas: queda <b>Libre<\/b> y se registra en su historial. Si necesita otro, asígneselo luego desde <b>Libres<\/b>.<\/p>
    <div class="fg"><div class="f req"><label>Observación de la recepción<\/label><input id="qtObs" placeholder="Ej.: entrega en buen estado, retiro de la empresa, cambio de puesto…"><\/div><div class="f"><label>Fecha de recepción<\/label><input type="datetime-local" id="qtFecha" value="${nowLocal()}"><\/div><\/div>${acta('qtActa')}`;wire('qtActa')}
  const c=document.querySelector('[data-pane="cambio"]');if(c){c.insertAdjacentHTML('beforeend',acta('cbActa'));wire('cbActa')}
  const ok=document.getElementById('gesOk');if(ok&&ok.dataset.tab==='quitar')ok.textContent='Quitar asignación';
};
if(typeof ACT!=='undefined')ACT.openGestion=window.openGestion;
window.openDevolver=function(sk,id){openGestion(sk,id,'quitar')};if(typeof ACT!=='undefined')ACT.openDevolver=window.openDevolver;
const _doGestion=window.doGestion;
window.doGestion=async function(sk,id){const ok=document.getElementById('gesOk'),tab=ok&&ok.dataset.tab,r=find(sk,id);
  if(tab!=='quitar'&&tab!=='cambio')return _doGestion(sk,id);
  const inp=document.getElementById(tab==='quitar'?'qtActa':'cbActa'),file=inp&&inp.files[0];
  if(tab==='quitar'&&!$('#qtObs').value.trim()){toast('Escribe la observación de la recepción.',true);$('#qtObs').focus();return}
  if(tab==='cambio'&&!$('#cbSel').value){toast('Elige el elemento nuevo.',true);return}
  if(!file){toast('Debes adjuntar el acta firmada (PDF) para continuar.',true);inp&&inp.closest('.ghdrop').classList.add('bad');return}
  if(!/pdf$/i.test(file.type)&&!/\.pdf$/i.test(file.name)){toast('El acta debe ser un archivo PDF.',true);return}
  const aid=r.agenteId,antes=new Set(DB.actas.map(a=>a.id));window._skipActaToast=Date.now();
  _doGestion(sk,id);
  const nuevas=DB.actas.filter(a=>!antes.has(a.id));
  for(const a of (nuevas.length?nuevas:[null])){UPL={aid:a?a.agenteId:aid,keys:'',actaId:a?a.id:''};await onPdf(file)}
  toast(tab==='quitar'?`Se quitó la asignación de ${title(sk,r)}. Acta firmada guardada; el equipo quedó en Libres.`:'Cambio registrado. Acta firmada guardada.');
};
if(typeof ACT!=='undefined')ACT.doGestion=window.doGestion;
const _toast=window.toast;window.toast=function(m,b){if(window._skipActaToast&&Date.now()-window._skipActaToast<4000&&/^Se cre(ó|aron) \d+ acta/.test(m))return;return _toast(m,b)};
// --- Reparación / malo / baja: guardar el último responsable del equipo
const ESTA=['reparacion','malo','baja','retorno'];
function ultimoResp(eqId,antesDe){const L=(DB.asig||[]).filter(x=>x.equipoId===eqId&&(!antesDe||String(x.desde)<=String(antesDe)));L.sort((a,b)=>String(b.desde).localeCompare(String(a.desde)));return L[0]||null}
window.ultimoResp=ultimoResp;
// Actas: solo cuando se ENTREGA un equipo al agente o se RECIBE (quitar asignación). Reparación, daño, baja y retorno no generan acta.
let SIN_ACTA=false;
const _flush=window.flushActas;
window.flushActas=function(){try{for(let i=ACTQ.length-1;i>=0;i--){const x=ACTQ[i];if(ESTA.includes(x.tipo)||(SIN_ACTA&&x.tipo==='devolucion'))ACTQ.splice(i,1)}}catch(e){}return _flush()};
const respTxt=h=>h?`${h.nombre||''}${h.cedula?' · CC '+h.cedula:''}${h.hasta?' · hasta '+fmtDT(h.hasta):''}`:'';
const _doEstado=window.doEstado;
window.doEstado=function(sk,id){const r=find(sk,id),h=r.agenteId?{nombre:r.persona,cedula:r.identificacion,hasta:nowLocal()}:ultimoResp(id);
  SIN_ACTA=true;try{_doEstado(sk,id)}finally{SIN_ACTA=false}
  if(h&&r.estado!=='Libre'&&r.estado!=='Asignado'){r.ultimoAgente={nombre:h.nombre,cedula:h.cedula,hasta:h.hasta||''};r.ultResp=respTxt(r.ultimoAgente);save();render()}};
if(typeof ACT!=='undefined')ACT.doEstado=window.doEstado;
// columna "Último responsable" en En reparación y Malos
['reparacion','malos'].forEach(m=>{const c=COMBO_COLS[m];if(c&&!c.some(x=>x[0]==='ultResp'))c.splice(c.findIndex(x=>x[0]==='_asig'),0,['ultResp','Último responsable'])});
try{let ch=false;
  EQK.forEach(sk=>(DB[sk]||[]).forEach(r=>{if(['En reparación','Malo','Dado de baja'].includes(r.estado)&&!r.ultResp){const h=r.ultimoAgente||ultimoResp(r.id);if(h){r.ultimoAgente={nombre:h.nombre,cedula:h.cedula,hasta:h.hasta||''};r.ultResp=respTxt(r.ultimoAgente);ch=true}}}));
  // quitar actas pendientes (sin firmar) de reparación, daño, baja o retorno que ya se habían creado
  const n0=DB.actas.length;DB.actas=DB.actas.filter(a=>!(ESTA.includes(a.tipo)&&!a.firmada));if(DB.actas.length!==n0)ch=true;
  if(ch)save()}catch(e){console.error(e)}
// --- Actas: numeración sin repetidos
try{const vis=new Set();let ch=false;DB.actas.slice().sort((a,b)=>String(a.creada).localeCompare(String(b.creada))).forEach(a=>{if(vis.has(a.numero)){a.numero=INV_RANGOS.marca(a.id);ch=true}vis.add(a.numero)});if(ch)save()}catch(e){}
// --- Actas: vista de pendientes y botón "Actas firmadas"
window.ACMODE='pend';
const _vActas=window.vActas;
window.vActas=function(){
  if(window.ACMODE==='gh'){ACUI.est='pend'}else if(window.ACMODE==='firm')ACUI.est='firmada';else if(!ACUI.est||ACUI.est==='firmada')ACUI.est='pend';
  _vActas();
  const firm=DB.actas.filter(a=>actaSt(a)==='firmada').length,pend=DB.actas.length-firm,nGH=alertasGH();
  const h=document.querySelector('#view .filters');if(!h)return;
  const est=document.getElementById('acest');if(est)est.closest('.fl').style.display=window.ACMODE==='firm'?'none':'';
  if(est&&window.ACMODE!=='firm'){[...est.options].forEach(o=>{if(o.value===''||o.value==='firmada')o.remove()});const p=[...est.options].find(o=>o.value==='pend');if(p)p.textContent='Todas las pendientes'}
  h.insertAdjacentHTML('beforebegin',`<div class="acseg"><button class="${window.ACMODE==='pend'?'on':''}" data-onclick="invActasModo('pend')">⏳ Actas pendientes <b>${pend}<\/b><\/button><button class="${window.ACMODE==='firm'?'on':''}" data-onclick="invActasModo('firm')">✅ Actas firmadas <b>${firm}<\/b><\/button><button class="gh ${window.ACMODE==='gh'?'on':''}" data-onclick="invActasModo('gh')">🔗 Novedades de GH <b class="${nGH.ret.length?'r':nGH.aus.length?'o':''}">${nGH.ret.length+nGH.aus.length}<\/b><\/button><\/div>`);
  if(window.ACMODE==='gh'){h.style.display='none';const cl=document.getElementById('account');if(cl)cl.style.display='none';const w=document.getElementById('acw');if(w){const c=w.closest('.card');c.replaceWith(novGHCard())}}
  const d=document.querySelector('#view .card .sub, #view header p, #view .hd p');
  document.querySelectorAll('#view p, #view .sub, #view .desc').forEach(x=>{if(/crea aquí un acta pendiente/.test(x.textContent))x.textContent=window.ACMODE==='firm'?'Actas cerradas con su PDF firmado. Use “Ver firmada” para abrir el documento.':'Solo se crea acta al entregar un equipo a un agente o al quitarle la asignación. Complétala, genera el PDF, hazla firmar y súbela escaneada.'});
};
if(typeof ACT!=='undefined')ACT.vActas=window.vActas;
const _acF=window.acF;window.acF=function(f){window.ACMODE=f==='firmada'?'firm':'pend';ACUI.est=f;vActas()};if(typeof ACT!=='undefined')ACT.acF=window.acF;
// --- estilos
const st=document.createElement('style');st.textContent=`
.ghcard{margin:14px 0;border:1px solid rgba(60,160,220,.35)!important}
.ghhead{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}.ghhead h3{margin:0}
.ghn{font-size:12px;font-weight:800;padding:4px 12px;border-radius:20px;border:1px solid}.ghn.bad{color:#ef7070;border-color:rgba(239,112,112,.5);background:rgba(239,112,112,.12)}.ghn.warn{color:#f0a35a;border-color:rgba(240,163,90,.5);background:rgba(240,163,90,.1)}.ghn.ok{color:#8fd47a;border-color:rgba(100,180,80,.5);background:rgba(100,180,80,.1)}
.ghsec{margin-top:12px;padding:12px;border-radius:12px;border:1px solid}.ghsec h4{margin:0 0 4px;font-size:14px}.ghsec>p{margin:0 0 8px;font-size:12.5px;color:#8fa9b5}
.ghsec.bad{border-color:rgba(239,112,112,.45);background:rgba(239,112,112,.06)}.ghsec.warn{border-color:rgba(240,163,90,.4);background:rgba(240,163,90,.05)}.ghsec.info{border-color:rgba(60,160,220,.4);background:rgba(60,160,220,.05)}.ghrow.info .ghav{background:#3ca0dc}.ghrow.info em{color:#56bdf0}.ghsec.gray{border-color:#1d3946}
.ghrow{display:flex;gap:12px;align-items:center;padding:9px 10px;border-radius:10px;background:rgba(10,23,30,.45);margin-top:6px}
.ghav{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:12px;color:#0a171e;background:#3ca0dc}.ghrow.bad .ghav{background:#ef7070}.ghrow.warn .ghav{background:#f0a35a}.ghrow.gray .ghav{background:#5f7884}
.ghm{flex:1;min-width:0}.ghm b{color:#fff}.ghm span{font-size:12px;color:#8fa9b5;margin-left:6px}.ghm em{display:block;font-style:normal;font-size:12.5px;margin-top:2px}.ghrow.bad em{color:#ef7070}.ghrow.warn em{color:#f0a35a}.ghrow.gray em{color:#8fa9b5}
.ghm small{display:block;font-size:12px;color:#c5d5dc;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ghsec summary{display:flex;justify-content:space-between;align-items:center;cursor:pointer;list-style:none}.ghsec summary::-webkit-details-marker{display:none}.ghsec summary span{font-size:12px;color:#56bdf0}.ghsec[open] summary span{display:none}.ghmore summary{cursor:pointer;color:#56bdf0;font-size:12.5px;margin-top:8px}
.ghlock input,.ghlock select{background:repeating-linear-gradient(135deg,rgba(255,255,255,.02) 0 6px,transparent 6px 12px),#0b1a21!important;border:1px dashed #2a4a58!important;color:#c5d5dc!important;cursor:not-allowed!important;opacity:1!important}
.ghlock select{-webkit-appearance:none;appearance:none}.ghlock label .lk{font-size:11px}
.ghlock::after{content:"Viene de Gestión Humana";display:block;font-size:10.5px;color:#5f7884;margin-top:3px}
.ghdrop,.ghdrop *{text-transform:none!important;letter-spacing:normal!important}.ghdrop::after{display:none!important}.ghdrop b{font-size:14px}.ghdrop{display:block;font-weight:500;font-size:13px;cursor:pointer;text-align:center;padding:14px;border:2px dashed #2a4a58;border-radius:12px;color:#c5d5dc;transition:.15s}.ghdrop:hover{border-color:#3ca0dc;background:rgba(60,160,220,.07)}.ghdrop b{color:#56bdf0}.ghdrop span{display:block;font-size:12px;color:#8fa9b5;margin-top:3px}
.ghdrop.ok{border-style:solid;border-color:#64b450;background:rgba(100,180,80,.08)}.ghdrop.ok span{color:#a6dc93}.ghdrop.bad{border-color:#ef7070;background:rgba(239,112,112,.07)}.ghacta{margin-top:14px}
.acseg{display:flex;gap:10px;margin:0 0 14px}.acseg button{all:unset;cursor:pointer;padding:10px 18px;border-radius:12px;border:1px solid #1d3946;background:#102530;color:#c5d5dc;font-weight:700;font-size:14px;transition:.15s}.acseg button b{margin-left:6px;padding:1px 9px;border-radius:20px;background:#0a171e;color:#56bdf0;font-size:12px}.acseg button:hover{border-color:#3ca0dc}.acseg button.on{border-color:#3ca0dc;background:rgba(60,160,220,.15);color:#fff;box-shadow:0 0 18px -6px #3ca0dc}
.acseg button b.r{background:#ef7070;color:#0a171e}.acseg button b.o{background:#f0a35a;color:#0a171e}.ghm small.mto{color:#56bdf0;white-space:normal}
.ghok{margin:6px 0 0;color:#8fd47a;font-size:13px}
.ghbox{margin-bottom:12px;padding:10px 12px;border-radius:10px;border:1px solid;font-size:13px}.ghbox.ok{color:#a6dc93;border-color:rgba(100,180,80,.45);background:rgba(100,180,80,.08)}.ghbox.bad{color:#ef7070;border-color:rgba(239,112,112,.5);background:rgba(239,112,112,.08)}.ghbox.warn{color:#f6c38f;border-color:rgba(240,163,90,.45);background:rgba(240,163,90,.08)}.ghbox.info{color:#56bdf0;border-color:rgba(60,160,220,.45);background:rgba(60,160,220,.08)}`;
document.head.appendChild(st);
render();
const R=alertasGH();if(R.ret.length)setTimeout(()=>toast(`⚠ ${R.ret.length} persona(s) retirada(s) en Gestión Humana tienen equipos a su nombre. Revise “Novedades de GH”.`,true),600);
try{if(location.hash==='#novedadesgh')go('novedadesgh')}catch(e){}
})();
/* ===== Flujo de entrega desde Agentes (agregado por la plataforma) =====
   1) Registrar ingreso → Libres. 2) Agentes = personas activas de Gestión Humana.
   3) Al abrir un agente: entregar varios elementos a la vez (un acta), o cambiar / recibir uno (acta solo de eso). */
(function(){
const ced_=c=>String(c||'').replace(/[^0-9A-Za-z]/g,'');
const CATL=k=>k;
const ORD=['torre','portatil','monitor','teclado','mouse','diadema'];
function cats(){const ks=[...ORD.filter(k=>EQK.includes(k)),...EQK.filter(k=>!ORD.includes(k))];return ks.filter(k=>S[k]&&DB[k]).map(k=>[k,k==='torre'?'Torre / CPU':k==='portatil'?'Portátil':cap(S[k].one||S[k].label||k),[k]])}
// las categorías creadas (cámara, etc.) también se pueden entregar a agentes
try{let ch=false;(DB.tipos||[]).forEach(t=>{if(!t.asig){t.asig=true;ch=true}});if(ch){applyCustom();save()}}catch(e){console.error(e)}
const descEq=(sk,r)=>{const i=itemsEq(sk,r)[0];return (i&&i.desc)||eqName(r)||''};
// --- sincroniza Agentes con Gestión Humana
function syncGH(){let ch=false;GH.todos().forEach(e=>{const c=ced_(e.numId);if(!c)return;const est=e.estado==='Retirado'?'Retirado':'Activo';
  let a=DB.agentes.find(x=>x.ghId===e.id)||DB.agentes.find(x=>cleanCed(x.cedula)===c);
  if(!a){if(est==='Retirado')return;a={id:'gh-'+e.id,nombre:e.nombre,cedula:c,operacion:e.centro||'',sede:e.sede||'',cargo:e.cargo||'Agente',telefono:e.celular||'',estado:est,notas:'',creado:nowLocal(),ghId:e.id};DB.agentes.push(a);ch=true;return}
  const u={ghId:e.id,nombre:e.nombre,cedula:c,operacion:e.centro||a.operacion||'',sede:e.sede||a.sede||'',cargo:e.cargo||a.cargo||'',estado:est};
  for(const k in u)if(a[k]!==u[k]){a[k]=u[k];ch=true}
  // los equipos asignados reflejan el nombre / cédula / operación actuales de GH
  equiposDe(a.id).forEach(({r})=>{if(r.persona!==a.nombre||r.identificacion!==a.cedula||(e.centro&&r.operacion!==e.centro)){r.persona=a.nombre;r.identificacion=a.cedula;if(e.centro)r.operacion=e.centro;ch=true}})});if(ch)save()}
window.syncGH=syncGH;syncGH();
// --- vista Agentes
const AG2=window.AG2={q:'',op:''};
window.vAgentes=function(){syncGH();const L=GH.activos(),ops=[...new Set(L.map(e=>e.centro).filter(Boolean))].sort();
  $('#view').innerHTML=header('Agentes','Personas activas registradas en Gestión Humana. Abra un agente para entregarle equipos (un acta con todo lo entregado) o para cambiar o recibir un elemento.','',
   `<div class="filters"><label class="fl grow"><span>Buscar<\/span><input type="search" id="ag2q" placeholder="Cédula o nombre…" value="${esc(AG2.q)}"><\/label><label class="fl"><span>Operación<\/span><select id="ag2op"><option value="">Todas<\/option>${ops.map(o=>`<option ${o===AG2.op?'selected':''}>${esc(o)}<\/option>`).join('')}<\/select><\/label>${btnLimpiar('agentes')}<\/div><div class="countline" id="ag2c"><\/div>`)+
   `<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="ag2w" style="border:0"><\/div><\/div>`;
  $('#ag2q').oninput=e=>{AG2.q=e.target.value;drawAg2()};$('#ag2op').onchange=e=>{AG2.op=e.target.value;drawAg2()};drawAg2()};
function drawAg2(){const q=norm(AG2.q),L=GH.activos().filter(e=>(!AG2.op||e.centro===AG2.op)&&(!q||norm(e.nombre+' '+e.numId).includes(q)||(/^[\d.\s]+$/.test(q)&&ced_(e.numId).includes(ced_(q))))).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  $('#ag2c').textContent=`${L.length} agente(s) activos en Gestión Humana`;
  const C=cats();
  $('#ag2w').innerHTML=L.length?`<table class="t"><thead><tr><th>Cédula<\/th><th>Nombre<\/th><th>Operación<\/th><th>Sede<\/th><th>Elementos entregados<\/th><th>Hoy<\/th><th class="act">Acciones<\/th><\/tr><\/thead><tbody>${L.map(e=>{
    const a=DB.agentes.find(x=>x.ghId===e.id),eq=a?equiposDe(a.id):[],st=GH.estadoHoy(e);
    const chips=C.map(([k,l])=>eq.filter(x=>CATL(x.sk)===k).map(it=>`<span class="echip on" title="${esc(l)}: ${esc(title(it.sk,it.r))}">${ic(it.sk)}${esc(title(it.sk,it.r))}<\/span>`).join('')).join('');
    return `<tr data-aid="${a?a.id:''}"><td class="code">${esc(e.numId)}<\/td><td><b>${esc(e.nombre)}<\/b><div style="font-size:12px;color:var(--muted)">${esc(e.cargo||'')}<\/div><\/td><td>${esc(e.centro||'')}<\/td><td>${esc(e.sede||'')}<\/td>
      <td>${chips||'<span style="color:var(--muted);font-size:12.5px">Sin elementos<\/span>'}<\/td><td>${st?`<span class="ghst ${st.c}">${st.ic} ${esc(st.t==='vac'?'Vacaciones':'Ausente')}<\/span>`:'<span class="ghst ok">Disponible<\/span>'}<\/td>
      <td class="act"><button class="btn sm pri" ${A('openAgente',a?a.id:'')}>Abrir<\/button><\/td><\/tr>`}).join('')}<\/tbody><\/table>`:'<div class="empty">No hay personas activas en Gestión Humana. Regístrelas allá y aparecerán aquí.<\/div>';
  $$('#ag2w tbody tr').forEach(tr=>tr.onclick=ev=>{if(ev.target.closest('[data-act]'))return;if(tr.dataset.aid)openAgente(tr.dataset.aid)})}
// --- ventana del agente
const agDetalleOrig=window.openAgDetail;
function cabecera(a,e){const st=GH.estadoHoy(e);
  return `${st?`<div class="ghbox ${st.c}">${st.ic} <b>Gestión Humana:<\/b> ${esc(st.txt)}<\/div>`:''}
   <div class="agdat"><div class="ghlock"><label><span class="lk">🔒<\/span> Cédula<\/label><input readonly value="${esc(a.cedula)}"><\/div><div class="ghlock"><label><span class="lk">🔒<\/span> Nombre<\/label><input readonly value="${esc(a.nombre)}"><\/div><div class="ghlock"><label><span class="lk">🔒<\/span> Operación<\/label><input readonly value="${esc(a.operacion||'—')}"><\/div><div class="ghlock"><label><span class="lk">🔒<\/span> Sede<\/label><input readonly value="${esc(a.sede||'—')}"><\/div><\/div>`}
window.openAgente=function(aid){DESDE_AG=false;const a=findAg(aid);if(!a){toast('Agente no encontrado.',true);return}
  const e=GH.deAgente(a),ret=!e||e.estado==='Retirado',eq=equiposDe(aid),C=cats();
  const filas=C.map(([k,l,sks])=>{const it=eq.filter(x=>CATL(x.sk)===k),tiene=/* SinCo (23/12/2026): lo que ya tiene y, debajo, lo que se le suma */it.map(x=>`<tr class="has"><td><b>${ic(x.sk)} ${esc(l)}<\/b><\/td><td class="code">${esc(title(x.sk,x.r))}<\/td><td>${esc(descEq(x.sk,x.r))}<div style="font-size:12px;color:var(--muted)">Entregado ${esc(fmtDT(x.r.fechaasig)||'')}<\/div><\/td>
      <td class="act">${ret?`<span class="lkchip" title="Para recibirlo, vaya a Asignados">🔒 Entregado<\/span>`:`<button class="btn sm" ${A('openCambio',aid,x.sk,x.r.id)} aria-label="Cambiar ${esc(l)} ${esc(title(x.sk,x.r))}">🔁 Cambiar<\/button>`}<\/td><\/tr>`).join('');
    if(ret)return tiene||`<tr><td><b>${ic(sks[0])} ${esc(l)}<\/b><\/td><td colspan="3" style="color:var(--muted)">—<\/td><\/tr>`;
    const lib=sks.flatMap(sk=>(DB[sk]||[]).filter(isLibre).map(r=>[sk,r])).sort((p,q)=>String(title(p[0],p[1])).localeCompare(String(title(q[0],q[1])),'es',{numeric:true}));
    if(it.length&&!lib.length)return tiene;
    return tiene+`<tr><td><b>${ic(sks[0])} ${it.length?'Sumarle: ':''}${esc(l)}<\/b><\/td><td colspan="2" class="entC">${lib.length?`<select class="entSel" data-cat="${k}" aria-label="${esc(l)} a entregar"><option value="">— ${it.length?'No sumarle otro':'No entregar'} —<\/option>${lib.map(([sk,r])=>`<option value="${sk}|${r.id}">${sks.length>1?cap(S[sk].one)+' · ':''}${esc(title(sk,r))} · ${esc(descEq(sk,r))}<\/option>`).join('')}<\/select>${lib.length>1?`<button class="btn sm ghost entMas" ${A('otroEnt',k)} hidden>＋ Otro del mismo tipo<\/button>`:''}`:'<span style="color:var(--muted);font-size:12.5px">No hay elementos libres de este tipo. Regístrelos en “Registrar ingreso”.<\/span>'}<\/td><td class="act" style="color:var(--muted);font-size:12px">${lib.length?lib.length+' libre(s)':''}<\/td><\/tr>`}).join('');
  // tecnologías del catálogo que aún no se han creado: se muestran igual
  const usados=new Set(C.flatMap(([k])=>[k,S[k]&&S[k].icon,norm(S[k]&&(S[k].one||''))]));
  const extra=ret?'':ICONS.filter(([ik,l])=>!['otro','diadema','monitor','portatil','teclado','mouse'].includes(ik)&&!usados.has(ik)&&!usados.has(norm(l))).map(([ik,l])=>`<tr class="ph"><td><b>${ic(ik)} ${esc(l)}<\/b><\/td><td colspan="2"><span>No hay elementos de este tipo registrados.<\/span><\/td><td class="act"><button class="btn sm ghost" ${A('nuevaTec')}>＋ Registrar tipo<\/button><\/td><\/tr>`).join('');
  modal(`Agente · ${a.nombre}`,`${cabecera(a,e)}
    <h3 class="enth">Elementos por categoría<\/h3><p class="enthp">${ret?'Esta persona está retirada: solo puede <b>recibir<\/b> los elementos que tenga.':'Seleccione todo lo que le va a entregar: varios elementos, también del mismo tipo. Salen en una sola acta.'}<\/p>${eq.length&&!ret?`<div class="note lknote">Si le va a cambiar algo que ya tiene por otro del mismo tipo, dele <b>🔁 Cambiar<\/b>: devuelve uno, recibe el otro y sale una sola acta. Si solo lo devuelve, dele <b>📥 Recibir<\/b> en <b>Asignados<\/b>. <button class="btn sm" ${A('irAsignados',aid)}>Ir a Asignados de esta persona →<\/button><\/div>`:''}
    <div class="tablewrap" style="max-height:none"><table class="t ent"><thead><tr><th>Categoría<\/th><th>Código<\/th><th>Descripción<\/th><th class="act">Acciones<\/th><\/tr><\/thead><tbody>${filas}${extra}<\/tbody><\/table><\/div>
    ${ret?'':`<div class="resent" id="resEnt"><\/div>`}
    ${ret?'':`<div class="fg" style="margin-top:14px"><div class="f"><label>Fecha de entrega<\/label><input type="datetime-local" id="entF" value="${nowLocal()}"><\/div><div class="f req"><label>Observación de la entrega<\/label><input id="entObs" placeholder="Ej.: ingreso a la campaña, puesto 12…"><\/div><\/div>`}`,
   `<button class="btn ghost" ${A('verHistAg',aid)}>Historial y actas<\/button>${eq.length&&!ret?INV_UNICA.boton(aid,' ghost'):''}<span style="flex:1"><\/span><button class="btn ghost" ${A('closeModal')}>Cerrar<\/button>${ret?'':`${INV_COD.casilla()}<button class="btn pri" ${A('doEntrega',aid)}>Entregar seleccionados y generar acta<\/button>`}`,'lg')
  if(!ret){const upd=()=>{const L=$$('.entSel').filter(x=>x.value).map(x=>{const [sk,id]=x.value.split('|'),r=find(sk,id);return {sk,r}});
    $('#resEnt').innerHTML=L.length?`<h4>📦 Lo que se le va a entregar (${L.length})<\/h4><div class="resl">${L.map(({sk,r})=>`<div class="resi">${ic(sk)}<div><b>${esc(cap(S[sk].one))} · ${esc(title(sk,r))}<\/b><span>${esc(descEq(sk,r))}<\/span><\/div><\/div>`).join('')}<\/div><p>Se generará <b>una sola acta<\/b> con todos estos elementos.<\/p>`:`<p class="resv">Seleccione arriba lo que le va a entregar; aquí aparecerá el resumen antes de generar el acta.<\/p>`;
    const b=document.querySelector('#mfoot [data-act="doEntrega"]');if(b)b.textContent=L.length?`Entregar ${L.length} elemento(s) y generar acta`:'Entregar seleccionados y generar acta';
    /* SinCo (23/12/2026): el mismo no se elige dos veces, y «Otro» aparece si queda alguno libre. */
    $$('.entMas').forEach(m=>{const s=$$(`.entSel[data-cat="${m.dataset.a}"]`),v=s.map(x=>x.value).filter(Boolean);s.forEach(x=>[...x.options].forEach(o=>{o.disabled=!!o.value&&o.value!==x.value&&v.includes(o.value)}));m.hidden=v.length<s.length||s.length>=s[0].options.length-1})};
    $('#mbody .t.ent').onchange=upd;upd()}
};
window.otroEnt=function(k){const s=$$(`.entSel[data-cat="${k}"]`),n=s[0].cloneNode(true);n.value='';s[s.length-1].after(n);n.dispatchEvent(new Event('change',{bubbles:true}));n.focus()};/* SinCo */
window.verHistAg=function(aid){agDetalleOrig(aid)};
// genera el acta (PDF) de los movimientos hechos en fn()
async function conActa(fn,obs,firmado){const bajar=INV_COD.descarga(),/* SinCo (29/12/2026) */antes=new Set(DB.actas.map(x=>x.id));window._skipActaToast=Date.now();fn();save();
  const nuevas=DB.actas.filter(x=>!antes.has(x.id));
  nuevas.forEach(x=>{x.generada=true;x.generadaEn=nowLocal();x.entrega=x.entrega||DB.user||'';if(obs){x.obs=x.obs||obs;x.motivo=obs.replace(/^Motivo del cambio: /,'')}/* SinCo (30/12/2026): el motivo, tal como lo escribieron */});save();if(!await INV_COD.numeradas(nuevas))return null;/* SinCo (24/12/2026) */
  if(firmado)for(const x of nuevas){UPL={aid:x.agenteId,keys:'',actaId:x.id};await onPdf(firmado)}
  else if(bajar)nuevas.forEach(x=>{try{pdfActa(x)}catch(err){console.error(err)}});else nuevas.sinBajar=true;
  return nuevas}
window.doEntrega=async function(aid){const a=findAg(aid),e=GH.deAgente(a);
  if(!e||e.estado==='Retirado'){toast('Esta persona no está activa en Gestión Humana.',true);return}
  const sel=[...new Set($$('.entSel').map(s=>s.value).filter(Boolean))].map(v=>v.split('|'));/* SinCo */
  if(!sel.length){toast('Seleccione al menos un elemento para entregar.',true);return}
  const obs=$('#entObs').value.trim();if(!obs){toast('Escriba la observación de la entrega.',true);$('#entObs').focus();return}
  const f=$('#entF').value||nowLocal();
  const n=await conActa(()=>sel.forEach(([sk,id])=>{const r=find(sk,id);if(r&&isLibre(r)){if(e.centro)r.operacion=e.centro;setAgent(sk,r,a,f,obs)}}),obs);if(!n)return;
  render();openAgente(aid);toast(`Se entregaron ${sel.length} elemento(s) a ${a.nombre}. Acta ${n.map(x=>x.numero).join(', ')} ${n.sinBajar?'creada'+INV_COD.SIN_BAJAR:'generada: imprímala, hágala firmar y súbala en Actas'}.`)};
const destHTML=`<div class="f"><label>¿A dónde pasa el elemento que devuelve?<\/label><div class="dest">${[['Libre','✅ Libre (en buen estado)'],['En reparación','🔧 En reparación'],['Malo','⛔ Malo / dañado']].map(([v,l],i)=>`<label><input type="radio" name="dest" value="${v}" ${i?'':'checked'}> ${l}<\/label>`).join('')}<\/div><\/div>`;
function aplicarDestino(sk,r,a,dest,mot){if(dest==='Libre')return;r.estado=dest;r.fechaestado=nowLocal();r.motivo=mot;r.ultimoAgente={nombre:a.nombre,cedula:a.cedula,hasta:nowLocal()};r.ultResp=`${a.nombre} · CC ${a.cedula} · hasta ${fmtDT(nowLocal())}`;log('Cambio de estado',sk,title(sk,r),`Libre → ${dest} · ${mot}`)}
let DE_LISTA=false;/* SinCo (30/12/2026): se abrió desde una lista, no desde la ficha */
window.openCambio=function(aid,sk,id,de){const a=findAg(aid),r=find(sk,id),sks=[sk],e=a&&GH.deAgente(a);DE_LISTA=de==='lista';
  const no=!e||e.estado==='Retirado'?'Esta persona no está activa en Gestión Humana: solo puede devolver lo que tiene.':!r||r.agenteId!==aid?'Esta persona ya no tiene ese elemento.':'';if(no){toast(no,true);return}
  const lib=sks.flatMap(k=>(DB[k]||[]).filter(isLibre).map(x=>[k,x])).sort((p,q)=>String(title(p[0],p[1])).localeCompare(String(title(q[0],q[1])),'es',{numeric:true}));
  modal(`Cambiar ${S[sk].one} ${title(sk,r)} · ${a.nombre}`,`${cabecera(a,GH.deAgente(a))}
   <div class="note">El agente devuelve <b>${esc(cap(S[sk].one))} ${esc(title(sk,r))}<\/b> (${esc(descEq(sk,r))}) y recibe otro. Se genera un acta solo de este cambio.<\/div>
   <div class="fg"><div class="f req wide"><label for="cbN">Elemento que recibe a cambio<\/label>${lib.length?`<select id="cbN"><option value="">Seleccione…<\/option>${lib.map(([k,x])=>`<option value="${k}|${x.id}">${sks.length>1?cap(S[k].one)+' · ':''}${esc(title(k,x))} · ${esc(descEq(k,x))}<\/option>`).join('')}<\/select>`:'<div style="color:var(--bad)">No hay elementos libres de esta categoría. Regístrelos en “Registrar ingreso”.<\/div>'}<\/div>
   <div class="f req wide"><label for="cbM">Motivo del cambio<\/label><input id="cbM" placeholder="Ej.: se dañó, actualización, cambio de puesto…"><\/div>${destHTML}<\/div>`,
   `${DE_LISTA?volverBtn(aid):`<button class="btn ghost" ${A('openAgente',aid)}>← Volver<\/button>`}<span style="flex:1"><\/span>${lib.length?`${INV_COD.casilla()}<button class="btn pri" ${A('doCambio',aid,sk,id)}>Cambiar y generar acta<\/button>`:''}`,'lg')};
window.doCambio=async function(aid,sk,id){const a=findAg(aid),r=find(sk,id),v=$('#cbN')&&$('#cbN').value,mot=$('#cbM').value.trim(),dest=($('input[name=dest]:checked')||{}).value||'Libre';
  if(!v){toast('Seleccione el elemento que recibe a cambio.',true);return}if(!mot){toast('Escriba el motivo del cambio.',true);$('#cbM').focus();return}
  const [nk,nid]=v.split('|'),n=find(nk,nid),e=a&&GH.deAgente(a);
  /* SinCo (30/12/2026): se mira todo antes de tocar nada. Los dos movimientos y el acta van en un solo guardado: queda el cambio completo o no queda nada. */
  const no=!e||e.estado==='Retirado'?'Esta persona no está activa en Gestión Humana.':!r||r.agenteId!==aid?'Esta persona ya no tiene ese elemento.':!n||!isLibre(n)?'El elemento que recibe ya no está libre: elija otro.':'';
  if(no){toast(no+' No se guardó nada.',true);return}
  const L=await conActa(()=>{setAgent(sk,r,null,'',`Cambio por ${title(nk,n)} · ${mot}`);r.motivo=mot;aplicarDestino(sk,r,a,dest,mot);if(e&&e.centro)n.operacion=e.centro;setAgent(nk,n,a,nowLocal(),`Cambio de equipo: reemplaza ${title(sk,r)} · ${mot}`)},`Motivo del cambio: ${mot}`);if(!L)return;
  render();if(DE_LISTA)closeModal();else openAgente(aid);toast(`Cambio registrado: ${title(sk,r)} → ${title(nk,n)}. Acta ${L.map(x=>x.numero).join(', ')} ${L.sinBajar?'creada'+INV_COD.SIN_BAJAR:'generada'}.`)};
let DESDE_AG=false;
const volverBtn=aid=>DESDE_AG?`<button class="btn ghost" ${A('openAgente',aid)}>← Volver<\/button>`:`<button class="btn ghost" ${A('closeModal')}>Cancelar<\/button>`;
function trasRecibo(aid,txt){const a=findAg(aid);render();
  if(DESDE_AG){openAgente(aid);toast(txt);return}
  const e=a&&GH.deAgente(a),activo=e&&e.estado!=='Retirado';
  modal('Recibido ✓',`<div class="note">${esc(txt)}<\/div>${activo?`<p style="margin:12px 0 0">¿Le va a entregar un elemento nuevo a <b>${esc(a.nombre)}<\/b>? Ábralo en Agentes y seleccione lo que le entrega; se generará un acta solo de lo nuevo.<\/p>`:''}`,
   `<span style="flex:1"><\/span><button class="btn ghost" ${A('closeModal')}>Cerrar<\/button>${activo?`<button class="btn pri" ${A('irAgente',aid)}>Ir al agente para entregarle otro →<\/button>`:''}`)}
window.irAgente=function(aid){closeModal();go('agentes');setTimeout(()=>openAgente(aid),60)};
window.irAsignados=function(aid){const a=findAg(aid);closeModal();sinFiltros('asignados');CUI.asignados.q=a.cedula||a.nombre;go('asignados')};
window.openRecibo=function(aid,sk,id){const a=findAg(aid),r=find(sk,id);
  modal(`Recibir ${S[sk].one} ${title(sk,r)} · ${a.nombre}`,`${cabecera(a,GH.deAgente(a))}
   <div class="note">El agente entrega <b>${esc(cap(S[sk].one))} ${esc(title(sk,r))}<\/b> (${esc(descEq(sk,r))}) a Sistemas. Se genera un acta solo de este recibo.<\/div>
   <div class="fg"><div class="f req wide"><label>Motivo / observación<\/label><input id="rcM" placeholder="Ej.: retiro de la empresa, se dañó, ya no lo necesita…"><\/div>${destHTML}
   <div class="f wide"><label>Acta firmada (opcional)<\/label><label class="ghdrop"><input type="file" id="rcPdf" accept="application/pdf,.pdf" hidden>📎 <b>Adjuntar si ya la tiene firmada<\/b><span id="rcPdfN">Si no la adjunta, queda por firmar en «Actas pendientes»<\/span><\/label><\/div><\/div>`,
   `${volverBtn(aid)}<span style="flex:1"><\/span>${INV_COD.casilla()}<button class="btn pri" ${A('doRecibo',aid,sk,id)}>Recibir y generar acta<\/button>`,'lg');
  $('#rcPdf').onchange=()=>{const f=$('#rcPdf').files[0];$('#rcPdfN').innerHTML=f?`✓ <b>${esc(f.name)}<\/b>`:'';$('#rcPdf').closest('.ghdrop').classList.toggle('ok',!!f);INV_COD.conFirmada(f)}};
window.doRecibo=async function(aid,sk,id){const a=findAg(aid),r=find(sk,id),mot=$('#rcM').value.trim(),dest=($('input[name=dest]:checked')||{}).value||'Libre',f=$('#rcPdf').files[0]||null;
  if(!mot){toast('Escriba el motivo de la recepción.',true);$('#rcM').focus();return}
  if(f&&!/pdf$/i.test(f.type)&&!/\.pdf$/i.test(f.name)){toast('El acta debe ser PDF.',true);return}
  const L=await conActa(()=>{setAgent(sk,r,null,'',mot);r.motivo=mot;aplicarDestino(sk,r,a,dest,mot)},mot,f);if(!L)return;
  trasRecibo(aid,`${cap(S[sk].one)} ${title(sk,r)} recibid${fem(sk)?'a':'o'}${dest==='Libre'?' y quedó en Libres':' · '+dest}. Acta ${L.map(x=>x.numero).join(', ')} ${L.sinBajar?'creada'+INV_COD.SIN_BAJAR:!f?'generada':L.every(x=>x.firmada)?'guardada firmada':'creada, pero el PDF firmado no se guardó: súbalo en Actas'}.`)};
// --- recibir TODO lo que tiene el agente con una sola acta (retiros)
window.openReciboTodo=function(aid){const a=findAg(aid),eq=equiposDe(aid);if(!eq.length){toast('Este agente no tiene elementos asignados.');return}
  const op=v=>[['Libre','✅ Libre'],['En reparación','🔧 En reparación'],['Malo','⛔ Malo']].map(([x,l])=>`<option value="${x}" ${x===v?'selected':''}>${l}<\/option>`).join('');
  modal(`Recibir todo · ${a.nombre}`,`${cabecera(a,GH.deAgente(a))}
   <div class="note">Se recibe todo lo que tiene a su nombre y se genera <b>una sola acta<\/b> con los ${eq.length} elemento(s). Indique cómo llega cada uno.<\/div>
   <div class="tablewrap" style="max-height:none"><table class="t ent"><thead><tr><th>Recibir<\/th><th>Elemento<\/th><th>Código<\/th><th>Descripción<\/th><th>Llega<\/th><\/tr><\/thead><tbody>
   ${eq.map(x=>`<tr><td><input type="checkbox" class="rtChk" data-v="${x.sk}|${x.r.id}" checked><\/td><td><b>${ic(x.sk)} ${esc(cap(S[x.sk].one))}<\/b><\/td><td class="code">${esc(title(x.sk,x.r))}<\/td><td>${esc(descEq(x.sk,x.r))}<\/td><td><select class="rtDest" data-v="${x.sk}|${x.r.id}">${op('Libre')}<\/select><\/td><\/tr>`).join('')}<\/tbody><\/table><\/div>
   <div class="fg" style="margin-top:14px"><div class="f req wide"><label>Motivo / observación<\/label><input id="rtM" value="${GH.deAgente(a)&&GH.deAgente(a).estado==='Retirado'?'Retiro de la empresa':''}" placeholder="Ej.: retiro de la empresa"><\/div>
   <div class="f wide"><label>Acta firmada (opcional)<\/label><label class="ghdrop"><input type="file" id="rtPdf" accept="application/pdf,.pdf" hidden>📎 <b>Adjuntar si ya la tiene firmada<\/b><span id="rtPdfN">Si no la adjunta, queda por firmar en «Actas pendientes»<\/span><\/label><\/div><\/div>`,
   `${volverBtn(aid)}<span style="flex:1"><\/span>${INV_COD.casilla()}<button class="btn pri" ${A('doReciboTodo',aid)}>Recibir y generar una sola acta<\/button>`,'lg');
  $('#rtPdf').onchange=()=>{const f=$('#rtPdf').files[0];$('#rtPdfN').innerHTML=f?`✓ <b>${esc(f.name)}<\/b>`:'';$('#rtPdf').closest('.ghdrop').classList.toggle('ok',!!f);INV_COD.conFirmada(f)}};
window.doReciboTodo=async function(aid){const a=findAg(aid),sel=$$('.rtChk').filter(c=>c.checked).map(c=>c.dataset.v),mot=$('#rtM').value.trim(),f=$('#rtPdf').files[0]||null;
  if(!sel.length){toast('Seleccione al menos un elemento.',true);return}if(!mot){toast('Escriba el motivo de la recepción.',true);$('#rtM').focus();return}
  if(f&&!/pdf$/i.test(f.type)&&!/\.pdf$/i.test(f.name)){toast('El acta debe ser PDF.',true);return}
  const dest={};$$('.rtDest').forEach(s=>dest[s.dataset.v]=s.value);
  const L=await conActa(()=>sel.forEach(v=>{const [sk,id]=v.split('|'),r=find(sk,id);if(!r)return;setAgent(sk,r,null,'',mot);r.motivo=mot;aplicarDestino(sk,r,a,dest[v],mot)}),mot,f);if(!L)return;
  trasRecibo(aid,`Se recibieron ${sel.length} elemento(s) de ${a.nombre} en una sola acta (${L.map(x=>x.numero).join(', ')})${L.sinBajar?INV_COD.SIN_BAJAR:!f?'':L.every(x=>x.firmada)?', guardada firmada':', pero el PDF firmado no se guardó: súbalo en Actas'}.`)};
window.nuevaTec=function(){closeModal();go('ingreso');setTimeout(()=>{try{openTipoEditor()}catch(e){}},150);toast('Cree el tipo de tecnología y registre sus elementos; luego aparecerán para entregar.')};
// agentes enlazados a GH: no se editan ni se eliminan desde Sistemas
const _agForm=window.openAgForm,_agDel=window.delAgente;
window.openAgForm=function(id){const a=id&&findAg(id);if(a&&a.ghId){toast('Los datos de esta persona se actualizan desde Gestión Humana.',true);return}return _agForm(id)};
window.delAgente=function(id){const a=findAg(id);if(a&&a.ghId){toast('Esta persona está registrada en Gestión Humana; no se puede eliminar desde Sistemas.',true);return}return _agDel(id)};
// --- redirecciones: asignar solo desde Agentes
window.openAgDetail=window.openAgente;
window.openAsignarEquipo=function(aid){openAgente(aid)};
window.openAsignar=function(){closeModal();go('agentes');toast('Los equipos se entregan desde Agentes: abra la persona y seleccione lo que le va a entregar.')};
window.openGestion=function(sk,id){const r=find(sk,id);if(r&&r.agenteId&&findAg(r.agenteId))return openRecibo(r.agenteId,sk,id);openAsignar()};
window.openDevolver=window.openGestion;
const _openEstado=window.openEstado;
window.openEstado=function(sk,id,pre){const r=find(sk,id);
  if(r&&r.agenteId&&findAg(r.agenteId)){toast('Este elemento está entregado a un agente: primero recíbalo (allí elige si queda libre, en reparación o malo) y se genera el acta.');return openRecibo(r.agenteId,sk,id)}
  return _openEstado(sk,id,pre)};
if(typeof ACT!=='undefined')Object.assign(ACT,{otroEnt,irAgente,irAsignados,openEstado,openAgForm,delAgente,nuevaTec,openReciboTodo,doReciboTodo,openAgente,verHistAg,doEntrega,openCambio,doCambio,openRecibo,doRecibo,openAgDetail:openAgente,openAsignarEquipo,openAsignar,openGestion,openDevolver});
const st=document.createElement('style');st.textContent=`
.lkchip{display:inline-block;padding:4px 10px;border-radius:999px;border:1px dashed #2a4a58;color:#8fa9b5;font-size:12px;font-weight:700;white-space:nowrap;cursor:help}.lknote{margin:10px 0 12px;line-height:1.55}.lknote .btn{margin-left:6px}
.agdat{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}.agdat .ghlock label{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--muted);margin-bottom:4px;font-weight:700}.agdat .ghlock input{width:100%;padding:9px 10px;border-radius:10px}
.enth{margin:6px 0 2px;font-size:15px}.enthp{margin:0 0 10px;color:var(--muted);font-size:13px}
.t.ent select{width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--line,#1d3946);background:#0b1a21;color:#fff}
.t.ent tr.has td{background:rgba(100,180,80,.05)}.t.ent tr.has td:first-child{box-shadow:inset 3px 0 0 #64b450}
.echip{display:inline-flex;align-items:center;gap:4px;margin:2px 4px 2px 0;padding:2px 8px;border-radius:12px;font-size:11.5px;border:1px solid rgba(60,160,220,.4);color:#56bdf0;background:rgba(60,160,220,.08)}.echip svg.ic{width:13px;height:13px}
.ghst{font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:12px;border:1px solid}.ghst.ok{color:#8fd47a;border-color:rgba(100,180,80,.45)}.ghst.info{color:#56bdf0;border-color:rgba(60,160,220,.45)}.ghst.warn{color:#f0a35a;border-color:rgba(240,163,90,.45)}
.t.ent tr.ph td{opacity:.6}.t.ent tr.ph td span{font-size:12.5px;color:var(--muted)}
.resent{margin-top:14px;padding:14px;border-radius:12px;border:1px solid rgba(100,180,80,.45);background:rgba(100,180,80,.06)}.resent h4{margin:0 0 10px;font-size:14px;color:#a6dc93}.resent p{margin:10px 0 0;font-size:12.5px;color:#c5d5dc}.resent p.resv{margin:0;color:var(--muted)}
.resl{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}.resi{display:flex;gap:10px;align-items:center;padding:9px 11px;border-radius:10px;background:rgba(10,23,30,.55);border:1px solid #1d3946}.resi svg.ic{width:20px;height:20px;flex:none;color:#64b450}.resi b{display:block;color:#fff;font-size:13px}.resi span{font-size:12px;color:#8fa9b5}
.dest{display:flex;gap:10px;flex-wrap:wrap}.dest label{display:flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid #1d3946;border-radius:10px;cursor:pointer;text-transform:none;letter-spacing:0;font-size:13px;color:#c5d5dc}
@media(max-width:800px){.agdat{grid-template-columns:1fr 1fr}}`;document.head.appendChild(st);
if(CUR==='agentes'||CUR==='equipos')render();
})();
// SinCo (S8, CSP 21/12/2026): lo que hacían los botones de «Actas» en línea.
window.invActasModo=function(m){window.ACMODE=m;if(m==='pend')ACUI.est='pend';vActas()};
