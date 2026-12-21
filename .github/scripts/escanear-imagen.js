// escanear-imagen.js — SGSI D14 (OK del usuario, 21/12/2026): busca fallas conocidas (CVE) en la imagen de Docker que
// acaba de construir la CI. SOLO AVISA: termina siempre en 0, también si el escaneo falla, y nunca bloquea un merge.
//
// Se usa la imagen oficial de Trivy fijada por digest, no su acción de GitHub: en marzo de 2026 la acción y una versión de
// Trivy fueron alteradas (aviso crítico del 21/03/2026), y un digest no se puede cambiar por debajo. El contenedor no recibe
// ningún secreto, ni el socket de Docker, ni el código: solo la imagen guardada en un archivo, de solo lectura.
// Uso: node .github/scripts/escanear-imagen.js inconexion:ci
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIGEST = 'sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36'; // v0.77.0 (01/12/2026)
const REGISTROS = ['ghcr.io/aquasecurity/trivy', 'docker.io/aquasec/trivy']; // el mismo digest en los dos

// Puro: de la respuesta de Trivy, las fallas altas y críticas que YA tienen arreglo, sin repetir. null si no se entiende
// (nunca se confunde «no se pudo leer» con «0 fallas»).
function fallas(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.Results)) return null;
  const vistas = new Map();
  for (const r of json.Results) {
    for (const v of (r && r.Vulnerabilities) || []) {
      if (!v.FixedVersion || !['HIGH', 'CRITICAL'].includes(v.Severity)) continue;
      const f = { id: String(v.VulnerabilityID), paquete: String(v.PkgName), tiene: String(v.InstalledVersion), arreglo: String(v.FixedVersion), gravedad: v.Severity === 'CRITICAL' ? 'crítica' : 'alta' };
      vistas.set([f.id, f.paquete, f.tiene].join('|'), f);
    }
  }
  return [...vistas.values()].sort((a, b) => (a.gravedad === b.gravedad ? 0 : a.gravedad === 'crítica' ? -1 : 1) || a.paquete.localeCompare(b.paquete) || a.id.localeCompare(b.id));
}

// Puro: el aviso de la corrida y la tabla de su resumen.
function informe(lista) {
  if (!lista) return { aviso: '::warning title=Escaneo de la imagen::No se pudo escanear la imagen de Docker. No bloquea el merge.', resumen: '### Escaneo de la imagen de Docker\n\nNo se pudo escanear. No bloquea el merge.\n' };
  const criticas = lista.filter((f) => f.gravedad === 'crítica').length, altas = lista.length - criticas;
  if (!lista.length) return { aviso: 'Escaneo de la imagen: 0 fallas altas o críticas con arreglo.', resumen: '### Escaneo de la imagen de Docker\n\n0 fallas altas o críticas con arreglo disponible.\n' };
  const celda = (t) => t.replace(/[|\r\n`<>]/g, ' ');
  return {
    aviso: `::warning title=Escaneo de la imagen::${criticas} críticas y ${altas} altas con arreglo disponible. No bloquea el merge; la lista está en el resumen de la corrida.`,
    resumen: `### Escaneo de la imagen de Docker\n\n${criticas} críticas y ${altas} altas con arreglo disponible. No bloquea el merge.\n\n| Gravedad | Paquete | Versión | Arreglo | Falla |\n|---|---|---|---|---|\n`
      + lista.slice(0, 100).map((f) => `| ${f.gravedad} | ${celda(f.paquete)} | ${celda(f.tiene)} | ${celda(f.arreglo)} | ${celda(f.id)} |`).join('\n') + '\n',
  };
}

function docker(args, minutos) {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout: minutos * 60000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('docker ' + args[0] + ' no terminó bien');
  return r.stdout;
}

function escanear(imagen) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'escaneo-'));
  try {
    const trivy = REGISTROS.map((r) => r + '@' + DIGEST).find((ref) => { try { docker(['pull', '-q', ref], 2); return true; } catch (e) { return false; } });
    if (!trivy) throw new Error('ningún registro entregó Trivy');
    const tar = path.join(dir, 'imagen.tar');
    docker(['save', '-o', tar, imagen], 2);
    fs.chmodSync(dir, 0o755); fs.chmodSync(tar, 0o644); // el contenedor corre sin privilegios
    return JSON.parse(docker(['run', '--rm', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true', '-v', tar + ':/imagen.tar:ro', trivy,
      'image', '--input', '/imagen.tar', '--scanners', 'vuln', '--severity', 'HIGH,CRITICAL', '--ignore-unfixed', '--format', 'json', '--quiet', '--timeout', '4m'], 5));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

if (require.main === module) {
  let lista = null;
  try { lista = fallas(escanear(process.argv[2])); } catch (e) { console.log('Escaneo: ' + e.message); }
  const i = informe(lista);
  console.log(i.aviso);
  for (const f of lista || []) console.log(`  ${f.gravedad} · ${f.paquete} ${f.tiene} → ${f.arreglo} · ${f.id}`);
  try { if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, i.resumen); } catch (e) { /* solo avisa */ }
}

module.exports = { DIGEST, REGISTROS, fallas, informe };
