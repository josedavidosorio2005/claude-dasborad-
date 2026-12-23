// orlant-totales.js — 22/12/2026 (pedido de Edwin): lo que el CLIENTE de ORLANT ve de «Inasistencia», «Ordenamiento 3P» y
// «Gestión correo»: los totales. El servidor manda las cuentas ya hechas, y son las de «Gráficas» del supervisor
// (server/routes/orlant-totales.js). Se ven con el diseño de la sección STA del ORLANT nuevo (sus piezas,
// orlant-nuevo-sta.js) en los dos tableros: en el de siempre, como subpestañas de la STA cuando hay datos; en el ORLANT nuevo, cada una en
// su pestaña de «STA y gestiones proactivas» (23/12/2026). Ahí, quien gestiona ve también lo de sus «Gráficas» por asesor (d.equipo), que el
// servidor no manda a nadie más. En las pestañas del ORLANT nuevo, cada especialidad de una codificación lleva además «Ver gestiones» (a quien
// el servidor le dijo que puede) y sus exámenes u órdenes, en la misma ventana de la STA (onGesAbrir).
'use strict';

var TOT_MODULOS = { ina: 'Inasistencia', ord: 'Ordenamiento 3P' };

// ── Qué se ve ── hay: la respuesta de GET /orlant/totales/hay ({ ina, ord, correo }), o null.
function totSubpestanas(staHay, hay) {
  return [['sta', 'STA', staHay], ['ina', TOT_MODULOS.ina, hay && hay.ina], ['ord', TOT_MODULOS.ord, hay && hay.ord]]
    .filter(function (x) { return x[2] === true; }).map(function (x) { return x.slice(0, 2); });
}
// El nombre de esa pestaña. Si solo hay STA, `soloSta`: el que ya tenía.
function totNombre(subs, soloSta) { return subs.some(function (x) { return x[0] !== 'sta'; }) ? 'STA y gestiones proactivas' : soloSta; }

// ── Inasistencia y Ordenamiento 3P ── s: { datos, f: { ent, esp, desde, hasta }, met, porMes, cod }; id: el comienzo de los id.
function totFiltroInicial(hoy) { var r = onStaRangoMes(hoy.slice(0, 7)); return { ent: '', esp: '', desde: r[0], hasta: r[1] }; }
function _totOpciones(l, todos) { return _onStaOpciones(l.map(function (v) { return Array.isArray(v) ? v : [v, v]; }), '', todos); }
function _totMesesHtml(meses, hoy) { // el mes en curso siempre está, aunque no tenga nada todavía
  var l = [hoy.slice(0, 7)].concat(meses.map(function (m) { return m.mes; }));
  return _totOpciones(l.filter(function (m, i) { return l.indexOf(m) === i; }).sort().reverse().map(function (m) { return [m, onMesTxt(m)]; }), 'Todos');
}
// Los filtros dependen solo de las listas; lo elegido lo pone el componente, para no volver a pintarlos en cada cambio (se perdía
// lo que se iba escribiendo en una fecha).
function totFiltrosHtml(mod, d, hoy) {
  var campo = function (t, k, ops) { return '<label class="on-campo"><span>' + t + '</span><select data-tot-f="' + k + '">' + ops + '</select></label>'; };
  var fecha = function (t, k) { return '<label class="on-campo"><span>' + t + '</span><input type="date" data-tot-f="' + k + '"></label>'; };
  var abre = function (clase, nombre) { return '<div class="on-card on-filtros' + clase + '" role="group" aria-label="Filtros de ' + nombre + '">'; };
  var ase = !d.equipo ? '' : campo('Asesor', 'ag', _totOpciones(d.equipo.asesores.map(function (a) { return [a.id, a.nombre + (a.activo === false ? ' (inactivo)' : '')]; }), 'Todos'));
  if (mod === 'correo') return abre('', 'Gestión correo') + ase + campo('Mes', 'mes', _totMesesHtml(d.meses, hoy)) + '</div>';
  return abre(' on-filtros--tot' + (ase ? ' on-filtros--equipo' : ''), TOT_MODULOS[mod]) + ase + campo('Entidad', 'ent', _totOpciones(d.entidades, 'Todas')) + campo('Especialidad', 'esp', _totOpciones(d.especialidades, 'Todas')) +
    campo('Mes', 'mes', _totMesesHtml(d.meses, hoy) + '<option value="fechas" hidden>Por fechas</option>') + fecha('Desde', 'desde') + fecha('Hasta', 'hasta') +
    '<div class="on-campo"><button type="button" class="on-limpiar" data-tot-accion="limpiar">Limpiar</button></div></div>';
}
var TOT_SUB = { n: 'Registros codificados', citas: 'Citas agendadas en las gestiones', pct: 'Agendas ÷ gestiones' };
function totModuloHtml(s, id) {
  var d = s.datos, R = d.resumen, sinG = 'No hay gestiones con estos filtros.', sinA = 'No hay agendas con estos filtros.', sinR = 'No hay registros con estos filtros.';
  // Por día, los días hábiles de la STA (onSerieSeguida). Un «Desde» muy anterior a la primera gestión empieza en el mes de ella.
  var primero = d.dias.length ? d.dias[0].dia.slice(0, 8) + '01' : '', f = { desde: s.f.desde && s.f.desde < primero ? primero : s.f.desde, hasta: s.f.hasta };
  var serie = function (porMes) { return onSerieSeguida(d.dias.map(function (x) { return { d: x.dia, n: x.gestiones, citas: x.agendas }; }), f, d.hoy, porMes, d.festivos); };
  var cods = { total: R.gestiones, filas: d.codificacion.map(function (c) {
    return { nombre: c.nombre, n: c.gestiones, pct: c.gestiones / R.gestiones * 100, servicios: c.especialidades.map(function (e) { return { nombre: e.nombre, n: e.gestiones }; }) };
  }) };
  var barras = function (l, que, color, vacio) {
    return _onStaBarras(l.map(function (x) { return { nombre: x.nombre, n: x[que] }; }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }), color, vacio);
  };
  var base = function (l, nombre) {
    return onStaPartesBarras(l.map(function (x) { return { nombre: nombre ? nombre(x.nombre) : x.nombre, n: x.partes[0] + x.partes[1] + x.partes[2], partes: x.partes }; }), R.registros, sinR);
  };
  return onStaKpisCard([['n', onFmtN(R.gestiones), 'Gestionados', TOT_SUB.n + ', uno por mes'], ['citas', onFmtN(R.agendas), 'Agendas', 'Citas agendadas'],
    ['pct', onFmtP(R.gestiones ? R.agendas / R.gestiones * 100 : null), 'Efectividad', TOT_SUB.pct], [null, onFmtN(R.pendientes), 'Pendientes en bandejas', 'Asignados, sin gestionar'], [null, onFmtN(R.sinAsignar), 'Sin asignar', 'Disponibles en la base']], s.met, 'data-tot-met') +
    onStaSerieCard({ met: s.met, porMes: s.porMes, attr: 'data-tot-per', citas: 'Agendas', sub: TOT_SUB[s.met], serie: serie }) +
    onStaCodCard(cods, { abierta: s.cod, attr: 'data-tot-cod', id: id + 'cod-', de: 'especialidad', des: 'especialidades', acc: s.ver ? function (esp) { return onGesBotones(esp, s.ver); } : null }) +
    (d.equipo ? totEquipoHtml(d) : '') +
    '<div class="on-card on-agd"><div class="on-cardh"><h3>Agendas y gestiones</h3> <small>Con los filtros de arriba</small></div><div class="on-agd-grid">' +
      _onStaTarjeta('Agendas por especialidad', 'Citas agendadas', barras(d.porEspecialidad, 'agendas', onSerie(3), sinA)) + _onStaTarjeta('Gestiones por especialidad', TOT_SUB.n, barras(d.porEspecialidad, 'gestiones', onSerie(0), sinG)) +
      _onStaTarjeta('Agendas por entidad', 'Citas agendadas', barras(d.porEntidad, 'agendas', onSerie(3), sinA)) + _onStaTarjeta('Gestiones por entidad', TOT_SUB.n, barras(d.porEntidad, 'gestiones', onSerie(0), sinG)) + '</div></div>' +
    '<div class="on-card on-agd"><div class="on-cardh"><h3>Toda la base</h3> <small>' + onFmtN(R.registros) + ' registros · solo cambian con Entidad y Especialidad</small></div>' +
      svLeyenda(ON_STA_PARTES.slice(0, 3).map(function (p, i) { return { t: p, c: _onStaColorParte(i) }; })) + '<div class="on-agd-grid">' +
      _onStaTarjeta('Por especialidad', 'Registros de la base', base(d.base.especialidad)) + _onStaTarjeta('Por entidad', 'Registros de la base', base(d.base.entidad)) +
      _onStaTarjeta('Por sede', 'Registros de la base', base(d.base.sede, function (n) { return n === ON_STA_SIN ? n : 'Sede ' + n; }), ' on-span2 on-dos-col') + (d.equipo ? totBaseEquipoHtml(d, base) : '') + '</div></div>' + (d.equipo ? totFechasHtml(d) : '');
}
// «Ver gestiones» y, en vez de «Descripción CUPS», los exámenes o las órdenes de una especialidad en una codificación.
var TOT_VER = { ina: ['Ver exámenes', 'Exámenes', 'examen', 'exámenes'], ord: ['Ver órdenes', 'Órdenes', 'orden', 'órdenes'] };
function totAbrir(mod, s, que, esp) {
  var T = TOT_VER[mod], cups = que === 'cups', f = s.f, ruta = '/orlant/totales/' + mod;
  var q = { codificacion: s.cod, especialidad: esp, entidad: f.ent, desde: f.desde, hasta: f.hasta }, ase = f.ag && s.datos.equipo ? s.datos.equipo.asesores.filter(function (a) { return a.id === f.ag; })[0] : null;
  if (f.ag) q.asesor = f.ag;
  onGesAbrir({
    que: que, titulo: cups ? T[1] : s.ver.ges, cod: s.cod, grupo: esp, numero: 'N.º de registro', cosas: T.slice(2), filtros: [_onStaPeriodo(f)].concat(ase ? ase.nombre : [], f.ent || []),
    pedir: function (texto, pag) {
      return cups ? apiRequest('GET', ruta + '/examenes?' + Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&'))
        : apiRequest('POST', ruta + '/casos-codificacion', Object.assign({ buscar: texto, pagina: pag }, q));
    },
  });
}
// ── Lo de quien gestiona (server/orlant-inaord-equipo.js): las mismas cuentas de «Gráficas» del módulo ──
var TOT_TXT = { ina: { ex: 'examen', cita: 'fecha de cita', dela: 'inasistencias' }, ord: { ex: 'orden', cita: 'fecha de ordenamiento', dela: 'órdenes' } };
function totEquipoHtml(d) {
  var E = d.equipo, I = E.indicadores, X = TOT_TXT[d.modulo], num = _totDecimal;
  var barras = function (l) { return _onStaBarras(l.map(function (x) { return { nombre: x.nombre, n: x.agendas, sub: onFmtN(x.gestiones) + (x.gestiones === 1 ? ' gestionado' : ' gestionados') }; }), onSerie(3), 'No hay agendas con estos filtros.'); };
  var efec = E.porAsesor.filter(function (x) { return x.gestiones > 0; }).map(function (x) { return { label: x.nombre, v: x.agendas / x.gestiones * 100, ina: x.agendas, prog: x.gestiones, c: onSerie(3) }; }).sort(function (a, b) { return b.v - a.v; });
  return '<div class="on-card on-agd"><div class="on-cardh"><h3>Gestión de los asesores</h3> <small>Con los filtros de arriba</small></div>' +
    svCifras([[onFmtN(I.asesores), 'Asesores con gestiones'], [num(I.promedioDia), 'Promedio por día hábil · ' + onFmtN(I.dias) + (I.dias === 1 ? ' día' : ' días')],
      [I.mejorDia ? onFmtN(I.mejorDia.gestiones) : '—', 'Día con más gestiones' + (I.mejorDia ? ' · ' + onFechaLarga(I.mejorDia.dia) : '')], [num(I.agendasPorAsesor), 'Agendas por asesor']]) + '<div class="on-agd-grid">' +
    _onStaTarjeta('Agendas por asesor', 'Citas agendadas y gestionados', E.porAsesor.length ? barras(E.porAsesor) : _onVacio('No hay asesores habilitados en el módulo.')) +
    _onStaTarjeta('Efectividad por asesor', TOT_SUB.pct, efec.length ? svInaBars(efec, { fmtP1: onFmtP, fmtN: onFmtN }) : _onVacio('No hay gestiones con estos filtros.')) +
    _onStaTarjeta('Agendas por ' + X.ex, 'Citas agendadas', barras(E.porExamen), ' on-span2') + '</div></div>';
}
function totBaseEquipoHtml(d, base) {
  var B = d.equipo.base, X = TOT_TXT[d.modulo], p = B.pacientes, total = p[0] + p[1] + p[2], diez = 'Los 10 con más ' + X.dela;
  return _onStaTarjeta('Por ' + X.ex, diez, base(B.examen)) + _onStaTarjeta('Por médico', diez, base(B.medico)) + (B.diagnostico ? _onStaTarjeta('Por diagnóstico', diez, base(B.diagnostico)) : '') +
    _onStaTarjeta('Pacientes según cuántas ' + X.dela + ' tienen', onFmtN(total) + ' pacientes', _onStaBarras(['1', '2', '3 o más'].map(function (t, i) { return { nombre: t, n: p[i] }; }).filter(function (x) { return x.n > 0; }), onSerie(4), 'No hay registros con estos filtros.'), B.diagnostico ? '' : ' on-span2');
}
// Los registros de la base por el día de la cita y, en Inasistencia, por el mes en que se solicitó.
function totFechasHtml(d) {
  var B = d.equipo.base, X = TOT_TXT[d.modulo];
  var linea = function (l, titulo, sub, mes) {
    if (!l || !l.length) return '';
    return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + titulo + '</h3> <small>' + sub + '</small></div>' + svLineaPeriodo(l.map(function (x) { return { k: x.clave, v: x.partes[0] + x.partes[1] + x.partes[2], partes: x.partes }; }), {
      c: onSerie(0), fmt: onFmtN, lbl: mes ? _onEtqMes : _onEtqDia, h: 280, titulo: titulo,
      tip: function (p) { return '<b>' + _onEsc(mes ? onMesTxt(p.k) : onFechaLarga(p.k)) + '</b><br>' + ON_STA_PARTES.slice(0, 3).map(function (t, i) { return t + ': ' + onFmtN(p.partes[i]); }).join('<br>') + '<br>Total: <b>' + onFmtN(p.v) + '</b>'; },
    }) + '</div>';
  };
  return linea(B.cita, 'Registros por ' + X.cita, 'Toda la base, con Entidad y Especialidad') + linea(B.solicitud, 'Registros por fecha de solicitud', 'Por mes en que se solicitó la cita', true);
}

// Lo mismo, en tablas, para «Exportar» del ORLANT de siempre.
function totFilasExport(d) {
  var R = d.resumen, out = [];
  var tabla = function (titulo, filas) { if (filas.length) out.push({ titulo: d.nombre + ' · ' + titulo, tipo: 'tabla', filas: filas }); };
  var gest = function (l, col) { return l.map(function (x) { var o = {}; o[col] = x.nombre || x.dia; o.Gestiones = x.gestiones; o.Agendas = x.agendas; return o; }); };
  var base = function (l, col) { return l.map(function (x) { var o = {}; o[col] = x.nombre; ON_STA_PARTES.slice(0, 3).forEach(function (p, i) { o[p] = x.partes[i]; }); o.Total = x.partes[0] + x.partes[1] + x.partes[2]; return o; }); };
  tabla('indicadores', [['Registros en la base', onFmtN(R.registros)], ['Gestionados', onFmtN(R.gestiones)], ['Agendas', onFmtN(R.agendas)], ['Efectividad (agendas ÷ gestiones)', onFmtP(R.gestiones ? R.agendas / R.gestiones * 100 : null)],
    ['Pendientes en bandejas', onFmtN(R.pendientes)], ['Sin asignar', onFmtN(R.sinAsignar)]].map(function (x) { return { Indicador: x[0], Valor: x[1] }; }));
  tabla('por codificación', gest(d.codificacion, 'Codificación'));
  tabla('por día', gest(d.dias, 'Día'));
  tabla('por especialidad', gest(d.porEspecialidad, 'Especialidad'));
  tabla('por entidad', gest(d.porEntidad, 'Entidad'));
  tabla('base por especialidad', base(d.base.especialidad, 'Especialidad'));
  tabla('base por entidad', base(d.base.entidad, 'Entidad'));
  tabla('base por sede', base(d.base.sede, 'Sede'));
  return out;
}

// ── Gestión correo ── s: { datos, f: { mes }, per }
var TOT_PER = { dia: { t: 'por día', lista: 'porDia', prom: 'promedioDia', de: 'por día hábil', uno: 'día hábil', varios: 'días hábiles' },
  semana: { t: 'por semana', lista: 'porSemana', prom: 'promedioSemana', de: 'por semana', uno: 'semana', varios: 'semanas' },
  mes: { t: 'por mes', lista: 'porMes', prom: 'promedioMes', de: 'por mes', uno: 'mes', varios: 'meses' } };
function _totDecimal(v) { return v.toLocaleString('es-CO', { maximumFractionDigits: 1 }); }
function totCorreoHtml(s) {
  var d = s.datos, E = d.equipo, P = TOT_PER[s.per], pts = d[P.lista].map(function (x) { return { k: x.clave, v: x.correos }; });
  var promedio = function (per) { var p = TOT_PER[per], n = d[p.lista].length; return [null, _totDecimal(d[p.prom]), 'Promedio ' + p.de, 'Correos ÷ ' + onFmtN(n) + ' ' + (n === 1 ? p.uno : p.varios)]; };
  var dia = function (k) { return onFechaLarga(k); };
  var que = function (k) { return s.per === 'mes' ? onMesTxt(k) : s.per === 'dia' ? onDiaTxt(k) : 'Semana del ' + dia(k); };
  var cuerpo = !d.correos ? _onVacio('No hay correos en este periodo.') : E && s.porAsesor ? totCorreoAsesoresHtml(s, pts) : svLineaPeriodo(pts, {
    c: onSerie(0), avg: d[P.prom], fmt: onFmtN, fmtAvg: _totDecimal, lbl: s.per === 'mes' ? _onEtqMes : _onEtqDia, h: 340, titulo: 'Correos ' + P.t,
    tip: function (p) { return '<b>' + _onEsc(que(p.k)) + '</b><br>Correos: <b>' + onFmtN(p.v) + '</b>'; },
  });
  return onStaKpisCard([[null, onFmtN(d.correos), 'Correos gestionados', s.f.mes ? onMesTxt(s.f.mes) : 'Todos los meses'], promedio('dia'), promedio('semana')].concat(d.porMes.length > 1 ? [promedio('mes')] : [], [
    [null, d.mejorDia ? onFmtN(d.mejorDia.correos) : '—', 'Día con más correos', d.mejorDia ? 'El ' + dia(d.mejorDia.dia) : 'Sin correos en el periodo']], !E ? [] : [
    [null, onFmtN(d.registros), 'Registros', 'Formularios guardados'], [null, onFmtN(d.asesores), 'Asesores con registros', 'Que registraron correos']]), null, '') +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Correos ' + P.t + '</h3> <small>' + (s.per === 'semana' ? 'Cada punto, la semana que empieza ese lunes' : 'Correos gestionados') + '</small>' +
    (E && E.porAsesor.length > 1 ? onSeg('data-tot-ase', [['total', 'Total'], ['asesor', 'Por asesor']], s.porAsesor ? 'asesor' : 'total', 'Vista', 'on-seg-v') : '') +
    onSeg('data-tot-per', [['dia', 'Por día'], ['semana', 'Por semana'], ['mes', 'Por mes']], s.per, 'Agrupar', 'on-seg-v') + '</div>' + cuerpo + '</div>' +
    (E ? '<div class="on-card on-agd"><div class="on-cardh"><h3>Correos por asesor y por campo</h3> <small>Con los filtros de arriba</small></div><div class="on-agd-grid">' +
      [{ nombre: 'asesor', filas: E.porAsesor }].concat(E.porCampo).map(function (c, i, l) {
        return _onStaTarjeta('Por ' + _onEsc(c.nombre.toLowerCase()), 'Correos gestionados', _onStaBarras(c.filas.map(function (x) { return { nombre: x.nombre, n: x.correos }; }), onSerie(i ? 0 : 3), 'No hay correos en este periodo.'), i && i === l.length - 1 && i % 2 === 0 ? ' on-span2' : '');
      }).join('') + '</div></div>' : '');
}
// Una gráfica por asesor, como «Por línea» de Tráfico inbound: los 8 con más correos y, juntos, los demás.
var TOT_MAX_ASESORES = 8;
function totCorreoAsesoresHtml(s, pts) {
  var clave = s.per === 'mes' ? function (d) { return d.slice(0, 7); } : s.per === 'dia' ? function (d) { return d; } : function (d) { var t = new Date(d + 'T00:00:00Z'); return new Date(t.getTime() - (t.getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10); };
  var l = s.datos.equipo.porAsesor, resto = l.slice(TOT_MAX_ASESORES), ks = pts.map(function (p) { return p.k; });
  l = l.slice(0, TOT_MAX_ASESORES);
  if (resto.length) l = l.concat([{ nombre: 'Otros asesores', correos: resto.reduce(function (t, x) { return t + x.correos; }, 0), dias: [].concat.apply([], resto.map(function (x) { return x.dias; })) }]);
  return l.map(function (a, i) {
    var o = {}, ultimo = i === l.length - 1;
    a.dias.forEach(function (x) { var k = clave(x.dia); o[k] = (o[k] || 0) + x.correos; });
    return '<div class="on-mpanel">' + svPanel({ kind: 'n', f: svNumero }, ks, ks.map(function (k) { return o[k] || 0; }), onSerie(i), a.nombre, { H: ultimo ? 210 : 180, showX: ultimo, title: true, summary: 'Correos: ' + onFmtN(a.correos), etq: s.per === 'mes' ? _onEtqMes : _onEtqDia }) + '</div>';
  }).join('');
}
// Las gestiones de Gestión correo, por páginas. g: { r: lo que respondió, error, pidiendo }.
function totGestionesHtml(g) {
  var r = g.r, cab = '<div class="on-cardh"><h3>Gestiones</h3> <small>' + (r ? onFmtN(r.total) + (r.total === 1 ? ' registro' : ' registros') + ', del más nuevo al más viejo' : 'Los correos registrados') + '</small></div>', cuerpo;
  if (g.error) cuerpo = '<div class="on-vacio" role="alert"><p>No se pudieron leer las gestiones: ' + _onEsc(g.error.message) + '</p><button type="button" class="on-btn" data-tot-accion="ges-otra">Intentar de nuevo</button></div>';
  else if (!r) cuerpo = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando las gestiones…</div>';
  else if (!r.lista.length) cuerpo = _onVacio('No hay gestiones en este periodo.');
  else {
    var cols = ['Fecha', 'Asesor', 'Correos'].concat(r.campos, ['Observación']);
    var ir = function (hacia, t, no) { return '<button type="button" class="on-btn on-btn-sec" data-tot-pag="' + hacia + '"' + (no ? ' disabled' : '') + '>' + t + '</button>'; };
    cuerpo = '<div class="on-tot-tabla" tabindex="0" role="region" aria-label="Gestiones de correo"><table class="on-sta-ges on-cor-ges"><thead><tr>' + cols.map(function (c) { return '<th scope="col">' + _onEsc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      r.lista.map(function (x) {
        return '<tr>' + [onFechaLarga(x.fecha) + ' ' + x.fecha.slice(11), x.asesor, onFmtN(x.cantidad)].concat(x.valores, [x.observacion]).map(function (v, i) { return '<td data-l="' + _onEsc(cols[i]) + '">' + _onEsc(v || '—') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      (r.paginas > 1 ? '<div class="on-sta-pag" role="group" aria-label="Páginas">' + ir(-1, 'Anterior', r.pagina === 1) + '<span>Página ' + onFmtN(r.pagina) + ' de ' + onFmtN(r.paginas) + '</span>' + ir(1, 'Siguiente', r.pagina === r.paginas) + '</div>' : '');
  }
  return '<div class="on-card on-agd">' + cab + cuerpo + '</div>';
}

// ── El componente ── Se arma una vez por apertura del tablero, guarda sus filtros y se puede quitar y volver a poner en la página.
// equipo: con lo de quien gestiona; ver: con los botones de cada especialidad, true si puede abrir «Ver gestiones» o false si solo los
// exámenes (los pide solo el ORLANT nuevo; el servidor lo vuelve a exigir).
var _totN = 0;
function totCrear(mod, equipo, ver) {
  var correo = mod === 'correo', nombre = correo ? 'Gestión correo' : TOT_MODULOS[mod], id = 'tot' + (++_totN) + '-';
  var hoy = fechaLimitesHoyColombia(), pedido = 0, filtros = '', ancho = 0;
  var s = { datos: null, error: null, f: inicial(), met: 'n', porMes: null, cod: null, per: 'dia', porAsesor: false, ges: { r: null, error: null, pag: 1, turno: 0 },
    ver: correo || ver === undefined ? null : Object.assign(ver ? { ges: 'Ver gestiones' } : {}, { cups: TOT_VER[mod][0] }) };
  function inicial() { var f = correo ? { mes: hoy.slice(0, 7) } : totFiltroInicial(hoy); if (equipo) f.ag = ''; return f; }
  var el = document.createElement('div'), conGes = correo && equipo;
  el.className = 'on-totales';
  el.innerHTML = '<div class="on-tot-filtros"></div><p class="sr-only" role="status"></p><div class="on-tot-cuerpo" tabindex="-1"></div>' + (conGes ? '<div class="on-tot-ges"></div>' : '');
  var parte = function (c) { return el.querySelector(c); };

  function ruta() {
    var q = correo ? { meses: s.f.mes } : { entidad: s.f.ent, especialidad: s.f.esp, desde: s.f.desde, hasta: s.f.hasta };
    if (equipo) { q.asesor = s.f.ag; q.equipo = '1'; }
    q = Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
    return '/orlant/totales/' + mod + (q ? '?' + q : '');
  }
  // Las gestiones van aparte: cambiar de página no vuelve a pedir las cifras.
  function pintarGes() { parte('.on-tot-ges').innerHTML = s.datos ? totGestionesHtml(s.ges) : ''; }
  function pedirGes(irA) {
    var g = s.ges, mio = ++g.turno, q = ['pagina=' + g.pag].concat(s.f.mes ? 'meses=' + s.f.mes : [], s.f.ag ? 'asesor=' + s.f.ag : []);
    g.error = null;
    parte('.on-tot-ges').setAttribute('aria-busy', 'true');
    return apiRequest('GET', '/orlant/totales/correo/gestiones?' + q.join('&')).then(function (r) { if (mio === g.turno) { g.r = r; g.pag = r.pagina; } }, function (e) { if (mio === g.turno) g.error = e; }).then(function () {
      if (mio !== g.turno) return;
      parte('.on-tot-ges').removeAttribute('aria-busy');
      pintarGes();
      var b = irA && (parte('[data-tot-pag="' + irA + '"]:not([disabled])') || parte('[data-tot-pag]:not([disabled])'));
      if (b) b.focus();
    });
  }
  function pedir() {
    if (conGes) { s.ges.pag = 1; pedirGes(); }
    var mio = ++pedido; // si se cambia otro filtro antes de que responda, esta respuesta ya no cuenta
    s.error = null;
    el.setAttribute('aria-busy', 'true');
    return apiRequest('GET', ruta()).then(function (r) { if (mio === pedido) s.datos = r; }, function (e) { if (mio === pedido) s.error = e; }).then(function () {
      if (mio !== pedido) return;
      el.removeAttribute('aria-busy');
      pintar();
      if (!s.error) parte('[role="status"]').textContent = nombre + ': ' + (correo ? onFmtN(s.datos.correos) + ' correos gestionados' : onFmtN(s.datos.resumen.gestiones) + ' gestionados y ' + onFmtN(s.datos.resumen.agendas) + ' agendas');
    });
  }
  function ponerFiltros() {
    var html = totFiltrosHtml(mod, s.datos, hoy);
    if (html !== filtros) { parte('.on-tot-filtros').innerHTML = html; filtros = html; }
    var v = correo ? Object.assign({}, s.f) : Object.assign({ mes: _onStaMesDe(s.f) }, s.f);
    Object.keys(v).forEach(function (k) { var x = parte('[data-tot-f="' + k + '"]'); if (x.value !== v[k]) x.value = v[k]; });
  }
  // Ancho de la tarjeta de la gráfica, para dibujarla a esa medida (orlant-nuevo-svg.js): sin sus márgenes (orlant-nuevo.css).
  function medir() { return el.clientWidth ? el.clientWidth - (window.innerWidth <= 600 ? 30 : 46) : 0; }
  function pintar() {
    var act = document.activeElement, foco = null, cuerpo = parte('.on-tot-cuerpo');
    if (act && cuerpo.contains(act)) ['data-tot-met', 'data-tot-per', 'data-tot-ase', 'data-tot-cod', 'data-tot-accion'].forEach(function (a) { if (act.hasAttribute(a)) foco = _onSel(a, act.getAttribute(a)); });
    if (s.error) cuerpo.innerHTML = '<div class="on-vacio" role="alert"><p>No se pudieron leer los totales de ' + nombre + ': ' + _onEsc(s.error.message) + '</p><button type="button" class="on-btn" data-tot-accion="reintentar">Intentar de nuevo</button></div>';
    else if (!s.datos) cuerpo.innerHTML = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando ' + nombre + '…</div>';
    else {
      ponerFiltros();
      ancho = medir();
      svPonerAncho(ancho);
      cuerpo.innerHTML = correo ? totCorreoHtml(s) : totModuloHtml(s, id);
    }
    if (conGes) pintarGes();
    if (foco) (cuerpo.querySelector(foco) || cuerpo).focus();
  }
  function verCod(nombre) { s.cod = s.cod === nombre ? null : nombre; pintar(); var b = parte(_onSel('data-tot-cod', nombre)); if (b) b.focus(); }

  el.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), p = b ? null : ev.target.closest('.on-sta-torta [data-on-pi]');
    if (p) return verCod(s.datos.codificacion[Number(p.getAttribute('data-on-pi'))].nombre); // una porción abre la misma que su fila
    var ds = b ? b.dataset : {};
    if (ds.totCod !== undefined) return verCod(ds.totCod);
    if (ds.onStaver) return totAbrir(mod, s, ds.onStaver, ds.onStaserv);
    if (ds.totMet) { s.met = ds.totMet; pintar(); }
    if (ds.totPer) { if (correo) s.per = ds.totPer; else s.porMes = ds.totPer === 'mes'; pintar(); }
    if (ds.totAse) { s.porAsesor = ds.totAse === 'asesor'; pintar(); }
    if (ds.totPag) { s.ges.pag += Number(ds.totPag); pedirGes(ds.totPag); }
    if (ds.totAccion === 'ges-otra') pedirGes();
    if (ds.totAccion === 'limpiar') { Object.assign(s, { f: inicial(), met: 'n', porMes: null, cod: null }); ponerFiltros(); pedir(); }
    if (ds.totAccion === 'reintentar') pedir();
  });
  el.addEventListener('change', function (ev) {
    var t = ev.target, k = t.dataset.totF, v = t.value;
    if (!k || (k === 'mes' && v === 'fechas')) return;
    if ((k === 'desde' || k === 'hasta') && v && v < '2000') return; // el año a medio escribir (0002, 0020…)
    if (k === 'mes' && !correo) { var r = onStaRangoMes(v); s.f.desde = r[0]; s.f.hasta = r[1]; } else s.f[k] = v;
    if (k !== 'ent' && k !== 'esp' && k !== 'ag') s.porMes = null; // día o mes, según cuántos días quedan
    ponerFiltros();
    pedir();
  });
  // El globo con el detalle y el resaltado. Dentro del ORLANT nuevo los pone el tablero (orlant-nuevo.js).
  var tip = null;
  var ocultarTip = function () { if (tip) tip.hidden = true; };
  el.addEventListener('mousemove', function (ev) {
    if (el.closest('#on-host')) return;
    var t = ev.target.closest('[data-tip]'), pi = ev.target.closest('[data-on-pi]'), i = pi ? pi.getAttribute('data-on-pi') : null;
    Array.prototype.forEach.call(el.querySelectorAll('[data-on-pi]'), function (x) { x.classList.toggle('on-hl', i !== null && x.getAttribute('data-on-pi') === i); });
    if (!t) return ocultarTip();
    if (!tip) { tip = document.createElement('div'); tip.className = 'on-tip'; tip.setAttribute('role', 'tooltip'); el.appendChild(tip); }
    tip.innerHTML = t.getAttribute('data-tip');
    onPonerTip(tip, ev);
  });
  el.addEventListener('mouseleave', ocultarTip);
  // Al girar el teléfono o cambiar el tamaño, se vuelve a dibujar. Diferencias pequeñas (una barra de desplazamiento) no cuentan.
  if (typeof ResizeObserver === 'function') new ResizeObserver(function () { if (s.datos && !s.error && el.clientWidth && Math.abs(medir() - ancho) > 24) pintar(); }).observe(el);

  // mostrar: al ponerlo en la página, y otra vez al cambiar el tema (los colores de las gráficas).
  return { el: el, mostrar: function () { pintar(); if (!s.datos && !el.hasAttribute('aria-busy') && !s.error) pedir(); } };
}

// ── En el ORLANT nuevo (onModuloHtml, orlant-nuevo.js) ──
function onTotHuecoHtml() { return '<div id="on-tot"></div>'; }
// El componente va a su sitio después de cada pintada del tablero.
function onTotEnganchar(mod) {
  var cont = document.getElementById('on-tot'); if (!cont) return;
  var app = _on.tot.apps[mod] = _on.tot.apps[mod] || totCrear(mod, _on.tot.hay.gestor === true, _on.tot.hay.verGestiones === true);
  cont.appendChild(app.el);
  app.mostrar();
}

if (typeof module !== 'undefined' && module.exports) module.exports = { totSubpestanas: totSubpestanas, totNombre: totNombre };
