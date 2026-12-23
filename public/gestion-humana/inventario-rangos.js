// inventario-rangos.js — 23/12/2026 (pedido del usuario): los rangos de códigos del Inventario de sistemas y a cuál va cada
// tipo. Escrito a mano (NO lo genera el script). Lo usan el navegador (window.INV_RANGOS) y el servidor (inv-codigos.js):
// la tabla es una sola. Los rangos `reservado` se muestran, pero de ahí no se asigna ningún código.
// Pedido de Jhojan (23/12/2026): los rangos son para lo de InConexión. Un equipo alquilado (Alcom u otro proveedor) lleva el
// código que ya trae del proveedor, escrito a mano: ver `esAlquilado` y lo que sigue.
(function () {
  'use strict';
  var RANGOS = [
    { clave: 'portatiles', nombre: 'Portátiles', desde: 10001, hasta: 19999 },
    { clave: 'torres', nombre: 'Torres / todo en uno', desde: 20001, hasta: 29999 },
    { clave: 'monitores', nombre: 'Monitores', desde: 30001, hasta: 39999 },
    { clave: 'perifericos', nombre: 'Periféricos (diademas, teclados, mouse)', desde: 40001, hasta: 49999 },
    { clave: 'telefonia', nombre: 'Telefonía, impresoras y red', desde: 50001, hasta: 59999 },
    { clave: 'mobiliario', nombre: 'Mobiliario (sillas, escritorios)', desde: 60001, hasta: 69999 },
    { clave: 'administrables', nombre: 'Equipos Administrables', desde: 70001, hasta: 79999 },
    { clave: 'libre', nombre: 'Libre (reserva para nueva categoría)', desde: 80001, hasta: 89999, reservado: true },
    { clave: 'otros', nombre: 'Otros / reservado', desde: 90001, hasta: 99999, reservado: true },
  ];
  var AVISO = 0.05; // queda menos del 5 %
  // Los tipos del HTML de Edwin. Uno creado por Sistemas («Nueva tecnología») trae su rango en `rango`.
  var DE_TIPO = { portatil: 'portatiles', torre: 'torres', monitor: 'monitores', diadema: 'perifericos', teclado: 'perifericos', mouse: 'perifericos', admin: 'administrables' };
  // Los equipos administrables se guardan juntos, pero los de red van en «Telefonía, impresoras y red» (usuario, 23/12/2026).
  var DE_RED = ['switch', 'router / firewall', 'access point'];
  var LLAVES = { monitor: 'codigom', teclado: 'codigotcd', mouse: 'codigomouse', diadema: 'codigodiadema' };
  var PROPIO = /^t[a-z0-9]{1,20}$/;

  function porClave(k) { for (var i = 0; i < RANGOS.length; i++) if (RANGOS[i].clave === k) return RANGOS[i]; return null; }
  function llave(sk) { return LLAVES[sk] || 'codigo'; }
  // El rango de un tipo, o null si todavía no tiene (o si dice uno reservado: de ahí no se asigna). `sub`: el tipo de un
  // equipo administrable; los demás no lo usan.
  function rangoDe(sk, tipos, sub) {
    var k = Object.prototype.hasOwnProperty.call(DE_TIPO, sk) ? DE_TIPO[sk] : null;
    if (sk === 'admin' && DE_RED.indexOf(String(sub || '').trim().toLowerCase()) >= 0) k = 'telefonia';
    if (!k && Array.isArray(tipos)) tipos.forEach(function (t) { if (t && t.key === sk) k = t.rango; });
    var r = k ? porClave(k) : null;
    return r && !r.reservado ? r : null;
  }
  // Las secciones que son activos: las de siempre y las de los tipos propios que existen (o que tienen registros).
  function seccionesDe(D) {
    return Object.keys(DE_TIPO).concat(Object.keys(D || {}).filter(function (k) { return PROPIO.test(k) && k !== 'tipos' && k !== 'torre' && k !== 'teclado'; }));
  }
  function esCodigo(c) { return /^[1-9]\d{4}$/.test(String(c)); }
  function rangoDeCodigo(c) { if (!esCodigo(c)) return null; return RANGOS.filter(function (r) { return +c >= r.desde && +c <= r.hasta; })[0] || null; }
  function enRango(c, r) { return !!r && esCodigo(c) && +c >= r.desde && +c <= r.hasta; }
  // «Código anterior a los rangos»: uno de antes del 23/12/2026 que no es del rango de su tipo. Lo conserva siempre. Los
  // alquilados no: su código es el del proveedor.
  function esAnterior(sk, r, tipos) {
    var c = r[llave(sk)];
    return !esAlquilado(r.propiedad) && c !== undefined && c !== null && String(c).trim() !== '' && !esMarca(c) && !enRango(c, rangoDe(sk, tipos, r.tipo));
  }
  // Por qué un código escrito no sirve para ese rango, o ''.
  function motivoNo(c, r) {
    if (enRango(c, r)) return '';
    var o = rangoDeCodigo(c);
    return 'El código ' + c + (o && o.reservado ? ' es de un rango reservado' : ' no está en el rango') + ' (' + r.nombre + ': ' + r.desde + ' a ' + r.hasta + ')';
  }

  // ── Equipos alquilados ──
  function plano(v) { return String(v === undefined || v === null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  // Todo lo que no es de InConexión, igual que `esRenta` de Edwin (sin propietario es de InConexión).
  function esAlquilado(propiedad) { var p = plano(propiedad); return !!p && p !== 'inconexion'; }
  // Dos códigos escritos distinto (mayúsculas, espacios de más) son el mismo.
  function clave(c) { return plano(c).toUpperCase(); }
  function falta(propiedad) { return 'Es alquilado (' + String(propiedad).trim() + '): escribe el código que ya trae el equipo'; }
  // Por qué lo escrito no sirve como código del proveedor, o ''. «N/A», «sin código» o «000» no son un código.
  var NO_ES = /^(n[/. ]?a\.?|s[/. ]?[cn]\.?|sin( codigo)?|no( (tiene|aplica))?|ninguno|pendiente|x+|[0\W]+)$/;
  function motivoProveedor(c, propiedad) {
    var t = String(c === undefined || c === null ? '' : c).trim();
    if (!t || /por asignar/i.test(t) || NO_ES.test(plano(t))) return falta(propiedad);
    if (t.length > 40) return 'El código del proveedor es muy largo (máximo 40 caracteres)';
    if (!/^[\p{L}\p{N} ._\-/#:()+]+$/u.test(t)) return 'El código ' + t + ' tiene caracteres que no se permiten: usa letras, números, espacios y . _ - / # : ( ) +';
    return '';
  }
  // De qué equipo se habla, sin decir quién lo tiene: «Portátil LENOVO T14 (Alcom)».
  var NOMBRES = { portatil: ['Portátil', 'marcap', 'modelop'], torre: ['Torre', 'marcat', 'modelot'], monitor: ['Monitor', 'marcam', 'modelom'], teclado: ['Teclado', 'marcatcd', 'modelotcd'],
    mouse: ['Mouse', 'marcamouse', 'modelomouse'], diadema: ['Diadema', 'marcadiadema', 'modeldiadema'] };
  function nombreDe(sk, r, tipos) {
    var N = Object.prototype.hasOwnProperty.call(NOMBRES, sk) ? NOMBRES[sk] : null, t = N ? N[0] : sk === 'admin' ? r.tipo : '';
    if (!N && sk !== 'admin' && Array.isArray(tipos)) tipos.forEach(function (x) { if (x && x.key === sk) t = x.one || x.label; });
    t = String(t || 'elemento'); t = t.charAt(0).toUpperCase() + t.slice(1);
    return [t].concat([r[N ? N[1] : 'marca'], r[N ? N[2] : 'modelo']].map(function (v) { return String(v || '').trim(); }).filter(function (v) { return v && v !== 'N/A' && v !== 'PENDIENTE'; })).join(' ') +
      ' (' + (esAlquilado(r.propiedad) ? String(r.propiedad).trim() : 'InConexion') + ')';
  }

  // Lo que lleva un activo nuevo mientras el servidor le pone el código. Va también en el historial y en las actas.
  var MARCA = /Por asignar \(([\w.:-]{1,80})\)/g;
  function marca(id) { return 'Por asignar (' + id + ')'; }
  function esMarca(c) { return /^Por asignar \([\w.:-]{1,80}\)$/.test(String(c)); }
  // Cambia las marcas de un texto por su código (`json`: el texto es JSON). Las que no están en `codigos` quedan igual.
  function ponerCodigos(t, codigos, json) {
    return String(t).replace(MARCA, function (m, id) {
      if (!Object.prototype.hasOwnProperty.call(codigos, id)) return m;
      return json ? JSON.stringify(String(codigos[id])).slice(1, -1) : String(codigos[id]);
    });
  }
  function marcasDe(t) { var ids = []; String(t).replace(MARCA, function (m, id) { ids.push(id); return m; }); return ids; }

  var API = { RANGOS: RANGOS, AVISO: AVISO, DE_TIPO: DE_TIPO, porClave: porClave, llave: llave, rangoDe: rangoDe, seccionesDe: seccionesDe, esCodigo: esCodigo, rangoDeCodigo: rangoDeCodigo,
    enRango: enRango, esAnterior: esAnterior, motivoNo: motivoNo, esAlquilado: esAlquilado, clave: clave, falta: falta, motivoProveedor: motivoProveedor, nombreDe: nombreDe, marca: marca, esMarca: esMarca, ponerCodigos: ponerCodigos, marcasDe: marcasDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else window.INV_RANGOS = API;
})();
