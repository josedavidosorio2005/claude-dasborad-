// inv-vinculo.js — P3 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el vínculo entre los dos módulos de Edwin.
// En su HTML cada uno leía del navegador las llaves del otro; aquí, del servidor, con lo mínimo y en SOLO LECTURA:
//   - Inventario ← Gestión humana (administrador y SISTEMAS): quién es cada persona, si está activa y sus ausencias de
//     hoy en adelante. Nunca salario, EPS, contacto de emergencia, diagnóstico ni el TIPO de novedad;
//   - Gestión humana ← Inventario (administrador y GESTION_HUMANA): qué tiene cada agente, tipo y código. Sin seriales,
//     precios ni especificaciones. Con esto vuelve a funcionar el aviso del retiro.
// Aquí no hay reglas: solo se recorta. Las reglas son las de su código (inventario-gh.js y talento-humano-app.js).
'use strict';

const crypto = require('crypto');

const EMPLEADOS = 'inconexion_gh_empleados_v1';
const CLAVES_GH = [EMPLEADOS, EMPLEADOS + '_vac', EMPLEADOS + '_nov'];
const TIPOS = ['portatil', 'torre', 'monitor', 'diadema', 'teclado', 'mouse'];
// Lo que su código no cuenta como elemento o ya usa para otra cosa.
const RESERVADAS = [...TIPOS, 'agentes', 'asig', 'actas', 'log', 'admin', 'lists', 'historial'];

function lista(texto) {
  if (!texto) return [];
  try { const v = JSON.parse(texto); return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []; } catch (e) { return []; }
}
const texto = (v, n) => (v === null || v === undefined || typeof v === 'object' ? '' : String(v).slice(0, n || 120));
const fecha = (v) => (/^\d{4}-\d{2}-\d{2}/.test(texto(v)) ? texto(v).slice(0, 10) : '');
// El código interno de la persona pasa al Inventario, que solo acepta códigos (inventario-api.js, revisarCopia).
function codigo(v) {
  const s = texto(v, 200);
  if (!s) return '';
  return /^[\w.:-]{1,60}$/.test(s) ? s : 'x' + crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
}
function hoyColombia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// ── Inventario ← Gestión humana ──
// rev: cambia cuando Gestión humana guarda alguna de las 3 (para no mandar todo si nada cambió).
function revGH(db) {
  return db.prepare('SELECT COALESCE(SUM(version), 0) n FROM gh_estado WHERE clave IN (?,?,?)').get(...CLAVES_GH).n;
}
function paraInventario(db, hoy) {
  hoy = hoy || hoyColombia();
  const de = (clave) => { const f = db.prepare('SELECT valor FROM gh_estado WHERE clave = ?').get(clave); return lista(f && f.valor); };
  const empleados = [], activos = new Set();
  for (const e of de(CLAVES_GH[0])) {
    const id = codigo(e.id);
    if (!id) continue;
    const p = { id, nombre: texto(e.nombre), numId: texto(e.numId, 40), centro: texto(e.centro), cargo: texto(e.cargo), sede: texto(e.sede), estado: texto(e.estado, 40) };
    if (p.estado === 'Retirado') p.fRetiro = fecha(e.fRetiro);
    else { p.celular = texto(e.celular, 40); activos.add(id); }
    empleados.push(p);
  }
  // De quien sigue en la empresa y sin lo que ya pasó. Un retirado no necesita más que su estado.
  const ausencias = (l) => l.filter((x) => !x.anulada && fecha(x.fIni))
    .map((x) => ({ empId: codigo(x.empId), tipo: x.tipo, fIni: fecha(x.fIni), fFin: fecha(x.fFin) }))
    .filter((x) => activos.has(x.empId) && (x.fFin || x.fIni) >= hoy);
  return {
    rev: revGH(db),
    empleados,
    vac: ausencias(de(CLAVES_GH[1])).filter((x) => x.tipo === 'Disfrute'),
    nov: ausencias(de(CLAVES_GH[2])).map((x) => ({ empId: x.empId, fIni: x.fIni, fFin: x.fFin })),
  };
}

// ── Gestión humana ← Inventario ──
// La misma forma que lee su función equiposSistemas: { agentes: [...], <tipo>: [{ agenteId, codigo }] }.
function codigoDe(r) {
  for (const k of ['codigo', 'codigom', 'codigodiadema', 'codigotcd', 'codigomouse', ...Object.keys(r).filter((x) => /^codigo/.test(x))]) if (r[k]) return texto(r[k]);
  return '';
}
function paraTalentoHumano(db) {
  const secciones = {};
  for (const f of db.prepare('SELECT seccion, valor FROM inv_estado').all()) secciones[f.seccion] = f.valor;
  const agentes = lista(secciones.agentes).map((a) => ({ id: codigo(a.id), cedula: texto(a.cedula, 40), nombre: texto(a.nombre) })).filter((a) => a.id);
  const ids = new Set(agentes.map((a) => a.id));
  const out = { agentes };
  const poner = (seccion, nombre) => {
    const l = lista(secciones[seccion]).filter((r) => r.agenteId && !r.equipoId && ids.has(codigo(r.agenteId)))
      .map((r) => ({ agenteId: codigo(r.agenteId), codigo: codigoDe(r) }));
    if (l.length) out[nombre] = l;
  };
  for (const t of TIPOS) poner(t, t);
  // Un tipo propio se guarda con un código (t + 7 letras); su código muestra el nombre de la sección, así que va el del tipo.
  for (const t of lista(secciones.tipos)) {
    const clave = texto(t.key, 40), nombre = texto(t.one || t.label, 60).trim();
    if (/^t[a-z0-9]{1,20}$/.test(clave)) poner(clave, nombre && !RESERVADAS.includes(nombre.toLowerCase()) && !Object.prototype.hasOwnProperty.call(out, nombre) && nombre !== '__proto__' ? nombre : clave);
  }
  return out;
}

// 31/12/2026: el correo de la ficha de una persona del Inventario, si sigue en la empresa. SOLO para que el servidor le envíe el aviso de su solicitud
// (soporte-correo.js): no sale al navegador ni al Inventario. Se llega por el vínculo guardado (ghId), nunca por el nombre.
function correoDePersona(db, personaId) {
  const inv = db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'agentes'").get(), gh = db.prepare('SELECT valor FROM gh_estado WHERE clave = ?').get(EMPLEADOS);
  const a = lista(inv && inv.valor).find((x) => codigo(x.id) === personaId), id = a && codigo(a.ghId);
  const e = id ? lista(gh && gh.valor).find((x) => codigo(x.id) === id) : null;
  return e && texto(e.estado, 40) !== 'Retirado' ? texto(e.correo, 254).trim() || null : null;
}

module.exports = { CLAVES_GH, paraInventario, paraTalentoHumano, revGH, correoDePersona };
