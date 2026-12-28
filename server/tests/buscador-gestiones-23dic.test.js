// buscador-gestiones-23dic.test.js — «STA y gestiones proactivas» de ORLANT (pedido de Edwin, 23/12/2026), pestaña «Gestionados»:
//  - el buscador va solo, encima de la lista; ya no está en la fila de los filtros y «Exportar a Excel» ni cambia lo que se exporta;
//  - encuentra el caso en cualquier bandeja (disponible, pendiente, por volver a llamar, gestionado o fuera) y de cualquier fecha;
//  - desde ahí se regresa a disponibles, con las mismas rutas y permisos de siempre (la asesora y el cliente, no);
//  - Inasistencia y Ordenamiento 3P tienen lo mismo (documento, paciente o N.º de registro), «Mes» y «Ver gestión».
// Las apps PUBLICADAS corren completas contra las rutas reales (sta-app-dom.js e inaord-app-dom.js). Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const { montar: montarSta, XLSX } = require('./sta-app-dom');
const { montar: montarIna } = require('./inaord-app-dom');
const { STA_MARKUP } = require('../../public/js/orlant-sta-app.js');
const { INAORD_MARKUP } = require('../../public/js/orlant-inaord-app.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const MES = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 7); // el mes de Colombia
let sup, cli, tA, tB, idA, idB;
function crear(user, nombre, rol, perms, campana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
}
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const post = async (t, u, cuerpo) => ok(await (/\/cargas$/.test(u) ? subirCarga('/api/orlant' + u, H(t), cuerpo) : request(app).post('/api/orlant' + u).set(H(t)).send(cuerpo)), u);
const texto = (h) => h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const filas = (h) => [...h.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => texto(m[1])).slice(1);
const responder = async (P, si) => { const t = P.responder ? await P.responder(si ? 'si' : 'no') : await P.ventana(); if (!P.responder) (si ? P.aceptar : P.cancelar)(); return texto(t); };

before(async () => {
  crear('bus_sup', 'Líder Inventada', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('bus_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  idA = crear('bus_a', 'Asesora Inventada A', 'ASESOR', {}, 'ORLANT');
  idB = crear('bus_b', 'Asesora Inventada B', 'ASESOR', {}, 'ORLANT');
  [sup, cli, tA, tB] = await Promise.all(['bus_sup', 'bus_cli', 'bus_a', 'bus_b'].map((u) => tokenFor(u, 'Clave#2026x')));
});

test('las dos pantallas: el buscador va solo en su tarjeta, justo encima de la lista y lejos de «Exportar a Excel»', () => {
  for (const [html, que] of [[STA_MARKUP, 'STA'], [INAORD_MARKUP, 'Inasistencia y 3P']]) {
    const g = html.slice(html.indexOf('id="sGestionados"'), html.indexOf('id="sTipis"'));
    assert.equal((g.match(/id="gsQ"/g) || []).length, 1, que);
    const tarjeta = /<div class="card gs-buscar" role="search">([\s\S]*?)<\/div>\s*<p class="muted" id="gsInfo"[^>]*><\/p>\s*<div id="gsTabla"><\/div>/.exec(g);
    assert.ok(tarjeta, que + ': la tarjeta está justo encima de la lista');
    assert.match(tarjeta[1], /<label [^>]*for="gsQ"[^>]*>Buscar un caso/);
    assert.match(tarjeta[1], /id="gsQ"/);
    assert.match(texto(tarjeta[1]), /en cualquier bandeja .* de cualquier fecha\. No cambia lo que se exporta a Excel\./);
    assert.doesNotMatch(tarjeta[1], /exportarGestionados/);
    assert.ok(g.indexOf('exportarGestionados()') < g.indexOf('gs-buscar'), que + ': exportar se queda con los filtros');
  }
  assert.match(STA_MARKUP, />Buscar un caso por N\.º de autorización</);
  assert.match(INAORD_MARKUP, /placeholder="Documento, paciente o N\.º de registro"/);
});

test('STA: encuentra el caso en cualquier bandeja, dice dónde está y lo regresa a disponibles; lo que se exporta no cambia', async () => {
  const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO',
    'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO' }, mas);
  const N = ['BUS-100', 'BUS-1001', 'BUS-1002', 'BUS-1003', 'BUS-1004', 'BUS-1005', 'OTRO-7'];
  await post(sup, '/sta/cargas', { archivo: 'base.xlsx', columnas: STA.CAMPOS, filas: N.map((n, i) => fila(n, { 'Fecha Ingreso Sta': `2026-11-1${i} 08:00:00` })) });
  await post(sup, '/sta/asignar', { agenteId: idA, cantidad: 5 }); // 100, 1001, 1002, 1003 y 1004
  await post(tA, '/sta/casos/BUS-100/codificar', { tipi: 'No contesta', obs: 'Obs inventada' });
  await post(tA, '/sta/casos/BUS-1001/codificar', { tipi: 'Volver a llamar', obs: 'Obs inventada', cuando: '2099-01-01 08:00:00' });
  await post(tA, '/sta/casos/BUS-1004/codificar', { tipi: 'No contesta', obs: 'Obs inventada' });
  await post(sup, '/sta/estados', { archivo: 'e.xlsx', filas: [{ numero: 'BUS-1003', estado: 'Agendada' }, { numero: 'BUS-1004', estado: 'Facturado' }] });
  for (const t of ['sta_casos', 'sta_gestiones']) db.prepare(`UPDATE ${t} SET fg = '2026-08-03 10:00:00' WHERE numero = 'BUS-100'`).run(); // gestionado hace meses: no sale en el mes

  const P = montarSta(sup); await P.inst.iniciar(); P.app.tabSup('gestionados');
  const lista = () => filas(P.$('gsTabla').innerHTML);
  assert.equal(P.$('gsMes').value, MES);
  assert.ok(!lista().some((f) => /BUS-100 /.test(f)), 'la lista del mes no lo trae');
  assert.ok(P.$('gsQx').classList.contains('hidden'));

  const buscar = (t) => { P.$('gsQ').value = t; P.app.pintarGestSup(); return lista(); };
  let l = buscar('  bus-100 '); // el que se pega puede traer espacios
  assert.equal(P.$('gsInfo').textContent, '6 casos con «bus-100» en todas las bandejas');
  assert.match(l[0], /^BUS-100 Gestionado · Asesora Inventada A Regresar a disponibles No contesta 03\/08\/2026/, 'primero el número exacto, de cualquier fecha');
  const de = (n) => l.find((f) => f.startsWith(n + ' '));
  assert.match(de('BUS-1001'), /Volver a llamar · Asesora Inventada A Regresar a disponibles/);
  assert.match(de('BUS-1002'), /Pendiente · Asesora Inventada A Regresar a disponibles — /);
  assert.match(de('BUS-1003'), /Fuera de gestión No se gestiona con ese estado .* Agendada$/);
  assert.match(de('BUS-1004'), /Gestionado · Asesora Inventada A Regresar a disponibles .* Facturado$/);
  assert.match(de('BUS-1005'), /Disponible Ya está disponible/);
  assert.ok(!P.$('gsQx').classList.contains('hidden'));
  assert.deepEqual(buscar('no-existe-1'), []);
  assert.match(P.$('gsTabla').innerHTML, /No hay ningún caso con ese número\..*los casos retirados no aparecen/);

  // Con el buscador puesto, «Cambios de estado» deja solo los de ese caso, de cualquier fecha.
  P.$('gsD').value = P.$('gsH').value = '2026-01-01'; P.app.limpiarBusqueda();
  assert.match(P.$('gsCambios').innerHTML, /No hay cambios de estado con estos filtros/);
  buscar('BUS-1003'); assert.match(texto(P.$('gsCambios').innerHTML), /BUS-1003 En proceso → Agendada Salió de la gestión/);
  assert.doesNotMatch(P.$('gsCambios').innerHTML, /BUS-1004/);
  P.app.elegirMes('gs');
  // Lo que se exporta sale de los filtros: igual con el buscador puesto que sin él.
  const exportado = async () => { await P.app.exportarGestionados(); const x = P.excel.pop(); return XLSX.utils.sheet_to_json(x.wb.Sheets.Gestionados).map((o) => o['Numero Autorizacion']).sort(); };
  buscar('BUS-1005'); const con = await exportado();
  P.app.limpiarBusqueda(); assert.equal(P.$('gsQ').value, ''); assert.ok(P.$('gsQx').classList.contains('hidden'));
  assert.deepEqual([con, await exportado()], [['BUS-1001', 'BUS-1004'], ['BUS-1001', 'BUS-1004']]);

  // Regresar: gestionado, pendiente de una asesora y uno que por su estado queda fuera. Cancelar no hace nada.
  const caso = (n) => db.prepare('SELECT estado, agenteId, prev FROM sta_casos WHERE numero = ?').get(n);
  buscar('BUS-100');
  let v = P.app.regresarUno('BUS-100'); assert.match(await responder(P, false), /¿Regresar a disponibles el caso BUS-100\?/); await v;
  assert.equal(caso('BUS-100').estado, 'gestionado');
  v = P.app.regresarUno('BUS-100'); await responder(P, true); await v;
  assert.equal(P.$('toast').textContent, 'El caso BUS-100 ya está en disponibles');
  assert.deepEqual([caso('BUS-100').estado, caso('BUS-100').agenteId, JSON.parse(caso('BUS-100').prev)[0].tipi], ['pendiente', null, 'No contesta']);
  assert.match(lista()[0], /^BUS-100 Disponible Ya está disponible No contesta/, 'la lista se vuelve a pintar con el buscador puesto');
  v = P.app.regresarUno('BUS-1002'); assert.match(await responder(P, true), /El caso BUS-1002 está pendiente en la bandeja de Asesora Inventada A\. ¿Devolverlo a disponibles\?/); await v;
  assert.deepEqual([caso('BUS-1002').estado, caso('BUS-1002').agenteId], ['pendiente', null]);
  v = P.app.regresarUno('BUS-1004'); assert.match(await responder(P, true), /tiene el estado «Facturado»: al regresarlo queda «Fuera de gestión»/); await v;
  assert.equal(caso('BUS-1004').estado, 'fuera'); assert.equal(P.$('toast').textContent, 'El caso BUS-1004 quedó «Fuera de gestión»');
  // Otra persona lo movió mientras tanto: no dice que quedó regresado.
  v = P.app.regresarUno('BUS-1001'); await P.ventana(); await post(sup, '/sta/gestionados/regresar', { numeros: ['BUS-1001'] }); P.aceptar(); await v;
  assert.equal(P.$('toast').textContent, 'Ese caso ya había cambiado: mira dónde está ahora');
  assert.equal(JSON.parse(caso('BUS-1001').prev).length, 1, 'una sola vez');
  // Quien no podía regresar casos sigue sin poder.
  for (const t of [tA, tB, cli]) {
    assert.equal((await request(app).post('/api/orlant/sta/gestionados/regresar').set(H(t)).send({ numeros: ['BUS-100'] })).status, 403);
    assert.equal((await request(app).post('/api/orlant/sta/devolver').set(H(t)).send({ agenteId: idA, numeros: ['BUS-100'] })).status, 403);
  }
});

for (const [mod, nombre] of [['ina', 'Inasistencia'], ['ord', 'Ordenamiento 3P']]) {
  test(nombre + ': el mismo buscador (documento, paciente o registro), «Mes», «Ver gestión» y regresar a disponibles', async () => {
    const b = '/gestion/' + mod, cols = ['PACIDE', 'PACTID', 'NOMBRE_PACIENTE', 'APELLIDO1', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'ESPNOM'];
    const base = [['80000001', 'ÁNGELA'], ['80000002', 'BEATRIZ'], ['80000003', 'CARMEN'], ['80000004', 'DIANA']].map(([d, n], i) => [d, 'CC', n, 'INVENTADA', `2026-12-0${i + 1} 00:00:00`, '100', 'EXAMEN INVENTADO', 'ESPECIALIDAD INVENTADA']);
    await post(sup, b + '/cargas', { archivo: 'base.xlsx', columnas: cols, filas: base });
    await post(sup, b + '/asesores', { id: idA });
    await post(sup, b + '/asignar', { agenteId: idA, cantidad: 3, filtros: {} });
    const caso = (d) => db.prepare('SELECT * FROM inaord_casos WHERE modulo = ? AND documento = ?').get(mod, d);
    const ids = ['80000001', '80000002', '80000003', '80000004'].map((d) => String(caso(d).id));
    await post(tA, b + '/casos/' + ids[0] + '/codificar', { tipi: 'No contesta', obs: 'Primera inventada', fg: '' });
    await post(tA, b + '/casos/' + ids[1] + '/codificar', { tipi: 'Volver a llamar', obs: 'Segunda inventada', cuando: '2099-01-01 08:00:00', fg: '' });
    db.prepare("UPDATE inaord_casos SET fg = '2026-08-03 10:00:00' WHERE id = ?").run(ids[0]);

    const P = montarIna(sup, mod); await P.inst.iniciar(); P.app.tabSup('gestionados', true);
    const lista = () => filas(P.$('gsTabla').innerHTML);
    // «Mes» arranca en el mes actual, llena las fechas y no cuenta como un filtro escondido.
    P.$('gsFiltros').classList.add('hidden'); P.app.pintarGestSup();
    assert.deepEqual([P.$('gsMes').value, P.$('gsD').value, P.$('gsFilAct').innerHTML], [MES, MES + '-01', '']);
    assert.equal(lista().length, 1, 'solo la de este mes');
    assert.match(P.$('gsMes').innerHTML, /<option value="2026-08">Agosto 2026<\/option>[\s\S]*<option value="">Todos los meses<\/option>/);
    P.$('gsMes').value = '2026-08'; P.app.elegirGsMes();
    assert.deepEqual([P.$('gsD').value, P.$('gsH').value, lista().length], ['2026-08-01', '2026-08-31', 1]);
    P.$('gsD').value = '2026-08-10'; P.app.pintarGestSup(); assert.match(P.$('gsFilAct').innerHTML, /Hay 1 filtro aplicado/);
    P.app.limpiarGs(); assert.deepEqual([P.$('gsD').value, P.$('gsFilAct').innerHTML], ['2026-08-01', '']);
    P.$('gsMes').value = ''; P.app.elegirGsMes(); assert.equal(lista().length, 2, 'todos los meses');

    const buscar = (t) => { P.$('gsQ').value = t; P.app.pintarGestSup(); return lista(); };
    assert.equal(buscar('8000000').length, 4, 'en todas las bandejas');
    assert.match(buscar('80000001')[0], new RegExp(`^${ids[0]} Gestionado · Asesora Inventada A Regresar a disponibles 80000001 ÁNGELA INVENTADA EXAMEN INVENTADO No contesta 03/08/2026 1$`));
    assert.match(buscar('angela inv')[0], /80000001/, 'por el nombre, sin tildes');
    assert.match(buscar(ids[1])[0], new RegExp(`^${ids[1]} Volver a llamar · Asesora Inventada A Regresar a disponibles 80000002`), 'por el N.º de registro, de primero');
    assert.match(buscar('80000003')[0], /Pendiente · Asesora Inventada A Regresar a disponibles .* —$/);
    assert.match(buscar('80000004')[0], /Sin asignar Ya está disponible/);
    assert.deepEqual(buscar('99999999'), []); assert.match(P.$('gsTabla').innerHTML, /No hay ningún caso con ese documento, nombre o número de registro/);

    // «Ver gestión»: las gestiones de ese registro, también después de regresarlo y volverlo a gestionar.
    buscar('80000001'); let v = P.app.regresarUno(ids[0]);
    assert.match(await responder(P, true), new RegExp(`El registro ${ids[0]} \\(ÁNGELA INVENTADA\\) vuelve a disponibles, sin asignar`)); await v;
    assert.equal(P.aviso(), `El registro ${ids[0]} ya está en disponibles`);
    assert.deepEqual([caso('80000001').estado, caso('80000001').agenteId], ['pendiente', null]);
    assert.match(lista()[0], /Sin asignar Ya está disponible .* No contesta 03\/08\/2026 1$/);
    await post(sup, b + '/asignar', { agenteId: idA, cantidad: 50, filtros: {} });
    await post(tA, b + '/casos/' + ids[0] + '/codificar', { tipi: 'Volver a llamar', obs: 'Tercera <b>inventada</b>', cuando: '2099-02-02 09:30:00', fg: '' });
    await P.app.refrescar(); P.app.verGestion(ids[0]);
    const m = P.$('modal').innerHTML;
    assert.match(texto(m), new RegExp(`Historial del registro ${ids[0]} · ÁNGELA INVENTADA .*2 gestiones .*1 03/08/2026 10:00:00 Asesora Inventada A No contesta Primera inventada 2 .* Volver a llamar .*volver a llamar el 02/02/2099 09:30`));
    assert.match(m, /role="dialog" aria-modal="true" aria-labelledby="modalT"/);
    assert.match(m, /Tercera &lt;b&gt;inventada&lt;\/b&gt;/, 'un texto con HTML sale como texto');
    P.app.cerrarModal();

    // Pendiente de una asesora: se devuelve. Y si otra persona se adelantó, lo dice.
    v = P.app.regresarUno(ids[2]); assert.match(await responder(P, true), /está pendiente en la bandeja de Asesora Inventada A\. ¿Devolverlo a disponibles\?/); await v;
    assert.equal(caso('80000003').agenteId, null);
    v = P.app.regresarUno(ids[1]); for (let i = 0; i < 400 && !P.$('dlg').innerHTML; i++) await new Promise((r) => setTimeout(r, 5));
    await post(sup, b + '/regresar', { ids: [ids[1]] }); await responder(P, true); await v;
    assert.equal(P.aviso(), 'Ese caso ya había cambiado: mira dónde está ahora');
    assert.equal(JSON.parse(caso('80000002').prev).length, 1, 'una sola vez');
    // Lo que se exporta sale de los filtros, no del buscador. Con la regla de Edwin (una gestión por caso y mes, la última) siguen contando la
    // de agosto del primero y la del segundo, aunque ya se regresó: por eso también salen.
    buscar('80000004'); await P.app.exportarGestionados();
    assert.deepEqual(XLSX.utils.sheet_to_json(P.excel.pop().wb.Sheets.Gestionados).map((o) => String(o.Documento)), ['80000001', '80000002', '80000001']);
    // La asesora y el cliente siguen sin poder regresar casos.
    for (const t of [tA, tB, cli]) assert.equal((await request(app).post('/api/orlant' + b + '/regresar').set(H(t)).send({ ids: [ids[0]] })).status, 403);
  });
}
