'use strict';
// wolkvox-colas-nuevas.js — 29/12/2026 (pedido del usuario): avisar a los administradores cuando Wolkvox trae una cola o un skill que ningún
// tablero muestra. La carga los dejaba fuera y el Historial solo decía cuántas filas eran, nunca cuáles.
//
// Sale de las MISMAS descargas de skill_1, cdr_1 y chat_1: sin consultas nuevas. Por cola y día se guarda el código, el nombre y la cantidad; nada de
// la llamada, del chat, del asesor ni del cliente. No cambia ninguna cifra: ningún tablero lee estas tablas.
//
//  - Una cola es su código Y su nombre: Wolkvox reutiliza los códigos (en ORLANT, dos colas de WhatsApp pasaron a llamarse «LIBRE»). Con otro nombre,
//    vuelve a avisar.
//  - Repetir un día no suma dos veces: reemplaza lo de ese día y ese reporte.
//  - Lo que un tablero ya muestra se quita al leer: el día que se agregue la cola, el aviso desaparece solo.
//  - Fuera: las réplicas y Hospital La María (en pausa).
const D = require('./wolkvox-destinos');
const AG = require('./wolkvox-agentes');

const CAMPANAS = Object.freeze({ ORLANT: D.CAMPANA_ORLANT, AURORA: D.CAMPANA_AURORA, MOBILIZE: D.CAMPANA_REAL, INFONDO: D.CAMPANA_INFONDO, BIVETT: D.CAMPANA_BIVETT });
const DESTINO = Object.freeze({ ORLANT: 'orlant_real', AURORA: 'aurora_real', MOBILIZE: 'real', INFONDO: 'infondo_real', BIVETT: 'bivett_real' });
// De qué reporte sale y cómo se llama su cantidad. `flujo`: lo que ya estaba guardado en el Flujo de Llamadas (importarGuardado).
const FUENTES = Object.freeze({ skill_1: 'recibidos', cdr_1: 'llamadas', flujo: 'llamadas', chat_1: 'chats' });
// Lo que ya estaba fuera por una decisión anterior entra revisado. Sin nombre: cualquiera de ese código.
const YA_DECIDIDAS = Object.freeze([
  ['ORLANT', '', 'CONFIRMACIONES', 'Llamadas: fuera del tablero por decisión anterior'],
  ['ORLANT', '4070', 'CANCELACIONES Y REPROGRAMACION', 'Fuera del tablero por decisión anterior'],
  ['ORLANT', '4362', 'ATENCION TUTELAS', 'Fuera del tablero por decisión anterior'],
  ['AURORA', '4166', '', 'Fuera del tablero por decisión del 04/12/2026'],
  ['AURORA', '4171', '', 'Fuera del tablero por decisión del 04/12/2026'],
  ['AURORA', '4169', '', 'Fuera del tablero por decisión del 04/12/2026'],
  ['AURORA', '4009', '', 'WhatsApp: fuera del tablero por decisión del 04/12/2026'],
  ['AURORA', '4041', '', 'Fuera del tablero por decisión del 04/12/2026'],
  ['BIVETT', '4398', 'PRUEBA', 'Cola de prueba, fuera desde el 21/12/2026'],
]);

function asegurarTablas(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wolkvox_colas_dia (
      operacion TEXT NOT NULL,
      codigo TEXT NOT NULL,          -- skill_id; '' si el reporte no lo trae
      clave TEXT NOT NULL,           -- el nombre sin tildes y en mayúsculas
      nombre TEXT NOT NULL,
      fuente TEXT NOT NULL,          -- skill_1 | cdr_1 | chat_1 | flujo
      dia TEXT NOT NULL,             -- 'AAAA-MM-DD', hora de Colombia
      cantidad INTEGER NOT NULL,
      PRIMARY KEY (operacion, codigo, clave, fuente, dia)
    );
    CREATE TABLE IF NOT EXISTS wolkvox_colas_nombres (
      operacion TEXT NOT NULL,
      codigo TEXT NOT NULL,
      nombre TEXT NOT NULL,
      PRIMARY KEY (operacion, codigo, nombre)
    );
    CREATE TABLE IF NOT EXISTS wolkvox_colas_revisadas (
      operacion TEXT NOT NULL,
      codigo TEXT NOT NULL,
      clave TEXT NOT NULL,           -- '' = cualquier nombre de ese código
      motivo TEXT NOT NULL DEFAULT '',
      revisadaEn TEXT NOT NULL,
      revisadaPor TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (operacion, codigo, clave)
    );
  `);
}

const valor = (r, k) => { for (const x of Object.keys(r || {})) if (x.toLowerCase() === k) return r[x]; return undefined; };
const limpioCodigo = (v) => { const s = String(v == null ? '' : v).trim(); return /^[0-9A-Za-z_-]{1,40}$/.test(s) && s !== '-' ? s : ''; };
const limpioNombre = (v) => { const s = AG.nombreLimpio(v == null ? '' : v) || ''; return s === '-' ? '' : s; };
const DIA = /^\d{4}-\d{2}-\d{2}/;

// ¿Algún tablero muestra esa cola? Con las mismas reglas de la carga y de los tableros de cada campaña.
function reconocedor(db, op) {
  const dest = D.destino(DESTINO[op]);
  if (op === 'ORLANT') {
    // Llamadas: 3P, General y Regímenes. WhatsApp: Confirmaciones y las que dicen WHATSAPP. Un chat con el nombre de una línea de llamadas ya se decidió (E10).
    return (codigo, nombre, fuente) => D.skillFlujoOrlant(nombre) || (fuente !== 'flujo' && ((D.colaTraficoWaOrlant(nombre) && !(fuente === 'cdr_1' && require('./orlant-colas').esParticulares(nombre))) || /^Skill \d+$/i.test(nombre)));
  }
  if (op === 'AURORA') {
    const suyas = D.FILTROS_AURORA.flujoSkills.concat(D.FILTROS_AURORA.waSkills), area = AG.norm(dest.lineasInternas.prefijoFlujo);
    return (codigo, nombre) => AG.enLista(suyas, nombre) || AG.norm(nombre).startsWith(area); // las AREA van en «Gestión líneas internas»
  }
  if (op === 'MOBILIZE') { const suyas = [...D.skillsMapeadas(db, D.CAMPANA_REAL)]; return (codigo, nombre) => AG.enLista(suyas, nombre); }
  const codigos = dest.sedeHlm.codigosLlamadas, mapa = AG.mapaSkills(db, op), nombres = codigos.map((c) => mapa.get(c)).filter(Boolean);
  return (codigo, nombre) => (codigo ? codigos.includes(codigo) : AG.enLista(nombres, nombre));
}

// Las filas de una descarga → [{ codigo, nombre, dia, n }]. Lo que llega sin cola (la salida) no cuenta.
const SALIDA = ['outbound_ma', 'out_pre', 'outbound'];
function filasSkill1(data, dia, total) { return data.map((r) => ({ codigo: valor(r, 'skill_id'), nombre: valor(r, 'skill_name'), dia, n: total(r) })); }
function filasCdr(data, dias) {
  return data.filter((r) => !SALIDA.includes(String(valor(r, 'type_interaction') || '').trim().toLowerCase())) // la salida se cuenta por su tipo
    .map((r) => ({ codigo: valor(r, 'skill_id'), nombre: valor(r, 'skill_name'), dia: dias.length === 1 ? dias[0] : valor(r, 'date'), n: 1 }));
}
function filasChat(data, dias, mapa) { // por el día del cierre, que es por el que Wolkvox entrega los chats
  return data.map((r) => {
    const codigo = limpioCodigo(valor(r, 'skill_id'));
    return { codigo, nombre: limpioNombre(valor(r, 'skill_name')) || (mapa && mapa.get(codigo)) || '', dia: dias.length === 1 ? dias[0] : valor(r, 'date_close') || valor(r, 'date'), n: 1 };
  });
}

// Guarda lo que ningún tablero muestra de `dias` (reemplaza esos días de ese reporte). Devuelve las colas que nunca se habían visto.
function guardar(db, op, fuente, filas, dias) {
  asegurarTablas(db);
  const reconoce = reconocedor(db, op), grupos = new Map(), nombres = new Map(), delRango = new Set(dias);
  for (const f of filas) {
    const codigo = limpioCodigo(f.codigo), nombre = limpioNombre(f.nombre), n = Number(f.n);
    if ((!codigo && !nombre) || (codigo === '0') || !(n > 0)) continue;
    if (codigo && nombre) nombres.set(codigo + '|' + nombre, [codigo, nombre]);
    if (reconoce(codigo, nombre, fuente)) continue;
    const d = DIA.test(String(f.dia || '')) ? String(f.dia).slice(0, 10) : '', dia = delRango.has(d) ? d : dias[0];
    const clave = AG.norm(nombre), k = [codigo, clave, dia].join('|');
    const g = grupos.get(k) || { codigo, clave, nombre, dia, n: 0 };
    g.n += n; grupos.set(k, g);
  }
  const vista = db.prepare('SELECT 1 FROM wolkvox_colas_dia WHERE operacion = ? AND codigo = ? AND clave = ? LIMIT 1');
  const borrar = db.prepare('DELETE FROM wolkvox_colas_dia WHERE operacion = ? AND fuente = ? AND dia = ?');
  const poner = db.prepare('INSERT INTO wolkvox_colas_dia (operacion, codigo, clave, nombre, fuente, dia, cantidad) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const nombrar = db.prepare('INSERT OR IGNORE INTO wolkvox_colas_nombres (operacion, codigo, nombre) VALUES (?, ?, ?)');
  const nuevas = new Map();
  db.transaction(() => {
    const revisada = _revisadas(db);
    for (const g of grupos.values()) {
      if (vista.get(op, g.codigo, g.clave) || revisada(op, g.codigo, g.clave)) continue;
      const k = g.codigo + '|' + g.clave, x = nuevas.get(k) || { codigo: g.codigo, nombre: g.nombre, n: 0 };
      x.n += g.n; nuevas.set(k, x);
    }
    for (const d of delRango) borrar.run(op, fuente, d);
    for (const g of grupos.values()) poner.run(op, g.codigo, g.clave, g.nombre, fuente, g.dia, g.n);
    for (const x of nombres.values()) nombrar.run(op, x[0], x[1]);
  })();
  return [...nuevas.values()];
}

// Lo que llama la carga. Un problema aquí nunca puede tumbar una corrida: se anota en el registro del servidor y sigue. Devuelve el renglón para el
// Historial, o null si no hay ninguna cola nueva.
function anotar(db, dest, fuente, armar, dias) {
  try {
    const d = D.destino(dest);
    if (d.interna || CAMPANAS[d.operacion] !== d.campana || !dias.length) return null;
    const nuevas = guardar(db, d.operacion, fuente, armar(), dias);
    if (!nuevas.length) return null;
    return 'cola nueva sin tablero: ' + nuevas.slice(0, 10).map((x) => _titulo(x) + ' (' + x.n + ' ' + FUENTES[fuente] + ')').join(', ') + ' (se revisa en Cargar datos)';
  } catch (e) {
    console.error('[wolkvox-colas-nuevas] no se pudo anotar:', e && e.message);
    return null;
  }
}
const _titulo = (x) => [x.codigo, x.nombre].filter(Boolean).join(' ') || 'sin nombre';

function _revisadas(db) {
  const m = new Map(db.prepare('SELECT * FROM wolkvox_colas_revisadas').all().map((r) => [[r.operacion, r.codigo, r.clave].join('|'), r]));
  return (op, codigo, clave) => m.get([op, codigo, clave].join('|')) || (codigo ? m.get([op, codigo, ''].join('|')) : null) || null;
}

// { pendientes, revisadas }: cada cola con su campaña, código, nombre, otros nombres, primer y último día y cantidades.
function listar(db) {
  asegurarTablas(db);
  const colas = new Map(), reconoce = {}, revisada = _revisadas(db);
  for (const op of Object.keys(CAMPANAS)) reconoce[op] = reconocedor(db, op);
  for (const r of db.prepare('SELECT operacion, codigo, clave, MAX(nombre) AS nombre, fuente, MIN(dia) AS desde, MAX(dia) AS hasta, SUM(cantidad) AS n FROM wolkvox_colas_dia GROUP BY operacion, codigo, clave, fuente ORDER BY desde').all()) {
    if (!CAMPANAS[r.operacion]) continue;
    const rev = revisada(r.operacion, r.codigo, r.clave);
    if (!rev && reconoce[r.operacion](r.codigo, r.nombre, r.fuente)) continue; // ya la muestra un tablero
    const k = [r.operacion, r.codigo, r.clave].join('|');
    const c = colas.get(k) || { campana: CAMPANAS[r.operacion], op: r.operacion, codigo: r.codigo, clave: r.clave, nombre: r.nombre, desde: r.desde, hasta: r.hasta, cantidades: {}, rev };
    if (r.desde < c.desde) c.desde = r.desde;
    if (r.hasta > c.hasta) c.hasta = r.hasta;
    const t = FUENTES[r.fuente]; c.cantidades[t] = Math.max(c.cantidades[t] || 0, r.n); // `flujo` y cdr_1 cuentan las mismas llamadas
    colas.set(k, c);
  }
  const lista = [...colas.values()];
  // Una ya revisada de la que no hay ninguna fila también sale, para poder deshacerla.
  for (const r of db.prepare('SELECT * FROM wolkvox_colas_revisadas').all()) {
    if (CAMPANAS[r.operacion] && !lista.some((c) => c.rev && c.rev.operacion === r.operacion && c.rev.codigo === r.codigo && c.rev.clave === r.clave)) {
      lista.push({ campana: CAMPANAS[r.operacion], op: r.operacion, codigo: r.codigo, clave: r.clave, nombre: r.clave, desde: null, hasta: null, cantidades: {}, rev: r });
    }
  }
  const otros = db.prepare('SELECT nombre FROM wolkvox_colas_nombres WHERE operacion = ? AND codigo = ? ORDER BY nombre');
  const salida = (c) => {
    const x = { campana: c.campana, codigo: c.codigo, nombre: c.nombre, tambien: c.codigo ? otros.all(c.op, c.codigo).map((n) => n.nombre).filter((n) => AG.norm(n) !== c.clave) : [], desde: c.desde, hasta: c.hasta, cantidades: c.cantidades };
    return c.rev ? Object.assign(x, { motivo: c.rev.motivo, revisadaEn: c.rev.revisadaEn, revisadaPor: c.rev.revisadaPor }) : x;
  };
  const orden = (a, b) => a.campana.localeCompare(b.campana) || String(b.hasta || '').localeCompare(String(a.hasta || '')) || a.codigo.localeCompare(b.codigo);
  return { pendientes: lista.filter((c) => !c.rev).sort(orden).map(salida), revisadas: lista.filter((c) => c.rev).sort(orden).map(salida) };
}

// «Ya lo revisé, no cuenta» y su «Deshacer». Solo sobre una cola de la lista. Devuelve la cola, o null si ya no está así.
function marcar(db, { campana, codigo, nombre, revisada, quien }) {
  const op = Object.keys(CAMPANAS).find((k) => CAMPANAS[k] === campana);
  if (!op) return null;
  const clave = AG.norm(nombre), c = listar(db)[revisada ? 'pendientes' : 'revisadas'].find((x) => x.campana === campana && x.codigo === codigo && AG.norm(x.nombre) === clave);
  if (!c) return null;
  if (revisada) {
    db.prepare('INSERT OR REPLACE INTO wolkvox_colas_revisadas (operacion, codigo, clave, motivo, revisadaEn, revisadaPor) VALUES (?, ?, ?, ?, ?, ?)').run(op, codigo, clave, '', new Date().toISOString(), String(quien || '').slice(0, 120));
  } else {
    const r = _revisadas(db)(op, codigo, clave);
    if (r) db.prepare('DELETE FROM wolkvox_colas_revisadas WHERE operacion = ? AND codigo = ? AND clave = ?').run(r.operacion, r.codigo, r.clave);
  }
  return c;
}

// Migración (una sola vez): lo ya decidido entra como revisado, y lo que ya estaba guardado y no sale en ningún tablero entra con su primer día.
// Solo lee las bases de los tableros; no las cambia.
function importarGuardado(db, ahora) {
  asegurarTablas(db);
  const en = (ahora || new Date()).toISOString(), rev = db.prepare('INSERT OR IGNORE INTO wolkvox_colas_revisadas (operacion, codigo, clave, motivo, revisadaEn, revisadaPor) VALUES (?, ?, ?, ?, ?, ?)');
  for (const [op, codigo, nombre, motivo] of YA_DECIDIDAS) rev.run(op, codigo, AG.norm(nombre), motivo, en, 'Decisión anterior');
  const llenar = (op, fuente, filas) => { if (filas.length) guardar(db, op, fuente, filas, [...new Set(filas.map((f) => f.dia))]); };
  const tip = (campana, canal, extra) => db.prepare(`SELECT COALESCE(skillId, '') AS codigo, skill AS nombre, substr(fecha, 1, 10) AS dia, COUNT(*) AS n FROM tipificaciones
    WHERE campana = ? AND canal = ? AND COALESCE(tipoInteraccion, '') <> 'outbound_ma' AND UPPER(skill) NOT LIKE '%DE SALIDA%' ${extra || ''} GROUP BY 1, 2, 3`).all(campana, canal);
  llenar('ORLANT', 'cdr_1', tip(D.CAMPANA_ORLANT, 'LLAMADAS'));
  llenar('ORLANT', 'chat_1', tip(D.CAMPANA_ORLANT, 'WHATSAPP'));
  const codigos = { 'CANCELACIONES Y REPROGRAMACION': '4070', 'ATENCION TUTELAS': '4362' }; // el Flujo guarda solo el nombre
  llenar('ORLANT', 'flujo', db.prepare("SELECT skillName AS nombre, substr(fecha, 1, 10) AS dia, SUM(totalLlamadas) AS n FROM calidad_nivel_servicio_diario WHERE campana = ? AND UPPER(skillName) NOT LIKE '%WHATSAPP%' GROUP BY 1, 2").all(D.CAMPANA_ORLANT)
    .map((f) => Object.assign({ codigo: codigos[AG.norm(f.nombre)] || '' }, f)));
  // Aurora: su Tipificación guarda «Skill <código>» de la carga manual; solo los códigos ya decididos (los demás son sus tres colas).
  const deAurora = YA_DECIDIDAS.filter((x) => x[0] === 'AURORA').map((x) => "'" + x[1] + "'").join(', ');
  llenar('AURORA', 'chat_1', tip(D.CAMPANA_AURORA, 'WHATSAPP', 'AND skillId IN (' + deAurora + ')').map((f) => Object.assign(f, { nombre: /^Skill \d+$/i.test(f.nombre) ? '' : f.nombre })));
}

module.exports = { CAMPANAS, FUENTES, YA_DECIDIDAS, asegurarTablas, reconocedor, filasSkill1, filasCdr, filasChat, guardar, anotar, listar, marcar, importarGuardado };
