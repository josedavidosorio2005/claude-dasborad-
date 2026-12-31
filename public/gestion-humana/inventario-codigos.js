// inventario-codigos.js — 23/12/2026 (pedido del usuario). Escrito a mano (NO lo genera el script): se carga después de la
// app de Edwin (inventario-app.js) y de su vínculo con Gestión humana, y usa sus mismas funciones y ventanas.
//   - el campo del código no se escribe: muestra el que sigue, y el definitivo lo pone el servidor al guardar;
//   - pedido de Jhojan (23/12/2026): si el equipo es alquilado («Propietario / proveedor» distinto de InConexion), el código SÍ se
//     escribe, es obligatorio y es el que ya trae el equipo. El campo cambia de modo al cambiar el propietario, y si eso toca el
//     código de un equipo ya guardado, avisa y pide confirmar;
//   - «Cambiar tipo»: si pasa a otro rango avisa, pide confirmar y el código anterior queda en el Historial (igual en un
//     equipo administrable que pasa a ser de red, o al revés);
//   - los de antes con un código que no es de su rango dicen «Código anterior a los rangos»: no se renumeran;
//   - Excel: plantilla, vista previa (filas = cargadas + rechazadas, con su motivo) y carga que se puede revertir;
//   - la vista «Rangos de códigos»;
//   - el número de cada acta nueva: también lo pone el servidor, y el PDF sale cuando ya quedó guardada (24/12/2026);
//   - la casilla «Descargar el acta al guardar» de las ventanas de entregar, recibir y cambiar (pedido de Sistemas, 29/12/2026);
//   - un serial que ya tiene otro equipo se avisa, en el formulario y en el Excel; no se impide (Bryan, 28/12/2026).
// Los rangos están en inventario-rangos.js; las reglas, en el servidor (server/inv-codigos.js).
/* global DB:writable, S, ACT, A, $, $$, KINDS, EQK, LEG, SPLIT, FORM, CUR, MENU, VALID, IC, ADM_T, INV_RANGOS, INV_EQUIPOS, SINCO_INV, XLSX, esc, ic, cap, norm, uid, clean, realV, toast, modal, closeModal, ask,
   log, save, find, go, header, render, drawNav, normRow, explode, sheetTarget, rowsFor, admData, importAdmRows, importAgentRows, importAsigRows, syncAgents, eqName, title, fmtDT, today, writeWB, nowLocal, marcarNav */
(function () {
  'use strict';
  const R = INV_RANGOS, C = SINCO_INV.codigos;
  let datos = null; // lo último que dijo el servidor: { rangos, cargas }
  // «Descargar el acta al guardar». Sin SINCO_INV.descarga (inventario-api.js puede salir de la caché hasta 5 minutos después de un deploy), como siempre: se descarga.
  const DESCARGA = SINCO_INV.descarga || { si: true, guardar: () => Promise.resolve() };
  let bajar = DESCARGA.si, guardando = Promise.resolve();

  const refrescar = () => C.leer().then((r) => { datos = r; return r; });
  const deServidor = (rg) => (datos && rg ? datos.rangos.find((x) => x.clave === rg.clave) : null);
  const n = (v) => Number(v).toLocaleString('es-CO');
  const cuando = (iso) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  const lleno = (rg) => { const d = deServidor(rg); return !!d && !d.siguiente; };
  const rangoDe = (sk, sub) => R.rangoDe(sk, DB.tipos, sub); // `sub`: el tipo de un equipo administrable
  const ANTES = 'Código anterior a los rangos', esAnterior = (sk, r) => R.esAnterior(sk, r, DB.tipos);
  const alq = R.esAlquilado, limpio = (c) => String(c === undefined || c === null ? '' : c).replace(/\s+/g, ' ').trim();
  // A un alquilado le falta el código del proveedor: tiene uno que puso el sistema, o ninguno. Lo dice el servidor.
  const porCorregir = (r) => alq(r.propiedad) && !!datos && (datos.porCorregir || []).includes(r.id);
  // El código de uno de InConexión lo puso el sistema: si el equipo pasa a ser alquilado, no le sirve. El que escribió una persona, sí.
  const delSistema = (sk, r) => !alq(r.propiedad) && R.enRango(r[R.llave(sk)], rangoDe(sk, r.tipo)) && !(datos && (datos.escritos || []).includes(r.id));
  // De quién es, según el formulario abierto (si alguien quitó ese campo del formulario, lo que ya decía).
  const duenoEn = (x) => { const s = $('#i_propiedad'); return s ? s.value : (x && x.propiedad) || ''; };
  // Por qué ese código no sirve para un alquilado, o ''. Si está repetido, dice qué equipo lo tiene.
  function noSirve(c, prop, id) {
    const mal = R.motivoProveedor(c, prop), k = R.clave(c);
    if (mal) return mal;
    for (const sk of R.seccionesDe(DB)) for (const r of DB[sk] || []) if (r.id !== id && R.clave(r[R.llave(sk)]) === k) return `El código ${c} ya lo tiene otro equipo: ${R.nombreDe(sk, r, DB.tipos)}`;
    return '';
  }

  // ── Seriales (28/12/2026) ── El de cada tipo y, en un todo en uno, el de su pantalla (una torre solo lo trae si lo tenía de antes).
  const SERIAL = ['serialt', 'serialp', 'serialm', 'serialtcd', 'serialmouse', 'serialdiadema', 'serial'], PARTE = { serialpan: 'pantalla' };
  const NO_ES_SERIAL = /^(s[/. ]?n\.?|n[/. ]?a\.?|(sin|no)( .*)?|ningun[oa]|generic[oa]|pendiente|x+|[0\W]+)$/; // «S/N», «no tiene», «sin serial»…
  const serialesDe = (r) => [...SERIAL, ...Object.keys(PARTE)].filter((k) => realV(r[k]) && !NO_ES_SERIAL.test(norm(r[k]))).map((k) => [k, norm(r[k])]);
  // Los equipos que tienen cada serial, de cualquier tipo: { serial → [[tipo, equipo, campo], …] }.
  function porSerial() {
    const m = new Map();
    for (const sk of R.seccionesDe(DB)) for (const r of DB[sk] || []) for (const [k, s] of serialesDe(r)) m.set(s, [...(m.get(s) || []), [sk, r, k]]);
    return m;
  }
  const quien = ([sk, r, k]) => `${S[sk] ? cap(S[sk].one) : r.tipo || 'Elemento'} ${r[R.llave(sk)] || 'sin código'}${PARTE[k] ? ` (${PARTE[k]})` : ''}`;
  // Qué otro equipo tiene ese serial, o ''. `id`: el que se está editando.
  function otroCon(v, id) {
    const [suyo] = serialesDe({ serial: v });
    return suyo ? (porSerial().get(suyo[1]) || []).filter(([, r]) => r.id !== id).slice(0, 3).map(quien).join(', ') : '';
  }
  // Las casillas de serial del formulario abierto.
  const casillas = (sk) => S[sk].fields.filter((f) => SERIAL.includes(f.k) || PARTE[f.k]).map((f) => [f, $('#i_' + f.k)]).filter(([, el]) => el);

  const porQueNo = (rg) => (!rg ? 'Este tipo todavía no tiene rango de códigos. Elígelo en «Editar formulario».' : lleno(rg) ? `El rango de ${rg.nombre} (${rg.desde} a ${rg.hasta}) está lleno.` : '');

  // ── Lo que usan los formularios de Edwin (ver CODIGOS en el generador) ──
  let MIRANDO = false;
  const INV_COD = window.INV_COD = {
    // El código con el que se guarda; null: no se guarda, y ya se vio por qué (o la persona dijo que no).
    //   - de InConexión: el mismo de siempre al editar; uno nuevo lleva la marca que el servidor cambia por el definitivo. El rango de
    //     un equipo administrable depende de su tipo (`sub`), que se cambia en el mismo formulario;
    //   - alquilado: el que está escrito.
    // Antes de tocar el código de uno ya guardado, se confirma.
    async codigo(...a) {
      if (MIRANDO) return null; // doble clic: el primero todavía está preguntando
      MIRANDO = true;
      try { return await INV_COD.elegir(...a); } finally { MIRANDO = false; }
    },
    async elegir(sk, id, nid, sub) {
      const x = id ? find(sk, id) : null, viejo = (x && x[R.llave(sk)]) || '', era = !!x && alq(x.propiedad), prop = duenoEn(x), rg = rangoDe(sk, sub), el = $(sk === 'admin' ? '#adCod' : '#i_' + S[sk].key);
      const no = (m) => { toast(m, true); if (el && !el.readOnly) el.focus(); return null; };
      const que = x && `${esc(sk === 'admin' ? x.tipo : cap(S[sk].one))} <b>${esc(viejo || 'sin código')}</b>`, queda = viejo ? ' El anterior queda en el Historial.' : '';
      if (alq(prop)) {
        const c = el && !el.readOnly ? limpio(el.value) : viejo;
        if (era && c === viejo) return viejo; // no se tocó
        const mal = noSirve(c, prop, id) || (x && c === viejo && delSistema(sk, x) ? `El ${c} lo puso el sistema. ${R.falta(prop)}` : '');
        if (mal) return no(mal);
        if (R.clave(c) !== R.clave(viejo)) { // al guardar se vuelve a mirar; así, si otra persona lo acaba de usar, no se pierde lo escrito
          try { const { piezas } = await C.revisar([{ n: 0, seccion: sk, codigo: c, propiedad: prop }], 'agregar'); if (piezas[0].motivo) return no(piezas[0].motivo); } catch (e) { /* sin red: se mira al guardar */ }
        }
        if (!x || c === viejo) return c;
        return await ask(`${que} ${era ? 'cambia de código' : `pasa de InConexion a ${esc(prop)}`}: queda con el <b>${esc(c)}</b>, el del proveedor.${queda} ¿Confirmas el cambio?`, 'Sí, cambiar') ? c : null;
      }
      if (x && !(era ? !(porCorregir(x) && R.enRango(viejo, rg)) : sk === 'admin' && admPideNuevo(x, sub))) return viejo;
      if (porQueNo(rg)) return no(porQueNo(rg));
      if (!x) return R.marca(nid);
      return await ask(era ? `${que} pasa de ${esc(x.propiedad)} a InConexion: deja el código del proveedor y recibe uno del sistema.${queda} ¿Confirmas el cambio?`
        : `${que} pasa a ser ${esc(sub)}, que es de otro rango (${esc(rg.nombre)}). Recibe un código nuevo; el anterior queda en el Historial y no se vuelve a usar. ¿Confirmas el cambio?`, 'Sí, cambiar') ? R.marca(id) : null;
    },
    // Antes de guardar: si un serial que se acaba de escribir ya lo tiene otro equipo, se pregunta. false: la persona prefirió revisarlo.
    async seriales(sk, id) {
      const x = id ? find(sk, id) : {}, L = casillas(sk).filter(([f, el]) => norm(el.value) !== norm(x[f.k])).map(([f, el]) => [f.l, el.value.trim(), otroCon(el.value, id)]).filter(([, , otro]) => otro);
      return !L.length || ask(`${L.map(([l, v, otro]) => `${esc(l)}: el <b>${esc(v)}</b> ya lo tiene ${esc(otro)}.`).join('<br>')}<br><br>¿Guardar de todas formas?`, 'Guardar');
    },
    // El nombre del equipo termina en su código («equipomed-10001»): si cambia el código, cambia con él.
    nombre: (nom, viejo, cod) => (viejo && String(nom).endsWith('-' + viejo) ? String(nom).slice(0, -String(viejo).length) + cod : nom),
    ver: (c) => (!c || R.esMarca(c) ? 'con el código por asignar' : c),
    // Guarda ya. false: el servidor no lo aceptó, y la pantalla ya muestra lo que hay en SinCo con el motivo.
    async guardado(deCopia) {
      const b = $$('#mfoot .btn'); b.forEach((x) => { x.disabled = true; });
      const r = await C.guardarAhora(null, deCopia);
      if (r.ok) await refrescar().catch(() => { /* se vuelve a pedir al abrir un formulario */ }); // el que sigue, y a quién le falta el del proveedor
      b.forEach((x) => { x.disabled = false; });
      return !r.perdido;
    },
    // 24/12/2026: el número de un acta nueva también lo pone el servidor al guardar (como la marca de un código). Dos personas a la
    // vez no pueden tener el mismo, y es el que sale impreso.
    acta() { const id = uid(); return { id, numero: R.marca(id) }; },
    // Antes del PDF: que el acta haya quedado guardada, con su número. false: no quedó, y ya se vio por qué (otra persona cambió lo mismo, o no hay red).
    async numeradas(actas) {
      if (!await INV_COD.guardado()) return false;
      if (!actas.some((a) => R.esMarca(a.numero))) return true;
      closeModal(); render(); toast('No hay conexión con SinCo. El movimiento se guarda cuando vuelva; el acta la descargas, o la subes firmada, después en «Actas».', true);
      return false;
    },
    // El botón «PDF» de un acta que todavía no se ha guardado: se explica, en vez de sacarla con «Por asignar (…)» impreso.
    sinNumero(a) {
      if (!R.esMarca(a.numero)) return false;
      toast('Esta acta todavía no se ha guardado en SinCo, así que no tiene número. Cuando vuelva la conexión, descárgala otra vez.', true);
      return true;
    },
    // ── «Descargar el acta al guardar» ── Sin marcar, el acta se crea igual, con su número, y queda por firmar en «Actas pendientes». El servidor recuerda lo último que
    // eligió cada cuenta; la primera vez sale marcada. Si no se pudo guardar (sin red, o en «Ver como»), vale hasta que se cierre el Inventario.
    casilla: () => `<label class="bajar"><input type="checkbox" id="bajarActa"${bajar ? ' checked' : ''}> Descargar el acta al guardar</label>`,
    descarga: () => bajar,
    elegirDescarga(si) { bajar = si; guardando = guardando.then(() => DESCARGA.guardar(si)).catch(() => {}); },
    // Con el acta ya firmada adjunta no hay PDF que descargar: la casilla no aplica, sin cambiar lo que la persona eligió.
    conFirmada(f) { const c = $('#bajarActa'); c.disabled = !!f; c.checked = bajar && !f; },
    SIN_BAJAR: ', sin descargar: queda en «Actas pendientes»',
    // Los códigos que puso el servidor, en lo que está en pantalla y en memoria.
    tomar(cod) {
      const v = (x) => { if (typeof x === 'string') return x.includes('Por asignar (') ? R.ponerCodigos(x, cod) : x; if (x && typeof x === 'object') for (const k in x) { const y = v(x[k]); if (y !== x[k]) x[k] = y; } return x; };
      v(DB);
      for (const id of ['view', 'mtitle', 'mbody']) {
        const w = document.createTreeWalker(document.getElementById(id), NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { const t = w.currentNode; if (t.data.includes('Por asignar (')) t.data = R.ponerCodigos(t.data, cod); }
      }
    },
    // Una copia restaurada: a lo que venga sin código se le asigna uno. A un alquilado no: lo escribe la persona.
    marcar() { for (const sk of R.seccionesDe(DB)) for (const r of DB[sk] || []) { if (!r.id) r.id = uid(); if (!r[R.llave(sk)] && !alq(r.propiedad)) r[R.llave(sk)] = R.marca(r.id); } },
    rangoDe: (t) => { const r = t && R.porClave(t.rango); return r && !r.reservado ? r : null; },
    textoAdm: () => 'El código lo pone el sistema según el tipo: ' + [...new Set(ADM_T.map((t) => rangoDe('admin', t[0])))].reverse().map((rg) => `${admDe(rg)}, del ${rg.desde} al ${rg.hasta}`).join('; ') + '. Si es alquilado, se escribe el que ya trae el equipo.',
    selRango(t, conRegistros) {
      const fijo = conRegistros && INV_COD.rangoDe(t);
      return `<div class="f req"><label for="te_rango">Rango de códigos</label><select id="te_rango" ${fijo ? 'disabled' : ''}><option value="">Elige el rango…</option>${R.RANGOS.filter((r) => !r.reservado).map((r) => `<option value="${r.clave}" ${t.rango === r.clave ? 'selected' : ''}>${esc(r.nombre)} (${r.desde} a ${r.hasta})</option>`).join('')}</select>${fijo ? '<small class="cod-nota">No se puede cambiar porque ya hay registros.</small>' : ''}</div>`;
    },
    cargar,
  };
  const admDe = (rg) => ADM_T.map((t) => t[0]).filter((t) => rangoDe('admin', t) === rg).join(', ');
  const admPideNuevo = (x, tipo) => rangoDe('admin', x.tipo) !== rangoDe('admin', tipo) && !!x.codigo && !esAnterior('admin', x);
  window.admNext = (t) => { const d = deServidor(rangoDe('admin', t)); return (d && d.siguiente) || ''; };

  // ── Los formularios: el código que sigue, sin poder escribirlo; si es alquilado, se escribe ──
  // El rango de torres lo comparten dos tipos. En el formulario, cada uno dice solo lo suyo (pedido del usuario, 30/12/2026).
  const rangoEn = (sk, rg) => (rg.clave !== 'torres' ? rg.nombre : INV_EQUIPOS.esTodoEnUno(S[sk]) ? 'Todo en uno' : S[sk].label);
  // Lo que dice debajo del código de uno nuevo.
  function notaNuevo(el, nota, rg, sk) {
    const d = deServidor(rg), no = porQueNo(rg);
    el.value = (d && d.siguiente) || '';
    nota.textContent = no || (d ? `Es el que sigue (${rangoEn(sk, rg)}). Queda en firme al guardar.${d.aviso ? ` Solo quedan ${n(d.disponibles)} códigos en este rango.` : ''}` : 'Buscando el que sigue…');
    nota.style.color = no || (d && d.aviso) ? 'var(--bad)' : '';
  }
  // El campo del código, según «Propietario / proveedor» y, en un administrable, su tipo (`sub()`). `x`: el que se edita.
  function campoCodigo(sk, x, el, nota, sub) {
    const viejo = (x && x[R.llave(sk)]) || '', era = !!x && alq(x.propiedad), id = x && x.id;
    let escrito = null, modo = null; // lo que se escribió no se pierde al ir y volver
    nota.setAttribute('aria-live', 'polite');
    const pon = () => {
      const prop = duenoEn(x), si = alq(prop), rg = rangoDe(sk, sub && sub()), antes = el.value;
      if (si !== modo) {
        if (modo) escrito = el.value;
        modo = si; el.readOnly = !si; el.value = !si || (escrito === null && x && !delSistema(sk, x)) ? viejo : escrito || '';
        el.closest('.f').classList.toggle('req', si || sk !== 'admin');
        if (si) { el.maxLength = 40; el.placeholder = 'El que ya trae el equipo'; el.removeAttribute('title'); } else { el.removeAttribute('maxlength'); el.placeholder = ''; el.title = 'Lo pone el sistema, no se puede escribir'; el.closest('.f').classList.remove('falta'); }
      }
      const c = limpio(el.value), mal = si && c && !(era && c === viejo) ? noSirve(c, prop, id) : '';
      let t = '', ojo = true;
      if (mal) t = mal + '.';
      else if (si && x && porCorregir(x) && c === viejo) t = `${viejo ? `El ${viejo} lo puso el sistema. ` : ''}Escribe el código que ya trae el equipo de ${prop}.`;
      else if (si && x && !era && c && c === viejo && !delSistema(sk, x)) t = `Ahora es de ${prop}. Si el equipo trae otro código, cámbialo.`;
      else if (si && x && !era) { t = `Ahora es de ${prop}: escribe el código que ya trae el equipo.${viejo ? ` El ${viejo} queda en el Historial.` : ''}`; ojo = !c || c === viejo; }
      else if (si) { t = `El que ya trae el equipo de ${prop}. No se puede repetir.`; ojo = false; }
      else if (!x) notaNuevo(el, nota, rg, sk);
      else if (era && !(porCorregir(x) && R.enRango(viejo, rg))) {
        const d = deServidor(rg); el.value = (d && d.siguiente) || '';
        t = porQueNo(rg) || `Ahora es de InConexion: al guardar ${viejo ? `deja el ${viejo} y ` : ''}recibe uno del sistema.`;
      } else {
        ojo = sk === 'admin' && !era && admPideNuevo(x, sub()); const d = deServidor(rg);
        t = esAnterior(sk, x) ? ANTES + ': no cambia' : ojo ? `Pasa a otro rango (${rg.nombre}): al guardar recibe un código nuevo${d && d.siguiente ? `, sigue el ${d.siguiente}` : ''}.` : 'No cambia al editar';
      }
      if (t) { nota.textContent = t; nota.style.color = ojo ? 'var(--bad)' : ''; }
      if (el.value !== antes) el.dispatchEvent(new Event('input')); // el nombre que se sugiere lleva el código
    };
    el.addEventListener('input', pon);
    const dueno = $('#i_propiedad'); if (dueno) dueno.addEventListener('change', pon);
    pon();
    refrescar().then(() => { if (el.isConnected) pon(); }).catch(() => { if (!x && !modo) nota.textContent = 'Lo pone el sistema al guardar'; });
    return pon;
  }
  const _openForm = window.openForm;
  window.openForm = function (sk, id, pre) {
    _openForm(sk, id, pre);
    const f = FORM, el = $('#i_' + S[sk].key);
    if (!f || f.sk !== sk || !el || (!id && CUR !== 'ingreso')) return;
    el.insertAdjacentHTML('afterend', '<small class="cod-nota" id="codNota"></small>');
    el.setAttribute('aria-describedby', 'codNota');
    campoCodigo(sk, id ? find(sk, id) : null, el, $('#codNota'));
    for (const [c, el] of casillas(sk)) {
      el.insertAdjacentHTML('afterend', `<small class="cod-nota" id="ser_${c.k}" style="color:var(--bad)" aria-live="polite"></small>`);
      const pon = () => { const otro = otroCon(el.value, id); $('#ser_' + c.k).textContent = otro ? `Este serial ya lo tiene ${otro}.` : ''; };
      el.addEventListener('change', pon); pon();
    }
    if (id && KINDS.length > 1) $('#mfoot').insertAdjacentHTML('afterbegin', `<div class="left"><button class="btn" ${A('invCambiarTipo', sk, id)}>Cambiar tipo</button></div>`);
    setTimeout(() => { const s = $$('#frm input:not([type=checkbox]),#frm select').find((x) => x !== el && !x.readOnly && !x.disabled); if (s) s.focus(); }, 40);
  };
  const _openAdmForm = window.openAdmForm;
  window.openAdmForm = function (id) {
    _openAdmForm(id);
    const el = $('#adCod'), tipo = $('#adTipo');
    if (!el || (!id && CUR !== 'ingreso')) return;
    // El tipo decide el rango: al cambiarlo, el código que sigue o el aviso cambian con él.
    tipo.onchange = campoCodigo('admin', id ? find('admin', id) : null, el, el.nextElementSibling, () => tipo.value);
  };

  // ── «Código anterior a los rangos»: en la ficha y en las listas ──
  const _openDetail = window.openDetail;
  window.openDetail = function (sk, id) {
    _openDetail(sk, id);
    const r = find(sk, id);
    if (!r) return;
    const t = esAnterior(sk, r) ? `<div class="note">${ANTES}: lo conserva siempre y no cuenta en el consecutivo.</div>` : porCorregir(r) ? `<div class="note w">Es alquilado (${esc(r.propiedad)}) y ${r[R.llave(sk)] ? 'su código lo puso el sistema' : 'no tiene código'}. Edítalo y escribe el que ya trae el equipo.</div>`
      : alq(r.propiedad) ? `<div class="note">El código es el del proveedor (${esc(r.propiedad)}): el que ya trae el equipo.</div>` : '';
    if (t) $('#mbody').insertAdjacentHTML('afterbegin', t);
  };
  // En cada fila de esa tabla que muestra el código de su registro: `de(tr)` = [tipo, id].
  function marcarFilas(caja, de) {
    $$(caja + ' tbody tr[data-id]').forEach((tr) => {
      const [sk, id] = de(tr), r = DB[sk] && find(sk, id), td = $('td.code', tr);
      if (!r || !td || !td.firstChild || td.firstChild.textContent.trim() !== String(r[R.llave(sk)] || '').trim()) return;
      const t = esAnterior(sk, r) ? ['Anterior a los rangos', ANTES] : porCorregir(r) ? ['Falta el del proveedor', `Es alquilado (${r.propiedad}) y su código lo puso el sistema: edítalo`] : alq(r.propiedad) ? ['Del proveedor', `Código de ${r.propiedad}: el que ya trae el equipo`] : null;
      if (t) td.insertAdjacentHTML('beforeend', `<small class="cod-antes${porCorregir(r) ? ' mal' : ''}" title="${esc(t[1])}">${t[0]}</small>`);
    });
  }
  for (const [f, caja, de] of [['drawTable', '#tw', (tr, sk) => [sk, tr.dataset.id]], ['drawAdm', '#admw', (tr) => ['admin', tr.dataset.id]], ['drawInv', '#iw', (tr) => [tr.dataset.sk, tr.dataset.id]], ['drawCombo', '#cw', (tr) => [tr.dataset.sk, tr.dataset.id]]]) {
    const _dibuja = window[f];
    window[f] = function (a) { _dibuja(a); marcarFilas(caja, (tr) => de(tr, a)); };
  }

  // ── Cambiar el tipo de un elemento ──
  // Pasa los campos que se llaman igual; los que no tienen lugar en el tipo nuevo quedan escritos en el Historial.
  function pasar(sk, a, r) {
    const nuevo = { id: r.id }, sin = [];
    for (const f of S[sk].fields) {
      const v = r[f.k];
      if (f.k === S[sk].key || v === undefined || v === '' || v === null) continue;
      const g = S[a].fields.find((x) => x.k !== S[a].key && (x.k === f.k || norm(x.l) === norm(f.l) || (SERIAL.includes(x.k) && SERIAL.includes(f.k))));
      if (g) nuevo[g.k] = v; else if (!f.hide || f.antes) sin.push(`${f.l}: ${f.t === 'date' || f.t === 'datetime' ? fmtDT(v) : v}`);
    }
    for (const k in r) if (k !== 'id' && !S[sk].F[k] && !S[a].F[k]) nuevo[k] = r[k]; // lo que no es un campo (el último responsable)
    if (S[a].F.estado && !nuevo.estado) nuevo.estado = 'Libre';
    return { nuevo, sin };
  }
  // Solo pasa con los de antes del 23/12/2026: otro elemento tiene el mismo código.
  const repetido = (c, id) => R.seccionesDe(DB).some((k) => (DB[k] || []).some((x) => x.id !== id && x[R.llave(k)] === c));
  // Al cambiar de tipo: uno anterior a los rangos conserva su código, y un alquilado, el del proveedor; los demás, si el tipo nuevo es del mismo rango.
  const pideNuevo = (sk, r, rg) => { const c = r[S[sk].key]; return !alq(r.propiedad) && (repetido(c, r.id) || !(R.enRango(c, rg) || esAnterior(sk, r))); };
  function invCambiarTipo(sk, id) {
    const r = find(sk, id);
    if (r.agenteId) { toast('Está asignado a una persona. Primero recíbelo y después cambia el tipo.', true); return; }
    modal(`Cambiar tipo · ${cap(S[sk].one)} ${title(sk, r)}`, `<div class="f"><label for="ctA">Tipo nuevo</label><select id="ctA">${KINDS.filter((k) => k !== sk).map((k) => `<option value="${k}">${esc(cap(S[k].one))}</option>`).join('')}</select></div><div id="ctQue" style="margin-top:12px" role="status"></div>`,
      `<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" id="ctSi" ${A('invHacerCambio', sk, id)}>Cambiar tipo</button>`, true);
    const pinta = () => {
      const a = $('#ctA').value, de = rangoDe(sk), rg = rangoDe(a), otro = pideNuevo(sk, r, rg), no = otro ? porQueNo(rg) : '', d = deServidor(rg), { sin } = pasar(sk, a, r);
      $('#ctSi').disabled = !!no;
      $('#ctQue').innerHTML = (no ? `<div class="note w">${esc(no)}</div>` : otro
        ? `<div class="note w"><b>${de === rg ? 'Otro elemento tiene el mismo código.' : 'Es otro rango de códigos.'}</b> Pasa de ${esc(de ? de.nombre : 'sin rango')} a ${esc(rg.nombre)}: ${r[S[sk].key] ? `deja el código <b>${esc(r[S[sk].key])}</b> y recibe uno nuevo` : 'recibe un código'}${d ? ` (sigue el ${d.siguiente})` : ''}.${r[S[sk].key] ? ' El anterior queda en el Historial y no se vuelve a usar.' : ''}</div>`
        : `<div class="note">${alq(r.propiedad) ? `Es alquilado (${esc(r.propiedad)})` : R.enRango(r[S[sk].key], rg) ? 'Es el mismo rango' : ANTES}: conserva el <b>${esc(title(sk, r))}</b>.</div>`) + (sin.length ? `<div class="note">Estos datos no tienen lugar en el tipo nuevo y quedan solo en el Historial: ${esc(sin.join(' · '))}</div>` : '');
    };
    $('#ctA').onchange = pinta; pinta();
    refrescar().then(() => { if ($('#ctA')) pinta(); }).catch(() => { /* se revisa al guardar */ });
  }
  async function invHacerCambio(sk, id) {
    const a = $('#ctA').value, r = find(sk, id), rg = rangoDe(a), viejo = r[S[sk].key] || '', otro = pideNuevo(sk, r, rg);
    if (otro && !await ask(`${esc(cap(S[sk].one))} <b>${esc(viejo || 'sin código')}</b> pasa a ser ${esc(S[a].one)} y recibe un código nuevo. ¿Confirmas el cambio?`, 'Sí, cambiar')) return;
    const { nuevo, sin } = pasar(sk, a, r), cod = otro ? R.marca(id) : viejo;
    nuevo[S[a].key] = cod;
    if (otro && viejo && nuevo.nom) nuevo.nom = String(nuevo.nom).split(viejo).join(cod);
    DB[sk] = DB[sk].filter((x) => x.id !== id); DB[a].push(nuevo);
    DB.asig.forEach((h) => { if (h.equipoId === id) h.sk = a; }); // las actas no cambian: conservan el código que tenía ese día
    log('Cambio de tipo', a, cod, `Antes: ${S[sk].one} con el código ${viejo || '(sin código)'}${sin.length ? ' · Datos del tipo anterior: ' + sin.join('; ') : ''}`);
    save();
    if (!await INV_COD.guardado()) return;
    closeModal(); render(); toast(`Ahora es ${S[a].one}, código ${INV_COD.ver(nuevo[S[a].key])}.`);
  }

  // ── Excel: plantilla ──
  const hojaDe = (sk) => S[sk].sheet.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31);
  const columnas = (sk) => S[sk].fields.filter((f) => !f.hide).map((f) => (S[sk].A[norm(f.l)] === f.k ? f.l : (f.x && f.x[0]) || f.k));
  const ADM_COL = ['Código', 'Tipo', 'Propietario / proveedor', 'Marca', 'Modelo', 'Serial', 'Dirección IP', 'Sede', 'Ubicación', 'Responsable', 'Estado', 'Observaciones'];
  const DUENO = ['propietario / proveedor', 'propietario', 'propiedad', 'proveedor'];
  const LEEME = 'Instrucciones';
  function invPlantilla() {
    const wb = XLSX.utils.book_new(), hoja = (nombre, filas, anchos) => { const ws = XLSX.utils.aoa_to_sheet(filas); ws['!cols'] = anchos; XLSX.utils.book_append_sheet(wb, ws, nombre); };
    const L = DB.lists, uno = (t, v) => [t, v.join(', ')];
    hoja(LEEME, [['Cómo llenar esta plantilla'], ['1.', 'Una fila por elemento, en la hoja de su tipo. No cambies los títulos de las columnas.'],
      ['2.', 'Escribe de quién es en «Propietario / proveedor». Si lo dejas vacío, es de InConexion.'],
      ['3.', 'De InConexion: deja vacía la columna del código; el sistema pone el que sigue, en el orden de las filas. Si escribes uno, se acepta solo si está en el rango de su tipo y no está repetido, ni aquí ni en el sistema.'],
      ['4.', 'Alquilado (Alcom u otro proveedor): escribe el código que ya trae el equipo. Es obligatorio: sin él, la fila se rechaza. No se puede repetir. Pon esa columna como texto para que Excel no cambie los ceros.'],
      ['5.', 'Todo en uno: el serial de su pantalla va en la misma fila y es opcional. Una torre no lo lleva: su monitor se registra en la hoja «Monitores». El teclado y el mouse también van en sus propias hojas.'],
      ['6.', 'Súbela en «Ajustes y datos» → «Importar Excel». Verás una vista previa antes de guardar.'], [],
      ['Rangos (solo lo de InConexion)', ''], ...R.RANGOS.filter((r) => !r.reservado).map((r) => [r.nombre, `${r.desde} a ${r.hasta}${admDe(r) ? `: ${admDe(r)} (van en la hoja «Equipos Administrables»)` : ''}`]), [],
      uno('Sedes', L.sedes), uno('Operaciones', L.operaciones), uno('Estados', L.estados), uno('Propietarios', L.propiedades), uno('Tipos de equipo administrable', ADM_T.map((t) => t[0]))], [{ wch: 42 }, { wch: 100 }]);
    const anchos = (c) => c.map((x) => ({ wch: Math.max(14, x.length + 3) }));
    KINDS.forEach((k) => { const c = columnas(k); hoja(hojaDe(k), [c], anchos(c)); });
    hoja('Equipos Administrables', [ADM_COL], anchos(ADM_COL));
    writeWB(wb, 'Plantilla_inventario.xlsx');
  }

  // ── Excel: leer, vista previa, guardar y revertir ──
  const MODOS = { agregar: 'agregar', merge: 'combinar', replace: 'reemplazar' };
  const enBlanco = (raw) => Object.values(raw).every((v) => v === null || v === undefined || String(v).trim() === '');
  const codLimpio = (c) => (realV(c) ? String(c).trim() : '');
  // De quién es la pieza y, si es alquilada, su código tal como está en la celda: a los de InConexión se les completan ceros y al del
  // proveedor no se le cambia nada. `esCod(título)`: la columna del código. Una fecha es un código que Excel cambió.
  function conDueno(p, raw, def, esCod) {
    const k = R.llave(p.sk), d = Object.keys(raw).find((x) => DUENO.includes(norm(x)) && realV(clean(raw[x]))); // vacío, «N/A» o «PENDIENTE»: no lo dice
    p.dice = !!d;
    p.r.propiedad = d ? clean(raw[d], { t: 'sel', o: 'propiedades' }) : def || 'InConexion'; // `def`: en la hoja de alquilados de Edwin, Alcom
    if (!alq(p.r.propiedad)) return p;
    const h = Object.keys(raw).find((x) => esCod(norm(x)) && raw[x] !== null && String(raw[x]).trim() !== '');
    p.fecha = !!h && raw[h] instanceof Date;
    p.r[k] = h && !p.fecha && R.motivoProveedor(raw[h], p.r.propiedad) !== R.falta(p.r.propiedad) ? limpio(raw[h]) : '';
    return p;
  }
  // Un equipo administrable, leído con la misma función de Edwin (que lo deja en DB.admin).
  function deAdmin(raw) {
    const queda = DB.admin; let r;
    try { DB.admin = []; importAdmRows([raw], 'replace'); r = DB.admin[0]; } finally { DB.admin = queda; }
    if (!r) return null;
    const k = Object.keys(raw).find((h) => norm(h) === 'codigo');
    r.codigo = codLimpio(k ? clean(raw[k]) : '');
    return [conDueno({ sk: 'admin', r }, raw, '', (h) => h === 'codigo')];
  }
  // Los elementos de una fila: uno, o varios si es una hoja vieja con teclado, mouse o diadema en la misma fila.
  function deFila(sk0, def, raw) {
    const mesa = sk0 === '_mesa', sk = mesa ? 'torre' : sk0;
    const partes = Object.keys(raw).some((h) => { const k = LEG.portatil.A[norm(h)]; return k && Object.values(SPLIT).some((ks) => ks.includes(k)) && realV(clean(raw[h])); });
    const leg = mesa ? LEG.mesa : sk0 === 'portatil' && partes ? LEG.portatil : null, r0 = normRow(sk, raw, def, leg);
    if (!r0) return null;
    const dueno = (r) => conDueno({ sk, r }, raw, def.propiedad, (h) => (leg || S[sk]).A[h] === S[sk].key);
    if (!leg) return [dueno(Object.assign(r0, { [S[sk].key]: codLimpio(r0[S[sk].key]) }))];
    const { main, parts } = explode(r0);
    main.codigo = codLimpio(main.codigo);
    // Edwin le ponía a la parte sin código el del equipo; ahora recibe el suyo.
    return [dueno(main), ...parts.map((p) => { const k = S[p.sk].key; p.r[k] = codLimpio(r0[k]); return p; })];
  }
  // Lo que salió del formulario el 28/12/2026 (corrección de Bryan): un Excel que traiga esas columnas se sube igual, sin ellas, y se avisa.
  const SALIERON = /^(sistema operativo|(marca|serial)( del)? (teclado|mouse))$/;
  function leer(sheets) {
    const X = { filas: [], agentes: [], asig: [], ignoradas: [], columnas: [], salieron: [] };
    for (const [hoja, rows] of Object.entries(sheets)) {
      if (norm(hoja) === norm(LEEME)) continue;
      const propio = KINDS.find((k) => S[k].custom && norm(hojaDe(k)) === norm(hoja)), tg = propio ? [propio, {}] : sheetTarget(hoja);
      const llenas = rows.filter((x) => !enBlanco(x));
      if (tg === 'skip' || !llenas.length) continue;
      if (tg === 'agentes') { X.agentes.push(...llenas); continue; }
      if (tg === 'asig') { X.asig.push(...llenas); continue; }
      if (!tg) { X.ignoradas.push(hoja); continue; }
      const adm = tg === 'adm', sch = adm ? null : tg[0] === '_mesa' ? LEG.mesa : S[tg[0]];
      const raras = Object.keys(llenas[0]).filter((h) => !/^__EMPTY/.test(h) && !DUENO.includes(norm(h)) && !(adm ? ADM_COL.some((c) => norm(c) === norm(h)) || ['ip', 'obs', 'fecha de registro'].includes(norm(h)) : sch.A[norm(h)] || norm(h) === 'identif' || (tg[0] === 'portatil' && LEG.portatil.A[norm(h)])));
      for (const [a, son] of [[X.salieron, true], [X.columnas, false]]) { const l = raras.filter((h) => SALIERON.test(norm(h)) === son); if (l.length) a.push(`${hoja}: ${l.join(', ')}`); }
      llenas.forEach((raw) => {
        const f = { hoja, fila: (raw.__rowNum__ || 0) + 1, raw, piezas: (adm ? deAdmin(raw) : deFila(tg[0], tg[1], raw)) || [] };
        if (f.piezas.some((p) => p.fecha)) f.motivo = 'Excel convirtió el código en una fecha: pon esa columna como texto y escríbelo otra vez';
        X.filas.push(f);
      });
    }
    return X;
  }
  const desc = (p) => (p.sk === 'admin' ? [p.r.tipo, p.r.marca, p.r.modelo].filter(Boolean).join(' ') : eqName(p.r));
  const tipoDe = (p) => (p.sk === 'admin' ? 'Administrable' : cap(S[p.sk].one));
  const cifras = (t, c, r) => `<div class="cod-cifras"><span><b>${n(t)}</b> ${t === 1 ? 'fila' : 'filas'}</span><span>=</span><span><b>${n(c)}</b> ${c === 1 ? 'cargada' : 'cargadas'}</span><span>+</span><span class="${r ? 'mal' : ''}"><b>${n(r)}</b> ${r === 1 ? 'rechazada' : 'rechazadas'}</span></div>`;
  const TOPE = 300;
  function tabla(filas, previa) {
    if (!filas.length) return '';
    return `<div class="tablewrap" style="max-height:46vh"><table class="t cod-tabla"><thead><tr><th>Hoja</th><th class="num">Fila</th><th>Tipo</th><th>Código</th><th>Descripción</th><th>Resultado</th></tr></thead><tbody>${filas.slice(0, TOPE).map((f) => {
      const P = f.piezas;
      return `<tr><td data-l="Hoja">${esc(f.hoja)}</td><td data-l="Fila" class="num">${f.fila}</td><td data-l="Tipo">${esc(P.map(tipoDe).join(', ') || '—')}</td><td data-l="Código" class="code">${esc(P.map((p) => (previa ? p.va : p.r[R.llave(p.sk)]) || '—').join(', ') || '—')}</td><td data-l="Descripción">${esc(P.map(desc).filter(Boolean).join(', ') || '—')}</td><td data-l="Resultado">${f.motivo ? `<span style="color:var(--bad)">Rechazada: ${esc(f.motivo)}</span>` : P.some((p) => p.id) ? 'Actualiza el que ya existe' : (previa ? 'Se carga' : 'Cargada') + (P.some((p) => alq(p.r.propiedad)) ? ', con el código del proveedor' : '')}</td></tr>`;
    }).join('')}</tbody></table></div>${filas.length > TOPE ? `<p class="cod-nota">Se muestran las primeras ${TOPE} de ${n(filas.length)}.</p>` : ''}`;
  }
  const diceEn = (raw) => (...h) => Object.keys(raw).some((x) => h.includes(norm(x)) && clean(raw[x]) !== '');
  // El estado que trae la fila cuando no es ninguno de los que hay: la app lo dejaría en «Libre» (o «Activo») sin decirlo.
  const estadoRaro = (p, raw) => {
    const h = Object.keys(raw).find((x) => norm(x) === 'estado'), e = h ? String(clean(raw[h])) : '';
    return (p.sk === 'admin' ? ADM_ST.map((s) => s[0]) : DB.lists.estados).some((x) => norm(x) === norm(e)) ? '' : e;
  };
  // «Combinar» lo que se acaba de exportar: una fila sin código, igual a la que da el Excel para uno que no tiene (los de antes), es ese mismo.
  function reconocer(planas, X) {
    const sin = {}; // por tipo, los que no tienen código y la fila que da el Excel para cada uno (se arma una sola vez)
    const de = (sk) => (sin[sk] = sin[sk] || DB[sk].filter((y) => !y[R.llave(sk)]).map((y) => [y.id, Object.entries((sk === 'admin' ? admData([y]) : rowsFor(sk, [y]))[0]).map(([h, v]) => [h, String(v)])]));
    for (const { n: i, p } of planas) {
      if (p.r[R.llave(p.sk)]) continue;
      const raw = X.filas[i].raw, L = de(p.sk), j = L.findIndex(([, e]) => e.every(([h, v]) => (h in raw ? String(raw[h]) : '') === v)); // una columna que el archivo no trae (es de antes) vale como vacía
      if (j >= 0) p.id = L.splice(j, 1)[0][0];
    }
  }
  // Los seriales del archivo que ya tiene otro equipo (`de`: porSerial) o que vienen dos veces. Si es el mismo elemento, quedaría dos veces: avisa y la persona decide.
  function conSerial(filas, de) {
    const vistos = new Map();
    return filas.flatMap((f) => f.piezas).flatMap((p) => serialesDe(p.r).flatMap(([k, s]) => {
      const x = (de.get(s) || []).find(([, r]) => r.id !== p.id), otra = vistos.get(s);
      vistos.set(s, p);
      return x || (otra && otra !== p) ? [`${tipoDe(p)} ${p.r[k]} (${x ? 'lo tiene ' + quien(x) : 'dos veces en el archivo'})`] : [];
    }));
  }
  // «Combinar»: lo que la fila no dice queda como estaba. Sin esto, el estado volvería a «Libre», y la propiedad y el tipo a los de siempre.
  function soloLoQueDice(p, raw, ya) {
    const dice = diceEn(raw), raro = estadoRaro(p, raw);
    const F = (S[p.sk] || { F: {} }).F; // lo que ya estaba igual tampoco se toca: el Excel le quitaría los saltos de línea
    for (const k in p.r) if (p.r[k] === '' || p.r[k] === clean(ya[k], F[k])) delete p.r[k];
    if (raro ? !p.r.persona || norm(raro) === norm(ya.estado) : !dice('estado', 'identif') && !p.r.persona) delete p.r.estado;
    if (!p.dice) delete p.r.propiedad;
    if (p.sk === 'admin') { delete p.r.fecha; if (!dice('tipo')) delete p.r.tipo; }
  }
  let CARGA = null;
  // Antes de cargar o revertir, lo que falte por guardar: así, si algo falla, no se lleva un cambio de antes. false: ya se ve el motivo.
  async function alDia() {
    const g = await C.guardarAhora();
    if (!g.ok && !g.perdido) toast('Todavía hay un cambio sin guardar en SinCo. Cuando vuelva la conexión, inténtalo otra vez.', true);
    return g.ok;
  }
  async function cargar(nombre, sheets, mode) {
    const X = leer(sheets);
    if (!X.filas.length && !X.agentes.length) { modal('No hay filas para cargar', `<p>En <b>${esc(nombre)}</b> no hay elementos en ninguna hoja conocida.${X.ignoradas.length ? ' Hojas no reconocidas: ' + esc(X.ignoradas.join(', ')) + '.' : ''}</p><p>Descarga la plantilla y llena la hoja de cada tipo.</p>`, `<button class="btn" ${A('invPlantilla')}>Descargar plantilla</button><button class="btn pri" ${A('closeModal')}>Entendido</button>`, true); return; }
    if (!await alDia()) return;
    const planas = [];
    X.filas.forEach((f, i) => f.piezas.forEach((p) => planas.push({ n: i, p })));
    if (mode === 'merge') reconocer(planas, X);
    const porVer = planas.filter(({ p }) => !p.id);
    const [{ piezas }, { cargas }] = await Promise.all([C.revisar(porVer.map(({ n: i, p }) => ({ n: i, seccion: p.sk, codigo: p.r[R.llave(p.sk)], tipo: p.sk !== 'admin' || (mode === 'merge' && !diceEn(X.filas[i].raw)('tipo')) ? undefined : p.r.tipo, propiedad: String(p.r.propiedad || ''), dicePropietario: !!p.dice })), MODOS[mode]), refrescar()]);
    porVer.forEach(({ n: i, p }, j) => { const v = piezas[j]; p.va = v.codigo || p.r[R.llave(p.sk)]; p.id = v.id; if (v.id) p.r[R.llave(p.sk)] = v.codigo; if (v.propiedad) p.r.propiedad = v.propiedad; if (v.motivo && !p.fecha) X.filas[i].motivo = [X.filas[i].motivo, v.motivo].filter(Boolean).join(' · '); });
    X.filas.forEach((f) => { if (!f.piezas.length) f.motivo = 'La fila no tiene datos del elemento'; });
    const malas = X.filas.filter((f) => f.motivo), buenas = X.filas.filter((f) => !f.motivo);
    CARGA = { X, nombre, mode, malas, buenas };
    const otra = mode !== 'replace' && buenas.some((f) => f.piezas.some((p) => !p.id)) && cargas.find((c) => c.archivo === nombre && !c.revertidaAt); // subir dos veces el mismo archivo crearía todo dos veces
    const seriales = conSerial(buenas, mode === 'replace' ? new Map() : porSerial());
    const raros = {};
    buenas.forEach(({ hoja, raw, piezas: [p] }) => {
      const e = estadoRaro(p, raw), k = e && `${hoja}: ${e} → ${mode === 'merge' && DB[p.sk].some((x) => x.id === p.id) ? 'sigue el que tenía' : p.r.estado}`;
      if (e) raros[k] = (raros[k] || 0) + 1;
    });
    const puede = buenas.length > 0 || (mode !== 'replace' && !X.filas.length);
    // Un propietario mal escrito cambiaría la regla del código sin que se note.
    const nuevos = [...new Set(X.filas.flatMap((f) => f.piezas.map((p) => p.r.propiedad)).filter((v) => alq(v) && !DB.lists.propiedades.some((l) => norm(l) === norm(v))))];
    modal('Vista previa · ' + nombre, `<p style="margin-top:0">Todavía no se ha guardado nada.</p>${cifras(X.filas.length, buenas.length, malas.length)}
      ${mode === 'replace' ? '<div class="note w">Reemplaza todo el inventario actual por estas filas. Los códigos ya usados no se vuelven a usar.</div>' : ''}
      ${otra ? `<div class="note w">Ya se cargó un archivo con este nombre el ${esc(cuando(otra.fecha))} (${n(otra.cargadas)} ${otra.cargadas === 1 ? 'fila' : 'filas'}). Si es el mismo, las filas sin código quedarían dos veces.</div>` : ''}
      ${seriales.length ? `<div class="note w">${n(seriales.length)} ${seriales.length === 1 ? 'serial repetido' : 'seriales repetidos'}: ${esc(seriales.slice(0, 20).join(', '))}${seriales.length > 20 ? ` y ${n(seriales.length - 20)} más` : ''}. Si es el mismo elemento, quedaría dos veces: quita esa fila, o escríbele su código y usa «Combinar».</div>` : ''}
      ${X.salieron.length ? `<div class="note w">Columnas que el inventario ya no usa: el archivo se carga sin ellas. ${esc(X.salieron.join(' · '))}. El teclado y el mouse se registran en su propio apartado.</div>` : ''}${X.columnas.length ? `<div class="note w">Columnas que no se reconocen y no se cargan. ${esc(X.columnas.join(' · '))}</div>` : ''}${Object.keys(raros).length ? `<div class="note w">Estados que no se reconocen, y cómo quedan esas filas. ${esc(Object.entries(raros).map(([k, c]) => `${k} (${n(c)})`).join(' · '))}</div>` : ''}${X.ignoradas.length ? `<div class="note">Hojas no reconocidas: ${esc(X.ignoradas.join(', '))}</div>` : ''}
      ${nuevos.length ? `<div class="note w">Propietarios que no están en la lista de Ajustes: ${esc(nuevos.join(', '))}. Sus equipos se toman como alquilados.</div>` : ''}
      ${X.agentes.length ? `<div class="note">También trae ${n(X.agentes.length)} agentes.</div>` : ''}${tabla(malas.concat(buenas), true)}`,
      `${malas.length ? `<div class="left"><button class="btn" ${A('invRechazadas')}>Descargar rechazadas</button></div>` : ''}<button class="btn ghost" ${A('closeModal')}>Cancelar</button><button class="btn pri" ${puede ? '' : 'disabled'} ${A('invCargarYa')}>${buenas.length || X.filas.length ? `Cargar ${n(buenas.length)} ${buenas.length === 1 ? 'fila' : 'filas'}` : 'Cargar agentes'}</button>`, 'lg');
  }
  async function invCargarYa() {
    const { X, nombre, mode, malas, buenas } = CARGA, orden = [];
    if (mode === 'replace') { DB.agentes = []; DB.asig = []; KINDS.forEach((k) => { DB[k] = []; }); if (buenas.some((f) => f.piezas.some((p) => p.sk === 'admin'))) DB.admin = []; }
    for (const f of buenas) for (const p of f.piezas) {
      const k = R.llave(p.sk), ya = p.id && DB[p.sk].find((x) => x.id === p.id);
      if (p.id) p.r.id = p.id;
      if (ya) { soloLoQueDice(p, f.raw, ya); p.r = Object.assign(ya, p.r); continue; }
      if (!p.r[k]) { p.r[k] = R.marca(p.r.id); orden.push(p.r.id); }
      DB[p.sk].push(p.r);
    }
    if (X.agentes.length) importAgentRows(X.agentes);
    if (X.asig.length && mode === 'replace') importAsigRows(X.asig);
    syncAgents();
    log('Importación de Excel', '', '', `${nombre} · ${MODOS[mode]} · ${X.filas.length} filas = ${buenas.length} cargadas + ${malas.length} rechazadas`);
    save();
    $$('#mfoot .btn').forEach((b) => { b.disabled = true; });
    const r = await C.guardarAhora({ archivo: nombre, modo: MODOS[mode], filas: X.filas.length, cargadas: buenas.length, rechazadas: malas.length, orden });
    if (r.perdido) return; // no la aceptó o no hay red: ya se ve el motivo, y no quedó nada cargado
    render();
    if (!r.ok) { closeModal(); return; }
    modal('Carga terminada', `${cifras(X.filas.length, buenas.length, malas.length)}<p>Si algo quedó mal, puedes revertir la carga completa aquí o después, en «Rangos de códigos».</p>${tabla(malas.concat(buenas), false)}`,
      `<div class="left">${malas.length ? `<button class="btn" ${A('invRechazadas')}>Descargar rechazadas</button> ` : ''}${r.carga ? `<button class="btn danger" ${A('invRevertir', r.carga)}>Revertir carga</button>` : ''}</div><button class="btn pri" ${A('closeModal')}>Entendido</button>`, 'lg');
  }
  function invRechazadas() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(CARGA.malas.map((f) => ({ Hoja: f.hoja, Fila: f.fila, Motivo: f.motivo, ...f.raw }))), 'Rechazadas');
    writeWB(wb, `Filas_rechazadas_${today()}.xlsx`);
  }
  async function invRevertir(id) {
    if (!await ask('Se quita todo lo que trajo esta carga y lo que cambió vuelve a como estaba. Los códigos que usó <b>no se vuelven a usar</b>. ¿Revertir la carga?', 'Revertir carga', true)) return;
    try {
      if (!await alDia()) return;
      await C.revertir(id);
      await C.recargar();
      await refrescar();
      closeModal(); render(); toast('Carga revertida.');
    } catch (e) { modal('No se pudo revertir', `<p style="margin:0">${esc(e.message)}</p>`, `<button class="btn pri" ${A('closeModal')}>Entendido</button>`, true); }
  }

  // ── La vista «Rangos de códigos» ──
  function anteriores() {
    const v = R.seccionesDe(DB).flatMap((sk) => (DB[sk] || []).filter((r) => esAnterior(sk, r)).map((r) => `${sk === 'admin' ? r.tipo : cap(S[sk].one)} ${r[R.llave(sk)]}`));
    return v.length ? `<div class="note" style="margin:12px"><b>${v.length === 1 ? 'Un código anterior a los rangos' : n(v.length) + ' códigos anteriores a los rangos'}:</b> ${esc(v.slice(0, 20).join(', '))}${v.length > 20 ? ` y ${n(v.length - 20)} más` : ''}. ${v.length === 1 ? 'No se renumera, no cuenta' : 'No se renumeran, no cuentan'} en «Asignados» y nadie más ${v.length === 1 ? 'lo' : 'los'} puede usar.</div>` : '';
  }
  function alquilados() {
    const T = R.seccionesDe(DB).flatMap((sk) => (DB[sk] || []).filter((r) => alq(r.propiedad)).map((r) => [sk, r])), mal = T.filter(([, r]) => porCorregir(r));
    if (!T.length) return '';
    return `<div class="note${mal.length ? ' w' : ''}" style="margin:12px"><b>${T.length === 1 ? 'Un equipo alquilado' : n(T.length) + ' equipos alquilados'}:</b> ${T.length === 1 ? 'lleva' : 'llevan'} el código del proveedor y no ${T.length === 1 ? 'gasta' : 'gastan'} el consecutivo.${mal.length ? ` <b>${mal.length === 1 ? 'A uno le falta' : `A ${n(mal.length)} les falta`}</b> (${mal.some(([sk, r]) => r[R.llave(sk)]) ? 'tiene el que puso el sistema' : 'no tiene código'}): ${esc(mal.slice(0, 20).map(([sk, r]) => `${sk === 'admin' ? r.tipo : cap(S[sk].one)} ${r[R.llave(sk)] || 'sin código'} (${r.propiedad})`).join(', '))}${mal.length > 20 ? ` y ${n(mal.length - 20)} más` : ''}. Edítalo y escribe el que ya trae el equipo.` : ''}</div>`;
  }
  const tiposDe = (rg) => [...KINDS.filter((k) => rangoDe(k) === rg).map((k) => S[k].label), ...(admDe(rg) ? [admDe(rg)] : [])];
  function vRangos() {
    const D = datos, btns = `<button class="btn" ${A('invPlantilla')}>${ic('xls')} Descargar plantilla</button><button class="btn pri" ${A('pickFile', 'fileXlsx')}>${ic('xls')} Importar Excel</button>`;
    const sinRango = KINDS.filter((k) => !rangoDe(k));
    const avisos = (D ? D.rangos.filter((r) => r.aviso).map((r) => (r.siguiente ? `Quedan ${n(r.disponibles)} códigos en ${r.nombre}: menos del 5 %.` : `El rango de ${r.nombre} está lleno.`)) : []).concat(sinRango.map((k) => `«${S[k].label}» no tiene rango: elígelo en «Registrar ingreso» → «Editar formulario».`));
    $('#view').innerHTML = header('Rangos de códigos', 'El sistema pone el código de lo que es de InConexion: el que sigue en el rango de su tipo. Un código usado no se vuelve a usar, aunque el elemento se elimine. Lo alquilado lleva el código que ya trae del proveedor.', btns, avisos.map((t) => `<div class="note w" role="alert">${esc(t)}</div>`).join('')) +
      `<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" style="border:0;max-height:none">${D ? `<table class="t cod-tabla"><thead><tr><th>Rango</th><th>Códigos</th><th class="num">Asignados</th><th class="num">Siguiente</th><th class="num">Disponibles</th></tr></thead><tbody>${D.rangos.map((r) => {
        const t = tiposDe(R.porClave(r.clave)).join(', ');
        return `<tr><td data-l="Rango"><span><b>${esc(r.nombre)}</b>${t && norm(t) !== norm(r.nombre) ? `<small class="cod-nota">${esc(t)}</small>` : ''}</span></td><td data-l="Códigos" style="white-space:nowrap">${r.desde} a ${r.hasta}</td><td data-l="Asignados" class="num"><span>${n(r.asignados)}${r.proveedor ? `<small class="cod-nota">y ${n(r.proveedor)} de proveedor</small>` : ''}</span></td><td data-l="Siguiente" class="code num">${r.reservado ? 'Reservado' : r.siguiente || 'Lleno'}</td><td data-l="Disponibles" class="num"${r.aviso ? ' style="color:var(--bad);font-weight:800"' : ''}>${n(r.disponibles)}</td></tr>`;
      }).join('')}</tbody></table>${alquilados()}${anteriores()}` : '<div class="empty">Cargando…</div>'}</div></div>
      <div class="card"><h2 class="htitle" style="font-size:15px">Cargas de Excel</h2>${D && D.cargas.length ? `<div class="tablewrap" style="max-height:none"><table class="t cod-tabla"><thead><tr><th>Fecha</th><th>Archivo</th><th>Quién</th><th class="num">Filas</th><th class="num">Cargadas</th><th class="num">Rechazadas</th><th></th></tr></thead><tbody>${D.cargas.map((c) => `<tr><td data-l="Fecha">${esc(cuando(c.fecha))}</td><td data-l="Archivo">${esc(c.archivo)}</td><td data-l="Quién">${esc(c.usuario)}</td><td data-l="Filas" class="num">${n(c.filas)}</td><td data-l="Cargadas" class="num">${n(c.cargadas)}</td><td data-l="Rechazadas" class="num">${n(c.rechazadas)}</td><td data-l="Estado">${c.revertidaAt ? 'Revertida' : `<button class="btn sm danger" ${A('invRevertir', c.id)}>Revertir</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hdesc" style="margin:0">Todavía no se ha cargado ningún Excel.</p>'}</div>`;
  }
  const clave = () => JSON.stringify(datos);
  async function verRangos() {
    vRangos();
    const antes = clave();
    try { await C.guardarAhora(); await refrescar(); } catch (e) { toast('No se pudieron leer los rangos: ' + e.message, true); return; }
    if (CUR === 'rangos' && clave() !== antes) vRangos();
  }

  IC.rangos = '<path d="M4 5v14M8 5v14M11 5v14M15 5v14M17.5 5v14M20 5v14"/>';
  MENU.splice(MENU.findIndex((x) => x[0] === 'historial'), 0, ['rangos', 'Rangos de códigos']);
  VALID.push('rangos');
  const _render = window.render;
  window.render = function () {
    if (CUR !== 'rangos') return _render();
    drawNav(); $('#invFab').classList.remove('on'); verRangos();
  };
  document.addEventListener('change', (e) => { if (e.target.id === 'bajarActa') INV_COD.elegirDescarga(e.target.checked); });
  Object.assign(ACT, { openForm: window.openForm, openAdmForm: window.openAdmForm, openDetail: window.openDetail, invPlantilla, invCambiarTipo, invHacerCambio, invCargarYa, invRechazadas, invRevertir });
  if (location.hash === '#rangos') go('rangos'); else drawNav();
  // Las listas dicen a qué alquilados les falta el código del proveedor: se sabe cuando contesta el servidor.
  refrescar().then((r) => { if (r.porCorregir && r.porCorregir.length && CUR !== 'rangos' && $('#modal').classList.contains('hide')) window.render(); }).catch(() => { /* se vuelve a pedir al abrir un formulario */ });
})();
