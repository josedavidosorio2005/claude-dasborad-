// trafico.js — InConexion Platform. Trafico de Llamadas (export real de
// Volvox, hoja DATA): carga por Excel (parseo + preview, mismo patron que
// cargas.js / metas.js NSD), mapeo de skills -> campana desde el panel de
// administracion, y el panel "trafico_combo" que consume el motor de
// dashboards genérico (dashboard-generic.js / dashboard-adapters.js) para
// la grafica combinada + filtros de cada dashboard de cliente.
//
// La logica pura (parseo del Excel, agregacion por granularidad) vive en
// trafico-logic.js, que se carga antes que este archivo — aqui solo hay
// codigo que toca el DOM / la API.

// ═══════════════════════════════════════════════════════════
// ADMIN — CARGA DE TRAFICO DESDE EXCEL (Volvox)
// ═══════════════════════════════════════════════════════════
// La plantilla individual (boton "Descargar plantilla" + GET
// /calidad/trafico/plantilla) se retiro de la interfaz (Fase "una sola
// plantilla por campana", 2026-09-16): la hoja "DATA" de Trafico ahora se
// descarga como parte de la plantilla consolidada de cualquier campana
// (cargas.js). El endpoint sigue existiendo en el servidor (nadie lo borro,
// solo dejo de estar enlazado) por si hace falta el archivo original
// aprobado por el cliente; subir un archivo aqui sigue funcionando igual,
// multi-skill y multi-campana en una sola carga.
var _tvParsed = null; // { archivoNombre, filas } listo para POST

async function procesarArchivoTrafico(input){
  var file = input.files && input.files[0];
  if(!file) return;

  var buf;
  try{ buf = await file.arrayBuffer(); }
  catch(e){ showToast('No se pudo leer el archivo'); input.value=''; return; }
  var wb, aoa;
  try{
    // cellNF:true (Fase 88): ver el comentario de cargas.js -- necesario
    // para que traficoParseFilas distinga una celda con formato de
    // porcentaje real de Excel de una numerica sin ese formato.
    wb = XLSX.read(new Uint8Array(buf), { type:'array', cellNF:true }); // sin cellDates: DATE se convierte a mano (trafico-logic.js), no depende de la zona horaria
    var sheetName = traficoElegirHoja(wb.SheetNames);
    var ws = wb.Sheets[sheetName];
    aoa = XLSX.utils.sheet_to_json(ws, { header:1, blankrows:false, defval:null });
  }catch(e){ showToast('El archivo no es un Excel válido'); input.value=''; return; }

  var res = traficoParseFilas(aoa, ws);
  if(res.error){ showToast(res.error, 'error'); input.value=''; return; }

  _tvParsed = { archivoNombre: file.name, filas: res.filas };
  _renderPreviewTrafico(file.name, res);
}

function _renderPreviewTrafico(nombre, res){
  document.getElementById('tv-errores').innerHTML = (res.avisos||[]).map(function(a){ return '&#9888; '+esc(a); }).join('<br>');
  document.getElementById('tv-preview-resumen').textContent =
    nombre + ' — ' + res.filas.length + ' fila(s) válidas, ' + res.skills.length + ' skill(s), ' +
    res.meses.length + ' mes(es) (' + res.meses.join(', ') + ')';
  var html = res.filas.slice(0,60).map(function(f){
    var nivel = f.nivelAtencionPct===undefined ? '—' : gdFmtPctEs(f.nivelAtencionPct);
    return '<tr><td>'+esc(f.fecha)+'</td><td>'+esc(f.skillName)+'</td><td>'+f.totalLlamadas+'</td><td>'+f.contestadas+'</td><td>'+esc(nivel)+'</td></tr>';
  }).join('');
  if(res.filas.length>60) html += '<tr><td colspan="5" style="text-align:center;color:var(--c-text-muted)">… y '+(res.filas.length-60)+' filas más</td></tr>';
  document.getElementById('tv-preview-tbody').innerHTML = html;
  document.getElementById('tv-preview-card').style.display = '';
}

function cancelarPreviewTrafico(){
  _tvParsed = null;
  document.getElementById('tv-preview-card').style.display = 'none';
  document.getElementById('tv-file').value = '';
  document.getElementById('tv-errores').innerHTML = '';
}

// Control de cargas por periodo (seccion 3 del pedido de Edwin): antes de
// guardar, pregunta al servidor cuantas filas YA existen para los mismos
// (skill, mes) que trae este archivo y, si hay alguna, exige confirmacion
// explicita mostrando cuantos registros se van a reemplazar — nunca
// sobrescribe en silencio un mes ya cargado.
async function _traficoConfirmarImpacto(){
  var impacto;
  try{ impacto = await apiRequest('POST','/calidad/trafico/carga/impacto', _tvParsed); }
  catch(e){ showToast(e.message, 'error'); return false; }
  var afectados = (impacto||[]).filter(function(p){ return p.filasExistentes>0; });
  if(!afectados.length) return true;
  var detalle = afectados.map(function(p){ return '• ' + p.skillName + ' — ' + p.mes + ': ' + p.filasExistentes + ' registro(s) existentes'; }).join('\n');
  var totalExistentes = afectados.reduce(function(a,p){ return a+p.filasExistentes; }, 0);
  return window.confirm(
    'Esta carga va a REEMPLAZAR ' + totalExistentes + ' registro(s) ya cargados:\n\n' + detalle +
    '\n\n¿Continuar y sobrescribir?'
  );
}

async function guardarTrafico(){
  if(!_tvParsed){ showToast('Primero sube un archivo'); return; }
  var ok = await _traficoConfirmarImpacto();
  if(!ok) return;
  var btn = document.getElementById('tv-save-btn');
  var resp;
  try{
    resp = await withButtonLoading(btn, 'Guardando...', function(){ return apiRequest('POST','/calidad/trafico/carga', _tvParsed); });
  }catch(e){ showToast(e.message, 'error'); return; }
  var msg = resp.insertadas + ' fila(s) guardadas en ' + resp.campanas.length + ' campaña(s)';
  if(resp.skillsSinAsignar && resp.skillsSinAsignar.length){
    msg += '. ' + resp.skillsSinAsignar.length + ' skill(s) nueva(s) sin asignar: ' + resp.skillsSinAsignar.join(', ');
  }
  showToast(msg);
  cancelarPreviewTrafico();
  _trafico = {}; // invalida el cache de datos de los paneles trafico_combo abiertos
  // Refresca tambien la tabla de Historial de Nivel de Servicio de esta misma
  // pagina (la carga de trafico recalcula esos meses, y sin esto quedaria
  // mostrando numeros de antes de subir el archivo hasta recargar la pagina).
  if(typeof renderNivelServicioSection === 'function') await renderNivelServicioSection();
  else {
    if(typeof renderTraficoSkills === 'function') renderTraficoSkills();
    if(typeof renderTraficoCobertura === 'function') renderTraficoCobertura();
  }
}

// ═══════════════════════════════════════════════════════════
// ADMIN — MAPEO DE SKILLS -> CAMPANA (+ SEDE si aplica)
// ═══════════════════════════════════════════════════════════
// Campanas con mas de una "vista" (sede/linea) en su dashboard: la campana
// del mapeo sigue siendo UNA sola (ej. "HOSPITAL LA MARIA"), pero se pide
// ademas una sede (atributo, no una campana distinta — ver
// docs/ARQUITECTURA.md, consolidacion 2026-09-15). Los valores de sede son
// los MISMOS codigos que usa dashboards_config.vista para esa campana
// ('CASTILLA'/'SEDE33'), asi el panel trafico_combo puede filtrar
// directamente por _gd.vistaSel sin tabla de traduccion. Si se agrega otro
// dashboard con "vista" que tambien necesite trafico por sede, se registra
// aqui igual.
// Fase 134: HOSPITAL LA MARIA (la unica campana multi-sede que hubo) se
// elimino -- queda vacio, listo para la proxima campana con "vista" que
// necesite trafico por sede.
var TRAFICO_CAMPANAS_MULTISEDE = {};

function _traficoCampanasAsignables(){
  var base = (typeof CAMPANAS_CALIDAD !== 'undefined') ? CAMPANAS_CALIDAD : [];
  return base.map(function(c){ return { valor: c, label: c }; });
}

var _traficoSkillsCache = []; // ultimo GET /calidad/trafico/skills (para el chequeo de duplicados del formulario de registro)

async function renderTraficoSkills(){
  var tbody = document.getElementById('tv-skills-tbody');
  if(!tbody) return;
  _traficoPoblarCampanaNuevoSkill();
  var rows = [];
  try{ rows = await apiRequest('GET','/calidad/trafico/skills') || []; }
  catch(e){ tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--c-text-muted)">'+esc(e.message)+'</td></tr>'; return; }
  _traficoSkillsCache = rows;

  // Filtro de Campana (Fase 37) -- opciones derivadas de las campanas
  // presentes hoy en el mapeo (incluye "(SIN ASIGNAR)" para las que
  // todavia no tienen campana). Mismo criterio que el filtro de la
  // Historial de Nivel de Servicio: catalogo real, no fijo.
  var filterEl = document.getElementById('tv-skills-campana-filter');
  if(filterEl){
    var campanasPresentes = [];
    rows.forEach(function(r){ var v = r.campana || '(SIN ASIGNAR)'; if(campanasPresentes.indexOf(v)===-1) campanasPresentes.push(v); });
    campanasPresentes.sort();
    var prevFiltro = filterEl.value;
    filterEl.innerHTML = '<option value="">Todas las campañas</option>' + campanasPresentes.map(function(c){ return '<option value="'+esc(c)+'">'+esc(c)+'</option>'; }).join('');
    if(prevFiltro && campanasPresentes.indexOf(prevFiltro)!==-1) filterEl.value = prevFiltro;
  }

  _renderTraficoSkillsTable();
}

// Redibuja la tabla desde _traficoSkillsCache (sin refetch) aplicando el
// filtro de campana -- se llama al cambiar el filtro y desde
// renderTraficoSkills() tras cada carga/remapeo.
function _renderTraficoSkillsTable(){
  var tbody = document.getElementById('tv-skills-tbody');
  if(!tbody) return;
  var filterEl = document.getElementById('tv-skills-campana-filter');
  var filtro = filterEl ? filterEl.value : '';
  var rows = _traficoSkillsCache.filter(function(r){ return !filtro || (r.campana || '(SIN ASIGNAR)')===filtro; });

  if(!rows.length){
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--c-text-muted)">' +
      (filtro ? 'Ninguna skill mapeada a esta campaña.' : 'Todavía no se ha cargado tráfico de ninguna skill.') + '</td></tr>';
    return;
  }
  var campanas = _traficoCampanasAsignables();
  tbody.innerHTML = rows.map(function(r, idx){
    var opciones = '<option value="">— Sin asignar —</option>' + campanas.map(function(c){
      return '<option value="'+esc(c.valor)+'"'+(r.campana===c.valor?' selected':'')+'>'+esc(c.label)+'</option>';
    }).join('');
    var sedesCampana = TRAFICO_CAMPANAS_MULTISEDE[r.campana] || [];
    var sedeOpciones = '<option value="">— Sede —</option>' + sedesCampana.map(function(s){
      return '<option value="'+esc(s.valor)+'"'+(r.sede===s.valor?' selected':'')+'>'+esc(s.label)+'</option>';
    }).join('');
    var sedeStyle = sedesCampana.length ? '' : 'display:none';
    return '<tr>' +
      '<td>'+esc(r.skillName)+(r.campana?'':' <span style="background:var(--c-warning-bg);color:var(--c-warning-dark);border-radius:4px;padding:1px 6px;font-size:var(--fs-note);margin-left:4px">sin asignar</span>')+'</td>' +
      '<td><select id="tv-skill-sel-'+idx+'" data-skill="'+esc(r.skillName)+'" data-campana-actual="'+esc(r.campana||'')+'" aria-label="Campaña de '+esc(r.skillName)+'" data-onchange="_traficoToggleSedeSel('+idx+')">'+opciones+'</select>' +
        ' <select id="tv-skill-sede-'+idx+'" aria-label="Sede de '+esc(r.skillName)+'" style="'+sedeStyle+'">'+sedeOpciones+'</select></td>' +
      '<td>'+r.filas+'</td>' +
      '<td><button class="btn-sm" data-onclick="guardarMapeoSkill('+idx+')">Guardar</button></td>' +
      '</tr>';
  }).join('');
}

// Cuando se cambia la campana del mapeo, muestra/oculta y repuebla el
// select de sede segun si la nueva campana elegida tiene sedes o no.
function _traficoToggleSedeSel(idx){
  var campSel = document.getElementById('tv-skill-sel-'+idx);
  var sedeSel = document.getElementById('tv-skill-sede-'+idx);
  if(!campSel || !sedeSel) return;
  var sedes = TRAFICO_CAMPANAS_MULTISEDE[campSel.value] || [];
  if(!sedes.length){
    sedeSel.style.display = 'none';
    sedeSel.innerHTML = '<option value="">— Sede —</option>';
    return;
  }
  sedeSel.style.display = '';
  sedeSel.innerHTML = '<option value="">— Sede —</option>' + sedes.map(function(s){
    return '<option value="'+esc(s.valor)+'">'+esc(s.label)+'</option>';
  }).join('');
}

async function guardarMapeoSkill(idx){
  var sel = document.getElementById('tv-skill-sel-'+idx);
  var sedeSel = document.getElementById('tv-skill-sede-'+idx);
  if(!sel) return;
  var skillName = sel.dataset.skill;
  var campana = sel.value || null;
  var sedes = TRAFICO_CAMPANAS_MULTISEDE[campana] || [];
  if(campana && sedes.length && (!sedeSel || !sedeSel.value)){
    showToast('Esta campaña tiene más de una sede: elige cuál sede corresponde a esta skill.');
    return;
  }
  var sede = (campana && sedes.length && sedeSel) ? sedeSel.value : null;
  try{
    // Fase 163: la skill es por cliente; se dice cual mapeo se cambia.
    var resp = await apiRequest('PUT','/calidad/trafico/skills/'+encodeURIComponent(skillName), { campana: campana, sede: sede, campanaActual: sel.dataset.campanaActual || null });
    showToast('Mapeo guardado. '+resp.movidas+' fila(s) reatribuidas, '+resp.mesesRecalculados.length+' mes(es) recalculado(s).');
  }catch(e){ showToast(e.message, 'error'); return; }
  _trafico = {}; // invalida cache: el trafico de esta skill ya vive en otra campana/sede
  if(typeof renderNivelServicioSection === 'function') await renderNivelServicioSection();
  else {
    renderTraficoSkills();
    if(typeof renderTraficoCobertura === 'function') renderTraficoCobertura();
  }
}

// Puebla el select de campana del formulario "Registrar skill nuevo" una
// sola vez (guard por `sel.options.length`) -- si se repoblara en cada
// render de la tabla se perderia lo que el usuario ya haya elegido ahi
// cada vez que alguien pulsa "Actualizar" o guarda el mapeo de otra fila.
function _traficoPoblarCampanaNuevoSkill(){
  var sel = document.getElementById('tv-skill-nuevo-campana');
  if(!sel || sel.options.length) return;
  var campanas = _traficoCampanasAsignables();
  sel.innerHTML = '<option value="">— Selecciona una campaña —</option>' + campanas.map(function(c){
    return '<option value="'+esc(c.valor)+'">'+esc(c.label)+'</option>';
  }).join('');
}

function _traficoToggleSedeSelNuevo(){
  var campSel = document.getElementById('tv-skill-nuevo-campana');
  var sedeWrap = document.getElementById('tv-skill-nuevo-sede-wrap');
  var sedeSel = document.getElementById('tv-skill-nuevo-sede');
  if(!campSel || !sedeWrap || !sedeSel) return;
  var sedes = TRAFICO_CAMPANAS_MULTISEDE[campSel.value] || [];
  if(!sedes.length){
    sedeWrap.style.display = 'none';
    sedeSel.innerHTML = '<option value="">— Sede —</option>';
    return;
  }
  sedeWrap.style.display = '';
  sedeSel.innerHTML = '<option value="">— Sede —</option>' + sedes.map(function(s){
    return '<option value="'+esc(s.valor)+'">'+esc(s.label)+'</option>';
  }).join('');
}

// Registra de antemano el mapeo de un skill que Wolkvox todavia no ha
// mandado en ningun archivo (hallazgo de la auditoria del flujo de carga,
// Fase 30/32): reutiliza EXACTAMENTE el mismo PUT que ya usan las filas
// existentes de abajo (`guardarMapeoSkill`) -- el backend ya hace upsert,
// asi que registrar un skill nuevo o remapear uno existente es la misma
// operacion, solo que este formulario no depende de que el skill ya tenga
// una fila (o trafico cargado) para poder escribirle un SKILL_NAME a mano.
async function registrarNuevoMapeoSkill(){
  var nombreInput = document.getElementById('tv-skill-nuevo-nombre');
  var campSel = document.getElementById('tv-skill-nuevo-campana');
  var sedeSel = document.getElementById('tv-skill-nuevo-sede');
  if(!nombreInput || !campSel) return;

  var v = traficoValidarNuevoMapeo({
    skillName: nombreInput.value,
    campana: campSel.value,
    sede: sedeSel ? sedeSel.value : '',
    sedesDisponibles: TRAFICO_CAMPANAS_MULTISEDE[campSel.value] || [],
    mapeosExistentes: _traficoSkillsCache,
  });
  if(v.error){ showToast(v.error, 'error'); return; }

  var btn = document.getElementById('tv-skill-nuevo-btn');
  try{
    await withButtonLoading(btn, 'Registrando...', function(){
      // Fase 163: solo registra (skill + cliente); nunca mueve el de otro cliente.
      return apiRequest('PUT','/calidad/trafico/skills/'+encodeURIComponent(v.skillName), { campana: v.campana, sede: v.sede, nuevo: true });
    });
  }catch(e){ showToast(e.message, 'error'); return; }

  var campanaLabel = v.campana + (v.sede ? ' — ' + v.sede : '');
  showToast('Skill "'+v.skillName+'" registrado y asignado a '+campanaLabel+'. Quedará listo para cuando llegue tráfico con este nombre.');
  nombreInput.value = '';
  campSel.value = '';
  _traficoToggleSedeSelNuevo();
  renderTraficoSkills();
}

// ═══════════════════════════════════════════════════════════
// ADMIN — CONTROL DE CARGAS POR PERIODO (seccion 3 del pedido de Edwin)
// ═══════════════════════════════════════════════════════════
// Tabla, por skill, de que meses ya tienen base de trafico cargada.
// Reutiliza las fechas YA guardadas (GET /calidad/trafico/cobertura hace el
// GROUP BY sobre calidad_nivel_servicio_diario) — no hay ninguna tabla de
// "estado" aparte que mantener sincronizada a mano.
async function renderTraficoCobertura(){
  var tbody = document.getElementById('tv-cobertura-tbody');
  if(!tbody) return;
  var rows = [];
  try{ rows = await apiRequest('GET','/calidad/trafico/cobertura') || []; }
  catch(e){ tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--c-text-muted)">'+esc(e.message)+'</td></tr>'; return; }

  if(!rows.length){
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--c-text-muted)">Todavía no se ha cargado ningún mes de tráfico.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(function(r){
    var campanaLabel = r.campana ? esc(r.campana) + (r.sede ? ' — ' + esc(r.sede) : '') : '<span style="color:var(--c-warning-dark)">(sin asignar)</span>';
    var meses = r.meses.slice().sort(function(a,b){ return a.mes<b.mes?-1:1; });
    var badges = meses.map(function(m){
      return '<span title="'+esc(m.filas)+' fila(s) — '+esc(m.archivoNombre||'')+' ('+esc(m.cargadoPorNombre||'')+')" ' +
        'style="display:inline-block;background:var(--c-success-bg);color:var(--c-success-dark);border-radius:4px;padding:2px 7px;font-size:var(--fs-note);margin:2px 3px 2px 0">' +
        '&#10003; '+esc(m.mes)+'</span>';
    }).join('');
    return '<tr><td>'+esc(r.skillName)+'</td><td>'+campanaLabel+'</td><td>'+meses.length+' mes(es)</td><td>'+badges+'</td></tr>';
  }).join('');
}

// ═══════════════════════════════════════════════════════════
// PANEL "trafico_combo" del dashboard generico (dashboard-generic.js)
// ═══════════════════════════════════════════════════════════
var _trafico = {};          // cache por campana: { campana: { filas:[...], skills:[...] } }
var _traficoEstado = {};    // estado de filtros actual por campana
var _traficoAgregadoActual = {}; // ultimo agregado calculado por campana (para exportar)
// Fase 131 (Parte 2, Mobilize): config del panel (`p` de dashboard-config-
// seed.js) por indice `i` -- para que _traficoSwitchSubtab/_traficoRenderSubtabContent/
// _traficoAplicarFiltros (que solo reciben `i`, no `p`) puedan releer las
// opciones opcionales de ESE panel (subtabs/subtabsTitulos/etiquetaLinea/
// resumenPorSeccion) sin tener que volver a buscarlas en `_gd.config`. Sin
// estas opciones (ORLANT/CLINICA AURORA/HOSPITAL LA MARIA, que no las
// pasan), el comportamiento es EXACTAMENTE igual al de siempre.
var _traficoPanelConfig = {};
// Fase 86 (tema 3): el selector MES de arriba desliza la ventana movil de
// 12 meses de este panel (el mes elegido se vuelve el FIN de la ventana --
// se mantiene el diseno de tendencia de la Fase 68, solo cambia donde
// termina). Mismo patron de "solo re-sincroniza si el mes global cambio
// desde la ultima vez" que agendas.js/tipificacion.js, aqui por claveEstado
// (campana[::sede], la misma clave de _traficoEstado).
var _traficoMesSincronizado = {};
var _traficoSinDatosMesGlobal = {};
// Fase 40 (2026-09-21): las 6 graficas de este panel (combo principal +
// Abandono/AHT/ASA-ATA/WaitTime/SL10-30, antes todas juntas en una grilla
// amontonada) ahora viven en sub-pestanas -- una gráfica visible a la vez.
// Filtros y KPIs siguen siendo el mismo calculo de siempre (_traficoRenderContenido,
// sin tocar); esto solo decide QUE canvas esta en el DOM en cada momento.
var _traficoSubtabActivo = {}; // sub-pestana activa por claveEstado (campana[::sede]), default 'resumen'
// Fase 68, Pedido 3/4 (Edwin, 23/09): se quita la sub-pestana "Wait Time" y
// el nivel de servicio pasa a mostrar SOLO 20s -- waitTimeSegundos y
// serviceLevel10secPct/serviceLevel30secPct se siguen aceptando y guardando
// igual (la plantilla y la base de datos no cambian), solo dejan de
// graficarse/mostrarse. Cambio en el componente compartido: aplica a todos
// los clientes (decision de como se muestran las metricas, no un dato de
// un cliente).
// Fase 141 (pedido de Edwin, reunion 13/10): la sub-pestana 'resumen' se
// muestra como "Flujo de Llamadas" / "Flujo de WhatsApp" -- "Resumen" se
// entendia como resumen de TODO el tablero. Solo cambia el texto visible:
// la key 'resumen' (estado, ids del DOM, config guardada) sigue igual.
var TRAFICO_LABEL_RESUMEN = { tv: 'Flujo de Llamadas', tww: 'Flujo de WhatsApp' };
var TRAFICO_SUBTABS = [
  { key: 'resumen', label: TRAFICO_LABEL_RESUMEN.tv },
  { key: 'abandono', label: 'Abandono' },
  { key: 'aht', label: 'AHT' },
  { key: 'asaata', label: 'ASA y ATA' },
  { key: 'sl', label: 'Nivel de Servicio a 20s' },
];
// Fase 87 (tema B, nota del jefe: "En WhatsApp el nivel de servicio es de 5
// minutos"): WhatsApp usa las mismas 5 sub-pestanas, solo la pastilla "sl"
// cambia de texto -- Llamadas (TRAFICO_SUBTABS de arriba) no cambia.
// Fase 90 (tema A, hallazgo real: la de 5 min todavia no tiene dato
// cargado en ningun periodo real, y "solo la de 5 min" dejo la grafica en
// blanco): la pastilla vuelve a un nombre generico -- adentro se grafican
// LAS DOS series (20s, que ya existe, y 5 min, resaltada).
var TRAFICO_WPP_SUBTABS = TRAFICO_SUBTABS.map(function(s){
  if(s.key === 'resumen') return { key: 'resumen', label: TRAFICO_LABEL_RESUMEN.tww };
  return s.key === 'sl' ? { key: 'sl', label: 'Nivel de Servicio' } : s;
});

// Barra de sub-pestanas (.gd-subtabs), compartida entre Llamadas y WhatsApp
// (Fase 68, Pedido 5) -- mismas 5 sub-pestanas, mismo estilo visual, cada
// una con su propio prefijo de ids/atributo de dataset y su propia funcion
// de "switch" (_traficoSwitchSubtab / _traficoWppSwitchSubtab) para no
// compartir estado entre canales. `subtabs` (Fase 87, tema B) es opcional --
// sin pasarlo, usa TRAFICO_SUBTABS (Llamadas, sin cambios); WhatsApp pasa
// TRAFICO_WPP_SUBTABS.
// Fase 141: la pastilla 'resumen' siempre usa TRAFICO_LABEL_RESUMEN, aunque
// la config del panel (Mobilize, `p.subtabs` en dashboards_config) todavia
// traiga label 'Resumen' guardado -- asi no hace falta migrar datos.
function _traficoSubtabsNavHTML(prefijo, i, activo, onclickFn, datasetAttr, subtabs){
  return (subtabs || TRAFICO_SUBTABS).map(function(s){
    var label = (s.key === 'resumen' && TRAFICO_LABEL_RESUMEN[prefijo]) ? TRAFICO_LABEL_RESUMEN[prefijo] : s.label;
    return '<button class="gd-subtab-btn'+(activo===s.key?' on':'')+'" data-'+datasetAttr+'="'+esc(s.key)+'" data-onclick="'+onclickFn+'('+i+',\''+s.key+'\')">'+esc(label)+'</button>';
  }).join('');
}

// Fase 167: filtro "Meses" del tablero sobre un agregado por periodo (dia o
// mes; con granularidad Año no aplica). Lo usa tambien trafico-whatsapp.js.
function _traficoFiltroMeses(agregado, granularidad){
  if(granularidad === 'anio' || typeof gdAplicarFiltroMeses !== 'function') return agregado;
  return gdAplicarFiltroMeses(agregado, function(a){ return a.periodo; });
}

async function _traficoCargarDatos(campana){
  if(_trafico[campana]) return _trafico[campana];
  var filas = [];
  try{ filas = await apiRequest('GET','/calidad/nivel-servicio/diario?campana='+encodeURIComponent(campana)) || []; }
  catch(e){ return { filas: [], skills: [], error: true }; } // 09/12: un fallo no se guarda como «sin datos»
  var skills = [];
  var visto = {};
  filas.forEach(function(f){ if(!visto[f.skillName]){ visto[f.skillName]=true; skills.push(f.skillName); } });
  skills.sort();
  _trafico[campana] = { filas: filas, skills: skills };
  return _trafico[campana];
}

// Prefijo corto para no chocar con otros parametros de la URL si el dia de
// manana la app usara query params para otra cosa.
var TV_URL_PREFIJO = 'tv_';

function _traficoEstadoDesdeURL(){
  var params = new URLSearchParams(window.location.search);
  var skillsParam = params.get(TV_URL_PREFIJO+'skills');
  return {
    skills: skillsParam ? skillsParam.split(',').filter(Boolean) : null,
    desde: params.get(TV_URL_PREFIJO+'desde') || '',
    hasta: params.get(TV_URL_PREFIJO+'hasta') || '',
    // Fase 68, Pedido 1 (Edwin, 23/09): vista MENSUAL por defecto, no
    // diaria -- con muchos dias los numeros de las graficas se superponen y
    // chartjs-plugin-datalabels (display:'auto', loDatalabelsAuto,
    // charts.js) oculta los que no caben; con menos puntos (uno por mes) se
    // ven todos. El usuario sigue pudiendo cambiar a diaria en el
    // desplegable de Granularidad (sin tocar) o compartiendo un link con
    // ?tv_gran=dia. Cambio en el componente compartido: aplica a todos los
    // clientes.
    granularidad: params.get(TV_URL_PREFIJO+'gran') || 'mes',
    combinar: params.get(TV_URL_PREFIJO+'modo') !== 'separado',
  };
}

// Solo escribe en la URL los parametros de ESTE panel; deja cualquier otro
// query param que ya existiera tal cual (para poder compartir la vista
// concreta sin pisar nada mas de la URL).
function _traficoGuardarEstadoURL(estado){
  var params = new URLSearchParams(window.location.search);
  if(estado.skills && estado.skills.length) params.set(TV_URL_PREFIJO+'skills', estado.skills.join(','));
  else params.delete(TV_URL_PREFIJO+'skills');
  if(estado.desde) params.set(TV_URL_PREFIJO+'desde', estado.desde); else params.delete(TV_URL_PREFIJO+'desde');
  if(estado.hasta) params.set(TV_URL_PREFIJO+'hasta', estado.hasta); else params.delete(TV_URL_PREFIJO+'hasta');
  params.set(TV_URL_PREFIJO+'gran', estado.granularidad);
  params.set(TV_URL_PREFIJO+'modo', estado.combinar ? 'combinado' : 'separado');
  var qs = params.toString();
  var url = window.location.pathname + (qs ? '?'+qs : '');
  window.history.replaceState(null, '', url);
}

// Resuelve la campana de trafico para un panel trafico_combo: la fija en
// config (p.campana, caso normal — ORLANT, CLINICA AURORA) si existe, o si
// no, el cliente del dashboard tal cual (SIEMPRE la campana real, nunca una
// variante por sede — desde la consolidacion 2026-09-15 la sede es un
// atributo del dato, no una campana distinta. Ver _traficoSedePanel abajo y
// docs/ARQUITECTURA.md).
function _traficoCampanaPanel(p){
  return p.campana || _gd.cliente;
}

// Sede a filtrar (client-side, sobre los datos YA cargados de la campana
// completa) para un panel trafico_combo: si el dashboard tiene "vista"
// (HOSPITAL LA MARIA: 2 sedes) y hay una seleccionada, es esa; si no, null
// (sin filtro de sede — campanas de una sola sede, la inmensa mayoria).
function _traficoSedePanel(){
  if(_gd.config && _gd.config.vista && _gd.vistaSel) return _gd.vistaSel;
  return null;
}

// Clave compuesta para el estado/agregado de un panel: campana sola para
// las campanas de una sola sede (la inmensa mayoria), campana+sede para las
// multi-sede (HOSPITAL LA MARIA) — asi cambiar de sede en el selector de
// "vista" del dashboard nunca hereda el filtro de skills/fechas de la otra
// sede (serian skills distintas de todas formas, pero mejor no asumirlo).
function _traficoClaveEstado(campana, sede){
  return sede ? campana + ' :: ' + sede : campana;
}

// Filtro de "linea" (desplegable principal + comparador de varias lineas)
// -- Fase 60, arreglado en la Fase 65 (ver traficoResolverSkillsControles/
// traficoModoDisplaySkills, trafico-logic.js). Factorizado en su propia
// funcion para poder re-dibujarse SOLO este fragmento despues de "Aplicar
// filtros" (_traficoAplicarFiltros), sin tocar el resto de la barra de
// filtros ni el contenido -- asi el desplegable principal SIEMPRE refleja
// el `estadoSkills` real, nunca una opcion vieja de una interaccion
// anterior (bug real de la Fase 64, hallazgo #2).
//
// Fase 68, Pedido 5 (Edwin, 23/09): generalizada de _traficoFiltroSkillHTML
// para reusarse tal cual en Trafico de WhatsApp -- `prefijo` decide los ids
// del DOM ('tv' en Llamadas, 'tww' en WhatsApp, cada uno con su propio
// espacio de ids, sin chocar); `etiqueta`/`etiquetaPlural` son el unico
// texto que cambia por canal ("Skill"/"líneas" vs "Cola"/"colas"). La
// logica (traficoModoDisplaySkills) es la MISMA sin importar el canal --
// ya era generica (no lee nada de trafico.js, solo los 2 arrays que recibe).
function _traficoFiltroLineaHTML(prefijo, i, datosLineas, estadoLineas, etiqueta, etiquetaPlural){
  var modo = traficoModoDisplaySkills(datosLineas, estadoLineas);
  return '<div><label for="'+prefijo+'-f-skill-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">'+esc(etiqueta)+'</label>' +
      '<select id="'+prefijo+'-f-skill-'+i+'" style="min-width:200px" data-onchange="_traficoLineaPrincipalCambio(\''+prefijo+'\','+i+')">' +
        '<option value=""'+(modo.todas?' selected':'')+'>Todas las '+esc(etiquetaPlural)+'</option>' +
        // Fase 87 (tema C): el `value` sigue siendo el nombre ORIGINAL (los
        // filtros tienen que seguir funcionando con el dato tal cual llego
        // de Wolkvox); solo el texto visible pasa por textoFormatoNombre.
        datosLineas.map(function(s){ return '<option value="'+esc(s)+'"'+(modo.una===s?' selected':'')+'>'+esc(textoFormatoNombre(s))+'</option>'; }).join('') +
        (modo.subsetParcial ? '<option value="__multi__" selected disabled>Varias '+esc(etiquetaPlural)+' (ver "Comparar" abajo)</option>' : '') +
      '</select></div>' +
    '<details id="'+prefijo+'-f-cmp-wrap-'+i+'" style="flex-basis:100%"'+(modo.subsetParcial?' open':'')+'>' +
      '<summary class="filtro-summary" style="cursor:pointer;font-size:0.78rem;color:var(--c-text-muted)">Comparar varias '+esc(etiquetaPlural)+' especificas</summary>' +
      '<div style="margin-top:8px;max-width:340px">' +
        '<select multiple id="'+prefijo+'-f-skills-cmp-'+i+'" aria-label="Comparar varias '+esc(etiquetaPlural)+' especificas" size="'+Math.min(6, Math.max(2, datosLineas.length))+'" style="min-width:220px">' +
          datosLineas.map(function(s){ return '<option value="'+esc(s)+'"'+(modo.subsetParcial && estadoLineas.indexOf(s)!==-1?' selected':'')+'>'+esc(textoFormatoNombre(s))+'</option>'; }).join('') +
        '</select>' +
        '<div style="font-size:var(--fs-note);color:var(--c-text-muted);margin-top:4px">Elige 2 o más '+esc(etiquetaPlural)+' (Ctrl/Cmd+clic) para verlas separadas y compararlas en la misma gráfica.</div>' +
      '</div>' +
    '</details>';
}

// El desplegable principal es el control "normal" -- cambiarlo es una
// eleccion explicita y nueva del usuario, que siempre debe ganar. Sin
// esto, si el comparador de abajo tenia 2+ lineas seleccionadas de antes
// (ej. desde una URL compartida) y el usuario solo tocaba el desplegable,
// "Aplicar filtros" seguia viendo esas 2+ lineas viejas en el comparador y
// las usaba en vez de la eleccion nueva -- bug real de la Fase 64,
// hallazgo #1. Limpiar la seleccion del comparador en cuanto el
// desplegable cambia hace que "quien manda" sea siempre lo ultimo que el
// usuario toco, sin depender de que recuerde abrir el comparador para
// vaciarlo el mismo. Generalizada por prefijo (Fase 68, Pedido 5) igual
// que _traficoFiltroLineaHTML.
function _traficoLineaPrincipalCambio(prefijo, i){
  var selCmp = document.getElementById(prefijo+'-f-skills-cmp-'+i);
  if(!selCmp) return;
  Array.prototype.forEach.call(selCmp.options, function(o){ o.selected = false; });
}

async function _traficoRenderPanel(p, i){
  var host = document.getElementById('gd-p'+i);
  if(!host) return;
  _traficoPanelConfig[i] = p;
  var campana = _traficoCampanaPanel(p);
  var sede = _traficoSedePanel();
  var claveEstado = _traficoClaveEstado(campana, sede);
  host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de Llamadas (Wolkvox)</div>'+
    '<div style="text-align:center;color:var(--c-text-muted);padding:20px 8px">Cargando…</div></div>';

  var datosCampana = await _traficoCargarDatos(campana);
  if(datosCampana.error){ gdMostrarErrorCarga(i, 'Tráfico de Llamadas (Wolkvox)'); return; } // 09/12
  var filasSede = sede ? datosCampana.filas.filter(function(f){ return f.sede===sede; }) : datosCampana.filas;
  var skillsSede = sede ? datosCampana.skills.filter(function(s){
    return filasSede.some(function(f){ return f.skillName===s; });
  }) : datosCampana.skills;
  var datos = { filas: filasSede, skills: skillsSede };
  if(!datos.filas.length){
    host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de Llamadas (Wolkvox)</div>'+
      avisoPendienteHtml('Tráfico de Llamadas', 'Sin datos cargados todavía. Un usuario con permiso de administrador debe subir el export de Wolkvox desde "Cargar Datos → Tráfico de Llamadas".') + '</div>'; // Fase 296
    return;
  }

  var fechasDisponibles = datos.filas.map(function(f){ return f.fecha; }).sort();
  var minDisp = fechasDisponibles[0], maxDisp = fechasDisponibles[fechasDisponibles.length-1];
  // Fase 86 (tema 2, hallazgo real Fase 85): una fila vieja con fecha
  // futura que ya exista en la base (carga anterior a este fix) nunca debe
  // arrastrar la ventana por defecto a un mes casi vacio -- se recorta al
  // fin del mes en curso, hora Colombia (fecha-limites-logic.js).
  if(typeof fechaLimitesRecortar === 'function') maxDisp = fechaLimitesRecortar(maxDisp);

  // Fase 86 (tema 3) + Fase 144 (A1): el selector MES de arriba desliza la
  // ventana de 12 meses para que TERMINE en el mes elegido, y ese rango se
  // MANTIENE en todos los dibujos siguientes (clic en la misma pestaña, ir y
  // volver, cerrar y reabrir) hasta que cambie el mes o el usuario aplique
  // otro rango a mano (Fase 77, siempre se respeta). La decision es pura y
  // testeable: traficoDecidirRango (trafico-logic.js). Si el mes elegido no
  // tiene filas, el aviso "Sin datos... Ver <ultimo mes>" se mantiene igual.
  // Fase 203: el rango arranca con los meses de MESES (Todos = todo lo
  // cargado), no con un mes; un rango puesto a mano se respeta hasta que
  // MESES cambie.
  var mesesT = gdMesesTarjetasActual();
  var decision = traficoDecidirRango({
    meses: mesesT,
    todos: !_gdMeses().length,
    mesSincronizado: _traficoMesSincronizado[claveEstado],
    estadoPrevio: _traficoEstado[claveEstado] || null,
    sinDatosPrevio: _traficoSinDatosMesGlobal[claveEstado],
    estadoURL: _traficoEstadoDesdeURL(),
    minDisp: minDisp,
    maxDisp: maxDisp,
    tieneDatosMes: fechasDisponibles.some(function(f){ return mesesT.indexOf(f.slice(0,7)) !== -1; }),
  });
  var estado = decision.estado;
  if(decision.sincronizar) _traficoMesSincronizado[claveEstado] = decision.clave;
  _traficoSinDatosMesGlobal[claveEstado] = decision.sinDatosMes;
  _traficoEstado[claveEstado] = estado;
  if(decision.sinDatosMes){
    // Se limpia el agregado cacheado: asi Exportar (_traficoDatosExport)
    // pide/lee ese mismo mes y, si vuelve vacio, cae solo en su propio
    // aviso -- nunca un mes viejo distinto de lo que se ve en pantalla.
    _traficoAgregadoActual[claveEstado] = [];
    host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de Llamadas (Wolkvox)</div>'+
      _gdAvisoSinDatosMesHtml('Tráfico de Llamadas', mesesT[mesesT.length - 1], maxDisp.slice(0,7)) + '</div>';
    host.dataset.campana = campana;
    host.dataset.sede = sede || '';
    return;
  }
  // Fase 77 (bug real reportado por Edwin, 25/09): el estado de filtros vive
  // en la URL (?tv_...) compartido por CUALQUIER panel trafico_combo de la
  // pagina, asi que un rango sin ningun dato para ESTE panel puede venir de
  // dos causas muy distintas: (a) un filtro heredado de otra campana/sede
  // (sin relacion con lo que el usuario quiere ver aqui), o (b) el usuario
  // SI eligio a proposito, para esta campana, un periodo que todavia no
  // tiene datos cargados (ej. Septiembre cuando solo Agosto esta cargado).
  // Antes esto se resolvia sustituyendo EN SILENCIO el rango pedido por el
  // rango por defecto (mostrando Agosto como si fuera la respuesta a
  // "Septiembre") -- bug real visto en produccion (847 llamadas mostradas
  // para un rango sin datos). Ya NO se sustituye el rango en ningun caso:
  // se respeta tal cual (sea por URL heredada o por eleccion explicita) y,
  // si no hay filas en ese rango, _traficoRenderContenido muestra "Sin
  // datos..." en vez de calcular sobre datos de otro periodo.
  if(!estado.skills) estado.skills = datos.skills.slice(); // sin filtro en la URL -> todas
  else estado.skills = estado.skills.filter(function(s){ return datos.skills.indexOf(s)!==-1; });
  if(!estado.skills.length) estado.skills = datos.skills.slice();
  estado.sede = sede;
  _traficoEstado[claveEstado] = estado;

  var GRAN_LABEL = { dia:'Día', mes:'Mes', anio:'Año' };
  var subActivo = _traficoSubtabActivo[claveEstado] || 'resumen';
  // Fase 131 (Parte 2, Mobilize): `p.etiquetaLinea`/`p.etiquetaLineaPlural`
  // (opcionales) cambian SOLO el texto del filtro de linea -- Mobilize dice
  // "Tipo de línea" (su propio nombre de columna) en vez de "Skill". Sin
  // pasarlos, sigue "Skill"/"líneas" de siempre.
  var etiquetaLinea = p.etiquetaLinea || 'Skill';
  var etiquetaLineaPlural = p.etiquetaLineaPlural || 'líneas';
  host.innerHTML =
    '<div class="aurora-card">' +
      '<div class="aurora-card-title">Tráfico de Llamadas (Wolkvox)</div>' +
      '<p class="trafico-rango" id="tv-rango-'+i+'">'+esc(traficoRangoTexto(estado.desde, estado.hasta))+'</p>' +
      avisoPendienteMesesHtml('el tráfico de llamadas', fechasDisponibles[fechasDisponibles.length-1], fechaLimitesHoyColombia()) + // Fase 296
      '<div class="trafico-filtros" style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end;margin-bottom:12px">' +
        '<span id="tv-f-skillbar-'+i+'">'+_traficoFiltroLineaHTML('tv', i, datos.skills, estado.skills, etiquetaLinea, etiquetaLineaPlural)+'</span>' +
        '<div><label for="tv-f-desde-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Desde</label><input type="date" id="tv-f-desde-'+i+'" value="'+esc(estado.desde)+'"></div>' +
        '<div><label for="tv-f-hasta-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Hasta</label><input type="date" id="tv-f-hasta-'+i+'" value="'+esc(estado.hasta)+'"></div>' +
        '<div><label for="tv-f-gran-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Granularidad</label>' +
          '<select id="tv-f-gran-'+i+'">' + ['dia','mes','anio'].map(function(g){ return '<option value="'+g+'"'+(estado.granularidad===g?' selected':'')+'>'+GRAN_LABEL[g]+'</option>'; }).join('') + '</select></div>' +
        '<div><label style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">&nbsp;</label>' +
          '<label class="filtro-check" style="font-size:0.8rem"><input type="checkbox" id="tv-f-separado-'+i+'" '+(!estado.combinar?'checked':'')+'> Ver skills por separado</label></div>' +
        '<button class="btn-primary btn-sm" data-onclick="_traficoAplicarFiltros('+i+')">Aplicar filtros</button>' +
        '<span style="margin-left:auto;display:flex;gap:6px">' +
          '<button class="btn-sm" data-onclick="_traficoExportExcel('+i+')">Excel</button>' +
          '<button class="btn-sm" data-onclick="_traficoExportPrint('+i+')">PDF</button>' +
        '</span>' +
      '</div>' +
      // Fase 40: 6 sub-pestanas (Resumen + Abandono/AHT/ASA-ATA/WaitTime/SL
      // 10-30, antes todas amontonadas en una grilla) -- una grafica visible
      // a la vez, mismo patron .gd-subtabs que las pestanas normales del
      // dashboard (dashboard-generic.js).
      '<div class="gd-subtabs" id="tv-subtabs-'+i+'">' +
        _traficoSubtabsNavHTML('tv', i, subActivo, '_traficoSwitchSubtab', 'trafsub', _traficoSubtabsConOcupacion(campana, p.subtabs)) + // Fase OC1
      '</div>' +
      '<div id="tv-content-'+i+'"></div>' +
    '</div>';
  host.dataset.campana = campana;
  host.dataset.sede = sede || '';

  _traficoRenderSubtabContent(i);
}

// Contenido de la sub-pestana activa de un panel trafico_combo/
// trafico_whatsapp_combo: Resumen (KPIs + grafica combinada principal) o
// una de las 4 graficas de detalle, una sola a la vez. Reutiliza
// _traficoRenderContenido/_traficoWppRenderContenido tal cual (calculan
// TODO igual que antes) -- _gdChart ya no dibuja en un canvas que no este
// en el DOM (dashboard-generic.js: `if(!el) return;`), asi que llamarlas
// con solo el canvas activo presente no requiere tocar ese calculo.
//
// Fase 68, Pedido 5: `TRAFICO_SUBTAB_TITULOS`/`_traficoSubtabContentHTML`
// se comparten entre Llamadas y WhatsApp (mismas 5 sub-pestanas en los dos
// canales desde esta fase) -- solo el prefijo de ids del DOM cambia.
var TRAFICO_SUBTAB_TITULOS = {
  abandono: 'Llamadas abandonadas',
  aht: 'AHT — tiempo promedio de atención',
  asaata: 'ASA y ATA — tiempo promedio de respuesta y de abandono',
  sl: 'Nivel de Servicio a 20 segundos',
  // Fase 239: las sub-pestañas "asa" (ASA sola, Fase 131) y "asaaht" (ASA y
  // AHT, Fase 138) se quitaron: ninguna configuracion las usa desde la Fase
  // 145 (Mobilize pasó a "asaata" + "aht").
  // Fase 147 (Parte D, pedido de Edwin): One & Done (FCR) en su propia
  // grafica -- solo Mobilize la pide en su `subtabs`. La dibuja
  // _encuestaDibujarOneAndDone (encuesta.js) desde GET /calidad/encuestas/fcr.
  oneanddone: 'One & Done — solución en primer contacto',
  // Fase 199: Eficacia (Fase 198) en su propia sub-pestaña, a la derecha de
  // One & Done -- solo Mobilize la pide en su `subtabs`. La dibuja
  // _eficaciaDibujar (eficacia.js) desde GET /calidad/tipificacion/eficacia.
  eficacia: 'Eficacia — llamadas de ingreso con código positivo',
};
// Fase 87 (tema B) / Fase 90 (tema A): mismos 4 titulos salvo "sl" --
// WhatsApp grafica LAS DOS series (20s, que ya existe en Wolkvox, y 5
// minutos, la tolerancia que pidio el jefe y que aun no tiene dato
// cargado) -- Llamadas sigue usando TRAFICO_SUBTAB_TITULOS, sin cambios.
var TRAFICO_WPP_SUBTAB_TITULOS = Object.assign({}, TRAFICO_SUBTAB_TITULOS, {
  abandono: 'WhatsApp abandonados', // 22/12/2026: decía «Llamadas abandonadas»
  sl: 'Nivel de Servicio',
});
var TRAFICO_SUBTAB_CANVAS_SUFIJO = {
  ocupacion: '-canvas-ocup-', // Fase OC1
  abandono: '-canvas-ab-', aht: '-canvas-aht-', asaata: '-canvas-asaata-', sl: '-canvas-sl-',
  oneanddone: '-canvas-oad-', eficacia: '-canvas-ef-',
};
// Fase 160 (pedido de Edwin): en Flujo de Llamadas ("tv"), "ASA y ATA" son
// DOS graficas, una debajo de la otra (ASA en el canvas de siempre, ATA en
// el suyo), cada una con su titulo y su "Ver datos". WhatsApp ("tww") sigue
// con las 2 series en una sola grafica.
var TRAFICO_ASA_ATA_SEPARADAS = [
  { sufijo: '-canvas-asaata-', titulo: 'ASA — tiempo promedio de respuesta' },
  { sufijo: '-canvas-ata-', titulo: 'ATA — tiempo promedio de abandono' },
];
// Fase 77 (pedido de Edwin/Jairo, 25/09): en la reunion del 25/09 los
// valores MENSUALES de SL y AHT que muestra la plataforma no coincidian con
// el promedio simple que Edwin calculaba a mano en Excel (promediar los % o
// segundos de cada dia) -- la plataforma pondera por volumen real de
// llamadas/contestadas del mes (correcto: un dia con 500 llamadas pesa mas
// que un dia con 5), asi que los dos numeros pueden diferir aunque ninguno
// este mal. Esta nota es solo aclaratoria (no cambia ningun calculo) para
// que quede claro por que.
var TRAFICO_NOTA_PONDERADO = 'Valor del mes ponderado por volumen de llamadas (no es el promedio simple de los días).';
// Fase 163 (pedido de Edwin): el nivel de servicio de LLAMADAS ya no se
// pondera -- es el promedio simple de SERVICE_LEVEL_20SEC (ver
// traficoAgregar). La nota de esa grafica lo dice; AHT/ASA y el nivel de
// servicio de WhatsApp siguen con TRAFICO_NOTA_PONDERADO.
var TRAFICO_NOTA_SL_PROMEDIO = 'Promedio simple de la columna SERVICE_LEVEL_20SEC del reporte de Wolkvox: el valor de cada skill y día que entra en el filtro (las filas sin dato no cuentan). No se pondera por llamadas.';
// `titulos` (Fase 87, tema B) es opcional -- sin pasarlo, usa
// TRAFICO_SUBTAB_TITULOS (Llamadas, sin cambios); WhatsApp pasa
// TRAFICO_WPP_SUBTAB_TITULOS.
// `resumenSeccionId` (opcional, Fase 131 Parte 2, pedido de Edwin para
// Mobilize: "cada sección con SU resumen acumulado debajo, no un solo
// resumen arriba") -- reserva un slot ANTES del canvas para un numero
// acumulado del periodo/filtro actual de ESA seccion (SL/Abandono/ASA/AHT).
// Sin pasarlo (ORLANT/AURORA/HLM), no se agrega nada -- igual que siempre.
function _traficoSubtabContentHTML(prefijo, i, activo, titulos, resumenSeccionId){
  titulos = titulos || TRAFICO_SUBTAB_TITULOS;
  // Fase 163: cada grafica va en su propio cuadro (gdGraficaHtml), con su titulo.
  if(activo === 'resumen'){
    var tituloFlujo = prefijo === 'tww' ? 'Flujo de WhatsApp' : 'Flujo de llamadas';
    return '<div class="aurora-kpis" id="'+prefijo+'-kpis-'+i+'"></div>' +
      gdGraficaHtml(tituloFlujo, '<div class="aurora-chart-wrap" style="height:280px"><canvas id="'+prefijo+'-canvas-'+i+'" data-titulo="'+tituloFlujo+'"></canvas></div>');
  }
  if(activo === 'ocupacion' && prefijo === 'tv'){ // Fase OC6 (Edwin, 03/12/2026): general por mes + asesores en el eje X
    return '<div id="tv-ocup-kpi-'+i+'" class="aurora-kpis" style="margin-bottom:10px"></div>' +
      gdGraficaHtml('Ocupación de llamadas',
        '<div class="aurora-chart-wrap" style="height:300px"><canvas id="tv-canvas-ocup-'+i+'" data-titulo="Ocupación de llamadas" data-ver-datos-col="Mes" role="img" aria-label="Ocupación general de llamadas por mes"></canvas></div>') + // Fase E9: sin la nota de la fórmula
      gdGraficaHtml('Ocupación por asesor',
        '<div class="gd-tabla-scroll"><div class="aurora-chart-wrap" id="tv-ocup-as-wrap-'+i+'" style="height:420px"><canvas id="tv-canvas-ocup-as-'+i+'" data-titulo="Ocupación por asesor" data-ver-datos-col="Asesor" role="img" aria-label="Ocupación de cada asesor en los meses elegidos"></canvas></div></div>');
  }
  if(activo === 'ocupacion' && prefijo === 'tww'){ // Ocupación de WhatsApp (Edwin, 07/12/2026): igual que la de llamadas
    return '<div id="tww-ocup-kpi-'+i+'" class="aurora-kpis" style="margin-bottom:10px"></div>' +
      gdGraficaHtml('Ocupación de WhatsApp',
        '<div class="aurora-chart-wrap" style="height:300px"><canvas id="tww-canvas-ocup-'+i+'" data-titulo="Ocupación de WhatsApp" data-ver-datos-col="Mes" role="img" aria-label="Ocupación general de WhatsApp por mes"></canvas></div>') +
      gdGraficaHtml('Ocupación de WhatsApp por asesor',
        '<div class="gd-tabla-scroll"><div class="aurora-chart-wrap" id="tww-ocup-as-wrap-'+i+'" style="height:420px"><canvas id="tww-canvas-ocup-as-'+i+'" data-titulo="Ocupación de WhatsApp por asesor" data-ver-datos-col="Asesor" role="img" aria-label="Ocupación de WhatsApp de cada asesor en los meses elegidos"></canvas></div></div>');
  }
  if(activo === 'oneanddone'){
    return gdGraficaHtml(esc(titulos[activo]),
      '<div id="'+prefijo+'-oad-kpi-'+i+'" class="aurora-kpis" style="margin-bottom:10px"></div>' +
      '<div class="aurora-chart-wrap" style="height:320px"><canvas id="'+prefijo+TRAFICO_SUBTAB_CANVAS_SUFIJO[activo]+i+'" role="img" aria-label="One &amp; Done por mes: porcentaje de encuestas con la pregunta 3 en Sí"></canvas></div>' +
      '<p id="'+prefijo+'-oad-q3-'+i+'" class="enc-oad-q3" style="font-size:var(--fs-small);color:var(--c-text-muted);margin:8px 0 0"></p>');
  }
  if(activo === 'eficacia'){
    // Fase 199: la Eficacia (Fase 198) en su propia sub-pestaña: tarjeta del mes, barras por mes y nota con la lista.
    return gdGraficaHtml(esc(titulos[activo]),
      '<div id="'+prefijo+'-ef-kpi-'+i+'" class="aurora-kpis" style="margin-bottom:10px"></div>' +
      '<div class="aurora-chart-wrap" style="height:320px"><canvas id="'+prefijo+TRAFICO_SUBTAB_CANVAS_SUFIJO[activo]+i+'" role="img" aria-label="Eficacia por mes: porcentaje de llamadas contestadas de ingreso con código positivo"></canvas></div>' +
      '<p id="'+prefijo+'-ef-nota-'+i+'" class="ef-nota"></p>');
  }
  var textoNota = (activo === 'sl' && prefijo === 'tv') ? TRAFICO_NOTA_SL_PROMEDIO : TRAFICO_NOTA_PONDERADO;
  var nota = (activo === 'sl' || activo === 'aht')
    ? ' <span title="'+esc(textoNota)+'" style="cursor:help;color:var(--c-text-muted);font-size:0.78rem;border:1px solid var(--c-border,#999);border-radius:50%;padding:0 5px">?</span>'
    : '';
  var resumenSeccion = resumenSeccionId ? '<div id="'+resumenSeccionId+'" class="aurora-kpis" style="margin-bottom:10px"></div>' : '';
  // Fase 163: WhatsApp ("tww") tambien separa ASA y ATA, como Llamadas.
  if(activo === 'asaata' && (prefijo === 'tv' || prefijo === 'tww')){
    return resumenSeccion +
      TRAFICO_ASA_ATA_SEPARADAS.map(function(g){
        return gdGraficaHtml(esc(g.titulo) + (g.sufijo === '-canvas-asaata-' ? nota : ''),
          '<div class="aurora-chart-wrap" style="height:320px"><canvas id="'+prefijo+g.sufijo+i+'" data-titulo="'+esc(g.titulo)+'"></canvas></div>');
      }).join('');
  }
  return resumenSeccion +
    gdGraficaHtml(esc(titulos[activo])+nota,
      '<div class="aurora-chart-wrap" style="height:320px"><canvas id="'+prefijo+TRAFICO_SUBTAB_CANVAS_SUFIJO[activo]+i+'" data-titulo="'+esc(titulos[activo])+'"></canvas></div>');
}
function _traficoRenderSubtabContent(i){
  var content = document.getElementById('tv-content-'+i);
  if(!content) return;
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var sede = host ? (host.dataset.sede || null) : null;
  var claveEstado = _traficoClaveEstado(campana, sede);
  var activo = _traficoSubtabActivo[claveEstado] || 'resumen';
  var p = _traficoPanelConfig[i] || {};
  var titulos = p.subtabsTitulos ? Object.assign({}, TRAFICO_SUBTAB_TITULOS, p.subtabsTitulos) : TRAFICO_SUBTAB_TITULOS;
  var resumenSeccionId = p.resumenPorSeccion ? ('tv-resumen-sec-'+i) : null;
  content.innerHTML = _traficoSubtabContentHTML('tv', i, activo, titulos, resumenSeccionId);
  // Fase OC6 (Edwin, 03/12/2026): en «Ocupación» solo cuenta el filtro de meses de la pestaña; los filtros del panel
  // (línea, Desde/Hasta, granularidad) y el texto del rango se esconden, y no depende del tráfico del rango.
  var soloMeses = activo === 'ocupacion';
  if(host) host.classList.toggle('tv-solo-meses', soloMeses); // styles.css esconde filtros, «Filtros (N)» y el rango
  if(soloMeses){ _traficoOcupacionPestana(i, campana); return; }
  _traficoRenderContenido(campana, sede, i);
}

function _traficoSwitchSubtab(i, key){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var sede = host ? (host.dataset.sede || null) : null;
  var claveEstado = _traficoClaveEstado(campana, sede);
  _traficoSubtabActivo[claveEstado] = key;
  var nav = document.getElementById('tv-subtabs-'+i);
  if(nav) Array.prototype.forEach.call(nav.querySelectorAll('.gd-subtab-btn'), function(btn){
    btn.classList.toggle('on', btn.dataset.trafsub===key);
  });
  _traficoRenderSubtabContent(i);
}

function _traficoLeerControles(i){
  // Fase 60: el dropdown "Skill" (tv-f-skill-i) es la fuente normal --
  // "" = Todas, un valor = esa linea sola. El listbox "Comparar varias
  // lineas" (tv-f-skills-cmp-i, dentro del <details>) manda SOLO si el
  // usuario eligio 2+ lineas ahi -- asi se conserva la comparacion lado a
  // lado y los enlaces compartidos con un subconjunto especifico
  // (?tv_skills=A,C) sin que el dropdown principal pueda expresarlos.
  // La logica de "quien manda" es traficoResolverSkillsControles (pura,
  // trafico-logic.js, con sus propias pruebas) -- aqui solo se leen los
  // valores crudos del DOM. El desplegable principal limpia el comparador
  // al cambiar (_traficoLineaPrincipalCambio), asi que para cuando se
  // llega aqui los dos controles ya son consistentes entre si.
  var selCmp = document.getElementById('tv-f-skills-cmp-'+i);
  var seleccionCmp = selCmp ? Array.prototype.filter.call(selCmp.options, function(o){ return o.selected; }).map(function(o){ return o.value; }) : [];
  var selPrincipal = document.getElementById('tv-f-skill-'+i);
  var valorPrincipal = selPrincipal ? selPrincipal.value : '';
  var resuelto = traficoResolverSkillsControles(seleccionCmp, valorPrincipal);
  return {
    skills: resuelto.skills,
    desde: document.getElementById('tv-f-desde-'+i).value,
    hasta: document.getElementById('tv-f-hasta-'+i).value,
    granularidad: document.getElementById('tv-f-gran-'+i).value,
    combinar: !document.getElementById('tv-f-separado-'+i).checked,
  };
}

function _traficoAplicarFiltros(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host.dataset.campana;
  var sede = host.dataset.sede || null;
  var claveEstado = _traficoClaveEstado(campana, sede);
  var estado = _traficoLeerControles(i);
  var datosCampana = _trafico[campana];
  var skillsDisponibles = (datosCampana && sede)
    ? datosCampana.skills.filter(function(s){ return datosCampana.filas.some(function(f){ return f.sede===sede && f.skillName===s; }); })
    : ((datosCampana && datosCampana.skills.slice()) || []);
  if(!estado.skills.length) estado.skills = skillsDisponibles;
  estado.sede = sede;
  _traficoEstado[claveEstado] = estado;
  _traficoGuardarEstadoURL(estado);
  // Re-dibuja SOLO la barra de filtros de Skill (desplegable + comparador)
  // para que refleje el estado recien aplicado -- sin esto, tras elegir
  // 2+ lineas en el comparador y aplicar, el desplegable principal seguia
  // mostrando la opcion de antes en vez de "Varias lineas" (Fase 64,
  // hallazgo #2).
  var pCfg = _traficoPanelConfig[i] || {};
  var skillbar = document.getElementById('tv-f-skillbar-'+i);
  if(skillbar) skillbar.innerHTML = _traficoFiltroLineaHTML('tv', i, skillsDisponibles, estado.skills, pCfg.etiquetaLinea || 'Skill', pCfg.etiquetaLineaPlural || 'líneas');
  // Fase 144 (A1): el subtitulo siempre dice el rango que se esta mostrando.
  var rangoEl = document.getElementById('tv-rango-'+i);
  if(rangoEl) rangoEl.textContent = traficoRangoTexto(estado.desde, estado.hasta);
  _traficoRenderContenido(campana, sede, i);
}

// ═══════════════════════════════════════════════════════════
// FUNCIONES DE DIBUJO COMPARTIDAS (Fase 68, Pedido 5, Edwin 23/09)
// ═══════════════════════════════════════════════════════════
// Extraidas tal cual (mismo calculo, mismos ejes, mismos colores) de lo que
// antes era todo el cuerpo de _traficoRenderContenido -- Trafico de
// Llamadas sigue llamandolas exactamente igual que antes (comportamiento
// identico, solo se movio el codigo a funciones con nombre). Trafico de
// WhatsApp (trafico-whatsapp.js) las reusa tal cual con sus propios datos,
// ya reacomodados a la MISMA forma por traficoWppAgregarPorPeriodo
// (trafico-whatsapp-logic.js) -- por eso estas funciones nunca preguntan de
// que canal viene el dato, solo leen `agregado`/`agregadoComb` (periodo/
// totalLlamadas/contestadas/llamadasAbandonadas/nivelAtencionPct/
// tasaAbandonoPct/serviceLevel20secPct/asaSegundos/ataSegundos/
// ahtSegundos) y el prefijo de ids del DOM ('tv' o 'tww').
//
// `fmtTiempo`/`fmtTiempoDL` (opcionales, AHT y ASA/ATA): formateador de
// segundos -> texto. Sin pasar nada, usan mm:ss (Llamadas, valores siempre
// cortos). WhatsApp pasa su propio formateador hh:mm:ss (_traficoWppFmtTiempo,
// trafico-whatsapp.js) porque su ASA/ATA puede ser de varias horas.
function _traficoFmtTiempoMMSS(v){
  if(v===null||v===undefined) return '—';
  var t=Math.round(v), m=Math.floor(t/60), s=t%60; // auditoría 18/12: 119,58 s salía «1:60»; ahora «2:00»
  return m+':'+(s<10?'0':'')+s;
}

// Fase 87 (tema A, nota del jefe: "siempre tener visible el nivel de
// servicio, en Resumen"): 6ta tarjeta, siempre presente junto a las demas
// (antes el nivel de servicio solo se veia entrando a la sub-pestana "Nivel
// de Servicio a 20s"). `totales.nivelServicio` (del periodo/filtro actual;
// en llamadas, promedio simple de las filas desde la Fase 163 --
// traficoServiceLevelPromedioPeriodo/
// traficoWppServiceLevelPromedioPeriodo, *-logic.js) puede ser null (sin
// dato para el campo/periodo actual: nunca se inventa ni se aproxima, la
// tarjeta muestra "—"). `labels.nivelServicioLabel` lleva el umbral en el
// texto ("Nivel de servicio (20 s)" / "(5 min)", Tema B); `labels.nivelServicioNota`
// es el texto del "?" (explica el umbral y que esta ponderado por el total);
// `labels.nivelServicioSinDatoMsg` (opcional, Tema B/WhatsApp) se muestra
// como aviso visible aparte (no solo al pasar el mouse) cuando no hay dato.
// `totales.nivelServicio2`/`labels.nivelServicio2Label`/
// `labels.nivelServicio2Nota` (opcional, Fase 90 tema A, solo WhatsApp):
// SEGUNDA tarjeta de nivel de servicio -- WhatsApp muestra "(5 min)" y
// "(20 s)" a la vez (Llamadas nunca pasa esto, sigue con 1 sola tarjeta).
// `ocultar` (opcional, Fase 131 Parte 2, pedido de Edwin para Mobilize: el
// resumen principal solo trae ingresadas/contestadas/abandonadas/nivel de
// atencion -- tasa de abandono y nivel de servicio tienen su PROPIA
// sub-pestaña con su propio resumen, ver _traficoRenderContenido) -- array
// con 'tasaAbandono'/'nivelServicio' para quitar esas tarjetas de ESTE
// panel. Sin pasarlo (ORLANT/AURORA/HLM), siguen las 6 tarjetas de siempre.
// Fase 152 (B8 + B3): `contexto` (opcional) = { anteriores: totales del
// mes anterior con los mismos filtros (null si ese mes no tiene datos),
// mesEnCurso, mesAnteriorLbl, rotuloParcial }. Cada tarjeta muestra la
// variacion contra el mes anterior SOLO si hay mes anterior con datos, y
// "Mes en curso: sin comparación" mientras el mes no termine. La meta
// ("Meta 90 %" + punto + texto) sale SOLO de los umbrales configurados
// (pantalla Umbrales): sin umbral, ni meta ni semaforo -- ya no hay un
// 90/70 de respaldo quemado en el codigo para Nivel de atencion.
function _traficoDibujarKpis(prefijo, i, totales, labels, campana, ocultar, contexto){
  var kpisEl = document.getElementById(prefijo+'-kpis-'+i);
  if(!kpisEl) return;
  ocultar = ocultar || [];
  var ctx = contexto || {};
  var ant = ctx.anteriores || null;
  // Fase 231 (pedido de Edwin, reunion 04/11, solo Mobilize: `resumenSoloTitulos`
  // del panel): cada tarjeta lleva solo la cifra y el titulo -- sin "?", sin
  // aviso de "sin dato", sin variacion ni linea de meta. El borde de color del
  // semaforo se queda (kpiTarjetaHtml, soloTitulo). Sin la opcion, todo igual.
  var solo = !!ctx.soloTitulos;
  var kpiTarjeta = function(t){ if(solo) t.soloTitulo = true; return kpiTarjetaHtml(t); };
  var umbralDe = function(metrica){ return (metrica && typeof _gdUmbralPara === 'function') ? _gdUmbralPara(metrica, campana) : null; };
  var variacion = function(campo, unidad, mejorBaja){
    if(ctx.mesEnCurso) return kpiVariacion(null, null, { mesEnCurso: true });
    return ant ? kpiVariacion(totales[campo], ant[campo], { unidad: unidad, mejorBaja: mejorBaja, mesAnteriorLbl: ctx.mesAnteriorLbl }) : null;
  };
  var metaNivel = kpiMeta(totales.nivelAtencion, umbralDe('nivel_atencion'), { unidad: 'pct' });
  var metaAband = kpiMeta(totales.tasaAbandono, umbralDe('tasa_abandono'), { unidad: 'pct' });
  var metaNs = kpiMeta(totales.nivelServicio, umbralDe(labels.nivelServicioMetrica), { unidad: 'pct' });
  // Fase 152 (B1): el borde de color (semaforo) queda SOLO en las tarjetas
  // con meta (kpiTarjetaHtml lo pone segun meta.color); los conteos sin meta
  // (contestadas, abandonadas) quedan con el borde neutro de siempre.
  var nsNota = labels.nivelServicioNota
    ? ' <span title="'+esc(labels.nivelServicioNota)+'" style="cursor:help;color:var(--c-text-muted);font-size:var(--fs-note);border:1px solid var(--c-border,#999);border-radius:50%;padding:0 4px">?</span>'
    : '';
  // Fase 94 (tema C): 2 niveles de texto -- `principal` (para cualquiera
  // que mire el dashboard) y, en linea aparte y mas chica, `detalle` (como
  // cargar el dato) SOLO para quien puede cargar datos (permiso
  // cargarDatos o admin). Compatible con un string plano (sin detalle,
  // como usaba esta funcion antes de esta fase).
  var nsSinDato = '';
  if(!solo && totales.nivelServicio===null && labels.nivelServicioSinDatoMsg && ocultar.indexOf('nivelServicio')===-1){
    var msg = labels.nivelServicioSinDatoMsg;
    var principal = (typeof msg === 'object') ? msg.principal : msg;
    var puedeVerDetalle = (typeof msg === 'object') && msg.detalle && typeof canLoadData === 'function' && canLoadData();
    nsSinDato = '<div style="grid-column:1 / -1;flex-basis:100%;margin-top:2px;font-size:0.78rem;color:var(--c-warning-dark,#92400e)">'+esc(principal)+'</div>';
    if(puedeVerDetalle){
      nsSinDato += '<div style="grid-column:1 / -1;flex-basis:100%;margin-top:1px;font-size:var(--fs-note);color:var(--c-text-muted)">'+esc(msg.detalle)+'</div>';
    }
  }
  var tarjeta2 = '';
  if(totales.nivelServicio2 !== undefined){
    var ns2Nota = labels.nivelServicio2Nota
      ? ' <span title="'+esc(labels.nivelServicio2Nota)+'" style="cursor:help;color:var(--c-text-muted);font-size:var(--fs-note);border:1px solid var(--c-border,#999);border-radius:50%;padding:0 4px">?</span>'
      : '';
    tarjeta2 = kpiTarjeta({ valor: totales.nivelServicio2===null ? '—' : String(totales.nivelServicio2).replace('.', ',')+' %', etiqueta: labels.nivelServicio2Label||'Nivel de servicio', notaHtml: ns2Nota,
      variacion: ctx.mesEnCurso ? kpiVariacion(null, null, { mesEnCurso: true }) : null });
  }
  var fmtN = function(n){ return n===null||n===undefined ? '—' : n.toLocaleString('es-CO'); };
  var fmtP = function(n){ return n===null||n===undefined ? '—' : String(n).replace('.', ',')+' %'; };
  var rotulo = ctx.rotuloParcial ? '<div class="gd-mes-parcial kpi-fila-completa">'+esc(ctx.rotuloParcial)+'</div>' : '';
  // Fase 227 (pedido de Edwin, 03/11, solo Mobilize): cada tarjeta por clave y
  // el orden lo da el panel (`resumenOrden`); sin esa opcion, el orden de
  // siempre. Fase 246: Trafico de Llamadas pasa TRAFICO_ORDEN_TARJETAS_LLAMADAS
  // cuando el panel no trae orden propio; Fase 248: WhatsApp tambien lo pasa. "eficacia" es solo un lugar
  // (#<prefijo>-ef-res-<i>) que llena _eficaciaDibujarTarjetaResumen
  // (eficacia.js), y solo si el panel la pide (`ctx.eficaciaEnResumen`).
  var tarjetas = {
    total: kpiTarjeta({ valor: fmtN(totales.total), etiqueta: labels.total, variacion: variacion('total', 'num') }),
    contestadas: kpiTarjeta({ valor: fmtN(totales.contestadas), etiqueta: labels.contestadas, variacion: variacion('contestadas', 'num') }),
    abandonadas: kpiTarjeta({ valor: fmtN(totales.abandonadas), etiqueta: labels.abandonadas, variacion: variacion('abandonadas', 'num', true) }),
    nivelAtencion: kpiTarjeta({ valor: fmtP(totales.nivelAtencion), etiqueta: 'Nivel de atención', variacion: variacion('nivelAtencion', 'pct'), meta: metaNivel }),
    tasaAbandono: ocultar.indexOf('tasaAbandono')!==-1 ? '' : kpiTarjeta({ valor: fmtP(totales.tasaAbandono), etiqueta: 'Tasa de abandono', variacion: variacion('tasaAbandono', 'pct', true), meta: metaAband }),
    nivelServicio: ocultar.indexOf('nivelServicio')!==-1 ? '' : kpiTarjeta({ valor: fmtP(totales.nivelServicio), etiqueta: labels.nivelServicioLabel||'Nivel de servicio', notaHtml: nsNota, variacion: variacion('nivelServicio', 'pct'), meta: metaNs }),
    eficacia: ctx.eficaciaEnResumen ? '<div class="aurora-kpi enc-ef" id="'+prefijo+'-ef-res-'+i+'"><div class="kv">…</div><div class="kl">Eficacia</div></div>' : '',
  };
  var orden = traficoOrdenTarjetas(ctx.orden, !!ctx.eficaciaEnResumen);
  // Fase 235: la fila "solo titulos" de Mobilize (8 tarjetas) usa columnas
  // mas angostas desde 1024 px para que quepan en una fila (styles.css).
  if(kpisEl.classList) kpisEl.classList.toggle('kpis-fila-ancha', solo);
  kpisEl.innerHTML = rotulo +
    orden.map(function(k){ return tarjetas[k] || ''; }).join('') +
    tarjeta2 +
    nsSinDato;
}

// Grafica principal del "Resumen": barras Total/Contestadas + linea Nivel
// de Atencion, combinada por periodo o separada por linea (skill/cola)
// segun el checkbox "Ver por separado". `labelTotal`/`labelContestadas`
// son el unico texto que cambia por canal.
// Fase 152 (B1): umbral configurado (pantalla Umbrales) de una metrica, o
// null. Sin umbral no hay linea de meta.
function _traficoUmbral(metrica, campana){
  return (campana && typeof _gdUmbralPara === 'function') ? _gdUmbralPara(metrica, campana) : null;
}

// Fase 152 (B1): series con la paleta categorica (colorSerie, charts.js),
// nunca el semaforo; linea de meta punteada de Nivel de atencion si hay
// umbral para `campana`.
function _traficoDibujarResumenChart(prefijo, i, agregado, combinar, labelTotal, labelContestadas, campana){
  var canvasId = prefijo+'-canvas-'+i;
  var labels, datasets;
  var CDl = colorSerie('principal');
  var CGl = colorSerie('secundaria');
  var COl = colorSerie('linea');
  var pal = PC;

  if(combinar){
    labels = agregado.map(function(a){ return a.periodo; });
    datasets = [
      { type:'bar', label:labelTotal, data: agregado.map(function(a){return a.totalLlamadas;}), backgroundColor: CDl, yAxisID:'y', borderRadius:3 },
      Object.assign({ type:'bar', label:labelContestadas, data: agregado.map(function(a){return a.contestadas;}), backgroundColor: CGl, yAxisID:'y', borderRadius:3 }, estiloBarraSecundaria()),
      { type:'line', label:'Nivel de Atención', data: agregado.map(function(a){return a.nivelAtencionPct;}), borderColor: COl, backgroundColor: COl, yAxisID:'y2', borderWidth:2.5, pointRadius:3, tension:0.3,
        // Fase 152 (B9): "4.325 de 4.547" en el tooltip y en Ver datos.
        fraccion: { num: agregado.map(function(a){ return a.contestadas; }), den: agregado.map(function(a){ return a.totalLlamadas; }) } },
    ];
  } else {
    var periodos = agregado.map(function(a){ return a.periodo; }).filter(function(v,idx,arr){ return arr.indexOf(v)===idx; }).sort();
    var skillsPresentes = agregado.map(function(a){ return a.skillName; }).filter(function(v,idx,arr){ return arr.indexOf(v)===idx; });
    datasets = [];
    skillsPresentes.forEach(function(sk){
      var porPeriodo = {};
      agregado.filter(function(a){ return a.skillName===sk; }).forEach(function(a){ porPeriodo[a.periodo]=a; });
      // Color por identidad de la linea (paleta-logic.js), no por posicion:
      // la misma linea se ve siempre del mismo color, combinada o separada,
      // sin importar el orden en que aparezca tras subir un archivo nuevo.
      var color = (typeof paletaColorPara==='function') ? paletaColorPara(sk, pal) : pal[0];
      // Fase 87 (tema C): el nombre visible de la linea/cola pasa por
      // textoFormatoNombre -- `sk` (usado para el color y para leer
      // porPeriodo) sigue siendo el valor original.
      var skLbl = textoFormatoNombre(sk);
      datasets.push({ type:'bar', label: skLbl+' — '+(labelTotal === 'Total Llamadas' ? 'Total' : labelTotal), data: periodos.map(function(p){ return porPeriodo[p]?porPeriodo[p].totalLlamadas:0; }), backgroundColor: color, yAxisID:'y', borderRadius:3 });
      datasets.push({ type:'line', label: skLbl+' — Nivel de Atención', data: periodos.map(function(p){ return porPeriodo[p]?porPeriodo[p].nivelAtencionPct:null; }), borderColor: color, backgroundColor: color, yAxisID:'y2', borderWidth:2, pointRadius:2, tension:0.3,
        fraccion: { num: periodos.map(function(p){ return porPeriodo[p]?porPeriodo[p].contestadas:null; }), den: periodos.map(function(p){ return porPeriodo[p]?porPeriodo[p].totalLlamadas:null; }) } });
    });
    labels = periodos;
  }

  var o = (typeof loBar==='function') ? loBar() : { responsive:true, maintainAspectRatio:false, plugins:{} };
  o.scales = {
    y: { position:'left', grid:{color:(typeof CHART_GRID!=='undefined'?CHART_GRID:'#f0f4f8')}, ticks:{font:{size:12}} },
    y2: { position:'right', min:0, max:100, grid:{display:false}, ticks:{font:{size:12}, callback:function(v){ return gdFmtValor(v,'%'); }} },
    x: { grid:{display:false}, ticks:{font:{size:12}, maxRotation:60} },
  };
  if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(o, function(v, ctx){
    if(v===null||v===undefined) return '';
    return ctx.dataset.yAxisID==='y2' ? gdFmtValor(v,'%') : gdFmtValor(v);
  }); else o.plugins.datalabels = { display:false };
  o.plugins.tooltip = { callbacks: { label: function(ctx){
    var v = ctx.parsed.y;
    var suf = ctx.dataset.yAxisID==='y2' ? '%' : '';
    return ctx.dataset.label + ': ' + (v===null||v===undefined ? '—' : (suf ? gdFmtValor(v,'%') : v.toLocaleString('es-CO')));
  } } };
  agregarLineaMeta(datasets, o, _traficoUmbral('nivel_atencion', campana), labels.length, 'y2', ' %');

  if(typeof _gdChart === 'function'){
    _gdChart(canvasId, { data:{ labels: labels, datasets: datasets }, options: o });
  }
}

function _traficoDibujarAbandono(prefijo, i, agregadoComb, campana){
  var CDl = colorSerie('principal');
  var COl = colorSerie('linea');
  var oAband = (typeof loBar==='function') ? loBar() : { responsive:true, maintainAspectRatio:false, plugins:{} };
  oAband.scales = {
    y: { position:'left', grid:{color:(typeof CHART_GRID!=='undefined'?CHART_GRID:'#f0f4f8')}, ticks:{font:{size:12}} },
    y2: { position:'right', min:0, grid:{display:false}, ticks:{font:{size:12}, callback:function(v){ return gdFmtValor(v,'%'); }} },
    x: { grid:{display:false}, ticks:{font:{size:12}, maxRotation:60} },
  };
  if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(oAband, function(v, ctx){
    if(v===null||v===undefined) return '';
    return ctx.dataset.yAxisID==='y2' ? gdFmtValor(v,'%') : gdFmtValor(v);
  }); else oAband.plugins.datalabels = { display:false };
  oAband.plugins.tooltip = { callbacks: { label: function(ctx){
    var v = ctx.parsed.y;
    var suf = ctx.dataset.yAxisID==='y2' ? '%' : '';
    return ctx.dataset.label + ': ' + (v===null||v===undefined ? '—' : (suf ? gdFmtValor(v,'%') : v.toLocaleString('es-CO')));
  } } };
  // Fase 244 (pedido de Edwin, 04/11): con display 'auto' las etiquetas de
  // las barras (cantidad) chocaban con las de la linea (%) y el plugin las
  // escondia: solo se veia la ultima. Ahora CADA barra lleva su etiqueta de 2
  // lineas -- cantidad y % de abandono de ese periodo -- y la linea no repite
  // la suya. Con mas de TRAFICO_ABANDONO_ETIQUETAS_MAX barras (vista por dia)
  // vuelve a 'auto' para que no se monten. Llamadas y WhatsApp, todos los clientes.
  var etiquetaBarra = traficoAbandonoEtiquetaBarra(agregadoComb);
  var dsAband = [
    { type:'bar', label:'Abandono', data: agregadoComb.map(function(a){return a.llamadasAbandonadas;}), backgroundColor: CDl, yAxisID:'y', borderRadius:3,
      datalabels: { display: function(ctx){ return etiquetaBarra(ctx.dataIndex) === '' ? false : (agregadoComb.length <= TRAFICO_ABANDONO_ETIQUETAS_MAX ? true : 'auto'); }, anchor:'end', align:'end', clamp:true, textAlign:'center',
        formatter: function(v, ctx){ return etiquetaBarra(ctx.dataIndex); } } },
    { type:'line', label:'% Abandono', data: agregadoComb.map(function(a){return a.tasaAbandonoPct;}), borderColor: COl, backgroundColor: COl, yAxisID:'y2', borderWidth:2.5, pointRadius:3, tension:0.3,
      datalabels: { display:false },
      fraccion: { num: agregadoComb.map(function(a){ return a.llamadasAbandonadas; }), den: agregadoComb.map(function(a){ return a.totalLlamadas; }) } },
  ];
  oAband.layout = Object.assign({}, oAband.layout, { padding: { top: 36 } }); // espacio para la etiqueta de 2 lineas
  agregarLineaMeta(dsAband, oAband, _traficoUmbral('tasa_abandono', campana), agregadoComb.length, 'y2', ' %');
  var umbralAb = _traficoUmbral('tasa_abandono', campana);
  // Fase 263: barras abajo (con sus etiquetas) y la linea del % en la franja de arriba.
  var escAb = traficoAbandonoEscalas(agregadoComb, umbralAb && umbralAb.verde);
  if(escAb){
    oAband.scales.y.max = escAb.yMax; oAband.scales.y.beginAtZero = true;
    oAband.scales.y.ticks.callback = function(v){ return v > escAb.yMax * TRAFICO_ABANDONO_BARRAS_ALTO * 1.02 ? '' : gdFmtValor(v); };
    oAband.scales.y2.min = escAb.y2Min; oAband.scales.y2.max = escAb.y2Max;
    oAband.scales.y2.ticks.callback = function(v){ var desde = escAb.y2Min + (escAb.y2Max - escAb.y2Min) * (TRAFICO_ABANDONO_LINEA_DESDE - 0.04); return (v < 0 || v < desde) ? '' : gdFmtValor(v,'%'); };
  }
  if(typeof _gdChart === 'function'){
    _gdChart(prefijo+'-canvas-ab-'+i, { data:{ labels: agregadoComb.map(function(a){return a.periodo;}),
      datasets: dsAband }, options: oAband });
  }
}

function _traficoDibujarAht(prefijo, i, agregadoComb, fmtTiempo){
  var CDl = colorSerie('principal');
  var fmt = fmtTiempo || _traficoFmtTiempoMMSS;
  var fmtDL = function(v){ return (v===null||v===undefined) ? '' : fmt(v); };
  var oAht = (typeof lo==='function') ? lo(null, 60) : { responsive:true, maintainAspectRatio:false, plugins:{} };
  if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(oAht, fmtDL);
  else oAht.plugins.datalabels = { display:false };
  oAht.scales.y.ticks.callback = fmt;
  oAht.plugins.tooltip = { callbacks: { label: function(ctx){ return 'AHT: ' + fmt(ctx.parsed.y); } } };
  if(typeof _gdChart === 'function'){
    _gdChart(prefijo+'-canvas-aht-'+i, { type:'line', data:{ labels: agregadoComb.map(function(a){return a.periodo;}),
      datasets:[{ label:'AHT', data: agregadoComb.map(function(a){return a.ahtSegundos;}), borderColor: CDl, backgroundColor: CDl, borderWidth:2.5, pointRadius:3, tension:0.3, fill:false }] },
      options: oAht });
  }
}

// `soloAsa` (opcional, Fase 131 Parte 2, pedido de Edwin para Mobilize: ATA
// "se guarda pero no se grafica"): dibuja solo la serie ASA, en el canvas de
// la sub-pestaña "asa" en vez de "asaata". Sin pasarlo (ORLANT/AURORA/HLM),
// sigue dibujando las 2 series en "asaata", exactamente igual que siempre.
// `separadas` (Fase 160, Flujo de Llamadas): ASA y ATA en 2 graficas (ver
// TRAFICO_ASA_ATA_SEPARADAS), mismos datos y mismo estilo.
function _traficoDibujarAsaAta(prefijo, i, agregadoComb, fmtTiempo, soloAsa, separadas){
  var CDl = colorSerie('principal');
  var COl = colorSerie('linea');
  var fmt = fmtTiempo || _traficoFmtTiempoMMSS;
  var fmtDL = function(v){ return (v===null||v===undefined) ? '' : fmt(v); };
  var oAsaAta = (typeof lo==='function') ? lo(null, 60) : { responsive:true, maintainAspectRatio:false, plugins:{} };
  if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(oAsaAta, fmtDL);
  else oAsaAta.plugins.datalabels = { display:false };
  oAsaAta.scales.y.ticks.callback = fmt;
  oAsaAta.plugins.tooltip = { callbacks: { label: function(ctx){ return ctx.dataset.label + ': ' + fmt(ctx.parsed.y); } } };
  var datasets = [
    { label:'ASA', data: agregadoComb.map(function(a){return a.asaSegundos;}), borderColor: CDl, backgroundColor: CDl, borderWidth:2.5, pointRadius:3, tension:0.3, fill:false },
  ];
  if(!soloAsa){
    datasets.push({ label:'ATA', data: agregadoComb.map(function(a){return a.ataSegundos;}), borderColor: COl, backgroundColor: COl, borderWidth:2.5, pointRadius:3, tension:0.3, fill:false });
  }
  var canvasId = prefijo+(soloAsa?'-canvas-asa-':'-canvas-asaata-')+i;
  if(typeof _gdChart !== 'function') return;
  var etiquetas = agregadoComb.map(function(a){return a.periodo;});
  if(separadas && !soloAsa){
    datasets.forEach(function(ds, k){
      var o = (typeof lo==='function') ? lo(null, 60) : { responsive:true, maintainAspectRatio:false, plugins:{} };
      if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(o, fmtDL);
      else o.plugins.datalabels = { display:false };
      o.scales.y.ticks.callback = fmt;
      o.plugins.tooltip = oAsaAta.plugins.tooltip;
      _gdChart(prefijo+TRAFICO_ASA_ATA_SEPARADAS[k].sufijo+i, { type:'line', data:{ labels: etiquetas, datasets: [ds] }, options: o });
    });
    return;
  }
  _gdChart(canvasId, { type:'line', data:{ labels: etiquetas, datasets: datasets }, options: oAsaAta });
}

// Solo SL 20s en Llamadas (Fase 68, Pedido 3): serviceLevel10secPct/
// serviceLevel30secPct se siguen calculando y guardando igual en ambos
// canales, solo dejaron de graficarse aqui. Llamadas llama esta funcion
// con solo 3 argumentos (campo/labelSerie/extra quedan undefined) --
// sigue exactamente 1 sola serie a 20s, igual que siempre.
//
// `extra` (opcional, Fase 90 tema A, solo WhatsApp): { campo, labelSerie,
// sinDatoMsg } -- una SEGUNDA serie (20s, la que YA existe en Wolkvox) que
// se grafica SIEMPRE que el periodo la traiga, ademas de la principal
// (`campo`/`labelSerie`, resaltada: linea mas gruesa y primera en la
// leyenda -- en WhatsApp la principal es 5 minutos, la tolerancia que
// pidio el jefe). Si la serie PRINCIPAL no tiene NINGUN dato en el
// periodo pero la secundaria SI, `_gdChart` ya no ve la grafica "vacia"
// (una de las 2 series tiene datos) asi que dibuja igual la secundaria --
// aqui se agrega un aviso especifico DENTRO del area de la grafica
// (nunca en blanco, nunca se sustituye un umbral por el otro).
// Fase 152 (B1): `umbralMeta` (opcional) = umbral de la meta de nivel de
// servicio -- solo Llamadas lo pasa (service_level, 80/20); WhatsApp no
// tiene meta acordada.
function _traficoDibujarSL(prefijo, i, agregadoComb, campo, labelSerie, extra, umbralMeta){
  campo = campo || 'serviceLevel20secPct';
  labelSerie = labelSerie || 'SL 20s';
  var CMl = colorSerie('principal');
  var COl = colorSerie('linea');
  var oSl = (typeof lo==='function') ? lo(null, 60) : { responsive:true, maintainAspectRatio:false, plugins:{} };
  if(typeof loDatalabelsAuto === 'function') loDatalabelsAuto(oSl, function(v){ return (v===null||v===undefined) ? '' : gdFmtValor(v,'%'); });
  else oSl.plugins.datalabels = { display:false };
  oSl.scales.y.min = 0; oSl.scales.y.max = 100;
  oSl.scales.y.ticks.callback = function(v){ return gdFmtValor(v,'%'); };
  oSl.plugins.tooltip = { callbacks: { label: function(ctx){
    var v = ctx.parsed.y;
    return ctx.dataset.label + ': ' + (v===null||v===undefined ? '—' : gdFmtValor(v,'%'));
  } } };
  var datasets = [
    { label:labelSerie, data: agregadoComb.map(function(a){return a[campo];}), borderColor: CMl, backgroundColor: CMl, borderWidth: extra ? 3.5 : 2.5, pointRadius: extra ? 4 : 3, tension:0.3, fill:false },
  ];
  if(extra){
    // Fase 152: linea continua (la punteada queda reservada a la meta).
    datasets.push({ label: extra.labelSerie, data: agregadoComb.map(function(a){return a[extra.campo];}), borderColor: COl, backgroundColor: COl, borderWidth:2, pointRadius:3, tension:0.3, fill:false });
  }
  agregarLineaMeta(datasets, oSl, umbralMeta || null, agregadoComb.length, 'y', ' %');
  var canvasId = prefijo+'-canvas-sl-'+i;
  if(typeof _gdChart === 'function'){
    _gdChart(canvasId, { type:'line', data:{ labels: agregadoComb.map(function(a){return a.periodo;}), datasets: datasets }, options: oSl });
  }
  if(extra && extra.sinDatoMsg){
    var el = document.getElementById(canvasId);
    var wrap = el && el.closest ? el.closest('.aurora-chart-wrap') : null;
    var aviso = wrap ? wrap.querySelector('.oc-sindato-serie') : null;
    var necesitaAviso = gdSerieSinDatoAvisoNecesario(
      agregadoComb.map(function(a){ return a[campo]; }),
      agregadoComb.map(function(a){ return a[extra.campo]; })
    );
    if(necesitaAviso && wrap){
      if(!aviso){
        aviso = document.createElement('div');
        aviso.className = 'oc-sindato-serie';
        aviso.style.cssText = 'text-align:center;color:var(--c-warning-dark,#92400e);font-size:0.78rem;padding:6px 8px 0';
        wrap.appendChild(aviso);
      }
      // Fase 94 (tema C): mismo criterio de 2 niveles que _traficoDibujarKpis
      // -- `principal` para cualquiera, `detalle` (como cargar el dato)
      // solo para quien puede cargar datos. Compatible con string plano.
      var msgSl = extra.sinDatoMsg;
      var principalSl = (typeof msgSl === 'object') ? msgSl.principal : msgSl;
      var puedeVerDetalleSl = (typeof msgSl === 'object') && msgSl.detalle && typeof canLoadData === 'function' && canLoadData();
      aviso.innerHTML = esc(principalSl) + (puedeVerDetalleSl ? '<div style="margin-top:2px;font-size:0.9em;color:var(--c-text-muted)">'+esc(msgSl.detalle)+'</div>' : '');
    } else if(aviso){
      aviso.remove();
    }
  }
}

// Totales de un conjunto de filas YA filtrado (nunca promedio de % diarios):
// suma primero, calcula el % despues -- mismo criterio de traficoAgregar.
// Nivel de servicio a 20s ponderado por el total del mismo rango (Fase 87).
// Fase 152: extraido para calcular tambien el mes anterior con los mismos
// filtros (variacion de las tarjetas).
function _traficoTotalesLlamadas(filas){
  var total = filas.reduce(function(a,f){ return a+f.totalLlamadas; }, 0);
  var contestadas = filas.reduce(function(a,f){ return a+f.contestadas; }, 0);
  var tieneAband = filas.some(function(f){ return f.llamadasAbandonadas!=null; });
  var abandonadas = tieneAband ? filas.reduce(function(a,f){ return a+(f.llamadasAbandonadas||0); }, 0) : null;
  // Fase 155: nivel de atencion y tasa de abandono los calcula el sistema
  // (suma / suma); sin abandonadas en el archivo, ingresadas - contestadas.
  var abandCalculo = filas.reduce(function(a,f){ return a+traficoAbandonadasDe(f); }, 0);
  var pcts = traficoPctAtencionAbandono(total, contestadas, abandCalculo);
  var r1 = function(n){ return n===null ? null : Math.round(n*10)/10; };
  return {
    total: total, contestadas: contestadas, abandonadas: abandonadas,
    nivelAtencion: r1(pcts.nivelAtencionPct),
    tasaAbandono: r1(pcts.tasaAbandonoPct),
    nivelServicio: traficoServiceLevelPromedioPeriodo(filas, 'serviceLevel20secPct'),
  };
}

// ── Fase OC1 (Edwin, 02/12/2026): ocupación de llamadas (Wolkvox agent_1, columna OCCUPANCY por asesor y día) ──
// Solo ORLANT: botón «Ocupación» después de «Flujo de Llamadas» y recuadro «Promedio ocupación llamadas» al final de
// las tarjetas. Respeta Desde/Hasta, la granularidad y el filtro de meses de la pestaña.
var TRAFICO_CAMPANAS_OCUPACION = ['ORLANT'];
var _traficoOcupDatos = {};
var TRAFICO_OCUP_PX_ASESOR = 46; // Fase OC6b: ancho mínimo por asesor en la gráfica por asesor
function _traficoSubtabsConOcupacion(campana, subtabs){
  var l = (subtabs || TRAFICO_SUBTABS).slice();
  if(TRAFICO_CAMPANAS_OCUPACION.indexOf(campana) === -1 || l.some(function(s){ return s.key === 'ocupacion'; })) return l;
  var k = l.findIndex(function(s){ return s.key === 'resumen'; });
  l.splice(k + 1, 0, { key: 'ocupacion', label: 'Ocupación' });
  return l;
}
async function _traficoOcupacionFilas(campana){
  if(!_traficoOcupDatos[campana]){
    try{ _traficoOcupDatos[campana] = await apiRequest('GET', '/calidad/ocupacion?campana='+encodeURIComponent(campana)) || []; }
    catch(e){ _traficoOcupDatos[campana] = []; }
  }
  return _traficoOcupDatos[campana];
}
// Ocupación de WhatsApp (Edwin, 07/12/2026): tiempo en WhatsApp y disponible por asesor y día.
var _traficoOcupWppDatos = {};
async function _traficoOcupacionWppFilas(campana){
  if(!_traficoOcupWppDatos[campana]){
    try{ _traficoOcupWppDatos[campana] = await apiRequest('GET', '/calidad/ocupacion-whatsapp?campana='+encodeURIComponent(campana)) || []; }
    catch(e){ _traficoOcupWppDatos[campana] = []; }
  }
  return _traficoOcupWppDatos[campana];
}
function _traficoOcupacionCard(id, promedio, etiqueta){
  return '<div class="aurora-kpi" id="'+id+'"><div class="kv">'+(promedio == null ? '—' : promedio.toLocaleString('es-CO')+' %')+'</div><div class="kl">'+(etiqueta || 'Promedio ocupación llamadas')+'</div></div>';
}
// Recuadro «Promedio ocupación llamadas» al final de las tarjetas del Resumen (con los filtros del panel). `pre` 'tww'
// (07/12/2026): «Promedio ocupación WhatsApp», el mismo % general de su sub-pestaña «Ocupación» con las fechas del panel.
var _traficoOcupVez = {};
async function _traficoOcupacion(i, campana, estado, mesesTarj, pre){
  pre = pre || 'tv';
  if(TRAFICO_CAMPANAS_OCUPACION.indexOf(campana) === -1) return;
  var kpisEl = document.getElementById(pre+'-kpis-'+i);
  if(!kpisEl) return;
  var esWpp = pre === 'tww', id = pre+'-ocup-res-'+i, desde = estado.desde, hasta = estado.hasta;
  var vez = _traficoOcupVez[id] = (_traficoOcupVez[id] || 0) + 1;
  var filas = esWpp ? await _traficoOcupacionWppFilas(campana) : await _traficoOcupacionFilas(campana);
  // Cambió el filtro o el panel mientras llegaban los datos: lo dibuja la llamada más nueva.
  if(vez !== _traficoOcupVez[id] || document.getElementById(pre+'-kpis-'+i) !== kpisEl) return;
  var op = { desde: desde, hasta: hasta, meses: mesesTarj || [], granularidad: 'mes' };
  var tarj = esWpp ? ocupacionWhatsappAgregar(filas, op) : ocupacionAgregar(filas, op);
  if(!document.getElementById(id)) kpisEl.insertAdjacentHTML('beforeend', _traficoOcupacionCard(id, tarj.promedio, esWpp ? 'Promedio ocupación WhatsApp' : ''));
}
// Fase OC6 (Edwin, 03/12/2026; revierte la parte por línea de OC4): sub-pestaña «Ocupación» solo con el filtro de
// meses. Arriba la ocupación general por mes, en el tiempo; abajo una línea con los asesores en el eje X (nombre
// completo) y su % del período elegido encima de cada punto. «Ver datos» da la tabla (Asesor y Ocupación).
// `pre` (07/12/2026): 'tv' = llamadas; 'tww' = WhatsApp, con sus propios datos.
async function _traficoOcupacionPestana(i, campana, pre){
  pre = pre || 'tv';
  if(TRAFICO_CAMPANAS_OCUPACION.indexOf(campana) === -1) return;
  if(!document.getElementById(pre+'-canvas-ocup-'+i)) return;
  var esWpp = pre === 'tww';
  var filas = esWpp ? await _traficoOcupacionWppFilas(campana) : await _traficoOcupacionFilas(campana);
  var canvas = document.getElementById(pre+'-canvas-ocup-'+i);
  if(!canvas) return; // cambió de sub-pestaña mientras llegaban los datos
  var v = esWpp ? ocupacionWhatsappAgregar(filas, { meses: _gdMeses().slice() }) : ocupacionAgregar(filas, { meses: _gdMeses().slice(), granularidad: 'mes' });
  var kOc = document.getElementById(pre+'-ocup-kpi-'+i);
  if(kOc) kOc.innerHTML = _traficoOcupacionCard(pre+'-ocup-kpi-c-'+i, v.promedio, esWpp ? 'Ocupación de WhatsApp' : '');
  var canvasAs = document.getElementById(pre+'-canvas-ocup-as-'+i);
  if(!v.n){
    canvas.parentNode.innerHTML = '<div class="gd-panel-vacio">Sin datos de ocupación para los meses elegidos. Se cargan desde Wolkvox (un día por consulta).</div>';
    if(canvasAs) canvasAs.parentNode.innerHTML = '';
    return;
  }
  var C = colorSerie('principal');
  var fmt = function(x){ return x == null ? '' : x.toLocaleString('es-CO') + ' %'; };
  var opciones = function(xrot){
    var o = (typeof lo === 'function') ? lo(null, xrot) : { responsive: true, maintainAspectRatio: false, plugins: {}, scales: { x: { ticks: {} }, y: { ticks: {} } } };
    o.plugins.datalabels = Object.assign({}, o.plugins.datalabels || {}, { display: true, align: 'top', anchor: 'end', formatter: fmt });
    o.scales.y.ticks.callback = function(x){ return x + ' %'; };
    o.scales.y.suggestedMin = 0; o.scales.y.suggestedMax = 100;
    if(esWpp) o.scales.x.offset = true; // el primer % no se monta en el eje
    o.plugins.legend = { display: false };
    o.layout = { padding: { top: 22, left: 24, right: 28 } }; // el % del primer y último punto no se corta
    o.plugins.tooltip = { callbacks: { label: function(ctx){ return 'Ocupación: ' + fmt(ctx.parsed.y); } } };
    return o;
  };
  var linea = function(datos){ return [{ label: 'Ocupación', data: datos, borderColor: C, backgroundColor: C, borderWidth: 2.5, pointRadius: 4, tension: 0, fill: false }]; }; // Fase OC6b: recta (la curva bajaba entre puntos)
  if(typeof _gdChart !== 'function') return;
  _gdChart(pre+'-canvas-ocup-'+i, { type: 'line', data: { labels: v.serie.map(function(s){ return typeof mesNombreLargo === 'function' ? mesNombreLargo(s.periodo) : s.periodo; }),
    datasets: linea(v.serie.map(function(s){ return s.promedio; })) }, options: opciones(0) });
  if(canvasAs){
    // Fase OC6b: en pantallas angostas la gráfica se desplaza a lo ancho (mínimo 46 px por asesor) para que no se monten
    // los nombres ni los porcentajes.
    var wrapAs = document.getElementById(pre+'-ocup-as-wrap-'+i);
    if(wrapAs) wrapAs.style.minWidth = (v.porAsesor.length * TRAFICO_OCUP_PX_ASESOR) + 'px';
    var oAs = opciones(60);
    oAs.scales.x.ticks = Object.assign({}, oAs.scales.x.ticks || {}, { autoSkip: false, maxRotation: 60, minRotation: 45 });
    _gdChart(pre+'-canvas-ocup-as-'+i, { type: 'line', data: { labels: v.porAsesor.map(function(a){ return a.agente; }),
      datasets: linea(v.porAsesor.map(function(a){ return a.promedio; })) }, options: oAs });
  }
}

function _traficoRenderContenido(campana, sede, i){
  var claveEstado = _traficoClaveEstado(campana, sede);
  var datosCampana = _trafico[campana];
  var datos = { filas: sede ? datosCampana.filas.filter(function(f){ return f.sede===sede; }) : datosCampana.filas };
  var estado = _traficoEstado[claveEstado];
  var filtradas = traficoFiltrarFilas(datos.filas, { skills: estado.skills, desde: estado.desde, hasta: estado.hasta });
  // Fase 77: un rango sin ninguna fila (ej. Septiembre con solo Agosto
  // cargado) muestra un mensaje explicito en vez de graficas/KPIs en cero
  // que podrian confundirse con "cero llamadas ese mes" -- ver el
  // comentario de _traficoRenderPanel sobre por que ya no se sustituye el
  // rango pedido por el rango por defecto.
  var content = document.getElementById('tv-content-'+i);
  if(!filtradas.length){
    _traficoAgregadoActual[claveEstado] = [];
    if(content) content.innerHTML = '<div style="text-align:center;color:var(--c-text-muted);padding:24px 8px">Sin datos de Tráfico de Llamadas para el período seleccionado ('+esc(estado.desde)+' a '+esc(estado.hasta)+').</div>';
    return;
  }
  // Fase 167: filtro "Meses" -- solo las graficas/export; las tarjetas salen de `filtradas`.
  var agregado = _traficoFiltroMeses(traficoAgregar(filtradas, { granularidad: estado.granularidad, combinar: estado.combinar }), estado.granularidad);
  _traficoAgregadoActual[claveEstado] = agregado;

  // Fase 203: las tarjetas suman solo los meses de MESES (Ago + Oct no cuenta
  // septiembre aunque quede dentro del Desde/Hasta).
  var mesesTarj = _gdMeses().length ? gdMesesTarjetasActual() : null;
  var filasTarj = mesesTarj ? gdFiltrarPorMes(filtradas, function(f){ return f.fecha; }, mesesTarj) : filtradas;
  var tot = _traficoTotalesLlamadas(filasTarj);
  var totalLlamadas = tot.total, totalContestadas = tot.contestadas, totalAbandonadas = tot.abandonadas;
  var nivelAtencion = tot.nivelAtencion, tasaAbandono = tot.tasaAbandono, nivelServicio = tot.nivelServicio;

  // Fase 152 (B8 + B3): si el rango es UN mes calendario, las tarjetas se
  // comparan contra el mes anterior con los MISMOS filtros (skills/sede) --
  // solo si ese mes tiene datos. Si es el mes en curso: rotulo "parcial" y
  // sin comparacion.
  var hoyKpi = gdHoyLocal();
  var mesRango = gdMesDelRango(estado.desde, estado.hasta, hoyKpi);
  var contextoKpis = {};
  if(mesRango){
    if(gdEsMesEnCurso(mesRango, hoyKpi)){
      var ultimoDiaKpi = filtradas.reduce(function(m,f){ return f.fecha > m ? f.fecha : m; }, '');
      contextoKpis = { mesEnCurso: true, rotuloParcial: gdRotuloMesParcial(mesRango, hoyKpi, ultimoDiaKpi, mesNombreLargo) };
    } else {
      var mesAnt = gdMesAnterior(mesRango);
      var filasAnt = traficoFiltrarFilas(datos.filas, { skills: estado.skills, desde: mesAnt + '-01', hasta: gdFinDeMes(mesAnt) });
      contextoKpis = { anteriores: filasAnt.length ? _traficoTotalesLlamadas(filasAnt) : null, mesAnteriorLbl: mesNombreLargo(mesAnt).split(' ')[0].toLowerCase() };
    }
  }

  // Fase 204: `etiquetaTotal` del panel (Mobilize: 'Llamadas ingresadas') en
  // la tarjeta, la leyenda (y con ella el tooltip y Ver datos) y el Excel.
  var pCfgKpis = _traficoPanelConfig[i] || {};
  // Fase 227: orden de las tarjetas y Eficacia en el resumen, solo si el panel los pide (Mobilize).
  // Fase 246: sin orden propio (ORLANT, Aurora, HLM), Nivel de servicio antes de Nivel de atencion.
  contextoKpis.orden = pCfgKpis.resumenOrden || TRAFICO_ORDEN_TARJETAS_LLAMADAS;
  contextoKpis.eficaciaEnResumen = !!pCfgKpis.eficaciaEnResumen;
  // Fase 231: solo cifra y titulo en la fila del resumen (solo si el panel lo pide: Mobilize).
  contextoKpis.soloTitulos = !!pCfgKpis.resumenSoloTitulos;
  _traficoDibujarKpis('tv', i, { total: totalLlamadas, contestadas: totalContestadas, abandonadas: totalAbandonadas, nivelAtencion: nivelAtencion, tasaAbandono: tasaAbandono, nivelServicio: nivelServicio },
    { total: pCfgKpis.etiquetaTotal || 'Total de llamadas', contestadas: 'Llamadas contestadas', abandonadas: 'Llamadas abandonadas',
      nivelServicioLabel: 'Nivel de servicio (20 s)', nivelServicioMetrica: 'service_level',
      nivelServicioNota: 'Promedio simple de la columna SERVICE_LEVEL_20SEC del reporte de Wolkvox (llamadas contestadas dentro de los primeros 20 segundos) en el periodo/filtro actual. No se pondera por llamadas.' }, campana, pCfgKpis.resumenOcultar, contextoKpis);

  _traficoDibujarResumenChart('tv', i, agregado, estado.combinar, pCfgKpis.etiquetaTotal || 'Total Llamadas', 'Llamadas Contestadas', campana);
  _traficoOcupacion(i, campana, estado, mesesTarj); // Fase OC1: recuadro y sub-pestaña «Ocupación» (solo ORLANT)
  // Fase 147 (Parte C): tarjeta FCR desde la Encuesta, solo si el panel la
  // pide (`fcrBase`, hoy solo Mobilize) -- ver _encuestaDibujarFcr (encuesta.js).
  if(pCfgKpis.fcrBase && typeof _encuestaDibujarFcr === 'function') _encuestaDibujarFcr(i, campana, estado.desde, estado.hasta, pCfgKpis.fcrBase, !!pCfgKpis.resumenSoloTitulos);
  // Fase 227: tarjeta Eficacia del resumen (mismo calculo que su sub-pestaña).
  if(pCfgKpis.eficaciaEnResumen && typeof _eficaciaDibujarTarjetaResumen === 'function') _eficaciaDibujarTarjetaResumen(i, campana, estado.desde, estado.hasta, !!pCfgKpis.resumenSoloTitulos);
  // Fase 147 (Parte D): sub-pestaña "One & Done" -- no-op si su canvas no
  // esta en el DOM (otra sub-pestaña activa u otro cliente). Misma base que
  // la tarjeta FCR, asi el numero es identico.
  if(document.getElementById('tv-canvas-oad-'+i) && typeof _encuestaDibujarOneAndDone === 'function') _encuestaDibujarOneAndDone(i, campana, estado.desde, estado.hasta, pCfgKpis.fcrBase || 'total');
  // Fase 198/199: Eficacia, en su sub-pestaña (no-op si su canvas no esta).
  if(document.getElementById('tv-canvas-ef-'+i) && typeof _eficaciaDibujar === 'function') _eficaciaDibujar(i, campana, estado.desde, estado.hasta);

  // Abandono/AHT/ASA-ATA/SL — siempre agregado combinado (traficoAgregar con
  // combinar:true), sin depender del checkbox "Ver skills por separado" de
  // arriba: son la tendencia de la campana completa, igual que las pide
  // InCo. Reutiliza el mismo `filtradas` (mismos filtros de skill/fecha ya
  // aplicados) y traficoAgregar ya testeado.
  var agregadoComb = estado.combinar ? agregado : _traficoFiltroMeses(traficoAgregar(filtradas, { granularidad: estado.granularidad, combinar: true }), estado.granularidad);

  _traficoDibujarAbandono('tv', i, agregadoComb, campana);
  _traficoDibujarAht('tv', i, agregadoComb);
  _traficoDibujarAsaAta('tv', i, agregadoComb, null, false, true);
  _traficoDibujarSL('tv', i, agregadoComb, null, null, null, _traficoUmbral('service_level', campana));

  // Fase 131 (Parte 2, pedido de Edwin para Mobilize): "cada sección con SU
  // resumen acumulado debajo" -- un numero del PERIODO/FILTRO YA aplicado
  // (mismo `filtradas`/`nivelServicio` de arriba) junto al titulo de la sub-pestaña activa de
  // SL/Abandono/ASA/AHT. Solo si el panel lo pide (`p.resumenPorSeccion`) --
  // ORLANT/AURORA/HLM no lo piden, asi que para ellos este bloque no hace
  // nada (el div ni siquiera existe en su DOM).
  var pCfgResumen = _traficoPanelConfig[i] || {};
  if(pCfgResumen.resumenPorSeccion){
    var elResumenSec = document.getElementById('tv-resumen-sec-'+i);
    if(elResumenSec){
      var activoSec = _traficoSubtabActivo[claveEstado] || 'resumen';
      // ASA es tiempo por llamada CONTESTADA, igual que AHT (ver
      // traficoAgregar/traficoAhtPromedioPeriodo, trafico-logic.js) --
      // mismo ponderado por `contestadas`, nunca un promedio simple de los
      // valores diarios.
      var pesoAsa = 0, sumaAsa = 0;
      filtradas.forEach(function(f){
        var w = Number(f.contestadas) || 0;
        if(f.asaSegundos != null && w > 0){ sumaAsa += f.asaSegundos * w; pesoAsa += w; }
      });
      var asaProm = pesoAsa > 0 ? Math.round((sumaAsa / pesoAsa) * 100) / 100 : null;
      var ahtProm = traficoAhtPromedioPeriodo(filtradas);
      // Fase 145 (Mobilize, "ASA y ATA"): ATA es tiempo por llamada
      // ABANDONADA -- mismo ponderado que traficoAgregar (PONDERADOS_POR_
      // ABANDONADAS, trafico-logic.js), nunca un promedio simple. Si la
      // plantilla trae ATA en 0 (Flujo de Mobilize de septiembre), se ve
      // 0:00 tal cual: no se oculta ni se inventa.
      // Fase 146 (decision de Edwin): con datos pero 0 abandonos, 0:00 --
      // traficoAtaPromedioPeriodo (trafico-logic.js), misma regla que la
      // grafica y la exportacion.
      var ataProm = traficoAtaPromedioPeriodo(filtradas);
      var htmlSec = '';
      if(activoSec === 'sl'){
        htmlSec = '<div class="aurora-kpi"><div class="kv">'+(nivelServicio===null?'—':gdFmtValor(nivelServicio,'%'))+'</div><div class="kl">Nivel de servicio del periodo</div></div>';
      } else if(activoSec === 'abandono'){
        htmlSec = '<div class="aurora-kpi"><div class="kv">'+(totalAbandonadas===null?'—':totalAbandonadas.toLocaleString('es-CO'))+'</div><div class="kl">Llamadas abandonadas</div></div>' +
          '<div class="aurora-kpi"><div class="kv">'+(tasaAbandono===null?'—':gdFmtValor(tasaAbandono,'%'))+'</div><div class="kl">% Abandono del periodo</div></div>';
      } else if(activoSec === 'aht'){
        htmlSec = '<div class="aurora-kpi"><div class="kv">'+(ahtProm===null?'—':_traficoFmtTiempoMMSS(ahtProm))+'</div><div class="kl">AHT promedio del periodo</div></div>';
      } else if(activoSec === 'asaata'){
        htmlSec = '<div class="aurora-kpi"><div class="kv">'+(asaProm===null?'—':_traficoFmtTiempoMMSS(asaProm))+'</div><div class="kl">ASA promedio del periodo</div></div>' +
          '<div class="aurora-kpi"><div class="kv">'+(ataProm===null?'—':_traficoFmtTiempoMMSS(ataProm))+'</div><div class="kl">ATA promedio del periodo</div></div>';
      }
      elResumenSec.innerHTML = htmlSec;
    }
  }
}

// Fase 68, Pedidos 3/4 (Edwin, 23/09): la tabla de exportacion (Excel/PDF)
// es una de las "tablas" que Edwin pidio dejar solo con SL 20s y sin Wait
// Time -- mismo alcance que las graficas de arriba, mismo criterio de "se
// sigue calculando/guardando, solo deja de mostrarse" (serviceLevel10secPct/
// serviceLevel30secPct/waitTimeSegundos siguen en `agregado`, solo no se
// incluyen en las columnas exportadas).
// Fase 147 (Parte D): con la sub-pestaña "One & Done" activa se exporta su
// tabla. Fase 150: y con su propio titulo ("One & Done", no "Trafico de
// Llamadas") en el Excel, el PDF y el Exportar del tablero completo.
function _traficoExportEsOneAndDone(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var sede = host ? (host.dataset.sede || null) : null;
  return (_traficoSubtabActivo[_traficoClaveEstado(campana, sede)] || 'resumen') === 'oneanddone' && typeof _encuestaOadDatosExport === 'function';
}
// Fase 199: igual con la sub-pestaña "Eficacia" -- exporta su tabla por mes.
function _traficoExportEsEficacia(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var sede = host ? (host.dataset.sede || null) : null;
  return (_traficoSubtabActivo[_traficoClaveEstado(campana, sede)] || 'resumen') === 'eficacia' && typeof _eficaciaDatosExport === 'function';
}
function _traficoExportTitulo(i){
  if(_traficoExportEsEficacia(i)) return 'Eficacia';
  return _traficoExportEsOneAndDone(i) ? 'One & Done' : 'Trafico de Llamadas';
}

function _traficoDatosExport(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var sede = host ? (host.dataset.sede || null) : null;
  if(_traficoExportEsOneAndDone(i)) return _encuestaOadDatosExport(i);
  if(_traficoExportEsEficacia(i)) return _eficaciaDatosExport(i);
  var agregado = _traficoAgregadoActual[_traficoClaveEstado(campana, sede)] || [];
  var colTotal = (_traficoPanelConfig[i] || {}).etiquetaTotal || 'Total Llamadas'; // Fase 204
  return agregado.map(function(a){
    var fila = {
      Periodo: a.periodo,
      Skill: a.skillName || 'Todas (combinado)',
    };
    fila[colTotal] = a.totalLlamadas;
    return Object.assign(fila, {
      'Llamadas Contestadas': a.contestadas,
      'Llamadas Abandonadas': a.llamadasAbandonadas,
      '% Nivel de Atencion': a.nivelAtencionPct,
      '% Tasa de Abandono': a.tasaAbandonoPct,
      '% Service Level 20s': a.serviceLevel20secPct,
      'ASA (seg)': a.asaSegundos,
      'ATA (seg)': a.ataSegundos,
      'AHT (seg)': a.ahtSegundos,
    });
  });
}

function _traficoExportExcel(i){
  if(typeof XLSX === 'undefined'){ showToast('No se pudo cargar el generador de Excel.'); return; }
  var datos = _traficoDatosExport(i);
  if(!datos.length){ showToast('No hay datos para exportar con estos filtros.'); return; }
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : 'trafico';
  var wb = XLSX.utils.book_new();
  xlsxAgregarAvisoDemo(wb);
  var oad = _traficoExportEsOneAndDone(i);
  var ef = _traficoExportEsEficacia(i);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(datos)), ef ? 'Eficacia' : (oad ? 'One & Done' : 'Trafico'));
  XLSX.writeFile(wb, (ef ? 'Eficacia_' : (oad ? 'One_and_Done_' : 'Trafico_Llamadas_'))+String(campana).replace(/\s+/g,'_')+'.xlsx');
}

function _traficoExportPrint(i){
  var datos = _traficoDatosExport(i);
  if(!datos.length){ showToast('No hay datos para exportar con estos filtros.'); return; }
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : '';
  var tituloPdf = _traficoExportEsEficacia(i) ? 'Eficacia' : (_traficoExportEsOneAndDone(i) ? 'One &amp; Done' : 'Tráfico de Llamadas');
  var w = window.open('', '_blank');
  if(!w){ showToast('Permite las ventanas emergentes para exportar a PDF.'); return; }
  var cols = Object.keys(datos[0]);
  var tabla = '<table><thead><tr>'+cols.map(function(c){ return '<th>'+esc(c)+'</th>'; }).join('')+'</tr></thead><tbody>'+
    datos.map(function(r){ return '<tr>'+cols.map(function(c){ var v=r[c]; return '<td>'+(v===null||v===undefined?'—':esc(v))+'</td>'; }).join('')+'</tr>'; }).join('')+
    '</tbody></table>';
  var avisoHtml = (typeof seedDemoActivo !== 'undefined' && seedDemoActivo)
    ? '<div style="background:#92400e;color:#fff;text-align:center;padding:8px 12px;font-weight:700;border-radius:6px;margin-bottom:16px">'+
      '⚠ DATOS DE DEMOSTRACIÓN — la información de este documento es de prueba y no corresponde a la operación real.</div>'
    : '';
  w.document.write('<!doctype html><html><head><title>'+tituloPdf+' — '+esc(campana)+'</title>'+
    '<style>body{font-family:Segoe UI,system-ui,sans-serif;color:#2a4a58;margin:28px}h1{color:#0d4a5e;font-size:18px}'+
    'table{border-collapse:collapse;width:100%;margin:10px 0 22px;font-size:11px}th{background:#0d4a5e;color:#fff;padding:6px 8px;text-align:left}'+
    'td{padding:5px 8px;border-bottom:1px solid #dde8ef}</style></head><body>'+
    avisoHtml +
    '<h1>'+tituloPdf+' — '+esc(campana)+'</h1>'+tabla+
    '<p style="margin-top:30px;color:#7a9ba8;font-size:10px">Generado por InConexion Platform — '+new Date().toLocaleString('es-CO')+'</p>'+
    '</body></html>');
  w.document.close();
  setTimeout(function(){ w.focus(); w.print(); }, 300);
}
