// orlant-gestiones-mes.js — qué gestiones cuentan en la Gestión STA, Inasistencia y Ordenamiento 3P (regla definitiva de Edwin,
// 22/12/2026):
//  - por cada caso y cada mes calendario (hora de Colombia) cuenta UNA gestión: la última de ese mes, con su fecha, su codificación, su
//    asesora y sus citas de ese momento;
//  - un mes cerrado ya no cambia: ni por una gestión de otro mes, ni por regresar el caso a disponibles;
//  - en el mes en curso, un caso regresado deja de contar hasta que se vuelva a gestionar, como siempre. La gestión del Excel histórico
//    (marcada con `cuenta` al cargarla) sí cuenta aunque el caso esté disponible;
//  - varios meses juntos son la suma de sus meses.
// Se calcula al leer, con el historial que cada caso ya guarda: la gestión actual, en sus columnas, y las anteriores, en `prev`. No escribe
// nada. Los casos retirados no llegan aquí: ninguna lectura los trae.
'use strict';

const mesDe = (fecha) => String(fecha || '').slice(0, 7);

// `prev` con `cuenta: true` solo en las que cuentan: las pantallas suman esas y la gestión actual. fgActual: la fecha de la gestión actual,
// o vacía si el caso no está gestionado. hoy: ahora() de Colombia.
function marcar(prev, fgActual, hoy) {
  const enCurso = mesDe(hoy), delActual = mesDe(fgActual), ultima = new Map();
  const l = (prev || []).filter(Boolean);
  l.forEach((p, i) => {
    const mes = mesDe(p.fg);
    if (!mes || mes === delActual) return; // ese mes lo cuenta la gestión actual, que es la última
    if (mes < enCurso ? p.historico && !p.cuenta : !p.cuenta) return; // una fila del histórico sin codificación no es una gestión
    if (!ultima.has(mes) || p.fg >= l[ultima.get(mes)].fg) ultima.set(mes, i);
  });
  const si = new Set(ultima.values());
  return l.map(({ cuenta, ...p }, i) => (si.has(i) ? { ...p, cuenta: true } : p));
}
const queCuentan = (prev, fgActual, hoy) => marcar(prev, fgActual, hoy).filter((p) => p.cuenta);

module.exports = { mesDe, marcar, queCuentan };
