// malla-logic.js — Fase 358 (pedido de Edwin, 17/11): «Malla de turnos». Lógica pura compartida por
// el servidor (server/malla.js) y la interfaz. Decisiones del usuario: horario por día (el sábado
// puede ser distinto), un solo tramo por día, sin turnos nocturnos (la salida es después de la
// entrada el mismo día). La semana va de lunes a domingo y se identifica por su lunes (AAAA-MM-DD).
'use strict';

var MALLA_DIAS = [
  { n: 1, corto: 'Lun', largo: 'Lunes' }, { n: 2, corto: 'Mar', largo: 'Martes' }, { n: 3, corto: 'Mié', largo: 'Miércoles' },
  { n: 4, corto: 'Jue', largo: 'Jueves' }, { n: 5, corto: 'Vie', largo: 'Viernes' }, { n: 6, corto: 'Sáb', largo: 'Sábado' },
  { n: 7, corto: 'Dom', largo: 'Domingo' },
];
var MALLA_NOMBRE_MAX = 60;

function _mPad(n) { return (n < 10 ? '0' : '') + n; }
function _mFecha(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  var d = new Date(s + 'T00:00:00Z');
  return isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}
function _mIso(d) { return d.getUTCFullYear() + '-' + _mPad(d.getUTCMonth() + 1) + '-' + _mPad(d.getUTCDate()); }

// Lunes de la semana de una fecha AAAA-MM-DD (o null si la fecha no es válida).
function mallaLunesDe(fecha) {
  var d = _mFecha(fecha);
  if (!d) return null;
  var dow = d.getUTCDay() || 7; // 1 = lunes ... 7 = domingo
  d.setUTCDate(d.getUTCDate() - (dow - 1));
  return _mIso(d);
}
function mallaEsLunes(fecha) { return !!_mFecha(fecha) && mallaLunesDe(fecha) === fecha; }
function mallaSumarSemanas(lunes, n) {
  var d = _mFecha(lunes);
  if (!d) return null;
  d.setUTCDate(d.getUTCDate() + 7 * (Number(n) || 0));
  return _mIso(d);
}
// Fecha (AAAA-MM-DD) de un día de la semana (1 = lunes ... 7 = domingo).
function mallaFechaDelDia(lunes, dia) {
  var d = _mFecha(lunes);
  if (!d) return null;
  d.setUTCDate(d.getUTCDate() + (Number(dia) - 1));
  return _mIso(d);
}

// Fase 366 (pedido de Edwin 18/11, D1): las semanas (sus lunes) que tocan un mes AAAA-MM, para el
// selector de mes de la malla. Incluye la semana que empieza el mes anterior si el día 1 cae en ella.
function mallaSemanasDelMes(mes) {
  if (typeof mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return [];
  var primero = mes + '-01';
  var d = _mFecha(primero);
  var ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  var out = [];
  for (var l = mallaLunesDe(primero); l <= _mIso(ultimo); l = mallaSumarSemanas(l, 1)) out.push(l);
  return out;
}

var _MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
// «Semana del 16 al 22 de nov de 2026» (o «del 30 de nov al 6 de dic de 2026»).
function mallaSemanaTexto(lunes) {
  var a = _mFecha(lunes);
  if (!a) return '';
  var b = _mFecha(mallaSumarSemanas(lunes, 1)); b.setUTCDate(b.getUTCDate() - 1);
  var mA = _MESES[a.getUTCMonth()], mB = _MESES[b.getUTCMonth()];
  return 'Semana del ' + a.getUTCDate() + (mA !== mB ? ' de ' + mA : '') + ' al ' + b.getUTCDate() + ' de ' + mB + ' de ' + b.getUTCFullYear();
}

function _mHora(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }

// Pedido de Edwin (24/11): pausas activas y almuerzo de cada día del grupo. Todo es OPCIONAL: un día sin
// estos campos (como los horarios ya guardados) sigue igual. Horas del día = salida − entrada − almuerzo
// (las pausas activas no se descuentan). La semana debería sumar MALLA_META_SEMANA_H; si no, solo se avisa.
var MALLA_PAUSA1_MIN = 15; // pausa activa 1, en la mañana (duración por defecto)
var MALLA_PAUSA2_MIN = 10; // pausa activa 2, en la tarde (duración por defecto)
// Pedido de Edwin (26/11): el líder elige la duración de cada pausa activa. Los horarios guardados antes (sin
// duración) siguen con 15 y 10 min.
var MALLA_PAUSA_OPCIONES = [5, 10, 15, 20, 30];
function mallaPausaMin(t, n) {
  var v = t ? Number(t['pausa' + n + 'Min']) : NaN;
  return MALLA_PAUSA_OPCIONES.indexOf(v) !== -1 ? v : (n === 1 ? MALLA_PAUSA1_MIN : MALLA_PAUSA2_MIN);
}
var MALLA_ALMUERZO_OPCIONES = [30, 60];
var MALLA_META_SEMANA_H = 42;
function _mMin(s) { return Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)); }
function _mVacio(v) { return v === null || v === undefined || v === ''; }
// -> { dia } normalizado, o { error }.
function _mValidarPausas(v, largo) {
  var dia = { entrada: v.entrada, salida: v.salida };
  var ini = _mMin(v.entrada), fin = _mMin(v.salida);
  var dentro = function (hora, dur, nombre) {
    if (!_mHora(hora)) return (largo + ': escribe la hora de ' + nombre + ' (HH:MM) o déjala vacía').replace(' de el ', ' del ');
    if (_mMin(hora) < ini || _mMin(hora) + dur > fin) return largo + ': ' + nombre + ' debe quedar dentro del turno (' + v.entrada + ' – ' + v.salida + ')';
    return '';
  };
  var e;
  var dur = function (n) {
    var x = v['pausa' + n + 'Min'];
    if (_mVacio(x)) return n === 1 ? MALLA_PAUSA1_MIN : MALLA_PAUSA2_MIN;
    x = Number(x);
    return MALLA_PAUSA_OPCIONES.indexOf(x) !== -1 ? x : null;
  };
  var d1 = dur(1), d2 = dur(2);
  if (!_mVacio(v.pausa1) && d1 === null) return { error: largo + ': la pausa activa 1 dura ' + MALLA_PAUSA_OPCIONES.join(', ') + ' min' };
  if (!_mVacio(v.pausa2) && d2 === null) return { error: largo + ': la pausa activa 2 dura ' + MALLA_PAUSA_OPCIONES.join(', ') + ' min' };
  if (!_mVacio(v.pausa1)) { if ((e = dentro(v.pausa1, d1, 'la pausa activa 1'))) return { error: e }; dia.pausa1 = v.pausa1; dia.pausa1Min = d1; }
  if (!_mVacio(v.almuerzo)) {
    var am = Number(v.almuerzoMin);
    if (MALLA_ALMUERZO_OPCIONES.indexOf(am) === -1) return { error: largo + ': el almuerzo dura 30 min o 1 h' };
    if ((e = dentro(v.almuerzo, am, 'el almuerzo'))) return { error: e };
    dia.almuerzo = v.almuerzo; dia.almuerzoMin = am;
  }
  if (!_mVacio(v.pausa2)) { if ((e = dentro(v.pausa2, d2, 'la pausa activa 2'))) return { error: e }; dia.pausa2 = v.pausa2; dia.pausa2Min = d2; }
  // Orden del día: pausa 1 (mañana) → almuerzo → pausa 2 (tarde), sin cruzarse.
  if (dia.pausa1 && dia.almuerzo && _mMin(dia.pausa1) + d1 > _mMin(dia.almuerzo)) return { error: largo + ': la pausa activa 1 va antes del almuerzo' };
  if (dia.pausa2 && dia.almuerzo && _mMin(dia.almuerzo) + dia.almuerzoMin > _mMin(dia.pausa2)) return { error: largo + ': la pausa activa 2 va después del almuerzo' };
  if (dia.pausa1 && dia.pausa2 && _mMin(dia.pausa1) + d1 > _mMin(dia.pausa2)) return { error: largo + ': la pausa activa 1 va antes de la pausa activa 2' };
  return { dia: dia };
}
// Minutos de trabajo de un día (null = descanso): salida − entrada − almuerzo.
function mallaMinutosDia(t) {
  if (!t || !_mHora(t.entrada) || !_mHora(t.salida)) return 0;
  var m = _mMin(t.salida) - _mMin(t.entrada) - (t.almuerzo ? Number(t.almuerzoMin) || 0 : 0);
  return m > 0 ? m : 0;
}
// Horas de la semana del grupo (los 7 días; el horario de festivos no cuenta).
// -> { minutos, porDia: { n: minutos }, meta, cumple }
function mallaHorasSemana(h) {
  var porDia = {}, total = 0;
  for (var i = 0; i < MALLA_DIAS.length; i++) {
    var n = MALLA_DIAS[i].n, m = mallaMinutosDia(h ? h[n] || h[String(n)] : null);
    porDia[n] = m; total += m;
  }
  return { minutos: total, porDia: porDia, meta: MALLA_META_SEMANA_H, cumple: total === MALLA_META_SEMANA_H * 60 };
}
// Pedido de Edwin (17/12/2026, confirmado por Jairo; reglas del usuario, 18/12): el festivo trabajado cuenta 7,5 h fijas, sin
// almuerzo, aunque el horario de ese día lo tenga. El total de la semana muestra solo lo programado (los días que no son
// festivo) y su meta baja 7,5 h por cada festivo que cae en un día que el grupo trabaja (42 → 34,5 con uno). Lo trabajado en
// festivo queda aparte (festivoMin), por si se necesita.
var MALLA_FESTIVO_MIN = 450;
// h: el horario de la semana ya con los festivos encima; festivos: { n: nombre }; base: el horario del grupo sin festivos.
// -> { minutos, festivoMin, festivosHabiles, meta (minutos), cumple }
function mallaHorasSemanaFestivos(h, festivos, base) {
  var total = 0, fest = 0, nf = 0;
  for (var i = 0; i < MALLA_DIAS.length; i++) {
    var n = MALLA_DIAS[i].n, t = h ? h[n] || h[String(n)] : null;
    if (festivos && (festivos[n] || festivos[String(n)])) {
      if (base && (base[n] || base[String(n)])) nf++;
      if (mallaMinutosDia(t) > 0) fest += MALLA_FESTIVO_MIN;
    } else total += mallaMinutosDia(t);
  }
  var meta = MALLA_META_SEMANA_H * 60 - nf * MALLA_FESTIVO_MIN;
  return { minutos: total, festivoMin: fest, festivosHabiles: nf, meta: meta, cumple: total === meta };
}
// 510 -> «8 h 30 min»; 480 -> «8 h»; 0 -> «0 h».
function mallaHorasTexto(min) {
  min = Math.max(0, Math.round(Number(min) || 0));
  var h = Math.floor(min / 60), m = min % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}
// Aviso (no bloquea) si la semana no suma la meta; '' si la cumple.
function mallaAvisoHoras(h) {
  var s = mallaHorasSemana(h);
  if (s.cumple) return '';
  return 'La semana suma ' + mallaHorasTexto(s.minutos) + ' y debería sumar ' + s.meta + ' h (salida − entrada − almuerzo). Puedes guardar igual.';
}
// Pausas del día en texto corto (para la asesora): «Pausa 09:30–09:45 · Almuerzo 12:00–13:00 · Pausa 15:30–15:40»;
// '' si no hay. Desde el 26/11 cada pausa muestra su fin (la duración la elige el líder).
function _mFin(hora, min) { var f = _mMin(hora) + min; return _mPad(Math.floor(f / 60)) + ':' + _mPad(f % 60); }
function mallaPausasTexto(t) {
  if (!t) return '';
  var out = [];
  if (t.pausa1) out.push('Pausa ' + t.pausa1 + '–' + _mFin(t.pausa1, mallaPausaMin(t, 1)));
  if (t.almuerzo) {
    var fin = _mMin(t.almuerzo) + (Number(t.almuerzoMin) || 0);
    out.push('Almuerzo ' + t.almuerzo + '–' + _mPad(Math.floor(fin / 60)) + ':' + _mPad(fin % 60));
  }
  if (t.pausa2) out.push('Pausa ' + t.pausa2 + '–' + _mFin(t.pausa2, mallaPausaMin(t, 2)));
  return out.join(' · ');
}
// Pedido de Edwin (27/11): en «Mi malla» cada pausa va en su columna. Columnas en orden del día y sus rangos:
// [{ k: 'pausa1', etq: 'Pausa 1', txt: '10:30–10:45' }, …]; solo las que tiene el día (vacío en descanso).
var MALLA_COLS_PAUSA = [['pausa1', 'Pausa 1'], ['almuerzo', 'Almuerzo'], ['pausa2', 'Pausa 2']];
function mallaPausasPartes(t) {
  if (!t || !t.entrada) return [];
  return MALLA_COLS_PAUSA.filter(function (c) { return t[c[0]]; }).map(function (c) {
    var fin = c[0] === 'almuerzo' ? _mFin(t.almuerzo, Number(t.almuerzoMin) || 0) : _mFin(t[c[0]], mallaPausaMin(t, c[0] === 'pausa1' ? 1 : 2));
    return { k: c[0], etq: c[1], txt: t[c[0]] + '–' + fin };
  });
}
// Columnas de la semana: las pausas que tiene al menos un día, en orden.
function mallaColsPausaSemana(horario) {
  var hay = {};
  for (var d = 1; d <= 7; d++) mallaPausasPartes(horario && (horario[d] || horario[String(d)])).forEach(function (x) { hay[x.k] = true; });
  return MALLA_COLS_PAUSA.filter(function (c) { return hay[c[0]]; }).map(function (c) { return { k: c[0], etq: c[1] }; });
}

// Horario de un grupo: { "1": {entrada, salida} | null, ..., "7": ... }. Devuelve { ok, horario, error }
// con el horario normalizado (las 7 claves; null = no trabaja ese día).
function mallaValidarHorario(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h)) return { ok: false, error: 'Falta el horario' };
  var out = {}, alguno = false;
  for (var i = 0; i < MALLA_DIAS.length; i++) {
    var dia = MALLA_DIAS[i], v = h[String(dia.n)];
    if (v === null || v === undefined || v === '') { out[dia.n] = null; continue; }
    if (typeof v !== 'object' || !_mHora(v.entrada) || !_mHora(v.salida)) return { ok: false, error: dia.largo + ': escribe la hora de entrada y de salida (HH:MM)' };
    if (v.salida <= v.entrada) return { ok: false, error: dia.largo + ': la salida debe ser después de la entrada (no hay turnos nocturnos)' };
    var p = _mValidarPausas(v, dia.largo);
    if (p.error) return { ok: false, error: p.error };
    out[dia.n] = p.dia;
    alguno = true;
  }
  if (!alguno) return { ok: false, error: 'El grupo debe trabajar al menos un día' };
  // Fase M1 (B): horario del grupo en los festivos. Sin la clave (o null): el festivo descansa.
  var fe = h.festivo;
  if (fe !== null && fe !== undefined && fe !== '') {
    if (typeof fe !== 'object' || !_mHora(fe.entrada) || !_mHora(fe.salida)) return { ok: false, error: 'Festivos: escribe la hora de entrada y de salida (HH:MM)' };
    if (fe.salida <= fe.entrada) return { ok: false, error: 'Festivos: la salida debe ser después de la entrada (no hay turnos nocturnos)' };
    out.festivo = { entrada: fe.entrada, salida: fe.salida };
  }
  return { ok: true, horario: out };
}

// Fase M1 (B): festivos de Colombia de un año (Ley 51 de 1983, «Ley Emiliani»): los fijos, los que se
// pasan al lunes siguiente y los que dependen de la Pascua. -> [{ fecha, nombre }] ordenados.
function _mPascua(anio) { // algoritmo anónimo gregoriano (Meeus/Jones/Butcher)
  var a = anio % 19, b = Math.floor(anio / 100), c = anio % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  var mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}
function _mMasDias(d, n) { var x = new Date(d.getTime()); x.setUTCDate(x.getUTCDate() + n); return x; }
function _mAlLunes(d) { var dow = d.getUTCDay(); return dow === 1 ? d : _mMasDias(d, (8 - dow) % 7); }
// 22/12/2026 (pedido del usuario): el festivo de la Virgen de Chiquinquirá (Ley 2578 de 2026: 9 de julio, que pasa al lunes). La ley
// está demandada en la Corte Constitucional y no se conoce fallo; por eso va aparte y con sus dos fechas, no con la regla.
//  - Si la Corte la tumba: el administrador le da «Quitar» en los festivos de la Malla (sin esperar un deploy), o se borra la fecha de aquí.
//  - Si queda en firme: borrar esta lista y poner en la de abajo [_mAlLunes(F(7, 9)), 'Virgen de Chiquinquirá'], que sirve para todos los
//    años. Mientras tanto, de 2028 en adelante NO sale (sería el 10/07/2028).
var MALLA_FESTIVOS_DEMANDADOS = { '2026-07-13': 'Virgen de Chiquinquirá', '2027-07-12': 'Virgen de Chiquinquirá' };
function mallaFestivosColombia(anio) {
  anio = Number(anio);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return [];
  var F = function (m, d) { return new Date(Date.UTC(anio, m - 1, d)); };
  var p = _mPascua(anio);
  var lista = [
    [F(1, 1), 'Año Nuevo'], [_mAlLunes(F(1, 6)), 'Día de los Reyes Magos'], [_mAlLunes(F(3, 19)), 'Día de San José'],
    [_mMasDias(p, -3), 'Jueves Santo'], [_mMasDias(p, -2), 'Viernes Santo'], [F(5, 1), 'Día del Trabajo'],
    [_mMasDias(p, 43), 'Ascensión del Señor'], [_mMasDias(p, 64), 'Corpus Christi'], [_mMasDias(p, 71), 'Sagrado Corazón de Jesús'],
    [_mAlLunes(F(6, 29)), 'San Pedro y San Pablo'], [F(7, 20), 'Día de la Independencia'], [F(8, 7), 'Batalla de Boyacá'],
    [_mAlLunes(F(8, 15)), 'Asunción de la Virgen'], [_mAlLunes(F(10, 12)), 'Día de la Raza'], [_mAlLunes(F(11, 1)), 'Todos los Santos'],
    [_mAlLunes(F(11, 11)), 'Independencia de Cartagena'], [F(12, 8), 'Inmaculada Concepción'], [F(12, 25), 'Navidad'],
  ];
  return lista.map(function (x) { return { fecha: _mIso(x[0]), nombre: x[1] }; })
    .concat(Object.keys(MALLA_FESTIVOS_DEMANDADOS).filter(function (f) { return f.slice(0, 4) === String(anio); }).map(function (f) { return { fecha: f, nombre: MALLA_FESTIVOS_DEMANDADOS[f] }; }))
    .sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
}
// El horario de una semana con los festivos encima: un festivo en un día que el grupo trabaja usa el
// horario «festivo» del grupo (o descansa si el grupo no lo tiene: así queda por defecto). Un festivo en
// un día que el grupo no trabaja sigue siendo descanso. festivos: { 'AAAA-MM-DD': nombre }.
// -> { horario, festivos: { n: nombre } }
function mallaAplicarFestivos(horario, lunes, festivos) {
  var h = {}, k;
  for (k in (horario || {})) if (Object.prototype.hasOwnProperty.call(horario, k)) h[k] = horario[k];
  var marcados = {};
  for (var i = 0; i < MALLA_DIAS.length; i++) {
    var n = MALLA_DIAS[i].n, f = mallaFechaDelDia(lunes, n);
    if (!festivos || !Object.prototype.hasOwnProperty.call(festivos, f)) continue;
    marcados[n] = festivos[f];
    var t = h[n] || h[String(n)] || null;
    delete h[String(n)];
    h[n] = t ? (h.festivo || null) : null;
  }
  return { horario: h, festivos: marcados };
}

function mallaNombreValido(n) {
  return typeof n === 'string' && n.trim().length >= 1 && n.trim().length <= MALLA_NOMBRE_MAX;
}

// Texto del turno de un día: «07:00 – 16:00» o «Descanso».
function mallaTurnoTexto(t) { return t && t.entrada ? t.entrada + ' – ' + t.salida : 'Descanso'; }

// ── 11/12/2026 (rediseño de la malla, pedido del usuario): calendario semanal y panel del día ──
// Errores de un día, por campo, para mostrarlos junto a cada campo del panel (antes salía un solo error arriba de la
// ventana, lejos del grupo). {} = sin errores. Mismas reglas que mallaValidarHorario (que sigue siendo la que manda al
// guardar, y el servidor la repite).
function mallaErroresDia(t) {
  var e = {};
  if (!t) return e;
  if (!_mHora(t.entrada)) e.entrada = 'Escribe la hora de entrada';
  if (!_mHora(t.salida)) e.salida = 'Escribe la hora de salida';
  if (!e.entrada && !e.salida && t.salida <= t.entrada) e.salida = 'La salida debe ser después de la entrada (no hay turnos nocturnos)';
  if (e.entrada || e.salida) return e;
  var ini = _mMin(t.entrada), fin = _mMin(t.salida);
  var am = Number(t.almuerzoMin) || 60, d1 = mallaPausaMin(t, 1), d2 = mallaPausaMin(t, 2);
  [['pausa1', t.pausa1, d1, 'La pausa activa 1'], ['almuerzo', t.almuerzo, am, 'El almuerzo'], ['pausa2', t.pausa2, d2, 'La pausa activa 2']].forEach(function (p) {
    if (_mVacio(p[1])) return;
    if (!_mHora(p[1])) { e[p[0]] = 'Escribe la hora (HH:MM) o quítala'; return; }
    if (_mMin(p[1]) < ini || _mMin(p[1]) + p[2] > fin) e[p[0]] = p[3] + ' queda fuera del turno (' + t.entrada + ' – ' + t.salida + ')';
  });
  if (!e.pausa1 && !e.almuerzo && t.pausa1 && t.almuerzo && _mMin(t.pausa1) + d1 > _mMin(t.almuerzo)) e.pausa1 = 'La pausa activa 1 va antes del almuerzo';
  if (!e.pausa2 && !e.almuerzo && t.pausa2 && t.almuerzo && _mMin(t.almuerzo) + am > _mMin(t.pausa2)) e.pausa2 = 'La pausa activa 2 va después del almuerzo';
  if (!e.pausa1 && !e.pausa2 && t.pausa1 && t.pausa2 && _mMin(t.pausa1) + d1 > _mMin(t.pausa2)) e.pausa2 = 'La pausa activa 2 va después de la pausa activa 1';
  return e;
}
// Atajos del panel: copia el horario de un día (o el descanso) a otros días. No toca el horario de festivos.
function mallaCopiarDia(horario, desde, dias) {
  var h = JSON.parse(JSON.stringify(horario || {}));
  var t = h[desde] !== undefined ? h[desde] : null;
  dias.forEach(function (n) { h[n] = t ? JSON.parse(JSON.stringify(t)) : null; });
  return h;
}
// ¿Cambió un día? (para listar los cambios antes de guardar). Compara solo lo que se guarda.
function _mDiaClave(t) {
  if (!t || !t.entrada) return '';
  return [t.entrada, t.salida, t.pausa1 || '', t.pausa1 ? mallaPausaMin(t, 1) : '', t.almuerzo || '', t.almuerzo ? Number(t.almuerzoMin) || 60 : '', t.pausa2 || '', t.pausa2 ? mallaPausaMin(t, 2) : ''].join('|');
}
function mallaDiasCambiados(antes, despues) {
  return MALLA_DIAS.filter(function (d) { return _mDiaClave((antes || {})[d.n]) !== _mDiaClave((despues || {})[d.n]); }).map(function (d) { return d.n; });
}
// Bloque del calendario: { rango: '07:00–16:00', detalle: 'Almuerzo 12:00 · 2 pausas', horas: '8 h' }; null = descanso.
function mallaBloqueDia(t) {
  if (!t || !t.entrada) return null;
  var det = [], np = (t.pausa1 ? 1 : 0) + (t.pausa2 ? 1 : 0);
  if (t.almuerzo) det.push('Almuerzo ' + t.almuerzo);
  if (np) det.push(np === 1 ? '1 pausa' : np + ' pausas');
  return { rango: t.entrada + '–' + t.salida, detalle: det.join(' · '), horas: mallaHorasTexto(mallaMinutosDia(t)) };
}
// Horario de UNA persona en la semana, como lo arma el servidor para «Mi malla» (malla.turnoDe): el del grupo, los
// festivos encima (descansa, salvo horario de festivo) y encima de todo sus horarios especiales.
// festivosSemana: [{ fecha, nombre }]; ajustes: [{ fecha, turno }] (turno null = descanso).
// -> { horario, especiales: [n], festivos: { n: nombre } }
function mallaHorarioPersona(horarioGrupo, lunes, festivosSemana, ajustes) {
  var fmap = {};
  (festivosSemana || []).forEach(function (f) { fmap[f.fecha] = f.nombre; });
  var fe = mallaAplicarFestivos(horarioGrupo || {}, lunes, fmap), h = fe.horario, especiales = [];
  (ajustes || []).forEach(function (a) {
    for (var i = 0; i < MALLA_DIAS.length; i++) {
      var n = MALLA_DIAS[i].n;
      if (mallaFechaDelDia(lunes, n) === a.fecha) { h[n] = a.turno || null; if (especiales.indexOf(n) === -1) especiales.push(n); }
    }
  });
  return { horario: h, especiales: especiales, festivos: fe.festivos };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MALLA_DIAS: MALLA_DIAS, MALLA_NOMBRE_MAX: MALLA_NOMBRE_MAX, mallaPausasPartes: mallaPausasPartes, mallaColsPausaSemana: mallaColsPausaSemana,
    mallaLunesDe: mallaLunesDe, mallaEsLunes: mallaEsLunes, mallaSumarSemanas: mallaSumarSemanas, mallaFechaDelDia: mallaFechaDelDia, mallaSemanasDelMes: mallaSemanasDelMes,
    mallaSemanaTexto: mallaSemanaTexto, mallaValidarHorario: mallaValidarHorario, mallaNombreValido: mallaNombreValido, mallaTurnoTexto: mallaTurnoTexto,
    mallaFestivosColombia: mallaFestivosColombia, mallaAplicarFestivos: mallaAplicarFestivos, // Fase M1 (B)
    // Pedido de Edwin (24/11): pausas, almuerzo y horas.
    MALLA_PAUSA1_MIN: MALLA_PAUSA1_MIN, MALLA_PAUSA2_MIN: MALLA_PAUSA2_MIN, MALLA_PAUSA_OPCIONES: MALLA_PAUSA_OPCIONES, mallaPausaMin: mallaPausaMin, MALLA_ALMUERZO_OPCIONES: MALLA_ALMUERZO_OPCIONES, MALLA_META_SEMANA_H: MALLA_META_SEMANA_H,
    mallaMinutosDia: mallaMinutosDia, mallaHorasSemana: mallaHorasSemana, MALLA_FESTIVO_MIN: MALLA_FESTIVO_MIN, mallaHorasSemanaFestivos: mallaHorasSemanaFestivos, mallaHorasTexto: mallaHorasTexto, mallaAvisoHoras: mallaAvisoHoras, mallaPausasTexto: mallaPausasTexto,
    // 11/12 (rediseño): calendario y panel del día.
    mallaErroresDia: mallaErroresDia, mallaCopiarDia: mallaCopiarDia, mallaDiasCambiados: mallaDiasCambiados, mallaBloqueDia: mallaBloqueDia, mallaHorarioPersona: mallaHorarioPersona,
  };
}
