// routes/dashboards.js — Dashboards de cliente: configuracion, cargas de
// datos operativos por Excel, y el render generico (incluye a los
// adaptadores de Inventario/Gerencia/Gestion Humana). Extraido de
// server.js (Radiografia InConexion, #3): solo se movio el cableado HTTP,
// sin tocar ninguna regla de negocio.
const express = require('express');
const db = require('../db');
const { requireActor, isFullAdmin, can, canLoadData, canLoadAnyModule, campaignAccess, supervisorCarga, esCampanaInterna } = require('../auth');

// Fase 283: las cargas genericas (dashboard_cargas) las hace quien tiene cargarDatos
// (global, como siempre) o un SUPERVISOR con clientes supervisados -- a ese, solo
// de SUS clientes (POST/DELETE ya exigen clienteAccess; GET se filtra abajo).
function requireCargaGenerica(req, res, next) {
  requireActor(req, res, () => {
    if (!canLoadData(req.actor) && !supervisorCarga(req.actor)) {
      return res.status(403).json({ error: 'Sin permiso para cargar datos de dashboards' });
    }
    next();
  });
}
const { validate, schemas } = require('../validation');
const secciones = require('../dashboard-secciones');
const { ADAPTERS } = require('../dashboard-adapters');
const { recalcularResumenOrlantDesdeTrafico } = require('../resumen-orlant-trafico');
const { obtenerUltimaActualizacion } = require('../ultima-actualizacion');
const clientesRegistro = require('../clientes-registro');
const { tablerosDirectos, tablerosPiloto } = require('./orlant-nuevo');
const { wrap, nowStr, logEvent, actorLabel } = require('./shared');

const router = express.Router();

router.use(['/dashboard', '/dashboards'], (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Fase 72 (hallazgo H1): antes esta funcion tambien daba acceso a
// canLoadData(actor) -- eso hacia que CUALQUIER usuario con el permiso
// global `cargarDatos` (p.ej. el rol REPORTES, que SIEMPRE lo tiene) pudiera
// leer el dashboard RENDERIZADO de un cliente al que nunca se le dio acceso
// (ver GET /dashboard/:cliente mas abajo), cambiando el nombre en la URL.
// Historial de /dashboard/cargas (Gestion de base): la Fase 81 acoto GET
// (el CONTENIDO, no la metadata -- ver toCarga) y DELETE a clienteAccess;
// dejo POST (subir/reemplazar) a proposito como pendiente de decision,
// documentado como "cargarDatos sigue siendo global". La Fase 82 cierra
// ese hueco: POST tambien exige clienteAccess al cliente puntual del
// body -- isFullAdmin (admin maestro o rol ADMIN) sigue sin restriccion,
// ningun otro rol (REPORTES incluido) puede subir a un cliente fuera de
// su cliente_/campana_.
function clienteAccess(actor, cliente) {
  // Retiro del 04/12/2026: una campaña retirada (`activo = 0` en el registro) no se abre, ni para el administrador.
  if (clientesRegistro.esCampanaRetirada(db, cliente)) return false;
  if (isFullAdmin(actor)) return true;
  if (!actor || !actor.perms) return false;
  if (esCampanaInterna(cliente)) return false; // Fase W1: replica interna, solo el administrador completo
  return (
    actor.perms['cliente_' + cliente] === true || actor.perms['campana_' + cliente] === true
  );
}

// Fase 81 (hallazgo real, probado en vivo: demo_reportes -- SIN
// cliente_/campana_ para "HOSPITAL LA MARIA" -- leyo las filas COMPLETAS
// de esa campana via GET /dashboard/cargas?cliente=HOSPITAL LA MARIA,
// porque esa ruta solo exige requireDataLoader/cargarDatos GLOBAL, nunca
// clienteAccess para el cliente puntual -- a proposito, para que
// quien gestiona cargas vea que YA se cargo en CUALQUIER cliente sin
// tener que pedir acceso a cada uno (pantalla interna de gestion,
// comentario de la Fase 72 mas abajo). El problema no era esa vista
// global en si, sino que tambien mandaba el CONTENIDO de cada fila
// (nombres de asesor/entidad, cifras) de clientes a los que el actor no
// tiene acceso -- y la UI (cargas.js, renderCargasExistentes) NUNCA lee
// ese contenido, solo `filas.length`. `incluirFilas` deja pasar el
// contenido completo solo si el actor tiene clienteAccess a ESE cliente
// puntual; si no, viaja `filas: []` + `filasCount` (mismo conteo, sin el
// contenido) -- la pantalla de gestion sigue mostrando que existe la
// carga y cuantas filas trae, pero no fugan datos de otro cliente.
// Revisión S10 (14/12/2026, decisión del usuario): la vista global se acabó. GET /dashboard/cargas ya no lista las
// cargas de los clientes sin acceso, ni su metadata; solo el administrador completo ve todas. `incluirFilas` queda
// para las campañas retiradas, que el administrador sigue viendo en la lista sin su contenido.
function toCarga(row, incluirFilas = true) {
  const filas = JSON.parse(row.filas || '[]');
  return {
    id: row.id,
    cliente: row.cliente,
    seccion: row.seccion,
    cadencia: row.cadencia,
    periodo: row.periodo,
    filas: incluirFilas ? filas : [],
    filasCount: filas.length,
    archivoNombre: row.archivoNombre || '',
    cargadoPorNombre: row.cargadoPorNombre || '',
    cargadoEn: row.cargadoEn,
  };
}

// ── Configuracion de dashboards (Fase 3): la fuente de verdad de que
// secciones y paneles tiene cada dashboard de cliente.
function getConfigRow(cliente) {
  return db.prepare('SELECT * FROM dashboards_config WHERE cliente = ? AND activo = 1').get(cliente);
}
function toConfig(row) {
  return {
    cliente: row.cliente,
    titulo: row.titulo,
    vista: row.vista ? JSON.parse(row.vista) : null,
    secciones: JSON.parse(row.secciones || '{}'),
    layout: JSON.parse(row.layout || '{}'),
    updatedAt: row.updatedAt,
  };
}
function seccionSpec(cliente, seccionKey) {
  const row = getConfigRow(cliente);
  if (!row) return null;
  const secs = JSON.parse(row.secciones || '{}');
  return secs[seccionKey] || null;
}

// Clientes que tienen dashboard configurado.
// Fase 153 (Paso 1): devuelve tambien las listas del registro de clientes
// (clientes-registro.js), que reemplazan a las fijas de constants.js:
// listaClientes = CLIENTES_LIST y campanasCalidad = CAMPANAS_CALIDAD.
// Paso 2: y el registro (modulos, parametros y logo de cada cliente) para
// las listas por modulo del navegador (registro-clientes.js). Es
// configuracion, nunca datos de la operacion.
// Fase 154: cada persona recibe solo los clientes a los que tiene acceso
// (clienteAccess); la lista completa es del administrador y de quien
// gestiona usuarios (la necesita para asignar clientes) -- mismo criterio
// que GET /users.
router.get(
  '/dashboard/clientes',
  requireActor,
  wrap((req, res) => {
    const a = req.actor;
    const veTodos = isFullAdmin(a) || can(a, 'gestionPermisos') || can(a, 'crearUsuarios') || can(a, 'editarUsuarios');
    // Fase W1: quien gestiona usuarios ve todos los clientes MENOS los internos (solo el admin completo).
    // Fase 354: el cliente con sedes (Hospital La Maria) tambien es «suyo» si ve alguna de sus sedes.
    const sedesDe = (c) => (clientesRegistro.leerRegistro(db).find((x) => x.nombre === c) || { parametros: {} }).parametros.sedes || [];
    const suyo = (c) => (veTodos && (isFullAdmin(a) || !esCampanaInterna(c))) || clienteAccess(a, c) ||
      sedesDe(c).some((x) => x && typeof x.campana === 'string' && clienteAccess(a, x.campana));
    const rows = db.prepare('SELECT cliente FROM dashboards_config WHERE activo = 1 ORDER BY cliente').all();
    // Retiro del 04/12/2026: el tablero de una campaña retirada sale de «Cargar datos» y no se puede abrir (las demás
    // listas ya la dejan fuera: salen del registro, que solo lee `activo = 1`).
    res.json({
      clientes: rows.map((r) => r.cliente).filter((c) => !clientesRegistro.esCampanaRetirada(db, c)).filter(suyo),
      listaClientes: clientesRegistro.listaClientes(db).filter(suyo),
      campanasCalidad: clientesRegistro.campanasCalidad(db).filter(suyo),
      registro: clientesRegistro.registroParaNavegador(db).filter((c) => suyo(c.nombre)),
      // 21/12/2026: tableros que abre directo desde su tarjeta (Infondo y Clínica Bivett), aunque la campaña no esté en sus
      // listas (Gerencia los ve por su rol). Solo dice a cuáles entra: cada ruta vuelve a exigir el permiso.
      tableros: tablerosDirectos(a),
      piloto: tablerosPiloto(a), // 22/12/2026: tablero nuevo en prueba (Clínica Aurora): solo dice si sale el botón «Nuevo»
    });
  })
);

// Fase 131 (Parte 4, pedido explicito): "Ultima actualizacion" visible en
// cada dashboard -- la carga mas reciente de ESE cliente, en cualquiera de
// las fuentes de datos reales (ver ultima-actualizacion.js). Mismo gate
// que ver el dashboard en si (clienteAccess) -- quien puede abrir el
// dashboard de un cliente puede ver cuando se actualizo por ultima vez.
router.get(
  '/dashboard/ultima-actualizacion',
  requireActor,
  validate(schemas.ultimaActualizacionQuery, 'query'),
  wrap((req, res) => {
    const cliente = req.query.campana;
    if (!ADAPTERS[cliente] && !getConfigRow(cliente)) {
      return res.status(404).json({ error: 'Ese cliente no tiene dashboard configurado' });
    }
    if (!clienteAccess(req.actor, cliente) && !tablerosDirectos(req.actor).includes(cliente)) {
      return res.status(403).json({ error: 'Sin acceso a este dashboard' });
    }
    res.json(obtenerUltimaActualizacion(db, cliente));
  })
);

// Definicion de las secciones de un cliente (para armar plantillas y el
// formulario de carga -- solo estructura/etiquetas, nunca datos reales de
// ningun cliente). Fase 81 (hallazgo real): no tenia ningun gate mas alla de
// "estar logueado" -- cualquier rol, incluso sin cargarDatos, podia pedir la
// plantilla de un cliente ajeno. La pantalla que la usa (openCargas,
// cargas.js) ya exige cargarDatos del lado del navegador; esto lo exige
// tambien del lado del servidor, que es lo que de verdad protege.
// Fase 153 (PR 5): tambien la pide la pantalla de carga que abre el Centro
// para un CALIDAD con su permiso cargar_<modulo> -- a ese, solo de sus
// clientes. Quien tiene cargarDatos sigue igual.
router.get(
  '/dashboard/secciones/:cliente',
  requireActor,
  wrap((req, res) => {
    if (!canLoadData(req.actor) && !(canLoadAnyModule(req.actor) && campaignAccess(req.actor, req.params.cliente))) {
      return res.status(403).json({ error: 'Sin permiso para cargar datos de dashboards' });
    }
    const row = getConfigRow(req.params.cliente);
    if (!row) return res.status(404).json({ error: 'Ese cliente no tiene dashboard configurado' });
    res.json({ cliente: req.params.cliente, secciones: JSON.parse(row.secciones || '{}') });
  })
);

// Cargas existentes (para la pantalla de carga). Solo quien puede cargar.
router.get(
  '/dashboard/cargas',
  requireCargaGenerica,
  wrap((req, res) => {
    const { cliente, seccion } = req.query;
    let rows;
    if (cliente && seccion) {
      rows = db
        .prepare(
          'SELECT * FROM dashboard_cargas WHERE cliente = ? AND seccion = ? ORDER BY periodo DESC'
        )
        .all(cliente, seccion);
    } else if (cliente) {
      rows = db
        .prepare('SELECT * FROM dashboard_cargas WHERE cliente = ? ORDER BY seccion, periodo DESC')
        .all(cliente);
    } else {
      rows = db.prepare('SELECT * FROM dashboard_cargas ORDER BY cliente, seccion, periodo DESC').all();
    }
    // Fase 283: el supervisor (sin cargarDatos) solo ve las cargas de sus clientes.
    // Revisión S10 (14/12/2026): ahora también quien tiene cargarDatos (REPORTES, CALIDAD con el permiso…): ve solo las
    // cargas de los clientes a los que tiene acceso, ni siquiera su metadata (archivo, quién cargó, periodo, filas) de los
    // demás. El administrador completo sigue viéndolas todas (clienteAccess solo le quita las campañas retiradas, que ya
    // tampoco se le abren: conserva la metadata de esas como antes, sin el contenido).
    if (!isFullAdmin(req.actor)) rows = rows.filter((row) => clienteAccess(req.actor, row.cliente));
    res.json(rows.map((row) => toCarga(row, clienteAccess(req.actor, row.cliente))));
  })
);

// ── Configuracion de dashboards — CRUD (crear un dashboard = insertar aqui) ──
router.get(
  '/dashboards/config',
  requireActor,
  wrap((req, res) => {
    if (!isFullAdmin(req.actor)) {
      return res.status(403).json({ error: 'Solo el administrador puede ver la configuracion de dashboards' });
    }
    const rows = db.prepare('SELECT * FROM dashboards_config ORDER BY cliente').all();
    res.json(
      rows.map((r) => {
        const layout = JSON.parse(r.layout || '{}');
        return {
          cliente: r.cliente,
          titulo: r.titulo,
          activo: !!r.activo,
          tabs: (layout.tabs || []).length,
          paneles: (layout.tabs || []).reduce((a, t) => a + (t.panels || []).length, 0),
          updatedAt: r.updatedAt,
        };
      })
    );
  })
);

router.get(
  '/dashboards/config/:cliente',
  requireActor,
  wrap((req, res) => {
    if (!isFullAdmin(req.actor)) {
      return res.status(403).json({ error: 'Solo el administrador puede ver la configuracion de dashboards' });
    }
    const row = getConfigRow(req.params.cliente);
    if (!row) return res.status(404).json({ error: 'Ese cliente no tiene dashboard configurado' });
    res.json(toConfig(row));
  })
);

router.post(
  '/dashboards/config',
  requireActor,
  validate(schemas.dashboardConfigBody),
  wrap((req, res) => {
    if (!isFullAdmin(req.actor)) {
      return res.status(403).json({ error: 'Solo el administrador puede crear dashboards' });
    }
    const b = req.body;
    if (db.prepare('SELECT id FROM dashboards_config WHERE cliente = ?').get(b.cliente)) {
      return res.status(409).json({ error: 'Ya existe un dashboard para ese cliente' });
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
       VALUES (@cliente,@titulo,@vista,@secciones,@layout,1,@now,@now)`
    ).run({
      cliente: b.cliente,
      titulo: b.titulo,
      vista: b.vista ? JSON.stringify(b.vista) : null,
      secciones: JSON.stringify(b.secciones),
      layout: JSON.stringify(b.layout),
      now,
    });
    logEvent('DASHBOARD_CONFIG', { nombre: b.cliente, user: '-', rol: 'dashboard' }, actorLabel(req.actor), b.titulo);
    res.status(201).json(toConfig(getConfigRow(b.cliente)));
  })
);

router.put(
  '/dashboards/config/:cliente',
  requireActor,
  validate(schemas.dashboardConfigBody),
  wrap((req, res) => {
    if (!isFullAdmin(req.actor)) {
      return res.status(403).json({ error: 'Solo el administrador puede editar dashboards' });
    }
    const row = db.prepare('SELECT * FROM dashboards_config WHERE cliente = ?').get(req.params.cliente);
    if (!row) return res.status(404).json({ error: 'Dashboard no encontrado' });
    const b = req.body;
    db.prepare(
      `UPDATE dashboards_config SET titulo=?, vista=?, secciones=?, layout=?, updatedAt=? WHERE cliente=?`
    ).run(
      b.titulo,
      b.vista ? JSON.stringify(b.vista) : null,
      JSON.stringify(b.secciones),
      JSON.stringify(b.layout),
      new Date().toISOString(),
      req.params.cliente
    );
    logEvent('DASHBOARD_CONFIG_EDIT', { nombre: req.params.cliente, user: '-', rol: 'dashboard' }, actorLabel(req.actor), b.titulo);
    res.json(toConfig(getConfigRow(req.params.cliente)));
  })
);

router.delete(
  '/dashboards/config/:cliente',
  requireActor,
  wrap((req, res) => {
    if (!isFullAdmin(req.actor)) {
      return res.status(403).json({ error: 'Solo el administrador puede eliminar dashboards' });
    }
    const row = db.prepare('SELECT * FROM dashboards_config WHERE cliente = ?').get(req.params.cliente);
    if (!row) return res.status(404).json({ error: 'Dashboard no encontrado' });
    db.prepare('DELETE FROM dashboards_config WHERE cliente = ?').run(req.params.cliente);
    // NUNCA se borra dashboard_cargas aqui (bug real encontrado 2026-09-16,
    // ver docs/ARQUITECTURA.md §4): borrar/recrear la CONFIGURACION de un
    // dashboard (KPIs, secciones, layout) no debe destruir los EXCEL ya
    // cargados de ningun periodo -- son dos ciclos de vida independientes.
    // Si se vuelve a crear un dashboard para el mismo `cliente` (a mano o
    // por el auto-sembrado "solo si no existe"), sus cargas siguen ahi y
    // se ven de inmediato, sin tener que volver a subir nada.
    logEvent('DASHBOARD_CONFIG_DEL', { nombre: req.params.cliente, user: '-', rol: 'dashboard' }, actorLabel(req.actor), '');
    res.json({ ok: true });
  })
);

// Todos los datos operativos de un cliente, agrupados por seccion (los lee el dashboard).
router.get(
  '/dashboard/:cliente',
  requireActor,
  wrap((req, res) => {
    const cliente = req.params.cliente;

    // M4 (Fase A4): Inventario y Gerencia usan el mismo renderer generico, pero
    // sus datos salen de sus tablas propias (no de dashboard_cargas).
    const adapter = ADAPTERS[cliente];
    if (adapter) {
      if (!isFullAdmin(req.actor) && (adapter.soloAdmin || !can(req.actor, adapter.permiso))) {
        return res.status(403).json({ error: `Sin acceso al modulo de ${adapter.permiso}` });
      }
      return res.json({ cliente, config: adapter.config, secciones: adapter.build(db) });
    }

    if (!getConfigRow(cliente)) {
      return res.status(404).json({ error: 'Ese cliente no tiene dashboard configurado' });
    }
    if (!clienteAccess(req.actor, cliente)) {
      return res.status(403).json({ error: 'Sin acceso a este dashboard' });
    }
    // Fase 354: el tablero del padre de un cliente con sedes («Sin sede»: lo cargado antes de
    // separar las sedes) es solo del administrador; los demas eligen su sede.
    // Fase 354b: salvo que la opcion «Datos anteriores» del padre este prendida (solo lectura).
    if (!isFullAdmin(req.actor) && clientesRegistro.tieneSedes(db, cliente) && !clientesRegistro.datosAnterioresVisibles(db, cliente)) {
      return res.status(403).json({ error: 'Elija la sede para ver este tablero' });
    }
    const rows = db
      .prepare('SELECT * FROM dashboard_cargas WHERE cliente = ? ORDER BY periodo')
      .all(cliente);
    const porSeccion = {};
    // clienteAccess ya se verifico arriba para `cliente` -- SIEMPRE incluye
    // el contenido. (Nota Fase 81: nunca usar `.map(toCarga)` a secas --
    // Array.prototype.map manda el INDICE como 2do argumento, que ahora
    // colisiona con el parametro `incluirFilas` de toCarga; el indice 0 es
    // falsy y vaciaba en silencio la primera fila de cada cliente.)
    rows.map((row) => toCarga(row, true)).forEach((c) => {
      (porSeccion[c.seccion] = porSeccion[c.seccion] || []).push(c);
    });
    res.json({ cliente, config: toConfig(getConfigRow(cliente)), secciones: porSeccion });
  })
);

// Fase 82 (cierra el hueco que la Fase 81 dejo a proposito abierto,
// documentado como pendiente de decision): SUBIR datos de un cliente
// ahora exige clienteAccess a ESE cliente puntual, igual que GET/DELETE
// desde la Fase 81 -- ya no basta con el permiso GLOBAL cargarDatos.
// isFullAdmin (admin maestro o rol ADMIN) sigue sin restriccion, via el
// propio clienteAccess (ver mas arriba). Un rol acotado (ej. REPORTES con
// solo unas campanas) ya no puede subir/reemplazar datos de un cliente
// fuera de su lista.
router.post(
  '/dashboard/cargas',
  requireCargaGenerica,
  validate(schemas.cargaBody),
  wrap((req, res) => {
    const b = req.body;
    if (!clienteAccess(req.actor, b.cliente)) {
      return res.status(403).json({ error: 'Sin acceso a este cliente' });
    }
    // Fase 354: un cliente con sedes se carga por sede (Hospital La Maria).
    if (clientesRegistro.tieneSedes(db, b.cliente)) return res.status(400).json({ error: require('../auth').errorElegirSede(b.cliente).message });
    const spec = seccionSpec(b.cliente, b.seccion);
    if (!spec) return res.status(400).json({ error: 'Cliente o seccion desconocidos' });
    if (!secciones.periodoValido(spec.periodo, b.periodo)) {
      return res.status(400).json({
        error:
          spec.periodo === 'mes'
            ? 'El periodo debe tener formato AAAA-MM'
            : spec.periodo === 'dia'
              ? 'El periodo debe tener formato AAAA-MM-DD'
              : 'Formato de periodo invalido',
      });
    }
    const norm = secciones.normalizarFilas(spec, b.filas);
    if (!norm.ok) {
      return res.status(400).json({ error: norm.errores[0], detalles: norm.errores });
    }
    const now = nowStr();
    const existing = db
      .prepare('SELECT * FROM dashboard_cargas WHERE cliente = ? AND seccion = ? AND periodo = ?')
      .get(b.cliente, b.seccion, b.periodo);
    // Ya hay una carga para este cliente/seccion/periodo y no se pidio
    // reemplazar -> avisar, no sobrescribir en silencio (feedback Edwin 3.1).
    if (existing && !b.reemplazar) {
      return res.status(409).json({
        error: `Ya existe una carga para ${b.cliente} / ${b.seccion} / ${b.periodo}.`,
        yaExiste: true,
        cliente: b.cliente,
        seccion: b.seccion,
        periodo: b.periodo,
        cargadoPorNombre: existing.cargadoPorNombre,
        cargadoEn: existing.cargadoEn,
        filasActuales: (() => { try { return JSON.parse(existing.filas || '[]').length; } catch (_) { return null; } })(),
      });
    }
    const payload = {
      cliente: b.cliente,
      seccion: b.seccion,
      cadencia: b.cadencia,
      periodo: b.periodo,
      filas: JSON.stringify(norm.filas),
      archivoNombre: b.archivoNombre || null,
      cargadoPor: req.actor.isMasterAdmin ? null : req.actor.id,
      cargadoPorNombre: req.actor.nombre,
      cargadoEn: now,
    };
    let id;
    if (existing) {
      db.prepare(
        `UPDATE dashboard_cargas SET cadencia=@cadencia, filas=@filas, archivoNombre=@archivoNombre,
           cargadoPor=@cargadoPor, cargadoPorNombre=@cargadoPorNombre, cargadoEn=@cargadoEn
         WHERE id=@id`
      ).run({ ...payload, id: existing.id });
      id = existing.id;
    } else {
      const info = db
        .prepare(
          `INSERT INTO dashboard_cargas
             (cliente, seccion, cadencia, periodo, filas, archivoNombre, cargadoPor, cargadoPorNombre, cargadoEn)
           VALUES (@cliente,@seccion,@cadencia,@periodo,@filas,@archivoNombre,@cargadoPor,@cargadoPorNombre,@cargadoEn)`
        )
        .run(payload);
      id = info.lastInsertRowid;
    }

    // Fase 39: Trafico es la fuente de verdad para llamadas_3p/
    // nivel_atencion_3p/llamadas_general/nivel_atencion_general de ORLANT --
    // si esta carga manual de "resumen" trae sus propios valores para esos 4
    // campos, se re-aplican de inmediato los que ya calculo Trafico (si hay
    // datos de Trafico para este mes; si no hay, no hace nada y los valores
    // recien subidos a mano quedan tal cual, igual que hoy). El resto de
    // columnas de esta carga (whatsapp, agendas, citas, etc.) no se tocan.
    if (b.cliente === 'ORLANT' && b.seccion === 'resumen') {
      recalcularResumenOrlantDesdeTrafico(db, b.periodo, now);
    }

    const row = db.prepare('SELECT * FROM dashboard_cargas WHERE id = ?').get(id);
    logEvent(
      existing ? 'DASHBOARD_CARGA_EDIT' : 'DASHBOARD_CARGA',
      { nombre: b.cliente, user: '-', rol: b.seccion },
      actorLabel(req.actor),
      `${b.periodo} — ${norm.filas.length} fila(s)`
    );
    res.status(existing ? 200 : 201).json(toCarga(row));
  })
);

router.delete(
  '/dashboard/cargas/:id',
  requireCargaGenerica,
  validate(schemas.idParamSchema, 'params'),
  wrap((req, res) => {
    const row = db.prepare('SELECT * FROM dashboard_cargas WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Carga no encontrada' });
    // Fase 81 (hallazgo real): a diferencia de GET/POST /dashboard/cargas
    // (deliberadamente globales a cargarDatos, ver el comentario de la
    // Fase 72 mas arriba; POST se acoto en la Fase 82 y GET en la revisión
    // S10 del 14/12/2026), BORRAR nunca estuvo documentado como global -- un
    // usuario con cargarDatos pero sin cliente_/campana_ de ESTE cliente
    // podia borrar la carga de otro cliente adivinando/enumerando el id.
    if (!clienteAccess(req.actor, row.cliente)) {
      return res.status(403).json({ error: 'Sin acceso a este cliente' });
    }
    db.prepare('DELETE FROM dashboard_cargas WHERE id = ?').run(row.id);
    logEvent(
      'DASHBOARD_CARGA_DEL',
      { nombre: row.cliente, user: '-', rol: row.seccion },
      actorLabel(req.actor),
      row.periodo
    );
    res.json({ ok: true });
  })
);

module.exports = router;
