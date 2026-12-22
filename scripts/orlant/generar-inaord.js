// scripts/orlant/generar-inaord.js — 22/12/2026 (pedido de Edwin). Genera la pantalla de «Inasistencia» y «Ordenamiento 3P» de
// ORLANT (public/js/orlant-inaord-app.js) desde el HTML de una sola página que hizo Edwin.
//
//   node scripts/orlant/generar-inaord.js [ruta del HTML] [raiz del repo]
//
// El HTML trae datos de ejemplo y nombres de personas: vive FUERA del repo (por defecto, en Descargas) y NUNCA se copia ni se
// imprime. De él salen los textos, las reglas y las gráficas de los dos sistemas. No salen: el menú, la pantalla de elegir
// perfil, «Gestión correo» (otra pantalla), SheetJS, los datos de ejemplo ni sus colores. Los estilos son de la plataforma
// (public/css/orlant-gestion-app.css, escritos a mano) y lo que guardaba el navegador vive en el servidor
// (/api/orlant/gestion): esas funciones están en inaord-funciones.js, al lado de este archivo.
//
// Falla si un reemplazo no encuentra su texto exacto, o si queda un dato de ejemplo, un color fijo, una clase sin estilo, un
// emoji o un manejador que la CSP no deja correr. Revisar antes de forzarlo. Prueba: orlant-inasistencia-pantalla-22dic.
'use strict';
const fs = require('fs');
const path = require('path');
const repo = process.argv[3] || path.join(__dirname, '..', '..');
const origen = process.argv[2] || path.join(process.env.USERPROFILE || process.env.HOME || '', 'Downloads', 'Gestion_Inasistencia_y_Ordenamiento3P (1).html');
const html = fs.readFileSync(origen, 'utf8').replace(/\r\n/g, '\n');
const nuestro = fs.readFileSync(path.join(__dirname, 'inaord-funciones.js'), 'utf8').replace(/\r\n/g, '\n');

const falla = (m) => { throw new Error('generar-inaord: ' + m); };
function una(s, a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) falla(`«${a.slice(0, 80)}» aparece ${n} veces`);
  return s.replace(a, () => b);
}
function todas(s, a, b, cuantas) {
  const n = s.split(a).length - 1;
  if (n !== cuantas) falla(`«${a.slice(0, 80)}» aparece ${n} veces y se esperaban ${cuantas}`);
  return s.split(a).join(b);
}
function entre(s, a, b) {
  const i = s.indexOf(a), j = s.indexOf(b, i + 1);
  if (i < 0 || j < 0 || s.indexOf(a, i + 1) > -1) falla(`no encontré el tramo que empieza en «${a.slice(0, 60)}»`);
  return s.slice(i, j);
}
const icono = (n) => `<svg class="ico" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg#i-${n}"></use></svg>`;

// ── Pantallas ─────────────────────────────────────────────────────────
let markup = entre(html, '<!-- ================= AGENTE ================= -->', '<!-- ================= GESTIÓN CORREO ================= -->');
const M = (a, b) => { markup = una(markup, a, b); };
// Sin encabezados propios ni «¿Quién eres?»: la ventana de la plataforma ya tiene título y el servidor sabe quién entra.
M(entre(markup, '  <header class="top">\n    <div><div class="tit">Visual de agente', '  <div id="agPanel" class="hidden">'), '');
M(entre(markup, '  <header class="top">\n    <div><div class="tit">Visual de supervisor', '  <nav class="tabs">\n    <button data-t="asignar"'), '');
M('<div id="agPanel" class="hidden">', '<div id="agPanel">');
markup = todas(markup, '<main>', '<div class="main">', 2);
markup = todas(markup, '</main>', '</div>', 2);
M('<nav class="tabs">\n      <button data-t="bandeja"', '<nav class="tabs" aria-label="Mis casos">\n      <button data-t="bandeja"');
M('<nav class="tabs">\n    <button data-t="asignar"', '<nav class="tabs" aria-label="Secciones del supervisor">\n    <button data-t="asignar"');
M('<input class="inp" id="agBuscar" data-ph="buscarBandeja" style="width:340px"', '<input class="inp buscar" id="agBuscar" data-ph="buscarBandeja" aria-label="Buscar en mi bandeja"');
M('<input class="inp" id="agGestBuscar" placeholder="Buscar por documento" style="width:300px"', '<input class="inp buscar" id="agGestBuscar" placeholder="Buscar por documento" aria-label="Buscar por documento"');
// Cargar base
M('<button class="btn" onclick="tabSup(\'asignar\')">← Volver a Agentes y asignación</button><h2 style="margin:0;font-size:17px;color:var(--txt)">Cargar base</h2>',
  `<button class="btn" onclick="tabSup('asignar')">${icono('arrow-left')} Volver a Agentes y asignación</button><h2 class="tit-sec">Cargar base</h2>`);
M('<button class="btn pri" onclick="tabSup(\'base\')">📤 Cargar base</button>', `<button class="btn pri" onclick="tabSup('base')">${icono('upload')} Cargar base</button>`);
M('<div class="drop" id="drop" onclick="document.getElementById(\'archivo\').click()">', '<button type="button" class="drop" id="drop" onclick="abrirArchivo(\'archivo\')">');
M('<span class="muted">.xlsx, .xls o .csv</span>\n        </div>', '<span class="muted">.xlsx, .xls o .csv</span>\n        </button>');
M('<input type="file" id="archivo"', '<input type="file" aria-label="Archivo de la base" id="archivo"');
M('<div id="cargaMsg"></div>', '<div id="cargaMsg" role="status"></div>');
// Los agentes son usuarias ASESOR de ORLANT: el supervisor las habilita en cada módulo, no las crea.
M('<input class="inp" id="nuevoAgente" placeholder="Nombre del agente" style="flex:1" onkeydown="if(event.key===\'Enter\')crearAgente()">\n            <button class="btn pri" onclick="crearAgente()">Agregar</button>',
  '<select class="inp" id="nuevoAgente" aria-label="Persona que vas a habilitar" style="flex:1"></select>\n            <button class="btn pri" onclick="crearAgente()">Habilitar</button>');
M('<div class="ag-list" id="agLista"></div>', '<p class="nota">Solo entran las personas que habilites aquí.</p>\n          <div class="ag-list" id="agLista"></div>');
M('<p class="nota" style="color:var(--muted);font-size:12px;margin:-6px 0 10px">Da clic en un agente', '<p class="nota">Da clic en un agente');
// Gráficas, Gestionados y Tipificaciones
M('<button class="vermas" id="grVerMas" onclick="grVerMas()"><span class="mas">＋</span> Ver más</button>', '<button class="vermas" id="grVerMas" aria-expanded="false" aria-controls="grKpis2" onclick="grVerMas()"><span class="mas" aria-hidden="true">+</span> Ver más</button>');
M('<button class="vermas" id="btnGsFil" style="margin:0" onclick="toggleGsFiltros()"><span class="mas">＋</span> Buscar, filtrar y exportar</button>',
  '<button class="vermas corto" id="btnGsFil" aria-expanded="false" aria-controls="gsFiltros" onclick="toggleGsFiltros()"><span class="mas" aria-hidden="true">+</span> Buscar, filtrar y exportar</button>');
M('onchange="RG.esp=null;RG.ex=null;actualizarRg()"', 'onchange="cambiarRgTi()"');
M('<p class="muted" style="margin:-6px 0 12px;font-size:12.5px">Las gestiones que regreses', '<p class="nota">Las gestiones que regreses');
M('<input class="inp" id="nuevaTipi" placeholder="Nueva tipificación" style="flex:1"', '<input class="inp" id="nuevaTipi" placeholder="Nueva tipificación" aria-label="Nueva tipificación" maxlength="80" style="flex:1"');
markup = `<div class="ina-app">
<div class="vacio" id="inaCargando" role="status">Cargando…</div>
${markup.replace(/<!--[\s\S]*?-->\n?/g, '').replace(/\n\s*\n/g, '\n').trim()}
<div id="modal"></div>
<div id="dlg"></div>
<div id="toast" role="status"></div>
<div id="tip" aria-hidden="true"></div>
<div id="avisoRell" role="status">Tienes una llamada por devolver. Te la muestro al terminar esta gestión.</div>
</div>`;

// ── Lógica ────────────────────────────────────────────────────────────
const script = html.slice(html.indexOf('<script>', html.indexOf('</script>')) + 8, html.lastIndexOf('</script>'));
const correo = script.slice(script.indexOf('   GESTIÓN CORREO (sistema independiente'));
let js = entre(script, 'const TX_COMUN=', '\n/* =====================================================================\n   GESTIÓN CORREO (sistema');
const L = (a, b) => { js = una(js, a, b); };

// El texto de una función de nivel superior: su línea y las que siguen, hasta la próxima que empiece en la columna 0 y no sea «}».
function trozo(s, nombre) {
  const m = new RegExp('(^|\\n)(async )?function ' + nombre + '\\(').exec(s);
  if (!m) falla('no encontré la función ' + nombre);
  const ini = m.index + m[1].length, lineas = s.slice(ini).split('\n');
  let fin = 1;
  while (fin < lineas.length && (lineas[fin] === '' || /^[\s}]/.test(lineas[fin]))) fin++;
  while (fin > 1 && lineas[fin - 1] === '') fin--;
  const t = lineas.slice(0, fin).join('\n');
  if (/\n(async )?function /.test(t)) falla('el bloque de ' + nombre + ' se comió otra función');
  return t;
}
const quitar = (nombre) => { const t = trozo(js, nombre); js = js.replace(t + '\n', () => ''); };
const deEdwin = (s) => new Set([...s.matchAll(/(?:^|\n)(?:async )?function (\w+)\(/g)].map((m) => m[1]));

// 1) Configuración de los dos sistemas: sin nombres de base local, ejemplos ni tipificaciones (viven en el servidor).
L(" db:'gestion_inasistencia',", ''); L(" db:'gestion_ordenamiento3p',", '');
L(' semilla:true,', ''); L(' semilla:false,', '');
L("  TIPIS:['Reagendado','No contesta','Número errado','No desea reagendar','Volver a llamar','Ya tiene cita'], EF:'Reagendado',\n", '');
L("  TIPIS:['Agendado','No contesta','Número errado','No desea agendar','Volver a llamar','Ya tiene cita'], EF:'Agendado',\n", '');
L(entre(js, 'let MOD=MODULOS.ina,', 'const lbl = k'),
  'const MOD=MODULOS[MODULO], T=MOD.T, CAMPOS_FECHA=MOD.FECHAS, OCULTOS=MOD.OCULTOS, LBL=MOD.LBL, DATOS_PAC=MOD.DATOS_PAC, DATOS_CITA=MOD.DATOS_CITA;\n');

// 2) Almacenamiento → servidor. Los datos de ejemplo están en este tramo: se va entero.
L(entre(js, 'let S = null;', '\n/* =====================================================================\n   Utilidades'), entre(nuestro, '//# ESTADO\n', '\n//# FUNCIONES').slice('//# ESTADO\n'.length));

// 3) Navegación: sin menú, sin elegir perfil y sin «cambiar agente».
L(entre(js, '/* ---------- Cambio de sistema (menú izquierdo) ---------- */', '\n/* =====================================================================\n   VISUAL AGENTE'), '');
L('let agenteActual = null; let TITULO=document.title;', 'let agenteActual=null; const TITULO=API.titulo;');
['cambiarAgente', 'elegirAgente', 'renombrarAgente'].forEach(quitar);
L("const pedirTexto=(titulo,valor='',o={})=>dialogo({titulo,input:valor,...o});\n", '');

// 4) El filtro de mes de la asesora está en el tramo de correo: solo esa parte.
L('/* Histórico: otros registros del mismo documento', ['coMF', 'coMFReset', 'coMFOpciones', 'coMFTexto', 'coMFCorto', 'coMFPintar', 'coMFToggle', 'coMFCerrar', 'coMFSolo', 'coMFTodos', 'coMFMarcar', 'coFinMes', 'coDiasPeriodo']
  .reduce((s, n) => s + trozo(correo, n) + '\n', "/* Filtro de mes de «Gestionados»: arranca en el mes actual; se pueden marcar otros meses o todos (sel = null). */\nconst CO_MF={}, CO_MF_BOX={ag:'agMesBox'};\n") +
  '/* Histórico: otros registros del mismo documento');
L("\n  (k==='as'?CO.registros.filter(r=>r.asesor===coAsesor):CO.registros).forEach(r=>{ const x=r.fecha.slice(0,7); m.set(x,(m.get(x)||0)+(r.cantidad||0)); });\n  return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])); }", '');
L("  if(k==='ag'){ Object.values(S.casos).forEach(c=>{ if(c._agente===agenteActual", '  Object.values(S.casos).forEach(c=>{ if(c._agente===agenteActual');
L("m.set(x,(m.get(x)||0)+1); } });\n    return [...m.entries()]", "m.set(x,(m.get(x)||0)+1); } });\n  return [...m.entries()]");
L("${k==='ag'?'gestiones':'correos'}", "${n===1?'gestión':'gestiones'}");
js = todas(js, 'coMFSinFechas(k); ', '', 2);
js = todas(js, 'coMFCb(k);', 'pintarGestionados();', 3);

// 5) Las funciones de inaord-funciones.js: en el lugar de la que tiene el mismo nombre, o en la sección «Plataforma» si es nueva.
{
  const bloques = [], nuevas = [];
  let com = [], act = null;
  for (const linea of nuestro.slice(nuestro.indexOf('//# FUNCIONES\n') + '//# FUNCIONES\n'.length).split('\n')) {
    const m = /^(?:async )?function (\w+)\(/.exec(linea);
    if (m) { act = { nombre: m[1], lineas: com.concat(linea) }; bloques.push(act); com = []; }
    else if (linea.startsWith('//')) { act = null; if (/──/.test(linea)) com = []; else com.push(linea); }
    else if (act && (linea === '' || /^[\s}]/.test(linea))) act.lineas.push(linea);
    else if (linea.trim()) falla('inaord-funciones.js: texto suelto «' + linea.slice(0, 60) + '»');
  }
  const suyas = deEdwin(js);
  for (const f of bloques) {
    const texto = f.lineas.join('\n').trimEnd();
    if (suyas.has(f.nombre)) js = js.replace(trozo(js, f.nombre), () => texto); else nuevas.push(texto);
  }
  L('/* =====================================================================\n   Eventos de carga', '/* ---------- Plataforma ---------- */\n' + nuevas.join('\n') + '\n\n/* =====================================================================\n   Eventos de carga');
}

// 6) Shadow DOM: lo que buscaba en document busca en ROOT.
L('const $ = id => document.getElementById(id);', 'const $ = id => ROOT.getElementById(id);');
js = js.split('document.querySelectorAll(').join('ROOT.querySelectorAll(').split('document.querySelector(').join('ROOT.querySelector(');
js = js.split("document.addEventListener('click'").join("ROOT.addEventListener('click'");
L("document.addEventListener('mousemove'", "ROOT.addEventListener('mousemove'");
{
  const x = /document\.addEventListener\('click',e=>\{ const box=e\.target\.closest\('\.coms'\);\n[^\n]+\n/.exec(correo);
  if (!x) falla('no encontré el cierre del filtro de mes');
  L('/* Histórico: otros registros del mismo documento', x[0].replace('document.addEventListener', 'ROOT.addEventListener') + '/* Histórico: otros registros del mismo documento');
}
L('setInterval(revisarRellamadas,20000);', "const reloj=setInterval(revisarRellamadas,20000);\nROOT.addEventListener('keydown',tecla);\nROOT.addEventListener('click',ubicarListas);");
L("if(agenteActual&&!$('vAgente').classList.contains('hidden')&&!$('tGestionados')", "if(ABIERTO()&&agenteActual&&!$('tGestionados')");
L("if(!$('sGraficas').classList.contains('hidden')) pintarGraficas(); },200)", "if(ABIERTO()&&VISTA==='supervisor'&&!$('sGraficas').classList.contains('hidden')) pintarGraficas(); },200)");

// 7) Ventanas: se anuncian como diálogo y reciben el foco (pintarModal); las casillas y los enlaces se usan con el teclado.
js = todas(js, "$('modal').innerHTML = `<div", 'pintarModal(`<div', 3);
js = todas(js, "$('modal').innerHTML=`<div", 'pintarModal(`<div', 2);
js = js.replace(/(pintarModal\(`[\s\S]*?<\/div><\/div>`);/g, '$1);');
js = js.replace(/(pintarModal\(`<div class="modal-bg"[^\n]*?)<div class="modal"/g, '$1<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1"');
js = js.replace(/(aria-labelledby="modalT"[^\n]*>\n\s*<header><h3)>/g, '$1 id="modalT">');
js = js.replace(/<button class="x" onclick="cerrarModal\(\)">×<\/button>/g, '<button class="x" aria-label="Cerrar" onclick="cerrarModal()">×</button>');
js = js.replace(/<a onclick="([^"]*)">(<b>)?([^<]*)(<\/b>)?<\/a>/g, (t, on, b, texto) => `<button type="button" class="enl${b ? ' listo' : ''}" onclick="${on}">${texto}</button>`);
L('<a style="cursor:pointer;color:var(--sky)" onclick="limpiarGs()">Quitar filtros</a>', '<button type="button" class="enl" onclick="limpiarGs()">Quitar filtros</button>');
js = todas(js, '<span>▾</span>', '<span aria-hidden="true">▾</span>', 4);
js = todas(js, 'placeholder="Buscar…"', 'placeholder="Buscar…" aria-label="Buscar en la lista"', 2);

// 8) Asesora
L(`'<span class="tag mismo-t" title="\${T.yaGestOtra}">Completar</span> '`, '`<span class="tag mismo-t" title="${T.yaGestOtra}">Completar</span> `'); // en el HTML el título salía sin traducir
L('`<span class="tag a" title="${T.otrosDelPac}">🔁 ${n}</span>`', `\`<span class="tag a" title="\${T.otrosDelPac}">${icono('history')}<span class="sr">\${T.otrosDelPac}: </span>\${n}</span>\``);
L('<th></th><th>Historial</th>', '<th><span class="sr">Codificar</span></th><th>Historial</th>');
L('<th></th><th>Llamar el</th>', '<th><span class="sr">Gestionar</span></th><th>Llamar el</th>');
// Varias de la misma cédula: el botón va de primero, como en la bandeja (en el celular la tabla se desliza y al final no se veía).
L('<th>${T.fechaCita}</th><th>Código</th><th>${T.Ex}</th><th></th><th></th></tr>', '<th><span class="sr">Gestionar</span></th><th>${T.fechaCita}</th><th>Código</th><th>${T.Ex}</th><th><span class="sr">Asignación</span></th></tr>');
{
  const boton = "<td><button class=\"btn pri sm\" onclick=\"abrirCodificarUna('${esc(x._id)}')\">Gestionar</button></td>";
  L('\n        ' + boton + '</tr>`', '</tr>`');
  L('${lista.map(x=>`<tr><td class="nw">${verFecha(x.FECHA_CITA)}</td>', '${lista.map(x=>`<tr>' + boton + '<td class="nw">${verFecha(x.FECHA_CITA)}</td>');
}
L("tipi:'↩ Regresada a disponibles'", "tipi:'Regresada a disponibles'");
L('<b>📋 Trazabilidad del paciente:', '<b>Trazabilidad del paciente:');
L('👤 <b>Este paciente ya fue', '<b>Este paciente ya fue');
L('<div class="hist" style="border-left:4px solid var(--amber)"><b>↩ Est', '<div class="hist"><b>Est');
L("  $('cntRell').style.background = venc?'var(--red-s)':''; $('cntRell').style.color = venc?'#fff':'';\n", "  $('cntRell').classList.toggle('venc',venc>0);\n");
L('<span class="muted" style="float:right;font-size:11.5px">Cargada el', '<span class="muted traz-c">Cargada el');
L('<div class="rango"><input type="date" class="inp" id="codRellF"><input type="time" class="inp" id="codRellH"></div>', '<div class="rango"><input type="date" class="inp" id="codRellF" aria-label="Fecha para volver a llamar"><input type="time" class="inp" id="codRellH" aria-label="Hora para volver a llamar"></div>');
L('id="codObs" rows="3"', 'id="codObs" rows="3" maxlength="2000"');
// La gestión que tenía el registro al abrir la ventana: si otra persona lo codifica mientras tanto, el servidor avisa.
L("  const c=S.casos[id]; if(!c) return;\n  const lista=pendientesDoc(c), otras=lista.length-1;", "  const c=S.casos[id]; if(!c) return;\n  codFg=c._fg||'';\n  const lista=pendientesDoc(c), otras=lista.length-1;");

// «1 gestión», «2 gestiones»: en el HTML salían sin tilde en singular o con tilde en plural.
js = js.replace(/gesti[oó]n\$\{([\w.]+)===1\?'':'es'\}/g, "${$1===1?'gestión':'gestiones'}");

// 9) Supervisor
L("  const uc=S.cargas[S.cargas.length-1];", '  const uc=S.cargas.filter(c=>!c.eliminadaAt).pop();');
L("  const activos=S.agentes.filter(a=>a.activo!==false);\n", "  const activos=S.agentes.filter(a=>a.activo!==false), na=$('nuevoAgente').value;\n  $('nuevoAgente').innerHTML=`<option value=\"\">${S.candidatas.length?'Elige a la persona…':'Ya están todas habilitadas'}</option>`+S.candidatas.map(a=>`<option value=\"${a.id}\">${esc(a.nombre)}</option>`).join('');\n  $('nuevoAgente').value=na; if(!$('nuevoAgente').value) $('nuevoAgente').value='';\n");
L("libres,'var(--green)']", 'libres,true]');
L("return `<div class=\"ag ${agSel===a.id?'sel':''}\" onclick=\"selAgente('${a.id}')\"><div><b>${esc(a.nombre)}</b><br><small>${p+g} asignados · ${p} pendientes · ${g} gestionados</small></div><span class=\"tag\">${p}</span></div>`;",
  "return `<button type=\"button\" class=\"ag ${agSel===a.id?'sel':''}\" aria-pressed=\"${agSel===a.id}\" onclick=\"selAgente('${a.id}')\"><span><b>${esc(a.nombre)}</b><small>${p+g} asignados · ${p} pendientes · ${g} gestionados</small></span><span class=\"tag\" aria-hidden=\"true\">${p}</span></button>`;");
L('<p class="muted">Agrega el primer agente.</p>', '<p class="muted">Todavía no hay nadie habilitado.</p>');
L("<div class=\"acc-h\" onclick=\"togglePend('${a.id}')\"><span class=\"flecha\">${ab?'▾':'▸'}</span>", "<button type=\"button\" class=\"acc-h\" aria-expanded=\"${ab}\" onclick=\"togglePend('${a.id}')\"><span class=\"flecha\" aria-hidden=\"true\">${ab?'▾':'▸'}</span>");
L("<span class=\"tag ${pend.length?'a':''}\">${pend.length} pendientes</span></div>", "<span class=\"tag ${pend.length?'a':''}\">${pend.length} pendientes</span></button>");
L('<span class="tag a" style="font-size:13px;padding:4px 10px"><b>${pend.length}</b> disponibles</span>', '<span class="tag a"><b>${pend.length}</b> pendientes</span>');
L('<label class="chk" style="color:var(--txt)">Cantidad', '<label class="chk">Cantidad');
L('class="inp" id="cantP_${a.id}" style="width:90px;padding:5px 8px"', 'class="inp" id="cantP_${a.id}" style="width:96px"');
L('<span id="cantMsg_${a.id}" style="color:var(--red);font-size:12px"></span>', '<span class="alerta-txt" id="cantMsg_${a.id}" role="status"></span>');
L('id="dest_${a.id}" style="padding:5px 8px">', 'id="dest_${a.id}" aria-label="Pasar los seleccionados a">');
L("onclick=\"selTodos('${a.id}',this.checked)\" title=\"Seleccionar todos\">", "onclick=\"selTodos('${a.id}',this.checked)\" aria-label=\"Seleccionar todos\">");
L("onchange=\"selUno('${a.id}','${esc(c._id)}',this.checked)\">", "aria-label=\"Seleccionar ${esc(c.PACIDE)}\" onchange=\"selUno('${a.id}','${esc(c._id)}',this.checked)\">");
L('title="Marcar todas las visibles" onclick="marcarGsTodos(this.checked)">', 'aria-label="Marcar todas las visibles" onclick="marcarGsTodos(this.checked)">');
L('<input type="checkbox" class="gsSel" value="${esc(c._id)}"', '<input type="checkbox" class="gsSel" aria-label="Marcar ${esc(c.PACIDE)}" value="${esc(c._id)}"');
L('<div class="kpis" style="grid-template-columns:repeat(4,1fr);margin:10px 0 14px">', '<div class="kpis k4">');
L('<div class="kpis" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px">', '<div class="kpis k3">');
L('<button class="btn sm" onclick="renombrarAgente()">Renombrar</button>\n        <button class="btn sm peligro" onclick="eliminarAgente()">Eliminar</button>', '<button class="btn sm peligro" onclick="eliminarAgente()">Quitar acceso</button>');
L("value=\"${F[a1]}\" onchange", "aria-label=\"${t}, desde\" value=\"${F[a1]}\" onchange");
L("value=\"${F[a2]}\" onchange", "aria-label=\"${t}, hasta\" value=\"${F[a2]}\" onchange");
L("const rango=(t,a1,a2)=>`<label class=\"f\">${t}<div class=\"rango\">", "const rango=(t,a1,a2)=>`<div class=\"f\">${t}<div class=\"rango\">");
L("onchange=\"setF('${a2}',this.value)\"></div></label>`;", "onchange=\"setF('${a2}',this.value)\"></div></div>`;");
L("info.style.color = c>n ? 'var(--red)' : '';", "info.classList.toggle('alerta-txt',c>n);");
// Las cargas eliminadas no desaparecen del historial (como en la Gestión STA): quedan con la fecha y quién la eliminó.
L("<td>${casosDeCarga(c.id).length}</td><td><button class=\"btn sm peligro\" onclick=\"pedirBorrarCarga('${c.id}')\">Eliminar carga</button></td></tr>`",
  "<td>${casosDeCarga(c.id).length}</td><td>${c.eliminadaAt?`<span class=\"tag r\">Eliminada</span> <small class=\"muted\">${verFecha(c.eliminadaAt,true)} · ${esc(c.eliminadaPor)}</small>`:`<button class=\"btn sm peligro\" onclick=\"pedirBorrarCarga('${c.id}')\">Eliminar carga</button>`}</td></tr>`");
L('<th>Casos actuales</th><th></th></tr>', '<th>Casos actuales</th><th><span class="sr">Acciones</span></th></tr>');
L('<label style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="conservarGes" checked>', '<label class="chk"><input type="checkbox" id="conservarGes" checked>');
// Tipificaciones
L("onclick=\"moverTipi(${i},-1)\">↑</button>", "aria-label=\"Subir ${esc(t)}\" onclick=\"moverTipi(${i},-1)\">↑</button>");
L("onclick=\"moverTipi(${i},1)\">↓</button>", "aria-label=\"Bajar ${esc(t)}\" onclick=\"moverTipi(${i},1)\">↓</button>");
// Excel: SheetJS se carga solo cuando hace falta.
L("function exportarGestionados(){\n  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');", "async function exportarGestionados(){\n  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');\n  try{ await API.excel(); }catch(e){ return toast(e.message); }");

// 10) Gráficas: colores de la plataforma (paleta.css), sin sombras; las series nunca usan el verde, el ámbar ni el rojo del semáforo.
L(entre(js, '/* Paleta para fondo oscuro:', '/* barra con el extremo de datos redondeado'),
  `/* Las 8 primeras series de la plataforma (paleta.css, medidas para daltonismo); lo demás, en gris. */
const PAL=[1,2,3,4,5,6,7,8].map(n=>'var(--serie-'+n+')');
const OTRO='var(--g-otros)', C_SUP='var(--c-surface)';
const C_UNIV={'Gestionado':PAL[0],'Pendiente':PAL[4],'Sin asignar':OTRO};
const G_AG=PAL[3], G_LIN=PAL[0]; // agendas y gestiones
`);
js = todas(js, '<path d="${d}" fill="url(#gSombra)" pointer-events="none"/>', '', 2);
L('fill="rgba(255,255,255,.045)"', 'fill="var(--g-carril)"'); L('fill="rgba(255,255,255,.035)"', 'fill="var(--g-carril)"');
L("color:['#4ba6e2','#d28e05','#eb6263'][rein.findIndex(r=>r[0]===t)]", 'color:PAL[rein.findIndex(r=>r[0]===t)]');
L('style="font-size:28px;font-weight:900;fill:var(--txt)"', 'class="dona-n"'); L('style="font-size:11px;fill:var(--muted)"', 'class="dona-t"');
L('stroke="#8fb0bb"', 'stroke="var(--c-text-2)"');
L(entre(js, '/* leyenda de la línea de referencia (punteada) */', '/* Columnas apiladas */'), '');
L("<div class=\"leyenda\">${items.map(it=>`<div data-tip=", "<div class=\"leyenda\">${items.map(it=>`<${clic&&it.nombre!=='Otros'?'button type=\"button\"':'div'} data-tip=");
L("<span class=\"muted\">${pct(it.n,total)} %</span></span></div>`).join('')}</div></div>`;", "<span class=\"muted\">${pct(it.n,total)} %</span></span></${clic&&it.nombre!=='Otros'?'button':'div'}>`).join('')}</div></div>`;");
L("$('grVerMas').innerHTML=abrir?'<span class=\"mas\">－</span> Ver menos':'<span class=\"mas\">＋</span> Ver más';", "$('grVerMas').innerHTML=abrir?'<span class=\"mas\" aria-hidden=\"true\">−</span> Ver menos':'<span class=\"mas\" aria-hidden=\"true\">+</span> Ver más'; $('grVerMas').setAttribute('aria-expanded',String(abrir));");
L("$('btnGsFil').innerHTML = abrir ? '<span class=\"mas\">－</span> Ocultar filtros' : '<span class=\"mas\">＋</span> Buscar, filtrar y exportar';", "$('btnGsFil').innerHTML = abrir ? '<span class=\"mas\" aria-hidden=\"true\">−</span> Ocultar filtros' : '<span class=\"mas\" aria-hidden=\"true\">+</span> Buscar, filtrar y exportar'; $('btnGsFil').setAttribute('aria-expanded',String(abrir));");
L("b.classList.toggle('act',b.dataset.g===g)); pintarGraficas(); }", "{ b.classList.toggle('act',b.dataset.g===g); b.setAttribute('aria-pressed',String(b.dataset.g===g)); }); pintarGraficas(); }");
M('<button class="act" data-g="d" onclick="grGran(\'d\')">Por día</button><button data-g="m"', '<button class="act" data-g="d" aria-pressed="true" onclick="grGran(\'d\')">Por día</button><button data-g="m" aria-pressed="false"');
L("<tr class=\"exrow\" style=\"cursor:pointer\" onclick=\"document.getElementById('exd${i}').classList.toggle('hidden')\"><td class=\"nw\">${esc(o.cod)}</td><td>▸ ${esc(o.ex)}</td>",
  "<tr class=\"exrow\" onclick=\"verFilaExamen(${i})\"><td class=\"nw\">${esc(o.cod)}</td><td><button type=\"button\" class=\"enl\" id=\"exb${i}\" aria-expanded=\"false\" aria-controls=\"exd${i}\">${esc(o.ex)}</button></td>");

// 11) Lo que ya nadie llama (se quita solo; la lista queda escrita para que un cambio del HTML no quite algo sin avisar).
{
  const esperadas = ['estadoTxt', 'limpiarMs', 'nice'], deLaVentana = ['iniciar', 'alMostrar', 'silenciar', 'apagar'], sobran = [];
  for (let otra = true; otra;) {
    otra = false;
    for (const n of deEdwin(js)) {
      const usos = (js + markup).match(new RegExp('(?<![\\w$.])' + n + '(?![\\w$])', 'g')).length;
      if (usos === 1 && !deLaVentana.includes(n)) { quitar(n); sobran.push(n); otra = true; }
    }
  }
  if (sobran.sort().join() !== esperadas.join()) falla('funciones sin uso: ' + sobran.join(', ') + ' (se esperaban ' + esperadas.join(', ') + ')');
}
js = js.replace(/\/\* =+\n\s+(.+?)\n=+ \*\//g, '/* ---------- $1 ---------- */').replace(/\n{3,}/g, '\n\n').trim();

// 12) Manejadores: data-on…="IOapp.<función>(…)", los atiende acciones.js (la CSP no deja correr código en atributos).
const nombres = [...deEdwin('\n' + js)];
{
  const re = new RegExp('(^|[^.\\w$])(' + nombres.join('|') + ')\\(', 'g');
  const pasar = (s) => s.replace(/ on(click|change|input|keydown)="([^"]*)"/g, (t, ev, code) => ` data-on${ev}="${code.replace(re, '$1IOapp.$2(')}"`);
  markup = pasar(markup); js = pasar(js);
  const todo = markup + js, acciones = require(path.join(__dirname, '..', '..', 'public/js/acciones.js'));
  const enLinea = todo.match(/[\s"'`]on(?:click|change|input|keydown|submit|load|error|focus|blur)\s*=\s*\\?["']/g);
  if (enLinea) falla('quedó un manejador en línea: ' + enLinea.slice(0, 3).join(' | '));
  for (const m of todo.matchAll(/ data-on(?:click|change|input|keydown)="([^"]*)"/g)) {
    const muestra = m[1].replace(/'\$\{[^}]*\}'/g, "'x'").replace(/\$\{[^}]*\}/g, '1');
    let prog; try { prog = acciones.analizar(muestra); } catch (e) { falla('acciones.js no entiende «' + m[1] + '»: ' + e.message); }
    (function ver(l) { l.forEach((s) => { if (s.t === 'si') ver(s.s); else if (s.t === 'llamar' && s.r[0] !== 'event' && (s.r[0] !== 'IOapp' || !nombres.includes(s.r[1]))) falla('manejador sin función de la app: ' + m[1]); }); })(prog);
  }
}

// 13) Revisiones de lo que quedó
{
  const todo = markup + '\n' + js, css = fs.readFileSync(path.join(repo, 'public/css/orlant-gestion-app.css'), 'utf8');
  const mal = (re, que) => { const m = todo.match(re); if (m) falla(que + ': ' + [...new Set(m)].slice(0, 5).join(' | ').slice(0, 200)); };
  mal(/SEMILLA|semilla|indexedDB|localStorage|sessionStorage|coPintar|CO_EJ|CO_ENT|(?<!\w)CO\./g, 'quedó algo del guardado local, los ejemplos o correo');
  mal(/document\.(?!title\b|createElement\b)\w+/g, 'quedó una referencia a document');
  mal(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?=["';)])|rgba?\(/g, 'quedó un color fijo');
  mal(/font-weight:\s*[89]00|font-size:\s*(?:\d|1[01])(?:\.\d+)?px/g, 'letra de menos de 12 px o peso mayor a 700');
  const emoji = (todo.match(/\p{Extended_Pictographic}/gu) || []).filter((x) => x !== '📞');
  if (emoji.length || (todo.match(/📞/g) || []).length !== 1) falla('emoji: ' + emoji.join(' '));
  const usadas = new Set();
  for (const m of todo.matchAll(/class="([^"]*)"/g)) m[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, (e) => ' ' + [...e.matchAll(/'([a-z][\w -]*)'/g)].map((x) => x[1]).join(' ') + ' ').split(/\s+/).filter(Boolean).forEach((c) => usadas.add(c));
  for (const m of todo.matchAll(/classList\.(?:add|toggle)\('([\w-]+)'/g)) usadas.add(m[1]);
  const sinEstilo = [...usadas].filter((c) => !/^(?:coms|grms|rgms|gsSel)$/.test(c) && !new RegExp('\\.' + c + '(?![\\w-])').test(css));
  if (sinEstilo.length) falla('clases sin estilo en orlant-gestion-app.css: ' + sinEstilo.join(', '));
  const plataforma = fs.readFileSync(path.join(repo, 'public/css/styles.css'), 'utf8') + fs.readFileSync(path.join(repo, 'public/css/paleta.css'), 'utf8') + css;
  const sinToken = [...new Set([...(todo + css).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))].filter((v) => v !== '--serie-' && v !== '--version-nueva-alto' && !plataforma.includes(v + ':'));
  if (sinToken.length) falla('variables sin definir: ' + sinToken.join(', '));
}

const app = `// orlant-inaord-app.js — «Inasistencia» y «Ordenamiento 3P» de ORLANT (el HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-inaord.js: no editar a mano. Las reglas, los textos y las gráficas son los del HTML; lo que
// guardaba el navegador va a /api/orlant/gestion (objeto API, orlant-inaord.js) y la vista (supervisor o asesora) la decide el
// servidor. Corre dentro de un Shadow DOM (ROOT) con los estilos de css/orlant-gestion-app.css. Los manejadores van en
// data-on…="IOapp.<función>(…)" (js/acciones.js): IOapp es la pantalla que se está usando.
/* eslint-disable */
var INAORD_MARKUP = ${JSON.stringify(markup)};

function inaordCrearApp(ROOT, API, MODULO, ABIERTO){
${js}

const IOapp = { ${nombres.join(', ')} };
const activar = function(){ if (typeof window !== 'undefined') window.IOapp = IOapp; };
activar();
return { iniciar: iniciar, activar: activar, alMostrar: alMostrar, silenciar: silenciar, apagar: apagar, vista: function(){ return VISTA; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { INAORD_MARKUP: INAORD_MARKUP, inaordCrearApp: inaordCrearApp };
`;
fs.writeFileSync(path.join(repo, 'public/js/orlant-inaord-app.js'), app);
console.log('pantallas', markup.length, 'lógica', js.length, 'funciones', nombres.length);
