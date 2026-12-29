// orlant-nuevo-logic.js — «ORLANT nuevo» (10/12/2026): los cálculos del tablero de Edwin
// (Plataforma_Llamadas_Orlant.html) sobre los datos reales de /api/orlant/nuevo/datos. Sin DOM: lo
// usan orlant-nuevo.js (navegador) y las pruebas (Node).
//
// Diferencias con el HTML, decididas por el usuario el 10/12/2026 (se cambian si Edwin dice otra cosa):
//  - TMO: el AHT del Flujo, que en ORLANT sale del CDR (entrada = `inbound` + «otro»).
//  - Talk promedio: CDR de entrada = `inbound` + «otro» (el HTML cuenta solo `inbound`).
//  - Ocupación: la de la plataforma (Σ ocupado ÷ Σ base de agent_1, fórmula de Wolkvox), aprobada por Edwin el 03/12.
//  - Domingos y festivos: se muestran tal como llegan (el HTML los quita).
//  - Un dato que no llegó (NS, ASA, AHT de un día) no cuenta como 0: el promedio se pondera solo con los días que lo traen.
//  - WhatsApp (fase 2): la ocupación es la de la plataforma (decisión del 07/12/2026) y el TMO sale del tramo de cada chat
//    con el asesor que ya guarda esa ocupación (TIME_ON_AGENT de chat_1), con la cola de su tipificación.
//  - Agendas (fase 3): asesor y línea los mismos de la pestaña Agendas (base cruda: usuario y código de entidad; formato
//    anterior: los del archivo), sin «Particular». Inasistencia: la base es mensual y sin línea (un día o un rango toman el mes completo).
//  - Calidad (fase 4): el HTML de llamadas no la trae; es la pestaña Calidad de ORLANT (los monitoreos de la plataforma).
'use strict';

// ── La ficha de cada campaña (21/12/2026, docs/plan-campanas-api.md §6): lo que cambia de un tablero a otro ──
// El tablero es uno solo; una campaña nueva es una ficha aquí y otra en server/tablero-campanas.js (qué skills y colas
// cuentan). Lo que una ficha no trae no se inventa: sin meta, la tarjeta no dice «Cumple»; sin grupos, no hay botones
// rápidos; una sección que no está en `secciones` no aparece.
// `basico` (pedido del usuario, 21/12/2026: Infondo y Clínica Bivett): solo llamadas de entrada, con los indicadores de
// Hospital La María en 7 tarjetas y la tabla por día o por mes. Sin WhatsApp, salida ni «Ver más». Se abre directo desde la
// tarjeta de la campaña. Sin logo se ve el nombre. Metas en null: «Meta sin definir» hasta que Edwin las dé.
// `fechasLibres` (28/12/2026): en los filtros manda lo último que se elige. Una fecha de otro mes abre el Mes, y elegir un mes o un día quita Desde y Hasta;
// así un rango nunca se cruza con lo que ya estaba elegido. Con datos de varios años, «Año» trae «Todos». Hospital La María no la lleva: está en pausa.
var ON_CAMPANAS = {
  ORLANT: {
    nombre: 'ORLANT', // en los textos
    logo: { src: 'img/clientes/orlant-logo.png', src2: 'img/clientes/orlant-logo@2x.png', alt: 'Orlant', ancho: 92, alto: 28, altoMovil: 22 },
    ruta: '/orlant/nuevo', // + /datos, /simultaneos y /calidad
    fechasLibres: true,
    secciones: ['inbound', 'servicio', 'outbound', 'agendas', 'calidad', 'proactivas', 'equidad'],
    // Nivel de servicio 20 s (mínimo), abandono (máximo) y ocupación (franja), en %.
    metas: { n20: 80, pb: 5, ocuMin: 75, ocuMax: 85 },
    // Líneas de entrada, en el orden en que se reconocen por el nombre del skill. orden: el de la pantalla; serie: su color;
    // agenda: la línea de las citas a la que pertenece (las agendas solo distinguen 3P y General).
    lineas: [
      { k: '3P', nombre: 'Línea 3P', orden: 1, serie: 0, agenda: '3P' },
      { k: 'REGIMEN', nombre: 'Regímenes Especiales', orden: 3, serie: 3, agenda: 'GENERAL' },
      { k: 'GENERAL', nombre: 'Línea General', orden: 2, serie: 1, agenda: 'GENERAL' },
    ],
    // Botones rápidos además de «Todas»: Línea 3P y Línea General (= General + Regímenes Especiales, como el HTML).
    grupos: [
      { k: '3p', nombre: 'Línea 3P', detalle: 'Call Inbound Orlant 3P', lineas: ['3P'] },
      { k: 'gen', nombre: 'Línea General', detalle: 'General + Regímenes Especiales', lineas: ['GENERAL', 'REGIMEN'] },
    ],
    // Líneas de agenda (como el HTML: 3P y General; Régimen Especiales va con General).
    agenda: [{ k: '3P', n: '3P' }, { k: 'GENERAL', n: 'General' }],
    // Colas de WhatsApp (fase 2) en su orden fijo, con su nombre en pantalla como el HTML.
    colas: [
      { k: 'WHATSAPP ORLANT 3P', nombre: 'WhatsApp 3P' }, { k: 'WHATSAPP ORLANT GENERAL', nombre: 'WhatsApp General' },
      { k: 'WHATSAPP AUDIFONOS', nombre: 'WhatsApp Audífonos' }, { k: 'WHATSAPP FONOAUDIOLOGIA', nombre: 'WhatsApp Fonoaudiología' },
      { k: 'WHATSAPP FONIATRIA', nombre: 'WhatsApp Foniatría' }, { k: 'CONFIRMACIONES', nombre: 'Confirmaciones' },
      { k: 'WHATSAPP PARTICULARES 3P', nombre: 'Particulares 3P', orden: 0.5 }, // 29/12/2026 (Edwin): en la lista, al lado de 3P; los colores de las demás no cambian
    ],
    // Botones rápidos de WhatsApp (29/12/2026, Edwin): Particulares suma en 3P igual que Regímenes Especiales en General. Cada cola sigue sola en la lista.
    gruposWa: [{ k: '3p', nombre: 'WhatsApp 3P', detalle: '3P + Particulares 3P', colas: ['WHATSAPP ORLANT 3P', 'WHATSAPP PARTICULARES 3P'] }],
  },
  // 28/12/2026 (reunión con Edwin): `detalleTarjeta`: la tabla «Detalle por día» es una tarjeta más. `tipcdr`: la Tipificación de sus llamadas, la entrada
  // y la salida por separado (orlant-nuevo-basico.js). `comun`: Exportar, «Ver datos», la variación contra el mes anterior y el aviso de mes parcial
  // (orlant-nuevo-comun.js), sin las cuentas ni las metas de `comoSiempre`: sus cifras no cambian.
  INFONDO: Object.assign(_onFichaBasica('Infondo', '/infondo/nuevo'), {
    logo: { src: 'img/clientes/infondo-logo.png', src2: 'img/clientes/infondo-logo@2x.png', alt: 'Infondo', ancho: 140, alto: 28, altoMovil: 20 }, // 29/12/2026
    secciones: ['inbound', 'tipcdr', 'calidad'], detalleTarjeta: true, fechasLibres: true, comun: true }),
  'CLINICA BIVETT': Object.assign(_onFichaBasica('Clínica Bivett', '/bivett/nuevo'), { secciones: ['inbound', 'tipcdr', 'calidad'], detalleTarjeta: true, fechasLibres: true, comun: true }),
  // Piloto (22/12/2026, docs/plan-aurora-nuevo.md): por partes; desde el 23/12 tiene todo su tablero de siempre. Solo el administrador (lo decide el servidor).
  // `comoSiempre`: las fórmulas y las metas de su tablero de siempre (trafico-logic.js y la tabla de Umbrales, con sus 3 colores).
  'CLINICA AURORA': Object.assign(_onFichaBasica('Clínica Aurora', '/aurora/nuevo'), {
    logo: { src: 'img/clientes/aurora-logo.png', src2: 'img/clientes/aurora-logo@2x.png', alt: 'Clínica Aurora', ancho: 95, alto: 28, altoMovil: 22 },
    secciones: ['inbound', 'outbound', 'ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'calidad', 'errores', 'lineasint'], soloAdmin: true, comoSiempre: true,
    fechasLibres: true,
    // 28/12/2026 (revisión de sus filtros): las metas se piden al abrir, y la salida por mes trae solo los meses elegidos.
    filtrosDeSiempre: true,
    whatsapp: true, // Tráfico Inbound con el canal WhatsApp: las tres colas de su Tráfico
    salidaMensual: true, // Tráfico Outbound por mes, con las dos cantidades juntas (no hay detalle por día)
    // 29/12/2026: sus tarjetas dicen qué cuentan. Lo que suma el WhatsApp de salida, por su código en Wolkvox, y las gráficas no comparan el mes en curso.
    salidaPartes: [['0', 'Código 0 (la salida en Wolkvox)'], ['4062', 'Confirmaciones (4062)'], ['4063', 'Recordaciones 3 días (4063)']],
    sentidoPrimero: true, // Tipificación (28/12/2026, pedido de Edwin): «Entrada o salida» va de primero y la lista de skills la sigue
    colas: [{ k: 'WHATSAPP', nombre: 'WhatsApp' }, { k: 'CONFIRMACIONES WHATSAPP', nombre: 'Confirmaciones WhatsApp' }, { k: 'RECORDACIONES 3 DIAS', nombre: 'Recordaciones 3 días' }],
  }),
};
// Hospital La María (23/12/2026, docs/plan-hlm-nuevo.md): una ficha por sede; el padre no lleva. `titulo` y `sede`: lo que dice el encabezado, con
// «Cambiar sede». `pendiente`: lo que falta definir en cada parte; se dice solo mientras no haya datos, y nunca se inventa la regla.
function _onFichaSedeHlm(sede, ruta) {
  return Object.assign(_onFichaBasica('Hospital La María, ' + sede, ruta), {
    titulo: 'Hospital La María', sede: sede, padre: 'HOSPITAL LA MARIA',
    secciones: ['inbound', 'outbound', 'ttrafico', 'tipif', 'calidad'], soloAdmin: true, comoSiempre: true, whatsapp: true, salidaMensual: true,
    lineas: [{ k: '', orden: 1, serie: 0 }], // cualquier skill de su Flujo, con su nombre tal cual (como en el tablero de siempre)
    pendiente: {
      wpp: 'Falta definir qué colas de WhatsApp son de esta sede. Hasta entonces no se muestra ninguna cifra.',
      salida: 'Las llamadas y los chats de salida llegan sin la sede. Falta definir cómo se sabe de qué sede es cada uno. Hasta entonces no se muestra ninguna cifra.',
    },
  });
}
ON_CAMPANAS['HOSPITAL LA MARIA - CASTILLA'] = _onFichaSedeHlm('Sede Castilla', '/hlm-castilla/nuevo');
ON_CAMPANAS['HOSPITAL LA MARIA - SEDE 33'] = _onFichaSedeHlm('Sede 33', '/hlm-sede33/nuevo');
// MOBILIZE (24/12/2026, docs/plan-mobilize-nuevo.md), partes 1 a 3: llamadas de entrada con Eficacia y Solución en primer contacto, Llamadas únicas,
// Tráfico Outbound (`salidas`), Flujo por hora (`horas`), Tipificación (`tipllam`), Encuesta (`encuesta`) y Calidad. No tiene WhatsApp.
// `soloTitulos`: sus tarjetas llevan solo la cifra y el título, como las pidió Edwin en noviembre, con el color de su meta; la meta se lee al abrir la
// tarjeta. `eficacia` y `fcrBase`: las dos tarjetas propias (orlant-nuevo-mobilize.js). `textos`: como dice su tablero de siempre.
ON_CAMPANAS.MOBILIZE = Object.assign(_onFichaBasica('Mobilize', '/mobilize/nuevo'), {
  logo: { src: 'img/clientes/mobilize-logo.png', src2: 'img/clientes/mobilize-logo@2x.png', alt: 'Mobilize', ancho: 140, alto: 25, altoMovil: 20 },
  secciones: ['inbound', 'unicas', 'salidas', 'horas', 'tipllam', 'encuesta', 'calidad'], soloAdmin: true, comoSiempre: true, soloTitulos: true, eficacia: true, fcrBase: 'empezaron',
  fechasLibres: true,
  lineas: [{ k: 'SAC', nombre: 'SAC', orden: 1, serie: 0 }, { k: 'KEY ACCOUNT', nombre: 'Key Account', orden: 2, serie: 1 }],
  textos: { rec: 'Llamadas ingresadas', ent: 'Ingresadas', atencion: 'Contestadas / ingresadas', col: 'Llamadas ingresadas', filtro: 'Tipo de línea' },
});
Object.keys(ON_CAMPANAS).filter(function (c) { return ON_CAMPANAS[c].comoSiempre; }).forEach(function (c) {
  Object.defineProperty(ON_CAMPANAS[c], 'metas', { enumerable: true, get: function () { return _onMetasDeSiempre(c); } });
});
// Las metas de la pantalla «Umbrales», las mismas que ya leyó el tablero de siempre (dashboard-generic.js). Cerca: hasta dónde va el amarillo.
function _onMetasDeSiempre(campana) {
  var de = function (metrica, k) { var u = typeof _gdUmbralPara === 'function' ? _gdUmbralPara(metrica, campana) : null; return u && u[k] != null ? Number(u[k]) : null; };
  return { n20: de('service_level', 'verde'), n20Cerca: de('service_level', 'amarillo'), pb: de('tasa_abandono', 'verde'), pbCerca: de('tasa_abandono', 'amarillo') };
}
function _onFichaBasica(nombre, ruta) {
  return {
    nombre: nombre, logo: null, ruta: ruta, basico: true, secciones: ['inbound', 'calidad'], metas: { n20: null, pb: null },
    lineas: [{ k: 'LINEA DE ENTRADA', nombre: 'Línea de entrada', orden: 1, serie: 0 }], grupos: [], agenda: [], colas: [],
  };
}
var _onCampana = 'ORLANT';
function onTieneTablero(campana) { return Object.prototype.hasOwnProperty.call(ON_CAMPANAS, campana); }
function onCampanaActual() { return _onCampana; }
function onFicha() { return ON_CAMPANAS[_onCampana]; } // la de la campaña abierta
// Cambia de campaña; true si de verdad cambió.
function onUsarCampana(campana) {
  if (!onTieneTablero(campana)) throw new Error('Esta campaña no tiene el tablero nuevo');
  var cambio = campana !== _onCampana;
  _onCampana = campana;
  return cambio;
}
// Textos de las metas: «80 %», «75–85 %».
function onMetaOcu() { var m = onFicha().metas; return m.ocuMin == null || m.ocuMax == null ? null : m.ocuMin + '–' + m.ocuMax + ' %'; }

// Las líneas de entrada (por el nombre del skill) y su nombre en pantalla.
function onLineaFicha(k) { return onFicha().lineas.filter(function (x) { return x.k === k; })[0] || null; }
function onLineaDeSkill(s) {
  var n = String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  var l = onFicha().lineas.filter(function (x) { return n.indexOf(x.k) !== -1; })[0];
  return l ? l.k : null;
}
function onNombreSkill(s) { var l = onLineaFicha(onLineaDeSkill(s)); return (l && l.nombre) || String(s); }
function _onOrdenLinea(s) { var l = onLineaFicha(onLineaDeSkill(s)); return l ? l.orden : 9; }
function onOrdenSkills(lista) {
  return lista.slice().sort(function (a, b) { return _onOrdenLinea(a) - _onOrdenLinea(b) || String(a).localeCompare(String(b)); });
}
// Botones rápidos: Todas y los grupos de la ficha.
function onGrupos(canal) { return (canal === 'wpp' ? onFicha().gruposWa : onFicha().grupos) || []; }
function onSkillsDeGrupo(grupo, skills, canal) {
  var g = onGrupos(canal).filter(function (x) { return x.k === grupo; })[0];
  if (g && g.colas) return skills.filter(function (s) { return g.colas.indexOf(_onNorm(s)) !== -1; });
  return g ? skills.filter(function (s) { return g.lineas.indexOf(onLineaDeSkill(s)) !== -1; }) : skills.slice();
}
function onGrupoActivo(sel, skills, canal) {
  var igual = function (a) { return a.length === sel.length && a.every(function (x) { return sel.indexOf(x) !== -1; }); };
  if (igual(skills)) return 'all';
  var g = onGrupos(canal).filter(function (x) { return igual(onSkillsDeGrupo(x.k, skills, canal)); })[0];
  return g ? g.k : null;
}
// Líneas de agenda que tocan los skills elegidos.
function onLineasAgenda(sel) {
  var o = {};
  sel.forEach(function (s) { var l = onLineaFicha(onLineaDeSkill(s)); if (l) o[l.agenda] = true; });
  return o;
}

// Colas de WhatsApp (fase 2): nombre en pantalla y orden de la ficha, y cuáles son de entrada (sin Confirmaciones).
function _onNorm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
function onLugarCola(s) { var n = _onNorm(s); return onFicha().colas.map(function (c) { return c.k; }).indexOf(n); } // -1: no está en la ficha
// Una cola sin nombre fijo sale con mayúscula inicial en cada palabra; «WhatsApp» siempre así (11/12/2026: «Whatsapp
// Pautas» → «WhatsApp Pautas»). Solo cambia lo que se muestra: la cola guardada (y los filtros) siguen con su nombre.
function onNombreCola(s) {
  var c = onFicha().colas[onLugarCola(s)];
  return c ? c.nombre : String(s == null ? '' : s).toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }).replace(/\bWhatsapp\b/g, 'WhatsApp');
}
function onOrdenColas(lista) {
  var pos = function (s) { var i = onLugarCola(s), c = onFicha().colas[i]; return i === -1 ? 99 : c.orden != null ? c.orden : i; };
  return lista.slice().sort(function (a, b) { return pos(a) - pos(b) || String(a).localeCompare(String(b)); });
}
function onColaEntrada(s) { var n = _onNorm(s); return n.indexOf('WHATSAPP') !== -1 && n.indexOf('CONFIRMACION') === -1 && n.indexOf('SALIDA') === -1; }
// Nombre de una línea según el canal ('call' o 'wpp').
function onNombreLinea(s, canal) { return canal === 'wpp' ? onNombreCola(s) : onNombreSkill(s); }
// Motivo como el HTML: «_» por espacio y «-» / «---» = «Sin tipificar».
function onNombreMotivo(m) {
  var t = String(m == null ? '' : m).trim();
  return t === '' || t === '-' || t === '---' ? 'Sin tipificar' : t.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

// ¿La fecha entra en los filtros de fecha? (año, meses, día, desde, hasta). `dia` es «AAAA-MM-DD» (con un mes
// elegido) o el número de día «7» (con varios meses), como el HTML.
function onAnioElegido(f) { return f.anio && f.anio !== 'todos' ? String(f.anio) : ''; } // 'todos': con datos de varios años (`fechasLibres`)
function onFechaOk(d, f) {
  d = String(d || '').slice(0, 10);
  if (!d) return false;
  if (onAnioElegido(f) && d.slice(0, 4) !== onAnioElegido(f)) return false;
  if (f.meses && f.meses.length && f.meses.indexOf(d.slice(0, 7)) === -1) return false;
  if (f.dia) { if (String(f.dia).length > 2) { if (d !== f.dia) return false; } else if (Number(d.slice(8)) !== Number(f.dia)) return false; }
  if (f.desde && d < f.desde) return false;
  if (f.hasta && d > f.hasta) return false;
  return true;
}
function onFiltrarFlujo(call, f) {
  return (call || []).filter(function (r) { return f.lineas.indexOf(r.s) !== -1 && onFechaOk(r.d, f); });
}

// Agregado del Flujo (fórmulas del HTML): NS ponderado por recibidas, ASA y AHT por contestadas, ATA por abandonadas.
// `canal` solo cambia algo en Clínica Aurora, que en cada canal tiene su fórmula.
function onAgregar(rows, canal) {
  if (canal === 'wpp' && onFicha().comoSiempre) return _onComoSiempreWa(rows || []);
  // `b` puede no venir (WhatsApp cargado a mano sin abandonados): el abandono sale solo de las filas que lo traen.
  var t = { i: 0, a: 0, b: 0, iB: 0, hayB: false, dias: {} };
  var p = { n10: [0, 0], n20: [0, 0], n30: [0, 0], asa: [0, 0], ata: [0, 0], aht: [0, 0] };
  var suma = function (k, v, w) { if (v != null && isFinite(v) && w > 0) { p[k][0] += v * w; p[k][1] += w; } };
  (rows || []).forEach(function (r) {
    t.i += r.i; t.a += r.a; t.dias[r.d] = 1;
    if (r.b != null) { t.b += r.b; t.iB += r.i; t.hayB = true; }
    suma('n10', r.n10, r.i); suma('n20', r.n20, r.i); suma('n30', r.n30, r.i);
    suma('asa', r.asa, r.a); suma('aht', r.aht, r.a); suma('ata', r.ata, r.b);
  });
  var pr = function (k) { return p[k][1] ? p[k][0] / p[k][1] : null; };
  if (onFicha().comoSiempre) return _onComoSiempre(rows || [], t, pr);
  return {
    i: t.i, a: t.a, b: t.hayB ? t.b : null, dias: Object.keys(t.dias).length,
    pa: t.i ? t.a / t.i * 100 : null, pb: t.iB ? t.b / t.iB * 100 : null,
    n10: pr('n10'), n20: pr('n20'), n30: pr('n30'), asa: pr('asa'), ata: pr('ata'), aht: pr('aht'),
    // Atendidas en ≤ 20 s (cantidad), como el HTML: NS 20 s × recibidas.
    a20: p.n20[1] ? p.n20[0] / 100 : null,
  };
}

// Clínica Aurora: lo mismo, con las funciones de su tablero de siempre (trafico-logic.js). El nivel de servicio es el promedio simple de los
// días (no se pondera por llamadas), y un periodo con datos y sin abandonos trae el ATA en 0.
function _onComoSiempre(rows, t, pr) {
  var L = _onTL(), f = rows.map(function (r) { return { totalLlamadas: r.i, contestadas: r.a, llamadasAbandonadas: r.b, serviceLevel20secPct: r.n20, ataSegundos: r.ata }; });
  // Un día sin la columna de abandonadas cuenta recibidas − contestadas para la tasa, como allá.
  var ab = f.reduce(function (s, x) { return s + L.traficoAbandonadasDe(x); }, 0), pct = L.traficoPctAtencionAbandono(t.i, t.a, ab), r2 = function (v) { return v == null ? null : Math.round(v * 100) / 100; };
  return {
    i: t.i, a: t.a, b: t.hayB ? t.b : null, dias: Object.keys(t.dias).length, pa: pct.nivelAtencionPct, pb: pct.tasaAbandonoPct,
    n10: null, n20: L.traficoServiceLevelPromedioPeriodo(f, 'serviceLevel20secPct'), n30: null, a20: null,
    asa: r2(pr('asa')), aht: r2(pr('aht')), ata: L.traficoAtaPromedioPeriodo(f),
  };
}

// Clínica Aurora, WhatsApp (23/12/2026): lo mismo, con la función de su tablero de siempre (trafico-whatsapp-logic.js). Allá el nivel de servicio
// sí se pondera, por los recibidos. Todas las filas van con la misma fecha: «por año» es el total de lo elegido, aunque sea de dos años (28/12/2026).
function _onComoSiempreWa(rows) {
  var agregar = typeof traficoWppAgregarPorPeriodo === 'function' ? traficoWppAgregarPorPeriodo : require('./trafico-whatsapp-logic.js').traficoWppAgregarPorPeriodo, dias = {};
  var x = agregar(rows.map(function (r) {
    dias[r.d] = 1;
    return { fechaInicio: rows[0].d, fechaFin: rows[0].d, colaWhatsapp: r.s, totalWhatsapp: r.i, contestados: r.a, abandonados: r.b, serviceLevel20secPct: r.n20, asaSegundos: r.asa, ataSegundos: r.ata, ahtSegundos: r.aht };
  }), { granularidad: 'anio', combinar: true })[0] || {};
  var v = function (k) { return x[k] == null ? null : x[k]; };
  return { i: x.totalLlamadas || 0, a: x.contestadas || 0, b: v('llamadasAbandonadas'), dias: Object.keys(dias).length, pa: v('nivelAtencionPct'), pb: v('tasaAbandonoPct'),
    n10: null, n20: v('serviceLevel20secPct'), n30: null, a20: null, asa: v('asaSegundos'), ata: v('ataSegundos'), aht: v('ahtSegundos') };
}
// Las conversaciones contestadas por rango de tiempo de respuesta, con los filtros de cola y fecha. por: 'cola', 'mes' o nada (todas juntas).
// No depende de que ese día tenga Tráfico: son dos bases. -> [{ k, n, r: [las de cada rango] }]
function onRangos(wrg, f, por) {
  var g = {};
  (wrg || []).forEach(function (w) {
    if (f.lineas.indexOf(w[0]) === -1 || !onFechaOk(w[1], f)) return;
    var k = por === 'cola' ? w[0] : por === 'mes' ? w[1].slice(0, 7) : 'total', x = g[k] || (g[k] = { k: k, n: 0, r: w.slice(2).map(function () { return 0; }) });
    w.slice(2).forEach(function (n, i) { x.r[i] += n; x.n += n; });
  });
  var ks = Object.keys(g);
  return (por === 'cola' ? onOrdenColas(ks) : ks.sort()).map(function (k) { return g[k]; });
}

// Tasa de agenda = tipificaciones de agenda del CDR (mismos skills y días) ÷ atendidas. Sin CDR para esos días: null.
function onAgendasCdr(rows, mot, codigos) {
  if (!rows || !rows.length) return null;
  var claves = {}; rows.forEach(function (r) { claves[r.s + '|' + r.d] = 1; });
  var cods = (codigos || []).map(function (c) { return String(c).trim().toUpperCase(); });
  var n = 0, hay = false;
  (mot || []).forEach(function (m) {
    if (!claves[m[0] + '|' + m[1]]) return;
    hay = true;
    if (cods.indexOf(String(m[2] || '').trim().toUpperCase()) !== -1) n += m[3];
  });
  return hay ? n : null;
}
// Atendidas con las que se compara la tasa de agenda: en WhatsApp, solo las colas de entrada (Confirmaciones no tiene CDR de
// entrada, y en el HTML no está; contarla bajaba la tasa).
function onAtendidasTasa(rows, canal) {
  return onAgregar(canal === 'wpp' ? (rows || []).filter(function (r) { return onColaEntrada(r.s); }) : rows).a;
}
// Número de asesores = asesores distintos que registraron agendas esos días, en la línea de los skills elegidos.
function onAsesoresAgenda(rows, agd, sel) {
  if (!rows || !rows.length) return null;
  var dias = {}; rows.forEach(function (r) { dias[r.d] = 1; });
  var lin = onLineasAgenda(sel);
  var as = {}, hay = false;
  (agd || []).forEach(function (g) {
    if (!dias[g[0]] || !lin[g[1]]) return;
    hay = true; as[String(g[2]).trim().toUpperCase()] = 1;
  });
  return hay ? Object.keys(as).length : null;
}

// Ocupación (la de la plataforma, ocupacionAgregar de trafico-logic.js) con los filtros de fecha. Todos los
// asesores, sin filtro de línea (como el HTML).
function _onTL() {
  if (typeof ocupacionAgregar === 'function') return { ocupacionAgregar: ocupacionAgregar, traficoPctAtencionAbandono: traficoPctAtencionAbandono, traficoAbandonadasDe: traficoAbandonadasDe,
    traficoServiceLevelPromedioPeriodo: traficoServiceLevelPromedioPeriodo, traficoAtaPromedioPeriodo: traficoAtaPromedioPeriodo };
  if (typeof require === 'function') return require('./trafico-logic.js');
  return null;
}
function onOcupacionFilas(ocu, f) {
  return (ocu || []).filter(function (o) { return onFechaOk(o.d, f); })
    .map(function (o) { return { fecha: o.d, agente: o.n, ocupacion: o.oc, loginSeg: o.lg, baseSeg: o.base, ocupadoSeg: o.busy, acwSeg: o.acw, llamadas: o.c }; });
}
function onOcupacion(ocu, f) {
  var L = _onTL();
  var filas = onOcupacionFilas(ocu, f);
  if (!filas.length || !L) return null;
  var r = L.ocupacionAgregar(filas, {});
  if (r.promedio == null) return null;
  var porAs = r.porAsesor.map(function (a) {
    var del = filas.filter(function (x) { return x.agente === a.agente; });
    var s = function (k) { return del.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); };
    return { agente: a.agente, dias: a.dias, ocupacion: a.promedio, loginSeg: s('loginSeg'), ocupadoSeg: s('ocupadoSeg'), baseSeg: s('baseSeg') };
  }).sort(function (a, b) { return b.ocupacion - a.ocupacion; });
  return { promedio: r.promedio, porAsesor: porAs };
}
function onOcupacionEstado(v) {
  var m = onFicha().metas;
  if (v == null || onMetaOcu() == null) return null;
  return v < m.ocuMin ? 'bajo' : v > m.ocuMax ? 'alto' : 'meta';
}

// ACW promedio = Σ ACW ÷ Σ llamadas (entrada y salida juntas), por asesor y total. Solo los días que traen los dos
// datos (desde el 10/12/2026): un día sin ACW guardado no cuenta como 0.
function onAcw(ocu, f) {
  var por = {}, tot = { s: 0, c: 0 }, dias = {};
  (ocu || []).forEach(function (o) {
    if (!onFechaOk(o.d, f) || o.acw == null || o.c == null || !(o.c > 0)) return;
    var a = por[o.n] = por[o.n] || { agente: o.n, s: 0, c: 0 };
    a.s += o.acw; a.c += o.c; tot.s += o.acw; tot.c += o.c; dias[o.d] = 1;
  });
  if (!tot.c) return null;
  return {
    promedio: tot.s / tot.c, acwSeg: tot.s, llamadas: tot.c, dias: Object.keys(dias).sort(),
    porAsesor: Object.keys(por).map(function (k) { var a = por[k]; return { agente: a.agente, promedio: a.s / a.c, acwSeg: a.s, llamadas: a.c }; })
      .sort(function (x, y) { return y.promedio - x.promedio; }),
  };
}

// ── WhatsApp (fase 2) ──
// Claves cola|día de las filas elegidas (los indicadores del CDR y de los tiempos se cruzan por cola y día, como el HTML).
function _onClaves(rows) { var c = {}; (rows || []).forEach(function (r) { c[r.s + '|' + r.d] = 1; }); return c; }
// Tiempo hasta contestar: chats atendidos en 0–3 min (a), 3–5 min (b) y más de 5 min (c).
function onRespuesta(rows, wans) {
  var c = _onClaves(rows), o = { a: 0, b: 0, c: 0 };
  (wans || []).forEach(function (w) { if (c[w[0] + '|' + w[1]]) { o.a += w[2]; o.b += w[3]; o.c += w[4]; } });
  o.n = o.a + o.b + o.c;
  return o;
}
// TMO de WhatsApp = Σ tiempo del chat con el asesor ÷ chats con tiempo (sin los de 24 h o más). Sin chats: null.
function onTmoWa(rows, tmw) {
  var c = _onClaves(rows), o = { n: 0, s: 0, x: 0 }, hay = false;
  (tmw || []).forEach(function (t) { if (c[t[0] + '|' + t[1]]) { hay = true; o.n += t[2]; o.s += t[3]; o.x += t[4]; } });
  if (!hay) return null;
  o.promedio = o.n ? o.s / o.n : null;
  return o;
}
// Número de asesores (WhatsApp) = asesores distintos que tipificaron agendas en el CDR de WhatsApp esos días y colas.
// Si hay CDR pero ninguna agenda, 0; sin CDR, null (como el HTML).
function onAsesoresWa(rows, motw, agw) {
  var c = _onClaves(rows), hay = false, as = {};
  (motw || []).forEach(function (m) { if (c[m[0] + '|' + m[1]]) hay = true; });
  if (!hay) return null;
  (agw || []).forEach(function (g) { if (c[g[0] + '|' + g[1]]) as[String(g[2]).trim().toUpperCase()] = 1; });
  return Object.keys(as).length;
}
// Ocupación de WhatsApp (la de la plataforma: ocupacionWhatsappAgregar de trafico-logic.js) con los filtros de fecha.
function _onTLWa() {
  if (typeof ocupacionWhatsappAgregar === 'function') return { ocupacionWhatsappAgregar: ocupacionWhatsappAgregar };
  if (typeof require === 'function') return require('./trafico-logic.js');
  return null;
}
function onOcupacionWa(ocw, f) {
  var L = _onTLWa();
  var filas = (ocw || []).filter(function (o) { return onFechaOk(o.d, f); }).map(function (o) { return { fecha: o.d, agente: o.n, waSeg: o.wa, baseSeg: o.base }; });
  if (!filas.length || !L) return null;
  var r = L.ocupacionWhatsappAgregar(filas, {});
  if (r.promedio == null) return null;
  var porAs = r.porAsesor.map(function (a) {
    var del = filas.filter(function (x) { return x.agente === a.agente; });
    var s = function (k) { return del.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); };
    return { agente: a.agente, dias: a.dias, ocupacion: a.promedio, waSeg: s('waSeg'), baseSeg: s('baseSeg') };
  }).filter(function (a) { return a.ocupacion != null; }).sort(function (a, b) { return b.ocupacion - a.ocupacion; });
  return { promedio: r.promedio, porAsesor: porAs };
}
// «Chats abiertos al mismo tiempo»: filas del servidor [día, asesor, Σ chats × s, s con al menos 1, máximo] con los
// filtros de fecha. Promedio = Σ ÷ tiempo con al menos un chat abierto; máximo = el mayor del periodo.
function onSimultaneos(sim, f, porMes) {
  if (!sim) return null;
  var A = {}, P = {}, acc = 0, tot = 0, mx = 0, mxA = '', mxD = '';
  (sim.filas || []).forEach(function (r) {
    if (!onFechaOk(r[0], f) || !(r[3] > 0)) return;
    var a = A[r[1]] = A[r[1]] || { agente: r[1], acc: 0, tot: 0, mx: 0, mxD: '' };
    a.acc += r[2]; a.tot += r[3]; if (r[4] > a.mx) { a.mx = r[4]; a.mxD = r[0]; }
    var k = porMes ? r[0].slice(0, 7) : r[0];
    var p = P[k] = P[k] || { periodo: k, acc: 0, tot: 0, mx: 0, mxA: '' };
    p.acc += r[2]; p.tot += r[3]; if (r[4] > p.mx) { p.mx = r[4]; p.mxA = r[1]; }
    acc += r[2]; tot += r[3];
    if (r[4] > mx) { mx = r[4]; mxA = r[1]; mxD = r[0]; }
  });
  if (!tot) return null;
  var chats = (sim.chats || []).reduce(function (t, c) { return onFechaOk(c[0], f) ? t + c[1] : t; }, 0);
  return {
    promedio: acc / tot, maximo: mx, maxAsesor: mxA, maxDia: mxD, chats: chats, segundos: tot,
    serie: Object.keys(P).sort().map(function (k) { var p = P[k]; return { periodo: k, promedio: p.acc / p.tot, maximo: p.mx, maxAsesor: p.mxA }; }),
    porAsesor: Object.keys(A).map(function (k) { var a = A[k]; return { agente: a.agente, promedio: a.acc / a.tot, maximo: a.mx, maxDia: a.mxD, segundos: a.tot }; })
      .sort(function (x, y) { return y.promedio - x.promedio; }),
  };
}

// ── Agendas, inasistencia y citas asistidas (fase 3) ──
function onAgdDisponibles(lineas) { var o = onLineasAgenda(lineas || []); return onFicha().agenda.filter(function (c) { return o[c.k]; }).map(function (c) { return c.k; }); }
function onAniosAgendas(datos) {
  var s = {};
  ((datos && datos.agd) || []).forEach(function (r) { s[String(r[0]).slice(0, 4)] = 1; });
  return Object.keys(s).sort();
}
// Meses con agendas, en orden (el filtro de mes de Agendas, pedido de Edwin 21/12/2026).
function onMesesAgendas(datos) {
  var s = {};
  ((datos && datos.agd) || []).forEach(function (r) { s[String(r[0]).slice(0, 7)] = 1; });
  return Object.keys(s).sort();
}
// ¿El día o el mes `k` entra en `per`? `per`: un año ('2026', vacío = todos) o la lista de meses elegidos (['2026-11']).
function onAgdPerOk(k, per) {
  k = String(k);
  return Array.isArray(per) ? per.indexOf(k.slice(0, 7)) !== -1 : !per || k.slice(0, 4) === per;
}
// Agendas del periodo `per` (onAgdPerOk) de las líneas `lineas` (las tarjetas) y, para las gráficas, de las líneas `cats`.
// -> null sin agendas, o { total, dias, asesores, porDia (total ÷ días), serie [{ periodo, '3P', GENERAL, t }],
//    porAsesor [{ agente, n, '3P', GENERAL }], totalCats }.
function onAgendas(agd, per, lineas, cats, porMes) {
  var rows = (agd || []).filter(function (r) { return onAgdPerOk(r[0], per) && lineas.indexOf(r[1]) !== -1; });
  if (!rows.length) return null;
  var total = 0, dias = {}, ases = {}, P = {}, A = {}, totalCats = 0;
  rows.forEach(function (r) {
    total += r[3]; dias[r[0]] = 1; ases[String(r[2]).trim().toUpperCase()] = 1;
    var k = porMes ? String(r[0]).slice(0, 7) : r[0];
    var p = P[k] = P[k] || { periodo: k, '3P': 0, GENERAL: 0, t: 0 };
    if (cats.indexOf(r[1]) === -1) return;
    p[r[1]] += r[3]; p.t += r[3]; totalCats += r[3];
    var a = A[r[2]] = A[r[2]] || { agente: r[2], n: 0, '3P': 0, GENERAL: 0 };
    a.n += r[3]; a[r[1]] += r[3];
  });
  var nd = Object.keys(dias).length;
  return {
    total: total, dias: nd, asesores: Object.keys(ases).length, porDia: total / nd, totalCats: totalCats,
    serie: Object.keys(P).sort().map(function (k) { return P[k]; }),
    porAsesor: Object.keys(A).map(function (k) { return A[k]; }).sort(function (x, y) { return y.n - x.n || String(x.agente).localeCompare(String(y.agente), 'es'); }),
  };
}
// Agendas por sede, especialidad o entidad ([mes, línea, valor, n]) del periodo `per` y las líneas `cats`: [{ valor, n, '3P', GENERAL }].
function onAgendasPor(arr, per, cats) {
  var o = {};
  (arr || []).forEach(function (r) {
    if (!onAgdPerOk(r[0], per) || cats.indexOf(r[1]) === -1) return;
    var x = o[r[2]] = o[r[2]] || { valor: r[2], n: 0, '3P': 0, GENERAL: 0 };
    x.n += r[3]; x[r[1]] += r[3];
  });
  return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.n - a.n || String(a.valor).localeCompare(String(b.valor), 'es'); });
}
// ¿El mes entra en los filtros? La base de inasistencia es mensual: un día o un rango de fechas toman el mes completo.
function onMesOk(mes, f) {
  mes = String(mes || '');
  if (onAnioElegido(f) && mes.slice(0, 4) !== onAnioElegido(f)) return false;
  if (f.meses && f.meses.length && f.meses.indexOf(mes) === -1) return false;
  if (f.dia && String(f.dia).length > 2 && String(f.dia).slice(0, 7) !== mes) return false;
  if (f.desde && mes < f.desde.slice(0, 7)) return false;
  if (f.hasta && mes > f.hasta.slice(0, 7)) return false;
  return true;
}
// Como el HTML: inasistencia = I + P; programadas = T + I + P (las canceladas no cuentan).
function onInaAgg(rows) {
  var a = { t: 0, i: 0, p: 0, c: 0 };
  (rows || []).forEach(function (r) { a.t += r[2]; a.i += r[3]; a.p += r[4]; a.c += r[5]; });
  a.prog = a.t + a.i + a.p; a.ina = a.i + a.p;
  a.pct = a.prog ? a.ina / a.prog * 100 : null;
  a.asis = a.prog ? a.t / a.prog * 100 : null;
  return a;
}
// Inasistencia y citas asistidas con los filtros de fecha. -> null sin citas, o { A, serie [{ mes, …A }],
// sede / esp / ent [{ valor, …A }], parcial (se pidió un día o un rango: se toma el mes completo) }.
function onInasistencia(ina, f) {
  if (!ina) return null;
  var ok = function (r) { return onMesOk(r[0], f); };
  var mes = (ina.mes || []).filter(ok);
  var A = onInaAgg(mes);
  if (!A.prog && !A.c) return null;
  var agrupar = function (arr, col) {
    var G = {};
    arr.forEach(function (r) { var k = r[col]; (G[k] = G[k] || []).push(r); });
    return Object.keys(G).map(function (k) { var a = onInaAgg(G[k]); a[col === 0 ? 'mes' : 'valor'] = k; return a; });
  };
  return {
    A: A,
    serie: agrupar(mes, 0).sort(function (x, y) { return x.mes < y.mes ? -1 : 1; }),
    sede: agrupar((ina.sede || []).filter(ok), 1), esp: agrupar((ina.esp || []).filter(ok), 1), ent: agrupar((ina.ent || []).filter(ok), 1),
    parcial: !!((f.dia && String(f.dia).length > 2) || f.desde || f.hasta),
  };
}

// CDR de entrada filtrado por skills y fechas: [skill, día, tipificación, n, n con duración, segundos].
function onFiltrarCdr(mot, f, skills) {
  var sk = skills || f.lineas;
  return (mot || []).filter(function (m) { return sk.indexOf(m[0]) !== -1 && onFechaOk(m[1], f); });
}
// Talk promedio = Σ duración ÷ llamadas con duración, total y por día o mes.
function onTalk(mot, f, porMes) {
  var filas = onFiltrarCdr(mot, f);
  var per = {}, n = 0, s = 0;
  filas.forEach(function (m) {
    var k = porMes ? m[1].slice(0, 7) : m[1];
    var p = per[k] = per[k] || { n: 0, s: 0 };
    p.n += m[4]; p.s += m[5]; n += m[4]; s += m[5];
  });
  if (!n) return null;
  return { promedio: s / n, llamadas: n, serie: Object.keys(per).sort().map(function (k) { return { periodo: k, promedio: per[k].n ? per[k].s / per[k].n : null, llamadas: per[k].n }; }) };
}
// Motivos (tipificación) de las llamadas de entrada: los 10 primeros y «Otros».
function onMotivos(mot, f, skills, top) {
  top = top || 10;
  var cnt = {};
  onFiltrarCdr(mot, f, skills).forEach(function (m) { var k = onNombreMotivo(m[2]); cnt[k] = (cnt[k] || 0) + m[3]; });
  var lista = Object.keys(cnt).map(function (k) { return { motivo: k, n: cnt[k] }; }).sort(function (a, b) { return b.n - a.n || a.motivo.localeCompare(b.motivo); });
  var total = lista.reduce(function (t, x) { return t + x.n; }, 0);
  var arriba = lista.slice(0, top), resto = lista.slice(top);
  var porciones = arriba.map(function (x) { return { motivo: x.motivo, n: x.n, pct: total ? x.n / total * 100 : 0 }; });
  if (resto.length) {
    var nr = resto.reduce(function (t, x) { return t + x.n; }, 0);
    porciones.push({ motivo: 'Otros (' + resto.length + ' motivos)', n: nr, pct: total ? nr / total * 100 : 0, otros: resto });
  }
  return { total: total, porciones: porciones };
}

// ── «Servicio Inbound» (definición de Jhojan, 18/12/2026; pedidos de Edwin, 21/12/2026; docs/plan-orlant-servicio-inbound.md) ──
// Solo llamadas. Cada tarjeta y su gráfica salen de la MISMA serie (onSiSerie), así que siempre dicen lo mismo y responden a
// los mismos filtros (línea y fechas):
//   i      llamadas que ingresaron (Flujo);
//   info   volumen informativo atendido por asesor: conteo de los códigos que empiezan por INFORMACION (CDR);
//   transf tasa de transferencia, APROXIMADA (tipificación del asesor): TRANSFERENCIA_AGENTE ÷ tipificadas (CDR);
//   ab     abandono en IVR (Jhojan, 21/12/2026): hungup ÷ llamadas que entraron al IVR, sin PULSE. No cuentan como abandono
//          «Conocer sede» (el IVR dice la sede y cuelga) ni la opción de 3P «Agendar citas por WhatsApp» (el IVR envía el mensaje
//          y cuelga): terminaron bien, y por eso siguen en el denominador. PULSE no se sabe cómo terminó (no alcanzó a elegir, o el
//          reporte no muestra la opción): queda fuera del numerador y del denominador, para no contarla como llamada sin abandono;
//   ok     enrutamiento correcto: pasaron a un skill (con dn_transfer) ÷ llamadas que entraron al IVR, sin «Conocer sede» ni la
//          opción de WhatsApp de 3P, que a propósito nunca pasan a un asesor (Jhojan, 21/12/2026);
//   ivr    llamadas que pasan por el IVR.
// El IVR (diagram_1, solo conteos) no trae la línea: `ivr` usa el total del día (`ivr` = [[día, total, OK, hungup]]) con todas las
// líneas, y con una línea elegida, las opciones del menú que la nombran. `ab` y `ok` salen siempre de las opciones (`ivrOp` =
// [[día, opción, n, OK, hungup, con dn_transfer, …]]): un día sin ese dato (null) no cuenta, nunca es 0.
var ON_SI_TRANSFERENCIA = ['TRANSFERENCIA_AGENTE'];
var ON_SI = {
  i: { t: 'Número de llamadas', tipo: 'n', num: 'Llamadas' },
  info: { t: 'Volumen informativo atendido por asesor', tipo: 'n', num: 'Informativas', den: 'Tipificadas' },
  transf: { t: 'Tasa de transferencia', tipo: 'p', num: 'Transferidas', den: 'Tipificadas' },
  ab: { t: 'Abandono en IVR', tipo: 'p', num: 'Colgaron en el IVR', den: 'Entraron al IVR (sin PULSE)', ivr: true },
  ok: { t: 'Enrutamiento correcto', tipo: 'p', num: 'Pasaron a un skill', den: 'Entraron al IVR (sin sede ni WhatsApp)', ivr: true },
  ivr: { t: 'Llamadas que pasan por el IVR', tipo: 'n', num: 'Llamadas en el IVR', ivr: true },
};
// Línea de una opción del menú: el menú por el que entró la llamada. «OPC-3-GENERAL-3P-…» es la opción 3 del menú General.
// Ninguna opción nombra Regímenes Especiales. null: la opción no dice la línea (p. ej. «PULSE»).
function onLineaDeOpcion(op) {
  var n = _onNorm(op);
  return n.indexOf('REGIMEN') !== -1 ? 'REGIMEN' : n.indexOf('GENERAL') !== -1 ? 'GENERAL' : n.indexOf('3P') !== -1 ? '3P' : null;
}
// Opciones que terminan en el IVR a propósito (Jhojan, 21/12/2026): «Conocer sede» (en 3P y en General) y, en 3P, WhatsApp.
function onOpcionSede(op) { return /\bSEDES?\b/.test(_onNorm(op)); }
function onOpcionWhatsapp3P(op) { return onLineaDeOpcion(op) === '3P' && _onNorm(op).indexOf('WHATSAPP') !== -1; }
// «PULSE»: el cliente no alcanzó a elegir, o esa parte del IVR no muestra la opción en el reporte (Jhojan, 21/12/2026).
function onOpcionPulse(op) { return _onNorm(op) === 'PULSE'; }
// «OPC-1-SUBMENUGENERAL-AUDIFONOS» -> «AUDIFONOS»: sin los prefijos del menú (el nombre completo va aparte).
function onNombreOpcion(op) {
  var s = String(op == null ? '' : op).trim();
  return s.replace(/^(?:MENU-|OPC[-_]?\d+-|OPC_FINAL_|SUBMENU ?GENERAL-|GENERAL-|3P-)+/i, '').trim() || s;
}
// Filas de un indicador con los filtros: [{ d, g (skill, o línea en el IVR), num, den }].
function onSiFilas(key, datos, f, todas) {
  if (key === 'i') return onFiltrarFlujo(datos.call, f).map(function (r) { return { d: r.d, g: r.s, num: r.i, den: null }; });
  if (key === 'info' || key === 'transf') {
    return onFiltrarCdr(datos.mot, f).map(function (m) {
      var c = _onNorm(m[2]).replace(/ /g, '_'), n = Number(m[3]) || 0;
      return { d: m[1], g: m[0], num: (key === 'info' ? c.indexOf('INFORMACION') === 0 : ON_SI_TRANSFERENCIA.indexOf(c) !== -1) ? n : 0, den: n };
    });
  }
  if (todas && key === 'ivr') return (datos.ivr || []).filter(function (x) { return onFechaOk(x[0], f); }).map(function (x) { return { d: x[0], g: null, num: Number(x[1]) || 0, den: Number(x[1]) || 0 }; });
  var col = key === 'ok' ? 5 : key === 'ab' ? 4 : 2; // con dn_transfer, hungup, llamadas
  var lin = f.lineas.map(onLineaDeSkill);
  var enIvr = function (op) { return onOpcionSede(op) || onOpcionWhatsapp3P(op); }; // terminan en el IVR a propósito
  return (datos.ivrOp || []).filter(function (x) {
    var l = onLineaDeOpcion(x[1]);
    return (todas || (l && lin.indexOf(l) !== -1)) && x[col] != null && onFechaOk(x[0], f) && !(key === 'ok' && enIvr(x[1])) && !(key === 'ab' && onOpcionPulse(x[1]));
  }).map(function (x) {
    var no = key === 'ab' && enIvr(x[1]);
    return { d: x[0], g: todas ? null : onLineaDeOpcion(x[1]), num: no ? 0 : Number(x[col]) || 0, den: Number(x[2]) || 0 };
  });
}
function _onSiSuma(key, filas) {
  if (!filas.length) return null;
  var num = 0, den = 0;
  filas.forEach(function (r) { num += r.num; den += r.den || 0; });
  return { num: num, den: den, v: ON_SI[key].tipo === 'n' ? num : den ? num / den * 100 : null };
}
// Un indicador con los filtros. o = { todas (todas las líneas elegidas), porMes, porLinea }.
// -> { total: { num, den, v } | null, periodos (días o meses), grupos: [{ clave, nombre, total, valores: [{ num, den, v } | null] }] }.
function onSiSerie(key, datos, f, o) {
  o = o || {};
  var ivr = !!ON_SI[key].ivr, filas = onSiFilas(key, datos, f, !!o.todas && !(ivr && o.porLinea));
  var per = function (d) { return o.porMes ? d.slice(0, 7) : d; };
  var periodos = Object.keys(filas.reduce(function (x, r) { x[per(r.d)] = 1; return x; }, {})).sort();
  var claves = !o.porLinea ? [null] : (ivr ? ['3P', 'GENERAL', 'REGIMEN'] : onOrdenSkills(f.lineas)).filter(function (k) { return filas.some(function (r) { return r.g === k; }); });
  return {
    total: _onSiSuma(key, filas), periodos: periodos,
    grupos: claves.map(function (k) {
      var G = k === null ? filas : filas.filter(function (r) { return r.g === k; });
      return { clave: k, nombre: k === null ? 'Total' : ivr ? onLineaFicha(k).nombre : onNombreSkill(k), total: _onSiSuma(key, G),
        valores: periodos.map(function (p) { return _onSiSuma(key, G.filter(function (r) { return per(r.d) === p; })); }) };
    }),
  };
}
// Uso del menú, por línea: cuántas llamadas ingresaron por cada línea (Flujo) y su % sobre TODAS las líneas en esas fechas.
// `skills`: todas las líneas. Las no elegidas van juntas en `otras`.
function onSiPorLinea(call, f, skills) {
  var cnt = {}, total = 0;
  onFiltrarFlujo(call, Object.assign({}, f, { lineas: skills })).forEach(function (r) { cnt[r.s] = (cnt[r.s] || 0) + r.i; total += r.i; });
  var pct = function (n) { return total ? n / total * 100 : 0; };
  var filas = onOrdenSkills(f.lineas.filter(function (s) { return cnt[s]; })).map(function (s) { return { clave: s, nombre: onNombreSkill(s), n: cnt[s], pct: pct(cnt[s]) }; });
  var otras = total - filas.reduce(function (t, x) { return t + x.n; }, 0);
  return { total: total, filas: filas, otras: otras, pctOtras: pct(otras) };
}
// Uso del menú, por opción (la última elegida): % sobre todas las llamadas que pasaron por el IVR en esas fechas. Con una línea
// elegida, solo sus opciones; las que no dicen la línea salen con todas.
function onSiOpciones(ivrOp, f, todas) {
  var cnt = {}, total = 0, lin = f.lineas.map(onLineaDeSkill);
  (ivrOp || []).forEach(function (x) { if (!onFechaOk(x[0], f)) return; var n = Number(x[2]) || 0; cnt[x[1]] = (cnt[x[1]] || 0) + n; total += n; });
  var filas = Object.keys(cnt).map(function (k) { return { opcion: k, nombre: onNombreOpcion(k), linea: onLineaDeOpcion(k), n: cnt[k], pct: total ? cnt[k] / total * 100 : 0 }; })
    .filter(function (x) { return todas || (x.linea && lin.indexOf(x.linea) !== -1); })
    .sort(function (a, b) { return b.n - a.n || a.opcion.localeCompare(b.opcion); });
  return { total: total, filas: filas };
}

// Indicadores por día (para la gráfica que se abre al hacer clic en una tarjeta): un valor por día y grupo.
var ON_METRICAS = {
  i: { t: 'Llamadas recibidas', tipo: 'n' },
  pa: { t: 'Nivel de atención', tipo: 'p', sub: 'Contestadas ÷ recibidas', cant: 'a', cantT: 'Contestadas' },
  tag: { t: 'Tasa de agenda', tipo: 'p', sub: 'Agendas del CDR (AGENDADA_InConexion, AGENDADA_InConexion_2, AGENDA_NUTRICION) ÷ atendidas', cant: 'ag', cantT: 'Agendas' },
  pb: { t: 'Abandono', tipo: 'p', sub: 'Abandonadas ÷ recibidas', cant: 'b', cantT: 'Abandonadas' },
  n20: { t: 'Nivel de servicio (20 s)', tipo: 'p', cant: 'a20', cantT: 'Atendidas en ≤ 20 s' },
  // Tablero básico (21/12/2026)
  a: { t: 'Llamadas contestadas', tipo: 'n', sub: 'Número de llamadas contestadas' },
  b: { t: 'Llamadas abandonadas', tipo: 'n', sub: 'Número de llamadas abandonadas' },
  aht: { t: 'TMO / AHT', tipo: 't', sub: 'Tiempo medio de operación (CDR de entrada)' },
  asa: { t: 'ASA', tipo: 't', sub: 'Velocidad media de respuesta' },
  ata: { t: 'ATA', tipo: 't', sub: 'Tiempo medio que esperó quien colgó' },
  ase: { t: 'Número de asesores', tipo: 'n', sub: 'Asesores distintos que registraron agendas' },
  // WhatsApp (fase 2)
  r3: { t: 'Atendidas de 0 a 3 min', tipo: 'p', sub: 'Chats atendidos en 3 min o menos ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de 0 a 3 min' },
  r35: { t: 'Atendidas de 3 a 5 min', tipo: 'p', sub: 'Chats atendidos entre 3 y 5 min ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de 3 a 5 min' },
  r5: { t: 'Atendidas en más de 5 min', tipo: 'p', sub: 'Chats atendidos en más de 5 min ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de más de 5 min' },
  tmow: { t: 'TMO', tipo: 't', sub: 'Promedio del tiempo del chat con el asesor (TIME_ON_AGENT) · sin chats abiertos 24 h o más' },
};
// Textos que cambian con el canal.
var ON_METRICAS_WA = {
  i: { t: 'Chats recibidos' },
  pa: { sub: 'Contestados ÷ recibidos', cantT: 'Contestados' },
  a: { t: 'Chats contestados', sub: 'Número de chats contestados' }, // Clínica Aurora (23/12/2026)
  b: { t: 'Chats abandonados', sub: 'Número de chats abandonados' },
  tag: { sub: 'Agendas del CDR de WhatsApp (AGENDADA_InConexion, AGENDADA_InConexion_2, AGENDA_NUTRICION) ÷ atendidos' },
  pb: { sub: 'Abandonados ÷ recibidos', cantT: 'Abandonados' },
  ase: { sub: 'Asesores distintos que tipificaron agendas en el CDR de WhatsApp' },
};
// Clínica Aurora (22/12/2026): el Flujo trae sus tiempos ya promediados por día.
var ON_SUB_SIEMPRE_WA = { asa: 'Velocidad media de respuesta · ponderada por los contestados', ata: 'Tiempo medio que esperó quien abandonó el chat · ponderado por los abandonados' };
var ON_SUB_SIEMPRE = { aht: 'Tiempo medio de operación · ponderado por las contestadas', asa: 'Velocidad media de respuesta · ponderada por las contestadas', ata: 'Tiempo medio que esperó quien colgó · ponderado por las abandonadas' };
// El color de una cifra contra su meta: 'good', 'warn' (cerca) o 'bad'. Sin «cerca» en la ficha, solo cumple o no cumple. menor: es mejor
// un número más bajo (el abandono).
function onEstadoMeta(v, meta, cerca, menor) {
  if (v == null || meta == null) return null;
  var llega = function (x) { return menor ? v <= x : v >= x; };
  return llega(meta) ? 'good' : cerca != null && llega(cerca) ? 'warn' : 'bad';
}
function onMetrica(key, canal) {
  var M = ON_METRICAS[key];
  if (!M) return null;
  M = Object.assign({}, M, canal === 'wpp' ? ON_METRICAS_WA[key] : null);
  // La meta, la de la ficha de la campaña: el abandono y el nivel de servicio.
  var F = onFicha(), m = F.metas;
  var sub = canal === 'wpp' ? ON_SUB_SIEMPRE_WA : ON_SUB_SIEMPRE;
  if (F.comoSiempre && sub[key]) M.sub = sub[key];
  if (F.comoSiempre && key === 'n20') { delete M.cant; delete M.cantT; } // un promedio simple de días no se pasa a cantidad de llamadas
  if (F.textos && canal !== 'wpp') { if (key === 'i') M.t = F.textos.rec; M.sub = String(M.sub || '').replace('recibidas', F.textos.ent.toLowerCase()); }
  if (key === 'pb' && m.pb != null) { M.meta = m.pb; M.sub += ' · meta máx. ' + m.pb + ' %'; }
  else if (key === 'pb' && F.basico) M.sub += ' · meta sin definir';
  // En WhatsApp, Clínica Aurora no tiene meta de nivel de servicio (la de «Umbrales» es de llamadas).
  if (key === 'n20' && F.comoSiempre && canal === 'wpp') M.sub = 'Contestados en 20 s o menos · ponderado por los recibidos';
  else if (key === 'n20' && m.n20 != null) { M.meta = m.n20; M.sub = (F.comoSiempre ? 'Promedio simple de los días · meta ' : 'Meta ') + m.n20 + ' %'; }
  else if (key === 'n20' && F.basico) M.sub = 'Contestadas en 20 s o menos · meta sin definir';
  return M;
}
var ON_RT = { r3: 'a', r35: 'b', r5: 'c' };
function onValorDia(key, rows, datos, sel, unidad, canal) {
  var wa = canal === 'wpp';
  var A = onAgregar(rows, canal);
  if (key === 'tag') {
    var ag = onAgendasCdr(rows, wa ? datos.motw : datos.mot, datos.agendaCodigos), at = onAtendidasTasa(rows, canal);
    if (unidad === 'n') return ag;
    return ag == null || !at ? null : ag / at * 100;
  }
  if (key === 'ase') return wa ? onAsesoresWa(rows, datos.motw, datos.agw) : onAsesoresAgenda(rows, datos.agd, sel);
  if (ON_RT[key]) {
    var W = onRespuesta(rows, datos.wans);
    if (!W.n) return null;
    return unidad === 'n' ? W[ON_RT[key]] : W[ON_RT[key]] / W.n * 100;
  }
  if (key === 'tmow') { var T = onTmoWa(rows, datos.tmw); return T ? T.promedio : null; }
  var M = ON_METRICAS[key];
  if (unidad === 'n' && M && M.cant) return M.cant === 'a20' ? (A.a20 == null ? null : Math.round(A.a20)) : A[M.cant];
  if (key === 'i') return A.i;
  return A[key];
}
// Serie por día: { dias: [...], grupos: [{ clave, nombre, valores }] }. `porLinea`: un grupo por skill elegido;
// si no, uno solo con el total. `porMes` (15/12, «Por día / Por mes» de Inbound): `dias` trae los meses ('2026-11') y cada
// valor sale de todas las filas del mes con la misma fórmula del día (sumas y promedios ponderados, nunca promedio de días).
function onSerieMetrica(key, datos, f, porLinea, unidad, canal, porMes) {
  var wa = canal === 'wpp';
  var rows = onFiltrarFlujo(wa ? datos.wpp : datos.call, f);
  var per = function (d) { return porMes ? d.slice(0, 7) : d; };
  var dias = Object.keys(rows.reduce(function (o, r) { o[per(r.d)] = 1; return o; }, {})).sort();
  var conFilas = f.lineas.filter(function (s) { return rows.some(function (r) { return r.s === s; }); });
  var grupos = porLinea ? (wa ? onOrdenColas(conFilas) : onOrdenSkills(conFilas)).map(function (s) { return { clave: s, nombre: onNombreLinea(s, canal), skills: [s] }; })
    : [{ clave: 'total', nombre: 'Total', skills: f.lineas }];
  return {
    dias: dias,
    grupos: grupos.map(function (g) {
      return { clave: g.clave, nombre: g.nombre, valores: dias.map(function (d) {
        var del = rows.filter(function (r) { return per(r.d) === d && g.skills.indexOf(r.s) !== -1; });
        return del.length ? onValorDia(key, del, datos, g.skills, unidad, canal) : null;
      }) };
    }),
  };
}

// Tabla del tablero básico (21/12/2026): una fila por día (o por mes) con sus indicadores. Cada fila sale de todas sus llamadas,
// con las fórmulas de las tarjetas (nunca un promedio de promedios).
function onPorPeriodo(rows, porMes, canal) {
  var por = {};
  (rows || []).forEach(function (r) { var k = porMes ? r.d.slice(0, 7) : r.d; (por[k] = por[k] || []).push(r); });
  return Object.keys(por).sort().map(function (k) { var A = onAgregar(por[k], canal); A.k = k; return A; });
}

// Tabla de detalle: una fila por día y skill, ordenable.
function onDetalle(rows, orden, canal) {
  var o = orden || { k: 'd', dir: 1 };
  var wa = canal === 'wpp';
  var filas = (rows || []).map(function (r) {
    var A = onAgregar([r]);
    return { d: r.d, s: r.s, nombre: onNombreLinea(r.s, canal), i: r.i, a: r.a, b: r.b, pb: A.pb, n10: A.n10, n20: A.n20, n30: A.n30, asa: A.asa, ata: A.ata, aht: A.aht };
  });
  var orden2 = function (s) { if (!wa) return _onOrdenLinea(s); var i = onLugarCola(s); return i === -1 ? 99 : i; };
  var val = function (x) { return o.k === 'd' ? x.d + '|' + String(orden2(x.s)).padStart(2, '0') : o.k === 'nombre' ? x.nombre : x[o.k]; };
  return filas.sort(function (a, b) {
    var va = val(a), vb = val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * o.dir;
  });
}

// Formatos (como el HTML).
function onFmtN(n) { return n == null ? '—' : Math.round(n).toLocaleString('es-CO'); }
function onFmtP(v) { return v == null || !isFinite(v) ? '—' : v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; }
function onFmtM(s) { if (s == null) return '—'; s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function onFmtS(s) {
  if (s == null) return '—';
  s = Math.round(s);
  if (s < 60) return s + ' s';
  if (s < 3600) return onFmtM(s) + ' min';
  var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h + ' h ' + String(m).padStart(2, '0') + ' min';
}
function onFmtSeg1(s) { return s == null ? '—' : s.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'; }
function onFmtHm(s) { if (s == null) return '—'; s = Math.round(s); return onFmtN(Math.floor(s / 3600)) + ' h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ' min'; }

// ── Calidad (fase 4): «Resultado de los monitoreos» de la pestaña Calidad de ORLANT (calidad-panel.js), con los MISMOS
// cálculos (calidad-equipo-logic.js, la vista «Resultados del equipo» del HTML de Calidad de Edwin): solo cuentan los
// monitoreos con nota (todos los ítems calificados), escala 0–69 Crítico · 70–89 No crítico · 90–100 Sobresaliente.
var ON_CE = (typeof ceResultado === 'function') ? {
  ceResultado: ceResultado, ceMesesEfectivos: ceMesesEfectivos, ceMesFiltroDesc: ceMesFiltroDesc, ceMesesConDatos: ceMesesConDatos,
  ceMesPorDefecto: ceMesPorDefecto, ceAsesoresDe: ceAsesoresDe, ceVsEquipo: ceVsEquipo, ceOrdenSinAsesorAlFinal: ceOrdenSinAsesorAlFinal,
  ceDetalleMes: ceDetalleMes, ceMesesDetalle: ceMesesDetalle, ceResumenAsesores: ceResumenAsesores, ceClase: ceClase, ceMesLabel: ceMesLabel, ceKey: ceKey,
} : (typeof require === 'function' ? require('./calidad-equipo-logic.js') : null); // sin el script de Calidad: solo esa sección avisa
var _onCaPlantillaDe = (typeof caPlantillaDe === 'function') ? caPlantillaDe
  : (typeof require === 'function' ? require('./calidad-analisis-logic.js').caPlantillaDe : function () { return null; });

// Plantillas de la campaña que tienen monitoreos (en el orden del servidor: la principal primero) y cuántos tiene cada una.
function onCalPlantillas(cal) {
  var pls = (cal && cal.plantillas) || [], conteo = {};
  ((cal && cal.monitoreos) || []).forEach(function (m) { var q = _onCaPlantillaDe(m, pls); if (q) conteo[q.id] = (conteo[q.id] || 0) + 1; });
  return { lista: pls.filter(function (q) { return conteo[q.id]; }), conteo: conteo };
}
// La que se elige sola (como la pestaña): la que tiene más monitoreos.
function onCalPlantillaPorDefecto(cal) {
  var P = onCalPlantillas(cal);
  return P.lista.slice().sort(function (a, b) { return P.conteo[b.id] - P.conteo[a.id]; })[0] || null;
}
// Con la versión solo si otra de la lista se llama igual (la anterior y la nueva), como en la pestaña.
function onCalPlantillaNombre(q, lista) {
  return q.nombre + (lista.some(function (x) { return x.id !== q.id && x.nombre === q.nombre; }) ? ' (versión ' + (q.version || 1) + ')' : '');
}
// Diccionario: el de la plantilla con la que se califica HOY (la principal y activa); sin principal, la elegida (Fase 279).
function onCalPlantillaDicc(cal, pl) {
  var pls = (cal && cal.plantillas) || [];
  return pls.filter(function (q) { return q.principal && q.activo !== false; })[0] || pl || null;
}
// Un monitoreo «con fallas»: algún ítem en NO (Llamadas con fallas).
function onCalTieneNo(m) { var a = (m && m.answers) || {}; return Object.keys(a).some(function (n) { return a[n] === 'NO'; }); }
// Motivo de afectación: el guardado (interno) o los ítems en NO de su plantilla (lo que ve el cliente).
function onCalMotivo(m, pl) {
  if (m.extras && m.extras.motivo) return m.extras.motivo;
  return ((pl && pl.items) || []).filter(function (it) { return (m.answers || {})[it.n] === 'NO'; }).map(function (it) { return it.n + '. ' + it.label; }).join(' · ');
}
// Un solo nombre por persona: «Ana Prueba» y «ANA PRUEBA» son la misma (ceKey, como ya las agrupan las tablas), con el
// nombre de su monitoreo más reciente (el servidor los manda del más nuevo al más viejo). Así el filtro Asesor no la
// repite y elegirla trae todos sus monitoreos.
function onCalNombresUnicos(mons) {
  var canon = {};
  (mons || []).forEach(function (m) { var k = ON_CE.ceKey(m.asesor); if (!(k in canon)) canon[k] = m.asesor; });
  return (mons || []).map(function (m) { var c = canon[ON_CE.ceKey(m.asesor)]; return c === m.asesor ? m : Object.assign({}, m, { asesor: c }); });
}
// La vista entera. st: { plId, meses (null = el mes por defecto; [] = todos los meses con monitoreos), asesores (null = todos) }.
function onCalVista(cal, st, hoyMes) {
  st = st || {};
  var pls = (cal && cal.plantillas) || [], mons = onCalNombresUnicos((cal && cal.monitoreos) || []);
  var P = onCalPlantillas(cal);
  var pl = P.lista.filter(function (q) { return q.id === st.plId; })[0] || onCalPlantillaPorDefecto(cal);
  var arr = pl ? mons.filter(function (m) { var q = _onCaPlantillaDe(m, pls); return q && q.id === pl.id; }) : mons;
  var meses = st.meses ? st.meses.slice() : [ON_CE.ceMesPorDefecto(arr, hoyMes)];
  var mesesEf = ON_CE.ceMesesEfectivos(meses, arr);
  var v = ON_CE.ceResultado(arr, { meses: mesesEf, asesores: st.asesores, plantilla: pl });
  var conDatos = ON_CE.ceMesesConDatos(arr);
  var opMeses = conDatos.concat([hoyMes], meses).filter(function (m, k, a) { return m && a.indexOf(m) === k; }).sort().reverse()
    .map(function (m) { return { mes: m, on: meses.indexOf(m) !== -1, sinDatos: conDatos.indexOf(m) === -1 }; });
  var disp = ON_CE.ceAsesoresDe(arr, mesesEf);
  (st.asesores || []).forEach(function (a) { if (disp.indexOf(a) === -1) disp.push(a); });
  disp.sort(ON_CE.ceOrdenSinAsesorAlFinal(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }));
  var fallas = v.monitoreos.filter(onCalTieneNo).sort(function (a, b) { return String(b.fecha || '').localeCompare(String(a.fecha || '')) || b.id - a.id; });
  return {
    plantillas: P.lista, pl: pl, arr: arr, meses: meses, mesesEf: mesesEf, mesDesc: ON_CE.ceMesFiltroDesc(meses),
    v: v, vsEq: ON_CE.ceVsEquipo(v.porAsesor, v.kpis.promedio), opMeses: opMeses, asesores: disp, fallas: fallas,
  };
}
// Mes con el que abren «Detalle por mes» y «Resumen por asesor»: el actual si está; si no, el más reciente (o todos).
function onCalMesDialogo(meses, hoyMes) { return meses.indexOf(hoyMes) !== -1 ? hoyMes : (meses[0] || 'all'); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ON_CAMPANAS: ON_CAMPANAS, onTieneTablero: onTieneTablero, onFicha: onFicha, onCampanaActual: onCampanaActual, onLineaFicha: onLineaFicha, onUsarCampana: onUsarCampana, onMetaOcu: onMetaOcu, onLugarCola: onLugarCola, ON_METRICAS: ON_METRICAS, onLineaDeSkill: onLineaDeSkill, onNombreSkill: onNombreSkill, onOrdenSkills: onOrdenSkills,
    onSkillsDeGrupo: onSkillsDeGrupo, onGrupos: onGrupos, onGrupoActivo: onGrupoActivo, onLineasAgenda: onLineasAgenda, onAnioElegido: onAnioElegido, onFechaOk: onFechaOk, onFiltrarFlujo: onFiltrarFlujo, onAtendidasTasa: onAtendidasTasa,
    onAgregar: onAgregar, onRangos: onRangos, onAgendasCdr: onAgendasCdr, onAsesoresAgenda: onAsesoresAgenda, onOcupacion: onOcupacion, onOcupacionEstado: onOcupacionEstado,
    onAcw: onAcw, onFiltrarCdr: onFiltrarCdr, onTalk: onTalk, onMotivos: onMotivos, onValorDia: onValorDia, onSerieMetrica: onSerieMetrica, onDetalle: onDetalle, onPorPeriodo: onPorPeriodo,
    onNombreCola: onNombreCola, onOrdenColas: onOrdenColas, onColaEntrada: onColaEntrada, onNombreLinea: onNombreLinea, onNombreMotivo: onNombreMotivo,
    onRespuesta: onRespuesta, onTmoWa: onTmoWa, onAsesoresWa: onAsesoresWa, onOcupacionWa: onOcupacionWa, onSimultaneos: onSimultaneos, onMetrica: onMetrica, onEstadoMeta: onEstadoMeta, ON_RT: ON_RT,
    onAgdDisponibles: onAgdDisponibles, onAniosAgendas: onAniosAgendas, onMesesAgendas: onMesesAgendas, onAgdPerOk: onAgdPerOk, onAgendas: onAgendas, onAgendasPor: onAgendasPor,
    onMesOk: onMesOk, onInaAgg: onInaAgg, onInasistencia: onInasistencia,
    ON_CE: ON_CE, onCalPlantillas: onCalPlantillas, onCalPlantillaPorDefecto: onCalPlantillaPorDefecto, onCalPlantillaNombre: onCalPlantillaNombre, onCalPlantillaDicc: onCalPlantillaDicc,
    onCalTieneNo: onCalTieneNo, onCalMotivo: onCalMotivo, onCalNombresUnicos: onCalNombresUnicos, onCalVista: onCalVista, onCalMesDialogo: onCalMesDialogo,
    onFmtN: onFmtN, onFmtP: onFmtP, onFmtM: onFmtM, onFmtS: onFmtS, onFmtSeg1: onFmtSeg1, onFmtHm: onFmtHm,
    ON_SI: ON_SI, ON_SI_TRANSFERENCIA: ON_SI_TRANSFERENCIA, onLineaDeOpcion: onLineaDeOpcion, onOpcionSede: onOpcionSede, onOpcionPulse: onOpcionPulse, onOpcionWhatsapp3P: onOpcionWhatsapp3P, onNombreOpcion: onNombreOpcion, onSiSerie: onSiSerie, onSiPorLinea: onSiPorLinea, onSiOpciones: onSiOpciones, // 21/12/2026
  };
}
