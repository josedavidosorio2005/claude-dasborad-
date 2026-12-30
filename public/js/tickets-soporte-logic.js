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
  { valor: 'CORREO_CLAVES', etiqueta: 'Correo o claves' },
  { valor: 'PROGRAMA', etiqueta: 'Programa' },
  { valor: 'CAMBIO_EQUIPO', etiqueta: 'Cambio de equipo' },
  { valor: 'CONSULTA', etiqueta: 'Consulta o idea de mejora' },
  { valor: 'OTRO', etiqueta: 'Otro' },
];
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
function soporteProblemaLbl(v) { return _tksLbl(SOPORTE_PROBLEMAS, v); }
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
    SOPORTE_PROBLEMAS: SOPORTE_PROBLEMAS, SOPORTE_PUEDE: SOPORTE_PUEDE, SOPORTE_PRIORIDADES: SOPORTE_PRIORIDADES, SOPORTE_ESTADOS: SOPORTE_ESTADOS, SOPORTE_ABIERTOS: SOPORTE_ABIERTOS,
    SOPORTE_AVISO: SOPORTE_AVISO, SOPORTE_MOTIVO_MAX: SOPORTE_MOTIVO_MAX, SOPORTE_FOTO_MAX: SOPORTE_FOTO_MAX, SOPORTE_FOTO_LADO: SOPORTE_FOTO_LADO,
    soporteFotoError: soporteFotoError, soporteFotoMedidas: soporteFotoMedidas,
    soporteNormal: soporteNormal, soportePuedeLbl: soportePuedeLbl, soporteProblemaLbl: soporteProblemaLbl, soportePrioridadLbl: soportePrioridadLbl, soporteEstadoLbl: soporteEstadoLbl,
    soporteOpciones: soporteOpciones, soporteHace: soporteHace, soporteDeQuien: soporteDeQuien, soporteMarca: soporteMarca, soporteListaHtml: soporteListaHtml,
    soporteMovimiento: soporteMovimiento, soporteHistorialHtml: soporteHistorialHtml, soporteTextoBandeja: soporteTextoBandeja, soporteTextoMios: soporteTextoMios,
  };
}
