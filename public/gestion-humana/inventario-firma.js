// inventario-firma.js — 30/12/2026 (docs/pendientes.md, punto 68). Escrito a mano (NO lo genera el script): se carga después de inventario-enlace.js.
// Sistemas le pide a la persona que firme su acta en SinCo:
//   - al generarla, con la casilla «Pedir firma en SinCo», al lado del botón que la genera; o después, en «Actas», con «Pedir firma»;
//   - sale una ventana con el código QR, que cambia sola cuando la persona firma o dice que no está de acuerdo. En «Actas», «Ver código» la vuelve a abrir;
//   - un acta ya firmada se abre solo para leerla.
// Qué acta se puede firmar, y quién, lo decide siempre el servidor (server/inv-firmas.js). Imprimirla y subirla firmada sigue igual, para quien no tenga usuario.
(function () {
  'use strict';
  const C = SINCO_INV.firmas, TIPOS = ['entrega', 'devolucion', 'cambio'], CADA = 30000;
  let datos = {}, pueden = null, leido = 0, ocupado = false; // lo último que dijo el servidor (pedidos y personas con usuario confirmado) y cuándo; doble clic
  const hora = (iso) => fmtDT(new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', 'T'));
  const tomar = (r) => { datos = (r && r.firmas) || {}; if (r && r.pueden) pueden = new Set(r.pueden); leido = Date.now(); };
  const deId = (id) => DB.actas.find((x) => x.id === id), firmable = (a) => !!a && TIPOS.includes(a.tipo) && !!a.agenteId;
  const abierto = (a) => { const p = a && !a.firmada && datos[a.id]; return p && p.estado === 'pendiente' ? p : null; };
  const porque = (p) => (p.estado === 'desacuerdo' ? 'No está de acuerdo: ' : 'Pedido de firma anulado: ') + p.motivo;

  // ── En «Actas» ── Lo que se le suma a la fila de un acta, o null si no es de las que firma una persona. Si se le quitó la firma, vuelve a empezar.
  function fila(a) {
    if (!firmable(a) || actaSt(a) !== 'firmar') return null;
    const p = datos[a.id], si = !!abierto(a), dice = !p || p.estado === 'firmada' ? '' : si ? 'Firma pedida el ' + hora(p.pedidoAt) : porque(p);
    return {
      dice: dice && `<br><small style="display:inline-block;max-width:220px;white-space:normal;color:var(--${p.estado === 'desacuerdo' ? 'bad' : 'muted'})">${esc(dice)}</small>`,
      boton: `<button class="btn sm" ${A(si ? 'firmaVer' : 'firmaPedir', a.id)} aria-label="${si ? 'Ver el código para firmar el' : 'Pedir la firma del'} acta ${esc(a.numero)}">${si ? 'Ver código' : 'Pedir firma'}</button>`,
    };
  }
  const _drawActas = window.drawActas, _vActas = window.vActas;
  window.drawActas = function () {
    _drawActas();
    $$('#acw tr[data-ac]').forEach((tr) => {
      const f = fila(deId(tr.dataset.ac)); if (!f) return;
      tr.querySelector('td:nth-child(6)').insertAdjacentHTML('beforeend', f.dice);
      tr.querySelector('td.act span').insertAdjacentHTML('afterbegin', f.boton);
    });
  };
  // Si alguien firmó mientras tanto, lo que hay en esta pantalla está atrasado: se trae lo último, una vez por pedido.
  const traidas = new Set();
  async function alDia() {
    const L = DB.actas.filter((a) => !a.firmada && datos[a.id] && datos[a.id].estado === 'firmada' && !traidas.has(datos[a.id].id));
    if (!L.length) return;
    L.forEach((a) => traidas.add(datos[a.id].id));
    await C.traer().catch(() => { L.forEach((a) => traidas.delete(datos[a.id] && datos[a.id].id)); });
  }
  // Al abrir «Actas» se pregunta una vez; si se vuelve a pintar enseguida, no se repite.
  window.vActas = function () {
    _vActas();
    $$('#view p').forEach((x) => { x.textContent = x.textContent.replace('hazla firmar y súbela escaneada', 'pide la firma en SinCo, o hazla firmar en papel y súbela escaneada'); });
    if (Date.now() - leido < CADA) return;
    leido = Date.now();
    C.leer().then(async (r) => { tomar(r); await alDia(); if ($('#acw')) window.drawActas(); }, () => { leido = 0; }); // sin el dato, la lista sale como siempre
  };

  // ── Pedirla ── Devuelve '' o por qué no se pudo.
  const pedirla = (id) => C.pedir(id).then((r) => { tomar(r); return ''; }, (e) => e.message || 'No se pudo. Intente de nuevo.');
  async function pedir(id) {
    if (ocupado) return;
    ocupado = true;
    const enVentana = seVe(id), b = $(`${enVentana ? '#mfoot' : `#acw tr[data-ac="${id}"]`} [data-act=firmaPedir]`); if (b) { b.disabled = true; b.textContent = 'Pidiendo…'; }
    const error = await pedirla(id);
    ocupado = false; if ($('#acw')) window.drawActas();
    if (error && !enVentana) return toast(error, true);
    if (enVentana ? seVe(id) : $('#modal').classList.contains('hide')) ver(id, error); // si mientras tanto abrió otra ventana, no se le cambia
    if (!error) toast(`Listo: se le pidió la firma a ${datos[id].firmante}.`);
  }

  // ── La ventana con el código ──
  // Lleva la dirección de SinCo y el número del pedido, que es al azar: nada de la persona ni del acta. Sin iniciar sesión no abre nada.
  const enlace = (p) => new URL('../?firma=' + p.id, location.href).href;
  let viendo = '', vez = 0; // el acta de la ventana; cada vez que se abre deja de contar la anterior
  const seVe = (id) => viendo === id && !!$('#fiV') && !$('#modal').classList.contains('hide');
  function ver(id, error) {
    const a = deId(id); if (!a) return;
    viendo = id; modal('Firma del acta ' + a.numero, '<div id="fiV"></div>', '', true); pintarVer(error);
    if (!error && abierto(a)) seguir(id);
  }
  function pintarVer(error) {
    const a = deId(viendo), p = datos[viendo], si = !error && abierto(a), cerrarla = `<button class="btn ghost" ${A('closeModal')}>Cerrar</button>`;
    const persona = `<p style="margin:0 0 12px"><b>${esc(a.nombre)}</b><br><span style="color:var(--muted)">Acta de ${esc(ACTA_T[a.tipo].t.toLowerCase())} · ${a.items.length} elemento(s)</span></p>`;
    const estado = (clase, t) => `<div class="note ${clase}" role="status" style="margin:0">${t}</div>`, firmada = a.firmada || (p && p.estado === 'firmada');
    const dice = firmada ? estado('', `✅ <b>Firmada</b>${a.firmada ? ' el ' + esc(fmtDT(a.firmada.fecha)) : ''}. Quedó en «Actas firmadas».`)
      : error ? estado('w', `El acta quedó guardada, pero no se pidió la firma. ${esc(error)}`)
        : si ? `<div style="width:min(240px,64vw);margin:0 auto 14px;border-radius:12px;overflow:hidden">${qrSvg(enlace(si), 'Código para firmar el acta ' + a.numero)}</div>
          <ol style="margin:0 0 12px;padding-left:22px;line-height:1.6"><li>La persona escanea el código con la cámara de su celular.</li><li>Entra a SinCo con su usuario y su contraseña.</li><li>Lee el acta y la firma.</li></ol>
          <p style="margin:0 0 12px;color:var(--muted)">También puede firmar en el computador: en su SinCo ya le salió el aviso, en «Mis actas por firmar».</p>${estado('', '⏳ Esperando la firma… Esta ventana cambia sola.')}`
          : estado('w', esc(p ? porque(p) : 'Todavía no se le ha pedido la firma.'));
    $('#fiV').innerHTML = persona + dice;
    $('#mfoot').innerHTML = firmada ? cerrarla + (a.firmada ? `<button class="btn pri" ${A('openFile', a.firmada.fileId, a.firmada.fileName)}>Ver firmada</button>` : '')
      : si ? `<div class="left"><button class="btn danger" ${A('firmaAnular', a.id)}>Anular el pedido</button></div>${findAg(a.agenteId) ? `<button class="btn ghost" ${A('openAgente', a.agenteId)}>Ver su ficha</button>` : ''}<button class="btn pri" ${A('closeModal')}>Cerrar</button>`
        : `${cerrarla}<button class="btn pri" ${A('firmaPedir', a.id)}>Pedir firma</button>`;
  }
  // Mientras la ventana esté abierta, pregunta cada 5 segundos cómo va; después de 10 minutos, cada 30. Sin red, sigue esperando.
  function seguir(id) {
    const yo = (vez += 1), desde = Date.now(), sigue = () => yo === vez && seVe(id);
    const otra = () => setTimeout(async () => {
      if (!sigue()) return;
      if (!document.hidden) {
        await C.leer().then(tomar, () => {});
        if (!sigue()) return;
        if (!abierto(deId(id))) { await alDia(); if (sigue()) pintarVer(); if ($('#acw')) window.drawActas(); return; }
      }
      otra();
    }, Date.now() - desde < 600000 ? 5000 : 30000);
    otra();
  }

  // ── Anular el pedido ──
  function anular(id) {
    const a = deId(id); if (!a) return;
    modal('Anular el pedido de firma', `<p style="margin:0 0 12px"><b>${esc(a.nombre)}</b> ya no podrá firmar en SinCo el acta <b>${esc(a.numero)}</b>. El acta no se borra, y la firma se puede volver a pedir.</p>
      <div class="f wide req"><label for="fiMot">¿Por qué se anula?</label><textarea id="fiMot" rows="3" maxlength="500" placeholder="Ej.: la va a firmar en papel"></textarea></div>`,
    `<button class="btn ghost" ${A('firmaVer', id)}>← Volver</button><button class="btn danger" ${A('firmaAnularYa', id)}>Anular el pedido</button>`, true);
  }
  async function anularYa(id) {
    const motivo = $('#fiMot').value.trim(), b = $('#mfoot [data-act=firmaAnularYa]');
    if (!motivo) { toast('Escriba por qué se anula.', true); return; }
    if (ocupado) return;
    ocupado = true; if (b) { b.disabled = true; b.textContent = 'Guardando…'; }
    try { tomar(await C.anular(id, motivo)); toast('Pedido de firma anulado.'); if ((!b || b.isConnected) && !$('#modal').classList.contains('hide')) closeModal(); } catch (e) { toast(e.message || 'No se pudo. Intente de nuevo.', true); if (b) { b.disabled = false; b.textContent = 'Anular el pedido'; } } finally { ocupado = false; if ($('#acw')) window.drawActas(); }
  }

  // ── Al generar el acta ── La casilla sale en las ventanas que generan un acta, si la persona tiene su usuario confirmado. Lo que se elige vale mientras el Inventario esté abierto.
  let marcada = false, adjunta = false, deQuien = () => ''; // la última elección; si ya se adjuntó el PDF firmado; de quién es el acta de la ventana
  function casilla(tenia) {
    const c = $('#pedirFirma'); if (!c) return;
    const aid = deQuien(), si = !!aid && !!pueden && pueden.has(aid) && !adjunta;
    c.disabled = !si; c.checked = si && (marcada || !!tenia);
    $('#fiPor').textContent = !aid || si || adjunta ? '' : pueden ? ' (no tiene usuario confirmado)' : ' (buscando su usuario…)';
  }
  function preparar(quien, a) {
    const b = $('#mfoot .btn.pri'); if (!b || $('#modal').classList.contains('hide')) return;
    if (!$('#pedirFirma')) b.insertAdjacentHTML('beforebegin', '<label class="bajar"><input type="checkbox" id="pedirFirma"> <span>Pedir firma en SinCo<span id="fiPor"></span></span></label>');
    const c = $('#pedirFirma'); let tenia = !!abierto(a); // si el acta ya tenía la firma pedida, sale marcada: al cambiarla hay que pedirla otra vez
    deQuien = quien; adjunta = false;
    c.onchange = () => { marcada = c.checked; tenia = false; };
    casilla(tenia);
    C.leer().then((r) => { tomar(r); if (c.isConnected) casilla(tenia); }, () => { if (c.isConnected && !pueden) $('#fiPor').textContent = ' (sin conexión)'; });
  }
  const _conFirmada = INV_COD.conFirmada;
  INV_COD.conFirmada = (f) => { _conFirmada(f); adjunta = !!f; casilla(); };
  // Una función de la app que además hace algo después. La usan sus botones (ACT) y su código.
  const tras = (nombre, luego) => { const antes = window[nombre]; window[nombre] = (...x) => { const r = antes(...x); luego(...x); return r; }; if (ACT[nombre]) ACT[nombre] = window[nombre]; };
  for (const f of ['openAgente', 'openCambio', 'openRecibo', 'openReciboTodo']) tras(f, (aid) => preparar(() => aid));
  window.openAgDetail = ACT.openAgDetail = window.openAgente; // la misma ficha, con los dos nombres que usa la app
  const conLista = (sel) => { const s = $(sel); if (!s || $('#modal').classList.contains('hide')) return; preparar(() => s.value); s.addEventListener('change', () => casilla()); }; // la persona se elige en la ventana
  tras('openActaGen', () => conLista('#agSel'));
  const _unica = INV_UNICA.abrir;
  INV_UNICA.abrir = (aid) => { _unica(aid); conLista('#auAg'); };
  // Un acta firmada, en SinCo o en papel, se abre para leerla: cambiarla la dejaría distinta de lo que se firmó.
  tras('openActaFill', (id) => {
    const a = deId(id), f = a.firmada;
    if (!f) { if (firmable(a)) preparar(() => a.agenteId, a); return; }
    $$('#mbody input,#mbody textarea').forEach((x) => { x.disabled = true; });
    $('#mbody .note').innerHTML = `<b>Firmada</b> el ${esc(fmtDT(f.fecha))}${f.nota ? ' · ' + esc(f.nota) : ''}. Un acta firmada no se edita.`;
    $('#mfoot .btn.ghost').textContent = 'Cerrar';
    $('#mfoot .btn.pri').outerHTML = `<button class="btn pri" ${A('openFile', f.fileId, f.fileName)}>Ver firmada</button>`;
  });
  // Por aquí pasa toda acta antes de su PDF, ya guardada y con su número: si se marcó la casilla, se pide la firma, y el PDF sale con el código.
  const _numeradas = INV_COD.numeradas;
  INV_COD.numeradas = async (actas) => {
    const c = $('#pedirFirma'), quiere = !!c && c.checked && !c.disabled, a = actas.find(firmable);
    if (!await _numeradas(actas)) return false;
    if (!a || (!quiere && !abierto(a))) return true;
    const b = $$('#mfoot .btn'); b.forEach((x) => { x.disabled = true; });
    const error = quiere ? await pedirla(a.id) : await C.leer().then(tomar, () => {}); // sin la casilla: si el acta cambió, el pedido que tenía ya no sirve y el PDF no lleva su código
    b.forEach((x) => { x.disabled = false; });
    if (quiere) setTimeout(() => { ver(a.id, error); if (!error) toast(`Acta ${a.numero} generada: se le pidió la firma a ${datos[a.id].firmante}.`); }, 0); // después de lo que muestre quien la generó
    return true;
  };

  const qr = (a) => (abierto(a) ? qrMatriz(enlace(abierto(a))) : null); // el código que lleva el PDF, o null
  window.INV_FIRMA = { fila, qr };
  Object.assign(ACT, { vActas: window.vActas, firmaPedir: pedir, firmaVer: ver, firmaAnular: anular, firmaAnularYa: anularYa });
  if (location.hash === '#actas') vActas(); // abierto desde la campana: la lista se pintó antes de cargar este archivo
})();
