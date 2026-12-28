// calidad-carga-masiva.js — InConexion Platform.
// Carga masiva de monitoreos de Calidad desde un Excel de 3 hojas:
//   - "Monitoreos" (se diligencia y se sube — la unica hoja que se parsea)
//   - "Diccionario" (referencia: item, categoria, peso%, critico — de apoyo)
//   - "Resumen por Asesor" (de apoyo, se calcula solo, no se parsea)
// Mismo patron que el resto de cargas (cargas.js, NSD en metas.js): parseo
// y preview 100% en el navegador con XLSX.js, el servidor solo recibe filas
// ya validadas como JSON (POST /api/monitoreos/bulk). Primera campana real:
// CARTERA INTERNA (14 items, ver server/calidad-plantillas-seed.js). El
// parseo en si (puro, sin DOM) vive en calidad-carga-masiva-logic.js.

var _cmParsed = null; // { campana, archivoNombre, filas, plantillaId? } listo para POST

// Fase CM1 (27/11/2026): una campaña con varias plantillas (p. ej. las dos sedes de Hospital La María) elige con
// cuál se lee y se califica el archivo. Con una sola, la principal, como siempre (sin selector).
var _cmPlantillaSel = {};
function cmPlantillasElegibles(){ return typeof calPlantillasUsables === 'function' ? calPlantillasUsables(_ccampana) : []; }
function cmPlantillaElegida(){
  var lista = cmPlantillasElegibles();
  if(lista.length < 2) return null;
  var id = _cmPlantillaSel[_ccampana];
  return lista.find(function(p){ return p.id === id; }) || lista.find(function(p){ return p.principal; }) || lista[0];
}
function cmItems(){ var p = cmPlantillaElegida(); return p ? (p.items || []) : calItemsPrincipal(_ccampana); }
function cmRenderPlantillaSel(){
  var cont = document.getElementById('cm-plantilla-sel');
  if(!cont) return;
  var lista = cmPlantillasElegibles(), elegida = cmPlantillaElegida();
  if(!elegida){ cont.innerHTML = ''; return; }
  cont.innerHTML = '<div class="ig cm-plantilla-sel"><label for="cm-plantilla">Plantilla con la que se califica el archivo</label>' +
    '<select id="cm-plantilla" data-onchange="cmElegirPlantilla(this.value)">' +
    lista.map(function(p){ return '<option value="'+p.id+'"'+(p.id===elegida.id?' selected':'')+'>'+esc(p.nombre || p.campana)+(p.principal?' (principal)':'')+'</option>'; }).join('') +
    '</select></div>';
}
function cmElegirPlantilla(v){
  _cmPlantillaSel[_ccampana] = v ? Number(v) : null;
  cancelarPreviewMonitoreos(); // otra plantilla: se vuelve a elegir el archivo
}

function descargarPlantillaMonitoreos(){
  if(typeof XLSX==='undefined'){ showToast('No se pudo cargar el generador de Excel.'); return; }
  var items = cmItems(); // Fase CM1: la elegida (o la principal si hay una sola)
  if(!items.length){ showToast('Esta campaña no tiene plantilla de calificación.'); return; }

  // Fase 117: item.label viene del diccionario de criterios de Calidad,
  // texto libre configurado desde Gestion de Usuarios/Calidad -- igual que
  // cualquier otro texto libre que termina en un .xlsx, pasa por
  // xlsxFilasSeguras antes de escribirse (inyeccion de formulas).
  var headerMonitoreos = CM_COLUMNAS_FIJAS.map(function(c){ return c.label; }).concat(items.map(function(it){ return it.label; }));
  var wsMonitoreos = XLSX.utils.aoa_to_sheet(xlsxFilasSeguras([headerMonitoreos]));
  wsMonitoreos['!cols'] = headerMonitoreos.map(function(){ return { wch: 20 }; });

  var dicAoa = [['#','Categoria','Item','Peso %','Critico']].concat(
    items.map(function(it){ return [it.n, it.cat, it.label, it.weight, it.critico ? 'SI' : 'NO']; })
  );
  var wsDic = XLSX.utils.aoa_to_sheet(xlsxFilasSeguras(dicAoa));
  wsDic['!cols'] = [{wch:4},{wch:16},{wch:55},{wch:9},{wch:9}];

  var wsResumen = XLSX.utils.aoa_to_sheet([['Asesor','# Monitoreos','Promedio','Clasificacion']]);
  wsResumen['!cols'] = [{wch:24},{wch:14},{wch:12},{wch:16}];

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMonitoreos, 'Monitoreos');
  XLSX.utils.book_append_sheet(wb, wsDic, 'Diccionario');
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen por Asesor');
  var pDesc = cmPlantillaElegida(); // Fase CM1: el nombre del archivo dice de qué plantilla es
  XLSX.writeFile(wb, 'plantilla_monitoreos_'+String((pDesc && pDesc.nombre) || _ccampana || '').replace(/[\s·]+/g,'_')+'.xlsx');
}

async function procesarArchivoMonitoreos(input){
  var plantilla = cmPlantillaElegida(); // Fase CM1
  var items = cmItems();
  if(!items.length){ showToast('Esta campaña no tiene plantilla de calificación.'); input.value=''; return; }
  var file = input.files && input.files[0];
  if(!file) return;

  var buf;
  try{ buf = await file.arrayBuffer(); }
  catch(e){ showToast('No se pudo leer el archivo'); return; }
  var wb, aoa;
  try{
    wb = XLSX.read(new Uint8Array(buf), { type:'array', cellDates:true });
    var sheetName = wb.SheetNames.indexOf('Monitoreos')!==-1 ? 'Monitoreos' : wb.SheetNames[0];
    var ws = wb.Sheets[sheetName];
    aoa = XLSX.utils.sheet_to_json(ws, { header:1, blankrows:false, defval:null });
  }catch(e){ showToast('El archivo no es un Excel válido'); input.value=''; return; }

  var res = cmParseRows(aoa, items);
  if(res.error){ showToast(res.error, 'error'); input.value=''; return; }

  _cmParsed = { campana: _ccampana, archivoNombre: file.name, filas: res.filas };
  if(plantilla) _cmParsed.plantillaId = plantilla.id;
  // Fase 353: avisa de los nombres que no coinciden exacto con un usuario ASESOR (no llegarian a su portal).
  var avEnlace = typeof calEnlaceAvisosCarga === 'function' ? await calEnlaceAvisosCarga(_ccampana, res.filas) : [];
  _renderPreviewMonitoreos(file.name + (plantilla ? ' · plantilla «' + (plantilla.nombre || plantilla.campana) + '»' : ''), res.filas, (res.sinColumna && res.sinColumna.length ? [cmAvisoItemsSinColumna(res.sinColumna)] : []).concat(avEnlace, res.avisos||[]).concat(res.sinCanal && typeof cmAvisoSinCanal==='function' ? [cmAvisoSinCanal(res.sinCanal)] : [])); // 09/12: + filas sin canal auditado
}

function _renderPreviewMonitoreos(nombre, filas, avisos){
  document.getElementById('cm-preview-nombre').textContent = nombre;
  cmMostrarResultado(null);
  document.getElementById('cm-avisos').innerHTML = avisos.map(function(a){ return '&#9888; '+esc(a); }).join('<br>');
  var head = '<tr><th>Asesor</th><th>Fecha</th><th>Canal auditado</th><th>ID Llamada</th><th># Ítems respondidos</th></tr>';
  var body = filas.slice(0,60).map(function(f){
    return '<tr><td>'+esc(f.asesor)+'</td><td>'+esc(f.fecha)+'</td><td>'+esc(typeof cc2CanalAuditadoTexto==='function'?cc2CanalAuditadoTexto(f.canalAuditado):(f.canalAuditado||'Sin dato'))+'</td><td>'+esc(f.idLlamada||'—')+'</td><td>'+Object.keys(f.answers).length+'</td></tr>';
  }).join('');
  if(filas.length>60) body += '<tr><td colspan="5" style="text-align:center;color:var(--c-text-muted)">… y '+(filas.length-60)+' filas más</td></tr>';
  document.getElementById('cm-preview-table').innerHTML = head + body;
  document.getElementById('cm-preview-card').style.display = '';
}

// 28/12/2026: las filas que no se guardaron quedan en pantalla, con su motivo (el aviso corto se va a los 3 s), hasta elegir otro archivo.
function cmMostrarResultado(resp){
  var caja = document.getElementById('cm-resultado'); if(!caja) return;
  var av = (resp && resp.omitidas && resp.avisos) || [];
  caja.style.display = av.length ? '' : 'none';
  caja.innerHTML = av.length ? '<strong>'+esc(cmTextoResultado(resp))+'.</strong><br>'+av.slice(0,60).map(function(a){ return '&#9888; '+esc(a); }).join('<br>')+(av.length>60 ? '<br>… y '+(av.length-60)+' más' : '') : '';
}

function cancelarPreviewMonitoreos(){
  _cmParsed = null;
  cmMostrarResultado(null); // lo de la carga anterior no se queda al cambiar de campaña o de pestaña
  var card = document.getElementById('cm-preview-card');
  if(card) card.style.display = 'none';
  var input = document.getElementById('cm-file');
  if(input) input.value = '';
  var avisos = document.getElementById('cm-avisos');
  if(avisos) avisos.innerHTML = '';
  cmRenderPlantillaSel(); // Fase CM1
}

async function guardarMonitoreosMasivo(){
  if(!_cmParsed){ showToast('Primero sube un archivo'); return; }
  var btn = document.getElementById('cm-save-btn');
  var resp;
  try{
    resp = await withButtonLoading(btn, 'Guardando...', function(){ return apiRequest('POST','/monitoreos/bulk', _cmParsed); });
  }catch(e){
    // 19/12/2026: ítems sin calificar (la plantilla exige el monitoreo completo): no se guardó nada; la lista de filas
    // e ítems queda en los avisos de la vista previa (el aviso corto se va a los 3 s) y el archivo sigue cargado.
    // 19/12/2026 (pendiente #8): igual con el ID de la llamada con letras (filasIdConLetras).
    var sc = (e && e.data && e.data.filasSinCalificar) || [];
    var il = (e && e.data && e.data.filasIdConLetras) || [];
    if(sc.length || il.length){
      var av = document.getElementById('cm-avisos');
      if(av) av.innerHTML = cmAvisosSinCalificar(sc).concat(cmAvisosIdConLetras(il)).map(function(a){ return '&#9888; '+esc(a); }).join('<br>');
      showToast('No se guardó ningún monitoreo: '+(sc.length ? sc.length+' con ítems sin calificar' : '')+(sc.length && il.length ? ' y ' : '')+(il.length ? il.length+' con letras en el ID de la llamada' : '')+'. Revisa los avisos.', 'error');
      return;
    }
    showToast(e.message, 'error'); return;
  }
  var sinU = (resp.sinUsuario||[]).length; // Fase 353
  showToast('Carga guardada: '+cmTextoResultado(resp)+'.'+
    (sinU ? ' '+sinU+' nombre(s) de asesor sin usuario: enlázalos en Configuración.' : ''), sinU || resp.omitidas ? 'error' : undefined);
  cancelarPreviewMonitoreos();
  cmMostrarResultado(resp);
  await loadCalData(_ccampana, _cmesFiltro || undefined);
  renderCalKpis();
  if(_ctab==='monitoreos') renderCalMonitoreosTable();
  if(_ctab==='resumen') renderCalResumenTable();
}
