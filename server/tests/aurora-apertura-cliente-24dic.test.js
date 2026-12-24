// aurora-apertura-cliente-24dic.test.js — Clínica Aurora al estilo del ORLANT nuevo, lista para abrirse a la clínica (pedido del usuario, 24/12/2026,
// docs/plan-aurora-nuevo.md § 6). NO se abre: `soloAdmin` sigue en true y todos los demás roles reciben 403. Aquí la ficha se abre solo dentro de la
// prueba, para comprobar qué recibirían ese día la cuenta del cliente y el rol Calidad: lo mismo que hoy en su tablero de siempre. Los nombres
// INVENTADOS llevan una marca (OCULTA, RESERVADA) que se busca en TODA la respuesta de cada ruta que pide la pantalla.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
// Las rutas toman `CAMPANAS` al cargarse: se les da una copia con la ficha de Aurora que esta prueba puede abrir y volver a cerrar.
const AUR = 'CLINICA AURORA', TC = require('../tablero-campanas'), REAL = TC.CAMPANAS, F = { ...REAL[AUR] };
TC.CAMPANAS = { ...REAL, [AUR]: F };
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
after(cleanup);

const Q = '?campana=' + encodeURIComponent(AUR), CLAVE = 'ClavePrueba1234', MARCA = /OCULTA|RESERVADA|3009998877/i;
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8').replace(/\r\n/g, '\n');
const plano = (x) => JSON.parse(JSON.stringify(x)), nada = () => {};
const pedir = (u, tk) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + tk });
const get = async (u, tk) => { const r = await pedir(u, tk); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body).slice(0, 200)); return r.body; };
const abierto = (hacer) => async () => { F.soloAdmin = false; try { await hacer(); } finally { F.soloAdmin = REAL[AUR].soloAdmin; } };
const TK = {};

async function cuenta(rol, perms) {
  const user = 'ap24_' + Math.random().toString(36).slice(2, 9);
  const r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + TK.admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, rol + ' ' + JSON.stringify(r.body));
  return tokenFor(user, CLAVE);
}

before(async () => {
  TK.admin = await tokenFor('admin', MASTER_PASSWORD);
  const marcada = { ClientesDash: true, Calidad: true, ['cliente_' + AUR]: true, ['campana_' + AUR]: true };
  TK.cliente = await cuenta('CLIENTES_DASH', { ClientesDash: true, ['cliente_' + AUR]: true });
  TK.calidad = await cuenta('CALIDAD', { Calidad: true, ['campana_' + AUR]: true });
  TK.supervisor = await cuenta('SUPERVISOR', { ...marcada, ['supervisa_' + AUR]: true });
  for (const rol of ['GERENCIA', 'REPORTES', 'SISTEMAS', 'AUX_ADMIN']) TK[rol.toLowerCase()] = await cuenta(rol, marcada);
  TK.otroCliente = await cuenta('CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  TK.otraCalidad = await cuenta('CALIDAD', { Calidad: true, campana_ORLANT: true });

  const ASESORAS = ['ZULMA OCULTA', 'ALBA OCULTA', 'MARTA OCULTA'];
  const LL = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,'LINEA DE ENTRADA',50,40,'RESERVADA.xlsx','Cargadora RESERVADA','x')");
  const WA = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES (?,'Whatsapp',?,?,30,25,'x')");
  const TI = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,'4009','x')");
  const AG = db.prepare("INSERT INTO agendas_usuaria (campana, mes, fechaCita, fechaSolicitud, sede, usuario, canal, tipoCita, tipoPaciente, rol, especialidad, entidad, prof, base, n, cargadoPorNombre, createdAt) VALUES (?,?,?,?,'SEDE','AGENDADORA VISIBLE','C','T','P','confirma','ESP','ENT','PROF','citas',3,'Cargadora RESERVADA','x')");
  const IN = db.prepare("INSERT INTO aurora_inasistencia (campana, mes, especialidad, total, noAsistio, cargadoPorNombre, createdAt) VALUES (?,?,'ESP',20,4,'Cargadora RESERVADA','x')");
  const EN = db.prepare("INSERT INTO aurora_encuestas (campana, mes, fecha, entidad, n, cargadoPorNombre, createdAt) VALUES (?,?,?,'ENT',7,'Cargadora RESERVADA','x')");
  const ER = db.prepare("INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn, editadoPorNombre, editadoEn) VALUES (?,?,?,2,'Lo que el cliente sí lee','Supervisora RESERVADA','01/12/2026 10:00:00','Supervisora RESERVADA','02/12/2026 10:00:00')");
  const PL = db.prepare("INSERT INTO errores_plan_accion (campana, mes, texto, actualizadoPorNombre, actualizadoEn) VALUES (?,?,'Plan inventado','Autora RESERVADA','02/12/2026 10:00:00')");
  const LF = db.prepare("INSERT INTO aurora_li_flujo (campana, mes, fecha, skill, total, contestadas, abandonadas, cargadoPorNombre, createdAt) VALUES (?,?,?,'4166',9,8,1,'Cargadora RESERVADA','x')");
  const ITEMS = [{ n: 1, cat: 'Saludo', label: 'Saluda', weight: 50, critico: false }, { n: 2, cat: 'Datos', label: 'Valida los datos', weight: 50, critico: true }];
  const pl = Number(db.prepare("INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt) VALUES (?, 'Plantilla inventada', 0, 'standard', ?, 1, 'x')").run(AUR, JSON.stringify(ITEMS)).lastInsertRowid);
  const MO = db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, observaciones, createdAt, plantillaId, extras) VALUES (?,?,?,?,'LLAMADA',?,'3009998877','COD','Evaluadora RESERVADA',?,?,?,'Nota RESERVADA','x',?,?)");
  ['2026-11', '2026-12'].forEach((mes, j) => {
    LL.run(AUR, mes + '-03'); WA.run(AUR, mes + '-03', mes + '-03'); IN.run(AUR, mes); EN.run(AUR, mes, mes + '-03'); PL.run(AUR, mes); LF.run(AUR, mes, mes + '-03'); AG.run(AUR, mes, mes + '-03', mes + '-01');
    ASESORAS.forEach((a, k) => {
      for (let n = 0; n <= k; n++) { TI.run(AUR, 'LLAMADAS', a, mes + '-0' + (n + 1), 'MOTIVO_' + n, 'LINEA DE ENTRADA', 'inbound'); TI.run(AUR, 'WHATSAPP', a, mes + '-0' + (n + 1), 'MOTIVO_' + n, 'Whatsapp', 'inbound'); }
      ER.run(AUR, mes, a);
      for (const t of ['aurora_li_cdr', 'aurora_li_whatsapp']) db.prepare('INSERT INTO ' + t + " (campana, mes, agente, skill, tipo, tipificacion, n, cargadoPorNombre, createdAt) VALUES (?,?,?,'4166','entrada','MOTIVO',?,'Cargadora RESERVADA','x')").run(AUR, mes, a, k + 1);
      const mal = (j + k) % 2 === 0;
      MO.run(AUR, a, mes + '-0' + (k + 1), mes, 'LL-' + j + k, JSON.stringify({ 1: 'SI', 2: mal ? 'NO' : 'SI' }), mal ? 50 : 100, mal ? 1 : 0, pl, JSON.stringify({ motivo: 'Motivo RESERVADA', idAgente: 'RESERVADA-7', cedula: 'RESERVADA-1', tipoLlamada: 'Entrada' }));
    });
  });
});

// La página, sin navegador: los archivos del tablero nuevo de Clínica Aurora con las cuentas de siempre.
function pagina() {
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', value: '', clientWidth: 1100, dataset: {}, isConnected: true, style: {}, classList: { toggle(c, si) { this[c] = !!si; }, add: nada, remove: nada, contains: () => false }, setAttribute: nada, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null, open: true, focus: nada });
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const w = { console, setTimeout, clearTimeout, URLSearchParams, module: undefined, innerWidth: 1440, esc: e, escArg: (s) => "'" + e(s) + "'", apiRequest: nada, currentUser: { rol: 'CLIENTES_DASH' }, LISTAS_REGISTRO: { asesorVisibleCliente: [] }, CG: '#0a0', CO: '#a60', CR: '#a00', _gdUmbralPara: () => null, _errDatos: {}, _errEstado: {},
    document: { getElementById: el, addEventListener: nada, querySelectorAll: () => [], querySelector: () => null }, _caPill: (c) => c.t, _caPct: (n) => n + '%', _caTieneNo: (m) => Object.values(m.answers || {}).includes('NO') };
  w.window = w; vm.createContext(w);
  for (const f of ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'texto-formato-logic.js', 'trafico-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'agendas-usuaria-logic.js', 'aurora-bases-logic.js', 'lineas-internas-logic.js', 'tipificacion-logic.js', 'total-trafico.js',
    'calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js', 'aurora-bases.js', 'calidad-panel.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js', 'orlant-nuevo-aurora-gestion.js',
    'orlant-nuevo-comun.js', 'orlant-nuevo.js']) vm.runInContext(leer(f), w, { filename: f });
  w.onUsarCampana(AUR);
  return { w, el };
}
const N = pagina();
const estado = (tipo, filas) => Object.assign({ tipo, filas, f: N.w._oaFiltro() }, N.w.OA_TIPOS[tipo].estado());
// Todo lo que pide la pantalla nueva, sección por sección, con las direcciones que arma ella misma.
async function todo(tk) {
  const FN = N.w.onFicha(), r = {}, uno = async (u) => (r[u] = await get(u, tk));
  await uno('/dashboard/ultima-actualizacion' + Q);
  for (const k of FN.secciones) {
    if (k === 'inbound' || k === 'outbound') await uno(FN.ruta + '/datos');
    else if (k === 'calidad') await uno(FN.ruta + '/calidad');
    else {
      const T = N.w.OA_TIPOS[k], pedidas = []; N.w.apiRequest = (m, u) => { assert.equal(m, 'GET'); pedidas.push(u); return Promise.resolve({ filas: [], meses: [] }); };
      if (T.pedir) await T.pedir(AUR); else pedidas.push(N.w.ON_PROPIAS[k].ruta + Q);
      for (const u of pedidas) await uno(u);
      if (k === 'tipif') { // las cifras de cada canal; también con un asesor escrito a mano en la dirección
        const op = Object.fromEntries(N.w.OA_TIP.map((t) => [t.canal, r[N.w.ON_PROPIAS.tipif.ruta + '/opciones' + Q + '&canal=' + t.canal]])), s = estado('tipif', { op });
        for (const t of N.w.OA_TIP) for (const agente of ['', 'ZULMA OCULTA']) { s.c[t.canal].agente = agente; await uno(N.w.oaTipUrl(s, t)); }
      }
    }
  }
  return r;
}

test('sigue en piloto: solo el administrador; a los demás roles, 403 en sus rutas y sin botón, aunque tengan la campaña marcada', async () => {
  assert.equal(REAL[AUR].soloAdmin, true, 'la ficha del servidor'); assert.equal(N.w.ON_CAMPANAS[AUR].soloAdmin, true, 'la del navegador'); assert.equal(F.soloAdmin, true);
  for (const quien of Object.keys(TK).filter((k) => k !== 'admin')) {
    for (const u of [F.ruta + '/datos', F.ruta + '/calidad']) { const r = await pedir(u, TK[quien]); assert.equal(r.status, 403, quien + ' ' + u); assert.doesNotMatch(JSON.stringify(r.body), MARCA); assert.deepEqual(Object.keys(r.body), ['error']); }
    const c = await get('/dashboard/clientes', TK[quien]); assert.deepEqual([c.piloto, c.tableros.includes(AUR)], [[], false], quien);
  }
  const c = await get('/dashboard/clientes', TK.admin); assert.deepEqual([c.piloto.includes(AUR), c.tableros.includes(AUR)], [true, false]);
});

test('el día que se abra, el cliente no recibe ni un nombre: se busca en toda la respuesta de cada ruta de la pantalla', abierto(async () => {
  const cli = await todo(TK.cliente), adm = await todo(TK.admin), urls = Object.keys(cli);
  assert.deepEqual(urls, Object.keys(adm)); assert.ok(urls.length >= 15, urls.join('\n'));
  for (const u of urls) assert.doesNotMatch(JSON.stringify(cli[u]), MARCA, u);
  // La prueba sirve: al administrador esos nombres sí le llegan, en las cuatro secciones que los tienen.
  const con = urls.filter((u) => /OCULTA/.test(JSON.stringify(adm[u])));
  for (const p of [F.ruta + '/calidad', '/calidad/tipificacion/opciones', '/calidad/errores', '/calidad/aurora-li-cdr/datos', '/calidad/aurora-li-whatsapp/datos']) assert.ok(con.some((u) => u.startsWith(p)), p);
  // Un asesor escrito a mano en la dirección no filtra nada: el cliente recibe el total de siempre.
  const tot = (r, ag) => urls.filter((u) => u.includes('/totales') && u.includes('agente=') === ag).map((u) => r[u].porTipo.total);
  assert.deepEqual([tot(cli, false), tot(cli, true)], [[12, 12], [12, 12]]); assert.deepEqual(tot(adm, true), [2, 2]);
  // Lo que hoy sí lee: las cifras, los nombres de Agendas (Fase 317) y las observaciones de Errores (Edwin, 23/12/2026).
  assert.deepEqual(cli[F.ruta + '/datos'], adm[F.ruta + '/datos']); assert.match(JSON.stringify(cli['/calidad/agendas-usuaria/datos' + Q]), /AGENDADORA VISIBLE/);
  const er = cli['/calidad/errores' + Q]; assert.match(JSON.stringify(er), /Lo que el cliente sí lee/); assert.deepEqual([er.puedeEditar, er.puedeBorrar], [false, false]);
  assert.deepEqual(er.porAsesor['2026-12'].map((a) => a.asesor), ['Asesor 1', 'Asesor 2', 'Asesor 3']);
}));

test('Calidad para el cliente: los mismos monitoreos y los mismos «Asesor N» que en su pestaña de siempre, y nada de más', abierto(async () => {
  const siempre = await get('/monitoreos' + Q, TK.cliente), nuevo = await get(F.ruta + '/calidad', TK.cliente);
  assert.equal(nuevo.monitoreos.length, 6); assert.deepEqual(nuevo.monitoreos.map((m) => [m.id, m.asesor, m.puntaje]), siempre.map((m) => [m.id, m.asesor, m.puntaje]));
  assert.deepEqual([nuevo.asesores, nuevo.evaluador, nuevo.propios], [false, false, false]); assert.deepEqual([...new Set(nuevo.monitoreos.map((m) => m.asesor))].sort(), ['Asesor 1', 'Asesor 2', 'Asesor 3']);
  for (const m of nuevo.monitoreos) { const viejo = siempre.find((x) => x.id === m.id); for (const k of Object.keys(m)) assert.ok(k in viejo, 'un dato que hoy no recibe: ' + k); assert.deepEqual(m.extras, { tipoLlamada: 'Entrada' }); }
  assert.deepEqual((await get(F.ruta + '/calidad', TK.admin)).asesores, true);
}));

test('Calidad para el rol Calidad: todos los de la campaña, con nombres, como en el tablero de siempre; las demás secciones, para consultar', abierto(async () => {
  const siempre = await get('/monitoreos' + Q, TK.calidad), nuevo = await get(F.ruta + '/calidad', TK.calidad);
  assert.equal(siempre.length, 6, 'ninguno lo calificó esta cuenta'); assert.deepEqual(nuevo.monitoreos.map((m) => [m.id, m.asesor, m.evaluador, m.observaciones]), siempre.map((m) => [m.id, m.asesor, m.evaluador, m.observaciones]));
  assert.deepEqual([nuevo.propios, nuevo.asesores, nuevo.evaluador], [false, true, true]); assert.doesNotMatch(JSON.stringify(nuevo), /3009998877/, 'el teléfono no viaja en el tablero nuevo');
  const cal = await todo(TK.calidad), sup = await todo(TK.supervisor);
  for (const u of Object.keys(sup).filter((x) => !x.startsWith('/calidad/errores'))) assert.deepEqual(cal[u], sup[u], u);
  const er = cal['/calidad/errores' + Q]; assert.deepEqual([er.puedeEditar, er.puedeBorrar], [false, false]); assert.match(JSON.stringify(er), /ZULMA OCULTA/);
}));

test('el día que se abra entran los mismos que hoy abren el tablero de siempre, y su tarjeta sigue abriendo ese', abierto(async () => {
  for (const quien of Object.keys(TK)) {
    const antes = (await pedir('/dashboard/' + encodeURIComponent(AUR), TK[quien])).status, si = antes === 200;
    for (const u of [F.ruta + '/datos', F.ruta + '/calidad']) assert.equal((await pedir(u, TK[quien])).status, si ? 200 : 403, quien + ' ' + u);
    const c = await get('/dashboard/clientes', TK[quien]); assert.deepEqual([c.piloto.includes(AUR), c.tableros.includes(AUR)], [si, false], quien);
  }
  for (const quien of ['otroCliente', 'otraCalidad']) assert.equal((await pedir(F.ruta + '/datos', TK[quien])).status, 403, quien);
  // El botón sale por lo que dice el servidor, sin mirar el rol: en piloto y ya abierto (con la ficha del navegador también sin `soloAdmin`).
  const FN = N.w.ON_CAMPANAS[AUR];
  for (const piloto of [true, false]) for (const [lista, oculto] of [[[AUR], false], [[], true]]) { FN.soloAdmin = piloto; N.w.TABLEROS_PILOTO = lista; N.w.onPintarBotonNuevo(AUR); assert.equal(N.el('gd-nuevo-btn').classList.hidden, oculto, String(piloto)); }
  FN.soloAdmin = true;
}));

test('la pantalla del cliente no dibuja nada por asesor: ni filtros, ni columnas, ni hojas de Exportar', abierto(async () => {
  const cal = N.w._on.cal, ver = async (tk) => { Object.assign(cal, { datos: await get(F.ruta + '/calidad', tk), plId: null, meses: [], asesores: null, verTodas: true }); return N.w.onCalidadHtml(); };
  const dialogo = (d) => { cal.dlg = d; N.w._onCalPintarDlg(); return N.el('on-cal-dlg-cuerpo').innerHTML; }, hojas = () => plano(N.w.OC_HOJAS.calidad());
  const POR = [/<span>Asesor<\/span>/, /data-on-calas=/, /data-on-accion="cal-resumen"/, /Calificación definitiva por asesor/, /Resultado por asesor/, /on-cal-quienes/, /toca un ítem para ver los asesores/, /data-l="Asesor"/, />Asesor<\/th>/];
  let html = await ver(TK.admin); for (const x of POR) assert.match(html, x); // el administrador, igual que antes
  N.w.currentUser.rol = 'ADMIN'; assert.ok(hojas().some((h) => h.titulo === 'Calidad - Por asesor')); assert.ok('Asesor' in hojas().find((h) => h.titulo === 'Calidad - Llamadas con fallas').filas[0]);
  assert.match(dialogo({ vista: 'detalle', mes: 'all', q: '', exacto: null }), /Buscar asesor[\s\S]*data-l="Asesor"/);

  N.w.currentUser.rol = 'CLIENTES_DASH'; html = await ver(TK.cliente);
  for (const x of POR) assert.doesNotMatch(html, x); assert.doesNotMatch(html, /Asesor \d/, 'tampoco «Asesor 1»');
  for (const x of [/Monitoreos calificados/, /Calificación definitiva por mes/, /Monitoreos por clasificación/, /Ítems más afectados/, /Llamadas con fallas \(3\)/, /data-on-accion="cal-detalle"/, /<span>Mes<\/span>/]) assert.match(html, x);
  const d = dialogo({ vista: 'detalle', mes: 'all', q: '', exacto: null }); assert.doesNotMatch(d, /Asesor/); assert.equal((d.match(/<th scope="col"/g) || []).length, 5); assert.equal((d.match(/<tr><th scope="row">/g) || []).length, 6);
  cal.dlg = null; N.w._onCalAbrir('resumen'); assert.equal(cal.dlg, null, '«Resumen por asesor» no se abre');
  // Manda lo que dijo el servidor, no el rol que tenga el navegador.
  for (const rol of ['CLIENTES_DASH', 'ADMIN']) { N.w.currentUser.rol = rol; assert.ok(hojas().length >= 4); for (const h of hojas()) { assert.doesNotMatch(h.titulo, /asesor/i); assert.doesNotMatch(JSON.stringify(h.filas), /Asesor \d|"Asesor"|Asesores elegidos/); } }

  const op = async (tk) => ({ op: Object.fromEntries(await Promise.all(N.w.OA_TIP.map(async (t) => [t.canal, await get('/calidad/tipificacion/opciones' + Q + '&canal=' + t.canal, tk)]))) });
  const tip = (o) => N.w.oaTipificacionHtml(estado('tipif', o)), agente = /data-oa-tip="(LLAMADAS|WHATSAPP)\|agente"/;
  assert.match(tip(await op(TK.admin)), agente); const t = tip(await op(TK.cliente)); assert.doesNotMatch(t, agente); assert.match(t, /data-oa-tip="LLAMADAS\|skill"/); assert.match(t, /data-oa-tip="WHATSAPP\|sentido"/);
  const li = async (tk) => { const [flujo, cdr, wa] = await Promise.all(['flujo', 'cdr', 'whatsapp'].map((x) => get('/calidad/aurora-li-' + x + '/datos' + Q, tk))); return N.w.oaLineasHtml(estado('lineasint', { flujo: flujo.filas, cdr: cdr.filas, wa: wa.filas })); };
  assert.match(await li(TK.admin), /data-oa-li="cdr\|agente"/); assert.doesNotMatch(await li(TK.cliente), /data-oa-li="\w+\|agente"/);
}));

test('ORLANT nuevo no cambia: su cliente sigue con los nombres y su rol Calidad, solo con lo que calificó; los otros pilotos, la regla de su tablero', () => {
  db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, evaluador, answers, puntaje, createdAt) VALUES ('ORLANT', 'Ana Prueba', '2026-12-03', '2026-12', 'LLAMADA', 'Otra Evaluadora', '{}', 90, 'x')").run();
  const ON = require('../orlant-nuevo'), cli = ON.datosCalidad(db, { rol: 'CLIENTES_DASH' }, 'ORLANT'), cal = ON.datosCalidad(db, { id: 1, rol: 'CALIDAD', nombre: 'X', perms: { campana_ORLANT: true } }, 'ORLANT');
  assert.deepEqual([cli.asesores, cli.monitoreos.map((m) => m.asesor)], [true, ['Ana Prueba']]); assert.deepEqual([cal.propios, cal.monitoreos.length], [true, 0]);
  // Hospital La María oculta los nombres en el padre y vale para sus dos sedes; MOBILIZE se los muestra a su cliente, como hoy.
  for (const [c, ve] of [['HOSPITAL LA MARIA - CASTILLA', false], ['HOSPITAL LA MARIA - SEDE 33', false], ['MOBILIZE', true]]) assert.equal(ON.datosCalidad(db, { rol: 'CLIENTES_DASH' }, c).asesores, ve, c);
  // Las dos reglas, por separado: si la sede dijera que sí, manda el padre; y si el registro dice que no, no van.
  const leer = (c) => db.prepare('SELECT parametros p FROM clientes_registro WHERE nombre = ?').get(c).p, poner = (c, p) => assert.equal(db.prepare('UPDATE clientes_registro SET parametros = ? WHERE nombre = ?').run(p, c).changes, 1, c);
  for (const [c, cambio] of [['HOSPITAL LA MARIA - CASTILLA', { asesorVisibleCliente: true, asesorOcultoCliente: false }], ['MOBILIZE', { asesorVisibleCliente: false }]]) {
    const antes = leer(c); poner(c, JSON.stringify({ ...JSON.parse(antes), ...cambio })); assert.equal(ON.datosCalidad(db, { rol: 'CLIENTES_DASH' }, c).asesores, false, c); poner(c, antes);
  }
});
