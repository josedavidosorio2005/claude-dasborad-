# scripts/

Herramientas de QA/producción que se siguen usando, ordenadas por tema
(Fase 112). Todo lo demás (verificaciones de una sola fase ya cerrada,
Fases 45–111) salió de `main` — queda completo en el tag
`archivo/scripts-fases-45-111`.

Ninguno de estos scripts está referenciado por un workflow de GitHub
Actions (eso vive en `.github/scripts/ci-pantallas-orlant.js`, el único
que corre en CI) — todos son de uso manual, corridos a mano desde la
raíz del repo. Todos esperan `server/node_modules` ya instalado
(`npm ci` dentro de `server/`) porque resuelven `playwright`/`xlsx` desde
ahí (`path.join(SERVER_DIR, 'node_modules', ...)`), nunca con un
`require()` plano.

## scripts/respaldos/ — ensayo de restauración

- **`ensayar-restauracion.js`** (17/12/2026) — levanta la app con una copia de un respaldo y revisa que la base esté sana,
  que abran los tableros de los 5 clientes y que no se pierdan filas. No toca producción y solo imprime conteos. Con un
  respaldo real se corre dentro de AWS, no en un computador: ver `docs/restaurar-respaldo.md`.

## scripts/sonido/ — el tono de las notificaciones

- **`generar-aviso.js`** (29/12/2026) — crea `public/audio/aviso.wav`, el tono de las notificaciones. Son dos notas hechas
  con cuentas, sin copiar nada de nadie. Para cambiar el tono se cambian las notas o el volumen, se corre otra vez y se sube
  el archivo nuevo: una prueba compara los dos.

## scripts/qa/ — auditoría local

- **`auditoria-amplia-local.js`** — recorrido completo contra
  `http://localhost:3000` con `npm run seed:demo` corriendo: cada rol de
  demo inicia sesión, el admin recorre ORLANT a fondo (todas las
  pestañas/sub-pestañas reales, claro/oscuro, escritorio/móvil, Exportar
  en cada una). Revisa errores de consola/página, peticiones fallidas
  (sin contar los 403 esperados), texto NaN/undefined/[object Object],
  scroll horizontal, que el Excel exportado sea válido, y que cada
  `<canvas>` tenga píxeles realmente pintados (no solo que el objeto
  Chart.js exista — ese fue el bug de la Fase 111 que se le escapó a las
  pruebas).

  ```
  cd server && npm run seed:demo
  node server.js &
  cd .. && node scripts/qa/auditoria-amplia-local.js
  ```

- **`verificar-xss-sura-local.js`** (Fase 224) — prueba en navegador del
  tablero de SURA como **usuario de cliente**. Monta una base de ventas
  sintética con un asesor `<img src=x onerror=window.__xss=1>`, comprueba
  que el nombre de archivo `<b>x</b>.xlsx` se rechaza y recorre todas las
  pestañas a 1440 claro y 375 oscuro, verificando que no se ejecuta nada y
  que el nombre se ve como texto. Al final borra la base y el usuario de
  prueba. Solo corre contra `localhost` (se niega con otra URL).

  ```
  cd server && npm run seed:demo
  node server.js &
  cd .. && node scripts/qa/verificar-xss-sura-local.js
  ```

## scripts/gestion-humana/ — «Talento humano» (Fase GH1) e Inventario (P1) de Edwin

- **`generar-talento-humano.js`** — regenera `public/gestion-humana/` (`talento-humano.html`, `.css` y `-app.js`) desde el HTML de Edwin (`Plataforma_InConexion.html`).
  - Ese HTML está en `.gitignore`: su inventario trae datos reales. Solo lee la app de Gestión humana (`app-gh`).
  - Quita su inicio, el SheetJS embebido y los datos de prueba.
  - Fase GH2: cambia todo `localStorage` por `GH_STORE`, que vive en `public/gestion-humana/talento-humano-api.js`. Ese archivo se escribe a mano y no lo toca el generador; guarda en `/api/gh/estado`.
  - Fase GH3: su `IDB` (IndexedDB de los soportes) queda como `IDB_LOCAL` y `IDB` pasa a `ghArchivos(IDB_LOCAL)`, del mismo archivo a mano.
  - Falla si el HTML cambió donde hay un reemplazo.
  - Después, correr `server/tests/faseGH1-talento-humano.test.js`.

  ```
  node scripts/gestion-humana/generar-talento-humano.js docs/gestion-humana/Plataforma_InConexion.html .
  ```

  Todo cambio a esa app se hace en el generador, nunca a mano en `public/gestion-humana/`.

- **`generar-inventario.js`** — P1 (07/12/2026): regenera el Inventario de activos tecnológicos de Edwin en `public/gestion-humana/` (`inventario.html`, `.css`, `-app.js` y `-gh.js`), del mismo HTML.
  - Solo lee `app-inv` y **nunca su plantilla con datos reales** (`SEED_RAW`): la salta por posición y la app queda con la plantilla vacía.
  - Usa SheetJS y jsPDF de `public/js/vendor/`. Lo que guarda pasa por `public/gestion-humana/inventario-api.js`, escrito a mano, que el generador no toca.
  - Falla, sin imprimir nada del HTML, si cambió donde hay un reemplazo o si trae un bloque que no conoce.
  - Después, correr `server/tests/faseP1-inventario-html.test.js`.

  ```
  node scripts/gestion-humana/generar-inventario.js docs/gestion-humana/Plataforma_InConexion.html .
  ```

## scripts/sura/ — tablero Televentas de SURA (Fase 215)

- **`generar-televentas.js`** — regenera `public/js/sura-televentas-app.js`
  y `public/css/sura-televentas-app.css` desde el HTML de Edwin
  (`seguimiento_ventas_offline.html`), que vive FUERA del repo porque trae
  datos reales. Quita SheetJS embebido y las constantes `SEED*`, cambia
  IndexedDB por la API y falla si el HTML cambió donde hay un reemplazo.
  Después correr `server/tests/fase215-sura-televentas.test.js`.

  ```
  node scripts/sura/generar-televentas.js "<ruta>/seguimiento_ventas_offline.html" .
  ```

  **Regla (Fase 360):** todo cambio al tablero se hace en el generador, nunca a
  mano en el archivo publicado; lo regenerado debe salir **idéntico** a lo
  publicado. Para comprobarlo en local (en CI se salta, porque el HTML no va
  a GitHub):

  ```
  $env:STV_HTML_EDWIN='<ruta>\seguimiento_ventas_offline.html'; node --test server/tests/fase360-generador-televentas.test.js
  ```

## scripts/produccion/ — solo lectura contra producción

- **`revision-final.js`** — recorrido de verificación en
  `https://sinco.inconexion.com.co` con sesión real (navegador visible,
  "INICIA SESIÓN AHORA"), 0 escritura. Recorre ORLANT y MOBILIZE.
  Actualízalo cuando cambien las pestañas o los números de control a
  confirmar. Todos los scripts de esta carpeta toman `BASE_URL` (default
  sinco). Cada clic espera a que
  esa pestaña quede activa (reporta si quedó otra), los dashboards se
  cierran con su botón "X Cerrar" y nada depende del aviso amarillo de
  "sin datos" (Fase 139).

  ```
  node scripts/produccion/revision-final.js                 # admin + CLIENTES_DASH
  SOLO_ADMIN=1 node scripts/produccion/revision-final.js    # solo admin
  BASE_URL=http://localhost:3000 node scripts/produccion/revision-final.js
  ```
- **`carga-real-patron.js`** — patrón de referencia para una carga real en
  producción: siempre por la interfaz normal de la plataforma (nunca
  directo a la base de datos ni por un workflow — ver CLAUDE.md), con el
  archivo real de Edwin fuera del repo por ruta absoluta.

## scripts/guia/ — guía de uso

- **`generar-capturas.js`** — toma las capturas de pantalla que ilustran
  la guía de uso (`docs/guia-de-usuario.md` / `docs/guia-uso-orlant.md`).
- **`generar-pdf.js`** — arma el PDF final de la guía en
  `trabajo inconexion\entregables\` (fuera del repo).

## scripts/plantillas/ — plantillas de carga por módulo (Fase 153)

- **`modulos.js`** — fuente única: archivo, hoja, descripción y ejemplo
  inventado de cada columna; las columnas salen del lector de cada módulo.
- **`generar-plantillas.js`** — genera `server/plantillas/PLANTILLA_<MODULO>.xlsx`.
- **`generar-fichas.js`** — genera las fichas de `docs/plantillas/`.

## scripts/orlant/ — generadores de ORLANT

- **`generar-sta.js`** — genera «Gestión STA» desde el HTML de Edwin (`docs/orlant/sta/`).
- **`generar-inaord.js`** y **`generar-correo.js`** (22/12/2026) — generan «Inasistencia» y «Ordenamiento 3P» (`public/js/orlant-inaord-app.js`)
  y «Gestión correo» (`public/js/orlant-correo-app.js`) desde el HTML de una sola página de Edwin, que **vive fuera del repo** (trae
  ejemplos con nombres). Lo que se reemplaza está en `inaord-funciones.js` y `correo-funciones.js`; lo que comparten, en
  `generador-comun.js`. El del correo toma piezas del otro: si cambia Inasistencia, se corren los dos, en ese orden. Fallan si queda
  un ejemplo, un color fijo, una clase sin estilo o un botón sin función.
- **`generar-equidad.js`** — genera «Equidad profesionales» (`public/js/orlant-equidad-app.js` y
  `public/css/orlant-equidad-app.css`) desde el HTML de Edwin, que **vive fuera del repo** porque trae las
  bases reales pegadas adentro. Vacía esos datos y falla si queda alguno. Uso:
  `node scripts/orlant/generar-equidad.js "<ruta del HTML de Edwin>"`. Ver `docs/orlant/equidad/propuesta.md`.

## Convenciones

- Nunca escriben en producción salvo que el script sea explícitamente de
  carga (y aun así, solo por la interfaz normal — ver CLAUDE.md).
- Nunca imprimen datos reales de clientes individuales (nombres,
  teléfonos) — solo estructura/conteos/agregados. **Por construcción**
  (Fase 129, tras un incidente real: un script que SÍ traía
  `opciones.entidades` crudo hasta Node y confiaba en un `delete` manual
  justo antes del dump final — fragil, una línea nueva en medio lo habría
  vuelto a exponer): la selección de campos seguros de cualquier endpoint
  `.../opciones` (u otro que pueda traer texto por registro —
  entidad/asesor/examen/profesional/usuario) va **dentro** del
  `page.evaluate`, nunca después — el valor crudo no debe cruzar nunca al
  lado de Node, ni siquiera un instante (mismo criterio que
  `veredictoSubvista`, `revision-final.js`: nunca un objeto crudo del
  servidor/DOM, siempre uno ya reducido a conteos/números/estados de una
  lista fija). `server/tests/fase129-scripts-produccion-sin-texto-crudo.test.js`
  falla en CI si un script (nuevo o existente) tiene un `page.evaluate`
  cuyo cuerpo completo es, sin ningún otro paso, un reenvío crudo de un
  endpoint `.../opciones` — alcance acotado a esa forma exacta, no un
  linter general; sigue pendiente auditar otros endpoints con el mismo
  riesgo (`.../ranking`, `/users`, `/historial`) en los scripts que no
  tocó esa fase.
- Un script que hace un dry-run (preview sin guardar) usa
  `scripts/produccion/lib/dry-run-seguro.js` (Fase 129, mismo incidente):
  nunca `page.exposeFunction` para forzar `window.confirm` — siempre
  envuelve el retorno en una Promise (truthy), así que el guard real de
  la app nunca corta. 2 defensas independientes: confirm síncrono vía
  `page.evaluate` + bloqueo de red (`page.route`) de cualquier escritura
  real, con el script fallando ruidosamente si una llega a intentarse.
- Si un script necesita una credencial de prueba local, la lee de
  `server/data/seed-demo-credenciales.txt` (gitignored) — nunca la pide
  por variable de entorno en texto plano.
