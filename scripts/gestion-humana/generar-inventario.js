// scripts/gestion-humana/generar-inventario.js — P1 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026).
// Genera el Inventario de activos tecnológicos de Edwin (la app `app-inv` de su «Plataforma InConexion») para
// abrirlo DENTRO de SinCo, tal cual:
//   public/gestion-humana/inventario.html   (su marcado)
//   public/gestion-humana/inventario.css    (su hoja)
//   public/gestion-humana/inventario-app.js (su lógica)
//   public/gestion-humana/inventario-gh.js  (su integración con Gestión humana y su entrega desde Agentes)
// desde el HTML original, que vive FUERA del repo o en docs/gestion-humana/ (ignorado por git).
//
//   node scripts/gestion-humana/generar-inventario.js <ruta del HTML de Edwin> <raíz del repo>
//
// DATOS REALES: su Inventario trae una plantilla con datos reales (`const SEED_RAW=…`, en un <script> propio). Aquí
// NUNCA se lee, se copia ni se imprime: se salta por posición, y la app queda con `const SEED_RAW={}`. Si el HTML trae
// otros bloques que los conocidos, falla sin imprimir nada de ellos.
//
// Cambios (y nada más; sus reglas, textos y pantallas no se tocan: «tal cual en TODO», Edwin, 07/12/2026):
//   - sin su portada ni el aviso de «vista previa»; «⌂ Menú principal» e «Inicio» vuelven a SinCo;
//   - SheetJS y jsPDF de SinCo (js/vendor/), en vez de los de 2022 que trae dentro;
//   - empieza vacío (sin la plantilla);
//   - todo localStorage pasa a INV_STORE y su IndexedDB a SINCO_INV.archivos() (inventario-api.js, a mano): guarda en el
//     servidor (P2). Lo que hacía cuando otra pestaña guardaba, ahora lo hace cuando guarda otra persona;
//   - sin «Abrir en otra pestaña»: la sesión de SinCo vive en su pestaña, y dos copias abiertas chocarían al guardar;
//   - una confirmación más antes de «Restaurar» y de «Reemplazar todo» (pedido de Edwin, 07/12/2026);
//   - en «Ubicación», «Motivo / novedad», «Fecha de retiro» y «Adicionales» opcionales (pedido de Edwin, 16/12/2026);
//   - el código de cada activo lo pone el servidor, por rangos, y el Excel pasa por una vista previa (pedido del usuario,
//     23/12/2026; ver CODIGOS);
//   - la tarjeta «Equipos asignados» cuenta equipos completos (pedido de Sistemas, 29/12/2026; ver EQUIPOS_APP);
//   - seguridad: los textos que se pintaban sin pasar por su esc(), y revisar los códigos de una copia .json;
//   - en el celular, objetivos táctiles de 44 px (como Talento humano), al final de su hoja.
// Corre en un iframe del mismo origen. Falla si un reemplazo no encuentra su texto exacto (el HTML cambió): revisar el
// reemplazo antes de forzarlo. No imprime datos, solo tamaños.
// Prueba guardiana: server/tests/faseP1-inventario-html.test.js (con un HTML de datos inventados).
'use strict';
const fs = require('fs');
const path = require('path');

// Los mensajes solo nombran textos de ESTE archivo, nunca del HTML.
function veces(s, a, n, b) {
  const hay = s.split(a).length - 1;
  if (hay !== n) throw new Error(`"${a.slice(0, 60)}" aparece ${hay} veces (se esperaban ${n})`);
  return s.split(a).join(b);
}
function una(s, a, b) { return veces(s, a, 1, b); }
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

// Los <script> de `app-inv`, en orden y por cómo empiezan. Solo se copian los que tienen `usar`.
const BLOQUES = [
  { es: 'aviso de vista previa', empieza: '(function(){var enMarco=false;' },
  { es: 'SheetJS', empieza: '/*! xlsx.js' },
  { es: 'jsPDF', empieza: '/** @license' },
  { es: 'plantilla con datos reales', empieza: 'const SEED_RAW=' },
  { es: 'app', empieza: '\n"use strict";\n/* ========= Utilidades ========= */', usar: 'app' },
  { es: 'volver al menú', empieza: 'window.volverMenu=' },
  { es: 'integración con Gestión humana', empieza: '/* ===== Integración con Gestión Humana', usar: 'vinculo' },
  { es: 'entrega desde Agentes', empieza: '/* ===== Flujo de entrega desde Agentes', usar: 'entrega' },
];

// ── 1) Extraer, por posición: la plantilla con datos reales no se lee ──
function extraer(html) {
  const marca = '<script type="application/json" id="app-inv">';
  const i = html.indexOf(marca);
  if (i < 0 || html.indexOf(marca, i + 1) >= 0) throw new Error('no encontré una sola app del Inventario (app-inv)');
  let doc;
  try { doc = JSON.parse(html.slice(i + marca.length, html.indexOf('</script>', i))); } catch (e) { throw new Error('app-inv no es un JSON válido'); } // el mensaje de JSON.parse copiaría un trozo
  const piezas = {};
  let resto = '', pos = 0, n = 0;
  for (;;) {
    const a = doc.indexOf('<script', pos);
    if (a < 0) { resto += doc.slice(pos); break; }
    const b = doc.indexOf('</script>', a);
    const bloque = BLOQUES[n];
    if (b < 0 || !bloque || !doc.startsWith('<script>' + bloque.empieza, a)) throw new Error(`el bloque ${n + 1} no es el esperado (${bloque ? bloque.es : 'sobra'}): el HTML cambió, revisarlo`);
    if (bloque.usar) piezas[bloque.usar] = doc.slice(a + '<script>'.length, b);
    resto += doc.slice(pos, a);
    pos = b + '</script>'.length;
    n += 1;
  }
  if (n !== BLOQUES.length) throw new Error(`hay ${n} bloques (se esperaban ${BLOQUES.length}): el HTML cambió, revisarlo`);
  piezas.css = entre(resto, '<style>\n', '\n</style>');
  piezas.marcado = entre(resto, '<body>\n', '</body>').trim();
  if (!piezas.css.startsWith(':root{\n  --bg:#0a171e;')) throw new Error('la hoja no empieza como se esperaba');
  if (/SEED_RAW\s*=/.test(piezas.app + piezas.vinculo + piezas.entrega + piezas.css + piezas.marcado)) throw new Error('quedó la plantilla en una pieza: revisar');
  return piezas;
}

// ── 2) Adaptar a SinCo ──
// Va después de su "use strict", que tiene que seguir siendo lo primero del archivo.
const VOLVER = `/* SinCo: «⌂ Menú principal» e «Inicio» cierran la ventana de SinCo que contiene esta página. */
window.volverMenu=function(){try{if(window.parent!==window&&typeof window.parent.inventarioSistemasCerrar==='function')window.parent.inventarioSistemasCerrar()}catch(e){/* otro origen: nada */}};
`;
// Pedido de Edwin (09/12/2026): el logo arriba, con el título del módulo en la letra de la marca (Quicksand, de SinCo).
const CSS_MARCA = `
/* SinCo (09/12): logo de InConexion y título «Inventario Sistemas», siempre arriba. */
@font-face{font-family:'Quicksand';font-style:normal;font-weight:700;font-display:swap;src:url('../fonts/quicksand-latin-700.woff2') format('woff2')}
@font-face{font-family:'Quicksand';font-style:normal;font-weight:500;font-display:swap;src:url('../fonts/quicksand-latin-500.woff2') format('woff2')}
.sinco-col{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
.sinco-marca{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:4px 44px 0 40px}
.sinco-marca h1{margin:0;font-family:'Quicksand',"Segoe UI",system-ui,sans-serif;font-weight:700;font-size:22px;color:#fff;letter-spacing:.2px}
.sinco-logo{display:block;width:170px;height:auto}
.sinco-logo-menu{display:block;width:150px;height:auto;margin-bottom:4px}
.hdesc:empty{display:none}
@media (max-width:768px){.sinco-marca{padding:4px 8px 0}.sinco-marca h1{font-size:19px}.sinco-logo{width:140px}}`;

// Pedido de Edwin (reunión del 16/12/2026): en «Ubicación» dejan de ser obligatorios «Motivo / novedad», «Fecha de
// retiro» y «Adicionales» (sin asterisco y sin «Falta…» al guardar). Sede y Departamento, y los demás campos, siguen
// obligatorios como en su HTML. Si alguien marca uno de los tres «Obligatorio» en el editor de formularios, se vuelve a
// pedir. Esas tres llaves solo están en los grupos «Ubicación» (lo comprueba la prueba).
const UBICACION_OPCIONAL = [
  ["<div class=\"f ${f.t!=='chk'?'req':''} ", "<div class=\"f ${f.t!=='chk'?(f.req||!(f.opc||INV_OPCIONALES.includes(f.k))?'req':'opc'):''} "],
  ['function reqCheck(root){', "/* SinCo (Edwin, 16/12/2026): opcionales en «Ubicación». */\nconst INV_OPCIONALES=['motivo','fecharet','adicionales'];\nfunction reqCheck(root){"],
  ["if(!el||el.disabled||el.readOnly||f.offsetParent===null||f.style.display==='none')return;", "if(!el||el.disabled||el.readOnly||f.classList.contains('opc')||f.offsetParent===null||f.style.display==='none')return;"],
  ['toast(`Todos los campos son obligatorios. Falta', 'toast(`Todos los campos con * son obligatorios. Falta'],
];

// Pedido del usuario (23/12/2026): el código de cada activo lo pone el SERVIDOR (server/inv-codigos.js), consecutivo y sin
// repetidos, según el rango de su tipo. Lo que se cambia de su código: los formularios ya no dejan escribirlo ni «Guardar
// igual» con uno repetido; un activo nuevo se guarda con una marca que el servidor cambia por el definitivo; el editor de
// tipos pide el rango; y la importación de Excel pasa por la vista previa. Lo nuevo está en inventario-codigos.js, a mano.
// Pedido de Jhojan (23/12/2026): si el equipo es alquilado, el código sí se escribe (el del proveedor). Por eso al editar
// también puede cambiar, y entonces se espera al servidor igual que con uno nuevo.
const CODIGOS = [
  // «Propietario / proveedor» no se puede quitar de un formulario: de él depende el código.
  ["const LOCKED=['estado','administrable','fechaestado','tecnico','persona','identificacion','fechaasig'];",
    "const LOCKED=['estado','administrable','fechaestado','tecnico','persona','identificacion','fechaasig',/* SinCo: el código depende de él */'propiedad'];"],
  ["o=readForm(sk),key=s.key;\n  if(!o[key]){toast('El código es obligatorio.',true);$('#i_'+key).focus();return}",
    "o=readForm(sk),key=s.key,nid=id||uid(),tenia=id&&find(sk,id)[key]||'',campo=$('#i_'+key).value.trim(),cod=await INV_COD.codigo(sk,id,nid);if(cod===null)return;o[key]=cod;/* SinCo: lo pone el servidor; si es alquilado, el que ya trae el equipo */"],
  ["if(!o.nom&&$('#i_nom')?.placeholder)o.nom=$('#i_nom').placeholder;", "if(!o.nom&&$('#i_nom')?.placeholder)o.nom=INV_COD.nombre($('#i_nom').placeholder,campo,cod);else if(o.nom&&cod!==tenia)o.nom=INV_COD.nombre(o.nom,tenia,cod);"],
  ["\n  const dup=DB[sk].find(r=>r[key]===o[key]&&r.id!==id);\n  if(dup&&!await ask(`Ya existe un ${esc(s.one)} con el código <b>${esc(o[key])}</b>. ¿Guardar de todas formas?`,'Guardar igual'))return;", ''],
  ['DB[sk].push({id:uid(),...o});', 'DB[sk].push({id:nid,...o});'],
  ["save();closeModal();render();toast(id?'Guardado correctamente.':COMPS", "save();if(!id||cod!==tenia){if(!await INV_COD.guardado())return;o[key]=INV_COD.ver(rec[key])}closeModal();render();toast(id?'Guardado correctamente.'+(cod!==tenia?` Código nuevo: ${o[key]}.`:''):COMPS"],
  ["const codigo=v('adCod');if(!codigo){toast('El código es obligatorio.',true);return}\n  if(DB.admin.some(a=>a.codigo===codigo&&a.id!==id)){toast(`Ya existe un equipo con el código ${codigo}.`,true);return}",
    "const nid=id||uid(),tenia=id&&DB.admin.find(a=>a.id===id).codigo||'',codigo=await INV_COD.codigo('admin',id,nid,v('adTipo'));if(codigo===null)return;/* SinCo: lo pone el servidor; si es alquilado, el que ya trae el equipo */"],
  ['DB.admin.push({id:uid(),fecha:nowLocal(),...data});log(', 'DB.admin.push({id:nid,fecha:nowLocal(),...data});log('],
  ["save();toast(id?'Guardado correctamente.':`${data.tipo} ${codigo} registrado", "save();const otro=codigo!==tenia;if(otro&&!await INV_COD.guardado())return;const cod=INV_COD.ver(DB.admin.find(a=>a.id===nid)?.codigo);toast(id?'Guardado correctamente.'+(otro?` Código nuevo: ${cod}.`:''):`${data.tipo} ${cod} registrado"],
  ["${id?'':'readonly'} title=\"Se asigna solo según el tipo\"></div>", "readonly title=\"Lo pone el sistema, no se puede escribir\"><small class=\"cod-nota\">${id?'No cambia al editar':'Lo pone el sistema al guardar'}</small></div>"],
  ["El código se asigna solo según el tipo: ${ADM_T.map(t=>`${t[0].toLowerCase()} desde ${t[1]}`).join(', ')}.", '${INV_COD.textoAdm()}'],
  ['migrateV2();syncAgents();applyCustom();for(const [id,data] of Object.entries(files))', 'migrateV2();syncAgents();applyCustom();INV_COD.marcar();for(const [id,data] of Object.entries(files))'],
  ["log('Restauración de copia','','',f.name);save();render();", "log('Restauración de copia','','',f.name);save();if(!await INV_COD.guardado(true))return;render();"],
  ['<option value="merge">Combinar: actualizar por código y agregar nuevos</option>', '<option value="agregar">Agregar: cada fila es un activo nuevo</option><option value="merge">Combinar: actualizar por código y agregar nuevos</option>'],
  ["<button class=\"btn\" ${A('pickFile','fileXlsx')}>Importar Excel</button>", "<button class=\"btn\" ${A('invPlantilla')}>Descargar plantilla</button><button class=\"btn pri\" ${A('pickFile','fileXlsx')}>Importar Excel</button>"],
  ["const mode=$('#impMode')?.value||'merge';", "const mode=$('#impMode')?.value||'agregar';"],
  ['Ej.: Celulares corporativos para supervisores"></div></div>', 'Ej.: Celulares corporativos para supervisores"></div>${INV_COD.selRango(t,hasRecs)}</div>'],
  ["const a=$('#te_asig');if(a)t.asig=a.checked}", "const a=$('#te_asig');if(a)t.asig=a.checked;const g=$('#te_rango');if(g)t.rango=g.value}"],
  ["{toast('Escribe el nombre en plural y en singular.',true);return}", "{toast('Escribe el nombre en plural y en singular.',true);return}\n  if(!base&&!INV_COD.rangoDe(t)){toast('Elige el rango de códigos de este tipo.',true);return}/* SinCo */"],
  // En Libres, Asignados, En reparación y Malos, y en su Excel y PDF, el código (y el serial) salía vacío en monitores,
  // teclados, mouse y diademas: cada tipo lo guarda con su propio nombre.
  ["return k==='serial'?(x.r.serialt||x.r.serialp||x.r.serial):", "return k==='codigo'?x.r[S[x.sk].key]:k==='serial'?['serialt','serialp','serialm','serialtcd','serialmouse','serialdiadema','serial'].map(z=>x.r[z]).find(realV):"],
  ["o['Serial']=x.r.serialt||x.r.serialp||'';", "o['Serial']=cval(x,'serial')||'';"],
  ['equipoId:rec.id,codigo:rec.codigo,', 'equipoId:rec.id,codigo:rec[S[sk].key]||rec.codigo,'],
  // El propietario decide el código: que se diga en Ajustes, y que salga en el Excel de los administrables (para volver a subirlo).
  ['el formulario pide el precio de renta.', 'el formulario pide el precio de renta y el código que ya trae el equipo.'],
  ["'Tipo':x.tipo,'Marca':x.marca||'',", "'Tipo':x.tipo,'Propietario / proveedor':x.propiedad||'InConexion','Marca':x.marca||'',"],
  ["{header:['Código','Tipo','Marca',", "{header:['Código','Tipo','Propietario / proveedor','Marca',"],
];
// Pedido de Jhojan (23/12/2026): en una sola entrega se le pueden dar varios elementos a una persona, también del mismo tipo (dos
// monitores), y sumarle más a quien ya tiene. En su HTML era uno por categoría. El acta ya los listaba todos y ya se podía
// recibir uno solo. VARIOS: la ventana del agente (la pieza de entrega); VARIOS_APP: el texto de la ficha.
const VARIOS = [
  ["const it=eq.filter(x=>CATL(x.sk)===k);\n    if(it.length)return it.map(x=>`<tr class=\"has\">", "const it=eq.filter(x=>CATL(x.sk)===k),tiene=/* SinCo (23/12/2026): lo que ya tiene y, debajo, lo que se le suma */it.map(x=>`<tr class=\"has\">"],
  ["<\\/td><\\/tr>`).join('');\n    if(ret)return `<tr><td>", "<\\/td><\\/tr>`).join('');\n    if(ret)return tiene||`<tr><td>"],
  ["return `<tr><td><b>${ic(sks[0])} ${esc(l)}<\\/b><\\/td><td colspan=\"2\">${lib.length?`<select class=\"entSel\" data-cat=\"${k}\"><option value=\"\">— No entregar —<\\/option>", "if(it.length&&!lib.length)return tiene;\n    return tiene+`<tr><td><b>${ic(sks[0])} ${it.length?'Sumarle: ':''}${esc(l)}<\\/b><\\/td><td colspan=\"2\" class=\"entC\">${lib.length?`<select class=\"entSel\" data-cat=\"${k}\" aria-label=\"${esc(l)} a entregar\"><option value=\"\">— ${it.length?'No sumarle otro':'No entregar'} —<\\/option>"],
  ["<\\/option>`).join('')}<\\/select>`:'<span style=\"color:var(--muted);font-size:12.5px\">No hay elementos libres de este tipo.", "<\\/option>`).join('')}<\\/select>${lib.length>1?`<button class=\"btn sm ghost entMas\" ${A('otroEnt',k)} hidden>＋ Otro del mismo tipo<\\/button>`:''}`:'<span style=\"color:var(--muted);font-size:12.5px\">No hay elementos libres de este tipo."],
  ['Seleccione en cada categoría lo que le va a entregar. Solo puede tener un elemento por categoría.', 'Seleccione todo lo que le va a entregar: varios elementos, también del mismo tipo. Salen en una sola acta.'],
  ["if(b)b.textContent=L.length?`Entregar ${L.length} elemento(s) y generar acta`:'Entregar seleccionados y generar acta'};\n    $$('.entSel').forEach(x=>x.addEventListener('change',upd));upd()}", "if(b)b.textContent=L.length?`Entregar ${L.length} elemento(s) y generar acta`:'Entregar seleccionados y generar acta';\n    /* SinCo (23/12/2026): el mismo no se elige dos veces, y «Otro» aparece si queda alguno libre. */\n    $$('.entMas').forEach(m=>{const s=$$(`.entSel[data-cat=\"${m.dataset.a}\"]`),v=s.map(x=>x.value).filter(Boolean);s.forEach(x=>[...x.options].forEach(o=>{o.disabled=!!o.value&&o.value!==x.value&&v.includes(o.value)}));m.hidden=v.length<s.length||s.length>=s[0].options.length-1})};\n    $('#mbody .t.ent').onchange=upd;upd()}"],
  ["window.verHistAg=function(aid){agDetalleOrig(aid)};", "window.otroEnt=function(k){const s=$$(`.entSel[data-cat=\"${k}\"]`),n=s[0].cloneNode(true);n.value='';s[s.length-1].after(n);n.dispatchEvent(new Event('change',{bubbles:true}));n.focus()};/* SinCo */\nwindow.verHistAg=function(aid){agDetalleOrig(aid)};"],
  ["const sel=$$('.entSel').filter(s=>s.value).map(s=>s.value.split('|'));", "const sel=[...new Set($$('.entSel').map(s=>s.value).filter(Boolean))].map(v=>v.split('|'));/* SinCo */"],
  ["const obs=$('#entObs').value.trim();if(!obs){toast('Escriba la observación de la entrega.',true);$('#entObs').focus();return}\n  const f=$('#entF').value||nowLocal(),eq=equiposDe(aid);\n  for(const [sk] of sel)if(eq.some(x=>CATL(x.sk)===CATL(sk))){toast('Ya tiene un elemento de esa categoría. Primero recíbalo desde Asignados.',true);return}", "const obs=$('#entObs').value.trim();if(!obs){toast('Escriba la observación de la entrega.',true);$('#entObs').focus();return}\n  const f=$('#entF').value||nowLocal();"],
  ["Object.assign(ACT,{irAgente,", "Object.assign(ACT,{otroEnt,irAgente,"],
  // En la lista de Agentes, a quien tiene dos del mismo tipo se le veía uno.
  ["const chips=C.map(([k,l])=>{const it=eq.find(x=>CATL(x.sk)===k);return it?`", "const chips=C.map(([k,l])=>eq.filter(x=>CATL(x.sk)===k).map(it=>`"],
  ["${esc(title(it.sk,it.r))}<\\/span>`:''}).join('');", "${esc(title(it.sk,it.r))}<\\/span>`).join('')).join('');"],
];
// 30/12/2026: ya se cambia en un solo paso (ver CAMBIO_GH).
const VARIOS_APP = [['Para cambiar un elemento: recíbalo en <b>Asignados</b> y luego entréguele el nuevo desde <b>Agentes</b> (solo un elemento por categoría).', 'Para cambiar un elemento por otro del mismo tipo, use <b>🔁 Cambiar</b> en <b>Agentes</b> o en <b>Asignados</b>.']];
// Desde que el Excel ya está leído hasta que termina su importación: la hace inventario-codigos.js, con vista previa.
const EXCEL = ['    const res=importSheets(sheets,mode),tot=', "  }catch(err){toast('No se pudo leer el Excel: '", '    await INV_COD.cargar(f.name,sheets,mode);/* SinCo: vista previa, códigos por rango y reversible */\n'];
function conCodigos(js) {
  for (const [antes, despues] of CODIGOS) js = una(js, antes, despues);
  return tramo(js, ...EXCEL);
}

// Revisión a fondo del 23/12/2026 (pedida por el usuario): lo que fallaba en los filtros, las gráficas, lo exportado y las
// ventanas. Se aplican al final, en este orden. Cada arreglo tiene su prueba en inventario-revision-23dic.test.js.
const REVISION_APP = [
  // El buscador miraba también los códigos internos (y «[object Object]»), y no encontraba una fecha como se ve en la lista.
  ['function filterRows(sk){const u=UI[sk]', `/* SinCo (revisión 23/12/2026): por lo que se busca: lo que se ve del registro, y las fechas también como se muestran. Una cédula se encuentra con puntos o sin ellos. */
const SIN_USO=['so','marcatec','serialtec','marcamou','serialmou'];/* salieron del formulario (28/12/2026): lo que alguien haya guardado ahí no se borra, pero no se muestra ni se busca */
const textoDe=r=>norm(Object.entries(r).filter(([k,v])=>k!=='id'&&k!=='agenteId'&&!SIN_USO.includes(k)&&v!=null&&typeof v!=='object').map(([,v])=>/^\\d{4}-\\d\\d-\\d\\d(T|$)/.test(v)?v+' '+fmtDT(v):v).join(' '));
const tiene=(t,q)=>t.includes(q)||(/^\\d{1,3}(\\.\\d{3})+$/.test(q)&&t.includes(q.replace(/\\./g,'')));
function filterRows(sk){const u=UI[sk]`],
  ["if(q&&!norm(Object.values(r).join(' ')).includes(q))return false;\n    return true});", 'if(q&&!tiene(textoDe(r),q))return false;\n    return true});'],
  ["if(q&&!norm(Object.values(r).join(' ')).includes(q))return false;return true});", "if(q&&!tiene(textoDe(r)+' '+norm(cval({sk,r},'tipo')),q))return false;return true});"],
  ["(!q||norm(Object.values(x).join(' ')).includes(q))", '(!q||tiene(textoDe(x),q))'],
  // Los filtros solo ofrecían lo de las listas de Ajustes: lo que llega de Gestión humana o de un Excel con otro nombre no se podía filtrar.
  ['function selOpts(list,cur,all,none){', `/* SinCo (revisión 23/12/2026): lo de Ajustes y, al final, lo que hay en los datos y allá no está. */
const opcionesDe=list=>{const k={sedes:'sede',operaciones:'operacion',estados:'estado',propiedades:'propiedad'}[list],L=DB.lists[list]||[],D=[...allEq(),...allComp()].map(x=>x.r).concat(k==='estado'?[]:DB.admin);
  return [...L,...[...new Set(D.map(r=>r[k]))].filter(v=>v&&!L.includes(v)).sort((a,b)=>String(a).localeCompare(String(b),'es'))]};
function selOpts(list,cur,all,none){`],
  ["${(DB.lists[list]||[]).map(v=>`<option ${v===cur?'selected':''}>${esc(v)}</option>`).join('')}`}", "${opcionesDe(list).map(v=>`<option value=\"${esc(v)}\" ${v===cur?'selected':''}>${esc(v)}</option>`).join('')}`}"],
  // Las gráficas por sede dejaban por fuera las sedes que no están en Ajustes: la suma no daba el total.
  ["const sedes=[...DB.lists.sedes];if(P.some(x=>!x.sede))sedes.push('Sin sede');", "const sedes=[...new Set([...DB.lists.sedes,...P.map(x=>x.sede).filter(Boolean)])];if(P.some(x=>!x.sede))sedes.push('Sin sede');"],
  ["const sedes=[...DB.lists.sedes,'Sin sede'],sedeRows=", "const sedes=[...new Set([...DB.lists.sedes,...all.map(x=>x.sede).filter(Boolean)]),'Sin sede'],sedeRows="],
  // «Marcas más comunes»: monitores, teclados, mouse y diademas guardan la marca con otro nombre, y salían todos «Sin dato».
  ["marca:r.marcat||r.marcap||r.marca||'',r,eq:1}", "marca:marcaOf(sk,r)||'',r,eq:1}"],
  // La tarjeta «Portátiles» solo contaba como alquilados los de Alcom, y no los de otro proveedor.
  ["${cnt(p,r=>r.propiedad==='Alcom')} alquilados", '${cnt(p,r=>esRenta(r.propiedad))} alquilados'],
  // La dona y las barras contaban como «Libres» los estados propios de Ajustes (p. ej. «En préstamo»), que no están en Libres. Van aparte, solo si hay.
  ["const CATS=[['uso'", "const CATS_=[['uso'"],
  ["e==='Dado de baja'?'baja':'libre'}", "e==='Dado de baja'?'baja':isLibre(r)?'libre':'otro'}"],
  ['const P=panelPool(t),sub=', "const P=panelPool(t),CATS=P.some(x=>x.cat==='otro')?[...CATS_,['otro','Otro estado',CC.purple,'']]:CATS_,sub="],
  ["mode?A('goC',mode,t):A('goF',", "mode?A('goC',mode,t):c==='otro'?(t?A('goF',t,'estado','__otro'):A('go',goList)):A('goF',"],
  // Lo que se abre desde el Panel llegaba con los filtros de antes: una tarjeta decía 126 y la lista mostraba 30.
  ["function go(r){if(!VALID.includes(r))r='panel';", `/* SinCo (revisión 23/12/2026): go('*vista') la abre completa, sin los filtros que hubieran quedado puestos: cuenta lo mismo que la tarjeta o la gráfica del Panel. */
function sinFiltros(v){if(UI[v])Object.assign(UI[v],BLANKF);const u=CUI[v]||({admin:AUI2,actas:ACUI,agentes:window.AG2})[v];if(u)for(const k in u)if(k!=='sort'&&k!=='dir')u[k]='';if(v==='actas')window.ACMODE='pend';if(v==='historial')LOGQ=''}
function go(r){if(String(r)[0]==='*')sinFiltros(r=r.slice(1));if(!VALID.includes(r))r='panel';`],
  ["function goC(mode,tipo){CUI[mode].tipo=tipo||'';go(mode)}", "function goC(mode,tipo){sinFiltros(mode);CUI[mode].tipo=tipo||'';go(mode)}"],
  ["goList=t==='admin'?'admin':t?(isEq(t)?t:'inv-'+t):'inventario';", "goList='*'+(t==='admin'?'admin':t?(isEq(t)?t:'inv-'+t):'inventario');"],
  ["${k.map(x=>`<div class=\"card kpi\" ${A('go',x[0])}>", "${k.map(x=>`<div class=\"card kpi\" ${A('go','*'+x[0])}>"],
  ["${A('go','historial')}>Ver historial</button>", "${A('go','*historial')}>Ver historial</button>"],
  ["admTipo=t=>{AUI2.tipo=t||'';admGo()},admSede=s=>{AUI2.sede=s;admGo()},admEstado=s=>{AUI2.estado=s||'';admGo()};", "admPon=(k,v)=>{if(CUR!=='admin')sinFiltros('admin');AUI2[k]=v||'';admGo()},admTipo=t=>admPon('tipo',t),admSede=s=>admPon('sede',s),admEstado=s=>admPon('estado',s);"],
  // «Actas pendientes» y «Actas atrasadas», en Calidad de los datos: viniendo de «Actas firmadas» o de «Novedades de GH», abrían esa otra vista.
  ["'w',A('go','actas')],['Actas atrasadas", "'w',A('go','*actas')],['Actas atrasadas"],
  ["const acGoLate=()=>{ACUI.est='late';go('actas')};", "const acGoLate=()=>{sinFiltros('actas');ACUI.est='late';go('actas')};"],
  // Con «Administrables» elegido, las barras por sede y por operación abrían Torres.
  ["act:isEq(lsk)?A('goF',lsk,'sede',", "act:t==='admin'?A('admSede',s==='Sin sede'?'__none':s):isEq(lsk)?A('goF',lsk,'sede',"],
  ["act:A('goF',isEq(lsk)?lsk:'torre','operacion','__none')});", "act:t==='admin'?A('go',goList):A('goF',isEq(lsk)?lsk:'torre','operacion','__none')});"],
  // «Agentes sin nombre o sin cédula» › Ver: la vista Agentes (las personas de Gestión humana) no tiene ese filtro, y abría a todos.
  ["const goAgFalta=()=>{Object.assign(AUI,{q:'',operacion:'',sede:'',estado:'',eq:'falta'});go('agentes')};", `const goAgFalta=()=>modal('Agentes sin nombre o sin cédula',\`<table class="t"><thead><tr><th>Nombre</th><th>Cédula</th><th>Elementos</th><th class="act">Acciones</th></tr></thead><tbody>\${DB.agentes.filter(a=>!a.nombre||!a.cedula).map(a=>\`<tr style="cursor:default"><td>\${a.nombre?esc(a.nombre):'<span class="pend">FALTA NOMBRE</span>'}</td><td>\${a.cedula?esc(a.cedula):'<span class="pend">FALTA CÉDULA</span>'}</td><td>\${equiposDe(a.id).length}</td><td class="act"><button class="btn sm pri" \${A('openAgDetail',a.id)}>Ver agente</button></td></tr>\`).join('')}</tbody></table>\`,\`<button class="btn ghost" \${A('closeModal')}>Cerrar</button>\`);`],
  // El PDF de Torres y Portátiles salía con «Rendimiento» vacío; y un campo propio «Sí / No» salía «1», una fecha propia sin formato y un número propio como plata.
  ['function cell(sk,k,v,r){', `/* SinCo (revisión 23/12/2026): el dato como se ve, según el tipo de su campo. */
const verCampo=(sk,k,r)=>{const v=r[k]??'',t=((S[sk]||{F:{}}).F[k]||{}).t;return k==='_rend'?REND[rendOf(r)][0]:k==='precio'?money(v):t==='chk'?(v?'Sí':''):t==='date'||t==='datetime'?fmtDT(v):v};
function cell(sk,k,v,r){`],
  ["if(k==='fecha'||k==='fecharet')return esc(fmtDT(v));return esc(v)}", "if(k==='fecha'||k==='fecharet')return esc(fmtDT(v));return esc(S[sk]&&S[sk].F[k]?verCampo(sk,k,r):v)}"],
  ["`<td>${esc(k==='precio'?money(r[k]):r[k]??'')}</td>`", '`<td>${esc(verCampo(sk,k,r))}</td>`'],
  ["v=fmtDT(v);else if(f.t==='num')v=money(v);", "v=fmtDT(v);else if(f.t==='num'&&!f.custom)v=money(v);"],
  ["v=fmtDT(v);if(f.t==='num')v=money(v);return `<td class=\"k\">", "v=fmtDT(v);if(f.t==='num'&&!f.custom)v=money(v);return `<td class=\"k\">"],
  // Historial: el Excel salía completo aunque se hubiera buscado algo, y el conteo decía 1000 cuando había más.
  ["function logSheet(){return XLSX.utils.json_to_sheet(DB.log.map(", "function logSheet(L=DB.log){return XLSX.utils.json_to_sheet(L.map("],
  ["XLSX.utils.book_append_sheet(wb,logSheet(),'Historial');writeWB(wb,`Historial_inventario_", "XLSX.utils.book_append_sheet(wb,logSheet(logRows()),'Historial');writeWB(wb,`Historial_inventario_"],
  ["let LOGQ='';", "let LOGQ='';\nconst logRows=()=>{const q=norm(LOGQ);return DB.log.filter(l=>!q||tiene(textoDe(l),q))};/* SinCo (revisión 23/12/2026) */"],
  ["const draw=()=>{const q=norm(LOGQ),rows=DB.log.filter(l=>!q||norm(Object.values(l).join(' ')).includes(q)).slice(0,1000);$('#lc').textContent=`${rows.length} movimiento(s)`+(rows.length===1000?' (primeros 1000)':'');", "const draw=()=>{const L=logRows(),rows=L.slice(0,1000);$('#lc').textContent=`${L.length} movimiento(s)`+(L.length>1000?' (se ven los primeros 1000; el Excel los trae todos)':'');"],
  // Un Excel sin filas salía en blanco, sin los títulos de las columnas.
  ["function adminSheet(){return XLSX.utils.json_to_sheet(admData(DB.admin),{header:", "function adminSheet(L=DB.admin){return XLSX.utils.json_to_sheet(admData(L),{header:"],
  ["XLSX.utils.json_to_sheet(admData(admRows())),'Equipos Administrables')", "adminSheet(admRows()),'Equipos Administrables')"],
  ['tipo:l.tipo,codigo:l.codigo,detalle:l.detalle})))}', "tipo:l.tipo,codigo:l.codigo,detalle:l.detalle})),{header:['fecha','usuario','accion','tipo','codigo','detalle']})}"],
  ["observacion:[h.obs,h.obsDev].filter(Boolean).join(' · ')})))}", "observacion:[h.obs,h.obsDev].filter(Boolean).join(' · ')})),{header:['tipo','codigo','equipo','agente','cedula','entregado','devuelto','observacion']})}"],
  ['XLSX.utils.json_to_sheet(data),MODE_T[mode][0])', "XLSX.utils.json_to_sheet(data,{header:[...new Set([...cols.map(c=>c[1]),'Serial'])]}),MODE_T[mode][0])"],
  // Actas: el buscador no encontraba lo que se ve en el renglón (la observación, la fecha, el tipo) ni el serial.
  ["return !q||norm([a.numero,a.nombre,a.cedula,a.operacion,a.motivo,a.tecnico,...a.items.map(i=>i.codigo+' '+i.elem+' '+i.eqCode)].join(' ')).includes(q)});", "return !q||tiene(norm([a.numero,a.nombre,a.cedula,a.operacion,a.motivo,a.obs,a.tecnico,fmtDT(a.creada),(ACTA_T[a.tipo]||ACTA_T.entrega).t,ACTA_ST[st][0],a.firmada?fmtDT(a.firmada.fecha)+' '+(a.firmada.nota||''):'',...a.items.map(i=>[i.codigo,i.elem,i.eqCode,i.desc,i.serial].join(' '))].join(' ')),q)});"],
  // «los sillas»: el género de un tipo propio no se guarda; sale de su nombre en singular.
  ["const fem=tag=>/^Nueva/.test(S[tag].nuevo||'');", "const fem=tag=>/^Nueva/.test(S[tag].nuevo||'')||(!!S[tag].custom&&/a$/.test(norm(S[tag].one).split(' ')[0]));"],
  // «Otro estado» en el Panel abre la lista con esos: el filtro «Estado» lo dice.
  ['if(u.estado&&r.estado!==u.estado)return false;', "if(u.estado==='__otro'?catOf(r)!=='otro':u.estado&&r.estado!==u.estado)return false;"],
  ["${selOpts('estados',u.estado,'Todos')}</select>", "${selOpts('estados',u.estado,'Todos')}${u.estado==='__otro'?'<option value=\"__otro\" selected>Otro estado</option>':''}</select>"],
  // «Limpiar filtros» solo estaba en la lista de cada tipo. Ahora también en Libres, Asignados, En reparación, Malos, Equipos administrables, Actas y Agentes.
  ['function goF(sk,key,val){', "const btnLimpiar=v=>`<button class=\"btn sm ghost\" ${A('limpiar',v)}>Limpiar filtros</button>`;\nfunction limpiar(v){const m=window.ACMODE;sinFiltros(v);window.ACMODE=m;render()}\nfunction goF(sk,key,val){"],
  ["${selOpts('operaciones',u.operacion,'Todas','Sin operación')}</select></label></div>\n     <div class=\"countline\" id=\"ccount\">", "${selOpts('operaciones',u.operacion,'Todas','Sin operación')}</select></label>${btnLimpiar(mode)}</div>\n     <div class=\"countline\" id=\"ccount\">"],
  ["</select></label></div>\n   <div class=\"countline\" id=\"admcount\">", "</select></label>${btnLimpiar('admin')}</div>\n   <div class=\"countline\" id=\"admcount\">"],
  ["</select></label></div><div class=\"countline\" id=\"account\">", "</select></label>${btnLimpiar('actas')}</div><div class=\"countline\" id=\"account\">"],
  ['const ACT={setPT,', 'const ACT={limpiar,setPT,'],
  // En «Historial y actas» de una persona: al subir, cambiar o quitar un PDF (o al guardar sus datos) se pasaba a la ventana de entregar. Ahora sigue ahí.
  ["$('#mtitle').textContent.startsWith('Agente'))openAgDetail(aid);else render()}", "$('#mtitle').textContent.startsWith('Agente'))verHistAg(aid);else render()}"],
  ['save();openAgDetail(f.agenteId)}', 'save();verHistAg(f.agenteId)}'],
  ["save();render();openAgDetail(a.id);toast('Agente guardado.')}", "save();render();verHistAg(a.id);toast('Agente guardado.')}"],
  // «Cambiar PDF» en el mismo minuto en que se subió el primero (al ver que era el equivocado): seguía mostrando el primero. La hora se guarda sin segundos.
  ['DB.firmas.filter(f=>f.agenteId===aid&&f.itemKey===key).sort(', 'DB.firmas.filter(f=>f.agenteId===aid&&f.itemKey===key).reverse().sort('],
  // «¿Eliminar el torre…?», «¿Eliminar el diadema…?»: con su artículo.
  ['¿Eliminar el ${esc(s.one)} <b>', "¿Eliminar ${fem(sk)?'la':'el'} ${esc(s.one)} <b>"],
  // «Borrar todo» y «Restaurar datos de la plantilla» conservan los tipos y los campos agregados, pero perdían los nombres, los obligatorios y los campos quitados en «Editar formulario» (y la fecha de la última copia).
  ['ex=DB.extra;DB=blankDB();Object.assign(DB,{user:u,lists:Ls,tipos:tp,extra:ex});', 'ex=DB.extra,bm=DB.baseMods,lb=DB.lastBackup;DB=blankDB();Object.assign(DB,{user:u,lastBackup:lb,lists:Ls,tipos:tp,extra:ex,baseMods:bm});'],
  ['ls=DB.lists;seedDB();Object.assign(DB,{user:u,lastBackup:lb,tipos:tp,extra:ex});', 'ls=DB.lists,bm=DB.baseMods;seedDB();Object.assign(DB,{user:u,lastBackup:lb,tipos:tp,extra:ex,baseMods:bm});'],
  // Con una pregunta abierta, Escape no hacía nada: ahora es «Cancelar» (la ventana de abajo sigue abierta).
  ["if($('#ask').classList.contains('hide'))closeModal()});", "if($('#ask').classList.contains('hide'))closeModal();else $('#ano').click()});"],
  // El número de un acta nueva también lo pone el servidor al guardar: dos personas a la vez generaban dos actas con el mismo número, y al volver a abrir le cambiaba a la que ya estaba impresa. El PDF sale cuando el acta ya quedó guardada.
  ['DB.actas.unshift({id:uid(),numero:actaNum(),tipo:c.tipo,', 'DB.actas.unshift({...INV_COD.acta(),tipo:c.tipo,'],
  ["const acta={id:uid(),numero:actaNum(),tipo:$('#agTipo').value,", "const acta={...INV_COD.acta(),tipo:$('#agTipo').value,"],
  ['function doActaGen(){', 'async function doActaGen(){'],
  ["· ${its.length} elemento(s)`);save();\n  pdfActa(acta);", "· ${its.length} elemento(s)`);save();if(!await INV_COD.numeradas([acta]))return;/* SinCo (24/12/2026) */\n  pdfActa(acta);"],
  ['function doActaFill(id){', 'async function doActaFill(id){'],
  ['${ACTA_T[a.tipo].t}`);save();pdfActa(a);', '${ACTA_T[a.tipo].t}`);save();if(!await INV_COD.numeradas([a]))return;pdfActa(a);'],
  // El botón «PDF» de «Actas» sin conexión: un acta que todavía no se ha guardado salía con «Por asignar (…)» impreso. Ahora lo explica.
  ['function pdfActa(acta){if(!window.jspdf){', 'function pdfActa(acta){if(INV_COD.sinNumero(acta))return;if(!window.jspdf){'],
  // 24/12/2026 (aprobado por el usuario): el número de un acta eliminada no se vuelve a usar nunca. Lo cuida el servidor (inv-estado.js), que pone todos los números; aquí ya no se calcula ninguno, y al eliminar un acta se dice.
  ["function actaNum(){const y=new Date().getFullYear();const n=DB.actas.filter(a=>String(a.numero).includes('-'+y+'-')).length+1;return `ACT-${y}-${String(n).padStart(4,'0')}`}\n/* subir PDF firmado", '/* subir PDF firmado'],
  ['¿Eliminar el registro del acta <b>${esc(a.numero)}</b>?${a.firmada?', '¿Eliminar el registro del acta <b>${esc(a.numero)}</b>? Su número no se vuelve a usar.${a.firmada?'],
  // La tarjeta «Agentes» del Panel (y el número del menú) contaba también a las personas retiradas, y la lista que abre solo muestra a las activas (fila 44b, 24/12/2026). Quién tiene equipos y ya se retiró sigue en «Equipos asignados» y en «Novedades de GH».
  ['function panelTypes(){', "/* SinCo (24/12/2026): los de la vista Agentes: las personas activas en Gestión humana, con su registro de aquí. */\nconst agLista=()=>window.GH?GH.activos().map(e=>DB.agentes.find(a=>a.ghId===e.id)||{id:'-'}):DB.agentes;\nfunction panelTypes(){"],
  ["else if(k==='agentes')n=DB.agentes.length;", "else if(k==='agentes')n=agLista().length;"],
  ["['agentes','Agentes',DB.agentes.length,`${DB.agentes.filter(a=>equiposDe(a.id).length).length} con equipo asignado`]", "['agentes','Agentes',agLista().length,`${agLista().filter(a=>equiposDe(a.id).length).length} con equipo asignado`]"],
  // «Flamingo» y «Practicantes» (pedido del usuario, 24/12/2026): solo en el Inventario. A la lista ya guardada las agrega una migración (server/db.js); la próxima, Sistemas la agrega en «Ajustes y datos».
  ["'Consul Andres Yepe','Tecnologia','Administrativos'],", "'Consul Andres Yepe','Tecnologia','Administrativos','Flamingo','Practicantes'],"],
  // Una RAM escrita como un número solo («16») son GB: salía como «RAM no registrada». Los rangos de Edwin (8 y 16) no cambian; lo que no se entiende sigue sin dato.
  ["const ramGB=v=>{const t=String(v||'');const n=parseFloat(t.replace(',','.'));return /gb/i.test(t)&&n?n:null};", "const ramGB=v=>{const t=String(v||'').trim();const n=parseFloat(t.replace(',','.'));return n&&(/gb/i.test(t)||(/^\\d+([.,]\\d+)?$/.test(t)&&n<=256))?n:null};"],
];
// Pedido de Bryan (Sistemas, 28/12/2026): «Torre / Todo en uno» en UN solo registro: el serial de la torre y el de la pantalla, por separado, y procesador, RAM y disco (los campos que ya
// había). Vale en «Torres» y en los tipos propios del rango de torres (Sistemas creó «Equipos Todo en Uno (AIO)»). Todo opcional: `opc`, sin asterisco (si Sistemas marca uno «Obligatorio» en
// «Editar formulario», se vuelve a pedir). El sistema operativo, el teclado y el mouse salieron el mismo día (corrección de Bryan): el teclado y el mouse son su propio elemento. Si alguien alcanzó a
// llenarlos, no se borra: deja de mostrarse y de buscarse (SIN_USO). Lo ya guardado, los códigos y los Excel de antes siguen igual. El aviso de un serial repetido está en inventario-codigos.js.
// Pedido del usuario (30/12/2026): el título de «Torres» decía «Torre / todo en uno», pero el todo en uno tiene su propio tipo. Los campos son los mismos y cada formulario se nombra solo a sí mismo. En el del
// todo en uno, `serial de la torre` queda como otro nombre de su columna: un Excel de antes entra igual.
// Pedido del usuario (31/12/2026): el serial de la pantalla solo lo pide el todo en uno (`PANTALLA`). En una torre ya no está en el formulario ni en la plantilla (`PANTALLA_ANTES`), pero no se borra nada y un Excel de antes se importa igual.
const TODO_EN_UNO = [
  ["const S={\n  torre:{label:'Torres'", `/* SinCo (Bryan, 28/12/2026): lo de una torre o un todo en uno, en un solo registro. Todo opcional (opc). */
const PC=()=>[F('procesador','Procesador',{opc:1}),F('velocidad','Velocidad',{opc:1}),F('ram','RAM',{opc:1}),F('discod','Disco',{opc:1}),F('tipod','Tipo de disco',{up:1,opc:1})];
const PANTALLA=()=>['Pantalla',[F('serialpan','Serial de la pantalla',{opc:1,x:['serial pantalla']})]];
/* SinCo (31/12/2026): la torre ya no la pide: su monitor es un elemento aparte. Si una la tenía guardada, o la trae un Excel de antes, se conserva y se ve en su ficha (antes). */
const PANTALLA_ANTES=()=>F('serialpan','Serial de la pantalla',{hide:1,antes:1,x:['serial pantalla']}),conDato=(f,r)=>!f.antes||realV(r[f.k]);
const S={
  torre:{label:'Torres'`],
  ["['Torre',[F('marcat','Marca',{up:1}),F('modelot','Modelo'),F('serialt','Serial'),F('procesador','Procesador'),F('velocidad','Velocidad'),F('ram','RAM'),F('discod','Disco'),F('tipod','Tipo de disco',{up:1})]],COSTO()",
    "['Torre',[F('marcat','Marca',{up:1}),F('modelot','Modelo'),F('serialt','Serial de la torre',{opc:1,x:['serialt','serial']}),...PC(),PANTALLA_ANTES()]],COSTO()"],
  ["const base=[F('marca','Marca',{up:1}),F('modelo','Modelo'),F('serial','Serial')];",
    "const uno=t.rango==='torres',aio=uno&&INV_EQUIPOS.esTodoEnUno(t),base=[F('marca','Marca',{up:1}),F('modelo','Modelo'),...(uno?[F('serial',aio?'Serial del todo en uno':'Serial de la torre',{opc:1,x:['serial','serial de la torre']}),...PC()]:[F('serial','Serial')])];/* SinCo (28 y 30/12/2026) */"],
  ["['Datos del equipo',[...base,...cust]],COSTO()", "[aio?'Todo en uno':'Datos del equipo',[...base,...cust,...(uno&&!aio?[PANTALLA_ANTES()]:[])]],...(aio?[PANTALLA()]:[]),COSTO()"],
  // El acta (y las listas de lo que tiene una persona): la pantalla va en la descripción de su único renglón; en el PDF, en su propia línea.
  ['function itemsEq(sk,r){const out=[', "/* SinCo (28/12/2026): la pantalla que va con la torre o el todo en uno. */\nconst pantallaDe=r=>realV(r.serialpan)?['Pantalla: serial '+r.serialpan]:[];\nfunction itemsEq(sk,r){const out=["],
  ["desc:[eqName(r),r.procesador,r.ram,r.discod].filter(realV).join(' · '),serial:", "desc:[eqName(r),r.procesador,r.ram,r.discod,...pantallaDe(r)].filter(realV).join(' · '),serial:"],
  ["const vals=[String(i+1),it.elem,it.codigo,(it.desc||'')+(it.comp!=='equipo'?", "const vals=[String(i+1),it.elem,it.codigo,(it.desc||'').replace(' · Pantalla: ','\\nPantalla: ')+(it.comp!=='equipo'?"],
  // El buscador al elegir un equipo mira seriales por su nombre (el de las listas ya mira todo el registro).
  ["r.serialdiadema,r.serial,r.sede].join(' ')).includes(q)))", "r.serialdiadema,r.serial,r.serialpan,r.sede].join(' ')).includes(q)))"],
  // 31/12/2026 (pedido del usuario): el serial de la pantalla que alguna torre ya tuviera guardado sale en la ficha, en la impresa y en el Excel; si no hay ninguno, no se nombra.
  ["&&!(f.k==='precio'&&esRenta(r.propiedad))).map(f=>{let v=r[f.k];", "&&!(f.k==='precio'&&esRenta(r.propiedad))&&conDato(f,r)).map(f=>{let v=r[f.k];"],
  ["const cells=fs.filter(f=>f.t!=='chk').map(f=>{", "const cells=fs.filter(f=>f.t!=='chk'&&conDato(f,r)).map(f=>{"],
  ["function rowsFor(sk,list){const s=S[sk];return list.map(r=>{const o={};s.fields.forEach(f=>{", "function rowsFor(sk,list,L=S[sk].fields){return list.map(r=>{const o={};L.forEach(f=>{"],
  ["function sheetOf(sk,list){const s=S[sk],ws=XLSX.utils.json_to_sheet(rowsFor(sk,list),{header:s.fields.map(exportName)});ws['!cols']=s.fields.map(f=>({", "function sheetOf(sk,list){const L=S[sk].fields.filter(f=>!f.antes||list.some(r=>conDato(f,r))),ws=XLSX.utils.json_to_sheet(rowsFor(sk,list,L),{header:L.map(exportName)});ws['!cols']=L.map(f=>({"],
  // Un serial que ya tiene otro equipo: se avisa antes de guardar, y la persona decide.
  ["async function saveForm(again){if(!reqCheck($('#frm')))return;", "async function saveForm(again){if(!reqCheck($('#frm'))||!await INV_COD.seriales(FORM.sk,FORM.id))return;"],
];
const REVISION_GH = [
  // El Panel abre Agentes sin la búsqueda que hubiera quedado puesta (ver `sinFiltros` en inventario-app.js).
  ["const AG2={q:'',op:''};", "const AG2=window.AG2={q:'',op:''};"],
  // Agentes: la cédula se encuentra con puntos o sin ellos.
  ["(!q||norm(e.nombre+' '+e.numId).includes(q)))", "(!q||norm(e.nombre+' '+e.numId).includes(q)||(/^[\\d.\\s]+$/.test(q)&&ced_(e.numId).includes(ced_(q)))))"],
  ["<\\/select><\\/label><\\/div><div class=\"countline\" id=\"ag2c\">", "<\\/select><\\/label>${btnLimpiar('agentes')}<\\/div><div class=\"countline\" id=\"ag2c\">"],
  // «Ir a Asignados de esta persona» dejaba puestos los filtros de antes: podía salir la lista vacía o a medias.
  ["try{CUI.asignados.q=a.cedula||a.nombre}catch(e){}go('asignados')};", "sinFiltros('asignados');CUI.asignados.q=a.cedula||a.nombre;go('asignados')};"],
  // Al recibir con el acta ya firmada: si el PDF no se pudo guardar, la ventana decía «guardada firmada».
  ["Acta ${L.map(x=>x.numero).join(', ')} ${f?'guardada firmada':'generada'}.`)};", "Acta ${L.map(x=>x.numero).join(', ')} ${L.sinBajar?'creada'+INV_COD.SIN_BAJAR:!f?'generada':L.every(x=>x.firmada)?'guardada firmada':'creada, pero el PDF firmado no se guardó: súbalo en Actas'}.`)};"],
  ["(${L.map(x=>x.numero).join(', ')})${f?', guardada firmada':''}.`)};", "(${L.map(x=>x.numero).join(', ')})${L.sinBajar?INV_COD.SIN_BAJAR:!f?'':L.every(x=>x.firmada)?', guardada firmada':', pero el PDF firmado no se guardó: súbalo en Actas'}.`)};"],
  ["recibido${dest==='Libre'?", "recibid${fem(sk)?'a':'o'}${dest==='Libre'?"],
  // El acta sale cuando el movimiento ya quedó guardado y con el número del servidor (ver INV_COD.numeradas). Si otra persona cambió lo mismo y guardó primero, ya no se descarga un acta de algo que no se hizo.
  ["if(obs&&!x.obs)x.obs=obs});save();\n  if(firmado)for(", "if(obs){x.obs=x.obs||obs;x.motivo=obs.replace(/^Motivo del cambio: /,'')}/* SinCo (30/12/2026): el motivo, tal como lo escribieron */});save();if(!await INV_COD.numeradas(nuevas))return null;/* SinCo (24/12/2026) */\n  if(firmado)for("],
  ["setAgent(sk,r,a,f,obs)}}),obs);\n  render();", "setAgent(sk,r,a,f,obs)}}),obs);if(!n)return;\n  render();"],
  ["`Cambio: reemplaza ${title(sk,r)} · ${mot}`)},mot);\n  render();", "`Cambio de equipo: reemplaza ${title(sk,r)} · ${mot}`)},`Motivo del cambio: ${mot}`);if(!L)return;\n  render();"],
  ["aplicarDestino(sk,r,a,dest,mot)},mot,f);\n  trasRecibo(", "aplicarDestino(sk,r,a,dest,mot)},mot,f);if(!L)return;\n  trasRecibo("],
  ["aplicarDestino(sk,r,a,dest[v],mot)}),mot,f);\n  trasRecibo(", "aplicarDestino(sk,r,a,dest[v],mot)}),mot,f);if(!L)return;\n  trasRecibo("],
  // Dos actas con el mismo número (solo en copias de antes): a la más nueva le ponía el mayor de las que hay más uno, que podía ser el de una eliminada. Ahora se lo pone el servidor (24/12/2026).
  ["window.actaNum=function(){const y=new Date().getFullYear(),mx=Math.max(0,...DB.actas.map(a=>{const m=String(a.numero||'').match(new RegExp('ACT-'+y+'-(\\\\d+)'));return m?+m[1]:0}));return `ACT-${y}-${String(mx+1).padStart(4,'0')}`};\ntry{const vis=new Set()", 'try{const vis=new Set()'],
  ['if(vis.has(a.numero)){a.numero=actaNum();ch=true}', 'if(vis.has(a.numero)){a.numero=INV_RANGOS.marca(a.id);ch=true}'],
];
// Pedido de Sistemas (29/12/2026): la tarjeta «Equipos asignados» cuenta equipos completos (una persona, un equipo), ya no elementos, y abre la lista de quiénes lo tienen completo y
// qué les falta a los demás. La regla, la cuenta y la vista están en inventario-equipos.js, a mano; aquí, solo dónde se llaman. Las otras tarjetas no cambian.
const EQUIPOS_APP = [
  ["['asignados','Equipos asignados',comboAll('asignados').length,`${DB.agentes.filter(a=>equiposDe(a.id).length).length} agentes con equipo`]", '/* SinCo (29/12/2026) */INV_EQUIPOS.tarjeta()'],
  ["const VALID=['panel',", "const VALID=['panel','equipos',"],
  ["if(CUR==='panel')vPanel();else if(MODE_F[CUR])", "if(CUR==='panel')vPanel();else if(CUR==='equipos')INV_EQUIPOS.vista();else if(MODE_F[CUR])"],
];
// Al abrir directo en esa vista: se vuelve a pintar cuando ya se sabe lo de Gestión humana.
const EQUIPOS_GH = [["if(CUR==='agentes')render();", "if(CUR==='agentes'||CUR==='equipos')render();"]];
// Pedido de Sistemas (29/12/2026): al entregar, recibir o cambiar se elige si el acta se descarga. Sin la casilla se crea igual, con su número, y queda por firmar en «Actas pendientes». La
// casilla y lo que recuerda están en inventario-codigos.js, a mano; aquí, solo dónde se usa. Los mensajes de «Recibir» que ya cambiaba REVISION_GH se completan allá.
const DESCARGA_GH = [
  ["async function conActa(fn,obs,firmado){const antes=new Set(", "async function conActa(fn,obs,firmado){const bajar=INV_COD.descarga(),/* SinCo (29/12/2026) */antes=new Set("],
  ["  else nuevas.forEach(x=>{try{pdfActa(x)}catch(err){console.error(err)}});\n  return nuevas}", "  else if(bajar)nuevas.forEach(x=>{try{pdfActa(x)}catch(err){console.error(err)}});else nuevas.sinBajar=true;\n  return nuevas}"],
  ["Acta ${n.map(x=>x.numero).join(', ')} generada: imprímala, hágala firmar y súbala en Actas.`)};", "Acta ${n.map(x=>x.numero).join(', ')} ${n.sinBajar?'creada'+INV_COD.SIN_BAJAR:'generada: imprímala, hágala firmar y súbala en Actas'}.`)};"],
  ["Acta ${L.map(x=>x.numero).join(', ')} generada.`)};", "Acta ${L.map(x=>x.numero).join(', ')} ${L.sinBajar?'creada'+INV_COD.SIN_BAJAR:'generada'}.`)};"],
  ["${ret?'':`<button class=\"btn pri\" ${A('doEntrega',aid)}>", "${ret?'':`${INV_COD.casilla()}<button class=\"btn pri\" ${A('doEntrega',aid)}>"],
  ["<button class=\"btn pri\" ${A('doCambio',aid,sk,id)}>", "${INV_COD.casilla()}<button class=\"btn pri\" ${A('doCambio',aid,sk,id)}>"],
  ["<button class=\"btn pri\" ${A('doRecibo',aid,sk,id)}>", "${INV_COD.casilla()}<button class=\"btn pri\" ${A('doRecibo',aid,sk,id)}>"],
  ["<button class=\"btn pri\" ${A('doReciboTodo',aid)}>", "${INV_COD.casilla()}<button class=\"btn pri\" ${A('doReciboTodo',aid)}>"],
  ["<span id=\"rcPdfN\">Si no la adjunta, se genera el PDF para imprimir y firmar<\\/span>", "<span id=\"rcPdfN\">Si no la adjunta, queda por firmar en «Actas pendientes»<\\/span>"],
  ["<span id=\"rtPdfN\">Si no la adjunta, se genera el PDF para imprimir y firmar<\\/span>", "<span id=\"rtPdfN\">Si no la adjunta, queda por firmar en «Actas pendientes»<\\/span>"],
  ["$('#rcPdf').closest('.ghdrop').classList.toggle('ok',!!f)}};", "$('#rcPdf').closest('.ghdrop').classList.toggle('ok',!!f);INV_COD.conFirmada(f)}};"],
  ["$('#rtPdf').closest('.ghdrop').classList.toggle('ok',!!f)}};", "$('#rtPdf').closest('.ghdrop').classList.toggle('ok',!!f);INV_COD.conFirmada(f)}};"],
];
// Pedido de Sistemas (29/12/2026): «Una sola acta con todo». Al subirla firmada cierra las actas de entrega pendientes que cubre por completo; si se quita o se anula, vuelven a pendientes. La ventana,
// la regla y los textos están en inventario-acta-unica.js, a mano; aquí, solo dónde se llaman. Ojo: un acta cerrada con otra usa el archivo de la otra, y anularla no lo borra.
const UNICA_APP = [
  ["const ACT={limpiar,setPT,", "const ACT={limpiar,setPT,/* SinCo (29/12/2026) */actaUnica:aid=>INV_UNICA.abrir(aid),generarUnica:()=>INV_UNICA.generar(),"],
  ["if(acta)keys=acta.items.map(i=>i.key);\n", "if(acta)keys=acta.items.filter(i=>acta.tipo!=='cambio'||i.dir!=='devuelve')/* SinCo (30/12/2026): en un cambio, la firma es del que recibe */.map(i=>i.key);\n  const cierra=await INV_UNICA.confirmar(acta);if(!cierra)return;/* SinCo (29/12/2026): ver inventario-acta-unica.js */\n"],
  ["  if(acta){acta.firmada={fileId,fileName:file.name,size:file.size,fecha:nowLocal()}}\n  log('Acta firmada subida','agente',a?a.cedula:'',`${file.name} · ${keys.length} elemento(s)${acta?' · '+acta.numero:''}`);save();\n  toast('Acta firmada guardada.');", "  const hoy=acta&&DB.actas.find(x=>x.id===acta.id);let L=[];if(hoy){hoy.firmada={fileId,fileName:file.name,size:file.size,fecha:nowLocal()};L=INV_UNICA.cerrar(hoy,cierra)}\n  log('Acta firmada subida','agente',a?a.cedula:'',`${file.name} · ${keys.length} elemento(s)${acta?' · '+acta.numero:''}${L.length?' · cierra '+L.map(x=>x.numero).join(', '):''}`);save();\n  toast('Acta firmada guardada.'+(L.length?` Con ella quedaron firmadas: ${L.map(x=>x.numero).join(', ')}.`:''));"],
  ["async function delFirma(fid){const f=DB.firmas.find(x=>x.id===fid);", "async function delFirma(fid){const f=DB.firmas.find(x=>x.id===fid);if(INV_UNICA.unicaDe(f))return INV_UNICA.quitar(f);"],
  ["' También se quitará el PDF firmado asociado.':''}`,'Eliminar',true))return;\n  if(a.firmada){DB.firmas=DB.firmas.filter(f=>f.fileId!==a.firmada.fileId);try{await IDB.del(a.firmada.fileId)}catch(e){}}", "INV_UNICA.alAnular(a):''}`,'Eliminar',true))return;\n  if(a.firmada&&!a.firmada.con){const f=a.firmada.fileId;DB.firmas=DB.firmas.filter(x=>x.fileId!==f);try{await IDB.del(f)}catch(e){}INV_UNICA.reabrir(f)}"],
  ["`<button class=\"btn pri\" ${A('openActaGen')}>${ic('pdf')} Generar acta manual</button>`,", "`${INV_UNICA.boton()}<button class=\"btn pri\" ${A('openActaGen')}>${ic('pdf')} Generar acta manual</button>`,"],
  ["${st==='firmada'?'Cerrada '+esc(fmtDT(a.firmada.fecha)):", "${st==='firmada'?(a.firmada.nota?esc(a.firmada.nota)+'<br>':'Cerrada ')+esc(fmtDT(a.firmada.fecha)):"],
  ["<td>${x.items.length} elemento(s)</td><td><span class=\"pill ${ACTA_ST[st][1]}\">${ACTA_ST[st][0]}</span></td>", "<td>${x.items.length} elemento(s)</td><td><span class=\"pill ${ACTA_ST[st][1]}\">${ACTA_ST[st][0]}</span>${x.firmada&&x.firmada.nota?`<br><small style=\"color:var(--muted)\">${esc(x.firmada.nota)}</small>`:''}</td>"],
  // 30/12/2026 (pedido del usuario): el PDF lista también las actas que reúne, debajo de los elementos, y sus firmas nunca quedan solas en otra hoja.
  ["else table(T.sec,acta.items);\n  if(y>215){d.addPage();y=20}", "else table(T.sec,acta.items);\n  y=INV_UNICA.enPdf(d,acta,y);/* SinCo (30/12/2026): las actas que reúne */\n  if(y>215){d.addPage();y=20}"],
  ["  if(y>222){d.addPage();y=20}\n  d.setFontSize(9.5);d.setTextColor(40);const tl=", "  if(y>INV_UNICA.hasta(d,acta)){d.addPage();y=20}\n  d.setFontSize(9.5);d.setTextColor(40);const tl="],
  ["if(y+needH>262){d.addPage();y=40}", "if(y+needH>(acta.todo?278:262)){d.addPage();y=40}"],
  ["<button class=\"btn\" ${A('openActaGen',id)}>${ic('pdf')} Acta de entrega</button>`:''}", "<button class=\"btn\" ${A('openActaGen',id)}>${ic('pdf')} Acta de entrega</button>${INV_UNICA.boton(id)}`:''}"],
];
const UNICA_GH = [
  ["<button class=\"btn ghost\" ${A('verHistAg',aid)}>Historial y actas<\\/button><span style=\"flex:1\"><\\/span><button class=\"btn ghost\" ${A('closeModal')}>Cerrar<\\/button>", "<button class=\"btn ghost\" ${A('verHistAg',aid)}>Historial y actas<\\/button>${eq.length&&!ret?INV_UNICA.boton(aid,' ghost'):''}<span style=\"flex:1\"><\\/span><button class=\"btn ghost\" ${A('closeModal')}>Cerrar<\\/button>"],
];
// Pedido del usuario (30/12/2026): «Cambiar» en un solo paso: el que devuelve, el que recibe (de la misma categoría) y el motivo, con una sola acta. La ventana ya venía en su HTML (openCambio y
// doCambio), pero ningún botón llevaba a ella: había que recibir uno en Asignados y volver a entregar el otro. El motivo que va en el acta y en el Historial lo completa REVISION_GH.
const CAMBIO_APP = [
  ["asg?`<button class=\"btn sm\" ${A('openGestion',sk,r.id)}>📥 Recibir</button>`:'';", "asg?`<button class=\"btn sm\" ${A('openGestion',sk,r.id)}>📥 Recibir</button>${r.agenteId?`<button class=\"btn sm\" ${A('openCambio',r.agenteId,sk,r.id,'lista')}>🔁 Cambiar</button>`:''}`:'';"],
];
const CAMBIO_GH = [
  ["<span class=\"lkchip\" title=\"Para cambiarlo, primero recíbalo en Asignados\">🔒 Entregado<\\/span><\\/td>", "${ret?`<span class=\"lkchip\" title=\"Para recibirlo, vaya a Asignados\">🔒 Entregado<\\/span>`:`<button class=\"btn sm\" ${A('openCambio',aid,x.sk,x.r.id)} aria-label=\"Cambiar ${esc(l)} ${esc(title(x.sk,x.r))}\">🔁 Cambiar<\\/button>`}<\\/td>"],
  ["🔒 Lo que ya tiene entregado no se modifica aquí. Si un elemento se dañó o se lo va a cambiar: <b>1)<\\/b> vaya a <b>Asignados<\\/b> y dele <b>📥 Recibir<\\/b> (allí elige si queda libre, en reparación o malo); <b>2)<\\/b> vuelva a este agente y entréguele el nuevo. Se genera un acta solo de lo nuevo que le entregue. ", "Si le va a cambiar algo que ya tiene por otro del mismo tipo, dele <b>🔁 Cambiar<\\/b>: devuelve uno, recibe el otro y sale una sola acta. Si solo lo devuelve, dele <b>📥 Recibir<\\/b> en <b>Asignados<\\/b>. "],
  ["window.openCambio=function(aid,sk,id){const a=findAg(aid),r=find(sk,id),sks=[sk];\n  const lib=sks.flatMap(k=>(DB[k]||[]).filter(isLibre).map(x=>[k,x]));\n", "let DE_LISTA=false;/* SinCo (30/12/2026): se abrió desde una lista, no desde la ficha */\nwindow.openCambio=function(aid,sk,id,de){const a=findAg(aid),r=find(sk,id),sks=[sk],e=a&&GH.deAgente(a);DE_LISTA=de==='lista';\n  const no=!e||e.estado==='Retirado'?'Esta persona no está activa en Gestión Humana: solo puede devolver lo que tiene.':!r||r.agenteId!==aid?'Esta persona ya no tiene ese elemento.':'';if(no){toast(no,true);return}\n  const lib=sks.flatMap(k=>(DB[k]||[]).filter(isLibre).map(x=>[k,x])).sort((p,q)=>String(title(p[0],p[1])).localeCompare(String(title(q[0],q[1])),'es',{numeric:true}));\n"],
  ["<label>Elemento que recibe a cambio<\\/label>", "<label for=\"cbN\">Elemento que recibe a cambio<\\/label>"],
  ["No hay elementos libres de esta categoría.<\\/div>'}", "No hay elementos libres de esta categoría. Regístrelos en “Registrar ingreso”.<\\/div>'}"],
  ["<label>Motivo del cambio<\\/label>", "<label for=\"cbM\">Motivo del cambio<\\/label>"],
  ["`<button class=\"btn ghost\" ${A('openAgente',aid)}>← Volver<\\/button><span style=\"flex:1\"><\\/span>${INV_COD.casilla()}<button class=\"btn pri\" ${A('doCambio',aid,sk,id)}>Cambiar y generar acta<\\/button>`", "`${DE_LISTA?volverBtn(aid):`<button class=\"btn ghost\" ${A('openAgente',aid)}>← Volver<\\/button>`}<span style=\"flex:1\"><\\/span>${lib.length?`${INV_COD.casilla()}<button class=\"btn pri\" ${A('doCambio',aid,sk,id)}>Cambiar y generar acta<\\/button>`:''}`"],
  ["  const [nk,nid]=v.split('|'),n=find(nk,nid),e=GH.deAgente(a);\n", "  const [nk,nid]=v.split('|'),n=find(nk,nid),e=a&&GH.deAgente(a);\n  /* SinCo (30/12/2026): se mira todo antes de tocar nada. Los dos movimientos y el acta van en un solo guardado: queda el cambio completo o no queda nada. */\n  const no=!e||e.estado==='Retirado'?'Esta persona no está activa en Gestión Humana.':!r||r.agenteId!==aid?'Esta persona ya no tiene ese elemento.':!n||!isLibre(n)?'El elemento que recibe ya no está libre: elija otro.':'';\n  if(no){toast(no+' No se guardó nada.',true);return}\n"],
  ["setAgent(sk,r,null,'',`Cambio · ${mot}`)", "setAgent(sk,r,null,'',`Cambio por ${title(nk,n)} · ${mot}`)"],
  ["render();openAgente(aid);toast(`Cambio registrado:", "render();if(DE_LISTA)closeModal();else openAgente(aid);toast(`Cambio registrado:"],
];
// Pedido del usuario (30/12/2026): en el PDF de un acta, los datos del agente salen completos. Solo se dibujaba el primer renglón y un nombre de más de unas 27 letras quedaba cortado. Van en dos renglones
// más pequeños dentro de la misma fila: así el acta ocupa las mismas hojas. Con datos cortos, el PDF es idéntico al de antes.
const DATOS_APP = [
  ["    kv.forEach((p,i)=>{const x=M+(i%2)*cw,yy=y+Math.floor(i/2)*8;box(x,yy,cw,8);", "    /* SinCo (30/12/2026): el dato sale completo. Si no cabe en un renglón, va en dos más pequeños en la misma fila; solo crece con tres o más. */\n    const parte=t=>{d.setFont('helvetica','normal');d.setFontSize(10);const l=d.splitTextToSize(String(t||''),cw-32);if(l.length<2)return{l,s:10};d.setFontSize(8.5);return{l:d.splitTextToSize(String(t),cw-32),s:8.5}},rs=kv.map(p=>parte(p[1]));\n    kv.forEach((p,i)=>{const x=M+(i%2)*cw,{l,s}=rs[i],h=Math.max(8,...rs.slice(i-i%2,i-i%2+2).map(r=>r.l.length*3.45+1.1)),c=y+h/2;box(x,y,cw,h);"],
  ["d.text(p[0].toUpperCase(),x+3,yy+5.2);d.setFont('helvetica','normal');d.setFontSize(10);", "d.text(p[0].toUpperCase(),x+3,c+1.2);d.setFont('helvetica','normal');d.setFontSize(s);"],
  ["d.text(d.splitTextToSize(String(p[1]||''),cw-32)[0]||'',x+30,yy+5.3)});y+=Math.ceil(kv.length/2)*8+6};", "d.text(l,x+30,c+s*.13-(l.length-1)*s*.203);if(i%2||i===kv.length-1)y+=h});y+=6};"],
];
const conRevision = (js, lista) => lista.reduce((t, [antes, despues]) => una(t, antes, despues), js);

function adaptarApp(js) {
  // Pedido de Edwin (09/12/2026): sin el texto de arriba del Panel general.
  js = una(js, "header('Panel general','Resumen del inventario de activos tecnológicos de InConexion. Elige arriba qué quieres ver; pasa el mouse por las gráficas para ver el detalle y haz clic para abrir la lista.',", "header('Panel general','',");
  // a) Sin la plantilla: empieza vacío y no guarda nada hasta el primer cambio.
  js = una(js, '\n"use strict";\n', '"use strict";\n' + VOLVER + '/* SinCo (P1): la plantilla de Edwin trae datos reales; aquí va vacía. */\nconst SEED_RAW={};\n');
  js = una(js, "'Datos importados de la plantilla Nuevo_Inventario_Activos_Tecnologicos_2026'", "'Inventario vacío (SinCo no trae los datos de la plantilla)'");
  js = una(js, '\nif(!load())seedDB();\n', '\nif(!load())DB=blankDB();/* SinCo (P1): empieza vacío */\n');
  // b) Dónde guarda: INV_STORE (inventario-api.js, a mano) en vez del navegador; los PDF, SINCO_INV.archivos().
  js = veces(js, 'localStorage.', 5, 'INV_STORE.');
  js = tramo(js, 'const IDB={db:null,open(){', 'const blobToData=', 'const IDB=SINCO_INV.archivos();/* SinCo: en vez de IndexedDB */\n');
  js = una(js, 'const dataToBlob=d=>fetch(d).then(r=>r.blob());', 'const dataToBlob=d=>SINCO_INV.dataABlob(d);/* SinCo: la CSP no deja pedir data: con fetch */');
  js = una(js, '<button class="btn sm ghost" ${A(\'openInvTab\')}>Abrir en otra pestaña</button>', '');
  // c) Textos que en SinCo no serían ciertos.
  js = una(js, 'Los datos se guardan solo en este navegador. Descarga una copia de seguridad con frecuencia.',
    'Los datos se guardan en SinCo, para todas las personas de Sistemas. Si quieres una copia, descárgala aquí.');
  js = una(js, 'Los datos viven en este navegador (${(size/1024).toFixed(0)} KB). Descarga una copia con frecuencia y restáurala para pasar la información a otro PC.',
    'Los datos se guardan en SinCo (${(size/1024).toFixed(0)} KB), para todas las personas de Sistemas. Descarga una copia cuando quieras y restáurala si la necesitas.');
  js = una(js, 'No se encontró el archivo en este navegador.', 'No se encontró el acta firmada en SinCo.');
  js = una(js, "toast('Este navegador no permite guardar archivos aquí. Abre el aplicativo directamente en Chrome o Edge.',true)", "toast('No se pudo guardar el acta firmada: '+e.message,true)");
  js = una(js, "if(file.size>15*1024*1024){toast('El PDF pesa más de 15 MB.", "if(file.size>8*1024*1024){toast('El PDF pesa más de 8 MB.");
  // d) Una confirmación más antes de «Restaurar» y de «Reemplazar todo» (Edwin, 07/12/2026).
  js = una(js, " portátiles). ¿Continuar?`,'Restaurar',true))return;", " portátiles). ¿Continuar?`,'Restaurar',true))return;\n  if(!await ask(SINCO_INV.CONFIRMAR.copia,'Sí, restaurar',true))return;/* SinCo */");
  js = una(js, "por los de la plantilla original. ¿Continuar?','Restaurar',true))return;", "por los de la plantilla original. ¿Continuar?','Restaurar',true))return;if(!await ask(SINCO_INV.CONFIRMAR.plantilla,'Sí, restaurar',true))return;/* SinCo */");
  js = una(js, "por el contenido del Excel. ¿Continuar?','Reemplazar',true))return;", "por el contenido del Excel. ¿Continuar?','Reemplazar',true))return;\n    if(mode==='replace'&&!await ask(SINCO_INV.CONFIRMAR.excel,'Sí, reemplazar todo',true))return;/* SinCo */");
  // e) Seguridad: una copia .json con códigos internos raros no se restaura; y los textos sin esc().
  js = una(js, "throw new Error('El archivo no es una copia de este inventario.');", "throw new Error('El archivo no es una copia de este inventario.');SINCO_INV.revisarCopia(d);/* SinCo */");
  js = una(js, '<div class="ingt">${t}</div><p>${d}</p>', '<div class="ingt">${esc(t)}</div><p>${esc(d)}</p>');
  js = una(js, '`${tl}: cuántos están en uso', '`${esc(tl)}: cuántos están en uso');
  js = una(js, '`${tl}: lo que ingresa', '`${esc(tl)}: lo que ingresa');
  js = una(js, 'card(`${cap(elemW)} por sede`', 'card(`${esc(cap(elemW))} por sede`');
  js = una(js, 'card(`${cap(elemW)} por operación`', 'card(`${esc(cap(elemW))} por operación`');
  js = una(js, '<td class="code">${tipoL(h.sk)} ${esc(h.codigo)}</td>', '<td class="code">${esc(tipoL(h.sk))} ${esc(h.codigo)}</td>');
  js = una(js, '<h1>Inventario de ${INV_L[tag].toLowerCase()}</h1>', '<h1>Inventario de ${esc(INV_L[tag].toLowerCase())}</h1>');
  js = veces(js, '${DB.lastBackup?fmtDT(DB.lastBackup):', 2, '${DB.lastBackup?esc(fmtDT(DB.lastBackup)):');
  js = una(js, '${S[c].short} (${DB[c].length})', '${esc(S[c].short)} (${DB[c].length})');
  js = una(js, 'Tomar de ${TAG_LABEL[tag]} (', 'Tomar de ${esc(TAG_LABEL[tag])} (');
  js = una(js, 'pasa automáticamente a ${TAG_LABEL[tag]}.', 'pasa automáticamente a ${esc(TAG_LABEL[tag])}.');
  js = una(js, ":cap(lbl)+' a entregar'}", ":esc(cap(lbl))+' a entregar'}");
  // f) Ubicación con 3 campos opcionales (Edwin, 16/12/2026): ver UBICACION_OPCIONAL.
  for (const [antes, despues] of UBICACION_OPCIONAL) js = una(js, antes, despues);
  // g) El código lo pone el servidor (23/12/2026): ver CODIGOS.
  js = conCodigos(js);
  // h) Varios elementos a una persona (Jhojan, 23/12/2026): ver VARIOS.
  for (const [antes, despues] of VARIOS_APP) js = una(js, antes, despues);
  // i) La revisión del 23/12/2026: ver REVISION_APP.
  js = conRevision(js, REVISION_APP);
  // j) «Torre / Todo en uno» en un solo registro (Bryan, 28/12/2026): ver TODO_EN_UNO.
  js = conRevision(js, TODO_EN_UNO);
  // k) La tarjeta «Equipos asignados» (Sistemas, 29/12/2026): ver EQUIPOS_APP.
  js = conRevision(js, EQUIPOS_APP);
  // l) «Una sola acta con todo» (Sistemas, 29/12/2026): ver UNICA_APP.
  js = conRevision(js, UNICA_APP);
  // m) «Cambiar» en un solo paso (30/12/2026): ver CAMBIO_APP.
  js = conRevision(js, CAMBIO_APP);
  // n) Los datos del agente, completos en el PDF (30/12/2026): ver DATOS_APP.
  js = conRevision(js, DATOS_APP);
  if (/localStorage|indexedDB/.test(js)) throw new Error('quedó un guardado en el navegador');
  if ((js.match(/SEED_RAW\s*=/g) || []).length !== 1 || !js.includes('const SEED_RAW={};')) throw new Error('la plantilla no quedó vacía');
  return js;
}
function adaptarVinculo(js) {
  js = una(js, 'localStorage.', 'INV_STORE.');
  js = una(js, 'máximo 15 MB', 'máximo 8 MB');
  js = una(js, '`${cap(S[sk]?S[sk].one:sk)} ${esc(title(sk,r))}`', '`${esc(cap(S[sk]?S[sk].one:sk))} ${esc(title(sk,r))}`');
  return js;
}
// El agente que sale de Gestión humana lleva siempre el mismo código: si 2 personas abren a la vez, no queda 2 veces.
function adaptarEntrega(js) {
  js = una(js, "a={id:uid(),nombre:e.nombre,cedula:c,", "a={id:'gh-'+e.id,nombre:e.nombre,cedula:c,");
  for (const [antes, despues] of VARIOS) js = una(js, antes, despues);
  return js;
}

// Solo para el celular (≤768 px) y al final de su hoja: objetivos táctiles de 44 px (docs/sistema-de-diseno.md) y que
// nada se salga de lado. El escritorio queda igual a su HTML.
const CSS_CELULAR = `
/* SinCo: el celular. */
@media (max-width:768px){
  .btn,.pillbtn,.home-btn,.menu button.it,.menu .sec,.filters input,.filters select,.f input:not([type=checkbox]):not([type=radio]),.f select,main .acseg button{min-height:44px;box-sizing:border-box}
  .menu .sec{align-items:center}
  .btn.sm{min-width:44px;justify-content:center}
  .mhead .x,#side .tog{min-width:44px;min-height:44px}
  .headrow>*{min-width:0!important} /* su HTML lo trae en línea */
  .grid>*,fieldset,.ferow>*{min-width:0}
  .htitle{display:block;min-width:0}
  .two,.set{grid-template-columns:minmax(0,1fr)}
  .banner,.invtop,.legend,main .acseg{flex-wrap:wrap}
  .fl.grow,.dleg{min-width:min(100%,180px)}
  .hrow{grid-template-columns:90px 1fr 44px}
  .ferow{grid-template-columns:1fr 1fr}
  .ghsec .ghrow{flex-wrap:wrap} /* novedades de Gestión humana: el botón, debajo */
  .ghsec .ghm{flex:1 1 calc(100% - 48px)}
  .ghsec .ghm small{white-space:normal}
  .ghsec .ghrow>.btn{flex:1 1 100%;white-space:normal}
}`;

// 24/12/2026 (revisión): va al final.
const CSS_REVISION = `
/* SinCo (revisión, 24/12): lo que se veía mal al recorrer todas las ventanas. */
.f .dest input{width:auto;flex:none} /* «¿A dónde pasa?»: cada opción en su renglón, no partida */
.f:has(>.dest){grid-column:1/-1}
@media (max-width:768px){
  .headrow>div:first-child:not(:only-child){flex:1 1 260px!important} /* si los botones no caben al lado del título, bajan */
  .headrow{margin-bottom:12px}
  .headrow .btn{white-space:normal}
  .mbody fieldset>table.t:not(.ent):not(.cod-tabla){display:block;overflow-x:auto}
  .mbody fieldset>table.t:not(.ent):not(.cod-tabla) td{white-space:normal}
}
@media (max-width:640px){
  #cw th.act,#cw td.act,#admw th.act,#admw td.act{position:static;box-shadow:none} /* los botones fijos tapaban el código */
  .hb.money .hrow{grid-template-columns:minmax(0,1fr) auto!important} /* los valores en pesos: la barra, debajo */
  .hb.money .ht{grid-column:1/-1;grid-row:2}
  .foot{flex-wrap:wrap}
  #toast{width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box}
}`;

// 23/12/2026: el campo del código y «Rangos de códigos» (inventario-codigos.js).
const CSS_CODIGOS = `
/* SinCo (23/12): el código lo pone el sistema (si es alquilado, se escribe); y varios elementos a una persona. */
.f input[readonly]{background:transparent;border-style:dashed;font-weight:800;cursor:default}
.cod-nota{display:block;margin-top:4px;color:var(--muted);font-size:12.5px}
.cod-antes{display:block;color:var(--muted);font-size:11.5px;font-weight:500;letter-spacing:0}
.cod-antes.mal{color:var(--bad)}
table.t.ent td.entC{white-space:normal;max-width:none;overflow:visible}
table.t.ent .entSel{display:block}
table.t.ent .entSel+.entSel,table.t.ent .entMas{margin-top:8px}
.entMas[hidden]{display:none}
table.t.cod-tabla td,table.t.cod-tabla th{white-space:normal;max-width:none;overflow:visible;text-overflow:clip}
.cod-tabla tr{cursor:default}
table.t.cod-tabla .num{text-align:right;font-variant-numeric:tabular-nums}
.cod-cifras{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 22px;margin:0 0 12px;font-size:15px}
.cod-cifras b{font-size:20px;color:#fff}
.cod-cifras .mal b{color:var(--bad)}
@media (max-width:640px){
  .cod-tabla thead{display:none}
  .cod-tabla,.cod-tabla tbody,.cod-tabla tr,.cod-tabla td{display:block;width:auto}
  .cod-tabla tr{padding:10px 12px;border-bottom:1px solid var(--line)}
  table.t.cod-tabla td{display:flex;justify-content:space-between;gap:14px;border:0;padding:3px 0;text-align:right;overflow-wrap:anywhere}
  .cod-tabla td::before{content:attr(data-l);color:var(--muted);text-align:left;flex:none}
  table.t.ent thead{display:none}
  table.t.ent,table.t.ent tbody{display:block}
  table.t.ent tr{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:10px 12px;border-bottom:1px solid var(--line)}
  table.t.ent td{border:0;padding:0;white-space:normal;max-width:100%;overflow:visible}
  table.t.ent td[colspan]{flex:1 1 100%}
  table.t.ent td.act{position:static;background:none;box-shadow:none}
  table.t.ent .entSel{width:100%}
  table.t.ent tbody tr:hover td,table.t.ent tbody tr.has td,table.t.ent tbody tr.has td:first-child{background:none;box-shadow:none}
  table.t.ent tr.has{background:rgba(100,180,80,.08);box-shadow:inset 3px 0 0 #64B450}
}
@media (max-width:768px){table.t.ent select{min-height:44px;box-sizing:border-box}}`;
// 29/12/2026: la casilla «Descargar el acta al guardar» (inventario-codigos.js).
const CSS_DESCARGA = `
/* SinCo (29/12): «Descargar el acta al guardar», al lado del botón que guarda. */
.bajar{display:flex;align-items:center;gap:8px;padding:0 6px;font-size:13.5px;cursor:pointer}
.bajar input{width:18px;height:18px;margin:0;flex:none;accent-color:var(--sky)}
.bajar:has(:disabled){color:var(--muted);cursor:default}
@media (max-width:768px){.bajar{min-height:44px}}
@media (max-width:640px){.bajar{order:-1;flex:1 1 100%}}`;
// 29/12/2026: la vista «Equipos asignados» (inventario-equipos.js).
const CSS_EQUIPOS = `
/* SinCo (29/12): «Equipos asignados», una persona por renglón: quién es, qué le falta y qué tiene. */
.kpi .v small{font-size:15px;font-weight:700;color:var(--muted)}
.eqp-l{list-style:none;margin:10px 0 0;padding:0}
.eqp-l li{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 14px;padding:12px 0;border-top:1px solid var(--line)}
.eqp-n,.eqp-q{min-width:0;overflow-wrap:anywhere}
.eqp-n small,.eqp-q small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.eqp-q{grid-column:1/-1;font-size:13.5px;line-height:1.9}
.eqp-q small{line-height:1.45}
.two>section.card{align-self:start}`;
// 29/12/2026: «Una sola acta con todo» (inventario-acta-unica.js).
const CSS_UNICA = `
/* SinCo (29/12): «Una sola acta con todo»: las actas que se cierran, una por renglón. */
.aunica{list-style:none;margin:8px 0;padding:0}
.aunica li{padding:8px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.aunica li:first-child{border-top:0}
.aunica small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.aunica-n{margin:4px 0;color:var(--muted);font-size:13px}
/* En el celular, los botones de abajo de la ficha y del historial van de a tres por renglón; «Entregar», en el suyo. */
@media (max-width:640px){
  .mfoot:has([data-act=actaUnica])>span{display:none}
  .mfoot:has([data-act=actaUnica]) .left{flex:1 1 72px;margin:0}
  .mfoot:has([data-act=actaUnica]) .btn{flex:1 1 66px;min-height:44px;justify-content:center;text-align:center;white-space:normal;line-height:1.25;padding:6px 8px}
  .mfoot:has([data-act=actaUnica]) .btn svg{display:none}
  .mfoot .btn[data-act=actaUnica]{flex-basis:108px}
  .mfoot:has([data-act=actaUnica]) .btn[data-act=openActaGen]{flex-basis:90px}
  .mfoot:has([data-act=actaUnica]) .btn[data-act=doEntrega]{flex-basis:100%}
}`;
// «Cambiar elemento» (30/12/2026).
const CSS_CAMBIO = `
/* «Cambiar» (30/12): con tres botones, la columna de «Acciones» no se corta. */
#cw td.act,#tw td.act{max-width:none}
@media (max-width:768px){.f .dest label{min-height:44px;box-sizing:border-box}} /* «¿A dónde pasa?», para el dedo */
`;
const GUIONES = `<script src="inventario-rangos.js"></script>
<!-- Carga inventario-equipos.js, inventario-acta-unica.js, inventario-app.js, inventario-gh.js, inventario-codigos.js, inventario-soportes.js, inventario-enlace.js e inventario-teclado.js, en ese orden. -->
<script src="inventario-api.js"></script>`;

const CABEZA = (nombre, que) => `// ${nombre} — GENERADO por scripts/gestion-humana/generar-inventario.js (P1, 07/12/2026) desde el Inventario
// de Edwin: ${que}. Sin los datos de su plantilla. No editar a mano.
/* eslint-disable */
`;

// Revisión del SGSI, S8 (CSP, 21/12/2026): la CSP estricta no deja correr manejadores en línea (onclick=…). Pasan a
// data-onclick=… (mismo texto) y los atiende public/js/acciones.js (sin eval: solo llamadas con valores simples), que
// se carga primero en la página. Los 3 botones de «Actas» que asignaban variables llaman a invActasModo(modo), que hace
// lo mismo. Se aplica al final de generar() y se aplicó una sola vez a los archivos ya generados (el HTML de Edwin no
// está en este equipo).
const ACTAS_MODO = [
  [`onclick="window.ACMODE='pend';ACUI.est='pend';vActas()"`, `onclick="invActasModo('pend')"`],
  [`onclick="window.ACMODE='firm';vActas()"`, `onclick="invActasModo('firm')"`],
  [`onclick="window.ACMODE='gh';vActas()"`, `onclick="invActasModo('gh')"`],
];
const FN_ACTAS_MODO = "// SinCo (S8, CSP 21/12/2026): lo que hacían los botones de «Actas» en línea.\nwindow.invActasModo=function(m){window.ACMODE=m;if(m==='pend')ACUI.est='pend';vActas()};\n";
const RE_EN_LINEA = /[\s"'`]on(?:click|change|input|keydown|submit|load|error|focus|blur)\s*=\s*\\?["']/;
const aData = (t) => t.replace(/([\s`])on(click|change|input|keydown|submit)=(\\?["'])/g, '$1data-on$2=$3');
function cspInventario(archivos) {
  const r = { ...archivos };
  let gh = r['inventario-gh.js'];
  for (const [antes, despues] of ACTAS_MODO) gh = una(gh, antes, despues);
  r['inventario-gh.js'] = aData(gh).trim() + '\n' + FN_ACTAS_MODO;
  r['inventario-app.js'] = aData(r['inventario-app.js']);
  r['inventario.html'] = una(aData(r['inventario.html']), '<link rel="stylesheet" href="inventario.css">',
    '<!-- S8 (CSP): atiende los data-onclick=… (sin eval). -->\n<script src="../js/acciones.js"></script>\n<link rel="stylesheet" href="inventario.css">');
  for (const nombre of ['inventario.html', 'inventario-app.js', 'inventario-gh.js']) {
    const m = r[nombre].match(RE_EN_LINEA);
    if (m) throw new Error(`${nombre}: quedó un manejador en línea: ${r[nombre].slice(m.index, m.index + 60)}`);
  }
  return r;
}

// Los 4 archivos que se sirven, desde las piezas del HTML.
function generar(html) {
  const p = extraer(html);
  if (!p.marcado.includes('<button class="home-btn" onclick="volverMenu()"')) throw new Error('no encontré «⌂ Menú principal»');
  // Pedido de Edwin (09/12/2026): «todos los módulos llevan el logo de la empresa». Arriba, siempre visible, el logo
  // oficial y el título «Inventario Sistemas» (la barra de SinCo salió); el menú lateral lleva también el logo.
  p.marcado = una(p.marcado, '<main id="view"></main>',
    '<div class="sinco-col">\n<header class="sinco-marca"><img class="sinco-logo" src="../img/marca/logo-horizontal-blanco.png" srcset="../img/marca/logo-horizontal-blanco.png 1x, ../img/marca/logo-horizontal-blanco@2x.png 2x" alt="InConexion" width="170" height="34"><h1>Inventario Sistemas</h1></header>\n<main id="view"></main>\n</div>');
  p.marcado = p.marcado.replace(/<div class="brand">\s*<svg[\s\S]*?<\/svg>\s*<div><b>InConexion<\/b><small>Inventario de activos TI<\/small><\/div>\s*<\/div>/, () =>
    '<div class="brand"><div><img class="sinco-logo-menu" src="../img/marca/logo-horizontal-blanco.png" srcset="../img/marca/logo-horizontal-blanco.png 1x, ../img/marca/logo-horizontal-blanco@2x.png 2x" alt="InConexion" width="170" height="34"><small>Inventario de activos TI</small></div></div>');
  if (!p.marcado.includes('sinco-logo-menu')) throw new Error('no encontré la marca del menú lateral');
  const pagina = `<!DOCTYPE html>
<html lang="es">
<head>
<!-- GENERADO por scripts/gestion-humana/generar-inventario.js desde el HTML de Edwin. No editar a mano. -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Inventario de sistemas · InConexion</title>
<link rel="stylesheet" href="inventario.css">
</head>
<body>
${p.marcado}

<script src="../js/vendor/xlsx-0.20.3.full.min.js" integrity="sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT" defer></script>
<script src="../js/vendor/jspdf-4.2.1.umd.min.js" integrity="sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3" defer></script>
${GUIONES}
</body>
</html>
`;
  // Scripts clásicos, no módulos: el vínculo reemplaza funciones globales de la app (window.render = …).
  const app = CABEZA('inventario-app.js', 'su lógica') + adaptarApp(p.app).trim() + '\n';
  const vinculo = CABEZA('inventario-gh.js', 'su integración con Gestión humana y su entrega desde Agentes') +
    conRevision(adaptarVinculo(p.vinculo).trim() + '\n' + adaptarEntrega(p.entrega).trim() + '\n', [...REVISION_GH, ...EQUIPOS_GH, ...DESCARGA_GH, ...UNICA_GH, ...CAMBIO_GH]);
  const archivos = cspInventario({ 'inventario.html': pagina, 'inventario.css': p.css.trim() + '\n' + CSS_CELULAR.trim() + '\n' + CSS_MARCA.trim() + '\n' + CSS_CODIGOS.trim() + '\n' + CSS_DESCARGA.trim() + '\n' + CSS_UNICA.trim() + '\n' + CSS_CAMBIO.trim() + '\n' + CSS_EQUIPOS.trim() + '\n' + CSS_REVISION.trim() + '\n', 'inventario-app.js': app, 'inventario-gh.js': vinculo });
  // Último seguro: nada con forma de dato de persona en lo que se publica (el repo es público).
  for (const [nombre, t] of Object.entries(archivos)) {
    if (/['"`]\d{7,10}['"`]|\b3\d{9}\b|[\w.+-]+@[\w-]+\.(?:com|co|net|org)\b/i.test(t)) throw new Error(`${nombre}: hay algo con forma de cédula, celular o correo`);
  }
  return archivos;
}

module.exports = { BLOQUES, UBICACION_OPCIONAL, CODIGOS, EXCEL, VARIOS, VARIOS_APP, CSS_CODIGOS, CSS_REVISION, GUIONES, REVISION_APP, REVISION_GH, TODO_EN_UNO, EQUIPOS_APP, EQUIPOS_GH, DESCARGA_GH, UNICA_APP, UNICA_GH, CAMBIO_APP, CAMBIO_GH, DATOS_APP, CSS_DESCARGA, CSS_EQUIPOS, CSS_UNICA, CSS_CAMBIO, conRevision, conCodigos, extraer, generar, cspInventario };

if (require.main === module) {
  const [, , origen, repo] = process.argv;
  if (!origen || !repo) { console.error('uso: node generar-inventario.js <HTML de Edwin> <raíz del repo>'); process.exit(1); }
  const archivos = generar(fs.readFileSync(origen, 'utf8'));
  const dir = path.join(repo, 'public', 'gestion-humana');
  fs.mkdirSync(dir, { recursive: true });
  for (const [nombre, t] of Object.entries(archivos)) { fs.writeFileSync(path.join(dir, nombre), t); console.log(nombre, t.length); }
}
