// gd-menu-lateral.js — Fase 348, punto G (reunion con Edwin del 12/11; aprobado por el usuario el 13/11). Menu lateral
// izquierdo plegable para los dashboards de cliente, como el de Televentas SURA: desde 901 px las
// pestañas pasan a una columna a la izquierda (pegada bajo el encabezado, con «MENÚ», icono y
// 44 px por opcion) y un boton la pliega para dar todo el ancho al tablero. En 900 px o menos se
// quedan las pestañas de siempre arriba.
//
// SOLO para los clientes de GD_MENU_LATERAL_CLIENTES. Fase 349 (13/11, pedido del usuario): ademas
// de Mobilize, Clinica Aurora y Hospital La Maria. Fase 350 (13/11, excepcion al congelamiento de
// ORLANT aprobada por el usuario, solo navegacion): tambien ORLANT. SURA no (Televentas ya tiene su
// menu). El menu se arma con las pestañas que ya se dibujaron para quien mira: mismas pestañas,
// mismo orden y mismos permisos. «Gestión líneas internas» no es pestaña (boton aparte, #gd-li-btn).
var GD_MENU_LATERAL_CLIENTES = ['MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'ORLANT']; // Fase 354: + las 2 sedes de HLM

// Logica pura: icono de cada pestaña segun su nombre (los del sprite img/iconos/lucide.svg). Gana
// la PRIMERA que coincida. Fase 349: Errores, Inasistencia y Total tráfico con icono propio, y
// «salida» antes de «WhatsApp» (Aurora: «Llamadas y WhatsApp de salida»). Fase 350: «Efectividad de
// Citas» (ORLANT) con icono propio, distinto del de Agendamiento. Mobilize, Aurora y HLM quedan igual.
var GD_MENU_ICONOS = [
  [/\bSTA\b|ordenamiento/i, 'i-punto'], // el de siempre de la STA, también con «Inasistencia» en su nombre (ORLANT, 22/12)
  [/equidad/i, 'i-users'], // Equidad profesionales (ORLANT, 24/11)
  [/efectividad/i, 'i-trending-up'],
  [/calidad/i, 'i-circle-check'],
  [/error/i, 'i-triangle-alert'],
  [/inasist/i, 'i-ban'],
  [/total/i, 'i-gauge'],
  [/unicas|únicas|salida/i, 'i-contact'],
  [/encuesta|whatsapp/i, 'i-message-circle'],
  [/tipific/i, 'i-layout-dashboard'],
  [/hora/i, 'i-chart-column'],
  [/llamada|flujo|tr[aá]fico/i, 'i-phone'],
  [/agend|cita/i, 'i-target'],
];
function gdMenuIcono(label) {
  var t = String(label || '');
  for (var i = 0; i < GD_MENU_ICONOS.length; i++) if (GD_MENU_ICONOS[i][0].test(t)) return GD_MENU_ICONOS[i][1];
  return 'i-punto';
}
function gdMenuLateralActivo(cliente) { return GD_MENU_LATERAL_CLIENTES.indexOf(String(cliente || '').toUpperCase()) !== -1; }

var GD_MENU_CLAVE_PLEGADO = 'gd-menu-plegado';
function _gdMenuPlegadoGuardado() { try { return localStorage.getItem(GD_MENU_CLAVE_PLEGADO) === '1'; } catch (e) { return false; } }
function _gdMenuGuardarPlegado(v) { try { localStorage.setItem(GD_MENU_CLAVE_PLEGADO, v ? '1' : '0'); } catch (e) { /* sin almacenamiento: no se recuerda */ } }

// Se llama despues de dibujar las pestañas (renderGenericTabs).
function gdMenuLateralAplicar(cliente) {
  var modal = document.getElementById('gd-modal');
  var tabs = document.getElementById('gd-tabs');
  if (!modal || !tabs) return;
  var activo = gdMenuLateralActivo(cliente);
  modal.classList.toggle('gd-menu-lateral', activo);
  var tog = document.getElementById('gd-menu-tog');
  if (!activo) {
    modal.classList.remove('gd-menu-plegado');
    if (tog) tog.remove();
    return;
  }
  tabs.setAttribute('aria-label', 'Menú del tablero');
  Array.prototype.forEach.call(tabs.querySelectorAll('button[data-gdtab]'), function (b) {
    if (b.querySelector('svg.icono')) return;
    var txt = b.textContent;
    b.innerHTML = '<svg class="icono gd-menu-ico" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#' + gdMenuIcono(txt) + '"></use></svg><span class="gd-menu-txt">' + esc(txt) + '</span>';
  });
  if (!tog) {
    tog = document.createElement('button');
    tog.type = 'button';
    tog.id = 'gd-menu-tog';
    tog.className = 'gd-menu-tog';
    tog.setAttribute('aria-controls', 'gd-tabs');
    tog.addEventListener('click', function () { gdMenuLateralPlegar(!modal.classList.contains('gd-menu-plegado')); });
    modal.insertBefore(tog, tabs);
  }
  gdMenuLateralPlegar(_gdMenuPlegadoGuardado(), true);
}
function gdMenuLateralPlegar(plegar, sinGuardar) {
  var modal = document.getElementById('gd-modal');
  var tog = document.getElementById('gd-menu-tog');
  if (!modal) return;
  modal.classList.toggle('gd-menu-plegado', !!plegar);
  if (tog) {
    tog.setAttribute('aria-expanded', plegar ? 'false' : 'true');
    tog.setAttribute('aria-label', plegar ? 'Mostrar el menú' : 'Ocultar el menú');
    tog.innerHTML = plegar ? '<span aria-hidden="true">»</span> <span class="gd-menu-tog-txt">Menú</span>' : '<span aria-hidden="true">«</span>';
  }
  if (!sinGuardar) _gdMenuGuardarPlegado(!!plegar);
  // Las graficas toman el ancho nuevo.
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);
}

// Fase 351 (pedido del usuario): las graficas que deciden su forma por el ANCHO de su contenedor
// (las tortas de Tipificación y de «Gestión líneas internas»: cuantas porciones y si la leyenda va
// abajo; las barras de líneas internas: tamaño y giro de los numeros) calculan sus cortes con el
// ancho que tendria el contenedor SIN la columna del menu, abierta o plegada. Asi se ven igual que
// antes del menu. Logica pura: el contenedor ocupa la misma fraccion del panel con o sin menu.
function gdAnchoEquivalente(ancho, anchoPanel, anchoMenu) {
  var w = Number(ancho) || 0, p = Number(anchoPanel) || 0, m = Number(anchoMenu) || 0;
  if (w <= 0 || p <= 0 || m <= 0) return w;
  return Math.round(w * (p + m) / p);
}
// Con el DOM: el ancho del contenedor `el` como si no estuviera el menu. Sin menu (otros clientes,
// o 900 px o menos, donde quedan las pestañas de siempre) devuelve su ancho tal cual.
function gdAnchoSinMenu(el) {
  var w = (el && el.clientWidth) || 0;
  var modal = typeof document !== 'undefined' ? document.getElementById('gd-modal') : null;
  var panels = typeof document !== 'undefined' ? document.getElementById('gd-panels') : null;
  if (!w || !modal || !panels || !modal.classList.contains('gd-menu-lateral') || !panels.contains(el)) return w;
  var cs = getComputedStyle(modal);
  if (cs.display !== 'grid') return w;
  var menu = panels.getBoundingClientRect().left - modal.getBoundingClientRect().left - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.borderLeftWidth) || 0);
  return gdAnchoEquivalente(w, panels.clientWidth, menu);
}

// 22/12/2026 (revisión visual): en el teléfono se veían 2 de 10 pestañas sin ninguna pista de que hay más. Si la fila no cabe,
// a la derecha queda fijo un botón con cuántas faltan («8 más ›») que la corre; al volver hacia el principio, una sombra a la
// izquierda dice que quedaron otras atrás. Vale para todos los tableros y todos los anchos; si caben todas, no sale nada. El
// botón es solo una ayuda para el dedo y el mouse: con teclado y lector de pantalla las pestañas ya se recorren todas.
// Lógica pura: cuántas quedan por fuera a cada lado. pestanas = [{ izq, der }] en px; la vista va de `izq` a `der`.
function gdPestanasFuera(pestanas, izq, der) {
  var f = { izq: 0, der: 0 };
  (pestanas || []).forEach(function (p) { if (p.der > der + 2) f.der++; else if (p.izq < izq - 2) f.izq++; });
  return f;
}
var _gdPestanasOyendo = false, _gdPestanasPend = false;
function _gdPestanasLista(tabs) {
  return Array.prototype.filter.call(tabs.querySelectorAll('.atab'), function (b) { return b.offsetParent !== null; });
}
function gdPestanasMas() {
  var tabs = document.getElementById('gd-tabs');
  if (!tabs || !tabs.getBoundingClientRect) return;
  var boton = tabs.querySelector('.gd-tabs-mas');
  if (!boton) {
    boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'gd-tabs-mas';
    boton.tabIndex = -1;
    boton.setAttribute('aria-hidden', 'true');
    boton.addEventListener('click', function () {
      var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      tabs.scrollBy({ left: Math.round(tabs.clientWidth * 0.7), behavior: quieto ? 'auto' : 'smooth' });
    });
    tabs.insertAdjacentElement('beforeend', boton); // después de las pestañas, que no se mueven
  }
  if (!_gdPestanasOyendo) {
    _gdPestanasOyendo = true;
    tabs.addEventListener('scroll', _gdPestanasProgramar, { passive: true });
    window.addEventListener('resize', _gdPestanasProgramar);
  }
  // Primero sin el botón: su propio ancho no puede ser la causa de que la fila no quepa.
  boton.hidden = true;
  tabs.classList.remove('gd-tabs-larga');
  var cabe = tabs.scrollWidth <= tabs.clientWidth + 2;
  tabs.classList.toggle('gd-tabs-larga', !cabe);
  tabs.classList.toggle('gd-tabs-hay-izq', !cabe && tabs.scrollLeft > 4);
  if (cabe) return;
  boton.hidden = false;
  _gdPestanasContar();
}
function _gdPestanasContar() {
  var tabs = document.getElementById('gd-tabs'), boton = tabs && tabs.querySelector('.gd-tabs-mas');
  if (!boton || boton.hidden) return;
  var c = tabs.getBoundingClientRect();
  var fuera = gdPestanasFuera(_gdPestanasLista(tabs).map(function (b) { var r = b.getBoundingClientRect(); return { izq: r.left, der: r.right }; }), c.left, c.right);
  // Lo que tapa el propio botón también falta por ver.
  if (fuera.der) {
    var limite = boton.getBoundingClientRect().left;
    fuera = gdPestanasFuera(_gdPestanasLista(tabs).map(function (b) { var r = b.getBoundingClientRect(); return { izq: r.left, der: r.left + r.width / 2 }; }), c.left, limite);
  }
  boton.classList.toggle('gd-tabs-mas-fin', !fuera.der);
  var texto = fuera.der ? fuera.der + ' más ›' : '';
  if (boton.textContent !== texto) boton.textContent = texto;
  tabs.classList.toggle('gd-tabs-hay-izq', tabs.scrollLeft > 4);
}
function _gdPestanasProgramar(e) {
  if (_gdPestanasPend) return;
  _gdPestanasPend = true;
  var f = e && e.type === 'resize' ? gdPestanasMas : _gdPestanasContar;
  (window.requestAnimationFrame || setTimeout)(function () { _gdPestanasPend = false; f(); });
}
// La pestaña abierta queda siempre a la vista (se llama al cambiar de pestaña). Solo corre la fila, nunca la página.
function gdPestanaALaVista() {
  var tabs = document.getElementById('gd-tabs'), b = tabs && tabs.querySelector('.atab-active');
  if (!b || !b.getBoundingClientRect || tabs.scrollWidth <= tabs.clientWidth + 2) return;
  var r = b.getBoundingClientRect(), c = tabs.getBoundingClientRect();
  tabs.scrollLeft += Math.round(r.left - c.left - (c.width - r.width) / 2);
  _gdPestanasContar();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { GD_MENU_LATERAL_CLIENTES: GD_MENU_LATERAL_CLIENTES, gdMenuIcono: gdMenuIcono, gdMenuLateralActivo: gdMenuLateralActivo, gdAnchoEquivalente: gdAnchoEquivalente, gdPestanasFuera: gdPestanasFuera };
}
