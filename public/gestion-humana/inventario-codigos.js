// inventario-codigos.js — 23/12/2026 (pedido del usuario). Escrito a mano (NO lo genera el script): se carga después de la
// app de Edwin (inventario-app.js) y de su vínculo con Gestión humana, y usa sus mismas funciones y ventanas.
//   - el campo del código no se escribe: muestra el que sigue, y el definitivo lo pone el servidor al guardar;
//   - «Cambiar tipo»: si pasa a otro rango avisa, pide confirmar y el código anterior queda en el Historial (igual en un
//     equipo administrable que pasa a ser de red, o al revés);
//   - los de antes con un código que no es de su rango dicen «Código anterior a los rangos»: no se renumeran;
//   - Excel: plantilla, vista previa (filas = cargadas + rechazadas, con su motivo) y carga que se puede revertir;
//   - la vista «Rangos de códigos».
// Los rangos están en inventario-rangos.js; las reglas, en el servidor (server/inv-codigos.js).
/* global DB:writable, S, ACT, A, $, $$, KINDS, EQK, LEG, SPLIT, FORM, CUR, MENU, VALID, IC, ADM_T, INV_RANGOS, SINCO_INV, XLSX, esc, ic, cap, norm, uid, clean, realV, toast, modal, closeModal, ask,
   log, save, find, go, header, render, drawNav, normRow, explode, sheetTarget, importAdmRows, importAgentRows, importAsigRows, syncAgents, eqName, title, fmtDT, today, writeWB, nowLocal, marcarNav */
(function () {
  'use strict';
  const R = INV_RANGOS, C = SINCO_INV.codigos;
  let datos = null; // lo último que dijo el servidor: { rangos, cargas }

  const refrescar = () => C.leer().then((r) => { datos = r; return r; });
  const deServidor = (rg) => (datos && rg ? datos.rangos.find((x) => x.clave === rg.clave) : null);
  const n = (v) => Number(v).toLocaleString('es-CO');
  const cuando = (iso) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
  const lleno = (rg) => { const d = deServidor(rg); return !!d && !d.siguiente; };
  const rangoDe = (sk, sub) => R.rangoDe(sk, DB.tipos, sub); // `sub`: el tipo de un equipo administrable
  const ANTES = 'Código anterior a los rangos', esAnterior = (sk, r) => R.esAnterior(sk, r, DB.tipos);
  const porQueNo = (rg) => (!rg ? 'Este tipo todavía no tiene rango de códigos. Elígelo en «Editar formulario».' : lleno(rg) ? `El rango de ${rg.nombre} (${rg.desde} a ${rg.hasta}) está lleno.` : '');

  // ── Lo que usan los formularios de Edwin (ver CODIGOS en el generador) ──
  const INV_COD = window.INV_COD = {
    // El código con el que se guarda: el mismo de siempre al editar; uno nuevo lleva la marca que el servidor cambia.
    codigo(sk, id, nid, sub) {
      if (id) return (find(sk, id) || {})[R.llave(sk)] || '';
      const no = porQueNo(rangoDe(sk, sub));
      if (no) { toast(no, true); return ''; }
      return R.marca(nid);
    },
    // El de un equipo administrable: su rango depende del tipo, que se cambia en el mismo formulario. null: no se guarda.
    async codigoAdm(id, nid, tipo) {
      if (!id) return INV_COD.codigo('admin', '', nid, tipo) || null;
      const x = find('admin', id), rg = rangoDe('admin', tipo);
      if (!x || !admPideNuevo(x, tipo)) return (x && x.codigo) || '';
      const no = porQueNo(rg);
      if (no) { toast(no, true); return null; }
      return await ask(`${esc(x.tipo)} <b>${esc(x.codigo)}</b> pasa a ser ${esc(tipo)}, que es de otro rango (${esc(rg.nombre)}). Recibe un código nuevo; el anterior queda en el Historial y no se vuelve a usar. ¿Confirmas el cambio?`, 'Sí, cambiar') ? R.marca(id) : null;
    },
    nuevo: (c) => R.esMarca(c),
    ver: (c) => (!c || R.esMarca(c) ? 'con el código por asignar' : c),
    // Guarda ya. false: el servidor no lo aceptó, y la pantalla ya muestra lo que hay en SinCo con el motivo.
    async guardado() {
      const b = $$('#mfoot .btn'); b.forEach((x) => { x.disabled = true; });
      const r = await C.guardarAhora();
      b.forEach((x) => { x.disabled = false; });
      return !r.perdido;
    },
    // Los códigos que puso el servidor, en lo que está en pantalla y en memoria.
    tomar(cod) {
      const v = (x) => { if (typeof x === 'string') return x.includes('Por asignar (') ? R.ponerCodigos(x, cod) : x; if (x && typeof x === 'object') for (const k in x) { const y = v(x[k]); if (y !== x[k]) x[k] = y; } return x; };
      v(DB);
      for (const id of ['view', 'mtitle', 'mbody']) {
        const w = document.createTreeWalker(document.getElementById(id), NodeFilter.SHOW_TEXT);
        while (w.nextNode()) { const t = w.currentNode; if (t.data.includes('Por asignar (')) t.data = R.ponerCodigos(t.data, cod); }
      }
    },
    // Una copia restaurada: a lo que venga sin código se le asigna uno.
    marcar() { for (const sk of R.seccionesDe(DB)) for (const r of DB[sk] || []) { if (!r.id) r.id = uid(); if (!r[R.llave(sk)]) r[R.llave(sk)] = R.marca(r.id); } },
    rangoDe: (t) => { const r = t && R.porClave(t.rango); return r && !r.reservado ? r : null; },
    textoAdm: () => 'El código lo pone el sistema según el tipo: ' + [...new Set(ADM_T.map((t) => rangoDe('admin', t[0])))].reverse().map((rg) => `${admDe(rg)}, del ${rg.desde} al ${rg.hasta}`).join('; ') + '.',
    selRango(t, conRegistros) {
      const fijo = conRegistros && INV_COD.rangoDe(t);
      return `<div class="f req"><label for="te_rango">Rango de códigos</label><select id="te_rango" ${fijo ? 'disabled' : ''}><option value="">Elige el rango…</option>${R.RANGOS.filter((r) => !r.reservado).map((r) => `<option value="${r.clave}" ${t.rango === r.clave ? 'selected' : ''}>${esc(r.nombre)} (${r.desde} a ${r.hasta})</option>`).join('')}</select>${fijo ? '<small class="cod-nota">No se puede cambiar porque ya hay registros.</small>' : ''}</div>`;
    },
    cargar,
  };
  const admDe = (rg) => ADM_T.map((t) => t[0]).filter((t) => rangoDe('admin', t) === rg).join(', ');
  const admPideNuevo = (x, tipo) => rangoDe('admin', x.tipo) !== rangoDe('admin', tipo) && !!x.codigo && !esAnterior('admin', x);
  window.admNext = (t) => { const d = deServidor(rangoDe('admin', t)); return (d && d.siguiente) || ''; };

  // ── Los formularios: el código que sigue, sin poder escribirlo ──
  // Lo que dice debajo del código de uno nuevo.
  function notaNuevo(el, nota, rg) {
    const d = deServidor(rg), no = porQueNo(rg);
    el.value = (d && d.siguiente) || '';
    nota.textContent = no || (d ? `Es el que sigue (${rg.nombre}). Queda en firme al guardar.${d.aviso ? ` Solo quedan ${n(d.disponibles)} códigos en este rango.` : ''}` : 'Buscando el que sigue…');
    nota.style.color = no || (d && d.aviso) ? 'var(--bad)' : '';
  }
  const _openForm = window.openForm;
  window.openForm = function (sk, id, pre) {
    _openForm(sk, id, pre);
    const f = FORM, el = $('#i_' + S[sk].key);
    if (!f || f.sk !== sk || !el || (!id && CUR !== 'ingreso')) return;
    el.readOnly = true;
    el.insertAdjacentHTML('afterend', '<small class="cod-nota" id="codNota"></small>');
    const rg = rangoDe(sk), nota = $('#codNota');
    if (id) {
      nota.textContent = esAnterior(sk, find(sk, id)) ? ANTES + ': no cambia' : 'No cambia al editar';
      if (KINDS.length > 1) $('#mfoot').insertAdjacentHTML('afterbegin', `<div class="left"><button class="btn" ${A('invCambiarTipo', sk, id)}>Cambiar tipo</button></div>`);
    } else {
      const pon = () => { notaNuevo(el, nota, rg); el.dispatchEvent(new Event('input')); };
      pon();
      refrescar().then(() => { if (FORM === f && el.isConnected) pon(); }).catch(() => { nota.textContent = 'Lo pone el sistema al guardar'; });
    }
    setTimeout(() => { const s = $$('#frm input:not([type=checkbox]),#frm select').find((x) => !x.readOnly && !x.disabled); if (s) s.focus(); }, 40);
  };
  const _openAdmForm = window.openAdmForm;
  window.openAdmForm = function (id) {
    _openAdmForm(id);
    const el = $('#adCod'), tipo = $('#adTipo');
    if (!el || (!id && CUR !== 'ingreso')) return;
    const nota = el.nextElementSibling, x = id && find('admin', id);
    // El tipo decide el rango: al cambiarlo, el código que sigue o el aviso cambian con él.
    const pon = () => {
      if (!id) { notaNuevo(el, nota, rangoDe('admin', tipo.value)); return; }
      const otro = admPideNuevo(x, tipo.value), rg = rangoDe('admin', tipo.value), d = deServidor(rg);
      nota.textContent = esAnterior('admin', x) ? ANTES + ': no cambia' : otro ? `Pasa a otro rango (${rg.nombre}): al guardar recibe un código nuevo${d && d.siguiente ? `, sigue el ${d.siguiente}` : ''}.` : 'No cambia al editar';
      nota.style.color = otro ? 'var(--bad)' : '';
    };
    tipo.onchange = pon; pon();
    refrescar().then(() => { if (el.isConnected) pon(); }).catch(() => { /* lo pone el servidor al guardar */ });
  };

  // ── «Código anterior a los rangos»: en la ficha y en las listas ──
  const _openDetail = window.openDetail;
  window.openDetail = function (sk, id) {
    _openDetail(sk, id);
    const r = find(sk, id);
    if (r && esAnterior(sk, r)) $('#mbody').insertAdjacentHTML('afterbegin', `<div class="note">${ANTES}: lo conserva siempre y no cuenta en el consecutivo.</div>`);
  };
  // En cada fila de esa tabla que muestra el código de su registro: `de(tr)` = [tipo, id].
  function marcarFilas(caja, de) {
    $$(caja + ' tbody tr[data-id]').forEach((tr) => {
      const [sk, id] = de(tr), r = DB[sk] && find(sk, id), td = $('td.code', tr);
      if (r && td && esAnterior(sk, r) && td.firstChild && td.firstChild.textContent.trim() === String(r[R.llave(sk)]).trim()) td.insertAdjacentHTML('beforeend', `<small class="cod-antes" title="${ANTES}">Anterior a los rangos</small>`);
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
      const g = S[a].fields.find((x) => x.k !== S[a].key && (x.k === f.k || norm(x.l) === norm(f.l)));
      if (g) nuevo[g.k] = v; else if (!f.hide) sin.push(`${f.l}: ${f.t === 'date' || f.t === 'datetime' ? fmtDT(v) : v}`);
    }
    for (const k in r) if (k !== 'id' && !S[sk].F[k] && !S[a].F[k]) nuevo[k] = r[k]; // lo que no es un campo (el último responsable)
    if (S[a].F.estado && !nuevo.estado) nuevo.estado = 'Libre';
    return { nuevo, sin };
  }
  // Solo pasa con los de antes del 23/12/2026: otro elemento tiene el mismo código.
  const repetido = (c, id) => R.seccionesDe(DB).some((k) => (DB[k] || []).some((x) => x.id !== id && x[R.llave(k)] === c));
  // Al cambiar de tipo: uno anterior a los rangos conserva su código; los demás, si el tipo nuevo es del mismo rango.
  const pideNuevo = (sk, r, rg) => { const c = r[S[sk].key]; return repetido(c, r.id) || !(R.enRango(c, rg) || esAnterior(sk, r)); };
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
        : `<div class="note">${R.enRango(r[S[sk].key], rg) ? 'Es el mismo rango' : ANTES}: conserva el <b>${esc(title(sk, r))}</b>.</div>`) + (sin.length ? `<div class="note">Estos datos no tienen lugar en el tipo nuevo y quedan solo en el Historial: ${esc(sin.join(' · '))}</div>` : '');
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
  const ADM_COL = ['Código', 'Tipo', 'Marca', 'Modelo', 'Serial', 'Dirección IP', 'Sede', 'Ubicación', 'Responsable', 'Estado', 'Observaciones'];
  const LEEME = 'Instrucciones';
  function invPlantilla() {
    const wb = XLSX.utils.book_new(), hoja = (nombre, filas, anchos) => { const ws = XLSX.utils.aoa_to_sheet(filas); ws['!cols'] = anchos; XLSX.utils.book_append_sheet(wb, ws, nombre); };
    const L = DB.lists, uno = (t, v) => [t, v.join(', ')];
    hoja(LEEME, [['Cómo llenar esta plantilla'], ['1.', 'Una fila por elemento, en la hoja de su tipo. No cambies los títulos de las columnas.'], ['2.', 'Deja vacía la columna del código: el sistema pone el que sigue, en el orden de las filas.'],
      ['3.', 'Si escribes un código, se acepta solo si está en el rango de su tipo y no está repetido, ni aquí ni en el sistema.'], ['4.', 'Súbela en «Ajustes y datos» → «Importar Excel». Verás una vista previa antes de guardar.'], [],
      ['Rangos', ''], ...R.RANGOS.filter((r) => !r.reservado).map((r) => [r.nombre, `${r.desde} a ${r.hasta}${admDe(r) ? `: ${admDe(r)} (van en la hoja «Equipos Administrables»)` : ''}`]), [],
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
  // Un equipo administrable, leído con la misma función de Edwin (que lo deja en DB.admin).
  function deAdmin(raw) {
    const queda = DB.admin; let r;
    try { DB.admin = []; importAdmRows([raw], 'replace'); r = DB.admin[0]; } finally { DB.admin = queda; }
    if (!r) return null;
    const k = Object.keys(raw).find((h) => norm(h) === 'codigo');
    r.codigo = codLimpio(k ? clean(raw[k]) : '');
    return [{ sk: 'admin', r }];
  }
  // Los elementos de una fila: uno, o varios si es una hoja vieja con teclado, mouse o diadema en la misma fila.
  function deFila(sk0, def, raw) {
    const mesa = sk0 === '_mesa', sk = mesa ? 'torre' : sk0;
    const partes = Object.keys(raw).some((h) => { const k = LEG.portatil.A[norm(h)]; return k && Object.values(SPLIT).some((ks) => ks.includes(k)) && realV(clean(raw[h])); });
    const leg = mesa ? LEG.mesa : sk0 === 'portatil' && partes ? LEG.portatil : null, r0 = normRow(sk, raw, def, leg);
    if (!r0) return null;
    if (!leg) return [{ sk, r: Object.assign(r0, { [S[sk].key]: codLimpio(r0[S[sk].key]) }) }];
    const { main, parts } = explode(r0);
    main.codigo = codLimpio(main.codigo);
    // Edwin le ponía a la parte sin código el del equipo; ahora recibe el suyo.
    return [{ sk, r: main }, ...parts.map((p) => { const k = S[p.sk].key; p.r[k] = codLimpio(r0[k]); return p; })];
  }
  function leer(sheets) {
    const X = { filas: [], agentes: [], asig: [], ignoradas: [], columnas: [] };
    for (const [hoja, rows] of Object.entries(sheets)) {
      if (norm(hoja) === norm(LEEME)) continue;
      const propio = KINDS.find((k) => S[k].custom && norm(hojaDe(k)) === norm(hoja)), tg = propio ? [propio, {}] : sheetTarget(hoja);
      const llenas = rows.filter((x) => !enBlanco(x));
      if (tg === 'skip' || !llenas.length) continue;
      if (tg === 'agentes') { X.agentes.push(...llenas); continue; }
      if (tg === 'asig') { X.asig.push(...llenas); continue; }
      if (!tg) { X.ignoradas.push(hoja); continue; }
      const adm = tg === 'adm', sch = adm ? null : tg[0] === '_mesa' ? LEG.mesa : S[tg[0]];
      const raras = Object.keys(llenas[0]).filter((h) => !/^__EMPTY/.test(h) && !(adm ? ADM_COL.some((c) => norm(c) === norm(h)) || ['ip', 'obs', 'fecha de registro'].includes(norm(h)) : sch.A[norm(h)] || norm(h) === 'identif' || (tg[0] === 'portatil' && LEG.portatil.A[norm(h)])));
      if (raras.length) X.columnas.push(`${hoja}: ${raras.join(', ')}`);
      llenas.forEach((raw) => X.filas.push({ hoja, fila: (raw.__rowNum__ || 0) + 1, raw, piezas: (adm ? deAdmin(raw) : deFila(tg[0], tg[1], raw)) || [] }));
    }
    return X;
  }
  const desc = (p) => (p.sk === 'admin' ? [p.r.tipo, p.r.marca, p.r.modelo].filter(Boolean).join(' ') : eqName(p.r));
  const tipoDe = (p) => (p.sk === 'admin' ? 'Administrable' : cap(S[p.sk].one));
  const cifras = (t, c, r) => `<div class="cod-cifras"><span><b>${n(t)}</b> filas</span><span>=</span><span><b>${n(c)}</b> ${c === 1 ? 'cargada' : 'cargadas'}</span><span>+</span><span class="${r ? 'mal' : ''}"><b>${n(r)}</b> ${r === 1 ? 'rechazada' : 'rechazadas'}</span></div>`;
  const TOPE = 300;
  function tabla(filas, previa) {
    if (!filas.length) return '';
    return `<div class="tablewrap" style="max-height:46vh"><table class="t cod-tabla"><thead><tr><th>Hoja</th><th class="num">Fila</th><th>Tipo</th><th>Código</th><th>Descripción</th><th>Resultado</th></tr></thead><tbody>${filas.slice(0, TOPE).map((f) => {
      const P = f.piezas;
      return `<tr><td data-l="Hoja">${esc(f.hoja)}</td><td data-l="Fila" class="num">${f.fila}</td><td data-l="Tipo">${esc(P.map(tipoDe).join(', ') || '—')}</td><td data-l="Código" class="code">${esc(P.map((p) => (previa ? p.va : p.r[R.llave(p.sk)]) || '—').join(', ') || '—')}</td><td data-l="Descripción">${esc(P.map(desc).filter(Boolean).join(', ') || '—')}</td><td data-l="Resultado">${f.motivo ? `<span style="color:var(--bad)">Rechazada: ${esc(f.motivo)}</span>` : P.some((p) => p.id) ? 'Actualiza el que ya existe' : previa ? 'Se carga' : 'Cargada'}</td></tr>`;
    }).join('')}</tbody></table></div>${filas.length > TOPE ? `<p class="cod-nota">Se muestran las primeras ${TOPE} de ${n(filas.length)}.</p>` : ''}`;
  }
  const diceEn = (raw) => (...h) => Object.keys(raw).some((x) => h.includes(norm(x)) && clean(raw[x]) !== '');
  // El estado que trae la fila cuando no es ninguno de los que hay: la app lo dejaría en «Libre» (o «Activo») sin decirlo.
  const estadoRaro = (p, raw) => {
    const h = Object.keys(raw).find((x) => norm(x) === 'estado'), e = h ? String(clean(raw[h])) : '';
    return (p.sk === 'admin' ? ADM_ST.map((s) => s[0]) : DB.lists.estados).some((x) => norm(x) === norm(e)) ? '' : e;
  };
  // «Combinar»: lo que la fila no dice queda como estaba. Sin esto, el estado volvería a «Libre», y la propiedad y el tipo a los de siempre.
  function soloLoQueDice(p, raw, ya) {
    const dice = diceEn(raw), raro = estadoRaro(p, raw);
    for (const k in p.r) if (p.r[k] === '') delete p.r[k];
    if (raro ? !p.r.persona || norm(raro) === norm(ya.estado) : !dice('estado', 'identif') && !p.r.persona) delete p.r.estado;
    if (!dice('propiedad', 'proveedor', 'propietario', 'propietario / proveedor')) delete p.r.propiedad;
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
    const [{ piezas }, { cargas }] = await Promise.all([C.revisar(planas.map(({ n: i, p }) => ({ n: i, seccion: p.sk, codigo: p.r[R.llave(p.sk)], tipo: p.sk !== 'admin' || (mode === 'merge' && !diceEn(X.filas[i].raw)('tipo')) ? undefined : p.r.tipo })), MODOS[mode]), refrescar()]);
    const otra = mode !== 'replace' && cargas.find((c) => c.archivo === nombre && !c.revertidaAt); // subir dos veces el mismo archivo crearía todo dos veces
    planas.forEach(({ n: i, p }, j) => { const v = piezas[j]; p.va = v.codigo || p.r[R.llave(p.sk)]; p.id = v.id; if (v.motivo) X.filas[i].motivo = [X.filas[i].motivo, v.motivo].filter(Boolean).join(' · '); });
    X.filas.forEach((f) => { if (!f.piezas.length) f.motivo = 'La fila no tiene datos del elemento'; });
    const malas = X.filas.filter((f) => f.motivo), buenas = X.filas.filter((f) => !f.motivo);
    CARGA = { X, nombre, mode, malas, buenas };
    const raros = {};
    buenas.forEach(({ hoja, raw, piezas: [p] }) => {
      const e = estadoRaro(p, raw), k = e && `${hoja}: ${e} → ${mode === 'merge' && DB[p.sk].some((x) => x.id === p.id) ? 'sigue el que tenía' : p.r.estado}`;
      if (e) raros[k] = (raros[k] || 0) + 1;
    });
    const puede = buenas.length > 0 || (mode !== 'replace' && !X.filas.length);
    modal('Vista previa · ' + nombre, `<p style="margin-top:0">Todavía no se ha guardado nada.</p>${cifras(X.filas.length, buenas.length, malas.length)}
      ${mode === 'replace' ? '<div class="note w">Reemplaza todo el inventario actual por estas filas. Los códigos ya usados no se vuelven a usar.</div>' : ''}
      ${otra ? `<div class="note w">Ya se cargó un archivo con este nombre el ${esc(cuando(otra.fecha))} (${n(otra.cargadas)} ${otra.cargadas === 1 ? 'fila' : 'filas'}). Si es el mismo, las filas sin código quedarían dos veces.</div>` : ''}
      ${X.columnas.length ? `<div class="note w">Columnas que no se reconocen y no se cargan. ${esc(X.columnas.join(' · '))}</div>` : ''}${Object.keys(raros).length ? `<div class="note w">Estados que no se reconocen, y cómo quedan esas filas. ${esc(Object.entries(raros).map(([k, c]) => `${k} (${n(c)})`).join(' · '))}</div>` : ''}${X.ignoradas.length ? `<div class="note">Hojas no reconocidas: ${esc(X.ignoradas.join(', '))}</div>` : ''}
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
  const tiposDe = (rg) => [...KINDS.filter((k) => rangoDe(k) === rg).map((k) => S[k].label), ...(admDe(rg) ? [admDe(rg)] : [])];
  function vRangos() {
    const D = datos, btns = `<button class="btn" ${A('invPlantilla')}>${ic('xls')} Descargar plantilla</button><button class="btn pri" ${A('pickFile', 'fileXlsx')}>${ic('xls')} Importar Excel</button>`;
    const sinRango = KINDS.filter((k) => !rangoDe(k));
    const avisos = (D ? D.rangos.filter((r) => r.aviso).map((r) => (r.siguiente ? `Quedan ${n(r.disponibles)} códigos en ${r.nombre}: menos del 5 %.` : `El rango de ${r.nombre} está lleno.`)) : []).concat(sinRango.map((k) => `«${S[k].label}» no tiene rango: elígelo en «Registrar ingreso» → «Editar formulario».`));
    $('#view').innerHTML = header('Rangos de códigos', 'El sistema pone el código de cada elemento: el que sigue en el rango de su tipo. Un código usado no se vuelve a usar, aunque el elemento se elimine.', btns, avisos.map((t) => `<div class="note w" role="alert">${esc(t)}</div>`).join('')) +
      `<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap" style="border:0;max-height:none">${D ? `<table class="t cod-tabla"><thead><tr><th>Rango</th><th>Códigos</th><th class="num">Asignados</th><th class="num">Siguiente</th><th class="num">Disponibles</th></tr></thead><tbody>${D.rangos.map((r) => {
        const t = tiposDe(R.porClave(r.clave)).join(', ');
        return `<tr><td data-l="Rango"><span><b>${esc(r.nombre)}</b>${t && norm(t) !== norm(r.nombre) ? `<small class="cod-nota">${esc(t)}</small>` : ''}</span></td><td data-l="Códigos" style="white-space:nowrap">${r.desde} a ${r.hasta}</td><td data-l="Asignados" class="num">${n(r.asignados)}</td><td data-l="Siguiente" class="code num">${r.reservado ? 'Reservado' : r.siguiente || 'Lleno'}</td><td data-l="Disponibles" class="num"${r.aviso ? ' style="color:var(--bad);font-weight:800"' : ''}>${n(r.disponibles)}</td></tr>`;
      }).join('')}</tbody></table>${anteriores()}` : '<div class="empty">Cargando…</div>'}</div></div>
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
  Object.assign(ACT, { openForm: window.openForm, openAdmForm: window.openAdmForm, openDetail: window.openDetail, invPlantilla, invCambiarTipo, invHacerCambio, invCargarYa, invRechazadas, invRevertir });
  if (location.hash === '#rangos') go('rangos'); else drawNav();
  refrescar().catch(() => { /* se vuelve a pedir al abrir un formulario */ });
})();
