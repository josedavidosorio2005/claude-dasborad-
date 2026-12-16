// scripts/gestion-humana/th-ausentismo-empleados.js — pedido de Edwin (reunión del 16/12/2026), transmitido por el
// usuario: en Talento humano › Costos de ausentismo › «Registrar evento», al escribir el nombre o la cédula se busca la
// persona en los EMPLEADOS creados y se llenan nombre, cédula y cargo de su ficha. Área y tipo de trabajador no están en
// la ficha: salen del último evento de ausentismo de esa persona, si tiene; si no, se eligen a mano (decisión del
// usuario, 16/12/2026). Causa, diagnóstico, días y salario siguen como antes.
//
// Por qué antes no la encontraba: el formulario de Edwin solo buscaba en los eventos de ausentismo ya registrados
// (`ausU('trab')` y `AUS`), nunca en los empleados (`DB`), y la cédula no buscaba nada.
//
// Lo aplica scripts/gestion-humana/generar-talento-humano.js (el generador corre al cargarse: por eso los reemplazos
// viven aquí, para que la prueba los lea). Prueba: server/tests/th-ausentismo-empleados-16dic.test.js.
'use strict';

// Sin comillas invertidas ni `${` (van dentro de una plantilla de la app) y sin barras invertidas.
const AYUDAS = `/* SinCo (Edwin, 16/12/2026): «Registrar evento» busca la persona en los empleados creados, por nombre o por cédula,
   y llena nombre, cédula y cargo de su ficha; área y tipo de trabajador, de su último evento de ausentismo (si tiene).
   Causa, diagnóstico, días y salario siguen como antes. */
const ausMismoNombre=(a,b)=>{const n=s=>String(s??'').split(' ').filter(Boolean).join(' ');return !!n(a)&&n(a).localeCompare(n(b),'es',{sensitivity:'base'})===0};
const ausDoc=s=>String(s??'').replace(/[^0-9A-Za-z]/g,'').toLowerCase();
function ausEmp(k,v){const L=DB.filter(e=>k==='ced'?!!ausDoc(v)&&ausDoc(e.numId)===ausDoc(v):ausMismoNombre(e.nombre,v)),A=L.filter(e=>e.estado!=='Retirado');return L.length===1?L[0]:A.length===1?A[0]:null}
function ausUltimo(e){return AUS.filter(r=>!r.anulado&&(r.ced?!!ausDoc(e.numId)&&ausDoc(r.ced)===ausDoc(e.numId):ausMismoNombre(r.trab,e.nombre))).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha)))[0]||null}
let ausAuto=null;/* área y tipo que puso la búsqueda en ESTE formulario: si se cambia de persona, no se quedan los de la anterior */
function ausDeEmpleado(e){AF.trab=String(e.nombre??'').trim()||AF.trab;AF.ced=String(e.numId??'').trim()||AF.ced;AF.cargo=String(e.cargo??'').trim()||AF.cargo;
  if(ausAuto&&ausAuto.af===AF&&AF.area===ausAuto.area&&AF.tipoT===ausAuto.tipoT){AF.area='';AF.tipoT=''}
  const p=ausUltimo(e);ausAuto=null;if(p&&(p.area||p.tipoT)){if(p.area)AF.area=p.area;if(p.tipoT)AF.tipoT=p.tipoT;ausAuto={af:AF,area:AF.area,tipoT:AF.tipoT}}}
function ausNombres(){return [...new Set([...DB.map(e=>e.nombre),...ausU('trab')].map(x=>String(x??'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'))}
function ausCedulas(){return '<datalist id="dlCed">'+DB.filter(e=>String(e.numId??'').trim()).map(e=>'<option value="'+esc(String(e.numId).trim())+'">'+esc(e.nombre||'')+(e.estado==='Retirado'?' (retirado)':'')+'</option>').join('')+'</datalist>'}
`;

const AUSENTISMO_EMPLEADOS = [
  // Las ayudas, justo antes del formulario.
  ['function drawAF(er={}){', AYUDAS + 'function drawAF(er={}){'],
  // «Trabajador» sugiere también a los empleados creados (antes, solo los nombres de eventos anteriores).
  ["${dl('dlT',ausU('trab'))}", "${dl('dlT',ausNombres())}"],
  // «Cédula» sugiere las cédulas de los empleados (con su nombre).
  ['<input id="afCed" value="${esc(AF.ced)}" inputmode="numeric">', '<input id="afCed" list="dlCed" value="${esc(AF.ced)}" inputmode="numeric" autocomplete="off">${ausCedulas()}'],
  // Al cambiar el nombre o la cédula: primero en los empleados. Una cédula que no es de ningún empleado no hace nada
  // (como antes, que no tenía búsqueda); un nombre que no es de ningún empleado sigue con la búsqueda de Edwin.
  ["['#afTrab','#afCausa'].forEach(s=>{$(s).onchange=()=>{const foco=document.activeElement&&document.activeElement.id;syncAF();\n    if(s==='#afTrab'){const p=",
    "['#afTrab','#afCed','#afCausa'].forEach(s=>{$(s).onchange=()=>{const foco=document.activeElement&&document.activeElement.id;syncAF();\n" +
    "    /* SinCo (Edwin, 16/12/2026): primero en los empleados creados, por nombre o por cédula. */\n" +
    "    const emp=s==='#afCausa'?null:ausEmp(s==='#afCed'?'ced':'trab',s==='#afCed'?AF.ced:AF.trab);if(emp)ausDeEmpleado(emp);else if(s==='#afCed')return;\n" +
    "    if(s==='#afTrab'||s==='#afCed'){const p="],
  ["if((s==='#afFecha'||s==='#afTrab')&&!AF.sal&&AF.fecha)", "if((s==='#afFecha'||s==='#afTrab'||s==='#afCed')&&!AF.sal&&AF.fecha)"],
];

module.exports = { AUSENTISMO_EMPLEADOS };
