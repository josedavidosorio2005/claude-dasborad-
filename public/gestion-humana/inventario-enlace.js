// inventario-enlace.js — 30/12/2026 (decisión del usuario; docs/pendientes.md, punto 68). Escrito a mano (NO lo genera el script): se carga después de
// inventario-gh.js. Qué usuario de SinCo es de cada persona. Lo confirma Sistemas, una sola vez por persona:
//   - en «Agentes», el botón «Usuarios de SinCo»: a quién le falta, con buscador; primero, quien tiene elementos;
//   - en la ficha de la persona, una línea con su usuario y quién lo confirmó, o «Sin confirmar»;
//   - se dice qué cuentas se parecen por el nombre, pero ninguna sale elegida: la elige y la confirma quien está en Sistemas.
// Las reglas están en el servidor (server/inv-enlace.js). Aquí no se guarda nada: ni en el documento del Inventario ni en el navegador.
/* global $, A, ACT, SINCO_INV, ask, cap, esc, findAg, fmtDT, modal, norm, toast */
(function () {
  'use strict';
  const C = SINCO_INV.enlaces;
  const ROL = { ADMIN: 'Administrador', AUX_ADMIN: 'Auxiliar administrativo', GESTION_HUMANA: 'Gestión Humana' };
  const UI = { q: '', ver: 'falta' };
  let datos = null, ficha = ''; // lo último que dijo el servidor; la persona desde cuya ficha se abrió
  const hora = (iso) => fmtDT(new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T'));
  const quien = (c) => `${c.nombre} (@${c.usuario})`, cc = (p) => (p.cedula ? ' · CC&nbsp;' + esc(p.cedula) : '');
  const elementos = (n) => (n ? n + (n === 1 ? ' elemento' : ' elementos') : 'Sin elementos');
  const listo = (p) => !!p.enlace && p.enlace.vale;
  // Las personas de la lista: las activas y, de las retiradas, solo la que todavía tenga un usuario.
  const gente = () => datos.personas.filter((p) => p.enlace || (findAg(p.id) || {}).estado !== 'Retirado');
  const faltan = () => gente().filter((p) => p.elementos && !listo(p)).length;
  const tomar = (r) => { datos = r; const b = $('#enBoton'); if (b) b.textContent = rotulo(); return r; };
  const refrescar = () => C.leer().then(tomar);
  const falla = (e) => { toast(e.message || 'No se pudo. Intente de nuevo.', true); };
  const rotulo = () => 'Usuarios de SinCo' + (datos && faltan() ? ` · ${faltan()} sin confirmar` : '');

  const estado = (p) => (listo(p) ? '<span class="pill g">Confirmado</span>' : `<span class="pill w">${p.enlace ? 'Confirmar otra vez' : 'Sin confirmar'}</span>`);
  function detalle(p) {
    const e = p.enlace;
    if (listo(p)) return `${esc(quien(e))} · Lo confirmó ${esc(e.por)} el ${esc(hora(e.cuando))}`;
    if (e) return `Era ${esc(quien(e))}. ${e.activa ? 'Cambió algo de la cuenta o de la persona.' : 'La cuenta está inactiva.'}`;
    return p.parecidas.length ? (p.parecidas.length === 1 ? 'Hay una cuenta con un nombre parecido' : `Hay ${p.parecidas.length} cuentas con un nombre parecido`) : 'Ninguna cuenta se parece por el nombre';
  }
  const boton = (p) => (p.enlace && p.enlace.mia ? '<span style="color:var(--muted);font-size:12.5px">El suyo lo cambia otra persona</span>' : listo(p) ? `<button class="btn sm" ${A('enlaceQuitar', p.id)} aria-label="Quitar el usuario de ${esc(p.nombre)}">Quitar</button>`
    : `<button class="btn sm pri" ${A('enlaceElegir', p.id)} aria-label="Elegir el usuario de ${esc(p.nombre)}">Elegir usuario</button>`);

  // ── La lista ──
  // Con internet lento el botón dice «Abriendo…». Si mientras tanto la persona se fue a otra parte, no se abre encima.
  async function abrir() {
    const b = $('#enBoton'), poner = (si, t) => { if (b) { b.disabled = si; b.textContent = t; } };
    poner(true, 'Abriendo…');
    try { await refrescar(); } catch (e) { return falla(e); } finally { poner(false, rotulo()); }
    if ($('#enBoton') && $('#modal').classList.contains('hide')) lista(); // el botón puede ser otro: la vista se pinta de nuevo si llega algo de otra persona
  }
  function lista() {
    ficha = '';
    const t = gente(), op = (v, txt, n) => `<option value="${v}" ${UI.ver === v ? 'selected' : ''}>${txt} (${n})</option>`;
    modal('Usuarios de SinCo', `<div class="note">Diga qué usuario de SinCo es de cada persona. Se confirma <b>una sola vez</b>. Con él, la persona puede elegir su equipo al pedir soporte. Más adelante servirá para firmar sus actas en SinCo; por ahora se siguen firmando en papel.</div>
      <div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="enQ" placeholder="Nombre, cédula o usuario…" value="${esc(UI.q)}"></label>
      <label class="fl"><span>Ver</span><select id="enVer">${op('falta', 'Sin confirmar', t.filter((p) => !listo(p)).length)}${op('si', 'Confirmados', t.filter(listo).length)}${op('', 'Todos', t.length)}</select></label></div>
      <div class="countline" id="enC" role="status"></div><ul class="aunica" id="enL"></ul>`, `<button class="btn ghost" ${A('closeModal')}>Cerrar</button>`);
    $('#enQ').oninput = (e) => { UI.q = e.target.value; pintar(); };
    $('#enVer').onchange = (e) => { UI.ver = e.target.value; pintar(); };
    pintar();
  }
  function pintar() {
    const q = norm(UI.q), L = gente().filter((p) => (!UI.ver || (UI.ver === 'si') === listo(p)) && (!q || norm([p.nombre, p.cedula, p.enlace ? quien(p.enlace) : ''].join(' ')).includes(q)))
      .sort((a, b) => !!b.elementos - !!a.elementos || a.nombre.localeCompare(b.nombre, 'es'));
    $('#enC').textContent = `${L.length} persona(s)`;
    $('#enL').innerHTML = L.map((p) => `<li><div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center"><div style="flex:1;min-width:210px"><b>${esc(p.nombre)}</b>${cc(p)} ${estado(p)}<small>${elementos(p.elementos)} · ${detalle(p)}</small></div>${boton(p)}</div></li>`).join('')
      || '<li class="empty">No hay personas con ese filtro.</li>';
  }

  // ── Elegir y confirmar ── Ninguna cuenta sale elegida, tampoco la que se llama igual.
  const de = (aid) => datos.personas.find((p) => p.id === aid);
  const volver = () => (ficha ? A('openAgente', ficha) : A('enlaceLista'));
  const regresar = () => { if (ficha) window.openAgente(ficha); else lista(); };
  function elegir(aid) {
    const p = de(aid), a = findAg(aid) || {}; if (!p) return;
    const op = (c) => `<option value="${c.id}" ${c.mia ? 'disabled' : ''}>${esc(quien(c))} · ${esc(ROL[c.rol] || cap(c.rol.toLowerCase()))}${c.campana ? ' · ' + esc(c.campana) : ''}${c.mia ? ' (es la suya: la confirma otra persona)' : ''}</option>`;
    const si = datos.cuentas.filter((c) => p.parecidas.includes(c.id)), no = datos.cuentas.filter((c) => !si.includes(c));
    modal('Usuario de SinCo · ' + p.nombre, `<p style="margin:0 0 12px"><b>${esc(p.nombre)}</b>${cc(p)}<br><span style="color:var(--muted)">${esc([a.cargo, a.operacion, a.sede, elementos(p.elementos)].filter(Boolean).join(' · '))}</span></p>
      <div class="f wide req"><label for="enCta">¿Con qué usuario entra a SinCo?</label><select id="enCta"><option value="">Seleccione la cuenta…</option>${si.length ? `<optgroup label="Se parecen por el nombre">${si.map(op).join('')}</optgroup><optgroup label="Las demás">${no.map(op).join('')}</optgroup>` : no.map(op).join('')}</select></div>
      <p class="aunica-n">Confírmelo con la persona: dos se pueden llamar parecido, y ese usuario servirá para firmar sus actas. Solo salen cuentas activas de empleados que nadie más tenga.</p>`,
    `<button class="btn ghost" ${volver()}>← Volver</button><button class="btn pri" ${A('enlaceConfirmar', aid)}>Confirmar usuario</button>`, true);
  }
  let guardando = false; // doble clic
  async function enviar(accion, pedir, aviso) {
    if (guardando) return;
    guardando = true;
    const b = $(`#mfoot [data-act=${accion}]`), decia = b && b.textContent, poner = (si, t) => { if (b) { b.disabled = si; b.textContent = t; } };
    const sigue = () => { if ((!b || b.isConnected) && !$('#modal').classList.contains('hide')) regresar(); }; // si la cerró o abrió otra, no se le cambia
    poner(true, 'Guardando…');
    try { tomar(await pedir()); toast(aviso); sigue(); } catch (e) {
      falla(e); poner(false, decia);
      if (e.status === 409 || e.status === 404) await refrescar().then(sigue, () => {}); // alguien más lo cambió: se muestra lo último
    } finally { guardando = false; }
  }
  async function confirmar(aid) {
    const p = de(aid), c = datos.cuentas.find((x) => String(x.id) === $('#enCta').value);
    if (!c) { toast('Seleccione la cuenta.', true); return; }
    if (!await ask(`¿El usuario <b>${esc(quien(c))}</b> es de <b>${esc(p.nombre)}</b>${p.cedula ? ', CC ' + esc(p.cedula) : ''}?`, 'Sí, es de esta persona')) return;
    await enviar('enlaceConfirmar', () => C.confirmar(aid, c.id), `Listo: ${quien(c)} es de ${p.nombre}.`);
  }
  function quitar(aid) {
    const p = de(aid); if (!p || !p.enlace) return;
    modal('Quitar el usuario de ' + p.nombre, `<p style="margin:0 0 12px">${esc(quien(p.enlace))} deja de ser de <b>${esc(p.nombre)}</b>. No se borra la cuenta ni cambia nada del Inventario.</p>
      <div class="f wide req"><label for="enMot">¿Por qué se quita?</label><textarea id="enMot" rows="3" maxlength="300" placeholder="Ej.: se había confirmado la cuenta de otra persona"></textarea></div>`,
    `<button class="btn ghost" ${volver()}>← Volver</button><button class="btn danger" ${A('enlaceQuitarYa', aid)}>Quitar</button>`, true);
  }
  async function quitarYa(aid) {
    const motivo = $('#enMot').value.trim(), p = de(aid);
    if (!motivo) { toast('Escriba por qué se quita.', true); return; }
    await enviar('enlaceQuitarYa', () => C.quitar(aid, motivo), `${p.nombre} quedó sin usuario confirmado.`);
  }

  // ── En «Agentes» y en la ficha ──
  const _vAgentes = window.vAgentes, _openAgente = window.openAgente;
  window.vAgentes = function () {
    _vAgentes();
    const z = $('#view .headrow .btns'); if (z) z.insertAdjacentHTML('beforeend', `<button class="btn" id="enBoton" ${A('enlaces')}>${rotulo()}</button>`);
    if (!datos) refrescar().catch(() => {}); // sin el dato, el botón sale sin la cuenta
  };
  window.openAgente = function (aid) {
    _openAgente(aid); ficha = aid;
    const linea = () => {
      const p = de(aid), z = $('#mbody .agdat'); if (ficha !== aid || !p || !z || $('#enFicha') || !$('#mtitle').textContent.startsWith('Agente') || !gente().includes(p)) return;
      z.insertAdjacentHTML('afterend', `<div class="note" id="enFicha" style="margin-top:12px;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center"><span style="flex:1;min-width:210px"><b>Usuario de SinCo</b> ${estado(p)}<br>${detalle(p)}</span>${boton(p)}</div>`);
    };
    if (datos && de(aid)) linea(); else refrescar().then(linea, () => {});
  };
  window.openAgDetail = window.openAgente; // la misma ficha, con los dos nombres que usa la app
  Object.assign(ACT, { enlaces: abrir, enlaceLista: lista, enlaceElegir: elegir, enlaceConfirmar: confirmar, enlaceQuitar: quitar, enlaceQuitarYa: quitarYa, openAgente: window.openAgente, openAgDetail: window.openAgente });
})();
