// scripts/orlant/generar-sta.js — Fase STA (parte 2). Genera «Gestión STA» de ORLANT
// (public/js/orlant-sta-app.js y public/css/orlant-sta-app.css) desde el HTML de una sola página
// que hizo Edwin (docs/orlant/sta/Gestion_STA.html, que NUNCA se edita a mano).
//
//   node scripts/orlant/generar-sta.js [ruta del HTML] [raiz del repo]
//
// Igual que Televentas de SURA (scripts/sura/generar-televentas.js):
//  - nunca copia SheetJS (la plataforma ya trae js/vendor/xlsx-0.20.3);
//  - corre dentro de un Shadow DOM (ROOT): ids y estilos no chocan con la plataforma;
//  - lo que guardaba IndexedDB va a la API /api/orlant/sta/* (server/orlant-sta.js): cada acción
//    llama a su ruta y después relee el estado del servidor;
//  - sin «Agregar / Renombrar / Eliminar agente» ni «Cambiar agente» (los agentes son los usuarios
//    ASESOR de ORLANT) ni respaldo / restaurar / borrar todo (los datos viven en el servidor);
//  - la vista (supervisor o asesor) la decide el servidor (/estado → vista).
// Los onclick="…" del HTML llaman a funciones globales; aquí viven dentro de stcCrearApp, así que
// cada llamada de un manejador en línea pasa a STAapp.<función>(…) (un solo nombre global; la CSP
// de la plataforma permite manejadores en línea pero no eval).
// Falla si un reemplazo no encuentra su texto exacto (el HTML cambió): revisar antes de forzarlo.
// No imprime datos, solo tamaños. Prueba guardiana: server/tests/faseSTA-orlant-gestion-sta-app.test.js.
'use strict';
const fs = require('fs');
const path = require('path');
const repo = process.argv[3] || path.join(__dirname, '..', '..');
const origen = process.argv[2] || path.join(repo, 'docs', 'orlant', 'sta', 'Gestion_STA.html');
const html = fs.readFileSync(origen, 'utf8');

function una(s, a, b) {
  const n = s.split(a).length - 1;
  if (n !== 1) throw new Error(`"${a.slice(0, 70)}" aparece ${n} veces`);
  return s.replace(a, () => b);
}
function todas(s, a, b, min = 1) {
  const n = s.split(a).length - 1;
  if (n < min) throw new Error(`"${a.slice(0, 70)}" aparece ${n} veces`);
  return s.split(a).join(b);
}

// ── CSS ──────────────────────────────────────────────────────────────
let css = html.slice(html.indexOf('<style>') + 7, html.indexOf('</style>')).replace(/^\n/, '');
css = una(css, ':root{', ':host{display:block;');
css = una(css, 'body{margin:0;font-family:"Segoe UI",Roboto,Arial,sans-serif;background:var(--bg);color:var(--txt);font-size:14px}',
  '.sta-app{font-family:inherit;background:var(--bg);color:var(--txt);font-size:14px;min-height:100%}');
if (/:root|(^|\n)body\{|(^|\n)html\{/.test(css)) throw new Error('quedó :root, body o html en el CSS');
css = css.replace(/font-weight:\s*(800|900)/g, 'font-weight:700'); // Quicksand trae 400–700 (Fase 132)
// Fase STA (prueba del 21/11): colores fijos del HTML -> variables, para el tema oscuro de la plataforma (abajo).
// En claro cada variable cae en el mismo color de Edwin.
[
  ['background:#fff;', 'background:var(--card);'], ['background:#fff}', 'background:var(--card)}'],
  ['color:var(--teal)', 'color:var(--sta-titulo,var(--teal))'],
  ['#eef3f6', 'var(--sta-th,#eef3f6)'], ['#eef2f4', 'var(--sta-linea2,#eef2f4)'], ['#f8fbfc', 'var(--sta-hover,#f8fbfc)'],
  ['#eef7fd', 'var(--sta-sel,#eef7fd)'], ['#cfe6f6', 'var(--sta-sel-borde,#cfe6f6)'], ['#fafcfd', 'var(--sta-drop,#fafcfd)'],
  ['fill:#1c2b33', 'fill:var(--txt)'], ['fill:#52514e', 'fill:var(--sta-eje-txt,#52514e)'],
  ['stroke:#e8edf0', 'stroke:var(--sta-grid,#e8edf0)'], ['stroke:#c9d3d9', 'stroke:var(--sta-eje,#c9d3d9)'],
  ['#eaf6e6 0,#f3f6f8 100%', 'var(--sta-gest1,#eaf6e6) 0,var(--sta-gest2,#f3f6f8) 100%'], ['background:#eaf6e6', 'background:var(--sta-gest1,#eaf6e6)'],
  ['color:#2f6b25', 'color:var(--sta-verde-txt,#2f6b25)'], ['color:#2e7d32', 'color:var(--sta-verde-txt,#2e7d32)'],
].forEach(([de, a]) => { css = todas(css, de, a); });
css = `/* orlant-sta-app.css — Fase STA. Estilos de «Gestión STA» (HTML de Edwin) dentro de su Shadow DOM.
   Generado por scripts/orlant/generar-sta.js desde docs/orlant/sta/Gestion_STA.html: no editar a mano. */
${css.trim()}
/* Fase STA: dentro de la plataforma no hay pantalla de inicio (la vista la decide el servidor) */
#inicio{display:none!important}
/* Fase STA: en el celular las pestañas se desplazan de lado en vez de ensanchar la página */
.tabs{overflow-x:auto;scrollbar-width:thin}
.tabs button{flex:0 0 auto;white-space:nowrap}
.sta-cargando{padding:40px 16px;text-align:center;color:var(--muted)}
/* Fase STA (prueba del 21/11): contraste AA (docs/sistema-de-diseno.md). El gris de las etiquetas (#6b7c86, 4,3:1)
   pasa al gris de la plataforma y los botones azul/verde con letra blanca (2,9:1 y 2,6:1) se oscurecen. */
:host{--muted:var(--c-text-muted,#4f6f7d); --btn-pri:#1f6c9c; --btn-ok:#2e7d32}
.btn.pri{background:var(--btn-pri);border-color:var(--btn-pri)}
.btn.pri:hover{background:#185a83}
.btn.ok{background:var(--btn-ok);border-color:var(--btn-ok)}
.ms-acc a{color:var(--sta-enlace,#1f6c9c)}
.tag{color:#1a5c86} .tag.v{color:#2e6a1d} .tag.a{color:#7d520c}
.pill{background:#2e7d32}
.acc .flecha{color:var(--sta-enlace,#1f6c9c)}
/* Tema oscuro: el anfitrión trae data-theme (orlant-sta.js) y los tokens --c-* de la plataforma entran al Shadow DOM. */
:host([data-theme="dark"]){
  --bg:var(--c-bg); --card:var(--c-surface); --line:var(--c-border); --txt:var(--c-text); --muted:var(--c-text-muted);
  --sta-titulo:var(--c-text); --sta-th:var(--c-surface-subtle); --sta-linea2:var(--c-border-soft); --sta-hover:var(--c-hover-bg);
  --sta-sel:var(--c-hover-bg); --sta-sel-borde:var(--c-border); --sta-drop:var(--c-surface-subtle);
  --sta-eje-txt:var(--c-text-2); --sta-grid:var(--c-border-soft); --sta-eje:var(--c-border);
  --sta-carril:var(--c-surface-subtle); --sta-gest1:var(--c-success-bg); --sta-gest2:var(--c-bg); --sta-verde-txt:var(--c-success-text); --sta-enlace:var(--c-text-link);
  --muted:var(--c-text-2); color-scheme:dark;
}
.btn.peligro{color:var(--c-danger-text,#b02a1d)}
/* Pedido 3 de Edwin (23/11/2026): carga eliminada en el historial */
.tag.sta-eliminada{color:var(--c-danger-text,#b02a1d);background:var(--c-danger-bg,#fdecea)}
.sta-fila-eliminada td{color:var(--muted)}
:host([data-theme="dark"]) .sec-gest,:host([data-theme="dark"]) .sec-gest .card,:host([data-theme="dark"]) .kpi.dest{border-color:var(--c-border)}
/* Pedido de Edwin (23/11/2026): vista del CLIENTE de ORLANT = solo «Gráficas» del supervisor, de solo lectura
   (sin la cabecera «Visual de supervisor» ni las demás pestañas). */
.sta-app.sta-cliente #vSupervisor > header.top,.sta-app.sta-cliente #vSupervisor nav.tabs{display:none}
.sta-app.sta-cliente #vSupervisor main{padding-top:0}
/* Pedido de Edwin (25/11/2026): «Cargar base de datos» y «Actualizar estado» lado a lado (uno debajo del otro en
   el celular y la tableta angosta). */
.sta-cargas-dos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.sta-cargas-dos>.card{margin-top:0}
.sta-cargas-dos .drop{padding:22px 14px}
.sta-no-existen{display:block;max-height:140px;overflow:auto;margin-top:6px;font-size:12px;word-break:break-word}
@media(max-width:820px){.sta-cargas-dos{grid-template-columns:minmax(0,1fr)}}
/* 11/12/2026 (auditoría del ORLANT nuevo): en la fila de filtros de Gráficas (la vista del cliente), un desplegable
   toma el ancho de su opción más larga (nombres de agente o de entidad) y en el celular sacaba la fila de la pantalla.
   Nunca más ancho que la tarjeta; en escritorio no cambia (ya cabían). */
.filtros-gr>.f{min-width:0;max-width:100%}
.filtros-gr .inp{max-width:100%}
`;

// ── Marcado ────────────────────────────────────────────────────────────
let markup = html.slice(html.indexOf('<!-- ================= AGENTE ================= -->'), html.indexOf('<script>/*! xlsx.js'));
markup = markup.replace(/\s*<\/body>[\s\S]*$/, '');
const M = (a, b) => { markup = una(markup, a, b); };
M('    <button class="btn ghost sm" onclick="cambiarAgente()">Cambiar agente</button>\n', ''); // pedido del usuario: sin «Cambiar de agente»
M(`          <div class="fila" style="margin-bottom:12px;flex-wrap:nowrap">
            <input class="inp" id="nuevoAgente" placeholder="Nombre del agente" style="flex:1" onkeydown="if(event.key==='Enter')crearAgente()">
            <button class="btn pri" onclick="crearAgente()">Agregar</button>
          </div>
`, '          <p class="muted" style="margin-top:0;font-size:12px">Los agentes son los usuarios ASESOR de ORLANT de la plataforma.</p>\n');
M(`onclick="document.getElementById('archivo').click()"`, `onclick="abrirArchivo('archivo')"`); // S8: sin métodos del DOM en línea
// Pendiente del STA (23/11): «Descargar plantilla» en el panel de carga — un Excel vacío con los 8 encabezados
// que pide la carga (CAMPOS, los mismos que exige server/orlant-sta.js), sin filas de ejemplo.
M(`        <input type="file" id="archivo" accept=".xlsx,.xls,.csv" class="hidden">`, `        <div class="fila sta-plantilla" style="margin-top:10px;align-items:center"><span class="muted" style="flex:1;min-width:200px">¿Primera vez? Descarga la plantilla con las 8 columnas que pide la carga.</span><button class="btn sm" type="button" onclick="descargarPlantilla()">Descargar plantilla</button></div>
        <input type="file" id="archivo" accept=".xlsx,.xls,.csv" class="hidden">`);
// Pedidos de Edwin (25/11/2026, 2:45 p. m.): filtro por mes (arranca en el mes actual) junto a las fechas, y en
// Gestionados el cuadro «Cambios de estado» con quién hizo cada cambio (buscable por Numero Autorizacion).
M(`<label class="f">Gestión desde<input type="date" class="inp" id="grD" onchange="pintarGraficas()">`,
  `<label class="f">Mes<select class="inp" id="grMes" aria-label="Mes de gestión" onchange="elegirMes('gr')"></select></label>
        <label class="f">Gestión desde<input type="date" class="inp" id="grD" onchange="pintarGraficas()">`);
M(`<label class="f">Desde<input type="date" class="inp" id="gsD" onchange="pintarGestSup()">`,
  `<label class="f">Mes<select class="inp" id="gsMes" aria-label="Mes de gestión" onchange="elegirMes('gs')"></select></label>
        <label class="f">Desde<input type="date" class="inp" id="gsD" onchange="pintarGestSup()">`);
// Pedido de Edwin (23/12/2026): el buscador por N.º de autorización sale de la fila de los filtros y «Exportar a Excel», donde
// parecía parte de la descarga; va solo, justo encima de la lista (abajo, con gsInfo).
M('        <label class="f">Buscar<input class="inp" id="gsQ" placeholder="Numero Autorizacion" oninput="pintarGestSup()"></label>\n', '');
M(`      <div id="gsTabla"></div>`, `      <div id="gsTabla"></div>
      <div class="card sta-cambios" style="margin-top:16px">
        <h3>Cambios de estado</h3>
        <p class="muted" style="margin-top:0;font-size:12px">Lo que cambió «Actualizar estado» o la carga de la base, con quién lo hizo (no la asesora). Si buscas un caso arriba, aquí quedan solo sus cambios, de cualquier fecha.</p>
        <div id="gsCambios"></div>
      </div>`);
// Pedido de Edwin (25/11/2026): «Cargar base de datos» y «Actualizar estado» en dos cuadros lado a lado.
M(`      <div class="card">
        <h3>Cargar base de datos</h3>`, `      <div class="sta-cargas-dos">
      <div class="card sta-carga-base">
        <h3>Cargar base de datos</h3>`);
M(`        <div id="cargaMsg"></div>
      </div>`, `        <div id="cargaMsg"></div>
      </div>
      <div class="card sta-act-estado">
        <h3>Actualizar estado</h3>
        <p class="muted" style="margin-top:0">Excel con 2 columnas: <b>Numero Autorizacion</b> y <b>Estado</b>. Cambia el estado de los casos que ya están en la base; los que no existan se reportan y no se crean. Solo <b>En proceso</b> y <b>Sin contacto</b> se gestionan: con otro estado, el caso sale de asignados, pendientes y sin asignar.</p>
        <div class="drop" id="dropEst" onclick="abrirArchivo('archivoEst')">
          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class="muted">.xlsx, .xls o .csv</span>
        </div>
        <div class="fila sta-plantilla" style="margin-top:10px;align-items:center"><span class="muted" style="flex:1;min-width:200px">Plantilla con las 2 columnas.</span><button class="btn sm" type="button" onclick="STAapp.descargarPlantillaEstado()">Descargar plantilla</button></div>
        <input type="file" id="archivoEst" accept=".xlsx,.xls,.csv" class="hidden" aria-label="Archivo para actualizar estado">
        <div id="estadoMsg"></div>
      </div>
      </div>`);
M('<input class="inp" id="nuevaTipi" placeholder="Nueva tipificación"', '<input class="inp" id="nuevaTipi" aria-label="Nueva tipificación" placeholder="Nueva tipificación"');
// Pedido de Edwin (23/11/2026): «Regresar a disponibles» en Gestionados (por codificación o marcados).
M(`      <p class="muted" id="gsInfo" style="margin:0 0 10px"></p>`, `      <div class="card fila gs-regresar" style="padding:12px 16px">
        <label class="f">Regresar a disponibles por codificación<select class="inp" id="gsRegTi" onchange="pintarRegTiBtn()"></select></label>
        <label class="f">Servicio<select class="inp" id="gsRegServ" onchange="cambiarRegServ()"></select></label>
        <div class="f" style="min-width:200px"><span id="gsRegCupsLbl">Descripción CUPS</span><div class="ms" id="ms_regCups">
          <button type="button" class="inp ms-btn" id="gsRegCupsBtn" aria-labelledby="gsRegCupsLbl gsRegCupsVal" onclick="toggleRegCups()"><span id="gsRegCupsVal">Todas</span><span aria-hidden="true">▾</span></button>
          <div class="ms-pan hidden" id="gsRegCupsPan">
            <input class="inp" aria-label="Buscar descripción CUPS" placeholder="Buscar…" oninput="filtrarRegCups(this.value)">
            <div class="ms-list" id="gsRegCupsList"></div>
            <div class="ms-acc"><span><a href="#" onclick="todoRegCups(true);return false">Seleccionar todo</a> · <a href="#" onclick="todoRegCups(false);return false">Quitar todo</a></span><a href="#" onclick="cerrarRegCups();return false"><b>Listo</b></a></div>
          </div></div></div>
        <label class="f">Gestión desde<input type="date" class="inp" id="gsRegD" aria-label="Regresar: gestión desde" onchange="pintarRegTiOpciones()"></label>
        <label class="f">hasta<input type="date" class="inp" id="gsRegH" aria-label="Regresar: gestión hasta" onchange="pintarRegTiOpciones()"></label>
        <label class="f">Asignar a (opcional)<select class="inp" id="gsRegAse" onchange="pintarRegTiBtn()"></select></label>
        <button class="btn" style="align-self:flex-end" id="gsRegTiBtn" onclick="regresarPorTipi()" disabled>Regresar a disponibles</button>
        <span class="muted gs-reg-info" id="gsRegInfo" role="status" aria-live="polite" style="align-self:flex-end;font-size:13px"></span>
        <span style="flex:1"></span>
        <button class="btn" style="align-self:flex-end" id="gsRegSelBtn" onclick="regresarSel()" disabled>Regresar marcados (0)</button>
      </div>
      <p class="muted" style="margin:-4px 0 10px;font-size:12px">Los casos vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».</p>
      <div class="card gs-buscar" role="search">
        <label class="f" for="gsQ" id="gsQT">Buscar un caso por N.º de autorización</label>
        <div class="fila"><input class="inp" id="gsQ" aria-labelledby="gsQT" placeholder="Escribe o pega el número" autocomplete="off" aria-describedby="gsQAyuda" oninput="pintarGestSup()"><button type="button" class="btn sm hidden" id="gsQx" onclick="limpiarBusqueda()">Quitar búsqueda</button></div>
        <p class="muted" id="gsQAyuda">Lo encuentra en cualquier bandeja (disponibles, pendientes, gestionados o fuera de gestión) y de cualquier fecha. No cambia lo que se exporta a Excel.</p>
      </div>
      <p class="muted" id="gsInfo" role="status" aria-live="polite" style="margin:0 0 10px"></p>`);
markup = `<div class="sta-app">\n${markup.trim()}\n</div>`;

// ── Lógica ─────────────────────────────────────────────────────────────
const iScript = html.indexOf('<script>', html.indexOf('</script>'));
let js = html.slice(iScript + 8, html.lastIndexOf('</script>'));
const L = (a, b) => { js = una(js, a, b); };

// Reemplaza una función completa (de «function nombre(» o «async function nombre(» hasta antes de la
// siguiente línea de nivel superior que no sea «}»).
function funcion(nombre, nuevo) {
  const re = new RegExp('(^|\\n)(async )?function ' + nombre + '\\(');
  const m = re.exec(js);
  if (!m) throw new Error('no encontré la función ' + nombre);
  const ini = m.index + m[1].length;
  const lineas = js.slice(ini).split('\n');
  let fin = 1;
  while (fin < lineas.length && (lineas[fin] === '' || /^[\s}]/.test(lineas[fin]))) fin++;
  // las líneas en blanco del final quedan fuera
  while (fin > 1 && lineas[fin - 1] === '') fin--;
  const viejo = lineas.slice(0, fin).join('\n');
  if (/\n(async )?function /.test(viejo)) throw new Error('el bloque de ' + nombre + ' se comió otra función');
  js = js.slice(0, ini) + nuevo.trim() + js.slice(ini + viejo.length);
}

// 1) Almacenamiento: IndexedDB → API (estado del servidor; ids como texto, como en el HTML).
L(js.slice(js.indexOf('const DB = {'), js.indexOf('// relee antes de cada acción')),
  `/* Fase STA: lo que guardaba IndexedDB vive en el servidor (API /api/orlant/sta, server/orlant-sta.js). */
let VISTA = null, YO = null;
// 09/12/2026 (lentitud): el supervisor guarda el rev de su última lectura y después pide solo lo que cambió (casos que
// cambiaron, borrados y los que entraron); el servidor manda todo cuando no puede. Una acción ya no vuelve a descargar
// todos los casos, y el orden y el contenido quedan iguales que con el estado completo.
let REV = null, EPOCA = null;
function normCaso(c){ c._agente = c._agente==null ? null : String(c._agente); c._cargaId = c._cargaId==null ? null : String(c._cargaId); return c; }
async function cargarEstado(){
  const desde = (REV!=null && EPOCA && S && S.casos && VISTA==='supervisor') ? REV : null;
  let r = await API.estado(desde, desde===null ? null : EPOCA);
  if(r.parcial && (desde===null || REV===null || r.vista!==VISTA || r.epoca!==EPOCA || r.desde>REV)) r = await API.estado(null); // sin base para mezclar: todo
  if(r.parcial && r.rev<REV) return; // llegó después de una lectura más nueva: no se aplica
  VISTA = r.vista;
  const cfg = r.config || {};
  const casos = r.parcial ? S.casos : {};
  S = { agentes:(r.agentes||[]).map(a=>({id:String(a.id),nombre:a.nombre,activo:a.activo!==false})), tipis:(cfg.tipis||[]).slice(), efectivas:(cfg.efectivas||[]).slice(),
        columnas:(cfg.columnas||CAMPOS).slice(), casos, cargas:(r.cargas||[]).map(c=>Object.assign({},c,{id:String(c.id)})).reverse(), seq:1, festivos:(r.parcial ? S.festivos : r.festivos)||[] };
  if(r.parcial){
    const mover = new Set(r.mover||[]);
    for(const n of (r.borrados||[])) delete casos[n];
    for(const c of (r.casos||[])){ normCaso(c); if(mover.has(c._id)) delete casos[c._id]; casos[c._id]=c; }
  } else for(const c of (r.casos||[])){ normCaso(c); casos[c._id]=c; }
  REV = r.rev==null ? null : r.rev; EPOCA = r.epoca || null;
  S.puedeRetirar = VISTA==='supervisor' && r.puedeRetirar===true; // 16/12/2026: «Retirar autorizaciones», solo el administrador
  if(VISTA==='asesor' && r.yo){ YO=r.yo; S.agentes=[{id:String(r.yo.id),nombre:r.yo.nombre,activo:true}]; agenteActual=String(r.yo.id); }
  // STA14: gestiones del histórico que cuentan a nombre de esta asesora (el caso puede estar disponible o con otra).
  S.histCuenta = VISTA==='asesor' ? (r.histCuenta||[]).map((h,i)=>({_id:'h'+i,_virtual:true,_estado:'gestionado',_agente:agenteActual,'Numero Autorizacion':h.numero,_tipi:h.tipi||'',_fg:h.fg,_citas:h.citas||0})) : [];
}
// Cada acción guarda con su propia llamada a la API; esto solo vuelve a pintar con lo del servidor.
async function accion(fn, msgError){ try{ return await fn(); }catch(e){ toast((msgError||'No se pudo guardar')+': '+e.message); return null; } }
`);
L("async function refrescar(){ await cargarEstado(); }", "async function refrescar(){ try{ await cargarEstado(); }catch(e){ toast('No se pudo leer Gestión STA: '+e.message); } }");

// 2) Shadow DOM: todo lo que buscaba en document busca en ROOT.
L("const $ = id => document.getElementById(id);", "const $ = id => ROOT.getElementById(id);");
js = todas(js, 'document.querySelectorAll(', 'ROOT.querySelectorAll(');
js = todas(js, 'document.querySelector(', 'ROOT.querySelector(');
L('document.body.appendChild(box);', 'ROOT.querySelector(".sta-app").appendChild(box);');
L("document.addEventListener('click',e=>{ if(!e.target.closest('.ms')){", "ROOT.addEventListener('click',e=>{ if(!e.target.closest('.ms')){");
L("document.addEventListener('mousemove',e=>{", "ROOT.addEventListener('mousemove',e=>{");
{
  const m = js.match(/document\.(getElementById|querySelector|body)/g);
  if (m) throw new Error('quedó una referencia a document fuera del Shadow DOM: ' + m.join(' | '));
}

// 3) Navegación: sin pantalla de inicio ni «elegir agente»; la vista la da el servidor.
L("function mostrar(id){ ['inicio','vAgente','vSupervisor'].forEach(", "function mostrar(id){ ['vAgente','vSupervisor'].forEach(");
L("function salir(){ agenteActual=null; mostrar('inicio'); document.title=TITULO; }", 'function salir(){ CERRAR(); }');
funcion('irAgente', 'async function iniciar(){ await cargarEstado(); ROOT.querySelector(\'.sta-app\').classList.toggle(\'sta-cliente\', VISTA===\'cliente\'); if(VISTA===\'cliente\'){ mostrar(\'vSupervisor\'); tabSup(\'graficas\'); } else if(VISTA===\'supervisor\'){ mostrar(\'vSupervisor\'); tabSup(\'base\'); } else { mostrar(\'vAgente\'); abrirPanelAgente(); } }');
funcion('irSupervisor', '');
funcion('cambiarAgente', '');
funcion('elegirAgente', '');
L("function revisarRellamadas(){\n  if(!agenteActual || $('vAgente').classList.contains('hidden')) return;", "function revisarRellamadas(){\n  if(!ABIERTO() || !agenteActual || $('vAgente').classList.contains('hidden')) return;");

// 4) Carga de la base: el Excel se lee aquí con la lógica de Edwin; el servidor aplica la llave.
L(`  const faltan=CAMPOS.filter(c=>!mapa.some(m=>m[1]===c));
  await refrescar();`, `  const faltan=CAMPOS.filter(c=>!mapa.some(m=>m[1]===c));
  // Fase STA: filas leídas con las mismas reglas del HTML; la llave (Numero Autorizacion), los
  // repetidos y el cambio de Estado los aplica el servidor en una sola transacción.
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){
    const fila=filas[r]; if(!fila || fila.every(v=>v===''||v==null)) continue;
    const o={}; mapa.forEach(([i,c])=>{ let v=fila[i]; if(CAMPOS_FECHA.includes(c)) v=aFecha(v); else if(v instanceof Date) v=isoLocal(v); else v=typeof v==='string'?v.trim():v; o[c]=v; });
    objs.push(o);
  }
  box.innerHTML=\`<div class="msg warn">Guardando \${esc(file.name)} en la plataforma…</div>\`;
  let R; try{ R=await API.cargar(file, mapa.map(m=>m[1]), objs); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo guardar: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase();
  const nuevos=R.nuevos, dup=R.dup, actEst=R.actEst, sinNum=R.sinNum, cambios=R.cambios||{};
  box.innerHTML = \`<div class="msg ok">\${esc(R.mensaje)}.</div>\``);
L(js.slice(js.indexOf("  mapa.forEach(([,c])=>{ if(!S.columnas.includes(c)) S.columnas.push(c); });"), js.indexOf("  box.innerHTML = `<div class=\"msg ok\">Se cargaron <b>${nuevos}</b> casos nuevos.</div>`\n")), '');
L("  box.innerHTML = `<div class=\"msg ok\">Se cargaron <b>${nuevos}</b> casos nuevos.</div>`\n    + (dup?", "    + (dup?");
// Pedido 3 de Edwin (23/11/2026): una carga eliminada queda en el registro como «Eliminada» (sin botones).
L(`<td><button class="btn sm peligro" onclick="pedirBorrarCarga('\${c.id}')">Eliminar carga</button></td>`,
  `<td class="nw">\${c.eliminadaAt?\`<span class="tag sta-eliminada">Eliminada</span> <span class="muted" style="font-size:12px">\${verFecha(c.eliminadaAt,true)}\${c.eliminadaPor?' · '+esc(c.eliminadaPor):''}</span>\`:\`\${c.tieneArchivo?\`<button class="btn sm" onclick="descargarCarga('\${c.id}')">Descargar</button> \`:''}<button class="btn sm peligro" onclick="pedirBorrarCarga('\${c.id}')">Eliminar carga</button>\`}</td>`);
L(`\${S.cargas.slice().reverse().map(c=>\`<tr><td class="nw">`, `\${S.cargas.slice().reverse().map(c=>\`<tr\${c.eliminadaAt?' class="sta-fila-eliminada"':''}><td class="nw">`);
funcion('borrarCarga', `async function borrarCarga(id){
  const conservar = $('conservarGes') ? $('conservarGes').checked : false;
  const r = await accion(()=>API.borrarCarga(id, conservar), 'No se pudo eliminar');
  cerrarModal(); await refrescar(); pintarBase(); if(!r) return;
  $('cargaMsg').innerHTML=\`<div class="msg ok">Se eliminaron <b>\${r.eliminados}</b> casos de la carga.\${r.conservados?\` Se conservaron <b>\${r.conservados}</b> gestionados.\`:''}\${r.vuelvenARetirados?\` Reactivados que volvieron a quedar retirados: <b>\${r.vuelvenARetirados}</b>.\`:''}\${r.seQuedan?\` Reactivados que se quedan en la STA: <b>\${r.seQuedan}</b>.\`:''}</div>\`;
}
async function descargarCarga(id){ if(!await API.descargar(id)) toast('No se pudo descargar el archivo'); }
function descargarPlantilla(){
  if(typeof XLSX==='undefined'){ toast('No se pudo preparar el archivo de Excel'); return; }
  const ws=XLSX.utils.aoa_to_sheet([CAMPOS.slice()]); ws['!cols']=CAMPOS.map(c=>({wch:Math.max(14,c.length+2)}));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Base STA'); XLSX.writeFile(wb,'Plantilla_base_STA.xlsx');
}`);
funcion('descargarRespaldo', '');

// Pedido de Edwin (23/11/2026): Gestionados con casillas y «Regresar a disponibles». Misma tabla de
// Edwin (últimas 20, «Descargar todas»), más una columna de casillas y «marcar todos los mostrados».
funcion('pintarGestSup', `function pintarGestSup(){
  pintarCambios();
  const l=gestSupLista(), tot=Object.values(S.casos).filter(c=>c._estado==='gestionado').length+gestHistCuenta().length;
  const max=20;
  const tis=[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi).map(c=>c._tipi)])];
  const vs=$('gsRegServ').value, servs=serviciosSTA(Object.values(S.casos).filter(c=>c._estado==='gestionado')); // Fase E5: por servicio
  $('gsRegServ').innerHTML='<option value="">Todos los servicios</option>'+servs.map(x=>\`<option value="\${esc(x)}">\${esc(x)}</option>\`).join(''); $('gsRegServ').value=servs.includes(vs)?vs:'';
  // Fase E13 (usuario, 03/12/2026): asesor opcional, solo los ASESOR ACTIVOS de ORLANT.
  const va=$('gsRegAse').value, act=S.agentes.filter(a=>a.activo!==false);
  $('gsRegAse').innerHTML='<option value="">Nadie: quedan disponibles</option>'+act.map(a=>\`<option value="\${esc(a.id)}">\${esc(a.nombre)}</option>\`).join(''); $('gsRegAse').value=act.some(a=>a.id===va)?va:'';
  pintarRegTiOpciones(tis);
  const vivos=new Set(l.map(c=>c._id)); [...selGest].forEach(id=>{ if(!vivos.has(id)) selGest.delete(id); });
  pintarRegSelBtn(); // Fase E13: «Asignar marcados a <asesor>» si se eligió uno
  if(pintarBuscados(max)) return;
  $('gsInfo').innerHTML = \`\${l.length.toLocaleString('es-CO')} gestiones\${l.length!==tot?\` (de \${tot.toLocaleString('es-CO')} en total)\`:''}\`
    + (l.length>max?\` · Se muestran las últimas \${max}. Para ver todas usa <b>Exportar a Excel</b>.\`:'');
  if(!l.length){ $('gsTabla').innerHTML='<div class="card vacio">No hay gestiones para mostrar.</div>'; return; }
  const vis=l.slice(0,max), marcables=vis.filter(c=>!c._virtual), todos=marcables.length>0&&marcables.every(c=>selGest.has(c._id));
  $('gsTabla').innerHTML=\`<div class="tw"><table><thead><tr><th><input type="checkbox" aria-label="Marcar todos los mostrados" \${todos?'checked':''} onchange="marcarGestTodos(this.checked)"></th><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Servicio</th><th>Codificación</th><th>Citas</th><th>Agente</th></tr></thead><tbody>
    \${vis.map(c=>\`<tr><td><input type="checkbox" aria-label="Marcar \${esc(c['Numero Autorizacion'])}" \${selGest.has(c._id)?'checked':''}\${c._virtual?' disabled title="Gestión anterior de este caso: solo se puede regresar la actual"':''} onchange="marcarGest(\${jsArg(c._id)},this.checked)"></td><td class="nw">\${verFecha(c._fg)}</td><td class="nw">\${c._fg.slice(11,19)==='00:00:00'?'':c._fg.slice(11,19)}</td><td class="nw">\${esc(c['Numero Autorizacion'])}</td><td>\${esc(c['Servicio']||'')}</td><td><span class="tag \${S.efectivas.includes(c._tipi)?'v':''}">\${esc(c._tipi)}</span></td><td>\${c._citas||''}</td><td>\${esc(nombreAgente(c._agente))}</td></tr>\`).join('')}
  </tbody></table></div>\${l.length>max?\`<div class="fila" style="margin-top:10px"><span class="muted">Mostrando las últimas \${max} de \${l.length.toLocaleString('es-CO')}.</span><button class="btn pri sm" onclick="exportarGestionados()">Descargar todas (Excel)</button></div>\`:''}\`;
}
// Pedido de Edwin (23/12/2026): con algo escrito en el buscador, la lista muestra los casos con ese número en CUALQUIER bandeja y
// de cualquier fecha (primero el número exacto), dónde está cada uno y el botón para regresarlo a disponibles.
function buscadosSup(){
  const q=$('gsQ').value.trim().toLowerCase(); if(!q) return null;
  const parecido=c=>{ const n=String(c['Numero Autorizacion']).toLowerCase(); return n===q?3:n.startsWith(q)?2:n.includes(q)?1:0; };
  return Object.values(S.casos).map(c=>[parecido(c),c]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
}
function bandejaDe(c){
  const de=c._agente?' · '+nombreAgente(c._agente):'';
  if(c._estado==='gestionado') return (c._rell&&c._rell.estado==='pendiente'?'Volver a llamar':'Gestionado')+de;
  return c._estado==='fuera'?'Fuera de gestión':c._agente?'Pendiente'+de:'Disponible';
}
function pintarBuscados(max){
  const l=buscadosSup(); $('gsQx').classList.toggle('hidden',!l); if(!l) return false;
  const q=$('gsQ').value.trim(), n=l.length;
  $('gsInfo').textContent=n?\`\${n.toLocaleString('es-CO')} \${n===1?'caso':'casos'} con «\${q}» en todas las bandejas\${n>max?\`. Se muestran \${max}: escribe más números para acotar\`:''}\`:'';
  if(!n){ $('gsTabla').innerHTML='<div class="card vacio">No hay ningún caso con ese número. Revisa que esté bien escrito; los casos retirados no aparecen.</div>'; return true; }
  $('gsTabla').innerHTML=\`<div class="tw"><table><thead><tr><th>Numero Autorizacion</th><th>Dónde está</th><th>Regresar</th><th>Última codificación</th><th>Servicio</th><th>Descripcion Cups</th><th>Estado</th></tr></thead><tbody>
    \${l.slice(0,max).map(c=>\`<tr><td class="nw"><b>\${esc(c['Numero Autorizacion'])}</b></td><td><span class="tag">\${esc(bandejaDe(c))}</span></td>
      <td>\${c._estado==='gestionado'||(c._estado==='pendiente'&&c._agente)?\`<button type="button" class="btn sm nw" aria-label="Regresar a disponibles el caso \${esc(c['Numero Autorizacion'])}" onclick="regresarUno(\${jsArg(c._id)})">Regresar a disponibles</button>\`:\`<span class="muted">\${c._estado==='fuera'?'No se gestiona con ese estado':'Ya está disponible'}</span>\`}</td>
      <td>\${ultimaCod(c)}</td><td>\${esc(c['Servicio']||'')}</td><td>\${esc(c['Descripcion Cups']||'')}</td><td>\${esc(c['Estado']||'')}</td></tr>\`).join('')}
  </tbody></table></div>\`;
  return true;
}
function limpiarBusqueda(){ $('gsQ').value=''; pintarGestSup(); $('gsQ').focus(); }
// Lo mismo que «Regresar marcados» (gestionado) o «Devolver a disponibles» (pendiente de una asesora), para ese caso.
async function regresarUno(id){
  const c=S.casos[id]; if(!c) return;
  const num=c['Numero Autorizacion'], pend=c._estado==='pendiente', fuera=!pend&&!gestionableSTA(c);
  const msg=pend?\`El caso \${num} está pendiente en la bandeja de \${nombreAgente(c._agente)}. ¿Devolverlo a disponibles?\`
    :fuera?\`El caso \${num} tiene el estado «\${c['Estado']}»: al regresarlo queda «Fuera de gestión», no en disponibles. Su gestión queda en «Gestiones anteriores». ¿Continuar?\`
    :\`¿Regresar a disponibles el caso \${num}? Vuelve a la bolsa libre para reasignarlo; su gestión queda en «Gestiones anteriores».\`;
  if(!await confirmar(msg,{titulo:'Regresar a disponibles',ok:'Regresar'})) return;
  const r=await accion(()=>pend?API.devolver(c._agente,[c._id]):API.regresar({numeros:[c._id]}),'No se pudo regresar');
  await refrescar(); pintarGestSup();
  if(r) toast(!(pend?r.devueltos:r.regresados)?'Ese caso ya había cambiado: mira dónde está ahora':fuera?\`El caso \${num} quedó «Fuera de gestión»\`:\`El caso \${num} ya está en disponibles\`);
}
const selGest=new Set();
// Fase STA16 (pedido de Edwin, 30/11): el botón dice qué codificación y cuántos casos regresa, y se actualiza al cambiarla.
// Fase E5 (Edwin, 02/12/2026): servicios de una lista de casos (columna Servicio de la base), ordenados.
function serviciosSTA(lista){ return [...new Set(lista.map(c=>String(c['Servicio']||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')); }
// Fase E5: gestionados con esa codificación y, si se eligió, de ese servicio.
// Fase E12 (Edwin, reunión 03/12/2026): y, si se eligió, solo los gestionados en un rango de FECHA DE GESTIÓN (cada lado
// opcional), para no regresar —y volver a llamar— a los que se gestionaron ayer.
function rangoRegresar(){ return {d:($('gsRegD')||{}).value||'', h:($('gsRegH')||{}).value||''}; }
function enRangoRegresar(c,rg){ if(!rg.d&&!rg.h) return true; const f=String(c._fg||'').slice(0,10); return !!f&&(!rg.d||f>=rg.d)&&(!rg.h||f<=rg.h); }
function rangoRegresarTxt(rg){ const f=x=>x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4);
  return rg.d&&rg.h? \`gestionados del \${f(rg.d)} al \${f(rg.h)}\` : rg.d? \`gestionados desde el \${f(rg.d)}\` : rg.h? \`gestionados hasta el \${f(rg.h)}\` : ''; }
// Fase E13 (usuario, 03/12/2026): y, si se eligieron, solo unas «Descripcion Cups» (regCups: null = todas).
function gestParaRegresar(t){ return gestRegresarBase(t,false); }
// t === null: cualquier codificación (para armar las opciones de CUPS); sinCups: sin aplicar el filtro de CUPS.
function gestRegresarBase(t,sinCups){ const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar();
  return Object.values(S.casos).filter(c=>c._estado==='gestionado'&&(t===null||c._tipi===t)&&(!sv||String(c['Servicio']||'').trim()===sv)&&enRangoRegresar(c,rg)&&(sinCups||!regCups||regCups.has(cupsSTA(c)))); }
function cupsSTA(c){ return String(c['Descripcion Cups']||'').trim(); }
// Fase E13: como el servidor (esGestionable): sin estado, «En proceso» o «Sin contacto» vuelven a la bolsa (o al asesor);
// con otro estado el caso queda «Fuera de gestión» y no se asigna a nadie.
function gestionableSTA(c){ const n=String(c['Estado']==null?'':c['Estado']).normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim().toLowerCase().replace(/\\s+/g,' '); return !n||n==='en proceso'||n==='sin contacto'; }
// Fase E13: asesor opcional (solo ASESOR activos de ORLANT); sin asesor, a disponibles como siempre.
function asesorRegresar(){ const id=($('gsRegAse')||{}).value||''; if(!id) return null; const a=S.agentes.find(x=>x.id===id&&x.activo!==false); return a?{id:a.id,nombre:a.nombre}:null; }
// Fase E13: «Descripción CUPS» con selección múltiple; sus opciones salen de los gestionados del servicio elegido (y de la
// codificación y las fechas), con su cantidad. Mismo aspecto que los filtros de «Asignar».
var regCups=null;
function opcionesRegCups(){ const m=new Map(); gestRegresarBase(($('gsRegTi')||{}).value||null,true).forEach(c=>{ const v=cupsSTA(c); m.set(v,(m.get(v)||0)+1); });
  if(regCups) regCups.forEach(v=>{ if(!m.has(v)) m.set(v,0); });
  return [...m.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'es')); }
function regCupsTexto(){ if(!regCups) return 'Todas'; if(!regCups.size) return 'Ninguna'; return regCups.size===1?([...regCups][0]||'(vacío)'):\`\${regCups.size} de \${opcionesRegCups().length}\`; }
function pintarRegCupsLista(){ const l=$('gsRegCupsList'); if(!l) return; const ops=opcionesRegCups();
  l.innerHTML=ops.length?ops.map(([v,n])=>\`<label data-v="\${esc(String(v).toLowerCase())}"><input type="checkbox" value="\${esc(v)}" \${!regCups||regCups.has(v)?'checked':''} onchange="marcarRegCups(this)"> <span>\${esc(v||'(vacío)')} <span class="muted">(\${n.toLocaleString('es-CO')})</span></span></label>\`).join(''):'<p class="muted" style="padding:6px">Sin opciones</p>'; }
function toggleRegCups(){ const p=$('gsRegCupsPan'); if(!p) return; if(p.classList.contains('hidden')){ pintarRegCupsLista(); const q=p.querySelector('input'); if(q) q.value=''; } p.classList.toggle('hidden'); }
function cerrarRegCups(){ const p=$('gsRegCupsPan'); if(p) p.classList.add('hidden'); }
function filtrarRegCups(q){ q=String(q||'').toLowerCase(); ROOT.querySelectorAll('#gsRegCupsList label').forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
function regCupsNormalizar(){ const t=opcionesRegCups().map(o=>o[0]); if(regCups&&regCups.size===t.length&&t.every(v=>regCups.has(v))) regCups=null; }
function marcarRegCups(el){ if(!regCups) regCups=new Set(opcionesRegCups().map(o=>o[0])); if(el.checked) regCups.add(el.value); else regCups.delete(el.value); regCupsNormalizar(); pintarRegTiOpciones(); }
function todoRegCups(on){ if(!regCups) regCups=new Set(opcionesRegCups().map(o=>o[0]));
  ROOT.querySelectorAll('#gsRegCupsList label').forEach(l=>{ if(l.style.display==='none') return; const cb=l.querySelector('input'); cb.checked=on; if(on) regCups.add(cb.value); else regCups.delete(cb.value); });
  regCupsNormalizar(); pintarRegTiOpciones(); }
// Fase E13: la lista de CUPS depende del servicio; al cambiarlo vuelve a «Todas».
function cambiarRegServ(){ regCups=null; pintarRegTiOpciones(); }
// Fase E13: el conteo antes de confirmar: «Se regresan N a disponibles» o «Se asignan N a <asesor>», con los filtros.
function textoRegresar(t,l,a){
  const sv=($('gsRegServ')||{}).value||'', rt=rangoRegresarTxt(rangoRegresar()), nf=x=>x.toLocaleString('es-CO');
  const tot=Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi===t).length;
  const fuera=l.filter(c=>!gestionableSTA(c)).length, n=l.length-fuera;
  const det=\`de \${nf(tot)} casos «\${t}»\${sv?\` del servicio «\${sv}»\`:''}\${regCups?\`, \${regCups.size===1?'1 descripción CUPS':nf(regCups.size)+' descripciones CUPS'}\`:''}\${rt?', '+rt:''}\`;
  return (a?\`Se asignan \${nf(n)} a \${a.nombre}\`:\`Se regresan \${nf(n)} a disponibles\`)+\` (\${det})\`+(fuera?\`; \${nf(fuera)} \${fuera===1?'queda':'quedan'} «Fuera de gestión» por su estado\`:'')+'.';
}
function resultadoRegresar(r){ return r.agente!==undefined? \`\${r.asignados} casos asignados a \${r.agente}\`+(r.regresados>r.asignados?\` (\${r.regresados-r.asignados} fuera de gestión)\`:'') : \`\${r.regresados} casos regresados a disponibles\`; }
function pintarRegSelBtn(){ const bs=$('gsRegSelBtn'); if(!bs) return; const a=asesorRegresar(); bs.disabled=!selGest.size; bs.textContent=\`\${a?'Asignar marcados a '+a.nombre:'Regresar marcados'} (\${selGest.size.toLocaleString('es-CO')})\`; }
// Fase E12: las cantidades del selector siguen al servicio y a las fechas elegidas.
function pintarRegTiOpciones(tis){
  tis=tis||[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi).map(c=>c._tipi)])];
  const vr=$('gsRegTi').value; $('gsRegTi').innerHTML='<option value="">Elige la codificación</option>'+tis.map(t=>{ const n=gestParaRegresar(t).length; return \`<option value="\${esc(t)}">\${esc(t)} (\${n.toLocaleString('es-CO')})</option>\`; }).join(''); $('gsRegTi').value=vr; pintarRegTiBtn();
}
function pintarRegTiBtn(){
  const b=$('gsRegTiBtn'); if(!b) return;
  const rg=rangoRegresar(), mal=!!(rg.d&&rg.h&&rg.d>rg.h), a=asesorRegresar(); // Fase E13: + asesor opcional
  const t=$('gsRegTi').value, sv=($('gsRegServ')||{}).value||'', l=t&&!mal?gestParaRegresar(t):[], n=l.length;
  const accionTxt=a?'Asignar a '+a.nombre:'Regresar a disponibles';
  b.textContent=t?\`\${accionTxt} (\${t}\${sv?' · '+sv:''} · \${n.toLocaleString('es-CO')})\`:accionTxt;
  b.disabled=!t||!n;
  const cv=$('gsRegCupsVal'); if(cv) cv.textContent=regCupsTexto(); // Fase E13
  pintarRegSelBtn();
  // Fase E12 + E13: antes de confirmar, cuántos se regresan (o se asignan al asesor elegido) y con qué filtros.
  const info=$('gsRegInfo'); if(!info) return;
  info.textContent= mal? 'La fecha «desde» es posterior a «hasta».' : !t? '' : textoRegresar(t,l,a);
}
function marcarGest(id,on){ if(on) selGest.add(id); else selGest.delete(id); pintarGestSup(); }
function marcarGestTodos(on){ gestSupLista().slice(0,20).filter(c=>!c._virtual).forEach(c=>{ if(on) selGest.add(c._id); else selGest.delete(c._id); }); pintarGestSup(); }
async function regresarPorTipi(){
  const t=$('gsRegTi').value; if(!t) return toast('Elige la codificación');
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), rt=rangoRegresarTxt(rg), a=asesorRegresar();
  if(rg.d&&rg.h&&rg.d>rg.h) return toast('La fecha «desde» es posterior a «hasta»');
  const l=gestParaRegresar(t); if(!l.length) return toast(sv||rt||regCups?'No hay gestionados con esa codificación y esos filtros':'No hay gestionados con esa codificación');
  // Fase E12: + fechas; Fase E13: + Descripción CUPS y asesor opcional
  const cuerpo=Object.assign({tipi:t},sv?{servicio:sv}:{},rg.d?{desde:rg.d}:{},rg.h?{hasta:rg.h}:{},regCups?{cups:[...regCups]}:{},a?{agenteId:a.id}:{});
  if(!await confirmar(textoRegresar(t,l,a)+(a?' Quedan pendientes en su bandeja; su gestión queda en «Gestiones anteriores».':' Vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».'),{titulo:a?'Asignar a '+a.nombre:'Regresar a disponibles',ok:a?'Asignar':'Regresar'})) return;
  const r=await accion(()=>API.regresar(cuerpo),'No se pudo regresar');
  await refrescar(); selGest.clear(); pintarGestSup(); if(r) toast(resultadoRegresar(r));
}
async function regresarSel(){
  const ids=[...selGest]; if(!ids.length) return toast('Marca al menos un caso');
  const a=asesorRegresar(); // Fase E13: el asesor elegido también vale para los marcados
  if(!await confirmar(a?\`¿Asignar a \${a.nombre} los \${ids.length} casos marcados? Quedan pendientes en su bandeja; su gestión queda en «Gestiones anteriores».\`:\`¿Regresar a disponibles los \${ids.length} casos marcados? Vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».\`,{titulo:a?'Asignar a '+a.nombre:'Regresar a disponibles',ok:a?'Asignar':'Regresar'})) return;
  const r=await accion(()=>API.regresar(a?{numeros:ids,agenteId:a.id}:{numeros:ids}),'No se pudo regresar');
  await refrescar(); selGest.clear(); pintarGestSup(); if(r) toast(resultadoRegresar(r));
}`);
funcion('restaurarRespaldo', '');
funcion('borrarTodo', '');

// 5) Asignación: las mismas reglas (los más antiguos por Fecha Ingreso Sta, con filtros); el servidor asigna.
const filtrosApi = "{entidad:F.ent?[...F.ent]:null,servicio:F.serv?[...F.serv]:null,cups:F.cups?[...F.cups]:null,ingD:F.ingD,ingH:F.ingH,autD:F.autD,autH:F.autH,expD:F.expD,expH:F.expH}";
funcion('ejecutarAsignacion', `async function ejecutarAsignacion(lista){
  if(!lista.length) return toast('No hay casos disponibles con esos filtros');
  const r = await accion(()=>API.asignar(agSel, lista.length, ${filtrosApi}), 'No se pudo asignar');
  await refrescar(); if(r) toast(\`\${r.asignados} casos asignados a \${nombreAgente(agSel)}\`); F.cant=''; pintarAsignar();
}`);
funcion('devolverSel', `async function devolverSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  if(!await confirmar(\`¿Devolver \${ids.length} casos de \${nombreAgente(ag)} a disponibles?\`,{titulo:'Devolver casos',ok:'Devolver'})) return;
  const r = await accion(()=>API.devolver(ag, ids), 'No se pudo devolver');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r) toast(\`\${r.devueltos} casos devueltos a disponibles\`); pintarAsignar();
}`);
funcion('pasarSel', `async function pasarSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  const dest=$('dest_'+ag).value; if(!dest) return toast('Elige el agente al que vas a pasar los casos');
  if(!await confirmar(\`¿Pasar \${ids.length} casos de \${nombreAgente(ag)} a \${nombreAgente(dest)}?\`,{titulo:'Pasar casos',ok:'Pasar'})) return;
  const r = await accion(()=>API.pasar(ag, dest, ids), 'No se pudo pasar');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; abiertos.add(dest); if(r) toast(\`\${r.pasados} casos pasados a \${nombreAgente(dest)}\`); pintarAsignar();
}`);
funcion('quitarPendientes', `async function quitarPendientes(){
  if(!await confirmar('Los casos pendientes (sin codificar) de este agente volverán a quedar sin asignar. ¿Continuar?')) return;
  const ids=pendDe(agSel).map(c=>c._id);
  const r = ids.length ? await accion(()=>API.devolver(agSel, ids), 'No se pudo devolver') : {devueltos:0};
  await refrescar(); if(r) toast(\`\${r.devueltos} casos devueltos\`); pintarAsignar();
}`);
funcion('crearAgente', '');
funcion('renombrarAgente', '');
funcion('eliminarAgente', '');
L(`      <div class="fila"><button class="btn sm" onclick="renombrarAgente()">Renombrar</button>
        <button class="btn sm peligro" onclick="eliminarAgente()">Eliminar</button></div>
`, '');
L("    : `<p class=\"muted\">Agrega el primer agente.</p>`;", "    : `<p class=\"muted\">No hay usuarios ASESOR activos de ORLANT.</p>`;");

// 6) Tipificaciones del líder: se calcula la lista nueva y se guarda entera.
const guardarTipis = "const c=await accion(()=>API.tipis(T,E)); await refrescar(); pintarTipis(); return c;";
funcion('marcarEfectiva', `async function marcarEfectiva(i,on){ const t=S.tipis[i], T=S.tipis.slice(), E=S.efectivas.filter(x=>x!==t); if(on) E.push(t);
  if(await (async()=>{ ${guardarTipis} })()) toast(on?\`"\${t}" cuenta como efectiva\`:\`"\${t}" ya no cuenta como efectiva\`); }`);
funcion('crearTipi', `async function crearTipi(){ const t=$('nuevaTipi').value.trim(); if(!t) return;
  if(S.tipis.some(x=>x.toLowerCase()===t.toLowerCase())) return toast('Ya existe'); const T=S.tipis.concat([t]), E=S.efectivas.slice();
  if(await (async()=>{ ${guardarTipis} })()) $('nuevaTipi').value=''; }`);
funcion('moverTipi', `async function moverTipi(i,d){ const T=S.tipis.slice(), E=S.efectivas.slice(); [T[i],T[i+d]]=[T[i+d],T[i]]; ${guardarTipis} }`);
funcion('borrarTipi', `async function borrarTipi(i){ const t=S.tipis[i];
  if(!await confirmar(\`¿Quitar "\${t}"? Las gestiones ya registradas la conservan.\`,{titulo:'Quitar tipificación',ok:'Quitar',peligro:true})) return;
  const T=S.tipis.filter(x=>x!==t), E=S.efectivas.filter(x=>x!==t); if(await (async()=>{ ${guardarTipis} })()) toast(\`"\${t}" quitada\`); }`);

// 7) Asesor: codificar y la alerta de «volver a llamar» van al servidor (que valida que el caso sea suyo).
L(`  await refrescar();
  const c=S.casos[id];
  const esRell = c && c._rell && c._rell.estado==='pendiente';
  if(!c || c._agente!==agenteActual || (c._estado!=='pendiente' && !esRell)){ cerrarModal(); pintarBandeja(); return toast('Este caso ya no está en tu bandeja'); }
  if(esRell){ c._prev=(c._prev||[]).concat([{tipi:c._tipi,obs:c._obs,fg:c._fg,citas:c._citas||0,rell:c._rell.cuando}]); c._rell.estado='hecha'; }
  c._estado='gestionado'; c._tipi=tipi; c._obs=obs; c._fg=ahora(); c._citas=citas;
  if(cuando) c._rell={cuando,estado:'pendiente',avisado:false};
  await guardar(); cerrarModal();`, `  try{ await API.codificar(id,{tipi,obs,citas,cuando}); }
  catch(e){ if(e.status===409){ cerrarModal(); await refrescar(); pintarBandeja(); } return toast(e.status===409?'Este caso ya no está en tu bandeja':'No se pudo guardar: '+e.message); }
  await refrescar(); cerrarModal();`);
L(`  const cerrar=async(acc)=>{ box.remove(); clearInterval(sonando); document.title=TITULO; await refrescar(); const x=S.casos[c._id]; if(!x||!x._rell) return;
    if(acc==='pos'){ const d=new Date(); d.setMinutes(d.getMinutes()+10); x._rell.cuando=isoLocal(d).slice(0,17)+'00'; x._rell.avisado=false; }
    else x._rell.avisado=true;
    await guardar(); pintarRellamadas();`, `  const cerrar=async(acc)=>{ box.remove(); clearInterval(sonando); document.title=TITULO;
    await accion(()=>API.rellamada(c._id, acc)); await refrescar(); pintarRellamadas();`);

// 8) Arranque: lo hace la plataforma (iniciar), no la página.
L('\n\ncargarEstado();\n', '\n');
{
  const m = js.match(/indexedDB|DB\.(leer|escribir)|await guardar\(\)|migrar\(\)|sessionStorage|\bguardar\(\)/);
  if (m) throw new Error('quedó algo del almacenamiento viejo: ' + m[0]);
}
js = js.replace(/font-weight:\s*(800|900)/g, 'font-weight:700');

// Sistema de diseño (Fase 144): nada de texto bajo 12 px y todo campo con nombre accesible (D13).
js = todas(js, 'font-size:11px', 'font-size:12px');
// Fase STA (prueba del 21/11): colores fijos de las gráficas -> variables del tema (en claro, los mismos de Edwin).
js = todas(js, 'fill="#f2f5f7"', 'style="fill:var(--sta-carril,#f2f5f7)"');
js = todas(js, 'fill:#003C50', 'fill:var(--sta-titulo,#003C50)');
js = todas(js, 'fill:#6b7c86', 'fill:var(--muted)');
js = todas(js, 'stroke="#fff" stroke-width="2"', 'style="stroke:var(--card)" stroke-width="2"');
M('<input class="inp" id="agBuscar" ', '<input class="inp" id="agBuscar" aria-label="Buscar en mi bandeja" ');
M('<input class="inp" id="agGestBuscar" ', '<input class="inp" id="agGestBuscar" aria-label="Buscar por número de autorización" ');
L('<input type="date" class="inp" id="codRellF">', '<input type="date" class="inp" id="codRellF" aria-label="Fecha para volver a llamar">');
L('<input type="time" class="inp" id="codRellH">', '<input type="time" class="inp" id="codRellH" aria-label="Hora para volver a llamar">');
L('<select class="inp" id="dest_${a.id}" ', '<select class="inp" id="dest_${a.id}" aria-label="Pasar a otro agente" ');
L('<input type="checkbox" ${todos?', '<input type="checkbox" aria-label="Seleccionar todos" ${todos?');
L('<input type="checkbox" ${sel.has(c._id)?', '<input type="checkbox" aria-label="Seleccionar ${esc(c[\'Numero Autorizacion\'])}" ${sel.has(c._id)?');
L('<input class="inp" placeholder="Buscar…" ', '<input class="inp" aria-label="Buscar opciones" placeholder="Buscar…" ');
L('<input class="inp" id="dlgIn" ', '<input class="inp" id="dlgIn" aria-label="${esc(titulo)}" ');

// 8b) Seguridad (revisión del 23/11): el número del caso viene del Excel que se sube. Dentro de un
// manejador en línea, esc() no basta: el navegador decodifica &#39; y la comilla rompe el string de JS.
// Se pasa como texto JSON (comillas y barras escapadas) y después se escapa para HTML: jsArg().
L("const esc = s => String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));",
  "const esc = s => String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nconst jsArg = v => esc(JSON.stringify(String(v??'')));");
js = todas(js, "'${esc(c._id)}'", '${jsArg(c._id)}', 1);
js = todas(js, "'${esc(id)}'", '${jsArg(id)}', 1);
{
  const m = js.match(/on(?:click|change|input|keydown)=\\?"[^"]*'\$\{esc\(/);
  if (m) throw new Error('quedó un valor con esc() dentro de un string de un manejador en línea: ' + m[0].slice(0, 80));
}

// 8c) Asignar, filtros Entidad / Servicio / Descripción CUPS (pendiente del 23/11: Isa vio en «Servicio»
// opciones como Audífonos que no correspondían). Causa: opciones() contaba TODOS los casos libres, sin
// los otros filtros puestos; con una Entidad elegida, «Servicio» seguía ofreciendo servicios que esa
// entidad no tiene (y sus conteos eran de toda la base), y al marcarlos no salía ningún caso.
// Ahora cada lista sale de los casos libres que pasan los DEMÁS filtros (los suyos no), como en un
// filtro en cascada; una opción ya marcada que se queda sin casos se sigue mostrando (con 0) para poder
// quitarla. msNormalizar compara los valores, no solo el tamaño.
L(`function filtrar(){
  const d=x=>x?x:null;
  return disponibles().filter(c=>{
    if(F.ent && !F.ent.has(c['Entidad']||'')) return false;
    if(F.serv && !F.serv.has(c['Servicio']||'')) return false;
    if(F.cups && !F.cups.has(c['Descripcion Cups']||'')) return false;`, `function filtrar(sin){ // sin: filtro de lista que no se aplica (para armar sus propias opciones)
  return disponibles().filter(c=>{
    if(sin!=='ent' && F.ent && !F.ent.has(c['Entidad']||'')) return false;
    if(sin!=='serv' && F.serv && !F.serv.has(c['Servicio']||'')) return false;
    if(sin!=='cups' && F.cups && !F.cups.has(c['Descripcion Cups']||'')) return false;`);
L(`function opciones(campo){ const m=new Map(); disponibles().forEach(c=>{ const v=c[campo]||''; m.set(v,(m.get(v)||0)+1); });`,
  `function opciones(campo){ const m=new Map(), k=Object.keys(MS_CAMPO).find(x=>MS_CAMPO[x]===campo);
  filtrar(k).forEach(c=>{ const v=c[campo]||''; m.set(v,(m.get(v)||0)+1); });
  if(k && F[k]) F[k].forEach(v=>{ if(!m.has(v)) m.set(v,0); });`);
L(`function msNormalizar(k){ if(F[k] && F[k].size===msTodos(k).length) F[k]=null; }`,
  `function msNormalizar(k){ const t=msTodos(k); if(F[k] && F[k].size===t.length && t.every(v=>F[k].has(v))) F[k]=null; }`);

// 8d) Pedidos de Edwin (llamada del 25/11/2026).
//   - Solo «En proceso» y «Sin contacto» se gestionan: un caso con otro Estado queda «Fuera de gestión»
//     (_estado 'fuera', server/orlant-sta.js) y no cuenta como sin asignar, pendiente ni asignado.
//   - «Actualizar estado»: un segundo cuadro junto a «Cargar base de datos» que recibe un Excel con
//     Numero Autorizacion y Estado; el servidor cambia el Estado de los casos existentes (los que no
//     existan se reportan y no se crean).
//   - «Agendas por asesor»: solo las asesoras con agendas o citas.
L("function disponibles(){ return Object.values(S.casos).filter(c=>!c._agente); }",
  "function disponibles(){ return Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'); }");
L("const sinAsig=v.filter(c=>!c._agente).length, pend=v.filter(c=>c._agente&&c._estado==='pendiente').length, gest=v.filter(c=>c._estado==='gestionado').length;\n  $('kpisBase').innerHTML = [['Total en base',v.length],['Sin asignar',sinAsig],['Asignados pendientes',pend],['Gestionados',gest]]",
  "const sinAsig=v.filter(c=>!c._agente&&c._estado==='pendiente').length, pend=v.filter(c=>c._agente&&c._estado==='pendiente').length, gest=v.filter(c=>c._estado==='gestionado').length, fuera=v.filter(c=>c._estado==='fuera').length;\n  $('kpisBase').innerHTML = [['Total en base',v.length],['Sin asignar',sinAsig],['Asignados pendientes',pend],['Gestionados',gest],['Fuera de gestión',fuera]]");
L("const sin=l.filter(c=>!c._agente).length, pen=", "const sin=l.filter(c=>!c._agente&&c._estado==='pendiente').length, pen=");
L("o['Estado gestión']=!c._agente?'Sin asignar':", "o['Estado gestión']=c._estado==='fuera'?'Fuera de gestión':!c._agente?'Sin asignar':");
L("libres=v.filter(c=>!c._agente).length, pendT=", "libres=v.filter(c=>!c._agente&&c._estado==='pendiente').length, pendT=");
L("<small>Órdenes libres</small><b>${Object.values(S.casos).filter(c=>!c._agente).length", "<small>Órdenes libres</small><b>${Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente').length");
L("['Sin asignar',fmt(todos.filter(c=>!c._agente).length)]", "['Sin asignar',fmt(todos.filter(c=>!c._agente&&c._estado==='pendiente').length)],['Fuera de gestión',fmt(todos.filter(c=>c._estado==='fuera').length)]");
L("const C_UNIV={'Gestionado':'#2a78d6','Pendiente':'#eda100','Sin asignar':'#c3ccd1'};", "const C_UNIV={'Gestionado':'#2a78d6','Pendiente':'#eda100','Sin asignar':'#c3ccd1','Fuera de gestión':'#7a6a8f'};");
L("const est=c=> c._estado==='gestionado'?'Gestionado':(c._agente?'Pendiente':'Sin asignar');\n  const SER = ['Gestionado','Pendiente','Sin asignar'].map(n=>({nombre:n,color:C_UNIV[n]}));\n  const parte = c=>['Gestionado','Pendiente','Sin asignar'].indexOf(est(c));",
  "const est=c=> c._estado==='gestionado'?'Gestionado':c._estado==='fuera'?'Fuera de gestión':(c._agente?'Pendiente':'Sin asignar');\n  const SER = ['Gestionado','Pendiente','Sin asignar','Fuera de gestión'].map(n=>({nombre:n,color:C_UNIV[n]}));\n  const parte = c=>['Gestionado','Pendiente','Sin asignar','Fuera de gestión'].indexOf(est(c));");
L("Las barras se dividen en gestionado, pendiente y sin asignar.", "Las barras se dividen en gestionado, pendiente, sin asignar y fuera de gestión (Estado distinto de «En proceso» o «Sin contacto»).");
L("  if(!ases.length) $('grAgAs').innerHTML=vacioG('No hay asesores.');\n  else { const rows=ases.map(a=>{",
  "  const asesAg=ases.filter(a=>{ const o=dat(a.id); return o.e>0||o.citas>0; }); // pedido de Edwin 25/11: solo con agendas o citas\n  if(!asesAg.length) $('grAgAs').innerHTML=vacioG(ases.length?'Ninguna asesora tiene agendas ni citas con estos filtros.':'No hay asesores.');\n  else { const rows=asesAg.map(a=>{");
L("$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });",
  "$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });\n"
  + "const dropEst=$('dropEst');\n"
  + "['dragenter','dragover'].forEach(e=>dropEst.addEventListener(e,ev=>{ev.preventDefault();dropEst.classList.add('on');}));\n"
  + "['dragleave','drop'].forEach(e=>dropEst.addEventListener(e,ev=>{ev.preventDefault();dropEst.classList.remove('on');}));\n"
  + "dropEst.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarEstados(f); });\n"
  + "$('archivoEst').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarEstados(f); e.target.value=''; });");
// La librería que lee Excel se pide al abrir la STA (orlant-sta.js). Con internet lento, un archivo elegido antes de que llegara decía «XLSX is not defined».
L("function leerArchivo(file){\n", `async function leerArchivo(file){
  if(typeof asegurarXLSX==='function'){ try{ await asegurarXLSX(); }catch(e){ throw new Error('no se pudo cargar el lector de Excel. Revisa la conexión e inténtalo de nuevo.'); } }
`);
L("function exportarExcel(){", `// Pedido de Edwin (25/11): «Actualizar estado». Lee Numero Autorizacion y Estado; el resto lo hace el servidor.
async function procesarEstados(file){
  const box=$('estadoMsg'); box.innerHTML=\`<div class="msg warn">Leyendo \${esc(file.name)}…</div>\`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo leer el archivo: \${esc(e.message)}</div>\`; return; }
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), iE=filas[hi].findIndex(h=>normHeader(h)==='estado');
  if(iE<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Estado</b> en el archivo.</div>'; return; }
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f || f.every(v=>v===''||v==null)) continue;
    const n=f[iN], e=f[iE]; objs.push({numero:typeof n==='number'?String(n):String(n??'').trim(), estado:String(e??'').trim()}); }
  if(!objs.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  box.innerHTML=\`<div class="msg warn">Actualizando \${objs.length.toLocaleString('es-CO')} estados…</div>\`;
  let R; try{ R=await API.estados(file.name, objs); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo actualizar: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase();
  const cambios=Object.entries(R.cambios||{});
  box.innerHTML=\`<div class="msg ok">\${esc(R.mensaje)}.</div>\`
    + (cambios.length?\`<div class="msg ok" style="font-size:13px">\${cambios.map(([k,n])=>\`\${esc(k)}: <b>\${n}</b>\`).join(' · ')}</div>\`:'')
    + (R.sinNum||R.sinEstado||R.repetidos?\`<div class="msg warn">\${[R.sinNum?R.sinNum+' sin número':'',R.sinEstado?R.sinEstado+' sin estado':'',R.repetidos?R.repetidos+' repetidas en el archivo (cuenta la primera)':''].filter(Boolean).join(' · ')}.</div>\`:'')
    + (R.noExisten?\`<div class="msg err"><b>\${R.noExisten.toLocaleString('es-CO')}</b> números de autorización no existen en la base y no se crearon:<br><span class="sta-no-existen">\${R.noExistenLista.map(esc).join(', ')}\${R.noExisten>R.noExistenLista.length?' …':''}</span></div>\`:'');
}
function descargarPlantillaEstado(){
  if(typeof XLSX==='undefined'){ toast('No se pudo preparar el archivo de Excel'); return; }
  const ws=XLSX.utils.aoa_to_sheet([['Numero Autorizacion','Estado']]); ws['!cols']=[{wch:22},{wch:18}];
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Actualizar estado'); XLSX.writeFile(wb,'Plantilla_actualizar_estado_STA.xlsx');
}
function exportarExcel(){`);

// 8e) Pedidos de Edwin (25/11/2026, 2:45 p. m.): «Mes» (arranca en el mes actual; llena Desde/Hasta) y trazabilidad.
L("function limpiarGr(){ ['grAg','grEnt','grServ','grD','grH'].forEach(id=>$(id).value=''); pintarGraficas(); }",
  "function limpiarGr(){ ['grAg','grEnt','grServ','grD','grH','grMes'].forEach(id=>$(id).value=''); pintarGraficas(); }");
L("function llenarSelects(){", `const NOMBRE_MES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function mesActualSta(){ return ahora().slice(0,7); }
function rangoMes(m){ const [y,mm]=m.split('-').map(Number); const fin=new Date(y,mm,0).getDate(); return [m+'-01', m+'-'+p2(fin)]; }
function mesesConGestion(){ const s=new Set([mesActualSta()]); Object.values(S.casos).forEach(c=>{ if(c._fg) s.add(c._fg.slice(0,7)); (c._prev||[]).forEach(g=>{ if(g&&g.fg) s.add(String(g.fg).slice(0,7)); }); }); return [...s].filter(m=>/^[0-9]{4}-[0-9]{2}$/.test(m)).sort().reverse(); }
const mesIniciado={};
function llenarMeses(pref){ const sel=$(pref+'Mes'); if(!sel) return; const v=mesIniciado[pref]?sel.value:mesActualSta();
  sel.innerHTML=mesesConGestion().map(m=>\`<option value="\${m}">\${NOMBRE_MES[Number(m.slice(5,7))-1]} \${m.slice(0,4)}</option>\`).join('')+'<option value="">Todos los meses</option>';
  sel.value=v; if(!mesIniciado[pref]){ mesIniciado[pref]=true; ponerRango(pref, v); } }
function ponerRango(pref, m){ const r=m?rangoMes(m):['','']; $(pref+'D').value=r[0]; $(pref+'H').value=r[1]; }
function elegirMes(pref){ ponerRango(pref, $(pref+'Mes').value); if(pref==='gr') pintarGraficas(); else pintarGestSup(); }
function llenarSelects(){
  llenarMeses('gr'); llenarMeses('gs');`);
// Cambios de estado: del historial de cada caso (server/orlant-sta.js, aplicarEstado), con quién lo hizo.
L("function gestSupLista(){", `function cambiosEstado(){
  const q=$('gsQ').value.trim().toLowerCase(), d=$('gsD').value, h=$('gsH').value, out=[];
  Object.values(S.casos).forEach(c=>(c._hist||[]).forEach(x=>{ if(!x||!x.fecha||!(x.origen==='actualizar'||x.origen==='carga')) return;
    const f=String(x.fecha).slice(0,10); if(q?!String(c['Numero Autorizacion']).toLowerCase().includes(q):(d&&f<d)||(h&&f>h)) return;
    out.push({c,x}); }));
  return out.sort((a,b)=>String(b.x.fecha).localeCompare(String(a.x.fecha)));
}
function pintarCambios(){
  const l=cambiosEstado(), max=50, box=$('gsCambios'); if(!box) return;
  if(!l.length){ box.innerHTML='<p class="muted" style="margin:0">No hay cambios de estado con estos filtros.</p>'; return; }
  box.innerHTML=\`<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Cambio</th><th>Efecto</th><th>Hecho por</th><th>Cómo</th></tr></thead><tbody>
    \${l.slice(0,max).map(({c,x})=>\`<tr><td class="nw">\${verFecha(x.fecha)}</td><td class="nw">\${String(x.fecha).slice(11,19)}</td><td class="nw">\${esc(c['Numero Autorizacion'])}</td><td>\${esc(x.de||'(vacío)')} → \${esc(x.a||'')}</td><td>\${x.sale?'Salió de la gestión'+(x.agente?' (era de '+esc(nombreAgente(String(x.agente)))+')':''):x.vuelve?'Volvió a disponibles':'—'}</td><td>\${esc(x.por||'—')}</td><td>\${x.origen==='actualizar'?'Actualizar estado':'Carga de la base'}</td></tr>\`).join('')}
  </tbody></table></div>\${l.length>max?\`<p class="muted" style="margin:8px 0 0;font-size:12px">Se muestran los \${max} más recientes de \${l.length.toLocaleString('es-CO')}. Usa el buscador o las fechas para acotar.</p>\`:''}\`;
}
function gestSupLista(){`);
// Pedido de Edwin (23/12/2026): lo que se exporta a Excel depende solo de los filtros, no del buscador.
funcion('gestSupLista', `function gestSupLista(){
  const ti=$('gsTi').value;
  return gestFiltradas($('gsAg').value,$('gsD').value,$('gsH').value).filter(c=>!ti||c._tipi===ti).sort((a,b)=>b._fg.localeCompare(a._fg));
}`);

// 8f) Pedido de Edwin (25/11/2026, 2:45 p. m.): histórico con gestión. Primero revisa (dryRun) y luego carga.
L("$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });",
  "$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });\n"
  + "// Pedido de Edwin (01/12/2026): sin el botón «Cargar histórico» (la ruta del servidor no cambia).");
L("function exportarExcel(){", `let histPendiente=null;
async function revisarHistorico(file){
  const box=$('histMsg'); histPendiente=null; box.innerHTML=\`<div class="msg warn">Leyendo \${esc(file.name)}…</div>\`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo leer el archivo: \${esc(e.message)}</div>\`; return; }
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  const enc=filas[hi].map(normHeader), col=(...ns)=>enc.findIndex(h=>ns.includes(h));
  const iC=col('codificacion'), iO=col('observacion'), iF=col('fecha gestion','fecha'), iA=col('asesor');
  const faltan=[[iC,'CODIFICACION'],[iF,'FECHA GESTION'],[iA,'ASESOR']].filter(([i])=>i<0).map(([,n])=>n);
  if(faltan.length){ box.innerHTML=\`<div class="msg err">Faltan columnas de la gestión: <b>\${faltan.join(', ')}</b>.</div>\`; return; }
  const base=CAMPOS.map(c=>[c,enc.indexOf(normHeader(c))]);
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f || f.every(v=>v===''||v==null)) continue;
    const o={}; base.forEach(([c,i])=>{ let v=i<0?'':f[i]; if(CAMPOS_FECHA.includes(c)) v=aFecha(v); else if(v instanceof Date) v=isoLocal(v); else v=typeof v==='string'?v.trim():v; o[c]=v; });
    const fg=aFecha(f[iF]); o.fechaGestion=fg?String(fg).slice(0,10):''; o.codificacion=String(f[iC]??'').trim(); o.observacion=iO<0?'':(f[iO] instanceof Date?isoLocal(f[iO]).slice(0,10):String(f[iO]??'').trim()); o.asesor=String(f[iA]??'').trim();
    objs.push(o); }
  if(!objs.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  box.innerHTML=\`<div class="msg warn">Revisando \${objs.length.toLocaleString('es-CO')} filas…</div>\`;
  let R; try{ R=await API.historico(file.name, objs, true); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  histPendiente={ nombre:file.name, objs };
  box.innerHTML=resumenHistorico(R)+(R.nuevos?\`<div class="fila" style="margin-top:8px"><button type="button" class="btn pri" onclick="STAapp.confirmarHistorico()">Cargar \${R.nuevos.toLocaleString('es-CO')} casos</button><button type="button" class="btn" onclick="STAapp.cancelarHistorico()">Cancelar</button></div>\`:'');
}
function resumenHistorico(R){
  const lista=(o)=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>\`\${esc(k)}: <b>\${n}</b>\`).join(' · ');
  return \`<div class="msg \${R.dryRun?'warn':'ok'}">\${esc(R.mensaje)}.</div>\`
    + (Object.keys(R.porEstado||{}).length?\`<div class="msg ok" style="font-size:13px">Por estado: \${lista(R.porEstado)}. Citas (Agenda InConexion = 1): <b>\${R.citas}</b>.</div>\`:'')
    + (R.sinAsesor?\`<div class="msg err">Asesoras sin usuario en la plataforma (no entran): \${lista(R.asesoresSinUsuario)}</div>\`:'')
    + (Object.keys(R.codificacionDesconocida||{}).length?\`<div class="msg warn">Codificaciones que no están en la lista: \${lista(R.codificacionDesconocida)}</div>\`:'')
    + (R.sinNum||R.sinFecha?\`<div class="msg warn">\${R.sinNum?R.sinNum+' sin número':''}\${R.sinNum&&R.sinFecha?' · ':''}\${R.sinFecha?R.sinFecha+' sin fecha de gestión':''}.</div>\`:'');
}
async function confirmarHistorico(){
  if(!histPendiente) return; const box=$('histMsg'), p=histPendiente; histPendiente=null;
  box.innerHTML=\`<div class="msg warn">Cargando \${esc(p.nombre)}…</div>\`;
  let R; try{ R=await API.historico(p.nombre, p.objs, false); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo cargar: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase(); box.innerHTML=resumenHistorico(R);
}
function cancelarHistorico(){ histPendiente=null; $('histMsg').innerHTML='<div class="msg warn">No se cargó nada.</div>'; }
function exportarExcel(){`);

// 8g) Ajuste del usuario (25/11) y regla de Edwin (22/12/2026): por cada caso y mes cuenta una gestión, la última. Las anteriores que
// cuentan las marca el servidor con `cuenta` (server/orlant-gestiones-mes.js) y aquí son gestiones «virtuales»: suman en las gráficas y en
// Gestionados, a nombre de su asesora y en su fecha, pero no se pueden marcar ni regresar (solo la actual del caso).
L("function gestFiltradas(ag,d,h){ return Object.values(S.casos).filter(c=>c._estado==='gestionado' && (!ag||c._agente===ag) && (!d||c._fg.slice(0,10)>=d) && (!h||c._fg.slice(0,10)<=h)); }",
  "function gestHistCuenta(){ const out=[]; for(const c of Object.values(S.casos)) (c._prev||[]).forEach((p,i)=>{ if(p&&p.cuenta&&p.fg) out.push(Object.assign({},c,{_id:c._id+'#h'+i,_virtual:true,_estado:'gestionado',_agente:p.agente==null?null:String(p.agente),_tipi:p.tipi||'',_obs:p.obs||'',_fg:p.fg,_citas:p.citas||0,_rell:null})); }); return out; }\n"
  + "function gestFiltradas(ag,d,h){ return Object.values(S.casos).filter(c=>c._estado==='gestionado').concat(gestHistCuenta()).filter(c=>(!ag||c._agente===ag) && (!d||c._fg.slice(0,10)>=d) && (!h||c._fg.slice(0,10)<=h)); }");

// 8h) STA14 (25/11): «Gestionados» y «Mi efectividad» de la asesora suman sus gestiones anteriores que cuentan.
L("const todos=Object.values(S.casos).filter(c=>c._agente===agenteActual && c._estado==='gestionado').sort(",
  "const todosMeses=Object.values(S.casos).filter(c=>c._agente===agenteActual && c._estado==='gestionado').concat(S.histCuenta||[]).sort(");

// 8h-bis) Pedido de Edwin (17/12/2026): en «Gestionados» de la asesora, filtro por mes que abre en el mes actual (antes mostraba
// todo junto). Filtra el contador, «Mi efectividad», «Mis codificaciones» y la lista; el buscador por número de autorización
// sigue buscando en todos los meses.
M('style="width:300px" oninput="pintarGestionados()">',
  'style="width:300px" oninput="pintarGestionados()">\n              <select class="inp" id="agGestMes" aria-label="Mes de las gestiones" onchange="pintarGestionados()" style="width:auto"></select>');
L("  $('cntGest').textContent=todos.length;\n",
  "  const mesG=llenarMesAg(todosMeses), todos=mesG?todosMeses.filter(c=>String(c._fg||'').slice(0,7)===mesG):todosMeses;\n  $('cntGest').textContent=todos.length;\n");
L("  if(!todos.length){ $('agGestTabla').innerHTML=`<div class=\"card vacio\">Aún no has codificado casos.</div>`; $('agGestInfo').textContent=''; return; }",
  "  if(!todosMeses.length||(!todos.length&&!($('agGestBuscar').value||'').trim())){ $('agGestTabla').innerHTML=`<div class=\"card vacio\">${todosMeses.length?'No tienes gestiones en este mes.':'Aún no has codificado casos.'}</div>`; $('agGestInfo').textContent=''; return; }");
L("const encontrados=q? todos.filter(", "const encontrados=q? todosMeses.filter(");
L("function pintarGestionados(){", `let mesAgIni=false;
function llenarMesAg(lista){ const sel=$('agGestMes'); if(!sel) return ''; const v=mesAgIni?sel.value:mesActualSta(); mesAgIni=true;
  const ms=new Set([mesActualSta()]); lista.forEach(c=>{ const m=String(c._fg||'').slice(0,7); if(/^[0-9]{4}-[0-9]{2}$/.test(m)) ms.add(m); });
  sel.innerHTML=[...ms].sort().reverse().map(m=>\`<option value="\${m}">\${NOMBRE_MES[Number(m.slice(5,7))-1]} \${m.slice(0,4)}</option>\`).join('')+'<option value="">Todos los meses</option>';
  sel.value=v; return sel.value; }
function pintarGestionados(){`);

// 8i) Pedidos de Edwin (reunión 26/11/2026), Gráficas (admin y cliente): agendas por entidad y por servicio; después de
// Codificación, gestiones por entidad y por servicio; números sobre barras, columnas, puntos y porciones; Codificación
// con TODAS las codificaciones (sin «Otros»). Solo visual: no cambia datos.
M('          <div class="card"><h3>Codificación general</h3><p class="nota">Distribución de todas las gestiones por tipificación</p><div id="grDona"></div></div>\n',
  '          <div class="card"><h3>Agendas por entidad</h3><p class="nota">Agendas de las gestiones efectivas, por entidad</p><div id="grAgEnt"></div></div>\n' +
  '          <div class="card"><h3>Agendas por servicio</h3><p class="nota">Agendas de las gestiones efectivas, por servicio</p><div id="grAgServ"></div></div>\n' +
  '          <div class="card"><h3>Codificación general</h3><p class="nota">Distribución de todas las gestiones por tipificación</p><div id="grDona"></div></div>\n' +
  '          <div class="card"><h3>Gestiones por entidad</h3><p class="nota">Casos codificados por entidad</p><div id="grGeEnt"></div></div>\n' +
  '          <div class="card"><h3>Gestiones por servicio</h3><p class="nota">Casos codificados por servicio</p><div id="grGeServ"></div></div>\n');
L("    a0=a1; });\n  return `<div class=\"dona\">", "    a0=a1; });\n  segs+=etiquetasDona(items,total,cx,cy,(R+r)/2);\n  return `<div class=\"dona\">");
L('function agrupar(lista,fn,max=7){', `// Pedido de Edwin (26/11): el número sobre cada porción. Solo donde cabe (≥ 4 % de la dona); el resto sigue en la leyenda.
function etiquetasDona(items,total,cx,cy,rad){
  if(!total) return ''; let a0=-Math.PI/2, g='';
  items.forEach(it=>{ const a=it.n/total*Math.PI*2, md=a0+a/2; a0+=a;
    if(items.length>1&&it.n/total<0.04) return;
    const x=items.length===1?cx:cx+rad*Math.cos(md), y=items.length===1?cy-rad:cy+rad*Math.sin(md);
    g+=\`<text x="\${x.toFixed(1)}" y="\${(y+4).toFixed(1)}" text-anchor="middle" class="val-dona" style="pointer-events:none">\${fmt(it.n)}</text>\`; });
  return g;
}
// Color de una codificación: las 8 primeras de la lista con su color de siempre; las demás, la paleta en orden (ya no «Otros»).
function colTipiN(t,k){ const i=S.tipis.indexOf(t); return i>=0&&i<8? PAL[i] : PAL[k%PAL.length]; }
// Barras por un campo de la base (Entidad, Servicio) de una lista de gestiones.
// conCitas (agendas): pedido de Edwin (27/11, Fase STA14): UN solo número por barra, el más alto entre casos agendados
// y citas (las citas, que suelen ser más), con la etiqueta «agendas»; el largo y el orden van por ese número.
function valAgendas(o){ return Math.max(o.n,o.citas); }
function filasCampoGest(lista,campo,conCitas){ const mp=new Map();
  lista.forEach(c=>{ const k=String(c[campo]||'').trim()||'(vacío)'; const o=mp.get(k)||{n:0,citas:0}; o.n++; o.citas+=(c._citas||0); mp.set(k,o); });
  const v=o=>conCitas?valAgendas(o):o.n;
  return [...mp.entries()].sort((x,y)=>v(y[1])-v(x[1])||x[0].localeCompare(y[0],'es')).map(([k,o])=>({label:k,vals:[v(o)],
    etq:conCitas?\`\${fmt(v(o))} agendas\`:fmt(o.n),
    tip:\`<b>\${esc(k)}</b><br>\${conCitas?\`Agendas: <b>\${fmt(v(o))}</b>\`:\`Gestiones: <b>\${fmt(o.n)}</b>\`}\`})); }
function agrupar(lista,fn,max=7){`);
L(`  const asesCon=ases.filter(a=>dat(a.id).g>0);`, `  // Pedido de Edwin (26/11): agendas y gestiones por entidad y por servicio (mismos filtros de arriba).
  const agen=gs.filter(esEf);
  [['grAgEnt','Entidad'],['grAgServ','Servicio']].forEach(([id,campo])=>{ $(id).innerHTML= agen.length? hbarSVG(id,filasCampoGest(agen,campo,true),[{nombre:'Agendas',color:G_AG}],{maxLabel:30}) : vacioG('No hay agendas con estos filtros.'); });
  [['grGeEnt','Entidad'],['grGeServ','Servicio']].forEach(([id,campo])=>{ $(id).innerHTML= gs.length? hbarSVG(id,filasCampoGest(gs,campo,false),[{nombre:'Gestiones',color:G_LIN}],{maxLabel:30}) : vacioG(); });

  const asesCon=ases.filter(a=>dat(a.id).g>0);`);
L(`    const cnt=agrupar(gs,c=>c._tipi,7);
    $('grDona').innerHTML=donaSVG(cnt.map(([t,n])=>({nombre:t,n,color:t==='Otros'?OTRO:colTipi(t)})),gs.length,'gestiones');`,
`    const cnt=agrupar(gs,c=>c._tipi,Infinity); // pedido de Edwin (26/11): TODAS las codificaciones, sin «Otros»
    $('grDona').innerHTML=donaSVG(cnt.map(([t,n],k)=>({nombre:t,n,color:colTipiN(t,k)})),gs.length,'gestiones');`);
L('if(tots[i]&&cats.length<=14) g+=`<text x="${cx}" y="${y(tots[i])-6}" text-anchor="middle" class="val">${fmt(tots[i])}</text>`;',
  'if(tots[i]&&(cats.length<=14||iw/cats.length>=30)) g+=`<text x="${cx}" y="${y(tots[i])-6}" text-anchor="middle" class="val">${fmt(tots[i])}</text>`;');
L("  if(series.length<=4&&cats.length) series.forEach(s=>{ const v=s.vals[s.vals.length-1]; g+=`<text x=\"${x(cats.length-1)+8}\" y=\"${y(v)-8}\" class=\"val\">${fmt(v)}</text>`; });",
  "  if(cats.length<=45&&iw/Math.max(1,cats.length)>=26) series.forEach((s,k)=>s.vals.forEach((v,i)=>{ if(series.length>2&&!v) return; g+=`<text x=\"${x(i)}\" y=\"${k%2?y(v)+16:y(v)-8}\" text-anchor=\"middle\" class=\"val\">${fmt(v)}</text>`; }));\n  else if(series.length<=4&&cats.length) series.forEach(s=>{ const v=s.vals[s.vals.length-1]; g+=`<text x=\"${x(cats.length-1)+8}\" y=\"${y(v)-8}\" class=\"val\">${fmt(v)}</text>`; });");
css = una(css, 'svg.ch text.val{fill:var(--txt);font-size:12px;font-weight:600}', 'svg.ch text.val{fill:var(--txt);font-size:12px;font-weight:600}\n.dona svg text.val-dona{fill:#fff;font-size:12px;font-weight:700;paint-order:stroke;stroke:rgba(0,0,0,.45);stroke-width:2.5px}');

// 8j) Pedido de Edwin (27/11, Fase STA14): fuera las tres gráficas del final de la Gestión STA («Por Fecha Ingreso
// Sta», «Por Fecha Autorización» y «Por Fecha Expiración»), en Gráficas (admin) y en la vista del cliente.
M('\n        <div class="card ancho"><h3>Por Fecha Ingreso Sta</h3><p class="nota">Casos según el día en que ingresaron al STA</p><div id="grIng"></div></div>', '');
M('\n        <div class="card"><h3>Por Fecha Autorización</h3><p class="nota">Casos por mes de autorización</p><div id="grAut"></div></div>', '');
M('\n        <div class="card"><h3>Por Fecha Expiración</h3><p class="nota">Casos por mes de expiración</p><div id="grExp"></div></div>', '');
L("  const ids=['grEnt2','grServ2','grEst','grCups','grIng','grAut','grExp'];", "  const ids=['grEnt2','grServ2','grEst','grCups'];");
L(`  // fecha ingreso por día
  const fi=U.map(c=>(c['Fecha Ingreso Sta']||'').slice(0,10)).filter(Boolean).sort();
  if(!fi.length) $('grIng').innerHTML=vacioG('Sin fechas de ingreso.');
  else { const dI=[...new Set(fi)];
    const ser=SER.map((s,k)=>({...s,vals:dI.map(x=>U.filter(c=>(c['Fecha Ingreso Sta']||'').startsWith(x)&&parte(c)===k).length)}));
    $('grIng').innerHTML = dI.length>20 ? lineaSVG('grIng',dI,ser)+leyenda(ser) : colSVG('grIng',dI,ser,{fmtX:dm})+leyenda(ser); }
  const porMes=(campo,id)=>{ const ms=[...new Set(U.map(c=>(c[campo]||'').slice(0,7)).filter(Boolean))].sort();
    if(!ms.length){ $(id).innerHTML=vacioG('Sin fechas.'); return; }
    const ser=SER.map((s,k)=>({...s,vals:ms.map(m=>U.filter(c=>(c[campo]||'').startsWith(m)&&parte(c)===k).length)}));
    $(id).innerHTML=colSVG(id,ms,ser)+leyenda(ser); };
  porMes('Fecha Autorizacion','grAut'); porMes('Fecha Expiracion','grExp');
`, '');

// Recuadros de arriba (pedido de Edwin, 27/11): fuera «Agendas (efectivas)» y «Fuera de gestión»; el de citas se llama «Agendas».
L("[['Gestionados',fmt(gs.length)],['Agendas (efectivas)',fmt(nEf)],['Citas agendadas',fmt(citas)],", "[['Gestionados',fmt(gs.length)],['Agendas',fmt(citas)],");
L(",['Fuera de gestión',fmt(todos.filter(c=>c._estado==='fuera').length)]]", "]");

// 8k) Pedido de Edwin (27/11, Fase STA15): «Agendas por asesor» como por entidad y por servicio (un solo número,
// «N agendas», con el valor de citas: valAgendas; largo y orden por ese número; sin «citas») y «Gestiones por día» solo
// con la línea de Gestiones (sin la de Citas ni su leyenda).
M('<p class="nota">Casos agendados por cada asesor y citas que dio</p>', '<p class="nota">Agendas de cada asesor</p>');
M('<p class="nota">Casos codificados y citas dadas cada día hábil</p>', '<p class="nota">Casos codificados cada día hábil</p>');
L("vacioG(ases.length?'Ninguna asesora tiene agendas ni citas con estos filtros.':'No hay asesores.')", "vacioG(ases.length?'Ninguna asesora tiene agendas con estos filtros.':'No hay asesores.')");
L("  else { const rows=asesAg.map(a=>{ const o=dat(a.id); return {label:a.nombre,vals:[o.e],etq:`${fmt(o.e)} agendas · ${fmt(o.citas)} citas`,\n      tip:`<b>${esc(a.nombre)}</b><br>Agendas: <b>${fmt(o.e)}</b><br>Citas: <b>${fmt(o.citas)}</b><br>Gestionados: ${fmt(o.g)}<br>Efectividad: ${pct(o.citas,o.g)} %`}; }).sort((x,y)=>y.vals[0]-x.vals[0]);",
  "  else { const rows=asesAg.map(a=>{ const o=dat(a.id), v=valAgendas({n:o.e,citas:o.citas}); return {label:a.nombre,vals:[v],etq:`${fmt(v)} agendas`,\n      tip:`<b>${esc(a.nombre)}</b><br>Agendas: <b>${fmt(v)}</b><br>Gestionados: ${fmt(o.g)}<br>Efectividad: ${pct(o.citas,o.g)} %`}; }).sort((x,y)=>y.vals[0]-x.vals[0]||x.label.localeCompare(y.label,'es'));");
L("    const serD=[{nombre:'Gestiones',color:G_LIN,vals:dias.map(x=>gs.filter(c=>c._fg.startsWith(x)).length)},{nombre:'Citas',color:'#eda100',vals:dias.map(x=>gs.filter(c=>c._fg.startsWith(x)).reduce((t,c)=>t+(c._citas||0),0))}];\n    $('grDia').innerHTML=lineaSVG('grDia',dias,serD)+leyenda(serD);",
  "    const serD=[{nombre:'Gestiones',color:G_LIN,vals:dias.map(x=>gs.filter(c=>c._fg.startsWith(x)).length)}];\n    $('grDia').innerHTML=lineaSVG('grDia',dias,serD);");

// 8l) Fase STA18 (pedido de Edwin, 30/11/2026): «Última codificación» y el ojo «Ver gestión» en la bandeja de la
// asesora, en «Casos pendientes por agente» y en Gestionados. El ojo abre el historial del caso (sta_gestiones, Fase
// STA17): cuántas veces se gestionó, días, horas, asesoras, codificaciones y observaciones, con un resumen tipo
// «4 × No contesta». El servidor manda en cada caso _ng (cuántas gestiones) y _ult (la última: codificación y fecha).
L('function misPendientes(){', `const OJO='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
function tagTipi(t){ return \`<span class="tag \${S.efectivas.includes(t)?'v':''}">\${esc(t)}</span>\`; }
function horaG(fg){ const h=String(fg||'').slice(11,19); return h==='00:00:00'?'':h; }
function botonOjo(c){ if(!c||!c._ng) return '';
  const id=String(c._id).replace(/#h\\d+$/,''), n=c._ng;
  return \`<button type="button" class="btn sm sta-ojo" title="Ver gestión" aria-label="Ver gestión del caso \${esc(c['Numero Autorizacion'])} (\${n} \${n===1?'gestión':'gestiones'})" onclick="verGestion(\${jsArg(id)})">\${OJO}<span>\${n}</span></button>\`; }
function ultimaCod(c){
  if(!c._ng||!c._ult) return '<span class="muted">—</span>';
  return \`<span class="sta-ult">\${tagTipi(c._ult.tipi)}<small class="muted nw">\${verFecha(c._ult.fg)}</small>\${botonOjo(c)}</span>\`;
}
async function verGestion(id){
  const c=S.casos[id], num=c?c['Numero Autorizacion']:id;
  let r; try{ r=await API.gestiones(id); }catch(e){ toast('No se pudo leer el historial: '+e.message); return; }
  const g=(r&&r.gestiones)||[], cnt={};
  g.forEach(x=>{ cnt[x.tipi]=(cnt[x.tipi]||0)+1; });
  const resumen=Object.entries(cnt).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')).map(([t,n])=>\`<span class="tag \${S.efectivas.includes(t)?'v':''}">\${n} × \${esc(t)}</span>\`).join(' ');
  $('modal').innerHTML=\`<div class="modal-bg" onclick="if(event.target===this)cerrarModal()"><div class="modal sta-historial" role="dialog" aria-modal="true" aria-label="Historial del caso \${esc(num)}">
    <header><h3>Historial del caso · \${esc(num)}</h3><button class="x" aria-label="Cerrar" onclick="cerrarModal()">×</button></header>
    <div class="bd">\${!g.length?'<p class="muted" style="margin:0">Este caso aún no tiene gestiones.</p>':\`
      <p class="sta-hist-res"><b>\${g.length}</b> \${g.length===1?'gestión':'gestiones'}: \${resumen}</p>
      <div class="tw"><table><thead><tr><th>#</th><th>Fecha</th><th>Hora</th><th>Asesora</th><th>Codificación</th><th>Citas</th><th>Observación</th></tr></thead><tbody>
      \${g.map((x,i)=>\`<tr><td>\${i+1}</td><td class="nw">\${verFecha(x.fg)}</td><td class="nw">\${horaG(x.fg)}</td><td>\${x.asesora?esc(x.asesora):'<span class="muted">sin dato</span>'}</td><td>\${tagTipi(x.tipi)}\${x.origen==='historico'?' <small class="muted">(histórico)</small>':''}</td><td>\${x.citas||''}</td><td>\${esc(x.obs||'')}</td></tr>\`).join('')}
      </tbody></table></div>\`}</div>
    <footer><button class="btn" onclick="cerrarModal()">Cerrar</button></footer>
  </div></div>\`;
  const x=ROOT.querySelector('.sta-historial .x'); if(x) x.focus();
}
function misPendientes(){`);
// Bandeja de la asesora: la columna va junto a «Codificar», para verla sin desplazar la tabla.
L("<thead><tr><th></th>${S.columnas.map(c=>`<th>${esc(c)}</th>`).join('')}<th>Asignado</th>",
  "<thead><tr><th></th><th>Última codificación</th>${S.columnas.map(c=>`<th>${esc(c)}</th>`).join('')}<th>Asignado</th>");
L('Codificar</button></td>\n', 'Codificar</button></td><td>${ultimaCod(c)}</td>\n');
// Casos pendientes por agente (supervisor).
L('<th>Numero Autorizacion</th><th>Entidad</th><th>Servicio</th><th>Descripcion Cups</th><th>Fecha Ingreso Sta</th><th>Asignado</th>',
  '<th>Numero Autorizacion</th><th>Última codificación</th><th>Entidad</th><th>Servicio</th><th>Descripcion Cups</th><th>Fecha Ingreso Sta</th><th>Asignado</th>');
L("<td class=\"nw\">${esc(c['Numero Autorizacion'])}</td><td>${esc(c['Entidad'])}</td><td>${esc(c['Servicio'])}</td>",
  "<td class=\"nw\">${esc(c['Numero Autorizacion'])}</td><td>${ultimaCod(c)}</td><td>${esc(c['Entidad'])}</td><td>${esc(c['Servicio'])}</td>");
// Gestionados (supervisor): la fila ya trae su codificación; el ojo abre todo el historial del caso.
L('<th>Codificación</th><th>Citas</th><th>Agente</th></tr></thead>', '<th>Codificación</th><th>Citas</th><th>Agente</th><th>Ver gestión</th></tr></thead>');
L("<td>${esc(nombreAgente(c._agente))}</td></tr>`).join('')}", "<td>${esc(nombreAgente(c._agente))}</td><td>${botonOjo(c)}</td></tr>`).join('')}");
css = una(css, '@media(max-width:820px){.sta-cargas-dos{grid-template-columns:minmax(0,1fr)}}', `@media(max-width:820px){.sta-cargas-dos{grid-template-columns:minmax(0,1fr)}}
/* Fase STA18 (pedido de Edwin, 30/11/2026): «Última codificación» y el ojo «Ver gestión». */
.sta-ult{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.btn.sta-ojo{display:inline-flex;align-items:center;gap:4px;min-height:28px;padding:3px 8px}
.btn.sta-ojo svg{flex:0 0 auto}
.sta-historial{max-width:880px}
.sta-hist-res{margin:0 0 10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
/* Pedido de Edwin (23/12/2026): el buscador de un caso, solo, encima de la lista de gestiones. */
.gs-buscar{padding:14px 16px}
.gs-buscar label.f{margin-bottom:6px;color:var(--txt);font-size:14px;font-weight:700}
.gs-buscar .inp{flex:1 1 220px;max-width:420px}
.gs-buscar p{margin:8px 0 0;font-size:12px}
#gsTabla .btn,#gsTabla .tag{white-space:nowrap}
.sta-ult small{font-size:12px}
/* En el celular, un desplegable no ensancha la página y las filas de la lista no se estiran (la tabla se desliza en su caja). */
.fila>.f{min-width:0;max-width:100%}
.fila>.f .inp{max-width:100%}
@media(max-width:820px){#gsTabla table{min-width:1200px}}`);

// 8m) Fase STA19 (pedido de Edwin, 30/11/2026): el historial al final de cada fila en el Excel de Gestionados y en el
// de «Descargar» (Historial de cargas): «Total gestiones» y, por cada gestión en orden, fecha, codificación, asesora y
// hora. Viene de sta_gestiones (GET /orlant/sta/gestiones, solo el gestor). El archivo original de la carga no cambia
// en el servidor: se le agregan las columnas al descargarlo; si no se puede leer, se descarga como antes.
L("function exportarGestionados(){\n  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');\n  const ws=XLSX.utils.json_to_sheet(l.map(c=>({",
  `async function historialPorCaso(){
  let r; try{ r=await API.gestionesTodas(); }catch(e){ toast('No se pudo leer el historial de gestiones: '+e.message); return null; }
  const m=new Map(); ((r&&r.gestiones)||[]).forEach(g=>{ const k=normClave(g.numero); if(!m.has(k)) m.set(k,[]); m.get(k).push(g); });
  return m;
}
function colsHistorial(max){ const h=['Total gestiones']; for(let i=1;i<=max;i++) h.push(\`Gestión \${i} · Fecha\`,\`Gestión \${i} · Codificación\`,\`Gestión \${i} · Asesora\`,\`Gestión \${i} · Hora\`); return h; }
function celdasHistorial(gs,max){ const out=[gs.length]; for(let i=0;i<max;i++){ const g=gs[i]; out.push(g?verFecha(g.fg):'', g?g.tipi:'', g?(g.asesora||'sin dato'):'', g?horaG(g.fg):''); } return out; }
function maxHistorial(hist){ return hist.reduce((m,x)=>Math.max(m,x.length),10); } // Pedido de Edwin (01/12/2026): la trazabilidad llega a 10 gestiones (más si un caso tiene más)
function hojaConHistorial(objs,hist){
  const max=maxHistorial(hist), cols=colsHistorial(max), base=objs.length?Object.keys(objs[0]):[];
  const filas=objs.map((o,i)=>{ const c=celdasHistorial(hist[i]||[],max), r=Object.assign({},o); cols.forEach((k,j)=>{ r[k]=c[j]; }); return r; });
  return XLSX.utils.json_to_sheet(filas,{header:base.concat(cols)});
}
// Filas del Excel original (hoja 1, como arreglos) con el historial al final de cada fila con número de autorización.
function filasConHistorial(filas,H){
  const hi=filas.findIndex(r=>(r||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) return null;
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), ancho=filas[hi].length;
  const vacia=f=>!f||f.every(v=>v===''||v==null);
  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(normClave(f[iN]))||[]):[]);
  const max=maxHistorial(hist);
  return filas.map((f,r)=>{ const g=(f||[]).slice(); if(r<hi||(r>hi&&vacia(f))) return g; while(g.length<ancho) g.push('');
    return r===hi ? g.concat(colsHistorial(max)) : g.concat(celdasHistorial(hist[r],max)); });
}
async function exportarGestionados(){
  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');
  const H=await historialPorCaso(); if(!H) return;
  const ws=hojaConHistorial(l.map(c=>({`);
L("'Agente':nombreAgente(c._agente)})));\n  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Gestionados');",
  "'Agente':nombreAgente(c._agente)})), l.map(c=>H.get(normClave(c['Numero Autorizacion']))||[]));\n  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Gestionados');");
L("async function descargarCarga(id){ if(!await API.descargar(id)) toast('No se pudo descargar el archivo'); }",
  `async function descargarCarga(id){
  const a=await API.archivoCarga(id); if(!a){ toast('No se pudo descargar el archivo'); return; }
  // 16/12/2026: sin los casos retirados. Se piden en el momento (la pantalla pudo abrirse antes del retiro) y se buscan por
  // número: una base acumulada trae también los que entraron con otra carga.
  let ret; try{ ret=await numerosRetirados(); }catch(e){ toast('No se pudo descargar el archivo: '+e.message); return; }
  let quitadas=null; // filas retiradas que traía el archivo (null = no se pudo leer)
  const sinExt=String(a.nombre).replace(/\\.(xlsx|xlsm|xls|csv)$/i,'');
  try{
    const wb=XLSX.read(a.datos,{type:'array',cellDates:true}), hoja=wb.SheetNames[0];
    const todas=XLSX.utils.sheet_to_json(wb.Sheets[hoja],{header:1,defval:'',raw:true}), quedan=sinRetirados(todas,ret);
    quitadas=todas.length-quedan.length;
    const H=await historialPorCaso(); if(!H) throw new Error('sin historial');
    const filas=filasConHistorial(quedan,H);
    if(!filas) throw new Error('sin la columna Numero Autorizacion');
    wb.Sheets[hoja]=XLSX.utils.aoa_to_sheet(filas,{cellDates:true});
    XLSX.writeFile(wb,sinExt+' (con historial).xlsx');
  }catch(e){
    // Con casos retirados (o si no se sabe), nunca el original: los traería (16/12/2026).
    if(ret.size&&quitadas!==0){ toast('No se pudo preparar el archivo sin los casos retirados: '+e.message); return; }
    // Sin historial (archivo que no se pudo leer): se descarga el original, como antes.
    const u=URL.createObjectURL(new Blob([a.datos])), en=document.createElement('a'); en.href=u; en.download=a.nombre;
    document.body.appendChild(en); en.click(); en.remove(); setTimeout(()=>URL.revokeObjectURL(u),1000);
    toast('Se descargó el archivo original, sin el historial');
  }
}`);

// Fase E5 (Edwin, reunión 02/12/2026), en «Base»: (a) descargar todas las bases cargadas con filtro por fecha de
// carga (desde/hasta) y servicio, en el Historial de cargas; (b) en la tarjeta «Sin asignar», el listado de los casos
// disponibles con filtro por servicio y Exportar. Solo leen lo que ya está en el navegador (S.casos): no cambian nada.
M(`        <h3>Historial de cargas</h3>
        <div id="histCargas"></div>`, `        <h3>Historial de cargas</h3>
        <div class="fila sta-desc-bases" style="align-items:flex-end;margin:0 0 12px">
          <label class="f">Cargadas desde<input class="inp" type="date" id="dbDesde"></label>
          <label class="f">Hasta<input class="inp" type="date" id="dbHasta"></label>
          <label class="f">Servicio<select class="inp" id="dbServ"></select></label>
          <button class="btn pri" type="button" style="align-self:flex-end" onclick="descargarBases()">Descargar bases (Excel)</button>
        </div>
        <div id="histCargas"></div>`);
L("  $('histCargas').innerHTML = S.cargas.length", "  pintarExtrasBase(); // Fase E5\n  $('histCargas').innerHTML = S.cargas.length");
L('function exportarExcel(){', `// Fase E5: una fila de Excel por caso (las mismas columnas de «Exportar a Excel», más el archivo de su carga).
function filaExcelSTA(c){ const o={}; S.columnas.forEach(k=>o[k]=CAMPOS_FECHA.includes(k)?verFecha(c[k],k==='Fecha Ingreso Sta'):c[k]);
  o['Agente asignado']=c._agente?nombreAgente(c._agente):''; o['Fecha asignación']=verFecha(c._asignado,true);
  o['Estado gestión']=c._estado==='fuera'?'Fuera de gestión':!c._agente?'Sin asignar':(c._estado==='gestionado'?'Gestionado':'Pendiente');
  o['Tipificación']=c._tipi; o['Citas agendadas']=c._citas||''; o['Observación']=c._obs; o['Fecha gestión']=c._fg?verFecha(c._fg):''; o['Hora gestión']=c._fg?c._fg.slice(11,19):'';
  o['Fecha carga']=verFecha(c._carga,true); const cg=S.cargas.find(x=>x.id===c._cargaId); o['Archivo de carga']=cg?cg.archivo:''; return o; }
function nombreArchivoSTA(s){ return String(s).replace(/[^0-9A-Za-zÁÉÍÓÚÑáéíóúñ _.-]+/g,'-').slice(0,90)+'.xlsx'; }
function opcionesServicio(servs,sel){ return '<option value="">Todos los servicios</option>'+servs.map(x=>'<option value="'+esc(x)+'"'+(x===sel?' selected':'')+'>'+esc(x)+'</option>').join(''); }
function pintarExtrasBase(){
  const k=[...$('kpisBase').querySelectorAll('.kpi')].find(x=>(x.querySelector('small')||{}).textContent==='Sin asignar');
  if(k&&!k.querySelector('button')) k.insertAdjacentHTML('beforeend','<button class="btn sm" type="button" style="margin-top:8px" onclick="verSinAsignar()">Ver listado</button>');
  const sel=$('dbServ'); if(!sel) return; const v=sel.value, servs=serviciosSTA(Object.values(S.casos));
  sel.innerHTML=opcionesServicio(servs,servs.includes(v)?v:'');
}
function descargarBases(){
  const d=$('dbDesde').value, h=$('dbHasta').value, sv=$('dbServ').value;
  if(d&&h&&d>h) return toast('La fecha «Cargadas desde» no puede ser posterior a «Hasta»');
  const l=Object.values(S.casos).filter(c=>{ const f=String(c._carga||'').slice(0,10); return c._cargaId!=null&&(!d||f>=d)&&(!h||f<=h)&&(!sv||String(c['Servicio']||'').trim()===sv); });
  if(!l.length) return toast('No hay casos cargados con esos filtros');
  const ws=XLSX.utils.json_to_sheet(l.map(filaExcelSTA)), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Bases STA');
  XLSX.writeFile(wb,nombreArchivoSTA('Bases_STA_'+(d||'inicio')+'_a_'+(h||ahora().slice(0,10))+(sv?'_'+sv:'')));
  toast(l.length.toLocaleString('es-CO')+' casos descargados');
}
function sinAsignarLista(){ const sv=($('saServ')||{}).value||''; return Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'&&(!sv||String(c['Servicio']||'').trim()===sv)); }
function verSinAsignar(){
  const servs=serviciosSTA(Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'));
  $('modal').innerHTML='<div class="modal-bg" onclick="if(event.target===this)STAapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="saTit" style="width:min(1000px,100%)">'
    +'<header><h3 id="saTit">Casos sin asignar (disponibles)</h3><button class="x" type="button" aria-label="Cerrar" onclick="cerrarModal()">×</button></header>'
    +'<div class="bd"><div class="fila" style="align-items:flex-end;margin-bottom:10px">'
    +'<label class="f">Servicio<select class="inp" id="saServ" onchange="pintarSinAsignar()">'+opcionesServicio(servs,'')+'</select></label>'
    +'<span style="flex:1"></span><button class="btn pri" type="button" onclick="exportarSinAsignar()">Exportar (Excel)</button></div>'
    +'<p class="muted" id="saInfo" style="margin:0 0 8px"></p><div id="saTabla"></div></div></div></div>';
  pintarSinAsignar();
  const s=$('saServ'); if(s) s.focus();
}
function pintarSinAsignar(){
  const l=sinAsignarLista(), max=200, vis=l.slice(0,max);
  $('saInfo').textContent=l.length.toLocaleString('es-CO')+' casos sin asignar'+(l.length>max?' · se muestran los primeros '+max+'; «Exportar» descarga todos.':'');
  $('saTabla').innerHTML=l.length?'<div class="tw" style="max-height:420px"><table><thead><tr><th>Numero Autorizacion</th><th>Entidad</th><th>Servicio</th><th>Descripcion Cups</th><th>Estado</th><th>Fecha Ingreso Sta</th><th>Fecha Expiracion</th></tr></thead><tbody>'
    +vis.map(c=>'<tr><td class="nw">'+esc(c['Numero Autorizacion'])+'</td><td>'+esc(c['Entidad']||'')+'</td><td>'+esc(c['Servicio']||'')+'</td><td>'+esc(c['Descripcion Cups']||'')+'</td><td>'+esc(c['Estado']||'')+'</td><td class="nw">'+verFecha(c['Fecha Ingreso Sta'],true)+'</td><td class="nw">'+verFecha(c['Fecha Expiracion'])+'</td></tr>').join('')
    +'</tbody></table></div>':'<div class="card vacio">No hay casos sin asignar con ese filtro.</div>';
}
function exportarSinAsignar(){
  const l=sinAsignarLista(), sv=($('saServ')||{}).value||''; if(!l.length) return toast('No hay casos para exportar');
  const ws=XLSX.utils.json_to_sheet(l.map(filaExcelSTA)), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Sin asignar');
  XLSX.writeFile(wb,nombreArchivoSTA('Sin_asignar_STA_'+ahora().slice(0,10)+(sv?'_'+sv:'')));
}
function exportarExcel(){`);

// 8n) Fase E11 (pedido de Edwin, reunión 03/12/2026): en «Gestiones por día», cada día con su etiqueta (derechas, giradas o con desliz de
// lado si no caben) y sin pintar en 0 los días después de hoy (la línea se corta en hoy). Desde el 22/12/2026 (pedido de Edwin y Jairo) van
// solo los días hábiles, uno sin gestión en 0, con la regla de public/js/orlant-dias-habiles.js: lo de un sábado, un domingo o un festivo se
// suma al siguiente día hábil. Los festivos los manda el servidor (los de la Malla).
M('<p class="nota">Casos codificados cada día hábil</p><div id="grDia"></div>', '<p class="nota">Casos codificados cada día hábil</p><div id="grDia"></div><p class="nota sta-nota-dia">Lo gestionado en fin de semana o festivo se suma al siguiente día hábil.</p>');
// Fase E11b (visto en producción, 03/12): en `.gr-grid` (columnas 1fr) una tarjeta no se encogía por debajo del ancho de
// su gráfica; en el celular la tarjeta tomaba el ancho del SVG, no se activaba el desliz y la gráfica salía diminuta.
css = una(css, '.gr-grid .ancho{grid-column:1/-1}', '.gr-grid .ancho{grid-column:1/-1}\n.gr-grid>.card{min-width:0}\n.card .sta-nota-dia{margin:8px 0 0}');
L("function lineaSVG(id,cats,series,{fmtX=dm,tipX=d=>`${dm(d)}/${d.slice(0,4)}`}={}){\n  const W=anchoDe(id),H=250,L=44,R=30,T=16,B=30, iw=W-L-R, ih=H-T-B;\n  const max=nice(Math.max(1,...series.flatMap(s=>s.vals)));\n  const x=i=> L+(cats.length<2? iw/2 : i*iw/(cats.length-1)), y=v=> T+ih-v*ih/max;\n  let g='';\n  for(let k=0;k<=4;k++){ const v=max*k/4, yy=y(v); g+=`<line class=\"${k?'grid':'eje'}\" x1=\"${L}\" x2=\"${W-R}\" y1=\"${yy}\" y2=\"${yy}\"/><text x=\"${L-8}\" y=\"${yy+4}\" text-anchor=\"end\">${fmt(Math.round(v*10)/10)}</text>`; }\n  const paso=Math.max(1,Math.ceil(cats.length/Math.max(4,Math.floor(iw/70))));\n  cats.forEach((d,i)=>{ if(i%paso===0||i===cats.length-1) g+=`<text x=\"${x(i)}\" y=\"${H-10}\" text-anchor=\"middle\">${fmtX(d)}</text>`; });\n  series.forEach(s=>{ g+=`<polyline fill=\"none\" stroke=\"${s.color}\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" points=\"${s.vals.map((v,i)=>x(i)+','+y(v)).join(' ')}\"/>`; });\n  if(cats.length<=45) series.forEach(s=>s.vals.forEach((v,i)=>{ g+=`<circle cx=\"${x(i)}\" cy=\"${y(v)}\" r=\"4\" fill=\"${s.color}\" style=\"stroke:var(--card)\" stroke-width=\"2\"/>`; }));\n  const cw=cats.length<2? iw : iw/(cats.length-1);\n  cats.forEach((d,i)=>{ const tip=`<b>${tipX(d)}</b><br>`+series.map(s=>`<span style=\"color:${s.color}\">●</span> ${esc(s.nombre)}: <b>${fmt(s.vals[i])}</b>`).join('<br>');\n    g+=`<rect x=\"${x(i)-cw/2}\" y=\"${T}\" width=\"${cw}\" height=\"${ih}\" fill=\"transparent\" data-tip=\"${esc(tip)}\"/>`; });\n  if(cats.length<=45&&iw/Math.max(1,cats.length)>=26) series.forEach((s,k)=>s.vals.forEach((v,i)=>{ if(series.length>2&&!v) return; g+=`<text x=\"${x(i)}\" y=\"${k%2?y(v)+16:y(v)-8}\" text-anchor=\"middle\" class=\"val\">${fmt(v)}</text>`; }));\n  else if(series.length<=4&&cats.length) series.forEach(s=>{ const v=s.vals[s.vals.length-1]; g+=`<text x=\"${x(cats.length-1)+8}\" y=\"${y(v)-8}\" class=\"val\">${fmt(v)}</text>`; });\n  return `<svg class=\"ch\" width=\"${W}\" height=\"${H}\" viewBox=\"0 0 ${W} ${H}\">${g}</svg>`;\n}\n",
  "// Fase E11 (Edwin, reunión 03/12/2026): cada día con su etiqueta. Si no caben derechas, se giran; si ni giradas caben\n// (pantalla angosta), la gráfica se ensancha y la tarjeta se desliza de lado. Un valor null (día futuro) no se pinta:\n// la línea se corta en hoy en vez de caer a 0.\nconst LINEA_PX_RECTA=40, LINEA_PX_GIRADA=18;\nfunction lineaSVG(id,cats,series,{fmtX=dm,tipX=d=>`${dm(d)}/${d.slice(0,4)}`}={}){\n  const L=44,R=30,T=16, Wc=anchoDe(id), n=cats.length;\n  const giro= n>1 && (Wc-L-R)/(n-1) < LINEA_PX_RECTA;\n  const W= giro? Math.max(Wc, L+R+(n-1)*LINEA_PX_GIRADA) : Wc;\n  const B= giro? 58 : 30, H=220+T+B, iw=W-L-R, ih=H-T-B;\n  const hay=v=>v!==null&&v!==undefined;\n  const max=nice(Math.max(1,...series.flatMap(s=>s.vals.filter(hay))));\n  const x=i=> L+(n<2? iw/2 : i*iw/(n-1)), y=v=> T+ih-v*ih/max;\n  let g='';\n  for(let k=0;k<=4;k++){ const v=max*k/4, yy=y(v); g+=`<line class=\"${k?'grid':'eje'}\" x1=\"${L}\" x2=\"${W-R}\" y1=\"${yy}\" y2=\"${yy}\"/><text x=\"${L-8}\" y=\"${yy+4}\" text-anchor=\"end\">${fmt(Math.round(v*10)/10)}</text>`; }\n  cats.forEach((d,i)=>{ g+= giro\n    ? `<text x=\"${x(i)}\" y=\"${T+ih+14}\" text-anchor=\"end\" transform=\"rotate(-55 ${x(i)} ${T+ih+14})\">${fmtX(d)}</text>`\n    : `<text x=\"${x(i)}\" y=\"${H-10}\" text-anchor=\"middle\">${fmtX(d)}</text>`; });\n  series.forEach(s=>{ g+=`<polyline fill=\"none\" stroke=\"${s.color}\" stroke-width=\"2\" stroke-linejoin=\"round\" stroke-linecap=\"round\" points=\"${s.vals.map((v,i)=>hay(v)?x(i)+','+y(v):'').filter(Boolean).join(' ')}\"/>`; });\n  if(n<=45) series.forEach(s=>s.vals.forEach((v,i)=>{ if(hay(v)) g+=`<circle cx=\"${x(i)}\" cy=\"${y(v)}\" r=\"4\" fill=\"${s.color}\" style=\"stroke:var(--card)\" stroke-width=\"2\"/>`; }));\n  const cw=n<2? iw : iw/(n-1);\n  cats.forEach((d,i)=>{ if(!series.some(s=>hay(s.vals[i]))) return;\n    const tip=`<b>${tipX(d)}</b><br>`+series.map(s=>`<span style=\"color:${s.color}\">●</span> ${esc(s.nombre)}: <b>${fmt(s.vals[i])}</b>`).join('<br>');\n    g+=`<rect x=\"${x(i)-cw/2}\" y=\"${T}\" width=\"${cw}\" height=\"${ih}\" fill=\"transparent\" data-tip=\"${esc(tip)}\"/>`; });\n  if(cats.length<=45&&iw/Math.max(1,cats.length)>=26) series.forEach((s,k)=>s.vals.forEach((v,i)=>{ if(!hay(v)||(series.length>2&&!v)) return; g+=`<text x=\"${x(i)}\" y=\"${k%2?y(v)+16:y(v)-8}\" text-anchor=\"middle\" class=\"val\">${fmt(v)}</text>`; }));\n  else if(series.length<=4&&n) series.forEach(s=>{ let i=s.vals.length-1; while(i>0&&!hay(s.vals[i])) i--; if(!hay(s.vals[i])) return; g+=`<text x=\"${x(i)+8}\" y=\"${y(s.vals[i])-8}\" class=\"val\">${fmt(s.vals[i])}</text>`; });\n  const svg=`<svg class=\"ch\" width=\"${W}\" height=\"${H}\" viewBox=\"0 0 ${W} ${H}\"${W>Wc?' style=\"max-width:none\"':''}>${g}</svg>`;\n  return W>Wc? `<div class=\"sta-scroll-x\" style=\"overflow-x:auto\">${svg}</div>` : svg;\n}\n");
L("    const dias=diasHabiles(d||fechas[0],h||fechas[fechas.length-1]); fechas.forEach(f=>{ if(!dias.includes(f)) dias.push(f); }); dias.sort();\n    const serD=[{nombre:'Gestiones',color:G_LIN,vals:dias.map(x=>gs.filter(c=>c._fg.startsWith(x)).length)}];\n",
  "    const hoyD=ahora().slice(0,10); // Fase E11: los días después de hoy no se pintan en 0 (la línea se corta en hoy)\n    const H=diasHabilesGrafica(fechas,{desde:d||fechas[0],hasta:h||fechas[fechas.length-1],tope:h&&h<hoyD?h:hoyD,festivos:S.festivos}), dias=H.dias;\n    const serD=[{nombre:'Gestiones',color:G_LIN,vals:dias.map(x=>x>hoyD? null : fechas.filter(f=>H.de[f]===x).length)}];\n");

// 8o) Retirar autorizaciones (pedido de Edwin, 16/12/2026; server/orlant-sta.js → retirar). Tarjeta solo para el
// administrador completo (S.puedeRetirar, lo dice el servidor): Excel con «Numero Autorizacion», motivo y «conservar los
// gestionados»; primero «Revisar» (sin escribir) y solo después «Retirar», con confirmación. Los retiros hechos se listan
// con «Devolver» (los casos vuelven tal como estaban). El historial de cargas dice cuántos retirados tiene cada carga y
// «Descargar» quita esos números del Excel original (descargarCarga, arriba).
M(`      <div class="card">
        <h3>Historial de cargas</h3>`, `      <div class="card sta-retirar hidden" id="cardRetirar">
        <h3>Retirar autorizaciones</h3>
        <p class="muted" style="margin-top:0">Excel con la columna <b>Numero Autorizacion</b>. Los casos retirados salen de toda la plataforma (disponibles, bandejas de las asesoras, Gestionados, gráficas, tablero del cliente y descargas). Si una carga nueva trae alguno, ese caso se reactiva. No se borra nada: «Devolver» los regresa tal como estaban. Primero se revisa sin cambiar nada; antes de retirar se hace un respaldo completo de la base.</p>
        <div class="fila sta-retirar-opc" style="align-items:flex-end;margin-bottom:10px">
          <label class="f" style="flex:1;min-width:220px">Motivo<input class="inp" id="retMotivo" maxlength="300" placeholder="Por qué se retiran (queda en el registro)"></label>
          <label class="chk" style="align-self:flex-end"><input type="checkbox" id="retConservar" onchange="cancelarRetiro(true)"> Conservar los ya gestionados (con su codificación)</label>
        </div>
        <div class="drop" id="dropRet" onclick="abrirArchivo('archivoRet')">
          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class="muted">.xlsx, .xls o .csv · primero se revisa</span>
        </div>
        <input type="file" id="archivoRet" accept=".xlsx,.xls,.csv" class="hidden" aria-label="Archivo con las autorizaciones a retirar">
        <div id="retMsg" role="status" aria-live="polite"></div>
        <div id="retLista"></div>
      </div>
      <div class="card">
        <h3>Historial de cargas</h3>`);
L("  pintarExtrasBase(); // Fase E5\n", "  pintarExtrasBase(); // Fase E5\n  pintarRetirar(); // 16/12/2026\n");
L('<td>${casosDeCarga(c.id).length}</td>', '<td>${casosDeCarga(c.id).length}${c.retirados?` <small class="muted">(${c.retirados} retirados)</small>`:\'\'}</td>');
L("$('archivoEst').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarEstados(f); e.target.value=''; });",
  "$('archivoEst').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarEstados(f); e.target.value=''; });\n"
  + "const dropRet=$('dropRet'); // 16/12/2026: retirar autorizaciones\n"
  + "['dragenter','dragover'].forEach(e=>dropRet.addEventListener(e,ev=>{ev.preventDefault();dropRet.classList.add('on');}));\n"
  + "['dragleave','drop'].forEach(e=>dropRet.addEventListener(e,ev=>{ev.preventDefault();dropRet.classList.remove('on');}));\n"
  + "dropRet.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarRetiro(f); });\n"
  + "$('archivoRet').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarRetiro(f); e.target.value=''; });");
L('function exportarExcel(){', `// 16/12/2026 (pedido de Edwin): «Retirar autorizaciones», solo el administrador (S.puedeRetirar lo dice el servidor).
let retiroPendiente=null;
function pintarRetirar(){
  const card=$('cardRetirar'); if(!card) return;
  card.classList.toggle('hidden', !S.puedeRetirar);
  if(S.puedeRetirar) pintarRetiros();
}
async function pintarRetiros(){
  let r; try{ r=await API.retiros(); }catch(e){ $('retLista').innerHTML=\`<div class="msg err">No se pudo leer la lista de retiros: \${esc(e.message)}</div>\`; return; }
  const l=(r&&r.retiros)||[];
  $('retLista').innerHTML = l.length ? \`<h4 style="margin:14px 0 6px">Retiros hechos</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Motivo</th><th>Quién</th><th>Casos retirados</th><th></th></tr></thead><tbody>\${l.map(x=>\`<tr><td class="nw">\${verFecha(x.fecha,true)}</td><td>\${esc(x.archivo)}</td><td>\${esc(x.motivo)}</td><td>\${esc(x.por)}</td><td>\${(x.devueltoAt?x.retirados:x.actuales).toLocaleString('es-CO')}\${x.conservarGestionados?' <small class="muted">(gestionados conservados)</small>':''}\${!x.devueltoAt&&x.reactivados?\` <small class="muted">(\${x.reactivados.toLocaleString('es-CO')} reactivado\${x.reactivados===1?'':'s'} por una carga)</small>\`:''}</td><td class="nw">\${x.devueltoAt?\`<span class="tag">Devuelto</span> <span class="muted" style="font-size:12px">\${verFecha(x.devueltoAt,true)}\${x.devueltoPor?' · '+esc(x.devueltoPor):''}</span>\`:\`<button class="btn sm" type="button" onclick="devolverRetiro('\${x.id}')">Devolver</button>\`}</td></tr>\`).join('')}</tbody></table></div>\` : '';
}
function numerosDelExcel(filas){
  const hi=filas.findIndex(r=>(r||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) return null;
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), out=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f||f.every(v=>v===''||v==null)) continue; const n=f[iN]; out.push(typeof n==='number'?String(n):String(n??'').trim()); }
  return out;
}
async function procesarRetiro(file){
  const box=$('retMsg'); retiroPendiente=null; box.innerHTML=\`<div class="msg warn">Leyendo \${esc(file.name)}…</div>\`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo leer el archivo: \${esc(e.message)}</div>\`; return; }
  const numeros=numerosDelExcel(filas);
  if(!numeros){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  if(!numeros.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  const conservar=$('retConservar').checked;
  box.innerHTML=\`<div class="msg warn">Revisando \${numeros.length.toLocaleString('es-CO')} números (no se cambia nada)…</div>\`;
  let R; try{ R=await API.retirar(file.name, numeros, $('retMotivo').value, conservar, true); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  retiroPendiente=R.aRetirar?{ nombre:file.name, numeros, conservar }:null;
  box.innerHTML=resumenRetiro(R)+(R.aRetirar?\`<div class="fila" style="margin-top:8px"><button type="button" class="btn peligro" onclick="confirmarRetiro()">Retirar \${R.aRetirar.toLocaleString('es-CO')} casos</button><button type="button" class="btn" onclick="cancelarRetiro()">Cancelar</button></div>\`:'');
}
function resumenRetiro(R){
  const n=v=>Number(v||0).toLocaleString('es-CO'), p=R.porParte||{};
  const lista=o=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>\`\${esc(k)}: <b>\${n(v)}</b>\`).join(' · ');
  return \`<div class="msg \${R.dryRun?'warn':'ok'}">\${esc(R.mensaje)}.</div>\`
    + \`<div class="kpis sta-retirar-kpis">\${[['Sin asignar',p.sinAsignar],['Asignados pendientes',p.asignadoPendiente],['Gestionados',p.gestionado],['Fuera de gestión',p.fuera]].map(([a,b])=>\`<div class="kpi"><small>\${a}</small><b>\${n(b)}</b></div>\`).join('')}</div>\`
    + (R.gestiones||R.citas?\`<div class="msg warn" style="font-size:13px">\${n(R.gestiones)} gestiones de su historial dejan de verse (no se borran) y \${n(R.citas)} citas salen de las gráficas.</div>\`:'')
    + (R.rellamadasPendientes?\`<div class="msg warn" style="font-size:13px">\${n(R.rellamadasPendientes)} «volver a llamar» pendientes dejan de avisar.</div>\`:'')
    + (Object.keys(R.porAsesora||{}).length?\`<div class="msg warn" style="font-size:13px">Salen de la bandeja de: \${lista(R.porAsesora)}</div>\`:'')
    + (Object.keys(R.porCarga||{}).length?\`<div class="msg ok" style="font-size:13px">Por carga: \${lista(R.porCarga)}</div>\`:'')
    + (R.noExisten?\`<div class="msg err"><b>\${n(R.noExisten)}</b> números no existen en la base:<br><span class="sta-no-existen">\${(R.noExistenLista||[]).map(esc).join(', ')}\${R.noExisten>(R.noExistenLista||[]).length?' …':''}</span></div>\`:'')
    + (R.sinNum||R.repetidos?\`<div class="msg warn">\${[R.sinNum?n(R.sinNum)+' sin número':'',R.repetidos?n(R.repetidos)+' repetidos en el archivo (cuenta uno)':''].filter(Boolean).join(' · ')}.</div>\`:'');
}
async function confirmarRetiro(){
  if(!retiroPendiente) return;
  const p=retiroPendiente, box=$('retMsg'), motivo=$('retMotivo').value.trim();
  if(p.conservar!==$('retConservar').checked){ cancelarRetiro(true); return; }
  if(!motivo){ toast('Escribe el motivo del retiro'); $('retMotivo').focus(); return; }
  if(!await confirmar('¿Retirar estos casos de la STA? Salen de toda la plataforma; si una carga nueva trae alguno, se reactiva. Antes se hace un respaldo completo de la base, y «Devolver» los regresa tal como estaban.',{titulo:'Retirar autorizaciones',ok:'Retirar',peligro:true})) return;
  retiroPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y retirando…</div>';
  let R; try{ R=await API.retirar(p.nombre, p.numeros, motivo, p.conservar, false); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo retirar: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenRetiro(R)+(R.respaldo?\`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes del retiro: \${esc(R.respaldo)}</div>\`:'');
}
function cancelarRetiro(cambio){
  if(cambio&&!retiroPendiente) return;
  retiroPendiente=null;
  $('retMsg').innerHTML=cambio?'<div class="msg warn">Cambiaste la opción de los gestionados: vuelve a cargar el archivo para revisarlo otra vez.</div>':'<div class="msg warn">No se retiró nada.</div>';
}
async function devolverRetiro(id){
  let R; try{ R=await API.devolverRetiro(id,true); }catch(e){ toast('No se pudo revisar el retiro: '+e.message); return; }
  if(!await confirmar(\`¿Devolver \${R.aDevolver.toLocaleString('es-CO')} casos a la STA? Vuelven tal como estaban (asesora, gestión y estado). Casos en la STA: \${R.totalAntes.toLocaleString('es-CO')} → \${R.totalDespues.toLocaleString('es-CO')}.\`,{titulo:'Devolver retiro',ok:'Devolver'})) return;
  const r=await accion(()=>API.devolverRetiro(id,false),'No se pudo devolver'); await refrescar(); pintarBase(); if(r) toast(r.mensaje);
}
async function numerosRetirados(){ const r=await API.retiros(); return new Set(((r&&r.numeros)||[]).map(normClave)); }
// Quita del Excel original de una carga (hoja 1, como arreglos) las filas de los números retirados (un Set).
function sinRetirados(filas,ret){
  const hi=filas.findIndex(f=>(f||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) throw new Error('sin la columna Numero Autorizacion');
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion');
  return filas.filter((f,i)=>i<=hi||!f||!ret.has(normClave(f[iN])));
}
function exportarExcel(){`);
// Pantallas que ya estaban abiertas cuando se retira (o se devuelve) algo:
//  - los Excel del supervisor salen de los casos del navegador: antes de armarlos se relee el estado (solo lo que cambió);
//  - la asesora relee sus casos cada 20 s (revisarRellamadas), pero la bandeja no se repintaba: quedaban filas con un
//    «Codificar» que no hacía nada. Ahora, si sus casos cambiaron desde fuera (un retiro, o el supervisor que asigna,
//    devuelve o pasa), la bandeja y Gestionados se repintan solas y sin perder el desplazamiento.
L("function descargarBases(){\n", "async function descargarBases(){\n  await refrescar(); // 16/12/2026: con los casos de este momento\n");
L("function exportarSinAsignar(){\n", "async function exportarSinAsignar(){\n  await refrescar(); if($('saTabla')) pintarSinAsignar(); // 16/12/2026\n");
L("function exportarExcel(){\n", "async function exportarExcel(){\n  await refrescar(); // 16/12/2026\n");
L("async function exportarGestionados(){\n", "async function exportarGestionados(){\n  await refrescar(); // 16/12/2026\n");
L("function pintarBandeja(){\n  const todos=misPendientes();", `// 16/12/2026: lo que había al pintar la bandeja (casos pendientes y cuántos gestionados), para repintarla si cambia.
let bandejaPintada='';
function firmaBandeja(){ return misPendientes().map(c=>c._id).join('|')+'#'+Object.values(S.casos).filter(c=>c._estado==='gestionado').length; }
function repintarBandeja(){
  if(firmaBandeja()===bandejaPintada) return;
  const t=ROOT.querySelector('#agTabla .tw'), y=t?t.scrollTop:0, x=t?t.scrollLeft:0;
  pintarBandeja(); pintarGestionados();
  const n=ROOT.querySelector('#agTabla .tw'); if(n){ n.scrollTop=y; n.scrollLeft=x; }
}
function pintarBandeja(){
  bandejaPintada=firmaBandeja();
  const todos=misPendientes();`);
L("  try{ await refrescar(); }catch(e){ return; }\n  pintarRellamadas();", "  try{ await refrescar(); }catch(e){ return; }\n  repintarBandeja(); // 16/12/2026\n  pintarRellamadas();");
css = css.replace(/\n$/, '') + `
/* 16/12/2026: «Retirar autorizaciones» (solo el administrador) */
.sta-retirar-kpis{grid-template-columns:repeat(4,minmax(0,1fr));margin:8px 0}
@media(max-width:820px){.sta-retirar-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

// 8p) Reactivar retirados (pedido de Edwin, 22/12/2026; server/orlant-sta.js → cargar y revertirReactivados). Si una carga
// trae un número retirado, su caso vuelve con los datos nuevos y la gestión que ya tenía. El mensaje de la carga dice dónde
// quedaron; el historial de cargas los cuenta en «Reactivados», con «Revertir» (revisa, pide confirmación y los vuelve a
// retirar); y «Eliminar carga» no los borra: también vuelven a quedar retirados.
M('ya exista no se vuelven a cargar.</p>', 'ya exista no se vuelven a cargar. Si un caso estaba <b>retirado</b>, vuelve a la STA con los datos de esta carga y conserva su gestión.</p>');
L(`.</div>\`
    + (dup?`, `.</div>\`
    + (R.reactivados?\`<div class="msg ok">Los reactivados quedaron así: \${partesReactivados(R.reactivadosEn)}. Conservan la gestión que tenían. Si no debían volver, usa «Revertir» en el historial de cargas.</div>\`:'')
    + (dup?`);
L('<th>Cargados</th><th>No cargados (ya existían)</th>', '<th>Cargados</th><th>Reactivados</th><th>No cargados (ya existían)</th>');
L('<td><span class="tag v">${c.nuevos}</span></td>', '<td><span class="tag v">${c.nuevos}</span></td><td class="nw">${celdaReactivados(c)}</td>');
L(`function pedirBorrarCarga(id){
  const cg=S.cargas.find(c=>c.id===id); if(!cg) return;
  const l=casosDeCarga(id);
`, `// 22/12/2026 (pedido de Edwin): los casos retirados que una carga reactivó.
function partesReactivados(p){ return [['sin asignar',p.sinAsignar],['en la bandeja de su asesora',p.asignadoPendiente],['gestionados',p.gestionado],['fuera de gestión',p.fuera]]
  .filter(x=>x[1]).map(([t,n])=>\`\${t} <b>\${fmt(n)}</b>\`).join(' · '); }
function celdaReactivados(c){
  if(!c.reactivados) return '0';
  return \`<span class="tag \${c.revertidos?'':'v'}">\${fmt(c.reactivados)}</span>\`
    + (c.porRevertir?\` <button class="btn sm" type="button" aria-label="Revertir los reactivados de \${esc(c.archivo)}" onclick="revertirReactivados('\${c.id}')">Revertir</button>\`:'')
    + (c.revertidos?\`<div class="muted" style="font-size:12px;white-space:normal;width:180px">\${c.revertidos===1?'Revertido':'Revertidos'}\${c.revertidos<c.reactivados?' '+fmt(c.revertidos):''} · \${verFecha(c.revertidosAt,true)}\${c.revertidosPor?' · '+esc(c.revertidosPor):''}</div>\`:'');
}
async function revertirReactivados(id){
  const cg=S.cargas.find(c=>c.id===id); if(!cg) return;
  let R; try{ R=await API.revertirReactivados(id,true); }catch(e){ toast('No se pudo revisar: '+e.message); return; }
  if(!R.aRevertir){ await refrescar(); pintarBase(); toast(R.mensaje); return; }
  const uno=R.aRevertir===1;
  if(!await confirmar(\`¿Volver a retirar \${uno?'el caso':\`los \${fmt(R.aRevertir)} casos\`} que reactivó «\${cg.archivo}»? \${uno?'Queda como estaba':'Quedan como estaban'} antes de esa carga, con la gestión que \${uno?'tenía':'tenían'}. Los casos nuevos de la carga no cambian.\`
    + (R.enBandeja?\` Salen de la bandeja de su asesora: \${fmt(R.enBandeja)}.\`:'')
    + (R.conGestionNueva?\` Se quedan en la STA, porque ya tienen una gestión nueva: \${fmt(R.conGestionNueva)}.\`:'')
    + (R.retiroDevuelto?\` Se quedan en la STA, porque su retiro ya se devolvió: \${fmt(R.retiroDevuelto)}.\`:'')
    + \` Casos en la STA: \${fmt(R.totalAntes)} → \${fmt(R.totalDespues)}.\`,{titulo:'Revertir reactivados',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirReactivados(id,false),'No se pudo revertir'); await refrescar(); pintarBase();
  if(r) $('cargaMsg').innerHTML=\`<div class="msg ok">\${esc(r.mensaje)}.</div>\`;
}
function pedirBorrarCarga(id){
  const cg=S.cargas.find(c=>c.id===id); if(!cg) return;
  const todos=casosDeCarga(id), l=todos.filter(c=>!c._react), re=todos.length-l.length; // los reactivados no se borran
`);
L(`incluidos los que están en la bandeja de los agentes.</p>
`, `incluidos los que están en la bandeja de los agentes.</p>
      \${re?\`<p class="muted">Los casos que esta carga reactivó (<b>\${fmt(re)}</b>) no se borran: vuelven a quedar retirados, como estaban. Si alguno ya tiene una gestión nueva, se queda en la STA.</p>\`:''}
`);

// 8q) Corregir números de autorización (pedido de Edwin, 24/12/2026; server/orlant-sta-corregir.js). Casos que entraron sin los ceros de
// adelante. Tarjeta solo para el administrador completo, debajo de «Retirar autorizaciones»: lee la hoja «Corregir» (columna A, el número
// guardado hoy; columna B, el real), primero revisa sin escribir y después corrige lo mismo que se revisó. Las correcciones hechas se listan
// con «Revertir». Al «Descargar» una carga, su Excel sale con el número real y con el historial de esos casos.
M(`        <div id="retLista"></div>
      </div>
`, `        <div id="retLista"></div>
      </div>
      <div class="card hidden" id="cardCorregir">
        <h3>Corregir números de autorización</h3>
        <p class="muted" style="margin-top:0">Para casos que entraron sin los ceros de adelante. Excel con una hoja llamada <b>Corregir</b>: en la columna A, el número guardado hoy; en la B, el número real, las dos como texto. Cambia solo el número: cada caso conserva sus gestiones, citas, asesora, fechas e historial. Si el número real ya es de otro caso, no se toca ninguno de los dos y se muestran aparte. Primero se revisa sin cambiar nada; antes de corregir se hace un respaldo completo de la base, y «Revertir» devuelve los números de antes.</p>
        <label class="f" style="margin-bottom:10px">Motivo<input class="inp" id="corMotivo" maxlength="300" placeholder="Por qué se corrigen (queda en el registro)"></label>
        <div class="drop" id="dropCor" onclick="abrirArchivo('archivoCor')">
          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class="muted">.xlsx o .xls, con la hoja «Corregir» · primero se revisa</span>
        </div>
        <input type="file" id="archivoCor" accept=".xlsx,.xls" class="hidden" aria-label="Archivo con los números de autorización a corregir">
        <div id="corMsg" role="status" aria-live="polite"></div>
        <div id="corLista"></div>
      </div>
`);
L("  pintarRetirar(); // 16/12/2026\n", "  pintarRetirar(); // 16/12/2026\n  pintarCorregir(); // 24/12/2026\n");
L("$('archivoRet').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarRetiro(f); e.target.value=''; });",
  "$('archivoRet').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarRetiro(f); e.target.value=''; });\n"
  + "const dropCor=$('dropCor'); // 24/12/2026: corregir números de autorización\n"
  + "['dragenter','dragover'].forEach(e=>dropCor.addEventListener(e,ev=>{ev.preventDefault();dropCor.classList.add('on');}));\n"
  + "['dragleave','drop'].forEach(e=>dropCor.addEventListener(e,ev=>{ev.preventDefault();dropCor.classList.remove('on');}));\n"
  + "dropCor.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarCorreccion(f); });\n"
  + "$('archivoCor').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCorreccion(f); e.target.value=''; });");
L('async function numerosRetirados(){', `// 24/12/2026 (pedido de Edwin): «Corregir números de autorización», solo el administrador (el mismo permiso que «Retirar autorizaciones»).
let correccionPendiente=null;
function pintarCorregir(){
  const card=$('cardCorregir'); if(!card) return;
  card.classList.toggle('hidden', !S.puedeRetirar);
  if(S.puedeRetirar) pintarCorrecciones();
}
async function pintarCorrecciones(){
  let r; try{ r=await API.correcciones(); }catch(e){ $('corLista').innerHTML=\`<div class="msg err">No se pudo leer la lista de correcciones: \${esc(e.message)}</div>\`; return; }
  const l=(r&&r.correcciones)||[];
  $('corLista').innerHTML = l.length ? \`<h4 style="margin:14px 0 6px">Correcciones hechas</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Motivo</th><th>Quién</th><th>Números corregidos</th><th></th></tr></thead><tbody>\${l.map(x=>\`<tr><td class="nw">\${verFecha(x.fecha,true)}</td><td>\${esc(x.archivo)}</td><td>\${esc(x.motivo)}</td><td>\${esc(x.por)}</td><td>\${fmt(x.corregidos)}</td><td class="nw">\${x.revertidaAt?\`<span class="tag">\${x.revertidos<x.corregidos?'Revertidos '+fmt(x.revertidos):'Revertida'}</span> <span class="muted" style="font-size:12px">\${verFecha(x.revertidaAt,true)}\${x.revertidaPor?' · '+esc(x.revertidaPor):''}</span>\`:\`<button class="btn sm" type="button" onclick="revertirCorreccion('\${x.id}')">Revertir</button>\`}</td></tr>\`).join('')}</tbody></table></div>\` : '';
}
// Solo la hoja «Corregir», por posición: columna A, el número guardado; columna B, el real. Las filas de arriba sin un número son títulos.
function leerPares(file){
  return new Promise((ok,ko)=>{ const r=new FileReader();
    r.onload=e=>{ try{ const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'}), hoja=wb.SheetNames.find(n=>normHeader(n)==='corregir');
      if(!hoja) throw new Error('no tiene una hoja llamada «Corregir»');
      const ws=wb.Sheets[hoja], R=XLSX.utils.decode_range(ws['!ref']||'A1'), pares=[], digitos=/^\\d+$/;
      const texto=c=>!c||c.v==null?'':typeof c.v==='number'&&!Number.isSafeInteger(c.v)?String(c.w||c.v):String(c.v).trim();
      for(let f=R.s.r+1;f<=R.e.r+1;f++){ const antes=texto(ws['A'+f]), real=texto(ws['B'+f]);
        if((!antes&&!real)||(!pares.length&&!digitos.test(antes)&&!digitos.test(real))) continue;
        pares.push({fila:f,antes,real}); }
      ok(pares); }catch(err){ ko(err); } };
    r.onerror=()=>ko(r.error); r.readAsArrayBuffer(file); });
}
async function procesarCorreccion(file){
  const box=$('corMsg'); correccionPendiente=null; box.innerHTML=\`<div class="msg warn">Leyendo \${esc(file.name)}…</div>\`;
  if(typeof asegurarXLSX==='function'){ try{ await asegurarXLSX(); }catch(e){ box.innerHTML='<div class="msg err">No se pudo cargar el lector de Excel. Revisa la conexión e inténtalo de nuevo.</div>'; return; } } // carga al abrir la STA: puede que aún no haya terminado
  let pares; try{ pares=await leerPares(file); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo leer el archivo: \${esc(e.message)}</div>\`; return; }
  if(!pares.length){ box.innerHTML='<div class="msg err">La hoja «Corregir» no trae números.</div>'; return; }
  box.innerHTML=\`<div class="msg warn">Revisando \${fmt(pares.length)} filas (no se cambia nada)…</div>\`;
  let R; try{ R=await API.corregir(file.name, pares, $('corMotivo').value, true); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  const puede=R.aCorregir>0&&!R.invalidos;
  correccionPendiente=puede?{ nombre:file.name, pares, firma:R.firma }:null;
  box.innerHTML=resumenCorreccion(R)+(puede?\`<div class="fila" style="margin-top:8px"><button type="button" class="btn pri" onclick="confirmarCorreccion()">Corregir \${fmt(R.aCorregir)} \${R.aCorregir===1?'número':'números'}</button><button type="button" class="btn" onclick="cancelarCorreccion()">Cancelar</button></div>\`:'');
}
function resumenCorreccion(R){
  const p=R.porParte||{}, DONDE={sinAsignar:'Sin asignar',asignadoPendiente:'Pendiente',gestionado:'Gestionado',fuera:'Fuera de gestión',retirado:'Retirado',eliminado:'Se eliminó con su carga'};
  const caso=(n,o)=>\`<td class="nw"><b>\${esc(n)}</b></td><td>\${DONDE[o.parte]||''}\${o.asesora?' · '+esc(o.asesora):''}</td><td>\${esc(o.estado||'')}</td><td>\${fmt(o.gestiones||0)}</td><td>\${fmt(o.citas||0)}</td>\`;
  const mas=(n,l)=>n>l.length?\` … y \${fmt(n-l.length)} más\`:'';
  return \`<div class="msg \${R.dryRun?'warn':'ok'}">\${esc(R.mensaje)}.</div>\`
    + \`<div class="kpis sta-retirar-kpis">\${[[R.dryRun?'Se corrigen':'Corregidos',R.dryRun&&R.invalidos?0:R.aCorregir],['El número real ya existe',R.chocan],['No aparecen',R.noAparecen],['Filas rechazadas',R.invalidos]].map(([a,b])=>\`<div class="kpi"><small>\${a}</small><b>\${fmt(b)}</b></div>\`).join('')}</div>\`
    + (R.invalidos?\`<div class="msg err"><b>Con este archivo no se corrige nada.</b> Estas filas no son el mismo número sin los ceros de adelante; revisa que el archivo no tenga las filas corridas:<ul class="sta-cor-malas">\${R.invalidosLista.slice(0,50).map(x=>\`<li>\${x.fila?'Fila '+fmt(x.fila)+': ':''}\${esc(x.antes||'(vacío)')} → \${esc(x.real||'(vacío)')}, \${esc(x.motivo)}</li>\`).join('')}</ul>\${mas(R.invalidos,R.invalidosLista.slice(0,50))}</div>\`:'')
    + (R.aCorregir?\`<div class="msg ok" style="font-size:13px">Casos activos: <b>\${fmt(R.activos)}</b> (sin asignar \${fmt(p.sinAsignar||0)}, pendientes \${fmt(p.asignadoPendiente||0)}, gestionados \${fmt(p.gestionado||0)}, fuera de gestión \${fmt(p.fuera||0)}) · retirados: <b>\${fmt(R.retirados)}</b>. Conservan lo suyo: <b>\${fmt(R.conGestiones)}</b> con gestiones (\${fmt(R.gestiones)}), <b>\${fmt(R.conCitas)}</b> con citas (\${fmt(R.citas)}) y <b>\${fmt(R.conAsesora)}</b> con asesora.</div>\`:'')
    + (R.chocan?\`<h4 style="margin:14px 0 6px">El número real ya existe: no se toca ninguno de los dos</h4><div class="tw" style="max-height:320px"><table><thead><tr><th>Número guardado</th><th>Dónde está</th><th>Estado</th><th>Gestiones</th><th>Citas</th><th>Número real</th><th>Dónde está</th><th>Estado</th><th>Gestiones</th><th>Citas</th></tr></thead><tbody>\${R.chocanLista.map(x=>\`<tr>\${caso(x.antes,x.guardado)}\${caso(x.real,x.otro)}</tr>\`).join('')}</tbody></table></div>\${mas(R.chocan,R.chocanLista)}\`:'')
    + (R.noAparecen?\`<div class="msg warn"><b>\${fmt(R.noAparecen)}</b> \${R.noAparecen===1?'número no aparece':'números no aparecen'} en la base:<br><span class="sta-no-existen">\${R.noAparecenLista.map(esc).join(', ')}\${mas(R.noAparecen,R.noAparecenLista)}</span></div>\`:'')
    + (R.yaReales||R.repetidos?\`<div class="msg warn">\${[R.yaReales?fmt(R.yaReales)+(R.yaReales===1?' ya tenía':' ya tenían')+' el número real':'',R.repetidos?fmt(R.repetidos)+(R.repetidos===1?' fila repetida':' filas repetidas')+' en el archivo (cuenta una)':''].filter(Boolean).join(' · ')}.</div>\`:'');
}
async function confirmarCorreccion(){
  if(!correccionPendiente) return;
  const p=correccionPendiente, box=$('corMsg'), motivo=$('corMotivo').value.trim();
  if(!motivo){ toast('Escribe el motivo de la corrección'); $('corMotivo').focus(); return; }
  if(!await confirmar('¿Corregir estos números? Cambia solo el número de autorización; los casos conservan todo lo demás. Antes se hace un respaldo completo de la base, y «Revertir» devuelve los números de antes.',{titulo:'Corregir números de autorización',ok:'Corregir'})) return;
  correccionPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y corrigiendo…</div>';
  let R; try{ R=await API.corregir(p.nombre, p.pares, motivo, false, p.firma); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo corregir: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenCorreccion(R)+(R.respaldo?\`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes de corregir: \${esc(R.respaldo)}</div>\`:'');
}
function cancelarCorreccion(){ correccionPendiente=null; $('corMsg').innerHTML='<div class="msg warn">No se corrigió nada.</div>'; }
async function revertirCorreccion(id){
  let R; try{ R=await API.revertirCorreccion(id,true); }catch(e){ toast('No se pudo revisar la corrección: '+e.message); return; }
  if(!R.aRevertir){ toast('No hay ningún caso para devolver: ya no están en la base, o su número anterior ya es de otro caso.'); return; }
  if(!await confirmar(\`¿Devolver \${fmt(R.aRevertir)} \${R.aRevertir===1?'caso':'casos'} al número que \${R.aRevertir===1?'tenía':'tenían'} antes? Conservan todo lo demás, también las gestiones hechas después de corregir.\`
    + (R.chocan?\` Se quedan con el número real, porque el anterior ya es de otro caso: \${fmt(R.chocan)}.\`:'')
    + (R.yaNoEstan?\` Ya no están en la base: \${fmt(R.yaNoEstan)}.\`:''),{titulo:'Revertir corrección',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirCorreccion(id,false),'No se pudo revertir'); await refrescar(); pintarBase(); if(r) toast(r.mensaje);
}
async function numerosRetirados(){`);
// El Excel original de una carga trae el número viejo de un caso corregido: sale con el real y con su historial.
L("((r&&r.gestiones)||[]).forEach(g=>{ const k=normClave(g.numero); if(!m.has(k)) m.set(k,[]); m.get(k).push(g); });\n",
  "((r&&r.gestiones)||[]).forEach(g=>{ const k=normClave(g.numero); if(!m.has(k)) m.set(k,[]); m.get(k).push(g); });\n  m.corregidos=new Map((r&&r.corregidos)||[]); // 24/12/2026: número que tenía → número real\n");
L("  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(normClave(f[iN]))||[]):[]);\n",
  "  const real=f=>H.corregidos&&H.corregidos.get(normClave(f[iN]))||''; // 24/12/2026\n  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(real(f)||normClave(f[iN]))||[]):[]);\n");
L("  return filas.map((f,r)=>{ const g=(f||[]).slice(); if(r<hi||(r>hi&&vacia(f))) return g; while(g.length<ancho) g.push('');\n",
  "  return filas.map((f,r)=>{ const g=(f||[]).slice(); if(r<hi||(r>hi&&vacia(f))) return g; while(g.length<ancho) g.push('');\n    if(r>hi&&real(f)) g[iN]=real(f);\n");
css = css.replace(/\n$/, '') + `
/* 24/12/2026: «Corregir números de autorización» (solo el administrador) */
.sta-cor-malas{margin:6px 0 0;padding-left:18px;overflow-wrap:anywhere}
`;

// 8r) El número con y sin los ceros de adelante (decisión del usuario, 24/12/2026; docs/plan-sta-numeros.md). Es el mismo caso: lo reconoce el
// servidor (orlant-sta.js, _buscador). Aquí: el número viaja como está en el Excel (si es un número, como número), para que el servidor sepa cuál
// pudo perder los ceros y cuál quedó redondeado; los avisos de cada archivo; y «Descargar» busca los casos con la misma regla.
L("objs.push({numero:typeof n==='number'?String(n):String(n??'').trim(), estado:", "objs.push({numero:typeof n==='number'?n:String(n??'').trim(), estado:");
L("out.push(typeof n==='number'?String(n):String(n??'').trim()); }", "out.push(typeof n==='number'?n:String(n??'').trim()); }");
L("function normHeader(h){", `function sinCeros(k){ return /^\\d+$/.test(k)?k.replace(/^0+(?=\\d)/,''):k; } // 24/12/2026: la misma regla del servidor
function normHeader(h){`);
L("async function numerosRetirados(){", `// 24/12/2026: lo que hay que saber de los números de un archivo. que: lo que no se hizo con los redondeados, para una fila y para varias.
function avisoNumeros(R,que){
  const lista=(l,n)=>\`<br><span class="sta-no-existen">\${l.map(esc).join(', ')}\${n>l.length?' …':''}</span>\`;
  const ent=Object.entries(R.comoNumeroEn||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>\`\${esc(k)}: \${fmt(n)}\`).join(', ');
  return (R.redondeados?\`<div class="msg err"><b>\${fmt(R.redondeados)}</b> \${R.redondeados===1?'fila no se '+que[0]:'filas no se '+que[1]}: el número de autorización tiene más de 15 cifras y Excel le cambió las últimas, así que no es el real. Pide el archivo con la columna Numero Autorizacion como texto:\${lista(R.redondeadosLista,R.redondeados)}</div>\`:'')
    + (R.conCeros?\`<div class="msg warn"><b>\${fmt(R.conCeros)}</b> \${R.conCeros===1?'caso ya estaba guardado':'casos ya estaban guardados'} sin los ceros de adelante que trae este archivo. No se \${R.conCeros===1?'creó':'crearon'} otra vez. El administrador \${R.conCeros===1?'le':'les'} pone el número completo en «Corregir números de autorización»:\${lista(R.conCerosLista.map(([viene,guardado])=>guardado+' → '+viene),R.conCeros)}</div>\`:'')
    + (R.comoNumero?\`<div class="msg warn"><b>\${fmt(R.comoNumero)}</b> \${R.comoNumero===1?'fila trae':'filas traen'} el número de autorización como número y no como texto (\${ent}). Excel les pudo quitar los ceros de adelante. Pide la base con la columna Numero Autorizacion como texto.</div>\`:'');
}
async function numerosRetirados(){`);
// Los avisos, en las cuatro lecturas de un archivo.
L("filas se omitieron porque no tienen Numero Autorizacion.</div>`:'')\n", "filas se omitieron porque no tienen Numero Autorizacion.</div>`:'')\n    + avisoNumeros(R,['cargó','cargaron'])\n");
L("${R.noExistenLista.map(esc).join(', ')}${R.noExisten>R.noExistenLista.length?' …':''}</span></div>`:'');", "${R.noExistenLista.map(esc).join(', ')}${R.noExisten>R.noExistenLista.length?' …':''}</span></div>`:'')\n    + avisoNumeros(R,['actualizó','actualizaron']);");
L("${R.sinFecha?R.sinFecha+' sin fecha de gestión':''}.</div>`:'');", "${R.sinFecha?R.sinFecha+' sin fecha de gestión':''}.</div>`:'')\n    + avisoNumeros(R,['carga','cargan']);");
L("R.repetidos?n(R.repetidos)+' repetidos en el archivo (cuenta uno)':''].filter(Boolean).join(' · ')}.</div>`:'');", "R.repetidos?n(R.repetidos)+' repetidos en el archivo (cuenta uno)':''].filter(Boolean).join(' · ')}.</div>`:'')\n    + avisoNumeros(R,['retira','retiran']);");
L("<td>${c.sinNum||0}</td>", "<td>${c.sinNum||0}${c.redondeados?` <small class=\"muted\">(y ${fmt(c.redondeados)} que Excel redondeó)</small>`:''}</td>");
// «Descargar»: la fila de un caso retirado sale del archivo aunque ahí venga sin los ceros, y las demás encuentran su historial y salen con el
// número completo.
L("  return filas.filter((f,i)=>i<=hi||!f||!ret.has(normClave(f[iN])));\n", `  const activos=new Map(Object.keys(S.casos).filter(k=>!ret.has(k)).map(k=>[sinCeros(k),k])), fuera=new Set([...ret].map(sinCeros).filter(k=>!activos.has(k)));
  const vienen=new Set(filas.map((f,i)=>i>hi&&f?normClave(f[iN]):''));
  return filas.filter((f,i)=>{ if(i<=hi||!f) return true; const k=normClave(f[iN]); return !fuera.has(sinCeros(k))&&!(ret.has(k)&&vienen.has(activos.get(sinCeros(k)))); });
`);
L("  const real=f=>H.corregidos&&H.corregidos.get(normClave(f[iN]))||''; // 24/12/2026\n  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(real(f)||normClave(f[iN]))||[]):[]);\n",
  `  // 24/12/2026: el caso de cada fila es el corregido, el que tiene ese número o el que solo se diferencia en los ceros de adelante.
  const completo=new Map(); for(const k of [...Object.keys(S.casos),...H.keys()]) if(k.length>(completo.get(sinCeros(k))||'').length) completo.set(sinCeros(k),k);
  const casoDe=k=>(H.corregidos&&H.corregidos.get(k))||(S.casos[k]||H.has(k)?k:completo.get(sinCeros(k))||k);
  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(casoDe(normClave(f[iN])))||[]):[]);
`);
L("    if(r>hi&&real(f)) g[iN]=real(f);\n", "    if(r>hi){ const k=normClave(f[iN]), c=casoDe(k); if(c.length>k.length) g[iN]=c; }\n");

// 8s) Revisar antes de guardar (pedido del usuario, 28/12/2026). El servidor hace la misma carga sin guardarla y devuelve qué pasaría; aquí se
// muestra y solo «Guardar carga» la guarda, con la firma de lo que se revisó. Un número que es el de más de un caso queda aparte.
L("  box.innerHTML=`<div class=\"msg warn\">Guardando ${esc(file.name)} en la plataforma…</div>`;\n  let R; try{ R=await API.cargar(file, mapa.map(m=>m[1]), objs); }catch(e){ box.innerHTML=`<div class=\"msg err\">No se pudo guardar: ${esc(e.message)}</div>`; return; }\n",
  `  box.innerHTML=\`<div class="msg warn">Revisando \${esc(file.name)}…</div>\`;
  const cols=mapa.map(m=>m[1]);
  let V; try{ V=await API.revisarCarga(file, cols, objs); }catch(e){ if(cargaPendiente===esta) box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  if(cargaPendiente!==esta) return; // mientras se revisaba, eligieron otro archivo
  Object.assign(esta,{file,cols,objs,faltan,firma:V.firma});
  box.innerHTML=resumenCarga(V,file.name)+(faltan.length?\`<div class="msg err">Columnas que no se encontraron en el archivo: \${faltan.map(esc).join(', ')}</div>\`:'')
    + (V.nuevos||V.dup||V.reactivados?\`<div class="fila" style="margin-top:12px"><button class="btn pri" onclick="guardarCarga()">Guardar carga</button><button class="btn" onclick="cancelarCarga()">Cancelar</button></div>\`:'<div class="msg err">No hay nada para guardar.</div>');
}
// Lo que haría la carga, sin haber guardado nada: cuatro cuentas y, debajo, por qué se rechaza cada grupo de filas.
function resumenCarga(R,nombre){
  const ya=R.dup-R.repetidas, malas=[[R.sinNum,'sin Numero Autorizacion'],[R.redondeados,'con un número que Excel redondeó'],[R.aparte,'con un número que es el de más de un caso'],[R.repetidas,R.repetidas===1?'repetida en el mismo archivo':'repetidas en el mismo archivo']].filter(x=>x[0]);
  return \`<div class="msg warn"><b>Revisa antes de guardar.</b> Todavía no se ha guardado nada de «\${esc(nombre)}» (\${fmt(R.leidas)} \${R.leidas===1?'fila':'filas'}).</div>
    <div class="kpis sta-rev" role="group" aria-label="Resumen de la carga">\${[['Casos nuevos',R.nuevos],['Ya existen',ya],['Se reactivan',R.reactivados],['Se rechazan',malas.reduce((s,x)=>s+x[0],0)]].map(([a,b])=>\`<div class="kpi"><small>\${a}</small><b>\${fmt(b)}</b></div>\`).join('')}</div>\`
    + (malas.length?\`<div class="msg err">Filas que no entran: \${malas.map(([n,t])=>\`<b>\${fmt(n)}</b> \${t}\`).join(' · ')}.</div>\`:'')
    + (R.nuevosFuera?\`<div class="msg warn"><b>\${fmt(R.nuevosFuera)}</b> de los nuevos entran fuera de gestión, por su Estado.</div>\`:'')
    + (ya?\`<div class="msg ok">De los que ya existen, \${R.actEst?\`<b>\${fmt(R.actEst)}</b> \${R.actEst===1?'cambia':'cambian'} de Estado\`:'ninguno cambia de Estado'}\${R.salieron?\` y <b>\${fmt(R.salieron)}</b> \${R.salieron===1?'sale':'salen'} de la gestión y de la bandeja de su asesora\`:''}\${R.volvieron?\` y <b>\${fmt(R.volvieron)}</b> \${R.volvieron===1?'vuelve':'vuelven'} a quedar disponible\${R.volvieron===1?'':'s'}\`:''}. Se conservan sus gestiones y sus citas.</div>\`:'')
    + (R.reactivados?\`<div class="msg ok">Los que se reactivan (retirados \${esc(R.retiradosEl)}) quedan así: \${partesReactivados(R.reactivadosEn)}.</div>\`:'')
    + avisoNumeros(R,['carga','cargan']);
}
let cargaPendiente=null; // la carga revisada que espera el sí
function cancelarCarga(){ cargaPendiente=null; $('cargaMsg').innerHTML='<div class="msg warn">No se guardó nada.</div>'; }
async function guardarCarga(){
  const p=cargaPendiente; if(!p||!p.firma) return; cargaPendiente=null; // un doble clic no la guarda dos veces
  const {file,faltan}=p, box=$('cargaMsg');
  box.innerHTML=\`<div class="msg warn">Guardando \${esc(file.name)} en la plataforma…</div>\`;
  let R; try{ R=await API.cargar(file, p.cols, p.objs, p.firma); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo guardar: \${esc(e.message)}</div>\`; return; }
`);
L("async function procesarCarga(file){\n  const box=$('cargaMsg');", "async function procesarCarga(file){\n  const esta=cargaPendiente={}; // 28/12/2026: la que se está revisando; elegir otro archivo la reemplaza\n  const box=$('cargaMsg');");
L("    + (R.conCeros?`<div class=\"msg warn\"><b>${fmt(R.conCeros)}</b>", "    + (R.aparte?`<div class=\"msg err\"><b>${fmt(R.aparte)}</b> ${R.aparte===1?'número queda aparte: es el':'números quedan aparte: cada uno es el'} de más de un caso de la base, con los ceros de adelante y sin ellos, y no se sabe cuál es. No se cambió ninguno de esos casos. Avísale al administrador:${lista(R.aparteLista.map(([viene,casos])=>viene+' (casos '+casos.join(' y ')+')'),R.aparte)}</div>`:'')\n    + (R.conCeros?`<div class=\"msg warn\"><b>${fmt(R.conCeros)}</b>");
L("(y ${fmt(c.redondeados)} que Excel redondeó)</small>`:''}</td>", "(y ${fmt(c.redondeados)} que Excel redondeó)</small>`:''}${c.aparte?` <small class=\"muted\">(y ${fmt(c.aparte)} aparte)</small>`:''}</td>");
{ // Solo en procesarCarga: el archivo que ya se reemplazó por otro no escribe nada en la pantalla.
  const i = js.indexOf('async function procesarCarga(file){'), j = js.indexOf('\nfunction resumenCarga(', i);
  js = js.slice(0, i) + una(js.slice(i, j), "try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=", "try{ filas=await leerArchivo(file); }catch(e){ if(cargaPendiente===esta) box.innerHTML=").replace("</div>`; return; }\n", () => "</div>`; return; }\n  if(cargaPendiente!==esta) return;\n") + js.slice(j);
}
css = css.replace(/\n$/, '') + `
/* 28/12/2026: el resumen de la carga antes de guardarla */
.sta-rev{margin:12px 0 0;grid-template-columns:repeat(4,minmax(0,1fr))}
@media(max-width:700px){.sta-rev{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

// 8t) Cuatro arreglos (pedido del usuario, 28/12/2026): elegir en la revisión de una carga si los retirados vuelven y si salen casos de las bandejas;
// eliminar una carga revisa antes de qué bandejas salen casos y pide confirmar; «Movimientos entre asesoras» en Gestionados (de quién salió cada caso,
// a quién llegó, quién lo hizo y cuándo; server/orlant-sta-movimientos.js); y «Regresar por codificación» explica qué cuenta su número.
L("  let V; try{ V=await API.revisarCarga(file, cols, objs); }catch(e){ if(cargaPendiente===esta) box.innerHTML=`<div class=\"msg err\">No se pudo revisar: ${esc(e.message)}</div>`; return; }\n  if(cargaPendiente!==esta) return; // mientras se revisaba, eligieron otro archivo\n  Object.assign(esta,{file,cols,objs,faltan,firma:V.firma});\n",
  "  Object.assign(esta,{file,cols,objs,faltan,reactivar:true,sacar:true});\n  await revisarPendiente();\n}\n" + `// Revisa la carga que espera el sí. También al cambiar una casilla o si la base cambió: vale solo la última revisión.
async function revisarPendiente(aviso,foco){
  const esta=cargaPendiente, box=$('cargaMsg'); if(!esta||!esta.file) return;
  const {file,cols,objs,faltan}=esta, n=esta.n=(esta.n||0)+1; esta.firma='';
  const g=$('cgGuardar'); if(g) g.disabled=true;
  let V; try{ V=await API.revisarCarga(file, cols, objs, {reactivar:esta.reactivar,sacar:esta.sacar}); }catch(e){ if(cargaPendiente===esta&&esta.n===n) box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  if(cargaPendiente!==esta||esta.n!==n) return; // mientras se revisaba, eligieron otro archivo u otra casilla
  esta.firma=V.firma;
`);
L("  box.innerHTML=resumenCarga(V,file.name)+(faltan.length?", "  box.innerHTML=(aviso?`<div class=\"msg err\">${esc(aviso)}</div>`:'')+resumenCarga(V,file.name)+(faltan.length?");
L('<button class="btn pri" onclick="guardarCarga()">Guardar carga</button><button class="btn" onclick="cancelarCarga()">Cancelar</button></div>`:\'<div class="msg err">No hay nada para guardar.</div>\');\n}\n', `<button class="btn pri" id="cgGuardar" onclick="guardarCarga()">Guardar carga</button><button class="btn" onclick="cancelarCarga()">Cancelar</button></div>\`:'<div class="msg err">No hay nada para guardar.</div>');
  if(foco) $(foco).focus();
}
function elegirEnCarga(cual,on){ const p=cargaPendiente; if(!p||!p.file) return; p[cual]=!!on; return revisarPendiente('',cual==='sacar'?'cgSacar':'cgReactivar'); }
const diaMes=d=>String(d).slice(0,10).split('-').reverse().join('/');
const listaDe=l=>l.map(x=>\`\${esc(x.nombre)} <b>\${fmt(x.n)}</b>\`).join(' · ');
// Lo que se elige antes de guardar: los retirados que vuelven y los casos que salen de una bandeja. Marcado, lo de siempre.
function opcionesCarga(R){
  const r=R.retirados||{vienen:0}, b=R.bandejas||{salen:0}, uno=(n,a,z)=>n===1?a:z;
  return (r.vienen?\`<label class="sta-op"><input type="checkbox" id="cgReactivar" \${r.reactiva?'checked':''} onchange="elegirEnCarga('reactivar',this.checked)"><span><b>Reactivar \${fmt(r.vienen)} \${uno(r.vienen,'caso retirado','casos retirados')}</b> que \${uno(r.vienen,'viene','vienen')} en esta base.<small>Se \${uno(r.vienen,'retiró','retiraron')}: \${r.porDia.map(x=>\`<b>\${fmt(x.n)}</b> el \${diaMes(x.dia)}\`).join(' · ')}.</small><small>\${r.reactiva?\`Quedan así: \${partesReactivados(R.reactivadosEn)}. Conservan la gestión que tenían.\`:\`No se \${uno(r.vienen,'reactiva: sigue retirado','reactivan: siguen retirados')} y esta carga no \${uno(r.vienen,'lo','los')} cambia.\`}</small></span></label>\`:'')
    + (b.salen?\`<label class="sta-op"><input type="checkbox" id="cgSacar" \${b.saca?'checked':''} onchange="elegirEnCarga('sacar',this.checked)"><span><b>Sacar de las bandejas \${fmt(b.salen)} \${uno(b.salen,'caso','casos')}</b> que ya no \${uno(b.salen,'está','están')} «En proceso» o «Sin contacto».<small>De: \${listaDe(b.porAsesora)}.</small><small>Su Estado nuevo: \${listaDe(Object.entries(b.porEstado).sort((x,y)=>y[1]-x[1]).map(([nombre,n])=>({nombre,n})))}.</small><small>\${b.saca?'Quedan «Fuera de gestión».':\`No \${uno(b.salen,'sale: queda','salen: quedan')} en su bandeja, con el Estado que \${uno(b.salen,'tiene','tienen')} hoy. La próxima carga lo vuelve a preguntar.\`}</small></span></label>\`:'');
}
`);
L("${R.salieron===1?'sale':'salen'} de la gestión y de la bandeja de su asesora`:''}", "${R.salieron===1?'sale':'salen'} de la gestión`:''}");
L("    + (R.reactivados?`<div class=\"msg ok\">Los que se reactivan (retirados ${esc(R.retiradosEl)}) quedan así: ${partesReactivados(R.reactivadosEn)}.</div>`:'')\n    + avisoNumeros(R,['carga','cargan']);", "    + opcionesCarga(R)\n    + avisoNumeros(R,['carga','cargan']);");
L("  let R; try{ R=await API.cargar(file, p.cols, p.objs, p.firma); }catch(e){ box.innerHTML=`<div class=\"msg err\">No se pudo guardar: ${esc(e.message)}</div>`; return; }\n", `  let R; try{ R=await API.cargar(file, p.cols, p.objs, p.firma, {reactivar:p.reactivar,sacar:p.sacar}); }catch(e){
    if(e.status===409&&!cargaPendiente&&/cambió desde la revisión/.test(e.message)){ cargaPendiente=p; return revisarPendiente('La base cambió mientras revisabas: no se guardó nada. Estas son las cifras de ahora.'); }
    box.innerHTML=\`<div class="msg err">No se pudo guardar: \${esc(e.message)}</div>\`; return; }
`);
L("let cargaPendiente=null; // la carga revisada que espera el sí\n", "let cargaPendiente=null; // la carga revisada que espera el sí\nlet borrando=null; // la carga que se está por eliminar, con su revisión\n");
// ── Eliminar una carga ──
funcion('pedirBorrarCarga', `async function pedirBorrarCarga(id){ if(!S.cargas.some(c=>c.id===id)) return; borrando={id,conservar:true}; await revisarBorrado(); }
// El servidor la elimina de prueba y la deshace: así dice exactamente de qué bandejas salen casos.
async function revisarBorrado(aviso){
  const b=borrando; if(!b) return; const n=b.n=(b.n||0)+1; b.firma='';
  let R; try{ R=await API.revisarEliminar(b.id,b.conservar); }catch(e){ if(borrando===b) cerrarBorrado(); toast('No se pudo revisar: '+e.message); return; }
  if(borrando!==b||b.n!==n) return;
  b.firma=R.firma; pintarBorrado(R,aviso);
}
function cerrarBorrado(){ borrando=null; cerrarModal(); }
function conservarAlBorrar(on){ if(!borrando) return; borrando.conservar=!!on; return revisarBorrado(); }
function siBorrar(on){ $('borrarSi').disabled=!on; }
function pintarBorrado(R,aviso){
  const cg=S.cargas.find(c=>c.id===borrando.id)||{}, p=R.porParte, en=R.bandejas.reduce((s,x)=>s+x.n,0), quienes=R.bandejas.length, casos=n=>\`\${fmt(n)} \${n===1?'caso':'casos'}\`;
  const de=\`de la bandeja de \${quienes===1?'una asesora':fmt(quienes)+' asesoras'}\`, seVan=R.gestionadosDe.reduce((s,x)=>s+x.n,0);
  $('modal').innerHTML = \`<div class="modal-bg" onclick="if(event.target===this)cerrarBorrado()"><div class="modal sta-elim" role="dialog" aria-modal="true" aria-label="Eliminar carga" style="width:min(560px,100%)">
    <header><h3>Eliminar carga</h3><button class="x" aria-label="Cerrar" onclick="cerrarBorrado()">×</button></header>
    <div class="bd">
      <p style="margin-top:0"><b>\${esc(cg.archivo||'')}</b><br><span class="muted">Cargada el \${verFecha(cg.fecha,true)}</span></p>
      \${aviso?\`<div class="msg err" style="margin:0 0 12px">\${esc(aviso)}</div>\`:''}
      <div class="kpis sta-rev" style="margin:0 0 12px">\${[['Disponibles',p.sinAsignar],['En bandejas',p.asignadoPendiente],['Gestionados',p.gestionado],['Fuera de gestión',p.fuera]].map(([a,b])=>\`<div class="kpi"><small>\${a}</small><b>\${fmt(b)}</b></div>\`).join('')}</div>
      <div class="msg \${en?'err':'ok'}" style="margin:0 0 12px">\${en?\`<b>\${en===1?'Sale':'Salen'} \${casos(en)} \${de}:</b> \${listaDe(R.bandejas)}.\`:'Ningún caso de esta carga está en la bandeja de una asesora.'}</div>
      <p class="muted">Se borran de la base \${casos(R.eliminados)} de los que entraron con esta carga\${R.conservados?\` y se conservan \${fmt(R.conservados)} gestionados\`:''}.\${seVan?\` También se borran gestionados: \${listaDe(R.gestionadosDe)}.\`:''}</p>
      \${R.vuelvenARetirados||R.seQuedan?\`<p class="muted">Los que esta carga reactivó no se borran: vuelven a quedar retirados <b>\${fmt(R.vuelvenARetirados)}</b>\${R.seQuedan?\` y se quedan en la STA <b>\${fmt(R.seQuedan)}</b>, porque ya tienen una gestión nueva o su retiro se devolvió\`:''}.</p>\`:''}
      \${p.gestionado?\`<label class="sta-op"><input type="checkbox" id="conservarGes" \${borrando.conservar?'checked':''} onchange="conservarAlBorrar(this.checked)"><span>Conservar los \${fmt(p.gestionado)} casos ya gestionados (con su codificación)</span></label>\`:''}
      \${en?\`<label class="sta-op"><input type="checkbox" id="borrarOk" onchange="siBorrar(this.checked)"><span><b>Sí, sacar \${casos(en)} \${de}</b></span></label>\`:''}
      <p class="muted" style="font-size:12px;margin-bottom:0">Después podrás volver a montar la base correcta; los números eliminados se cargarán como nuevos.</p>
    </div>
    <footer><button class="btn" onclick="cerrarBorrado()">Cancelar</button><button class="btn peligro sta-borrar" id="borrarSi" \${en?'disabled':''} onclick="borrarCarga()">\${en?\`Eliminar y sacar \${casos(en)} de bandejas\`:'Eliminar'}</button></footer>
  </div></div>\`;
}
`);
funcion('borrarCarga', `async function borrarCarga(){
  const b=borrando; if(!b||!b.firma) return; const {firma}=b; b.firma=''; // un doble clic no la elimina dos veces
  let r; try{ r=await API.borrarCarga(b.id,b.conservar,firma); }catch(e){
    if(e.status===409&&borrando===b&&/cambiaron desde la revisión/.test(e.message)){ await refrescar(); if(S.cargas.some(c=>c.id===b.id&&!c.eliminadaAt)) return revisarBorrado(e.message); }
    if(borrando===b) cerrarBorrado(); toast('No se pudo eliminar: '+e.message); await refrescar(); pintarBase(); return; }
  cerrarBorrado(); await refrescar(); pintarBase();
  $('cargaMsg').innerHTML=\`<div class="msg ok">Se eliminaron <b>\${r.eliminados}</b> casos de la carga.\${r.conservados?\` Se conservaron <b>\${r.conservados}</b> gestionados.\`:''}\${r.vuelvenARetirados?\` Reactivados que volvieron a quedar retirados: <b>\${r.vuelvenARetirados}</b>.\`:''}\${r.seQuedan?\` Reactivados que se quedan en la STA: <b>\${r.seQuedan}</b>.\`:''}</div>\`;
}
`);
// ── Movimientos entre asesoras ──
M(`        <div id="gsCambios"></div>
      </div>
`, `        <div id="gsCambios"></div>
      </div>
      <div class="card sta-cambios" style="margin-top:16px">
        <h3>Movimientos entre asesoras</h3>
        <p class="muted" style="margin-top:0;font-size:12px">De qué asesora salió cada caso, a cuál llegó, quién lo hizo y cuándo. Si buscas un caso arriba, aquí quedan todos sus movimientos, de cualquier fecha; si no, los de las fechas elegidas. <span id="gsMovDesde"></span></p>
        <div id="gsMov"></div>
      </div>
`);
L("function pintarGestSup(){\n  pintarCambios();\n", "function pintarGestSup(){\n  pintarCambios(); pedirMovimientos();\n");
L("function gestSupLista(){\n", `// Se leen aparte de la base, al dejar de escribir en el buscador. Vale solo la última respuesta.
let movPide=0, movEspera=0, movPag=1;
function pedirMovimientos(){ movPag=1; clearTimeout(movEspera); movEspera=setTimeout(leerMovimientos,300); }
function pagMovimientos(d){ movPag+=d; return leerMovimientos(); }
async function leerMovimientos(){
  const box=$('gsMov'), yo=++movPide, q=$('gsQ').value.trim(); if(!box) return;
  let R; try{ R=await API.movimientos(q?{buscar:q,pagina:movPag}:{desde:$('gsD').value,hasta:$('gsH').value,pagina:movPag}); }
  catch(e){ if(yo===movPide) box.innerHTML=\`<p class="muted" style="margin:0">No se pudieron leer los movimientos: \${esc(e.message)}</p>\`; return; }
  if(yo!==movPide) return;
  $('gsMovDesde').textContent=R.desde?\`Se registran desde el \${diaMes(R.desde)}.\`:'Se registran desde que se instaló esta versión.';
  if(!R.total){ box.innerHTML=\`<p class="muted" style="margin:0">\${q?'Ese caso no tiene movimientos registrados.':'No hay movimientos con estas fechas.'}</p>\`; return; }
  const pags=Math.ceil(R.total/R.porPagina), quien=(t,es)=>es?\`<b>\${esc(t)}</b>\`:\`<span class="muted">\${esc(t)}</span>\`;
  box.innerHTML=\`<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Salió de</th><th>Llegó a</th><th>Cómo</th><th>Hecho por</th></tr></thead><tbody>
    \${R.filas.map(x=>\`<tr><td class="nw">\${verFecha(x.fecha)}</td><td class="nw">\${x.fecha.slice(11,19)}</td><td class="nw">\${esc(x.numero)}</td><td>\${quien(x.de,x.deAsesora)}\${x.gestionado?' <span class="muted">(gestionado)</span>':''}</td><td>\${quien(x.a,x.aAsesora)}</td><td>\${esc(x.motivo)}\${x.detalle?\`<br><small class="muted">\${esc(x.detalle)}</small>\`:''}</td><td>\${esc(x.por||'Sin dato')}</td></tr>\`).join('')}
  </tbody></table></div><div class="fila" style="margin-top:8px"><span class="muted" style="font-size:12px">\${fmt(R.total)} \${R.total===1?'movimiento':'movimientos'}\${pags>1?\` · página \${fmt(R.pagina)} de \${fmt(pags)}\`:''}</span>\${pags>1?\`<button class="btn sm" type="button" \${R.pagina>1?'':'disabled'} onclick="pagMovimientos(-1)">Más nuevos</button><button class="btn sm" type="button" \${R.pagina<pags?'':'disabled'} onclick="pagMovimientos(1)">Más viejos</button>\`:''}</div>\`;
}
function gestSupLista(){
`);
// ── «Regresar por codificación»: qué cuenta el número ──
M(`<p class="muted" style="margin:-4px 0 10px;font-size:12px">Los casos vuelven a la bolsa libre para reasignarlos;`, `<div class="gs-exp hidden" id="gsRegExp"></div>
      <p class="muted" style="margin:-4px 0 10px;font-size:12px">Los casos vuelven a la bolsa libre para reasignarlos;`);
L("  const info=$('gsRegInfo'); if(!info) return;\n", "  explicarRegresar(mal?'':t);\n  const info=$('gsRegInfo'); if(!info) return;\n");
L("function marcarGest(id,on){", `// El número de «Regresar por codificación» cuenta los casos que HOY siguen en Gestionados con ella. Las demás gestiones con esos filtros ya no
// están ahí: se devolvieron (la gestión guarda qué día y quién) o el caso se volvió a gestionar.
function cuentaRegresar(t){
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), dias=new Map(), r={total:0,siguen:0,devueltas:0,otras:0};
  Object.values(S.casos).forEach(c=>{
    if((sv&&String(c['Servicio']||'').trim()!==sv)||(regCups&&!regCups.has(cupsSTA(c)))) return;
    if(c._estado==='gestionado'&&c._tipi===t&&enRangoRegresar(c,rg)){ r.total++; r.siguen++; }
    (c._prev||[]).forEach(p=>{ if(!p||p.tipi!==t||!p.fg||!enRangoRegresar({_fg:p.fg},rg)) return; r.total++;
      if(!p.regresado){ r.otras++; return; }
      r.devueltas++; const k=String(p.regresado).slice(0,10)+'|'+(p.por||'Sin dato'); dias.set(k,(dias.get(k)||0)+1); });
  });
  r.dias=[...dias].sort().map(([k,n])=>({dia:k.slice(0,10),por:k.slice(11),n}));
  return r;
}
function explicarRegresar(t){
  const box=$('gsRegExp'); if(!box) return; box.classList.toggle('hidden',!t); if(!t){ box.innerHTML=''; return; }
  const r=cuentaRegresar(t), rt=rangoRegresarTxt(rangoRegresar()).replace('gestionados ',''), v=(n,a,z)=>\`<b>\${fmt(n)}</b> \${n===1?a:z}\`;
  const partes=[v(r.siguen,'sigue ahí','siguen ahí')].concat(r.devueltas?[v(r.devueltas,'se devolvió','se devolvieron')]:[],r.otras?[v(r.otras,'es de un caso que se volvió a gestionar o venía en el Excel histórico','son de casos que se volvieron a gestionar o venían en el Excel histórico')]:[]);
  box.innerHTML=\`<b>Qué cuenta «\${esc(t)}»:</b> los casos que hoy siguen en Gestionados con esa codificación, por la fecha de esa última gestión. \`
    + \`\${rt?rt.charAt(0).toUpperCase()+rt.slice(1):'En todas las fechas'} hubo \${v(r.total,'gestión','gestiones')}: \${partes.length>1?partes.slice(0,-1).join(', ')+' y '+partes[partes.length-1]:partes[0]}.\`
    + (r.dias.length?\`<br><b>Quién las devolvió:</b> \${r.dias.map(x=>\`\${diaMes(x.dia)}, \${esc(x.por)}: <b>\${fmt(x.n)}</b>\`).join(' · ')}.\`:'')
    + '<br><small>No incluye los casos retirados ni los de una carga eliminada.</small>';
}
function marcarGest(id,on){`);
css = css.replace(/\n$/, '') + `
/* 28/12/2026: lo que se elige antes de guardar o eliminar una carga */
.sta-op{display:flex;gap:10px;align-items:flex-start;margin-top:12px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;cursor:pointer}
.sta-op input{flex:0 0 auto;width:18px;height:18px;margin:2px 0 0}
.sta-op span{min-width:0;overflow-wrap:anywhere}
.sta-op small{display:block;margin-top:4px;font-size:12.5px;color:var(--muted)}
.sta-borrar{background:var(--red);color:#fff;border-color:var(--red)}
.sta-borrar:disabled{opacity:.55}
.gs-exp{margin:-2px 0 12px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-size:13.5px;line-height:1.5}
.gs-exp small{color:var(--muted)}
/* La ventana de eliminar: baja solo el contenido; los botones quedan siempre a la vista */
.sta-elim{display:flex;flex-direction:column;overflow:hidden}
.sta-elim .bd{flex:1 1 auto;min-height:0;overflow:auto}
.sta-elim footer{flex:0 0 auto}
.sta-elim footer .btn{white-space:normal}
`;

// 8u) «No contesta»: dónde están hoy y filtro «Última codificación» (pedido de Edwin, 29/12/2026). La torta cuenta los casos de una codificación
// aunque ya se hayan devuelto; «Regresar por codificación», solo los que siguen en Gestionados. La explicación dice dónde está hoy cada uno
// de los que cuenta la torta (la suma da siempre su número). Y al asignar y en «Ver listado» se puede elegir la última codificación, de
// cualquier mes: la misma de la columna «Última codificación» (_ult, sale de sta_gestiones). El servidor filtra igual (_pasaUltima).
L("cups:null, ingD:''", "cups:null, ult:'', ingD:''");
L("F.cups=null; pintarPanelAsig(); }", "F.cups=null; F.ult=''; pintarPanelAsig(); }");
L("    if(sin!=='ent' && F.ent", "    if(sin!=='ult' && F.ult && !pasaUltima(c,F.ult)) return false;\n    if(sin!=='ent' && F.ent");
L("function filtrar(sin){", `// El filtro: '' = todas, 'sin' = sin gestiones, '|codificación' = de cualquier mes, 'AAAA-MM|codificación' = de ese mes.
function pasaUltima(c,v){ if(!v) return true; const u=c._ult; if(v==='sin') return !u; const i=v.indexOf('|'); return !!u&&u.tipi===v.slice(i+1)&&(!i||String(u.fg).slice(0,7)===v.slice(0,i)); }
function mesUltima(m){ return (NOMBRE_MES[Number(m.slice(5,7))-1]||'').toLowerCase()+' de '+m.slice(0,4); }
function textoUltima(v){ if(v==='sin') return 'sin gestiones'; const i=v.indexOf('|'); return 'con última codificación «'+v.slice(i+1)+'» '+(i?'de '+mesUltima(v.slice(0,i)):'de cualquier mes'); }
function opcionesUltima(l,sel){ // cada codificación con sus casos: todos los meses y mes por mes, del más nuevo al más viejo
  const m=new Map(); let sin=0;
  l.forEach(c=>{ const u=c._ult; if(!u){ sin++; return; } const k=String(u.fg).slice(0,7), x=m.get(u.tipi)||new Map(); x.set(k,(x.get(k)||0)+1); m.set(u.tipi,x); });
  if(sel&&sel!=='sin'){ const i=sel.indexOf('|'), t=sel.slice(i+1), x=m.get(t)||new Map(); if(i&&!x.has(sel.slice(0,i))) x.set(sel.slice(0,i),0); m.set(t,x); } // la elegida se queda, aunque ya no tenga casos
  const op=(v,t,n)=>\`<option value="\${esc(v)}" \${v===sel?'selected':''}>\${esc(t)} (\${fmt(n)})</option>\`;
  return \`<option value="">Todas</option>\${op('sin','Sin gestiones',sin)}\`
    +[...m].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([t,x])=>\`<optgroup label="\${esc(t)}">\${op('|'+t,t+' · todos los meses',[...x.values()].reduce((a,b)=>a+b,0))}\${[...x].sort((a,b)=>a[0]<b[0]?1:-1).map(([k,n])=>op(k+'|'+t,t+' · '+mesUltima(k),n)).join('')}</optgroup>\`).join('');
}
function elegirUltima(v){ F.ult=v; pintarPanelAsig(); const s=$('fUlt'); if(s) s.focus(); }
function filtrar(sin){`);
L("      ${rango('Fecha Ingreso Sta','ingD','ingH')}\n", "      <label class=\"f\">Última codificación<select class=\"inp\" id=\"fUlt\" onchange=\"elegirUltima(this.value)\"></select></label>\n      ${rango('Fecha Ingreso Sta','ingD','ingH')}\n");
L("  el.textContent=n.toLocaleString('es-CO');\n  const c=parseInt(F.cant)||0, info=$('asigInfo');", "  el.textContent=n.toLocaleString('es-CO');\n  const su=$('fUlt'); if(su) su.innerHTML=opcionesUltima(filtrar('ult'),F.ult);\n  const c=parseInt(F.cant)||0, info=$('asigInfo');");
L("casos (los más antiguos por Fecha Ingreso Sta).`;", "casos${F.ult?' '+textoUltima(F.ult):''} (los más antiguos por Fecha Ingreso Sta).`;");
L("  if(c>disp.length) return avisoCantidad(c,disp.length);\n", `  if(c>disp.length) return avisoCantidad(c,disp.length);
  if(F.ult && !await confirmar(\`Con estos filtros hay \${fmt(disp.length)} \${disp.length===1?'caso':'casos'} sin asignar \${textoUltima(F.ult)}. Se \${c===1?'asignará 1':'asignarán '+fmt(c)} a \${nombreAgente(agSel)}\${c<disp.length?', empezando por los más antiguos':''}. ¿Continuar?\`,{titulo:'Asignar casos',ok:'Asignar '+fmt(c)})) return;
`);
L("casos, pero con los filtros seleccionados solo existen <b>${existen.toLocaleString('es-CO')}</b> disponibles.</p>", "casos, pero con los filtros seleccionados solo existen <b>${existen.toLocaleString('es-CO')}</b> disponibles${F.ult?' '+esc(textoUltima(F.ult)):''}.</p>");
L("cups:F.cups?[...F.cups]:null,ingD:", "cups:F.cups?[...F.cups]:null,ultima:F.ult||null,ingD:");
// «Ver listado» y su Excel
L("&&(!sv||String(c['Servicio']||'').trim()===sv)); }\nfunction verSinAsignar(){", "&&(!sv||String(c['Servicio']||'').trim()===sv)&&(sinUlt||pasaUltima(c,($('saUlt')||{}).value||''))); }\nfunction verSinAsignar(){");
L("function sinAsignarLista(){", "function sinAsignarLista(sinUlt){ // sinUlt: sin aplicar «Última codificación» (para armar sus opciones)\n ");
L("+opcionesServicio(servs,'')+'</select></label>'\n    +'<span style=\"flex:1\"></span><button class=\"btn pri\" type=\"button\" onclick=\"exportarSinAsignar()\"", "+opcionesServicio(servs,'')+'</select></label>'\n    +'<label class=\"f\">Última codificación<select class=\"inp\" id=\"saUlt\" onchange=\"pintarSinAsignar()\"></select></label>'\n    +'<span style=\"flex:1\"></span><button class=\"btn pri\" type=\"button\" onclick=\"exportarSinAsignar()\"");
L("  const l=sinAsignarLista(), max=200, vis=l.slice(0,max);\n  $('saInfo').textContent=l.length.toLocaleString('es-CO')+' casos sin asignar'+", "  const su=$('saUlt'), v=su.value; su.innerHTML=opcionesUltima(sinAsignarLista(true),v);\n  const l=sinAsignarLista(), max=200, vis=l.slice(0,max);\n  $('saInfo').textContent=l.length.toLocaleString('es-CO')+' casos sin asignar'+(v?' '+textoUltima(v):'')+");
L("<th>Descripcion Cups</th><th>Estado</th><th>Fecha Ingreso Sta</th><th>Fecha Expiracion</th></tr></thead><tbody>'\n    +vis.map(", "<th>Descripcion Cups</th><th>Estado</th><th>Última codificación</th><th>Fecha Ingreso Sta</th><th>Fecha Expiracion</th></tr></thead><tbody>'\n    +vis.map(");
L("+'</td><td>'+esc(c['Estado']||'')+'</td><td class=\"nw\">'+verFecha(c['Fecha Ingreso Sta'],true)", "+'</td><td>'+esc(c['Estado']||'')+'</td><td>'+(c._ult?tagTipi(c._ult.tipi)+'<br><small class=\"muted nw\">'+mesUltima(String(c._ult.fg).slice(0,7))+'</small>':'<span class=\"muted\">Sin gestiones</span>')+'</td><td class=\"nw\">'+verFecha(c['Fecha Ingreso Sta'],true)");
L("  const ws=XLSX.utils.json_to_sheet(l.map(filaExcelSTA)), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Sin asignar');\n  XLSX.writeFile(wb,nombreArchivoSTA('Sin_asignar_STA_'+ahora().slice(0,10)+(sv?'_'+sv:'')));", "  const ult=($('saUlt')||{}).value||'', filas=l.map(c=>Object.assign(filaExcelSTA(c),{'Última codificación':c._ult?c._ult.tipi:'', 'Mes última codificación':c._ult?mesUltima(String(c._ult.fg).slice(0,7)):''}));\n  const ws=XLSX.utils.json_to_sheet(filas), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Sin asignar');\n  XLSX.writeFile(wb,nombreArchivoSTA('Sin_asignar_STA_'+ahora().slice(0,10)+(sv?'_'+sv:'')+(ult?'_'+textoUltima(ult).replace('con última codificación ',''):'')));");
// Dónde están hoy: los mismos casos que cuenta la torta (la gestión actual y las anteriores que cuentan, una por caso y mes)
L("function explicarRegresar(t){", `function dondeEstan(t){
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), r={total:0,aqui:0,bandeja:0,libres:0,fuera:0,otra:0,repetidos:0};
  Object.values(S.casos).forEach(c=>{
    if((sv&&String(c['Servicio']||'').trim()!==sv)||(regCups&&!regCups.has(cupsSTA(c)))) return;
    let n=0;
    if(c._estado==='gestionado'&&c._tipi===t&&enRangoRegresar(c,rg)){ n++; r.aqui++; }
    (c._prev||[]).forEach(p=>{ if(!p||!p.cuenta||!p.fg||p.tipi!==t||!enRangoRegresar({_fg:p.fg},rg)) return;
      n++; r[c._estado==='gestionado'?'otra':c._estado==='fuera'?'fuera':c._agente?'bandeja':'libres']++; });
    r.total+=n; if(n>1) r.repetidos++;
  });
  return r;
}
function explicarRegresar(t){`);
L("  box.innerHTML=`<b>Qué cuenta «${esc(t)}»:</b>", `  const h=dondeEstan(t), li=(n,x)=>\`<li><b>\${fmt(n)}</b> \${x}</li>\`;
  box.innerHTML=(h.total?\`<b>Dónde están hoy:</b> la torta de codificaciones cuenta \${v(h.total,'caso','casos')} «\${esc(t)}» con estas fechas.
    <ul class="gs-hoy">\${li(h.aqui,h.aqui===1?'sigue aquí, en Gestionados':'siguen aquí, en Gestionados')}\${li(h.bandeja,'en bandejas de asesoras, pendientes')}\${li(h.libres,h.libres===1?'disponible, sin asignar':'disponibles, sin asignar')}\${li(h.fuera,'fuera de gestión, por su Estado')}\${h.otra?li(h.otra,'en Gestionados, con otra gestión de un mes posterior'):''}</ul>\`
    +(h.repetidos?\`<small>\${v(h.repetidos,'caso cuenta','casos cuentan')} en más de un mes, igual que en la torta.</small>\`:'')+(h.libres?'<small>Para asignar los disponibles: «Agentes y asignación», filtro «Última codificación».</small>':''):'')
    + \`<div\${h.total?' class="gs-antes"':''}><b>Qué cuenta «\${esc(t)}»:</b>`);
L("    + '<br><small>No incluye los casos retirados ni los de una carga eliminada.</small>';", "    + '<br><small>No incluye los casos retirados ni los de una carga eliminada.</small></div>';");
css = css.replace(/\n$/, '') + "\n.gs-hoy{list-style:none;display:flex;flex-wrap:wrap;gap:6px 18px;margin:6px 0 8px;padding:0}\n.gs-exp>small{display:block}\n.gs-hoy b{font-size:15px;font-variant-numeric:tabular-nums}\n.gs-antes{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}\n#fUlt,#saUlt{width:100%;min-width:0}\n#saUlt{max-width:360px}\n@media(max-width:900px){.asig{grid-template-columns:minmax(0,1fr)}#asigPanel .kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important}#asigPanel .grid-f>*{min-width:0}}\n";

// 8v) Unir casos repetidos y cambiar la entidad de un caso (decisión de Edwin, 29/12/2026; server/orlant-sta-unir.js y corregirEntidad). La misma
// autorización en dos casos, uno con los ceros de adelante y otro sin ellos. En la misma tarjeta de «Corregir números», solo para el administrador:
// la pareja comparada, «Revisar» (no escribe), qué gestiones quedan y qué cifras cambian, el motivo, «Unir» y las uniones hechas con «Revertir».
M(`        <div id="corLista"></div>
`, `        <div id="corLista"></div>
        <h4 class="sta-sub">Unir casos repetidos</h4>
        <p class="muted" style="margin:0 0 8px">La misma autorización en dos casos, uno con los ceros de adelante y otro sin ellos. Se queda el que tiene los ceros, con las gestiones y las citas de los dos. El otro queda retirado con «Unido a …», y «Revertir» los deja como estaban.</p>
        <div id="uniLista"></div>
        <div id="uniMsg" role="status" aria-live="polite"></div>
        <div id="uniHechas"></div>
        <h4 class="sta-sub">Cambiar la entidad de un caso</h4>
        <p class="muted" style="margin:0 0 8px">Para un caso que la base trajo con otra entidad. Cambia solo ese dato, y una carga no lo devuelve.</p>
        <div class="fila sta-ent">
          <label class="f">Número de autorización<input class="inp" id="entNum" maxlength="80" autocomplete="off"></label>
          <label class="f">Entidad correcta<select class="inp" id="entSel"></select></label>
          <button type="button" class="btn" onclick="revisarEntidad()">Revisar</button>
        </div>
        <div id="entMsg" role="status" aria-live="polite"></div>
`);
L("  if(S.puedeRetirar) pintarCorrecciones();\n", "  if(S.puedeRetirar){ pintarCorrecciones(); pintarUniones(); pintarEntidades(); } // 29/12/2026: + unir repetidos y la entidad\n");
L("`<button class=\"btn sm\" type=\"button\" onclick=\"devolverRetiro('${x.id}')\">Devolver</button>`", "x.deUnion?'<span class=\"muted\" style=\"font-size:12px\">Se devuelve con «Revertir» la unión</span>':`<button class=\"btn sm\" type=\"button\" onclick=\"devolverRetiro('${x.id}')\">Devolver</button>`");
L('async function numerosRetirados(){', `// 29/12/2026 (decisión de Edwin): «Unir casos repetidos», solo el administrador.
let repetidas=[], unionPendiente=null, entidadPendiente=null;
async function pintarUniones(){
  let r; try{ r=await API.uniones(); }catch(e){ $('uniLista').innerHTML=\`<div class="msg err">No se pudo leer la lista de casos repetidos: \${esc(e.message)}</div>\`; return; }
  repetidas=(r&&r.repetidas)||[]; const l=(r&&r.uniones)||[];
  $('uniLista').innerHTML=repetidas.length?repetidas.map((p,i)=>tablaPareja(p,i)).join(''):'<p class="muted" style="margin:0">Hoy no hay casos repetidos.</p>';
  $('uniHechas').innerHTML=l.length?\`<h4 style="margin:14px 0 6px">Uniones hechas</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Se unió</th><th>Se quedó</th><th>Gestiones que pasaron</th><th>Motivo</th><th>Quién</th><th></th></tr></thead><tbody>\${l.map(x=>\`<tr><td class="nw">\${verFecha(x.fecha,true)}</td><td class="nw">\${esc(x.seVa)}</td><td class="nw">\${esc(x.queda)}</td><td>\${fmt(x.gestiones)}</td><td>\${esc(x.motivo)}</td><td>\${esc(x.por)}</td><td class="nw">\${x.revertidaAt?\`<span class="tag">Revertida</span> <span class="muted" style="font-size:12px">\${verFecha(x.revertidaAt,true)}\${x.revertidaPor?' · '+esc(x.revertidaPor):''}</span>\`:\`<button class="btn sm" type="button" onclick="revertirUnion('\${x.id}')">Revertir</button>\`}</td></tr>\`).join('')}</tbody></table></div>\`:'';
}
const DONDE_UNION={sinAsignar:'Sin asignar',asignadoPendiente:'Pendiente',gestionado:'Gestionado',fuera:'Fuera de gestión',retirado:'Retirado'};
function tablaPareja(p,i){
  const filas=[['Número',c=>\`<b>\${esc(c.numero)}</b>\`],['Dónde está',c=>DONDE_UNION[c.parte]||''],['Estado',c=>esc(c.estado||'(vacío)')],['Asesora',c=>esc(c.asesora||'—')],['Gestiones',c=>fmt(c.gestiones)],['Citas',c=>fmt(c.citas)],
    ['Última gestión',c=>c.ultima?\`\${verFecha(c.ultima.fg,true)} · \${esc(c.ultima.tipi)}\`:'—'],['Entró',c=>verFecha(c.carga)]];
  return \`<div class="tw sta-uni"><table><thead><tr><td></td>\${p.casos.map(c=>\`<th scope="col">\${c.numero===p.queda?'Se queda':c.numero===p.seVa?'Se une':'Repetido'}</th>\`).join('')}</tr></thead><tbody>\${filas.map(([t,f])=>\`<tr><th scope="row">\${t}</th>\${p.casos.map(c=>\`<td>\${f(c)}</td>\`).join('')}</tr>\`).join('')}</tbody></table></div>\`
    + (p.porQueNo?\`<div class="msg warn" style="margin:6px 0 14px">\${esc(p.porQueNo)}.</div>\`:\`<div class="fila" style="margin:6px 0 14px"><button type="button" class="btn" onclick="revisarUnion(\${i})">Revisar la unión</button></div>\`);
}
async function revisarUnion(i){
  const p=repetidas[i], box=$('uniMsg'); if(!p) return;
  unionPendiente=null; box.innerHTML='<div class="msg warn">Revisando (no se cambia nada)…</div>';
  let R; try{ R=await API.unir(p.seVa,p.queda,'',true); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  unionPendiente={ seVa:p.seVa, queda:p.queda, firma:R.firma };
  box.innerHTML=resumenUnion(R)+\`<label class="f" style="margin:10px 0">Motivo<input class="inp" id="uniMotivo" maxlength="200" placeholder="Por qué se unen (queda en el registro)"></label><div class="fila"><button type="button" class="btn pri" onclick="confirmarUnion()">Unir los dos casos</button><button type="button" class="btn" onclick="cancelarUnion()">Cancelar</button></div>\`;
}
function resumenUnion(R){
  const a=R.cifras.antes, d=R.cifras.despues, de=(x,y)=>x===y?fmt(x):\`\${fmt(x)} → \${fmt(y)}\`, u=R.unido;
  return \`<div class="msg \${R.dryRun?'warn':'ok'}">\${esc(R.mensaje)}.\${u.estadoDe==='seVa'&&R.seVa.estado!==R.queda.estado?\` El Estado es el de \${esc(R.seVa.numero)}, que cambió después (\${verFecha(R.seVa.estadoDesde,true)}).\`:''}</div>\`
    + (R.difieren.length?\`<div class="msg warn">Estas columnas de la base no son iguales en los dos; quedan las de \${esc(R.queda.numero)}: \${R.difieren.map(x=>\`\${esc(x.columna)} («\${esc(x.seVa||'vacía')}» y «\${esc(x.queda||'vacía')}»)\`).join(', ')}.</div>\`:'')
    + \`<h4 style="margin:14px 0 6px">\${esc(u.numero)}: \${fmt(u.gestiones)} \${u.gestiones===1?'gestión':'gestiones'} · \${esc(u.asesora||'sin asesora')}</h4><div class="tw" style="max-height:320px"><table><thead><tr><th>Fecha y hora</th><th>Codificación</th><th>Asesora</th><th>Citas</th><th>Estaba en</th></tr></thead><tbody>\${u.lista.map(g=>\`<tr><td class="nw">\${verFecha(g.fg,true)}</td><td>\${esc(g.tipi)}</td><td>\${esc(g.asesora||'sin dato')}</td><td>\${fmt(g.citas)}</td><td class="nw">\${esc(g.de==='seVa'?R.seVa.numero:R.queda.numero)}</td></tr>\`).join('')}</tbody></table></div>\`
    + \`<h4 style="margin:14px 0 6px">Qué \${R.dryRun?'cambiaría':'cambió'} en las cifras</h4><div class="kpis sta-retirar-kpis sta-uni-cifras">\${[['Casos',de(a.casos,d.casos)],['Gestionados',de(a.gestionados,d.gestionados)],['Gestiones guardadas',de(a.guardadas,d.guardadas)],['Citas en las gráficas',de(a.citas,d.citas)]].map(([t,v])=>\`<div class="kpi"><small>\${t}</small><b>\${v}</b></div>\`).join('')}</div>\`
    + (R.cambian.length?\`<div class="msg warn" style="font-size:13px">En las gráficas cada caso cuenta una gestión por mes, la última. Como \${R.dryRun?'serían':'son'} un solo caso: \${R.cambian.map(x=>\`\${mesTxt(x.mes)}, «\${esc(x.tipi)}» de \${esc(x.asesora)}: \${fmt(x.antes)} → \${fmt(x.despues)}\${x.citasAntes!==x.citasDespues?\` (citas \${fmt(x.citasAntes)} → \${fmt(x.citasDespues)})\`:''}\`).join('; ')}.</div>\`:'');
}
async function confirmarUnion(){
  const p=unionPendiente, box=$('uniMsg'); if(!p) return;
  const motivo=$('uniMotivo').value.trim(); if(!motivo){ toast('Escribe el motivo de la unión'); $('uniMotivo').focus(); return; }
  if(!await confirmar(\`¿Unir \${p.seVa} a \${p.queda}? Antes se hace un respaldo completo de la base, y «Revertir» deja los dos casos como estaban.\`,{titulo:'Unir casos repetidos',ok:'Unir'})) return;
  unionPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y uniendo…</div>';
  let R; try{ R=await API.unir(p.seVa,p.queda,motivo,false,p.firma); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo unir: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenUnion(R)+(R.respaldo?\`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes de unir: \${esc(R.respaldo)}</div>\`:'');
}
function cancelarUnion(){ unionPendiente=null; $('uniMsg').innerHTML='<div class="msg warn">No se unió nada.</div>'; }
async function revertirUnion(id){
  let R; try{ R=await API.revertirUnion(id,true); }catch(e){ toast('No se pudo revisar la unión: '+e.message); return; }
  if(!await confirmar(\`¿Revertir esta unión? \${R.seVa.numero} vuelve a ser un caso aparte, con \${fmt(R.seVa.gestiones)} \${R.seVa.gestiones===1?'gestión':'gestiones'}. \`
    + (R.queda.noEsta?\`\${R.queda.numero} ya no está en la base.\`:\`\${R.queda.numero} queda con \${fmt(R.queda.gestiones)}.\`+(R.nuevas?\` Lo que se hizo después de unir se queda en él (\${fmt(R.nuevas)}).\`:'')),{titulo:'Revertir unión',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirUnion(id,false),'No se pudo revertir'); await refrescar(); pintarBase(); if(r){ $('uniMsg').innerHTML=''; toast(r.mensaje); }
}
// La entidad correcta se elige entre las que ya están en la base, con cuántos casos tiene cada una: dos escrituras de la misma son dos.
function pintarEntidades(){
  const m=new Map(), s=$('entSel'), v=s.value; Object.values(S.casos).forEach(c=>{ const e=c['Entidad']; if(e) m.set(e,(m.get(e)||0)+1); });
  s.innerHTML='<option value="">Elige una</option>'+[...m].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([e,n])=>\`<option value="\${esc(e)}">\${esc(e)} (\${fmt(n)})</option>\`).join(''); s.value=m.has(v)?v:'';
}
async function revisarEntidad(){
  const numero=$('entNum').value.trim(), entidad=$('entSel').value, box=$('entMsg'); entidadPendiente=null;
  if(!numero||!entidad){ toast(numero?'Elige la entidad correcta':'Escribe el número de autorización'); $(numero?'entSel':'entNum').focus(); return; }
  box.innerHTML='<div class="msg warn">Revisando (no se cambia nada)…</div>';
  let R; try{ R=await API.corregirEntidad(numero,entidad,'',true); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo revisar: \${esc(e.message)}</div>\`; return; }
  entidadPendiente={ numero:R.numero, entidad:R.despues, firma:R.firma };
  box.innerHTML=\`<div class="msg warn">\${esc(R.mensaje)}. Servicio: \${esc(R.servicio||'(vacío)')} · Estado: \${esc(R.caso.estado||'(vacío)')} · gestiones: \${fmt(R.caso.gestiones||0)}. No cambia nada más.</div><label class="f" style="margin:10px 0">Motivo<input class="inp" id="entMotivo" maxlength="300" placeholder="Por qué se cambia (queda en el registro)"></label><div class="fila"><button type="button" class="btn pri" onclick="confirmarEntidad()">Cambiar la entidad</button><button type="button" class="btn" onclick="cancelarEntidad()">Cancelar</button></div>\`;
}
async function confirmarEntidad(){
  const p=entidadPendiente, box=$('entMsg'); if(!p) return;
  const motivo=$('entMotivo').value.trim(); if(!motivo){ toast('Escribe el motivo del cambio'); $('entMotivo').focus(); return; }
  if(!await confirmar(\`¿Cambiar la entidad de \${p.numero} a «\${p.entidad}»? Antes se hace un respaldo completo de la base.\`,{titulo:'Cambiar la entidad',ok:'Cambiar'})) return;
  entidadPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y cambiando la entidad…</div>';
  let R; try{ R=await API.corregirEntidad(p.numero,p.entidad,motivo,false,p.firma); }catch(e){ box.innerHTML=\`<div class="msg err">No se pudo cambiar: \${esc(e.message)}</div>\`; return; }
  await refrescar(); pintarBase(); $('entNum').value='';
  box.innerHTML=\`<div class="msg ok">Listo: \${esc(R.mensaje)}. Respaldo: \${esc(R.respaldo||'')}</div>\`;
}
function cancelarEntidad(){ entidadPendiente=null; $('entMsg').innerHTML='<div class="msg warn">No se cambió nada.</div>'; }
async function numerosRetirados(){`);
css = css.replace(/\n$/, '') + `
/* 29/12/2026: «Unir casos repetidos» y «Cambiar la entidad de un caso» (solo el administrador) */
.sta-sub{margin:18px 0 4px;padding-top:14px;border-top:1px solid var(--line);font-size:14px;color:var(--sta-titulo,var(--teal))}
.sta-uni{max-height:none}
.sta-uni table{table-layout:fixed}
.sta-uni thead td,.sta-uni tbody th{width:27%}
.sta-uni tbody th{position:static;white-space:normal;background:transparent;color:var(--muted);font-weight:500;padding:8px 10px;border-top:1px solid var(--sta-linea2,#eef2f4);vertical-align:top}
.sta-uni td{overflow-wrap:anywhere}
.sta-uni-cifras .kpi{padding:10px 12px}
.sta-uni-cifras .kpi b{font-size:16px;font-variant-numeric:tabular-nums}
.sta-ent{align-items:flex-end}
.sta-ent>.f{flex:1 1 220px}
`;

// 9) Manejadores en línea (onclick, onchange, oninput, onkeydown): sus llamadas pasan a STAapp.<función>.
// Revisión del SGSI, S8 (CSP, 21/12/2026): la CSP estricta no deja correr código en atributos. Cada manejador pasa a
// data-on…="…" (mismo texto) y lo atiende public/js/acciones.js (sin eval: solo llamadas con valores simples). Por eso
// las zonas de «soltar archivo» llaman a abrirArchivo(id) en vez de STAapp.$(id).click().
js = js.replace(/\n$/, '') + "\nfunction abrirArchivo(id){ $(id).click(); } // S8: abre el selector de archivo de una zona de carga\n";
const nombres = [...new Set([...js.matchAll(/(?:^|\n)(?:async )?function (\w+)\(/g)].map((m) => m[1]))];
const reLlamada = new RegExp('(^|[^.\\w$])(' + nombres.join('|') + ')\\(', 'g');
const prefijar = (s) => s.replace(/ on(click|change|input|keydown)="([^"]*)"/g, (all, ev, code) => ` on${ev}="${code.replace(reLlamada, '$1STAapp.$2(')}"`);
markup = prefijar(markup);
js = prefijar(js);
{
  const sinPrefijo = [...(markup + js).matchAll(/ on(?:click|change|input|keydown)="([^"]*)"/g)].map((m) => m[1]).filter((c) => !/STAapp\./.test(c) && !/^if\(event/.test(c));
  if (sinPrefijo.length) throw new Error('quedó un manejador sin STAapp: ' + sinPrefijo.slice(0, 3).join(' | '));
}
const aData = (t) => t.replace(/ on(click|change|input|keydown)="/g, ' data-on$1="');
markup = aData(markup);
js = aData(js);
{
  const quedan = [...(markup + js).matchAll(/[\s"'`]on(?:click|change|input|keydown|submit|load|error|focus|blur)\s*=\s*\\?["']/g)];
  if (quedan.length) throw new Error('quedó un manejador en línea (la CSP no lo deja correr): ' + quedan.slice(0, 3).map((m) => m[0]).join(' | '));
  const acciones = require(path.join(__dirname, '..', '..', 'public/js/acciones.js'));
  for (const m of (markup + js).matchAll(/ data-on(?:click|change|input|keydown)="([^"]*)"/g)) {
    const muestra = m[1].replace(/'\$\{[^}]*\}'/g, "'x'").replace(/\$\{[^}]*\}/g, '1');
    try { acciones.analizar(muestra); } catch (e) { throw new Error('acciones.js no entiende «' + m[1] + '»: ' + e.message); }
  }
}

const app = `// orlant-sta-app.js — Fase STA: «Gestión STA» de ORLANT (HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-sta.js desde docs/orlant/sta/Gestion_STA.html: no editar a mano.
// Cambios respecto al HTML, y nada más:
//   - sin SheetJS embebido (usa js/vendor/xlsx-0.20.3.full.min.js de la plataforma);
//   - corre dentro de un Shadow DOM (ROOT);
//   - lo que guardaba IndexedDB va a la API /api/orlant/sta (objeto API, orlant-sta.js); la vista
//     (supervisor, asesor o cliente: solo «Gráficas», de solo lectura) la decide el servidor;
//   - sin agregar/renombrar/eliminar ni cambiar de agente (son los ASESOR de ORLANT), sin respaldo,
//     restaurar ni borrar todo; «Descargar» el Excel de cada carga;
//   - los manejadores llaman a STAapp.<función> (un solo nombre global), en data-on…="…" (los atiende js/acciones.js:
//     la CSP no deja correr código en atributos).
/* eslint-disable */
var STA_MARKUP = ${JSON.stringify(markup)};

function staCrearApp(ROOT, API, ABIERTO, CERRAR){
${js.trim()}

var STAapp = { ${nombres.join(', ')}, $: $ };
if (typeof window !== 'undefined') window.STAapp = STAapp;
return { iniciar: iniciar, refrescar: refrescar, vista: function(){ return VISTA; }, activar: function(){ if (typeof window !== 'undefined') window.STAapp = STAapp; }, silenciar: function(){ clearInterval(sonando); document.title=TITULO; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { STA_MARKUP: STA_MARKUP, staCrearApp: staCrearApp };
`;
fs.writeFileSync(path.join(repo, 'public/js/orlant-sta-app.js'), app);
fs.writeFileSync(path.join(repo, 'public/css/orlant-sta-app.css'), css);
console.log('css', css.length, 'markup', markup.length, 'js', js.length, 'funciones', nombres.length);
