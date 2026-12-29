// orlant-sta-unir.js — Unir autorizaciones repetidas de la Gestión STA de ORLANT (decisión de Edwin, 29/12/2026).
//
// La misma autorización está en dos casos activos: uno con los ceros de adelante y otro sin ellos. Se queda el que tiene los ceros:
//  - recibe las gestiones del otro, una por una, con su fecha, asesora, codificación, observación y citas (sta_gestiones y `prev`);
//  - la gestión más reciente de los dos queda como la actual, con su asesora; las demás, como anteriores;
//  - el Estado es el que cambió más tarde, y los dos historiales de Estado se juntan con sus fechas.
// El otro no se borra: queda retirado con el motivo «Unido a …». Mientras siga unido, para las cargas su número es el del que se quedó
// (orlant-sta.js, _buscador).
//  - Primero se revisa. Revisar hace la unión de verdad y la deshace entera, así que las cifras de antes y después no pueden decir otra cosa.
//  - Se une lo mismo que se revisó: `firma` amarra las dos filas y sus gestiones. Todo o nada, y las cuentas tienen que cuadrar.
//  - Solo dos casos activos y gestionados con el mismo número sin contar los ceros. Con más de dos, o con uno pendiente, dice por qué no.
//  - «Revertir» deja los dos casos como estaban. Lo que se hizo después de unir se queda en el que se quedó: no se pierde.
'use strict';
const crypto = require('crypto');
const STA = require('./orlant-sta');
const MOV = require('./orlant-sta-movimientos');
const { motivoRechazo } = require('./orlant-sta-corregir');
const { mesDe, marcar } = require('./orlant-gestiones-mes');
const { StaError, CAMPANA, COLS_CASO } = STA;

const ARCHIVO = 'Unir autorizaciones repetidas'; // lo que dice la lista de retiros en vez del nombre de un Excel
const MAX_MOTIVO = 200;
const quienes = (por) => String(por || '').slice(0, 120);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const lista = (t) => { let l; try { l = t ? JSON.parse(t) : []; } catch (e) { l = []; } return Array.isArray(l) ? l.filter(Boolean) : []; };
const foto = (r) => Object.fromEntries(COLS_CASO.map((c) => [c, r[c]]));
const estadoDe = (r) => String(JSON.parse(r.datos)['Estado'] || '').trim();
const propio = (h) => h.origen !== 'union'; // la línea que deja una unión no dice nada nuevo del Estado
// Desde cuándo tiene el Estado que tiene: su último cambio o, si nunca cambió, el día en que entró.
const estadoDesde = (r) => lista(r.hist).filter(propio).reduce((m, h) => (String(h.fecha || '') > m ? String(h.fecha) : m), '') || String(r.cargaFecha || '');
const porFecha = (campo) => (a, b) => String(a[campo] || '').localeCompare(String(b[campo] || ''));
// La gestión actual de un caso, como la guarda «Gestiones anteriores» (orlant-sta.js, codificar y regresarGestionados).
function actualDe(r) {
  const rell = r.rell ? JSON.parse(r.rell) : null;
  return Object.assign({ tipi: r.tipi, obs: r.obs, fg: r.fg, citas: r.citas || 0, agente: r.agenteId }, rell ? { rell: rell.cuando, rellEstado: rell.estado === 'pendiente' ? 'cerrada' : rell.estado } : {});
}
// Las gestiones de un caso que cuentan en las gráficas (una por mes, la última): [mes, codificación, asesora, citas].
const cuentan = (r) => marcar(lista(r.prev), r.estado === 'gestionado' ? r.fg : '').filter((p) => p.cuenta).map((p) => [mesDe(p.fg), p.tipi, p.agente, p.citas || 0])
  .concat(r.estado === 'gestionado' ? [[mesDe(r.fg), r.tipi, r.agenteId, r.citas || 0]] : []);

const casoPorId = (db, id) => db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND id = ?').get(CAMPANA, id);
const gestionesDeCaso = (db, numero) => db.prepare('SELECT id, fg, asesora, tipi, citas FROM sta_gestiones WHERE campana = ? AND numero = ? ORDER BY fg, id').all(CAMPANA, numero);

// Los casos activos que son el mismo número sin contar los ceros de adelante. Cada grupo, del número más corto al más largo.
function _repetidas(db) {
  const m = new Map();
  for (const r of db.prepare('SELECT id, numero FROM sta_casos WHERE campana = ? AND retiroId IS NULL ORDER BY id').all(CAMPANA)) {
    if (!/^\d+$/.test(r.numero)) continue;
    const k = STA.sinCeros(r.numero), l = m.get(k);
    if (l) l.push(r); else m.set(k, [r]);
  }
  return [...m.values()].filter((l) => l.length > 1).map((l) => l.sort((a, b) => a.numero.length - b.numero.length || a.id - b.id));
}
function _ficha(db, r) {
  const d = JSON.parse(r.datos), g = gestionesDeCaso(db, r.numero), u = g[g.length - 1];
  return { numero: r.numero, parte: STA.parteCaso(r), estado: estadoDe(r), estadoDesde: estadoDesde(r).slice(0, 19), entidad: String(d['Entidad'] || ''), servicio: String(d['Servicio'] || ''),
    carga: r.cargaFecha || '', asesora: STA.nombreAsesora(db, r.agenteId), gestiones: g.length, citas: g.reduce((s, x) => s + (x.citas || 0), 0), ultima: u ? { fg: u.fg, tipi: u.tipi, asesora: u.asesora } : null };
}
function _porQueNo(grupo, filas) {
  if (grupo.length > 2) return `Este número está en ${grupo.length} casos: solo se unen de a dos`;
  const [corto, largo] = grupo;
  const no = motivoRechazo(corto.numero, largo.numero);
  if (no) return 'No se puede unir: ' + no;
  const sin = filas.find((r) => r.estado !== 'gestionado');
  return sin ? `Solo se unen dos casos ya gestionados: ${sin.numero} no lo está` : '';
}
// Para la pantalla: las parejas de hoy, con lo que hay en cada caso y si se pueden unir.
function repetidas(db) {
  STA.asegurarTablas(db);
  return _repetidas(db).map((grupo) => {
    const filas = grupo.map((x) => casoPorId(db, x.id));
    return { seVa: grupo[0].numero, queda: grupo[grupo.length - 1].numero, porQueNo: _porQueNo(grupo, filas), casos: filas.map((r) => _ficha(db, r)) };
  });
}

const _cifras = (db) => {
  const r = STA.resumen(db);
  const g = db.prepare('SELECT COUNT(*) n, COALESCE(SUM(citas), 0) c FROM sta_gestiones WHERE campana = ? AND numero NOT IN (SELECT numero FROM sta_casos WHERE campana = ? AND retiroId IS NOT NULL)').get(CAMPANA, CAMPANA);
  return { casos: r.total, gestionados: r.gestionados, pendientes: r.pendientes, sinAsignar: r.sinAsignar, fuera: r.fueraGestion, guardadas: g.n, citasGuardadas: g.c, cuentan: r.gestionados + (r.gestionesHistorico || 0), citas: r.citas, agendas: r.agendas };
};
// Todo lo guardado, con los retirados: esto no puede cambiar nunca al unir ni al revertir.
const _todo = (db) => JSON.stringify([db.prepare('SELECT COUNT(*) n FROM sta_casos WHERE campana = ?').get(CAMPANA), db.prepare('SELECT COUNT(*) n, COALESCE(SUM(citas), 0) c FROM sta_gestiones WHERE campana = ?').get(CAMPANA)]);
// Lo que se mueve en las gráficas de un mes: codificación y asesora, antes y después. Las dos filas son las únicas que cambian.
function _cambian(db, antes, despues) {
  const m = new Map(), sumar = (r, i) => cuentan(r).forEach(([mes, tipi, ag, citas]) => { const k = JSON.stringify([mes, tipi, ag]), x = m.get(k) || { n: [0, 0], c: [0, 0] }; x.n[i]++; x.c[i] += citas; m.set(k, x); });
  antes.forEach((r) => sumar(r, 0)); despues.forEach((r) => sumar(r, 1));
  return [...m].filter(([, x]) => x.n[0] !== x.n[1] || x.c[0] !== x.c[1]).map(([k, x]) => { const [mes, tipi, ag] = JSON.parse(k); return { mes, tipi, asesora: STA.nombreAsesora(db, ag) || 'Sin dato', antes: x.n[0], despues: x.n[1], citasAntes: x.c[0], citasDespues: x.c[1] }; })
    .sort((a, b) => a.mes.localeCompare(b.mes) || a.tipi.localeCompare(b.tipi, 'es'));
}
const actualizar = (db, r) => db.prepare(`UPDATE sta_casos SET ${COLS_CASO.map((c) => c + ' = ?').join(', ')} WHERE id = ? AND campana = ?`).run(...COLS_CASO.map((c) => r[c]), r.id, CAMPANA).changes;

// El caso que se queda (q) con lo del que se va (s).
function _juntar(s, q, { hoy, por }) {
  const nueva = String(s.fg) > String(q.fg) ? s : q, vieja = nueva === s ? q : s, mandaS = estadoDesde(s) > estadoDesde(q) && !!estadoDe(s);
  const estado = mandaS || !estadoDe(q) ? estadoDe(s) : estadoDe(q), d = JSON.parse(q.datos);
  d['Estado'] = estado;
  const r = Object.assign({}, q, {
    datos: JSON.stringify(d), agenteId: nueva.agenteId, asignado: nueva.asignado, estado: 'gestionado', tipi: nueva.tipi, obs: nueva.obs, fg: nueva.fg, citas: nueva.citas, rell: nueva.rell,
    prev: JSON.stringify([...lista(s.prev), ...lista(q.prev), actualDe(vieja)].sort(porFecha('fg'))),
    hist: JSON.stringify([...lista(s.hist), ...lista(q.hist)].sort(porFecha('fecha')).concat([{ fecha: hoy, de: estado, a: estado, origen: 'union', por: quienes(por), unido: s.numero }])),
  });
  const ef = STA.efectoEstado(r, estado); // si el Estado ya no se gestiona, su «volver a llamar» se cierra, como en una carga
  if (ef) r.rell = ef.rell;
  return { r, estadoDe: estado === estadoDe(q) ? 'queda' : 'seVa' };
}

// Unir. dryRun = «Revisar». `respaldo` = la copia completa que hizo la ruta justo antes. `firma` = la de la revisión.
function unir(db, { seVa, queda, motivo, por, dryRun, respaldo, firma }) {
  STA.asegurarTablas(db);
  const no = motivoRechazo(seVa, queda);
  if (no) throw new StaError(400, 'No se puede unir: ' + no);
  const mot = typeof motivo === 'string' ? motivo.trim() : '';
  if (mot.length > MAX_MOTIVO) throw new StaError(400, `El motivo es muy largo (máximo ${MAX_MOTIVO} caracteres)`);
  if (!dryRun && !mot) throw new StaError(400, 'Escribe el motivo de la unión');
  const res = { dryRun: !!dryRun }, hoy = STA.ahora();
  let mov;
  STA.transaccionRevisable(db, dryRun, () => {
    const grupo = _repetidas(db).find((g) => g.some((x) => x.numero === seVa) && g.some((x) => x.numero === queda));
    if (!grupo) throw new StaError(409, 'Esos dos casos ya no están repetidos: vuelve a abrir la lista');
    const [s, q] = [seVa, queda].map((n) => casoPorId(db, grupo.find((x) => x.numero === n).id));
    const porQueNo = _porQueNo(grupo, [s, q]);
    if (porQueNo) throw new StaError(409, porQueNo);
    const gs = gestionesDeCaso(db, seVa), gq = gestionesDeCaso(db, queda);
    res.firma = crypto.createHash('sha256').update(JSON.stringify([s, q, gs, gq])).digest('hex');
    if (!dryRun && firma !== res.firma) throw new StaError(409, 'Los casos cambiaron desde la revisión: no se unió nada. Vuelve a revisar.');
    Object.assign(res, { seVa: _ficha(db, s), queda: _ficha(db, q) });
    const ds = JSON.parse(s.datos), dq = JSON.parse(q.datos);
    res.difieren = STA.CAMPOS.filter((c) => c !== 'Numero Autorizacion' && c !== 'Estado' && String(ds[c] == null ? '' : ds[c]) !== String(dq[c] == null ? '' : dq[c])).map((c) => ({ columna: c, seVa: String(ds[c] || ''), queda: String(dq[c] || '') }));
    const antes = _cifras(db), todo = _todo(db);
    const { r, estadoDe: deQuien } = _juntar(s, q, { hoy, por });
    mov = MOV.anotar(db, { motivo: 'unir', por, detalle: 'Unido a ' + queda }, () => {
      const retiroId = Number(db.prepare(`INSERT INTO sta_retiros (campana, fecha, archivo, motivo, por, conservarGestionados, pedidos, retirados, respaldo, createdAt) VALUES (?,?,?,?,?,0,1,1,?,?)`)
        .run(CAMPANA, hoy, ARCHIVO, `Unido a ${queda}` + (mot ? '. ' + mot : ''), quienes(por), respaldo ? String(respaldo).slice(0, 200) : null, new Date().toISOString()).lastInsertRowid);
      const ult = db.prepare('SELECT COALESCE(MAX(id), 0) n FROM sta_gestiones').get().n;
      const pasan = db.prepare('UPDATE sta_gestiones SET numero = ? WHERE campana = ? AND numero = ?').run(queda, CAMPANA, seVa).changes;
      if (actualizar(db, r) !== 1 || actualizar(db, Object.assign({}, s, { retiroId })) !== 1 || pasan !== gs.length) throw new StaError(409, 'La base cambió: no se unió nada. Vuelve a revisar.');
      res.unionId = Number(db.prepare(`INSERT INTO sta_uniones (campana, fecha, motivo, por, respaldo, quedaId, queda, quedaAntes, quedaDespues, seVaId, seVa, seVaAntes, retiroId, gestiones, ultGestion, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(CAMPANA, hoy, mot, quienes(por), respaldo ? String(respaldo).slice(0, 200) : null, q.id, queda, JSON.stringify(foto(q)), JSON.stringify(foto(r)), s.id, seVa, JSON.stringify(foto(s)), retiroId, JSON.stringify(gs.map((x) => x.id)), ult, new Date().toISOString()).lastInsertRowid);
    });
    const u = casoPorId(db, q.id), despues = _cifras(db), junto = gestionesDeCaso(db, queda), deS = new Set(gs.map((x) => x.id));
    // Nada se perdió: las mismas gestiones y citas guardadas, y todo lo de los dos casos está en el que se quedó.
    const citas = (x) => (x.citas || 0) + lista(x.prev).reduce((n, p) => n + (Number(p.citas) || 0), 0);
    if (_todo(db) !== todo || junto.length !== gs.length + gq.length || lista(u.prev).length !== lista(s.prev).length + lista(q.prev).length + 1 || citas(u) !== citas(s) + citas(q)
      || despues.guardadas !== antes.guardadas || despues.citasGuardadas !== antes.citasGuardadas || despues.casos !== antes.casos - 1 || despues.gestionados !== antes.gestionados - 1) throw new StaError(500, 'Las cuentas no cuadraron: no se unió nada');
    res.unido = Object.assign(_ficha(db, u), { estadoDe: deQuien, lista: junto.map((x) => ({ fg: x.fg, tipi: x.tipi, asesora: x.asesora, citas: x.citas || 0, de: deS.has(x.id) ? 'seVa' : 'queda' })) });
    res.cifras = { antes, despues };
    res.cambian = _cambian(db, [s, q], [u]);
  });
  if (dryRun) delete res.unionId;
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '') + `${seVa} ${dryRun ? 'se uniría' : 'se unió'} a ${queda}, que ${dryRun ? 'quedaría' : 'quedó'} con ${plural(res.unido.gestiones, 'gestión', 'gestiones')}, ${plural(res.unido.citas, 'cita', 'citas')} y Estado «${res.unido.estado || '(vacío)'}»`;
  return STA.conMovimientos(res, mov);
}

// «Revertir». Si el caso que se quedó no se movió, los dos quedan exactamente como estaban. Si tuvo cambios después (otra gestión, otro Estado,
// volvió a disponibles), esos se quedan en él y solo sale lo que era del otro.
const ACTUAL = ['agenteId', 'asignado', 'estado', 'tipi', 'obs', 'fg', 'citas'];
const nadie = (v) => (v == null ? null : v);
const mismaGestion = (a, b) => a.fg === b.fg && a.tipi === b.tipi && nadie(a.agente) === nadie(b.agente) && (Number(a.citas) || 0) === (Number(b.citas) || 0);
function _separar(q, s, antes, despues) {
  if (COLS_CASO.every((c) => q[c] === despues[c])) return Object.assign({}, q, antes);
  const r = Object.assign({}, q), da = JSON.parse(antes.datos), dd = JSON.parse(despues.datos), dq = JSON.parse(q.datos);
  for (const k of Object.keys(dd)) if (dq[k] === dd[k] && k in da) dq[k] = da[k];
  r.datos = JSON.stringify(dq);
  const nuevas = lista(q.hist).slice(lista(despues.hist).length);
  r.hist = nuevas.length ? JSON.stringify(lista(antes.hist).concat(nuevas)) : antes.hist;
  const prev = lista(q.prev), sacar = (g) => { const i = prev.findIndex((p) => mismaGestion(p, g)); if (i >= 0) prev.splice(i, 1); return i >= 0; };
  let actualDelOtro = false;
  for (const g of [...lista(s.prev), actualDe(s)]) {
    if (sacar(g)) continue;
    if (q.estado !== 'gestionado' || actualDelOtro || !mismaGestion(actualDe(q), g)) throw new StaError(409, 'El caso que se quedó cambió de una forma que no se puede separar: no se revirtió nada');
    actualDelOtro = true; // la actual todavía es la del otro: vuelve la que este tenía, que estaba entre las anteriores
  }
  if (actualDelOtro) {
    if (!sacar(actualDe(Object.assign({}, q, antes)))) throw new StaError(409, 'El caso que se quedó cambió de una forma que no se puede separar: no se revirtió nada');
    for (const c of ACTUAL.concat('rell')) r[c] = antes[c];
  }
  r.prev = prev.length ? JSON.stringify(prev) : null;
  const ef = STA.efectoEstado(r, estadoDe(r)); // lo que manda el Estado con el que queda, como en una carga
  if (ef) Object.assign(r, { estado: ef.estado, agenteId: ef.agenteId, asignado: ef.asignado, rell: ef.rell || null });
  return r;
}
function revertirUnion(db, { unionId, por, dryRun }) {
  STA.asegurarTablas(db);
  const txt = typeof unionId === 'number' || typeof unionId === 'string' ? String(unionId) : '';
  if (!/^\d{1,12}$/.test(txt)) throw new StaError(400, 'Unión inválida');
  const res = { dryRun: !!dryRun, unionId: Number(txt) };
  let mov;
  STA.transaccionRevisable(db, dryRun, () => {
    const u = db.prepare('SELECT * FROM sta_uniones WHERE campana = ? AND id = ?').get(CAMPANA, res.unionId);
    if (!u) throw new StaError(404, 'Esa unión no existe');
    if (u.revertidaAt) throw new StaError(409, 'Esa unión ya se revirtió');
    const q = casoPorId(db, u.quedaId), va = casoPorId(db, u.seVaId), ids = JSON.parse(u.gestiones); // sin q: se eliminó su carga; el otro vuelve igual
    if (!va || va.retiroId !== u.retiroId) throw new StaError(409, `${u.seVa} ya no está en la base: no se puede revertir`);
    if (q && q.retiroId != null) throw new StaError(409, `${q.numero} está retirado: devuelve primero ese retiro`);
    if (q && db.prepare('SELECT 1 FROM sta_uniones WHERE quedaId = ? AND id > ? AND revertidaAt IS NULL').get(q.id, u.id)) throw new StaError(409, `A ${q.numero} se le unió otro caso después: revierte primero esa unión`);
    const s = Object.assign({ id: va.id, numero: va.numero }, JSON.parse(u.seVaAntes)), queda = q ? q.numero : u.queda;
    s.datos = STA.conNumero(s.datos, s.numero);
    const antes = _cifras(db), todo = _todo(db), hoy = STA.ahora();
    const r = q && _separar(q, s, JSON.parse(u.quedaAntes), JSON.parse(u.quedaDespues));
    res.nuevas = db.prepare('SELECT COUNT(*) n FROM sta_gestiones WHERE campana = ? AND numero = ? AND id > ?').get(CAMPANA, queda, u.ultGestion).n;
    mov = MOV.anotar(db, { motivo: 'revertir_union', por, detalle: `${va.numero} y ${queda}` }, () => {
      const volver = db.prepare('UPDATE sta_gestiones SET numero = ? WHERE campana = ? AND id = ? AND numero = ?');
      let n = 0; for (const id of ids) n += volver.run(va.numero, CAMPANA, id, queda).changes;
      if (n !== ids.length || (q && actualizar(db, r) !== 1) || actualizar(db, s) !== 1) throw new StaError(409, 'La base cambió: no se revirtió nada');
    });
    db.prepare('UPDATE sta_retiros SET devueltoAt = ?, devueltoPor = ?, devueltos = 1 WHERE id = ?').run(hoy, quienes(por), u.retiroId);
    db.prepare('UPDATE sta_uniones SET revertidaAt = ?, revertidaPor = ? WHERE id = ?').run(hoy, quienes(por), u.id);
    STA.marcarCompleta(db); // el que se había ido conserva su id: la próxima lectura del supervisor es la completa
    const despues = _cifras(db);
    if (_todo(db) !== todo || despues.guardadas !== antes.guardadas || despues.citasGuardadas !== antes.citasGuardadas || despues.casos !== antes.casos + 1) throw new StaError(500, 'Las cuentas no cuadraron: no se revirtió nada');
    Object.assign(res, { seVa: _ficha(db, casoPorId(db, s.id)), queda: q ? _ficha(db, casoPorId(db, q.id)) : { numero: u.queda, gestiones: gestionesDeCaso(db, u.queda).length, noEsta: true }, cifras: { antes, despues } });
  });
  res.mensaje = (dryRun ? 'Revisión (no se cambió nada): ' : '') + `${res.seVa.numero} ${dryRun ? 'volvería' : 'volvió'} a ser un caso aparte, con ${plural(res.seVa.gestiones, 'gestión', 'gestiones')}; `
    + (res.queda.noEsta ? `${res.queda.numero} ya no está en la base` : `${res.queda.numero} ${dryRun ? 'quedaría' : 'quedó'} con ${res.queda.gestiones}` + (res.nuevas ? ` (${plural(res.nuevas, 'es posterior', 'son posteriores')} a la unión)` : ''));
  return STA.conMovimientos(res, mov);
}

// Las uniones hechas, de la más nueva a la más vieja.
function uniones(db) {
  STA.asegurarTablas(db);
  return db.prepare('SELECT id, fecha, queda, seVa, motivo, por, respaldo, gestiones, revertidaAt, revertidaPor FROM sta_uniones WHERE campana = ? ORDER BY id DESC').all(CAMPANA)
    .map((u) => Object.assign(u, { gestiones: JSON.parse(u.gestiones).length }));
}

module.exports = { repetidas, unir, revertirUnion, uniones, MAX_MOTIVO };
