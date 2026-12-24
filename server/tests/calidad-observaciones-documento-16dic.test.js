// calidad-observaciones-documento-16dic.test.js — 16/12/2026 (pedido del usuario): Calidad necesita escribir la cédula o
// el teléfono del paciente en las observaciones y en los demás textos libres de un monitoreo. Antes se rechazaban.
//  - Se guardan tal cual en todas las campañas MENOS SURA: al crear, al editar, en la carga masiva y desde Calidad de
//    encuestas. SURA sigue rechazándolos como antes (Edwin, reunión del 16/12: «es delicado»; Fases 287, 288 y 322).
//  - Ninguna ruta se los entrega a una cuenta de cliente (se recorren todas las rutas GET del servidor).
//  - Solo quedan en el monitoreo: ni en el Historial ni en otra tabla, ni en los logs (tampoco si falla el guardado).
// Errores no cambia: su plan de acción sigue revisado (fase284, fase286 y fase288). Todo es INVENTADO.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const util = require('util');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { CAMPOS_CALIDAD } = require('../calidad-campos');
const { EXTRAS_PARA_CLIENTE } = require('../privacidad-cliente');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
const HOY = fechaLimitesHoyColombia();
const MES = HOY.slice(0, 7);

// Números inventados, escritos como los escribe una persona (con puntos y con espacios).
const CEDULA = '1.036.555.777';
const TELEFONO = '300 123 4567';
const texto = (que) => `${que}: cédula ${CEDULA}, llamar al ${TELEFONO}.`;
// ¿Trae alguno de los dos números, con cualquier separador?
const trae = (x) => /1036555777|3001234567/.test(String(x == null ? '' : x).replace(/[\s.\-]/g, ''));

// Los textos libres que antes se revisaban, además de las observaciones.
const LIBRES = ['motivoTexto', 'causa', 'estrategia', 'tipificacionSistema'];
const CAMPOS = Object.keys(CAMPOS_CALIDAD).map((k) => ({ k, etiqueta: CAMPOS_CALIDAD[k].etiqueta }));
const ITEMS = [
  { n: 1, cat: 'Apertura', label: 'Ítem uno', weight: 40, critico: false },
  { n: 2, cat: 'Gestión', label: 'Ítem dos', weight: 60, critico: true },
];
const RESPUESTAS = { 1: 'SI', 2: 'NO' };
const extras = (que) => ({
  placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: 'A-1', idContacto: 'C-1', cedula: CEDULA,
  ...Object.fromEntries(LIBRES.map((k) => [k, texto(que + ' ' + k)])),
});

// Todo lo que el servidor escribe en la consola mientras corre este archivo.
const consola = [];
for (const m of ['log', 'info', 'warn', 'error', 'debug']) console[m] = (...a) => { consola.push(util.format(...a)); };
for (const s of [process.stdout, process.stderr]) {
  const escribir = s.write.bind(s);
  s.write = (dato, ...resto) => { consola.push(String(dato)); return escribir(dato, ...resto); };
}

let admin;
let todas; // todas las activas, menos las réplicas de pruebas
let campanas; // las que aceptan el número: todas menos SURA
const plantilla = {}; // campaña -> id de una plantilla con TODOS los campos
const guardado = {}; // campaña -> id del monitoreo con los números en todos los textos libres (en SURA, uno puesto a mano en la base)
const cli = {}; // campaña -> token de su cuenta de cliente

async function cuenta(rol, perms, extra) {
  const user = 'c16_' + Math.random().toString(36).slice(2, 9);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms, ...(extra || {}) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, token: await tokenFor(user, CLAVE) };
}
const fila = (id) => db.prepare('SELECT * FROM monitoreos WHERE id = ?').get(id);
const crear = (token, body) => request(app).post('/api/monitoreos').set(H(token)).send({ asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', ...body });

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  todas = db.prepare('SELECT nombre FROM clientes_registro WHERE activo = 1 ORDER BY orden').all().map((c) => c.nombre).filter((n) => !/PRUEBAS API/.test(n));
  campanas = todas.filter((n) => n !== 'SURA');
  const poner = db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, campos, version, completoObligatorio)
    VALUES (?, 'Plantilla inventada con todos los campos', 0, 'standard', ?, 1, ?, ?, 1, 1)`);
  for (const c of todas) {
    plantilla[c] = Number(poner.run(c, JSON.stringify(ITEMS), new Date().toISOString(), JSON.stringify(CAMPOS)).lastInsertRowid);
    cli[c] = (await cuenta('CLIENTES_DASH', { ClientesDash: true, ['cliente_' + c]: true })).token;
  }
});

test('todas las campañas menos SURA: la cédula y el teléfono se guardan tal cual al crear y al editar', async () => {
  for (const c of ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']) assert.ok(campanas.includes(c), c);
  assert.ok(todas.includes('SURA') && !campanas.includes('SURA'), 'SURA existe y queda fuera');
  for (const c of campanas) {
    const r = await crear(admin, { campana: c, plantillaId: plantilla[c], idLlamada: '1-' + plantilla[c], answers: RESPUESTAS, observaciones: texto('Al crear'), extras: extras('Al crear') });
    assert.equal(r.status, 201, c + ': ' + JSON.stringify(r.body));
    guardado[c] = r.body.id;
    const a = fila(r.body.id);
    assert.equal(a.observaciones, texto('Al crear'), c);
    for (const k of LIBRES) assert.equal(JSON.parse(a.extras)[k], texto('Al crear ' + k), c + ' · ' + k);
    // La casilla «Cédula cliente» no cambia: sigue guardando solo los últimos 4 dígitos.
    assert.equal(JSON.parse(a.extras).cedula, '••••5777', c);

    const e = await request(app).put('/api/monitoreos/' + r.body.id).set(H(admin)).send({ observaciones: texto('Al editar'), extras: extras('Al editar') });
    assert.equal(e.status, 200, c + ': ' + JSON.stringify(e.body));
    const b = fila(r.body.id);
    assert.equal(b.observaciones, texto('Al editar'), c);
    for (const k of LIBRES) assert.equal(JSON.parse(b.extras)[k], texto('Al editar ' + k), c + ' · ' + k);
  }
});

test('todas las campañas menos SURA: la carga masiva guarda la fila (nueva o repetida) y ya no la omite ni avisa el número', async () => {
  for (const c of campanas) {
    const base = { asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', answers: RESPUESTAS };
    const r = await request(app).post('/api/monitoreos/bulk').set(H(admin)).send({ campana: c, plantillaId: plantilla[c], archivoNombre: 'calidad.xlsx', filas: [
      { ...base, idLlamada: '2-' + plantilla[c], observaciones: texto('Masiva nueva') },
      { ...base, idLlamada: '1-' + plantilla[c], observaciones: texto('Masiva repetida') },
    ] });
    assert.equal(r.status, 201, c + ': ' + JSON.stringify(r.body));
    assert.deepEqual([r.body.insertadas, r.body.actualizadas, r.body.omitidas, r.body.avisos], [1, 1, 0, []], c);
    assert.ok(!trae(JSON.stringify(r.body)), c);
    assert.equal(fila(guardado[c]).observaciones, texto('Masiva repetida'), c);
    assert.equal(db.prepare('SELECT observaciones FROM monitoreos WHERE campana = ? AND idLlamada = ?').get(c, '2-' + plantilla[c]).observaciones, texto('Masiva nueva'), c);
  }
});

// Las respuestas «SI» de la plantilla principal (la de siempre) de una campaña.
const respuestasPrincipal = (c) => Object.fromEntries(JSON.parse(db.prepare('SELECT items FROM calidad_plantillas WHERE campana = ? AND principal = 1').get(c).items).map((it) => [it.n, 'SI']));

test('ORLANT (permitido): con su plantilla de siempre, la cédula y el teléfono se guardan al crear, al editar y en la carga masiva', async () => {
  const answers = respuestasPrincipal('ORLANT');
  const r = await crear(admin, { campana: 'ORLANT', answers, idLlamada: '1612-1', observaciones: texto('ORLANT') });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(fila(r.body.id).observaciones, texto('ORLANT'));
  const e = await request(app).put('/api/monitoreos/' + r.body.id).set(H(admin)).send({ observaciones: texto('ORLANT editada') });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(fila(r.body.id).observaciones, texto('ORLANT editada'));
  const m = await request(app).post('/api/monitoreos/bulk').set(H(admin)).send({ campana: 'ORLANT', filas: [
    { asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', idLlamada: '1612-2', answers, observaciones: texto('ORLANT masiva') },
  ] });
  assert.equal(m.status, 201, JSON.stringify(m.body));
  assert.deepEqual([m.body.insertadas, m.body.omitidas, m.body.avisos], [1, 0, []]);
  assert.equal(db.prepare("SELECT observaciones FROM monitoreos WHERE campana = 'ORLANT' AND idLlamada = '1612-2'").get().observaciones, texto('ORLANT masiva'));
});

test('SURA (bloqueado, como antes): la cédula o el teléfono se rechazan al crear, al editar y en la carga masiva', async () => {
  const base = { campana: 'SURA', plantillaId: plantilla.SURA, answers: RESPUESTAS };
  const limpios = { placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: 'A-1', idContacto: 'C-1', cedula: CEDULA };
  const antes = db.prepare("SELECT COUNT(*) n FROM monitoreos WHERE campana = 'SURA'").get().n;
  // Crear: la observación y cada texto libre se rechazan con el mensaje de siempre (qué campo y qué número).
  const obs = await crear(admin, { ...base, idLlamada: '161-1', observaciones: texto('SURA'), extras: limpios });
  assert.equal(obs.status, 400, JSON.stringify(obs.body));
  assert.match(obs.body.error, /^La observación tiene «1\.036\.555\.777», que parece un documento o teléfono \(datos de pacientes\)/);
  for (const [k, nombre] of [['motivoTexto', 'El motivo de afectación'], ['causa', 'La causa'], ['estrategia', 'La estrategia'], ['tipificacionSistema', 'La tipificación del sistema']]) {
    const r = await crear(admin, { ...base, idLlamada: '162-' + k.length, observaciones: 'Saludo correcto.', extras: { ...limpios, [k]: 'llamar al ' + TELEFONO } });
    assert.equal(r.status, 400, k + ': ' + JSON.stringify(r.body));
    assert.ok(r.body.error.startsWith(nombre + ' tiene «300 123 4567»'), k + ': ' + r.body.error);
  }
  assert.equal(db.prepare("SELECT COUNT(*) n FROM monitoreos WHERE campana = 'SURA'").get().n, antes, 'ningún rechazado se guardó');
  // Sin el número sí se guarda; al editar, el texto NUEVO con el número se rechaza.
  const ok = await crear(admin, { ...base, idLlamada: '163', observaciones: 'Saludo correcto.', extras: limpios });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const ed = await request(app).put('/api/monitoreos/' + ok.body.id).set(H(admin)).send({ observaciones: 'Llamar al ' + TELEFONO });
  assert.equal(ed.status, 400, JSON.stringify(ed.body));
  assert.equal(fila(ok.body.id).observaciones, 'Saludo correcto.');
  // Lo ya guardado (de antes, o puesto a mano) no se vuelve a revisar al editar otra cosa.
  db.prepare('UPDATE monitoreos SET observaciones = ?, extras = ? WHERE id = ?').run(texto('SURA a mano'), JSON.stringify({ ...extras('SURA a mano'), cedula: '••••5777' }), ok.body.id);
  const ed2 = await request(app).put('/api/monitoreos/' + ok.body.id).set(H(admin)).send({ idLlamada: '163-2' });
  assert.equal(ed2.status, 200, JSON.stringify(ed2.body));
  guardado.SURA = ok.body.id; // para revisar más abajo que su cliente tampoco lo recibe
  // Carga masiva: la fila con el número se omite con su aviso; la limpia entra.
  const m = await request(app).post('/api/monitoreos/bulk').set(H(admin)).send({ campana: 'SURA', plantillaId: plantilla.SURA, filas: [
    { asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', idLlamada: '164-1', answers: RESPUESTAS, observaciones: 'Doc ' + CEDULA },
    { asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', idLlamada: '164-2', answers: RESPUESTAS, observaciones: 'Bien.' },
  ] });
  assert.equal(m.status, 201, JSON.stringify(m.body));
  assert.deepEqual([m.body.insertadas, m.body.omitidas], [1, 1]);
  assert.ok(m.body.avisos.some((a) => /^Fila 2: .*dato de paciente/.test(a)), JSON.stringify(m.body.avisos));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM monitoreos WHERE campana = 'SURA' AND idLlamada = '164-1'").get().n, 0);
});

// v1.368.1: al editar solo se revisaban la observación y el motivo automático; los otros cuatro textos pasaban.
test('SURA al editar: cada texto libre se revisa igual que al crear, con todos los roles que editan, y no se guarda nada', async () => {
  const limpios = Object.fromEntries(LIBRES.map((k) => [k, 'Sin números (' + k + ').']));
  const cal = await cuenta('CALIDAD', { campana_SURA: true, ['plantilla_' + plantilla.SURA]: true });
  const rep = await cuenta('REPORTES', { campana_SURA: true });
  const r = await crear(cal.token, { campana: 'SURA', plantillaId: plantilla.SURA, answers: RESPUESTAS, idLlamada: '165', observaciones: 'Saludo correcto.', extras: limpios });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const editar = (token, body) => request(app).put('/api/monitoreos/' + r.body.id).set(H(token)).send(body);
  const antes = fila(r.body.id);
  const nombres = { motivoTexto: 'El motivo de afectación', causa: 'La causa', estrategia: 'La estrategia', tipificacionSistema: 'La tipificación del sistema' };
  for (const [quien, token] of [['administrador', admin], ['REPORTES', rep.token], ['CALIDAD (quien lo calificó)', cal.token]]) {
    for (const k of LIBRES) {
      for (const [dato, visto] of [['llamar al ' + TELEFONO, TELEFONO], ['cédula ' + CEDULA, CEDULA]]) {
        const body = { idLlamada: '165-9', extras: { ...limpios, [k]: dato } };
        const e = await editar(token, body);
        assert.equal(e.status, 400, quien + ' · ' + k + ': ' + JSON.stringify(e.body));
        // El mismo mensaje que al crear: qué campo y qué número.
        const c = await crear(admin, { campana: 'SURA', plantillaId: plantilla.SURA, answers: RESPUESTAS, ...body });
        assert.equal(e.body.error, c.body.error, quien + ' · ' + k);
        assert.ok(e.body.error.startsWith(nombres[k] + ' tiene «' + visto + '»'), e.body.error);
      }
    }
  }
  assert.deepEqual(fila(r.body.id), antes, 'ningún rechazo cambió el monitoreo');
  // Un texto nuevo sin números (una fecha no es un dato de paciente) sí se guarda.
  const bien = await editar(cal.token, { extras: { ...limpios, causa: 'Se corrige lo del 15-10-2026.' } });
  assert.equal(bien.status, 200, JSON.stringify(bien.body));
  assert.equal(JSON.parse(fila(r.body.id).extras).causa, 'Se corrige lo del 15-10-2026.');
});

test('SURA al editar: un número que ya estaba guardado no impide corregir otra cosa, pero no se puede llevar a otro campo', async () => {
  const r = await crear(admin, { campana: 'SURA', plantillaId: plantilla.SURA, answers: RESPUESTAS, idLlamada: '166', observaciones: 'Saludo correcto.', extras: { causa: 'Sin números.' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  // Como si hubiera quedado de antes, en dos líneas de Excel (\r\n) y con un espacio al final.
  const viejo = 'Cédula ' + CEDULA + '\r\nsegunda línea ';
  db.prepare('UPDATE monitoreos SET extras = ? WHERE id = ?').run(JSON.stringify({ causa: viejo }), r.body.id);
  const editar = (body) => request(app).put('/api/monitoreos/' + r.body.id).set(H(admin)).send(body);
  // El formulario reenvía todos los campos; lo guardado llega con \n y sin espacios en los extremos.
  const reenviado = viejo.replace('\r\n', '\n').trim();
  const ok = await editar({ answers: { 1: 'SI', 2: 'SI' }, observaciones: 'Corregido.', extras: { causa: reenviado } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(fila(r.body.id).puntaje, 100);
  // Cambiarlo dejando el número, o pasarlo a otro campo, se rechaza.
  const otro = await editar({ extras: { causa: reenviado + ' y algo más' } });
  assert.equal(otro.status, 400, JSON.stringify(otro.body));
  const movido = await editar({ extras: { estrategia: reenviado } });
  assert.equal(movido.status, 400, JSON.stringify(movido.body));
  assert.ok(movido.body.error.startsWith('La estrategia tiene'), movido.body.error);
  // Borrarlo sí se puede.
  const borrado = await editar({ extras: { causa: 'Sin números otra vez.' } });
  assert.equal(borrado.status, 200, JSON.stringify(borrado.body));
  assert.ok(!trae(fila(r.body.id).extras));
});

test('MOBILIZE: la plantilla de siempre y Calidad de encuestas también lo aceptan', async () => {
  const r0 = await crear(admin, { campana: 'MOBILIZE', answers: respuestasPrincipal('MOBILIZE'), observaciones: texto('Plantilla de siempre') });
  assert.equal(r0.status, 201, JSON.stringify(r0.body));
  assert.equal(fila(r0.body.id).observaciones, texto('Plantilla de siempre'));
  const carga = await request(app).post('/api/calidad/encuestas/carga').set(H(admin)).send({ campana: 'MOBILIZE', filas: [[HOY, 'Asesor Inventado', 'SKILL X', 1, null, null, null, '', 'CONN-16DIC', '10:00']] });
  assert.equal(carga.status, 201, JSON.stringify(carga.body));
  const r = await crear(admin, { campana: 'MOBILIZE', plantillaId: plantilla.MOBILIZE, answers: RESPUESTAS, observaciones: texto('Encuesta'), encuestaConnId: 'CONN-16DIC' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(fila(r.body.id).observaciones, texto('Encuesta'));
});

test('Calidad, el supervisor y Reportes lo escriben y lo leen', async () => {
  const cal = await cuenta('CALIDAD', { campana_MOBILIZE: true });
  const sup = await cuenta('SUPERVISOR', { campana_MOBILIZE: true, supervisa_MOBILIZE: true });
  const rep = await cuenta('REPORTES', { campana_MOBILIZE: true });
  for (const [quien, u] of [['CALIDAD', cal], ['SUPERVISOR', sup]]) {
    const r = await crear(u.token, { campana: 'MOBILIZE', plantillaId: plantilla.MOBILIZE, answers: RESPUESTAS, observaciones: texto(quien), extras: extras(quien) });
    assert.equal(r.status, 201, quien + ': ' + JSON.stringify(r.body));
    const l = (await request(app).get('/api/monitoreos?campana=MOBILIZE').set(H(u.token))).body;
    assert.equal(l.find((m) => m.id === r.body.id).observaciones, texto(quien), quien);
  }
  const e = await request(app).put('/api/monitoreos/' + guardado.MOBILIZE).set(H(rep.token)).send({ observaciones: texto('REPORTES') });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(e.body.observaciones, texto('REPORTES'));
});

// ── El cliente ──
function rutasGet() {
  const out = [];
  (function walk(stack, prefijo) {
    stack.forEach((l) => {
      if (l.route) { if (l.route.methods.get) out.push(prefijo + l.route.path); } else if (l.handle && l.handle.stack) walk(l.handle.stack, l.name === 'router' && prefijo === '' ? '/api' : prefijo);
    });
  })((app.router || app._router).stack, '');
  return [...new Set(out)].filter((r) => r.startsWith('/api/'));
}
// Todas las rutas GET que le entregan a este token alguno de los dos números.
async function rutasQueLoEntregan(token, campana) {
  const con = [];
  let ok = 0;
  for (const ruta of rutasGet()) {
    const url = ruta.replace(/:[A-Za-z]+/g, String(guardado[campana]));
    for (const q of [{ campana }, { campana, mes: MES }, { campana, estado: 'todas' }]) {
      const r = await request(app).get(url).query(q).set(H(token));
      if (r.status === 200) ok += 1;
      if (trae(r.text) || trae(JSON.stringify(r.body))) con.push(ruta);
    }
  }
  return { rutas: [...new Set(con)].sort(), ok };
}

test('ninguna ruta GET del servidor le entrega el número a una cuenta de cliente', async () => {
  assert.ok(rutasGet().length >= 140, 'recorre todas las rutas: ' + rutasGet().length);
  // Control: el mismo recorrido, como administrador, sí lo encuentra. Son las ÚNICAS rutas que llevan ese texto: si una
  // ruta nueva lo devuelve, esta lista obliga a decidir a propósito qué recibe el cliente.
  const deAdmin = [];
  for (const c of ['ORLANT', 'MOBILIZE']) deAdmin.push(...(await rutasQueLoEntregan(admin, c)).rutas);
  // 21/12/2026: + los monitoreos de Infondo y Clínica Bivett (su tablero básico). El cliente no entra a esas rutas (403).
  // 23/12/2026: + los de Clínica Aurora y los de las dos sedes de Hospital La María (tableros en piloto, solo el administrador; a los demás, 403).
  // 24/12/2026: + los de MOBILIZE, también en piloto.
  assert.deepEqual([...new Set(deAdmin)].sort(), ['/api/aurora/nuevo/calidad', '/api/bivett/nuevo/calidad', '/api/calidad/encuestas/monitoreo', '/api/hlm-castilla/nuevo/calidad', '/api/hlm-sede33/nuevo/calidad', '/api/infondo/nuevo/calidad', '/api/mobilize/nuevo/calidad', '/api/monitoreos', '/api/orlant/nuevo/calidad']);
  for (const c of ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'SURA', 'INFONDO', 'CLINICA BIVETT']) {
    const r = await rutasQueLoEntregan(cli[c], c);
    assert.ok(r.ok >= 20, c + ': el cliente sí recibe respuestas (' + r.ok + ')');
    assert.deepEqual(r.rutas, [], 'al cliente de ' + c);
  }
});

test('el cliente recibe sus monitoreos sin ningún texto libre: de los campos de la plantilla, solo la lista cerrada', async () => {
  assert.deepEqual(EXTRAS_PARA_CLIENTE, ['placa', 'tipoLlamada', 'idAgente']);
  for (const c of todas) { // con SURA: su monitoreo tiene el número puesto a mano en la base
    const r = await request(app).get('/api/monitoreos').query({ campana: c }).set(H(cli[c]));
    assert.equal(r.status, 200, c);
    const m = r.body.find((x) => x.id === guardado[c]);
    assert.ok(m, c + ': ve el monitoreo');
    assert.deepEqual(m.extras, { placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: 'A-1' }, c);
    for (const k of ['observaciones', 'evaluador', 'telefono']) assert.equal(m[k], undefined, c + ' · ' + k);
    assert.ok(!trae(r.text), c);
  }
});

test('«Ver como» el cliente, el administrador ve lo mismo que él: sin el número', async () => {
  const u = await cuenta('CLIENTES_DASH', { ClientesDash: true, cliente_SURA: true });
  const vc = await request(app).post('/api/admin/ver-como/' + u.id).set(H(admin)).send({});
  assert.ok(vc.body.token, JSON.stringify(vc.body));
  const r = await request(app).get('/api/monitoreos?campana=SURA').set(H(vc.body.token));
  assert.equal(r.status, 200);
  assert.ok(r.body.length >= 1);
  assert.ok(!trae(r.text));
});

// ── Dónde NO queda ──
test('en la base, el número solo está en el monitoreo: ni en el Historial ni en ninguna otra tabla', () => {
  assert.ok(db.prepare("SELECT COUNT(*) n FROM historial WHERE accion IN ('MONITOREO','MONITOREO_EDIT','MONITOREO_BULK')").get().n >= campanas.length * 3, 'cada guardado sí dejó su registro');
  const con = new Set();
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    for (const r of db.prepare('SELECT * FROM "' + name + '"').all()) for (const k of Object.keys(r)) if (typeof r[k] === 'string' && trae(r[k])) con.add(name + '.' + k);
  }
  assert.deepEqual([...con].sort(), ['monitoreos.extras', 'monitoreos.observaciones']);
});

test('si el guardado falla, el error que queda en los logs no trae el número', async () => {
  db.exec(`CREATE TEMP TRIGGER falla_16dic_i BEFORE INSERT ON monitoreos BEGIN SELECT RAISE(ABORT, 'falla de prueba'); END;
           CREATE TEMP TRIGGER falla_16dic_u BEFORE UPDATE ON monitoreos BEGIN SELECT RAISE(ABORT, 'falla de prueba'); END;`);
  try {
    const desde = consola.length;
    // En MOBILIZE (acepta el número): en SURA el rechazo llega antes de tocar la base.
    const respuestas = [
      await crear(admin, { campana: 'MOBILIZE', plantillaId: plantilla.MOBILIZE, answers: RESPUESTAS, observaciones: texto('Falla'), extras: extras('Falla') }),
      await request(app).put('/api/monitoreos/' + guardado.MOBILIZE).set(H(admin)).send({ observaciones: texto('Falla') }),
      await request(app).post('/api/monitoreos/bulk').set(H(admin)).send({ campana: 'MOBILIZE', plantillaId: plantilla.MOBILIZE, filas: [{ asesor: 'Asesor Inventado', fecha: HOY, answers: RESPUESTAS, observaciones: texto('Falla') }] }),
    ];
    for (const r of respuestas) { assert.equal(r.status, 500, JSON.stringify(r.body)); assert.ok(!trae(r.text)); }
    const nuevas = consola.slice(desde);
    assert.equal(nuevas.filter((l) => /^\[error\] (POST|PUT) \/api\/monitoreos/.test(l) && /falla de prueba/.test(l)).length, 3, 'los tres errores sí quedaron en el log');
  } finally { db.exec('DROP TRIGGER falla_16dic_i; DROP TRIGGER falla_16dic_u;'); }
});

test('logs: nada de lo que escribió el servidor trae el número, y el registro de accesos no lleva ni cuerpo ni filtros', () => {
  assert.deepEqual(consola.filter(trae), []);
  const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const formato = /morgan\(config\.isProduction\s*\?\s*'([^']+)'/.exec(src);
  assert.ok(formato, 'formato del registro de accesos en producción');
  // `url` (con la búsqueda), `req[...]` o un token propio con el cuerpo no están.
  assert.deepEqual(formato[1].match(/:[a-z][a-z-]*(\[[^\]]+\])?/g).sort(),
    [':date[clf]', ':http-version', ':method', ':remote-addr', ':remote-user', ':res[content-length]', ':ruta-sin-query', ':status', ':user-agent']);
});

// SURA se revisa en el servidor y el navegador muestra su mensaje al guardar (cc2Guardar), como antes del 16/12.
test('navegador: los archivos de Calidad no escriben en la consola ni tienen un filtro propio de números', () => {
  const dir = path.join(__dirname, '..', '..', 'public', 'js');
  const archivos = fs.readdirSync(dir).filter((f) => /^(calidad|encuesta-monitoreo|mis-resultados|ver-observacion|sesion-viva)/.test(f));
  assert.ok(archivos.length >= 20, archivos.join(', '));
  for (const f of archivos) {
    const js = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(js, /console\.(log|info|warn|error|debug)\s*\(/, f);
    assert.doesNotMatch(js, /datos? de pacientes?|parece un documento|\\d\{(?:[5-9]|\d\d),/i, f);
  }
});
