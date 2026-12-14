# public/js/vendor/

Librerias de terceros servidas por la propia app (nunca desde un CDN externo
en producción, salvo que `server/server.js` lo permita explícitamente en la
CSP).

## Huellas (SRI) — revisión D13, 14/12/2026

Toda etiqueta `<script>` que carga un archivo de esta carpeta lleva su
`integrity` (sha384 en base64): si el archivo servido cambia, el navegador no
lo ejecuta. Lo comprueba `server/tests/d13-sri-librerias-14dic.test.js`, que
recalcula la huella de cada archivo y la compara con las páginas y con los
generadores de Gestión Humana.

| Archivo | `integrity` | Dónde |
|---|---|---|
| `chart.umd.min.js` (Chart.js 4.4.1) | `sha384-dug+JxfBvklEQdJ4AYuBBAIScUz0bVN73xpy273gcAwHjb3qI0fXmuYNaNfdyYJG` | `public/index.html` |
| `chartjs-plugin-datalabels.min.js` (2.2.0) | `sha384-y49Zu59jZHJL/PLKgZPv3k2WI9c0Yp3pWB76V8OBVCb0QBKS8l4Ff3YslzHVX76Y` | `public/index.html` |
| `xlsx-0.20.3.full.min.js` (SheetJS) | `sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT` | `js/xlsx-perezoso.js`, `gestion-humana/inventario.html` y `talento-humano.html` |
| `jspdf-4.2.1.umd.min.js` (jsPDF) | `sha384-qovJwSBbRDPP5cEjCp8S0UP66wrvnjaa60XMOGzTNanrThcrGfXfnZkvgY8N1KT3` | `gestion-humana/inventario.html` |

Al cambiar una librería: recalcular su huella
(`openssl dgst -sha384 -binary archivo.js | openssl base64 -A`) y cambiarla en
el mismo commit en todas las páginas de la tabla y en
`scripts/gestion-humana/generar-inventario.js` y `generar-talento-humano.js`
(las páginas de Gestión Humana salen de ahí).

## xlsx-0.20.3.full.min.js (SheetJS)

Fase 114 (Dependabot, alerta #1, `GHSA-4r6h-8v6p-xvw6` / `CVE-2023-30533`,
alta): la versión anterior (0.18.5, cargada antes desde
`cdnjs.cloudflare.com`) tiene una vulnerabilidad de prototype pollution al
leer un archivo `.xlsx` manipulado. SheetJS arregló esto en 0.19.3, pero
dejó de publicar versiones nuevas en el registro público de npm — la fuente
oficial de versiones nuevas es `https://cdn.sheetjs.com/`.

- Origen: `https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js`
- Verificado: el mismo archivo, byte a byte, viene dentro del tarball oficial
  de npm (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`,
  `package/dist/xlsx.full.min.js`) — mismo sha384 en ambas rutas de descarga.
- `sha384` (hex): `127c98d3f1921d0192c5280cc1a20fcd21126eaa0e2d27b17e748c37600ffb7f429269fddacb700016729ead49cb3753`
- `integrity` (antes en `public/index.html`; desde el 04/12/2026 lo usa
  `public/js/xlsx-perezoso.js`, que lo carga al subir o exportar):
  `sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT`

Para actualizar en el futuro: descargar la nueva versión desde
`cdn.sheetjs.com`, confirmar que el mismo archivo viene dentro del tarball
oficial de npm (misma verificación cruzada de arriba), recalcular el hash
(`openssl dgst -sha384 -binary archivo.js | openssl base64 -A`), reemplazar
el archivo y su `integrity` en los lugares de la tabla de arriba, en el mismo
commit.

## jspdf-4.2.1.umd.min.js (jsPDF)

P1 de `docs/plan-gh-sistemas-desde-cero.md` (07/12/2026): la usa el Inventario
de Edwin (`public/gestion-humana/inventario.html`) para el PDF de las actas,
en vez de la versión vieja que trae su HTML dentro. Licencia MIT.

- Origen: paquete oficial `jspdf@4.2.1` de npm, `package/dist/jspdf.umd.min.js`
  (el sha512 del tarball es el que publica npm; `npm audit` sin alertas).
- `sha384` (hex): `aa8bc9c1205b4433cfe5c1230a9f12d143faeb0aef9e369aeb45cc386cd335a9eb4e172b19f5df9d992f818f0dd4a4f7`

Para actualizar: bajar el paquete de npm, recalcular el hash, cambiar el
archivo, este README y el nombre en `scripts/gestion-humana/generar-inventario.js`
(y volver a generar) en el mismo commit. Lo comprueba
`server/tests/faseP1-inventario-html.test.js`.
