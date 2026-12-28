// orlant-ordenamiento3p-22dic.test.js — «Ordenamiento 3P» de ORLANT (pedido de Edwin, 22/12/2026). Usa la misma pantalla y el mismo
// servidor de «Inasistencia» (orlant-inasistencia-22dic y orlant-inasistencia-pantalla-22dic); aquí va lo que es propio:
//  - en su Excel, APELLIDO1 y APELLIDO2 son del MÉDICO y APELLIDO_1 y APELLIDO_2 del PACIENTE;
//  - duplicado = documento + fecha de ordenamiento + código de la orden;
//  - no trae teléfonos ni fecha de solicitud; «Agendado» es la efectiva y hay gráfica por diagnóstico;
//  - base, asesoras, tipificaciones y gestiones aparte de las de Inasistencia, aunque sea el mismo paciente.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app: servidor, db, tokenFor } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const { montar, libro, serie, XLSX } = require('./inaord-app-dom');
const INA = require('../orlant-inaord');

const B = '/api/orlant/gestion', H = (t) => ({ Authorization: 'Bearer ' + t });
let sup, cli, tA, tB, idA, idB, S;
function crear(user, nombre, rol, perms, campana) {
  return String(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
}
const abrir = async (t, mod = 'ord') => { const P = montar(t, mod); await P.inst.iniciar(); P.casos = () => Object.values(P.app.indiceDocs()._s.casos); return P; };
const hasta = async (f) => { for (let i = 0; i < 800 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), String(f)); };
const post = (t, u, cuerpo) => request(servidor).post(B + u).set(H(t)).send(cuerpo || {});
const filas = (mod, doc) => db.prepare('SELECT * FROM inaord_casos WHERE modulo = ? AND documento = ? ORDER BY id').all(mod, String(doc)).map((r) => Object.assign(r, { d: JSON.parse(r.datos) }));

// Los encabezados de esa base, con el médico y el paciente juntos.
const CAB = ['FECHA_DE_ORDENAMIENTO', 'COD_ESPECIALIDAD', 'NOM_ESPECIALIDAD', 'TIPO_ORLDEN', 'COD_ORDEN', 'NOM_ORDEN', 'COD_FIRMA_MEDICO', 'NOM_MEDICO', 'APELLIDO1', 'APELLIDO2',
  'COD_CIE10_DIAGNOSTICO', 'NOM_DIAGNOSTICO', 'SEDE_DE_ORDENT', 'COD_RESPONSABLE', 'NOM_RESPONSABLE', 'TIPO_ID_PACIENTE', 'ID_PACIENTE', 'NOMBRE_PACIENTE', 'APELLIDO_1', 'APELLIDO_2'];
const orden = (doc, dia, cod, dx = 'DIAGNÓSTICO UNO') => [serie(dia), 'E1', 'ESPECIALIDAD', 'P', cod, 'ORDEN ' + cod, 'F1', 'NOMBREMEDICO', 'PRIMEROMEDICO', 'SEGUNDOMEDICO', 'Z10', dx, 1, 'R1', 'ENTIDAD INVENTADA', 'CC', doc,
  'NOMBREPACIENTE', 'PRIMEROPACIENTE', 'SEGUNDOPACIENTE'];
const subir = (P, nombre, l) => P.app.procesarCarga({ name: nombre, datos: libro(l) }).then(() => P.app.guardarCarga()); // revisar y guardar

before(async () => {
  crear('ord_sup', 'Líder Inventada', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('ord_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  idA = crear('ord_a', 'Asesora Inventada A', 'ASESOR', {}, 'ORLANT');
  idB = crear('ord_b', 'Asesora Inventada B', 'ASESOR', {}, 'ORLANT');
  [sup, cli, tA, tB] = await Promise.all(['ord_sup', 'ord_cli', 'ord_a', 'ord_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  // El mismo paciente (91000001) también está en la base de Inasistencia, asignado a la otra asesora.
  for (const [mod, id] of [['ina', idB], ['ord', idA]]) assert.equal((await post(sup, `/${mod}/asesores`, { id })).status, 200);
  const r = await subirCarga(B + '/ina/cargas', H(sup), { archivo: 'ina.xlsx', columnas: ['PACIDE', 'FECHA_CITA', 'CODIGO_EXAMEN'], filas: [['91000001', '2026-12-01 00:00:00', '100']] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await post(sup, '/ina/asignar', { agenteId: idB, cantidad: 1 })).body.asignados, 1);
});

test('carga: los apellidos del médico y los del paciente no se confunden, vengan en el orden que vengan', async () => {
  S = await abrir(sup);
  await subir(S, 'ordenes.xlsx', [CAB, orden(91000001, '2026-12-03', '500'), orden(91000001, '2026-12-01', '600'), orden(91000001, '2026-12-03', '500'), orden(91000002, '2026-12-02', '500', 'DIAGNÓSTICO DOS'), orden('', '2026-12-02', '500')]);
  assert.match(S.$('cargaMsg').innerHTML, /Se cargaron <b>3<\/b> registros nuevos[\s\S]*<b>1<\/b> registros porque ya existen idénticos \(mismo documento, fecha de ordenamiento y código de orden\)[\s\S]*<b>1<\/b> filas se omitieron porque no tienen documento \(ID_PACIENTE\)/);
  assert.doesNotMatch(S.$('cargaMsg').innerHTML, /no se encontraron/);
  const alReves = CAB.slice().reverse();
  await subir(S, 'al reves.xlsx', [alReves, orden(91000003, '2026-12-04', '500').reverse()]);
  for (const doc of [91000001, 91000003]) {
    const { d } = filas('ord', doc)[0];
    assert.deepEqual([d.NOMBRE_PACIENTE, d.APELLIDO1, d.APELLIDO2], ['NOMBREPACIENTE', 'PRIMEROPACIENTE', 'SEGUNDOPACIENTE'], String(doc));
    assert.equal(d.MEDNOM, 'NOMBREMEDICO PRIMEROMEDICO SEGUNDOMEDICO');
    assert.deepEqual([d.NOMBRE_EXAMEN, d.NOMBRE_ENTIDAD, d.DX_COD, d.PACTID], ['ORDEN 500', 'ENTIDAD INVENTADA', 'Z10', 'CC']);
    assert.deepEqual(Object.keys(d).filter((k) => /^MED_|^APELLIDO_|TELEFONO|CELULAR/.test(k)), []);
  }
  // La base equivocada no entra.
  await subir(S, 'inasistencia.xlsx', [['PACIDE', 'FECHA_CITA', 'CODIGO_EXAMEN'], [1, serie('2026-12-01'), '1']]);
  assert.match(S.$('cargaMsg').innerHTML, /No encontré la columna <b>ID_PACIENTE<\/b>[\s\S]*Ordenamiento 3P/);
});

test('supervisora: asigna por fecha de ordenamiento, y las gráficas traen el diagnóstico', async () => {
  S.app.selAgente(idA); S.app.setF('cant', '1'); await S.app.asignar();
  await hasta(() => S.aviso() === '1 casos asignados a Asesora Inventada A' || S.aviso() === '1 caso asignado a Asesora Inventada A');
  assert.equal(filas('ord', 91000001).find((r) => r.agenteId === Number(idA)).d.CODIGO_EXAMEN, '600', 'la orden más antigua');
  S.app.tabSup('graficas'); await S.inst.alMostrar();
  assert.match(S.$('grAut').innerHTML, /DIAGNÓSTICO UNO[\s\S]*DIAGNÓSTICO DOS/);
  assert.match(S.$('grMed').innerHTML, /NOMBREMEDICO/);
  assert.doesNotMatch(S.$('grMed').innerHTML, /PACIENTE/);
});

test('asesora: sin columnas de teléfono; «Agendado» pide agendas y lo que falta de la cédula queda en su bandeja', async () => {
  const A = await abrir(tA), id = String(filas('ord', 91000001).find((r) => r.agenteId === Number(idA)).id);
  const tabla = A.$('agTabla').innerHTML;
  assert.match(tabla, /NOMBREPACIENTE PRIMEROPACIENTE SEGUNDOPACIENTE/);
  assert.match(tabla, /<th>Fecha de ordenamiento<\/th><th>Orden<\/th>/);
  assert.doesNotMatch(tabla, /Celular|Teléfono/);
  A.app.abrirCodificarUna(id);
  assert.match(A.$('modal').innerHTML, /Código CIE10[\s\S]*Z10/);
  assert.match(A.$('modal').innerHTML, /<small>Médico<\/small>NOMBREMEDICO PRIMEROMEDICO SEGUNDOMEDICO/);
  A.$('codTipi').value = 'Agendado'; A.app.cambioTipi(); A.$('codObs').value = 'Queda agendada';
  await A.app.guardarCodificacion(id);
  assert.equal(A.aviso(), 'Escribe la cantidad de agendas (mínimo 1)');
  A.$('codCitas').value = '1'; await A.app.guardarCodificacion(id);
  assert.equal(A.aviso(), 'Gestión registrada · 1 agenda');
  assert.deepEqual(filas('ord', 91000001).map((r) => [r.d.CODIGO_EXAMEN, r.estado, String(r.agenteId)]).sort(), [['500', 'pendiente', idA], ['600', 'gestionado', idA]]);
});

test('Inasistencia y 3P no se mezclan: ni el paciente, ni el acceso, ni las tipificaciones, ni las cargas', async () => {
  const [ina] = filas('ina', 91000001);
  assert.deepEqual([ina.estado, String(ina.agenteId)], ['pendiente', idB], 'codificar en 3P no mueve la inasistencia de esa cédula');
  const A = await abrir(tA);
  assert.ok(A.casos().every((c) => c.CODIGO_EXAMEN !== '100'), 'su histórico es solo de 3P');
  // Cada módulo se habilita aparte.
  for (const [t, mods] of [[tA, ['ord']], [tB, ['ina']], [sup, ['ina', 'ord']]]) assert.deepEqual((await request(servidor).get(B + '/acceso').set(H(t))).body.modulos, mods);
  assert.equal((await request(servidor).get(B + '/ord/estado').set(H(tB))).status, 403);
  assert.equal((await request(servidor).get(B + '/ord/estado').set(H(cli))).status, 403, 'el cliente todavía no entra');
  assert.equal((await post(tB, `/ord/casos/${filas('ord', 91000001)[0].id}/codificar`, { tipi: 'No contesta', obs: 'x' })).status, 403);
  // Un registro de 3P no existe para Inasistencia, aunque se pida por su número.
  assert.equal((await post(tB, `/ina/casos/${filas('ord', 91000001)[0].id}/codificar`, { tipi: 'No contesta', obs: 'x' })).status, 409);
  assert.equal((await post(sup, '/ord/tipificaciones', { accion: 'crear', tipi: 'Solo de 3P' })).status, 200);
  assert.ok(INA.config(db, 'ord').tipis.includes('Solo de 3P') && !INA.config(db, 'ina').tipis.includes('Solo de 3P'));
  assert.deepEqual([INA.config(db, 'ina').efectivas, INA.config(db, 'ord').efectivas], [['Reagendado'], ['Agendado']]);
  // Una carga se elimina desde su módulo.
  const deIna = db.prepare("SELECT id FROM inaord_cargas WHERE modulo = 'ina'").get().id;
  assert.equal((await request(servidor).delete(`${B}/ord/cargas/${deIna}`).set(H(sup))).status, 404);
  assert.equal(filas('ina', 91000001).length, 1);
});

test('Excel de gestionados: con la orden y su fecha, sin teléfonos', async () => {
  S.app.tabSup('gestionados'); await S.inst.alMostrar(); await S.app.exportarGestionados();
  const [f] = XLSX.utils.sheet_to_json(S.excel[0].wb.Sheets.Gestionados);
  assert.match(S.excel[0].nombre, /^Gestionados_Ordenamiento3P_/);
  assert.deepEqual([f.Paciente, f['Fecha de ordenamiento'], f['Código orden'], f.Orden, f['Médico'], f['Codificación']],
    ['NOMBREPACIENTE PRIMEROPACIENTE SEGUNDOPACIENTE', '01/12/2026', '600', 'ORDEN 600', 'NOMBREMEDICO PRIMEROMEDICO SEGUNDOMEDICO', 'Agendado']);
  assert.ok(!('Celular' in f) && !('Teléfono fijo' in f));
});
