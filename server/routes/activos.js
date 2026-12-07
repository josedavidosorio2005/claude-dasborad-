// routes/activos.js — inventario ANTERIOR de sistemas y de inmuebles (Fases 369 a INV7), RETIRADO en P5 de
// docs/plan-gh-sistemas-desde-cero.md (07/12/2026, respuestas de Edwin): «Inventario de sistemas» es ahora su app
// (routes/inv-estado.js e inv-archivos) y los inmuebles se quitan por ahora. Al retirarlo solo tenía pruebas (2 elementos,
// 1 agente y 3 actas). Las tablas activos_* y los PDF de actas firmadas en S3 NO se borran: si algún día hiciera falta, se
// reactiva desde el historial de git (PR de P5). Toda ruta /activos/* responde 410 con un aviso.
const express = require('express');
const { requireActor } = require('../auth');

const router = express.Router();

const AVISO = 'El inventario anterior se retiró. Usa «Inventario de sistemas» en el menú (si no lo ves igual, recarga la página).';
router.use('/activos', requireActor, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.status(410).json({ error: AVISO, codigo: 'retirado' });
});

module.exports = router;
module.exports.AVISO = AVISO;
