// orlant-correo-pantalla-22dic.test.js — La pantalla de «Gestión correo» de ORLANT (pedido de Edwin, 22/12/2026). La app publicada
// corre completa contra las rutas reales (inaord-app-dom.js):
//  - sale del HTML de Edwin sin sus ejemplos ni nombres, sin guardar nada en el navegador y con cada botón conectado;
//  - asesora: registra con las reglas del HTML; si falla la red o le cambian los campos, no pierde lo escrito ni se cuenta doble;
//  - supervisor: activa, arma los campos, filtra por mes o por fechas (bajando solo esos meses), exporta y ve las gestiones.
// Quién la ve y su ventana (desde el 23/12, la cuarta pestaña de «STA y gestiones proactivas»), en proactivas-ventana-23dic.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { db, tokenFor, request, app: servidor } = require('./helpers');
const { montarCorreo, leer, XLSX } = require('./inaord-app-dom');
const Acciones = require('../../public/js/acciones.js');
const { CORREO_MARKUP } = require('../../public/js/orlant-correo-app.js');
const CORREO = require('../orlant-correo');

const APP = leer('public/js/orlant-correo-app.js');
const MALO = '<img src=x onerror=alert(1)>'; // un texto con HTML no se convierte en HTML
let sup, sup2, tA, tB, idA, idB;

function crear(user, nombre, rol, perms, campana) {
  return String(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
}
const abrir = async (t) => { const P = montarCorreo(t); await P.inst.iniciar(); P.llamadas.length = 0; return P; };
const registros = () => db.prepare('SELECT * FROM correo_registros WHERE borradoAt IS NULL ORDER BY id').all();
const llenar = (P, cantidad, mas = {}) => { P.$('coCant').value = String(cantidad); P.$('coForm').campos.filter((c) => c.dataset.c).forEach((c) => { c.value = c.dataset.c in mas ? mas[c.dataset.c] : CORREO.config(db).campos.find((x) => x.id === c.dataset.c).opciones[0]; }); };
const cambiar = (cuerpo) => CORREO.cambiarConfig(db, { version: CORREO.config(db).version, ...cuerpo }, 'otra persona');
const en = (id, cantidad, fecha, valores = {}) => { const cfg = CORREO.config(db); return CORREO.registrar(db, { id: Number(id), nombre: '', etiqueta: 'prueba' }, { cantidad, valores: { ...Object.fromEntries(cfg.campos.filter((c) => c.opciones.length).map((c) => [c.id, c.opciones[0]])), ...valores }, obs: 'Nota inventada' }, new Date(fecha)); };

before(async () => {
  crear('pco_sup', 'Líder Inventada', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('pco_sup2', 'Líder Inventada Dos', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('pco_a', 'Asesora Inventada A', 'ASESOR', {}, 'ORLANT');
  idB = crear('pco_b', 'Asesora Inventada B ' + MALO, 'ASESOR', {}, 'ORLANT');
  [sup, sup2, tA, tB] = await Promise.all(['pco_sup', 'pco_sup2', 'pco_a', 'pco_b'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('la app publicada: sin ejemplos ni nombres, sin guardar en el navegador y con cada botón conectado a una función', () => {
  const js = APP.replace(/^\/\/.*$/gm, '');
  assert.doesNotMatch(APP, /CO_ENT|CO_EX|CO_EJ|SEMILLA|indexedDB|localStorage|sessionStorage|[Ee]jemplos/);
  assert.doesNotMatch(APP, /\b\d{7,}\b/, 'ningún documento ni teléfono');
  assert.doesNotMatch(js, /\bdocument\.|\bconfirm\(|\balert\(|\bprompt\(|\beval\(|new Function/);
  assert.doesNotMatch(APP, /[\s"'`]on(?:click|change|input|keydown)=/, 'S8: nada en línea');
  assert.doesNotMatch(APP, /#[0-9a-fA-F]{6}\b/, 'sin colores fijos');
  const publicadas = new Set(/const COapp = \{ ([^}]*) \};/.exec(APP)[1].split(',').map((x) => x.trim()));
  const usados = [...APP.matchAll(/ data-on(?:click|change|input|keydown)=\\?"(.*?)\\?"/g)].map((m) => m[1]);
  assert.ok(usados.length > 25, String(usados.length));
  for (const u of usados) {
    const v = u.replace(/\$\{[^}]*\}/g, '1');
    for (const m of v.matchAll(/(\w+(?:\.\w+)?)\(/g)) if (m[1] !== 'if') assert.ok(m[1].startsWith('COapp.') && publicadas.has(m[1].slice(6)), u);
    Acciones.analizar(v);
  }
  assert.ok(CORREO_MARKUP.includes('id="coCargando" role="status"'));
});

test('supervisora: activa a las asesoras de ORLANT desde la lista, y las desactiva', async () => {
  const S = await abrir(sup);
  assert.equal(S.inst.vista(), 'supervisor');
  assert.match(S.$('coTAsesores').innerHTML, /Todavía no hay asesores/);
  await S.app.coActivarNueva();
  assert.equal(S.aviso(), 'Elige a la persona que vas a activar');
  for (const id of [idA, idB]) { S.$('coNuevoAs').value = id; await S.app.coActivarNueva(); }
  assert.match(S.aviso(), /^Asesora Inventada B .* ya puede entrar a Gestión correo$/);
  const pinta = S.$('coTAsesores').innerHTML;
  assert.match(pinta, /Ya están todas activadas/);
  assert.ok(!pinta.includes(MALO) && pinta.includes('&lt;img src=x'), 'los nombres van escapados');
  await S.app.coActivar(idB, false); assert.match(S.aviso(), /ya no puede entrar a Gestión correo$/);
  assert.equal(CORREO.estaActiva(db, idB), false);
  await S.app.coActivar(idB, true);
});

test('asesora: registra con las reglas del HTML; si se cae la red, reintenta sin que se cuente dos veces', async () => {
  const A = await abrir(tA);
  assert.equal(A.inst.vista(), 'asesor');
  assert.equal(A.$('coCant').value, '1');
  assert.match(A.$('coForm').innerHTML, /<input class="inp coVal"[^>]*list="coList_ex"/, 'más de 25 opciones: se escribe para buscar');
  const guardar = async () => { await A.app.coRegistrar(); return A.aviso(); };
  for (const c of ['0', '', '1.5', '-2']) { llenar(A, c); assert.equal(await guardar(), 'La cantidad debe ser un número entero, mínimo 1', c); }
  llenar(A, 2, { ent: '' }); assert.equal(await guardar(), 'Completa el campo Entidad');
  llenar(A, 2, { ex: 'Un examen inventado' }); assert.equal(await guardar(), '"Un examen inventado" no está en la lista de Examen. Elige una opción de la lista.');
  assert.ok(!A.llamadas.some((l) => l.startsWith('POST')), 'nada de eso llegó al servidor');
  // La red falla: lo escrito sigue ahí.
  llenar(A, 3); A.$('coObs').value = 'Nota inventada'; A.fallar('No se pudo conectar con el servidor.');
  assert.equal(await guardar(), 'No se guardó: No se pudo conectar con el servidor.');
  assert.deepEqual([A.$('coCant').value, A.$('coObs').value, registros().length], ['3', 'Nota inventada', 0]);
  assert.equal(await guardar(), 'Registro guardado (3 correos)');
  assert.deepEqual([A.$('coCant').value, A.$('coObs').value], ['1', ''], 'el formulario queda listo para el siguiente');
  assert.match(A.$('coKpisAs').innerHTML, /Correos del mes<\/small><b>3<\/b>/);
  assert.match(A.$('coMisReg').innerHTML, /COapp\.coBorrarReg/, 'el de hoy se puede eliminar');
  llenar(A, 1); assert.equal(await guardar(), 'Registro guardado (1 correo)');
  assert.equal(registros().length, 2, 'el segundo es otro registro');
  // La respuesta se perdió, pero el servidor sí lo guardó: al reintentar, no se cuenta dos veces.
  llenar(A, 7);
  const B = CORREO.registrar; let vez = 0;
  CORREO.registrar = (...a) => { const r = B(...a); if (!vez++) throw new CORREO.CorreoError(504, 'Se perdió la respuesta'); return r; };
  try { assert.match(await guardar(), /^No se guardó: Se perdió la respuesta/); llenar(A, 7); assert.match(await guardar(), /^Ese registro ya había quedado guardado \(7 correos\)/); } finally { CORREO.registrar = B; }
  assert.deepEqual(registros().map((r) => r.cantidad), [3, 1, 7]);
  // Eliminar pide confirmación; con «Cancelar» no pasa nada.
  const id = String(registros()[1].id); let p = A.app.coBorrarReg(id);
  assert.match(await A.responder('no'), /¿Eliminar este registro de correo\?/); await p; assert.equal(registros().length, 3);
  p = A.app.coBorrarReg(id); await A.responder('si'); await p;
  assert.equal(A.aviso(), 'Registro eliminado');
  assert.equal(registros().length, 2);
});

test('si el supervisor cambia los campos mientras ella escribe, el formulario se actualiza y conserva lo que sigue sirviendo', async () => {
  const A = await abrir(tA);
  llenar(A, 5, { cod: 'Cancelado', tipo: 'Queja' }); A.$('coObs').value = 'Lo que ya había escrito';
  cambiar({ accion: 'eliminarOpcion', campo: 'tipo', opcion: 'Queja' });
  const { campo } = cambiar({ accion: 'crearCampo', nombre: 'Canal' });
  await A.app.coRegistrar();
  assert.match(A.aviso(), /^No se guardó: El supervisor cambió los campos del formulario/);
  const v = Object.fromEntries(A.$('coForm').campos.filter((c) => c.dataset.c).map((c) => [c.dataset.c, c.value]));
  assert.deepEqual([A.$('coCant').value, v.cod, v.tipo, A.$('coObs').value], ['5', 'Cancelado', '', 'Lo que ya había escrito'], 'solo se vacía lo que ya no existe');
  assert.ok(!(campo in v), 'un campo sin opciones todavía no se pide');
  llenar(A, 5, { cod: 'Cancelado', tipo: 'PQR' }); await A.app.coRegistrar();
  assert.equal(A.aviso(), 'Registro guardado (5 correos)');
  cambiar({ accion: 'agregarOpcion', campo, opcion: MALO }); await A.inst.alMostrar();
  assert.ok(A.$('coForm').innerHTML.includes('&lt;img src=x') && !A.$('coForm').innerHTML.includes(MALO));
  assert.equal(A.$('coForm').campos.length, 8, 'cantidad, cinco campos, observación y el botón');
  cambiar({ accion: 'eliminarCampo', campo });
});

test('campos: agrega, edita y quita opciones; un rechazo conserva lo escrito y dos supervisores no se pisan', async () => {
  const S = await abrir(sup), S2 = await abrir(sup2);
  S.app.coTab('campos'); S2.app.coTab('campos');
  let p = S.app.coNuevoCampo(), frenado = false;
  S.$('dlgIn').value = 'Sede'; S.$('dlgIn').onkeydown({ key: 'Enter', preventDefault: () => { frenado = true; } }); await p;
  assert.ok(frenado, 'sin esto, el mismo Enter activa el botón que recibe el foco y el cuadro se vuelve a abrir');
  assert.equal(S.aviso(), 'Campo creado: agrégale sus opciones');
  const id = CORREO.config(db).campos.find((c) => c.nombre === 'Sede').id;
  assert.match(S.$('coTCampos').innerHTML, /Sin opciones: este campo no se pide todavía/);
  for (const o of ['Norte', 'Sur']) { S.$('coOpN_' + id).value = o; await S.app.coAgregarOp(id); assert.equal(S.aviso(), `"${o}" agregada`); }
  S.$('coOpN_' + id).value = 'norte'; const pintado = S.$('coTCampos').innerHTML; await S.app.coAgregarOp(id);
  assert.equal(S.aviso(), 'No se guardó: Esa opción ya existe');
  assert.ok(S.$('coOpN_' + id).value === 'norte' && S.$('coTCampos').innerHTML === pintado, 'se queda para corregirlo');
  // El otro supervisor tenía los campos de antes: su cambio no pisa nada y ya ve los actuales.
  S2.app.coBorrarOp('cod', 0); await S2.responder('si');
  for (let i = 0; i < 400 && !S2.aviso(); i++) await new Promise((r) => setTimeout(r, 5));
  assert.match(S2.aviso(), /^No se guardó: Otra persona cambió los campos/);
  assert.ok(CORREO.config(db).campos[0].opciones.includes('Agendado') && S2.$('coTCampos').innerHTML.includes('Sede'));
  // Editar el texto de una opción avisa cuántos registros cambió.
  const cuantos = registros().filter((r) => JSON.parse(r.valores).cod === 'Cancelado').length;
  p = S.app.coEditarOp('cod', CORREO.config(db).campos[0].opciones.indexOf('Cancelado')); await S.responder('si', 'Anulado'); await p;
  assert.equal(S.aviso(), `Opción actualizada (y ${cuantos} registro${cuantos === 1 ? '' : 's'})`);
  p = S.app.coRenombrarCampo(id); assert.match(await S.responder('si', 'Sede o ' + MALO), /value="Sede"/); await p;
  assert.ok(!S.$('coTCampos').innerHTML.includes(MALO));
  await S.app.coObligatorio(id, false); assert.equal(S.aviso(), 'Ahora es opcional');
  await S.app.coMoverCampo(id, -1); assert.equal(CORREO.config(db).campos[3].id, id);
  p = S.app.coBorrarCampo(id); assert.match(await S.responder('si'), /Los registros ya guardados conservan su valor/); await p;
  assert.equal(S.aviso(), 'Campo eliminado');
});

test('registros: baja solo los meses que muestra, filtra por fechas y por campo, y exporta lo que se ve', async () => {
  en(idA, 4, '2026-09-10T15:00:00Z'); en(idB, 6, '2026-10-06T15:00:00Z', { cod: 'Reprogramado' }); en(idB, 2, '2026-10-20T15:00:00Z');
  const S = await abrir(sup), pidio = () => S.llamadas.filter((l) => l.includes('/estado')).map((l) => decodeURIComponent(/meses=([^&]*)/.exec(l)[1]));
  const cabeza = (P) => [...P.$('coKpis').innerHTML.matchAll(/<b>([^<]*)<\/b>/g)].slice(0, 2).map((m) => m[1]);
  const mes = CORREO.estado(db, { meses: 'todos' }).ahora.slice(0, 7), delMes = registros().filter((r) => r.fecha.startsWith(mes));
  S.app.coTab('registros');
  assert.deepEqual(cabeza(S), [String(delMes.reduce((a, r) => a + r.cantidad, 0)), String(delMes.length)], 'arranca en el mes actual');
  assert.match(S.$('coRMesBox').innerHTML, /Septiembre 2026[\s\S]*\(4 correos\)/, 'los otros meses, con su total, sin haberlos bajado');
  await S.app.coMFMarcar('r', { value: '2026-10', checked: true });
  for (let i = 0; i < 400 && cabeza(S)[1] !== String(delMes.length + 2); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(cabeza(S)[1], String(delMes.length + 2));
  assert.ok(pidio().every((m) => !m.includes('2026-09') && m !== 'todos'), pidio().join(' | '));
  // Un rango de fechas reemplaza los meses elegidos.
  S.$('coFD').value = '2026-10-01'; S.$('coFH').value = '2026-10-10'; await S.app.coFechaCambio();
  for (let i = 0; i < 400 && cabeza(S)[0] !== '6'; i++) await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(cabeza(S), ['6', '1']);
  assert.match(S.$('coRMesBox').innerHTML, /Todos los meses/);
  assert.match(S.$('coRegTabla').innerHTML, /06\/10\/2026[\s\S]*&lt;img src=x[\s\S]*Nota inventada/);
  assert.ok(!S.$('coRegTabla').innerHTML.includes(MALO));
  // El filtro de un campo y el Excel.
  S.$('coFH').value = '2026-10-31'; await S.app.coFechaCambio();
  assert.match(S.$('coFCampos').innerHTML, /<option value="Reprogramado">/);
  S.$('coFCampos').campos.find((c) => c.dataset.c === 'cod').value = 'Agendado'; S.app.coPintarRegistros();
  assert.deepEqual(cabeza(S), ['2', '1']);
  await S.app.coExportar();
  const filas = XLSX.utils.sheet_to_json(S.excel[0].wb.Sheets['Gestión correo']);
  assert.match(S.excel[0].nombre, /^Gestion_correo_\d{4}-\d\d-\d\d\.xlsx$/);
  assert.deepEqual(filas.map((f) => [f.Fecha, f.Cantidad, f['Codificación'], f['Observación']]), [['20/10/2026', 2, 'Agendado', 'Nota inventada']]);
  // Si no se pueden leer los meses, el filtro vuelve a donde estaba.
  const T = await abrir(sup); T.app.coTab('registros'); await T.app.coMFTodos('r'); await T.inst.alMostrar();
  const U = await abrir(sup); U.app.coTab('registros'); await U.inst.alMostrar(); U.fallar('Sin red'); U.app.coMFTodos('r');
  for (let i = 0; i < 400 && !/Sin red/.test(U.aviso()); i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(U.aviso(), 'No se pudo leer Gestión correo: Sin red');
  assert.match(U.$('coRMesBox').innerHTML, /\(mes actual\)<\/span>/);
});

test('gestiones: totales y promedio por día hábil, una línea por asesor con su color fijo', async () => {
  const S = await abrir(sup); S.app.coTab('gestiones');
  await S.app.coMFMarcar('g', { value: '2026-10', checked: true });
  const mes = CORREO.estado(db, { meses: 'todos' }).ahora.slice(0, 7);
  await S.app.coMFMarcar('g', { value: mes, checked: false }); await S.inst.alMostrar();
  const k = S.$('coGKpis').innerHTML, t = CORREO.totales(db, { meses: ['2026-10'] });
  assert.match(k, new RegExp(`Correos \\(cantidad\\)</small><b>${t.correos}</b>[\\s\\S]*Correos ÷ ${t.dias} días hábiles`), 'los mismos números que los totales del servidor');
  assert.match(k, new RegExp(`Promedio por día hábil</small><b>${String(t.promedioDia).replace('.', ',')}</b>`));
  assert.match(S.$('coGTotal').innerHTML, /<svg[\s\S]*Promedio por día hábil: <b>/);
  assert.ok(!S.$('coGTotal').innerHTML.includes('12/10'), 'el lunes 12 de octubre es festivo');
  const color = (P) => /style="background:([^"]*)"><\/i>Asesora Inventada B/.exec(P.$('coGAsesor').innerHTML)[1], antes = color(S);
  S.$('coGAs').value = idB; S.app.coPintarGestiones();
  assert.equal(color(S), antes, 'al filtrar no cambia de color');
  S.app.coGran('m'); assert.match(S.$('coGNota1').innerHTML, /agrupados por mes/);
  S.app.coLimpiarG(); assert.match(S.$('coGNota1').innerHTML, /agrupados por día/);
});

test('le quitan el acceso con la pantalla abierta: no se guarda y la pantalla se apaga', async () => {
  const B = await abrir(tB), antes = registros().length;
  CORREO.activar(db, { id: Number(idB), activo: false, por: 'prueba' });
  llenar(B, 2); await B.app.coRegistrar();
  assert.deepEqual([B.sinAcceso(), B.inst.vista(), registros().length], [1, null, antes]);
  const r = await request(servidor).get('/api/orlant/correo/acceso').set({ Authorization: 'Bearer ' + tB });
  assert.deepEqual(r.body, { rol: 'asesor', activo: false });
});

test('la página: la app y su API se cargan después de la ventana de las cuatro pestañas (23/12: proactivas-ventana-23dic)', () => {
  assert.match(leer('public/index.html'), /<script src="js\/orlant-inaord\.js"><\/script>\n<script src="js\/orlant-correo-app\.js"><\/script>\n<script src="js\/orlant-correo\.js"><\/script>/);
});
