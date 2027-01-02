// inventario-acta-unica.js — 29/12/2026 (pedido de Sistemas). Escrito a mano (NO lo genera el script): se carga antes de la app de Edwin, que lo usa al pintar.
//   - «Una sola acta con todo», en la ficha de la persona y en «Actas pendientes»: el acta de entrega de siempre, con todo lo que la persona tiene asignado hoy;
//   - al subirla firmada, las actas de ENTREGA pendientes que cubre por completo quedan firmadas con ese mismo archivo («Firmada con el acta N.º X»). Antes de guardar se ve cuáles.
//     No se borran ni cambian de número. Las de devolución y las de cambio no se cierran con ella;
//   - si se quita ese archivo, o se anula el acta, las que cerró vuelven a pendientes;
//   - el PDF lista las actas que reúne, para que quien firma las vea (pedido del usuario, 30/12/2026).
// Las que cubre se anotan al generarla (`cubre`): un acta de después nunca se cierra con ella, aunque sea del mismo elemento. Cuáles son, cómo se cierran y cómo sale la hoja están en
// inventario-acta.js, que usa también el servidor cuando la persona firma en SinCo.
/* global $, A, DB, IDB, INV_ACTA, INV_COD, ask, closeModal, esc, findAg, fmtDT, ic, itemsDe, log, modal, nowLocal, pdfActa, render, save, strip, toast, today, verHistAg */
(function () {
  'use strict';
  const MOTIVO = 'Una sola acta con todo lo asignado';
  const actas = (n) => n + (n === 1 ? ' acta de entrega' : ' actas de entrega');
  const pendiente = INV_ACTA.pendiente;
  // Las actas de entrega pendientes de esa persona: las que esos elementos cubren por completo y las que no.
  function pendientes(aid, items) {
    const K = new Set(items.map((i) => i.key)), P = DB.actas.filter((a) => a.agenteId === aid && pendiente(a)), si = (a) => a.items.length > 0 && a.items.every((i) => K.has(i.key));
    return { si: P.filter(si), no: P.filter((a) => !si(a)) };
  }
  const lista = (L) => `<ul class="aunica">${L.map((a) => `<li><b>${esc(a.numero)}</b> · ${esc(fmtDT(a.creada))}<small>${esc(a.items.map((i) => i.elem + ' ' + i.codigo).join(', '))}</small></li>`).join('')}</ul>`;

  // ── La ventana ── `aid`: la persona, si se abre desde su ficha. Desde «Actas pendientes» se elige aquí.
  function abrir(aid) {
    const P = (aid ? [findAg(aid)] : DB.agentes.slice().sort((x, y) => String(x.nombre).localeCompare(String(y.nombre), 'es'))).filter((a) => a && itemsDe(a.id).length);
    if (!P.length) { toast(aid ? 'Esta persona no tiene elementos asignados.' : 'Nadie tiene elementos asignados.', true); return; }
    const n = (a) => { const k = pendientes(a.id, []).no.length; return k ? ` · ${actas(k)} por firmar` : ''; };
    modal('Una sola acta con todo', `<div class="note">Reúne en una sola acta de entrega <b>todo lo que la persona tiene asignado hoy</b>. Cuando la persona la firme en SinCo, o al subirla firmada, sus actas de entrega pendientes que cubre por completo quedan firmadas con ese mismo archivo.</div>
      <div class="fg"><div class="f wide req"><label for="auAg">Persona</label><select id="auAg"${aid ? ' disabled' : ''}>${aid ? '' : '<option value="">Seleccione la persona…</option>'}${P.map((a) => `<option value="${esc(a.id)}"${a.id === aid ? ' selected' : ''}>${esc(a.nombre || 'Sin nombre')} · CC ${esc(a.cedula || 'sin cédula')}${n(a)}</option>`).join('')}</select></div>
      <div class="f"><label for="auFecha">Fecha</label><input type="date" id="auFecha" value="${today()}"></div><div class="f"><label for="auTec">Entrega (Tecnología)</label><input id="auTec" value="${esc(DB.user || '')}"></div></div>
      <div id="auLo" style="margin-top:14px"></div>
      <div class="f wide"><label for="auObs">Observaciones</label><textarea id="auObs" rows="3">Reúne todos los elementos que la persona tiene asignados a la fecha.</textarea></div>`,
    `${aid ? `<button class="btn ghost" ${A('openAgente', aid)}>← Volver</button>` : `<button class="btn ghost" ${A('closeModal')}>Cancelar</button>`}<button class="btn pri" ${A('generarUnica')}>${ic('pdf')} Generar PDF para firmar</button>`, 'lg');
    const pintar = () => {
      const id = aid || $('#auAg').value, its = id ? itemsDe(id) : [], C = pendientes(id, its);
      $('#auLo').innerHTML = !id ? '' : `<fieldset><legend>Elementos del acta (${its.length})</legend><div class="tablewrap" style="max-height:none"><table class="t"><thead><tr><th>Elemento</th><th>Código</th><th>Descripción</th><th>Serial</th></tr></thead><tbody>${its.map((i) => `<tr style="cursor:default"><td><b>${esc(i.elem)}</b></td><td class="code">${esc(i.codigo)}</td><td style="white-space:normal">${esc(i.desc)}</td><td>${esc(i.serial || '')}</td></tr>`).join('')}</tbody></table></div></fieldset>
        <fieldset><legend>Al quedar firmada se cierran (${C.si.length})</legend>${C.si.length ? lista(C.si) + '<p class="aunica-n">El PDF también las lista.</p>' : '<p class="aunica-n">Esta persona no tiene actas de entrega pendientes con estos elementos.</p>'}</fieldset>
        ${C.no.length ? `<fieldset><legend>Siguen pendientes (${C.no.length})</legend>${lista(C.no)}<p class="aunica-n">${C.no.length === 1 ? 'Tiene' : 'Tienen'} algo que la persona ya no tiene asignado.</p></fieldset>` : ''}`;
    };
    $('#auAg').onchange = pintar; pintar();
  }
  let generando = false; // doble clic: mientras el servidor pone el número, la ventana sigue abierta
  async function generar() {
    if (generando) return;
    const aid = $('#auAg').value, a = aid && findAg(aid);
    if (!a) { toast('Seleccione la persona.', true); return; }
    const its = itemsDe(aid); if (!its.length) { toast('Esta persona no tiene elementos asignados.', true); return; }
    const acta = { ...INV_COD.acta(), tipo: 'entrega', todo: true, cubre: pendientes(aid, its).si.map((x) => x.id), fecha: $('#auFecha').value || today(), agenteId: aid, nombre: a.nombre, cedula: a.cedula, operacion: a.operacion || '', sede: a.sede || '',
      entrega: $('#auTec').value.trim(), obs: $('#auObs').value.trim(), motivo: MOTIVO, items: its.map(strip), creada: nowLocal(), generada: true, generadaEn: nowLocal(), firmada: null };
    DB.actas.unshift(acta); log('Acta generada', 'agente', a.cedula, `${acta.numero} · ${MOTIVO} · ${its.length} elemento(s)`); save();
    generando = true;
    try { if (!await INV_COD.numeradas([acta])) return; } finally { generando = false; }
    pdfActa(acta); closeModal(); render(); toast(`Acta ${acta.numero} generada con ${its.length} elemento(s). Imprímala, hágala firmar y súbala en Actas.`);
  }

  // ── Al subirla firmada ──
  const cubiertas = (u) => INV_ACTA.cubiertas(DB.actas, u);
  // Antes de guardar: cuáles se van a cerrar. Devuelve sus id, o null si la persona se devuelve (no se sube nada). Un acta de las de siempre no cierra otras: no pregunta.
  async function confirmar(u) {
    const L = u && u.todo ? cubiertas(u) : []; if (!L.length) return [];
    const otras = pendientes(u.agenteId, []).no.filter((a) => a.id !== u.id && !L.includes(a));
    return await ask(`Al guardar el acta <b>${esc(u.numero)}</b> firmada, ${L.length === 1 ? 'esta acta de entrega queda' : `estas ${L.length} actas de entrega quedan`} <b>Firmada${L.length === 1 ? '' : 's'}</b> con el mismo archivo:${lista(L)}${otras.length ? `${otras.length === 1 ? 'Esta sigue pendiente, porque tiene' : 'Estas siguen pendientes, porque tienen'} algo que no está en esta acta o que se entregó después:${lista(otras)}` : ''}`,
      `Guardar y cerrar ${actas(L.length)}`) ? L.map((a) => a.id) : null;
  }
  // Las que la persona vio, si siguen pendientes. Conservan su número; el archivo es el de la única.
  const cerrar = (u, ids) => INV_ACTA.cerrar(DB.actas, u, ids);

  // ── Si se quita el archivo o se anula el acta ──
  const reabrir = (fileId) => DB.actas.forEach((a) => { if (a.firmada && a.firmada.fileId === fileId) a.firmada = null; });
  const cerradasCon = (u) => DB.actas.filter((a) => a.firmada && a.firmada.con === u.id);
  const vuelven = (L) => (L.length ? ` ${L.length === 1 ? 'Esta acta vuelve' : 'Estas actas vuelven'} a pendientes:${lista(L)}` : '');
  const unicaDe = (f) => f && DB.actas.find((a) => a.todo && a.firmada && !a.firmada.con && a.firmada.fileId === f.fileId);
  // La firma es de la hoja completa: se quita de todos sus elementos a la vez, no de uno solo.
  async function quitar(f) {
    const u = unicaDe(f), L = cerradasCon(u);
    if (!await ask(`¿Quitar el acta firmada <b>${esc(f.fileName)}</b>? Es una sola acta con todo (<b>${esc(u.numero)}</b>): se quita de sus ${u.items.length} elemento(s) y queda por firmar.${vuelven(L)}`, 'Quitar', true)) return;
    try { await IDB.del(f.fileId); } catch (e) { console.error(e); }
    DB.firmas = DB.firmas.filter((x) => x.fileId !== f.fileId); reabrir(f.fileId);
    log('Acta firmada quitada', 'agente', u.cedula, [u.numero, ...L.map((a) => a.numero)].join(', ') + (L.length ? ' vuelven' : ' vuelve') + ' a pendientes'); save(); verHistAg(f.agenteId);
  }
  // Lo que dice la pregunta de anular un acta firmada, además de lo de siempre.
  const alAnular = (a) => (a.firmada.con ? ` ${esc(a.firmada.nota)}: ese archivo no se borra.` : ' También se quitará el PDF firmado asociado.' + vuelven(cerradasCon(a)));

  window.INV_UNICA = { boton: (aid, clase = '') => `<button class="btn${clase}" ${aid ? A('actaUnica', aid) : A('actaUnica')}>${ic('pdf')} Una sola acta con todo</button>`, abrir, generar, confirmar, cerrar, unicaDe, quitar, reabrir, alAnular };
})();
