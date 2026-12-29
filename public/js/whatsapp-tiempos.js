// whatsapp-tiempos.js — InConexion Platform (Fase 142, punto 4, reunion con
// Edwin del 13/10/2026). ORLANT → Tráfico de WhatsApp → sub-pestaña "Nivel de
// Servicio": en vez de la linea mensual de %, muestra el % de conversaciones
// contestadas en cada RANGO de minutos (0-3, 3-5, 5-8, 8-10, 10+) de UN mes,
// con filtro de Mes y de Cola. Todo viene agregado del servidor
// (GET /calidad/whatsapp-tiempos/rangos) -- nunca filas crudas.
// Fase 165 (pedido de Edwin): debajo, conteo y % por rango POR COLA (del mes)
// y POR MES (de la cola elegida), de GET /calidad/whatsapp-tiempos/resumen.
//
// Solo para las campañas con el modulo whatsapp_tiempos en el registro de
// clientes (Fase 153, LISTAS_REGISTRO.whatsappTiempos; ORLANT, Aurora y HLM); cualquier otra
// sigue viendo la grafica de siempre. Los % mensuales de Nivel de Servicio ya
// guardados (trafico_whatsapp) no se tocan, solo dejan de graficarse aqui.
//
// Mes (coherente con los demas paneles autonomos, Fase 86): cuando cambia el
// selector MES de arriba, esta vista toma ese mes si tiene detalle; si no, el
// ultimo mes con detalle que no sea futuro (wppTiemposMesPorDefecto) y lo
// dice en una nota. El filtro de Mes propio solo cambia esta vista.
'use strict';

var WPP_TIEMPOS_AVISO = 'Porcentaje de conversaciones de WhatsApp según el tiempo que tardaron en ser contestadas.';
var _wppTiemposOpciones = {};        // cache por campana: { meses, skills }
var _wppTiemposEstado = {};          // por campana: { mes, skill, nota }
var _wppTiemposMesSincronizado = {}; // por campana: ultima clave de MESES aplicada (Fase 207)
var _wppTiemposUltimo = {};          // por campana: ultima respuesta /rangos (para exportar)
var _wppTiemposUltimoResumen = {};   // por campana: ultima respuesta /resumen (para exportar)

function wppTiemposUsa(campana) {
  return LISTAS_REGISTRO.whatsappTiempos.indexOf(campana) !== -1;
}

// Fase 272 (pedido de Edwin, 06/11): sin tiempos por rango ya NO se muestra la
// grafica mensual de Nivel de Servicio (calculada como la de llamadas) que
// dejaba la Fase 229 para HLM y Aurora: los dos se ven igual que ORLANT, con el
// aviso de que falta subir el archivo. El % mensual guardado no se borra.

// true si en el panel i esta activa la sub-pestaña 'sl' de una campaña con
// esta vista (lo usan trafico-whatsapp.js y los botones Excel/PDF).
function _wppTiemposActivo(i) {
  var host = document.getElementById('gd-p' + i);
  var campana = host ? host.dataset.campana : null;
  return !!campana && wppTiemposUsa(campana) && (typeof _traficoWppSubtabActivo !== 'undefined') && _traficoWppSubtabActivo[campana] === 'sl';
}

// Esconde (o vuelve a mostrar) los filtros propios del panel de WhatsApp
// (Cola/Desde/Hasta/Granularidad/separado/Aplicar) -- no aplican a esta
// vista, que tiene su Mes/Cola. Excel/PDF (el ultimo span) siguen visibles.
function _wppTiemposFiltrosPanel(i, ocultar) {
  var barra = document.querySelector('#gd-p' + i + ' .trafico-filtros');
  if (!barra) return;
  var hijos = barra.children;
  for (var k = 0; k < hijos.length - 1; k++) hijos[k].style.display = ocultar ? 'none' : '';
  barra.classList.toggle('gd-filtros-sin-uso', !!ocultar); // 22/12/2026: sin filtros que abrir, sin «Filtros (3)» en el teléfono (styles.css)
}

async function _wppTiemposCargarOpciones(campana) {
  if (_wppTiemposOpciones[campana]) return _wppTiemposOpciones[campana];
  var op = { meses: [], skills: [] };
  try { op = (await apiRequest('GET', '/calidad/whatsapp-tiempos/opciones?campana=' + encodeURIComponent(campana))) || op; }
  catch (e) { /* sin datos o sin acceso -- estado vacio */ }
  _wppTiemposOpciones[campana] = op;
  return op;
}

function _wppTiemposMesLbl(m) {
  return (typeof mesNombreLargo === 'function') ? mesNombreLargo(m) : m;
}

async function _wppTiemposRender(i, campana) {
  var content = document.getElementById('tww-content-' + i);
  if (!content) return;
  _wppTiemposFiltrosPanel(i, true);
  var titulo = '<div class="aurora-card-title" style="font-size:0.85rem">Nivel de Servicio por tiempo de respuesta</div>' +
    '<p class="lu-aviso" style="color:var(--c-text-muted);font-size:var(--fs-small);margin:-4px 0 10px">' + WPP_TIEMPOS_AVISO + '</p>';
  var op = await _wppTiemposCargarOpciones(campana);
  if (!op.meses || !op.meses.length) {
    _wppTiemposUltimo[campana] = null;
    content.innerHTML = titulo + avisoPendienteHtml('tiempos de respuesta de WhatsApp', 'Sin tiempos de respuesta de WhatsApp cargados todavía. Un usuario con permiso de administrador debe subir el archivo "10. Detalle de llamadas contestadas" de Wolkvox (colas de WhatsApp) desde "Cargar Datos" → "WhatsApp tiempos de respuesta".'); // Fase 296
    return;
  }
  // Fase 207: sigue a MESES (Todos = todos los meses cargados; uno = ese
  // mes; varios = esos meses sumados en `estado.meses`). Un mes elegido a
  // mano en el panel se respeta hasta que MESES cambie.
  var marcadosWtt = (typeof _gd !== 'undefined' && _gd) ? _gdMeses().slice().sort() : [];
  var claveWtt = marcadosWtt.length ? marcadosWtt.join(',') : 'todos';
  var estado = _wppTiemposEstado[campana] || { mes: '', meses: [], skill: '', nota: '' };
  if (_wppTiemposMesSincronizado[campana] !== claveWtt) {
    _wppTiemposMesSincronizado[campana] = claveWtt;
    var mesesWtt = (marcadosWtt.length ? marcadosWtt : op.meses).filter(function (m) { return op.meses.indexOf(m) !== -1; });
    estado.mes = mesesWtt.length === 1 ? mesesWtt[0] : '';
    estado.meses = mesesWtt.length > 1 ? mesesWtt : [];
    estado.nota = !mesesWtt.length
      ? 'No hay tiempos de respuesta cargados para ' + (marcadosWtt.length === 1 ? _wppTiemposMesLbl(marcadosWtt[0]) : gdMesesTexto(marcadosWtt, _wppTiemposMesLbl)) + '; se muestra ' + _wppTiemposMesLbl(op.meses[op.meses.length - 1]) + '.'
      : '';
    if (!mesesWtt.length) estado.mes = op.meses[op.meses.length - 1];
  }
  if (!(estado.meses || []).length && op.meses.indexOf(estado.mes) === -1) estado.mes = op.meses[op.meses.length - 1];
  if (estado.skill && (op.skills || []).indexOf(estado.skill) === -1) estado.skill = '';
  _wppTiemposEstado[campana] = estado;

  content.innerHTML = titulo +
    '<div class="form-row" style="flex-wrap:wrap;gap:8px;align-items:flex-end;margin-bottom:10px">' +
      '<div class="ig" style="min-width:160px;margin-bottom:0"><label for="wtt-f-mes-' + i + '">Mes</label><select id="wtt-f-mes-' + i + '">' +
        ((estado.meses || []).length ? '<option value="__meses__" selected>' + esc(!marcadosWtt.length ? 'Todos los meses' : 'Meses elegidos (' + gdMesesTexto(estado.meses, _wppTiemposMesLbl) + ')') + '</option>' : '') +
        op.meses.slice().reverse().map(function (m) { return '<option value="' + esc(m) + '"' + (m === estado.mes ? ' selected' : '') + '>' + esc(_wppTiemposMesLbl(m)) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="ig" style="min-width:200px;margin-bottom:0"><label for="wtt-f-skill-' + i + '">Cola</label><select id="wtt-f-skill-' + i + '"><option value="">Todas</option>' +
        (op.skills || []).map(function (s) { return '<option value="' + esc(s) + '"' + (s === estado.skill ? ' selected' : '') + '>' + esc(textoNombreCola(s)) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="ig ig-sm"><button class="btn-sm" data-onclick="_wppTiemposAplicar(' + i + ')">Aplicar filtros</button></div>' +
    '</div>' +
    (estado.nota ? '<p style="color:var(--c-text-muted);font-size:var(--fs-small);margin:0 0 8px">' + esc(estado.nota) + '</p>' : '') +
    '<div class="aurora-kpis" id="wtt-kpis-' + i + '"></div>' +
    '<div class="aurora-chart-wrap" style="height:280px"><canvas id="wtt-canvas-' + i + '"></canvas></div>' +
    '<div id="wtt-tabla-' + i + '" style="margin-top:10px"></div>' +
    '<div id="wtt-resumen-' + i + '"></div>';
  await _wppTiemposDibujar(i, campana);
}

function _wppTiemposAplicar(i) {
  var host = document.getElementById('gd-p' + i);
  var campana = host ? host.dataset.campana : null;
  if (!campana) return;
  var mes = document.getElementById('wtt-f-mes-' + i);
  var skill = document.getElementById('wtt-f-skill-' + i);
  var estado = _wppTiemposEstado[campana] || {};
  if (mes && mes.value !== '__meses__') { estado.mes = mes.value; estado.meses = []; } // Fase 207: "__meses__" conserva los de MESES
  estado.skill = skill ? skill.value : '';
  estado.nota = '';
  _wppTiemposEstado[campana] = estado;
  // 22/12/2026: el mes que se elige aquí queda marcado también arriba (gdMarcarMesArriba vuelve a dibujar la pestaña).
  if (estado.mes && typeof gdMarcarMesArriba === 'function' && gdMarcarMesArriba(estado.mes)) return;
  var notaEl = document.querySelector('#tww-content-' + i + ' p[style*="margin:0 0 8px"]');
  if (notaEl) notaEl.remove();
  _wppTiemposDibujar(i, campana);
}

// 22/12/2026 (revisión visual): «Total del mes» suma UN solo mes. Con varios meses marcados salía la suma de todos con ese
// nombre; ahora hay un total por cada mes y, al final, el de los meses juntos. r = /rangos; los totales de cada mes salen de
// la tabla «Por mes» (/resumen), con la misma cola. Devuelve [{ mes, texto, n, pct }]; mes = '' en el de todos.
function _wppTiemposTotales(r, resumen) {
  var meses = (r.meses || []).filter(Boolean);
  if (meses.length < 2) return [{ mes: r.mes || meses[0] || '', texto: 'Total del mes', n: r.total, pct: 100 }];
  var porMes = (resumen && resumen.porMes) || [];
  var filas = porMes.length ? meses.map(function (m) {
    var g = porMes.filter(function (x) { return x.mes === m; })[0], n = g ? g.total : 0;
    return { mes: m, texto: 'Total del mes', n: n, pct: r.total ? Math.round(n / r.total * 1000) / 10 : 0 };
  }) : [];
  return filas.concat([{ mes: '', texto: 'Total de los ' + meses.length + ' meses', n: r.total, pct: 100 }]);
}
// Los meses de la respuesta: «Octubre 2026» o «Oct 2026, Nov 2026» (en el Excel y el PDF con varios meses salía vacío).
function _wppTiemposMesesTexto(r) {
  var meses = ((r && r.meses) || []).filter(Boolean);
  return meses.length > 1 ? gdMesesTexto(meses, _wppTiemposMesLbl) : _wppTiemposMesLbl((r && r.mes) || meses[0]);
}
function _wppTiemposMesesArchivo(r) { // «2026-10» o «2026-10_a_2026-12»
  var meses = ((r && r.meses) || []).filter(Boolean).sort();
  return meses.length > 1 ? meses[0] + '_a_' + meses[meses.length - 1] : ((r && r.mes) || meses[0] || '');
}

function _wppTiemposFmtPct(v) {
  return String(v).replace('.', ',') + ' %';
}

async function _wppTiemposDibujar(i, campana) {
  var estado = _wppTiemposEstado[campana];
  var q = 'campana=' + encodeURIComponent(campana) + ((estado.meses || []).length ? '&meses=' + encodeURIComponent(estado.meses.join(',')) : '&mes=' + encodeURIComponent(estado.mes)) +
    (estado.skill ? '&skill=' + encodeURIComponent(estado.skill) : '');
  var r = null, resumen = null;
  var pedidos = await Promise.all([
    apiRequest('GET', '/calidad/whatsapp-tiempos/rangos?' + q).catch(function () { return null; }),
    apiRequest('GET', '/calidad/whatsapp-tiempos/resumen?' + q).catch(function () { return null; }),
  ]);
  r = pedidos[0];
  resumen = pedidos[1];
  _wppTiemposUltimo[campana] = r ? Object.assign({ skill: estado.skill }, r) : null;
  // Fase 167: filtro "Meses" del tablero en la tabla "Por mes" (y su export).
  if (resumen && resumen.porMes) resumen.porMes = (typeof gdAplicarFiltroMeses === 'function' ? gdAplicarFiltroMeses(resumen.porMes, function (g) { return g.mes; }) : resumen.porMes);
  _wppTiemposUltimoResumen[campana] = resumen ? Object.assign({ skill: estado.skill }, resumen) : null;
  var resumenEl = document.getElementById('wtt-resumen-' + i);
  if (resumenEl) resumenEl.innerHTML = _wppTiemposResumenHtml(resumen, estado);
  var kpis = document.getElementById('wtt-kpis-' + i);
  var tabla = document.getElementById('wtt-tabla-' + i);
  if (!r || !r.total) {
    if (kpis) kpis.innerHTML = '';
    if (tabla) tabla.innerHTML = '<div class="gd-vacio-chico">Sin conversaciones de WhatsApp para ' + esc(_wppTiemposLblEstado(estado)) + (estado.skill ? ' en esa cola' : '') + '.</div>';
    if (typeof _gdChart === 'function') _gdChart('wtt-canvas-' + i, { type: 'bar', data: { labels: [], datasets: [] }, options: {} });
    return;
  }
  var r03 = r.rangos[0];
  if (kpis) kpis.innerHTML =
    '<div class="aurora-kpi"><div class="kv">' + _wppTiemposFmtPct(r03.pct) + '</div><div class="kl">% contestado en 0 a 3 minutos</div></div>' +
    '<div class="aurora-kpi"><div class="kv">' + r.total.toLocaleString('es-CO') + '</div><div class="kl">Conversaciones contestadas · ' + esc(_wppTiemposLblEstado(estado)) + '</div></div>';
  var CDl = (typeof CD !== 'undefined') ? CD : '#0d4a5e';
  var CGl = (typeof colorSerie==='function' ? colorSerie('secundaria') : '#0d4a5e'); // Fase 152 (B1): resalta 0–3 min sin usar el verde del semaforo
  var o = (typeof loBar === 'function') ? loBar() : { responsive: true, maintainAspectRatio: false, plugins: {} };
  o.indexAxis = 'y';
  o.scales = o.scales || {};
  o.scales.x = Object.assign({}, o.scales.x || {}, { beginAtZero: true, max: 100, ticks: Object.assign({}, (o.scales.x || {}).ticks || {}, { callback: function (v) { return v + ' %'; } }) });
  o.plugins = o.plugins || {};
  o.plugins.legend = { display: false };
  // Fase 152 (B9): fraccion "12 de 340" (antes solo la cantidad).
  o.plugins.tooltip = { callbacks: { label: function (ctx) { var x = r.rangos[ctx.dataIndex]; var fr = (typeof fraccionTexto === 'function') ? fraccionTexto(x.cantidad, r.total) : null; return _wppTiemposFmtPct(x.pct) + ' (' + (fr || x.cantidad.toLocaleString('es-CO')) + ')'; } } };
  if (o.plugins.datalabels) {
    o.plugins.datalabels.display = true;
    o.plugins.datalabels.anchor = 'end';
    o.plugins.datalabels.align = 'end';
    o.plugins.datalabels.formatter = function (v, ctx) { var x = r.rangos[ctx.dataIndex]; return _wppTiemposFmtPct(x.pct) + ' (' + x.cantidad.toLocaleString('es-CO') + ')'; };
  }
  if (typeof _gdChart === 'function') {
    _gdChart('wtt-canvas-' + i, {
      type: 'bar',
      data: {
        labels: r.rangos.map(function (x) { return x.label; }),
        datasets: [{ label: '% de conversaciones', data: r.rangos.map(function (x) { return x.pct; }), backgroundColor: r.rangos.map(function (x, k) { return k === 0 ? CGl : CDl; }),
          // Fase 152 (B1): borde de contraste solo en la barra azul de marca (claro).
          borderColor: r.rangos.map(function (x, k) { var e = (typeof estiloBarraSecundaria==='function' ? estiloBarraSecundaria() : {}); return k === 0 && e.borderColor ? e.borderColor : 'rgba(0,0,0,0)'; }),
          borderWidth: r.rangos.map(function (x, k) { var e = (typeof estiloBarraSecundaria==='function' ? estiloBarraSecundaria() : {}); return k === 0 && e.borderWidth ? e.borderWidth : 0; }), borderRadius: 3 }],
      },
      options: o,
    });
  }
  if (tabla) tabla.innerHTML = '<div class="table-wrap"><table class="aurora-table"><thead><tr><th class="th-izq">Tiempo de respuesta</th><th>Conversaciones</th><th>%</th></tr></thead><tbody>' +
    r.rangos.map(function (x) { return '<tr><td>' + esc(x.label) + '</td><td>' + x.cantidad.toLocaleString('es-CO') + '</td><td>' + _wppTiemposFmtPct(x.pct) + '</td></tr>'; }).join('') +
    _wppTiemposTotales(r, resumen).map(function (t, k, l) {
      return '<tr><td><strong>' + esc(t.texto + (l.length > 1 && t.mes ? ' · ' + _wppTiemposMesLbl(t.mes) : '')) + '</strong></td><td><strong>' + t.n.toLocaleString('es-CO') + '</strong></td><td>' + _wppTiemposFmtPct(t.pct) + '</td></tr>';
    }).join('') +
    '</tbody></table></div>';
}

// Celda "cantidad (pct %)" de un rango.
function _wppTiemposCelda(x) {
  return x.cantidad.toLocaleString('es-CO') + ' <span class="wtt-pct">(' + _wppTiemposFmtPct(x.pct) + ')</span>';
}

// Fase 165: tablas por cola (del mes) y por mes (de la cola). Mismos rangos y
// mismo formato que la tabla del mes.
function _wppTiemposTablaGrupos(titulo, primera, grupos, etiqueta) {
  var cab = '<tr><th class="th-izq">' + esc(primera) + '</th>' +
    WPP_TIEMPOS_RANGOS.map(function (x) { return '<th>' + esc(x.label) + '</th>'; }).join('') + '<th>Total</th></tr>';
  var cuerpo = grupos.map(function (g) {
    return '<tr><td>' + esc(etiqueta(g)) + '</td>' + g.rangos.map(function (x) { return '<td>' + _wppTiemposCelda(x) + '</td>'; }).join('') +
      '<td><strong>' + g.total.toLocaleString('es-CO') + '</strong></td></tr>';
  }).join('');
  return gdGraficaHtml(esc(titulo), '<div class="table-wrap"><table class="aurora-table"><thead>' + cab + '</thead><tbody>' + cuerpo + '</tbody></table></div>');
}

// Fase 207: "Septiembre 2026" o "Ago 2026, Oct 2026" (los meses del panel).
function _wppTiemposLblEstado(estado) {
  return (estado.meses || []).length ? gdMesesTexto(estado.meses, _wppTiemposMesLbl) : _wppTiemposMesLbl(estado.mes);
}
function _wppTiemposResumenHtml(resumen, estado) {
  if (!resumen) return '';
  var html = '';
  if (resumen.porSkill && resumen.porSkill.length) {
    html += _wppTiemposTablaGrupos('Por cola — ' + _wppTiemposLblEstado(estado), 'Cola', resumen.porSkill, function (g) { return textoNombreCola(g.skill); });
  }
  if (resumen.porMes && resumen.porMes.length) {
    html += _wppTiemposTablaGrupos('Por mes — ' + (textoNombreCola(estado.skill || '') || 'todas las colas'), 'Mes', resumen.porMes, function (g) { return _wppTiemposMesLbl(g.mes); });
  }
  return html ? '<div style="margin-top:14px">' + html + '</div>' : '';
}

// Filas planas (Excel/PDF) de las tablas por cola y por mes.
function _wppTiemposDatosGrupos(grupos, primera, etiqueta) {
  return (grupos || []).map(function (g) {
    var fila = {};
    fila[primera] = etiqueta(g);
    g.rangos.forEach(function (x) { fila[x.label] = x.cantidad; fila[x.label + ' (%)'] = x.pct; });
    fila.Total = g.total;
    return fila;
  });
}

function _wppTiemposDatosPorCola(campana) {
  var s = _wppTiemposUltimoResumen[campana];
  if (!s) return [];
  return _wppTiemposDatosGrupos(s.porSkill, 'Cola', function (g) { return textoNombreCola(g.skill); })
    .map(function (f) { return Object.assign({ Mes: _wppTiemposMesesTexto(_wppTiemposUltimo[campana] || s) }, f); });
}

function _wppTiemposDatosPorMes(campana) {
  var s = _wppTiemposUltimoResumen[campana];
  if (!s) return [];
  return _wppTiemposDatosGrupos(s.porMes, 'Mes', function (g) { return _wppTiemposMesLbl(g.mes); })
    .map(function (f) { return Object.assign({ Cola: textoNombreCola(s.skill || 'Todas') }, f); });
}

// ── Exportar (mismo estilo que _traficoWppExportExcel/_traficoWppExportPrint) ──
function _wppTiemposDatosExport(campana) {
  var r = _wppTiemposUltimo[campana];
  if (!r || !r.total) return [];
  var mes = _wppTiemposMesesTexto(r);
  var cola = textoNombreCola(r.skill || 'Todas');
  return r.rangos.map(function (x) { return { Mes: mes, Cola: cola, 'Tiempo de respuesta': x.label, Conversaciones: x.cantidad, '%': x.pct }; })
    .concat(_wppTiemposTotales(r, _wppTiemposUltimoResumen[campana]).map(function (t) {
      return { Mes: t.mes ? _wppTiemposMesLbl(t.mes) : mes, Cola: cola, 'Tiempo de respuesta': t.texto, Conversaciones: t.n, '%': t.pct };
    }));
}

function _wppTiemposExportExcel(i) {
  if (typeof XLSX === 'undefined') { showToast('No se pudo cargar el generador de Excel.'); return; }
  // Fase 150 (igual que la Encuesta, Fase 149): sin la proteccion
  // anti-formula NO se exporta (antes caia en silencio a las filas crudas).
  if (typeof xlsxFilasSeguras !== 'function') { showToast('No se pudo preparar el Excel de forma segura. Recarga la página e inténtalo de nuevo.', 'error'); return; }
  var host = document.getElementById('gd-p' + i);
  var campana = host ? host.dataset.campana : '';
  var datos = _wppTiemposDatosExport(campana);
  if (!datos.length) { showToast('No hay datos para exportar con estos filtros.'); return; }
  var wb = XLSX.utils.book_new();
  if (typeof xlsxAgregarAvisoDemo === 'function') xlsxAgregarAvisoDemo(wb);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(datos)), 'NivelServicioTiempos');
  var porCola = _wppTiemposDatosPorCola(campana);
  if (porCola.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(porCola)), 'PorCola');
  var porMes = _wppTiemposDatosPorMes(campana);
  if (porMes.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(porMes)), 'PorMes');
  XLSX.writeFile(wb, 'WhatsApp_Nivel_Servicio_Tiempos_' + String(campana).replace(/\s+/g, '_') + '_' + _wppTiemposMesesArchivo(_wppTiemposUltimo[campana]) + '.xlsx');
}

function _wppTiemposExportPrint(i) {
  var host = document.getElementById('gd-p' + i);
  var campana = host ? host.dataset.campana : '';
  var datos = _wppTiemposDatosExport(campana);
  if (!datos.length) { showToast('No hay datos para exportar con estos filtros.'); return; }
  var w = window.open('', '_blank');
  if (!w) { showToast('Permite las ventanas emergentes para exportar a PDF.'); return; }
  function tablaPrint(filas) {
    if (!filas.length) return '';
    var cols = Object.keys(filas[0]);
    return '<table><thead><tr>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      filas.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + esc(c === '%' || c.slice(-3) === '(%)' ? _wppTiemposFmtPct(r[c]) : r[c]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  var porCola = _wppTiemposDatosPorCola(campana);
  var porMes = _wppTiemposDatosPorMes(campana);
  var tabla = tablaPrint(datos) +
    (porCola.length ? '<h2 style="font-size:14px;color:#0d4a5e">Por cola</h2>' + tablaPrint(porCola) : '') +
    (porMes.length ? '<h2 style="font-size:14px;color:#0d4a5e">Por mes</h2>' + tablaPrint(porMes) : '');
  var avisoHtml = (typeof seedDemoActivo !== 'undefined' && seedDemoActivo)
    ? '<div style="background:#92400e;color:#fff;text-align:center;padding:8px 12px;font-weight:700;border-radius:6px;margin-bottom:16px">' +
      '⚠ DATOS DE DEMOSTRACIÓN — la información de este documento es de prueba y no corresponde a la operación real.</div>'
    : '';
  w.document.write('<!doctype html><html><head><title>Nivel de Servicio de WhatsApp por tiempo — ' + esc(campana) + '</title>' +
    '<style>body{font-family:Segoe UI,system-ui,sans-serif;color:#2a4a58;margin:28px}h1{color:#0d4a5e;font-size:18px}' +
    'table{border-collapse:collapse;width:100%;margin:10px 0 22px;font-size:11px}th{background:#0d4a5e;color:#fff;padding:6px 8px;text-align:left}' +
    'td{padding:5px 8px;border-bottom:1px solid #dde8ef}</style></head><body>' + avisoHtml +
    '<h1>Nivel de Servicio de WhatsApp por tiempo de respuesta — ' + esc(campana) + '</h1>' +
    '<p style="font-size:12px">' + esc(WPP_TIEMPOS_AVISO) + '</p>' + tabla +
    '<p style="margin-top:30px;color:#7a9ba8;font-size:10px">Generado por InConexion Platform — ' + new Date().toLocaleString('es-CO') + '</p>' +
    '</body></html>');
  w.document.close();
  setTimeout(function () { w.focus(); w.print(); }, 300);
}
