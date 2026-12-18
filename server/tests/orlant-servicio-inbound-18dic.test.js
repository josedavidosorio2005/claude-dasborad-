// orlant-servicio-inbound-18dic.test.js — «Servicio Inbound» del ORLANT nuevo (pedido del usuario, 18/12/2026, para el
// 21/12; docs/plan-orlant-servicio-inbound.md):
//  - recontacto en 24 h desde el mismo cdr_1 del ORLANT real (autorización escrita): el teléfono se usa SOLO en memoria y en
//    la base quedan SOLO conteos por día; ni el número, ni una huella, ni en el Historial ni en la consola;
//  - sale en el tablero solo con la bandera del servidor (BANDERAS.recontacto); apagada, «Pendiente»;
//  - informativo, transferencias y mal enrutadas, aproximados con la tipificación; la contención del IVR, «Pendiente».
// Wolkvox FALSO, teléfonos y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const R = require('../wolkvox-recontacto');
const ONS = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(global, { ON_CE: L.ON_CE, onFmtP: L.onFmtP, onFmtN: L.onFmtN, onServicioInbound: L.onServicioInbound, onRecontacto: L.onRecontacto, ON_SI_MAL_ENRUTADA: L.ON_SI_MAL_ENRUTADA, ON_SI_TRANSFERENCIA: L.ON_SI_TRANSFERENCIA });
const ON = require('../../public/js/orlant-nuevo.js');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-SI18-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsosi18', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'cdr' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
auto.asegurarTablas(db);

// Teléfonos INVENTADOS (no existen): A vuelve a llamar, B no, y una llamada sin teléfono.
const TEL_A = '3009871201', TEL_B = '3009871202', TEL_C = '3009871203';
const TELS = [TEL_A, TEL_B, TEL_C];
const cdr = (extra) => ({ agent_id: '1001', agent_name: 'ASESORA INVENTADA SI18', description_cod_act: 'INFORMACION_GENERAL_', skill_name: 'CALL INBOUND ORLANT 3P', skill_id: '7', telephone: TEL_A, type_interaction: 'inbound', date: '2026-11-03 10:00:00', time_min: 1, time_seg: 60, cod_act: '1', hang_up: 'agent', ...extra });
const DIAS = {
  '2026-11-03': [
    cdr({ date: '2026-11-03 10:00:00' }),
    cdr({ date: '2026-11-03 15:00:00', skill_name: 'CALL INBOUND ORLANT GENERAL', telephone: '+57 ' + TEL_A }), // recontacto (mismo número, otra línea)
    cdr({ date: '2026-11-03 11:00:00', telephone: TEL_B, description_cod_act: 'TRANSFERENCIA_AGENTE' }),
    cdr({ date: '2026-11-03 12:00:00', telephone: '' }), // sin teléfono
    cdr({ date: '2026-11-03 16:00:00', type_interaction: 'outbound_ma', skill_name: '', skill_id: '0' }), // salida: no cuenta
    cdr({ date: '2026-11-03 17:00:00', telephone: TEL_C, skill_name: 'OTRA SKILL INVENTADA' }), // no es de entrada de Edwin
  ],
  '2026-11-04': [
    cdr({ date: '2026-11-04 09:00:00' }), // 18 h después de las 15:00 del 03: recontacto (el 03 está en la descarga)
    cdr({ date: '2026-11-04 12:00:00', telephone: TEL_B }), // 25 h después: no
  ],
  '2026-11-05': [cdr({ date: '2026-11-05 12:00:00' })], // 27 h después: no
};
function falso() {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url); const api = u.searchParams.get('api'); const dia = u.searchParams.get('date_ini').slice(0, 8);
    const d = dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8);
    f.apis.push(api);
    if (api === 'cdr_1') { const data = DIAS[d] || []; return ok({ code: 200, msg: data.length + ' records were found', data }); }
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  return f;
}
// Todo texto de TODAS las tablas y columnas de la base.
function buscarEnLaBase(agujas) {
  const hallados = [];
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const cols = db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map((c) => c.name);
    for (const c of cols) {
      for (const a of agujas) {
        const n = db.prepare('SELECT COUNT(*) n FROM "' + name + '" WHERE CAST("' + c + '" AS TEXT) LIKE ?').get('%' + a + '%').n;
        if (n) hallados.push(name + '.' + c + ' (' + a.slice(0, 4) + '…)');
      }
    }
  }
  return hallados;
}

test('conteo en memoria: mismo número en ≤ 24 h, entre líneas y días; sin la salida, sin otras skills, sin teléfono aparte', () => {
  const todas = [].concat(DIAS['2026-11-03'], DIAS['2026-11-04'], DIAS['2026-11-05']);
  const m = R.contar(todas, ['2026-11-03', '2026-11-04', '2026-11-05'], D.DESTINOS.orlant_real.skillFlujo);
  assert.deepEqual(Object.fromEntries(m), {
    '2026-11-03': { llamadas: 3, recontactos: 1, sinTelefono: 1, ventanaCompleta: 0 },
    '2026-11-04': { llamadas: 2, recontactos: 1, sinTelefono: 0, ventanaCompleta: 1 },
    '2026-11-05': { llamadas: 1, recontactos: 0, sinTelefono: 0, ventanaCompleta: 1 },
  });
  // Un solo día (la corrida de las 7:00): no ve el día anterior y lo dice.
  const uno = R.contar(DIAS['2026-11-04'], ['2026-11-04'], D.DESTINOS.orlant_real.skillFlujo);
  assert.deepEqual(uno.get('2026-11-04'), { llamadas: 2, recontactos: 0, sinTelefono: 0, ventanaCompleta: 0 });
  // Lo que devuelve no tiene números: solo conteos.
  assert.doesNotMatch(JSON.stringify([...m]), /\d{7,}/);
});

test('solo el ORLANT real lo calcula (autorización escrita): ni MOBILIZE, ni Aurora, ni HLM, ni las réplicas', () => {
  const con = Object.keys(D.DESTINOS).filter((k) => D.DESTINOS[k].recontactoCdr);
  assert.deepEqual(con, ['orlant_real']);
  assert.equal(D.DESTINOS.orlant_real.perfilCdr, 'orlant', 'el perfil del CDR sigue sin leer el teléfono para la Tipificación');
});

test('corrida del CDR del ORLANT real: guarda solo conteos y el teléfono no queda en la base, ni en el Historial ni en la consola', async () => {
  R.crearTabla(db);
  db.prepare("DELETE FROM wolkvox_recontacto_diario WHERE campana = 'ORLANT'").run();
  const f = falso(), eventos = [], consola = [];
  const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(orig)) console[k] = (...a) => { consola.push(a.map(String).join(' ')); };
  let r;
  try {
    r = await auto.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-12-01T15:00:00Z'), fetchImpl: f.fetch, dormir: async () => {}, destino: 'orlant_real', mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-05', modulo: 'cdr',
      leerInterruptor: async () => true, leerValor: async () => 'cdr', logEvent: (...a) => eventos.push(JSON.stringify(a)) });
  } finally { Object.assign(console, orig); }
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(f.apis, ['cdr_1', 'cdr_1', 'cdr_1'], 'sin consultas nuevas: el mismo cdr_1, un día por consulta');
  const filas = db.prepare("SELECT fecha, llamadas, recontactos, sinTelefono, ventanaCompleta FROM wolkvox_recontacto_diario WHERE campana = 'ORLANT' ORDER BY fecha").all();
  assert.deepEqual(filas.map((x) => [x.fecha, x.llamadas, x.recontactos, x.sinTelefono, x.ventanaCompleta]), [
    ['2026-11-03', 3, 1, 1, 0], ['2026-11-04', 2, 1, 0, 1], ['2026-11-05', 1, 0, 0, 1]]);
  assert.ok(r.detalle.includes('recontacto en 24 h, 3 días (6 llamadas de entrada con teléfono, 2 recontactos; solo conteos)'), r.detalle);
  // El número, sus últimos 7 dígitos y su huella sha256 no están en NINGUNA tabla ni columna.
  const agujas = [];
  for (const t of TELS) {
    agujas.push(t, t.slice(-7));
    for (const v of [t, '57' + t, '+57 ' + t]) agujas.push(crypto.createHash('sha256').update(v).digest('hex'), crypto.createHash('sha256').update(v).digest('base64').slice(0, 20));
  }
  assert.deepEqual(buscarEnLaBase(agujas), [], 'ningún teléfono ni huella en la base');
  const tabla = db.prepare('SELECT name FROM pragma_table_info(?)').all('wolkvox_recontacto_diario').map((c) => c.name);
  assert.deepEqual(tabla, ['campana', 'fecha', 'llamadas', 'recontactos', 'sinTelefono', 'ventanaCompleta', 'actualizadoEn'], 'solo columnas de conteo');
  const textos = eventos.concat(consola, [r.detalle]).join('\n');
  for (const a of agujas) assert.ok(!textos.includes(a), 'ni en el Historial, ni en la consola, ni en el resumen');
  // La Tipificación del ORLANT sigue igual (sin teléfono): 6 de entrada de Edwin + 1 de salida + 1 de otra skill.
  assert.ok(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND substr(fecha,1,10) BETWEEN '2026-11-03' AND '2026-11-05'").get().n >= 7);
});

test('la bandera: apagada, el tablero no recibe el recontacto; encendida, recibe solo los conteos por día', () => {
  assert.equal(ONS.BANDERAS.recontacto, false, 'arranca apagada hasta que Jhojan lo defina');
  assert.ok(!('rec' in ONS.datos(db, null, 'ORLANT')));
  ONS.BANDERAS.recontacto = true;
  try {
    const rec = ONS.datos(db, null, 'ORLANT').rec;
    assert.deepEqual(rec.filter((x) => x[0] >= '2026-11-03' && x[0] <= '2026-11-05'), [['2026-11-03', 3, 1, 0], ['2026-11-04', 2, 1, 1], ['2026-11-05', 1, 0, 1]]);
  } finally { ONS.BANDERAS.recontacto = false; }
});

const F = { lineas: ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL'], anio: '2026', meses: [], dia: '', desde: '', hasta: '' };
const MOT = [
  ['CALL INBOUND ORLANT 3P', '2026-11-03', 'INFORMACION_3P', 20, 0, 0],
  ['CALL INBOUND ORLANT 3P', '2026-11-03', 'INFORMACION_GENERAL_', 5, 0, 0],
  ['CALL INBOUND ORLANT GENERAL', '2026-11-04', 'TRANSFERENCIA_AGENTE', 10, 0, 0],
  ['CALL INBOUND ORLANT GENERAL', '2026-11-04', 'TELEFONO_EQUIVOCADO', 3, 0, 0],
  ['CALL INBOUND ORLANT GENERAL', '2026-11-04', 'LLAMADA_MUDA', 2, 0, 0],
  ['CALL INBOUND ORLANT 3P', '2026-11-05', 'AGENDADA_InConexion', 60, 0, 0],
  ['REGIMEN ESPECIALES', '2026-11-05', 'INFORMACION_EPS', 99, 0, 0], // línea no elegida: no entra
];

test('aproximados: informativo, transferencias y mal enrutadas sobre los contactos de entrada tipificados, con línea y fechas', () => {
  const s = L.onServicioInbound(MOT, F, F.lineas);
  assert.deepEqual([s.total, s.info, s.transf, s.mal], [100, 25, 10, 5]);
  assert.deepEqual([s.pInfo, s.pTransf, s.pMal], [25, 10, 5]);
  assert.equal(L.onServicioInbound(MOT, Object.assign({}, F, { desde: '2026-11-04', hasta: '2026-11-04' }), F.lineas).total, 15);
  assert.equal(L.onServicioInbound([], F, F.lineas).pInfo, null, 'sin datos: sin porcentaje');
  const rec = L.onRecontacto([['2026-11-03', 3, 1, 0], ['2026-11-04', 2, 1, 1], ['2026-12-01', 10, 5, 1]], Object.assign({}, F, { meses: ['2026-11'] }));
  assert.deepEqual([rec.llamadas, rec.recontactos, rec.pct, rec.incompletos], [5, 2, 40, 1]);
  assert.equal(L.onRecontacto([], F), null);
});

test('pantalla: «Servicio Inbound» después de Tráfico Inbound; aproximados con su etiqueta y «Pendiente» sin la bandera', () => {
  assert.deepEqual(ON.ON_SECCIONES.slice(0, 3).map((x) => [x.key, x.label]), [['inbound', 'Tráfico Inbound'], ['servicio', 'Servicio Inbound'], ['outbound', 'Tráfico Outbound']]);
  const sin = ON.onServicioKpis({ mot: MOT, motw: [] }, F, false);
  for (const t of ['Volumen informativo', 'Transferencias', 'Mal enrutadas', 'Contención del IVR', 'Recontacto en 24 h']) assert.ok(sin.includes(t), t);
  assert.equal((sin.match(/\(aprox\.\)/g) || []).length, 3, 'los tres aproximados llevan la etiqueta');
  assert.equal((sin.match(/>Pendiente</g) || []).length, 2, 'contención y recontacto, pendientes');
  assert.ok(sin.includes('25,0 %') && sin.includes('10,0 %') && sin.includes('5,0 %'));
  const con = ON.onServicioKpis({ mot: MOT, motw: [], rec: [['2026-11-03', 3, 1, 0], ['2026-11-04', 2, 1, 1]] }, F, false);
  assert.equal((con.match(/>Pendiente</g) || []).length, 1, 'con la bandera (datos.rec), el recontacto ya sale');
  assert.ok(con.includes('40,0 %') && con.includes('1 día sin las 24 h anteriores'));
  const wa = ON.onServicioKpis({ mot: [], motw: [['WHATSAPP 3P', '2026-11-03', 'INFORMACION_3P', 4, 0, 0], ['WHATSAPP 3P', '2026-11-03', 'CITA', 4, 0, 0]] }, { lineas: ['WHATSAPP 3P'], anio: '2026', meses: [], dia: '', desde: '', hasta: '' }, true);
  assert.ok(wa.includes('50,0 %') && wa.includes('chats de entrada'));
  assert.ok(!/telephone|teléfono del cliente/i.test(sin + con + wa));
});
