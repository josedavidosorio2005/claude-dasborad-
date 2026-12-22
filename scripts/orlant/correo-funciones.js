// scripts/orlant/correo-funciones.js — 22/12/2026. Lo que cambia de «Gestión correo» (HTML de Edwin) para vivir en la plataforma.
// NO se carga en ninguna página ni se ejecuta suelto: scripts/orlant/generar-correo.js toma cada función de aquí y la pone en
// lugar de la que tiene el mismo nombre en el HTML, o la agrega si es nueva.
//
// Regla del archivo: cada función empieza en la columna 0 y todo su cuerpo va sangrado (así la recorta el generador). El
// comentario de encima pasa con ella; los títulos («// ── … ──») son solo para leer este archivo.
/* eslint-disable */

//# ESTADO
/* Plataforma: lo que guardaba IndexedDB vive en el servidor (/api/orlant/correo, server/orlant-correo.js). Los registros llegan por
   meses (TENGO: los que ya están aquí): abrir solo baja el mes actual. REV es la última lectura: si nada cambió desde ella, el
   servidor manda solo los meses que faltan. */
let CO={ asesores:[], porActivar:[], campos:[], registros:[], meses:[], version:0 };
let VISTA=null, REV='', TENGO=new Set(), FESTIVOS=new Set(), DESFASE=0, coAsesor=null;
let coTabAct='asesores', coClave='', guardando=false, enCurso=Promise.resolve();
let COFORM=null, COPINT=null; // la versión de los campos con la que se pintó el formulario, y los campos que muestra «Campos»
const coBusq={}, CO_MF_BIEN={}; // lo buscado en las opciones de cada campo; la última selección de meses que sí se leyó

//# FUNCIONES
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

// ── Ventana y navegación ── la vista (supervisor o asesora) la decide el servidor.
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

// ── Filtro de mes ── los meses y sus totales los manda el servidor, aunque sus registros no estén aquí.
function coMFOpciones(k){ const m=new Map([[ahora().slice(0,7),0]]); CO.meses.forEach(x=>m.set(x.mes,x.correos));
  return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])); }
function coMFMarcar(k,el){ const f=coMF(k), s=new Set(f.sel||coMFOpciones(k).map(x=>x[0])); el.checked?s.add(el.value):s.delete(el.value); f.sel=s;
  coMFSinFechas(k); ROOT.querySelector(`#${CO_MF_BOX[k]} .ms-btn span`).textContent=coMFTexto(k); coMFCb(k); }
// Cambió el periodo: si faltan meses, los pide y pinta cuando ya están. Si no se pudieron leer, el filtro vuelve a donde estaba.
async function coMFCb(k){
  if(coFaltanMeses() && !await refrescar()){ coMF(k).sel=k in CO_MF_BIEN?CO_MF_BIEN[k]:new Set([ahora().slice(0,7)]); return coMFPintar(k); }
  CO_MF_BIEN[k]=coMF(k).sel;
  if(k==='g') coPintarGestiones(); else if(k==='r'){ coLlenarCampos(); coPintarRegistros(); } else { coFormAlDia(); coPintarMios(); }
}
function coFechaCambio(){ if($('coFD').value||$('coFH').value){ coMF('r').sel=null; coMFPintar('r'); } coMFCb('r'); }

// ── Asesora ──
function coPintarAsesora(){ coFormAlDia(); coMFPintar('as'); coPintarMios(); }
// El formulario solo se rehace si el supervisor cambió los campos; lo que ya estaba escrito y sigue sirviendo se conserva.
function coFormAlDia(){
  if(COFORM===CO.version) return;
  const v={}; ROOT.querySelectorAll('#coForm .coVal').forEach(e=>{ v[e.dataset.c]=e.value; });
  coPintarForm({cant:$('coCant').value,obs:$('coObs').value,valores:v});
}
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
    <button class="btn ok" id="coBtnReg" onclick="coRegistrar()">Registrar correo</button></div>`;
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
async function coBorrarReg(id){
  if(!await confirmar('¿Eliminar este registro de correo?',{titulo:'Eliminar registro',ok:'Eliminar',peligro:true})) return;
  const {r}=await accion(()=>API.borrar(id),'No se eliminó'); if(VISTA===null) return;
  if(VISTA==='asesor') coPintarAsesora(); else coPintarTab(coTabAct);
  if(r) toast('Registro eliminado');
}

// ── Supervisor ──
function coTab(t,recienLeido){
  coTabAct=t; marcarPestana('#coTabs button',t);
  const m={asesores:'coTAsesores',campos:'coTCampos',registros:'coTRegistros',gestiones:'coTGestiones'};
  Object.entries(m).forEach(([k,id])=>$(id).classList.toggle('hidden',k!==t));
  coPintarTab(t);
  if(!recienLeido) ponerAlDia();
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
// Los asesores son usuarios ASESOR de ORLANT: el supervisor los activa aquí, no los crea ni les cambia el nombre.
function coPintarAsesores(){
  $('coTAsesores').innerHTML=`<div class="card co-asesores">
    <h3>Asesores de Gestión correo</h3>
    <p class="nota">Solo los asesores <b>activos</b> pueden entrar y llevar el registro de correos.</p>
    <div class="fila co-nuevo"><select class="inp" id="coNuevoAs" aria-label="Persona que vas a activar"><option value="">${CO.porActivar.length?'Elige a la persona…':'Ya están todas activadas'}</option>${CO.porActivar.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join('')}</select>
      <button class="btn pri" onclick="coActivarNueva()">Activar</button></div>
    ${CO.asesores.length?CO.asesores.map(a=>`<div class="tipi-row"><span><b>${esc(a.nombre)}</b> <small class="muted">· ${fmt(a.correos)} ${a.correos===1?'correo registrado':'correos registrados'}${a.enOrlant?'':' · ya no es asesor de ORLANT'}</small></span>
        <label class="chk"><input type="checkbox" id="coAs_${a.id}" ${a.activo?'checked':''} ${a.activo||a.enOrlant?'':'disabled'} aria-label="${esc(a.nombre)}, activo" onchange="coActivar('${a.id}',this.checked)"> <span class="tag${a.activo?' v':''}">${a.activo?'Activo':'Inactivo'}</span></label></div>`).join(''):'<p class="muted">Todavía no hay asesores.</p>'}
  </div>`;
}
async function coActivarNueva(){ const id=$('coNuevoAs').value; if(!id) return toast('Elige a la persona que vas a activar'); await coActivar(id,true); }
async function coActivar(id,on){
  const n=(CO.asesores.concat(CO.porActivar).find(a=>a.id===id)||{nombre:'El asesor'}).nombre;
  const {r}=await accion(()=>API.activar(id,on===true),'No se guardó'); if(VISTA===null) return;
  coPintarAsesores(); const c=$('coAs_'+id); if(c) c.focus();
  if(r) toast(`${n} ${on?'ya puede':'ya no puede'} entrar a Gestión correo`);
}

// ── Campos ── cada cambio lleva la versión que se está viendo: si otra persona cambió los campos antes, no se pisa.
function coPintarCampos(){
  const y=new Map([...ROOT.querySelectorAll('.co-ops')].map(e=>[e.id,e.scrollTop]));
  COPINT={version:CO.version,campos:CO.campos};
  $('coTCampos').innerHTML=`<div class="card"><div class="gr-tit"><div><h3 class="co-t">Campos del registro</h3>
      <p class="muted co-nota">La <b>Cantidad</b> siempre está y arranca en 1. Aquí agregas, editas o eliminas los demás campos y sus opciones.</p></div>
      <button class="btn pri" id="coNuevoC" onclick="coNuevoCampo()">+ Agregar campo</button></div></div>
    <div class="co-campos-grid">${CO.campos.map((c,i)=>{ const n=esc(c.nombre), fin=i===CO.campos.length-1;
      return `<section class="card co-campo" aria-label="${n}"><div class="co-campo-h"><h3 class="co-t">${n}</h3><small class="muted">${fmt(c.opciones.length)} ${c.opciones.length===1?'opción':'opciones'}</small></div>
        <div class="fila co-campo-b"><label class="chk"><input type="checkbox" id="coOb_${c.id}" ${c.obligatorio?'checked':''} aria-label="${n}, obligatorio" onchange="coObligatorio('${c.id}',this.checked)"> Obligatorio</label>
          <button class="btn sm" id="coSu_${c.id}" ${i===0?'disabled':''} aria-label="Subir ${n}" onclick="coMoverCampo('${c.id}',-1)">↑</button><button class="btn sm" id="coBa_${c.id}" ${fin?'disabled':''} aria-label="Bajar ${n}" onclick="coMoverCampo('${c.id}',1)">↓</button>
          <button class="btn sm" id="coNo_${c.id}" aria-label="Editar el nombre de ${n}" onclick="coRenombrarCampo('${c.id}')">Editar nombre</button><button class="btn sm peligro" aria-label="Eliminar el campo ${n}" onclick="coBorrarCampo('${c.id}')">Eliminar</button></div>
        <div class="fila co-nuevo"><input class="inp" id="coOpN_${c.id}" maxlength="150" placeholder="Nueva opción" aria-label="Nueva opción de ${n}" onkeydown="if(event.key==='Enter')coAgregarOp('${c.id}')"><button class="btn pri sm" onclick="coAgregarOp('${c.id}')">Agregar</button></div>
        ${c.opciones.length>10?`<input class="inp ancho co-buscar" placeholder="Buscar en ${esc(c.nombre.toLowerCase())}…" aria-label="Buscar en ${n}" value="${esc(coBusq[c.id]||'')}" oninput="coFiltrarOps('${c.id}',this.value)">`:''}
        <div class="co-ops" id="coOps_${c.id}">${c.opciones.length?c.opciones.map((o,j)=>`<div class="co-op" data-v="${esc(o.toLowerCase())}"><span>${esc(o)}</span><span class="acc-btns"><button class="btn sm" aria-label="Editar ${esc(o)}" onclick="coEditarOp('${c.id}',${j})">Editar</button><button class="btn sm peligro" aria-label="Eliminar ${esc(o)}" onclick="coBorrarOp('${c.id}',${j})">Eliminar</button></span></div>`).join(''):'<div class="co-op muted">Sin opciones: este campo no se pide todavía.</div>'}</div></section>`; }).join('')}</div>`;
  CO.campos.forEach(c=>{ if(c.opciones.length>10) coFiltrarOps(c.id,coBusq[c.id]||''); const e=$('coOps_'+c.id); e.scrollTop=y.get(e.id)||0; });
}
function coFiltrarOps(id,q){ coBusq[id]=q; const t=q.toLowerCase(); ROOT.querySelectorAll(`#coOps_${id} .co-op`).forEach(e=>{ if(e.dataset.v!=null) e.classList.toggle('hidden',!e.dataset.v.includes(t)); }); }
// Con un rechazo por el texto (repetido, muy largo) la pantalla se queda como está, para corregirlo.
async function coCambiar(cuerpo,foco){
  let r=null, e=null;
  try{ r=await API.campos({...cuerpo,version:COPINT.version}); }catch(x){ e=x; }
  if(!e || [403,404,409].includes(e.status)){ if(!await refrescar()) return null; coPintarCampos(); }
  if(e) toast('No se guardó: '+e.message); else { const f=foco&&$(foco); if(f) f.focus(); }
  return r;
}
function coVisto(id){ return COPINT.campos.find(c=>c.id===id); }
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

// ── Gestiones y Registros ──
// Color fijo por asesor según su volumen total (lo suma el servidor), para que no cambie al filtrar.
function coColoresAs(){ return new Map(CO.asesores.filter(a=>a.correos>0).sort((a,b)=>b.correos-a.correos).slice(0,PAL.length).map((a,i)=>[a.id,PAL[i]])); }
function coLlenarAs(id){ const v=$(id).value; $(id).innerHTML='<option value="">Todos</option>'+CO.asesores.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join(''); $(id).value=v; if(!$(id).value) $(id).value=''; }
function coLlenarGestiones(){ coLlenarAs('coGAs'); coMFPintar('g'); }
function coGranSel(g){ CO_GRAN=g; ROOT.querySelectorAll('#coGSeg button').forEach(b=>{ b.classList.toggle('act',b.dataset.g===g); b.setAttribute('aria-pressed',String(b.dataset.g===g)); }); }
function coLimpiarG(){ $('coGAs').value=''; coGranSel('d'); coMFReset('g'); coMFPintar('g'); coMFCb('g'); }
function coLlenarFiltros(){ coMFPintar('r'); coLlenarAs('coFAs'); coLlenarCampos(); }
// Un filtro por campo, con los valores que traen los registros de los meses elegidos.
function coLlenarCampos(){
  const prev={}; ROOT.querySelectorAll('#coFCampos select').forEach(s=>{ prev[s.dataset.c]=s.value; });
  $('coFCampos').innerHTML=CO.campos.map(c=>{ const vals=[...new Set(CO.registros.map(r=>r.valores[c.id]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    return `<label class="f">${esc(c.nombre)}<select class="inp co-filtro" data-c="${c.id}" onchange="coPintarRegistros()"><option value="">Todos</option>${vals.map(v=>`<option value="${esc(v)}"${prev[c.id]===v?' selected':''}>${esc(v)}</option>`).join('')}</select></label>`; }).join('');
}
function coLimpiarF(){ ['coFAs','coFD','coFH'].forEach(id=>{ $(id).value=''; }); ROOT.querySelectorAll('#coFCampos select').forEach(s=>{ s.value=''; }); coMFReset('r'); coMFPintar('r'); coMFCb('r'); }
