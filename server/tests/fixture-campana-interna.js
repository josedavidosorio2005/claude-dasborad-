// fixture-campana-interna.js — 09/12/2026: el código de la réplica «MOBILIZE PRUEBAS API» salió de la app (Edwin lo
// autorizó, por escrito del usuario). Las pruebas que la usaban como ejemplo de campaña INTERNA (la protección de la
// Fase W1, la malla y la puntualidad) arman aquí, SOLO en la base temporal de la prueba, una campaña interna con las
// mismas propiedades que tenía la réplica: `interno: true`, `replicaDe: 'MOBILIZE'` y el tablero de la plantilla de
// MOBILIZE, vacío. No es código de la app y no toca ninguna fila de MOBILIZE.
'use strict';
const db = require('../db');
const { generarLayout, PERFILES_ACTUALES } = require('../plantillas-cliente');

const NOMBRE = 'CAMPANA INTERNA PRUEBA';
const MODULOS = ['flujo_llamadas', 'tipificacion', 'llamadas_unicas', 'flujo_hora', 'encuesta'];

// Idempotente: si la fila o el tablero ya existen, no hace nada.
function crearCampanaInterna(nombre) {
  const n = nombre || NOMBRE;
  const base = PERFILES_ACTUALES.MOBILIZE;
  const perfil = Object.assign({}, base, {
    nombre: n,
    titulo: 'Campaña interna de prueba',
    modulos: MODULOS,
    visibles: (base.visibles || []).filter((m) => MODULOS.includes(m)),
  });
  const mob = db.prepare("SELECT parametros, logo FROM clientes_registro WHERE nombre = 'MOBILIZE'").get();
  let parametros = {};
  try { parametros = mob && mob.parametros ? JSON.parse(mob.parametros) : {}; } catch (e) { parametros = {}; }
  parametros = Object.assign({}, parametros, { interno: true, replicaDe: 'MOBILIZE' });
  const now = new Date().toISOString();
  const maxOrden = db.prepare('SELECT COALESCE(MAX(orden), 0) AS m FROM clientes_registro').get().m;
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO clientes_registro
         (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt)
       VALUES (?, ?, 1, ?, ?, ?, 1, ?, ?)`
    ).run(n, maxOrden + 1, JSON.stringify(MODULOS), JSON.stringify(parametros), mob ? mob.logo : null, now, now);
    if (!db.prepare('SELECT 1 FROM dashboards_config WHERE cliente = ?').get(n)) {
      const cfg = generarLayout(perfil);
      db.prepare(
        `INSERT INTO dashboards_config (cliente, titulo, vista, secciones, layout, activo, createdAt, updatedAt)
         VALUES (?, ?, NULL, ?, ?, 1, ?, ?)`
      ).run(n, cfg.titulo, JSON.stringify(cfg.secciones), JSON.stringify(cfg.layout), now, now);
    }
  })();
  return n;
}

module.exports = { crearCampanaInterna, NOMBRE, MODULOS };
