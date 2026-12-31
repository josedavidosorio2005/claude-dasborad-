// inventario-firma.js — 30/12/2026 (docs/pendientes.md, punto 68). Escrito a mano (NO lo genera el script): se carga después de inventario-enlace.js.
// En «Actas», Sistemas le pide a la persona que firme su acta en SinCo, y ahí mismo ve si está pendiente o si no está de acuerdo. Qué acta se puede
// firmar, y quién, lo decide siempre el servidor (server/inv-firmas.js). Imprimirla y subirla firmada sigue igual, para quien no tenga usuario.
(function () {
  'use strict';
  const C = SINCO_INV.firmas, TIPOS = ['entrega', 'devolucion', 'cambio'], CADA = 30000;
  let datos = {}, leido = 0, ocupado = false; // lo último que dijo el servidor y cuándo; doble clic
  const hora = (iso) => fmtDT(new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T'));
  const tomar = (r) => { datos = (r && r.firmas) || {}; leido = Date.now(); };
  const falla = (e) => { toast(e.message || 'No se pudo. Intente de nuevo.', true); };

  // Lo que se le suma a la fila de un acta, o null si no es de las que firma una persona.
  function fila(a) {
    if (!a || actaSt(a) !== 'firmar' || !TIPOS.includes(a.tipo) || !a.agenteId) return null;
    const p = datos[a.id], abierta = !!p && p.estado === 'pendiente';
    const dice = !p ? '' : abierta ? 'Firma pedida el ' + hora(p.pedidoAt) : p.estado === 'desacuerdo' ? 'No está de acuerdo: ' + p.motivo : 'Pedido de firma anulado: ' + p.motivo;
    return {
      dice: dice && `<br><small style="display:inline-block;max-width:220px;white-space:normal;color:var(--${p.estado === 'desacuerdo' ? 'bad' : 'muted'})">${esc(dice)}</small>`,
      boton: `<button class="btn sm" ${A(abierta ? 'firmaAnular' : 'firmaPedir', a.id)} aria-label="${abierta ? 'Anular el pedido de firma del' : 'Pedir la firma del'} acta ${esc(a.numero)}">${abierta ? 'Anular pedido' : 'Pedir firma'}</button>`,
    };
  }
  const _drawActas = window.drawActas, _vActas = window.vActas;
  window.drawActas = function () {
    _drawActas();
    $$('#acw tr[data-ac]').forEach((tr) => {
      const f = fila(DB.actas.find((x) => x.id === tr.dataset.ac)); if (!f) return;
      tr.querySelector('td:nth-child(6)').insertAdjacentHTML('beforeend', f.dice);
      tr.querySelector('td.act span').insertAdjacentHTML('afterbegin', f.boton);
    });
  };
  // Al abrir «Actas» se pregunta una vez; si se vuelve a pintar enseguida, no se repite.
  window.vActas = function () {
    _vActas();
    if (Date.now() - leido < CADA) return;
    leido = Date.now();
    C.leer().then((r) => { tomar(r); if ($('#acw')) window.drawActas(); }, () => { leido = 0; }); // sin el dato, la lista sale como siempre
  };
  if (ACT.vActas) ACT.vActas = window.vActas;

  async function pedir(id) {
    if (ocupado) return;
    ocupado = true;
    const b = $(`#acw tr[data-ac="${id}"] [data-act=firmaPedir]`); if (b) { b.disabled = true; b.textContent = 'Pidiendo…'; }
    try { tomar(await C.pedir(id)); toast(`Listo: se le pidió la firma a ${datos[id].firmante}.`); } catch (e) { falla(e); } finally { ocupado = false; if ($('#acw')) window.drawActas(); }
  }
  function anular(id) {
    const a = DB.actas.find((x) => x.id === id); if (!a) return;
    modal('Anular el pedido de firma', `<p style="margin:0 0 12px"><b>${esc(a.nombre)}</b> ya no podrá firmar en SinCo el acta <b>${esc(a.numero)}</b>. El acta no se borra, y la firma se puede volver a pedir.</p>
      <div class="f wide req"><label for="fiMot">¿Por qué se anula?</label><textarea id="fiMot" rows="3" maxlength="500" placeholder="Ej.: la va a firmar en papel"></textarea></div>`,
    `<button class="btn ghost" ${A('closeModal')}>Volver</button><button class="btn danger" ${A('firmaAnularYa', id)}>Anular el pedido</button>`, true);
  }
  async function anularYa(id) {
    const motivo = $('#fiMot').value.trim(), b = $('#mfoot [data-act=firmaAnularYa]');
    if (!motivo) { toast('Escriba por qué se anula.', true); return; }
    if (ocupado) return;
    ocupado = true; if (b) { b.disabled = true; b.textContent = 'Guardando…'; }
    try { tomar(await C.anular(id, motivo)); toast('Pedido de firma anulado.'); if ((!b || b.isConnected) && !$('#modal').classList.contains('hide')) closeModal(); } catch (e) { falla(e); if (b) { b.disabled = false; b.textContent = 'Anular el pedido'; } } finally { ocupado = false; if ($('#acw')) window.drawActas(); }
  }
  // El código QR de un acta con la firma pedida, o null. Lleva la dirección de SinCo y el número del pedido, que es al azar: nada de la persona ni del acta. Sin iniciar sesión no abre nada.
  const abierto = (a) => { const p = a && !a.firmada && datos[a.id]; return p && p.estado === 'pendiente' ? p : null; };
  const enlace = (p) => new URL('../?firma=' + p.id, location.href).href;
  const qr = (a) => (abierto(a) ? qrMatriz(enlace(abierto(a))) : null);
  window.INV_FIRMA = { fila, qr };
  Object.assign(ACT, { firmaPedir: pedir, firmaAnular: anular, firmaAnularYa: anularYa });
  if (location.hash === '#actas') vActas(); // abierto desde la campana: la lista se pintó antes de cargar este archivo
})();
