// inventario-equipos.js — 29/12/2026 (pedido de Sistemas). Escrito a mano (NO lo genera el script): se carga antes de la app de Edwin, que lo usa al pintar.
//   - la tarjeta «Equipos asignados» del Panel cuenta EQUIPOS COMPLETOS (una persona, un equipo), ya no elementos. Debajo: cuántas personas lo tienen incompleto
//     y cuántos elementos hay asignados en total (el número de antes);
//   - al pulsarla, la vista «Equipos asignados»: quiénes lo tienen completo y qué les falta a los demás.
// Solo lee lo que ya está en el Inventario. No cambia datos ni actas, y las otras tarjetas y la lista «Asignados» siguen contando elementos.
/* global $, A, DB, GH, IC, INV_RANGOS, S, allEq, comboAll, esc, header, ic */
(function () {
  'use strict';
  // ══ LA REGLA, solo aquí (confirmada por Sistemas, 29/12/2026) ══
  // Lo que hace falta, además del computador, para que el equipo de una persona esté completo. Lo que no está aquí no se pide: si lo tiene, se muestra.
  // Si algún día la diadema tampoco se pide con torre, se quita de ese renglón y nada más: la cuenta, la lista y el texto que lo explica salen de aquí.
  const REGLA = {
    portatil: ['mouse'], // la diadema es opcional
    torre: ['monitor', 'teclado', 'mouse', 'diadema'], // un «Todo en uno» vale por la torre y el monitor
  };
  const CON = { portatil: 'un portátil', torre: 'una torre' };
  const TODO_EN_UNO = /todo en uno|all.in.one|\baio\b/i;

  const nombre = (p) => (p === 'computador' ? 'torre o portátil' : p);
  const lleno = (v) => !['', 'N/A', 'PENDIENTE'].includes(String(v === undefined || v === null ? '' : v).trim());
  const junta = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1]);
  const cuantos = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);

  // Por cuáles vale un elemento. Uno de los tipos que crea Sistemas vale por su rango de códigos. Lo que no es parte del equipo (un celular) no vale por ninguno.
  function vale(sk, r) {
    const rango = (INV_RANGOS.rangoDe(sk, DB.tipos) || {}).clave, t = (DB.tipos || []).find((x) => x.key === sk) || {};
    if (rango === 'portatiles') return ['portatil'];
    if (rango === 'monitores') return ['monitor'];
    if (rango === 'torres') return lleno(r.serialpan) || TODO_EN_UNO.test([t.label, t.one, r.modelot, r.modelo].join(' ')) ? ['torre', 'monitor'] : ['torre'];
    return ['teclado', 'mouse', 'diadema'].includes(sk) ? [sk] : [];
  }
  // Lo que le falta a quien tiene esas partes; si no le falta nada, su equipo está completo. Dos de lo mismo cuentan una vez.
  function falta(tiene) {
    const de = Object.keys(REGLA).filter((c) => tiene.has(c)).map((c) => REGLA[c].filter((p) => !tiene.has(p)));
    if (de.length) return de.sort((a, b) => a.length - b.length)[0]; // con torre y portátil, basta con completar uno
    return ['computador', ...REGLA.torre.filter((p) => REGLA.portatil.includes(p) && !tiene.has(p))]; // sin computador: eso, y lo que piden los dos
  }
  // Las personas con alguna parte de un equipo: { a, eq: todo lo que tiene, falta }.
  function personas() {
    const de = new Map(DB.agentes.map((a) => [a.id, { a, eq: [], tiene: new Set() }]));
    allEq().forEach((x) => { const p = de.get(x.r.agenteId); if (p) { p.eq.push(x); vale(x.sk, x.r).forEach((v) => p.tiene.add(v)); } });
    return [...de.values()].filter((p) => p.tiene.size).map((p) => ({ a: p.a, eq: p.eq, falta: falta(p.tiene) }));
  }

  // La tarjeta del Panel: [vista que abre, título, número, lo de debajo].
  function tarjeta() {
    IC.equipos = IC.asignados; // el mismo dibujo de siempre
    const P = personas(), mal = P.filter((p) => p.falta.length).length, bien = P.length - mal;
    return ['equipos', 'Equipos asignados', `${bien} <small>${bien === 1 ? 'completo' : 'completos'}</small>`,
      `${cuantos(mal, 'persona', 'personas')} con el equipo incompleto<br>${cuantos(comboAll('asignados').length, 'elemento asignado', 'elementos asignados')}`];
  }

  // ── La vista ──
  // Una torre que todavía tiene guardado el serial de su pantalla (dejó de pedirse el 31/12/2026) vale también por el monitor. Si no hay ninguna, no se nombra.
  const conPantalla = () => allEq().some(({ sk, r }) => (S[sk].F.serialpan || {}).antes && lleno(r.serialpan));
  const explica = () => `Completo es ${Object.keys(REGLA).map((c) => `${CON[c]} con ${junta(REGLA[c])}`).join(', o ')}. Un «Todo en uno»${conPantalla() ? ' (o una torre con el serial de su pantalla)' : ''} vale por la torre y el monitor. Dos de lo mismo cuentan una vez.`;
  // Lo que tiene, con el computador de primero y sin repetir: «portátil, monitor (2)».
  function tieneTxt(eq) {
    const n = new Map(), pc = (x) => (vale(x.sk, x.r).some((v) => REGLA[v]) ? 0 : 1);
    eq.slice().sort((x, y) => pc(x) - pc(y)).forEach((x) => { const l = S[x.sk].one; n.set(l, (n.get(l) || 0) + 1); });
    return [...n].map(([l, c]) => (c > 1 ? `${l} (${c})` : l)).join(', ');
  }
  function renglon({ a, eq, falta: F }) {
    const e = window.GH ? GH.deAgente(a) : null, donde = [a.operacion, a.sede].filter(lleno).join(' · ');
    return `<li><div class="eqp-n"><b>${lleno(a.nombre) ? esc(a.nombre) : '<span class="pend">FALTA NOMBRE</span>'}</b>${e && e.estado === 'Retirado' ? ' <span class="pill m">Retirado</span>' : ''}${donde ? `<small>${esc(donde)}</small>` : ''}</div>
      <button class="btn sm" ${A('openAgente', a.id)} aria-label="Abrir a ${esc(a.nombre || 'esta persona')}">Abrir</button>
      <div class="eqp-q">${F.length ? `<span>Le falta:</span> ${F.map((p) => `<span class="pill w">${esc(nombre(p))}</span>`).join(' ')}` : ''}<small>Tiene: ${esc(tieneTxt(eq))}</small></div></li>`;
  }
  function vista() {
    const P = personas().sort((x, y) => String(x.a.nombre || '').localeCompare(String(y.a.nombre || ''), 'es')), mal = P.filter((p) => p.falta.length), bien = P.filter((p) => !p.falta.length);
    const total = comboAll('asignados').length, otros = total - P.reduce((n, p) => n + p.eq.length, 0), n = {};
    mal.forEach((p) => p.falta.forEach((f) => { n[f] = (n[f] || 0) + 1; }));
    const mas = Object.keys(n).sort((a, b) => n[b] - n[a]).map((f) => `${nombre(f)} (${n[f]})`);
    const lista = (titulo, L, nadie) => `<section class="card"><h3 class="enth">${titulo} (${L.length})</h3>${L.length ? `<ul class="eqp-l">${L.map(renglon).join('')}</ul>` : `<div class="empty">${nadie}</div>`}</section>`;
    $('#view').innerHTML = header('Equipos asignados', explica(), `<button class="btn" ${A('go', '*asignados')}>${ic('asignados')} Ver los elementos asignados (${total})</button>`,
      `<div class="countline">${cuantos(P.length, 'persona', 'personas')} con equipo: ${cuantos(bien.length, 'completo', 'completos')} y ${cuantos(mal.length, 'incompleto', 'incompletos')}.${mas.length ? ` Lo que falta: ${junta(mas)}.` : ''}${otros ? ` Fuera de esta cuenta: ${cuantos(otros, 'elemento asignado', 'elementos asignados')} sin persona, o de alguien que solo tiene algo que no es parte del equipo.` : ''}</div>`) +
      `<div class="grid two">${lista('Equipo incompleto', mal, 'Nadie tiene el equipo incompleto.')}${lista('Equipo completo', bien, 'Todavía nadie tiene el equipo completo.')}</div>`;
  }

  // ¿Es el tipo «Todo en uno» que creó Sistemas? Lo usa su formulario para decir «Todo en uno» y no «torre» (30/12/2026).
  const esTodoEnUno = (t) => TODO_EN_UNO.test([t.label, t.one].join(' '));

  window.INV_EQUIPOS = { REGLA, vale, falta, personas, tarjeta, vista, esTodoEnUno };
})();
