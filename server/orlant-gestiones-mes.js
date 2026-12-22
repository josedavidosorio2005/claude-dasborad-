// orlant-gestiones-mes.js — qué gestiones cuentan en la Gestión STA, Inasistencia y Ordenamiento 3P (regla definitiva de Edwin,
// 22/12/2026):
//  - por cada caso y cada mes calendario (hora de Colombia) cuenta UNA gestión: la última de ese mes, con su fecha, su codificación, su
//    asesora y sus citas de ese momento;
//  - la regla es la misma en el mes en curso y en los cerrados: la cifra de un mes no cambia al cerrarse, ni por una gestión de otro mes;
//  - regresar un caso a disponibles no quita su gestión: sigue contando la última de ese mes, aunque en las bandejas salga como disponible.
//    Si se vuelve a gestionar en el mismo mes, la nueva la reemplaza;
//  - varios meses juntos son la suma de sus meses.
// Se calcula al leer, con el historial que cada caso ya guarda: la gestión actual, en sus columnas, y las anteriores, en `prev`. No escribe
// nada. Los casos retirados no llegan aquí: ninguna lectura los trae.
'use strict';

const mesDe = (fecha) => String(fecha || '').slice(0, 7);

// `prev` con `cuenta: true` solo en las que cuentan: las pantallas suman esas y la gestión actual. fgActual: la fecha de la gestión actual,
// o vacía si el caso no está gestionado.
function marcar(prev, fgActual) {
  const delActual = mesDe(fgActual), ultima = new Map();
  const l = (prev || []).filter(Boolean);
  l.forEach((p, i) => {
    const mes = mesDe(p.fg);
    if (!mes || mes === delActual) return; // ese mes lo cuenta la gestión actual, que es la última
    if (p.historico && !p.cuenta) return; // una fila del Excel histórico sin codificación no es una gestión
    if (!ultima.has(mes) || p.fg >= l[ultima.get(mes)].fg) ultima.set(mes, i);
  });
  const si = new Set(ultima.values());
  return l.map(({ cuenta, ...p }, i) => (si.has(i) ? { ...p, cuenta: true } : p));
}

module.exports = { mesDe, marcar };
