// scripts/orlant/eq-total.js — «Total» en Equidad profesionales (pedido de Edwin, 21/12/2026): un botón más que suma
// Pólizas + Medicina prepagada + Particulares y lo muestra en las mismas gráficas, con los mismos filtros.
// Lo usa generar-equidad.js al final y se aplicó una sola vez al archivo generado (el HTML de Edwin no está en este
// equipo). Cada `antes` debe aparecer una sola vez.
//   - Un profesional que está en varias bases cuenta una sola vez (mismo nombre sin importar tildes, mayúsculas ni
//     espacios), con la suma de sus citas. Igual la sede y la especialidad.
//   - Particulares no trae entidad: en «Citas por entidad» sale como «PARTICULARES», para que la tabla sume el total.
//   - La línea de «Fuente» dice cuántas citas pone cada base en el filtro: se ve si a una le falta el mes elegido.
//   - No es una base: no se carga ni se guarda nada; se arma en el navegador con las tres que ya llegan.
'use strict';

const EQ_TOTAL = [
  [`  {id:'base3', grupo:'particulares', name:'Particulares', seed: SEED_PARTICULARES},
];`, `  {id:'base3', grupo:'particulares', name:'Particulares', seed: SEED_PARTICULARES},
  {id:'total', grupo:'', name:'Total', seed: []}, // la suma de las tres (eqArmarTotal)
];`],
  [`  const titleRow=\`<div class="title-row"><h2 class="tabname">\${esc(T.name)}</h2></div>\`;`,
    `  const titleRow=\`<div class="title-row"><h2 class="tabname">\${esc(T.name)}</h2>\${id==='total'?'<span class="hint">Pólizas + Medicina prepagada + Particulares</span>':''}</div>\`;`],
  [`<div class="meta">Fuente: <b>\${esc(T.source||'—')}</b>`, `<div class="meta">\${id==='total'?eqFuenteTotal(rows):\`Fuente: <b>\${esc(T.source||'—')}</b>\`}`],
  [`function aplicar(r){
`, `// «Total» (pedido de Edwin, 21/12/2026): las tres bases juntas. Un mismo profesional, sede o especialidad escrito con otra
// tilde, mayúscula o espacio cuenta una sola vez (se muestra como llegó primero).
function eqArmarTotal(){
  const visto={prof:{},sede:{},esp:{}}, uno=(k,v)=>{const n=norm(v);return visto[k][n]||(visto[k][n]=cleanName(v));};
  const T=state.tabs.total; T.rows=[];
  TABS.forEach(t=>{ if(!t.grupo) return; const b=state.tabs[t.id];
    b.rows.forEach(x=>T.rows.push({sede:uno('sede',x.sede),esp:uno('esp',x.esp),prof:uno('prof',x.prof),fecha:x.fecha,ent:b.conEntidad?x.ent:'PARTICULARES',base:t.id})); });
  const meses=eqMesesDeFilas(T.rows); if(T.f.mes===''||meses.indexOf(T.f.mes)===-1) T.f.mes=meses[0]||'';
}
function eqFuenteTotal(rows){
  return 'Suma de '+TABS.filter(t=>t.grupo).map(t=>esc(t.name)+' <b>'+fmt(rows.filter(x=>x.base===t.id).length)+'</b>').join(' + ')+' = <b>'+fmt(rows.length)+'</b> citas en el filtro';
}
function aplicar(r){
`],
  [`  if(!state.tabs[state.active].rows.length){ const c=TABS.find(`, `  eqArmarTotal();
  if(!state.tabs[state.active].rows.length){ const c=TABS.find(`],
  [`//   - etiquetas accesibles y ajustes para el celular (orlant-equidad-app.css).
`, `//   - etiquetas accesibles y ajustes para el celular (orlant-equidad-app.css);
//   - pestaña «Total»: las tres bases juntas en las mismas gráficas (scripts/orlant/eq-total.js, 21/12/2026).
`],
];

function aplicarTotal(app) {
  for (const [antes, despues] of EQ_TOTAL) {
    const n = app.split(antes).length - 1;
    if (n !== 1) throw new Error(`eq-total: «${antes.slice(0, 60)}» aparece ${n} veces`);
    app = app.replace(antes, () => despues);
  }
  return app;
}

module.exports = { EQ_TOTAL, aplicarTotal };
