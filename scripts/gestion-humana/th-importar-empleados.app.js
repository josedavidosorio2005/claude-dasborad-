/* ===================== IMPORTAR EMPLEADOS DESDE EXCEL (SinCo, 17/12/2026) ===================== */
// Leer → vista previa → confirmar. Nada se guarda antes del botón de importar, y una ficha que ya existe solo cambia si se
// marca en la vista previa. Reemplaza la importX del HTML de Edwin, que guardaba al elegir el archivo y sobrescribía sola.
const IMPX_MAX=2000,IMPX_MB=10;
// Sin esto no se crea la ficha: lo que el HTML de Edwin marca como obligatorio en la lista de campos, y el salario (GH6).
// Lo demás que falte se avisa en la vista previa y queda en Alertas › Fichas incompletas.
const IMPX_MIN=['tipoContrato','fInicio','sede','cargo','nombre','tipoId','numId','salario'];
const IMPX_ALIAS={CEDULA:'CC',CEDULADECIUDADANIA:'CC',CEDULADEEXTRANJERIA:'CE',TARJETADEIDENTIDAD:'TI',F:'Femenino',M:'Masculino'};
// SinCo (18/12/2026): columnas de la base demográfica para los Indicadores de impacto. No son campos del formulario de la ficha:
// se guardan en ella como 'Sí' / 'No' y solo las leen los indicadores. Celda vacía = «No» (decisión del usuario, 18/12/2026);
// primer empleo = «PRIMER EMPLEO» o «PRIMER EMPLEO FORMAL». Si el archivo no trae la columna, la ficha no cambia.
const IMPX_IMP={impCabeza:{t:'Cabeza de hogar (indicadores de impacto)',cols:['MADRECABEZADEFAMILIA','MADRECABEZADEHOGAR','PADRECABEZADEFAMILIA','PADRECABEZADEHOGAR','CABEZADEFAMILIA','CABEZADEHOGAR']},
  impPrimer:{t:'Primer empleo formal (indicadores de impacto)',cols:['PRIMEREMPLEO','PRIMEREMPLEOFORMAL']}};
let IMPX=null;
const impxNom=k=>IMPX_IMP[k]?IMPX_IMP[k].t:FK[k][1].trim();
// Para comparar con las listas: sin tildes, mayúsculas ni espacios, pero con + y − (O+ no es O-).
const impxN=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[\u2212\u2013\u2014]/g,'-').replace(/[^A-Z0-9+-]/g,'');
const impxVacio=v=>v==null||String(v).trim()==='';
const impxSi=v=>!impxVacio(v)&&!/^(0|NO|N|FALSO|FALSE)$/.test(impxN(v));
/* --- leer una celda: {v} o {err}; `nuevo` = lista de Administrativo que no tiene ese valor --- */
function impxFecha(v){
  if(typeof v==='string'&&!/^\s*\d{1,4}[-/.]\d{1,2}[-/.]\d{2,4}(?=$|[\sT])/.test(v))return '';
  const f=toISO(v);if(!f||+f.slice(0,4)<1920||+f.slice(0,4)>2100)return '';
  if(typeof v==='string'){ // 31/02 no es el 3 de marzo
    const p=v.trim().split(/[-/.\sT]/),aaaa=p[0].length===4;
    if(+(aaaa?p[2]:p[0])!==+f.slice(8)||+p[1]!==+f.slice(5,7))return ''}
  return f;
}
function impxNumero(v){
  if(typeof v==='number')return isFinite(v)&&v>=0?v:null;
  const s=String(v).replace(/COP|[$\s]/gi,'');
  if(!/^(\d{1,3}(\.\d{3})+(,\d{1,2})?|\d{1,3}(,\d{3})+(\.\d{1,2})?|\d+([.,]\d{1,2})?)$/.test(s))return null;
  const dec=s.match(/[.,](\d{1,2})$/);
  return +((dec?s.slice(0,dec.index):s).replace(/[.,]/g,'')+(dec?'.'+dec[1]:''));
}
function impxOpcion(src,s){
  const op=optsFor(src);let n=impxN(s);if(src==='rh')n=n.replace(/POSITIVO|POS$/,'+').replace(/NEGATIVO|NEG$/,'-');
  return op.find(o=>impxN(o)===n)||op.find(o=>/o\(a\)$/.test(o)&&[o.slice(0,-3),o.slice(0,-4)+'a'].some(x=>impxN(x)===n))||op.find(o=>o===IMPX_ALIAS[n])||'';
}
function impxCelda(k,v){
  const t=FK[k][2],src=FK[k][4],mal=por=>({err:`${impxNom(k)}: ${por}`}),txt=x=>'«'+String(x).trim().slice(0,60)+'»';
  if(impxVacio(v))return {v:''};
  if(t==='date'){const f=impxFecha(v);return f?{v:f}:mal(`${txt(v)} no es una fecha válida (día/mes/año)`)}
  if(t==='money'||t==='num'){const n=impxNumero(v);
    if(n==null||(t==='num'&&!Number.isInteger(n)))return mal(`${txt(v)} no es un número válido`);return {v:Math.round(n)}}
  if(typeof v==='number'&&(!Number.isInteger(v)||Math.abs(v)>=1e15))return mal(`${txt(v)} perdió cifras en Excel; escríbalo como texto`);
  const s=String(v).trim().replace(/\s+/g,' ');
  if(t!=='sel')return {v:s};
  const o=impxOpcion(src,s);if(o)return {v:o};
  return CFG.cat[src]?{v:s,nuevo:src}:mal(`${txt(s)} no está en la lista (${optsFor(src).join(', ')})`);
}
/* --- comparar el archivo con la plataforma, sin tocar nada --- */
function impxAnalizar(rows,hi,desde){ // desde: número de la fila del Excel que corresponde a rows[0]
  const cols=rows[hi].map(h=>HMAP[norm(h)]||null),usa=k=>k&&!['calc','adj'].includes(FK[k][2]);
  if(!cols.includes('numId'))return {error:'El archivo no tiene la columna NÚMERO ID (el documento). Use la plantilla.'};
  const impc=Object.entries(IMPX_IMP).map(([k,d])=>[k,rows[hi].map((h,i)=>d.cols.includes(norm(h))?i:-1).filter(i=>i>=0)]).filter(([,ix])=>ix.length);
  const R={nuevos:[],existen:[],rech:[],iguales:0,sinUso:rows[hi].map((h,i)=>[String(h??'').trim(),i]).filter(([h,i])=>h&&!cols[i]&&!impc.some(([,ix])=>ix.includes(i))).map(([h])=>h)},filas=[],porDoc=new Map();
  rows.slice(hi+1).forEach((r,i)=>{
    const e={},err=[],mal=new Set(),listas=[];
    cols.forEach((k,c)=>{if(!usa(k)||!impxVacio(e[k]))return;const x=impxCelda(k,r[c]);
      if(x.err){err.push(x.err);mal.add(k)}else if(x.v!==''){e[k]=x.v;if(x.nuevo)listas.push([x.nuevo,x.v])}});
    if(!err.length&&!Object.keys(e).some(k=>k!=='num'&&k!=='estado'))return; // fila vacía (o solo numerada)
    impc.forEach(([k,ix])=>{e[k]=ix.some(c=>impxSi(r[c]))?'Sí':'No'});
    const f={fila:desde+hi+1+i,e,err,mal,listas,doc:norm(e.numId)};filas.push(f);
    if(f.doc)porDoc.set(f.doc,(porDoc.get(f.doc)||[]).concat(f.fila));
  });
  if(filas.length>IMPX_MAX)return {error:`El archivo trae ${filas.length} empleados y el máximo es ${IMPX_MAX}. Divídalo en varios.`};
  filas.forEach(f=>{
    const {e,err,mal,doc}=f,ya=doc?DB.filter(x=>norm(x.numId)===doc):[];
    if(!doc&&!mal.has('numId'))err.push('Falta '+impxNom('numId'));
    if(doc&&porDoc.get(doc).length>1)err.push(`El documento está repetido en el archivo (filas ${porDoc.get(doc).join(', ')})`);
    if(ya.length>1)err.push('Hay más de una ficha con este documento en la plataforma: corríjalas primero');
    if(ya.length===1)impxExiste(f,ya[0],R);else impxNuevo(f,R);
  });
  return R;
}
function impxNuevo(f,R){
  const {e,err,mal}=f,avisos=[];
  if(!e.estado&&!mal.has('estado'))e.estado=e.fRetiro?'Retirado':'Activo';
  if(e.estado==='Retirado'&&!e.fRetiro&&!mal.has('fRetiro'))err.push('Está Retirado y no trae FECHA RETIRO');
  if(e.estado==='Activo'&&e.fRetiro)err.push('Está Activo y trae FECHA RETIRO');
  if(e.fRetiro&&e.fInicio&&e.fRetiro<e.fInicio)err.push('FECHA RETIRO: no puede ser anterior al inicio del contrato');
  const falta=[];faltantes(e).forEach(x=>{if(mal.has(x.k)||x.k==='numId')return;
    if(!x.vacio)err.push(txtFalta(x));else if(IMPX_MIN.includes(x.k))err.push('Falta '+impxNom(x.k));else falta.push(impxNom(x.k))});
  if(err.length){R.rech.push({fila:f.fila,nombre:e.nombre,doc:e.numId,err});return}
  if(falta.length)avisos.push(`${e.estado==='Retirado'?'Sin':'Quedará en Fichas incompletas, sin'}: ${falta.join(', ')}`);
  const otro=DB.find(x=>norm(x.nombre)===norm(e.nombre));if(otro)avisos.push(`Ya hay una ficha con este nombre y otro documento (${otro.numId})`);
  R.nuevos.push({fila:f.fila,e,avisos,listas:f.listas});
}
function impxExiste(f,x,R){
  const {e,err}=f,ret=x.estado==='Retirado',rech=()=>R.rech.push({fila:f.fila,nombre:e.nombre||x.nombre,doc:e.numId||x.numId,err});
  // El retiro y el reintegro tienen su propio trámite (soportes, vacaciones, equipos de Sistemas): por aquí no se hacen.
  if(e.estado&&(e.estado==='Retirado')!==ret)err.push(ret?'Ya existe y está retirado(a): use “Reintegrar” en la pestaña Retirados':'En el archivo figura Retirado: use “Registrar retiro” en su ficha');
  const cambios=F.filter(([k,,t,tab])=>tab!=='interno'&&k!=='numId'&&k in e&&(t==='money'||t==='num'?impxVacio(x[k])||+x[k]!==e[k]:t==='sel'?impxN(x[k])!==impxN(e[k]):String(x[k]??'').trim()!==String(e[k]))).map(([k])=>({k,de:x[k]??'',a:e[k]})).concat(Object.keys(IMPX_IMP).filter(k=>k in e&&x[k]!==e[k]).map(k=>({k,de:x[k]??'',a:e[k]})));
  const toca=new Set(cambios.map(c=>c.k)),nw={...x};cambios.forEach(c=>nw[c.k]=c.a);
  faltantes(nw).forEach(y=>{if(!y.vacio&&(toca.has(y.k)||(y.k==='fFinPrueba'&&toca.has('fInicio'))))err.push(txtFalta(y))});
  if(err.length)return rech();
  if(!cambios.length){R.iguales++;return}
  R.existen.push({fila:f.fila,id:x.id,nombre:x.nombre,doc:x.numId,ret,cambios,marcar:false,cargo:!ret&&difCargo(x,nw).length>0,listas:f.listas.filter(([c])=>toca.has(CK[c].campo))});
}
const impxMarcadas=()=>IMPX.R.existen.filter(r=>r.marcar);
/* --- la misma regla de «Cambio de cargo / operación» de la ficha --- */
function impxCargoFalta(){
  const m=impxMarcadas().filter(r=>r.cargo),c=IMPX.cc;if(!m.length)return '';
  if(!c.f)return 'Indique la fecha en que aplica el cambio de cargo, operación, sede o salario';
  if(!c.m)return 'Seleccione el motivo del cambio';if(!c.o.trim())return 'Escriba la observación del cambio';
  if(c.m==='Corrección de un dato mal digitado')return '';
  for(const r of m){const H=emp(r.id).histCargos||[],u=H[H.length-1],d=u?u.desde:emp(r.id).fInicio;if(d&&c.f<=d)return `${r.nombre}: la fecha debe ser posterior al ${fmtD(d)} (inicio del cargo actual)`}
  return '';
}
const impxFmt=(k,v)=>impxVacio(v)?'—':IMPX_IMP[k]?String(v):FK[k][2]==='date'?fmtD(v):FK[k][2]==='money'?cop(+v):String(v);
/* --- guardar: los nuevos y SOLO las fichas marcadas --- */
function impxAplicar(){
  const {R,arch}=IMPX,ahora=new Date().toISOString(),ids=new Set(DB.map(x=>x.id)),nums=new Set(DB.map(x=>String(x.num)));
  const id=()=>{let i;do{i=uid()}while(ids.has(i));ids.add(i);return i};
  R.nuevos.forEach(({e})=>{if(e.num&&(nums.has(e.num)||!/^\d+$/.test(e.num)))e.num='';if(e.num)nums.add(e.num)});
  let sig=Math.max(0,...[...nums].map(x=>parseInt(x,10)).filter(x=>!isNaN(x)));
  R.nuevos.forEach(({e})=>{const n={...e,id:id(),num:e.num||String(++sig),log:[{f:ahora,tipo:'creacion',detalle:`Importado de Excel (${arch}) · ${e.cargo} · ${e.sede}${e.centro?' · '+e.centro:''}`}]};cargosDe(n);DB.push(n)});
  const M=impxMarcadas();
  M.forEach(r=>{const i=DB.findIndex(x=>x.id===r.id),x=DB[i],nw={...x};r.cambios.forEach(c=>nw[c.k]=c.a);
    const ch=x.estado!=='Retirado'?difCargo(x,nw):[];if(ch.length)aplicarCambioCargo(x,nw,ch,{f:IMPX.cc.f,m:IMPX.cc.m,o:IMPX.cc.o.trim()});
    nw.log=(x.log||[]).concat({f:ahora,tipo:'edicion',detalle:`Importado de Excel (${arch}) · `+r.cambios.map(c=>`${impxNom(c.k)}: ${impxFmt(c.k,c.de)} → ${impxFmt(c.k,c.a)}`).join(' · ')});DB[i]=nw});
  syncCat();persist();return {nuevos:R.nuevos.length,act:M.length,rech:R.rech.length};
}
/* --- pantalla --- */
function openImpX(){IMPX={R:null,arch:'',tab:'nuevos',err:'',cc:{f:iso(today()),m:'',o:''}};drawImpX();$('#ovImpX').classList.add('show')}
function impxElegir(file){
  if(!file)return;
  const falla=m=>{IMPX.R=null;IMPX.err=m;drawImpX()};
  if(typeof XLSX==='undefined')return falla('No se pudo cargar el lector de Excel. Cierre Talento humano y vuelva a abrirlo.');
  if(file.size>IMPX_MB*1048576)return falla(`El archivo pesa más de ${IMPX_MB} MB.`);
  const rd=new FileReader();
  rd.onerror=()=>falla('No se pudo leer el archivo.');
  rd.onload=ev=>{
    let R=null;
    try{
      const wb=XLSX.read(ev.target.result,{type:'array'});
      for(const n of wb.SheetNames){const ws=wb.Sheets[n];if(!ws||!ws['!ref'])continue;
        const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:'',blankrows:true}),hi=rows.findIndex(r=>r.some(c=>norm(c)==='NOMBRESYAPELLIDOS'));
        if(hi>=0){R=impxAnalizar(rows,hi,XLSX.utils.decode_range(ws['!ref']).s.r+1);break}}
    }catch(err){console.error(err);return falla('No se pudo leer el archivo. Revise que sea un Excel (.xlsx o .xls) sin contraseña.')}
    if(!R)return falla('No se encontró la columna NOMBRES Y APELLIDOS. Use la plantilla.');
    if(R.error)return falla(R.error);
    if(!R.nuevos.length&&!R.existen.length&&!R.rech.length&&!R.iguales)return falla('El archivo no trae empleados.');
    IMPX.R=R;IMPX.err='';IMPX.arch=file.name;IMPX.tab=R.nuevos.length?'nuevos':R.existen.length?'existen':'rech';drawImpX();
  };
  rd.readAsArrayBuffer(file);
}
function drawImpX(){
  const ov=modalX('ovImpX',''),R=IMPX.R;
  ov.querySelector('h2').textContent='Importar empleados desde Excel';
  const elige=`<input type="file" id="impxF" accept=".xlsx,.xls" hidden onchange="impxElegir(this.files[0]);this.value=''">`;
  if(!R){
    ov.querySelector('.mb').innerHTML=`${IMPX.err?`<div class="ret-sug imp" role="alert">⚠ ${esc(IMPX.err)}</div>`:''}
     <p class="note" style="margin-top:0">Elija un archivo con las mismas columnas de la plantilla (también sirve lo que descarga <b>Exportar vista</b>). Antes de guardar verá quiénes son nuevos, quiénes ya existen y qué filas se rechazan.</p>
     <div style="display:flex;gap:8px;flex-wrap:wrap">${elige}<button class="btn pri" onclick="$('#impxF').click()">⬆ Elegir archivo</button><button class="btn" onclick="plantilla()">⬇ Descargar plantilla</button></div>
     <p class="note" style="margin-bottom:0">Las personas se reconocen por el documento. Una ficha que ya existe <b>no cambia</b> si usted no la marca. Las celdas vacías no borran nada.</p>`;
    ov.querySelector('.mf').innerHTML='<span></span><button class="btn" onclick="closeOv(\'ovImpX\')">Cancelar</button>';return}
  const T=[['nuevos','Nuevos',R.nuevos.length],['existen','Ya existen',R.existen.length],['rech','Rechazados',R.rech.length]];
  const tabla=(h,b)=>`<div class="tbl-wrap" style="max-height:46vh"><table><thead><tr>${h.map(x=>`<th class="ns">${x}</th>`).join('')}</tr></thead><tbody>${b}</tbody></table></div>`;
  const quien=(n,d)=>`<b>${esc(n||'(sin nombre)')}</b><br><span class="note">${esc(d||'sin documento')}</span>`;
  const cuerpo={
   nuevos:()=>R.nuevos.length?tabla(['Fila','Empleado','Cargo','Sede','Estado','Avisos'],R.nuevos.map(({fila,e,avisos})=>`<tr><td>${fila}</td><td class="w">${quien(e.nombre,e.tipoId+' '+e.numId)}</td><td class="w">${esc(e.cargo)}</td><td>${esc(e.sede)}</td><td><span class="pill ${e.estado==='Retirado'?'r':'a'}">${esc(e.estado)}</span></td><td class="w impx-av">${avisos.map(esc).join('<br>')||'—'}</td></tr>`).join('')):'<div class="empty">El archivo no trae empleados nuevos.</div>',
   existen:()=>R.existen.length?`<p class="note" style="margin-top:0">Estas personas ya tienen ficha y el archivo trae datos distintos. <b>No se cambia nada</b> en las que no marque.</p>`+tabla([`<label class="chk"><input type="checkbox" id="impxTodos" ${R.existen.every(r=>r.marcar)?'checked':''} onchange="impxTodos(this.checked)"><span>Actualizar todas</span></label>`,'Fila','Empleado','Qué cambia'],R.existen.map((r,i)=>`<tr><td><label class="chk"><input type="checkbox" ${r.marcar?'checked':''} onchange="impxMarcar(${i},this.checked)"><span>Actualizar<span class="impx-sr"> a ${esc(r.nombre)}</span></span></label></td><td>${r.fila}</td><td class="w">${quien(r.nombre,r.doc)}${r.ret?' <span class="pill r">Retirado</span>':''}</td><td class="w impx-ch">${r.cambios.map(c=>`<div><small>${esc(impxNom(c.k))}</small> ${esc(impxFmt(c.k,c.de))} → <b>${esc(impxFmt(c.k,c.a))}</b></div>`).join('')}</td></tr>`).join('')):'<div class="empty">Ninguna persona del archivo tiene datos distintos a los de su ficha.</div>',
   rech:()=>R.rech.length?`<p class="note" style="margin-top:0">Estas filas no se importan. Corríjalas en el Excel y vuelva a elegir el archivo.</p>`+tabla(['Fila','Empleado','Por qué'],R.rech.map(r=>`<tr><td>${r.fila}</td><td class="w">${quien(r.nombre,r.doc)}</td><td class="w impx-av">${r.err.map(esc).join('<br>')}</td></tr>`).join('')):'<div class="empty">✓ No hay filas rechazadas.</div>'};
  ov.querySelector('.mb').innerHTML=`<p class="note" style="margin-top:0">📄 <b>${esc(IMPX.arch)}</b>${R.iguales?` · ${R.iguales} ya está${R.iguales>1?'n':''} igual${R.iguales>1?'es':''} en la plataforma`:''}${R.sinUso.length?`<br>Columnas que no se usan: ${R.sinUso.map(esc).join(', ')}`:''}</p>
   <div class="tabs" style="padding:0;margin-bottom:14px">${T.map(([k,l,n])=>`<button class="${IMPX.tab===k?'on':''} ${k==='rech'&&n?'err':''}" onclick="IMPX.tab='${k}';drawImpX()">${l} (${n})</button>`).join('')}</div>
   ${cuerpo[IMPX.tab]()}<div id="impxExtra"></div>`;
  ov.querySelector('.mf').innerHTML=`${elige}<span class="note">Todavía no se ha guardado nada.</span><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="btn" onclick="closeOv('ovImpX')">Cancelar</button><button class="btn" onclick="$('#impxF').click()">Elegir otro archivo</button><button class="btn pri" id="impxOk" onclick="impxGuardar()"></button></div>`;
  drawImpXPie();
}
// Lo que depende de lo marcado: listas que crecen, datos del cambio de cargo y el botón. Aparte, para no perder el lugar en la tabla.
function drawImpXPie(){
  const {R,cc}=IMPX,M=impxMarcadas(),n=R.nuevos.length,u=M.length,L={};
  R.nuevos.concat(M).forEach(r=>r.listas.forEach(([c,v])=>(L[c]=L[c]||new Set()).add(v)));
  const b=$('#impxOk');b.disabled=!(n+u);b.textContent=n+u?[n?`Importar ${n} nuevo${n>1?'s':''}`:'',u?`${n?'actualizar':'Actualizar'} ${u}`:''].filter(Boolean).join(' y '):'Nada para importar';
  const ks=Object.keys(L),nc=M.filter(r=>r.cargo).length;
  $('#impxExtra').innerHTML=(ks.length?`<div class="ret-sug imp" style="margin-top:12px">Valores que no están en las listas de Administrativo y se agregarán (revise que no sean errores de escritura):<br>${ks.map(c=>`<b>${esc(CK[c].t)}:</b> ${[...L[c]].map(esc).join(', ')}`).join('<br>')}</div>`:'')
   +(nc?`<div class="fg" style="margin-top:12px"><div style="grid-column:1/-1" class="note">${nc} de las fichas marcadas cambia${nc>1?'n':''} de cargo, operación, sede o salario. Queda en su <b>historial de cargos</b>:</div>
    <div class="f"><label>Fecha en que aplica <i>*</i></label><input type="date" id="impxCF" value="${esc(cc.f)}" onchange="IMPX.cc.f=this.value"></div>
    <div class="f"><label>Motivo <i>*</i></label><select id="impxCM" onchange="IMPX.cc.m=this.value"><option value="">Seleccione…</option>${MOT_CARGO.map(m=>`<option ${m===cc.m?'selected':''}>${m}</option>`).join('')}</select></div>
    <div class="f"><label>Observación <i>*</i></label><input id="impxCO" value="${esc(cc.o)}" oninput="IMPX.cc.o=this.value"></div></div>`:'');
}
function impxMarcar(i,on){IMPX.R.existen[i].marcar=on;const t=$('#impxTodos');if(t)t.checked=IMPX.R.existen.every(r=>r.marcar);drawImpXPie()}
function impxTodos(on){IMPX.R.existen.forEach(r=>r.marcar=on);drawImpX()}
function impxGuardar(){
  if(!IMPX.R||IMPX.guardando)return;
  const falta=impxCargoFalta();if(falta){toast(falta);return}
  IMPX.guardando=true;
  const r=impxAplicar(),b=$('#impxOk');b.disabled=true;b.textContent='Guardando…';
  const fin=()=>{closeOv('ovImpX');IMPX=null;go('empleados');
    toast(GH_STORE.guardado(KEY)?`Importación lista: ${r.nuevos} nuevo(s), ${r.act} actualizado(s)${r.rech?`, ${r.rech} rechazado(s)`:''}`:'La importación todavía no se guardó en la plataforma: revise el aviso')};
  return GH_STORE.vaciar().then(fin,fin);
}
