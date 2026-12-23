// malla-cal.js — 11/12/2026 (rediseño de usabilidad de la Malla de turnos, pedido del usuario: «muchas personas no la
// entienden»). La semana se ve como un calendario: grupos (o personas) en filas, días en columnas y cada turno como un
// bloque «07:00–16:00». Un clic en un día abre un panel para editarlo, con atajos («Igual que el lunes», «Aplicar a
// lunes–viernes»), errores junto a cada campo, las horas del día y de la semana, y la lista de cambios antes de guardar.
// El grupo (nombre, personas y festivos) y cada persona (horario especial y novedades) se editan en el mismo panel.
// Mismos datos, rutas y permisos de siempre (server/routes/malla.js): aquí solo cambia la pantalla.
'use strict';

var _mc = { vista: 'grupos', panel: null, origen: null, flash: null };

function _mcEsc(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var _MC_MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function _mcFechaTxt(f) { return Number(f.slice(8, 10)) + ' de ' + _MC_MESES[Number(f.slice(5, 7)) - 1]; }
// Los 7 días de la semana con su fecha, y si son hoy o festivo.
function mallaCalDias(lunes, hoy, festivos) {
  var fm = {};
  (festivos || []).forEach(function (f) { fm[f.fecha] = f.nombre; });
  return MALLA_DIAS.map(function (d) {
    var f = mallaFechaDelDia(lunes, d.n);
    return { n: d.n, corto: d.corto, largo: d.largo, fecha: f, num: Number(f.slice(8, 10)), hoy: f === hoy, festivo: fm[f] || null };
  });
}
function _mcDiaDe(h, n) { return h ? (h[n] !== undefined ? h[n] : h[String(n)]) || null : null; }

// Bloque de un día (botón si se puede editar). t: el horario del día ya con festivos y especiales; extra: { especial,
// festivo, novedad, sinGrupo }.
function _mcBloqueHtml(t, dia, etiqueta, datosBtn, extra) {
  extra = extra || {};
  var b = mallaBloqueDia(t), cls = 'mc-bloque' + (b ? '' : ' mc-bloque-descanso') + (extra.especial ? ' mc-bloque-especial' : '') + (dia.festivo ? ' mc-bloque-festivo' : '');
  // En el celular (≤700 px) las 7 columnas miden unos 45 px: «Descanso» no cabe y se corta. Ahí se ve «Desc.» (CSS:
  // .mc-largo / .mc-corto); en el escritorio, la palabra completa. El nombre que lee el lector de pantalla no cambia.
  var principal = extra.sinGrupo ? 'Sin turno' : b ? '<span class="mc-ini">' + _mcEsc(t.entrada) + '</span><span class="mc-guion" aria-hidden="true">–</span><span class="mc-fin">' + _mcEsc(t.salida) + '</span>' :
    (dia.festivo ? 'Festivo' : '<span class="mc-largo">Descanso</span><span class="mc-corto" aria-hidden="true">Desc.</span>');
  var marcas = (extra.especial ? '<span class="mc-marca mc-marca-especial">Especial</span>' : '') + (extra.novedad ? '<span class="mc-marca mc-marca-nov">Novedad</span>' : '');
  var detalle = b && b.detalle ? '<span class="mc-detalle">' + _mcEsc(b.detalle) + '</span>' : (dia.festivo && b ? '<span class="mc-detalle">Festivo trabajado: ' + _mcEsc(mallaHorasTexto(MALLA_FESTIVO_MIN)) + '</span>' : '');
  var aria = etiqueta + ', ' + dia.largo.toLowerCase() + ' ' + _mcFechaTxt(dia.fecha) + ': ' + (extra.sinGrupo ? 'sin turno' : b ? 'de ' + t.entrada + ' a ' + t.salida + (b.detalle ? ', ' + b.detalle.toLowerCase() : '') : (dia.festivo ? 'festivo, descansa' : 'descansa')) +
    (extra.especial ? ', horario especial' : '') + (extra.novedad ? ', con novedad' : '') + (dia.festivo ? ' (festivo: ' + dia.festivo + ')' : '');
  var cuerpo = '<span class="mc-dia-movil" aria-hidden="true">' + _mcEsc(dia.corto) + ' ' + dia.num + '</span><span class="mc-rango">' + principal + '</span>' + detalle + marcas;
  if (!datosBtn) return '<div class="' + cls + '" role="img" aria-label="' + _mcEsc(aria) + '">' + cuerpo + '</div>';
  return '<button type="button" class="' + cls + '" ' + datosBtn + ' aria-label="' + _mcEsc(aria + '. Editar') + '">' + cuerpo + '</button>';
}
function _mcCabeceraHtml(dias, primera) {
  return '<thead><tr><th scope="col" class="mc-col-nom">' + primera + '</th>' + dias.map(function (d) {
    return '<th scope="col" class="mc-dia' + (d.hoy ? ' mc-hoy' : '') + (d.festivo ? ' mc-fest' : '') + '"' + (d.hoy ? ' aria-current="date"' : '') + '><span class="mc-dia-nom">' + _mcEsc(d.corto) + '</span> <span class="mc-dia-num">' + d.num + '</span>' +
      (d.hoy ? '<span class="mc-tag mc-tag-hoy">Hoy</span>' : '') + (d.festivo ? '<span class="mc-tag mc-tag-fest" title="' + _mcEsc(d.festivo) + '">Festivo</span>' : '') + '</th>';
  }).join('') + '<th scope="col" class="mc-col-horas">Horas</th></tr></thead>';
}
// s: mallaHorasSemanaFestivos (pedido de Edwin, 17/12): solo lo programado, contra la meta de la semana (42 h menos 7,5 por festivo).
function _mcHorasHtml(s) {
  var ok = s.minutos === s.meta;
  return '<td class="mc-horas' + (ok ? ' mc-horas-ok' : '') + '"><span class="mc-horas-n">' + _mcEsc(mallaHorasTexto(s.minutos)) + '</span>' + (ok ? '' : '<span class="mc-meta">meta ' + _mcEsc(mallaHorasTexto(s.meta)) + '</span>') + '</td>';
}

// Vista «Por grupo»: una fila por grupo.
function mallaCalGruposHtml(d, lunes, hoy, puedeEditar) {
  var dias = mallaCalDias(lunes, hoy, d.festivos), equipo = d.campana === 'Equipo Calidad';
  var filas = (d.grupos || []).map(function (g, i) {
    var color = g.color || ((i % 8) + 1), n = (g.asesoras || []).length;
    var fe = mallaHorarioPersona(g.horario, lunes, d.festivos, []); // el grupo con los festivos de la semana
    return '<tr class="mc-fila ml-color-' + color + '"><th scope="row" class="mc-nom"><button type="button" class="mc-nom-btn" data-mc-grupo="' + i + '"><span class="ml-punto" aria-hidden="true"></span><span class="mc-nom-txt">' + _mcEsc(g.nombre) + '</span></button>' +
      '<span class="mc-sub">' + n + (n === 1 ? (equipo ? ' persona' : ' persona') : ' personas') + '</span></th>' +
      dias.map(function (dia) {
        var t = _mcDiaDe(fe.horario, dia.n);
        return '<td class="mc-celda' + (dia.hoy ? ' mc-hoy' : '') + '">' + _mcBloqueHtml(t, dia, g.nombre, puedeEditar ? 'data-mc-dia="' + i + '|' + dia.n + '"' : '', {}) + '</td>';
      }).join('') + _mcHorasHtml(mallaHorasSemanaFestivos(fe.horario, fe.festivos, g.horario)) + '</tr>';
  }).join('');
  return '<div class="mc-cal-wrap"><table class="mc-cal mc-cal-grupos"><caption class="sr-only">Malla de la ' + _mcEsc(mallaSemanaTexto(lunes).toLowerCase()) + ' por grupo' + (puedeEditar ? '. Cada día es un botón para editar su horario.' : '') + '</caption>' +
    _mcCabeceraHtml(dias, 'Grupo') + '<tbody>' + filas + '</tbody></table></div>';
}

// Personas de la semana con su grupo, en el orden de los grupos; al final, las que no tienen grupo.
function mallaCalPersonas(d) {
  var en = {}, out = [];
  (d.grupos || []).forEach(function (g, i) { (g.asesoras || []).forEach(function (a) { if (!en[a.id]) { en[a.id] = true; out.push({ id: a.id, nombre: a.nombre, gIdx: i, grupo: g }); } }); });
  (d.asesoras || []).forEach(function (a) { if (!en[a.id]) out.push({ id: a.id, nombre: a.nombre, gIdx: -1, grupo: null }); });
  return out;
}
// Vista «Por persona»: el turno real de cada persona (grupo + festivos + su horario especial), con sus novedades.
function mallaCalPersonasHtml(d, lunes, hoy, puedeEditar) {
  var dias = mallaCalDias(lunes, hoy, d.festivos), gAnt = null, filas = '';
  mallaCalPersonas(d).forEach(function (p) {
    if (p.grupo !== gAnt) {
      gAnt = p.grupo;
      var color = p.grupo ? (p.grupo.color || ((p.gIdx % 8) + 1)) : 0;
      filas += '<tr class="mc-sep' + (p.grupo ? ' ml-color-' + color : ' mc-sep-sin') + '"><th scope="colgroup" colspan="9">' + (p.grupo ? '<span class="ml-punto" aria-hidden="true"></span>' + _mcEsc(p.grupo.nombre) : 'Sin grupo esta semana') + '</th></tr>';
    }
    var aj = (d.ajustes || []).filter(function (x) { return x.asesorId === p.id; });
    var nov = (d.novedades || []).filter(function (x) { return x.asesorId === p.id && !x.quitada; });
    var r = p.grupo ? mallaHorarioPersona(p.grupo.horario, lunes, d.festivos, aj) : { horario: {}, especiales: [] };
    filas += '<tr class="mc-fila' + (p.grupo ? ' ml-color-' + (p.grupo.color || ((p.gIdx % 8) + 1)) : ' mc-fila-sin') + '"><th scope="row" class="mc-nom"><span class="mc-nom-txt">' + _mcEsc(p.nombre) + '</span>' +
      (nov.some(function (x) { return !x.fecha; }) ? '<span class="mc-marca mc-marca-nov">Novedad de la semana</span>' : '') + '</th>' +
      dias.map(function (dia) {
        var t = p.grupo ? _mcDiaDe(r.horario, dia.n) : null;
        var extra = { especial: r.especiales.indexOf(dia.n) !== -1, novedad: nov.some(function (x) { return x.fecha === dia.fecha; }), sinGrupo: !p.grupo };
        return '<td class="mc-celda' + (dia.hoy ? ' mc-hoy' : '') + '">' + _mcBloqueHtml(t, dia, p.nombre, puedeEditar && p.grupo ? 'data-mc-persona="' + p.id + '|' + dia.n + '"' : '', extra) + '</td>';
      }).join('') + (p.grupo ? _mcHorasHtml(mallaHorasSemanaFestivos(r.horario, r.festivos, p.grupo.horario)) : '<td class="mc-horas mc-horas-sin">—</td>') + '</tr>';
  });
  if (!filas) return '<p class="vis-vacio">No hay personas activas en esta campaña.</p>';
  return '<div class="mc-cal-wrap"><table class="mc-cal mc-cal-personas"><caption class="sr-only">Malla de la ' + _mcEsc(mallaSemanaTexto(lunes).toLowerCase()) + ' por persona, con festivos y horarios especiales' + (puedeEditar ? '. Cada día es un botón para su horario especial o una novedad.' : '') + '</caption>' +
    _mcCabeceraHtml(dias, 'Persona') + '<tbody>' + filas + '</tbody></table></div>';
}
// ¿Quién trabaja un día? -> { trabajan: [{nombre, turno}], descansan: n, sinGrupo: n } (null si el día no es de la semana).
function mallaQuienTrabaja(d, lunes, fecha) {
  var dia = mallaCalDias(lunes, fecha, d.festivos).filter(function (x) { return x.fecha === fecha; })[0];
  if (!dia) return null;
  var out = { trabajan: [], descansan: 0, sinGrupo: 0 };
  mallaCalPersonas(d).forEach(function (p) {
    if (!p.grupo) { out.sinGrupo++; return; }
    var r = mallaHorarioPersona(p.grupo.horario, lunes, d.festivos, (d.ajustes || []).filter(function (x) { return x.asesorId === p.id; }));
    var t = _mcDiaDe(r.horario, dia.n);
    if (t && t.entrada) out.trabajan.push({ nombre: p.nombre, turno: t.entrada + '–' + t.salida }); else out.descansan++;
  });
  out.trabajan.sort(function (a, b) { return a.turno.localeCompare(b.turno) || a.nombre.localeCompare(b.nombre, 'es'); });
  return out;
}
function mallaHoyHtml(d, lunes, hoy) {
  var q = mallaQuienTrabaja(d, lunes, hoy);
  if (!q || !(d.grupos || []).length) return '';
  var dia = mallaCalDias(lunes, hoy, d.festivos).filter(function (x) { return x.hoy; })[0];
  var porTurno = {};
  q.trabajan.forEach(function (x) { (porTurno[x.turno] = porTurno[x.turno] || []).push(x.nombre); });
  var lista = Object.keys(porTurno).map(function (k) { return '<li><strong>' + _mcEsc(k) + '</strong> · ' + porTurno[k].map(_mcEsc).join(', ') + '</li>'; }).join('');
  return '<details class="mc-hoy-res"><summary><span class="mc-tag mc-tag-hoy">Hoy</span> ' + _mcEsc(dia.largo + ' ' + _mcFechaTxt(dia.fecha)) + ': <strong>' + q.trabajan.length + '</strong> ' + (q.trabajan.length === 1 ? 'persona trabaja' : 'personas trabajan') +
    ', ' + q.descansan + ' ' + (q.descansan === 1 ? 'descansa' : 'descansan') + (q.sinGrupo ? ', ' + q.sinGrupo + ' sin grupo' : '') + (dia.festivo ? ' (festivo: ' + _mcEsc(dia.festivo) + ')' : '') + ' · <span class="mc-ver">Ver quién</span></summary>' +
    (lista ? '<ul class="mc-hoy-lista">' + lista + '</ul>' : '<p class="vis-vacio">Hoy nadie tiene turno.</p>') + '</details>';
}

// Cómo se llama a la gente de cada malla: la de los dos equipos no es de una campaña.
function mallaCalQuien(campana) {
  return campana === 'Equipo Calidad' ? 'Personas de Calidad' : campana === 'Equipo Sistemas' ? 'Personas de Sistemas' : 'Personas';
}

// Todo lo de la vista de turnos (dentro de #ml-grupos).
function mallaCalHtml(d, lunes, hoy, vista) {
  var pe = !!d.puedeEditar;
  if (!(d.grupos || []).length) {
    return '<div class="mc-vacio"><p class="vis-vacio">Esta semana no tiene malla todavía.</p>' +
      (pe ? '<p class="mc-vacio-btns"><button type="button" class="btn-primary" data-mc-accion="nuevo-grupo">+ Crear el primer grupo</button> <button type="button" class="btn-cancel" data-mc-accion="traer-anterior">Copiar la semana anterior aquí</button></p>' : '') + '</div>';
  }
  var sin = mallaCalPersonas(d).filter(function (p) { return !p.grupo; });
  var cab = '<div class="mc-cab"><div class="mc-vista" role="group" aria-label="Ver la malla"><button type="button" class="mc-vista-btn" data-mc-vista="grupos" aria-pressed="' + (vista !== 'personas') + '">Por grupo</button>' +
    '<button type="button" class="mc-vista-btn" data-mc-vista="personas" aria-pressed="' + (vista === 'personas') + '">Por persona</button></div>' +
    '<p class="mc-ayuda-linea">' + (pe ? (vista === 'personas' ? 'Toca el día de una persona para darle un horario especial o una novedad.' : 'Toca un día para cambiar su horario; toca el nombre del grupo para sus personas.') : 'Solo lectura.') +
    ' <span class="mc-leyenda"><span class="mc-ley mc-ley-especial">Especial</span><span class="mc-ley mc-ley-fest">Festivo</span><span class="mc-ley mc-ley-desc">Descanso</span></span></p></div>';
  return cab + mallaHoyHtml(d, lunes, hoy) + (vista === 'personas' ? mallaCalPersonasHtml(d, lunes, hoy, pe) : mallaCalGruposHtml(d, lunes, hoy, pe)) +
    (sin.length && vista !== 'personas' ? '<p class="mc-sin">' + mallaCalQuien(d.campana) + ' sin grupo esta semana (' + sin.length + '): ' + sin.map(function (p) { return _mcEsc(p.nombre); }).join(', ') + '.' + (pe ? ' Agrégalas desde el nombre de un grupo.' : '') + '</p>' : '');
}

// ── Panel (un <dialog> a la derecha; en el celular, pantalla completa) ──
function _mcPanel() { return document.getElementById('ml-panel'); }
function _mcAbrirPanel(html, origen) {
  var dlg = _mcPanel();
  _mc.origen = origen || document.activeElement;
  dlg.innerHTML = html;
  if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
  var f = dlg.querySelector('[data-mc-foco]') || dlg.querySelector('input:not([type=hidden]):not([disabled]), select, button');
  if (f) f.focus();
}
function _mcCerrarPanel(forzar) {
  var dlg = _mcPanel();
  if (!dlg || !dlg.open) return true;
  if (!forzar && _mc.panel && _mcSucio() && !window.confirm('Tienes cambios sin guardar. ¿Salir sin guardarlos?')) return false;
  _mc.panel = null;
  if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  dlg.innerHTML = '';
  if (_mc.origen && document.body.contains(_mc.origen)) _mc.origen.focus();
  return true;
}
function _mcSucio() {
  var p = _mc.panel;
  if (!p) return false;
  if (p.tipo === 'dia') { _mcLeerDia(); return mallaDiasCambiados(p.original, p.borrador).length > 0; }
  if (p.tipo === 'grupo') return JSON.stringify(_mcLeerGrupo()) !== JSON.stringify(p.inicial);
  if (p.tipo === 'persona') return JSON.stringify(_mcLeerPersona()) !== JSON.stringify(p.inicial); // 15/12: antes se perdía sin avisar
  return false;
}
function _mcErrHtml(id) { return '<p class="mc-err" id="' + id + '" role="alert" hidden></p>'; }
function _mcCab(pre, titulo, sub) {
  return '<header class="mc-panel-cab"><div><p class="mc-panel-pre">' + pre + '</p><h3 id="ml-panel-tit">' + _mcEsc(titulo) + '</h3>' + (sub ? '<p class="mc-panel-sub">' + sub + '</p>' : '') + '</div>' +
    '<button type="button" class="mc-x" data-mc-accion="cerrar" aria-label="Cerrar el panel">×</button></header>';
}
function _mcOpts(lista, actual, texto) { return lista.map(function (m) { return '<option value="' + m + '"' + (m === actual ? ' selected' : '') + '>' + texto(m) + '</option>'; }).join(''); }
function _mcMinTxt(m) { return m === 60 ? '1 h' : m + ' min'; }

// Panel del día de un grupo. Pausa y almuerzo como una frase («Empieza a las … y dura …»), con su rango al lado.
function mallaPanelDiaHtml(g, n, t, lunes, festivos) {
  var dia = mallaCalDias(lunes, null, festivos).filter(function (x) { return x.n === n; })[0];
  var tr = !!(t && t.entrada);
  var parte = function (k, titulo, hora, durSel) {
    return '<fieldset class="mc-parte" id="mc-' + k + '-caja"><legend>' + titulo + '</legend><label class="mc-chk"><input type="checkbox" id="mc-' + k + '-on"' + (hora ? ' checked' : '') + '> Tiene ' + titulo.toLowerCase() + '</label>' +
      '<div class="mc-frase" id="mc-' + k + '-frase"' + (hora ? '' : ' hidden') + '><label for="mc-' + k + '">Empieza a las</label><input type="time" id="mc-' + k + '" value="' + _mcEsc(hora || '') + '">' +
      '<label for="mc-' + k + '-dur">y dura</label>' + durSel + '<span class="mc-rango-txt" id="mc-' + k + '-txt" aria-live="polite"></span></div>' + _mcErrHtml('mc-' + k + '-err') + '</fieldset>';
  };
  var am = t && t.almuerzo ? Number(t.almuerzoMin) || 60 : 60;
  return '<form class="mc-panel" id="mc-form" data-mc-form="dia" novalidate>' +
    _mcCab('<span class="ml-punto" aria-hidden="true"></span>' + _mcEsc(g.nombre), dia.largo + ' ' + _mcFechaTxt(dia.fecha), '') +
    (dia.festivo ? '<p class="mc-nota-fest">Esta semana el ' + _mcEsc(dia.largo.toLowerCase()) + ' es festivo (' + _mcEsc(dia.festivo) + '): el grupo ' + ((g.horario || {}).festivo ? 'trabaja con su horario de festivo' : 'descansa') + '. Aquí cambias el horario de un ' + _mcEsc(dia.largo.toLowerCase()) + ' normal (el de festivos está en el grupo).</p>' : '') +
    '<fieldset class="mc-seg"><legend>¿Trabaja este día?</legend><label><input type="radio" name="mc-trab" value="1"' + (tr ? ' checked' : '') + ' data-mc-foco> Trabaja</label><label><input type="radio" name="mc-trab" value="0"' + (tr ? '' : ' checked') + '> Descansa</label></fieldset>' +
    '<div class="mc-campos" id="mc-campos"' + (tr ? '' : ' hidden') + '>' +
    '<div class="mc-fila2"><div class="ig"><label for="mc-e">Entrada</label><input type="time" id="mc-e" value="' + _mcEsc(tr ? t.entrada : '08:00') + '">' + _mcErrHtml('mc-e-err') + '</div>' +
    '<div class="ig"><label for="mc-s">Salida</label><input type="time" id="mc-s" value="' + _mcEsc(tr ? t.salida : '17:00') + '">' + _mcErrHtml('mc-s-err') + '</div></div>' +
    parte('p1', 'Pausa activa de la mañana', tr && t.pausa1, '<select id="mc-p1-dur" aria-label="Duración de la pausa de la mañana">' + _mcOpts(MALLA_PAUSA_OPCIONES, mallaPausaMin(t, 1), _mcMinTxt) + '</select>') +
    parte('al', 'Almuerzo', tr && t.almuerzo, '<select id="mc-al-dur" aria-label="Duración del almuerzo">' + _mcOpts(MALLA_ALMUERZO_OPCIONES, am, _mcMinTxt) + '</select>') +
    parte('p2', 'Pausa activa de la tarde', tr && t.pausa2, '<select id="mc-p2-dur" aria-label="Duración de la pausa de la tarde">' + _mcOpts(MALLA_PAUSA_OPCIONES, mallaPausaMin(t, 2), _mcMinTxt) + '</select>') +
    '</div>' +
    '<div class="mc-atajos" role="group" aria-label="Atajos"><span class="mc-atajos-tit">Atajos</span>' +
    (n !== 1 ? '<button type="button" class="ml-accion" data-mc-accion="igual-lunes">Igual que el lunes</button>' : '') +
    '<button type="button" class="ml-accion" data-mc-accion="aplicar-lv">Aplicar a lunes–viernes</button></div>' +
    '<p class="mc-resumen" id="mc-resumen" aria-live="polite"></p>' +
    '<div class="mc-cambios" id="mc-cambios" aria-live="polite"></div>' + _mcErrHtml('mc-err-general') +
    '<footer class="mc-panel-pie"><button type="submit" class="btn-primary" id="mc-guardar">Guardar cambios</button><button type="button" class="btn-cancel" data-mc-accion="cerrar">Cancelar</button></footer></form>';
}
// Lee el panel del día al borrador.
function _mcLeerDia() {
  var p = _mc.panel, v = function (id) { var e = document.getElementById(id); return e ? e.value : ''; }, on = function (id) { var e = document.getElementById(id); return !!(e && e.checked); };
  if (!p || p.tipo !== 'dia' || !document.getElementById('mc-form')) return null;
  var trab = document.querySelector('#mc-form input[name="mc-trab"]:checked');
  if (!trab || trab.value !== '1') { p.borrador[p.n] = null; return null; }
  var t = { entrada: v('mc-e'), salida: v('mc-s') };
  if (on('mc-p1-on') && v('mc-p1')) { t.pausa1 = v('mc-p1'); t.pausa1Min = Number(v('mc-p1-dur')) || MALLA_PAUSA1_MIN; }
  if (on('mc-al-on') && v('mc-al')) { t.almuerzo = v('mc-al'); t.almuerzoMin = Number(v('mc-al-dur')) || 60; }
  if (on('mc-p2-on') && v('mc-p2')) { t.pausa2 = v('mc-p2'); t.pausa2Min = Number(v('mc-p2-dur')) || MALLA_PAUSA2_MIN; }
  p.borrador[p.n] = t;
  return t;
}
function _mcFinTxt(hora, min) {
  if (!/^\d\d:\d\d$/.test(hora || '')) return '';
  var f = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5)) + min;
  return 'de ' + hora + ' a ' + String(Math.floor(f / 60) % 24).padStart(2, '0') + ':' + String(f % 60).padStart(2, '0');
}
// Lista de cambios antes de guardar: «Lunes: 08:00–17:00 → 07:00–16:00».
function mallaCambiosTexto(antes, despues) {
  return mallaDiasCambiados(antes, despues).map(function (n) {
    var d = MALLA_DIAS[n - 1], a = _mcDiaDe(antes, n), b = _mcDiaDe(despues, n);
    var txt = function (t) { var x = mallaBloqueDia(t); return x ? x.rango + (x.detalle ? ' (' + x.detalle.toLowerCase() + ')' : '') : 'descanso'; };
    return d.largo + ': ' + txt(a) + ' → ' + txt(b);
  });
}
// Refresca el panel del día: campos visibles, rangos, errores junto a cada campo, horas y cambios.
function _mcRefrescarDia() {
  var p = _mc.panel; if (!p || p.tipo !== 'dia') return;
  var t = _mcLeerDia(), q = function (id) { return document.getElementById(id); };
  q('mc-campos').hidden = !t;
  ['p1', 'al', 'p2'].forEach(function (k) {
    var on = q('mc-' + k + '-on').checked;
    q('mc-' + k + '-frase').hidden = !on;
    q('mc-' + k + '-txt').textContent = on ? _mcFinTxt(q('mc-' + k).value, Number(q('mc-' + k + '-dur').value)) : '';
  });
  var e = t ? mallaErroresDia(t) : {};
  // 15/12: «Tiene almuerzo» (o una pausa) marcado y sin hora se guardaba como si no lo tuviera, sin decir nada.
  if (t) [['p1', 'pausa1'], ['al', 'almuerzo'], ['p2', 'pausa2']].forEach(function (x) { if (q('mc-' + x[0] + '-on').checked && !q('mc-' + x[0]).value) e[x[1]] = 'Escribe a qué hora empieza o quita la marca'; });
  [['e', 'entrada'], ['s', 'salida'], ['p1', 'pausa1'], ['al', 'almuerzo'], ['p2', 'pausa2']].forEach(function (x) {
    var el = q('mc-' + x[0] + '-err'), campo = q('mc-' + x[0]);
    el.textContent = e[x[1]] || ''; el.hidden = !e[x[1]];
    if (campo) { if (e[x[1]]) { campo.setAttribute('aria-invalid', 'true'); campo.setAttribute('aria-describedby', 'mc-' + x[0] + '-err'); } else { campo.removeAttribute('aria-invalid'); campo.removeAttribute('aria-describedby'); } }
  });
  var s = mallaHorasSemana(p.borrador).minutos;
  q('mc-resumen').innerHTML = (t ? 'Este día: <strong>' + _mcEsc(mallaHorasTexto(mallaMinutosDia(t))) + '</strong> de trabajo (salida − entrada − almuerzo) · ' : 'Este día descansa · ') +
    'Semana del grupo: <strong>' + _mcEsc(mallaHorasTexto(s)) + '</strong>' + (s === MALLA_META_SEMANA_H * 60 ? ' ✓' : ' (meta ' + MALLA_META_SEMANA_H + ' h)');
  var cambios = mallaCambiosTexto(p.original, p.borrador);
  q('mc-cambios').innerHTML = cambios.length ? '<p class="mc-cambios-tit">Al guardar cambia:</p><ul>' + cambios.map(function (c) { return '<li>' + _mcEsc(c) + '</li>'; }).join('') + '</ul>' : '<p class="mc-sin-cambios">Sin cambios todavía.</p>';
  var g = q('mc-guardar');
  g.disabled = !cambios.length || Object.keys(e).length > 0;
  g.textContent = cambios.length > 1 ? 'Guardar cambios (' + cambios.length + ' días)' : 'Guardar cambios';
}
function mallaAbrirDia(gIdx, n, origen) {
  var g = _ml.datos.grupos[gIdx];
  var orig = JSON.parse(JSON.stringify(g.horario || {}));
  _mc.panel = { tipo: 'dia', gIdx: gIdx, n: n, original: orig, borrador: JSON.parse(JSON.stringify(orig)) };
  _mcAbrirPanel(mallaPanelDiaHtml(g, n, _mcDiaDe(orig, n), _ml.semana, _ml.datos.festivos), origen);
  _mcPanel().className = 'ml-panel ml-color-' + (g.color || ((gIdx % 8) + 1));
  _mcRefrescarDia();
}
// «Igual que el lunes» / «Aplicar a lunes–viernes»: cambian el borrador y vuelven a pintar el panel del mismo día.
function _mcAtajo(cual) {
  var p = _mc.panel; if (!p || p.tipo !== 'dia') return;
  _mcLeerDia();
  if (cual === 'igual-lunes') p.borrador = mallaCopiarDia(p.borrador, 1, [p.n]);
  else p.borrador = mallaCopiarDia(p.borrador, p.n, [1, 2, 3, 4, 5]);
  var g = _ml.datos.grupos[p.gIdx], dlg = _mcPanel();
  dlg.innerHTML = mallaPanelDiaHtml(g, p.n, _mcDiaDe(p.borrador, p.n), _ml.semana, _ml.datos.festivos);
  _mcRefrescarDia();
  var b = dlg.querySelector('[data-mc-accion="' + cual + '"]'); if (b) b.focus();
}
async function _mcGuardarDia() {
  var p = _mc.panel, g = _ml.datos.grupos[p.gIdx];
  _mcLeerDia();
  var err = document.getElementById('mc-err-general');
  var v = mallaValidarHorario(p.borrador);
  if (!v.ok) { err.textContent = v.error; err.hidden = false; return; }
  var cambios = mallaDiasCambiados(p.original, p.borrador);
  var btn = document.getElementById('mc-guardar'); btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    await apiRequest('PUT', '/malla/grupos/' + g.id, { nombre: g.nombre, horario: v.horario });
    _mcCerrarPanel(true);
    var dias = cambios.map(function (n) { return MALLA_DIAS[n - 1].largo.toLowerCase(); });
    _mc.flash = { gIdx: p.gIdx, dias: cambios };
    await mallaCargar();
    _mlNota('✓ Guardado: ' + g.nombre + ' — ' + (dias.length > 1 ? dias.slice(0, -1).join(', ') + ' y ' + dias[dias.length - 1] : dias[0]) + '.');
    showToast('Horario guardado', 'ok');
  } catch (e) { err.textContent = e.message || 'No se pudo guardar'; err.hidden = false; btn.disabled = false; btn.textContent = 'Guardar cambios'; }
}

// ── Panel del grupo: nombre, personas y festivos (también para crear uno nuevo) ──
var ML_HORARIO_NUEVO = (function () {
  var d = { entrada: '08:00', salida: '17:00', almuerzo: '12:00', almuerzoMin: 60 };
  return { 1: d, 2: d, 3: d, 4: d, 5: d, 6: null, 7: null };
})();
function mallaPanelGrupoHtml(g, asesoras, grupos, puedeEditar, campana) {
  var nuevo = !g.id, dis = puedeEditar ? '' : ' disabled', fe = (g.horario || {}).festivo || null;
  var marcadas = {};
  (g.asesoras || []).forEach(function (a) { marcadas[a.id] = true; });
  var otroDe = function (id) { var o = (grupos || []).filter(function (x) { return x.id !== g.id && (x.asesoras || []).some(function (a) { return a.id === id; }); })[0]; return o ? o.nombre : ''; };
  var lista = (asesoras || []).map(function (a) {
    var otro = otroDe(a.id);
    return '<label class="mc-pers" data-mc-nombre="' + _mcEsc(String(a.nombre).toLowerCase()) + '"><input type="checkbox" value="' + Number(a.id) + '"' + (marcadas[a.id] ? ' checked' : '') + dis + '> <span>' + _mcEsc(a.nombre) + '</span>' +
      (otro ? '<span class="mc-otro">' + (marcadas[a.id] ? '' : 'Está en ' + _mcEsc(otro) + ' · si la marcas, pasa a este grupo') + '</span>' : '') + '</label>';
  }).join('');
  var quien = mallaCalQuien(campana);
  return '<form class="mc-panel" id="mc-form" data-mc-form="grupo" novalidate>' + _mcCab(nuevo ? 'Nuevo grupo' : 'Grupo', nuevo ? 'Crear un grupo' : g.nombre, '') +
    '<div class="ig"><label for="mc-nombre">Nombre del grupo</label><input type="text" id="mc-nombre" maxlength="' + MALLA_NOMBRE_MAX + '" value="' + _mcEsc(g.nombre || '') + '"' + dis + ' placeholder="Ej.: Mañana" data-mc-foco>' + _mcErrHtml('mc-nombre-err') + '</div>' +
    (nuevo ? '<p class="vis-ayuda">Empieza de lunes a viernes, de 08:00 a 17:00, con almuerzo de 12:00 a 13:00. Después toca cada día en el calendario para ajustarlo.</p>' : '') +
    '<fieldset class="mc-pers-caja"><legend>' + quien + ' (<span id="mc-npers">' + (g.asesoras || []).length + '</span>)</legend>' +
    ((asesoras || []).length > 8 ? '<input type="search" id="mc-buscar" class="mc-buscar" placeholder="Buscar por nombre" aria-label="Buscar persona por nombre">' : '') +
    '<div class="mc-pers-lista">' + (lista || '<p class="vis-vacio">No hay personas activas en esta campaña.</p>') + '</div><p class="vis-ayuda">Cada persona está en un solo grupo por semana.</p></fieldset>' +
    '<fieldset class="mc-seg mc-seg-fest"><legend>En los festivos</legend><label><input type="radio" name="mc-fest" value="0"' + (fe ? '' : ' checked') + dis + '> Descansa</label><label><input type="radio" name="mc-fest" value="1"' + (fe ? ' checked' : '') + dis + '> Trabaja</label>' +
    '<div class="mc-fila2" id="mc-fest-horas"' + (fe ? '' : ' hidden') + '><div class="ig"><label for="mc-fe">Entrada</label><input type="time" id="mc-fe" value="' + _mcEsc(fe ? fe.entrada : '08:00') + '"' + dis + '></div><div class="ig"><label for="mc-fs">Salida</label><input type="time" id="mc-fs" value="' + _mcEsc(fe ? fe.salida : '12:00') + '"' + dis + '></div></div>' +
    '<p class="vis-ayuda">Solo cuenta en los días que el grupo trabaja. El administrador marca qué días son festivos.</p></fieldset>' + _mcErrHtml('mc-err-general') +
    '<footer class="mc-panel-pie">' + (puedeEditar ? '<button type="submit" class="btn-primary" id="mc-guardar">' + (nuevo ? 'Crear grupo' : 'Guardar grupo') + '</button><button type="button" class="btn-cancel" data-mc-accion="cerrar">Cancelar</button>' +
      (nuevo ? '' : '<button type="button" class="btn-cancel mc-borrar" data-mc-accion="borrar-grupo">Eliminar grupo</button>') : '<button type="button" class="btn-cancel" data-mc-accion="cerrar">Cerrar</button>') + '</footer></form>';
}
function _mcLeerGrupo() {
  var f = document.getElementById('mc-form'); if (!f) return null;
  var fest = f.querySelector('input[name="mc-fest"]:checked');
  return {
    nombre: (document.getElementById('mc-nombre').value || '').trim(),
    asesoras: Array.prototype.map.call(f.querySelectorAll('.mc-pers input:checked'), function (x) { return Number(x.value); }).sort(function (a, b) { return a - b; }),
    festivo: fest && fest.value === '1' ? { entrada: document.getElementById('mc-fe').value, salida: document.getElementById('mc-fs').value } : null,
  };
}
function mallaAbrirGrupo(gIdx, origen) {
  var d = _ml.datos, nuevo = gIdx === null || gIdx === undefined, g = nuevo ? { id: null, nombre: '', horario: JSON.parse(JSON.stringify(ML_HORARIO_NUEVO)), asesoras: [] } : d.grupos[gIdx];
  _mc.panel = { tipo: 'grupo', gIdx: nuevo ? null : gIdx, grupo: g };
  _mcAbrirPanel(mallaPanelGrupoHtml(g, d.asesoras, d.grupos, d.puedeEditar, d.campana), origen);
  _mcPanel().className = 'ml-panel' + (nuevo ? '' : ' ml-color-' + (g.color || ((gIdx % 8) + 1)));
  _mc.panel.inicial = _mcLeerGrupo();
}
async function _mcGuardarGrupo() {
  var p = _mc.panel, v = _mcLeerGrupo(), err = document.getElementById('mc-err-general'), en = document.getElementById('mc-nombre-err');
  en.hidden = true; err.hidden = true;
  if (!mallaNombreValido(v.nombre)) { en.textContent = 'Escribe el nombre del grupo'; en.hidden = false; document.getElementById('mc-nombre').focus(); return; }
  var h = JSON.parse(JSON.stringify(p.grupo.horario || {}));
  if (v.festivo) h.festivo = v.festivo; else delete h.festivo;
  var val = mallaValidarHorario(h);
  if (!val.ok) { err.textContent = val.error; err.hidden = false; return; }
  var btn = document.getElementById('mc-guardar'); btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    var id = p.grupo.id;
    if (!id) id = (await apiRequest('POST', '/malla/grupos', { campana: _ml.campana, semana: _ml.semana, nombre: v.nombre, horario: val.horario })).grupo.id;
    else await apiRequest('PUT', '/malla/grupos/' + id, { nombre: v.nombre, horario: val.horario });
    await apiRequest('PUT', '/malla/grupos/' + id + '/asesoras', { asesoras: v.asesoras });
    _mcCerrarPanel(true);
    await mallaCargar();
    _mlNota('✓ Grupo «' + v.nombre + '» ' + (p.grupo.id ? 'guardado' : 'creado') + ' con ' + v.asesoras.length + (v.asesoras.length === 1 ? ' persona.' : ' personas.'));
    showToast('Grupo guardado', 'ok');
  } catch (e) { err.textContent = e.message || 'No se pudo guardar el grupo'; err.hidden = false; btn.disabled = false; btn.textContent = p.grupo.id ? 'Guardar grupo' : 'Crear grupo'; }
}
async function _mcBorrarGrupo() {
  var g = _mc.panel.grupo;
  if (!window.confirm('¿Eliminar el grupo «' + g.nombre + '» de esta semana? Sus ' + (g.asesoras || []).length + ' personas quedan sin turno. Las otras semanas no cambian.')) return;
  try { await apiRequest('DELETE', '/malla/grupos/' + g.id); _mcCerrarPanel(true); await mallaCargar(); _mlNota('Grupo «' + g.nombre + '» eliminado de esta semana.'); showToast('Grupo eliminado', 'ok'); }
  catch (e) { var err = document.getElementById('mc-err-general'); err.textContent = e.message || 'No se pudo eliminar'; err.hidden = false; }
}

// ── Panel de una persona en un día: su horario especial y sus novedades (mismas rutas de siempre) ──
function mallaPanelPersonaHtml(p, n, d, lunes) {
  var dia = mallaCalDias(lunes, null, d.festivos).filter(function (x) { return x.n === n; })[0];
  var aj = (d.ajustes || []).filter(function (x) { return x.asesorId === p.id; }), ajDia = aj.filter(function (x) { return x.fecha === dia.fecha; })[0];
  var nov = (d.novedades || []).filter(function (x) { return x.asesorId === p.id && !x.quitada && (!x.fecha || x.fecha === dia.fecha); });
  var base = _mcDiaDe(mallaHorarioPersona(p.grupo.horario, lunes, d.festivos, []).horario, n), bb = mallaBloqueDia(base);
  var diasChk = MALLA_DIAS.map(function (x) { var f = mallaFechaDelDia(lunes, x.n); return '<label class="mc-chk-dia"><input type="checkbox" value="' + x.n + '"' + (x.n === n ? ' checked' : '') + '> ' + x.corto + ' ' + Number(f.slice(8, 10)) + '</label>'; }).join('');
  return '<form class="mc-panel" id="mc-form" data-mc-form="persona" novalidate>' + _mcCab('<span class="ml-punto" aria-hidden="true"></span>' + _mcEsc(p.grupo.nombre), p.nombre, _mcEsc(dia.largo + ' ' + _mcFechaTxt(dia.fecha))) +
    '<p class="mc-base">Turno de su grupo este día: <strong>' + (bb ? _mcEsc(bb.rango) + (bb.detalle ? ' · ' + _mcEsc(bb.detalle) : '') : (dia.festivo ? 'festivo, descansa' : 'descansa')) + '</strong></p>' +
    (ajDia ? '<div class="mc-esp" role="group" aria-label="Horario especial de este día"><span>Horario especial: <strong>' + _mcEsc(mallaTurnoTexto(ajDia.turno)) + '</strong>' + (ajDia.serie ? ' · se repite cada semana' : '') + '</span>' +
      '<button type="button" class="btn-cancel ml-btn" data-mc-accion="quitar-ajuste" data-id="' + Number(ajDia.id) + '">Quitar</button>' +
      (ajDia.serie ? '<button type="button" class="btn-cancel ml-btn" data-mc-accion="quitar-serie" data-serie="' + _mcEsc(ajDia.serie) + '">Quitar todas las semanas</button>' : '') + '</div>' : '') +
    '<fieldset class="mc-parte"><legend>' + (ajDia ? 'Cambiar el horario especial' : 'Horario especial') + '</legend><p class="vis-ayuda">Para esta persona solamente (el grupo no cambia). Ej.: estudia y el martes entra a las 10:00.</p>' +
    '<fieldset class="mc-dias"><legend>Días</legend>' + diasChk + '</fieldset>' +
    '<fieldset class="mc-seg"><legend class="sr-only">Trabaja o descansa</legend><label><input type="radio" name="mc-aj-trab" value="1" checked> Trabaja</label><label><input type="radio" name="mc-aj-trab" value="0"> Descansa</label></fieldset>' +
    '<div class="mc-fila2" id="mc-aj-horas"><div class="ig"><label for="mc-aj-e">Entrada</label><input type="time" id="mc-aj-e" value="' + _mcEsc(ajDia && ajDia.turno ? ajDia.turno.entrada : (base ? base.entrada : '09:00')) + '"></div>' +
    '<div class="ig"><label for="mc-aj-s">Salida</label><input type="time" id="mc-aj-s" value="' + _mcEsc(ajDia && ajDia.turno ? ajDia.turno.salida : (base ? base.salida : '18:00')) + '"></div></div>' +
    '<div class="ig"><label for="mc-aj-rep">Repetir cada semana hasta (opcional)</label><input type="date" id="mc-aj-rep" min="' + _mcEsc(mallaFechaDelDia(lunes, 7)) + '" max="' + _mcEsc(mallaFechaDelDia(mallaSumarSemanas(lunes, 25), 7)) + '"></div>' +
    _mcErrHtml('mc-aj-err') + '<button type="button" class="btn-primary" data-mc-accion="guardar-ajuste">Guardar horario especial</button></fieldset>' +
    '<fieldset class="mc-parte"><legend>Novedades</legend>' +
    (nov.length ? '<ul class="mc-nov-lista">' + nov.map(function (x) { return '<li><span><strong>' + _mcEsc(x.fecha ? 'Este día' : 'Toda la semana') + ':</strong> ' + _mcEsc(x.texto) + '</span><button type="button" class="btn-cancel ml-btn" data-mc-accion="quitar-novedad" data-id="' + Number(x.id) + '">Quitar</button></li>'; }).join('') + '</ul>' : '') +
    '<div class="ig"><label for="mc-nov-txt">Nueva novedad</label><input type="text" id="mc-nov-txt" maxlength="300" placeholder="Ej.: cita médica, entra a las 9:00"></div>' +
    '<fieldset class="mc-seg"><legend class="sr-only">¿Para cuándo es la novedad?</legend><label><input type="radio" name="mc-nov-cuando" value="dia" checked> Solo este día</label><label><input type="radio" name="mc-nov-cuando" value="semana"> Toda la semana</label></fieldset>' +
    _mcErrHtml('mc-nov-err') + '<button type="button" class="btn-primary" data-mc-accion="guardar-novedad">Guardar novedad</button></fieldset>' +
    '<footer class="mc-panel-pie"><button type="button" class="btn-cancel" data-mc-accion="cerrar">Cerrar</button></footer></form>';
}
// Lo escrito en el panel de una persona, para saber si hay algo sin guardar.
function _mcLeerPersona() {
  var f = document.getElementById('mc-form'); if (!f) return null;
  return Array.prototype.map.call(f.querySelectorAll('input'), function (x) { return x.type === 'checkbox' || x.type === 'radio' ? x.checked : x.value; });
}
function mallaAbrirPersona(asesorId, n, origen) {
  var p = mallaCalPersonas(_ml.datos).filter(function (x) { return x.id === asesorId; })[0];
  if (!p || !p.grupo) return;
  _mc.panel = { tipo: 'persona', asesorId: asesorId, n: n, persona: p };
  _mcAbrirPanel(mallaPanelPersonaHtml(p, n, _ml.datos, _ml.semana), origen);
  _mcPanel().className = 'ml-panel ml-color-' + (p.grupo.color || ((p.gIdx % 8) + 1));
  _mc.panel.inicial = _mcLeerPersona();
}
async function _mcPersonaAccion(accion, el) {
  var p = _mc.panel, q = function (id) { return document.getElementById(id); }, fallo = function (id, e) { var x = q(id); x.textContent = e.message || 'No se pudo guardar'; x.hidden = false; };
  var listo = async function (nota) { _mcCerrarPanel(true); await mallaCargar(); _mlNota(nota); showToast(nota.replace(/^✓ /, ''), 'ok'); };
  try {
    if (accion === 'guardar-ajuste') {
      var dias = Array.prototype.map.call(document.querySelectorAll('#mc-form .mc-dias input:checked'), function (x) { return Number(x.value); });
      if (!dias.length) { q('mc-aj-err').textContent = 'Elige uno o más días'; q('mc-aj-err').hidden = false; return; }
      var desc = document.querySelector('#mc-form input[name="mc-aj-trab"]:checked').value === '0';
      var b = { campana: _ml.campana, semana: _ml.semana, asesorId: p.asesorId, dias: dias, descanso: desc };
      if (!desc) { b.entrada = q('mc-aj-e').value; b.salida = q('mc-aj-s').value; }
      if (q('mc-aj-rep').value) b.repetirHasta = q('mc-aj-rep').value;
      var r = await apiRequest('PUT', '/malla/ajustes', b);
      await listo('✓ Horario especial de ' + p.persona.nombre + ' guardado' + (r && r.serie ? ' en ' + r.fechas.length + ' día(s)' : '') + '.');
    } else if (accion === 'guardar-novedad') {
      var cuando = document.querySelector('#mc-form input[name="mc-nov-cuando"]:checked').value;
      await apiRequest('POST', '/malla/novedades', { campana: _ml.campana, semana: _ml.semana, asesorId: p.asesorId, fecha: cuando === 'dia' ? mallaFechaDelDia(_ml.semana, p.n) : null, texto: q('mc-nov-txt').value });
      await listo('✓ Novedad de ' + p.persona.nombre + ' guardada.');
    } else if (accion === 'quitar-ajuste') {
      if (!window.confirm('¿Quitar este horario especial? Ese día vuelve al horario de su grupo.')) return;
      await apiRequest('DELETE', '/malla/ajustes/' + Number(el.getAttribute('data-id')));
      await listo('✓ Horario especial quitado.');
    } else if (accion === 'quitar-serie') {
      if (!window.confirm('¿Quitar este horario especial en TODAS las semanas en que se repite? Esos días vuelven al horario de su grupo.')) return;
      var s = await apiRequest('DELETE', '/malla/ajustes/serie/' + encodeURIComponent(el.getAttribute('data-serie')));
      await listo('✓ Se quitaron ' + s.quitados + ' día(s) del horario especial.');
    } else if (accion === 'quitar-novedad') {
      if (!window.confirm('¿Quitar esta novedad? La persona deja de verla; queda en el historial de la semana.')) return;
      await apiRequest('DELETE', '/malla/novedades/' + Number(el.getAttribute('data-id')));
      await listo('✓ Novedad quitada.');
    }
  } catch (e) { fallo(accion === 'guardar-novedad' || accion === 'quitar-novedad' ? 'mc-nov-err' : 'mc-aj-err', e); }
}

// ── Pintar y eventos ──
function mallaCalPintar() {
  var c = document.getElementById('ml-grupos'); if (!c || !_ml.datos) return;
  c.innerHTML = mallaCalHtml(_ml.datos, _ml.semana, _ml.hoy, _mc.vista);
  if (_mc.flash) {
    var fl = _mc.flash; _mc.flash = null;
    fl.dias.forEach(function (n) { var b = c.querySelector('[data-mc-dia="' + fl.gIdx + '|' + n + '"]'); if (b) b.classList.add('mc-recien'); });
  }
}
function mallaCalEventos() {
  var c = document.getElementById('ml-grupos'), dlg = _mcPanel();
  if (!c || c.dataset.mcEventos) return;
  c.dataset.mcEventos = '1';
  c.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || !c.contains(b)) return;
    if (b.hasAttribute('data-mc-dia')) { var x = b.getAttribute('data-mc-dia').split('|'); mallaAbrirDia(Number(x[0]), Number(x[1]), b); return; }
    if (b.hasAttribute('data-mc-grupo')) { mallaAbrirGrupo(Number(b.getAttribute('data-mc-grupo')), b); return; }
    if (b.hasAttribute('data-mc-persona')) { var y = b.getAttribute('data-mc-persona').split('|'); mallaAbrirPersona(Number(y[0]), Number(y[1]), b); return; }
    if (b.hasAttribute('data-mc-vista')) { _mc.vista = b.getAttribute('data-mc-vista'); mallaCalPintar(); var v = c.querySelector('[data-mc-vista="' + _mc.vista + '"]'); if (v) v.focus(); return; }
    var a = b.getAttribute('data-mc-accion');
    if (a === 'nuevo-grupo') mallaAbrirGrupo(null, b);
    else if (a === 'traer-anterior') mallaTraerAnterior();
  });
  if (!dlg) return;
  dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); _mcCerrarPanel(false); }); // «Atrás» del celular: pregunta si hay cambios
  dlg.addEventListener('keydown', function (ev) {
    // 15/12: Esc se atiende aquí. Con solo `cancel`, en Chrome el segundo Esc seguido cerraba el panel aunque se eligiera
    // quedarse, y se perdían los cambios.
    if (ev.key === 'Escape') { ev.preventDefault(); _mcCerrarPanel(false); }
    else if (ev.key === 'Enter' && ev.target && ev.target.id === 'mc-buscar') ev.preventDefault(); // buscar no guarda el grupo
  });
  dlg.addEventListener('click', function (ev) {
    if (ev.target === dlg) { _mcCerrarPanel(false); return; } // clic fuera del panel
    var b = ev.target.closest('button'); if (!b) return;
    var a = b.getAttribute('data-mc-accion');
    if (a === 'cerrar') _mcCerrarPanel(false);
    else if (a === 'igual-lunes' || a === 'aplicar-lv') _mcAtajo(a);
    else if (a === 'borrar-grupo') _mcBorrarGrupo();
    else if (a && _mc.panel && _mc.panel.tipo === 'persona' && !_mc.ocupado) { // 15/12: un doble toque creaba dos novedades
      _mc.ocupado = true;
      _mcPersonaAccion(a, b).finally(function () { _mc.ocupado = false; });
    }
  });
  var cambio = function (ev) {
    if (!_mc.panel) return;
    if (_mc.panel.tipo === 'dia') _mcRefrescarDia();
    else if (_mc.panel.tipo === 'grupo') {
      var fh = document.getElementById('mc-fest-horas'), fs = document.querySelector('#mc-form input[name="mc-fest"]:checked');
      if (fh && fs) fh.hidden = fs.value !== '1';
      var n = document.getElementById('mc-npers'); if (n) n.textContent = document.querySelectorAll('#mc-form .mc-pers input:checked').length;
      if (ev.target && ev.target.id === 'mc-buscar') {
        var qq = ev.target.value.trim().toLowerCase();
        document.querySelectorAll('#mc-form .mc-pers').forEach(function (l) { l.hidden = !!qq && l.getAttribute('data-mc-nombre').indexOf(qq) === -1; });
      }
    } else if (_mc.panel.tipo === 'persona') {
      var tr = document.querySelector('#mc-form input[name="mc-aj-trab"]:checked'), h = document.getElementById('mc-aj-horas');
      if (tr && h) h.hidden = tr.value === '0';
    }
  };
  dlg.addEventListener('input', cambio);
  dlg.addEventListener('change', cambio);
  dlg.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!_mc.panel) return;
    if (_mc.panel.tipo === 'dia') _mcGuardarDia(); else if (_mc.panel.tipo === 'grupo') _mcGuardarGrupo();
  });
}
// Semana vacía: traer la anterior (la misma ruta de «Copiar», de la semana pasada a esta; esta está vacía).
async function mallaTraerAnterior() {
  var desde = mallaSumarSemanas(_ml.semana, -1);
  if (!window.confirm('¿Copiar aquí los grupos, horarios y personas de la ' + mallaSemanaTexto(desde).toLowerCase() + '?')) return;
  try {
    var r = await apiRequest('POST', '/malla/copiar', { campana: _ml.campana, desde: desde, hasta: _ml.semana, reemplazar: false });
    await mallaCargar();
    _mlNota('✓ Se copiaron ' + r.grupos + ' grupo(s) y ' + r.asesoras + ' asignación(es) de la ' + mallaSemanaTexto(desde).toLowerCase() + '.');
    showToast('Semana copiada', 'ok');
  } catch (e) { _mlError(e.message || 'No se pudo copiar'); }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { mallaCalDias: mallaCalDias, mallaCalGruposHtml: mallaCalGruposHtml, mallaCalPersonas: mallaCalPersonas, mallaCalPersonasHtml: mallaCalPersonasHtml, mallaQuienTrabaja: mallaQuienTrabaja,
    mallaHoyHtml: mallaHoyHtml, mallaCalHtml: mallaCalHtml, mallaPanelDiaHtml: mallaPanelDiaHtml, mallaPanelGrupoHtml: mallaPanelGrupoHtml, mallaPanelPersonaHtml: mallaPanelPersonaHtml,
    mallaCambiosTexto: mallaCambiosTexto, ML_HORARIO_NUEVO: ML_HORARIO_NUEVO, _mc: _mc };
}
