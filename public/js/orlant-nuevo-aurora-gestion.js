// orlant-nuevo-aurora-gestion.js — Clínica Aurora en el tablero nuevo, parte 4b (23/12/2026, docs/plan-aurora-nuevo.md): Errores y Gestión líneas
// internas. Los datos son los de su tablero de siempre (las mismas rutas) y las cuentas también: errores.js y lineas-internas-logic.js. Aquí solo
// cambia el dibujo. Agregar, editar y borrar errores y escribir el plan del mes se hace en las mismas ventanas (errores.js).
'use strict';

// ── Errores ── Arriba, los errores por mes; abajo, de un solo mes, el plan de acción y los errores de cada asesora.
function oaErroresHtml(s) {
  var d = s.filas, vis = erroresMesesVisibles(d.meses, s.f.meses), por = {};
  d.porMes.forEach(function (x) { por[x.mes] = x.errores; });
  var clave = s.f.meses.join(',');
  if (s.clave !== clave) s.aviso = '';
  if (s.clave !== clave || vis.indexOf(s.mes) === -1) s.mes = vis[vis.length - 1] || ''; // al cambiar los meses, el último de los elegidos, como siempre
  s.clave = clave;
  var botones = !d.puedeEditar && !d.puedeBorrar ? '' : '<span class="on-err-botones"><button type="button" class="on-btn" data-oa-err="editor" aria-haspopup="dialog">' + (d.puedeEditar ? 'Agregar errores' : 'Errores del mes') + '</button>' +
    '<button type="button" class="on-btn on-btn-sec" data-oa-err="plan" aria-haspopup="dialog">Plan de acción del mes</button></span>';
  var aviso = erroresAvisoFueraDeMeses(s.aviso, vis, s.f.meses) ? '<p class="on-aviso" role="status"><span>Se guardó en <b>' + _onEsc(onMesTxt(s.aviso)) + '</b>, que no está entre los meses elegidos.</span> <button type="button" class="on-btn on-btn-sec" data-oa-err="todos">Ver todos los meses</button></p>' : '';
  var cab = '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Flujo de errores por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small>' + botones + '</div>' + aviso;
  if (!vis.length) return cab + _onVacio(d.meses.length ? 'No hay errores registrados en los meses elegidos.' : 'Todavía no hay errores registrados.' + (d.puedeEditar ? ' Usa «Agregar errores» para registrar los del mes.' : '')) + '</div>';
  var mes = _onEsc(onMesTxt(s.mes)), plan = d.planes[s.mes], filas = d.porAsesor[s.mes] || [];
  return cab + svLineaPeriodo(vis.map(function (m) { return { k: m, v: por[m] || 0 }; }), { c: onSerie(0), avg: null, fmt: onFmtN, lbl: _onEtqMes, h: 320, titulo: 'Flujo de errores por mes',
      tip: function (p) { return '<b>' + svEsc(onMesTxt(p.k)) + '</b><br>Errores: <b>' + onFmtN(p.v) + '</b>'; } }) + '</div>' +
    '<div class="on-oa-base">' + _oaMesHtml('data-oa-errmes', vis, s.mes, 'Mes del detalle') + '</div>' +
    '<div class="on-err-duo"><div class="on-card"><div class="on-cardh"><h3>Plan de acción</h3> <small>' + mes + '</small></div>' +
      (d.sinTextos ? _onVacio(ERR_SIN_TEXTOS) : plan && plan.texto ? '<div class="on-err-plan">' + _onEsc(plan.texto) + '</div><p class="on-note">Actualizado por ' + _onEsc(plan.actualizadoPorNombre) + ' · ' + _onEsc(plan.actualizadoEn) + '</p>' : _onVacio('Sin plan de acción para este mes.')) + '</div>' +
    '<div class="on-card"><div class="on-cardh"><h3>Errores por asesor</h3> <small>' + mes + '</small></div>' + (!filas.length ? _onVacio('Sin errores registrados en ' + onMesTxt(s.mes) + '.')
      : _onTabla('on-err-tabla', ['Asesora', 'Errores'].concat(d.sinTextos ? [] : ['Observación']), filas.map(function (a) {
        return { t: textoFormatoNombre(a.asesor), v: [onFmtN(a.errores)].concat(d.sinTextos ? [] : a.registros.map(function (r) {
          return '<button type="button" class="on-link" data-oa-errobs="' + r.id + '"' + (r.observacion ? ' aria-haspopup="dialog"' : ' disabled title="Sin observación"') + '>Ver observación' + (a.registros.length > 1 ? ' (' + r.cantidad + ')' : '') + '</button>';
        }).join('')) };
      }))) + '</div></div>';
}
// Lo que se guardó o se borró en una ventana de errores.js, que ya volvió a leer los datos: se pinta y el foco tiene a dónde volver.
function oaErroresAlGuardar(campana) {
  var app = _on.abierto && campana === onCampanaActual() ? _on.propias.errores : null;
  if (!app || !_errDatos[campana]) return;
  var s = app.estado, st = _errEstado[campana] || {}, sel = '[data-oa-err="' + (document.getElementById('err-plan-ed') ? 'plan' : 'editor') + '"]';
  s.filas = _errDatos[campana]; s.aviso = st.avisoMes || '';
  if (st.mes) s.mes = st.mes;
  app.mostrar();
  _errFoco = app.el.querySelector(sel) || _errFoco;
}

// ── Gestión líneas internas ── El WhatsApp de cada área y la tipificación de las llamadas y del WhatsApp que atienden.
var OA_LI = [
  { k: 'cdr', tipo: 'cdr_li', titulo: 'CDR llamadas', canal: 'Llamadas', unidad: 'llamadas', total: 'Total llamadas' },
  { k: 'wa', tipo: 'whatsapp_li', titulo: 'WhatsApp', canal: 'WhatsApp', unidad: 'chats', total: 'Total WhatsApp' },
];
function _oaLiVacio() { return { agente: '', skill: '', tipo: '' }; }
function _oaLiPct(v) { return v == null ? '—' : Number(v).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; } // un decimal, como siempre
function _oaLiSinBase(que) { return '<div class="on-empty">Todavía no hay base de ' + que + ' de las líneas internas.</div>'; }
function oaLiFlujoHtml(s) {
  var filas = s.filas.flujo, cab = function (sub) { return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Flujo WhatsApp de entrada</h3> <small>' + _onEsc(sub) + '</small></div>'; };
  if (!filas.length) return cab(_oaMesesTxt(s.f.meses)) + _oaLiSinBase('flujo') + '</div>';
  var botones = liBotonesFlujo(filas, s.f.meses);
  if (!botones.some(function (b) { return b.v === s.area; })) s.area = '';
  var S = liFlujoSerie(filas, s.f.meses, s.area), R = S.resumen;
  var c = [onSerie(0), onSerie(1), onSerie(3)], n = ['Total de WhatsApp', 'Contestadas', 'Abandonadas'];
  return cab(_oaMesesTxt(s.f.meses) + (S.porArea ? ' · una barra por área' : ' · una barra por día')) +
    '<div class="on-oa-base">' + onSeg('data-oa-liarea', botones.map(function (b) { return [b.v, b.t + (b.conDatos ? '' : ' (sin datos)')]; }), s.area, 'Área') + '</div>' +
    (!S.puntos.length ? ocSinDatosHtml('Flujo WhatsApp de entrada', s.f.meses, abMesesConDatos(s.area ? filas.filter(function (r) { return r.skill === s.area; }) : filas, []))
      : svCifras([[onFmtN(R.total), n[0]], [onFmtN(R.contestadas), n[1]], [onFmtN(R.abandonadas), n[2]], [_oaLiPct(R.nivelAtencion), 'Nivel de atención']]) +
        svGrupos({ ks: S.puntos.map(function (x) { return x.clave; }), series: ['total', 'contestadas', 'abandonadas'].map(function (k, i) { return { n: n[i], c: c[i], ct: _onTxtSerie([0, 1, 3][i]), v: S.puntos.map(function (x) { return x[k]; }) }; }),
          pct: S.puntos.map(function (x) { return x.nivelAtencion; }), cp: onSerie(2), franja: 'NIVEL DE ATENCIÓN', unidad: 'WHATSAPP', nombres: S.porArea, etq: function (k, largo) { return S.porArea ? liNombreSkill(k).replace(/^Área /, '') : _onEtqDia(k, largo); },
          tip: function (j) { var x = S.puntos[j]; return '<b>' + svEsc(S.porArea ? x.etiqueta : _onEtqDia(x.clave, true)) + '</b><br>' + n[0] + ': <b>' + onFmtN(x.total) + '</b><br>' + n[1] + ': <b>' + onFmtN(x.contestadas) + '</b><br>' + n[2] + ': <b>' + onFmtN(x.abandonadas) + '</b><br>Nivel de atención: <b>' + _oaLiPct(x.nivelAtencion) + '</b>'; },
          titulo: 'Flujo WhatsApp de entrada' }) +
        svLeyenda(n.map(function (t, i) { return { t: t, c: c[i] }; }).concat([{ t: 'Nivel de atención', c: onSerie(2), forma: 'punto' }]))) +
    '<p class="on-note">Nivel de atención = contestadas ÷ total de WhatsApp (con «Todas», sobre la suma de las áreas).</p></div>';
}
// Lo elegido se conserva aunque se quede sin datos con los demás filtros, como siempre.
function _oaLiOpciones(filas, s, t, campo) {
  var f = s.li[t.k], l = liOpciones(filas, s.f.meses, f, campo);
  if (f[campo] && !l.some(function (o) { return o.v === f[campo]; })) l.push({ v: f[campo], t: campo === 'skill' ? liNombreSkill(f[campo]) : f[campo] });
  return l.map(function (o) { return [o.v, campo === 'agente' ? textoFormatoNombre(o.t) : o.t]; });
}
function _oaLiFiltro(t, f, campo, nombre, opciones, todos) {
  return '<label class="on-campo"><span>' + nombre + '</span><select data-oa-li="' + t.k + '|' + campo + '">' + [['', todos || 'Todos']].concat(opciones).map(function (o) { return '<option value="' + _onEsc(o[0]) + '"' + (o[0] === f[campo] ? ' selected' : '') + '>' + _onEsc(o[1]) + '</option>'; }).join('') + '</select></label>';
}
function oaLiTortaHtml(s, t, ancho) {
  var filas = s.filas[t.k], f = s.li[t.k], cab = '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + t.titulo + '</h3> <small>Tipificación · ' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>';
  if (!filas.length) return cab + _oaLiSinBase(t.canal === 'WhatsApp' ? t.canal : 'llamadas') + '</div>';
  var cdr = t.k === 'cdr', T = liTorta(filas, s.f.meses, f), con = f.agente || f.skill;
  var filtros = '<div class="on-filtros on-oa-tip" role="group" aria-label="Filtros de ' + t.titulo + '">' + (filas.some(function (r) { return r.agente; }) ? _oaLiFiltro(t, f, 'agente', 'Agente', _oaLiOpciones(filas, s, t, 'agente')) : '') +
    _oaLiFiltro(t, f, 'skill', 'Skill', _oaLiOpciones(filas, s, t, 'skill')) + (cdr ? _oaLiFiltro(t, f, 'tipo', 'Tipo', [['entrada', 'Entrada'], ['salida', 'Salida']], 'Entrada y salida') : '') + '</div>';
  if (!T.total) {
    return cab + filtros + (con || f.tipo ? _onVacio('Sin ' + (f.tipo ? 'llamadas de ' + f.tipo + (con ? ' con estos filtros.' : ' en este período.') : 'registros de ' + t.canal.toLowerCase() + ' con estos filtros.'))
      : ocSinDatosHtml(t.titulo, s.f.meses, abMesesConDatos(filas, []))) + '</div>';
  }
  var nombre = function (r) { return r.esOtras ? r.tipificacion : liEtiquetaTipificacion(r.tipificacion); };
  var M = { total: T.total, porciones: tipificacionPorcionesTorta(T.todas, tipificacionMaxPorciones(Math.min(ancho, 899))).map(function (r) {
    return { motivo: nombre(r), n: r.cantidad, pct: r.cantidad / T.total * 100, otros: r.esOtras ? r.incluye.map(function (x) { return { motivo: nombre(x), n: x.cantidad }; }) : null };
  }) };
  return cab + filtros + '<div class="on-oa-canal">' + _onMotCuerpo(M, t.unidad, f.tipo ? t.canal + ' de ' + f.tipo : t.total, { cifras: [], distintos: 'Tipificaciones distintas', principal: 'Tipificación principal', otros: 'otras', agrupa: 'Ver las tipificaciones agrupadas en Otras',
    titulo: 'Tipificación de ' + t.titulo + ' de las líneas internas', pct: function (v) { return tipificacionPctTexto(Math.round(v * 100) / 100); } }) + '</div></div>';
}
function oaLineasHtml(s) { return oaLiFlujoHtml(s) + OA_LI.map(function (t) { return oaLiTortaHtml(s, t, _onAnchoGrafica()); }).join(''); }

Object.assign(OA_TIPOS, {
  errores: {
    estado: function () { return { mes: '', aviso: '', clave: '' }; },
    pedir: function (campana) { return apiRequest('GET', ON_PROPIAS.errores.ruta + '?campana=' + encodeURIComponent(campana)).then(function (d) { return (_errDatos[campana] = d); }); }, // las ventanas leen de ahí
    hay: function () { return true; }, // sin errores también se ve: ahí se registran
    meses: function (d) { return d.meses.slice().sort(); },
    limpiar: function (s) { s.aviso = ''; },
    cuerpo: oaErroresHtml,
    clic: function (s, d) {
      var c = onCampanaActual();
      if (d.oaErrobs) { erroresVerObservacion(c, Number(d.oaErrobs)); return true; }
      if (d.oaErr === 'todos') { s.f.meses = []; s.aviso = ''; return '[data-oa-err="editor"]'; }
      if (d.oaErr) { (d.oaErr === 'plan' ? erroresAbrirPlan : erroresAbrirEditor)(c, s.mes || undefined); return true; }
    },
    cambio: function (s, t) { if (t.dataset.oaErrmes !== undefined) { s.mes = t.value; return '[data-oa-errmes]'; } },
  },
  lineasint: {
    estado: function () { return { area: '', li: { cdr: _oaLiVacio(), wa: _oaLiVacio() } }; },
    pedir: function (campana) {
      return Promise.all(['flujo_li', 'cdr_li', 'whatsapp_li'].map(function (t) { return apiRequest('GET', AB_RUTA[t] + '/datos?campana=' + encodeURIComponent(campana)); }))
        .then(function (r) { r = r.map(function (x) { return (x && x.filas) || []; }); return { flujo: r[0], cdr: r[1], wa: r[2] }; });
    },
    hay: function (d) { return d.flujo.length + d.cdr.length + d.wa.length > 0; },
    meses: function (d) { return abMesesConDatos(d.flujo.concat(d.cdr, d.wa), []); },
    limpiar: function (s) { s.area = ''; s.li = { cdr: _oaLiVacio(), wa: _oaLiVacio() }; },
    cuerpo: oaLineasHtml,
    clic: function (s, d) { if (d.oaLiarea !== undefined) { s.area = d.oaLiarea; return _onSel('data-oa-liarea', s.area); } },
    cambio: function (s, t) { if (t.dataset.oaLi) { var k = t.dataset.oaLi.split('|'); s.li[k[0]][k[1]] = t.value; return _onSel('data-oa-li', t.dataset.oaLi); } },
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = { oaErroresHtml: oaErroresHtml, oaErroresAlGuardar: oaErroresAlGuardar, oaLineasHtml: oaLineasHtml, OA_LI: OA_LI };
