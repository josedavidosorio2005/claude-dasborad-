// tickets-soporte-logic.js — 30/12/2026 (pedido del usuario): los pedidos de soporte a Sistemas, dentro de Tickets. Las listas (qué pasa,
// prioridades, estados), las usan el navegador y el servidor (server/tickets-soporte.js): son una sola. Lo demás es lógica pura, sin pantalla:
// textos y HTML escapado. La prioridad NO se calcula aquí: la pone el servidor.
'use strict';

var SOPORTE_PROBLEMAS = [
  { valor: 'EQUIPO', etiqueta: 'Equipo (computador)' },
  { valor: 'MONITOR', etiqueta: 'Monitor' },
  { valor: 'DIADEMA', etiqueta: 'Diadema' },
  { valor: 'TECLADO_MOUSE', etiqueta: 'Teclado o mouse' },
  { valor: 'INTERNET', etiqueta: 'Internet' },
  { valor: 'WOLKVOX', etiqueta: 'Wolkvox' },
  { valor: 'SINCO', etiqueta: 'SinCo' },
  { valor: 'OFFICE', etiqueta: 'Office o su licencia' },
  { valor: 'CLAVE', etiqueta: 'Contraseña' },
  { valor: 'CORREO', etiqueta: 'Correo' },
  { valor: 'PROGRAMA', etiqueta: 'Otro programa' },
  { valor: 'CAMBIO_EQUIPO', etiqueta: 'Cambio de equipo' },
  { valor: 'CONSULTA', etiqueta: 'Consulta o idea de mejora' },
  { valor: 'OTRO', etiqueta: 'Otro' },
];
// 31/12/2026: ya no se ofrece (quedó en Contraseña y Correo). Un pedido que la tenga, o una página abierta desde antes, sigue sirviendo.
var SOPORTE_PROBLEMAS_ANTES = [{ valor: 'CORREO_CLAVES', etiqueta: 'Correo o claves' }];
var SOPORTE_PUEDE = [
  { valor: 'SI', etiqueta: 'Sí' },
  { valor: 'A_MEDIAS', etiqueta: 'A medias' },
  { valor: 'NO', etiqueta: 'No' },
];
// En orden: así salen en la bandeja.
var SOPORTE_PRIORIDADES = [
  { valor: 'URGENTE', etiqueta: 'Urgente' },
  { valor: 'ALTA', etiqueta: 'Alta' },
  { valor: 'NORMAL', etiqueta: 'Normal' },
  { valor: 'BAJA', etiqueta: 'Baja' },
];
var SOPORTE_ESTADOS = [
  { valor: 'NUEVO', etiqueta: 'Nuevo' },
  { valor: 'EN_PROCESO', etiqueta: 'En proceso' },
  { valor: 'ESPERANDO', etiqueta: 'Esperando a la persona' },
  { valor: 'RESUELTO', etiqueta: 'Resuelto' },
  { valor: 'CERRADO', etiqueta: 'Cerrado' },
];
var SOPORTE_ABIERTOS = ['NUEVO', 'EN_PROCESO', 'ESPERANDO'];
var SOPORTE_AVISO = 'No escribas contraseñas ni datos de pacientes.';
var SOPORTE_MOTIVO_MAX = 300;
var SOPORTE_FOTO_MAX = 5 * 1024 * 1024;
var SOPORTE_FOTO_LADO = 1920; // píxeles: más grande no ayuda a ver la falla, y con internet lento sí demora

// Para comparar nombres: sin tildes, sin mayúsculas ni espacios de más.
function soporteNormal(v) {
  return String(v === null || v === undefined ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
}
function _tksEsc(v) {
  return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}
function _tksLbl(lista, v) { for (var i = 0; i < lista.length; i++) if (lista[i].valor === v) return lista[i].etiqueta; return String(v || ''); }
function soportePuedeLbl(v) { return _tksLbl(SOPORTE_PUEDE, v); }
function soporteProblemaLbl(v) { return _tksLbl(SOPORTE_PROBLEMAS.concat(SOPORTE_PROBLEMAS_ANTES), v); }
function soportePrioridadLbl(v) { return _tksLbl(SOPORTE_PRIORIDADES, v); }
function soporteEstadoLbl(v) { return _tksLbl(SOPORTE_ESTADOS, v); }

function soporteOpciones(lista, seleccion, primera) {
  return (primera === undefined ? '' : '<option value="">' + _tksEsc(primera) + '</option>') + lista.map(function (o) {
    return '<option value="' + _tksEsc(o.valor) + '"' + (o.valor === seleccion ? ' selected' : '') + '>' + _tksEsc(o.etiqueta) + '</option>';
  }).join('');
}
function soportePill(prioridad) { return '<span class="tks-pri tks-pri-' + _tksEsc(String(prioridad || '').toLowerCase()) + '">' + _tksEsc(soportePrioridadLbl(prioridad)) + '</span>'; }
var _TKS_CLASE = { NUEVO: 'nuevo', EN_PROCESO: 'revision', ESPERANDO: 'espera', RESUELTO: 'resuelto', CERRADO: 'cerrado' };
function soporteEstadoPill(estado) { return '<span class="tk-estado tk-estado-' + (_TKS_CLASE[estado] || 'nuevo') + '">' + _tksEsc(soporteEstadoLbl(estado)) + '</span>'; }

// «hace 12 min», «hace 3 h», «hace 2 días».
function soporteHace(iso, ahora) {
  var m = Math.floor(((ahora || Date.now()) - Date.parse(iso)) / 60000);
  if (!isFinite(m)) return '';
  if (m < 1) return 'ahora mismo';
  if (m < 60) return 'hace ' + m + ' min';
  var h = Math.floor(m / 60);
  if (h < 24) return 'hace ' + h + ' h';
  var d = Math.floor(h / 24);
  return 'hace ' + d + (d === 1 ? ' día' : ' días');
}

// De quién es: «Ana Ruiz» o «Ana Ruiz · lo pidió Luis Gil».
function soporteDeQuien(t) {
  var para = t.paraMi ? 'Para ti' : t.para;
  if (t.para === t.creo && t.paraMi === t.loCree) return para;
  return para + ' · lo pidió ' + (t.loCree ? 'tú' : t.creo);
}
// La marca de lo que falta por atender (Sistemas) o por ver (quien lo pidió).
function soporteMarca(t, atiende) {
  if (!atiende) return t.novedad ? '<span class="tks-marca">Con novedades</span>' : '';
  if (!t.porAtender || t.estado === 'NUEVO') return '';
  return '<span class="tks-marca">Respondió</span>';
}

function soporteListaHtml(lista, atiende, ahora) {
  if (!lista || !lista.length) return '<p class="tk-vacio">' + (atiende ? 'No hay pedidos de soporte con estos filtros.' : 'Todavía no has pedido soporte.') + '</p>';
  return '<ul class="tk-lista">' + lista.map(function (t) {
    var r = String(t.descripcion || '');
    if (r.length > 140) r = r.slice(0, 140) + '…';
    return '<li><button type="button" class="tk-item tks-item tks-item-' + _tksEsc(String(t.prioridad).toLowerCase()) + '" data-tks-id="' + _tksEsc(t.id) + '">' +
      '<span class="tk-item-cab"><span class="tk-num">#' + _tksEsc(t.id) + '</span> ' + soportePill(t.prioridad) + ' <span class="tk-tipo">' + _tksEsc(soporteProblemaLbl(t.problema)) + '</span>' +
      soporteMarca(t, atiende) + soporteEstadoPill(t.estado) + '</span>' +
      '<span class="tk-resumen">' + _tksEsc(r) + '</span>' +
      '<span class="tk-meta">' + _tksEsc(soporteDeQuien(t)) + ' · ' + _tksEsc(soporteHace(t.createdAt, ahora)) + ' · ' +
      _tksEsc(t.responsable ? (t.respMio && atiende ? 'lo tienes tú' : 'lo tiene ' + t.responsable) : 'sin responsable') +
      (t.comentarios ? ' · ' + _tksEsc(t.comentarios) + (t.comentarios === 1 ? ' comentario' : ' comentarios') : '') + (t.foto ? ' · con foto' : '') + '</span></button></li>';
  }).join('') + '</ul>';
}

// Historial: quién cambió qué y por qué. Solo lo ve Sistemas.
function soporteMovimiento(h) {
  if (h.tipo === 'CREADO') return 'Pidió el soporte · prioridad ' + soportePrioridadLbl(h.despues);
  if (h.tipo === 'ESTADO') return 'Estado: ' + soporteEstadoLbl(h.antes) + ' → ' + soporteEstadoLbl(h.despues);
  if (h.tipo === 'PRIORIDAD') return 'Prioridad: ' + soportePrioridadLbl(h.antes) + ' → ' + soportePrioridadLbl(h.despues);
  if (h.tipo === 'PROBLEMA') return 'Falla: ' + soporteProblemaLbl(h.antes) + ' → ' + soporteProblemaLbl(h.despues);
  if (h.tipo === 'RESPONSABLE') return 'Responsable: ' + (h.antes || 'nadie') + ' → ' + (h.despues || 'nadie');
  if (h.tipo === 'REABIERTO') return 'Lo reabrió: estaba ' + soporteEstadoLbl(h.antes).toLowerCase();
  if (h.tipo === 'FOTO') return 'Agregó una foto';
  return 'Comentó';
}
function soporteHistorialHtml(lista, fecha) {
  return '<ol class="tks-historial">' + (lista || []).map(function (h) {
    return '<li>' + _tksEsc(soporteMovimiento(h)) + (h.motivo ? '<span class="tks-motivo">Motivo: ' + _tksEsc(h.motivo) + '</span>' : '') +
      '<span class="tk-meta">' + _tksEsc(h.autorNombre) + ' · ' + _tksEsc(fecha(h.createdAt)) + '</span></li>';
  }).join('') + '</ol>';
}

// ── Tablero (31/12/2026) ── Solo Sistemas y el administrador. El servidor manda cuántos pedidos hubo por mes y falla, y cuántos siguen abiertos:
// [{ mes: '2026-12', problema, pedidos, pendientes }]. Aquí se suman; así las tarjetas, las columnas y las fallas siempre cuadran entre sí.
var _TKS_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function soporteMesLbl(mes, corto) {
  var n = _TKS_MESES[Number(String(mes).slice(5, 7)) - 1] || '';
  return corto ? n.slice(0, 3) : n.charAt(0).toUpperCase() + n.slice(1) + ' ' + String(mes).slice(0, 4);
}
// Los meses que se muestran: desde el primero con pedidos hasta el actual, sin saltarse ninguno.
function soporteMeses(filas, actual) {
  var ini = (filas || []).reduce(function (a, f) { return f.mes < a ? f.mes : a; }, actual), r = [];
  for (var y = Number(ini.slice(0, 4)), m = Number(ini.slice(5, 7)), k = ini; k <= actual; k = y + '-' + (m < 10 ? '0' : '') + m) {
    r.push(k);
    if (++m > 12) { m = 1; y++; }
  }
  return r;
}
// Un mes, o todos si viene vacío.
function soporteResumen(filas, mes) {
  var r = { pedidos: 0, resueltos: 0, pendientes: 0, fallas: [] }, por = {};
  (filas || []).forEach(function (f) {
    if (mes && f.mes !== mes) return;
    r.pedidos += f.pedidos; r.pendientes += f.pendientes;
    por[f.problema] = (por[f.problema] || 0) + f.pedidos;
  });
  r.resueltos = r.pedidos - r.pendientes;
  r.fallas = Object.keys(por).map(function (k) { return { falla: soporteProblemaLbl(k), n: por[k] }; })
    .sort(function (a, b) { return b.n - a.n || a.falla.localeCompare(b.falla, 'es'); });
  return r;
}
function _tksPedidos(n) { return n + (n === 1 ? ' pedido' : ' pedidos'); }
function soporteTableroHtml(filas, actual, mes) {
  if (!filas || !filas.length) return '<p class="tk-vacio">Todavía no hay pedidos de soporte.</p>';
  var meses = soporteMeses(filas, actual).map(function (k) { return { mes: k, r: soporteResumen(filas, k) }; }), r = soporteResumen(filas, mes);
  var alto = Math.max.apply(null, meses.map(function (x) { return x.r.pedidos; })), mas = r.fallas.length ? r.fallas[0].n : 0, cual = mes ? soporteMesLbl(mes) : 'todos los meses de la gráfica';
  var cifra = function (n, etiqueta, clase) { return '<div class="tks-cifra"><dt>' + (clase ? '<span class="tks-clave tks-c-' + clase + '" aria-hidden="true"></span>' : '') + etiqueta + '</dt><dd>' + n + '</dd></div>'; };
  var parte = function (n, clase) { return n ? '<span class="tks-parte tks-c-' + clase + '" data-tks-alto="' + (n / alto * 100).toFixed(2) + '"></span>' : ''; };
  return '<dl class="tks-cifras" aria-label="' + _tksEsc(cual) + '">' + cifra(r.pedidos, 'Pedidos') + cifra(r.resueltos, 'Resueltos', 'resueltos') + cifra(r.pendientes, 'Pendientes', 'pendientes') + '</dl>' +
    '<div class="tks-graficas"><section><h4 class="tk-sub">Pedidos por mes</h4>' +
    '<p class="tks-leyenda" aria-hidden="true"><span><span class="tks-clave tks-c-resueltos"></span>Resueltos</span><span><span class="tks-clave tks-c-pendientes"></span>Pendientes</span></p>' +
    '<div class="tks-meses">' + meses.map(function (x, i) {
      var texto = soporteMesLbl(x.mes) + ': ' + _tksPedidos(x.r.pedidos) + ', ' + x.r.resueltos + (x.r.resueltos === 1 ? ' resuelto y ' : ' resueltos y ') + x.r.pendientes + (x.r.pendientes === 1 ? ' pendiente' : ' pendientes');
      return '<button type="button" class="tks-mes" data-tks-mes="' + x.mes + '" aria-pressed="' + (x.mes === mes) + '" aria-label="' + _tksEsc(texto) + '" title="' + _tksEsc(texto) + '">' +
        '<span class="tks-col"><span class="tks-n">' + x.r.pedidos + '</span>' + parte(x.r.pendientes, 'pendientes') + parte(x.r.resueltos, 'resueltos') + '</span>' +
        '<span class="tks-mes-lbl">' + soporteMesLbl(x.mes, true) + '<br>' + (i === 0 || x.mes.slice(5) === '01' ? x.mes.slice(0, 4) : '&nbsp;') + '</span></button>';
    }).join('') + '</div></section>' +
    '<section><h4 class="tk-sub">Fallas más comunes · ' + _tksEsc(mes ? soporteMesLbl(mes) : 'todos los meses') + '</h4>' +
    (r.fallas.length ? '<ol class="tks-fallas">' + r.fallas.map(function (f) {
      var pct = Math.round(f.n / r.pedidos * 100) + ' %';
      return '<li title="' + _tksEsc(f.falla + ': ' + _tksPedidos(f.n) + ' de ' + r.pedidos) + '"><span class="tks-falla">' + _tksEsc(f.falla) + '</span>' +
        '<span aria-hidden="true"><span class="tks-barra-n" data-tks-ancho="' + (f.n / mas * 100).toFixed(2) + '"></span></span><span class="tks-n">' + f.n + '</span><span class="tks-pct">' + pct + '</span></li>';
    }).join('') + '</ol>' : '<p class="tk-vacio">Ese mes no hubo pedidos.</p>') + '</section></div>' +
    '<details class="tks-historial-caja"><summary>Ver los meses en una tabla</summary><div class="tks-tabla-caja"><table class="tks-tabla"><thead><tr><th scope="col">Mes</th><th scope="col">Pedidos</th><th scope="col">Resueltos</th><th scope="col">Pendientes</th></tr></thead><tbody>' +
    meses.slice().reverse().map(function (x) { return '<tr><th scope="row">' + _tksEsc(soporteMesLbl(x.mes)) + '</th><td>' + x.r.pedidos + '</td><td>' + x.r.resueltos + '</td><td>' + x.r.pendientes + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
}

// La foto, ya achicada: el servidor vuelve a mirar el tipo (en el contenido) y el tamaño.
function soporteFotoError(f) {
  if (!f || !(Number(f.size) > 0)) return 'La foto está vacía';
  if (!/^image\/(jpeg|png|webp)$/.test(f.type || '')) return 'La foto debe ser JPG, PNG o WEBP';
  return Number(f.size) > SOPORTE_FOTO_MAX ? 'La foto pesa más de 5 MB' : '';
}
// Las medidas finales: el lado más largo, máximo SOPORTE_FOTO_LADO.
function soporteFotoMedidas(ancho, alto) {
  var e = Math.min(1, SOPORTE_FOTO_LADO / Math.max(ancho, alto));
  return { ancho: Math.max(1, Math.round(ancho * e)), alto: Math.max(1, Math.round(alto * e)) };
}

// Los textos de la campana: solo cantidades.
function soporteTextoBandeja(n) { return n === 1 ? '1 pedido de soporte por atender' : n + ' pedidos de soporte por atender'; }
function soporteTextoMios(n) { return n === 1 ? '1 pedido de soporte con novedades' : n + ' pedidos de soporte con novedades'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SOPORTE_PROBLEMAS: SOPORTE_PROBLEMAS, SOPORTE_PROBLEMAS_ANTES: SOPORTE_PROBLEMAS_ANTES, SOPORTE_PUEDE: SOPORTE_PUEDE, SOPORTE_PRIORIDADES: SOPORTE_PRIORIDADES, SOPORTE_ESTADOS: SOPORTE_ESTADOS, SOPORTE_ABIERTOS: SOPORTE_ABIERTOS,
    SOPORTE_AVISO: SOPORTE_AVISO, SOPORTE_MOTIVO_MAX: SOPORTE_MOTIVO_MAX, SOPORTE_FOTO_MAX: SOPORTE_FOTO_MAX, SOPORTE_FOTO_LADO: SOPORTE_FOTO_LADO,
    soporteFotoError: soporteFotoError, soporteFotoMedidas: soporteFotoMedidas,
    soporteNormal: soporteNormal, soportePuedeLbl: soportePuedeLbl, soporteProblemaLbl: soporteProblemaLbl, soportePrioridadLbl: soportePrioridadLbl, soporteEstadoLbl: soporteEstadoLbl,
    soporteOpciones: soporteOpciones, soporteHace: soporteHace, soporteDeQuien: soporteDeQuien, soporteMarca: soporteMarca, soporteListaHtml: soporteListaHtml,
    soporteMovimiento: soporteMovimiento, soporteHistorialHtml: soporteHistorialHtml, soporteTextoBandeja: soporteTextoBandeja, soporteTextoMios: soporteTextoMios,
    soporteMesLbl: soporteMesLbl, soporteMeses: soporteMeses, soporteResumen: soporteResumen, soporteTableroHtml: soporteTableroHtml,
  };
}
