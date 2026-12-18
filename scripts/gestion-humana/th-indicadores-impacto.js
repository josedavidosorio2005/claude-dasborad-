// scripts/gestion-humana/th-indicadores-impacto.js — pedido del usuario (18/12/2026): en Talento humano, los «Indicadores de
// impacto» se calculan solos desde las fichas. El formulario 🌱 queda para lo que la ficha no tiene (el régimen de salud de
// origen) y, si alguien lo llena, lo que escribió manda sobre lo de la ficha.
//
// Por qué: los indicadores solo leían `e.imp`, que únicamente llenaba el formulario 🌱, y contaban a una persona solo si tenía
// las 4 respuestas. Con la base demográfica cargada (81 fichas) salían vacíos: el número de hijos estaba en la ficha, pero el
// indicador no lo leía; cabeza de hogar y primer empleo venían en el Excel y la importación los descartaba; y el régimen de
// origen no está ni en la ficha ni en el Excel, así que nadie quedaba completo.
//
// Decisiones del usuario (18/12/2026):
//   - Hijos: «N° HIJOS» de la ficha (0 = no tiene).
//   - Cabeza de hogar: columna «MADRE CABEZA DE FAMILIA» del Excel, que la importación guarda en `impCabeza` ('Sí' / 'No');
//     madre o padre sale del género de la ficha. Celda vacía = «No».
//   - Primer empleo formal: «PRIMER EMPLEO» O «PRIMER EMPLEO FORMAL» (`impPrimer`), porque el empleo en InConexión es
//     formal. Celda vacía = «No». Pendiente que Jairo lo confirme (docs/pendientes.md).
//   - Cada indicador se calcula sobre las personas que tienen ESE dato. El régimen sale «Sin dato» hasta que alguien lo llene
//     con 🌱, sin bloquear los demás; «Pendientes por diligenciar» lista a quien le falta algo (en la práctica, el régimen).
// Las tarjetas, gráficas, textos y el diseño son los de Edwin; solo cambia de dónde salen las respuestas y la base de cada %.
//
// Lo aplica scripts/gestion-humana/generar-talento-humano.js (el HTML de Edwin no está en este equipo: cada `antes` se
// comprueba también contra el archivo publicado). Prueba: server/tests/th-indicadores-impacto-18dic.test.js.
'use strict';

const INDICADORES_IMPACTO = [
  // 1) Las respuestas de una persona: primero la ficha, encima lo escrito en 🌱 (lo de prueba de Edwin no cuenta).
  ["const impOk=e=>e.imp&&IMP_Q.every(q=>e.imp[q.k])&&(e.imp.hijos!=='Sí'||+e.imp.numHijos>0);\nconst impReal=e=>impOk(e)&&!e.imp.demo;",
    "/* SinCo (18/12/2026): las respuestas salen de la ficha (hijos) y de lo importado del Excel (cabeza de hogar, primer empleo);\n" +
    "   lo escrito en 🌱 manda. El régimen de origen solo se llena con 🌱. */\n" +
    "const impFicha=e=>{const o={},h=e.hijos;\n" +
    "  if(h!=null&&String(h).trim()!==''&&isFinite(+h)&&+h>=0){o.hijos=+h>0?'Sí':'No';o.numHijos=+h>0?+h:0}\n" +
    "  if(e.impCabeza==='Sí')o.cabeza=e.genero==='Masculino'?'Padre cabeza de hogar':'Madre cabeza de hogar';else if(e.impCabeza==='No')o.cabeza='No';\n" +
    "  if(e.impPrimer==='Sí'||e.impPrimer==='No')o.primer=e.impPrimer;\n" +
    "  return o};\n" +
    "const impDe=e=>{const m=e.imp&&!e.imp.demo?e.imp:{},o=impFicha(e);IMP_Q.forEach(q=>{if(m[q.k])o[q.k]=m[q.k]});\n" +
    "  if(m.hijos)o.numHijos=m.hijos==='Sí'?+m.numHijos||0:0;return o};\n" +
    "const IMP_NOM={cabeza:'cabeza de hogar',primer:'primer empleo',regimen:'régimen de origen',hijos:'hijos'};\n" +
    "const impFalta=e=>{const i=impDe(e);return IMP_Q.filter(q=>!i[q.k]||(q.k==='hijos'&&i.hijos==='Sí'&&!(+i.numHijos>0))).map(q=>IMP_NOM[q.k])};\n" +
    "const impOk=e=>!impFalta(e).length;\n" +
    "const impReal=e=>impOk(e);"],
  // 2) Tarjeta del Panel.
  ["const R=A.filter(impOk),cab=R.filter(e=>e.imp.cabeza!=='No').length,pri=R.filter(e=>e.imp.primer==='Sí').length,dil=A.filter(impReal).length;",
    "const I=A.map(impDe),cab=I.filter(i=>i.cabeza&&i.cabeza!=='No').length,pri=I.filter(i=>i.primer==='Sí').length,dil=A.filter(impReal).length;"],
  // 3) Formulario 🌱: abre con lo que ya se sabe y guarda solo lo que difiere de la ficha (lo demás sigue a la ficha).
  ['IMPF={...(e.imp&&!e.imp.demo?e.imp:{})};IMPF.empId=id;', 'IMPF={...impDe(e)};IMPF.empId=id;'],
  ["ov.querySelector('.mb').innerHTML=`<div class=\"imp-who\"><b>${esc(e.nombre)}</b><span>${esc(e.tipoId||'')} ${esc(e.numId||'')} · ${esc(e.cargo||'')} · ${esc(e.centro||'')}</span></div>",
    "ov.querySelector('.mb').innerHTML=`<div class=\"imp-who\"><b>${esc(e.nombre)}</b><span>${esc(e.tipoId||'')} ${esc(e.numId||'')} · ${esc(e.cargo||'')} · ${esc(e.centro||'')}</span></div>\n" +
    "   <p class=\"note\" style=\"margin:10px 0 0\">Hijos, cabeza de hogar y primer empleo vienen de la ficha y del Excel importado. Lo que cambie aquí manda sobre ellos.</p>"],
  ["const e=emp(IMPF.empId);e.imp={cabeza:IMPF.cabeza,primer:IMPF.primer,regimen:IMPF.regimen,hijos:IMPF.hijos,numHijos:IMPF.hijos==='Sí'?+IMPF.numHijos:0,fecha:iso(today())};",
    "const e=emp(IMPF.empId),fi=impFicha(e),nv={cabeza:IMPF.cabeza,primer:IMPF.primer,regimen:IMPF.regimen,hijos:IMPF.hijos,numHijos:IMPF.hijos==='Sí'?+IMPF.numHijos:0};\n" +
    "  e.imp={fecha:iso(today())};IMP_Q.forEach(q=>{if(nv[q.k]!==fi[q.k]||(q.k==='hijos'&&nv.numHijos!==fi.numHijos))e.imp[q.k]=nv[q.k]});if(e.imp.hijos)e.imp.numHijos=nv.numHijos;"],
  // 4) La vista: cada indicador sobre las personas que tienen ese dato.
  ["R=A.filter(impOk),P=A.filter(e=>!impReal(e)),n=R.length,pc=x=>n?Math.round(x*100/n)+'%':'—';",
    "V=A.map(e=>({...e,imp:impDe(e)})),R=V.filter(e=>Object.keys(e.imp).length),P=A.filter(e=>!impReal(e)),n=R.length,\n" +
    "    Rc=V.filter(e=>e.imp.cabeza),Rp=V.filter(e=>e.imp.primer),Rr=V.filter(e=>e.imp.regimen),Rh=V.filter(e=>e.imp.hijos),pc=(x,b)=>b.length?Math.round(x*100/b.length)+'%':'—';"],
  ["const cab=R.filter(e=>e.imp.cabeza!=='No'),mad=R.filter(e=>e.imp.cabeza==='Madre cabeza de hogar').length,pri=R.filter(e=>e.imp.primer==='Sí'),hij=R.filter(e=>e.imp.hijos==='Sí'),totH=hij.reduce((s,e)=>s+(+e.imp.numHijos||0),0),sub=R.filter(e=>e.imp.regimen==='Subsidiado'||e.imp.regimen==='Sin afiliación');",
    "const cab=Rc.filter(e=>e.imp.cabeza!=='No'),mad=Rc.filter(e=>e.imp.cabeza==='Madre cabeza de hogar').length,pri=Rp.filter(e=>e.imp.primer==='Sí'),hij=Rh.filter(e=>e.imp.hijos==='Sí'),totH=hij.reduce((s,e)=>s+(+e.imp.numHijos||0),0),sub=Rr.filter(e=>e.imp.regimen==='Subsidiado'||e.imp.regimen==='Sin afiliación');\n" +
    "  const deB=b=>b.length<A.length?`${b.length} de ${A.length} con el dato · `:'';"],
  ['<div class="sub">${n} de ${A.length} empleados activos con la información diligenciada${FIMP.centro?',
    '<div class="sub">${A.length-P.length} de ${A.length} empleados activos con todos los indicadores · hijos, cabeza de hogar y primer empleo salen de la ficha${FIMP.centro?'],
  ['<small>Cabeza de hogar</small><b>${cab.length} <span>· ${pc(cab.length)}</span></b><em>${mad} madres',
    '<small>Cabeza de hogar</small><b>${cab.length} <span>· ${pc(cab.length,Rc)}</span></b><em>${deB(Rc)}${mad} madres'],
  ['<b>${pri.length} <span>· ${pc(pri.length)}</span></b><em>personas que',
    '<b>${pri.length} <span>· ${pc(pri.length,Rp)}</span></b><em>${deB(Rp)}personas que'],
  ['<b>${sub.length} <span>· ${pc(sub.length)}</span></b><em>pasaron a régimen contributivo</em>',
    '${Rr.length?`<b>${sub.length} <span>· ${pc(sub.length,Rr)}</span></b>`:\'<b>Sin dato</b>\'}<em>${Rr.length?deB(Rr)+\'pasaron a régimen contributivo\':\'se llena con 🌱 en cada empleado\'}</em>'],
  ['<b>${hij.length} <span>· ${pc(hij.length)}</span></b><em>${totH} hijos',
    '<b>${hij.length} <span>· ${pc(hij.length,Rh)}</span></b><em>${deB(Rh)}${totH} hijos'],
  ['${donut(count(R,e=>e.imp.cabeza))}', '${donut(count(Rc,e=>e.imp.cabeza))}'],
  ["${pie(count(R,e=>e.imp.primer==='Sí'?'Primer empleo':'Ya había trabajado'))}", "${pie(count(Rp,e=>e.imp.primer==='Sí'?'Primer empleo':'Ya había trabajado'))}"],
  ['${donut(count(R,e=>e.imp.regimen))}', '${donut(count(Rr,e=>e.imp.regimen))}'],
  ["${cols(count(R,nh),['0','1','2','3','4 o más'])}", "${cols(count(Rh,nh),['0','1','2','3','4 o más'])}"],
  ['<span>${esc(e.centro||\'\')}</span><i>🌱 Llenar</i>', '<span>${esc(e.centro||\'\')}${e.centro?\' · \':\'\'}falta ${esc(impFalta(e).join(\', \'))}</span><i>🌱 Llenar</i>'],
  // 5) Exportar: lo mismo que se ve.
  ["L.map(e=>{const i=impOk(e)?e.imp:{};return [e.numId,e.nombre,e.centro||'',e.cargo||'',e.genero||'',i.cabeza||'Pendiente',i.primer||'',i.regimen||'',i.hijos||'',i.hijos==='Sí'?+i.numHijos:'',i.demo?'Dato de prueba':pd(i.fecha)||'']}))}",
    "L.map(e=>{const i=impDe(e),m=e.imp&&!e.imp.demo?e.imp:null;return [e.numId,e.nombre,e.centro||'',e.cargo||'',e.genero||'',i.cabeza||'Pendiente',i.primer||'',i.regimen||'Sin dato',i.hijos||'',i.hijos==='Sí'?+i.numHijos:'',m&&m.fecha?pd(m.fecha):'Desde la ficha']}))}"],
];

module.exports = { INDICADORES_IMPACTO };
