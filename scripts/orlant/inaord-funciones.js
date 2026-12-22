// scripts/orlant/inaord-funciones.js — 22/12/2026. Lo que cambia del HTML de Edwin («Inasistencia» y «Ordenamiento 3P» de
// ORLANT) para vivir en la plataforma. NO se carga en ninguna página ni se ejecuta suelto: scripts/orlant/generar-inaord.js
// toma cada función de aquí y la pone en lugar de la que tiene el mismo nombre en el HTML, o la agrega si es nueva.
//
// Regla del archivo: cada función empieza en la columna 0 y todo su cuerpo va sangrado (así la recorta el generador). El
// comentario de encima pasa con ella; los títulos («// ── … ──») son solo para leer este archivo.
/* eslint-disable */

//# ESTADO
/* Plataforma: lo que guardaba IndexedDB vive en el servidor (/api/orlant/gestion, server/orlant-inaord.js). Cada acción llama a
   su ruta y después relee; el servidor manda solo lo que cambió desde la última lectura (REV y EPOCA). */
let S = { agentes:[], candidatas:[], tipis:[], efectivas:[], casos:{}, cargas:[], festivos:[], histCuenta:[] };
let VISTA=null, REV=null, EPOCA=null, FIRMA='', DESFASE=0;
let supTab='asignar', codFg='', guardando=false, focoAntes=null;

//# FUNCIONES
// Devuelve true si cambió algo de lo que se pinta.
async function cargarEstado(){
  const desde = REV;
  let r = await API.estado(desde, EPOCA);
  if(r.parcial && (desde===null || r.vista!==VISTA || r.epoca!==EPOCA || r.desde>REV)) r = await API.estado(null);
  if(r.epoca===EPOCA && REV!==null && r.rev<REV) return false; // llegó después de una lectura más nueva
  const casos = r.parcial ? S.casos : {}, llegan = r.casos||[], borrados = r.borrados||[], docs = new Set(r.docs||[]);
  borrados.forEach(id=>{ delete casos[id]; });
  if(docs.size) Object.keys(casos).forEach(id=>{ if(docs.has(docDe(casos[id]))) delete casos[id]; });
  llegan.forEach(c=>{ casos[c._id]=c; });
  const esAsesor = r.vista==='asesor', ags = new Map(r.parcial && esAsesor ? S.agentes.map(a=>[a.id,a]) : []);
  (r.agentes||[]).forEach(a=>ags.set(a.id,a));
  const cfg = r.config||{tipis:[],efectivas:[]}, firma = JSON.stringify([cfg, r.cargas||0, r.candidatas||0, esAsesor?r.histCuenta:r.agentes]);
  const cambio = !r.parcial || llegan.length>0 || borrados.length>0 || docs.size>0 || firma!==FIRMA;
  VISTA=r.vista; REV=r.rev; EPOCA=r.epoca; FIRMA=firma;
  S={ agentes:[...ags.values()], candidatas:r.candidatas||[], tipis:cfg.tipis.slice(), efectivas:cfg.efectivas.slice(), casos, cargas:r.cargas||[], festivos:(r.parcial ? S.festivos : r.festivos)||[], histCuenta:r.histCuenta||[] };
  if(esAsesor) agenteActual=String(r.yo.id);
  const dif=new Date(String(r.ahora||'').replace(' ','T')).getTime()-Date.now();
  DESFASE = Math.abs(dif)>90000 ? dif : 0; // el reloj o la zona horaria de ese equipo no es la de Colombia
  return cambio;
}
// Las gestiones que cuentan: por registro y mes, la última (server/orlant-gestiones-mes.js). Son la actual y las anteriores que marca el
// servidor, a nombre de quien las hizo.
function gestionAnterior(c,g,id,ag){ return Object.assign({},c,{_id:id,_virtual:true,_estado:'gestionado',_agente:ag,_tipi:g.tipi,_obs:g.obs||'',_fg:g.fg,_citas:g.citas||0,_rell:null}); }
function gestionesCuentan(){ const out=[];
  for(const c of Object.values(S.casos)){ if(c._estado==='gestionado') out.push(c);
    (c._prev||[]).forEach((g,i)=>{ if(g.cuenta) out.push(gestionAnterior(c,g,c._id+'#'+i,g.ag)); }); }
  return out; }
// Las de la asesora. De un registro que ya no es de sus pacientes solo tiene la fecha, la codificación y las agendas.
function misGestiones(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual&&c._estado==='gestionado')
  .concat(S.histCuenta.map((g,i)=>gestionAnterior(S.casos[g.id]||{},g,'h'+i,agenteActual))); }
// Los días de las gráficas por día (js/orlant-dias-habiles.js): «dias» son los del periodo; lo de un fin de semana o un festivo va en
// el siguiente día hábil, si es de los meses elegidos y no pasa de «hasta» ni de hoy.
function diasGrafica(l,dias,hasta,meses){ const hoy=ahora().slice(0,10);
  return diasHabilesGrafica(l.map(c=>c._fg.slice(0,10)),{desde:dias[0],hasta:dias[dias.length-1],tope:hasta&&hasta<hoy?hasta:hoy,festivos:S.festivos,meses:meses&&[...meses]}); }
async function refrescar(){
  try{ await cargarEstado(); return true; }
  catch(e){ if(e.status===403) API.sinAcceso(); else toast('No se pudo leer '+MOD.nombre+': '+e.message); return false; }
}
async function accion(fn,msg){ try{ return await fn(); }catch(e){ toast(msg+': '+e.message); return null; } }
function ahora(){ return isoLocal(new Date(Date.now()+DESFASE)); }

// ── Ventana y navegación ── la vista (supervisor o asesora) la decide el servidor.
function aplicarTextos(){
  ROOT.querySelectorAll('[data-t]').forEach(e=>{ const v=T[e.dataset.t]; if(v!=null) e.textContent=v; });
  ROOT.querySelectorAll('[data-ph]').forEach(e=>{ const v=T[e.dataset.ph]; if(v!=null) e.placeholder=v; });
}
async function iniciar(){
  await cargarEstado(); aplicarTextos();
  $('inaCargando').classList.add('hidden');
  $('vAgente').classList.toggle('hidden',VISTA!=='asesor'); $('vSupervisor').classList.toggle('hidden',VISTA==='asesor');
  if(VISTA==='asesor') abrirPanelAgente(); else tabSup('asignar',true);
}
// La subpestaña vuelve a verse (o se abre otra vez la ventana): al día y repintada con el ancho de ahora.
async function alMostrar(){
  if(VISTA===null) return;
  if(VISTA==='asesor'){ repintarAgente(); return revisarRellamadas(); }
  await refrescar();
  if(!$('modal').innerHTML && !$('dlg').innerHTML) pintarSup(supTab);
}
function marcarPestana(sel,t){
  ROOT.querySelectorAll(sel).forEach(b=>{ const on=b.dataset.t===t; b.classList.toggle('act',on); if(on) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
}
// Las ventanas de la app: el foco entra al abrirlas y vuelve al cerrarlas; Escape hace lo mismo que la X.
function pintarModal(h){
  const abierta=!!$('modal').innerHTML;
  if(!abierta && h) focoAntes=ROOT.activeElement||null;
  $('modal').innerHTML=h;
  const m=ROOT.querySelector('#modal .modal');
  if(m) m.focus();
  else if(focoAntes){ if(focoAntes.isConnected) focoAntes.focus(); focoAntes=null; }
}
function cerrarModal(){ pintarModal(''); if(agenteActual) setTimeout(revisarRellamadas,600); }
// Confirmación propia: nada se acepta con Enter si el foco no está en el botón de aceptar.
function dialogo({titulo='Confirmar',mensaje='',ok='Aceptar',peligro=false}){
  return new Promise(res=>{
    const box=$('dlg'), antes=ROOT.activeElement;
    box.innerHTML=`<div class="modal-bg dialogo"><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="dlgT" aria-describedby="dlgM" tabindex="-1">
      <header><h3 id="dlgT">${esc(titulo)}</h3><button class="x" data-r="no" aria-label="Cerrar">×</button></header>
      <div class="bd"><p id="dlgM">${mensaje}</p></div>
      <footer><button class="btn" data-r="no">Cancelar</button><button class="btn ${peligro?'rojo':'pri'}" data-r="si">${esc(ok)}</button></footer></div></div>`;
    const fin=v=>{ box.innerHTML=''; if(antes && antes.isConnected) antes.focus(); res(v); };
    box.querySelectorAll('[data-r]').forEach(b=>{ b.onclick=()=>fin(b.dataset.r==='si'); });
    box.querySelector('[data-r=si]').focus();
  });
}
// Teclado en la ventana que está encima: Escape hace lo mismo que su X y el tabulador no se sale de ella.
function tecla(e){
  const m=ROOT.querySelector('#dlg .modal')||ROOT.querySelector('#alertaRell .modal')||ROOT.querySelector('#modal .modal'); if(!m) return;
  if(e.key==='Escape'){ const x=m.querySelector('.x'); if(x){ e.stopPropagation(); x.click(); } return; }
  if(e.key!=='Tab') return;
  const l=[...m.querySelectorAll('button,input,select,textarea')].filter(x=>!x.disabled && x.offsetParent!==null), i=l.indexOf(ROOT.activeElement);
  if(!l.length || (e.shiftKey ? i>0 : i<l.length-1)) return;
  e.preventDefault(); l[e.shiftKey?l.length-1:0].focus();
}
function abrirArchivo(id){ $(id).click(); }
// La lista de un filtro abre hacia la izquierda si hacia la derecha se sale de la pantalla.
function ubicarListas(){
  const borde=ROOT.querySelector('.ina-app').getBoundingClientRect().right-8;
  ROOT.querySelectorAll('.ms-pan:not(.hidden)').forEach(p=>{ p.style.left=p.style.right=''; if(p.getBoundingClientRect().right>borde){ p.style.left='auto'; p.style.right='0'; } });
}

// ── Asesora ──
function abrirPanelAgente(){
  try{ if(window.Notification && Notification.permission==='default') Notification.requestPermission(); }catch(e){}
  coMFReset('ag'); coMFPintar('ag');
  tabAgente('bandeja'); setTimeout(revisarRellamadas,800);
}
function tabAgente(t){
  marcarPestana('#agPanel nav.tabs button',t);
  $('tBandeja').classList.toggle('hidden',t!=='bandeja'); $('tGestionados').classList.toggle('hidden',t!=='gestionados'); $('tRellamadas').classList.toggle('hidden',t!=='rellamadas');
  pintarBandeja(); pintarGestionados(); pintarRellamadas();
}
// Vuelve a pintar lo de la asesora sin mover el desplazamiento de su bandeja.
function repintarAgente(){
  const tw=ROOT.querySelector('#agTabla .tw'), y=tw?tw.scrollTop:0, x=tw?tw.scrollLeft:0;
  pintarBandeja(); pintarGestionados(); pintarRellamadas();
  const n=ROOT.querySelector('#agTabla .tw'); if(n){ n.scrollTop=y; n.scrollLeft=x; }
}
async function guardarCodificacion(id){
  const tipi=$('codTipi').value, obs=$('codObs').value.trim();
  if(!tipi) return toast('Selecciona una tipificación');
  let cuando='';
  if(esVolver(tipi)){ const f=$('codRellF').value, h=$('codRellH').value;
    if(!f||!h){ (f?$('codRellH'):$('codRellF')).focus(); return toast('Indica la fecha y la hora para volver a llamar'); }
    cuando=`${f} ${h}:00`; if(cuando<=ahora()){ $('codRellH').focus(); return toast('La hora para volver a llamar debe ser posterior a la hora actual'); } }
  if(!obs){ $('codObs').focus(); return toast('La observación es obligatoria'); }
  let agendas=0;
  if(pideCitas(tipi)){ agendas=Number($('codCitas').value);
    if(!Number.isInteger(agendas)||agendas<1){ $('codCitas').focus(); return toast('Escribe la cantidad de agendas (mínimo 1)'); } }
  if(guardando) return;
  guardando=true;
  const r=await accion(()=>API.codificar(id,{tipi,obs,citas:agendas,cuando,fg:codFg}),'No se guardó');
  guardando=false;
  await refrescar(); const x=S.casos[id];
  if(!r){ // la codificó otra persona o ya no está en la bandeja: se cierra; si falló la conexión, lo escrito se queda
    if(!x || !porCodificar(x) || (x._fg||'')!==codFg) cerrarModal();
    repintarAgente(); return;
  }
  cerrarModal(); repintarAgente();
  const txt='Gestión registrada'+(agendas?` · ${agendas} agenda${agendas>1?'s':''}`:'');
  toast(cuando?`${txt}. Te avisaré el ${verFecha(cuando,true)} para volver a llamar`:txt);
  // siguiente registro de la misma cédula
  const resto=x?historial(x).filter(porCodificar):[];
  if(resto.length) setTimeout(()=>{ if(resto.length===1) abrirCodificarUna(resto[0]._id); else abrirCodificar(resto[0]._id); },350);
}
// La alerta se guarda en el servidor. El aviso del sistema operativo no lleva datos del paciente (queda en el equipo).
async function revisarRellamadas(){
  if(!ABIERTO() || !agenteActual){ $('avisoRell').classList.remove('on'); return; }
  let cambio; try{ cambio=await cargarEstado(); }catch(e){ if(e.status===403) API.sinAcceso(); return; }
  if(cambio) repintarAgente(); else pintarRellamadas();
  if($('dlg').innerHTML || ROOT.querySelector('#alertaRell')) return;
  const now=ahora(), c=misRell().find(x=>x._rell.cuando<=now && !x._rell.avisado);
  // si la asesora está codificando, no interrumpir: aviso discreto y la alerta sale al terminar
  const ocupado=!!$('modal').innerHTML, aviso=$('avisoRell');
  aviso.classList.toggle('on', !!c && ocupado);
  if(!c || ocupado) return;
  pitar();
  try{ if(window.Notification && Notification.permission==='granted') new Notification('Debes volver a llamar',{body:`${MOD.nombre} · programada para el ${verFecha(c._rell.cuando,true)}`}); }catch(e){}
  let flip=false; clearInterval(sonando); sonando=setInterval(()=>{ document.title=(flip=!flip)?'📞 ¡Volver a llamar!':TITULO; },900);
  const box=document.createElement('div'); box.id='alertaRell';
  box.innerHTML=`<div class="modal-bg alerta"><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="rellT" style="width:min(520px,100%)">
    <header><h3 id="rellT">Debes volver a llamar</h3></header>
    <div class="bd"><p style="margin-top:0">Programado para <b>${verFecha(c._rell.cuando,true)}</b></p>
      <div class="datos"><div><small>Paciente</small>${esc(paciente(c))}</div><div><small>Documento</small>${esc(c.PACIDE)}</div>
      ${MOD.tel?`<div><small>Celular</small>${esc(c.CELULAR)||'—'}</div><div><small>Teléfono fijo</small>${esc(c.FIJO)||'—'}</div>`:''}
      <div><small>${T.Ex}</small>${esc(c.NOMBRE_EXAMEN)}</div><div><small>Entidad</small>${esc(c.NOMBRE_ENTIDAD)}</div></div>
      <p style="margin:0"><small class="muted">Observación anterior</small><br>${esc(c._obs)}</p></div>
    <footer><button class="btn" data-a="pos">Recordar en 10 min</button><button class="btn ok" data-a="ya">Gestionar ahora</button></footer></div></div>`;
  ROOT.querySelector('.ina-app').appendChild(box);
  const cerrar=async acc=>{ box.remove(); clearInterval(sonando); document.title=TITULO;
    await accion(()=>API.rellamada(c._id,acc),'No se guardó'); await refrescar(); repintarAgente();
    if(acc==='ya' && S.casos[c._id]){ tabAgente('rellamadas'); abrirCodificar(c._id); } };
  box.querySelector('[data-a=pos]').onclick=()=>cerrar('pos'); box.querySelector('[data-a=ya]').onclick=()=>cerrar('ya');
  box.querySelector('[data-a=ya]').focus();
}

// ── Supervisor ──
function pintarSup(t){
  if(t==='base') pintarBase(); if(t==='asignar') pintarAsignar(); if(t==='tipis') pintarTipis();
  if(t==='graficas'){ llenarSelects(); grMesIniciar(); pintarGrMes(); pintarGraficas(); }
  if(t==='gestionados'){ llenarSelects(); llenarRg(); pintarGestSup(); actualizarRg(); }
}
function tabSup(t,recienLeido){
  supTab=t;
  const tn = t==='base' ? 'asignar' : t;  // "Cargar base" se abre desde Agentes y asignación
  marcarPestana('#vSupervisor nav.tabs button',tn);
  const m={base:'sBase',asignar:'sAsignar',graficas:'sGraficas',gestionados:'sGestionados',tipis:'sTipis'};
  Object.entries(m).forEach(([k,id])=>$(id).classList.toggle('hidden',k!==t));
  pintarSup(t);
  if(!recienLeido) ponerAlDia();
}
// Lo que hicieron los demás mientras tanto: relee y repinta solo si algo cambió, sin tapar una ventana ni lo que se escribe.
async function ponerAlDia(){
  const t=supTab; let cambio=false;
  try{ cambio=await cargarEstado(); }catch(e){ return; }
  const a=ROOT.activeElement, escribe=!!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName);
  if(cambio && supTab===t && !escribe && !$('modal').innerHTML && !$('dlg').innerHTML) pintarSup(t);
}
async function leerArchivo(file){
  await API.excel();
  return new Promise((ok,ko)=>{ const r=new FileReader();
    r.onload=e=>{ try{ const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      const ws=wb.Sheets[wb.SheetNames[0]]; ok(XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true})); }catch(err){ ko(err); } };
    r.onerror=()=>ko(r.error); r.readAsArrayBuffer(file); });
}
async function procesarCarga(file){
  const box=$('cargaMsg'), decir=(tono,h)=>{ box.innerHTML=`<div class="msg ${tono}">${h}</div>`; };
  decir('warn',`Leyendo ${esc(file.name)}…`);
  let filas; try{ filas=await leerArchivo(file); }catch(e){ return decir('err',`No se pudo leer el archivo: ${esc(e.message)}`); }
  if(!filas.length) return decir('err','El archivo está vacío.');
  // ubicar encabezados (primera fila que contenga la columna del documento)
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)===MOD.claveHeader));
  if(hi<0) return decir('err',`No encontré la columna <b>${MOD.claveHeader.toUpperCase()}</b> (documento del paciente) en el archivo. Revisa que sea la base de ${esc(MOD.nombre)}.`);
  const enc=filas[hi], mapa=[]; // [indice, campo interno]
  enc.forEach((h,i)=>{ const n=normHeader(h), c=n && (MOD.COLMAP[n] || MOD.CAMPOS.find(x=>normHeader(x)===n)); if(c) mapa.push([i,c]); });
  const faltan=MOD.CAMPOS.filter(c=>!enc.some(h=>normHeader(h)===normHeader(c)));
  // Las filas se leen con las reglas del HTML; el duplicado lo aplica el servidor, en una sola transacción.
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){
    const fila=filas[r]; if(!fila || fila.every(v=>v===''||v==null)) continue;
    const o={}; mapa.forEach(([i,c])=>{ let v=fila[i];
      if(CAMPOS_FECHA.includes(c)) v=aFecha(v);
      else if(v instanceof Date) v=isoLocal(v);
      else if(typeof v==='number') v=normClave(v); // documentos y teléfonos como texto
      else v=String(v??'').trim();
      o[c]=v; });
    if(MOD.post) MOD.post(o);
    objs.push(o);
  }
  if(!objs.length) return decir('err','El archivo no tiene filas debajo de los encabezados.');
  const cols=[...new Set([...mapa.map(m=>m[1]),...(MOD.post?['MEDNOM']:[])])].filter(c=>!OCULTOS.includes(c));
  decir('warn',`Guardando ${fmt(objs.length)} filas de ${esc(file.name)}…`);
  let R; try{ R=await API.cargar(file.name,cols,objs.map(o=>cols.map(c=>o[c]??''))); }catch(e){ return decir('err',`No se guardó nada: ${esc(e.message)}`); }
  await refrescar(); pintarBase();
  box.innerHTML = `<div class="msg ok">Se cargaron <b>${fmt(R.nuevos)}</b> registros nuevos.</div>`
    + (R.conHist?`<div class="msg ok"><b>${fmt(R.conHist)}</b> pacientes ya tenían ${T.casos} en bases anteriores. Entraron normal y el asesor verá su histórico.</div>`:'')
    + (R.dup?`<div class="msg warn">No se cargaron <b>${fmt(R.dup)}</b> registros porque ya existen idénticos (${T.identico}).</div>`:'')
    + (R.sinNum?`<div class="msg warn"><b>${fmt(R.sinNum)}</b> filas se omitieron porque no tienen documento (${MOD.claveHeader.toUpperCase()}).</div>`:'')
    + (R.sinFecha?`<div class="msg warn"><b>${fmt(R.sinFecha)}</b> registros entraron sin una fecha válida (${esc(T.fechaCita.toLowerCase())}).</div>`:'')
    + (faltan.length?`<div class="msg err">Columnas que no se encontraron en el archivo: ${faltan.map(esc).join(', ')}</div>`:'');
}
async function borrarCarga(id){
  const conservar = $('conservarGes') ? $('conservarGes').checked : false;
  const r = await accion(()=>API.borrarCarga(id,conservar),'No se pudo eliminar');
  cerrarModal(); await refrescar(); pintarBase();
  if(r) $('cargaMsg').innerHTML=`<div class="msg ok">Se eliminaron <b>${fmt(r.eliminados)}</b> registros de la carga.${r.conservados?` Se conservaron <b>${fmt(r.conservados)}</b> gestionados.`:''}</div>`;
}
async function devolverSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  if(!await confirmar(`¿Devolver ${ids.length} casos de ${nombreAgente(ag)} a disponibles?`,{titulo:'Devolver casos',ok:'Devolver'})) return;
  const r=await accion(()=>API.devolver(ag,ids),'No se pudo devolver');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r) toast(`${r.devueltos} casos devueltos a disponibles`); pintarAsignar();
}
async function pasarSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  const dest=$('dest_'+ag).value; if(!dest) return toast('Elige el agente al que vas a pasar los casos');
  if(!await confirmar(`¿Pasar ${ids.length} casos de ${nombreAgente(ag)} a ${nombreAgente(dest)}?`,{titulo:'Pasar casos',ok:'Pasar'})) return;
  const r=await accion(()=>API.pasar(ag,dest,ids),'No se pudo pasar');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r){ abiertos.add(dest); toast(`${r.pasados} casos pasados a ${nombreAgente(dest)}`); } pintarAsignar();
}
// Los agentes son las usuarias ASESOR de ORLANT: el supervisor las habilita aquí, no las crea.
async function crearAgente(){
  const id=$('nuevoAgente').value; if(!id) return toast('Elige a la persona que vas a habilitar');
  const r=await accion(()=>API.habilitar(id),'No se pudo habilitar');
  await refrescar(); if(r){ agSel=String(r.id); toast(`${r.nombre} ya puede entrar a ${MOD.nombre}`); } pintarAsignar();
}
async function eliminarAgente(){
  const [p,g]=contar(agSel);
  const msg=`${nombreAgente(agSel)} dejará de entrar a ${MOD.nombre}.`+(p?` Sus ${fmt(p)} pendientes vuelven a quedar sin asignar.`:'')+(g?` Sus ${fmt(g)} gestiones se conservan.`:'')+' ¿Continuar?';
  if(!await confirmar(msg,{titulo:'Quitar de '+MOD.nombre,ok:'Quitar',peligro:true})) return;
  const r=await accion(()=>API.quitar(agSel),'No se pudo quitar');
  await refrescar(); if(r){ agSel=null; toast('Quedó sin acceso a '+MOD.nombre); } pintarAsignar();
}
function filtrosApi(){
  const f={citD:F.citD,citH:F.citH,solD:F.solD,solH:F.solH};
  Object.keys(MS_CAMPO).forEach(k=>{ f[k]=F[k]?[...F[k]]:null; });
  return f;
}
// El servidor vuelve a buscar los más antiguos con los mismos filtros: si otra persona asignó al tiempo, no se repiten.
async function ejecutarAsignacion(lista){
  if(!lista.length) return toast('No hay casos disponibles con esos filtros');
  const r=await accion(()=>API.asignar(agSel,lista.length,filtrosApi()),'No se pudo asignar');
  await refrescar();
  if(r){ F.cant=''; toast(`${r.asignados} casos asignados a ${nombreAgente(agSel)}`+(r.asignados<r.pedidos?` de ${r.pedidos} pedidos: otra persona asignó al mismo tiempo`:'')); }
  pintarAsignar();
}
async function regresar(ids){
  const dest=$('rgAg').value, n0=ids.length; if(!n0) return;
  const destTx=dest?`a la bandeja de ${nombreAgente(dest)}`:'a disponibles (sin asignar)';
  if(!await confirmar(`Se regresará${n0===1?'':'n'} ${n0} ${n0===1?'gestión':'gestiones'} ${destTx}. Su codificación actual pasa al historial y vuelven a quedar por gestionar. ¿Continuar?`,{titulo:'Regresar a disponibles',ok:'Regresar'})) return;
  const r=await accion(()=>API.regresar(ids,dest||null),'No se pudo regresar');
  await refrescar(); GS_SEL.clear(); RG.esp=null; RG.ex=null; llenarRg(); pintarGestSup(); actualizarRg();
  if(r) toast(`${r.regresados} ${r.regresados===1?'gestión regresada':'gestiones regresadas'} ${destTx}`);
}
function cambiarRgTi(){ RG.esp=null; RG.ex=null; actualizarRg(); }
function verFilaExamen(i){
  const f=$('exd'+i), abrir=f.classList.contains('hidden'); f.classList.toggle('hidden',!abrir);
  const b=$('exb'+i); if(b) b.setAttribute('aria-expanded',String(abrir));
}
// ── Tipificaciones ── un cambio a la vez y por nombre: dos supervisores no se borran lo del otro.
async function cambiarTipi(cuerpo,msg){
  const r=await accion(()=>API.tipificacion(cuerpo),'No se guardó');
  await refrescar(); pintarTipis(); if(r&&msg) toast(msg); return r;
}
async function marcarEfectiva(i,on){ const t=S.tipis[i]; await cambiarTipi({accion:'efectiva',tipi:t,valor:on===true},on?`"${t}" cuenta como efectiva`:`"${t}" ya no cuenta como efectiva`); }
async function crearTipi(){
  const t=$('nuevaTipi').value.trim(); if(!t) return;
  if(await cambiarTipi({accion:'crear',tipi:t})) $('nuevaTipi').value='';
}
async function moverTipi(i,d){ await cambiarTipi({accion:'mover',tipi:S.tipis[i],pasos:d}); }
async function borrarTipi(i){
  const t=S.tipis[i];
  if(!await confirmar(`¿Quitar "${t}"? Las gestiones ya registradas la conservan.`,{titulo:'Quitar tipificación',ok:'Quitar',peligro:true})) return;
  await cambiarTipi({accion:'quitar',tipi:t},`"${t}" quitada`);
}
// ── Salir ── silenciar: al cerrar la ventana; apagar: al salir de la sesión (esta app no se vuelve a usar).
function silenciar(){ clearInterval(sonando); document.title=TITULO; }
function apagar(){ silenciar(); clearInterval(reloj); agenteActual=null; S={ agentes:[], candidatas:[], tipis:[], efectivas:[], casos:{}, cargas:[], festivos:[], histCuenta:[] }; IDX_DOC=null; GS_ACTUAL=[]; }
