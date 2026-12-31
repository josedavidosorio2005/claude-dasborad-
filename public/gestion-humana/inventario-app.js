// inventario-app.js — GENERADO por scripts/gestion-humana/generar-inventario.js (P1, 07/12/2026) desde el Inventario
// de Edwin: su lógica. Sin los datos de su plantilla. No editar a mano.
/* eslint-disable */
"use strict";
/* SinCo: «⌂ Menú principal» e «Inicio» cierran la ventana de SinCo que contiene esta página. */
window.volverMenu=function(){try{if(window.parent!==window&&typeof window.parent.inventarioSistemasCerrar==='function')window.parent.inventarioSistemasCerrar()}catch(e){/* otro origen: nada */}};
/* SinCo (P1): la plantilla de Edwin trae datos reales; aquí va vacía. */
const SEED_RAW={};
/* ========= Utilidades ========= */
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>[...el.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const p2=n=>String(n).padStart(2,'0');
const nowLocal=()=>{const d=new Date();return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`};
const fmtDT=s=>{if(!s)return '';const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);if(!m)return s;return `${m[3]}/${m[2]}/${m[1]}`+(m[4]?` ${m[4]}:${m[5]}`:'')};
const money=n=>(n===''||n==null)?'':'$ '+Number(n).toLocaleString('es-CO');
function toast(msg,bad){const t=$('#toast');t.textContent=msg;t.className='on'+(bad?' bad':'');clearTimeout(toast._t);toast._t=setTimeout(()=>t.className='',3400)}
function download(name,blob){try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},800)}catch(e){toast('El navegador bloqueó la descarga. Abre el archivo directamente en Chrome o Edge.',true)}}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
/* atributo de acción: todos los botones usan delegación (sin onclick en línea) */
const A=(fn,...a)=>`data-act="${fn}"${a.length?` data-a="${esc(a.join('|'))}"`:''}`;
const IC={
 panel:'<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',
 mesa:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
 portatil:'<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2 19h20l-2-4H4z"/>',
 torre:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10 6h4M10 9h4"/><circle cx="12" cy="17" r="1"/>',
 monitor:'<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M9 21h6"/>',
 diadema:'<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="2.5" y="14" width="4" height="6" rx="1.5"/><rect x="17.5" y="14" width="4" height="6" rx="1.5"/>',
 agentes:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
 asignados:'<rect x="3" y="4" width="13" height="9" rx="1.5"/><path d="M7 17h5M9.5 13v4"/><circle cx="18.5" cy="14" r="2.3"/><path d="M15 21a3.5 3.5 0 0 1 7 0"/>',
 reparacion:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
 malos:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
 libres:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M9 10l2 2 4-4"/>',
 ingreso:'<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
 componentes:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><path d="M17 13v8M13 17h8"/>',
 teclado:'<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
 mouse:'<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>',
 otro:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><circle cx="17.5" cy="17.5" r="3.5"/>',
 cable:'<path d="M5 3v5a3 3 0 0 0 3 3h8a3 3 0 0 1 3 3v7"/><rect x="3" y="2" width="4" height="3" rx="1"/><rect x="17" y="19" width="4" height="3" rx="1"/>',
 hdmi:'<path d="M3 8h18v5l-3 3H6l-3-3z"/><path d="M7 11h10"/>',
 usb:'<path d="M12 21V4M12 4l-3 3M12 4l3 3M12 14l-5-3V8M12 17l5-3v-3"/><circle cx="12" cy="21" r="1.2"/><rect x="6" y="6" width="2" height="2"/><circle cx="17" cy="10" r="1.2"/>',
 cargador:'<rect x="6" y="7" width="12" height="11" rx="2"/><path d="M9 7V3M15 7V3M12 18v3M13 10l-2 3h2l-2 3"/>',
 adaptador:'<rect x="3" y="8" width="8" height="8" rx="1.5"/><rect x="13" y="9" width="8" height="6" rx="1.5"/><path d="M11 12h2M5.5 11v2M8.5 11v2"/>',
 memoria:'<path d="M7 3h7l4 4v14H7z"/><path d="M10 3v4M12.5 3v4M10 12h5M10 16h5"/>',
 servidor:'<rect x="3" y="3" width="18" height="7" rx="1.5"/><rect x="3" y="14" width="18" height="7" rx="1.5"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6"/>',
 proyector:'<rect x="2" y="8" width="20" height="9" rx="2"/><circle cx="15" cy="12.5" r="2.6"/><path d="M6 11h3M6 14h3M5 17v2M19 17v2"/>',
 parlante:'<rect x="6" y="2.5" width="12" height="19" rx="2"/><circle cx="12" cy="14.5" r="3.5"/><circle cx="12" cy="7" r="1.3"/>',
 celular:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
 tablet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M11 18h2"/>',
 impresora:'<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><rect x="7" y="14" width="10" height="7"/>',
 red:'<rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 17h.01M11 17h.01M8 10a6 6 0 0 1 8 0M5.5 7.5a10 10 0 0 1 13 0"/>',
 camara:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
 edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
 actas:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
 inventario:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
 admin:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
 historial:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 ajustes:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 xls:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13l4 5M13 13l-4 5"/>',
 pdf:'<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7"/>',
 plus:'<path d="M12 5v14M5 12h14"/>'
};
const ic=k=>`<svg class="ic" viewBox="0 0 24 24">${IC[k]||IC[String(k).replace('inv-','')]||IC[(S[String(k).replace('inv-','')]||{}).icon]||''}</svg>`;

/* ========= Esquemas (basados en las hojas de la plantilla) ========= */
function F(k,l,o={}){return Object.assign({k,l,t:'text'},o)}
const IDENT=(key,lbl,xs,extra=[])=>['Identificación',[F(key,lbl,{req:1,code:1,x:xs}),...extra,F('fecha','Fecha y hora de registro',{t:'datetime',x:['fecha y hora de registro','fecha ingreso']}),F('estado','Estado',{t:'sel',o:'estados'}),F('fechaestado','Fecha del último cambio de estado',{t:'datetime',hide:1}),F('tecnico','Técnico / proveedor de reparación',{hide:1})]];
const UBIC=(extra=[])=>['Ubicación',[F('sede','Sede',{t:'sel',o:'sedes'}),F('operacion','Departamento / operación',{t:'sel',o:'operaciones',x:['departamento / operación','departamento / operacion','operacion']}),F('motivo','Motivo / novedad',{x:['motivo','novedad']}),...extra,F('adicionales','Adicionales',{t:'area'})]];
const AGT=()=>['Agente asignado',[F('persona','Nombre del agente',{x:['persona a cargo','agente','nombre agente']}),F('identificacion','Cédula del agente',{x:['cedula agente','identificacion','cedula']}),F('fechaasig','Fecha de asignación',{t:'datetime',x:['fecha asignacion']})],'agente'];
const COSTO=()=>['Propiedad y costo',[F('propiedad','Propietario / proveedor',{t:'sel',o:'propiedades',x:['propiedad','proveedor','propietario']}),F('precio','Precio',{t:'num',x:['precio','valor','costo']}),F('renta','Precio de renta mensual',{t:'num',x:['renta','precio de renta','valor renta']})]];
const CEND=[['sede','Sede'],['operacion','Operación'],['persona','Agente'],['identificacion','Cédula'],['estado','Estado'],['_asig','Acciones']];
/* SinCo (Bryan, 28/12/2026): lo de una torre o un todo en uno, en un solo registro. Todo opcional (opc). */
const PC=()=>[F('procesador','Procesador',{opc:1}),F('velocidad','Velocidad',{opc:1}),F('ram','RAM',{opc:1}),F('discod','Disco',{opc:1}),F('tipod','Tipo de disco',{up:1,opc:1})];
const PANTALLA=()=>['Pantalla',[F('serialpan','Serial de la pantalla',{opc:1,x:['serial pantalla']})]];
/* SinCo (31/12/2026): la torre ya no la pide: su monitor es un elemento aparte. Si una la tenía guardada, o la trae un Excel de antes, se conserva y se ve en su ficha (antes). */
const PANTALLA_ANTES=()=>F('serialpan','Serial de la pantalla',{hide:1,antes:1,x:['serial pantalla']}),conDato=(f,r)=>!f.antes||realV(r[f.k]);
const S={
  torre:{label:'Torres',short:'Torres',one:'torre',nuevo:'Nueva torre',sheet:'Torres',key:'codigo',groups:[
    IDENT('codigo','Código de la torre',['codigo torre','codigo','codigom'],[F('nom','Nombre de equipo',{x:['nom equipo','nom_grupo']})]),
    ['Torre',[F('marcat','Marca',{up:1}),F('modelot','Modelo'),F('serialt','Serial de la torre',{opc:1,x:['serialt','serial']}),...PC(),PANTALLA_ANTES()]],COSTO(),UBIC(),AGT()],
    cols:[['codigo','Código'],['nom','Nombre'],['marcat','Marca'],['modelot','Modelo'],['procesador','Procesador'],['ram','RAM'],['_rend','Rendimiento'],['discod','Disco'],...CEND]},
  monitor:{label:'Monitores',short:'Monitores',one:'monitor',nuevo:'Nuevo monitor',sheet:'Monitores',key:'codigom',groups:[
    IDENT('codigom','Código del monitor',['codigo monitor','codigom','codigo']),['Monitor',[F('marcam','Marca',{up:1}),F('modelom','Modelo'),F('serialm','Serial')]],COSTO(),UBIC(),AGT()],
    cols:[['codigom','Código'],['marcam','Marca'],['modelom','Modelo'],['serialm','Serial'],...CEND]},
  teclado:{label:'Teclados',short:'Teclados',one:'teclado',nuevo:'Nuevo teclado',sheet:'Teclados',key:'codigotcd',groups:[
    IDENT('codigotcd','Código del teclado',['codigo teclado','codigotcd','codigo tcd','codigo']),['Teclado',[F('marcatcd','Marca',{up:1}),F('modelotcd','Modelo'),F('serialtcd','Serial')]],COSTO(),UBIC(),AGT()],
    cols:[['codigotcd','Código'],['marcatcd','Marca'],['modelotcd','Modelo'],['serialtcd','Serial'],...CEND]},
  mouse:{label:'Mouse',short:'Mouse',one:'mouse',nuevo:'Nuevo mouse',sheet:'Mouse',key:'codigomouse',groups:[
    IDENT('codigomouse','Código del mouse',['codigo mouse','codigomouse','codigo']),['Mouse',[F('marcamouse','Marca',{up:1}),F('modelomouse','Modelo'),F('serialmouse','Serial')]],COSTO(),UBIC(),AGT()],
    cols:[['codigomouse','Código'],['marcamouse','Marca'],['modelomouse','Modelo'],['serialmouse','Serial'],...CEND]},
  diadema:{label:'Diademas',short:'Diademas',one:'diadema',nuevo:'Nueva diadema',sheet:'Diademas',key:'codigodiadema',groups:[
    IDENT('codigodiadema','Código de la diadema',['codigo diadema','codigodiadema','codigo']),['Diadema',[F('marcadiadema','Marca',{up:1}),F('modeldiadema','Modelo'),F('serialdiadema','Serial')]],COSTO(),UBIC(),AGT()],
    cols:[['codigodiadema','Código'],['marcadiadema','Marca'],['modeldiadema','Modelo'],['serialdiadema','Serial'],...CEND]},
  portatil:{label:'Portátiles',short:'Portátiles',one:'portátil',nuevo:'Nuevo portátil',sheet:'Portátiles',key:'codigo',groups:[
    IDENT('codigo','Código del portátil',['codigo portatil','codigo'],[F('nom','Nombre de equipo',{x:['nom_grupo','nom equipo']}),F('administrable','Equipo administrable',{t:'chk',hide:1})]),
    ['Portátil',[F('marcap','Marca',{up:1}),F('modelop','Modelo'),F('serialp','Serial'),F('procesador','Procesador'),F('velocidad','Velocidad'),F('ram','RAM'),F('discod','Disco'),F('tipod','Tipo de disco',{up:1})]],COSTO(),
    UBIC([F('fecharet','Fecha de retiro',{t:'date'})]),AGT()],
    cols:[['codigo','Código'],['nom','Nombre'],['marcap','Marca'],['modelop','Modelo'],['procesador','Procesador'],['ram','RAM'],['_rend','Rendimiento'],['propiedad','Propiedad'],...CEND]}
};
const LEG={
  mesa:{label:'Equipos de mesa',one:'equipo de mesa',sheet:'Equipos de mesa',key:'codigo',groups:[
    ['Identificación',[F('codigo','Código torre',{req:1,code:1,x:['codigo torre','codigo']}),F('nom','Nombre de equipo',{x:['nom equipo','nom_grupo']}),F('fecha','Fecha y hora de registro',{t:'datetime',x:['fecha y hora de registro']}),F('estado','Estado',{t:'sel',o:'estados'}),F('administrable','Equipo administrable',{t:'chk',hide:1}),F('fechaestado','Fecha del último cambio de estado',{t:'datetime',hide:1}),F('tecnico','Técnico / proveedor de reparación',{hide:1})]],
    ['Torre',[F('marcat','Marca',{up:1}),F('modelot','Modelo'),F('serialt','Serial'),F('procesador','Procesador'),F('velocidad','Velocidad'),F('ram','RAM'),F('discod','Disco'),F('tipod','Tipo de disco',{up:1})],'torre'],
    ['Monitor',[F('codigom','Código monitor',{code:1,x:['codigo monitor','codigom']}),F('marcam','Marca',{up:1}),F('modelom','Modelo'),F('serialm','Serial'),F('seriataglm','Serial tag')],'monitor'],
    ['Teclado',[F('codigotcd','Código teclado',{code:1,x:['codigo teclado','codigotcd']}),F('marcatcd','Marca',{up:1}),F('modelotcd','Modelo'),F('serialtcd','Serial')],'teclado'],
    ['Mouse',[F('codigomouse','Código mouse',{code:1,x:['codigo mouse','codigomouse']}),F('marcamouse','Marca',{up:1}),F('serialmouse','Serial')],'mouse'],
    ['Diadema',[F('codigodiadema','Código diadema',{code:1,x:['codigo diadema','codigodiadema']}),F('marcadiadema','Marca',{up:1}),F('modeldiadema','Modelo')],'diadema'],
    ['Ubicación',[F('sede','Sede',{t:'sel',o:'sedes'}),F('operacion','Departamento / operación',{t:'sel',o:'operaciones',x:['departamento / operación','departamento / operacion','operacion']}),F('motivo','Motivo / novedad'),F('adicionales','Adicionales',{t:'area'})]],
    ['Agente asignado',[F('persona','Nombre del agente',{x:['persona a cargo','agente','nombre agente']}),F('identificacion','Cédula del agente',{x:['cedula agente','identificacion','cedula']}),F('fechaasig','Fecha de asignación',{t:'datetime',x:['fecha asignacion']})],'agente']
  ],cols:[['codigo','Código'],['nom','Nombre'],['marcat','Marca'],['modelot','Modelo'],['procesador','Procesador'],['ram','RAM'],['_rend','Rendimiento'],['discod','Disco'],['codigom','Monitor'],['sede','Sede'],['operacion','Operación'],['persona','Agente'],['identificacion','Cédula'],['estado','Estado'],['_asig','Acciones']]},
  portatil:{label:'Portátiles',one:'portátil',sheet:'Portátiles',key:'codigo',groups:[
    ['Identificación',[F('codigo','Código portátil',{req:1,code:1,x:['codigo portatil','codigo']}),F('nom','Nombre de equipo',{x:['nom_grupo','nom equipo']}),F('fecha','Fecha y hora de registro',{t:'datetime',x:['fecha y hora de registro']}),F('estado','Estado',{t:'sel',o:'estados'}),F('propiedad','Propiedad',{t:'sel',o:'propiedades'}),F('administrable','Equipo administrable',{t:'chk',hide:1}),F('fechaestado','Fecha del último cambio de estado',{t:'datetime',hide:1}),F('tecnico','Técnico / proveedor de reparación',{hide:1})]],
    ['Equipo',[F('marcap','Marca',{up:1}),F('modelop','Modelo'),F('serialp','Serial'),F('procesador','Procesador'),F('velocidad','Velocidad'),F('ram','RAM'),F('discod','Disco'),F('tipod','Tipo de disco',{up:1}),F('precio','Precio',{t:'num'})]],
    ['Teclado',[F('codigotcd','Código teclado',{code:1,x:['codigo tcd','codigotcd','codigo teclado']}),F('marcatcd','Marca',{up:1}),F('modelotcd','Modelo'),F('serialtcd','Serial')],'teclado'],
    ['Mouse',[F('codigomouse','Código mouse',{code:1,x:['codigo mouse','codigomouse']}),F('marcamouse','Marca',{up:1}),F('serialmouse','Serial')],'mouse'],
    ['Diadema',[F('codigodiadema','Código diadema',{code:1,x:['codigo diadema','codigodiadema']}),F('marcadiadema','Marca',{up:1}),F('modeldiadema','Modelo')],'diadema'],
    ['Ubicación',[F('sede','Sede',{t:'sel',o:'sedes'}),F('operacion','Departamento / operación',{t:'sel',o:'operaciones',x:['departamento / operación','departamento / operacion','operacion']}),F('motivo','Motivo / novedad'),F('fecharet','Fecha de retiro',{t:'date'}),F('adicionales','Adicionales',{t:'area'})]],
    ['Agente asignado',[F('persona','Nombre del agente',{x:['persona a cargo','agente','nombre agente']}),F('identificacion','Cédula del agente',{x:['cedula agente','identificacion','cedula']}),F('fechaasig','Fecha de asignación',{t:'datetime',x:['fecha asignacion']})],'agente']
  ],cols:[['codigo','Código'],['nom','Nombre'],['marcap','Marca'],['modelop','Modelo'],['procesador','Procesador'],['ram','RAM'],['_rend','Rendimiento'],['discod','Disco'],['sede','Sede'],['propiedad','Propiedad'],['persona','Agente'],['identificacion','Cédula'],['estado','Estado'],['_asig','Acciones']]}
};
const KINDS=['torre','monitor','teclado','mouse','diadema','portatil'];const COMPS_OLD=['torre','monitor','diadema','teclado','mouse'];
const COMPS=[];const EQK=['torre','monitor','teclado','mouse','diadema','portatil'];const isEq=sk=>EQK.includes(sk);const allEq=()=>EQK.flatMap(sk=>(DB[sk]||[]).map(r=>({sk,r})));const tipoL=sk=>sk==='mesa'?'Torre':cap(S[sk]?.one||sk);let LASTCOMP='torre';
const CF=tag=>S[tag].fields.filter(f=>!['novedad','fecha','sede'].includes(f.k));
const exportName=f=>(f.x&&f.x[0])||f.k;
for(const s of [...KINDS.map(k=>S[k]),LEG.mesa,LEG.portatil]){s.fields=s.groups.flatMap(g=>g[1]);s.F={};s.A={};
  s.fields.forEach(f=>{s.F[f.k]=f;[f.k,exportName(f),...(f.x||[]),f.l].forEach(a=>{const n=norm(a);if(!(n in s.A))s.A[n]=f.k})});}
const DL_RX=/^(marca|model|procesador|velocidad|ram|discod|tipod)/;
const TAG_LABEL={torre:'Torres libres',monitor:'Monitores libres',diadema:'Diademas libres',teclado:'Teclados libres',mouse:'Mouse libres'};

/* ========= Base de datos local ========= */
const LS='inventario_activos_inconexion_v1';
const DEFAULT_LISTS={
  sedes:['Jerico','Sonson','Medellin'],
  operaciones:['Clinica Orlant','Clinica Aurora','Hospital La Maria','Clinica Bivett','Infondo','Mobilize','Sascha Fitness','Consul Andres Yepe','Tecnologia','Administrativos','Flamingo','Practicantes'],
  estados:['Asignado','Libre','En reparación','Malo','Dado de baja'],
  propiedades:['InConexion','Alcom']
};
let DB=null;
function blankDB(){return{v:2,portatil:[],torre:[],monitor:[],diadema:[],teclado:[],mouse:[],tipos:[],extra:{},baseMods:{},admin:[],actas:[],firmas:[],agentes:[],asig:[],log:[],lists:JSON.parse(JSON.stringify(DEFAULT_LISTS)),user:'',lastBackup:''}}
let STORE_OK=true;
function save(){try{flushActas()}catch(e){console.error(e)}try{INV_STORE.setItem(LS,JSON.stringify(DB));STORE_OK=true;return true}catch(e){if(STORE_OK)toast('Este navegador no permite guardar aquí. Abre el archivo directamente en Chrome o Edge y descarga copias de seguridad.',true);STORE_OK=false;return false}}
function load(){try{const s=INV_STORE.getItem(LS);if(s){DB=Object.assign(blankDB(),JSON.parse(s));DB.lists.estados=[...DEFAULT_LISTS.estados,...DB.lists.estados.filter(e=>!DEFAULT_LISTS.estados.includes(e)&&e!=='En revisión')];migrateV2();syncAgents();return true}}catch(e){console.error(e)}return false}
function log(accion,tipo,codigo,detalle){DB.log.unshift({id:uid(),ts:nowLocal(),usuario:DB.user||'',accion,tipo:tipo?S[tipo]?.one||tipo:'',codigo:codigo||'',detalle:detalle||''});if(DB.log.length>5000)DB.log.length=5000}

/* ========= Limpieza / importación ========= */
function toDate(v,t){let d=null;
  if(v instanceof Date)d=v;
  else if(typeof v==='number'){d=new Date(Math.round((v-25569)*864e5));d=new Date(d.getTime()+d.getTimezoneOffset()*6e4)}
  else{const s=String(v??'').trim();if(!s||/^0000/.test(s))return '';
    const m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/),m2=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/);
    if(m)d=new Date(+m[1],m[2]-1,+m[3],+(m[4]||0),+(m[5]||0));else if(m2)d=new Date(+m2[3],m2[2]-1,+m2[1],+(m2[4]||0),+(m2[5]||0));}
  if(!d||isNaN(d)||d.getFullYear()<1901)return '';
  const ds=`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
  return t==='datetime'?`${ds}T${p2(d.getHours())}:${p2(d.getMinutes())}`:ds;}
function clean(v,f){
  if(v==null)return '';
  if(f&&(f.t==='date'||f.t==='datetime'))return toDate(v,f.t);
  if(f&&f.t==='num'&&typeof v==='number')return v;
  if(v instanceof Date)return toDate(v,'date');
  let s=String(v).trim();
  if(/[ÃÂ]/.test(s)){try{s=decodeURIComponent(escape(s))}catch(e){}}
  s=s.replace(/[}\]]+$/,'').replace(/\s+/g,' ').trim();
  if(/^(null|none|undefined|-)$/i.test(s))return '';
  if(/^(pendiente|pediente|pendinte)$/i.test(s))return 'PENDIENTE';
  if(/^n\s*\/\s*a$/i.test(s))return 'N/A';
  if(f){
    if(f.t==='chk')return /^(si|sí|true|1|x|yes|verdadero)$/i.test(s)?'1':'';
    if(f.t==='num'){const n=parseFloat(s.replace(/[^\d,.-]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.'));return isNaN(n)?'':n}
    if(f.code&&/^\d{1,3}$/.test(s))s=s.padStart(4,'0');
    if(f.up)s=s.toUpperCase();
    if(f.t==='sel'&&f.o){const m=(DB.lists[f.o]||[]).find(x=>norm(x)===norm(s));if(m)s=m}
  }
  return s;}
function normRow(sk,raw,def={},sch){
  const s=sch||S[sk],r={id:uid()};
  for(const [h,v] of Object.entries(raw)){
    const nh=norm(h);
    if(nh==='identif'&&(isEq(sk))){const c=clean(v);
      if(/^\d{6,}$/.test(c))r.identificacion=c;else if(/^libre$/i.test(c))r.estado='Libre';else if(c)r.persona=c;continue}
    const k=s.A[nh];if(!k)continue;
    const c=clean(v,s.F[k]);if(c!==''&&c!=null)r[k]=c;}
  for(const [k,v] of Object.entries(def))if(r[k]==null||r[k]==='')r[k]=v;
  if(r.velocidad&&r.ram&&/gb/i.test(r.velocidad)&&/ghz?/i.test(r.ram))[r.velocidad,r.ram]=[r.ram,r.velocidad];
  if(isEq(sk)){const okE=DB.lists.estados.find(x=>norm(x)===norm(r.estado||''));r.estado=okE||(r.persona?'Asignado':'Libre')}
  const meaningful=Object.keys(r).filter(k=>!['id','estado','propiedad','fecha',s.key].includes(k)&&r[k]!=='');
  return meaningful.length||(!sch&&realV(r[s.key]))?r:null;}
function sheetTarget(name){const n=norm(name);for(const k of KINDS)if(S[k].custom&&norm(S[k].sheet)===n)return [k,{}];
  if(n.includes('asignacion'))return 'asig';
  if(n.includes('administrable'))return 'adm';
  if(n.includes('historial'))return 'skip';
  if(n.includes('agente'))return 'agentes';
  if(n.includes('torre'))return ['torre',{}];
  if(n.includes('monitor'))return ['monitor',{}];
  if(n.includes('diadema'))return ['diadema',{}];
  if(n.includes('teclado'))return ['teclado',{}];
  if(n.includes('mouse'))return ['mouse',{}];
  if(n.includes('alquil'))return ['portatil',{propiedad:'Alcom'}];
  if(n.includes('portatil'))return ['portatil',{propiedad:'InConexion'}];
  if(n.includes('mesa'))return ['_mesa',{}];
  return null;}
function importSheets(sheets,mode){
  const sum={};let skipped=0;const ignored=[],used=new Set(),agentRows=[],asigRows=[],admRowsI=[];
  if(mode==='replace'){DB.agentes=[];DB.asig=[]}
  if(mode==='replace')KINDS.forEach(k=>DB[k]=[]);
  for(const [name,rows] of Object.entries(sheets)){
    const tg=sheetTarget(name);if(tg==='skip')continue;if(tg==='agentes'){agentRows.push(...rows);continue}if(tg==='asig'){asigRows.push(...rows);continue}if(tg==='adm'){admRowsI.push(...rows);continue}if(!tg){if(rows.length)ignored.push(name);continue}
    const [sk0,def]=tg,leg=sk0==='_mesa'?LEG.mesa:sk0==='portatil'?LEG.portatil:null;
    for(const raw of rows){const r0=normRow(sk0==='_mesa'?'torre':sk0,raw,def,leg);if(!r0){skipped++;continue}
     const pieces=leg?(()=>{const {main,parts}=explode(r0);return [{sk:sk0==='_mesa'?'torre':sk0,r:main},...parts]})():[{sk:sk0,r:r0}];
     for(const {sk,r} of pieces){
      const key=S[sk].key;
      if(mode==='merge'&&r[key]){const ex=DB[sk].find(x=>x[key]===r[key]&&!used.has(x.id));if(ex){used.add(ex.id);const id=ex.id;Object.assign(ex,r,{id});sum[sk]=(sum[sk]||0)+1;continue}}
      DB[sk].push(r);used.add(r.id);sum[sk]=(sum[sk]||0)+1;}}}
  if(mode==='replace'&&admRowsI.length)DB.admin=[];if(admRowsI.length){const n=importAdmRows(admRowsI,mode);if(n)sum.administrables=n}
  if(agentRows.length)sum.agentes=importAgentRows(agentRows);
  if(asigRows.length&&mode==='replace')importAsigRows(asigRows);
  syncAgents();
  return {sum,skipped,ignored};}
function seedDB(){DB=blankDB();const res=importSheets(SEED_RAW,'replace');log('Carga inicial','','', 'Inventario vacío (SinCo no trae los datos de la plantilla)');save();return res}



/* ========= Cada elemento por separado (sin "equipo de mesa") ========= */
const SPLIT={monitor:['codigom','marcam','modelom','serialm'],teclado:['codigotcd','marcatcd','modelotcd','serialtcd'],mouse:['codigomouse','marcamouse','serialmouse'],diadema:['codigodiadema','marcadiadema','modeldiadema']};
const SHARED=['sede','operacion','estado','persona','identificacion','agenteId','fechaasig','fecha','fechaestado'];
function explode(r){const main={...r},parts=[];
  for(const [tag,ks] of Object.entries(SPLIT)){if(ks.some(k=>realV(r[k]))){const c={id:uid()};ks.forEach(k=>{if(r[k]!=null&&r[k]!=='')c[k]=r[k]});SHARED.forEach(k=>{if(r[k]!=null&&r[k]!=='')c[k]=r[k]});
      if(!realV(c[ks[0]]))c[ks[0]]=r.codigo||'';parts.push({sk:tag,r:c})}
    ks.forEach(k=>delete main[k])}
  delete main.novedad;return {main,parts}}
function migrateV2(){if(DB.v>=2&&!DB.mesa)return;const map={};
  COMPS_OLD.forEach(t=>(DB[t]||[]).forEach(c=>{if(c.novedad&&!c.motivo)c.motivo=c.novedad;delete c.novedad;if(!c.estado||c.estado==='Disponible')c.estado='Libre'}));
  (DB.mesa||[]).forEach(r=>{const {main,parts}=explode(r);DB.torre.push(main);parts.forEach(p=>{DB[p.sk].push(p.r);map[`${r.id}:${p.sk}`]=p.r.id})});
  DB.portatil=DB.portatil.map(r=>{const {main,parts}=explode(r);parts.forEach(p=>{DB[p.sk].push(p.r);map[`${r.id}:${p.sk}`]=p.r.id});return main});
  DB.asig.forEach(h=>{if(h.sk==='mesa')h.sk='torre'});
  for(const [k,nid] of Object.entries(map)){const [eqId,tag]=k.split(':'),rec=DB[tag].find(x=>x.id===nid),open=DB.asig.find(h=>h.equipoId===eqId&&!h.hasta);
    if(open&&rec&&rec.agenteId)DB.asig.unshift({...open,id:uid(),sk:tag,equipoId:nid,codigo:rec[S[tag].key]||'',equipo:SPLIT[tag].slice(1,3).map(x=>rec[x]).filter(Boolean).join(' ')})}
  const remap=k=>{const [a,b]=String(k).split(':');return b&&b!=='equipo'&&map[k]?map[k]+':equipo':k};
  (DB.actas||[]).forEach(a=>a.items.forEach(i=>{i.key=remap(i.key);i.comp='equipo'}));(DB.firmas||[]).forEach(f=>{f.itemKey=remap(f.itemKey)});
  if(DB.extra&&DB.extra.mesa){DB.extra.torre=[...(DB.extra.torre||[]),...DB.extra.mesa];delete DB.extra.mesa}
  if(DB.baseMods&&DB.baseMods.mesa){DB.baseMods.torre=Object.assign({},DB.baseMods.mesa,DB.baseMods.torre||{});delete DB.baseMods.mesa}
  delete DB.mesa;DB.v=2}

/* ========= Consultas ========= */
const isPend=v=>v==='PENDIENTE';
const pendCount=r=>Object.values(r).filter(isPend).length;
function dupSet(sk){const key=S[sk].key,c={};DB[sk].forEach(r=>{if(r[key])c[r[key]]=(c[r[key]]||0)+1});return new Set(Object.keys(c).filter(k=>c[k]>1))}
/* ========= Rendimiento según RAM ========= */
const ramGB=v=>{const t=String(v||'').trim();const n=parseFloat(t.replace(',','.'));return n&&(/gb/i.test(t)||(/^\d+([.,]\d+)?$/.test(t)&&n<=256))?n:null};
const REND={bajo:['Bajo','menos de 8 GB','#ef7070','b'],medio:['Medio','8 a 15 GB','#f0a35a','w'],alto:['Alto','16 GB o más','#64B450','g'],sin:['Sin dato','RAM no registrada','#5f7884','m']};
const REND_K=['bajo','medio','alto','sin'];
const rendOf=r=>{const g=ramGB(r.ram);return g==null?'sin':g<8?'bajo':g<16?'medio':'alto'};
const rendPill=r=>{const k=rendOf(r);return `<span class="pill ${REND[k][3]}" title="${esc(r.ram||'')}">${REND[k][0]}</span>`};
const BLANKF={q:'',sede:'',estado:'',operacion:'',propiedad:'',rend:'',pend:false,dup:false};
const UI={};KINDS.forEach(k=>UI[k]=Object.assign({sort:S[k].key,dir:1},BLANKF));
/* SinCo (revisión 23/12/2026): por lo que se busca: lo que se ve del registro, y las fechas también como se muestran. Una cédula se encuentra con puntos o sin ellos. */
const SIN_USO=['so','marcatec','serialtec','marcamou','serialmou'];/* salieron del formulario (28/12/2026): lo que alguien haya guardado ahí no se borra, pero no se muestra ni se busca */
const textoDe=r=>norm(Object.entries(r).filter(([k,v])=>k!=='id'&&k!=='agenteId'&&!SIN_USO.includes(k)&&v!=null&&typeof v!=='object').map(([,v])=>/^\d{4}-\d\d-\d\d(T|$)/.test(v)?v+' '+fmtDT(v):v).join(' '));
const tiene=(t,q)=>t.includes(q)||(/^\d{1,3}(\.\d{3})+$/.test(q)&&t.includes(q.replace(/\./g,'')));
function filterRows(sk){const u=UI[sk],q=norm(u.q),dups=u.dup?dupSet(sk):null;
  let rows=DB[sk].filter(r=>{
    if(u.sede){if(u.sede==='__none'){if(r.sede)return false}else if(r.sede!==u.sede)return false}
    if(u.estado==='__otro'?catOf(r)!=='otro':u.estado&&r.estado!==u.estado)return false;
    if(u.operacion){if(u.operacion==='__none'){if(r.operacion)return false}else if(r.operacion!==u.operacion)return false}
    if(u.propiedad&&r.propiedad!==u.propiedad)return false;
    if(u.pend&&!pendCount(r))return false;
    if(u.rend&&rendOf(r)!==u.rend)return false;
    if(dups&&!dups.has(r[S[sk].key]))return false;
    if(q&&!tiene(textoDe(r),q))return false;
    return true});
  const k=u.sort,d=u.dir;
  if(k==='_rend')rows.sort((a,b)=>(REND_K.indexOf(rendOf(a))-REND_K.indexOf(rendOf(b)))*d);else rows.sort((a,b)=>String(a[k]??'').localeCompare(String(b[k]??''),'es',{numeric:true})*d);
  return rows;}
const title=(sk,r)=>r[S[sk].key]||'(sin código)';

/* ========= Navegación (sin depender de enlaces #) ========= */
const MENU=[['sec','Menú'],['panel','Panel general'],['sec','Ciclo de elementos'],['ingreso','Registrar ingreso','1'],['libres','Libres','2'],['asignados','Asignados','3'],['reparacion','En reparación','4'],['malos','Malos','5'],['sec','Gestión'],['agentes','Agentes'],['actas','Actas'],['admin','Equipos administrables'],['historial','Historial'],['ajustes','Ajustes y datos']];
const VALID=['panel','equipos','ingreso','actas','inventario','asignados','libres','reparacion','malos',...KINDS,'agentes','admin','historial','ajustes'];
let CUR=(()=>{try{const h=(location.hash||'').slice(1);return VALID.includes(h)?h:'panel'}catch(e){return 'panel'}})();
/* SinCo (revisión 23/12/2026): go('*vista') la abre completa, sin los filtros que hubieran quedado puestos: cuenta lo mismo que la tarjeta o la gráfica del Panel. */
function sinFiltros(v){if(UI[v])Object.assign(UI[v],BLANKF);const u=CUI[v]||({admin:AUI2,actas:ACUI,agentes:window.AG2})[v];if(u)for(const k in u)if(k!=='sort'&&k!=='dir')u[k]='';if(v==='actas')window.ACMODE='pend';if(v==='historial')LOGQ=''}
function go(r){if(String(r)[0]==='*')sinFiltros(r=r.slice(1));if(!VALID.includes(r))r='panel';if(!inInv(CUR)&&inInv(r))PREV=CUR;toggleMenu(false);CUR=r;try{history.replaceState(null,'','#'+r)}catch(e){}render();try{window.scrollTo(0,0)}catch(e){}}
function drawNav(){
  let sec='';const MENU2=[];MENU.forEach(x=>{MENU2.push(x);if(x[0]==='portatil')EQK.filter(k=>S[k].custom).forEach(k=>MENU2.push([k,S[k].label]));if(x[0]==='inv-mouse')INV.filter(k=>S[k].custom).forEach(k=>MENU2.push(['inv-'+k,S[k].label]))});
  $('#menu').innerHTML=MENU2.map(([k,l,step])=>{if(k==='sec'){sec=l;return `<button class="sec" ${A('toggleSec',l)}>${esc(l)}<span>${NAVC[l]?'▸':'▾'}</span></button>`}
    const lab=l||S[k].label;let n='',on=CUR===k,route=k,ick=k;
    if(k.startsWith('inv-')){const t=k.slice(4);n=invRows(t).length;ick=t;on=CUR===k||CUR===t}
    else if(k==='componentes'){n=COMPS.reduce((a,c)=>a+DB[c].length,0);on=COMPS.includes(CUR);route=LASTCOMP}
    else if(S[k])n=DB[k].length;else if(MODE_F[k])n=comboAll(k).length;else if(k==='agentes')n=agLista().length;else if(k==='actas')n=DB.actas.filter(a=>actaSt(a)!=='firmada').length||'';else if(k==='admin')n=DB.admin.length;else if(k==='historial')n=DB.log.length;
    if(NAVC[sec]&&!on)return '';
    return `<button class="it ${on?'on':''}" ${A('go',route)} title="${esc(lab)}">${step?`<span class="step">${step}</span>`:ic(ick)}<span class="lab">${esc(lab)}</span>${n!==''?`<span class="n">${n}</span>`:''}</button>`}).join('');
  $('#sidefoot').innerHTML=`Usuario: <b>${esc(DB.user||'sin definir')}</b><br>Última copia: <b>${DB.lastBackup?esc(fmtDT(DB.lastBackup)):'nunca'}</b>${STORE_OK?'':'<br><span style="color:var(--warn)">⚠ Este navegador no permite guardar</span>'}`;}
function toggleMenu(force){const o=force!=null?!!force:!document.body.classList.contains('menuopen');document.body.classList.toggle('menuopen',o);$('#railMenu')?.classList.toggle('on',o)}
const inInv=r=>r==='inventario'||String(r).startsWith('inv-')||EQK.includes(r)||COMPS.includes(r);let PREV='panel';
function closeInv(){go(inInv(PREV)?'panel':PREV)}
function render(){drawNav();const inv=inInv(CUR);$('#invFab').classList.toggle('on',inv);$('#invFab').title=inv?'Cerrar el inventario':'Abrir el inventario';
  if(CUR==='panel')vPanel();else if(CUR==='equipos')INV_EQUIPOS.vista();else if(MODE_F[CUR])vCombo(CUR);else if(CUR==='ingreso')vIngreso();else if(CUR==='inventario')vInventario();else if(CUR==='actas')vActas();else if(CUR.startsWith('inv-'))vInv(CUR.slice(4));else if(S[CUR])vList(CUR);else if(CUR==='agentes')vAgentes();else if(CUR==='admin')vAdmin();else if(CUR==='historial')vLog();else vSettings();
  if(inv)$('#view').insertAdjacentHTML('afterbegin',`<div class="invtop"><span class="t">${ic('inventario')} Inventario <small style="color:#bfe3f6;font-weight:600">· equipos, componentes y tecnologías</small></span><span class="btns"><button class="btn sm pri" ${A('closeInv')}>✕ Cerrar inventario</button></span></div>`)}
function header(t,desc,btns,extra=''){return `<div class="card"><div class="headrow"><div style="flex:1;min-width:280px"><h2 class="htitle">${esc(t)}</h2><p class="hdesc">${esc(desc)}</p></div><div class="btns">${btns||''}</div></div>${extra}</div>`}

/* ========= Gráficas (estilo barras verticales) ========= */
function niceMax(m){if(m<=5)return 5;const raw=m/5,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p,st=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;return Math.ceil(m/st)*st}
function wrapLab(s,max=13){const w=String(s).split(' '),lines=[''];w.forEach(x=>{const c=lines[lines.length-1];if((c+' '+x).trim().length>max&&c)lines.push(x);else lines[lines.length-1]=(c+' '+x).trim()});if(lines.length>2){lines.length=2;lines[1]=lines[1].slice(0,max-1)+'…'}return lines}
function vbar(cats,series,acts,xTitle){
  const W=640,H=300,L=40,R=12,T=16,B=xTitle?66:50,pw=W-L-R,ph=H-T-B,n=Math.max(1,cats.length);
  const tot=cats.map((_,i)=>series.reduce((a,s)=>a+(s.vals[i]||0),0)),mx=niceMax(Math.max(1,...tot)),step=mx/5;
  let g='';for(let i=0;i<=5;i++){const y=T+ph-ph*i/5;g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="#1f3b48" stroke-width="1"/><text x="${L-8}" y="${y+4}" text-anchor="end" font-size="12" fill="#a9c0cb">${+(step*i).toFixed(1)}</text>`}
  const slot=pw/n,bw=Math.min(62,slot*.72);
  cats.forEach((c,i)=>{const x=L+slot*i+(slot-bw)/2;let y=T+ph,rects='';
    series.forEach(s=>{const v=s.vals[i]||0;if(!v)return;const h=ph*v/mx;y-=h;rects+=`<rect class="b" x="${x}" y="${y}" width="${bw}" height="${h}" rx="3" fill="${s.color}"/>`});
    const t=tot[i],cx=x+bw/2,top=T+ph-ph*t/mx;
    const lbl=t&&ph*t/mx>26?`<rect x="${cx-11}" y="${top+5}" width="22" height="18" rx="3" fill="#0b2a38"/><text x="${cx}" y="${top+18}" text-anchor="middle" font-size="12" font-weight="800" fill="#cfeaf8">${t}</text>`:`<text x="${cx}" y="${top-6}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${series[0].color}">${t}</text>`;
    const xl=wrapLab(c).map((ln,j)=>`<text x="${cx}" y="${T+ph+20+j*15}" text-anchor="middle" font-size="12" fill="#a9c0cb">${esc(ln)}</text>`).join('');
    g+=`<g class="bar" ${acts&&acts[i]?acts[i]:''}><title>${esc(c)}: ${t}</title><rect x="${L+slot*i}" y="${T}" width="${slot}" height="${ph}" fill="transparent"/>${rects}${lbl}${xl}</g>`});
  if(xTitle)g+=`<text x="${L+pw/2}" y="${H-8}" text-anchor="middle" font-size="12.5" fill="#a9c0cb">${esc(xTitle)}</text>`;
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img">${g}</svg></div>`}

/* ========= Panel ========= */
const PANEL={sede:'ambos',op:'ambos',ram:'ambos',rend:'ambos',est:'ambos'};
const btnLimpiar=v=>`<button class="btn sm ghost" ${A('limpiar',v)}>Limpiar filtros</button>`;
function limpiar(v){const m=window.ACMODE;sinFiltros(v);window.ACMODE=m;render()}
function goF(sk,key,val){Object.assign(UI[sk],BLANKF);if(key)UI[sk][key]=key==='pend'||key==='dup'?true:val;go(sk)}
function ptog(ch,v){PANEL[ch]=v;vPanel()}
function seriesFor(mode,fnM,fnP){const s=[];if(mode!=='port')s.push({name:'Mesa',color:'#3CA0DC',vals:fnM});if(mode!=='mesa')s.push({name:'Portátiles',color:'#7b6cf2',vals:fnP});return s}
function togs(ch){return `<div class="pills">${[['ambos','Ambos'],['mesa','Mesa'],['port','Portátiles']].map(([k,l])=>`<button class="pillbtn ${PANEL[ch]===k?'on':''}" ${A('ptog',ch,k)}>${PANEL[ch]===k?'✓ ':''}${l}</button>`).join('')}</div>`}
function legend(mode){return `<div class="legend">${mode!=='port'?'<span><i style="background:#3CA0DC"></i>Mesa</span>':''}${mode!=='mesa'?'<span><i style="background:#7b6cf2"></i>Portátiles</span>':''}</div>`}
/* ========= Listas ========= */
/* SinCo (revisión 23/12/2026): lo de Ajustes y, al final, lo que hay en los datos y allá no está. */
const opcionesDe=list=>{const k={sedes:'sede',operaciones:'operacion',estados:'estado',propiedades:'propiedad'}[list],L=DB.lists[list]||[],D=[...allEq(),...allComp()].map(x=>x.r).concat(k==='estado'?[]:DB.admin);
  return [...L,...[...new Set(D.map(r=>r[k]))].filter(v=>v&&!L.includes(v)).sort((a,b)=>String(a).localeCompare(String(b),'es'))]};
function selOpts(list,cur,all,none){return `<option value="">${all}</option>${none?`<option value="__none" ${cur==='__none'?'selected':''}>${none}</option>`:''}${opcionesDe(list).map(v=>`<option value="${esc(v)}" ${v===cur?'selected':''}>${esc(v)}</option>`).join('')}`}
function vList(sk){const s=S[sk],u=UI[sk],has=k=>!!s.F[k],isLibre=COMPS.includes(sk);if(isLibre)LASTCOMP=sk;
  const filt=`<div class="filters">
    <label class="fl grow"><span>Buscar</span><input type="search" id="q" placeholder="Código, serial, persona, modelo…" value="${esc(u.q)}"></label>
    ${has('sede')?`<label class="fl"><span>Sede</span><select data-f="sede">${selOpts('sedes',u.sede,'Todas','Sin sede')}</select></label>`:''}
    ${has('operacion')?`<label class="fl"><span>Operación</span><select data-f="operacion">${selOpts('operaciones',u.operacion,'Todas','Sin operación')}</select></label>`:''}
    ${has('estado')?`<label class="fl"><span>Estado</span><select data-f="estado">${selOpts('estados',u.estado,'Todos')}${u.estado==='__otro'?'<option value="__otro" selected>Otro estado</option>':''}</select></label>`:''}
    ${has('ram')&&(sk==='torre'||sk==='portatil')?`<label class="fl"><span>Rendimiento</span><select data-f="rend"><option value="">Todos</option>${REND_K.map(k=>`<option value="${k}" ${u.rend===k?'selected':''}>${REND[k][0]} (${REND[k][1]})</option>`).join('')}</select></label>`:''}
    ${has('propiedad')?`<label class="fl"><span>Propiedad</span><select data-f="propiedad">${selOpts('propiedades',u.propiedad,'Todas')}</select></label>`:''}
  </div>
  <div class="chips"><label class="chip ${u.pend?'on':''}"><input type="checkbox" data-c="pend" ${u.pend?'checked':''}> Con datos pendientes</label><label class="chip ${u.dup?'on':''}"><input type="checkbox" data-c="dup" ${u.dup?'checked':''}> Códigos repetidos</label><button class="btn sm ghost" ${A('clearF',sk)}>Limpiar filtros</button></div>
  <div class="countline" id="count"></div>`;
  const ctabs=isLibre?`<div class="pills" style="margin-bottom:14px">${COMPS.map(c=>`<button class="pillbtn ${c===sk?'on':''}" ${A('go','inv-'+c)}>${c===sk?'✓ ':''}${esc(S[c].short)} (${DB[c].length})</button>`).join('')}</div>`:'';
  const itabs=invTabs(sk);
  $('#view').innerHTML=header(isLibre?'Componentes libres':s.label,isLibre?`Torres, monitores, diademas, teclados y mouse disponibles para armar o completar un equipo. Ábrelos para asignarlos a un equipo de mesa.`:`Registro y control de ${s.label.toLowerCase()}. Haz clic en una fila para ver el detalle, editar, liberar o imprimir el acta.`,
    `<button class="btn" ${A('exportView',sk)}>${ic('xls')} Excel</button><button class="btn" ${A('printList',sk)}>${ic('pdf')} PDF</button><button class="btn" ${A('go','ingreso')}>${ic('ingreso')} Registrar ingreso</button>`,(isLibre?ctabs:itabs)+filt)+`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="tw" style="border:0;border-radius:0"></div></div>`;
  $('#q').oninput=e=>{u.q=e.target.value;drawTable(sk)};
  $$('[data-f]').forEach(el=>el.onchange=()=>{u[el.dataset.f]=el.value;drawTable(sk)});
  $$('[data-c]').forEach(el=>el.onchange=()=>{u[el.dataset.c]=el.checked;el.parentElement.classList.toggle('on',el.checked);drawTable(sk)});
  drawTable(sk);}
function clearF(sk){Object.assign(UI[sk],BLANKF);vList(sk)}
/* SinCo (revisión 23/12/2026): el dato como se ve, según el tipo de su campo. */
const verCampo=(sk,k,r)=>{const v=r[k]??'',t=((S[sk]||{F:{}}).F[k]||{}).t;return k==='_rend'?REND[rendOf(r)][0]:k==='precio'?money(v):t==='chk'?(v?'Sí':''):t==='date'||t==='datetime'?fmtDT(v):v};
function cell(sk,k,v,r){if(k==='_rend')return rendPill(r);if(k==='_asig'&&sk==='admin')return `<span style="display:inline-flex;gap:6px">${admActs(r)}<button class="btn sm ghost" ${A('admEstadoEq',r.id)}>Estado</button></span>`;if(k==='_asig'&&!isEq(sk)){const st=r.estado;let m='';
    if(st==='En reparación')m=`<button class="btn sm pri" ${A('openEstado',sk,r.id,'Libre')}>Reparado</button>`;else if(st==='Malo')m=`<button class="btn sm" ${A('openEstado',sk,r.id,'En reparación')}>A reparación</button>`;
    else if(st!=='Dado de baja')m=sk==='torre'?`<button class="btn sm pri" ${A('armarMesa',r.id)}>Armar equipo</button>`:['monitor','diadema','teclado','mouse'].includes(sk)?`<button class="btn sm pri" ${A('openAssign',sk,r.id)}>Asignar a equipo</button>`:'';
    return `<span style="display:inline-flex;gap:6px">${m}<button class="btn sm ghost" ${A('openEstado',sk,r.id)}>Estado</button></span>`}
  if(k==='_asig'){const asg=r.agenteId||realV(r.persona),st=r.estado;let m='';
    if(st==='En reparación')m=`<button class="btn sm pri" ${A('openEstado',sk,r.id,'Libre')}>Reparado</button>`;else if(st==='Malo')m=`<button class="btn sm" ${A('openEstado',sk,r.id,'En reparación')}>A reparación</button>`;else if(st!=='Dado de baja')m=asg?`<button class="btn sm" ${A('openGestion',sk,r.id)}>📥 Recibir</button>${r.agenteId?`<button class="btn sm" ${A('openCambio',r.agenteId,sk,r.id,'lista')}>🔁 Cambiar</button>`:''}`:'';
    return `<span style="display:inline-flex;gap:6px">${m}<button class="btn sm ghost" ${A('openEstado',sk,r.id)}>Estado</button></span>`}
  if(v==null||v==='')return '';if(isPend(v))return '<span class="pend">PENDIENTE</span>';
  if(k==='estado')return stPill(v);
  if(k==='precio')return esc(money(v));if(k==='fecha'||k==='fecharet')return esc(fmtDT(v));return esc(S[sk]&&S[sk].F[k]?verCampo(sk,k,r):v)}
function drawTable(sk){const s=S[sk],u=UI[sk],rows=filterRows(sk),dups=dupSet(sk);
  $('#count').textContent=`${rows.length} ${rows.length===1?'registro':'registros'} con estos filtros (de ${DB[sk].length}).`;
  if(!rows.length){$('#tw').innerHTML=`<div class="empty">${DB[sk].length?'Ningún registro coincide con los filtros.':'Aún no hay registros. Regístralos en “Registrar ingreso”.'}</div>`;return}
  $('#tw').innerHTML=`<table class="t"><thead><tr>${s.cols.map(([k,l])=>`<th data-s="${k}" class="${k==='_asig'?'act':''}">${esc(l)} ${u.sort===k?`<span class="ar">${u.dir>0?'▲':'▼'}</span>`:''}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr data-id="${r.id}">${s.cols.map(([k])=>`<td class="${k===s.key?'code':''}${k==='_asig'?' act':''}" title="${esc(r[k]??'')}">${cell(sk,k,r[k],r)}${k===s.key&&dups.has(r[k])?'<span class="dupmark" title="Código repetido">!</span>':''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  $$('#tw th').forEach(th=>th.onclick=()=>{const k=th.dataset.s;if(k==='_asig')return;if(u.sort===k)u.dir*=-1;else{u.sort=k;u.dir=1}drawTable(sk)});
  $$('#tw tbody tr').forEach(tr=>tr.onclick=e=>{if(e.target.closest('[data-act]'))return;openDetail(sk,tr.dataset.id)});}

/* ========= Modales ========= */
function modal(t,body,foot,sm){$('#mtitle').textContent=t;$('#mbody').innerHTML=body;$('#mfoot').innerHTML=foot||'';$('#mbox').className='box'+(sm===true?' sm':sm?' '+sm:'');$('#modal').classList.remove('hide');$('#mbody').scrollTop=0}
function closeModal(){$('#modal').classList.add('hide')}
$('#modal').addEventListener('mousedown',e=>{if(e.target.id==='modal')closeModal()});
function ask(msg,yes='Aceptar',danger){return new Promise(res=>{$('#abody').innerHTML=msg;const b=$('#ayes');b.textContent=yes;b.className='btn '+(danger?'danger':'pri');$('#ask').classList.remove('hide');
  const done=v=>{$('#ask').classList.add('hide');b.onclick=$('#ano').onclick=$('#ano2').onclick=null;res(v)};b.onclick=()=>done(true);$('#ano').onclick=$('#ano2').onclick=()=>done(false)})}
document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(document.body.classList.contains('menuopen')){toggleMenu(false);return}if($('#ask').classList.contains('hide'))closeModal();else $('#ano').click()});
const find=(sk,id)=>DB[sk].find(r=>r.id===id);
const cap=s=>s[0].toUpperCase()+s.slice(1);
function openDetail(sk,id){const s=S[sk],r=find(sk,id);if(!r)return;
  const body=s.groups.map(([g,fs])=>`<fieldset><legend>${esc(g)}</legend><div class="dl">${fs.filter(f=>!(f.k==='renta'&&!esRenta(r.propiedad))&&!(f.k==='precio'&&esRenta(r.propiedad))&&conDato(f,r)).map(f=>{let v=r[f.k];if(f.t==='chk')v=v?'Sí':'No';else if(f.t==='datetime'||f.t==='date')v=fmtDT(v);else if(f.t==='num'&&!f.custom)v=money(v);
    return `<div><span>${esc(f.l)}</span><b>${v===''||v==null?'<i style="color:#55707c">—</i>':isPend(v)?'<i class="pend" style="font-style:normal">PENDIENTE</i>':esc(v)}</b></div>`}).join('')}</div></fieldset>`).join('');
  const hist=DB.log.filter(l=>l.codigo===r[s.key]&&l.tipo===s.one).slice(0,8);
  const hh=hist.length?`<fieldset><legend>Últimos movimientos</legend><table class="t"><tbody>${hist.map(l=>`<tr style="cursor:default"><td>${esc(fmtDT(l.ts))}</td><td>${esc(l.accion)}</td><td style="white-space:normal">${esc(l.detalle)}</td></tr>`).join('')}</tbody></table></fieldset>`:'';
  let extra='';
  
  if(isEq(sk)){if(r.agenteId)extra=`<button class="btn ghost" ${A('openAgDetail',r.agenteId)}>Ver agente</button>`+extra;extra+=`<button class="btn" ${A('openEstado',sk,id)}>Estado: ${esc(r.estado||'—')}</button>`;if(!['En reparación','Malo','Dado de baja'].includes(r.estado))extra+=`<button class="btn" ${A('openGestion',sk,id)}>${ic('agentes')} ${(r.agenteId||realV(r.persona))?'📥 Recibir':'Asignar a agente'}</button>`}

  if(COMPS.includes(sk))extra=`<button class="btn" ${A('openEstado',sk,id)}>Estado: ${esc(r.estado&&!compLibre(r)?r.estado:'Disponible')}</button>`;
  modal(`${cap(s.one)} ${title(sk,r)}`,body+hh,`<div class="left"><button class="btn danger" ${A('delRec',sk,id)}>Eliminar</button>${isEq(sk)?(r.agenteId?`<button class="btn ghost" ${A('openActaGen',r.agenteId,itemsDe(r.agenteId).filter(i=>i.eqId===id).map(i=>i.key).join(','))}>${ic('pdf')} Acta en PDF</button>`:`<button class="btn ghost" ${A('printFicha',sk,id)}>${ic('pdf')} Ficha</button>`):''}</div>${extra}<button class="btn pri" ${A('openForm',sk,id)}>Editar</button>`);}
function armarMesa(id){closeModal();go('ingreso');openForm('mesa','',{torre:id})}

function suggestions(sk,k){const set=new Set();[sk,...EQK.filter(x=>x!==sk)].forEach(x=>DB[x]?.forEach(r=>{if(r[k]&&!isPend(r[k])&&r[k]!=='N/A')set.add(r[k])}));return [...set].sort().slice(0,80)}
let FORM=null;
function inputFor(sk,f,v){const id='i_'+f.k,val=v??'';
  if(f.t==='sel'){const list=[...(DB.lists[f.o]||[])];if(val&&!list.includes(val))list.push(val);return `<select id="${id}"><option value=""></option>${list.map(o=>`<option ${o===val?'selected':''}>${esc(o)}</option>`).join('')}</select>`}
  if(f.t==='area')return `<textarea id="${id}" rows="2">${esc(val)}</textarea>`;
  if(f.t==='chk')return `<input type="checkbox" id="${id}" ${val?'checked':''}>`;
  if(f.t==='datetime')return `<input type="datetime-local" id="${id}" value="${esc(val)}">`;
  if(f.t==='date')return `<input type="date" id="${id}" value="${esc(val)}">`;
  if(f.t==='num')return `<input type="number" min="0" step="1" id="${id}" value="${esc(val)}">`;
  const dl=DL_RX.test(f.k);
  return `<input type="text" id="${id}" value="${esc(val)}" ${dl?`list="dl_${f.k}"`:''} autocomplete="off">${dl?`<datalist id="dl_${f.k}">${suggestions(sk,f.k).map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`:''}`;}
function takeOpts(tag){return libresOk(tag).map(t=>`<option value="${t.id}">${esc(t[S[tag].key]||'s/c')} · ${esc([t.marcat||t.marcam||t.marcadiadema,t.modelot||t.modelom||t.modeldiadema].filter(Boolean).join(' '))}</option>`).join('')}
function openForm(sk,id,pre={}){if(!id&&CUR!=='ingreso'){toast('Los registros nuevos se hacen en “Registrar ingreso”.');go('ingreso');return}const s=S[sk],r=id?find(sk,id):null;
  FORM={sk,id:r?id:null,take:{}};
  const v=r?{...r}:{fecha:nowLocal(),estado:(isEq(sk))?'Libre':undefined,propiedad:'InConexion'};
  const body=s.groups.map(([g,fs,tag])=>{const canTake=tag&&tag!=='agente'&&(isEq(sk))&&libresOk(tag).length;
    if(tag==='agente')return '';if(tag==='agente_old')return `<fieldset><legend>${esc(g)}</legend><div class="note" style="margin-bottom:10px">Busca un agente existente o escribe nombre y cédula de uno nuevo (se crea automáticamente). Deja ambos vacíos para dejar el equipo libre.</div><div class="f" style="margin-bottom:10px"><label>Buscar agente</label><input id="fAg" list="dlAg" placeholder="Escribe nombre o cédula…" autocomplete="off">${agDatalist()}</div><div class="fg">${fs.map(f=>`<div class="f ${f.k!=='fechaasig'?'':''}"><label for="i_${f.k}">${esc(f.l)}</label>${inputFor(sk,f,v[f.k])}</div>`).join('')}</div></fieldset>`;
    return `<fieldset><legend>${esc(g)}</legend>${canTake?`<div class="take"><select data-take="${tag}"><option value="">↧ Tomar de ${esc(TAG_LABEL[tag])} (${libresOk(tag).length})</option>${takeOpts(tag)}</select></div>`:''}
    <div class="fg">${fs.filter(f=>!f.hide).map(f=>`<div class="f ${f.t!=='chk'?(f.req||!(f.opc||INV_OPCIONALES.includes(f.k))?'req':'opc'):''} ${f.t==='area'?'wide':''} ${f.t==='chk'?'ckf':''}">${f.t==='chk'?inputFor(sk,f,v[f.k])+`<label for="i_${f.k}">${esc(f.l)}</label>`:`<label for="i_${f.k}">${esc(f.l)}</label>${inputFor(sk,f,v[f.k])}`}</div>`).join('')}</div></fieldset>`}).join('');
  modal(r?`Editar ${s.one} ${title(sk,r)}`:(s.nuevo||`Nuevo ${s.one}`)+(COMPS.includes(sk)?' (queda en Componentes libres)':' (queda en Equipos libres)'),`<div id="frm">${body}</div>`,`<button class="btn ghost" ${A('closeModal')}>Cancelar</button>${r?'':`<button class="btn" ${A('saveForm','again')}>Guardar y registrar otro</button>`}<button class="btn pri" ${A('saveForm')}>Guardar</button>`);
  $$('[data-take]').forEach(sel=>sel.onchange=()=>applyTake(sel.dataset.take,sel.value));
  if(isEq(sk)){const es=$('#i_estado');if(!r)es.value='Libre';es.disabled=true;es.insertAdjacentHTML('afterend','<small style="color:var(--muted)">'+(r?'Se cambia con los botones Asignar y Estado':'Todo equipo nuevo entra a Equipos libres')+'</small>')}
  if(sk==='torre'||sk==='portatil'){const upd=()=>{if(!$('#i_nom'))return;const c=$('#i_codigo').value.trim(),se=($('#i_sede')||{}).value||'';const px={Jerico:'jrc',Sonson:'sons',Medellin:'med'}[se]||norm(se).slice(0,4);$('#i_nom').placeholder=c&&se?`equipo${px}-${c}`:''};
    $('#i_codigo').addEventListener('input',upd);$('#i_sede')?.addEventListener('change',upd);upd();
    $('#i_persona')?.addEventListener('input',e=>{const es=$('#i_estado');if(e.target.value.trim()&&es.value==='Libre')es.value='Asignado'});}
  rentaToggle();$('#i_propiedad')?.addEventListener('change',rentaToggle);
  for(const [tag,tid] of Object.entries(pre||{})){const sel=$(`[data-take="${tag}"]`);if(sel){sel.value=tid;applyTake(tag,tid)}}
  setTimeout(()=>$('#frm input:not([type=checkbox])')?.focus(),30);}
const numV=v=>v===''?'':Number(v);
/* SinCo (Edwin, 16/12/2026): opcionales en «Ubicación». */
const INV_OPCIONALES=['motivo','fecharet','adicionales'];
function reqCheck(root){const bad=[];$$('.f',root).forEach(f=>{f.classList.remove('falta');const el=f.querySelector('input:not([type=checkbox]):not([type=hidden]),select,textarea');
    if(!el||el.disabled||el.readOnly||f.classList.contains('opc')||f.offsetParent===null||f.style.display==='none')return;if(!String(el.value).trim()&&!(el.id==='i_nom'&&el.placeholder))bad.push(f)});
  bad.forEach(f=>{f.classList.add('falta');const el=f.querySelector('input,select,textarea');el.addEventListener('input',()=>f.classList.remove('falta'),{once:true});el.addEventListener('change',()=>f.classList.remove('falta'),{once:true})});
  if(bad.length){const lb=bad.map(f=>(f.querySelector('label')||{}).textContent||'').filter(Boolean);toast(`Todos los campos con * son obligatorios. Falta${bad.length>1?'n':''}: ${lb.slice(0,4).join(', ')}${lb.length>4?` y ${lb.length-4} más`:''}.`,true);bad[0].querySelector('input,select,textarea').focus();return false}return true}
const esRenta=p=>!!p&&norm(p)!==norm('InConexion');
function rentaToggle(){const r=$('#i_renta');if(!r)return;const on=esRenta(($('#i_propiedad')||{}).value),pr=$('#i_precio')||$('#adPrecio');r.closest('.f').style.display=on?'':'none';if(!on)r.value='';if(pr){pr.closest('.f').style.display=on?'none':'';if(on)pr.value=''}}
function applyTake(tag,tid){if(!tid){delete FORM.take[tag];return}const t=DB[tag].find(x=>x.id===tid);if(!t)return;FORM.take[tag]=tid;
  CF(tag).forEach(f=>{const el=$('#i_'+f.k);if(el)el.value=t[f.k]??''});
  if(tag==='torre')$('#i_codigo').dispatchEvent(new Event('input'));
  toast(`Datos tomados de ${TAG_LABEL[tag]}. Al guardar se retirará de esa lista.`);}
function readForm(sk){const o={};S[sk].fields.forEach(f=>{const el=$('#i_'+f.k);if(!el)return;let v=f.t==='chk'?(el.checked?'1':''):el.value.trim();
  if(f.t==='num')v=v===''?'':Number(v);else if(f.t==='text')v=clean(v,f);else if(f.t==='area')v=clean(v);o[f.k]=v});return o}
async function saveForm(again){if(!reqCheck($('#frm'))||!await INV_COD.seriales(FORM.sk,FORM.id))return;const {sk,id,take}=FORM,s=S[sk],o=readForm(sk),key=s.key,nid=id||uid(),tenia=id&&find(sk,id)[key]||'',campo=$('#i_'+key).value.trim(),cod=await INV_COD.codigo(sk,id,nid);if(cod===null)return;o[key]=cod;/* SinCo: lo pone el servidor; si es alquilado, el que ya trae el equipo */
  const miss=s.fields.find(f=>f.req&&f.k!==key&&(f.k in o)&&(o[f.k]===''||o[f.k]==null));if(miss){toast(`El campo “${miss.l}” es obligatorio.`,true);$('#i_'+miss.k)?.focus();return}
  if(!o.nom&&$('#i_nom')?.placeholder)o.nom=INV_COD.nombre($('#i_nom').placeholder,campo,cod);else if(o.nom&&cod!==tenia)o.nom=INV_COD.nombre(o.nom,tenia,cod);
  if(id){const r=find(sk,id);const ch=s.fields.filter(f=>(f.k in o)&&String(r[f.k]??'')!==String(o[f.k]??'')).map(f=>`${f.l}: “${r[f.k]??''}” → “${o[f.k]??''}”`);Object.assign(r,o);if(ch.length)log('Edición',sk,o[key],ch.join('; '))}
  else{DB[sk].push({id:nid,...o});log('Registro nuevo',sk,o[key],[o.sede&&'Sede: '+o.sede,o.operacion&&'Operación: '+o.operacion].filter(Boolean).join(' · '))}
  for(const [tag,tid] of Object.entries(take)){const t=DB[tag].find(x=>x.id===tid);if(t){DB[tag]=DB[tag].filter(x=>x.id!==tid);log('Asignado desde libres',tag,t[S[tag].key],`Se usó en ${s.one} ${o[key]}`)}}
  const rec=id?find(sk,id):DB[sk][DB[sk].length-1];
  save();if(!id||cod!==tenia){if(!await INV_COD.guardado())return;o[key]=INV_COD.ver(rec[key])}closeModal();render();toast(id?'Guardado correctamente.'+(cod!==tenia?` Código nuevo: ${o[key]}.`:''):COMPS.includes(sk)?`${cap(S[sk].one)} ${o[key]} ${/^Nueva/.test(S[sk].nuevo)?'registrada':'registrado'} en el inventario (libre).`:`Equipo ${o[key]} registrado en Equipos libres. Usa “Asignar” para entregarlo a un agente.`);if(again==='again')openForm(sk);}
async function delRec(sk,id){const s=S[sk],r=find(sk,id);if(!await ask(`¿Eliminar ${fem(sk)?'la':'el'} ${esc(s.one)} <b>${esc(title(sk,r))}</b>? Esta acción no se puede deshacer.`,'Eliminar',true))return;
  if(r.agenteId)setAgent(sk,r,null,'','Equipo eliminado del inventario');DB[sk]=DB[sk].filter(x=>x.id!==id);log('Eliminación',sk,r[s.key],r.persona?'Estaba a cargo de '+r.persona:'');save();closeModal();render();toast('Registro eliminado.')}

/* ========= Movimientos ========= */
const realVal=v=>v!=null&&v!==''&&v!=='N/A'&&v!=='PENDIENTE';
const hasComp=(r,tag)=>CF(tag).some(f=>!(tag==='torre'&&f.k==='codigo')&&realVal(r[f.k]));
function openRelease(id){const r=find('mesa',id);
  const opt=(tag,txt,sub)=>{const ok=hasComp(r,tag);return `<label class="opt ${ok?'':'dis'}"><input type="checkbox" data-rel="${tag}" ${ok?'':'disabled'}><span>${txt}<small>${ok?sub:'Sin datos registrados'}</small></span></label>`};
  modal(`Liberar componentes · ${r.codigo}`,`<div class="note">Los componentes seleccionados pasan a las listas de libres para poder asignarlos a otro equipo.</div>
    ${opt('torre','Torre → Torres libres',`${esc(r.marcat||'')} ${esc(r.modelot||'')} · el equipo de mesa ${esc(r.codigo)} se retira de la lista`)}
    ${opt('monitor','Monitor → Monitores libres',`${esc(r.codigom||'')} ${esc(r.marcam||'')} ${esc(r.modelom||'')}`)}
    ${opt('diadema','Diadema → Diademas libres',`${esc(r.codigodiadema||'')} ${esc(r.marcadiadema||'')} ${esc(r.modeldiadema||'')}`)}
    ${opt('teclado','Teclado → Teclados libres',`${esc(r.codigotcd||'')} ${esc(r.marcatcd||'')} ${esc(r.modelotcd||'')}`)}
    ${opt('mouse','Mouse → Mouse libres',`${esc(r.codigomouse||'')} ${esc(r.marcamouse||'')}`)}
    <label class="opt"><input type="checkbox" id="relPersona" ${r.persona?'checked':''}><span>Devolver el equipo (quitar agente) y dejarlo como Libre<small>${esc(r.persona||'Sin persona a cargo')}</small></span></label>
    <div class="f"><label>Novedad / motivo</label><input id="relNov" placeholder="Ej.: retiro de asesor, cambio de puesto, daño…"></div>`,
    `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doRelease',id)}>Liberar</button>`,true);}
function doRelease(id){const r=find('mesa',id),nov=$('#relNov').value.trim(),sel=$$('[data-rel]:checked').map(x=>x.dataset.rel),quitar=$('#relPersona').checked,done=[];
  if(!sel.length&&!quitar){toast('No seleccionaste nada para liberar.',true);return}
  for(const tag of sel){const item={id:uid(),fecha:nowLocal(),sede:r.sede||''};CF(tag).forEach(f=>{if(r[f.k]!=null&&r[f.k]!=='')item[f.k]=r[f.k]});if(tag==='torre')item.codigo=r.codigo;
    item.novedad=[nov,`Liberado del equipo ${r.codigo} el ${fmtDT(nowLocal())}`].filter(Boolean).join(' · ');
    DB[tag].push(item);done.push(TAG_LABEL[tag]);log('Liberado a libres',tag,item[S[tag].key],`Proveniente del equipo de mesa ${r.codigo}${nov?' · '+nov:''}`);
    if(tag!=='torre')CF(tag).forEach(f=>delete r[f.k])}
  if(sel.includes('torre')){if(r.agenteId)setAgent('mesa',r,null,'','Torre liberada'+(nov?' · '+nov:''));DB.mesa=DB.mesa.filter(x=>x.id!==id);log('Retirado (torre liberada)','mesa',r.codigo,nov)}
  else if(quitar){if(r.agenteId)setAgent('mesa',r,null,'',nov);else{r.persona='';r.identificacion='';r.estado='Libre'}if(nov)r.motivo=nov}
  save();closeModal();render();toast('Listo: '+(done.join(', ')||'equipo liberado'));}
async function releaseLaptop(id){const r=find('portatil',id);if(!await ask(`¿Marcar el portátil <b>${esc(r.codigo)}</b> como libre y quitar a <b>${esc(r.persona||'—')}</b> como persona a cargo?`))return;
  const p=r.persona;r.persona='';r.identificacion='';r.estado='Libre';log('Liberado','portatil',r.codigo,'Se quitó a '+(p||'—'));save();closeModal();render();toast('Portátil marcado como libre.')}
function openAssign(tag,tid){const t=DB[tag].find(x=>x.id===tid),k=S[tag].key;
  const opts=[...DB.mesa].sort((a,b)=>String(a.codigo).localeCompare(String(b.codigo),'es',{numeric:true})).map(m=>`<option value="${m.id}">${esc(m.codigo)} · ${esc(m.nom||'')} · ${esc(m.persona||'sin persona')}${hasComp(m,tag)?` (tiene ${tag})`:''}</option>`).join('');
  modal(`Asignar ${tag} ${t[k]}`,`<div class="f"><label>Equipo de mesa destino</label><select id="asgTo">${opts}</select></div><div class="note w" style="margin-top:12px">Si el equipo ya tiene ${tag}, el anterior pasa automáticamente a ${esc(TAG_LABEL[tag])}.</div>`,
    `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doAssign',tag,tid)}>Asignar</button>`,true);}
function doAssign(tag,tid){const t=DB[tag].find(x=>x.id===tid),m=find('mesa',$('#asgTo').value),k=S[tag].key;
  const agM=m.agenteId?findAg(m.agenteId):null;if(agM&&hasComp(m,tag))qActa({tipo:'devolucion',sk:'mesa',eqId:m.id,ag:agM,items:[itemsEq('mesa',m).find(i=>i.comp===tag)].filter(Boolean),motivo:'Reemplazo de '+S[tag].one});
  if(hasComp(m,tag)){const old={id:uid(),fecha:nowLocal(),sede:m.sede||''};CF(tag).forEach(f=>{if(m[f.k])old[f.k]=m[f.k]});old.novedad=`Retirado del equipo ${m.codigo} el ${fmtDT(nowLocal())}`;DB[tag].push(old);log('Liberado a libres',tag,old[k],'Reemplazado en equipo '+m.codigo)}
  CF(tag).forEach(f=>{if(t[f.k])m[f.k]=t[f.k];else delete m[f.k]});
  DB[tag]=DB[tag].filter(x=>x.id!==tid);if(agM)qActa({tipo:'entrega',sk:'mesa',eqId:m.id,ag:agM,items:[itemsEq('mesa',m).find(i=>i.comp===tag)].filter(Boolean),motivo:'Se entrega '+S[tag].one});log('Asignado desde libres',tag,t[k],'Asignado al equipo de mesa '+m.codigo);log('Edición','mesa',m.codigo,`${tag} ${t[k]} asignado`);
  save();closeModal();render();toast(`Asignado al equipo ${m.codigo}.`);}

/* ========= Administrables ========= */
function adminRows(){return allEq().filter(x=>x.r.administrable)}
/* ========= Equipos administrables (red e infraestructura) ========= */
const ADM_T=[['Servidor',5001,'servidor'],['Switch',6001,'red'],['DVR / NVR',7001,'camara'],['Router / Firewall',8001,'red'],['Access Point',9001,'red'],['UPS',4001,'cargador'],['Otro',4501,'otro']];
const ADM_ST=[['Activo','g','#64B450'],['Disponible','s','#3CA0DC'],['En mantenimiento','w','#f0a35a'],['Fuera de servicio','b','#ef7070'],['Dado de baja','m','#5f7884']];
const admBase=t=>(ADM_T.find(x=>x[0]===t)||ADM_T[6])[1];
function admNext(t){const b=admBase(t),used=DB.admin.filter(x=>x.tipo===t).map(x=>parseInt(x.codigo,10)).filter(n=>!isNaN(n));let n=used.length?Math.max(...used)+1:b;while(DB.admin.some(x=>String(x.codigo)===String(n)))n++;return String(n)}
const ipOk=v=>!v||/^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/.test(v);
const AUI2={tipo:'',q:'',sede:'',estado:''};
function admRows(){const q=norm(AUI2.q);return DB.admin.filter(x=>(!AUI2.tipo||x.tipo===AUI2.tipo)&&(!AUI2.sede||(AUI2.sede==='__none'?!x.sede:x.sede===AUI2.sede))&&(!AUI2.estado||x.estado===AUI2.estado)&&(!q||tiene(textoDe(x),q))).sort((a,b)=>String(a.codigo).localeCompare(String(b.codigo),'es',{numeric:true}))}
function vAdmin(){const all=DB.admin.filter(x=>!AUI2.tipo||x.tipo===AUI2.tipo),tot=all.length,c=s=>all.filter(x=>x.estado===s).length;
  const tipoRows=ADM_T.map(([t])=>({label:t,vals:ADM_ST.map(([s])=>DB.admin.filter(x=>x.tipo===t&&x.estado===s).length),act:A('admTipo',t)})).filter(r=>r.vals.some(v=>v));
  const sedes=[...new Set([...DB.lists.sedes,...all.map(x=>x.sede).filter(Boolean)]),'Sin sede'],sedeRows=sedes.map(s=>({label:s,vals:ADM_ST.map(([st])=>all.filter(x=>(s==='Sin sede'?!x.sede:x.sede===s)&&x.estado===st).length),act:A('admSede',s==='Sin sede'?'__none':s)}));
  const ser=ADM_ST.map(([l,,col])=>({name:l,color:col}));
  $('#view').innerHTML=header('Equipos administrables','Equipos de red e infraestructura: servidores, switches, DVR/NVR, routers y firewalls, access points y UPS. El código se asigna solo según el tipo.',
    `<button class="btn" ${A('exportAdmin')}>${ic('xls')} Excel</button><button class="btn" ${A('printAdmin')}>${ic('pdf')} PDF</button><button class="btn pri" ${A('admRegistrar')}>${ic('plus')} Registrar equipo administrable</button>`,
    `<div class="pfilter"><span class="pfl">Tipo</span><div class="pills">${[['','Todos'],...ADM_T.map(t=>[t[0],t[0]])].map(([k,l])=>`<button class="pillbtn ${AUI2.tipo===k?'on':''}" ${A('admTipo',k)}>${AUI2.tipo===k?'✓ ':''}${esc(l)} <small>(${k?DB.admin.filter(x=>x.tipo===k).length:DB.admin.length})</small></button>`).join('')}</div></div>`)+
  `<div class="grid kpis">${[['Registrados',tot,AUI2.tipo?AUI2.tipo:'Equipos administrables','s',''],...ADM_ST.map(([s,cls])=>[s,c(s),`${pct(c(s),tot)}% del total`,cls,s])].map(([l,v,d,cls,f])=>`<div class="card kpi admk ${cls}" ${A('admEstado',f)}><div class="v">${v}</div><div class="l" style="color:#e2edf2;font-size:14px;font-weight:800">${l}</div><div class="d">${esc(d)}</div></div>`).join('')}</div>
  <div class="grid two"><div class="card chartcard"><div class="top"><span class="ttl">Estado por tipo</span></div><p class="csub">Cuántos equipos hay de cada tipo y en qué estado.</p>${legendOf(ser)}${tipoRows.length?hbars(tipoRows,ser):'<div class="empty" style="padding:30px">Aún no hay equipos registrados.</div>'}</div>
   <div class="card chartcard"><div class="top"><span class="ttl">Equipos por sede</span></div><p class="csub">${AUI2.tipo?esc(AUI2.tipo)+' por sede':'Todos los equipos administrables por sede'}, separados por estado.</p>${legendOf(ser)}${hbars(sedeRows,ser)}</div></div>
  <div class="card"><div class="headrow"><span class="htitle" style="font-size:15px">Equipos registrados</span></div>
   <div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="admq" placeholder="Código, marca, modelo, serial, IP, responsable…" value="${esc(AUI2.q)}"></label>
   <label class="fl"><span>Sede</span><select id="admsede">${selOpts('sedes',AUI2.sede,'Todas','Sin sede')}</select></label><label class="fl"><span>Estado</span><select id="admest"><option value="">Todos</option>${ADM_ST.map(([s])=>`<option ${AUI2.estado===s?'selected':''}>${s}</option>`).join('')}</select></label>${btnLimpiar('admin')}</div>
   <div class="countline" id="admcount"></div></div>
  <div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="admw" style="border:0"></div></div>`;
  $('#admq').oninput=e=>{AUI2.q=e.target.value;drawAdm()};$('#admsede').onchange=e=>{AUI2.sede=e.target.value;drawAdm()};$('#admest').onchange=e=>{AUI2.estado=e.target.value;drawAdm()};drawAdm()}
function drawAdm(){const rows=admRows();$('#admcount').textContent=`${rows.length} equipo(s) con estos filtros (de ${DB.admin.length}).`;
  $('#admw').innerHTML=rows.length?`<table class="t"><thead><tr><th>Código</th><th>Tipo</th><th>Marca</th><th>Modelo</th><th>Serial</th><th>Dirección IP</th><th>Sede</th><th>Responsable</th><th>Estado</th><th>Observaciones</th><th class="act">Acciones</th></tr></thead><tbody>${rows.map(x=>{const st=ADM_ST.find(s=>s[0]===x.estado)||ADM_ST[0];
    return `<tr data-id="${x.id}"><td class="code">${esc(x.codigo)}</td><td>${esc(x.tipo)}</td><td>${esc(x.marca||'')}</td><td>${esc(x.modelo||'')}</td><td>${esc(x.serial||'')}</td><td style="font-family:ui-monospace,Consolas,monospace">${esc(x.ip||'')}</td><td>${esc(x.sede||'')}</td><td>${esc(x.responsable||'')}</td><td><span class="pill ${st[1]}">${esc(x.estado)}</span></td><td title="${esc(x.obs||'')}">${esc(x.obs||'')}</td>
     <td class="act"><span style="display:inline-flex;gap:6px">${admActs(x)}<button class="btn sm" ${A('admEstadoEq',x.id)}>Estado</button><button class="btn sm ghost" ${A('openAdmForm',x.id)}>Editar</button><button class="btn sm danger" ${A('delAdm',x.id)}>✕</button></span></td></tr>`}).join('')}</tbody></table>`
   :`<div class="empty">${DB.admin.length?'Ningún equipo coincide con los filtros.':'Aún no hay equipos administrables. Regístralos con “Registrar equipo administrable”.'}</div>`;
  $$('#admw tbody tr').forEach(tr=>tr.onclick=e=>{if(e.target.closest('[data-act]'))return;openAdmForm(tr.dataset.id)})}
const admGo=()=>CUR==='admin'?vAdmin():go('admin');const admPon=(k,v)=>{if(CUR!=='admin')sinFiltros('admin');AUI2[k]=v||'';admGo()},admTipo=t=>admPon('tipo',t),admSede=s=>admPon('sede',s),admEstado=s=>admPon('estado',s);
function admRegistrar(){go('ingreso');openAdmForm()}
function openAdmForm(id){const x=id?DB.admin.find(a=>a.id===id):{tipo:AUI2.tipo||'Servidor',estado:'Disponible',sede:DB.lists.sedes[0]||''};
  if(!id&&CUR!=='ingreso'){admRegistrar();return}
  const sel=(idd,list,v)=>`<select id="${idd}">${list.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`;
  modal(id?`Editar equipo administrable ${x.codigo}`:'Registrar equipo administrable',`<div class="fg">
    <div class="f req"><label>Tipo</label>${sel('adTipo',ADM_T.map(t=>t[0]),x.tipo)}</div><div class="f"><label>Código</label><input id="adCod" value="${esc(id?x.codigo:admNext(x.tipo))}" readonly title="Lo pone el sistema, no se puede escribir"><small class="cod-nota">${id?'No cambia al editar':'Lo pone el sistema al guardar'}</small></div>
    <div class="f"><label>Marca</label><input id="adMarca" value="${esc(x.marca||'')}" placeholder="Ej.: Ubiquiti" list="dlAdMarca"><datalist id="dlAdMarca">${[...new Set(DB.admin.map(a=>a.marca).filter(Boolean))].map(m=>`<option value="${esc(m)}">`).join('')}</datalist></div>
    <div class="f"><label>Modelo</label><input id="adModelo" value="${esc(x.modelo||'')}" placeholder="Ej.: USW-24"></div><div class="f"><label>Serial</label><input id="adSerial" value="${esc(x.serial||'')}"></div>
    <div class="f"><label>Dirección IP</label><input id="adIp" value="${esc(x.ip||'')}" placeholder="192.168.1.10" inputmode="decimal"></div>
    <div class="f"><label>Sede</label>${sel('adSede',['',...DB.lists.sedes],x.sede||'')}</div><div class="f"><label>Ubicación</label><input id="adUbic" value="${esc(x.ubic||'')}" placeholder="Ej.: Rack principal, piso 2"></div>
    <div class="f"><label>Responsable</label><input id="adResp" value="${esc(x.responsable||'')}"></div><div class="f"><label>Estado</label>${id?`<input value="${esc(x.estado)}" disabled><small style="color:var(--muted)">Se cambia con el botón Estado</small><input type="hidden" id="adEst" value="${esc(x.estado)}">`:sel('adEst',['Disponible','Activo'],x.estado)+'<small style="color:var(--muted)">Disponible: queda en Libres · Activo: ya está instalado</small>'}</div>
    <div class="f"><label>Propietario / proveedor</label>${sel('i_propiedad',DB.lists.propiedades.includes(x.propiedad||'InConexion')?DB.lists.propiedades:[...DB.lists.propiedades,x.propiedad],x.propiedad||'InConexion')}</div><div class="f"><label>Precio</label><input type="number" min="0" step="1" id="adPrecio" value="${esc(x.precio??'')}"></div><div class="f"><label>Precio de renta mensual</label><input type="number" min="0" step="1" id="i_renta" value="${esc(x.renta??'')}"></div>
    <div class="f wide"><label>Observaciones</label><textarea id="adObs" rows="2">${esc(x.obs||'')}</textarea></div></div>
    <p style="color:var(--muted);font-size:12.5px;margin:10px 0 0">${INV_COD.textoAdm()}</p>`,
   `${id?`<div class="left"><button class="btn danger" ${A('delAdm',id)}>Eliminar</button></div>`:''}<button class="btn ghost" ${A('closeModal')}>Cancelar</button>${id?'':`<button class="btn" ${A('saveAdm','','again')}>Guardar y registrar otro</button>`}<button class="btn pri" ${A('saveAdm',id||'')}>${id?'Guardar':'Registrar equipo'}</button>`);
  $$('#mbody .f').forEach(f=>{if(!f.querySelector('[readonly],[disabled]'))f.classList.add('req')});
  rentaToggle();$('#i_propiedad').addEventListener('change',rentaToggle);
  if(!id)$('#adTipo').onchange=e=>{$('#adCod').value=admNext(e.target.value)}}
async function saveAdm(id,again){if(!reqCheck($('#mbody')))return;const v=k=>$('#'+k).value.trim(),ip=v('adIp');
  if(!ipOk(ip)){toast('La dirección IP no es válida. Ejemplo: 192.168.1.10',true);$('#adIp').focus();return}
  const nid=id||uid(),tenia=id&&DB.admin.find(a=>a.id===id).codigo||'',codigo=await INV_COD.codigo('admin',id,nid,v('adTipo'));if(codigo===null)return;/* SinCo: lo pone el servidor; si es alquilado, el que ya trae el equipo */
  const dupIp=ip&&DB.admin.find(a=>a.ip===ip&&a.id!==id);if(dupIp&&!await ask(`La IP <b>${esc(ip)}</b> ya está registrada en ${esc(dupIp.tipo)} ${esc(dupIp.codigo)}. ¿Guardar de todas formas?`,'Guardar igual'))return;
  const data={tipo:v('adTipo'),codigo,marca:v('adMarca').toUpperCase(),modelo:v('adModelo'),serial:v('adSerial'),ip,sede:v('adSede'),ubic:v('adUbic'),responsable:v('adResp'),estado:v('adEst'),obs:v('adObs'),propiedad:v('i_propiedad'),precio:esRenta(v('i_propiedad'))?'':numV(v('adPrecio')),renta:esRenta(v('i_propiedad'))?numV(v('i_renta')):''};
  if(id){const x=DB.admin.find(a=>a.id===id),ch=Object.keys(data).filter(k=>String(x[k]||'')!==String(data[k]||'')).map(k=>`${k}: “${x[k]||''}” → “${data[k]}”`);Object.assign(x,data);if(ch.length)log('Edición','',codigo,`Administrable ${data.tipo} · ${ch.join('; ')}`)}
  else{DB.admin.push({id:nid,fecha:nowLocal(),...data});log('Registro nuevo','administrable',codigo,`${data.tipo} ${[data.marca,data.modelo].filter(Boolean).join(' ')}${ip?' · IP '+ip:''}${data.sede?' · '+data.sede:''}`)}
  save();const otro=codigo!==tenia;if(otro&&!await INV_COD.guardado())return;const cod=INV_COD.ver(DB.admin.find(a=>a.id===nid)?.codigo);toast(id?'Guardado correctamente.'+(otro?` Código nuevo: ${cod}.`:''):`${data.tipo} ${cod} registrado en Equipos administrables.`);closeModal();render();if(again==='again')openAdmForm()}
function admEstadoEq(id,pre){const x=DB.admin.find(a=>a.id===id),opts=ADM_ST.filter(s=>s[0]!==x.estado);pre=pre&&opts.some(o=>o[0]===pre)?pre:opts[0][0];
  const desc={'Disponible':'En bodega, listo para instalar (aparece en Libres).','Activo':'Instalado y funcionando en la red.','En mantenimiento':'En revisión o reparación (aparece en En reparación y crea acta).','Fuera de servicio':'Dañado, no funciona (aparece en Malos y crea acta).','Dado de baja':'Sale de uso definitivamente (crea acta de baja).'};
  modal(`Estado · ${x.tipo} ${x.codigo}`,`<div class="note">Estado actual: <span class="pill ${(ADM_ST.find(s=>s[0]===x.estado)||ADM_ST[0])[1]}">${esc(x.estado)}</span></div><div style="margin-bottom:12px">${opts.map(([s,cls])=>`<label class="opt"><input type="radio" name="adst" value="${s}" ${s===pre?'checked':''}><span><span class="pill ${cls}">${s}</span> <small style="display:inline;margin-left:6px">${desc[s]||''}</small></span></label>`).join('')}</div>
   <div class="fg"><div class="f wide"><label id="adstL">Motivo / observación</label><input id="adstObs" placeholder="Ej.: actualización de firmware, falla de puerto, no enciende…"></div><div class="f" id="adstTecW"><label>Técnico o proveedor</label><input id="adstTec" value="${esc(x.tecnico||'')}"></div></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doAdmEstado',id)}>Guardar estado</button>`,true);
  const upd=()=>{const v=$('input[name=adst]:checked').value;$('#adstTecW').style.display=v==='En mantenimiento'?'':'none';$('#adstL').textContent=['En mantenimiento','Fuera de servicio','Dado de baja'].includes(v)?'Motivo / diagnóstico *':'Observación (opcional)'};$$('input[name=adst]').forEach(r=>r.onchange=upd);upd()}
function itemAdm(x){return {key:`${x.id}:adm`,sk:'admin',eqId:x.id,comp:'equipo',elem:x.tipo,eqCode:x.codigo,codigo:x.codigo,desc:[x.marca,x.modelo,x.ip?'IP '+x.ip:'',x.ubic].filter(Boolean).join(' · '),serial:x.serial||''}}
function doAdmEstado(id){const x=DB.admin.find(a=>a.id===id),nv=$('input[name=adst]:checked').value,o=$('#adstObs').value.trim(),tec=$('#adstTec').value.trim(),prev=x.estado;
  if(['En mantenimiento','Fuera de servicio','Dado de baja'].includes(nv)&&!o){toast('Escribe el motivo o diagnóstico.',true);$('#adstObs').focus();return}
  const tipoA={'En mantenimiento':'reparacion','Fuera de servicio':'malo','Dado de baja':'baja'}[nv]||(['En mantenimiento','Fuera de servicio'].includes(prev)?'retorno':'');
  if(tipoA)qActa({tipo:tipoA,sk:'admin',eqId:x.id,ag:null,items:[itemAdm(x)],motivo:o||`${prev} → ${nv}`,tecnico:nv==='En mantenimiento'?tec:(x.tecnico||''),sede:x.sede});
  x.estado=nv;x.fechaestado=nowLocal();if(o)x.obs=o;if(nv==='En mantenimiento')x.tecnico=tec;
  log('Cambio de estado','administrable',x.codigo,`${x.tipo}: ${prev} → ${nv}${o?' · '+o:''}${tec&&nv==='En mantenimiento'?' · Técnico: '+tec:''}`);save();closeModal();render();toast(`${x.tipo} ${x.codigo}: ${nv}.`)}
/* acciones rápidas según el estado (lista de administrables y ciclo) */
function admActs(x){const b=(l,to,cls)=>`<button class="btn sm ${cls||''}" ${A('admEstadoEq',x.id,to)}>${l}</button>`;
  return x.estado==='Disponible'?b('Poner en funcionamiento','Activo','pri'):x.estado==='Activo'?b('A mantenimiento','En mantenimiento'):x.estado==='En mantenimiento'?b('Reparado','Activo','pri'):x.estado==='Fuera de servicio'?b('A mantenimiento','En mantenimiento'):''}
const admCat=x=>({'Disponible':'libre','Activo':'uso','En mantenimiento':'rep','Fuera de servicio':'malo','Dado de baja':'baja'})[x.estado]||'uso';
async function delAdm(id){const x=DB.admin.find(a=>a.id===id);if(!await ask(`¿Eliminar ${esc(x.tipo)} <b>${esc(x.codigo)}</b>? Esta acción no se puede deshacer.`,'Eliminar',true))return;
  DB.admin=DB.admin.filter(a=>a.id!==id);log('Eliminación','administrable',x.codigo,x.tipo);save();closeModal();render()}
function admData(rows){return rows.map(x=>({'Código':x.codigo,'Tipo':x.tipo,'Propietario / proveedor':x.propiedad||'InConexion','Marca':x.marca||'','Modelo':x.modelo||'','Serial':x.serial||'','Dirección IP':x.ip||'','Sede':x.sede||'','Ubicación':x.ubic||'','Responsable':x.responsable||'','Estado':x.estado,'Observaciones':x.obs||'','Fecha de registro':fmtDT(x.fecha)}))}
function adminSheet(L=DB.admin){return XLSX.utils.json_to_sheet(admData(L),{header:['Código','Tipo','Propietario / proveedor','Marca','Modelo','Serial','Dirección IP','Sede','Ubicación','Responsable','Estado','Observaciones','Fecha de registro']})}
function exportAdmin(){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,adminSheet(admRows()),'Equipos Administrables');writeWB(wb,`Equipos_administrables_${today()}.xlsx`)}
function printAdmin(){const d=admData(admRows()),h=['Código','Tipo','Marca','Modelo','Serial','Dirección IP','Sede','Responsable','Estado','Observaciones'];
  $('#print').innerHTML=`<div class="ph"><div><h1>Equipos administrables${AUI2.tipo?' · '+esc(AUI2.tipo):''}</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">${d.length} equipos<br>${esc(fmtDT(nowLocal()))}</div></div><table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${d.map(o=>`<tr>${h.map(x=>`<td>${esc(o[x])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;doPrint(true)}
function importAdmRows(rows,mode){let n=0;const g=(o,...ks)=>{for(const k of ks){if(o[k]!=null&&o[k]!=='')return String(clean(o[k]))}return ''};
  for(const raw of rows){const o={};for(const [h,v] of Object.entries(raw))o[norm(h)]=v;const tipo0=g(o,'tipo');if(!tipo0&&!g(o,'codigo','marca','serial'))continue;
    const tipo=(ADM_T.find(t=>norm(t[0])===norm(tipo0)||norm(t[0]).replace(/ /g,'')===norm(tipo0).replace(/ /g,''))||ADM_T[6])[0];
    const data={tipo,codigo:g(o,'codigo')||admNext(tipo),marca:g(o,'marca').toUpperCase(),modelo:g(o,'modelo'),serial:g(o,'serial'),ip:g(o,'direccion ip','ip'),sede:g(o,'sede'),ubic:g(o,'ubicacion'),responsable:g(o,'responsable'),estado:(ADM_ST.find(s=>norm(s[0])===norm(g(o,'estado')))||ADM_ST[0])[0],obs:g(o,'observaciones','obs')};
    const ex=mode==='merge'&&DB.admin.find(a=>a.codigo===data.codigo);if(ex)Object.assign(ex,data);else DB.admin.push({id:uid(),fecha:nowLocal(),...data});n++}
  return n}


/* ========= Historial ========= */
let LOGQ='';
const logRows=()=>{const q=norm(LOGQ);return DB.log.filter(l=>!q||tiene(textoDe(l),q))};/* SinCo (revisión 23/12/2026) */
function vLog(){$('#view').innerHTML=header('Historial de movimientos','Registro de altas, cambios, liberaciones, asignaciones y eliminaciones.',`<button class="btn" ${A('exportLog')}>${ic('xls')} Excel</button>`,
  `<div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="lq" placeholder="Código, acción, usuario…" value="${esc(LOGQ)}"></label></div><div class="countline" id="lc"></div>`)+`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="lw" style="border:0"></div></div>`;
  const draw=()=>{const L=logRows(),rows=L.slice(0,1000);$('#lc').textContent=`${L.length} movimiento(s)`+(L.length>1000?' (se ven los primeros 1000; el Excel los trae todos)':'');
    $('#lw').innerHTML=rows.length?`<table class="t"><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Tipo</th><th>Código</th><th>Detalle</th></tr></thead><tbody>${rows.map(l=>`<tr style="cursor:default"><td>${esc(fmtDT(l.ts))}</td><td>${esc(l.usuario)}</td><td>${esc(l.accion)}</td><td>${esc(l.tipo)}</td><td class="code">${esc(l.codigo)}</td><td style="white-space:normal;max-width:520px">${esc(l.detalle)}</td></tr>`).join('')}</tbody></table>`:'<div class="empty">Sin movimientos.</div>'};
  $('#lq').oninput=e=>{LOGQ=e.target.value;draw()};draw();}

/* ========= Ajustes ========= */
function vSettings(){
  const L=(k,t,d)=>`<div class="card"><h3>${t}</h3><p>${d}</p><textarea data-list="${k}">${esc(DB.lists[k].join('\n'))}</textarea></div>`;
  let size=0;try{size=(INV_STORE.getItem(LS)||'').length}catch(e){}
  $('#view').innerHTML=header('Ajustes y datos','Listas desplegables, importación y exportación de Excel y copias de seguridad.','')+`<div class="grid set">
   <div class="card"><h3>Usuario</h3><p>Nombre que queda registrado en el historial de movimientos.</p><div class="f"><input id="usr" value="${esc(DB.user)}" placeholder="Ej.: Sistemas - Juan Pérez"></div></div>
   <div class="card"><h3>Copia de seguridad</h3><p>Los datos se guardan en SinCo (${(size/1024).toFixed(0)} KB), para todas las personas de Sistemas. Descarga una copia cuando quieras y restáurala si la necesitas.</p><div class="btns"><button class="btn pri" ${A('backupJSON')}>Descargar copia (.json)</button><button class="btn" ${A('pickFile','fileJson')}>Restaurar copia</button></div><p style="margin-top:12px">Última copia: <b style="color:#fff">${DB.lastBackup?esc(fmtDT(DB.lastBackup)):'nunca'}</b></p></div>
   <div class="card"><h3>Excel</h3><p>Exporta todo el inventario con la estructura de la plantilla, o importa un archivo con las mismas hojas.</p><div class="btns"><button class="btn pri" ${A('exportAll')}>${ic('xls')} Exportar inventario</button></div>
     <div class="f" style="margin-top:14px"><label>Al importar</label><select id="impMode"><option value="agregar">Agregar: cada fila es un activo nuevo</option><option value="merge">Combinar: actualizar por código y agregar nuevos</option><option value="replace">Reemplazar todo el inventario</option></select></div>
     <div class="btns" style="margin-top:10px"><button class="btn" ${A('invPlantilla')}>Descargar plantilla</button><button class="btn pri" ${A('pickFile','fileXlsx')}>Importar Excel</button></div></div>
   ${L('sedes','Sedes','Una por línea. Se usan en los desplegables de sede.')}
   ${L('operaciones','Departamentos / operaciones','Una por línea.')}
   ${L('estados','Estados','Una por línea. “Asignado” y “Libre” se usan en el panel.')}
   ${L('propiedades','Propietarios / proveedores','Una por línea (p. ej. InConexion, Alcom). Si se elige uno diferente a InConexion, el formulario pide el precio de renta y el código que ya trae el equipo.')}
   <div class="card"><h3>Zona de cuidado</h3><p>Restaurar vuelve a cargar los datos originales de la plantilla de Excel; borrar deja el inventario vacío. Ambas reemplazan los datos actuales.</p><div class="btns"><button class="btn danger" ${A('resetSeed')}>Restaurar datos de la plantilla</button><button class="btn danger" ${A('wipe')}>Borrar todo</button></div></div>
  </div>`;
  $('#usr').onchange=e=>{DB.user=e.target.value.trim();save();drawNav();toast('Usuario guardado.')};
  $$('[data-list]').forEach(t=>t.onchange=()=>{const v=t.value.split('\n').map(x=>x.trim()).filter(Boolean);if(!v.length){toast('La lista no puede quedar vacía.',true);return}DB.lists[t.dataset.list]=[...new Set(v)];save();toast('Lista actualizada.')});}
function pickFile(id){$('#'+id).click()}
async function backupJSON(){DB.lastBackup=nowLocal();save();const files={};for(const id of new Set(DB.firmas.map(f=>f.fileId))){try{const b=await IDB.get(id);if(b)files[id]=await blobToData(b)}catch(e){}}
  download(`Inventario_respaldo_${today()}.json`,new Blob([JSON.stringify({...DB,_files:files},null,1)],{type:'application/json'}));render();toast(`Copia descargada${Object.keys(files).length?` con ${Object.keys(files).length} acta(s) firmada(s)`:''}.`)}
$('#fileJson').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const d=JSON.parse(await f.text());if(!d||!(Array.isArray(d.mesa)||Array.isArray(d.torre)))throw new Error('El archivo no es una copia de este inventario.');SINCO_INV.revisarCopia(d);/* SinCo */
  if(!await ask(`Se reemplazarán los datos actuales por la copia <b>${esc(f.name)}</b> (${(d.torre||d.mesa||[]).length} torres, ${(d.portatil||[]).length} portátiles). ¿Continuar?`,'Restaurar',true))return;
  if(!await ask(SINCO_INV.CONFIRMAR.copia,'Sí, restaurar',true))return;/* SinCo */
  const files=d._files||{};delete d._files;DB=Object.assign(blankDB(),d);migrateV2();syncAgents();applyCustom();INV_COD.marcar();for(const [id,data] of Object.entries(files)){try{await IDB.put(id,await dataToBlob(data))}catch(e){}}log('Restauración de copia','','',f.name);save();if(!await INV_COD.guardado(true))return;render();toast('Copia restaurada.')}catch(err){toast('No se pudo restaurar: '+err.message,true)}};
$('#fileXlsx').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const wb=XLSX.read(await f.arrayBuffer(),{cellDates:true});const sheets={};wb.SheetNames.forEach(n=>sheets[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{defval:'',raw:true}));
    const mode=$('#impMode')?.value||'agregar';
    if(mode==='replace'&&!await ask('Se reemplazará todo el inventario actual por el contenido del Excel. ¿Continuar?','Reemplazar',true))return;
    if(mode==='replace'&&!await ask(SINCO_INV.CONFIRMAR.excel,'Sí, reemplazar todo',true))return;/* SinCo */
    await INV_COD.cargar(f.name,sheets,mode);/* SinCo: vista previa, códigos por rango y reversible */
  }catch(err){toast('No se pudo leer el Excel: '+err.message,true)}};
async function resetSeed(){if(!await ask('Se reemplazarán todos los datos actuales por los de la plantilla original. ¿Continuar?','Restaurar',true))return;if(!await ask(SINCO_INV.CONFIRMAR.plantilla,'Sí, restaurar',true))return;/* SinCo */const u=DB.user,lb=DB.lastBackup,tp=DB.tipos,ex=DB.extra,ls=DB.lists,bm=DB.baseMods;seedDB();Object.assign(DB,{user:u,lastBackup:lb,tipos:tp,extra:ex,baseMods:bm});Object.keys(ls).forEach(k=>{if(k.startsWith('opt_'))DB.lists[k]=ls[k]});tp.forEach(t=>DB[t.key]=[]);applyCustom();save();render();toast('Datos de la plantilla restaurados.')}
async function wipe(){if(!await ask('Se borrará <b>todo</b> el inventario y el historial. Descarga una copia antes si la necesitas. ¿Continuar?','Borrar todo',true))return;const u=DB.user,Ls=DB.lists,tp=DB.tipos,ex=DB.extra,bm=DB.baseMods,lb=DB.lastBackup;DB=blankDB();Object.assign(DB,{user:u,lastBackup:lb,lists:Ls,tipos:tp,extra:ex,baseMods:bm});tp.forEach(t=>DB[t.key]=[]);applyCustom();log('Inventario borrado','','','');save();render();toast('Inventario vacío.')}

/* ========= Exportación ========= */
function rowsFor(sk,list,L=S[sk].fields){return list.map(r=>{const o={};L.forEach(f=>{let v=r[f.k]??'';if(f.t==='chk')v=v?'Sí':'';if(f.t==='datetime'||f.t==='date')v=fmtDT(v);o[exportName(f)]=v});return o})}
function sheetOf(sk,list){const L=S[sk].fields.filter(f=>!f.antes||list.some(r=>conDato(f,r))),ws=XLSX.utils.json_to_sheet(rowsFor(sk,list,L),{header:L.map(exportName)});ws['!cols']=L.map(f=>({wch:Math.max(10,Math.min(32,exportName(f).length+4))}));ws['!autofilter']={ref:ws['!ref']||'A1'};return ws}
function logSheet(L=DB.log){return XLSX.utils.json_to_sheet(L.map(l=>({fecha:fmtDT(l.ts),usuario:l.usuario,accion:l.accion,tipo:l.tipo,codigo:l.codigo,detalle:l.detalle})),{header:['fecha','usuario','accion','tipo','codigo','detalle']})}
function writeWB(wb,name){try{const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});download(name,new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));toast('Excel exportado.')}catch(e){toast('No se pudo exportar: '+e.message,true)}}
function exportAll(){const wb=XLSX.utils.book_new();KINDS.forEach(k=>XLSX.utils.book_append_sheet(wb,sheetOf(k,DB[k]),S[k].sheet));XLSX.utils.book_append_sheet(wb,agSheet(),'Agentes');XLSX.utils.book_append_sheet(wb,asigSheet(),'Asignaciones');XLSX.utils.book_append_sheet(wb,adminSheet(),'Equipos Administrables');XLSX.utils.book_append_sheet(wb,logSheet(),'Historial');writeWB(wb,`Inventario_Activos_Tecnologicos_${today()}.xlsx`)}
function exportView(sk){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,sheetOf(sk,filterRows(sk)),S[sk].sheet.slice(0,31));writeWB(wb,`${S[sk].label.replace(/\s+/g,'_')}_${today()}.xlsx`)}
function exportLog(){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,logSheet(logRows()),'Historial');writeWB(wb,`Historial_inventario_${today()}.xlsx`)}
function doPrint(landscape){let st=$('#pgsize');if(!st){st=document.createElement('style');st.id='pgsize';document.head.appendChild(st)}st.textContent=`@media print{@page{size:${landscape?'landscape':'portrait'}}}`;
  setTimeout(()=>{try{window.print()}catch(e){toast('La impresión está bloqueada aquí. Abre el archivo directamente en Chrome o Edge.',true)}},60)}
function printList(sk){const s={...S[sk],cols:S[sk].cols.filter(c=>c[0]!=='_asig')},rows=filterRows(sk);
  $('#print').innerHTML=`<div class="ph"><div><h1>${esc(s.label)}</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">${rows.length} registros<br>${esc(fmtDT(nowLocal()))}</div></div>
  <table><thead><tr>${s.cols.map(([,l])=>`<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${s.cols.map(([k])=>`<td>${esc(verCampo(sk,k,r))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  doPrint(true)}
function printFicha(sk,id){const s=S[sk],r=find(sk,id);
  const groups=s.groups.map(([g,fs])=>{const cells=fs.filter(f=>f.t!=='chk'&&conDato(f,r)).map(f=>{let v=r[f.k]??'';if(f.t==='datetime'||f.t==='date')v=fmtDT(v);if(f.t==='num'&&!f.custom)v=money(v);return `<td class="k">${esc(f.l)}</td><td>${esc(v)}</td>`});
    const rows=[];for(let i=0;i<cells.length;i+=2)rows.push(`<tr>${cells[i]}${cells[i+1]||'<td class="k"></td><td></td>'}</tr>`);return `<table class="fic"><tr><th colspan="4">${esc(g)}</th></tr>${rows.join('')}</table>`}).join('');
  $('#print').innerHTML=`<div class="ph"><div><h1>Ficha y acta de entrega de ${esc(s.one)}</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">Código <b style="font-size:16px">${esc(r[s.key])}</b><br>Impreso: ${esc(fmtDT(nowLocal()))}</div></div>${groups}
  <p style="margin-top:14px">Quien recibe declara que el equipo y sus componentes se entregan en buen estado y se compromete a su cuidado y uso adecuado para las labores asignadas.</p>
  <div class="sign"><div>Entrega (Tecnología)<br>Nombre:<br>Fecha:</div><div>Recibe (agente): ${esc(r.persona||'')}<br>C.C.: ${esc(r.identificacion||'')}<br>Fecha:</div></div>`;
  doPrint(false)}

/* ========= Agentes ========= */
const realV=v=>v!=null&&v!==''&&v!=='N/A'&&v!=='PENDIENTE';
const findAg=id=>DB.agentes.find(a=>a.id===id);
const agByCed=c=>c?DB.agentes.find(a=>a.cedula===c):null;
const agByName=n=>n?DB.agentes.find(a=>norm(a.nombre)===norm(n)):null;
const cleanCed=c=>String(c||'').replace(/[.\s,]/g,'').trim();
const agLabel=a=>`${a.nombre||'(sin nombre)'} · CC ${a.cedula||'sin cédula'}`;
function equiposDe(aid){return allEq().filter(x=>x.r.agenteId===aid)}
function openAsig(sk,rec,a,fecha,obs){DB.asig.unshift({id:uid(),sk,equipoId:rec.id,codigo:rec[S[sk].key]||rec.codigo,equipo:[rec.marcat||rec.marcap,rec.modelot||rec.modelop].filter(Boolean).join(' '),agenteId:a.id,nombre:a.nombre,cedula:a.cedula,desde:fecha||nowLocal(),hasta:'',obs:obs||'',obsDev:''})}
function closeAsig(rec,obs){DB.asig.filter(x=>x.equipoId===rec.id&&!x.hasta).forEach(x=>{x.hasta=nowLocal();x.obsDev=obs||''})}
/* asigna (o quita con a=null) un agente a un equipo y deja historial */
function setAgent(sk,rec,a,fecha,obs){const prev=rec.agenteId?findAg(rec.agenteId):null;
  if(prev&&(!a||a.id!==prev.id)){qActa({tipo:'devolucion',sk,eqId:rec.id,ag:prev,items:itemsEq(sk,rec),motivo:obs});closeAsig(rec,obs);log('Devolución de equipo',sk,title(sk,rec),`${agLabel(prev)}${obs?' · '+obs:''}`)}
  if(a&&(!prev||a.id!==prev.id)){rec.agenteId=a.id;rec.persona=a.nombre;rec.identificacion=a.cedula;rec.estado='Asignado';rec.fechaasig=fecha||nowLocal();
    if(!rec.operacion&&a.operacion)rec.operacion=a.operacion;if(!rec.sede&&a.sede)rec.sede=a.sede;
    openAsig(sk,rec,a,rec.fechaasig,obs);qActa({tipo:'entrega',sk,eqId:rec.id,ag:a,items:itemsEq(sk,rec),motivo:obs});log('Asignación a agente',sk,title(sk,rec),`${agLabel(a)}${obs?' · '+obs:''}`)}
  if(a){rec.persona=a.nombre;rec.identificacion=a.cedula}
  if(!a){delete rec.agenteId;rec.persona='';rec.identificacion='';rec.fechaasig='';if(rec.estado==='Asignado')rec.estado='Libre'}}
/* busca o prepara un agente a partir de nombre/cédula; devuelve {a} o {nuevo} o {err} */
function resolveAgent(nombre,cedula,extra={}){nombre=String(nombre||'').trim();cedula=cleanCed(cedula);
  if(!nombre&&!cedula)return {none:true};
  if(cedula&&!/^[0-9A-Za-z]{5,15}$/.test(cedula))return {err:'La cédula debe tener entre 5 y 15 dígitos, sin puntos ni espacios.'};
  let a=agByCed(cedula);
  if(!a&&!cedula)a=agByName(nombre);
  if(!a&&cedula){const byN=agByName(nombre);if(byN&&!byN.cedula)a=byN;}
  if(a)return {a,fill:{nombre,cedula}};
  if(!nombre||!cedula)return {err:'Para registrar un agente nuevo escribe su nombre completo y su cédula.'};
  return {nuevo:{id:uid(),nombre,cedula,operacion:extra.operacion||'',sede:extra.sede||'',cargo:'Agente',telefono:'',estado:'Activo',notas:'',creado:nowLocal()}};}
function commitAgent(res){if(res.nuevo){DB.agentes.push(res.nuevo);log('Agente nuevo','agente',res.nuevo.cedula,res.nuevo.nombre);return res.nuevo}
  const a=res.a;if(res.fill){if(!a.cedula&&res.fill.cedula)a.cedula=res.fill.cedula;if(!a.nombre&&res.fill.nombre)a.nombre=res.fill.nombre}return a}
/* crea agentes a partir de los equipos que ya tienen persona/cédula y los enlaza */
function syncAgents(){if(!DB.agentes)DB.agentes=[];if(!DB.asig)DB.asig=[];
  Object.keys(S).forEach(sk=>(DB[sk]||[]).forEach(r=>{if(!r.propiedad)r.propiedad='InConexion'}));(DB.admin||[]).forEach(x=>{if(!x.propiedad)x.propiedad='InConexion'});
  for(const sk of EQK)for(const rec of DB[sk]){
    const nombre=realV(rec.persona)?rec.persona:'',ced=realV(rec.identificacion)?cleanCed(rec.identificacion):'';
    let a=rec.agenteId?findAg(rec.agenteId):null;
    if(a&&((ced&&a.cedula===ced)||(!ced&&norm(a.nombre)===norm(nombre)))){rec.persona=a.nombre||nombre;rec.identificacion=a.cedula||ced;continue}
    delete rec.agenteId;if(!nombre&&!ced)continue;
    a=(ced&&agByCed(ced))||(!ced&&agByName(nombre))||(ced&&agByName(nombre)&&!agByName(nombre).cedula&&agByName(nombre));
    if(!a){a={id:uid(),nombre,cedula:ced,operacion:rec.operacion||'',sede:rec.sede||'',cargo:'Agente',telefono:'',estado:'Activo',notas:'',creado:nowLocal()};DB.agentes.push(a)}
    if(!a.cedula&&ced)a.cedula=ced;if(!a.nombre&&nombre)a.nombre=nombre;
    rec.agenteId=a.id;rec.persona=a.nombre;rec.identificacion=a.cedula;rec.estado=rec.estado==='Libre'?'Asignado':rec.estado;
    if(!DB.asig.some(x=>x.equipoId===rec.id&&!x.hasta))openAsig(sk,rec,a,rec.fechaasig||rec.fecha||'','Asignación registrada en la plantilla')}}

const AUI={q:'',operacion:'',sede:'',estado:'',eq:'',sort:'nombre',dir:1};
function agRows(){const q=norm(AUI.q);let rows=DB.agentes.filter(a=>{const n=equiposDe(a.id).length;
  if(AUI.operacion&&a.operacion!==AUI.operacion)return false;if(AUI.sede&&a.sede!==AUI.sede)return false;if(AUI.estado&&a.estado!==AUI.estado)return false;
  if(AUI.eq==='con'&&!n)return false;if(AUI.eq==='sin'&&n)return false;if(AUI.eq==='falta'&&a.nombre&&a.cedula)return false;
  if(q&&!norm([a.nombre,a.cedula,a.operacion,a.sede,a.cargo,a.telefono,...equiposDe(a.id).map(x=>title(x.sk,x.r))].join(' ')).includes(q))return false;return true});
  const k=AUI.sort;rows.sort((x,y)=>(k==='n'?equiposDe(x.id).length-equiposDe(y.id).length:String(x[k]||'').localeCompare(String(y[k]||''),'es',{numeric:true}))*AUI.dir);return rows}
function vAgentes(){const sel=(k,list,all)=>`<select data-af="${k}"><option value="">${all}</option>${list.map(v=>`<option ${AUI[k]===v?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
  $('#view').innerHTML=header('Agentes','Directorio de agentes con nombre y cédula. Cada elemento (torre, monitor, portátil, diadema…) se asigna a un agente y queda el historial de entregas y devoluciones.',
    `<button class="btn" ${A('exportAgentes')}>${ic('xls')} Excel</button><button class="btn" ${A('printAgentes')}>${ic('pdf')} PDF</button><button class="btn pri" ${A('openAgForm')}>${ic('plus')} Nuevo agente</button>`,
    `<div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="aq" placeholder="Nombre, cédula, código de equipo…" value="${esc(AUI.q)}"></label>
     <label class="fl"><span>Operación</span>${sel('operacion',DB.lists.operaciones,'Todas')}</label><label class="fl"><span>Sede</span>${sel('sede',DB.lists.sedes,'Todas')}</label>
     <label class="fl"><span>Estado</span>${sel('estado',['Activo','Retirado'],'Todos')}</label>
     <label class="fl"><span>Equipos</span><select data-af="eq"><option value="">Todos</option><option value="con" ${AUI.eq==='con'?'selected':''}>Con equipo asignado</option><option value="sin" ${AUI.eq==='sin'?'selected':''}>Sin equipo</option><option value="falta" ${AUI.eq==='falta'?'selected':''}>Falta nombre o cédula</option></select></label></div>
     <div class="countline" id="acount"></div>`)+`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="aw" style="border:0"></div></div>`;
  $('#aq').oninput=e=>{AUI.q=e.target.value;drawAg()};$$('[data-af]').forEach(el=>el.onchange=()=>{AUI[el.dataset.af]=el.value;drawAg()});drawAg()}
function drawAg(){const rows=agRows();$('#acount').textContent=`${rows.length} agente(s) con estos filtros (de ${DB.agentes.length}).`;
  const cols=[['nombre','Nombre'],['cedula','Cédula'],['operacion','Operación'],['sede','Sede'],['n','Equipos asignados'],['estado','Estado']];
  $('#aw').innerHTML=rows.length?`<table class="t"><thead><tr>${cols.map(([k,l])=>`<th data-as="${k}">${l} ${AUI.sort===k?`<span class="ar">${AUI.dir>0?'▲':'▼'}</span>`:''}</th>`).join('')}</tr></thead><tbody>${rows.map(a=>{const eq=equiposDe(a.id);
    return `<tr data-id="${a.id}"><td class="code">${a.nombre?esc(a.nombre):'<span class="pend">FALTA NOMBRE</span>'}</td><td>${a.cedula?esc(a.cedula):'<span class="pend">FALTA CÉDULA</span>'}</td><td>${esc(a.operacion||'')}</td><td>${esc(a.sede||'')}</td><td>${eq.length?eq.map(x=>`<span class="pill s" style="margin-right:4px">${esc(tipoL(x.sk))} ${esc(x.r[S[x.sk].key]||'')}</span>`).join(''):'<span style="color:var(--muted)">Sin equipo</span>'}</td><td><span class="pill ${a.estado==='Activo'?'g':'m'}">${esc(a.estado||'Activo')}</span></td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No hay agentes con estos filtros.</div>';
  $$('#aw th').forEach(th=>th.onclick=()=>{const k=th.dataset.as;if(AUI.sort===k)AUI.dir*=-1;else{AUI.sort=k;AUI.dir=1}drawAg()});
  $$('#aw tbody tr').forEach(tr=>tr.onclick=()=>openAgDetail(tr.dataset.id))}
function openAgDetail(id){const a=findAg(id);if(!a)return;const its=itemsDe(id),hist=DB.asig.filter(x=>x.agenteId===id),actas=DB.actas.filter(x=>x.agenteId===id);
  const d=(l,v)=>`<div><span>${l}</span><b>${v?esc(v):'<i style="color:#55707c">—</i>'}</b></div>`;
  const firmadas=its.filter(i=>firmaDe(id,i.key)).length;
  const rowOf=it=>{const f=firmaDe(id,it.key),cc=COMP_COLOR[it.sk]||'#8fa9b5';
    return `<tr style="cursor:default" class="crow"><td style="box-shadow:inset 3px 0 0 ${cc}"><span class="cic" style="color:${cc}">${ic(it.sk)}</span> <b style="font-weight:700">${esc(it.elem)}</b></td><td class="code">${esc(it.codigo)}</td><td style="white-space:normal;max-width:280px">${esc(it.desc)}</td><td>${esc(it.serial||'')}</td><td>${esc(fmtDT(it.desde)||'')}</td>
    <td>${f?`<span class="pill g" title="${esc(f.fileName)}">✓ Firmada</span>`:`<span class="pill w">Sin acta firmada</span>`}</td>
    <td class="act"><span style="display:inline-flex;gap:5px;flex-wrap:wrap">${f?`<button class="btn sm pri" ${A('openFile',f.fileId,f.fileName)}>Ver PDF</button><button class="btn sm ghost" ${A('pickFirma',id,it.key)} title="Reemplazar el PDF">Cambiar PDF</button><button class="btn sm danger" ${A('delFirma',f.id)} title="Quitar acta">✕</button>`:`<button class="btn sm" ${A('openActaGen',id,it.key)}>Generar acta</button><button class="btn sm pri" ${A('pickFirma',id,it.key)}>Subir PDF</button>`}
     <span class="vsep"></span></span></td></tr>`};
  const has=k=>its.some(i=>i.sk===k),falta=[...(!has('torre')&&!has('portatil')?[['torre','Torre o portátil']]:[]),...['monitor','teclado','mouse','diadema'].filter(k=>!has(k)&&!(k==='monitor'&&has('portatil')&&!has('torre'))).map(k=>[k,cap(S[k].one)])];
  const rows=its.map(rowOf).join('')+falta.map(([k,l])=>`<tr style="cursor:default" class="crow miss"><td style="box-shadow:inset 3px 0 0 #33505e"><span class="cic">${ic(k)}</span> ${esc(l)}</td><td colspan="5" style="color:var(--muted)">No tiene ${esc(l.toLowerCase())} asignad${fem(k)?'a':'o'}</td><td class="act"><button class="btn sm" ${A('openAsignarEquipo',id,k)}>${ic('plus')} Asignar ${esc(S[k].one)}</button></td></tr>`).join('');
  modal(`Agente · ${a.nombre||a.cedula}`,`<fieldset><legend>Datos del agente</legend><div class="dl">${d('Nombre completo',a.nombre)}${d('Cédula',a.cedula)}${d('Operación',a.operacion)}${d('Sede',a.sede)}${d('Cargo',a.cargo)}${d('Teléfono',a.telefono)}${d('Estado',a.estado)}${d('Notas',a.notas)}</div></fieldset>
   <fieldset><legend>Elementos entregados (${its.length}) · ${firmadas} con acta firmada</legend>${its.length?`<div class="note" style="margin-bottom:10px">Todo lo que tiene el agente, elemento por elemento (torre o portátil, monitor, teclado, mouse, diadema…). Lo entregado no se modifica aquí. Para cambiar un elemento por otro del mismo tipo, use <b>🔁 Cambiar</b> en <b>Agentes</b> o en <b>Asignados</b>.</div><div class="tablewrap" style="max-height:none"><table class="t"><thead><tr><th>Elemento</th><th>Código</th><th>Descripción</th><th>Serial</th><th>Entregado</th><th>Acta</th><th class="act">Acciones</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div style="color:var(--muted)">Este agente no tiene elementos asignados.</div>'}</fieldset>
   ${actas.length?`<fieldset><legend>Actas del agente (${actas.length}) · ${actas.filter(x=>actaSt(x)!=='firmada').length} pendiente(s)</legend><table class="t"><tbody>${actas.map(x=>{const st=actaSt(x),T=ACTA_T[x.tipo]||ACTA_T.entrega;return `<tr style="cursor:default"><td class="code">${esc(x.numero)}</td><td>${esc(fmtDT(x.creada))}</td><td><span class="pill ${T.c}">${esc(T.t)}</span></td><td>${x.items.length} elemento(s)</td><td><span class="pill ${ACTA_ST[st][1]}">${ACTA_ST[st][0]}</span>${x.firmada&&x.firmada.nota?`<br><small style="color:var(--muted)">${esc(x.firmada.nota)}</small>`:''}</td><td class="act">${st==='generar'?`<button class="btn sm pri" ${A('openActaFill',x.id)}>Completar y generar PDF</button>`:`<button class="btn sm" ${A('dlActa',x.id)}>PDF para firmar</button> ${x.firmada?`<button class="btn sm pri" ${A('openFile',x.firmada.fileId,x.firmada.fileName)}>Ver firmada</button>`:`<button class="btn sm pri" ${A('pickFirma',id,'',x.id)}>Subir firmada</button>`}`}</td></tr>`}).join('')}</tbody></table></fieldset>`:''}
   <fieldset><legend>Historial de asignaciones</legend>${hist.length?`<table class="t"><thead><tr><th>Equipo</th><th>Entregado</th><th>Devuelto</th><th>Observación</th></tr></thead><tbody>${hist.map(h=>`<tr style="cursor:default"><td class="code">${esc(tipoL(h.sk))} ${esc(h.codigo)}</td><td>${esc(fmtDT(h.desde)||'—')}</td><td>${h.hasta?esc(fmtDT(h.hasta)):'<span class="pill g">Vigente</span>'}</td><td style="white-space:normal">${esc([h.obs,h.obsDev].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table>`:'<div style="color:var(--muted)">Sin movimientos.</div>'}</fieldset>`,
   `<div class="left"><button class="btn danger" ${A('delAgente',id)}>Eliminar</button></div>${its.length?`<button class="btn" ${A('openActaGen',id,'','devolucion')}>${ic('pdf')} Acta de devolución</button><button class="btn" ${A('openActaGen',id)}>${ic('pdf')} Acta de entrega</button>${INV_UNICA.boton(id)}`:''}<button class="btn" ${A('openAsignarEquipo',id)}>${ic('plus')} Asignar equipo</button><button class="btn pri" ${A('openAgForm',id)}>Editar</button>`,'lg')}
function openAgForm(id){const a=id?findAg(id):{estado:'Activo',cargo:'Agente'};const sel=(k,list)=>{const l=[...list];if(a[k]&&!l.includes(a[k]))l.push(a[k]);return `<select id="ag_${k}"><option value=""></option>${l.map(v=>`<option ${a[k]===v?'selected':''}>${esc(v)}</option>`).join('')}</select>`};
  modal(id?`Editar agente`:'Nuevo agente',`<div class="fg"><div class="f req"><label>Nombre completo</label><input id="ag_nombre" value="${esc(a.nombre||'')}"></div><div class="f req"><label>Cédula</label><input id="ag_cedula" inputmode="numeric" value="${esc(a.cedula||'')}"></div>
    <div class="f"><label>Operación</label>${sel('operacion',DB.lists.operaciones)}</div><div class="f"><label>Sede</label>${sel('sede',DB.lists.sedes)}</div>
    <div class="f"><label>Cargo</label><input id="ag_cargo" value="${esc(a.cargo||'')}"></div><div class="f"><label>Teléfono</label><input id="ag_telefono" value="${esc(a.telefono||'')}"></div>
    <div class="f"><label>Estado</label>${sel('estado',['Activo','Retirado'])}</div><div class="f wide"><label>Notas</label><textarea id="ag_notas" rows="2">${esc(a.notas||'')}</textarea></div></div>`,
    `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('saveAgente',id||'')}>Guardar</button>`,true);setTimeout(()=>$('#ag_nombre').focus(),30)}
async function saveAgente(id){const v=k=>$('#ag_'+k).value.trim();const nombre=v('nombre'),cedula=cleanCed(v('cedula'));
  if(!nombre||!cedula){toast('El nombre y la cédula son obligatorios.',true);return}
  if(!/^[0-9A-Za-z]{5,15}$/.test(cedula)){toast('La cédula debe tener entre 5 y 15 dígitos, sin puntos ni espacios.',true);return}
  const dup=DB.agentes.find(x=>x.cedula===cedula&&x.id!==id);if(dup){toast(`Ya existe un agente con la cédula ${cedula}: ${dup.nombre}.`,true);return}
  const data={nombre,cedula,operacion:v('operacion'),sede:v('sede'),cargo:v('cargo'),telefono:v('telefono'),estado:v('estado')||'Activo',notas:v('notas')};
  let a;if(id){a=findAg(id);const before=agLabel(a);Object.assign(a,data);log('Edición de agente','agente',a.cedula,before!==agLabel(a)?`${before} → ${agLabel(a)}`:'Datos actualizados');
    equiposDe(id).forEach(({r})=>{r.persona=a.nombre;r.identificacion=a.cedula});DB.asig.filter(x=>x.agenteId===id&&!x.hasta).forEach(x=>{x.nombre=a.nombre;x.cedula=a.cedula});
    if(a.estado==='Retirado'&&equiposDe(id).length&&await ask(`${esc(a.nombre)} quedó como <b>Retirado</b> y aún tiene ${equiposDe(id).length} equipo(s). ¿Devolverlos todos y dejarlos libres?`,'Devolver equipos'))equiposDe(id).forEach(({sk,r})=>setAgent(sk,r,null,'','Retiro del agente'))}
  else{a={id:uid(),...data,creado:nowLocal()};DB.agentes.push(a);log('Agente nuevo','agente',a.cedula,a.nombre)}
  save();render();verHistAg(a.id);toast('Agente guardado.')}
async function delAgente(id){const a=findAg(id),eq=equiposDe(id);if(eq.length){toast('Primero devuelve los equipos asignados a este agente.',true);return}
  if(!await ask(`¿Eliminar al agente <b>${esc(a.nombre)}</b> (CC ${esc(a.cedula)})? El historial de asignaciones se conserva.`,'Eliminar',true))return;
  DB.agentes=DB.agentes.filter(x=>x.id!==id);log('Agente eliminado','agente',a.cedula,a.nombre);save();closeModal();render()}
/* Asignar un equipo (desde la ficha del equipo) a un agente */
function agDatalist(){return `<datalist id="dlAg">${DB.agentes.filter(a=>a.estado!=='Retirado').map(a=>`<option value="${esc(agLabel(a))}">`).join('')}</datalist>`}
function bindAgSearch(inp,nom,ced){inp.addEventListener('input',()=>{const a=DB.agentes.find(x=>agLabel(x)===inp.value);if(a){nom.value=a.nombre;ced.value=a.cedula;inp.value='';toast('Agente seleccionado: '+a.nombre)}})}
function openAsignar(sk,id){const r=find(sk,id),cur=r.agenteId?findAg(r.agenteId):null;
  modal(`Asignar ${S[sk].one} ${title(sk,r)} a un agente`,`${cur?`<div class="note w">Actualmente está asignado a <b>${esc(agLabel(cur))}</b>. Al guardar se registrará la devolución y la nueva entrega.</div>`:''}
   <div class="f" style="margin-bottom:14px"><label>Buscar agente existente</label><input id="asAg" list="dlAg" placeholder="Escribe nombre o cédula…" autocomplete="off">${agDatalist()}</div>
   <div class="note">Si el agente no existe, escribe su nombre y cédula y se creará automáticamente.</div>
   <div class="fg"><div class="f req"><label>Nombre del agente</label><input id="asNom"></div><div class="f req"><label>Cédula</label><input id="asCed" inputmode="numeric"></div>
   <div class="f"><label>Operación</label><select id="asOp"><option value=""></option>${DB.lists.operaciones.map(o=>`<option ${o===r.operacion?'selected':''}>${esc(o)}</option>`).join('')}</select></div>
   <div class="f"><label>Fecha de entrega</label><input type="datetime-local" id="asFecha" value="${nowLocal()}"></div><div class="f wide"><label>Observación</label><input id="asObs" placeholder="Ej.: ingreso a la campaña, cambio de puesto…"></div></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doAsignar',sk,id)}>Asignar</button>`,true);
  bindAgSearch($('#asAg'),$('#asNom'),$('#asCed'));setTimeout(()=>$('#asAg').focus(),30)}
function doAsignar(sk,id){const r=find(sk,id),op=$('#asOp').value;const res=resolveAgent($('#asNom').value,$('#asCed').value,{operacion:op,sede:r.sede});
  if(res.none){toast('Escribe o selecciona el agente.',true);return}if(res.err){toast(res.err,true);return}
  const a=commitAgent(res);if(op)r.operacion=op;if(r.agenteId===a.id){toast('El equipo ya está asignado a este agente.');closeModal();return}
  setAgent(sk,r,a,$('#asFecha').value,$('#asObs').value.trim());save();closeModal();render();toast(`${cap(S[sk].one)} ${title(sk,r)} asignado a ${a.nombre}.`)}
function openDevolver(sk,id){const r=find(sk,id),a=r.agenteId?findAg(r.agenteId):null;
  modal(`Devolver ${S[sk].one} ${title(sk,r)}`,`<p>El equipo quedará <b>Libre</b> y se registrará la devolución de <b>${esc(a?agLabel(a):r.persona||'—')}</b>.</p><div class="f"><label>Motivo / observación</label><input id="devObs" placeholder="Ej.: retiro del agente, cambio de equipo, daño…"></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doDevolver',sk,id)}>Registrar devolución</button>`,true)}
function doDevolver(sk,id){const r=find(sk,id),obs=$('#devObs').value.trim(),p=r.persona;if(r.agenteId)setAgent(sk,r,null,'',obs);else{r.persona='';r.identificacion='';r.estado='Libre';log('Devolución de equipo',sk,title(sk,r),p||'')}if(obs)r.motivo=obs;save();closeModal();render();toast('Devolución registrada.')}
/* Asignar equipo desde la ficha del agente */
/* selector de elementos por categoría (reutilizable) */
function pickerHTML(pre,cats,ask){const multi=cats.length>1;return `${multi?`<div class="f"><label>${ask}</label><div class="pills" id="${pre}Cats" style="margin-top:4px">${cats.map(c=>`<button class="pillbtn" data-cat="${c.sk}">${ic(c.sk)} ${esc(cap(S[c.sk].one))} <small style="opacity:.75">(${c.libres} libres)</small></button>`).join('')}</div></div>`:''}
   <div class="fg" style="margin-top:${multi?12:0}px"><div class="f"><label>Buscar por código, marca, modelo o serial</label><input id="${pre}Q" placeholder="Ej.: 0037, GENIUS…" autocomplete="off"></div><div class="f ckf" style="align-self:end"><input type="checkbox" id="${pre}Lib" checked><label for="${pre}Lib">Mostrar solo libres</label></div></div>
   <div class="f" style="margin-top:12px"><label id="${pre}Lbl"></label><select id="${pre}Sel"></select><small id="${pre}Cnt" style="color:var(--muted)"></small></div>
   <div class="note w" style="margin-top:12px" id="${pre}Warn" hidden>El elemento elegido ya está asignado a otro agente: se le quitará y se registrará su devolución.</div>`}
function pickerWire(pre,pool,cur,label,okSel){const q$=x=>$('#'+pre+x);
  const fill=()=>{$$(`#${pre}Cats [data-cat]`).forEach(b=>b.classList.toggle('on',b.dataset.cat===cur));
    const q=norm(q$('Q').value),lib=q$('Lib').checked,key=S[cur].key;
    const rows=pool(cur).filter(r=>(!lib||!r.agenteId)&&(!q||norm([r[key],eqName(r),r.serialt,r.serialm,r.serialp,r.serialtcd,r.serialmouse,r.serialdiadema,r.serial,r.serialpan,r.sede].join(' ')).includes(q)))
      .sort((x,y)=>(x.agenteId?1:0)-(y.agenteId?1:0)||String(x[key]).localeCompare(String(y[key]),'es',{numeric:true}));
    q$('Lbl').textContent=label(cur);
    q$('Sel').innerHTML=rows.length?rows.map(r=>`<option value="${cur}|${r.id}" data-asg="${r.agenteId?1:''}">${esc(r[key]||'s/c')} · ${esc(eqName(r)||'sin marca')}${r.sede?' · '+esc(r.sede):''} · ${r.agenteId?'asignado a '+esc(r.persona):'LIBRE'}</option>`).join(''):`<option value="">No hay ${esc(S[cur].label.toLowerCase())} ${lib?'libres ':''}con ese filtro</option>`;
    q$('Cnt').textContent=rows.length?`${rows.length} ${rows.length===1?'opción':'opciones'}${lib?' libres':''}`:'';const ok=$(okSel);if(ok)ok.disabled=!rows.length;warn()};
  const warn=()=>{const o=q$('Sel').selectedOptions[0];q$('Warn').hidden=!(o&&o.dataset.asg)};
  $$(`#${pre}Cats [data-cat]`).forEach(b=>b.onclick=()=>{cur=b.dataset.cat;q$('Q').value='';fill()});
  q$('Q').oninput=fill;q$('Lib').onchange=fill;q$('Sel').onchange=warn;fill()}
const pickPool=excl=>sk=>DB[sk].filter(r=>!excl(r)&&!['En reparación','Malo','Dado de baja'].includes(r.estado));
function openAsignarEquipo(aid,tipo){const a=findAg(aid),pool=pickPool(r=>r.agenteId===aid);
  const cats=EQK.filter(sk=>pool(sk).length).map(sk=>({sk,libres:pool(sk).filter(r=>!r.agenteId).length}));
  const cur=tipo&&cats.some(c=>c.sk===tipo)?tipo:((cats.find(c=>c.libres)||cats[0]||{}).sk);
  if(!cur){toast('No hay elementos disponibles para asignar.',true);return}
  modal(`Asignar a ${a.nombre}`,`${pickerHTML('ae',cats,'¿Qué le vas a entregar?')}
   <div class="fg" style="margin-top:12px"><div class="f"><label>Fecha de entrega</label><input type="datetime-local" id="aeFecha" value="${nowLocal()}"></div><div class="f"><label>Observación</label><input id="aeObs"></div></div>`,
   `<button class="btn ghost" ${A('openAgDetail',aid)}>Volver</button><button class="btn pri" id="aeOk" ${A('doAsignarEquipo',aid)}>Asignar</button>`,true);
  pickerWire('ae',pool,cur,c=>`${cap(S[c].one)} a entregar`,'#aeOk')}
function doAsignarEquipo(aid){if(!$('#aeSel').value){toast('Elige un elemento.',true);return}const [sk,id]=$('#aeSel').value.split('|');const r=find(sk,id),a=findAg(aid);setAgent(sk,r,a,$('#aeFecha').value,$('#aeObs').value.trim());save();render();openAgDetail(aid);toast(`${cap(S[sk].one)} ${title(sk,r)} asignado a ${a.nombre}.`)}
function printActaAgente(aid){const a=findAg(aid),eq=equiposDe(aid);
  $('#print').innerHTML=`<div class="ph"><div><h1>Acta de entrega de equipos</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">Impreso: ${esc(fmtDT(nowLocal()))}</div></div>
  <table class="fic"><tr><th colspan="4">Agente</th></tr><tr><td class="k">Nombre</td><td>${esc(a.nombre)}</td><td class="k">Cédula</td><td>${esc(a.cedula)}</td></tr><tr><td class="k">Operación</td><td>${esc(a.operacion||'')}</td><td class="k">Sede</td><td>${esc(a.sede||'')}</td></tr></table>
  ${eq.map(({sk,r})=>`<table><tr><th colspan="6">${sk==='mesa'?'Equipo de mesa':'Portátil'} ${esc(title(sk,r))} · entregado ${esc(fmtDT(r.fechaasig))}</th></tr>
   <tr><td class="k">Equipo</td><td>${esc([r.marcat||r.marcap,r.modelot||r.modelop].filter(Boolean).join(' '))}</td><td class="k">Serial</td><td>${esc(r.serialt||r.serialp||'')}</td><td class="k">Procesador / RAM</td><td>${esc([r.procesador,r.ram].filter(Boolean).join(' · '))}</td></tr>
   ${sk==='mesa'?`<tr><td class="k">Monitor</td><td>${esc([r.codigom,r.marcam,r.modelom].filter(Boolean).join(' '))}</td><td class="k">Serial monitor</td><td>${esc(r.serialm||'')}</td><td class="k">Teclado / mouse</td><td>${esc([r.marcatcd,r.marcamouse].filter(Boolean).join(' / '))}</td></tr>`:''}
   <tr><td class="k">Diadema</td><td>${esc([r.codigodiadema,r.marcadiadema,r.modeldiadema].filter(Boolean).join(' '))}</td><td class="k">Adicionales</td><td colspan="3">${esc(r.adicionales||'')}</td></tr></table>`).join('')}
  <p style="margin-top:14px">El agente declara recibir los equipos relacionados en buen estado y se compromete a su cuidado, uso adecuado para las labores asignadas y devolución al finalizar su vinculación o cuando la empresa lo requiera.</p>
  <div class="sign"><div>Entrega (Tecnología)<br>Nombre:<br>Fecha:</div><div>Recibe: ${esc(a.nombre)}<br>C.C.: ${esc(a.cedula)}<br>Fecha:</div></div>`;doPrint(false)}
function agSheet(){return XLSX.utils.json_to_sheet(DB.agentes.map(a=>({nombre:a.nombre,cedula:a.cedula,operacion:a.operacion,sede:a.sede,cargo:a.cargo,telefono:a.telefono,estado:a.estado,notas:a.notas,'equipos asignados':equiposDe(a.id).map(x=>tipoL(x.sk)+' '+(x.r[S[x.sk].key]||'')).join(', ')})),{header:['nombre','cedula','operacion','sede','cargo','telefono','estado','notas','equipos asignados']})}
function asigSheet(){return XLSX.utils.json_to_sheet(DB.asig.map(h=>({tipo:tipoL(h.sk),codigo:h.codigo,equipo:h.equipo,agente:h.nombre,cedula:h.cedula,entregado:fmtDT(h.desde),devuelto:fmtDT(h.hasta),observacion:[h.obs,h.obsDev].filter(Boolean).join(' · ')})),{header:['tipo','codigo','equipo','agente','cedula','entregado','devuelto','observacion']})}
function exportAgentes(){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,agSheet(),'Agentes');XLSX.utils.book_append_sheet(wb,asigSheet(),'Asignaciones');writeWB(wb,`Agentes_y_equipos_${today()}.xlsx`)}
function printAgentes(){const rows=agRows();$('#print').innerHTML=`<div class="ph"><div><h1>Agentes y equipos asignados</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">${rows.length} agentes<br>${esc(fmtDT(nowLocal()))}</div></div>
  <table><thead><tr><th>Nombre</th><th>Cédula</th><th>Operación</th><th>Sede</th><th>Equipos</th><th>Estado</th></tr></thead><tbody>${rows.map(a=>`<tr><td>${esc(a.nombre)}</td><td>${esc(a.cedula)}</td><td>${esc(a.operacion||'')}</td><td>${esc(a.sede||'')}</td><td>${esc(equiposDe(a.id).map(x=>tipoL(x.sk)+' '+(x.r[S[x.sk].key]||'')).join(', '))}</td><td>${esc(a.estado||'')}</td></tr>`).join('')}</tbody></table>`;doPrint(true)}
function importAsigRows(rows){const byDT=v=>toDate(v,'datetime');
  for(const raw of rows){const o={};for(const [h,v] of Object.entries(raw))o[norm(h)]=v;const sk=EQK.find(k=>norm(o.tipo).startsWith(norm(S[k].one).slice(0,5)))||(norm(o.tipo).includes('mesa')?'torre':'portatil'),codigo=clean(o.codigo,{code:1}),ced=cleanCed(clean(o.cedula));
    const eq=DB[sk].find(r=>title(sk,r)===codigo),a=agByCed(ced)||(!ced&&agByName(clean(o.agente)));const hasta=byDT(o.devuelto);
    DB.asig.push({id:uid(),sk,equipoId:eq&&!hasta?eq.id:'',codigo,equipo:clean(o.equipo),agenteId:a?a.id:'',nombre:clean(o.agente),cedula:ced,desde:byDT(o.entregado),hasta,obs:clean(o.observacion),obsDev:''})}}
function importAgentRows(rows){let n=0;for(const raw of rows){const o={};for(const [h,v] of Object.entries(raw))o[norm(h)]=clean(v);const ced=cleanCed(o.cedula||o['cedula agente']||o.identificacion),nom=o.nombre||o.agente||'';if(!ced&&!nom)continue;
  let a=agByCed(ced)||(!ced&&agByName(nom));if(!a){a={id:uid(),creado:nowLocal()};DB.agentes.push(a)}Object.assign(a,{nombre:nom||a.nombre||'',cedula:ced||a.cedula||'',operacion:o.operacion||a.operacion||'',sede:o.sede||a.sede||'',cargo:o.cargo||a.cargo||'Agente',telefono:o.telefono||a.telefono||'',estado:o.estado||a.estado||'Activo',notas:o.notas||a.notas||''});n++}return n}

/* ========= Asignación: asignar / cambiar equipo / quitar ========= */
const eqName=r=>[r.marcat||r.marcap||r.marca||r.marcam||r.marcatcd||r.marcamouse||r.marcadiadema,r.modelot||r.modelop||r.modelo||r.modelom||r.modelotcd||r.modelomouse||r.modeldiadema].filter(realV).join(' ');
function openGestion(sk,id,tab){const r=find(sk,id),a=r.agenteId?findAg(r.agenteId):null,asg=!!a||realV(r.persona);
  if(!asg&&['En reparación','Malo','Dado de baja'].includes(r.estado)){modal(`Asignación · ${cap(S[sk].one)} ${title(sk,r)}`,`<div class="note w">Este equipo está ${stPill(r.estado)} y no se puede asignar. Primero márcalo como <b>Disponible</b> con el botón Estado.</div>`,`<button class="btn ghost" ${A('closeModal')}>Cerrar</button><button class="btn pri" ${A('openEstado',sk,id,'Libre')}>Cambiar estado</button>`,true);return}
  tab=tab||(asg?'cambio':'asignar');
  const tabs=asg?[['asignar','Reasignar a otro agente'],['cambio','Cambiar equipo'],['quitar','Quitar asignación']]:[['asignar','Asignar a un agente']];
  const cbPool=pickPool(x=>x.id===id),cbCats=(sk==='torre'||sk==='portatil'?[sk,sk==='torre'?'portatil':'torre']:[sk]).filter(k=>S[k]&&DB[k]).map(k=>({sk:k,libres:cbPool(k).filter(r=>!r.agenteId).length}));
  const others=DB[sk].map(x=>[sk,x]).filter(([,x])=>x.id!==id&&!['En reparación','Malo','Dado de baja'].includes(x.estado))
    .sort((p,q)=>(p[1].agenteId?1:0)-(q[1].agenteId?1:0)||(p[0]===sk?0:1)-(q[0]===sk?0:1)||String(title(p[0],p[1])).localeCompare(String(title(q[0],q[1])),'es',{numeric:true}));
  const estado=asg?`<div class="note" style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span>Asignado a <b>${esc(a?a.nombre||'(sin nombre)':r.persona)}</b>${a?` · CC ${esc(a.cedula||'sin cédula')}`:''}${r.fechaasig?` · desde ${esc(fmtDT(r.fechaasig))}`:''}</span>${a?`<button class="btn sm" ${A('openAgDetail',a.id)}>Ver agente</button>`:''}</div>`
    :`<div class="note">Este equipo está <b>Libre</b>. Selecciona el agente que lo va a recibir.</div>`;
  const opOpts=DB.lists.operaciones.map(o=>`<option ${o===r.operacion?'selected':''}>${esc(o)}</option>`).join('');
  modal(`Asignación · ${cap(S[sk].one)} ${title(sk,r)}`,`${estado}
   <div class="pills" style="margin:4px 0 16px">${tabs.map(([k,l])=>`<button class="pillbtn ${tab===k?'on':''}" data-gt="${k}">${tab===k?'✓ ':''}${l}</button>`).join('')}</div>
   <div data-pane="asignar" ${tab==='asignar'?'':'hidden'}>
     <div class="f" style="margin-bottom:12px"><label>Buscar agente existente</label><input id="asAg" list="dlAg" placeholder="Escribe nombre o cédula…" autocomplete="off">${agDatalist()}</div>
     <div class="fg"><div class="f req"><label>Nombre del agente</label><input id="asNom"></div><div class="f req"><label>Cédula</label><input id="asCed" inputmode="numeric"></div>
     <div class="f"><label>Operación</label><select id="asOp"><option value=""></option>${opOpts}</select></div><div class="f"><label>Fecha de entrega</label><input type="datetime-local" id="asFecha" value="${nowLocal()}"></div>
     <div class="f wide"><label>Observación</label><input id="asObs" placeholder="Ej.: ingreso a la campaña, cambio de puesto…"></div></div>
     <p style="color:var(--muted);font-size:13px;margin:10px 0 0">Si el agente no existe, escribe su nombre y cédula y se crea automáticamente.</p></div>
   <div data-pane="cambio" ${tab==='cambio'?'':'hidden'}>
     <p style="margin-top:0">El agente recibe otro elemento del mismo tipo. ${fem(sk)?'La':'El'} ${esc(S[sk].one)} <b>${esc(title(sk,r))}</b> (${esc(eqName(r))}) queda <b>${fem(sk)?'Libre':'Libre'}</b>.</p>
     ${pickerHTML('cb',cbCats,'¿Qué le vas a entregar a cambio?')}
     <div class="fg"><div class="f"><label>Fecha de entrega</label><input type="datetime-local" id="cbFecha" value="${nowLocal()}"></div><div class="f"><label>Motivo del cambio</label><input id="cbObs" placeholder="Ej.: daño, actualización, cambio de puesto…"></div></div>
</div>
   <div data-pane="quitar" ${tab==='quitar'?'':'hidden'}>
     <p style="margin-top:0">El equipo quedará <b>Libre</b> y se registrará la devolución en el historial del agente.</p>
     <div class="f"><label>Motivo / observación</label><input id="qtObs" placeholder="Ej.: retiro del agente, vacaciones, daño…"></div></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" id="gesOk" ${A('doGestion',sk,id)}>${{asignar:asg?'Reasignar':'Asignar',cambio:'Cambiar equipo',quitar:'Quitar asignación'}[tab]}</button>`,true);
  $('#gesOk').dataset.tab=tab;
  $$('[data-gt]').forEach(b=>b.onclick=()=>openGestion(sk,id,b.dataset.gt));
  if(asg)pickerWire('cb',cbPool,sk,c=>`${c===sk?(fem(c)?'Nueva':'Nuevo'):'Cambiar por'} ${S[c].one}`,null);
  if(tab==='asignar'){bindAgSearch($('#asAg'),$('#asNom'),$('#asCed'));setTimeout(()=>$('#asAg').focus(),30)}}
function doGestion(sk,id){const tab=$('#gesOk').dataset.tab,r=find(sk,id);
  if(tab==='asignar')return doAsignar(sk,id);
  if(tab==='quitar'){const obs=$('#qtObs').value.trim(),p=r.persona;if(r.agenteId)setAgent(sk,r,null,'',obs);else{r.persona='';r.identificacion='';r.estado='Libre';log('Devolución de equipo',sk,title(sk,r),(p||'')+(obs?' · '+obs:''))}
    if(obs)r.motivo=obs;save();closeModal();render();toast(`Se quitó la asignación del ${S[sk].one} ${title(sk,r)}.`);return}
  if(tab==='cambio'){if(!$('#cbSel').value){toast('Elige el elemento nuevo.',true);return}const [nk,nid]=$('#cbSel').value.split('|'),n=find(nk,nid),obs=$('#cbObs').value.trim();
    let a=r.agenteId?findAg(r.agenteId):null;
    if(!a){const res=resolveAgent(r.persona,r.identificacion);if(res.err||res.none){toast('El equipo actual no tiene un agente válido. Usa “Reasignar” para elegirlo.',true);return}a=commitAgent(res)}
    setAgent(sk,r,null,'',`Cambio por ${S[nk].one} ${n[S[nk].key]||''}${obs?' · '+obs:''}`);if(obs)r.motivo=obs;
    if(n.agenteId&&n.agenteId!==a.id)setAgent(nk,n,null,'',`Equipo entregado a ${a.nombre}`);
    setAgent(nk,n,a,$('#cbFecha').value,`Cambio de equipo: reemplaza ${S[sk].one} ${r[S[sk].key]||''}${obs?' · '+obs:''}`);
    save();closeModal();render();toast(`${a.nombre} ahora tiene el ${S[nk].one} ${title(nk,n)}; el ${title(sk,r)} quedó libre.`)}}

/* ========= Vistas combinadas: Equipos asignados / Equipos libres ========= */
const isAsg=r=>!!(r.agenteId||realV(r.persona)||r.estado==='Asignado');
const isLibre=r=>!isAsg(r)&&(!r.estado||r.estado==='Libre'||r.estado==='Disponible');
const MODE_F={asignados:isAsg,libres:isLibre,reparacion:r=>!isAsg(r)&&r.estado==='En reparación',malos:r=>!isAsg(r)&&r.estado==='Malo'};
const ADM_MODE={libres:'Disponible',reparacion:'En mantenimiento',malos:'Fuera de servicio'};
function comboAll(mode){const base=(mode==='asignados'?allEq():[...allEq(),...allComp()]).filter(x=>MODE_F[mode](x.r));return ADM_MODE[mode]?[...base,...DB.admin.filter(a=>a.estado===ADM_MODE[mode]).map(r=>({sk:'admin',r}))]:base}
const CUI={asignados:{q:'',tipo:'',sede:'',operacion:'',sort:'persona',dir:1},libres:{q:'',tipo:'',sede:'',operacion:'',sort:'codigo',dir:1},reparacion:{q:'',tipo:'',sede:'',operacion:'',sort:'fechaestado',dir:1},malos:{q:'',tipo:'',sede:'',operacion:'',sort:'fechaestado',dir:1}};
const COMBO_COLS={asignados:[['tipo','Tipo'],['codigo','Código'],['equipo','Equipo'],['sede','Sede'],['operacion','Operación'],['persona','Agente'],['identificacion','Cédula'],['fechaasig','Asignado desde'],['_asig','Acciones']],
  libres:[['tipo','Tipo'],['codigo','Código'],['nom','Nombre'],['equipo','Equipo'],['procesador','Procesador'],['ram','RAM'],['sede','Sede'],['operacion','Operación'],['_asig','Acciones']],
  reparacion:[['tipo','Tipo'],['codigo','Código'],['equipo','Equipo'],['sede','Sede'],['motivo','Motivo / diagnóstico'],['tecnico','Técnico / proveedor'],['fechaestado','En reparación desde'],['_asig','Acciones']],
  malos:[['tipo','Tipo'],['codigo','Código'],['equipo','Equipo'],['serial','Serial'],['sede','Sede'],['motivo','Motivo / diagnóstico'],['fechaestado','Marcado malo desde'],['_asig','Acciones']]};
const MODE_T={asignados:['Asignados','Elementos entregados a un agente (torres, monitores, portátiles, diademas, teclados, mouse y otras tecnologías), con nombre, cédula y fecha de entrega.'],
  libres:['Libres','Todo lo que está disponible: equipos y también diademas, monitores, torres, teclados, mouse y las demás tecnologías que registres. Todo lo nuevo entra aquí. Usa “Asignar” o “Asignar a equipo” para entregarlo.'],
  reparacion:['En reparación','Equipos y elementos enviados a revisión o arreglo. Cuando estén listos, usa “Reparado” y vuelven a Libres.'],
  malos:['Malos','Equipos y elementos dañados que no se pueden entregar. Puedes enviarlos a reparación o darlos de baja con el botón Estado.']};
const cval=(x,k)=>{if(x.sk==='admin'){const r=x.r;return k==='tipo'?r.tipo:k==='equipo'?[r.marca,r.modelo].filter(Boolean).join(' ')+(r.ip?' · IP '+r.ip:''):k==='nom'?(r.ubic||''):k==='motivo'?r.obs:k==='tecnico'?r.tecnico:k==='serial'?r.serial:k==='operacion'?'':r[k]}
  if(!isEq(x.sk)){const it=itemComp(x.sk,x.r);if(k==='codigo')return it.codigo;if(k==='equipo')return it.desc;if(k==='serial')return it.serial;if(k==='tipo')return cap(S[x.sk].one);if(k==='nom')return '';if(k==='fechaestado')return x.r.fechaestado||'';return x.r[k]}
  return k==='codigo'?x.r[S[x.sk].key]:k==='serial'?['serialt','serialp','serialm','serialtcd','serialmouse','serialdiadema','serial'].map(z=>x.r[z]).find(realV):k==='tipo'?(tipoL(x.sk)):k==='equipo'?eqName(x.r):x.r[k]};
function comboRows(mode){const u=CUI[mode],q=norm(u.q);const rows=comboAll(mode).filter(({sk,r})=>{
  if(u.tipo&&u.tipo!==sk)return false;
  if(u.sede){if(u.sede==='__none'){if(r.sede)return false}else if(r.sede!==u.sede)return false}
  if(u.operacion){if(u.operacion==='__none'){if(r.operacion)return false}else if(r.operacion!==u.operacion)return false}
  if(q&&!tiene(textoDe(r)+' '+norm(cval({sk,r},'tipo')),q))return false;return true});
  rows.sort((a,b)=>String(cval(a,u.sort)??'').localeCompare(String(cval(b,u.sort)??''),'es',{numeric:true})*u.dir);return rows}
function vCombo(mode){const u=CUI[mode],asg=mode==='asignados';
  $('#view').innerHTML=header(MODE_T[mode][0],MODE_T[mode][1],
    `<button class="btn" ${A('exportCombo',mode)}>${ic('xls')} Excel</button><button class="btn" ${A('printCombo',mode)}>${ic('pdf')} PDF</button>${mode!=='libres'?'':`<button class="btn" ${A('go','ingreso')}>${ic('ingreso')} Registrar ingreso</button>`}`,
    `<div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="cq" placeholder="${asg?'Agente, cédula, código…':'Código, marca, modelo…'}" value="${esc(u.q)}"></label>
     <label class="fl"><span>Tipo</span><select data-cf="tipo"><option value="">Todos</option>${tipoAll().filter(([k])=>mode!=='asignados'||isEq(k)).map(([k,l])=>`<option value="${k}" ${u.tipo===k?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
     <label class="fl"><span>Sede</span><select data-cf="sede">${selOpts('sedes',u.sede,'Todas','Sin sede')}</select></label>
     <label class="fl"><span>Operación</span><select data-cf="operacion">${selOpts('operaciones',u.operacion,'Todas','Sin operación')}</select></label>${btnLimpiar(mode)}</div>
     <div class="countline" id="ccount"></div>`)+`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="cw" style="border:0"></div></div>`;
  $('#cq').oninput=e=>{u.q=e.target.value;drawCombo(mode)};$$('[data-cf]').forEach(el=>el.onchange=()=>{u[el.dataset.cf]=el.value;drawCombo(mode)});drawCombo(mode)}
function drawCombo(mode){const u=CUI[mode],rows=comboRows(mode),cols=COMBO_COLS[mode],all=comboAll(mode);
  const byT={};rows.forEach(x=>{const l=x.sk==='admin'?x.r.tipo:isEq(x.sk)?tipoL(x.sk):cap(S[x.sk].one);byT[l]=(byT[l]||0)+1});
  $('#ccount').textContent=`${rows.length} elemento(s) con estos filtros (de ${all.length})`+(rows.length?' · '+Object.entries(byT).map(([l,n])=>`${n} ${l.toLowerCase()}`).join(' · '):'')+'.';
  if(!rows.length){$('#cw').innerHTML=`<div class="empty">${all.length?'Ningún equipo coincide con los filtros.':({asignados:'Todavía no hay equipos asignados.',libres:'No hay equipos libres en este momento.',reparacion:'No hay equipos en reparación.',malos:'No hay equipos marcados como malos.'})[mode]}</div>`;return}
  $('#cw').innerHTML=`<table class="t"><thead><tr>${cols.map(([k,l])=>`<th data-cs="${k}" class="${k==='_asig'?'act':''}">${l} ${u.sort===k?`<span class="ar">${u.dir>0?'▲':'▼'}</span>`:''}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr data-sk="${x.sk}" data-id="${x.r.id}">${cols.map(([k])=>{
    if(k==='_asig')return `<td class="act">${cell(x.sk,k,'',x.r)}</td>`;
    if(k==='tipo')return `<td><span class="pill ${x.sk==='torre'?'s':x.sk==='portatil'?'m':'g'}">${esc(cval(x,'tipo'))}</span></td>`;
    const v=cval(x,k);return `<td class="${k==='codigo'?'code':''}" title="${esc(v??'')}">${k==='fechaasig'||k==='fechaestado'?esc(fmtDT(v)):k==='persona'&&!realV(v)&&!x.r.agenteId?'<span class="pend">AGENTE PENDIENTE</span>':k==='persona'&&!v&&x.r.agenteId?'<span class="pend">FALTA NOMBRE</span>':k==='identificacion'&&!v?'<span class="pend">FALTA CÉDULA</span>':cell(x.sk,k,v,x.r)}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
  $$('#cw th').forEach(th=>th.onclick=()=>{const k=th.dataset.cs;if(k==='_asig')return;if(u.sort===k)u.dir*=-1;else{u.sort=k;u.dir=1}drawCombo(mode)});
  $$('#cw tbody tr').forEach(tr=>tr.onclick=e=>{if(e.target.closest('[data-act]'))return;if(tr.dataset.sk==='admin')openAdmForm(tr.dataset.id);else openDetail(tr.dataset.sk,tr.dataset.id)})}
function exportCombo(mode){const cols=COMBO_COLS[mode].filter(c=>c[0]!=='_asig');const data=comboRows(mode).map(x=>{const o={};cols.forEach(([k,l])=>{const v=cval(x,k);o[l]=k==='fechaasig'||k==='fechaestado'?fmtDT(v):v??''});o['Serial']=cval(x,'serial')||'';return o});
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data,{header:[...new Set([...cols.map(c=>c[1]),'Serial'])]}),MODE_T[mode][0]);writeWB(wb,`${MODE_T[mode][0].replace(/\s+/g,'_')}_${today()}.xlsx`)}
function printCombo(mode){const cols=COMBO_COLS[mode].filter(c=>c[0]!=='_asig'),rows=comboRows(mode);
  $('#print').innerHTML=`<div class="ph"><div><h1>${MODE_T[mode][0]}</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">${rows.length} equipos<br>${esc(fmtDT(nowLocal()))}</div></div>
  <table><thead><tr>${cols.map(([,l])=>`<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr>${cols.map(([k])=>{const v=cval(x,k);return `<td>${esc(k==='fechaasig'||k==='fechaestado'?fmtDT(v):v??'')}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;doPrint(true)}

/* ========= Estado del equipo: libre / reparación / malo / baja ========= */
const ST_OPTS=[['Libre','Disponible','Vuelve a Equipos libres y se puede asignar.','s'],['En reparación','En reparación','Se envía a revisión o arreglo con un técnico o proveedor.','w'],['Malo','Equipo malo','Está dañado y no se puede entregar a un agente.','b'],['Dado de baja','Dado de baja','Sale de uso definitivamente.','m']];
const stPill=v=>{const c={Asignado:'g',Libre:'s','En reparación':'w',Malo:'b','Dado de baja':'m'}[v]||'w';return `<span class="pill ${c}">${esc(v||'—')}</span>`};
function openEstado(sk,id,pre){const r=find(sk,id),asg=r.agenteId||realV(r.persona);
  const opts=ST_OPTS.filter(o=>o[0]!==r.estado);pre=pre&&opts.some(o=>o[0]===pre)?pre:opts[0][0];
  modal(`Estado · ${cap(S[sk].one)} ${title(sk,r)}`,`<div class="note" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">Estado actual: ${stPill(r.estado)}${r.fechaestado?`<span>desde ${esc(fmtDT(r.fechaestado))}</span>`:''}${r.motivo&&r.estado!=='Libre'&&r.estado!=='Asignado'?`<span>· ${esc(r.motivo)}</span>`:''}</div>
   ${asg?`<div class="note w">Este equipo está asignado a <b>${esc(r.persona||'—')}</b>${r.identificacion?' (CC '+esc(r.identificacion)+')':''}. Al cambiar su estado se registrará la devolución. Si el agente necesita otro equipo, usa luego “Asignar” desde Equipos libres.</div>`:''}
   <div style="margin:4px 0 12px">${opts.map(([v,l,d,c])=>`<label class="opt"><input type="radio" name="stSel" value="${esc(v)}" ${v===pre?'checked':''}><span><span class="pill ${c}">${esc(l)}</span> <small style="display:inline;margin-left:6px">${esc(d)}</small></span></label>`).join('')}</div>
   <div class="fg"><div class="f wide" id="stMotWrap"><label>Motivo / diagnóstico</label><input id="stMot" placeholder="Ej.: no enciende, pantalla dañada, fuente quemada…"></div>
   <div class="f" id="stTecWrap"><label>Técnico o proveedor</label><input id="stTec" value="${esc(r.tecnico||'')}" placeholder="Ej.: Soporte interno, Alcom…"></div>
   <div class="f"><label>Fecha</label><input type="datetime-local" id="stFecha" value="${nowLocal()}"></div></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doEstado',sk,id)}>Guardar estado</button>`,true);
  const upd=()=>{const v=$('input[name=stSel]:checked').value;$('#stTecWrap').style.display=v==='En reparación'?'':'none';$('#stMotWrap label').textContent=v==='Libre'?'Observación (opcional)':'Motivo / diagnóstico *'};
  $$('input[name=stSel]').forEach(x=>x.onchange=upd);upd();}
function doEstado(sk,id){const r=find(sk,id),v=$('input[name=stSel]:checked')?.value,mot=$('#stMot').value.trim(),tec=$('#stTec').value.trim(),f=$('#stFecha').value||nowLocal(),prev=r.estado;
  if(!v)return;if(v!=='Libre'&&!mot){toast('Escribe el motivo o diagnóstico.',true);$('#stMot').focus();return}
  const prevAg=r.agenteId?findAg(r.agenteId):null,its=itemsOf(sk,r);
  const tipoA={'En reparación':'reparacion','Malo':'malo','Dado de baja':'baja'}[v]||(v==='Libre'&&['En reparación','Malo'].includes(prev)?'retorno':'');
  if(tipoA)qActa({tipo:tipoA,sk,eqId:r.id,ag:prevAg,items:its,motivo:mot||(tipoA==='retorno'?`${prev} → disponible`:''),tecnico:tipoA==='retorno'?(r.tecnico||tec):tec,sede:r.sede});
  if(r.agenteId||realV(r.persona)){if(r.agenteId)setAgent(sk,r,null,'',`${v}${mot?' · '+mot:''}`);else{log('Devolución de equipo',sk,title(sk,r),r.persona);r.persona='';r.identificacion=''}}
  r.estado=v;r.fechaestado=f;if(mot)r.motivo=mot;if(v==='En reparación')r.tecnico=tec;else if(v==='Libre')r.tecnico='';
  log('Cambio de estado',sk,title(sk,r),`${prev||'—'} → ${v}${mot?' · '+mot:''}${v==='En reparación'&&tec?' · Técnico: '+tec:''}`);
  save();closeModal();render();toast(`${cap(S[sk].one)} ${title(sk,r)}: ${v==='Libre'?'disponible en Equipos libres':v}.`)}

/* ========= Registrar ingreso ========= */
const ING_ITEMS=[['torre','Torre','CPU de escritorio: procesador, RAM y disco. Entra a Libres y se asigna al agente.'],['monitor','Monitor','Pantalla con serial y serial tag.'],['portatil','Portátil','Propio (InConexion) o alquilado (Alcom).'],['diadema','Diadema','Diadema o headset para el agente.'],['teclado','Teclado','Teclado con su código y serial.'],['mouse','Mouse','Mouse con su código y serial.']];
function vIngreso(){const items=[...ING_ITEMS,...DB.tipos.map(t=>[t.key,cap(t.one),t.desc||(t.asig?'Se asigna a agentes.':'Componente de inventario.')])];const last=DB.log.filter(l=>l.accion==='Registro nuevo').slice(0,12);
  $('#view').innerHTML=header('Registrar ingreso','Paso 1 del ciclo. Registra cada elemento por separado: torre, monitor, portátil, diadema, teclado, mouse y las demás tecnologías. Todo lo que registres queda en “Libres”, listo para asignar a un agente.',
    `<button class="btn" ${A('openTipoEditor')}>${ic('plus')} Nueva tecnología</button><button class="btn" ${A('go','ajustes')}>${ic('xls')} Importar desde Excel</button>`)+
  `<div class="flow card">${[['1','Registrar ingreso'],['2','Equipos libres'],['3','Asignar a un agente'],['4','En reparación / malo'],['5','Reparado → vuelve a libres']].map(([n,t],i)=>`<div class="fstep"><span class="step">${n}</span><span>${t}</span></div>${i<4?'<span class="farrow">→</span>':''}`).join('')}</div>
  <div class="grid ingrid">${items.map(([sk,t,d])=>`<div class="card ing"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div class="ingic">${ic(sk)}</div><button class="btn sm ghost" ${A('openTipoEditor',sk)} title="Editar formulario">${ic('edit')} Editar formulario</button></div><div class="ingt">${esc(t)}</div><p>${esc(d)}</p><div class="ingn">${DB[sk].length} registrados · ${DB[sk].filter(isLibre).length} libres</div>
    <div class="btns"><button class="btn pri" ${A('openForm',sk)}>${ic('plus')} Registrar</button><button class="btn ghost" ${A('go',COMPS.includes(sk)?'inv-'+sk:sk)}>Ver inventario</button></div>${(DB.extra[sk]||[]).length||S[sk].custom?`<div class="ingn" style="color:var(--muted)">${S[sk].custom?'Tipo personalizado · ':''}${S[sk].fields.filter(f=>f.custom).length} campo(s) adicional(es)</div>`:''}</div>`).join('')}
    <div class="card ing"><div class="ingic">${ic('servidor')}</div><div class="ingt">Equipo administrable</div><p>Servidor, switch, DVR/NVR, router o firewall, access point o UPS. El código se asigna solo según el tipo.</p><div class="ingn">${DB.admin.length} registrados</div><div class="btns"><button class="btn pri" ${A('openAdmForm')}>${ic('plus')} Registrar</button><button class="btn ghost" ${A('go','admin')}>Ver equipos</button></div></div>
    <div class="card ing newtipo" ${A('openTipoEditor')}><div class="ingic">${ic('plus')}</div><div class="ingt">Nueva tecnología</div><p>¿Llegó un tipo de equipo que no está en la lista (celulares, tablets, impresoras…)? Crea su formulario aquí.</p><div class="btns"><button class="btn">${ic('plus')} Crear formulario</button></div></div></div>
  <div class="card"><h2 class="htitle" style="font-size:15px">Últimos ingresos</h2>${last.length?`<div class="tablewrap" style="max-height:none"><table class="t"><thead><tr><th>Fecha</th><th>Tipo</th><th>Código</th><th>Detalle</th><th>Usuario</th></tr></thead><tbody>${last.map(l=>`<tr style="cursor:default"><td>${esc(fmtDT(l.ts))}</td><td>${esc(cap(l.tipo||''))}</td><td class="code">${esc(l.codigo)}</td><td>${esc(l.detalle)}</td><td>${esc(l.usuario)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hdesc" style="margin:0">Todavía no has registrado ingresos desde el aplicativo.</p>'}</div>`}

/* ========= Inventario por tipo de componente (libres + instalados) ========= */
const INV=[];
const INV_L={diadema:'Diademas',monitor:'Monitores',torre:'Torres',teclado:'Teclados',mouse:'Mouse'};
function invRows(tag){const key=S[tag].key,out=[];
  DB[tag].forEach(c=>out.push({src:'libre',sk:tag,id:c.id,v:c,code:c[key]||'',ubic:compLibre(c)?'Componentes libres':c.estado,sede:c.sede||'',agente:'',cedula:'',est:compLibre(c)?'Libre':c.estado}));
  for(const sk of EQK)if(S[sk].groups.some(g=>g[2]===tag))DB[sk].forEach(r=>{if(!hasComp(r,tag))return;
    out.push({src:'eq',sk,id:r.id,v:r,code:tag==='torre'?r.codigo:(r[key]||''),ubic:`${sk==='mesa'?'Equipo de mesa':'Portátil'} ${r.codigo}`,sede:r.sede||'',agente:r.persona||'',cedula:r.identificacion||'',est:r.estado==='Asignado'?'En uso':['Malo','En reparación','Dado de baja'].includes(r.estado)?r.estado:'Instalado'})});
  return out}
const IUI={};INV.forEach(t=>IUI[t]={q:'',ubic:'',sede:'',sort:'code',dir:1});
function invCols(tag){return CF(tag).filter(f=>f.k!==S[tag].key&&!(tag==='torre'&&f.k==='codigo')).slice(0,tag==='torre'?6:4)}
function invFiltered(tag){const u=IUI[tag],q=norm(u.q);const rows=invRows(tag).filter(x=>{
  if(u.ubic==='libre'&&x.src!=='libre')return false;if(u.ubic==='eq'&&x.src!=='eq')return false;if(u.ubic==='uso'&&x.est!=='En uso')return false;
  if(u.sede){if(u.sede==='__none'){if(x.sede)return false}else if(x.sede!==u.sede)return false}
  if(q&&!norm([x.code,x.ubic,x.agente,x.cedula,...invCols(tag).map(f=>x.v[f.k])].join(' ')).includes(q))return false;return true});
  const k=u.sort,g=x=>k in x?x[k]:x.v[k];rows.sort((a,b)=>String(g(a)??'').localeCompare(String(g(b)??''),'es',{numeric:true})*u.dir);return rows}
const estPill=e=>`<span class="pill ${{Libre:'s','En uso':'g',Instalado:'m',Malo:'b','En reparación':'w','Dado de baja':'m'}[e]||'m'}">${esc(e)}</span>`;
function vInv(tag){const u=IUI[tag],all=invRows(tag),lib=all.filter(x=>x.src==='libre').length,uso=all.filter(x=>x.est==='En uso').length;
  $('#view').innerHTML=header(`Inventario de ${/^[A-ZÁÉÍÓÚÑ0-9 ]{2,}$/.test(INV_L[tag])?INV_L[tag]:INV_L[tag].toLowerCase()}`,`Todas las ${INV_L[tag].toLowerCase()} de la empresa: las libres (listas para entregar) y las instaladas en un equipo de mesa o portátil, con el agente que las tiene.`.replace('Todas las mouse','Todos los mouse').replace(/Todas las (monitores|teclados)/,'Todos los $1').replace('las libres','libres').replace('las instaladas','instaladas'),
    `<button class="btn" ${A('exportInv',tag)}>${ic('xls')} Excel</button><button class="btn" ${A('printInv',tag)}>${ic('pdf')} PDF</button><button class="btn" ${A('go','ingreso')}>${ic('ingreso')} Registrar ingreso</button>`,
    invTabs('inv-'+tag)+`
     <div class="grid kpis" style="margin-bottom:14px">${[['Total',all.length,''],['Libres',lib,'libre'],['Instaladas en equipos',all.length-lib,'eq'],['En uso por agentes',uso,'uso']].map(([l,v,f])=>`<div class="card kpi" style="background:var(--card2)" ${A('invF',tag,f)}><div class="l">${l}</div><div class="v" style="font-size:26px">${v}</div></div>`).join('')}</div>
     <div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="iq" placeholder="Código, marca, serial, equipo, agente…" value="${esc(u.q)}"></label>
     <label class="fl"><span>Ubicación</span><select data-if="ubic"><option value="">Todas</option><option value="libre" ${u.ubic==='libre'?'selected':''}>Libres</option><option value="eq" ${u.ubic==='eq'?'selected':''}>Instaladas en equipos</option><option value="uso" ${u.ubic==='uso'?'selected':''}>En uso por agentes</option></select></label>
     <label class="fl"><span>Sede</span><select data-if="sede">${selOpts('sedes',u.sede,'Todas','Sin sede')}</select></label></div><div class="countline" id="icount"></div>`)+
   `<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="iw" style="border:0"></div></div>`;
  $('#iq').oninput=e=>{u.q=e.target.value;drawInv(tag)};$$('[data-if]').forEach(el=>el.onchange=()=>{u[el.dataset.if]=el.value;drawInv(tag)});drawInv(tag)}
function invF(tag,f){IUI[tag].ubic=f||'';vInv(tag)}
function drawInv(tag){const u=IUI[tag],rows=invFiltered(tag),cols=[['code','Código'],...invCols(tag).map(f=>[f.k,f.l]),['ubic','Ubicación'],['agente','Agente'],['sede','Sede'],['est','Estado']];
  $('#icount').textContent=`${rows.length} con estos filtros (de ${invRows(tag).length}).`;
  if(!rows.length){$('#iw').innerHTML=`<div class="empty">No hay registros. Regístralos en “Registrar ingreso”.</div>`;return}
  $('#iw').innerHTML=`<table class="t"><thead><tr>${cols.map(([k,l])=>`<th data-is="${k}">${esc(l)} ${u.sort===k?`<span class="ar">${u.dir>0?'▲':'▼'}</span>`:''}</th>`).join('')}</tr></thead><tbody>${rows.map(x=>`<tr data-sk="${x.sk}" data-id="${x.id}">${cols.map(([k])=>{const v=k in x?x[k]:x.v[k];
    if(k==='est')return `<td>${estPill(v)}</td>`;if(k==='code')return `<td class="code">${v?esc(v):'<span style="color:var(--muted)">s/c</span>'}</td>`;if(k==='ubic')return `<td>${x.src==='libre'?`<span class="pill s">Libre</span>`:esc(v)}</td>`;return `<td title="${esc(v??'')}">${isPend(v)?'<span class="pend">PENDIENTE</span>':esc(v??'')}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
  $$('#iw th').forEach(th=>th.onclick=()=>{const k=th.dataset.is;if(u.sort===k)u.dir*=-1;else{u.sort=k;u.dir=1}drawInv(tag)});
  $$('#iw tbody tr').forEach(tr=>tr.onclick=()=>openDetail(tr.dataset.sk,tr.dataset.id))}
function invData(tag){const cols=invCols(tag);return invFiltered(tag).map(x=>{const o={'Código':x.code};cols.forEach(f=>o[f.l]=x.v[f.k]??'');Object.assign(o,{'Ubicación':x.src==='libre'?'Libre':x.ubic,'Agente':x.agente,'Cédula':x.cedula,'Sede':x.sede,'Estado':x.est});return o})}
function exportInv(tag){const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(invData(tag)),INV_L[tag]);writeWB(wb,`Inventario_${INV_L[tag]}_${today()}.xlsx`)}
function printInv(tag){const d=invData(tag),h=d.length?Object.keys(d[0]):['Código'];$('#print').innerHTML=`<div class="ph"><div><h1>Inventario de ${esc(INV_L[tag].toLowerCase())}</h1><div>InConexion · Inventario de Activos Tecnológicos</div></div><div style="text-align:right">${d.length} registros<br>${esc(fmtDT(nowLocal()))}</div></div><table><thead><tr>${h.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${d.map(o=>`<tr>${h.map(x=>`<td>${esc(o[x])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;doPrint(true)}
/* secciones del menú plegables */
let NAVC={};try{NAVC=JSON.parse(INV_STORE.getItem(LS+'_navc')||'{}')}catch(e){}
function toggleSec(n){NAVC[n]=!NAVC[n];try{INV_STORE.setItem(LS+'_navc',JSON.stringify(NAVC))}catch(e){}drawNav()}

/* ========= Gráficas amigables: torta, barras agrupadas, barras horizontales y líneas ========= */
const CC={sky:'#3CA0DC',purple:'#7b6cf2',green:'#64B450',orange:'#f0a35a',red:'#ef7070',gray:'#5f7884',teal:'#2fc4b2',yellow:'#e8c547'};
const pct=(v,t)=>t?Math.round(v*1000/t)/10:0;
function donut(items,centerLabel){const tot=items.reduce((a,b)=>a+b.value,0),cx=100,cy=100,R=86,r=56;let a0=-Math.PI/2,g='';
  const pt=(rad,a)=>`${(cx+rad*Math.cos(a)).toFixed(2)} ${(cy+rad*Math.sin(a)).toFixed(2)}`;
  items.forEach(it=>{if(!it.value)return;const f=it.value/tot,tip=`${it.label}: ${it.value} (${pct(it.value,tot)}%)`;
    if(f>0.9999){g+=`<circle class="seg" cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="${it.color}" stroke-width="${R-r}" data-tip="${esc(tip)}" ${it.act||''}/>`;return}
    const a1=a0+f*2*Math.PI,lg=f>.5?1:0;
    g+=`<path class="seg" d="M ${pt(R,a0)} A ${R} ${R} 0 ${lg} 1 ${pt(R,a1)} L ${pt(r,a1)} A ${r} ${r} 0 ${lg} 0 ${pt(r,a0)} Z" fill="${it.color}" stroke="#102530" stroke-width="2" data-tip="${esc(tip)}" ${it.act||''}/>`;a0=a1});
  if(!tot)g=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="#1f3b48" stroke-width="${R-r}"/>`;
  return `<div class="donut"><svg viewBox="0 0 200 200">${g}<text x="100" y="98" text-anchor="middle" font-size="30" font-weight="800" fill="#fff">${tot}</text><text x="100" y="120" text-anchor="middle" font-size="12" fill="#a9c0cb">${esc(centerLabel)}</text></svg>
   <div class="dleg">${items.map(it=>`<div class="drow" ${it.act||''} data-tip="${esc(it.hint||it.label)}"><i style="background:${it.color}"></i><span class="dl1">${esc(it.label)}</span><b>${it.value}</b><span class="dp">${pct(it.value,tot)}%</span></div>`).join('')}</div></div>`}
function hbars(rows,series,fmt=v=>v){const max=Math.max(1,...rows.map(r=>r.vals.reduce((a,b)=>a+b,0)));
  return `<div class="hb ${fmt.money?'money':''}">${rows.map(r=>{const t=r.vals.reduce((a,b)=>a+b,0);return `<div class="hrow" ${r.act||''}><span class="hl" title="${esc(r.label)}">${esc(r.label)}</span><span class="ht">${r.vals.map((v,i)=>v?`<span class="hs" style="width:${v/max*100}%;background:${series[i].color}" data-tip="${esc(r.label)} · ${esc(series[i].name)}: ${esc(fmt(v))}"></span>`:'').join('')}</span><span class="hv">${esc(fmt(t))}</span></div>`}).join('')}</div>`}
function gbar(cats,series,acts,xTitle){const W=640,H=280,L=40,Rr=12,T=22,B=xTitle?62:46,pw=W-L-Rr,ph=H-T-B,n=Math.max(1,cats.length),ns=series.length;
  const mx=niceMax(Math.max(1,...series.flatMap(s=>s.vals))),slot=pw/n,gw=Math.min(slot*.78,ns*46),bw=gw/ns;let g='';
  for(let i=0;i<=5;i++){const y=T+ph-ph*i/5;g+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="#1f3b48"/><text x="${L-8}" y="${y+4}" text-anchor="end" font-size="12" fill="#a9c0cb">${+(mx*i/5).toFixed(1)}</text>`}
  cats.forEach((c,i)=>{const x0=L+slot*i+(slot-gw)/2;let bars='';
    series.forEach((s,j)=>{const v=s.vals[i]||0,h=ph*v/mx,x=x0+j*bw+2,y=T+ph-h;
      bars+=`<rect class="b" x="${x}" y="${y}" width="${bw-4}" height="${Math.max(h,v?2:0)}" rx="4" fill="${s.color}" data-tip="${esc(c)} · ${esc(s.name)}: ${v}"/><text x="${x+(bw-4)/2}" y="${y-6}" text-anchor="middle" font-size="12" font-weight="800" fill="${v?'#e2edf2':'#55707c'}">${v}</text>`});
    const xl=wrapLab(c,14).map((ln,k)=>`<text x="${L+slot*i+slot/2}" y="${T+ph+20+k*15}" text-anchor="middle" font-size="12" fill="#a9c0cb">${esc(ln)}</text>`).join('');
    g+=`<g class="bar" ${acts&&acts[i]?acts[i]:''}>${bars}${xl}</g>`});
  if(xTitle)g+=`<text x="${L+pw/2}" y="${H-6}" text-anchor="middle" font-size="12.5" fill="#a9c0cb">${esc(xTitle)}</text>`;
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${g}</svg></div>`}
function linechart(cats,series){const W=1200,H=250,L=44,Rr=40,T=18,B=34,pw=W-L-Rr,ph=H-T-B,n=cats.length;
  const mx=niceMax(Math.max(1,...series.flatMap(s=>s.vals))),X=i=>L+(n<2?pw/2:pw*i/(n-1)),Y=v=>T+ph-ph*v/mx;let g='';
  for(let i=0;i<=5;i++){const y=T+ph-ph*i/5;g+=`<line x1="${L}" x2="${W-Rr}" y1="${y}" y2="${y}" stroke="#1f3b48"/><text x="${L-8}" y="${y+4}" text-anchor="end" font-size="12" fill="#a9c0cb">${+(mx*i/5).toFixed(1)}</text>`}
  cats.forEach((c,i)=>g+=`<text x="${X(i)}" y="${H-10}" text-anchor="middle" font-size="12.5" fill="#a9c0cb">${esc(c)}</text>`);
  series.forEach(s=>{const pts=s.vals.map((v,i)=>`${X(i)},${Y(v)}`).join(' ');
    g+=`<polygon points="${X(0)},${T+ph} ${pts} ${X(n-1)},${T+ph}" fill="${s.color}" opacity=".10"/><polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`+
      s.vals.map((v,i)=>`<circle cx="${X(i)}" cy="${Y(v)}" r="5.5" fill="#102530" stroke="${s.color}" stroke-width="3" data-tip="${esc(cats[i])} · ${esc(s.name)}: ${v}"/>`).join('')});
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${g}</svg></div>`}
const legendOf=series=>`<div class="legend">${series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>`;
function goC(mode,tipo){sinFiltros(mode);CUI[mode].tipo=tipo||'';go(mode)}
/* tooltip */
(()=>{const t=document.createElement('div');t.id='tip';document.body.appendChild(t);
  document.addEventListener('mousemove',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(!el){t.style.opacity=0;return}
    t.textContent=el.dataset.tip;t.style.opacity=1;const x=Math.min(e.clientX+14,innerWidth-t.offsetWidth-10),y=e.clientY+16+t.offsetHeight>innerHeight?e.clientY-t.offsetHeight-10:e.clientY+16;t.style.left=x+'px';t.style.top=y+'px'})})();

/* SinCo (24/12/2026): los de la vista Agentes: las personas activas en Gestión humana, con su registro de aquí. */
const agLista=()=>window.GH?GH.activos().map(e=>DB.agentes.find(a=>a.ghId===e.id)||{id:'-'}):DB.agentes;
function panelTypes(){return [['','Todos'],...EQK.map(k=>[k,S[k].label]),...COMPS.map(k=>[k,S[k].short||S[k].label]),['admin','Administrables']]}
const CATS_=[['uso','En uso',CC.green,'asignados'],['libre','Libres',CC.sky,'libres'],['rep','En reparación',CC.orange,'reparacion'],['malo','Malos',CC.red,'malos'],['baja','Dados de baja',CC.gray,'']];
function catOf(r){if(isAsg(r))return 'uso';const e=r.estado;return e==='En reparación'?'rep':e==='Malo'?'malo':e==='Dado de baja'?'baja':isLibre(r)?'libre':'otro'}
const marcaOf=(sk,r)=>{const f=S[sk].fields.find(x=>/^marca/.test(x.k));return f?r[f.k]:''};
/* todos los elementos del inventario (equipos + componentes libres e instalados) */
function panelPool(t){const out=[];if(!t||t==='admin')DB.admin.forEach(x=>out.push({t:'admin',cat:admCat(x),sede:x.sede||'',op:'',marca:x.marca||'',r:x,eq:0}));if(t==='admin')return out;
  EQK.forEach(sk=>{if(t&&t!==sk)return;DB[sk].forEach(r=>out.push({t:sk,cat:catOf(r),sede:r.sede||'',op:r.operacion||'',marca:marcaOf(sk,r)||'',r,eq:1}))});
  COMPS.forEach(tag=>{if(t&&t!==tag)return;invRows(tag).forEach(x=>{if(!t&&tag==='torre'&&x.src==='eq')return;
    const cat=x.src==='libre'?(compLibre(x.v)?'libre':x.v.estado==='En reparación'?'rep':x.v.estado==='Malo'?'malo':'baja'):catOf(x.v);
    const marca=x.src==='libre'?marcaOf(tag,x.v):(()=>{const f=CF(tag).find(f=>/^marca/.test(f.k));return f?x.v[f.k]:''})();
    out.push({t:tag,cat,sede:x.sede||'',op:x.src==='eq'?(x.v.operacion||''):'',marca:marca||'',r:x.v,eq:0})})});
  return out}
const PFILT={t:''};
function setPT(t){PFILT.t=t||'';vPanel()}
function vPanel(){
  const m=DB.torre,p=DB.portatil,cnt=(a,f)=>a.filter(f).length,all=[...m,...p],t=PFILT.t,tl=(panelTypes().find(x=>x[0]===t)||['','Todos'])[1];
  const k=[/* SinCo (29/12/2026) */INV_EQUIPOS.tarjeta(),['libres','Libres',comboAll('libres').length,'Equipos y elementos disponibles'],['reparacion','En reparación',comboAll('reparacion').length,'Pendientes por arreglo'],['malos','Malos',comboAll('malos').length,'No se pueden entregar'],['torre','Torres',m.length,`${cnt(m,isAsg)} asignados · ${cnt(m,isLibre)} libres`],
    ['portatil','Portátiles',p.length,`${cnt(p,r=>r.propiedad==='InConexion')} propios · ${cnt(p,r=>esRenta(r.propiedad))} alquilados`],['agentes','Agentes',agLista().length,`${agLista().filter(a=>equiposDe(a.id).length).length} con equipo asignado`],['actas','Actas pendientes',DB.actas.filter(a=>actaSt(a)!=='firmada').length,'Por completar o firmar']];
  const P=panelPool(t),CATS=P.some(x=>x.cat==='otro')?[...CATS_,['otro','Otro estado',CC.purple,'']]:CATS_,sub=s=>`<p class="csub">${s}</p>`,elemW=t==='admin'?'equipos administrables':t&&!isEq(t)?(S[t].short||S[t].label).toLowerCase():t?'equipos':'elementos';
  const lsk=t&&(isEq(t)||COMPS.includes(t))?t:'torre',goList='*'+(t==='admin'?'admin':t?(isEq(t)?t:'inv-'+t):'inventario');
  // 1. estado
  const est=CATS.map(([c,l,col,mode])=>({label:t==='admin'?({uso:'Activos',libre:'Disponibles',rep:'En mantenimiento',malo:'Fuera de servicio',baja:'Dados de baja'})[c]:l,value:P.filter(x=>x.cat===c).length,color:col,act:t==='admin'?A('admEstado',({uso:'Activo',libre:'Disponible',rep:'En mantenimiento',malo:'Fuera de servicio',baja:'Dado de baja'})[c]):mode?A('goC',mode,t):c==='otro'?(t?A('goF',t,'estado','__otro'):A('go',goList)):A('goF',isEq(lsk)?lsk:'torre','estado','Dado de baja')}));
  // 2. rendimiento (solo equipos con RAM)
  const RP=P.filter(x=>x.eq&&(x.t==='torre'||x.t==='portatil'));
  const rend=REND_K.map(kk=>({label:`${REND[kk][0]} (${REND[kk][1]})`,value:RP.filter(x=>rendOf(x.r)===kk).length,color:REND[kk][2],act:A('goF',t==='portatil'?'portatil':'torre','rend',kk)}));
  // 3. sede y 4. operación: barras apiladas por estado
  const ser=CATS.map(([c,l,col])=>({name:l,color:col}));
  const sedes=[...new Set([...DB.lists.sedes,...P.map(x=>x.sede).filter(Boolean)])];if(P.some(x=>!x.sede))sedes.push('Sin sede');
  const sedeRows=sedes.map(s=>({label:s,vals:CATS.map(([c])=>P.filter(x=>(s==='Sin sede'?!x.sede:x.sede===s)&&x.cat===c).length),act:t==='admin'?A('admSede',s==='Sin sede'?'__none':s):isEq(lsk)?A('goF',lsk,'sede',s==='Sin sede'?'__none':s):A('go',goList)})).filter(r=>r.vals.some(v=>v));
  const ops=[...DB.lists.operaciones,...new Set(P.map(x=>x.op).filter(o=>o&&!DB.lists.operaciones.includes(o)))];
  const opRows=ops.map(o=>({label:o,vals:CATS.map(([c])=>P.filter(x=>x.op===o&&x.cat===c).length),act:A('goF',isEq(lsk)?lsk:'torre','operacion',o)})).filter(r=>r.vals.some(v=>v));
  const sinOp=P.filter(x=>!x.op);if(sinOp.length)opRows.push({label:'Sin operación',vals:CATS.map(([c])=>sinOp.filter(x=>x.cat===c).length),act:t==='admin'?A('go',goList):A('goF',isEq(lsk)?lsk:'torre','operacion','__none')});
  // 5. tipos (solo en Todos) o marcas
  const typeRows=panelTypes().slice(1).map(([kk,l])=>({label:l,vals:CATS.map(([c])=>P.filter(x=>x.t===kk&&x.cat===c).length),act:A('setPT',kk)})).filter(r=>r.vals.some(v=>v));
  const mk={};P.forEach(x=>{const v=realV(x.marca)?String(x.marca).trim().toUpperCase():'Sin dato';mk[v]=(mk[v]||0)+1});const mkRows=Object.entries(mk).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([l,v])=>({label:l,vals:[v],act:A('go',goList)}));
  // 6. movimientos
  const months=[];const d0=new Date();for(let i=5;i>=0;i--){const d=new Date(d0.getFullYear(),d0.getMonth()-i,1);months.push([`${d.getFullYear()}-${p2(d.getMonth()+1)}`,d.toLocaleDateString('es-CO',{month:'short',year:'2-digit'}).replace('.','').replace(' de ',' ')])}
  const tOne=t==='admin'?'administrable':t?S[t].one:'';const byM=f=>months.map(([key])=>DB.log.filter(l=>String(l.ts).startsWith(key)&&(!t||l.tipo===tOne)&&f(l)).length);
  const mov=[{name:'Ingresos',color:CC.sky,vals:byM(l=>l.accion==='Registro nuevo')},{name:'Asignaciones',color:CC.green,vals:byM(l=>/^Asignación a agente|^Asignado desde libres|^Componente asignado/.test(l.accion))},
    {name:'Devoluciones',color:CC.purple,vals:byM(l=>/^Devolución de equipo|^Componente retirado|^Liberado/.test(l.accion))},{name:'Daños y reparaciones',color:CC.red,vals:byM(l=>l.accion==='Cambio de estado'&&/→ (Malo|En reparación)/.test(l.detalle))}];
  // valor de compra y renta
  const VP=P.filter(x=>x.cat!=='baja'),nv=v=>Number(v)||0,provs=[...new Set(VP.filter(x=>esRenta(x.r.propiedad)&&nv(x.r.renta)).map(x=>x.r.propiedad))];
  const PCOL=[CC.orange,CC.purple,CC.yellow,CC.teal,CC.red,CC.sky];const rser=provs.map((n,i)=>({name:n,color:PCOL[i%PCOL.length]}));
  const vGroups=t?[...new Set([...DB.lists.sedes,...VP.map(x=>x.sede||'Sin sede')])].map(sd=>[sd,x=>(x.sede||'Sin sede')===sd,A('go',goList)]):panelTypes().slice(1).map(([kk,l])=>[l,x=>x.t===kk,A('setPT',kk)]);
  const compraRows=vGroups.map(([l,f,act])=>({label:l,vals:[VP.filter(x=>f(x)&&!esRenta(x.r.propiedad)).reduce((a,x)=>a+nv(x.r.precio),0)],act})).filter(r=>r.vals[0]||!t);
  const rentaRows=vGroups.map(([l,f,act])=>({label:l,vals:provs.map(pv=>VP.filter(x=>f(x)&&x.r.propiedad===pv).reduce((a,x)=>a+nv(x.r.renta),0)),act})).filter(r=>r.vals.some(v=>v));
  const totC=VP.reduce((a,x)=>a+(esRenta(x.r.propiedad)?0:nv(x.r.precio)),0),totR=VP.reduce((a,x)=>a+(esRenta(x.r.propiedad)?nv(x.r.renta):0),0),sinP=VP.filter(x=>!nv(x.r.precio)&&!esRenta(x.r.propiedad)).length;
  const MF=Object.assign(v=>money(v),{money:1}),porQ=t?'por sede':'por elemento';
  // calidad
  const agFalta=DB.agentes.filter(a=>!a.nombre||!a.cedula).length,dM=dupSet('torre'),dP=dupSet('portatil');
  const q=[['Torres con datos PENDIENTE',cnt(m,r=>pendCount(r)),'w',A('goF','torre','pend','1')],['Portátiles con datos PENDIENTE',cnt(p,r=>pendCount(r)),'w',A('goF','portatil','pend','1')],
    ['Torres sin sede',cnt(m,r=>!r.sede),'w',A('goF','torre','sede','__none')],['Torres sin operación',cnt(m,r=>!r.operacion),'s',A('goF','torre','operacion','__none')],
    ['Códigos repetidos en torres',dM.size,'b',A('goF','torre','dup','1'),[...dM].join(', ')],['Códigos repetidos en portátiles',dP.size,'b',A('goF','portatil','dup','1'),[...dP].join(', ')],['Agentes sin nombre o sin cédula',agFalta,'w',A('goAgFalta')],
    ['Actas pendientes por firmar o completar',DB.actas.filter(a=>actaSt(a)!=='firmada').length,'w',A('go','*actas')],['Actas atrasadas (3+ días hábiles)',DB.actas.filter(a=>actaSt(a)!=='firmada'&&habiles(a.creada)>=3).length,'b',A('acGoLate')]];
  const card=(ttl,s,body,foot,wide)=>`<div class="card chartcard" ${wide?'style="grid-column:1/-1"':''}><div class="top"><span class="ttl">${ttl}</span></div>${sub(s)}${body}${foot?`<div class="foot">${foot}</div>`:''}</div>`;
  const tot=P.length;
  $('#view').innerHTML=`
  ${header('Panel general','',
    `<button class="btn" ${A('exportAll')}>${ic('xls')} Excel</button><button class="btn" ${A('go','ingreso')}>${ic('ingreso')} Registrar ingreso</button>`,
    `<div class="pfilter"><span class="pfl">Ver gráficas de:</span><div class="pills">${panelTypes().map(([kk,l])=>`<button class="pillbtn ${t===kk?'on':''}" ${A('setPT',kk)}>${t===kk?'✓ ':''}${esc(l)}</button>`).join('')}</div></div>`)}
  ${!DB.lastBackup?`<div class="banner"><span>Los datos se guardan en SinCo, para todas las personas de Sistemas. Si quieres una copia, descárgala aquí.</span><button class="btn sm" ${A('backupJSON')}>Descargar copia</button></div>`:''}
  <div class="grid kpis">${k.map(x=>`<div class="card kpi" ${A('go','*'+x[0])}><div class="l">${ic(x[0])}${x[1]}</div><div class="v">${x[2]}</div><div class="d">${x[3]}</div></div>`).join('')}</div>
  <div class="grid two">
    ${card(`¿En qué estado están ${t==='admin'?'los equipos administrables':t?(fem(t)?'las ':'los ')+esc(tl.toLowerCase()):'los equipos y elementos'}?`,t==='admin'?'Servidores, switches, DVR/NVR, routers, access points y UPS: activos, disponibles, en mantenimiento, fuera de servicio o dados de baja.':`${esc(tl)}: cuántos están en uso, libres, en reparación, malos o dados de baja.${t&&!isEq(t)?' Las instaladas en un equipo toman el estado de ese equipo.':''}${!t?' Los administrables activos cuentan como en uso.':''}`,donut(est,elemW),`<span class="sum">${pct(est[0].value,tot)}% en uso · ${est[1].value} libres para entregar</span><button class="btn" ${A('goC','libres',t)}>Ver libres</button>`)}
    ${RP.length?card('Rendimiento según la memoria RAM','Torres y portátiles. Bajo: menos de 8 GB · Medio: 8 a 15 GB · Alto: 16 GB o más.',donut(rend,'equipos'),`<span class="sum">${rend[0].value?`${rend[0].value} equipo(s) con rendimiento bajo: candidatos para ampliar memoria`:'Ningún equipo con rendimiento bajo'}</span><button class="btn" ${A('goF',t==='portatil'?'portatil':'torre','rend','bajo')}>Ver rendimiento bajo</button>`)
      :card('Rendimiento según la memoria RAM',`El rendimiento por RAM aplica a torres y portátiles, no a ${esc(tl.toLowerCase())}.`,`<div class="empty" style="padding:40px 10px">Elige “Todos”, “Torres” o “Portátiles” para ver esta gráfica.</div>`)}
    ${!t?card('¿Cuántos hay de cada tipo?','Todos los equipos y elementos registrados, por tipo y estado. Haz clic en un tipo para ver solo sus gráficas.',legendOf(ser)+hbars(typeRows,ser),`<span class="sum">${tot} elementos en total</span><button class="btn" ${A('go','inventario')}>Ver inventario</button>`):''}
    ${card(`${esc(cap(elemW))} por sede`,'Cantidad por sede, separada por estado.',legendOf(ser)+hbars(sedeRows,ser),`<span class="sum">${P.filter(x=>!x.sede).length} sin sede registrada</span><button class="btn" ${A('go',goList)}>Ver datos</button>`)}
    ${card(`${esc(cap(elemW))} por operación`,'Por departamento u operación del equipo donde están, separada por estado.',legendOf(ser)+hbars(opRows,ser),`<span class="sum">${sinOp.length} sin operación asignada</span><button class="btn" ${A('go',goList)}>Ver datos</button>`)}
    ${card('Marcas más comunes',`Marcas de ${esc(tl.toLowerCase())}.`,hbars(mkRows,[{name:'Cantidad',color:CC.teal}]),`<span class="sum">${tot} registrados</span><button class="btn" ${A('go',goList)}>Ver datos</button>`)}
    ${card(`Valor ${t==='admin'?'de los equipos administrables':t?(fem(t)?'de las ':'de los ')+esc(tl.toLowerCase()):'del inventario'} ${porQ}`,'Suma del precio de compra de los elementos propios de InConexion que están en uso, libres, en reparación o malos (no cuenta lo dado de baja ni lo rentado).'+(t?'':' Haz clic en un tipo para verlo por sede.'),compraRows.some(r=>r.vals[0])?hbars(compraRows,[{name:'Valor de compra',color:CC.green}],MF):`<div class="empty" style="padding:40px 10px">Aún no hay precios registrados. Agrégalos en el campo “Precio” al registrar o editar cada elemento.</div>`,`<span class="sum">Total: <b>${money(totC)||'$ 0'}</b> · ${sinP} propio(s) sin precio</span><button class="btn" ${A('go',goList)}>Ver datos</button>`)}
    ${card(`Renta mensual ${porQ}`,'Lo que se paga cada mes por elementos de proveedores diferentes a InConexion, separado por proveedor.',rentaRows.length?legendOf(rser)+hbars(rentaRows,rser,MF):`<div class="empty" style="padding:40px 10px">No hay elementos rentados con precio de renta registrado.</div>`,`<span class="sum">Total al mes: <b>${money(totR)||'$ 0'}</b> · ${VP.filter(x=>esRenta(x.r.propiedad)).length} elemento(s) de proveedores</span><button class="btn" ${A('go',goList)}>Ver datos</button>`)}
    <div class="card"><span class="htitle" style="font-size:15px;min-width:0">Calidad de los datos</span>${sub('Datos que conviene completar o corregir.')}<ul class="qlist">${q.map(x=>`<li><span>${esc(x[0])}${x[4]?`<br><small>${esc(x[4])}</small>`:''}</span><span style="display:flex;gap:10px;align-items:center"><span class="pill ${x[1]?x[2]:'g'}">${x[1]}</span>${x[1]?`<button class="btn sm" ${x[3]}>Ver</button>`:''}</span></li>`).join('')}</ul></div>
    ${card('Movimientos de los últimos 6 meses',`${esc(tl)}: lo que ingresa, se asigna, se devuelve o se daña cada mes.`,legendOf(mov)+linechart(months.map(x=>x[1]),mov),`<span class="sum">Este mes: ${mov.map(s=>`${s.vals[5]} ${s.name.toLowerCase()}`).join(' · ')}</span><button class="btn" ${A('go','*historial')}>Ver historial</button>`,true)}
  </div>`;}

/* ========= Tipos de tecnología y formularios personalizables ========= */
const FT=[['text','Texto corto'],['area','Texto largo'],['num','Número'],['date','Fecha'],['sel','Lista desplegable'],['chk','Sí / No']];
const ICONS=[['otro','Otros'],['cable','Cable'],['hdmi','HDMI / conector'],['usb','USB'],['cargador','Cargador'],['adaptador','Adaptador'],['memoria','Memoria / disco'],['servidor','Servidor'],['red','Red / router'],['celular','Celular'],['tablet','Tablet'],['impresora','Impresora'],['proyector','Proyector'],['camara','Cámara'],['parlante','Parlante'],['diadema','Audio'],['monitor','Pantalla'],['portatil','Portátil'],['teclado','Teclado'],['mouse','Mouse']];
const customField=cf=>F(cf.k,cf.l,{x:[cf.l],t:cf.t,o:cf.t==='sel'?'opt_'+cf.k:undefined,req:cf.req?1:0,custom:1});
function buildSchema(t){const code=F('codigo','Código',{req:1,code:1,x:['codigo']}),cust=t.fields.map(customField);
  const uno=t.rango==='torres',aio=uno&&INV_EQUIPOS.esTodoEnUno(t),base=[F('marca','Marca',{up:1}),F('modelo','Modelo'),...(uno?[F('serial',aio?'Serial del todo en uno':'Serial de la torre',{opc:1,x:['serial','serial de la torre']}),...PC()]:[F('serial','Serial')])];/* SinCo (28 y 30/12/2026) */
  const sch={label:t.label,short:t.label,one:t.one,nuevo:`Registrar ${t.one}`,sheet:t.label.slice(0,31),key:'codigo',icon:t.icon,custom:1,asignable:!!t.asig};
  if(t.asig){sch.groups=[['Identificación',[code,F('nom','Nombre del equipo'),F('fecha','Fecha y hora de registro',{t:'datetime'}),F('estado','Estado',{t:'sel',o:'estados'}),F('administrable','Equipo administrable',{t:'chk',hide:1}),F('fechaestado','Fecha del último cambio de estado',{t:'datetime',hide:1}),F('tecnico','Técnico / proveedor de reparación',{hide:1})]],
      [aio?'Todo en uno':'Datos del equipo',[...base,...cust,...(uno&&!aio?[PANTALLA_ANTES()]:[])]],...(aio?[PANTALLA()]:[]),COSTO(),['Ubicación',[F('sede','Sede',{t:'sel',o:'sedes'}),F('operacion','Departamento / operación',{t:'sel',o:'operaciones'}),F('motivo','Motivo / novedad'),F('adicionales','Adicionales',{t:'area'})]],
      ['Agente asignado',[F('persona','Nombre del agente',{x:['persona a cargo','agente']}),F('identificacion','Cédula del agente',{x:['cedula agente','cedula']}),F('fechaasig','Fecha de asignación',{t:'datetime'})],'agente']];
    sch.cols=[['codigo','Código'],['nom','Nombre'],['marca','Marca'],['modelo','Modelo'],['serial','Serial'],...cust.slice(0,2).map(f=>[f.k,f.l]),['sede','Sede'],['persona','Agente'],['identificacion','Cédula'],['estado','Estado'],['_asig','Acciones']]}
  else{sch.groups=[[cap(t.one),[code,...base,...cust,F('fecha','Fecha de ingreso',{t:'datetime'}),F('sede','Sede',{t:'sel',o:'sedes'}),F('novedad','Novedad',{t:'area'})]],COSTO()];
    sch.cols=[['codigo','Código'],['marca','Marca'],['modelo','Modelo'],['serial','Serial'],...cust.slice(0,2).map(f=>[f.k,f.l]),['sede','Sede'],['fecha','Ingreso'],['novedad','Novedad']]}
  return sch}
function indexSchema(sk){const s=S[sk];s.fields=s.groups.flatMap(g=>g[1]);s.F={};s.A={};s.fields.forEach(f=>{s.F[f.k]=f;[f.k,exportName(f),...(f.x||[]),f.l].forEach(a=>{const n=norm(a);if(!(n in s.A))s.A[n]=f.k})})}
const BASE_GROUPS={};
const BASE_COLS={};
function modSchema(sk){const M=DB.baseMods[sk]||{},s=S[sk];if(!BASE_COLS[sk]||s.custom)BASE_COLS[sk]=s.cols.slice();
  s.groups=s.groups.map(([g,fs,tag])=>[g,fs.filter(f=>f.custom||!(M[f.k]&&M[f.k].removed)).map(f=>{const m=M[f.k];return m&&!f.custom?{...f,l:m.l||f.l,req:m.req!=null?(m.req?1:0):f.req}:f}),tag]).filter(g=>g[1].length||g[2]==='agente');
  indexSchema(sk);s.cols=BASE_COLS[sk].filter(([k])=>k.startsWith('_')||s.F[k]).map(([k,l])=>[k,M[k]&&M[k].l?M[k].l:l])}
function applyCustom(){if(!DB.tipos)DB.tipos=[];if(!DB.extra)DB.extra={};if(!DB.baseMods)DB.baseMods={};
  // quitar tipos que ya no existen
  for(const k of Object.keys(S))if(S[k].custom&&!DB.tipos.some(t=>t.key===k)){delete S[k];[KINDS,COMPS,EQK,INV,VALID].forEach(a=>{let i;while((i=a.indexOf(k))>-1)a.splice(i,1)});let j=VALID.indexOf('inv-'+k);if(j>-1)VALID.splice(j,1)}
  for(const t of DB.tipos){S[t.key]=buildSchema(t);modSchema(t.key);if(!DB[t.key])DB[t.key]=[];
    if(!KINDS.includes(t.key))KINDS.push(t.key);
    [COMPS,EQK,INV].forEach(a=>{const i=a.indexOf(t.key);if(i>-1)a.splice(i,1)});
    if(t.asig)EQK.push(t.key);else{COMPS.push(t.key);INV.push(t.key);INV_L[t.key]=t.label;TAG_LABEL[t.key]=t.label+' libres';if(!IUI[t.key])IUI[t.key]={q:'',ubic:'',sede:'',sort:'code',dir:1};if(!VALID.includes('inv-'+t.key))VALID.push('inv-'+t.key)}
    if(!VALID.includes(t.key))VALID.push(t.key);if(!UI[t.key])UI[t.key]=Object.assign({sort:'codigo',dir:1},BLANKF)}
  // campos adicionales en formularios existentes
  for(const sk of Object.keys(S)){if(S[sk].custom)continue;if(!BASE_GROUPS[sk])BASE_GROUPS[sk]=S[sk].groups.slice();
    const ex=(DB.extra[sk]||[]).map(customField);S[sk].groups=BASE_GROUPS[sk].slice();
    if(ex.length){const gi=S[sk].groups.findIndex(g=>g[2]==='agente');const grp=['Campos adicionales',ex];if(gi>-1)S[sk].groups.splice(gi,0,grp);else S[sk].groups.push(grp)}
    modSchema(sk)}
  for(const sk of Object.keys(S))(S[sk].fields||[]).forEach(f=>{if(f.custom&&f.t==='sel'&&!DB.lists[f.o])DB.lists[f.o]=[]})}
/* --- editor --- */
let TED=null;
function openTipoEditor(sk){const isNew=!sk,base=sk&&!S[sk].custom;const t=isNew?{key:'',label:'',one:'',gen:'m',desc:'',icon:'otro',asig:false,fields:[]}:base?{fields:JSON.parse(JSON.stringify(DB.extra[sk]||[]))}:JSON.parse(JSON.stringify(DB.tipos.find(x=>x.key===sk)));
  TED={sk,isNew,base,t,opts:{},mods:JSON.parse(JSON.stringify((sk&&DB.baseMods[sk])||{})),clicks:{},drop:{}};t.fields.forEach(f=>{if(f.t==='sel')TED.opts[f.k]=(DB.lists['opt_'+f.k]||[]).join(', ')});drawTipoEditor()}
function fixedNames(){const {sk,base,t}=TED;let fs;
  if(base)fs=origFields(sk).filter(f=>!f.hide&&!(TED.mods[f.k]||{}).removed&&!TED.drop[f.k]).map(f=>({l:(TED.mods[f.k]||{}).l||f.l,g:f._g}));
  else fs=buildSchema({...t,label:t.label||'x',one:t.one||'x',fields:[]}).groups.flatMap(g=>g[1].filter(f=>!f.hide).map(f=>({l:(TED.mods[f.k]||{}).l||f.l,g:g[0]})));
  return fs}
function dupOf(i){const f=TED.t.fields[i];const n=norm(f.l);if(!n)return '';const fx=fixedNames().find(x=>norm(x.l)===n);if(fx)return `Ya existe el campo “${fx.l}” en ${fx.g}. No hace falta crearlo de nuevo.`;
  const j=TED.t.fields.findIndex((x,k)=>k!==i&&!TED.drop[x.k]&&norm(x.l)===n);return j>-1?`Este nombre ya lo usa otro campo adicional.`:''}
const LOCKED=['estado','administrable','fechaestado','tecnico','persona','identificacion','fechaasig',/* SinCo: el código depende de él */'propiedad'];
function origFields(sk){if(!sk)return [];if(S[sk].custom){const t=DB.tipos.find(x=>x.key===sk);return buildSchema({...t,fields:[]}).groups.flatMap(g=>g[1].map(f=>({...f,_g:g[0]})))}return (BASE_GROUPS[sk]||S[sk].groups).flatMap(g=>g[1].map(f=>({...f,_g:g[0]})))}
const dataCount=(sk,k)=>sk&&DB[sk]?DB[sk].filter(r=>r[k]!=null&&r[k]!==''&&r[k]!=='N/A').length:0;
const FTL=t=>t==='datetime'?'Fecha y hora':(FT.find(x=>x[0]===t)||FT[0])[1];
function delWarn(k,n){const c=TED.clicks[k]||0;if(TED.drop[k])return `<div class="fwarn ok">Se eliminará al guardar${n?` junto con la información de ${n} registro(s)`:''}. <a href="#" data-undo="${k}">Deshacer</a></div>`;
  if(!c)return '';return `<div class="fwarn">⚠ <b>Alerta de seguridad:</b> este campo tiene información en <b>${n}</b> registro(s). Si lo eliminas, <b>se pierde toda esa información</b> y no se puede recuperar. Haz clic en ✕ <b>${3-c}</b> ${3-c===1?'vez':'veces'} más para confirmar.</div>`}
function clickDel(k,isCustom,i){const n=dataCount(TED.sk,k);
  if(!n){TED.drop[k]=true}else{TED.clicks[k]=(TED.clicks[k]||0)+1;if(TED.clicks[k]>=3){TED.drop[k]=true;delete TED.clicks[k]}}
  drawTipoEditor()}
function drawTipoEditor(){const {sk,isNew,base,t}=TED,hasRecs=sk&&DB[sk]&&DB[sk].length;
  const head=base?`<div class="note">Edita el formulario de <b>${esc((S[sk].short||S[sk].label).toLowerCase())}</b>: cambia el nombre de los campos, márcalos como obligatorios, elimínalos o agrega campos nuevos.</div>`
   :`<div class="fg"><div class="f req"><label>Nombre en plural</label><input id="te_label" value="${esc(t.label)}" placeholder="Ej.: Celulares, Impresoras, Tablets"></div>
     <div class="f req"><label>Nombre en singular</label><input id="te_one" value="${esc(t.one)}" placeholder="Ej.: celular, impresora"></div>
     <div class="f wide"><label>Ícono</label><div class="icpick">${ICONS.map(([k,l])=>`<button type="button" class="icb ${t.icon===k?'on':''}" data-ic="${k}" title="${l}">${ic(k)}<span>${l}</span></button>`).join('')}</div></div>
     <div class="f wide"><label>Descripción (se ve en la tarjeta)</label><input id="te_desc" value="${esc(t.desc)}" placeholder="Ej.: Celulares corporativos para supervisores"></div>${INV_COD.selRango(t,hasRecs)}</div>
     <label class="opt" style="margin-top:12px${hasRecs?';opacity:.6':''}"><input type="checkbox" id="te_asig" ${t.asig?'checked':''} ${hasRecs?'disabled':''}><span>Se asigna a agentes<small>Sí: funciona como un portátil (entra a Equipos libres, se asigna a un agente, tiene estado). No: funciona como una diadema o un monitor (inventario de componentes libres).${hasRecs?' No se puede cambiar porque ya hay registros.':''}</small></span></label>`;
  // campos existentes (de la plantilla o fijos del tipo)
  const of=isNew?[]:origFields(sk).filter(f=>!f.hide&&!['persona','identificacion','fechaasig'].includes(f.k));
  const keyK=sk?S[sk].key:'codigo';
  const baseRows=of.map(f=>{const m=TED.mods[f.k]||{},removed=m.removed,lock=f.k===keyK||LOCKED.includes(f.k),n=dataCount(sk,f.k),drop=TED.drop[f.k];
    if(removed)return `<div class="ferow gone"><span>${esc(m.l||f.l)} <small>(eliminado)</small></span><span></span><span></span><span></span><span class="feb"><button class="btn sm" data-restore="${f.k}">Restaurar</button></span></div>`;
    return `<div class="ferow ${drop?'gone':''}"><input data-bl="${f.k}" value="${esc(m.l||f.l)}" ${drop?'disabled':''}><span class="ftype"><b style="color:#cfe0e8;font-weight:700">${esc(f._g)}</b> · ${FTL(f.t)}</span><span class="fcount">${n?`${n} con información`:'Sin información'}</span>
     <label class="chip ${(m.req??f.req)?'on':''}" style="padding:6px 10px"><input type="checkbox" data-br="${f.k}" ${(m.req??f.req)?'checked':''} ${f.k===keyK||drop?'disabled':''}> Obligatorio</label>
     <span class="feb">${lock?`<span class="lock" title="Campo necesario para el funcionamiento">🔒</span>`:`<button class="btn sm danger" data-bd="${f.k}" title="Eliminar campo">✕</button>`}</span></div>${delWarn(f.k,n)}`}).join('');
  const rows=t.fields.map((f,i)=>{const n=dataCount(sk,f.k),drop=TED.drop[f.k];return `<div class="ferow ${drop?'gone':''}"><input data-fe="l" data-i="${i}" value="${esc(f.l)}" placeholder="Nombre del campo" ${drop?'disabled':''}><select data-fe="t" data-i="${i}" ${drop?'disabled':''}>${FT.map(([k,l])=>`<option value="${k}" ${f.t===k?'selected':''}>${l}</option>`).join('')}</select>
    <input data-fe="o" data-i="${i}" value="${esc(TED.opts[f.k]||'')}" placeholder="Opciones separadas por coma" ${f.t==='sel'?'':'style="visibility:hidden"'}>
    <label class="chip ${f.req?'on':''}" style="padding:6px 10px"><input type="checkbox" data-fe="r" data-i="${i}" ${f.req?'checked':''}> Obligatorio</label>
    <span class="feb"><button class="btn sm ghost" data-fm="-1" data-i="${i}" title="Subir">↑</button><button class="btn sm ghost" data-fm="1" data-i="${i}" title="Bajar">↓</button><button class="btn sm danger" data-fd="${i}" title="Eliminar campo">✕</button></span></div><div class="fwarn" data-dup="${i}" ${dupOf(i)?'':'hidden'}>⚠ ${esc(dupOf(i))}</div>${delWarn(f.k,n)}`}).join('');
  modal(isNew?'Nuevo tipo de tecnología':base?`Editar formulario · ${S[sk].short||S[sk].label}`:`Editar tipo · ${t.label}`,`${head}
    ${!of.length?`<fieldset style="margin-top:14px"><legend>Campos que ya trae el formulario</legend><p style="color:var(--muted);font-size:13px;margin:0 0 10px">Estos campos se crean solos. No los agregues de nuevo en “Campos adicionales”.</p><div class="fixchips">${fixedNames().map(x=>`<span class="fixchip" title="${esc(x.g)}">✓ ${esc(x.l)}</span>`).join('')}</div></fieldset>`:''}
    ${of.length?`<fieldset style="margin-top:14px"><legend>Campos actuales del formulario</legend><p style="color:var(--muted);font-size:13px;margin:0 0 10px">Cambia el nombre que se muestra o elimina los que no uses. 🔒 = campo necesario para el funcionamiento del aplicativo.</p>${baseRows}</fieldset>`:''}
    <fieldset style="margin-top:14px"><legend>Campos adicionales</legend>
      <div id="feList">${rows||'<p style="color:var(--muted);margin:6px 0">Aún no hay campos adicionales.</p>'}</div>
      <button class="btn sm" id="feAdd" style="margin-top:10px">${ic('plus')} Agregar campo</button></fieldset>`,
   `<div class="left">${!isNew&&!base?`<button class="btn danger" ${A('delTipo',sk)}>Eliminar tipo</button>`:''}</div><button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('saveTipo')}>Guardar formulario</button>`);
  const sync=()=>{if(!base){['label','one','desc'].forEach(k=>{const el=$('#te_'+k);if(el)t[k]=el.value.trim()});const a=$('#te_asig');if(a)t.asig=a.checked;const g=$('#te_rango');if(g)t.rango=g.value}
    $$('[data-fe]').forEach(el=>{const f=t.fields[+el.dataset.i],w=el.dataset.fe;if(w==='l')f.l=el.value;else if(w==='t')f.t=el.value;else if(w==='o')TED.opts[f.k]=el.value;else if(w==='r')f.req=el.checked});
    $$('[data-bl]').forEach(el=>{const k=el.dataset.bl,o=of.find(f=>f.k===k);const m=TED.mods[k]=TED.mods[k]||{};const v=el.value.trim();if(v&&v!==o.l)m.l=v;else delete m.l});
    $$('[data-br]').forEach(el=>{const k=el.dataset.br,o=of.find(f=>f.k===k);const m=TED.mods[k]=TED.mods[k]||{};if(!!el.checked!==!!o.req)m.req=el.checked;else delete m.req})};
  $$('[data-ic]').forEach(b=>b.onclick=()=>{sync();t.icon=b.dataset.ic;drawTipoEditor()});
  $('#te_asig')?.addEventListener('change',()=>{sync();drawTipoEditor()});
  $$('[data-fe=l]').forEach(el=>el.addEventListener('input',()=>{sync();t.fields.forEach((_,i)=>{const w=$(`[data-dup="${i}"]`);if(!w)return;const d=dupOf(i);w.hidden=!d;w.textContent='⚠ '+d})}));
  $('#feAdd').onclick=()=>{sync();t.fields.push({k:'x'+uid().slice(-6),l:'',t:'text',req:false});drawTipoEditor();setTimeout(()=>{const l=$$('[data-fe=l]');l[l.length-1]?.focus()},30)};
  $$('[data-fe=t]').forEach(el=>el.onchange=()=>{sync();drawTipoEditor()});
  $$('[data-fd]').forEach(b=>b.onclick=()=>{sync();const f=t.fields[+b.dataset.fd];if(!dataCount(sk,f.k)&&!TED.drop[f.k]){t.fields.splice(+b.dataset.fd,1);drawTipoEditor();return}clickDel(f.k,true)});
  $$('[data-bd]').forEach(b=>b.onclick=()=>{sync();clickDel(b.dataset.bd,false)});
  $$('[data-undo]').forEach(a=>a.onclick=e=>{e.preventDefault();sync();delete TED.drop[a.dataset.undo];delete TED.clicks[a.dataset.undo];drawTipoEditor()});
  $$('[data-restore]').forEach(b=>b.onclick=()=>{sync();const k=b.dataset.restore;if(TED.mods[k])delete TED.mods[k].removed;drawTipoEditor()});
  $$('[data-fm]').forEach(b=>b.onclick=()=>{sync();const i=+b.dataset.i,j=i+(+b.dataset.fm);if(j<0||j>=t.fields.length)return;[t.fields[i],t.fields[j]]=[t.fields[j],t.fields[i]];drawTipoEditor()});
  TED.sync=sync}
function saveTipo(){const {sk,isNew,base,t}=TED;TED.sync();
  const keep=t.fields.filter(f=>!TED.drop[f.k]);
  if(keep.some(f=>!f.l.trim())){toast('Escribe el nombre de todos los campos (o quita los vacíos).',true);return}
  const names=keep.map(f=>norm(f.l));if(new Set(names).size!==names.length){toast('Hay dos campos con el mismo nombre.',true);return}
  const rep=keep.find(f=>fixedNames().some(x=>norm(x.l)===norm(f.l)));if(rep){toast(`El campo “${rep.l}” ya existe en el formulario. Cámbiale el nombre o quítalo.`,true);return}
  if(keep.some(f=>f.t==='sel'&&!String(TED.opts[f.k]||'').split(',').map(x=>x.trim()).filter(Boolean).length)){toast('Escribe las opciones de las listas desplegables, separadas por coma.',true);return}
  if(!base&&(!t.label||!t.one)){toast('Escribe el nombre en plural y en singular.',true);return}
  if(!base&&!INV_COD.rangoDe(t)){toast('Elige el rango de códigos de este tipo.',true);return}/* SinCo */
  if(!base){const clash=Object.keys(S).find(k=>k!==sk&&(norm(S[k].label)===norm(t.label)||norm(S[k].short||'')===norm(t.label)));if(clash){toast(`Ya existe un tipo llamado “${S[clash].label}”.`,true);return}}
  // eliminar información de los campos borrados
  const borrados=[];for(const k of Object.keys(TED.drop)){const f=[...origFields(sk),...t.fields].find(x=>x.k===k);const n=dataCount(sk,k);if(sk&&DB[sk])DB[sk].forEach(r=>delete r[k]);
    if(!t.fields.some(x=>x.k===k)){TED.mods[k]=Object.assign(TED.mods[k]||{},{removed:true})}borrados.push(`${f?f.l:k}${n?` (${n} registros con información)`:''}`)}
  t.fields=keep;keep.forEach(f=>{f.l=f.l.trim();if(f.t==='sel')DB.lists['opt_'+f.k]=[...new Set(String(TED.opts[f.k]).split(',').map(x=>x.trim()).filter(Boolean))]});
  Object.keys(TED.mods).forEach(k=>{if(!Object.keys(TED.mods[k]).length)delete TED.mods[k]});
  if(base){DB.extra[sk]=t.fields}
  else{if(isNew){t.key='t'+uid().slice(-7);DB.tipos.push(t)}else DB.tipos[DB.tipos.findIndex(x=>x.key===sk)]=t}
  const key=base?sk:t.key;DB.baseMods[key]=TED.mods;
  log(isNew?'Tipo de tecnología nuevo':'Formulario editado','','',`${base?(S[sk].short||S[sk].label):t.label}${borrados.length?' · Campos eliminados: '+borrados.join(', '):''}`);
  applyCustom();save();closeModal();render();toast(isNew?`Listo: ya puedes registrar ${/^[A-ZÁÉÍÓÚ0-9]{2,}$/.test(t.label)?t.label:t.label.toLowerCase()}.`:borrados.length?`Formulario actualizado. Se eliminaron ${borrados.length} campo(s).`:'Formulario actualizado.')}
async function delTipo(sk){const t=DB.tipos.find(x=>x.key===sk);if(DB[sk]&&DB[sk].length){toast(`No se puede eliminar: hay ${DB[sk].length} registro(s) de ${t.label.toLowerCase()}.`,true);return}
  if(!await ask(`¿Eliminar el tipo <b>${esc(t.label)}</b> y su formulario?`,'Eliminar',true))return;
  DB.tipos=DB.tipos.filter(x=>x.key!==sk);delete DB[sk];applyCustom();log('Tipo de tecnología eliminado','','',t.label);save();closeModal();render()}

/* ========= Archivos (PDF firmados) en IndexedDB ========= */
const IDB=SINCO_INV.archivos();/* SinCo: en vez de IndexedDB */
const blobToData=b=>new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
const dataToBlob=d=>SINCO_INV.dataABlob(d);/* SinCo: la CSP no deja pedir data: con fetch */
async function openFile(fileId,name){try{const b=await IDB.get(fileId);if(!b){toast('No se encontró el acta firmada en SinCo.',true);return}
  const url=URL.createObjectURL(b);const w=window.open(url,'_blank');if(!w)download(name||'acta.pdf',b);setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(e){toast('No se pudo abrir el archivo: '+e.message,true)}}
/* ========= Elementos entregados a un agente ========= */
const COMP_SERIAL={monitor:'serialm',teclado:'serialtcd',mouse:'serialmouse',diadema:''};
/* ========= Actas automáticas por cada movimiento ========= */
const ACTA_T={
 entrega:{t:'Entrega',T:'ACTA DE ENTREGA DE ELEMENTOS TECNOLÓGICOS',sec:'ELEMENTOS ENTREGADOS',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (AGENTE)','ag']],c:'g'},
 devolucion:{t:'Devolución',T:'ACTA DE DEVOLUCIÓN DE ELEMENTOS TECNOLÓGICOS',sec:'ELEMENTOS DEVUELTOS',f:[['DEVUELVE (AGENTE)','ag'],['RECIBE (TECNOLOGÍA)','tec']],c:'s'},
 cambio:{t:'Cambio de equipo',T:'ACTA DE CAMBIO DE EQUIPO',sec:'',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (AGENTE)','ag']],c:'s'},
 reparacion:{t:'Envío a reparación',T:'ACTA DE ENVÍO DE EQUIPO A REPARACIÓN',sec:'ELEMENTOS ENVIADOS A REPARACIÓN',f:[['ENTREGA (TECNOLOGÍA)','tec'],['RECIBE (TÉCNICO / PROVEEDOR)','tecn']],c:'w'},
 retorno:{t:'Recibo de reparación',T:'ACTA DE RECIBO DE EQUIPO REPARADO',sec:'ELEMENTOS RECIBIDOS',f:[['ENTREGA (TÉCNICO / PROVEEDOR)','tecn'],['RECIBE (TECNOLOGÍA)','tec']],c:'g'},
 malo:{t:'Equipo malo',T:'ACTA DE REPORTE DE EQUIPO EN MAL ESTADO',sec:'ELEMENTOS REPORTADOS',f:[['REPORTA (TECNOLOGÍA)','tec'],['VO. BO. COORDINACIÓN','vobo']],c:'b'},
 baja:{t:'Baja de equipo',T:'ACTA DE BAJA DE EQUIPO',sec:'ELEMENTOS DADOS DE BAJA',f:[['ELABORA (TECNOLOGÍA)','tec'],['APRUEBA (ADMINISTRACIÓN)','vobo']],c:'m'}};
const ACTA_TXT={entrega:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, declara recibir a satisfacción los elementos relacionados en esta acta, en buen estado de funcionamiento, y se compromete a darles un uso adecuado y exclusivo para las labores asignadas por InConexion, a informar de inmediato cualquier daño, pérdida o falla, y a devolverlos al finalizar su vinculación o cuando la empresa lo requiera.`,
 devolucion:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, hace devolución de los elementos relacionados en esta acta. El área de Tecnología revisa su estado y deja constancia de las observaciones correspondientes.`,
 cambio:a=>`El agente ${a.nombre}, identificado con cédula ${a.cedula}, devuelve los elementos indicados y recibe a satisfacción los nuevos elementos relacionados, comprometiéndose a darles un uso adecuado y exclusivo para las labores asignadas por InConexion.`,
 reparacion:a=>`El área de Tecnología de InConexion entrega los elementos relacionados para su revisión y reparación${a.tecnico?` a ${a.tecnico}`:''}. Quien recibe se compromete a su custodia mientras permanezcan en reparación y a informar el diagnóstico y el tiempo estimado de entrega.`,
 retorno:a=>`Se reciben los elementos relacionados después de su reparación${a.tecnico?` por parte de ${a.tecnico}`:''}. El área de Tecnología verifica su funcionamiento y los deja disponibles en el inventario.`,
 malo:a=>`Se deja constancia de que los elementos relacionados se encuentran en mal estado y no pueden ser entregados a un agente hasta su revisión o reparación.`,
 baja:a=>`Se deja constancia de la baja definitiva de los elementos relacionados, que salen de uso en InConexion por las razones descritas en las observaciones.`};
const actaSt=a=>a.firmada?'firmada':a.generada===false?'generar':'firmar';
const ACTA_ST={generar:['Por completar','b'],firmar:['Por firmar','w'],firmada:['Firmada','g']};
function _fest(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),pm=Math.floor((h+l-7*m+114)/31),pd=((h+l-7*m+114)%31)+1,P=new Date(y,pm-1,pd);
const ad=(x,n)=>{const z=new Date(x);z.setDate(z.getDate()+n);return z},lu=x=>{const w=x.getDay();return w===1?x:ad(x,(8-w)%7)},is=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');
return new Set([new Date(y,0,1),new Date(y,4,1),new Date(y,6,20),new Date(y,7,7),new Date(y,11,8),new Date(y,11,25),lu(new Date(y,0,6)),lu(new Date(y,2,19)),lu(new Date(y,5,29)),lu(new Date(y,7,15)),lu(new Date(y,9,12)),lu(new Date(y,10,1)),lu(new Date(y,10,11)),ad(P,-3),ad(P,-2),ad(P,43),ad(P,64),ad(P,71)].map(is))}
function habiles(from){if(!from)return 0;const d=new Date(String(from).slice(0,10)+'T00:00:00'),t=new Date();t.setHours(0,0,0,0);let n=0,F={};while(d<t){d.setDate(d.getDate()+1);const w=d.getDay(),y=d.getFullYear();F[y]=F[y]||_fest(y);const k=y+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');if(w&&w!==6&&!F[y].has(k))n++}return n}
/* SinCo (28/12/2026): la pantalla que va con la torre o el todo en uno. */
const pantallaDe=r=>realV(r.serialpan)?['Pantalla: serial '+r.serialpan]:[];
function itemsEq(sk,r){const out=[{key:`${r.id}:equipo`,sk,eqId:r.id,comp:'equipo',elem:sk==='torre'?'Torre / CPU':tipoL(sk),eqCode:r[S[sk].key]||r.codigo,codigo:r[S[sk].key]||r.codigo,desc:[eqName(r),r.procesador,r.ram,r.discod,...pantallaDe(r)].filter(realV).join(' · '),serial:[r.serialt,r.serialp,r.serial,r.serialm,r.serialtcd,r.serialmouse,r.serialdiadema].find(realV)||'',desde:r.fechaasig}];
  S[sk].groups.filter(g=>g[2]&&COMPS.includes(g[2])&&g[2]!=='torre').forEach(g=>{const tag=g[2];if(!hasComp(r,tag))return;const sf=COMP_SERIAL[tag];
    out.push({key:`${r.id}:${tag}`,sk,eqId:r.id,comp:tag,elem:cap(S[tag].one),eqCode:r.codigo,codigo:realV(r[S[tag].key])?r[S[tag].key]:'s/c',desc:CF(tag).filter(f=>f.k!==S[tag].key&&f.k!==sf).map(f=>r[f.k]).filter(realV).join(' '),serial:sf&&realV(r[sf])?r[sf]:'',desde:r.fechaasig})});
  return out}
function itemsDe(aid){return equiposDe(aid).flatMap(({sk,r})=>itemsEq(sk,r))}
let ACTQ=[];
const qActa=req=>ACTQ.push(req);
const strip=i=>({key:i.key,elem:i.elem,codigo:i.codigo,desc:i.desc,serial:i.serial,eqCode:i.eqCode,comp:i.comp,dir:i.dir||''});
function flushActas(){if(!ACTQ.length||!DB)return;const q=ACTQ;ACTQ=[];const out=[],EST=['reparacion','malo','baja','retorno'];
  const est=q.filter(x=>EST.includes(x.tipo)),rest=q.filter(x=>!EST.includes(x.tipo)&&!(x.tipo==='devolucion'&&est.some(e=>e.eqId===x.eqId)));
  const by={};rest.forEach(x=>{(by[x.ag.id]=by[x.ag.id]||[]).push(x)});
  for(const L of Object.values(by)){const e=L.some(x=>x.tipo==='entrega'),d=L.some(x=>x.tipo==='devolucion');
    out.push({tipo:e&&d?'cambio':L[0].tipo,ag:L[0].ag,items:L.flatMap(x=>x.items.map(i=>({...i,dir:x.tipo==='entrega'?'recibe':'devuelve'}))),motivo:[...new Set(L.flatMap(x=>String(x.motivo||'').split(' · ')).map(t=>t.trim()).filter(t=>t&&!/^(Cambio por |Cambio de equipo: reemplaza |Equipo entregado a )/.test(t)))].join(' · ')})}
  est.forEach(x=>out.push(x));
  out.forEach(c=>{const a=c.ag;DB.actas.unshift({...INV_COD.acta(),tipo:c.tipo,fecha:today(),agenteId:a?a.id:'',nombre:a?a.nombre:'',cedula:a?a.cedula:'',operacion:a?a.operacion||'':'',sede:a?a.sede||'':(c.sede||''),
    entrega:DB.user||'',tecnico:c.tecnico||'',obs:'',motivo:c.motivo||'',items:c.items.map(strip),creada:nowLocal(),auto:true,generada:false,firmada:null})});
  if(out.length){const msg=`Se ${out.length>1?'crearon':'creó'} ${out.length} acta(s) pendiente(s) en “Actas”: ${out.map(c=>ACTA_T[c.tipo].t.toLowerCase()).join(', ')}.`;setTimeout(()=>toast(msg),1900)}}
/* completar y generar un acta pendiente */
function openActaFill(id){const a=DB.actas.find(x=>x.id===id),T=ACTA_T[a.tipo],needTec=['reparacion','retorno'].includes(a.tipo);
  modal(`${a.numero} · Acta de ${T.t.toLowerCase()}`,`<div class="note">${a.auto?`Acta solicitada automáticamente el ${esc(fmtDT(a.creada))}${a.motivo?` · Motivo: <b>${esc(a.motivo)}</b>`:''}.`:'Acta registrada manualmente.'} Completa los datos y genera el PDF para firmar.</div>
   <div class="fg">${a.nombre?`<div class="f"><label>Agente</label><input value="${esc(a.nombre)} · CC ${esc(a.cedula||'sin cédula')}" disabled></div>`:''}
    <div class="f"><label>Fecha del acta</label><input type="date" id="afFecha" value="${esc(a.fecha||today())}"></div>
    <div class="f"><label>Tecnología (quien ${a.tipo==='devolucion'||a.tipo==='retorno'?'recibe':'entrega'})</label><input id="afTec" value="${esc(a.entrega||DB.user||'')}"></div>
    ${needTec?`<div class="f"><label>Técnico o proveedor</label><input id="afTecn" value="${esc(a.tecnico||'')}" placeholder="Ej.: Soporte interno, Alcom"></div>`:''}</div>
   <fieldset style="margin-top:14px"><legend>Elementos del acta (${a.items.length})</legend><table class="t"><tbody>${a.items.map(i=>`<tr style="cursor:default"><td>${i.dir?`<span class="pill ${i.dir==='recibe'?'g':'s'}">${i.dir==='recibe'?'Recibe':'Devuelve'}</span>`:''}</td><td><b>${esc(i.elem)}</b></td><td class="code">${esc(i.codigo)}</td><td style="white-space:normal">${esc(i.desc)}</td><td>${esc(i.serial||'')}</td></tr>`).join('')}</tbody></table></fieldset>
   <div class="f wide"><label>Observaciones</label><textarea id="afObs" rows="4" placeholder="Estado en que se entrega o recibe, accesorios, daños encontrados…">${esc(a.obs||a.motivo||'')}</textarea></div>`,
   `<div class="left"><button class="btn danger" ${A('delActa',id)}>Anular acta</button></div><button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doActaFill',id)}>${ic('pdf')} Generar PDF para firmar</button>`)}
async function doActaFill(id){const a=DB.actas.find(x=>x.id===id);a.fecha=$('#afFecha').value||today();a.entrega=$('#afTec').value.trim();if($('#afTecn'))a.tecnico=$('#afTecn').value.trim();a.obs=$('#afObs').value.trim();
  a.generada=true;a.generadaEn=nowLocal();log('Acta generada','agente',a.cedula,`${a.numero} · ${ACTA_T[a.tipo].t}`);save();if(!await INV_COD.numeradas([a]))return;pdfActa(a);closeModal();render();toast(`Acta ${a.numero} generada. Imprímela, fírmala y súbela escaneada.`)}

const firmaDe=(aid,key)=>DB.firmas.filter(f=>f.agenteId===aid&&f.itemKey===key).reverse().sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0];
/* subir PDF firmado (para uno o varios elementos, o para un acta) */
let UPL=null;
function pickFirma(aid,keys,actaId){UPL={aid,keys:String(keys||'').split(',').filter(Boolean),actaId:actaId||''};$('#filePdf').click()}
async function onPdf(file){if(!file||!UPL)return;const {aid,actaId}=UPL;let keys=UPL.keys;UPL=null;
  if(!/pdf$/i.test(file.type)&&!/\.pdf$/i.test(file.name)){toast('Solo se permiten archivos PDF.',true);return}
  if(file.size>8*1024*1024){toast('El PDF pesa más de 8 MB. Escanéalo con menor resolución.',true);return}
  const acta=actaId?DB.actas.find(x=>x.id===actaId):null;if(acta)keys=acta.items.filter(i=>acta.tipo!=='cambio'||i.dir!=='devuelve')/* SinCo (30/12/2026): en un cambio, la firma es del que recibe */.map(i=>i.key);
  const cierra=await INV_UNICA.confirmar(acta);if(!cierra)return;/* SinCo (29/12/2026): ver inventario-acta-unica.js */
  const fileId='f'+uid();try{await IDB.put(fileId,file)}catch(e){toast('No se pudo guardar el acta firmada: '+e.message,true);return}
  const a=findAg(aid);keys.forEach(k=>DB.firmas.push({id:uid(),agenteId:aid,itemKey:k,fileId,fileName:file.name,size:file.size,fecha:nowLocal(),actaId:actaId||''}));
  const hoy=acta&&DB.actas.find(x=>x.id===acta.id);let L=[];if(hoy){hoy.firmada={fileId,fileName:file.name,size:file.size,fecha:nowLocal()};L=INV_UNICA.cerrar(hoy,cierra)}
  log('Acta firmada subida','agente',a?a.cedula:'',`${file.name} · ${keys.length} elemento(s)${acta?' · '+acta.numero:''}${L.length?' · cierra '+L.map(x=>x.numero).join(', '):''}`);save();
  toast('Acta firmada guardada.'+(L.length?` Con ella quedaron firmadas: ${L.map(x=>x.numero).join(', ')}.`:''));if(!$('#modal').classList.contains('hide')&&$('#mtitle').textContent.startsWith('Agente'))verHistAg(aid);else render()}
async function delFirma(fid){const f=DB.firmas.find(x=>x.id===fid);if(INV_UNICA.unicaDe(f))return INV_UNICA.quitar(f);if(!f||!await ask(`¿Quitar el acta firmada <b>${esc(f.fileName)}</b> de este elemento?`,'Quitar',true))return;
  DB.firmas=DB.firmas.filter(x=>x.id!==fid);if(!DB.firmas.some(x=>x.fileId===f.fileId)){try{await IDB.del(f.fileId)}catch(e){}DB.actas.forEach(a=>{if(a.firmada&&a.firmada.fileId===f.fileId)a.firmada=null})}
  save();verHistAg(f.agenteId)}
/* ========= Generar acta en PDF ========= */
function openActaGen(aid,keys,tipo){const ags=DB.agentes.filter(a=>equiposDe(a.id).length).sort((x,y)=>String(x.nombre).localeCompare(String(y.nombre)));
  aid=aid||'';const sel=String(keys||'').split(',').filter(Boolean);
  modal('Generar acta en PDF',`<div class="fg"><div class="f wide req"><label>Agente</label><select id="agSel"><option value="">Selecciona el agente…</option>${ags.map(a=>`<option value="${a.id}" ${a.id===aid?'selected':''}>${esc(agLabel(a))}</option>`).join('')}</select></div>
     <div class="f"><label>Tipo de acta</label><select id="agTipo"><option value="entrega" ${tipo!=='devolucion'?'selected':''}>Acta de entrega</option><option value="devolucion" ${tipo==='devolucion'?'selected':''}>Acta de devolución</option></select></div>
     <div class="f"><label>Fecha</label><input type="date" id="agFecha" value="${today()}"></div>
     <div class="f"><label>Entrega (Tecnología)</label><input id="agEntrega" value="${esc(DB.user||'')}" placeholder="Nombre de quien entrega"></div></div>
   <fieldset style="margin-top:14px"><legend>Elementos que incluye el acta</legend><div id="agItems"></div></fieldset>
   <div class="f wide"><label>Observaciones</label><textarea id="agObs" rows="4" placeholder="Ej.: Se entrega en buen estado, con cargador y maletín. La diadema presenta desgaste en la almohadilla…"></textarea></div>`,
   `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${A('doActaGen')}>${ic('pdf')} Generar PDF</button>`);
  const drawItems=()=>{const id=$('#agSel').value,its=id?itemsDe(id):[];
    $('#agItems').innerHTML=!id?'<p style="color:var(--muted);margin:4px 0">Selecciona un agente para ver lo que tiene asignado.</p>':!its.length?'<p style="color:var(--muted)">Este agente no tiene elementos asignados.</p>':
     `<div class="btns" style="margin-bottom:8px"><button class="btn sm ghost" id="agAll">Marcar todos</button><button class="btn sm ghost" id="agNone">Quitar todos</button></div>`+its.map(it=>`<label class="opt"><input type="checkbox" data-item="${it.key}" ${!sel.length||sel.includes(it.key)?'checked':''}><span><b>${esc(it.elem)}</b> ${esc(it.codigo)} <small style="display:inline">· ${esc(it.desc||'')}${it.serial?' · Serial '+esc(it.serial):''}${it.comp!=='equipo'?' · del equipo '+esc(it.eqCode):''}</small></span></label>`).join('');
    $('#agAll')?.addEventListener('click',()=>$$('[data-item]').forEach(x=>x.checked=true));$('#agNone')?.addEventListener('click',()=>$$('[data-item]').forEach(x=>x.checked=false))};
  $('#agSel').onchange=()=>{sel.length=0;drawItems()};drawItems()}
async function doActaGen(){const aid=$('#agSel').value;if(!aid){toast('Selecciona el agente.',true);return}
  const keys=$$('[data-item]:checked').map(x=>x.dataset.item);if(!keys.length){toast('Marca al menos un elemento.',true);return}
  const its=itemsDe(aid).filter(i=>keys.includes(i.key)),a=findAg(aid);
  const acta={...INV_COD.acta(),tipo:$('#agTipo').value,fecha:$('#agFecha').value||today(),agenteId:aid,nombre:a.nombre,cedula:a.cedula,operacion:a.operacion||'',sede:a.sede||'',entrega:$('#agEntrega').value.trim(),obs:$('#agObs').value.trim(),
    items:its.map(strip),creada:nowLocal(),generada:true,generadaEn:nowLocal(),firmada:null};
  DB.actas.unshift(acta);log('Acta generada','agente',a.cedula,`${acta.numero} · ${ACTA_T[acta.tipo].t} · ${its.length} elemento(s)`);save();if(!await INV_COD.numeradas([acta]))return;/* SinCo (24/12/2026) */
  pdfActa(acta);closeModal();render();toast(`Acta ${acta.numero} generada. Imprímela, fírmala y súbela escaneada.`)}
function pdfActa(acta){if(INV_COD.sinNumero(acta))return;if(!window.jspdf){toast('No se pudo cargar el generador de PDF.',true);return}
  const T=ACTA_T[acta.tipo]||ACTA_T.entrega,{jsPDF}=window.jspdf,d=new jsPDF({unit:'mm',format:'letter'}),W=215.9,M=16;let y=0;const teal=[0,60,80],sky=[60,160,220],gray=[90,100,110];
  const fd=s=>{const m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[3]}/${m[2]}/${m[1]}`:s};
  const box=(x,yy,w,h)=>{d.setDrawColor(200,212,219);d.setLineWidth(.3);d.rect(x,yy,w,h)};
  d.setFillColor(...teal);d.rect(0,0,W,30,'F');d.setFillColor(...sky);d.rect(0,30,W,1.6,'F');
  d.setTextColor(255);d.setFont('helvetica','bold');d.setFontSize(18);d.text('InConexion',M,13);d.setFont('helvetica','normal');d.setFontSize(9);d.text('Inventario de Activos Tecnológicos · Jericó, Antioquia',M,19.5);
  d.setFont('helvetica','bold');d.setFontSize(10);d.text(acta.numero,W-M,12,{align:'right'});d.setFont('helvetica','normal');d.setFontSize(9);d.text('Fecha: '+fd(acta.fecha),W-M,18,{align:'right'});
  y=44;d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(13.5);d.text(T.T,W/2,y,{align:'center'});y+=9;
  const block=(title,kv)=>{d.setFillColor(234,245,252);d.rect(M,y,W-2*M,7,'F');d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text(title,M+3,y+4.9);y+=7;const cw=(W-2*M)/2;
    /* SinCo (30/12/2026): el dato sale completo. Si no cabe en un renglón, va en dos más pequeños en la misma fila; solo crece con tres o más. */
    const parte=t=>{d.setFont('helvetica','normal');d.setFontSize(10);const l=d.splitTextToSize(String(t||''),cw-32);if(l.length<2)return{l,s:10};d.setFontSize(8.5);return{l:d.splitTextToSize(String(t),cw-32),s:8.5}},rs=kv.map(p=>parte(p[1]));
    kv.forEach((p,i)=>{const x=M+(i%2)*cw,{l,s}=rs[i],h=Math.max(8,...rs.slice(i-i%2,i-i%2+2).map(r=>r.l.length*3.45+1.1)),c=y+h/2;box(x,y,cw,h);d.setFont('helvetica','bold');d.setFontSize(8.5);d.setTextColor(...gray);d.text(p[0].toUpperCase(),x+3,c+1.2);d.setFont('helvetica','normal');d.setFontSize(s);d.setTextColor(20);d.text(l,x+30,c+s*.13-(l.length-1)*s*.203);if(i%2||i===kv.length-1)y+=h});y+=6};
  if(acta.nombre)block('DATOS DEL AGENTE',[['Nombre',acta.nombre],['Cédula',acta.cedula],['Operación',acta.operacion],['Sede',acta.sede]]);
  if(['reparacion','retorno'].includes(acta.tipo))block('REPARACIÓN',[['Técnico',acta.tecnico],['Motivo',acta.motivo]]);
  const cols=[['#',8],['Elemento',27],['Código',20],['Descripción',62],['Serial',32],['Estado',W-2*M-149]];
  const head=()=>{d.setFillColor(...teal);d.rect(M,y,W-2*M,8,'F');d.setTextColor(255);d.setFont('helvetica','bold');d.setFontSize(9);let x=M;cols.forEach(([t,w])=>{d.text(t,x+2,y+5.4);x+=w});y+=8};
  const table=(title,items)=>{if(!items.length)return;if(y>235){d.addPage();y=20}d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text(title,M,y+4);y+=7;head();d.setFont('helvetica','normal');d.setFontSize(9);
    items.forEach((it,i)=>{const vals=[String(i+1),it.elem,it.codigo,(it.desc||'').replace(' · Pantalla: ','\nPantalla: ')+(it.comp!=='equipo'?` (equipo ${it.eqCode})`:''),it.serial||'—'];
      const lines=vals.map((v,j)=>d.splitTextToSize(String(v||''),cols[j][1]-4));const h=Math.max(8,Math.max(...lines.map(l=>l.length))*4.2+3.5);
      if(y+h>250){d.addPage();y=20;head();d.setFont('helvetica','normal');d.setFontSize(9)}
      if(i%2){d.setFillColor(247,250,251);d.rect(M,y,W-2*M,h,'F')}d.setTextColor(30);let x=M;lines.forEach((l,j)=>{d.text(l,x+2,y+5.2);x+=cols[j][1]});
      d.setDrawColor(150);d.setFontSize(8);d.rect(x+2,y+h/2-2,3.2,3.2);d.text('Bueno',x+6.5,y+h/2+.8);d.rect(x+18,y+h/2-2,3.2,3.2);d.text('Malo',x+22.5,y+h/2+.8);d.setFontSize(9);
      d.setDrawColor(220,228,233);d.line(M,y+h,W-M,y+h);y+=h});y+=6};
  if(acta.tipo==='cambio'){table('ELEMENTOS QUE DEVUELVE',acta.items.filter(i=>i.dir==='devuelve'));table('ELEMENTOS QUE RECIBE',acta.items.filter(i=>i.dir!=='devuelve'))}else table(T.sec,acta.items);
  y=INV_UNICA.enPdf(d,acta,y);/* SinCo (30/12/2026): las actas que reúne */
  if(y>215){d.addPage();y=20}
  d.setTextColor(...teal);d.setFont('helvetica','bold');d.setFontSize(10);d.text('OBSERVACIONES',M,y);y+=3;
  const ob=d.splitTextToSize(acta.obs||'Sin observaciones.',W-2*M-6);const oh=Math.max(22,ob.length*4.6+8);box(M,y,W-2*M,oh);d.setFont('helvetica','normal');d.setFontSize(9.5);d.setTextColor(30);d.text(ob,M+3,y+6);y+=oh+8;
  if(y>INV_UNICA.hasta(d,acta)){d.addPage();y=20}
  d.setFontSize(9.5);d.setTextColor(40);const tl=d.splitTextToSize((ACTA_TXT[acta.tipo]||ACTA_TXT.entrega)(acta),W-2*M);d.text(tl,M,y);y+=tl.length*4.6+20;
  const sigs=T.f.slice();if(acta.nombre&&!sigs.some(s=>s[1]==='ag'))sigs.push(['ENTREGA EL EQUIPO (AGENTE)','ag']);
  const who=k=>k==='ag'?[acta.nombre,acta.cedula]:k==='tec'?[acta.entrega,'']:k==='tecn'?[acta.tecnico,'']:['',''];
  const sw=(W-2*M-20)/2,needH=Math.ceil(sigs.length/2)*34;if(y+needH>(acta.todo?278:262)){d.addPage();y=40}sigs.forEach(([t,k],i)=>{if(i===2)y+=34;const x=i%2?M+sw+20:M,[n,c]=who(k);
    d.setDrawColor(40);d.setLineWidth(.4);d.line(x,y,x+sw,y);d.setFont('helvetica','bold');d.setFontSize(9);d.setTextColor(...teal);d.text(t,x,y+5);
    d.setFont('helvetica','normal');d.setTextColor(40);d.text('Nombre: '+(n||''),x,y+10.5);d.text('C.C.: '+(c||''),x,y+15.5);d.text('Fecha: ____ / ____ / ________',x,y+20.5)});
  const pages=d.getNumberOfPages();for(let i=1;i<=pages;i++){d.setPage(i);d.setFontSize(7.5);d.setTextColor(140);d.text(`${acta.numero} · Generado por el Inventario de Activos Tecnológicos de InConexion el ${fmtDT(acta.generadaEn||acta.creada)}`,M,272);d.text(`Página ${i} de ${pages}`,W-M,272,{align:'right'})}
  download(`${acta.numero}_${ACTA_T[acta.tipo].t.replace(/\s+/g,'_')}_${(acta.nombre||acta.items[0]?.codigo||'').replace(/[^\wÁÉÍÓÚÑáéíóúñ]+/g,'_')}.pdf`,d.output('blob'))}

function dlActa(id){const a=DB.actas.find(x=>x.id===id);if(a)pdfActa(a)}
async function delActa(id){const a=DB.actas.find(x=>x.id===id);if(!await ask(`¿Eliminar el registro del acta <b>${esc(a.numero)}</b>? Su número no se vuelve a usar.${a.firmada?INV_UNICA.alAnular(a):''}`,'Eliminar',true))return;
  if(a.firmada&&!a.firmada.con){const f=a.firmada.fileId;DB.firmas=DB.firmas.filter(x=>x.fileId!==f);try{await IDB.del(f)}catch(e){}INV_UNICA.reabrir(f)}
  DB.actas=DB.actas.filter(x=>x.id!==id);log('Acta eliminada','agente',a.cedula,a.numero);save();render()}
/* ========= Apartado Actas ========= */

const ACUI={q:'',est:'',tipo:''};
function vActas(){const L=DB.actas,c=k=>L.filter(a=>actaSt(a)===k).length,late=L.filter(a=>actaSt(a)!=='firmada'&&habiles(a.creada)>=3).length;
  $('#view').innerHTML=header('Actas: control y seguimiento','Cada movimiento (entrega, devolución, cambio de equipo, envío a reparación, recibo de reparación, equipo malo o baja) crea aquí un acta pendiente. Complétala, genera el PDF, hazla firmar y súbela escaneada.',
    `${INV_UNICA.boton()}<button class="btn pri" ${A('openActaGen')}>${ic('pdf')} Generar acta manual</button>`,
    `<div class="grid kpis" style="margin-bottom:14px">${[['Por completar',c('generar'),'generar','Falta generar el PDF'],['Por firmar',c('firmar'),'firmar','Falta subir el PDF firmado'],['Firmadas',c('firmada'),'firmada','Proceso cerrado'],['Atrasadas',late,'late','3 o más días hábiles sin cerrar']].map(([l,v,f,dd])=>`<div class="card kpi" style="background:var(--card2)" ${A('acF',f)}><div class="l">${l}</div><div class="v" style="font-size:26px;${f==='late'&&v?'color:var(--bad)':''}">${v}</div><div class="d">${dd}</div></div>`).join('')}</div>
     <div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="acq" placeholder="Número, agente, cédula, código de equipo…" value="${esc(ACUI.q)}"></label>
     <label class="fl"><span>Estado</span><select id="acest"><option value="">Todas</option><option value="pend" ${ACUI.est==='pend'?'selected':''}>Pendientes (sin cerrar)</option>${Object.entries(ACTA_ST).map(([k,[l]])=>`<option value="${k}" ${ACUI.est===k?'selected':''}>${l}</option>`).join('')}<option value="late" ${ACUI.est==='late'?'selected':''}>Atrasadas</option></select></label>
     <label class="fl"><span>Tipo</span><select id="actipo"><option value="">Todos</option>${Object.entries(ACTA_T).map(([k,v])=>`<option value="${k}" ${ACUI.tipo===k?'selected':''}>${v.t}</option>`).join('')}</select></label>${btnLimpiar('actas')}</div><div class="countline" id="account"></div>`)+
    `<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" id="acw" style="border:0"></div></div>`;
  $('#acq').oninput=e=>{ACUI.q=e.target.value;drawActas()};$('#acest').onchange=e=>{ACUI.est=e.target.value;drawActas()};$('#actipo').onchange=e=>{ACUI.tipo=e.target.value;drawActas()};drawActas()}
function acF(f){ACUI.est=f;vActas()}
function drawActas(){const q=norm(ACUI.q),rows=DB.actas.filter(a=>{const st=actaSt(a);
  if(ACUI.est==='pend'&&st==='firmada')return false;if(ACUI.est==='late'&&(st==='firmada'||habiles(a.creada)<3))return false;if(ACTA_ST[ACUI.est]&&st!==ACUI.est)return false;
  if(ACUI.tipo&&a.tipo!==ACUI.tipo)return false;return !q||tiene(norm([a.numero,a.nombre,a.cedula,a.operacion,a.motivo,a.obs,a.tecnico,fmtDT(a.creada),(ACTA_T[a.tipo]||ACTA_T.entrega).t,ACTA_ST[st][0],a.firmada?fmtDT(a.firmada.fecha)+' '+(a.firmada.nota||''):'',...a.items.map(i=>[i.codigo,i.elem,i.eqCode,i.desc,i.serial].join(' '))].join(' ')),q)});
  $('#account').textContent=`${rows.length} acta(s) con estos filtros (de ${DB.actas.length}).`;
  $('#acw').innerHTML=rows.length?`<table class="t"><thead><tr><th>Número</th><th>Tipo</th><th>Agente</th><th>Equipo(s)</th><th>Motivo</th><th>Estado</th><th class="act">Acciones</th></tr></thead><tbody>${rows.map(a=>{const st=actaSt(a),T=ACTA_T[a.tipo]||ACTA_T.entrega,dh=habiles(a.creada),eqs=[...new Set(a.items.map(i=>i.eqCode))].join(', ');
    return `<tr data-ac="${a.id}"><td class="code">${esc(a.numero)}<br><small style="color:var(--muted);font-weight:500">${esc(fmtDT(a.creada))}</small></td><td><span class="pill ${T.c}">${esc(T.t)}</span></td><td>${a.nombre?`${esc(a.nombre)}<br><small style="color:var(--muted)">CC ${esc(a.cedula||'—')}</small>`:'<span style="color:var(--muted)">—</span>'}</td><td title="${esc(a.items.map(i=>i.elem+' '+i.codigo).join(', '))}">${esc(eqs)} <small style="color:var(--muted)">(${a.items.length} elem.)</small></td><td style="max-width:200px" title="${esc(a.motivo||a.obs||'')}">${esc(a.motivo||a.obs||'')}</td>
     <td><span class="pill ${ACTA_ST[st][1]}">${ACTA_ST[st][0]}</span><br><small style="color:${st!=='firmada'&&dh>=3?'var(--bad)':'var(--muted)'}">${st==='firmada'?(a.firmada.nota?esc(a.firmada.nota)+'<br>':'Cerrada ')+esc(fmtDT(a.firmada.fecha)):dh+' día(s) hábil(es)'}</small></td>
     <td class="act"><span style="display:inline-flex;gap:6px">${st==='generar'?`<button class="btn sm pri" ${A('openActaFill',a.id)}>Completar acta</button>`:`<button class="btn sm" ${A('dlActa',a.id)}>PDF</button>${st==='firmada'?`<button class="btn sm pri" ${A('openFile',a.firmada.fileId,a.firmada.fileName)}>Ver firmada</button>`:`<button class="btn sm pri" ${A('pickFirma',a.agenteId,'',a.id)}>Subir firmada</button>`}`}<button class="btn sm danger" ${A('delActa',a.id)} title="Anular">✕</button></span></td></tr>`}).join('')}</tbody></table>`
   :`<div class="empty">${DB.actas.length?'Ningún acta coincide con los filtros.':'Aún no hay actas. Se crean solas cuando asignas, quitas, cambias o envías a reparación un equipo.'}</div>`;
  $$('#acw tbody tr').forEach(tr=>tr.onclick=e=>{if(e.target.closest('[data-act]'))return;const a=DB.actas.find(x=>x.id===tr.dataset.ac);if(actaSt(a)==='generar')openActaFill(a.id);else openActaFill(a.id)})}

$('#filePdf').onchange=e=>{const f=e.target.files[0];e.target.value='';onPdf(f)};
/* ========= Cambiar / quitar / agregar un componente puntual ========= */
const COMP_COLOR={torre:'#3CA0DC',portatil:'#e07bd0',equipo:'#3CA0DC',monitor:'#2fc4b2',teclado:'#7b6cf2',mouse:'#e8c547',diadema:'#64B450'};
const libresOk=tag=>DB[tag].filter(compLibre);
const fem=tag=>/^Nueva/.test(S[tag].nuevo||'')||(!!S[tag].custom&&/a$/.test(norm(S[tag].one).split(' ')[0]));
function compDesc(tag,c){return CF(tag).filter(f=>f.k!==S[tag].key).map(f=>c[f.k]).filter(realV).join(' ')}
function openComp(sk,eqId,tag,mode,back){const r=find(sk,eqId),a=r.agenteId?findAg(r.agenteId):null,lib=libresOk(tag),lbl=S[tag].one,la=fem(tag)?'la':'el',cur=itemsEq(sk,r).find(i=>i.comp===tag);
  const T={cambio:`Cambiar ${lbl} · equipo ${r.codigo}`,quitar:`Quitar ${lbl} · equipo ${r.codigo}`,agregar:`Agregar ${lbl} · equipo ${r.codigo}`}[mode];
  const curBox=cur?`<div class="note">${cap(la)} ${esc(lbl)} actual: <b>${esc(cur.codigo)}</b> · ${esc(cur.desc||'')}${cur.serial?' · Serial '+esc(cur.serial):''}</div>`:'';
  const newSel=mode==='quitar'?'':lib.length?`<div class="f wide" style="margin-bottom:12px"><label>${mode==='cambio'?'Nuev'+(fem(tag)?'a':'o')+' '+esc(lbl):esc(cap(lbl))+' a entregar'} (de ${esc(TAG_LABEL[tag])})</label><select id="cpNew">${lib.map(c=>`<option value="${c.id}">${esc(c[S[tag].key]||'s/c')} · ${esc(compDesc(tag,c))}${c.sede?' · '+esc(c.sede):''}</option>`).join('')}</select></div>`
    :`<div class="note w">No hay ${esc(S[tag].label.toLowerCase())} disponibles. Primero regístral${fem(tag)?'as':'os'} en “Registrar ingreso”.</div>`;
  const dest=mode==='agregar'||!cur?'':`<div class="f wide"><label>¿Qué pasa con ${la} ${esc(lbl)} que se retira?</label><select id="cpDest"><option value="libre">Vuelve a ${esc(TAG_LABEL[tag])} (buen estado)</option><option value="malo">Está dañad${fem(tag)?'a':'o'}: queda en inventario como mal${fem(tag)?'a':'o'}</option><option value="baja">Se da de baja (sale del inventario)</option></select></div>`;
  modal(T,`${curBox}${a?`<div class="note" style="background:rgba(255,255,255,.04)">Agente: <b>${esc(a.nombre)}</b> · CC ${esc(a.cedula||'—')}. Se creará el acta de ${mode==='cambio'?'cambio':mode==='quitar'?'devolución':'entrega'} en “Actas”.</div>`:''}${newSel}<div class="fg">${dest}<div class="f wide"><label>Motivo ${mode==='agregar'?'(opcional)':'*'}</label><input id="cpMot" placeholder="Ej.: almohadilla rota, no funciona el micrófono, cambio por uno mejor…"></div></div>`,
   `<button class="btn ghost" ${back?A('openAgDetail',back):A('closeModal')}>Cancelar</button>${mode!=='quitar'&&!lib.length?`<button class="btn pri" ${A('go','ingreso')}>Ir a Registrar ingreso</button>`:`<button class="btn pri" ${A('doComp',sk,eqId,tag,mode,back||'')}>${{cambio:'Cambiar',quitar:'Quitar',agregar:'Agregar'}[mode]} ${esc(lbl)}</button>`}`,true)}
function doComp(sk,eqId,tag,mode,back){const r=find(sk,eqId),a=r.agenteId?findAg(r.agenteId):null,mot=$('#cpMot').value.trim(),cur=itemsEq(sk,r).find(i=>i.comp===tag),lbl=S[tag].one;
  if(mode!=='agregar'&&!mot){toast('Escribe el motivo.',true);$('#cpMot').focus();return}
  if(cur&&mode!=='agregar'){const dest=$('#cpDest')?.value||'libre',item={id:uid(),fecha:nowLocal(),sede:r.sede||''};CF(tag).forEach(f=>{if(r[f.k]!=null&&r[f.k]!=='')item[f.k]=r[f.k]});
    item.novedad=`${dest==='malo'?'DAÑADO · ':''}${mot} · Retirado del equipo ${r.codigo} el ${fmtDT(nowLocal())}`;if(dest==='malo')item.estado='Malo';if(dest!=='baja')DB[tag].push(item);
    CF(tag).forEach(f=>delete r[f.k]);log(dest==='baja'?'Componente dado de baja':'Componente retirado',tag,cur.codigo,`Del ${tipoL(sk).toLowerCase()} ${r.codigo} · ${mot}${dest==='malo'?' · queda como malo':''}`);
    if(a)qActa({tipo:'devolucion',sk,eqId:r.id,ag:a,items:[cur],motivo:mot})}
  if(mode!=='quitar'){const nid=$('#cpNew')?.value,c=DB[tag].find(x=>x.id===nid);if(!c){toast('Selecciona '+lbl+'.',true);return}
    CF(tag).forEach(f=>{if(c[f.k]!=null&&c[f.k]!=='')r[f.k]=c[f.k];else delete r[f.k]});DB[tag]=DB[tag].filter(x=>x.id!==nid);
    const ni=itemsEq(sk,r).find(i=>i.comp===tag);log('Componente asignado',tag,ni?ni.codigo:'',`Al ${tipoL(sk).toLowerCase()} ${r.codigo}${mot?' · '+mot:''}`);
    if(a&&ni)qActa({tipo:'entrega',sk,eqId:r.id,ag:a,items:[ni],motivo:mot})}
  save();toast({cambio:`${cap(lbl)} cambiad${fem(tag)?'a':'o'}`,quitar:`${cap(lbl)} retirad${fem(tag)?'a':'o'}`,agregar:`${cap(lbl)} agregad${fem(tag)?'a':'o'}`}[mode]+` en el equipo ${r.codigo}.`);
  if(back)openAgDetail(back);else{closeModal();render()}}

/* ========= Componentes dentro del ciclo ========= */
const compLibre=c=>!c.estado||c.estado==='Libre'||c.estado==='Disponible';
const allComp=()=>COMPS.flatMap(t=>(DB[t]||[]).map(r=>({sk:t,r})));
function itemComp(tag,c){return {key:`${c.id}:comp`,sk:tag,eqId:c.id,comp:tag,elem:cap(S[tag].one),eqCode:c[S[tag].key]||'s/c',codigo:c[S[tag].key]||'s/c',desc:compDesc(tag,c),serial:(COMP_SERIAL[tag]&&realV(c[COMP_SERIAL[tag]])?c[COMP_SERIAL[tag]]:realV(c.serialt||c.serial)?(c.serialt||c.serial):''),desde:''}}
const itemsOf=(sk,r)=>isEq(sk)?itemsEq(sk,r):[itemComp(sk,r)];
const tipoAll=()=>[...EQK.map(k=>[k,S[k].label]),...COMPS.map(k=>[k,S[k].short||S[k].label]),['admin','Equipos administrables']];
/* ========= Inventario (vista central) ========= */
function invTypes(){return [...EQK.map(k=>({k,route:k,label:S[k].label,eq:1})),...INV.map(k=>({k,route:'inv-'+k,label:S[k].short||INV_L[k]||S[k].label,eq:0}))]}
function invStats(t){if(t.eq){const L=DB[t.k];return {total:L.length,libres:L.filter(isLibre).length,uso:L.filter(isAsg).length,rep:L.filter(r=>!isAsg(r)&&r.estado==='En reparación').length,malos:L.filter(r=>!isAsg(r)&&r.estado==='Malo').length}}
  const R=invRows(t.k);return {total:R.length,libres:R.filter(x=>x.est==='Libre').length,uso:R.filter(x=>x.est==='En uso').length,inst:R.filter(x=>x.src==='eq').length,rep:R.filter(x=>x.est==='En reparación').length,malos:R.filter(x=>x.est==='Malo').length}}
function invTabs(cur){return `<div class="pills invtabs" style="margin-bottom:14px"><button class="pillbtn ${cur==='inventario'?'on':''}" ${A('go','inventario')}>${cur==='inventario'?'✓ ':''}Resumen</button>${invTypes().map(t=>`<button class="pillbtn ${t.route===cur?'on':''}" ${A('go',t.route)}>${t.route===cur?'✓ ':''}${esc(t.label)} (${invStats(t).total})</button>`).join('')}</div>`}
function vInventario(){const ts=invTypes();
  $('#view').innerHTML=header('Inventario','Toda la información del inventario en un solo lugar: equipos, componentes y las tecnologías que registres. Elige un tipo para ver el detalle.',
    `<button class="btn" ${A('exportAll')}>${ic('xls')} Exportar todo a Excel</button><button class="btn" ${A('go','ingreso')}>${ic('ingreso')} Registrar ingreso</button>`,invTabs('inventario'))+
  `<div class="grid ingrid"><div class="card ing" ${A('go','admin')} style="cursor:pointer"><div class="ingic">${ic('servidor')}</div><div class="ingt">Equipos administrables</div><div class="invnum">${DB.admin.length}</div><div class="invbar">${ADM_ST.map(([st,,c])=>`<span><i style="background:${c}"></i>${st}: <b>${DB.admin.filter(x=>x.estado===st).length}</b></span>`).join('')}</div><div class="btns"><button class="btn sm">Ver detalle</button></div></div>${ts.map(t=>{const s=invStats(t);return `<div class="card ing" ${A('go',t.route)} style="cursor:pointer"><div class="ingic">${ic(t.k)}</div><div class="ingt">${esc(t.label)}</div>
    <div class="invnum">${s.total}</div><div class="invbar">${[['libres','Libres',CC.sky],['uso','En uso',CC.green],['inst','Instalados',CC.gray],['rep','Reparación',CC.orange],['malos','Malos',CC.red]].filter(([k])=>s[k]!=null).map(([k,l,c])=>`<span><i style="background:${c}"></i>${l}: <b>${s[k]}</b></span>`).join('')}</div>
    <div class="btns"><button class="btn sm">Ver detalle</button></div></div>`}).join('')}</div>`}
function openInventario(){if(inInv(CUR))closeInv();else go('inventario')}
function openInvTab(){let w=null;try{w=window.open(location.href.split('#')[0]+'#inventario','_blank')}catch(e){}if(!w)toast('El navegador no permitió abrir otra pestaña.',true)}
/* varias pestañas abiertas: mantener los datos sincronizados */
window.addEventListener('storage',e=>{if(e.key===LS&&e.newValue){try{DB=Object.assign(blankDB(),JSON.parse(e.newValue));applyCustom();render()}catch(err){}}});

/* ========= Delegación de clics: todos los botones ========= */
const goAgFalta=()=>modal('Agentes sin nombre o sin cédula',`<table class="t"><thead><tr><th>Nombre</th><th>Cédula</th><th>Elementos</th><th class="act">Acciones</th></tr></thead><tbody>${DB.agentes.filter(a=>!a.nombre||!a.cedula).map(a=>`<tr style="cursor:default"><td>${a.nombre?esc(a.nombre):'<span class="pend">FALTA NOMBRE</span>'}</td><td>${a.cedula?esc(a.cedula):'<span class="pend">FALTA CÉDULA</span>'}</td><td>${equiposDe(a.id).length}</td><td class="act"><button class="btn sm pri" ${A('openAgDetail',a.id)}>Ver agente</button></td></tr>`).join('')}</tbody></table>`,`<button class="btn ghost" ${A('closeModal')}>Cerrar</button>`);
const acGoLate=()=>{sinFiltros('actas');ACUI.est='late';go('actas')};
const ACT={limpiar,setPT,/* SinCo (29/12/2026) */actaUnica:aid=>INV_UNICA.abrir(aid),generarUnica:()=>INV_UNICA.generar(),openInventario,openInvTab,closeInv,toggleMenu,openComp,doComp,acGoLate,openActaFill,doActaFill,openActaGen,doActaGen,dlActa,delActa,pickFirma,delFirma,openFile,acF,openTipoEditor,saveTipo,delTipo,goC,toggleSec,invF,exportInv,printInv,openEstado,doEstado,exportCombo,printCombo,openGestion,doGestion,goAgFalta,openDetail,openAgDetail,openAgForm,saveAgente,delAgente,openAsignar,doAsignar,openDevolver,doDevolver,openAsignarEquipo,doAsignarEquipo,printActaAgente,exportAgentes,printAgentes,go,goF,ptog,closeModal,openForm,saveForm,delRec,openRelease,doRelease,releaseLaptop,armarMesa,openAssign,doAssign,openAdmForm,saveAdm,delAdm,admEstadoEq,doAdmEstado,admTipo,admSede,admEstado,admRegistrar,printAdmin,
  exportAll,exportView,exportAdmin,exportLog,printList,printFicha,backupJSON,pickFile,resetSeed,wipe,clearF};
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el||el.disabled)return;const fn=ACT[el.dataset.act];if(!fn)return;
  e.preventDefault();const args=el.dataset.a!=null?el.dataset.a.split('|'):[];try{fn(...args)}catch(err){console.error(err);toast('Error: '+err.message,true)}});

/* ========= Inicio ========= */

if(!load())DB=blankDB();/* SinCo (P1): empieza vacío */
applyCustom();
render();
