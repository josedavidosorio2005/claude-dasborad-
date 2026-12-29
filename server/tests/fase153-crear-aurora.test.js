// fase153-crear-aurora.test.js — Fase 153 (P3): CLINICA AURORA desde la
// plantilla de cliente, por migracion idempotente que corre DESPUES de
// fase134_borrar_clientes_v1. Una base nueva termina todas las migraciones
// con Aurora; ORLANT y MOBILIZE no cambian; nadie la ve salvo el admin
// completo; sin usuarios, permisos ni plantilla de Calidad.
// (El caso "base vieja con la Aurora anterior" esta en
// fase134-borrar-clientes-migracion.test.js.)
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, login, MASTER_PASSWORD, SEED, cleanup } = require('./helpers');
const { generarLayout, PERFILES_ACTUALES } = require('../plantillas-cliente');
const reg = require('../clientes-registro');
const { AURORA_MODULOS, auroraEsperada } = require('./helpers-aurora'); // Fase 220
const { campaignAccess } = require('../auth');

after(cleanup);

const AURORA = 'CLINICA AURORA';
const auth = (t) => ({ Authorization: 'Bearer ' + t });
const fila = () => db.prepare('SELECT titulo, vista, secciones, layout FROM dashboards_config WHERE cliente = ?').get(AURORA);

test('una base nueva termina todas las migraciones con Aurora, creada despues de la Fase 134', () => {
  const orden = db.prepare('SELECT name FROM schema_migrations ORDER BY rowid').all().map((r) => r.name);
  const i134 = orden.indexOf('fase134_borrar_clientes_v1');
  const iAur = orden.indexOf('fase153_crear_clinica_aurora_v1');
  assert.ok(i134 !== -1 && iAur > i134, 'la creacion corre despues del borrado de la Fase 134');
  // Despues de Aurora solo pueden venir migraciones de fases posteriores que no la tocan.
  const POSTERIORES = ['permisos28dic_asesor_oculto_cliente_v1' /* 28/12: solo la columna parametros de las campañas que no decían si su cliente ve al asesor */, 'inv23dic_codigos_existentes_v1', 'inv23dic_codigos_proveedor_v1' /* 23/12: códigos del Inventario de sistemas; no toca Aurora/HLM */, 'inv24dic_actas_mayor_v1', 'inv24dic_operaciones_flamingo_practicantes_v1', 'inv28dic_serial_torre_opcional_v1' /* 24/12: solo tablas del Inventario de sistemas (inv_*); no toca Aurora/HLM */, 'fase155_pct_atencion_abandono_v1', 'fase160_crear_hospital_la_maria_v1', 'fase161_indices_v1', 'fase163_skill_por_cliente_v1',
    // Fase 168: solo tocan ORLANT (mapa de skills de WhatsApp y su panel de Tipificacion).
    'fase168_skills_whatsapp_v1', 'fase168_orlant_tipificacion_dos_canales_v1',
    // Fase 170: solo crea la tabla asesor_linea (vacia).
    'fase170_asesor_linea_v1',
    // Fase 172: tabla nueva + modulo y panel de MOBILIZE (no toca Aurora/HLM).
    'fase172_calidad_resumen_v1',
    // Fase 174: parametro salidaNoConectada de ORLANT y MOBILIZE (no toca Aurora/HLM).
    'fase174_salida_no_conectada_v1',
    // Fase 186: solo crea la tabla asesor_clasificacion (vacia).
    'fase186_asesor_clasificacion_v1',
    // Fase 187: copia lineas de ORLANT y enciende salidaUsaClasificacion (no toca Aurora/HLM).
    'fase187_salida_una_clasificacion_v1',
    // Fase 191: columna unicaDia en tipificaciones y tabla llamadas_abandonadas (no toca Aurora/HLM).
    'fase191_llamadas_unicas_fuentes_v1',
    // Fase 194: solo crea la tabla llamadas_no_conectadas (vacia).
    'fase194_llamadas_no_conectadas_v1',
    // Fase 196: tabla flujo_hora + modulo y pestaña de MOBILIZE (no toca Aurora/HLM).
    'fase196_flujo_hora_v1',
    // Fase 210: columnas nuevas de agendas y 2 tablas vacias de ORLANT (no toca Aurora/HLM).
    'fase210_agendas_usuarios_lineas_v1',
    // Fase 215: agrega SURA (tablero propio) al registro (no toca Aurora/HLM).
    'fase215_crear_sura_televentas_v1',
    // Fase 218: logo nuevo de ORLANT (solo su columna logo; no toca Aurora/HLM).
    'fase218_logo_orlant_v1',
    // Fase 219: pestaña Total tráfico de ORLANT (no toca Aurora/HLM).
    'fase219_total_trafico_v1',
    // Fase 220: solo destapa Trafico de Llamadas/WhatsApp de Aurora (no toca HLM).
    'fase220_aurora_trafico_visible_v1',
    // Fase 220: salida, Tipificacion y Total trafico de Aurora (no toca HLM).
    'fase220_aurora_salida_v1',
    // Fase 227: solo el resumen de Flujo de Llamadas de MOBILIZE (no toca Aurora/HLM).
    'dashboards_config_mobilize_resumen_tarjetas_v1',
    // Fase 231: solo el resumen de Flujo de Llamadas de MOBILIZE (no toca Aurora/HLM).
    'dashboards_config_mobilize_resumen_solo_titulos_v1',
    // Fase 248: solo el orden del resumen de Flujo de Llamadas de MOBILIZE (no toca Aurora/HLM).
    'dashboards_config_mobilize_resumen_orden_v2',
    // Fase 229: HLM como ORLANT (no toca Aurora).
    'fase229_hlm_como_orlant_v1',
    // Fase 230: WhatsApp por rangos de Aurora (no toca HLM).
    'fase230_aurora_whatsapp_tiempos_v1',
    // Fase 237: varias plantillas de Calidad (no toca Aurora/HLM).
    'fase237_calidad_plantillas_varias_v1',
    // Fase 252: columnas opcionales de Calidad (no toca Aurora/HLM).
    'fase252_calidad_campos_v1',
    // Fase 253: familia de versiones de plantilla (no toca Aurora/HLM).
    'fase253_calidad_plantillas_familia_v1',
    // Fase 256: panel de monitoreos en la pestaña Calidad de Mobilize (no toca Aurora/HLM).
    'fase256_mobilize_calidad_monitoreos_panel_v1',
    // Fase 259: Agendas por usuaria en Aurora (tabla nueva + modulo; HLM no se toca).
    'fase259_aurora_agendas_usuaria_v1',
    // Fase 262: panel de monitoreos en Calidad de Aurora y HLM (la pestaña no cambia de lugar).
    'fase262_calidad_monitoreos_aurora_hlm_v1',
    // Fase 265: columnas nuevas y 3 vistas de Agendas por usuaria (solo Aurora).
    'fase265_agendas_usuaria_vistas_v1',
    // Fase 269: Calidad solo con el resultado de los monitoreos (Mobilize, Aurora y HLM; sin datos que tocar).
    'fase269_calidad_solo_monitoreos_v1',
    'fase284_aurora_errores_v1',
    'fase285_logo_aurora_v1', // Fases 284 y 285 (logo de Aurora: solo su columna logo)
    'fase287_asesor_oculto_cliente_v1', // Fase 287: parametro asesorOcultoCliente de Aurora y HLM
    'fase301_agendas_usuaria_base_v1', // Fase 301: columna base en agendas_usuaria (ADD COLUMN, sin tocar filas)
    'fase302_agendas_tres_bases_v1', // Fase 302: columnas entidad/prof y la pestaña «Agendas» (sobre una base nueva ya viene asi)
    'fase306_aurora_inasistencia_encuestas_v1', // Fase 306: tablas y pestañas Inasistencia y Encuestas (solo Aurora)
    'fase307_orlant_calidad_monitoreos_v1', // Fase 307: monitoreos al final de Calidad de ORLANT (no toca Aurora/HLM)
    'fase311_aurora_lineas_internas_v1', // Fase 311: tablas y pestaña «Gestión líneas internas» (solo Aurora)
    'fase317_agendas_nombres_cliente_aurora_v1', // Fase 317: el cliente de Aurora ve nombres en Agendas
    'fase320_titulo_flujo_li_v1', // Fase 320: titulo del flujo de líneas internas (WhatsApp)
    'fase321_sura_modulo_calidad_v1', // Fase 321: SURA con modulo de Calidad
    'fase331_encuesta_monitoreo_v1', // Fase 331: tablas y columna nuevas de Calidad de encuestas (solo siembra reglas de MOBILIZE)
    'fase331_encuestas_hora_v1', // Fase 331 (PR 2): columna hora en encuestas (ADD COLUMN, sin tocar filas)
    'fase344_encuestas_telefono_v1', // Fase 344: columna telefono (ANI) en encuestas (ADD COLUMN, sin tocar filas)
    'fase332_orlant_calidad_solo_nueva_v1', // Fase 332: los 3 paneles viejos de Calidad de ORLANT ocultos (no toca Aurora/HLM)
    'faseW1_replica_mobilize_api_v1', // Fase W1: replica interna de Mobilize (fila nueva; no toca Aurora/HLM)
    'faseN5_replica_orlant_api_v1', // Fase N5: replica interna de ORLANT (fila nueva; no toca Aurora/HLM)
    'faseAU1_replica_aurora_api_v1', // Fase AU1: replica interna de Aurora (fila nueva; solo LEE Aurora)
    'faseW9_retirar_replica_mobilize_v1', // Fase W9: la replica de Mobilize sale de los tableros (no toca Aurora/HLM)
    'fase353_monitoreos_enlace_exacto_v1', // Fase 353: solo llena monitoreos.asesorUserId por nombre exacto (no toca Aurora/HLM)
    'fase353_monitoreos_enlace_exacto_v2', // Fase 353b
    'chats28dic_cierre_v1', // 28/12/2026: columna cierre en tipificaciones (ADD COLUMN, sin tocar filas)
    'colas29dic_avisos_v1', // 29/12/2026: tres tablas nuevas del aviso de colas de Wolkvox (solo LEE las bases)
    'orlant29dic_colas_particulares_v1', // 29/12/2026: el nombre de tres colas de WhatsApp de ORLANT (no toca Aurora/HLM)
    'fase354_hlm_sedes_v1', 'fase354b_hlm_datos_anteriores_v1', 'fase376_inventario_listas_v1', 'fase377_inventario_campos_v1', 'fase380_inventario_administrables_v1', 'faseSTA_orlant_gestion_base_v1', 'faseSTA17_gestiones_v1' /* Fase STA17: historial del STA (tabla nueva, solo agrega; no toca Aurora/HLM) */, 'faseA32_no_conectadas_meses_v1', 'faseCM1_hlm_sede33_confirmacion_v1', 'faseCM2_campanas_calidad_edwin_v1' /* Fase CM2: 6 campañas nuevas de Calidad (filas nuevas; no toca Aurora/HLM) */ /* Fase CM1: solo el texto de un ítem de la plantilla Sede 33 */, 'faseEQ_orlant_equidad_tab_v1', 'faseAU11_aurora_espera_desde_asa_v1' /* Fase AU11: espera = ASA solo en la réplica de Aurora (no toca Aurora real/HLM) */, 'faseAU12_aurora_aht_desde_cdr_titulo_v1' /* Fase AU12: título del AHT solo en la réplica de Aurora */, 'faseAU13_aurora_replica_total_salida_v1' /* Fase AU13: pestañas nuevas solo en la réplica de Aurora */, 'faseAU14_aurora_replica_lee_real_v1' /* Fase AU14: pestañas de la réplica que leen la real (no la toca) */, 'faseAU17_aurora_replica_sin_nota_salida_v1' /* Fase AU17: quita la nota de salida solo en la réplica de Aurora */, 'ret04dic_retirar_replica_aurora_v1', 'canal_auditado_09dic_v1' /* 09/12: columna nueva de Calidad */, 'hlm_sedes_calidad_17dic_v1' /* 17/12: pestaña Calidad en las 2 sedes de HLM, solo su tablero */, 'malla22dic_equipo_sistemas_v1' /* 22/12: permisos de la malla de tres cuentas; no toca Aurora/HLM */, 'malla16dic_solo_calidad_cuenta_v1' /* 16/12: permiso de la malla de una cuenta; no toca Aurora/HLM */, 'orlant15dic_no_conectadas_detalle_v1' /* 15/12: dos columnas vacías en llamadas_no_conectadas (no toca Aurora/HLM) */ /* Retiro 04/12: oculta la réplica de Aurora (activo = 0); no toca Aurora real ni HLM */]; // Fase 354b: prende «Datos anteriores» en parametros del padre // Fase 354: crea las 2 sedes de HLM (filas nuevas) y agrega parametros.sedes al padre // Fase 353b: lo mismo con nombre_clave() (tildes, Ñ, espacios especiales)
  assert.deepEqual(orden.slice(iAur + 1).filter((n) => !POSTERIORES.includes(n)), [], 'ninguna migracion vieja corre despues de crear Aurora');
  assert.ok(fila(), 'Aurora sigue ahi al final');
  const r = reg.leerRegistro(db).find((c) => c.nombre === AURORA);
  assert.deepEqual(r.modulos, AURORA_MODULOS); // Fase 220: + salida y tipificacion
  assert.equal(r.dashboard, true);
  assert.deepEqual(r.logo, reg.LOGO_AURORA); // Fase 285
  assert.equal(r.parametros.asesorVisibleCliente, false);
  assert.equal(r.parametros.traficoDosHojas, false, 'sin las hojas propias de ORLANT en Cargar Datos');
});

test('el dashboard de Aurora es el de la plantilla: pestanas como ORLANT, sin datos (Fase 220: Trafico y Total trafico visibles; Salida, Tipificacion y Calidad ocultas)', () => {
  const f = fila();
  const cfg = { titulo: f.titulo, vista: f.vista, secciones: JSON.parse(f.secciones), layout: JSON.parse(f.layout) };
  assert.deepEqual(cfg, auroraEsperada());
  // Fase 259: + agendas_usuaria (oculta; propia de Aurora, no viene de ORLANT).
  assert.deepEqual(cfg.layout.tabs.map((t) => t.key), ['trafico', 'trafico_whatsapp', 'salida', 'total_trafico', 'agendas_usuaria', 'inasistencia_au', 'encuestas_au', 'errores', 'tipificacion', 'lineas_internas', 'calidad'] /* Fase 311 */ /* Fase 306 */ /* Fase 284: + errores */);
  // Fase 284: "Errores" se ve aunque no haya errores.
  assert.deepEqual(cfg.layout.tabs.map((t) => !!t.oculta), [false, false, true, false, true, false, false, false, true, false, true]); // Fase 311: líneas internas visible // Fase 306: Inasistencia y Encuestas visibles
  // Mismas pestanas que ORLANT (salvo la campana).
  const orl = generarLayout(PERFILES_ACTUALES.ORLANT).layout.tabs;
  // Fase 269: Calidad ya no es la de ORLANT: solo el resultado de los monitoreos.
  assert.deepEqual(cfg.layout.tabs.find((t) => t.key === 'calidad').panels, [{ tipo: 'calidad_monitoreos_panel', campana: AURORA }]);
  for (const t of cfg.layout.tabs.filter((x) => !['agendas_usuaria', 'errores', 'calidad', 'inasistencia_au', 'encuestas_au', 'lineas_internas'].includes(x.key))) { // Fase 311 // Fase 306: pestañas propias de Aurora
    const o = orl.find((x) => x.key === t.key);
    // Fase 206: "Llamadas ingresadas" (etiquetaTotal) es solo de ORLANT, no de la plantilla.
    const panelesOrlant = o.panels.map((p) => { const c = Object.assign({}, p); delete c.etiquetaTotal; return c; });
    // Fase 262: "Resultado de los monitoreos" va en la plantilla de todo cliente; ORLANT no lo lleva.
    const sinPanel262 = t.panels.filter((p) => p.tipo !== 'calidad_monitoreos_panel');
    assert.deepEqual(JSON.parse(JSON.stringify(sinPanel262).split(AURORA).join('ORLANT')), panelesOrlant, t.key);
  }
  for (const tabla of ['dashboard_cargas', 'calidad_nivel_servicio_diario', 'trafico_whatsapp', 'monitoreos']) {
    const col = tabla === 'dashboard_cargas' ? 'cliente' : 'campana';
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${tabla} WHERE ${col} = ?`).get(AURORA).n, 0, tabla);
  }
});

test('sin plantilla de Calidad (no se inventan items) y sin usuarios ni permisos nuevos', () => {
  assert.equal(db.prepare('SELECT 1 FROM calidad_plantillas WHERE campana = ?').get(AURORA), undefined);
  for (const u of db.prepare('SELECT user, perms FROM users').all()) {
    assert.doesNotMatch(u.perms, /AURORA/, u.user + ' no debe tener ninguna clave de Aurora');
  }
});

test('ORLANT y MOBILIZE no cambian: registro igual a la semilla y dashboards iguales a la foto', () => {
  // Fase 160: HLM se prueba en fase160-crear-hlm.test.js.
  const r = reg.leerRegistro(db).filter((c) => c.nombre !== AURORA && c.nombre !== 'HOSPITAL LA MARIA' && c.nombre !== 'SURA' && c.nombre !== 'MOBILIZE PRUEBAS API' && c.nombre !== 'ORLANT PRUEBAS API' && c.nombre !== 'CLINICA AURORA PRUEBAS API' && !require('../db').CAMPANAS_CM2.some((x) => x[0] === c.nombre) /* Fase CM2 */ && !c.parametros.sedeDe); // Fase 354: las sedes en fase354-hlm-sedes // Fase W1: la replica en faseW1-replica-interna // Fase 215: SURA en fase215-sura-televentas
  assert.deepEqual(r.map((c) => ({ nombre: c.nombre, modulos: c.modulos, parametros: c.parametros, logo: c.logo })),
    reg.REGISTRO_INICIAL.map((c) => ({ nombre: c.nombre, modulos: c.modulos, parametros: c.parametros, logo: c.logo })));
  for (const c of ['ORLANT', 'MOBILIZE']) {
    const f = db.prepare('SELECT titulo, vista, secciones, layout FROM dashboards_config WHERE cliente = ?').get(c);
    const actual = { titulo: f.titulo, vista: f.vista ? JSON.parse(f.vista) : null, secciones: JSON.parse(f.secciones), layout: JSON.parse(f.layout) };
    assert.equal(JSON.stringify(actual), JSON.stringify(generarLayout(PERFILES_ACTUALES[c])), c);
  }
  // Aurora va despues de los dos en las listas.
  assert.deepEqual(reg.listaClientes(db).slice(0, 3), ['ORLANT', 'MOBILIZE', AURORA]); // (la replica interna de la Fase W1 va al final)
});

test('idempotente: correrla otra vez no duplica ni pisa un cambio del admin', () => {
  const antes = db.prepare('SELECT COUNT(*) AS n FROM dashboards_config').get().n;
  db.prepare("UPDATE dashboards_config SET titulo = 'Editado por el admin' WHERE cliente = ?").run(AURORA);
  db.crearClinicaAurora();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dashboards_config').get().n, antes);
  assert.equal(fila().titulo, 'Editado por el admin');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM clientes_registro WHERE nombre = ?').get(AURORA).n, 1);
  db.prepare("UPDATE dashboards_config SET titulo = 'Dashboard Clínica Aurora' WHERE cliente = ?").run(AURORA);
});

test('nadie la ve salvo el admin completo: el dashboard da 403 a todos los demas', async () => {
  const master = await tokenFor('admin', MASTER_PASSWORD);
  const ruta = '/api/dashboard/' + encodeURIComponent(AURORA);
  assert.equal((await request(app).get(ruta).set(auth(master))).status, 200, 'admin maestro');
  for (const [user, pass] of Object.entries(SEED)) {
    const t = await tokenFor(user, pass);
    const r = await request(app).get(ruta).set(auth(t));
    const row = db.prepare('SELECT rol, perms FROM users WHERE user = ?').get(user);
    if (row.rol === 'ADMIN') {
      assert.equal(r.status, 200, user + ' (ADMIN completo)');
    } else {
      assert.equal(r.status, 403, user + ' (' + row.rol + ')');
      assert.equal(campaignAccess({ rol: row.rol, perms: JSON.parse(row.perms) }, AURORA), false, user);
    }
  }
});

test('el rol cliente (con acceso a TODOS los clientes de antes) no ve Aurora en su lista', async () => {
  const { dashClientesVisibles } = require('../../public/js/dashboards-logic.js');
  const t = await tokenFor('agomez', SEED.agomez);
  const lista = (await request(app).get('/api/dashboard/clientes').set(auth(t))).body.listaClientes;
  // Fase 154: el servidor ya ni le manda el nombre (antes solo lo ocultaba el navegador).
  assert.ok(!lista.includes(AURORA), 'el nombre no llega a quien no tiene acceso');
  const u = (await login('agomez', SEED.agomez)).body.user;
  assert.deepEqual(dashClientesVisibles(lista, u, false), ['ORLANT', 'MOBILIZE']);
  const ta = await tokenFor('admin', MASTER_PASSWORD);
  const listaAdmin = (await request(app).get('/api/dashboard/clientes').set(auth(ta))).body.listaClientes;
  assert.deepEqual(dashClientesVisibles(listaAdmin, null, true).slice(0, 3), ['ORLANT', 'MOBILIZE', AURORA], 'el admin completo si la ve');
});

test('tablero: Flujo de Llamadas/WhatsApp se destapan solos al tener datos; sin pestanas visibles sale un aviso', () => {
  const G = require('../../public/js/mes-global-logic.js');
  // Fase 220: la base real ya trae Trafico visible; la logica se prueba con Aurora recien creada (todo oculto).
  const layout = generarLayout({ nombre: AURORA, titulo: 'Dashboard Clínica Aurora', modulos: ['flujo_llamadas', 'flujo_whatsapp', 'calidad'] }).layout;
  assert.equal(G.gdTodasLasPestanasOcultas(layout), true, 'Aurora sin datos: aviso en vez de pagina en blanco');
  assert.equal(G.gdDestaparPorDatos(layout, 'trafico_combo', 'ORLANT'), 0, 'solo destapa los paneles de SU campana');
  assert.equal(G.gdDestaparPorDatos(layout, 'trafico_combo', AURORA), 1);
  assert.deepEqual(layout.tabs.filter((t) => !t.oculta).map((t) => t.key), ['trafico']);
  assert.equal(G.gdTodasLasPestanasOcultas(layout), false);
  assert.equal(G.gdDestaparPorDatos(layout, 'trafico_whatsapp_combo', AURORA), 1);
  assert.equal(layout.tabs.find((t) => t.key === 'calidad').oculta, true, 'Calidad sigue oculta (sin plantilla todavia)');
  // ORLANT y MOBILIZE: sus pestanas de Flujo ya estan visibles, no cambia nada.
  for (const c of ['ORLANT', 'MOBILIZE']) {
    const l = generarLayout(PERFILES_ACTUALES[c]).layout;
    const antes = JSON.stringify(l);
    G.gdDestaparPorDatos(l, 'trafico_combo', c);
    G.gdDestaparPorDatos(l, 'trafico_whatsapp_combo', c);
    assert.equal(JSON.stringify(l), antes, c);
    assert.equal(G.gdTodasLasPestanasOcultas(l), false, c);
  }
  const js = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8');
  assert.match(js, /gdDestaparPorDatos\(_gd\.config\.layout, 'trafico_combo', _gd\.cliente\)/);
  assert.match(js, /gdDestaparPorDatos\(_gd\.config\.layout, 'trafico_whatsapp_combo', _gd\.cliente\)/);
  assert.match(js, /if\(!esModulo && gdTodasLasPestanasOcultas\(layoutGd\)\)/);
});
