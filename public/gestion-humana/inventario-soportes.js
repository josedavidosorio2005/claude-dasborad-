// inventario-soportes.js — 24/12/2026 (pedido de Jhojan). Escrito a mano (NO lo genera el script): se carga después de la app de Edwin y
// de inventario-codigos.js, y usa sus mismas funciones y ventanas. Los soportes de cada equipo: la ficha técnica con la que el
// proveedor lo entrega o se le devuelve, y cualquier otro archivo.
//   - en la ficha del equipo (y en la de uno administrable), la sección «Soportes»: PDF, JPG o PNG, uno o varios, también con la cámara;
//   - la fecha es la de la ficha, no la del día en que se sube: puede ser anterior;
//   - al cambiar el estado, recibir o editar un equipo (la «Fecha de retiro») se puede adjuntar ahí mismo. Es opcional: primero se guarda
//     lo de siempre y después se sube el archivo; si no se puede subir, lo demás queda igual y se avisa;
//   - la vista «Soportes»: todos, también los de equipos que ya no están en el Inventario, y quién eliminó cuál.
// Las fotos del iPhone (HEIC): al subirlas desde el teléfono, él mismo las pasa a JPG. En un computador se convierten si el navegador
// sabe abrirlas; si no, se explica. Las reglas (permisos, tipo real del archivo, tamaño) están en server/inv-soportes.js.
/* global DB, S, FORM, ACT, A, $, $$, CUR, MENU, VALID, IC, INV_RANGOS, SINCO_INV, esc, cap, norm, tiene, uid, toast, modal, closeModal, ask, log, save, find, go, header, drawNav, fmtDT, today, download */
(function () {
  'use strict';
  const C = SINCO_INV.soportes, R = INV_RANGOS;
  const TIPOS = { recibido: 'Recibido del proveedor', devuelto: 'Devuelto al proveedor', novedad: 'Novedad', otro: 'Otro' }; // los mismos del servidor
  const COLOR = { recibido: 'g', devuelto: 's', novedad: 'w', otro: 'm' };
  const MAX = 8 * 1024 * 1024, GRANDE = 3 * 1024 * 1024, LADO = 2600; // una foto de más de 3 MB se reduce: una hoja carta queda a unos 230 puntos por pulgada
  // Al iPhone no se le dice que se acepta HEIC: por eso la convierte a JPG al elegirla.
  const IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const ACEPTA = 'application/pdf,image/jpeg,image/png' + (IPHONE ? '' : ',.heic,.heif');

  let lista = null, activos = true; // lo último que dijo el servidor
  let B = null; // el formulario abierto: { archivos: [{ id, nombre, blob }], malos: [textos], listo: Promise }
  let enCurso = Promise.resolve(), enviando = 0;

  const refrescar = () => C.leer().then((r) => { lista = r.soportes; activos = r.activos; return lista; });
  const de = (id) => (lista || []).filter((s) => !s.borradoAt && (s.actual || s.equipoId) === id);
  const cuando = (iso) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  const peso = (b) => (b >= 1048576 ? (b / 1048576).toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const pastilla = (t) => `<span class="pill ${COLOR[t] || 'm'}">${esc(TIPOS[t] || t)}</span>`;
  const abierta = () => !$('#modal').classList.contains('hide');
  // El equipo de hoy, esté en el tipo que esté: { sk, r } o null.
  function hoy(id) { for (const sk of R.seccionesDe(DB)) { const r = id && (DB[sk] || []).find((x) => x.id === id); if (r) return { sk, r }; } return null; }
  const codigoHoy = (s) => { const e = hoy(s.actual || s.equipoId); return e ? String(e.r[R.llave(e.sk)] || '') : ''; };
  // En el Historial, a nombre del equipo (`s`: el soporte, como lo dice el servidor).
  function anotar(que, s) {
    log(que, s.seccion === 'admin' ? 'administrable' : s.seccion, codigoHoy(s) || s.codigo, `${TIPOS[s.tipo]} · ${fmtDT(s.fecha)} · ${s.nombre}${s.observacion ? ' · ' + s.observacion : ''}`);
  }

  // ── Preparar un archivo: que sea PDF, JPG o PNG de verdad, y que no pese de más ──
  const HEIC = /^(hei[cxms]|hev[cxms]|mif1|msf1)$/;
  function tipoReal(c) {
    const t = String.fromCharCode(...c);
    if (t.startsWith('%PDF-')) return 'pdf';
    if (t.startsWith('\u0089PNG')) return 'png';
    if (t.startsWith('\u00ff\u00d8\u00ff')) return 'jpg';
    return t.slice(4, 8) === 'ftyp' && HEIC.test(t.slice(8, 12)) ? 'heic' : '';
  }
  const leer = (b) => new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ko(f.error); f.readAsDataURL(b); });
  // La foto dibujada otra vez como JPG, derecha y de un tamaño razonable. Falla si el navegador no la sabe abrir.
  async function aJpg(b, mime) {
    const im = new Image(), listo = new Promise((ok, ko) => { im.onload = ok; im.onerror = () => ko(new Error('no se pudo abrir')); });
    im.src = await leer(b.slice(0, b.size, mime));
    await listo;
    const k = Math.min(1, LADO / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas'), cx = cv.getContext('2d');
    cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
    return new Promise((ok, ko) => { cv.toBlob((x) => (x ? ok(x) : ko(new Error('no se pudo convertir'))), 'image/jpeg', 0.85); });
  }
  async function preparar(f) {
    const nom = f.name || 'foto.jpg', jpg = nom.replace(/\.[^.]*$/, '') + '.jpg', pone = (nombre, blob) => ({ id: 's' + uid(), nombre, blob });
    if (!f.size) throw new Error(`«${nom}» está vacío (0 KB). Vuelve a guardarlo o a descargarlo y elígelo otra vez.`);
    const t = tipoReal(new Uint8Array(await f.slice(0, 16).arrayBuffer()));
    if (t === 'heic') {
      try { return pone(jpg, await aJpg(f, 'image/heic')); } catch (e) { throw new Error(`«${nom}» es una foto del iPhone (formato HEIC) y este navegador no la puede abrir. Súbela desde el iPhone, que la convierte sola, o guárdala como JPG.`); }
    }
    if (!t) throw new Error(`«${nom}» no es un PDF, JPG ni PNG.`);
    if (t !== 'pdf' && f.size > GRANDE) {
      try { const x = await aJpg(f, f.type); if (x.size < f.size) return pone(jpg, x); } catch (e) { /* muy grande para este navegador: va como está, si cabe */ }
    }
    if (f.size > MAX) throw new Error(`«${nom}» pesa ${peso(f.size) === peso(MAX) ? 'un poco más de 8 MB' : peso(f.size)} y el máximo es 8 MB.${t === 'pdf' ? ' Escanéalo con menor resolución.' : ''}`);
    return pone(nom, f);
  }

  // ── El formulario ──
  // Los campos llevan la clase `opc` (opcional): así no frenan el guardado del formulario de Edwin donde estén.
  function campos(tipo) {
    B = { archivos: [], malos: [], listo: Promise.resolve() };
    return `<div class="fg"><div class="f opc"><label for="sopTipo">Tipo de soporte</label><select id="sopTipo">${Object.keys(TIPOS).map((k) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${TIPOS[k]}</option>`).join('')}</select></div>
      <div class="f opc"><label for="sopFecha">Fecha de la ficha</label><input type="date" id="sopFecha" value="${today()}" min="2000-01-01" max="${today()}"><small class="cod-nota">La que dice el papel, aunque sea de antes</small></div>
      <div class="f opc wide"><label for="sopObs">Observación (opcional)</label><input id="sopObs" maxlength="500" autocomplete="off"></div></div>
      <div class="sop-elegir"><button type="button" class="btn" ${A('sopPick', 'sopFile')}>📎 Elegir archivos</button><button type="button" class="btn sop-camara" ${A('sopPick', 'sopFoto')}>📷 Tomar foto</button>
        <input type="file" id="sopFile" accept="${ACEPTA}" multiple hidden><input type="file" id="sopFoto" accept="image/*" capture="environment" hidden></div>
      <small class="cod-nota">PDF, JPG o PNG, hasta 8 MB cada uno. Puedes elegir varios.</small>
      <ul class="sop-eleg" id="sopEleg"></ul><div id="sopNota" role="alert"></div>`;
  }
  function pintaElegidos(b) {
    if (b !== B || !$('#sopEleg')) return;
    $('#sopEleg').innerHTML = b.archivos.map((a) => `<li><span>${esc(a.nombre)} <small>${peso(a.blob.size)}</small></span><button type="button" class="btn sm ghost" ${A('sopQuitar', a.id)} aria-label="Quitar ${esc(a.nombre)}">✕</button></li>`).join('');
    $('#sopNota').innerHTML = b.malos.map((m) => `<div class="note w">${esc(m)}</div>`).join('');
    const s = $('#sopSubir');
    if (s) { s.disabled = !b.archivos.length; s.textContent = b.archivos.length > 1 ? `Subir ${b.archivos.length} soportes` : 'Subir soporte'; }
  }
  // Escucha los dos campos de archivo del formulario recién puesto.
  function escuchar() {
    const b = B;
    for (const id of ['sopFile', 'sopFoto']) {
      $('#' + id).onchange = (e) => {
        const fs = [...e.target.files]; e.target.value = ''; b.malos = [];
        b.listo = b.listo.then(async () => {
          for (const f of fs) { try { b.archivos.push(await preparar(f)); } catch (x) { b.malos.push(x.message); } pintaElegidos(b); }
        });
      };
    }
    pintaElegidos(b);
  }
  const sopPick = (id) => $('#' + id).click();
  function sopQuitar(id) { B.archivos = B.archivos.filter((a) => a.id !== id); pintaElegidos(B); ($('#sopEleg button') || $('.sop-elegir button')).focus(); }
  // Lo escrito, o null si no hay archivos. Con archivos, la fecha tiene que servir.
  async function escrito() {
    const b = B, d = { b, tipo: $('#sopTipo').value, fecha: $('#sopFecha').value, observacion: $('#sopObs').value.trim() };
    await b.listo;
    if (!b.archivos.length) return null;
    if (!d.fecha || d.fecha > today() || d.fecha < '2000-01-01') { $('#sopFecha').focus(); throw new Error(d.fecha > today() ? 'La fecha de la ficha no puede ser posterior a hoy.' : 'Escribe la fecha de la ficha.'); }
    return d;
  }

  // La ficha o la vista que esté abierta: pudo cerrarse y volverse a abrir mientras algo subía.
  function repintar() {
    const caja = $('#sopSec');
    if (caja && abierta()) pintaSeccion(caja.dataset.id);
    if (CUR === 'soportes') tablaSoportes();
  }

  // ── Subir ── Uno por uno. Devuelve cuántos quedaron y por qué no los demás, que siguen en el formulario para reintentar. `sinGuardar`: lo
  // que se acaba de cambiar en el Inventario no llegó al servidor (la página ya lo avisa), y por eso no se sube nada.
  function enviar(id, d, di) {
    const tarea = (async () => {
      const r = { ok: 0, malos: [] }, todos = d.b.archivos.slice();
      di('Subiendo…');
      if (!(await C.guardarAhora()).ok) return { ok: 0, malos: ['No se pudo guardar en el servidor, y los archivos no se subieron. Revisa la conexión e inténtalo de nuevo.'], sinGuardar: true };
      for (const a of todos) {
        if (todos.length > 1) di(`Subiendo ${r.ok + r.malos.length + 1} de ${todos.length}…`);
        try {
          const s = await C.subir({ id: a.id, equipoId: id, tipo: d.tipo, fecha: d.fecha, observacion: d.observacion, nombre: a.nombre }, a.blob);
          r.ok += 1; d.b.archivos.splice(d.b.archivos.indexOf(a), 1);
          anotar('Soporte subido', s);
        } catch (e) { r.malos.push(`«${a.nombre}» no se subió: ${e.message}`); }
      }
      if (r.ok) save();
      await refrescar().then(repintar).catch(() => { /* la lista se vuelve a pedir al abrir otra ficha */ });
      return r;
    })();
    enviando += 1; enCurso = Promise.all([enCurso, tarea.catch(() => {})]);
    return tarea.finally(() => { enviando -= 1; });
  }
  const quedaron = (n) => (n === 1 ? 'Soporte guardado.' : `${n} soportes guardados.`);
  window.addEventListener('beforeunload', (e) => { if (enviando) { e.preventDefault(); e.returnValue = ''; } });
  window.INV_SOP = { listo: () => enCurso }; // al cerrar el Inventario se espera lo que esté subiendo (public/js/inventario-sistemas.js)

  // ── La sección «Soportes» de la ficha ──
  const botones = (s) => `<button type="button" class="btn sm" ${A('sopVer', s.id)}>Ver</button><button type="button" class="btn sm ghost" ${A('sopBajar', s.id)}>Descargar</button><button type="button" class="btn sm danger" ${A('sopEliminar', s.id)}>Eliminar</button>`;
  const tarjetas = (L) => `<ul class="sop-lista">${L.map((s) => `<li><div class="sop-cab">${pastilla(s.tipo)}<b>${esc(fmtDT(s.fecha))}</b></div>${s.observacion ? `<div>${esc(s.observacion)}</div>` : ''}
    <small>${esc(s.nombre)} · ${peso(s.bytes)} · lo subió ${esc(s.subidoPor || '—')} el ${esc(cuando(s.subidoAt))}</small><div class="sop-bot">${botones(s)}</div></li>`).join('')}</ul>`;
  function pintaSeccion(id) {
    const caja = $('#sopSec');
    if (!caja || caja.dataset.id !== id) return;
    const L = de(id);
    $('#sopTitulo').textContent = `Soportes${L.length ? ` (${L.length})` : ''}`;
    $('#sopLista').innerHTML = lista === null ? '<small class="cod-nota">Cargando…</small>' : L.length ? tarjetas(L) : '<small class="cod-nota">Todavía no tiene soportes. Aquí van la ficha con la que lo entregó el proveedor, la de la devolución o una novedad.</small>';
    if (!$('#sopTipo')) $('#sopNuevo').innerHTML = activos ? `<button type="button" class="btn" ${A('sopAbrir', id)}>📎 Subir soporte</button>` : '<div class="note w">Falta configurar dónde se guardan los archivos. Pídeselo al administrador.</div>';
  }
  function seccion(id) {
    const h = `<fieldset id="sopSec" data-id="${esc(id)}"><legend id="sopTitulo">Soportes</legend><div id="sopLista"></div><div id="sopNuevo"></div></fieldset>`;
    const mov = $$('#mbody fieldset').find((f) => /^Últimos movimientos/.test((f.querySelector('legend') || {}).textContent || ''));
    if (mov) mov.insertAdjacentHTML('beforebegin', h); else $('#mbody').insertAdjacentHTML('beforeend', h);
    pintaSeccion(id);
    refrescar().then(() => pintaSeccion(id)).catch((e) => { if ($('#sopLista')) $('#sopLista').innerHTML = `<div class="note w">No se pudieron leer los soportes: ${esc(e.message)}</div>`; });
  }
  function sopAbrir(id) {
    $('#sopNuevo').innerHTML = `<div class="sop-form">${campos(de(id).length ? 'novedad' : 'recibido')}<div class="sop-bot"><button type="button" class="btn pri" id="sopSubir" ${A('sopSubir', id)} disabled>Subir soporte</button><button type="button" class="btn ghost" ${A('sopCerrar', id)}>Cancelar</button></div></div>`;
    escuchar();
    $('#sopTipo').focus();
  }
  function sopCerrar(id) { $('#sopNuevo').innerHTML = ''; pintaSeccion(id); const b = $('#sopNuevo button'); if (b) b.focus(); }
  let subiendo = false; // doble clic: el botón se deshabilita cuando la foto ya se convirtió
  async function sopSubir(id) {
    if (subiendo) return;
    subiendo = true;
    let d;
    try { d = await escrito(); } catch (e) { toast(e.message, true); return; } finally { subiendo = false; }
    if (!d) { toast('Elige al menos un archivo.', true); return; }
    const b = $$('#sopNuevo button, #sopNuevo input, #sopNuevo select'), s = $('#sopSubir');
    b.forEach((x) => { x.disabled = true; });
    const r = await enviar(id, d, (t) => { s.textContent = t; });
    if (r.ok) toast(quedaron(r.ok));
    if (!s.isConnected) { if (r.malos.length) toast(r.malos.join(' '), true); return; } // abrió otra ficha mientras subía
    b.forEach((x) => { x.disabled = false; });
    if (r.malos.length) { d.b.malos = r.malos; pintaElegidos(d.b); s.focus(); } else sopCerrar(id);
  }
  const _openDetail = window.openDetail, _openAdmForm = window.openAdmForm;
  window.openDetail = function (sk, id) { _openDetail(sk, id); if (find(sk, id)) seccion(id); };
  window.openAdmForm = function (id) { _openAdmForm(id); if (id && $('#adCod')) seccion(id); };

  // ── Ver, descargar y eliminar ──
  const uno = (id) => (lista || []).find((x) => x.id === id);
  async function sopVer(id) {
    const w = window.open('', '_blank'); // ya, con el clic: si se espera al servidor, el navegador del celular la bloquea
    try {
      const b = await C.traer(id), url = URL.createObjectURL(b);
      if (w) w.location = url; else download(uno(id).nombre, b);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { if (w) w.close(); toast('No se pudo abrir el soporte: ' + e.message, true); }
  }
  async function sopBajar(id) { try { download(uno(id).nombre, await C.traer(id)); } catch (e) { toast('No se pudo descargar el soporte: ' + e.message, true); } }
  async function sopEliminar(id) {
    const s = uno(id);
    if (!s || !await ask(`¿Eliminar el soporte <b>${esc(s.nombre)}</b> (${esc(TIPOS[s.tipo])}, ${esc(fmtDT(s.fecha))}) de ${esc(s.equipo)} ${esc(codigoHoy(s) || s.codigo)}? Queda anotado quién lo eliminó y cuándo.`, 'Eliminar', true)) return;
    let r;
    try { r = await C.borrar(id); } catch (e) { toast('No se pudo eliminar el soporte: ' + e.message, true); return; }
    if (r.borrado) { anotar('Soporte eliminado', s); save(); } // si no, otra persona ya lo había eliminado: el Historial dice quién
    await refrescar().catch(() => { s.borradoAt = new Date().toISOString(); });
    if (abierta() && !$('#sopSec')) closeModal();
    repintar();
    toast(r.borrado ? 'Soporte eliminado.' : 'Otra persona ya lo había eliminado.');
  }

  // ── Al cambiar el estado, recibir o editar un equipo ──
  // Primero lo de siempre; después el archivo. `propone()`: el tipo que se sugiere mientras la persona no elija otro; `segun`: los campos que lo cambian.
  function ofrecer(propone, segun) {
    $('#mbody').insertAdjacentHTML('beforeend', `<details class="sop-mov" id="sopMov"><summary>📎 Adjuntar soporte (opcional)</summary>${campos(propone())}</details>`);
    escuchar();
    const t = $('#sopTipo');
    let tocado = false;
    t.addEventListener('change', () => { tocado = true; });
    for (const x of segun || []) x.addEventListener('change', () => { if (!tocado) t.value = propone(); });
  }
  let guardando = false; // doble clic
  async function conSoporte(id, hacer) {
    const caja = $('#sopMov') || $('#sopNuevo .sop-form');
    if (!id || !caja || !abierta()) return hacer();
    if (guardando) return;
    guardando = true;
    let d = null;
    try { d = await escrito(); await hacer(); } catch (e) { caja.open = true; toast(e.message, true); return; } finally { guardando = false; }
    if (!d || (abierta() && caja.isConnected)) return; // sin archivos, o no se guardó: falta algo por llenar
    const propia = !abierta(), nota = '<div class="note" id="sopEstado" role="status" style="margin:12px 0 0"></div>';
    if (propia) modal('Soporte del equipo', nota, '', true); else $('#mbody').insertAdjacentHTML('beforeend', nota);
    const e = $('#sopEstado'), r = await enviar(id, d, (t) => { e.textContent = t + ' No cierres esta ventana.'; }), visto = e.isConnected && abierta();
    if (!r.malos.length) { e.textContent = quedaron(r.ok); if (propia && visto) closeModal(); toast(quedaron(r.ok)); return; }
    const t = r.sinGuardar ? 'No se pudo guardar el cambio en el servidor, y los archivos no se subieron. Revisa la conexión y súbelos desde la ficha del equipo, en «Soportes».'
      : `Lo demás quedó guardado, pero ${r.malos.join(' ')} Súbelo desde la ficha del equipo, en «Soportes».`;
    e.textContent = t; e.classList.add('w');
    if (propia && visto) $('#mfoot').innerHTML = `<button class="btn pri" ${A('closeModal')}>Entendido</button>`; else if (!visto) toast(t, true);
  }
  // Al dar de baja, o con «Fecha de retiro», se propone «Devuelto al proveedor».
  const segunEstado = (radio) => ofrecer(() => (($(`input[name=${radio}]:checked`) || {}).value === 'Dado de baja' ? 'devuelto' : 'novedad'), $$(`input[name=${radio}]`));
  const _openEstado = window.openEstado, _admEstadoEq = window.admEstadoEq, _openRecibo = window.openRecibo, _openForm = window.openForm;
  const _doEstado = window.doEstado, _doAdmEstado = window.doAdmEstado, _doRecibo = window.doRecibo, _saveForm = window.saveForm, _saveAdm = window.saveAdm;
  window.openEstado = function (sk, id, pre) { _openEstado(sk, id, pre); if ($('#mbody input[name=stSel]') && !$('#sopMov')) segunEstado('stSel'); }; // si lo tiene una persona, abre «Recibir», que ya lo ofrece
  window.admEstadoEq = function (id, pre) { _admEstadoEq(id, pre); segunEstado('adst'); };
  window.openRecibo = function (aid, sk, id) { _openRecibo(aid, sk, id); ofrecer(() => 'novedad'); };
  window.openForm = function (sk, id, pre) {
    _openForm(sk, id, pre);
    const f = $('#i_fecharet');
    if (id && FORM && FORM.id === id && !$('#sopMov')) ofrecer(() => (f && f.value ? 'devuelto' : 'novedad'), f ? [f] : []);
  };
  window.doEstado = (sk, id) => conSoporte(id, () => _doEstado(sk, id));
  window.doAdmEstado = (id) => conSoporte(id, () => _doAdmEstado(id));
  window.doRecibo = (aid, sk, id) => conSoporte(id, () => _doRecibo(aid, sk, id));
  window.saveForm = (again) => conSoporte(FORM && FORM.id, () => _saveForm(again));
  window.saveAdm = (id, again) => conSoporte(id, () => _saveAdm(id, again)); // en su ficha, si eligió archivos y le da «Guardar» sin subirlos

  // ── La vista «Soportes» ──
  const VACIO = { q: '', tipo: '', ver: '' }, F = { ...VACIO };
  function filas() {
    const q = norm(F.q);
    return (lista || []).filter((s) => (F.ver === 'eliminados') === !!s.borradoAt && (F.ver !== 'fuera' || !s.actual) && (!F.tipo || s.tipo === F.tipo) &&
      (!q || tiene(norm([s.codigo, codigoHoy(s), s.equipo, TIPOS[s.tipo], fmtDT(s.fecha), s.observacion, s.nombre, s.subidoPor].join(' ')), q)));
  }
  function tablaSoportes() {
    if (!$('#sopw')) return;
    const L = filas(), n = L.length;
    $('#sopc').textContent = lista === null ? '' : n === 1 ? 'Un soporte' : `${n} soportes`;
    if (lista === null || !n) {
      $('#sopw').innerHTML = `<div class="empty">${lista === null ? 'Cargando…' : F.q || F.tipo || F.ver ? 'Ningún soporte con estos filtros.' : 'Todavía no hay soportes. Se suben desde la ficha de cada equipo, en «Soportes».'}</div>`;
      return;
    }
    $('#sopw').innerHTML = `<table class="t cod-tabla"><thead><tr><th>Equipo</th><th>Tipo</th><th>Fecha</th><th>Archivo</th><th>${F.ver === 'eliminados' ? 'Eliminado' : 'Subido'}</th><th class="act">Acciones</th></tr></thead><tbody>${L.map((s) => `<tr>
        <td data-l="Equipo"><span><button type="button" class="btn sm" ${A('sopEquipo', s.id)} title="Abrir el equipo">${esc(codigoHoy(s) || s.codigo || 'Sin código')}</button><small class="cod-nota">${esc(s.equipo)}${s.actual ? '' : ' · ya no está en el Inventario'}</small></span></td>
        <td data-l="Tipo">${pastilla(s.tipo)}</td><td data-l="Fecha" style="white-space:nowrap">${esc(fmtDT(s.fecha))}</td>
        <td data-l="Archivo"><span>${esc(s.nombre)} · ${peso(s.bytes)}${s.observacion ? `<small class="cod-nota">${esc(s.observacion)}</small>` : ''}</span></td>
        <td data-l="${s.borradoAt ? 'Eliminado' : 'Subido'}"><span>${esc((s.borradoAt ? s.borradoPor : s.subidoPor) || '—')}<small class="cod-nota">${esc(cuando(s.borradoAt || s.subidoAt))}</small></span></td>
        <td class="act"><span class="sop-bot">${s.borradoAt ? '—' : botones(s)}</span></td></tr>`).join('')}</tbody></table>`;
  }
  function vista() {
    const op = (v, t, x) => `<option value="${v}" ${v === x ? 'selected' : ''}>${esc(t)}</option>`;
    $('#view').innerHTML = header('Soportes', 'Las fichas y demás archivos de cada equipo. Se conservan aunque el equipo se devuelva, se dé de baja o se elimine. Para subir uno, abre la ficha del equipo.', '',
      `<div class="filters"><label class="fl grow"><span>Buscar</span><input type="search" id="sopq" placeholder="Código, equipo, observación, archivo o quién lo subió…" value="${esc(F.q)}"></label>
      <label class="fl"><span>Tipo</span><select id="sopfTipo">${op('', 'Todos', F.tipo)}${Object.keys(TIPOS).map((k) => op(k, TIPOS[k], F.tipo)).join('')}</select></label>
      <label class="fl"><span>Mostrar</span><select id="sopfVer">${op('', 'Todos los soportes', F.ver)}${op('fuera', 'De equipos que ya no están', F.ver)}${op('eliminados', 'Soportes eliminados', F.ver)}</select></label>
      <button class="btn sm ghost" ${A('sopLimpiar')}>Limpiar filtros</button></div><div class="countline" id="sopc" role="status"></div>`) + '<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" style="border:0;max-height:none" id="sopw"></div></div>';
    $('#sopq').oninput = (e) => { F.q = e.target.value; tablaSoportes(); };
    $('#sopfTipo').onchange = (e) => { F.tipo = e.target.value; tablaSoportes(); };
    $('#sopfVer').onchange = (e) => { F.ver = e.target.value; tablaSoportes(); };
    tablaSoportes();
  }
  function sopLimpiar() { Object.assign(F, VACIO); vista(); }
  // El equipo de un soporte: su ficha de hoy, o lo que quedó de él (soportes e historial) si ya no está.
  function sopEquipo(id) {
    const s = uno(id), e = s && hoy(s.actual);
    if (!s) return;
    if (e) { if (e.sk === 'admin') window.openAdmForm(e.r.id); else window.openDetail(e.sk, e.r.id); return; }
    const suyos = lista.filter((x) => !x.borradoAt && x.equipoId === s.equipoId), h = s.codigo ? DB.log.filter((l) => String(l.codigo) === s.codigo) : [];
    modal(`${s.equipo} ${s.codigo}`, `<div class="note">Este equipo ya no está en el Inventario. Sus soportes y su historial se conservan.</div><fieldset><legend>Soportes (${suyos.length})</legend>${suyos.length ? tarjetas(suyos) : '<small class="cod-nota">No le quedan soportes.</small>'}</fieldset>
      <fieldset><legend>Historial</legend>${h.length ? `<table class="t"><tbody>${h.map((l) => `<tr style="cursor:default"><td>${esc(fmtDT(l.ts))}</td><td>${esc(l.accion)}</td><td style="white-space:normal">${esc(l.detalle)}</td></tr>`).join('')}</tbody></table>` : '<small class="cod-nota">No hay movimientos con ese código.</small>'}</fieldset>`,
      `<button class="btn pri" ${A('closeModal')}>Cerrar</button>`);
  }
  function verSoportes() {
    vista();
    refrescar().then(() => { if (CUR === 'soportes') tablaSoportes(); }).catch((e) => { if ($('#sopw')) $('#sopw').innerHTML = `<div class="empty">No se pudieron leer los soportes: ${esc(e.message)}</div>`; });
  }

  document.head.insertAdjacentHTML('beforeend', `<style>
.sop-lista,.sop-eleg{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:10px}
.sop-lista li{padding:11px 13px;border:1px solid var(--line2);border-radius:10px;background:var(--card2);display:grid;gap:6px;overflow-wrap:anywhere}
.sop-lista small{color:var(--muted);font-size:12.5px}
.sop-cab{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}
.sop-bot{display:flex;flex-wrap:wrap;gap:8px}
.sop-form{border:1px dashed var(--line2);border-radius:12px;padding:14px}
.sop-form>.sop-bot{margin-top:14px}
.sop-elegir{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.sop-camara{display:none}
@media (pointer:coarse){.sop-camara{display:inline-flex}}
#sopNuevo{margin-top:10px}
.sop-eleg{margin:10px 0 0;gap:6px}
.sop-eleg:empty{display:none}
.sop-eleg li{display:flex;justify-content:space-between;align-items:center;gap:10px;overflow-wrap:anywhere}
.sop-eleg small{color:var(--muted)}
.sop-mov{margin-top:14px;border:1px solid var(--line2);border-radius:12px;padding:0 14px}
.sop-mov summary{cursor:pointer;font-weight:700;padding:12px 0}
.sop-mov[open]{padding-bottom:14px}
#sopNota .note{margin:10px 0 0}
#lw td,#mbody fieldset td{overflow-wrap:break-word}
@media (max-width:640px){#sopw td.act{display:block;padding-top:8px}#sopw td.act::before{content:none}}
@media (max-width:768px){.sop-mov summary{min-height:44px;box-sizing:border-box}}
</style>`);
  IC.soportes = '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/>';
  MENU.splice(MENU.findIndex((x) => x[0] === 'actas') + 1, 0, ['soportes', 'Soportes']);
  VALID.push('soportes');
  const _render = window.render;
  window.render = function () {
    if (CUR !== 'soportes') return _render();
    drawNav(); $('#invFab').classList.remove('on'); verSoportes();
  };
  Object.assign(ACT, { openDetail: window.openDetail, openAdmForm: window.openAdmForm, openForm: window.openForm, openEstado: window.openEstado, admEstadoEq: window.admEstadoEq, openRecibo: window.openRecibo,
    saveForm: window.saveForm, saveAdm: window.saveAdm, doEstado: window.doEstado, doAdmEstado: window.doAdmEstado, doRecibo: window.doRecibo,
    sopPick, sopQuitar, sopAbrir, sopCerrar, sopSubir, sopVer, sopBajar, sopEliminar, sopLimpiar, sopEquipo });
  if (location.hash === '#soportes') go('soportes'); else drawNav();
})();
