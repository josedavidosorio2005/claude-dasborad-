// orlant-gestiones-mes-22dic.test.js — qué gestiones cuentan en la Gestión STA, Inasistencia y Ordenamiento 3P (regla definitiva de
// Edwin, 22/12/2026; server/orlant-gestiones-mes.js): por cada caso y mes calendario, UNA: la última de ese mes.
//  - un mes cerrado no cambia por lo que pase después (otra gestión, o regresar el caso a disponibles);
//  - en el mes en curso, un caso regresado deja de contar, como siempre;
//  - los retirados siguen fuera, y varios meses juntos son la suma de sus meses;
//  - las mismas cifras en ORLANT nuevo, el tablero de siempre, los totales del cliente, las asesoras y «Ver gestiones»;
//  - es una lectura: no escribe nada.
// El reloj es de mentira (hora de Colombia). Casos y personas INVENTADOS.
'use strict';
const { test, before, mock } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-05T08:00:00-05:00') });
const { db, tokenFor } = require('./helpers');
const STA = require('../orlant-sta');
const INA = require('../orlant-inaord');
const { marcar } = require('../orlant-gestiones-mes');
const L = require('../../public/js/orlant-nuevo-sta-logic.js');

const reloj = (t) => mock.timers.setTime(Date.parse(t.replace(' ', 'T') + '-05:00'));
const crear = (user, nombre, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
  .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
let idA, idB, n = 0;

// Los tres módulos con las mismas operaciones. leer(entidad, mes) → [gestionados, agendas, 'codificación cantidad, …']; sin mes, todos.
const cifras = (gestiones, agendas, cods) => [gestiones, agendas, cods.sort().join(', ')];
const dos = (x, y) => [x, y].sort().join(', ');
const sta = {
  nombre: 'Gestión STA', ef: 'Agendado',
  nuevo(ent) {
    const num = 'AUT-INV-' + (++n);
    STA.cargar(db, { archivo: 'inventada.xlsx', columnas: STA.CAMPOS, por: 'prueba', filas: [{ 'Numero Autorizacion': num, Entidad: ent, Servicio: 'SERVICIO ' + (n % 2), Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO',
      'Fecha Ingreso Sta': '2026-09-01 08:00:00', 'Fecha Autorizacion': '2026-09-01 00:00:00', 'Fecha Expiracion': '2027-09-01 00:00:00' }] });
    return num;
  },
  gestionar(num, ag, cuando, tipi, citas) {
    reloj(cuando);
    db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero = ? AND estado = 'pendiente'").run(ag, num);
    STA.codificar(db, ag, num, { tipi, obs: 'Observación inventada', citas, cuando: tipi === 'Volver a llamar' ? '2099-01-01 08:00:00' : undefined });
  },
  regresar(num, cuando) { reloj(cuando); assert.equal(STA.regresarGestionados(db, { numeros: [num], por: 'prueba' }).regresados, 1); },
  leer(ent, mes) {
    const S = L.onStaPreparar(STA.estadoCliente(db)), [desde, hasta] = L.onStaRangoMes(mes), f = { ent, desde, hasta }, r = L.onStaResumen(S, f);
    return cifras(r.gestiones, r.citas, L.onStaCodificacion(S, f).filas.map((x) => x.nombre + ' ' + x.n));
  },
  foto: () => ['sta_casos', 'sta_gestiones', 'sta_cambios'].map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()),
};
const inaord = (mod, nombre, ef) => ({
  nombre, ef, mod,
  nuevo(ent) {
    const doc = String(99000000 + (++n));
    INA.cargar(db, mod, { archivo: 'inventada.xlsx', por: 'prueba', columnas: ['PACTID', 'PACIDE', 'NOMBRE_PACIENTE', 'FECHA_CITA', 'CODIGO_EXAMEN', 'NOMBRE_EXAMEN', 'NOMBRE_ENTIDAD', 'ESPNOM', 'CODIGO_SEDE'],
      filas: [['CC', doc, 'PACIENTE INVENTADO', '2026-09-01 08:00:00', 'C' + n, 'EXAMEN INVENTADO', ent, 'ESPECIALIDAD ' + (n % 2), '1']] });
    return db.prepare('SELECT id FROM inaord_casos WHERE modulo = ? AND documento = ?').get(mod, doc).id;
  },
  gestionar(id, ag, cuando, tipi, citas) {
    reloj(cuando);
    db.prepare("UPDATE inaord_casos SET agenteId = ? WHERE id = ? AND estado = 'pendiente'").run(ag, id);
    INA.codificar(db, mod, ag, id, { tipi, obs: 'Observación inventada', citas, cuando: tipi === 'Volver a llamar' ? '2099-01-01 08:00' : undefined });
  },
  regresar(id, cuando) { reloj(cuando); assert.equal(INA.regresar(db, mod, { ids: [id], por: 'prueba' }).regresados, 1); },
  leer(ent, mes) {
    const [desde, hasta] = L.onStaRangoMes(mes), v = INA.totales(db, mod, { entidad: ent, desde, hasta });
    return cifras(v.resumen.gestiones, v.resumen.agendas, v.codificacion.map((x) => x.nombre + ' ' + x.gestiones));
  },
  foto: () => ['inaord_casos', 'inaord_gestiones', 'inaord_cambios'].map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()),
});
const MODULOS = [sta, inaord('ina', 'Inasistencia', 'Reagendado'), inaord('ord', 'Ordenamiento 3P', 'Agendado')];
const NADA = [0, 0, ''];

before(() => {
  crear('mes_sup', 'Líder Inventada', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('mes_cli', 'Cliente Inventado', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  idA = crear('mes_a', 'Asesora Inventada A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('mes_b', 'Asesora Inventada B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  for (const mod of ['ina', 'ord']) for (const id of [idA, idB]) INA.habilitarAsesora(db, mod, id, 'prueba');
});

for (const M of MODULOS) {
  const { ef } = M;
  test(`${M.nombre}: mismo mes, cuenta solo la última, con su codificación y su cita`, () => {
    const c = M.nuevo('MISMO MES');
    M.gestionar(c, idA, '2026-12-01 09:00:00', 'No contesta');
    assert.deepEqual(M.leer('MISMO MES', '2026-12'), [1, 0, 'No contesta 1']);
    M.regresar(c, '2026-12-03 09:00:00');
    M.gestionar(c, idB, '2026-12-15 10:00:00', ef, 1);
    for (const hoy of ['2026-12-20 09:00:00', '2027-02-01 09:00:00']) { reloj(hoy); assert.deepEqual(M.leer('MISMO MES', '2026-12'), [1, 1, ef + ' 1'], hoy); }
  });

  test(`${M.nombre}: cambio de mes, el mes cerrado conserva la suya y el nuevo suma la otra`, () => {
    const c = M.nuevo('CAMBIO'), v = M.nuevo('CAMBIO');
    M.gestionar(c, idA, '2026-11-18 09:00:00', 'No contesta');
    M.gestionar(v, idA, '2026-11-27 09:00:00', 'Volver a llamar');
    const noviembre = [2, 0, 'No contesta 1, Volver a llamar 1'];
    assert.deepEqual(M.leer('CAMBIO', '2026-11'), noviembre, 'noviembre en curso');
    M.regresar(c, '2026-12-02 09:00:00');
    assert.deepEqual(M.leer('CAMBIO', '2026-11'), noviembre, 'regresar no cambia el mes cerrado');
    M.gestionar(c, idB, '2026-12-10 09:00:00', ef, 2);
    M.gestionar(v, idA, '2026-12-11 09:00:00', 'No contesta'); // la rellamada: sin regresar el caso
    assert.deepEqual(M.leer('CAMBIO', '2026-11'), noviembre, 'ni volver a gestionarlo');
    assert.deepEqual(M.leer('CAMBIO', '2026-12'), [2, 2, dos(ef + ' 1', 'No contesta 1')]);
  });

  test(`${M.nombre}: regresado, en el mes en curso deja de contar (como siempre) y al cerrar el mes cuenta su última gestión`, () => {
    const c = M.nuevo('REGRESADO');
    M.gestionar(c, idA, '2026-11-05 09:00:00', 'No contesta');
    M.regresar(c, '2026-11-06 09:00:00');
    M.gestionar(c, idB, '2026-11-12 09:00:00', ef, 1);
    M.regresar(c, '2026-11-13 09:00:00');
    reloj('2026-11-20 09:00:00'); assert.deepEqual(M.leer('REGRESADO', '2026-11'), NADA, 'en noviembre');
    reloj('2026-12-01 09:00:00'); assert.deepEqual(M.leer('REGRESADO', '2026-11'), [1, 1, ef + ' 1'], 'en diciembre, noviembre está cerrado');
    M.gestionar(c, idA, '2026-12-05 09:00:00', 'No contesta');
    M.regresar(c, '2026-12-06 09:00:00');
    assert.deepEqual([M.leer('REGRESADO', '2026-11'), M.leer('REGRESADO', '2026-12')], [[1, 1, ef + ' 1'], NADA]);
  });

  test(`${M.nombre}: el último día del mes a las 11 p. m. es de ese mes, aunque en UTC ya sea el siguiente`, () => {
    const c = M.nuevo('ULTIMO DIA');
    M.gestionar(c, idA, '2026-11-30 23:00:00', 'No contesta');
    assert.deepEqual([M.leer('ULTIMO DIA', '2026-11'), M.leer('ULTIMO DIA', '2026-12')], [[1, 0, 'No contesta 1'], NADA]);
    M.regresar(c, '2026-11-30 23:30:00');
    assert.deepEqual(M.leer('ULTIMO DIA', '2026-11'), NADA, 'a las 11:30 p. m. noviembre sigue en curso');
    reloj('2026-12-01 00:00:00'); assert.deepEqual(M.leer('ULTIMO DIA', '2026-11'), [1, 0, 'No contesta 1'], 'a medianoche de Colombia ya está cerrado');
    M.gestionar(c, idA, '2026-12-01 00:10:00', ef, 1);
    assert.deepEqual([M.leer('ULTIMO DIA', '2026-11'), M.leer('ULTIMO DIA', '2026-12')], [[1, 0, 'No contesta 1'], [1, 1, ef + ' 1']]);
  });

  test(`${M.nombre}: varios meses juntos son la suma de sus meses, y leer no escribe nada`, () => {
    const c = M.nuevo('VARIOS'), d = M.nuevo('VARIOS');
    M.gestionar(c, idA, '2026-10-08 09:00:00', 'No contesta'); M.regresar(c, '2026-10-09 09:00:00');
    M.gestionar(c, idA, '2026-11-09 09:00:00', ef, 3); M.regresar(c, '2026-11-10 09:00:00');
    M.gestionar(c, idB, '2026-12-09 09:00:00', 'No contesta');
    M.gestionar(d, idB, '2026-12-10 09:00:00', ef, 1);
    reloj('2026-12-22 16:00:00');
    const antes = M.foto(), meses = ['2026-10', '2026-11', '2026-12'].map((m) => M.leer('VARIOS', m));
    assert.deepEqual(meses, [[1, 0, 'No contesta 1'], [1, 3, ef + ' 1'], [2, 1, dos(ef + ' 1', 'No contesta 1')]]);
    assert.deepEqual(M.leer('VARIOS', ''), [4, 4, dos(ef + ' 2', 'No contesta 2')], 'un caso con gestión en tres meses cuenta una vez en cada uno');
    assert.deepEqual(M.foto(), antes);
  });
}

test('STA: un caso retirado sale también de los meses cerrados, como siempre; si se devuelve, vuelve igual', () => {
  const c = sta.nuevo('RETIRADO');
  sta.gestionar(c, idA, '2026-11-18 09:00:00', 'Agendado', 1); sta.regresar(c, '2026-11-19 09:00:00');
  sta.gestionar(c, idA, '2026-12-04 09:00:00', 'No contesta');
  const antes = ['2026-11', '2026-12'].map((m) => sta.leer('RETIRADO', m));
  assert.deepEqual(antes, [[1, 1, 'Agendado 1'], [1, 0, 'No contesta 1']]);
  const r = STA.retirar(db, { archivo: 'x.xlsx', numeros: [c], motivo: 'Prueba', por: 'prueba', dryRun: false });
  assert.equal(r.citas, 1, 'la revisión dice las citas que salen de las gráficas');
  assert.deepEqual(['2026-11', '2026-12', ''].map((m) => sta.leer('RETIRADO', m)), [NADA, NADA, NADA]);
  STA.devolverRetiro(db, { retiroId: r.retiroId, por: 'prueba' });
  assert.deepEqual(['2026-11', '2026-12'].map((m) => sta.leer('RETIRADO', m)), antes);
});

test('STA: el Excel histórico cuenta una por mes, también si el caso sigue disponible; sin codificación no es una gestión', () => {
  reloj('2026-11-10 08:00:00');
  const fila = (num, tipi, fecha) => ({ 'Numero Autorizacion': num, Entidad: 'HISTORICO', Servicio: 'S', Estado: 'En proceso', codificacion: tipi, fechaGestion: fecha, asesor: 'Asesora Inventada A', observacion: 'x' });
  STA.cargarHistorico(db, { archivo: 'h.xlsx', por: 'prueba', filas: [fila('HIS-1', 'No contesta', '2026-10-15'), fila('HIS-2', 'Agendado', '2026-11-03'), fila('HIS-3', '', '2026-10-16')] });
  assert.deepEqual(['2026-10', '2026-11'].map((m) => sta.leer('HISTORICO', m)), [[1, 0, 'No contesta 1'], [1, 1, 'Agendado 1']], 'noviembre en curso y el caso disponible');
  sta.gestionar('HIS-2', idB, '2026-11-20 09:00:00', 'No contesta');
  assert.deepEqual(sta.leer('HISTORICO', '2026-11'), [1, 0, 'No contesta 1'], 'mismo mes: la última, no las dos');
  sta.regresar('HIS-2', '2026-11-21 09:00:00');
  reloj('2026-12-01 08:00:00');
  assert.deepEqual(['2026-10', '2026-11'].map((m) => sta.leer('HISTORICO', m)), [[1, 0, 'No contesta 1'], [1, 0, 'No contesta 1']]);
});

test('la misma cifra en todas las pantallas de la STA: tablero nuevo, tablero de siempre, supervisor, asesoras, resumen y «Ver gestiones»', async () => {
  reloj('2026-12-22 16:00:00');
  const S = L.onStaPreparar(STA.estadoCliente(db)), meses = L.onStaMeses(S);
  assert.deepEqual(meses, ['2026-12', '2026-11', '2026-10']);
  const { montar } = require('./sta-app-dom');
  const [sup, a, b] = await Promise.all(['mes_sup', 'mes_a', 'mes_b'].map(async (u) => { const x = montar(await tokenFor(u, 'Clave#2026x')); await x.inst.iniciar(); return x; }));
  const total = { gestiones: 0, citas: 0 };
  for (const m of meses.concat('')) {
    const [desde, hasta] = L.onStaRangoMes(m), f = { desde, hasta }, r = L.onStaResumen(S, f), l = sup.app.gestFiltradas('', desde, hasta);
    assert.deepEqual([l.length, l.reduce((t, c) => t + (c._citas || 0), 0)], [r.gestiones, r.citas], 'supervisor ' + m);
    // Cada desglose suma la tarjeta: día, mes, codificación, servicio, entidad y asesora.
    const suma = (x, k) => x.reduce((t, o) => t + o[k], 0);
    for (const porMes of [false, true]) { const s = L.onStaSerie(S, f, porMes); assert.deepEqual([suma(s, 'n'), suma(s, 'citas')], [r.gestiones, r.citas], 'serie ' + m); }
    assert.equal(suma(L.onStaCodificacion(S, f).filas, 'n'), r.gestiones);
    for (const k of ['ent', 'serv']) assert.equal(suma(L.onStaPor(S, f, k), 'n'), r.gestiones, k + ' ' + m);
    const ases = L.onStaAsesores(S, f);
    assert.deepEqual([suma(ases, 'gestiones'), suma(ases, 'citas')], [r.gestiones, r.citas], 'asesoras ' + m);
    // «Gestionados» de cada asesora: lo que hizo, aunque el caso ya no sea suyo.
    for (const [x, nombre] of [[a, 'Asesora Inventada A'], [b, 'Asesora Inventada B']]) {
      x.app.pintarGestionados(); x.$('agGestMes').value = m; x.app.pintarGestionados();
      assert.equal(x.$('cntGest').textContent, (ases.find((o) => o.nombre === nombre) || { gestiones: 0 }).gestiones, nombre + ' ' + m);
    }
    // «Ver gestiones»: el historial completo de cada caso, y marcadas solo las que suman.
    for (const c of L.onStaCodificacion(S, f).filas) for (const s of c.servicios) {
      const v = STA.casosDeCodificacion(db, { codificacion: c.nombre, servicio: s.nombre, desde, hasta });
      assert.deepEqual([v.gestiones, v.lista.flatMap((x) => x.gestiones).filter((g) => g.suma).length], [s.n, s.n], [m, c.nombre, s.nombre].join(' '));
    }
    if (m) { total.gestiones += r.gestiones; total.citas += r.citas; } else assert.deepEqual([r.gestiones, r.citas], [total.gestiones, total.citas], 'todos = la suma de los meses');
  }
  const R = STA.resumen(db);
  assert.deepEqual([R.gestionados + R.gestionesHistorico, R.citas], [total.gestiones, total.citas]);
  assert.equal(STA.casosDeCodificacion(db, { codificacion: 'Agendado', servicio: S.casos.find((c) => c.ent === 'MISMO MES').serv, entidad: 'MISMO MES' }).lista[0].gestiones.length, 2, 'la que no suma también se ve');
});

test('Inasistencia y 3P: supervisor, asesoras y totales del cliente dan lo mismo; a la asesora no le llegan datos de quien ya no es su paciente', async () => {
  reloj('2026-12-22 16:00:00');
  const { montar } = require('./inaord-app-dom');
  const token = Object.fromEntries(await Promise.all(['sup', 'a', 'b'].map(async (u) => [u, await tokenFor('mes_' + u, 'Clave#2026x')])));
  for (const M of MODULOS.slice(1)) {
    const [sup, a, b] = await Promise.all(['sup', 'a', 'b'].map(async (u) => { const x = montar(token[u], M.mod); await x.inst.iniciar(); return x; }));
    for (const m of ['2026-10', '2026-11', '2026-12', '']) {
      const [desde, hasta] = L.onStaRangoMes(m), v = INA.totales(db, M.mod, { desde, hasta }), l = sup.app.gestFiltradas('', desde, hasta);
      assert.deepEqual([l.length, l.reduce((t, c) => t + (c._citas || 0), 0)], [v.resumen.gestiones, v.resumen.agendas], M.nombre + ' ' + m);
      const deEllas = [a, b].map((x) => x.app.misGestiones().filter((c) => c._fg.startsWith(m)).length);
      assert.equal(deEllas[0] + deEllas[1], v.resumen.gestiones, 'las dos asesoras ' + m);
      assert.deepEqual(deEllas, [idA, idB].map((id) => l.filter((c) => c._agente === String(id)).length));
    }
    assert.deepEqual(INA.totales(db, M.mod, {}).meses.map((x) => x.mes), ['2026-12', '2026-11', '2026-10']);
    const h = INA.estadoAsesora(db, M.mod, idA).histCuenta;
    assert.ok(h.length); for (const g of h) assert.deepEqual(Object.keys(g), ['id', 'tipi', 'fg', 'citas']);
  }
});

test('al empezar otro mes, la app vuelve a leer todo: cambió qué cuenta, aunque ningún caso haya cambiado', () => {
  reloj('2026-12-31 23:59:00');
  const e = STA.estadoSupervisor(db);
  assert.ok(STA.estadoSupervisorDesde(db, e.rev, e.epoca), 'el mismo mes: solo lo que cambió');
  const i = INA.estadoSupervisor(db, 'ina');
  assert.equal(INA.estadoSupervisor(db, 'ina', { desde: i.rev, epoca: i.epoca }).parcial, true);
  const totales = INA.totales(db, 'ina', { desde: '2026-12-01', hasta: '2026-12-31' }).resumen.gestiones;
  reloj('2027-01-01 00:01:00');
  assert.equal(STA.estadoSupervisorDesde(db, e.rev, e.epoca), null);
  assert.equal(INA.estadoSupervisor(db, 'ina', { desde: i.rev, epoca: i.epoca }).parcial, undefined);
  assert.equal(INA.totales(db, 'ina', { desde: '2026-12-01', hasta: '2026-12-31' }).resumen.gestiones, totales + 1, 'el que se regresó en diciembre');
});

test('la regla sola: empates, fechas vacías y gestiones más nuevas que hoy', () => {
  const g = (fg, mas) => Object.assign({ tipi: 'x', fg }, mas), que = (prev, actual) => marcar(prev, actual, '2026-12-22 10:00:00').map((p) => !!p.cuenta);
  assert.deepEqual(que(null, ''), []);
  assert.deepEqual(que([g('2026-11-05 08:00:00', { cuenta: true }), g('2026-11-05 08:00:00'), g(''), null], ''), [false, true, false], 'si empatan, la que se guardó después');
  assert.deepEqual(que([g('2026-11-09 08:00:00'), g('2026-11-02 08:00:00')], ''), [true, false], 'manda la fecha, no el orden');
  assert.deepEqual(que([g('2026-12-01 08:00:00', { cuenta: true })], '2026-12-05 09:00:00'), [false], 'ese mes ya lo cuenta la actual');
  assert.deepEqual(que([g('2027-01-02 00:00:00', { cuenta: true, historico: true }), g('2027-01-03 00:00:00')], ''), [true, false]);
});

test('una asesora que ya no tiene cuenta: su gestión sale con el nombre que quedó en el historial, y la tabla por asesora suma la tarjeta', () => {
  const idC = crear('mes_c', 'Asesora Inventada C', 'ASESOR', {}, 'ORLANT'), num = sta.nuevo('SIN CUENTA');
  sta.gestionar(num, idC, '2026-10-07 09:00:00', 'No contesta', 0); sta.regresar(num, '2026-10-08 09:00:00');
  sta.gestionar(num, idA, '2026-11-10 09:00:00', 'Agendado', 1);
  db.prepare('DELETE FROM users WHERE id = ?').run(idC);
  for (const estado of [STA.estadoCliente(db), STA.estadoSupervisor(db)]) {
    const S = L.onStaPreparar(estado), f = { ent: 'SIN CUENTA' };
    assert.deepEqual(L.onStaAsesores(S, f).map((x) => [x.nombre, x.gestiones, x.citas]), [['Asesora Inventada A', 1, 1], ['Asesora Inventada C', 1, 0]]);
    assert.equal(L.onStaResumen(S, f).gestiones, 2);
    assert.deepEqual(estado.agentes.filter((a) => a.id === idC).map((a) => a.activo), [false], 'no se le puede asignar nada');
  }
});
