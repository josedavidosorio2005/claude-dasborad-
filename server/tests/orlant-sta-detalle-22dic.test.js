// orlant-sta-detalle-22dic.test.js — «Ver gestiones» y «Descripción CUPS» de cada servicio de una codificación, en la sección STA del
// ORLANT nuevo (pedido de Edwin y Jairo, 22/12/2026).
//  - «Ver gestiones»: administrador, Gerencia y supervisor de ORLANT y, desde el 23/12, el cliente (sus reglas y su interruptor, en
//    ver-gestiones-cliente-23dic); lo decide el servidor. Trae los casos que suma el número del servicio, cada uno con su N.º de
//    autorización y TODAS sus gestiones, por páginas y con buscador. Nunca un nombre, documento o teléfono de la base; en la observación,
//    los documentos y teléfonos salen tapados y no se pueden buscar, salvo para quien gestiona;
//  - «Descripción CUPS»: también la ve el cliente. Suma el número del servicio.
// Las dos con los filtros de arriba. Datos INVENTADOS; lo que no debe verse lleva una marca propia (PRIV…).
'use strict';
const { test, before, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
// El reloj, en diciembre de 2026, el mes de los datos: la sección abre en el mes en curso.
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T15:00:00-05:00') });
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { pagina, Nodo } = require('./dom-minimo');
const STA = require('../orlant-sta');
const { taparNumeros } = require('../datos-paciente');
const L = require('../../public/js/orlant-nuevo-sta-logic.js');

const RUTA = '/api/orlant/sta/casos-codificacion', H = (t) => ({ Authorization: 'Bearer ' + t });
const T = {}; let idA, idB;
const pedir = (t, cuerpo) => request(app).post(RUTA).set(t ? H(t) : {}).send(cuerpo);
const ver = async (cuerpo, t) => { const r = await pedir(t || T.sup, cuerpo); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const OBS = 'Contesta la hija, CC 43.567.890, pide que la llamen al 300 123 4567 el 15-10-2026';
const EXTRA = ['Nombre Paciente', 'Documento', 'Telefono'];
const LAB = 'LABORATORIO', MED = 'MEDICINA  ESPECIALIZADA', MALO = '<img src=x onerror=alert(1)>';
let n = 0;
const caso = (serv, ent, cups) => ({ 'Numero Autorizacion': 'PRIVAUT' + (++n), Entidad: ent, Servicio: serv, Estado: 'En proceso', 'Descripcion Cups': cups, 'Fecha Ingreso Sta': '2026-10-01 08:00:' + String(n % 60).padStart(2, '0'), 'Nombre Paciente': 'PRIVNOMBRE', Documento: '43567890', Telefono: '3001234567' });
const codificar = (num, id, tipi, obs, dia, citas) => STA.codificar(db, id, num, { tipi, obs, citas, cuando: tipi === 'Volver a llamar' ? '2099-01-01 08:00:00' : undefined }, new Date(dia + 'T15:00:00Z'));
const asignar = (num, id) => db.prepare("UPDATE sta_casos SET agenteId = ?, estado = 'pendiente' WHERE numero = ?").run(id, num);

before(async () => {
  const crear = (user, nombre, rol, perms, campana) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid);
  crear('det_sup', 'Líder', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('det_supo', 'Líder Otra', 'SUPERVISOR', { campana_MOBILIZE: true, cliente_MOBILIZE: true });
  crear('det_ger', 'Gerencia', 'GERENCIA', { Gerencia: true, cliente_ORLANT: true });
  crear('det_gero', 'Gerencia Otra', 'GERENCIA', { Gerencia: true, cliente_MOBILIZE: true });
  crear('det_cli', 'Cliente', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('det_clio', 'Cliente Otro', 'CLIENTES_DASH', { ClientesDash: true, cliente_MOBILIZE: true });
  crear('det_cal', 'Calidad', 'CALIDAD', { Calidad: true, campana_ORLANT: true });
  crear('det_rep', 'Reportes', 'REPORTES', { Calidad: true, campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('det_a', 'Asesora Uno', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('det_b', 'Asesora Dós', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  for (const u of ['sup', 'supo', 'ger', 'gero', 'cli', 'clio', 'cal', 'rep', 'a', 'b']) T[u] = await tokenFor('det_' + u, 'Clave#2026x');
  T.admin = await tokenFor('admin', MASTER_PASSWORD);
  // 45 de laboratorio sin contestar, cada uno en su día; 4 de medicina especializada.
  const filas = Array.from({ length: 45 }, (_, i) => caso(LAB, i % 3 ? 'EPS UNO' : 'EPS DOS', i % 2 ? 'HEMOGRAMA' : 'GLUCOSA')).concat([caso(MED, 'EPS UNO', 'CONSULTA ' + MALO), caso(MED, 'EPS UNO', 'CONTROL'), caso(MED, 'EPS DOS', 'CONTROL'), caso(MED, 'EPS UNO', '')]);
  STA.cargar(db, { archivo: 'det.xlsx', columnas: STA.CAMPOS.concat(EXTRA), filas, por: 'prueba' });
  STA.asignar(db, { agenteId: idA, cantidad: 49 });
  for (let i = 1; i <= 45; i++) codificar('PRIVAUT' + i, idA, 'No contesta', 'Intento ' + i + ' inventado', '2026-1' + (i <= 30 ? '1-' + String(i).padStart(2, '0') : '2-' + String(i - 30).padStart(2, '0')));
  codificar('PRIVAUT46', idA, 'No contesta', OBS, '2026-12-01');
  codificar('PRIVAUT47', idA, 'Agendado', 'Queda con cita', '2026-12-02', 3);
  codificar('PRIVAUT48', idA, 'No contesta', 'Buzón ' + MALO, '2026-12-03');
  // Tres gestiones del mismo caso: se regresa a disponibles y lo gestiona otra asesora.
  codificar('PRIVAUT49', idA, 'No contesta', 'Primera', '2026-12-01');
  STA.regresarGestionados(db, { numeros: ['PRIVAUT49'], por: 'prueba' }); asignar('PRIVAUT49', idB);
  codificar('PRIVAUT49', idB, 'Volver a llamar', 'Segunda', '2026-12-04');
  codificar('PRIVAUT49', idB, 'No contesta', 'Tercera', '2026-12-05');
});

test('permisos: administrador, Gerencia, supervisor y cliente de ORLANT; nadie más, y lo decide el servidor', async () => {
  const cuerpo = { codificacion: 'No contesta', servicio: LAB };
  const estado = async (t) => (await request(app).get('/api/orlant/sta/estado?vista=cliente').set(H(t))).body.verGestiones;
  for (const u of ['admin', 'sup', 'ger', 'cli']) assert.deepEqual([(await pedir(T[u], cuerpo)).status, await estado(T[u])], [200, true], u);
  for (const u of ['a', 'b', 'cal', 'rep', 'supo', 'gero', 'clio']) {
    const r = await pedir(T[u], cuerpo);
    assert.equal(r.status, 403, u);
    assert.deepEqual(Object.keys(r.body), ['error'], u + ': sin datos');
  }
  assert.equal((await pedir(null, cuerpo)).status, 401);
  assert.equal((await pedir(T.sup, cuerpo)).headers['cache-control'], 'no-store');
});

test('«Ver como»: se puede leer, con los permisos de esa persona; escribir sigue bloqueado', async () => {
  const idDe = (u) => db.prepare('SELECT id FROM users WHERE user = ?').get(u).id;
  const como = async (u) => { const r = await request(app).post('/api/admin/ver-como/' + idDe(u)).set(H(T.admin)); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token; };
  const g = await como('det_ger'), c = await como('det_cli');
  assert.equal((await pedir(g, { codificacion: 'No contesta', servicio: LAB })).status, 200);
  assert.deepEqual(Object.keys((await ver({ codificacion: 'No contesta', servicio: LAB }, c)).lista[0]), ['numero', 'servicio', 'gestiones'], 'como el cliente, lo del cliente');
  assert.equal((await request(app).put('/api/orlant/sta/ver-gestiones-cliente').set(H(c)).send({ abierto: false })).body.codigo, 'SOLO_LECTURA_VER_COMO');
  assert.equal((await request(app).post('/api/orlant/sta/asignar').set(H(g)).send({ agenteId: idA, cantidad: 1 })).body.codigo, 'SOLO_LECTURA_VER_COMO');
});

test('los casos son los que suma el tablero, con cualquier filtro; «Descripción CUPS» suma lo mismo', async () => {
  const S = L.onStaPreparar(STA.estadoCliente(db));
  let grupos = 0;
  for (const f of [{}, { desde: '2026-12-01', hasta: '2026-12-31' }, { ent: 'EPS UNO' }, { ag: String(idB) }, { ag: String(idA), ent: 'EPS DOS', desde: '2026-11-10' }]) {
    const F = Object.assign({ ag: '', ent: '', serv: '', desde: '', hasta: '' }, f);
    for (const c of L.onStaCodificacion(S, F).filas) for (const s of c.servicios) {
      const r = await ver({ codificacion: c.nombre, servicio: s.nombre, asesor: F.ag, entidad: F.ent, desde: F.desde, hasta: F.hasta });
      assert.deepEqual([r.gestiones, r.encontrados], [s.n, r.casos], JSON.stringify([f, c.nombre, s.nombre]));
      const cups = L.onStaCups(S, F, c.nombre, s.nombre);
      assert.equal(cups.reduce((t, x) => t + x.n, 0), s.n, 'CUPS');
      assert.deepEqual(cups.map((x) => x.n), cups.map((x) => x.n).sort((a, b) => b - a), 'de mayor a menor');
      grupos++;
    }
  }
  assert.ok(grupos > 10);
  assert.deepEqual(L.onStaCups(S, { ag: '', ent: '', serv: '', desde: '', hasta: '' }, 'No contesta', LAB), [{ nombre: 'GLUCOSA', n: 23 }, { nombre: 'HEMOGRAMA', n: 22 }]);
});

test('un caso con tres gestiones: se ven las tres, en orden y con su asesora, y se sabe cuál suma', async () => {
  const r = await ver({ codificacion: 'No contesta', servicio: 'MEDICINA ESPECIALIZADA' });
  assert.deepEqual([r.gestiones, r.casos], [3, 3]);
  const c = r.lista[0]; // la más reciente primero
  assert.deepEqual([c.numero, c.cups, c.entidad], ['PRIVAUT49', '(vacío)', 'EPS UNO']);
  assert.deepEqual(c.gestiones.map((g) => [g.fecha, g.asesora, g.codificacion, g.observacion, g.suma]), [
    ['2026-12-01 10:00', 'Asesora Uno', 'No contesta', 'Primera', false], // se regresó: hoy el tablero no la cuenta
    ['2026-12-04 10:00', 'Asesora Dós', 'Volver a llamar', 'Segunda', false],
    ['2026-12-05 10:00', 'Asesora Dós', 'No contesta', 'Tercera', true],
  ]);
  for (const x of r.lista) assert.equal(x.gestiones.filter((g) => g.suma).length, 1);
  // El filtro de asesora elige los casos; de cada caso se siguen viendo todas sus gestiones.
  const b = await ver({ codificacion: 'No contesta', servicio: 'MEDICINA ESPECIALIZADA', asesor: String(idB) });
  assert.deepEqual([b.casos, b.lista[0].gestiones.length], [1, 3]);
  // Una por caso y mes, la última (regla de Edwin, 22/12/2026; antes, la del histórico sumaba aparte en el mismo mes). Si la primera
  // hubiera sido en noviembre, contaría en noviembre: dos gestiones de un solo caso.
  const mover = (de, a) => { for (const [t, c] of [['sta_casos', 'prev'], ['sta_gestiones', 'fg']]) db.prepare(`UPDATE ${t} SET ${c} = replace(${c}, ?, ?) WHERE numero = 'PRIVAUT49'`).run(de, a); };
  mover('2026-12-01 10:00:00', '2026-11-25 10:00:00');
  const h = await ver({ codificacion: 'No contesta', servicio: 'MEDICINA ESPECIALIZADA' });
  assert.deepEqual([h.gestiones, h.casos, h.lista[0].gestiones.map((g) => g.suma)], [4, 3, [true, false, true]]);
  mover('2026-11-25 10:00:00', '2026-12-01 10:00:00');
});

test('páginas de 20: ninguno se repite ni falta, y una página que no existe da la última', async () => {
  const cuerpo = { codificacion: 'No contesta', servicio: LAB }, vistos = [];
  for (const [p, cuantos] of [[1, 20], [2, 20], [3, 5]]) {
    const r = await ver(Object.assign({ pagina: p }, cuerpo));
    assert.deepEqual([r.pagina, r.paginas, r.desde, r.lista.length], [p, 3, (p - 1) * 20, cuantos]);
    vistos.push(...r.lista.map((c) => c.gestiones[0].observacion));
  }
  assert.equal(new Set(vistos).size, 45);
  assert.deepEqual([vistos[0], vistos[44]], ['Intento 45 inventado', 'Intento 1 inventado'], 'de la más reciente a la más vieja');
  assert.equal((await ver(Object.assign({ pagina: 99 }, cuerpo))).pagina, 3);
});

test('buscador: por N.º de autorización, observación, asesora, codificación, CUPS, entidad o fecha, sin tildes ni mayúsculas', async () => {
  const buscar = async (q, servicio = 'MEDICINA ESPECIALIZADA', codificacion = 'No contesta') => { const r = await ver({ codificacion, servicio, buscar: q }); return [r.encontrados, r.casos]; };
  assert.deepEqual(await buscar('la hija'), [1, 3]);
  assert.deepEqual(await buscar('privaut48'), [1, 3]);
  assert.deepEqual(await buscar('DOS volver'), [1, 3], 'todas las palabras, en cualquier parte del caso');
  assert.deepEqual(await buscar('05/12/2026'), [1, 3]);
  assert.deepEqual(await buscar('buzon'), [1, 3]);
  assert.deepEqual(await buscar('eps dos glucosa', LAB), [8, 45]);
  assert.deepEqual(await buscar('no existe'), [0, 3]);
  assert.deepEqual(await buscar('   '), [3, 3], 'solo espacios es no buscar');
  const r = await ver({ codificacion: 'No contesta', servicio: LAB, buscar: 'hemograma', pagina: 2 });
  assert.deepEqual([r.encontrados, r.paginas, r.pagina, r.lista.length], [22, 2, 2, 2]);
});

test('nada del paciente: ni otras columnas de la base, ni un documento o teléfono escrito en la observación', async () => {
  const MEDICINA = { codificacion: 'No contesta', servicio: 'MEDICINA ESPECIALIZADA' };
  for (const u of ['ger', 'sup', 'admin']) for (const [cod, serv] of [['No contesta', LAB], ['No contesta', 'MEDICINA ESPECIALIZADA'], ['Agendado', 'MEDICINA ESPECIALIZADA']]) {
    for (let p = 1; p <= 3; p++) {
      const r = await ver({ codificacion: cod, servicio: serv, pagina: p }, T[u]), t = JSON.stringify(r).replace(/"PRIVAUT\d+"/g, '');
      assert.doesNotMatch(u === 'ger' ? t : t.replace(OBS, ''), /PRIV|43567890|43\.567|300 ?123|4567/, u);
      assert.deepEqual(Object.keys(r).sort(), ['casos', 'desde', 'encontrados', 'gestiones', 'lista', 'pagina', 'paginas']);
      for (const c of r.lista) { assert.deepEqual(Object.keys(c).sort(), ['cups', 'entidad', 'gestiones', 'numero']); for (const g of c.gestiones) assert.deepEqual(Object.keys(g).sort(), ['asesora', 'codificacion', 'fecha', 'observacion', 'suma']); }
    }
  }
  const obs = async (u) => (await ver(Object.assign({ buscar: 'hija' }, MEDICINA), T[u])).lista[0].gestiones[0].observacion;
  assert.equal(await obs('ger'), 'Contesta la hija, CC •••, pide que la llamen al ••• el 15-10-2026', 'lo demás se lee completo');
  for (const u of ['sup', 'admin']) assert.equal(await obs(u), OBS, 'quien gestiona ya lo lee así en el módulo');
  // Quien lo recibe tapado tampoco lo puede averiguar buscándolo.
  for (const q of ['43.567.890', '43567890', '300 123 4567', '3001234567', 'PRIVNOMBRE']) assert.equal((await ver(Object.assign({ buscar: q }, MEDICINA), T.ger)).encontrados, 0, q);
  assert.equal((await ver(Object.assign({ buscar: '300 123 4567' }, MEDICINA))).encontrados, 1);
});

test('tapar números: documentos y teléfonos, los separe lo que los separe, y correos', () => {
  const N = '•••';
  for (const [antes, despues] of [['Tel 3001234567.', `Tel ${N}.`], ['300-123-45-67', N], ['fijo 444 12 34', `fijo ${N}`], ['CC 1.017.234.567', `CC ${N}`], ['doc 43,567,890', `doc ${N}`], ['+57 3001234567', `+${N}`], ['a 3001234567 o 3109876543', `a ${N} o ${N}`],
    ['300  123   4567', N], ['300 - 123 - 4567', N], ['43. 567. 890', N], ['(300) 123 4567', `(${N}`], ['300/123/4567', N], ['300\t123\n4567', N], ['300\u00a0123\u00a04567', N], ['300–123—4567', N], ['300_123_4567', N], ['300*123*4567', N], ['３００１２３４５６７', N], ['CC43567890', `CC${N}`],
    // Pegado a una fecha o a una hora: se tapa el número y lo demás se lee. Con cifras de más, lo que parece una fecha es un número.
    ['15-10-2026 3001234567', `15-10-2026 ${N}`], ['3001234567 10:30', `${N} 10:30`], ['30 01 2034 567', N], ['30-01-2034-567', N],
    // Cédulas viejas, de 5 o 6 cifras: solo si antes dice que lo son.
    ['C.C. No. 765.432', `C.C. No. ${N}`], ['cédula: 98765', `cédula: ${N}`], ['cc765432', `cc${N}`],
    ['escribir a maria.perez@correo.com hoy', 'escribir a ••• hoy']]) assert.equal(taparNumeros(antes), despues, JSON.stringify(antes));
  // Lo que no es un dato del paciente se lee igual.
  for (const igual of ['Cita 15-10-2026 a las 10:30', 'el 2026-12-22 08:00', 'a las 10:30 15/01/2027', 'CITA 15/01/27 10 AM', 'del 15-01-2027 - 20-01-2027', '15/01/2027, 3 PM', 'el 15 10 2026', 'de 8:00 - 10:30', 'CUPS 890202, 3 intentos', 'cups: 890202 - 890203', 'Dra. 5 de 12', 'copago 45.000', '']) assert.equal(taparNumeros(igual), igual);
  assert.equal(taparNumeros(null), '');
  // El N.º de autorización de ese mismo caso se queda, escrito como sea; otro número igual de largo, no.
  for (const [propio, antes, despues] of [['240001234567', 'Aut 240001234567, tel 3001234567', `Aut 240001234567, tel ${N}`], ['240001234567', 'aut 2400-0123-4567.', 'aut 2400-0123-4567.'], ['240001234567', 'aut 240001234568', `aut ${N}`],
    ['AUT-2026-0012345', 'la aut-2026-0012345 sigue abierta', 'la aut-2026-0012345 sigue abierta'], ['1234567', 'autorización 1234567', 'autorización 1234567'],
    ['240001234567', 'aut 240001234567 15-10-2026', 'aut 240001234567 15-10-2026'], ['240001234567', '240001234567 2 citas a las 10:30', '240001234567 2 citas a las 10:30'],
    // Si es el final de un teléfono o de un documento, es ese teléfono.
    ['1234567', 'tel 300 1234567', `tel ${N}`], ['1234567', 'tel 3001234567', `tel ${N}`], ['45', 'doc 43567845', `doc ${N}`], ['', 'tel 3001234567', `tel ${N}`]]) assert.equal(taparNumeros(antes, propio), despues, JSON.stringify([propio, antes]));
  // Mil números al azar, con cualquier separador (menos «:», que es el de la hora) y dentro de cualquier frase: siempre se tapan.
  let s = 7; const az = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; }, de = (l) => l[az(l.length)];
  const SEP = ['', ' ', '  ', '.', '-', ' - ', ', ', '/', ' (', ') ', '\n', '\t', '\u00a0', '–', ';', '. '], ANTES = ['', 'Tel ', 'llamar al ', 'el 15-01-2027 al ', 'a las 10:30 '], DESPUES = ['', '.', ' en la tarde', ' o el 15/01/2027', ' 10:30'];
  for (let k = 0; k < 1000; k++) {
    const largo = 7 + az(4), a = de(ANTES), b = de(DESPUES); let num = '';
    for (let i = 0; i < largo; i++) num += (i && az(3) === 0 ? de(SEP) : '') + (i ? az(10) : 3);
    const r = taparNumeros(a + num + b), queda = r.replace('15-01-2027', '').replace('15/01/2027', '').replaceAll('10:30', '');
    assert.ok(r.includes(N) && (queda.match(/\d/g) || []).length < 5, JSON.stringify([a + num + b, r]));
  }
});

test('un caso retirado no sale; lo que llega mal se rechaza; y consultar no escribe nada', async () => {
  const cuenta = () => db.prepare('SELECT total_changes() AS n').get().n, antes = cuenta();
  const bien = { codificacion: 'No contesta', servicio: LAB };
  for (const mal of [{}, { codificacion: 'No contesta' }, { servicio: LAB }, Object.assign({ pagina: 0 }, bien), Object.assign({ pagina: '1' }, bien), Object.assign({ pagina: 1.5 }, bien), Object.assign({ desde: '01/12/2026' }, bien), Object.assign({ hasta: { x: 1 } }, bien),
    Object.assign({ entidad: ['EPS UNO'] }, bien), Object.assign({ asesor: 7 }, bien), Object.assign({ buscar: 'x'.repeat(101) }, bien), { codificacion: ['No contesta'], servicio: LAB }]) assert.equal((await pedir(T.sup, mal)).status, 400, JSON.stringify(mal).slice(0, 80));
  for (const nada of [{ codificacion: "x' OR 1=1 --", servicio: LAB }, { codificacion: 'No contesta', servicio: 'NINGUNO' }]) assert.deepEqual((await ver(nada)).lista, []);
  assert.equal(cuenta(), antes, 'solo lee');
  db.prepare("UPDATE sta_casos SET retiroId = 1 WHERE numero = 'PRIVAUT45'").run();
  assert.equal((await ver(bien)).casos, 44);
  db.prepare("UPDATE sta_casos SET retiroId = NULL WHERE numero = 'PRIVAUT45'").run();
});

// ── La pantalla: los archivos de la página con un DOM mínimo ──
const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...p), 'utf8');
Nodo.prototype.showModal = function () { this.open = true; this.setAttribute('open', ''); };
Nodo.prototype.close = function () { this.open = false; this.removeAttribute('open'); this.lanzar('close'); };
async function abrir(token, responder) {
  const d = pagina(), pedidos = [], esperas = [];
  const w = { console, Date, module: undefined, document: d, innerWidth: 1440, innerHeight: 900, addEventListener() {}, clearTimeout: (i) => { if (esperas[i - 1]) esperas[i - 1] = null; }, setTimeout: (f, ms) => esperas.push({ f, ms }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }), ResizeObserver: class { observe() {} },
    apiRequest: async (m, u, b) => {
      pedidos.push([m + ' ' + u, b]);
      if (m === 'POST' && responder) return responder(b);
      const r = await request(app)[m.toLowerCase()]('/api' + u).set(H(token)).send(b); if (r.status !== 200) throw new Error(r.body.error); return r.body;
    } };
  w.window = w; vm.createContext(w);
  for (const f of ['esc.js', 'fecha-limites-logic.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-totales.js', 'orlant-nuevo.js']) vm.runInContext(leer('js', f), w, { filename: f });
  d.body.innerHTML = '<div id="on-host"><div id="cuerpo"></div></div>';
  const host = d.getElementById('on-host'), cuerpo = d.getElementById('cuerpo');
  w.onRender = () => { cuerpo.innerHTML = w.onStaHtml(); };
  w.onAjustarAncho = () => {}; // en el navegador corre antes de devolver el foco (captura); este DOM solo sube
  w._onEventos(host);
  vm.runInContext("_on.abierto = true; _on.seccion = 'proactivas'; _on.tot.hay = null;", w);
  const P = { w, d, pedidos, $: (s) => cuerpo.querySelector(s), $$: (s) => cuerpo.querySelectorAll(s), dlg: () => d.getElementById('on-sta-dlg'), post: () => JSON.parse(JSON.stringify(pedidos.filter((x) => x[0].startsWith('POST')).map((x) => x[1]))),
    hasta: async (f, que) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), que || String(f)); },
    correr: () => { for (let i = 0; i < esperas.length; i++) if (esperas[i] && esperas[i].ms === 300) { const x = esperas[i]; esperas[i] = null; x.f(); } } };
  w.onRender(); await P.hasta(() => P.$('[data-on-stacod]'), 'cargó la base');
  w.onStaCambio({ id: 'on-sta-mes', value: '' });
  return P;
}
const abrirCod = (P, cod) => { P.$$('[data-on-stacod]').find((b) => b.dataset.onStacod === cod).click(); };
const boton = (P, que, serv) => P.$$('[data-on-staver]').find((b) => b.dataset.onStaver === que && b.dataset.onStaserv === serv);

test('los botones: dos en cada servicio de todas las codificaciones, también para el cliente; en los totales del tablero de siempre no hay', async () => {
  const P = await abrir(T.sup);
  assert.equal(P.$$('[data-on-staver]').length, 0, 'cerradas, no hay botones');
  for (const cod of ['No contesta', 'Agendado']) {
    abrirCod(P, cod);
    const servs = P.$$('.on-sta-serv .on-hb-row').length;
    assert.ok(servs > 0);
    assert.deepEqual(P.$$('[data-on-staver]').map((b) => b.dataset.onStaver), Array(servs).fill(['ges', 'cups']).flat());
    for (const b of P.$$('[data-on-staver]')) assert.equal(b.getAttribute('aria-label'), b.textContent + ': ' + b.dataset.onStaserv, 'el nombre dice de qué servicio es');
  }
  const C = await abrir(T.cli); abrirCod(C, 'No contesta');
  assert.deepEqual([...new Set(C.$$('[data-on-staver]').map((b) => b.textContent))], ['Ver gestiones', 'Descripción CUPS']);
  const tot = P.w.onStaCodCard({ total: 1, filas: [{ nombre: 'X', n: 1, pct: 100, servicios: [{ nombre: 'E', n: 1, pct: 100 }] }] }, { abierta: 'X', attr: 'data-tot-cod', id: 'x-', de: 'especialidad', des: 'especialidades' });
  assert.ok(!tot.includes('data-on-staver'), 'solo si se piden (acc)');
});

// Pedido de Edwin (22/12/2026): los botones iban debajo de cada servicio y alargaban la lista.
test('una sola fila por servicio: nombre, barra, cantidad, % y sus botones, en ese orden, igual en la STA y en los totales', async () => {
  const P = await abrir(T.sup); abrirCod(P, 'No contesta');
  const lista = P.$$('.on-sta-serv .on-hb')[0], filas = lista.elementos;
  assert.ok(lista.classList.contains('on-hb--linea') && filas.length > 0);
  for (const f of filas) {
    assert.deepEqual(f.elementos.map((x) => x.className), ['on-hb-l', 'on-hb-bar', 'on-hb-n', 'on-hb-p', 'on-hb-acc']);
    const b = [...f.querySelectorAll('button')], serv = f.querySelector('.on-hb-l span').textContent;
    // En una lista angosta se ve solo la última palabra; el nombre completo va siempre en title y aria-label.
    assert.deepEqual(b.map((x) => [x.getAttribute('title'), x.getAttribute('aria-label'), x.querySelector('.on-ver-1').textContent, x.querySelector('.on-ver-2').textContent]),
      [['Ver gestiones: ' + serv, 'Ver gestiones: ' + serv, 'Ver ', 'gestiones'], ['Descripción CUPS: ' + serv, 'Descripción CUPS: ' + serv, 'Descripción ', 'CUPS']]);
  }
  // Los totales de Inasistencia y Ordenamiento 3P usan la misma lista, con o sin botones; las demás listas de barras siguen como estaban.
  const tot = P.w.onStaCodCard({ total: 1, filas: [{ nombre: 'X', n: 1, pct: 100, servicios: [{ nombre: 'E', n: 1, pct: 100 }] }] }, { abierta: 'X', attr: 'data-tot-cod', id: 'x-', de: 'especialidad', des: 'especialidades' });
  assert.ok(tot.includes('<ul class="on-hb on-hb--linea">') && !tot.includes('on-hb-acc'));
  assert.ok(P.w.svHbars([{ label: 'A', n: 1, c: '#000000' }], 1, { fmtN: String, fmtP: String }).startsWith('<ul class="on-hb"><li'));
  const css = leer('css/orlant-nuevo.css');
  assert.match(css, /\.on-hb--linea \.on-hb-row\{grid-column:1 \/ -1;grid-template-columns:subgrid;/, 'las mismas columnas en toda la lista');
  assert.match(css, /\.on-hb--linea:has\(\.on-hb-acc\)\{grid-template-columns:minmax\(min-content,max-content\) minmax\(60px,1fr\) max-content max-content max-content;\}/, 'si falta ancho, cede la barra');
  assert.match(css, /\.on-sta-ver:focus-visible\{outline:3px solid var\(--c-focus\);/);
});

test('«Descripción CUPS»: se abre sin preguntar nada, suma el número del servicio, y al cerrar vuelve el foco', async () => {
  const P = await abrir(T.cli); abrirCod(P, 'No contesta');
  const antes = P.pedidos.length;
  P.w.onStaCambio({ id: 'on-sta-ent', value: 'EPS UNO' });
  const numero = P.$$('.on-sta-serv .on-hb-row').find((x) => x.textContent.includes(LAB)).querySelector('.on-hb-n').textContent;
  boton(P, 'cups', LAB).click();
  const dlg = P.dlg();
  assert.ok(dlg.open);
  assert.equal(dlg.querySelector('h2').textContent, 'Descripción CUPS');
  assert.equal(dlg.querySelector('.on-modal-ctx').textContent, 'No contesta en LABORATORIO · Todos los meses · EPS UNO');
  assert.deepEqual(dlg.querySelectorAll('.on-hb-row').map((x) => [x.querySelector('.on-hb-l').textContent, x.querySelector('.on-hb-n').textContent]), [['GLUCOSA', '15'], ['HEMOGRAMA', '15']]);
  assert.deepEqual([numero, dlg.querySelector('.on-sta-cups-total b').textContent], ['30', '30']);
  assert.equal(P.pedidos.length, antes, 'con lo que ya está en la página');
  dlg.querySelector('[data-on-accion="sta-dlg-cerrar"]').click();
  assert.deepEqual([dlg.open, dlg.innerHTML, P.w._onGes], [false, '', null]);
  assert.deepEqual([P.d.activeElement.dataset.onStaver, P.d.activeElement.dataset.onStaserv], ['cups', LAB]);
});

test('«Ver gestiones»: con los filtros de arriba, por páginas, y al cerrar no queda ninguna observación en la página', async () => {
  const P = await abrir(T.sup); abrirCod(P, 'No contesta');
  P.w.onStaCambio({ id: 'on-sta-ag', value: String(idA) }); P.w.onStaCambio({ id: 'on-sta-desde', value: '2026-11-02' });
  boton(P, 'ges', LAB).click();
  const dlg = P.dlg(), est = () => dlg.querySelector('#on-sta-dlg-est').textContent, casos = () => dlg.querySelectorAll('tbody').length;
  assert.equal(est(), 'Cargando…');
  assert.deepEqual(P.post(), [{ codificacion: 'No contesta', servicio: LAB, asesor: String(idA), entidad: '', desde: '2026-11-02', hasta: '', buscar: '', pagina: 1 }]);
  await P.hasta(() => casos() === 20);
  assert.equal(est(), '44 casos · página 1 de 3');
  assert.equal(dlg.querySelector('.on-modal-ctx').textContent, 'No contesta en LABORATORIO · Desde el 02/11/2026 · Asesora Uno');
  const paso = (h) => dlg.querySelectorAll('[data-on-stapag]').find((b) => b.dataset.onStapag === String(h));
  assert.ok(paso(-1).hasAttribute('disabled') && !paso(1).hasAttribute('disabled'));
  paso(1).focus(); paso(1).click(); await P.hasta(() => est().endsWith('página 2 de 3'));
  assert.match(dlg.querySelector('tbody').textContent, /^21\. /, 'los casos siguen su cuenta');
  assert.equal(P.d.activeElement.dataset.onStapag, '1');
  paso(1).click(); await P.hasta(() => est().endsWith('página 3 de 3'));
  assert.equal(P.d.activeElement.dataset.onStapag, '-1', 'en la última, el foco pasa al botón que sigue sirviendo');
  dlg.close();
  assert.deepEqual([dlg.innerHTML, P.w._onGes], ['', null]);
  assert.equal(P.d.activeElement.dataset.onStaver, 'ges');
});

test('un caso con varias gestiones dice cuál suma, y el texto con HTML sale como texto', async () => {
  const P = await abrir(T.ger); abrirCod(P, 'No contesta');
  boton(P, 'ges', 'MEDICINA ESPECIALIZADA').click();
  const dlg = P.dlg(); await P.hasta(() => dlg.querySelectorAll('tbody').length === 3);
  assert.equal(dlg.querySelector('#on-sta-dlg-est').textContent, '3 casos');
  const filas = dlg.querySelector('tbody').querySelectorAll('tr');
  assert.deepEqual(dlg.querySelectorAll('thead th').map((x) => x.textContent), ['N.º de autorización', 'Fecha', 'Asesor', 'Codificación', 'Observación']);
  assert.equal(filas[1].querySelector('td').getAttribute('rowspan'), '3', 'el número, una sola vez por caso');
  assert.deepEqual(filas.map((f) => f.textContent), ['1. (vacío)EPS UNO · 3 gestiones', 'PRIVAUT49Copiar01/12/2026 10:00Asesora UnoNo contestaPrimera', '04/12/2026 10:00Asesora DósVolver a llamarSegunda', '05/12/2026 10:00Asesora DósNo contestaSuma en esta cifraTercera']);
  assert.ok(dlg.textContent.includes('Buzón ' + MALO) && !dlg.innerHTML.includes(MALO) && !dlg.querySelectorAll('img').length);
  assert.doesNotMatch(dlg.textContent, /PRIVNOMBRE|43\.567|300 123/);
  assert.ok(dlg.textContent.endsWith('salen como •••.'), 'y dice por qué hay •••');
});

test('buscador: espera a que se termine de escribir, no pierde el campo, y una respuesta que llega tarde no pisa a la última', async () => {
  const cola = [], R = (mas) => Object.assign({ gestiones: 3, casos: 2, encontrados: 2, pagina: 1, paginas: 1, desde: 0, lista: [{ numero: 'N1', entidad: 'E', cups: 'C', gestiones: [{ fecha: '2026-12-01 10:00', asesora: '', codificacion: 'No contesta', observacion: '', suma: true }] }] }, mas);
  const P = await abrir(T.sup, () => new Promise((ok, mal) => cola.push({ ok, mal }))); abrirCod(P, 'No contesta');
  boton(P, 'ges', LAB).click();
  const dlg = P.dlg(), campo = dlg.querySelector('#on-sta-dlg-q'), est = () => dlg.querySelector('#on-sta-dlg-est').textContent, quieto = () => new Promise((r) => setTimeout(r, 5));
  cola[0].ok(R()); await quieto();
  assert.equal(est(), '3 gestiones en 2 casos', 'cuando no son lo mismo, lo dice');
  assert.match(dlg.querySelector('tbody').textContent, /Sin datoNo contesta—$/, 'sin asesora ni observación guardadas');
  const escribir = (v) => { campo.value = v; campo.lanzar('input'); };
  escribir('h'); escribir('hi'); escribir('hija');
  assert.equal(cola.length, 1, 'mientras escribe no pregunta');
  P.correr(); assert.equal(cola.length, 2);
  assert.equal(P.post()[1].buscar, 'hija');
  assert.equal(dlg.querySelectorAll('tbody').length, 1, 'lo anterior sigue a la vista');
  escribir('hijo'); P.correr();
  cola[2].ok(R({ encontrados: 1 })); await quieto();
  cola[1].ok(R({ encontrados: 2 })); await quieto();
  assert.equal(est(), '1 caso de 2 con «hijo»', 'queda la última');
  assert.equal(dlg.querySelector('#on-sta-dlg-q'), campo, 'es el mismo campo');
  escribir('nadie'); P.correr(); cola[3].ok(R({ encontrados: 0, lista: [] })); await quieto();
  assert.match(dlg.querySelector('#on-sta-dlg-res').textContent, /Ningún caso coincide/);
  escribir('x'); P.correr(); cola[4].mal(new Error('Sin conexión ' + MALO)); await quieto();
  assert.equal(dlg.querySelector('[role="alert"] p').textContent, 'No se pudo leer: Sin conexión ' + MALO);
  dlg.querySelector('[data-on-accion="sta-dlg-otra"]').click(); cola[5].ok(R()); await quieto();
  assert.equal(dlg.querySelectorAll('tbody').length, 1, '«Intentar de nuevo» pide lo mismo');
  // Se cierra con una respuesta en camino: no vuelve a escribir nada.
  escribir('y'); P.correr(); dlg.close(); cola[6].ok(R()); await quieto();
  assert.equal(dlg.innerHTML, '');
});

test('al cerrar el tablero o la sesión se cierra también la ventana, y la página carga todo en orden', () => {
  assert.equal(require('../../public/js/cerrar-ventanas.js').CERRAR_VENTANAS_FUNCIONES['on-overlay'], 'closeOrlantNuevo');
  const JS = leer('js', 'orlant-nuevo.js'), cerrar = JS.slice(JS.indexOf('function closeOrlantNuevo'), JS.indexOf('function onPantallaCompleta'));
  assert.match(cerrar, /getElementById\('on-sta-dlg'\); if \(ds && ds\.open\) ds\.close\(\);/);
});
