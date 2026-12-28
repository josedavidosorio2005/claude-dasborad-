// calidad-carga-masiva-reglas-28dic.test.js — la carga masiva de Calidad cumple las mismas reglas que editar un monitoreo: quién puede
// cambiar uno ya guardado, el tope de ediciones del mes y el antes y el después en el Historial. Personas y monitoreos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { CAMPOS_CALIDAD } = require('../calidad-campos');
const { cmTextoResultado } = require('../../public/js/calidad-carga-masiva-logic.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234', HOY = fechaLimitesHoyColombia();
const ITEMS = [
  { n: 1, cat: 'Apertura', label: 'Saluda con el guion inventado', weight: 40, critico: false },
  { n: 2, cat: 'Gestión', label: 'Ítem dos inventado', weight: 60, critico: false },
];
const CAMPOS = Object.keys(CAMPOS_CALIDAD).map((k) => ({ k, etiqueta: CAMPOS_CALIDAD[k].etiqueta }));
let admin, nueva, vieja, idLlamada = 9100000;

const plantilla = (nombre, campos) => Number(db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, campos, version, completoObligatorio)
  VALUES ('SURA', ?, 0, 'standard', ?, 1, ?, ?, 1, 0)`).run(nombre, JSON.stringify(ITEMS), new Date().toISOString(), campos).lastInsertRowid);
async function cuenta(rol) {
  const user = 'cm28_' + Math.random().toString(36).slice(2, 9);
  const perms = { campana_SURA: true, supervisa_SURA: rol === 'SUPERVISOR', ['plantilla_' + nueva]: true, ['plantilla_' + vieja]: true };
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, nombre: r.body.nombre, token: await tokenFor(user, CLAVE) };
}
const fila = (id, si = true, mas = {}) => ({ asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA', idLlamada: String(id), answers: { 1: 'SI', 2: si ? 'SI' : 'NO' }, observaciones: 'Texto inventado', ...mas });
async function cargar(quien, filas, pl = nueva) {
  const r = await request(app).post('/api/monitoreos/bulk').set(H(quien.token)).send({ campana: 'SURA', plantillaId: pl, archivoNombre: 'inventado.xlsx', filas });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
const guardados = (id) => db.prepare("SELECT * FROM monitoreos WHERE campana = 'SURA' AND idLlamada = ? ORDER BY id").all(String(id));
const cuentas = (r) => [r.insertadas, r.actualizadas, r.omitidas, r.sinCambios];
const usadas = async (q) => (await request(app).get('/api/monitoreos/ediciones-mes').set(H(q.token))).body.usadas;
const historial = (id) => db.prepare("SELECT * FROM historial WHERE accion = 'MONITOREO_EDIT' AND detalle LIKE ? ORDER BY id").all(`Monitoreo ${id} ·%`);

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  nueva = plantilla('Plantilla inventada 28dic', JSON.stringify(CAMPOS));
  vieja = plantilla('Plantilla inventada sin campos 28dic', null);
});

for (const rol of ['CALIDAD', 'SUPERVISOR']) {
  test(`${rol}: el monitoreo que calificó otra persona queda igual, y la fila sale en los avisos`, async () => {
    const duena = await cuenta('CALIDAD'), otra = await cuenta(rol), id = ++idLlamada, id2 = ++idLlamada;
    assert.deepEqual(cuentas(await cargar(duena, [fila(id)])), [1, 0, 0, 0]);
    const antes = guardados(id);
    const r = await cargar(otra, [fila(id, false, { observaciones: 'Otro texto inventado', filaExcel: 7 }), fila(id2)]);
    assert.deepEqual(cuentas(r), [1, 0, 1, 0], 'la fila nueva sí entra');
    assert.equal(r.sinPermiso, 1);
    assert.match(r.avisos[0], /^Fila 7: .*lo calificó otra persona/);
    assert.deepEqual(guardados(id), antes, 'no cambió ningún campo');
    assert.equal(historial(antes[0].id).length, 0);
    assert.equal(await usadas(otra), 0, 'lo que no se guardó no gasta ediciones');
    // Aunque la fila sea igual, la respuesta es la misma: no dice si coincide.
    assert.equal((await cargar(otra, [fila(id)])).sinPermiso, 1);
  });
}

test('el que cargó el administrador tampoco es de quien sube el archivo', async () => {
  const cal = await cuenta('CALIDAD'), id = ++idLlamada;
  await cargar({ token: admin }, [fila(id, true, { evaluador: cal.nombre })]);
  const antes = guardados(id);
  assert.equal(antes[0].evaluadorUserId, null);
  assert.equal((await cargar(cal, [fila(id, false)])).sinPermiso, 1);
  assert.deepEqual(guardados(id), antes);
});

test('uno propio se corrige: gasta una edición, conserva el evaluador y deja el antes y el después', async () => {
  const cal = await cuenta('CALIDAD'), id = ++idLlamada;
  await cargar(cal, [fila(id)]);
  const antes = guardados(id)[0];
  assert.deepEqual(cuentas(await cargar(cal, [fila(id)])), [0, 0, 0, 1], 'el mismo archivo otra vez no cambia nada');
  assert.deepEqual(guardados(id)[0], antes);
  assert.equal(await usadas(cal), 0);
  const r = await cargar(cal, [fila(id, false, { evaluador: 'Otra Persona Inventada', observaciones: 'Observación nueva inventada' })]);
  assert.deepEqual(cuentas(r), [0, 1, 0, 0]);
  assert.equal(r.ediciones.usadas, 1);
  const despues = guardados(id);
  assert.equal(despues.length, 1);
  assert.equal(despues[0].puntaje, 40);
  assert.equal(despues[0].evaluador, antes.evaluador);
  assert.equal(despues[0].evaluadorUserId, cal.id);
  assert.ok(despues[0].updatedAt, 'las pantallas abiertas se enteran del cambio');
  const h = historial(antes.id);
  assert.equal(h.length, 1);
  assert.match(h[0].detalle, /por carga masiva · edición 1 de 10 del mes \(quien lo calificó\) · Nota: 100 → 40/);
  assert.match(h[0].detalle, /Observaciones: cambió el texto/);
  assert.doesNotMatch(h[0].detalle, /nueva inventada/);
});

test('el tope del mes es uno solo: lo que pasa de 10 no se cambia, y lo nuevo sí entra', async () => {
  const cal = await cuenta('CALIDAD'), ids = Array.from({ length: 11 }, () => ++idLlamada), otro = ++idLlamada;
  await cargar(cal, ids.map((i) => fila(i)));
  const uno = guardados(ids[0])[0].id;
  assert.equal((await request(app).put('/api/monitoreos/' + uno).set(H(cal.token)).send({ observaciones: 'Editado en el formulario' })).status, 200, 'edición en el formulario');
  const r = await cargar(cal, ids.slice(1).map((i) => fila(i, false)).concat(fila(otro)));
  assert.deepEqual(cuentas(r), [1, 9, 1, 0]);
  assert.equal(r.sinCupo, 1);
  assert.match(r.avisos[0], /ya usaste las 10 ediciones/);
  assert.equal(guardados(ids[10])[0].puntaje, 100, 'el que pasa del tope queda igual');
  assert.equal(await usadas(cal), 10);
});

test('con una plantilla de las de antes, uno propio solo lo cambia Reportes o el administrador', async () => {
  const cal = await cuenta('CALIDAD'), id = ++idLlamada;
  await cargar(cal, [fila(id)], vieja);
  const antes = guardados(id);
  assert.deepEqual(cuentas(await cargar(cal, [fila(id)], vieja)), [0, 0, 0, 1]);
  const r = await cargar(cal, [fila(id, false)], vieja);
  assert.equal(r.sinPermiso, 1);
  assert.match(r.avisos[0], /solo lo cambia el rol Reportes o el administrador/);
  // Tampoco si el archivo se sube con otra plantilla: manda la del monitoreo guardado.
  assert.equal((await cargar(cal, [fila(id, false)], nueva)).sinPermiso, 1);
  assert.deepEqual(guardados(id), antes);
});

test('el administrador sigue cambiando cualquiera, sin tope, y queda el antes y el después', async () => {
  const cal = await cuenta('CALIDAD'), id = ++idLlamada;
  await cargar(cal, [fila(id)]);
  const r = await cargar({ token: admin }, [fila(id, false)]);
  assert.deepEqual(cuentas(r), [0, 1, 0, 0]);
  assert.equal(r.ediciones, null);
  assert.equal(guardados(id)[0].puntaje, 40);
  const h = historial(guardados(id)[0].id);
  assert.equal(h.length, 1);
  assert.match(h[0].detalle, /por carga masiva · Nota: 100 → 40/);
  assert.equal(await usadas(cal), 0);
});

test('la misma llamada dos veces en un archivo: vale la última fila y no gasta ediciones', async () => {
  const cal = await cuenta('CALIDAD'), id = ++idLlamada;
  assert.deepEqual(cuentas(await cargar(cal, [fila(id), fila(id, false)])), [1, 1, 0, 0]);
  assert.equal(guardados(id).length, 1);
  assert.equal(guardados(id)[0].puntaje, 40);
  assert.equal(await usadas(cal), 0);
});

test('el resumen de la carga dice por qué se omitieron las filas', () => {
  assert.equal(cmTextoResultado({ insertadas: 2, actualizadas: 1, omitidas: 0 }), '2 nueva(s), 1 actualizada(s), 0 omitida(s)');
  const t = cmTextoResultado({ insertadas: 0, actualizadas: 0, omitidas: 3, sinPermiso: 1, sinCupo: 2, sinCambios: 4 });
  assert.match(t, /3 omitida\(s\): 1 ya guardada y calificada por otra persona.* y 2 porque ya no te quedan ediciones este mes; 4 ya estaban iguales/);
});
