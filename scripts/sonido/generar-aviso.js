// generar-aviso.js — 29/12/2026 (pedido del usuario): crea public/audio/aviso.wav, el tono de las notificaciones de SinCo
// (public/js/notificaciones.js). Dos notas cortas y suaves (mi y la) hechas con cuentas, no tomadas de ningún lado: no hay
// licencia que cuidar. Para cambiar el tono: cambiar NOTAS o VOLUMEN, correr `node scripts/sonido/generar-aviso.js` y subir el
// archivo nuevo. notificaciones-sonido-29dic.test.js comprueba que el archivo del repo sea el que sale de aquí.
'use strict';
const fs = require('fs');
const path = require('path');

const MUESTRAS_POR_SEGUNDO = 16000; // las notas no pasan de 1.800 Hz: con esto alcanza y pesa la tercera parte
const DURA = 0.6; // segundos
const VOLUMEN = 0.32; // del máximo: suave
const NOTAS = [{ hz: 659.26, desde: 0 }, { hz: 880, desde: 0.11 }];

function muestra(t) {
  let v = 0;
  for (const n of NOTAS) {
    const x = t - n.desde;
    if (x < 0) continue;
    const entra = x < 0.012 ? (1 - Math.cos((Math.PI * x) / 0.012)) / 2 : 1; // entrada gradual: sin «clic»
    v += entra * (Math.sin(2 * Math.PI * n.hz * x) * Math.exp(-x / 0.15) + 0.18 * Math.sin(4 * Math.PI * n.hz * x) * Math.exp(-x / 0.07));
  }
  const falta = DURA - t;
  return falta < 0.06 ? v * (falta / 0.06) : v; // termina en silencio
}

function generar() {
  const n = Math.round(DURA * MUESTRAS_POR_SEGUNDO);
  const onda = Array.from({ length: n }, (_, i) => muestra(i / MUESTRAS_POR_SEGUNDO));
  const pico = Math.max(...onda.map(Math.abs));
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(MUESTRAS_POR_SEGUNDO, 24); b.writeUInt32LE(MUESTRAS_POR_SEGUNDO * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  onda.forEach((v, i) => b.writeInt16LE(Math.round((v / pico) * VOLUMEN * 32767), 44 + i * 2));
  return b;
}

module.exports = { generar, VOLUMEN, DURA };
if (require.main === module) {
  const destino = path.join(__dirname, '..', '..', 'public', 'audio', 'aviso.wav');
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, generar());
  console.log('Listo: public/audio/aviso.wav (' + fs.statSync(destino).size + ' bytes)');
}
