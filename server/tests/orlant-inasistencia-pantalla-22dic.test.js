// orlant-inasistencia-pantalla-22dic.test.js — La pantalla de «Inasistencia» y las tres subpestañas de la ventana de la STA
// (pedido de Edwin, 22/12/2026). La app publicada corre completa contra las rutas reales (inaord-app-dom.js):
//  - sale del HTML de Edwin sin sus ejemplos, sin guardar nada en el navegador y con cada botón conectado;
//  - supervisora: carga el Excel, habilita, asigna, devuelve, pasa, regresa y exporta;
//  - asesora: codifica con las reglas del HTML; si otra persona se adelanta o falla la red, no se pierde lo escrito;
//  - la ventana: qué subpestañas ve cada quien, y al salir de la sesión no quedan datos de pacientes en la página.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const bcrypt = require('bcryptjs');
const { db, tokenFor, request, app: servidor } = require('./helpers');
const { montar, leer, libro, serie, APP, XLSX, REPO } = require('./inaord-app-dom');
const Acciones = require('../../public/js/acciones.js');
const { INAORD_MARKUP } = require('../../public/js/orlant-inaord-app.js');

const CSS = leer('public/css/orlant-gestion-app.css');
const MALO = '<img src=x onerror=alert(1)>'; // un texto con HTML en la base no se convierte en HTML
let sup, tA, tB, idA, idB, S; // S: la supervisora con su pantalla abierta

function crear(user, nombre, rol, perms, campana) {
  return String(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
}
const CAB = ['PACIDE', 'PACTID', 'NOMBRE_PACIENTE', 'APELLIDO1', 'APELLIDO2', 'CELULAR', 'FECHA_CITA', 'FECHA_SOL', 'Código_Examen', 'NOMBRE_EXAMEN', 'ESPNOM', 'MEDNOM', 'NOMBRE_ENTIDAD', 'CODIGO_SEDE', 'CITDUR', 'COLUMNA_AJENA'];
const fila = (doc, cita, examen, ent = 'ENTIDAD INVENTADA') => [doc, 'CC', 'PACIENTE ' + String(doc).slice(-1), 'INVENTADO', '', 3000000000, serie(cita), serie('2026-11-03'), examen, 'EXAMEN ' + examen, 'ESPECIALIDAD', 'MÉDICO INVENTADO', ent, 1, serie(cita), 'x'];
const subir = (P, nombre, filas) => P.app.procesarCarga({ name: nombre, datos: libro(filas) });
const casos = (P) => Object.values(P.estado());
const uno = (doc, examen) => db.prepare("SELECT * FROM inaord_casos WHERE modulo = 'ina' AND documento = ? AND json_extract(datos, '$.CODIGO_EXAMEN') = ?").get(String(doc), String(examen));
// Lo que cada persona tiene en memoria, leído como lo lee la app.
const abrir = async (t) => { const P = montar(t, 'ina'); await P.inst.iniciar(); P.estado = () => P.app.indiceDocs()._s.casos; return P; };
// Lo que la app deja corriendo después de un clic.
const hasta = async (f, que) => { for (let i = 0; i < 800 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), que || String(f)); };
const llenar = (P, tipi, obs, mas = {}) => { P.$('codTipi').value = tipi; P.app.cambioTipi(); P.$('codObs').value = obs; Object.entries(mas).forEach(([k, v]) => { P.$(k).value = v; }); };

before(async () => {
  crear('pin_sup', 'Líder Inventada', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('pin_a', 'Asesora Inventada A', 'ASESOR', {}, 'ORLANT');
  idB = crear('pin_b', 'Asesora Inventada B', 'ASESOR', {}, 'ORLANT');
  [sup, tA, tB] = await Promise.all(['pin_sup', 'pin_a', 'pin_b'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('la app publicada: sin ejemplos ni nombres, sin guardar en el navegador y con cada botón conectado a una función', () => {
  const js = APP.replace(/^\/\/.*$/gm, '');
  assert.doesNotMatch(APP, /SEMILLA|semilla|CO_ENT|CO_EJ|indexedDB|localStorage|sessionStorage|SheetJS\b/);
  assert.doesNotMatch(APP, /\b\d{7,}\b/, 'ningún documento ni teléfono');
  assert.doesNotMatch(js, /\bdocument\.(?:getElementById|querySelector|addEventListener|body)|\bconfirm\(|\balert\(|\beval\(|new Function/);
  assert.doesNotMatch(APP, /[\s"'`]on(?:click|change|input|keydown)=/, 'S8: nada en línea');
  const publicadas = new Set(/const IOapp = \{ ([^}]*) \};/.exec(APP)[1].split(',').map((x) => x.trim()));
  const usados = [...APP.matchAll(/ data-on(?:click|change|input|keydown)=\\?"(.*?)\\?"/g)].map((m) => m[1]);
  assert.ok(usados.length > 60, String(usados.length));
  for (const u of usados) {
    const v = u.replace(/\$\{[^}]*\}/g, '1').replace(/&quot;/g, '"');
    for (const m of v.matchAll(/(\w+(?:\.\w+)?)\(/g)) if (m[1] !== 'if') assert.ok(m[1].startsWith('IOapp.') && publicadas.has(m[1].slice(6)), u);
    Acciones.analizar(v);
  }
});

test('los estilos: solo tokens de la plataforma, letra de 12 px o más y nada en línea que los contradiga', () => {
  const reglas = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const t of [reglas, APP]) {
    assert.doesNotMatch(t, /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?=[;)}"' ,])/, 'sin colores fijos');
    for (const m of t.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(Number(m[1]) >= 12, m[0]);
    for (const m of t.matchAll(/font-weight:\s*(\d+)/g)) assert.ok(Number(m[1]) <= 700, m[0]);
  }
  const propias = new Set([...reglas.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const plataforma = leer('public/css/styles.css') + leer('public/css/paleta.css');
  for (const m of (reglas + APP).matchAll(/var\((--[\w-]*\w)[,)]/g)) assert.ok(propias.has(m[1]) || m[1] === '--version-nueva-alto' || plataforma.includes(m[1] + ':'), m[1] + ' no existe');
});

test('Excel: encabezados sin importar tildes ni mayúsculas, documentos como texto y el día correcto en cualquier zona horaria', async () => {
  const S0 = montar(sup, 'ina'); await S0.inst.iniciar();
  await subir(S0, 'otra.xlsx', [['ID_PACIENTE', 'X'], [1, 2]]);
  assert.match(S0.$('cargaMsg').innerHTML, /No encontré la columna <b>PACIDE<\/b>/);
  assert.ok(!S0.llamadas.some((l) => l.startsWith('POST')), 'nada llegó al servidor');
  await subir(S0, 'base 1.xlsx', [['Reporte del mes'], CAB, fila(70000001, '2026-12-04', '100'), fila(70000001, '2026-12-01', '200'), fila(70000002, '2026-12-02', '100', 'ENTIDAD ' + MALO), fila(70000003, '2026-12-03', '100'), fila(70000003, '2026-12-03', '100'), fila('', '2026-12-03', '100')]);
  const msg = S0.$('cargaMsg').innerHTML;
  assert.match(msg, /Se cargaron <b>4<\/b> registros nuevos/);
  assert.match(msg, /No se cargaron <b>1<\/b> registros porque ya existen idénticos \(mismo documento, fecha de cita y examen\)/);
  assert.match(msg, /<b>1<\/b> filas se omitieron porque no tienen documento/);
  assert.match(msg, /Columnas que no se encontraron en el archivo: [^<]*SEXO/);
  const c = uno('70000001', '200'), d = JSON.parse(c.datos);
  assert.deepEqual([d.CODIGO_EXAMEN, d.CELULAR, d.FECHA_CITA, d.FECHA_SOL], ['200', '3000000000', '2026-12-01 00:00:00', '2026-11-03 00:00:00']);
  assert.ok(!('COLUMNA_AJENA' in d) && !('CITDUR' in d), 'solo las columnas que usa la pantalla');
  // El mismo libro leído en tres zonas horarias.
  const ver = `const D=require(${JSON.stringify(path.join(REPO, 'server/tests/inaord-app-dom.js'))});const P=D.montar('x','ina');P.app.leerArchivo({datos:D.libro([[D.serie('2026-12-01'),D.serie('2026-07-20')]])}).then(f=>{console.log(f[0].map(P.app.aFecha).join('|'));process.exit(0)})`;
  for (const TZ of ['America/Bogota', 'UTC', 'Asia/Tokyo']) {
    const sale = execFileSync(process.execPath, ['-e', ver], { env: Object.assign({}, process.env, { TZ, DB_PATH: ':memory:' }), encoding: 'utf8', cwd: path.join(REPO, 'server') });
    assert.equal(sale.trim().split('\n').pop(), '2026-12-01 00:00:00|2026-07-20 00:00:00', TZ);
  }
});

test('supervisora: habilita, asigna los más antiguos con filtros, y un texto con HTML sale como texto', async () => {
  S = await abrir(sup);
  assert.equal(S.inst.vista(), 'supervisor');
  assert.match(S.$('nuevoAgente').innerHTML, /Asesora Inventada A/);
  for (const id of [idA, idB]) { S.$('nuevoAgente').value = id; await S.app.crearAgente(); }
  assert.match(S.aviso(), /Asesora Inventada B ya puede entrar a Inasistencia/);
  assert.match(S.$('agLista').innerHTML, /Asesora Inventada A[\s\S]*Asesora Inventada B/);
  S.app.selAgente(idA); S.app.setF('cant', '2'); await S.app.asignar();
  await hasta(() => S.aviso() === '2 casos asignados a Asesora Inventada A');
  assert.deepEqual(casos(S).filter((c) => c._agente === idA).map((c) => c.FECHA_CITA.slice(0, 10)).sort(), ['2026-12-01', '2026-12-02'], 'los más antiguos');
  // Pide más de los que hay: avisa y ofrece los que quedan.
  S.app.selAgente(idB); S.app.setF('cant', '50'); await S.app.asignar();
  assert.match(S.$('modal').innerHTML, /solo existen <b>2<\/b> disponibles/);
  await S.app.aceptarExistentes(2); await hasta(() => S.aviso() === '2 casos asignados a Asesora Inventada B');
  assert.equal(casos(S).filter((c) => c._agente === idB).length, 2);
  S.app.togglePend(idA);
  const pinta = S.$('pendTodos').innerHTML + S.$('agLista').innerHTML + S.$('asigPanel').innerHTML;
  assert.ok(!pinta.includes(MALO) && S.$('pendTodos').innerHTML.includes('&lt;img src=x'), 'el texto de la base va escapado');
});

test('asesora: su bandeja, las reglas al codificar y la siguiente gestión de la misma cédula', async () => {
  const A = await abrir(tA);
  assert.equal(A.inst.vista(), 'asesor');
  assert.equal(A.$('cntBandeja').textContent, 2);
  const c = uno('70000001', '200'), otro = uno('70000001', '100');
  assert.equal(String(otro.agenteId), idB, 'el otro registro de esa cédula lo tiene la otra asesora');
  A.app.abrirCodificar(String(c.id));
  assert.match(A.$('modal').innerHTML, /Esta cédula tiene 2 inasistencias diferentes por gestionar[\s\S]*Asignada a Asesora Inventada B/);
  A.app.abrirCodificarUna(String(c.id));
  const guardar = async () => { await A.app.guardarCodificacion(String(c.id)); return A.aviso(); };
  A.$('codTipi').value = '';
  assert.equal(await guardar(), 'Selecciona una tipificación');
  llenar(A, 'No contesta', '  ');
  assert.equal(await guardar(), 'La observación es obligatoria');
  llenar(A, 'Volver a llamar', 'Pide otra hora', { codRellF: '', codRellH: '' });
  assert.equal(await guardar(), 'Indica la fecha y la hora para volver a llamar');
  llenar(A, 'Volver a llamar', 'Pide otra hora', { codRellF: '2020-01-01', codRellH: '08:00' });
  assert.equal(await guardar(), 'La hora para volver a llamar debe ser posterior a la hora actual');
  llenar(A, 'Reagendado', 'Queda con cita', { codCitas: '' });
  assert.equal(await guardar(), 'Escribe la cantidad de agendas (mínimo 1)');
  assert.ok(!A.llamadas.some((l) => l.startsWith('POST')), 'nada de eso llegó al servidor');
  // Se cae la red: la ventana sigue abierta con lo escrito.
  llenar(A, 'Reagendado', 'Queda con cita', { codCitas: '2' });
  A.fallar('No se pudo conectar con el servidor.');
  assert.match(await guardar(), /No se guardó: No se pudo conectar/);
  assert.ok(A.$('modal').innerHTML && A.$('codObs').value === 'Queda con cita');
  assert.equal(await guardar(), 'Gestión registrada · 2 agendas');
  assert.equal(A.$('modal').innerHTML, '');
  const g = db.prepare('SELECT * FROM inaord_gestiones WHERE casoId = ? ORDER BY id').all(c.id);
  assert.equal(g.length, 1);
  assert.deepEqual([g[0].tipi, g[0].obs, g[0].citas, String(g[0].agenteId)], ['Reagendado', 'Queda con cita', 2, idA]);
  // El otro pendiente de esa cédula pasó a ella y se abre solo.
  assert.equal(String(uno('70000001', '100').agenteId), idA);
  assert.ok(A.correrEspera(350));
  assert.match(A.$('modal').innerHTML, /Codificar · PACIENTE 1 INVENTADO[\s\S]*Queda con cita/, 'con la trazabilidad de la anterior');
  assert.equal(A.$('cntGest').textContent, 1);
});

test('dos personas a la vez: si el registro cambió mientras lo codificaba, avisa y no lo pisa', async () => {
  const A = await abrir(tA), c = uno('70000001', '100');
  A.app.abrirCodificarUna(String(c.id));
  // La supervisora lo pasa a la otra asesora con la ventana abierta.
  const r = await request(servidor).post('/api/orlant/gestion/ina/pasar').set({ Authorization: 'Bearer ' + sup }).send({ agenteId: Number(idA), destinoId: Number(idB), ids: [String(c.id)] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const B = await abrir(tB);
  B.app.abrirCodificarUna(String(c.id)); llenar(B, 'No contesta', 'Primera');
  await B.app.guardarCodificacion(String(c.id));
  assert.equal(B.aviso(), 'Gestión registrada');
  llenar(A, 'Número errado', 'Segunda');
  await A.app.guardarCodificacion(String(c.id));
  assert.match(A.aviso(), /^No se guardó: /);
  assert.equal(A.$('modal').innerHTML, '', 'ya no hay nada que codificar ahí');
  const g = db.prepare('SELECT tipi FROM inaord_gestiones WHERE casoId = ?').all(c.id);
  assert.deepEqual(g.map((x) => x.tipi), ['No contesta']);
});

test('«Volver a llamar»: la alerta sale a la hora, el aviso del sistema no lleva datos del paciente y no interrumpe', async () => {
  const c = uno('70000002', '100'), A = await abrir(tA);
  A.app.abrirCodificarUna(String(c.id)); llenar(A, 'Volver a llamar', 'Pide otra hora', { codRellF: '2099-01-01', codRellH: '08:00' });
  await A.app.guardarCodificacion(String(c.id));
  assert.match(A.aviso(), /Te avisaré el 01\/01\/2099 08:00/);
  await A.app.revisarRellamadas(); assert.equal(A.alerta(), null, 'todavía no');
  db.prepare("UPDATE inaord_casos SET rell = json_set(rell, '$.cuando', '2026-12-01 08:00:00') WHERE id = ?").run(c.id);
  const A2 = await abrir(tA); // mientras codifica otra cosa: solo el aviso discreto
  A2.$('modal').innerHTML = 'abierta'; await A2.app.revisarRellamadas();
  assert.ok(A2.alerta() === null && A2.$('avisoRell').classList.contains('on'));
  A2.$('modal').innerHTML = ''; await A2.app.revisarRellamadas();
  assert.match(A2.alerta().innerHTML, /Debes volver a llamar[\s\S]*PACIENTE 2/);
  assert.equal(A2.avisosSistema.length, 1);
  assert.doesNotMatch(A2.avisosSistema[0], /PACIENTE|70000002|3000000000/);
  await A2.alerta().querySelector('[data-a=ya]').onclick();
  assert.equal(A2.alerta(), null);
  assert.match(A2.$('modal').innerHTML, /Rellamada programada para/);
});

test('regresar y exportar: la gestión anterior sigue en la trazabilidad; el Excel trae lo que se ve', async () => {
  await S.app.tabSup('gestionados'); await S.inst.alMostrar();
  assert.match(S.$('gsInfo').innerHTML, /gestiones/);
  await S.app.exportarGestionados();
  const hoja = S.excel[0].wb.Sheets.Gestionados, filas = XLSX.utils.sheet_to_json(hoja);
  assert.match(S.excel[0].nombre, /^Gestionados_Inasistencia_\d{4}-\d\d-\d\d\.xlsx$/);
  const f = filas.find((x) => x['Código examen'] === '200');
  assert.deepEqual([f.Documento, f['Codificación'], f.Agendas, f['Observación'], f.Agente], ['70000001', 'Reagendado', 2, 'Queda con cita', 'Asesora Inventada A']);
  const c = uno('70000001', '200');
  S.$('rgTi').value = 'Reagendado'; S.app.cambiarRgTi();
  assert.match(S.$('rgInfo').textContent, /1 gestión coincide/);
  S.$('rgAg').value = '';
  S.app.regresarFiltro();
  assert.match(await S.responder('si'), /Se regresará 1 gestión a disponibles/);
  await hasta(() => /^1 gestión regresada a disponibles/.test(S.aviso()));
  const x = casos(S).find((k) => k._id === String(c.id));
  assert.ok(x._agente === null || x._agente === undefined || x._agente === '');
  assert.deepEqual(S.app.seguimiento(x).map((g) => g.tipi), ['Reagendado', 'Regresada a disponibles']);
});

test('le quitan el acceso con la pantalla abierta: la siguiente lectura lo dice y no llega ningún dato', async () => {
  const B = await abrir(tB);
  S.app.selAgente(idB); const quitar = S.app.eliminarAgente();
  assert.match(await S.responder('si'), /dejará de entrar a Inasistencia/); await quitar;
  assert.match(S.aviso(), /Quedó sin acceso a Inasistencia/);
  await B.app.revisarRellamadas();
  assert.equal(B.sinAcceso(), 1);
});

// ── La ventana ──
const { inaordPestanas } = require('../../public/js/orlant-inaord.js');
test('subpestañas: el supervisor ve las tres; la asesora, la STA y donde esté habilitada (el servidor dice cuáles)', () => {
  assert.deepEqual(inaordPestanas(null), ['sta']);
  assert.deepEqual(inaordPestanas({ rol: 'supervisor', modulos: ['ina', 'ord'] }), ['sta', 'ina', 'ord']);
  assert.deepEqual(inaordPestanas({ rol: 'asesor', modulos: [] }), ['sta'], 'como antes: sin barra');
  assert.deepEqual(inaordPestanas({ rol: 'asesor', modulos: ['ord', 'ina'] }), ['sta', 'ina', 'ord']);
  const html = leer('public/index.html'), ventana = html.slice(html.indexOf('id="sta-overlay"'), html.indexOf('id="stv-overlay"'));
  assert.match(ventana, /<h2 id="sta-title">STA, Inasistencia y Ordenamiento 3P<\/h2>/);
  assert.deepEqual([...ventana.matchAll(/id="io-tab-(\w+)"[^>]*data-onclick="inaordMostrar\('(\w+)'\)">([^<]+)</g)].map((m) => m.slice(1, 4).join(':')), ['sta:sta:STA', 'ina:ina:Inasistencia', 'ord:ord:Ordenamiento 3P']);
  assert.ok(['sta-host', 'ina-host', 'ord-host'].every((h) => ventana.includes('id="' + h + '"')));
  assert.match(html, /<script src="js\/orlant-sta\.js"><\/script>\n<script src="js\/orlant-inaord-app\.js"><\/script>\n<script src="js\/orlant-inaord\.js"><\/script>/);
  assert.match(leer('public/js/a11y-teclado.js'), /SEL_TABLIST = '[^']*\.io-tabs[^']*';\n\s*var SEL_TAB = '[^']*\.io-tab-btn/);
  for (const f of ['public/js/dashboards-core.js', 'public/index.html']) assert.match(leer(f), /STA, Inasistencia y Ordenamiento 3P/, f);
});

// La ventana entera (orlant-inaord.js) con un DOM mínimo y apps de mentira.
function ventana(acceso) {
  const els = new Map(), hechos = [];
  const el = (id) => {
    if (!els.has(id)) {
      const clases = new Set(['hidden']);
      els.set(id, { id, innerHTML: '', textContent: '', style: {}, scrollTop: 5, clases, oyentes: 0,
        classList: { toggle: (c, on) => { if (on) clases.add(c); else clases.delete(c); }, contains: (c) => clases.has(c) },
        addEventListener() { this.oyentes++; },
        attachShadow() { this.shadowRoot = { innerHTML: '', querySelector: (s) => (s === 'link' ? el('hoja') : null), getElementById: (i) => el(id + ' ' + i) }; return this.shadowRoot; },
        cloneNode() { return 'nuevo ' + id; }, replaceWith(x) { hechos.push('anfitrión ' + x); els.delete(id); } });
    }
    return els.get(id);
  };
  const ctx = { module: { exports: {} }, window: {}, console, encodeURIComponent, esc: (s) => String(s), currentUser: { id: 1, rol: acceso.rol }, _sta: { abierto: true, root: { querySelector: () => null } },
    document: { title: 'InConexion', getElementById: el, querySelector: (s) => el(s) }, INAORD_MARKUP: '', Acciones: { escuchar() {} }, asegurarXLSX() {}, MutationObserver: class { observe() {} },
    showToast: (t) => hechos.push('aviso ' + t), apiRequest: async () => { if (acceso.error) throw Object.assign(new Error('x'), { status: acceso.error }); return { rol: acceso.rol, modulos: acceso.modulos }; },
    inaordCrearApp: (root, api, mod) => { hechos.push('crear ' + mod); ctx.apis[mod] = api; return { iniciar: async () => { hechos.push('iniciar ' + mod); }, activar() {}, alMostrar: async () => { hechos.push('mostrar ' + mod); }, silenciar: () => hechos.push('silenciar ' + mod), apagar: () => hechos.push('apagar ' + mod) }; }, apis: {} };
  vm.runInNewContext(leer('public/js/orlant-inaord.js'), ctx);
  return { ctx, hechos, visibles: () => ['sta', 'ina', 'ord'].filter((t) => !el('io-tab-' + t).clases.has('hidden')), barra: () => !el('io-tabs').clases.has('hidden'), a_la_vista: () => ['sta', 'ina', 'ord'].filter((t) => !el(t + '-host').clases.has('hidden')) };
}
test('ventana de la supervisora: abre en la STA, monta cada app al entrar y al salir de la sesión no queda nada', async () => {
  const V = ventana({ rol: 'supervisor', modulos: ['ina', 'ord'] });
  await V.ctx.inaordAlAbrir();
  assert.deepEqual([V.barra(), V.visibles(), V.a_la_vista(), V.hechos], [true, ['sta', 'ina', 'ord'], ['sta'], []], 'nada se consulta hasta entrar');
  await V.ctx.inaordMostrar('ina'); await V.ctx.inaordMostrar('sta'); await V.ctx.inaordMostrar('ina');
  assert.deepEqual(V.hechos, ['crear ina', 'iniciar ina', 'mostrar ina']);
  await V.ctx.inaordMostrar('ord');
  assert.deepEqual([V.a_la_vista(), V.hechos.splice(-2)], [['ord'], ['crear ord', 'iniciar ord']], 'cada subpestaña es otra app, con su propia base');
  V.ctx.inaordAlCerrar(); assert.deepEqual(V.hechos.splice(-2), ['silenciar ina', 'silenciar ord']);
  V.ctx.inaordAlSalir();
  assert.deepEqual(V.hechos.slice(-4), ['apagar ina', 'anfitrión nuevo ina-host', 'apagar ord', 'anfitrión nuevo ord-host']);
  // Entra otra persona, sin salir por el botón (por ejemplo, con «Ver como»): tampoco ve lo de la anterior.
  await V.ctx.inaordAlAbrir(); await V.ctx.inaordMostrar('ina'); V.ctx.currentUser = { id: 2, rol: 'ADMIN' }; V.hechos.length = 0;
  await V.ctx.inaordAlAbrir();
  assert.deepEqual(V.hechos, ['apagar ina', 'anfitrión nuevo ina-host']);
  assert.deepEqual(V.a_la_vista(), ['sta']);
});
test('ventana de la asesora: sin módulos no cambia nada; con uno, su bandeja se abre sola para los avisos', async () => {
  let V = ventana({ rol: 'asesor', modulos: [] });
  await V.ctx.inaordAlAbrir();
  assert.deepEqual([V.barra(), V.a_la_vista(), V.hechos], [false, ['sta'], []]);
  V = ventana({ rol: 'asesor', modulos: ['ina'] });
  await V.ctx.inaordAlAbrir(); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([V.barra(), V.visibles(), V.a_la_vista(), V.hechos], [true, ['sta', 'ina'], ['sta'], ['crear ina', 'iniciar ina']]);
  await V.ctx.inaordMostrar('ina');
  V.ctx.apis.ina.sinAcceso(); // le quitaron el acceso
  assert.deepEqual([V.barra(), V.a_la_vista()], [false, ['sta']]);
  assert.ok(V.hechos.includes('anfitrión nuevo ina-host') && V.hechos.includes('aviso Ya no tienes acceso a Inasistencia'));
  V = ventana({ rol: 'x', modulos: [], error: 403 }); // sin acceso (no debería abrir la ventana): solo la STA, sin avisos
  await V.ctx.inaordAlAbrir(); assert.deepEqual([V.barra(), V.hechos], [false, []]);
});
test('la sesión: salir y «Ver como» borran las dos apps, y al cerrar todo se cierra también la ventana de la STA', () => {
  const ses = leer('public/js/session.js'), salir = ses.slice(ses.indexOf('function doLogout'), ses.indexOf('\n}', ses.indexOf('function doLogout')));
  assert.ok(salir.includes('inaordAlSalir()') && salir.indexOf('inaordAlSalir()') < salir.indexOf('authToken=null'));
  const vc = leer('public/js/ver-como.js');
  assert.ok(vc.slice(vc.indexOf('function _verComoLimpiarPantalla')).includes('inaordAlSalir()'));
  assert.equal(require('../../public/js/cerrar-ventanas.js').CERRAR_VENTANAS_FUNCIONES['sta-overlay'], 'closeOrlantSta');
  assert.match(leer('public/js/orlant-sta.js'), /function closeOrlantSta\(\) \{\n {2}_sta\.abierto = false;\n[^\n]*inaordAlCerrar\(\)/);
  assert.ok(INAORD_MARKUP.includes('id="inaCargando" role="status"'));
  // Las tablas nuevas no vacían la caché de los tableros con cada codificación (como las de la STA).
  const { TABLAS_SIN_VERSION_DATOS } = require('../db');
  for (const t of require('../orlant-inaord').TABLAS) assert.ok(TABLAS_SIN_VERSION_DATOS.includes(t), t);
});
