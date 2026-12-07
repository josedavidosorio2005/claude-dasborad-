# Plan: Gestión humana y Sistemas desde cero, tal cual el HTML de Edwin

**Fecha:** 07/12/2026.

**Alcance:** plan, sin código y sin cambios en la base ni en SSM.

**Actualizado el 07/12:**
- P0 hecho, en solo lectura (§ 3.2);
- revisadas las decisiones vigentes 16, 18, 19 y 20 del usuario (§ 4.1);
- **respondió Edwin (§ 5) y empezaron las fases.** Van en orden: P1 → P2 → P3 y P6 → P4 → P5.

## Respuestas de Edwin (07/12/2026, transmitidas por escrito por el usuario)

1. **Qué se dañó:** no lo recuerda. La referencia es el error del retiro ya encontrado (§ 2.2): Talento humano siempre
   dice «sin elementos pendientes en Sistemas».
2. **«Tal cual» en TODO, también en las reglas.** El HTML manda sobre las decisiones viejas 16, 18, 19 y 20:
   - importar Excel guarda de una vez;
   - «Restaurar» la copia `.json` y la «Zona de cuidado» se quedan;
   - los estados, como en el HTML.

   **Lo único que se agrega:** una confirmación antes de «Restaurar» y de «Reemplazar todo». Nada más cambia.
3. **No hay datos reales,** tampoco la torre del 26/11: P4 empieza vacío.
4. **Se quitan los inmuebles por ahora.**

**Autorización del usuario (07/12):** arrancar las fases en orden, cada una en su PR y con pruebas, y mergearlas con
`--match-head-commit` cuando el CI esté en verde. Con estas condiciones:
- nunca se borran tablas;
- el HTML de Edwin no entra al repo;
- antes de cada fase que escriba en producción se le avisa;
- nada de deploys entre 12:40 y 13:20.

**Preguntas 5 a 11:** Edwin no las contestó una por una. Con «tal cual en TODO» quedan como en su HTML:
- 5: Sistemas ve el cargo y el celular de la persona;
- 6: sus reglas de novedades, sin los ajustes de SinCo;
- 7: «Usuario» lo escribe cada quien;
- 8: los cambios de SinCo en Talento humano se quedan, porque el salario y la sede obligatorios los pidió Edwin (GH6);
- 9: ya contestada en el punto 2;
- 10: el historial corto de su HTML;
- 11: sin su portada. El menú de SinCo hace lo mismo y cuida los permisos de cada rol.

Si Edwin quiere otra cosa en alguna, se cambia.

**Pedido (usuario, 07/12):** Edwin pide volver a montar DESDE CERO «Gestión humana» y «Sistemas» (Inventario de
activos tecnológicos) tal cual su HTML, porque lo actual «quedó mal montado y se dañó con vínculos entre los dos».

**El HTML:** `Plataforma_InConexion (2).html`, en el equipo del usuario, fuera del repo.
- Es de Edwin: **no se sube al repo ni se edita.**
- Tiene la misma huella SHA-256 que `docs/gestion-humana/Plataforma_InConexion.html`, la copia del 23/11 (ignorada por
  git) con la que se hicieron GH0–GH8 e INV1–INV7. **Es el mismo archivo, byte a byte.**
- **Ojo:** la parte del Inventario trae datos reales embebidos (la plantilla `SEED_RAW`). Este plan describe solo su
  estructura (pantallas, nombres de campos y conteos), nunca valores.

## Resumen

- **Es el mismo HTML del 23/11.** No trae pantallas nuevas: hay que montar mejor lo que ya estaba.
- **Talento humano ya es el código de Edwin.** Sale de su HTML con un generador; solo cambia dónde guarda (en el
  servidor, no en el navegador). Sus datos ya tienen el formato de Edwin: no hay que convertirlos.
- **El Inventario de sistemas no es el código de Edwin.** Es una versión propia de SinCo, con tablas y pantallas
  propias, que imita su apariencia. Ahí están casi todas las diferencias (§ 2.3).
- **El vínculo entre los dos está roto en un sentido y es distinto en el otro** (§ 2.2):
  1. al registrar un retiro, Talento humano **siempre dice «sin elementos pendientes en Sistemas»**, aunque la persona
     tenga equipos;
  2. en el HTML los agentes salen solos de Gestión humana; en SinCo, Sistemas los crea a mano.
- **Propuesta (§ 3):** hacer con el Inventario lo mismo que con Talento humano.
  - Generarlo del HTML de Edwin, sin los datos reales que trae.
  - Guardar en el servidor.
  - Unir los dos módulos por el servidor, con lo mínimo.

  Talento humano se vuelve a generar del mismo HTML, con el vínculo arreglado.
- **Nada se borra:** respaldo y conteo antes de empezar, y las tablas viejas se quedan. Las rutas viejas responden 410,
  como con el Inventario anterior (Fase 383) y la Gestión humana anterior (GH7).
- **Datos reales a cuidar: ninguno** (P0, 07/12, en solo lectura):
  - Talento humano: 0 empleados, solo sus catálogos;
  - Inventario: solo lo de prueba de noviembre, más 1 torre libre del 26/11 que solo tiene el código.

  Por eso se empieza vacío (P4), con las tablas viejas y las copias como respaldo.
- **Decisiones viejas (§ 4):**
  - **las 4 decisiones vigentes del usuario (27/11) cambian si va «tal cual»:**
    - 16: importar asignaciones solo para previsualizar. Su HTML importa y guarda enseguida;
    - 18: el `.json` solo se descarga. Su HTML también restaura;
    - 19: sin Zona de cuidado. Su HTML la tiene;
    - 20: los estados solo se renombran. Su HTML no deja renombrarlos, pero sí agregar.

    **Edwin, 07/12: el HTML manda en las 4.** Solo se agrega una confirmación antes de «Restaurar» y de «Reemplazar
    todo»;
  - el HTML **no** reabre «cada elemento por separado, sin equipo de mesa» (18/11 y parte 5);
  - **sí** cambia los agentes a mano, entregar desde el elemento, las actas de reparación, malo y baja, y el aviso (sin
    bloqueo) para una cédula que no está en Gestión humana.
- **Edwin ya respondió las preguntas 1 a 4** (arriba y en § 5): las fases empezaron el 07/12.

## 1. Qué trae el HTML

### 1.1 Cómo está armado

- **Portada «¿A dónde quiere ir?»:** 2 tarjetas, Gestión Humana e Inventario de activos tecnológicos, con sus conteos.
- **Las 2 apps van dentro del mismo archivo**, como texto, y se abren en la misma pestaña.
  - **Comparten el almacenamiento del navegador (`localStorage`): ese es todo el vínculo entre las dos.**
  - Por eso, fuera de una plataforma, cada computador tiene su propia copia de los datos.
- **No tiene inicio de sesión ni roles:** quien abre el archivo ve y cambia todo. En el Inventario, «Usuario» es un
  texto libre que firma los cambios.
- **Trae sus librerías dentro:**
  - SheetJS 0.18.5, para Excel, en las 2 apps;
  - jsPDF 2.5.1 y cptable, para el PDF, en el Inventario.

  Son versiones de 2022, con avisos de seguridad publicados después.
- **Adjuntos en el navegador (IndexedDB):** los soportes de Gestión humana y las actas firmadas del Inventario, hasta
  8 MB cada uno.
- **El Inventario trae datos reales** en `SEED_RAW` (para cargarlos la primera vez). Nunca se copian ni se leen.

### 1.2 Gestión humana («Talento humano»)

- **Menú (10 vistas):**
  - Panel, Empleados, Incapacidades y ausentismos, Costos de ausentismo y Alertas;
  - Vacaciones, Cumpleaños, Retirados, Administrativo y Copias de seguridad.

  Además, la ficha de cada empleado y los Indicadores de impacto.
- **Ficha del empleado:** 6 pestañas (contrato, personal, seguridad social, contacto, adicional y emergencia) y
  45 campos. Todos son obligatorios, salvo los calculados y los internos.
- **Catálogos editables (14), en Administrativo:**
  - sedes, operaciones y cargos (con salario base);
  - tipos de contrato, ARL, EPS, pensión, cesantías y cajas de compensación;
  - estados de carnet, tallas y parentescos;
  - tipos de novedad y motivos de retiro.

  También tiene parámetros: días de aviso, días de vacaciones acumuladas y campos clave.
- **Flujos:**
  - alta y edición de empleados, y cambio de cargo con su historial;
  - **retiro:**
    - pide fecha, motivo, si es recontratable, al menos un soporte y observaciones;
    - anula solo las vacaciones y novedades posteriores;
    - recuerda los días de vacaciones pendientes;
    - **muestra qué debe devolver la persona a Sistemas (lo lee del Inventario)**;
  - reintegro, que guarda el historial de retiros;
  - vacaciones: 15 días hábiles por año, con los festivos de Colombia, periodos, saldo, programadas, en curso,
    disfrutadas o compensadas;
  - novedades (incapacidades, licencias, permisos y ausencias) con soportes, y costo del ausentismo;
  - alertas: fin del periodo de prueba, fichas incompletas, cumpleaños, vacaciones sin programar o acumuladas;
  - Excel (importar y exportar) y copia de seguridad `.json` (guardar y restaurar).
- **Guarda en 6 llaves:** `inconexion_gh_empleados_v1` y sus `_vac`, `_nov`, `_aus`, `_auscfg` y `_cfg`.

### 1.3 Inventario de activos tecnológicos («Sistemas»)

- **Menú:**
  - Panel general;
  - Ciclo de elementos: Registrar ingreso, Libres, Asignados, En reparación y Malos;
  - Gestión: Agentes, Actas, Equipos administrables, Historial y Ajustes y datos;
  - además, la vista «Inventario» (resumen por tipo).
- **Elementos:** torre, monitor, teclado, mouse, diadema y portátil, **cada uno por separado**, con su código y su
  serial.
  - El formato viejo «equipo de mesa» solo se acepta al importar, y se parte en elementos.
  - No hay componentes (`COMPS=[]`).
- **Tipos de tecnología propios:** con un editor de campos (texto, número, fecha, lista o sí/no) e ícono. También se
  asignan a agentes.
- **Equipos administrables:** servidor, switch, DVR/NVR, router/firewall, access point, UPS y otro, con sus propios
  estados.
- **Estados:** Libre, Asignado, En reparación, Malo y Dado de baja. Propiedad: InConexion o Alcom. Rendimiento según la
  RAM.
- **Listas editables:** sedes, operaciones, estados y propiedades.
- **Agentes:** el propio HTML agrega una «integración con Gestión Humana».
  - **Salen solos de Gestión humana:** todas las personas con cédula.
    - Nombre, cédula y operación quedan bloqueados («Viene de Gestión Humana»).
    - Se actualizan solos y pasan a los elementos que la persona tiene asignados.
  - **No hay agentes a mano** («Las personas se registran en Gestión Humana»).
  - La vista Agentes muestra solo las personas activas, con lo que tienen y su estado de hoy (vacaciones, ausente o
    retirado).
- **Entregar y recibir:**
  - se entrega **solo desde Agentes:**
    - un desplegable por tipo, con los libres;
    - varios elementos con **una sola acta**;
    - observación obligatoria;
  - **uno por tipo**, y torre y portátil cuentan como el mismo «equipo de cómputo»;
  - lo entregado queda bloqueado: para cambiarlo, primero hay que recibirlo;
  - al recibir (uno, un cambio o «todo»):
    - se elige cómo queda: Libre, En reparación o Malo;
    - el acta firmada es opcional; si no se sube, se genera el PDF para imprimir y firmar;
  - a un retirado no se le entrega nada, y tiene «📥 Recibir todo con una acta».
- **Actas:**
  - **solo cuando se entrega o se recibe un elemento** (también en un cambio). Reparación, daño, baja y retorno no
    generan acta, y se quitan las pendientes de esos tipos;
  - número `ACT-AAAA-NNNN`, sin repetir;
  - pasan por Por completar → Por firmar → Firmada;
  - el PDF se hace con jsPDF y la firmada se sube escaneada, en PDF;
  - pestañas: pendientes, firmadas y «Novedades de GH».
- **Novedades de Gestión humana**, dentro de Actas:
  - retirados con equipos (se pide recibir todo);
  - ausentes hoy (solo informativo: sirve para mantenimiento, sin acta);
  - los que salen en los próximos 7 días;
  - agentes sin registro en Gestión humana.

  Al abrir, avisa si hay retirados con equipos.
- **Otros:**
  - Historial;
  - columna «Último responsable» en En reparación y Malos;
  - Excel (importar y exportar);
  - hojas imprimibles (ficha del elemento, y agentes con sus equipos);
  - copia `.json` (guardar y restaurar);
  - «Zona de cuidado» (borrar todo).
- **Guarda en 1 llave:** `inventario_activos_inconexion_v1`.
  - Es un solo documento con todos los tipos, agentes, asignaciones, actas, historial y listas.
  - Los PDF van en IndexedDB.

### 1.4 Roles

El HTML no tiene roles. En SinCo se proponen los de hoy:
- **Talento humano:** el administrador completo y el rol GESTION_HUMANA;
- **Inventario:** ADMIN y SISTEMAS.

Cada rol ve del otro módulo solo lo mínimo (§ 3, P3).

### 1.5 La relación entre los dos

| Quién lee | Qué lee del otro | Para qué |
|---|---|---|
| Inventario ← Gestión humana | Empleados: id, nombre, cédula, operación, cargo, sede, estado, fecha de retiro y celular. Vacaciones: fechas (solo «Disfrute»). Novedades: solo fechas, sin el tipo. | Crear y actualizar los agentes, no entregar a retirados, el estado de hoy y las Novedades de GH. |
| Gestión humana ← Inventario | Agentes (cédula y nombre) y lo asignado a cada uno (tipo y código). | Al registrar un retiro, decir qué debe devolver la persona. |

**Ninguna de las dos escribe en la otra: solo leen.** Es lo que hay que conservar.

## 2. Comparación con SinCo hoy (producción 1.327.14)

### 2.1 Lo que hay

| | Talento humano | Inventario de sistemas |
|---|---|---|
| **Código** | El de Edwin. Lo genera `scripts/gestion-humana/generar-talento-humano.js` en `public/gestion-humana/`. | Propio de SinCo: `public/js/activos.js` y `server/activos*.js`. Imita la apariencia de Edwin. |
| **Dónde guarda** | `gh_estado`: las 6 llaves de Edwin, un documento JSON por llave, con versión y 409 si otro guardó antes. `gh_bitacora`: quién y cuándo, sin contenido. `gh_archivos` + S3 privado: soportes. | 9 tablas: `activos`, `activos_tipos`, `activos_listas`, `activos_estados`, `activos_textos`, `activos_historial`, `activos_agentes`, `activos_asignaciones` y `activos_actas`. S3 privado: actas firmadas (`ACTAS_S3_BUCKET`). |
| **Rutas** | 7: `GET /gh/acceso`, `GET /gh/estado`, `PUT /gh/estado/:clave`, `POST`, `GET` y `DELETE /gh/archivos`, y `GET /gh/bitacora`. | 37 bajo `/activos`: configuración (tipos, estados, textos y listas), copia, panel, resumen, elementos, estado, historial, importar, agentes (con entregar), asignar, reasignar, devolver, cambiar, actas (anular, completar y firmada), `novedades-gh`, `gh-personas` y `gh-nombre`. |
| **Quién entra** | Administrador completo y rol GESTION_HUMANA (con `GH_ROL_ACTIVO=1`, encendido desde el 27/11). | ADMIN y SISTEMAS. |
| **Pantalla** | Iframe del mismo origen (`talento-humano.html`). | Ventana de SinCo (`#activos-overlay`), siempre oscura (INV1). |
| **Vínculo con el otro** | Busca la llave del Inventario en el navegador: **roto** (§ 2.2). | `server/gh-novedades.js` lee `gh_estado` en el servidor, solo lectura y por cédula: Novedades de GH (GH4), búsqueda de personas, estado del agente y bloqueo a retirados (INV3). |

**Restos que ya no se usan (no se borran):**
- `gestion_humana_personal` (GH7, rutas con 410);
- `inventario_items` e `inventario_movimientos` (Fase 383, rutas con 410).

### 2.2 Lo que está roto

1. **El retiro siempre dice que no hay equipos.**
   - `equiposSistemas` (en `public/gestion-humana/talento-humano-app.js`) busca los equipos de la persona en la llave
     `inventario_activos_inconexion_v1` del navegador.
   - En SinCo esa llave nunca existe: el Inventario vive en tablas del servidor, y `GH_STORE` manda al `localStorage`
     del navegador todo lo que no es una de las 6 llaves de Gestión humana.
   - Resultado: **al registrar un retiro, Talento humano siempre muestra «✓ Sin elementos pendientes en Sistemas»**,
     aunque la persona tenga equipos. No sale ningún error: es un aviso falso.
2. **Los agentes no salen de Gestión humana.** En el HTML se crean y se actualizan solos (`syncGH`). En SinCo, Sistemas
   los crea a mano (desde INV3 puede buscarlos en Gestión humana) y solo se cruzan por cédula. Por eso:
   - si Gestión humana corrige un nombre o una operación, el agente no se entera;
   - una persona nueva no aparece en Agentes hasta que Sistemas la crea;
   - se puede crear un agente que no está en Gestión humana (con aviso).
3. **Las mismas reglas, escritas 2 veces.**
   - Las Novedades de GH, el «estado de hoy» y el bloqueo a retirados están en el código de Edwin y también en
     `server/gh-novedades.js`.
   - La versión de SinCo tiene 2 diferencias a propósito:
     - si la cédula no aparece, no busca por nombre;
     - una novedad sin fecha de fin cuenta como ausente.
   - Si una cambia y la otra no, los dos módulos dicen cosas distintas.

### 2.3 Lo que es distinto en el Inventario

| Tema | HTML de Edwin | SinCo hoy |
|---|---|---|
| Agentes | Salen solos de Gestión humana; no hay a mano. | A mano, con búsqueda en Gestión humana. Si la cédula no está, se avisa y se deja (decisión de Edwin, 25/11). |
| Dónde se entrega | Solo desde Agentes. | Desde Agentes (INV3) y desde el elemento: asignar, reasignar y cambiar (I3). |
| Uno por tipo | Contando lo que la persona ya tiene. Torre y portátil son el mismo «equipo de cómputo». | Solo dentro de una misma entrega: en otra entrega puede recibir otro del mismo tipo. Torre y portátil son tipos distintos. |
| Recibir | Se elige el destino; hay «Recibir todo» con una acta; la firmada es opcional. | «Devolver» con destino y motivo, elemento por elemento (no hay «todo»). |
| Actas | Solo al entregar y al recibir. | También reparación, retorno, malo, baja y cambio (automáticas, I4). |
| Número del acta | `ACT-AAAA-NNNN`. | Número seguido. |
| Novedades de GH | Pestaña dentro de Actas, con aviso al abrir. | Sección propia (GH4). |
| «Último responsable» | En En reparación y Malos. | No está. |
| Inmuebles | No existen. | Tipos de «inmuebles» sembrados, sin elementos (I1). |
| Usuario | Texto libre. | La cuenta de SinCo. |
| Copia `.json` | Guardar y restaurar. | Solo descargar (INV6). |
| Zona de cuidado | Borrar todo. | No está (GH5, 23/11: en SinCo todo vive en el servidor). |
| Historial | Fecha, Usuario, Acción, Tipo, Código y Detalle. | Más columnas: estado antes y después, y motivo (decisión del usuario, 23/11). |
| Acta firmada | En el navegador. | S3 privado. |
| Guardado | 1 documento. | 9 tablas. |

**Igual o casi igual** (INV1–INV7 y GH5):
- la apariencia oscura, el Panel general, Registrar ingreso y las vistas por estado;
- los campos obligatorios, el rendimiento por RAM, los tipos propios y los equipos administrables;
- los estados de acta (Por completar → Por firmar → Firmada), las hojas imprimibles y Excel.

### 2.4 Lo que es distinto en Talento humano

Es el código de Edwin, con los cambios de su generador:
- sin portada ni aviso de «vista previa» (SinCo pone su menú);
- **sin datos de prueba** (pedido de Edwin, 23/11);
- SheetJS de SinCo (0.20.3) en vez del que trae el HTML;
- guarda en el servidor (GH2), y los soportes van a S3 (GH3);
- salario (> 0) y sede obligatorios, con aviso claro (GH6, pedido de Edwin);
- tamaños para celular: pestañas y botones de 44 px (v1.267.1);
- «⌂ Menú principal» vuelve a SinCo.

Las fórmulas y las pantallas no se tocaron.

## 3. Cómo rehacerlo desde cero sin perder datos

### 3.1 La idea

Montar el Inventario como ya está Talento humano: **el código de Edwin, tal cual**, generado de su HTML, con 3 piezas
de SinCo alrededor:
- un **adaptador** que guarda en el servidor lo que su código guarda en el navegador;
- el **paso de los PDF a S3**;
- un **vínculo por el servidor**, que le da a cada módulo solo lo que el código de Edwin lee del otro.

Talento humano se vuelve a generar del mismo HTML (sale igual) y recibe el vínculo arreglado. El Inventario de SinCo se
retira como se retiró el anterior: sin borrar tablas.

**Por qué así y no rehacer las pantallas a mano:**
- el pedido es «tal cual su HTML». Con el código de Edwin, cada pantalla, regla y texto es el suyo;
- si Edwin manda un HTML nuevo, se pasa con el generador en vez de imitarlo otra vez.

### 3.2 Qué datos reales hay que cuidar

**Conteo de P0 (07/12/2026):** en solo lectura, con la sesión del usuario. Solo GET y solo cifras.

| Dónde | Qué | Hoy |
|---|---|---|
| `gh_estado` | Empleados, vacaciones, novedades, ausentismo y configuración de Talento humano. | **0 empleados**, 0 vacaciones, 0 novedades y 0 ausentismos. Solo hay configuración: 14 catálogos con 83 opciones. Nada se guarda desde el 23/11 (6 guardados, todos ese día). |
| `gh_archivos` + S3 | Soportes de Gestión humana. | 0. El 23/11 se subió y se borró 1 de prueba (GH3). |
| `activos*` (sistemas) | Elementos, agentes, asignaciones, actas e historial. | 2 torres: 1 de baja (la prueba del 18 al 20/11) y 1 libre, creada el 26/11 por otra cuenta, **solo con el código** (sin marca, modelo, serial, sede ni operación). 1 agente de prueba, inactivo y sin documento. 0 asignaciones abiertas. 5 movimientos de historial. |
| `activos_actas` + S3 | Actas y PDF firmados. | 3 de prueba: 1 firmada (PDF de 149 bytes) y 2 anuladas («Prueba 371b»). |
| `activos*` (inmuebles) | Tipos sembrados. | 3 tipos, 0 elementos. |

**Respaldos:**
- **el diario está bien:** la «Salud del servidor» del 06/12 dice respaldo de las 03:15, 183,6 MB, servicio
  `success` y subida a S3 bien. El del 07/12 se ve en la Salud de esa tarde;
- **copias `.json` fuera del repo,** en `C:\Users\filid\datos-inconexion\p0-gh-sistemas-2026-12-07\`: Talento humano
  (2.965 bytes), Inventario de sistemas (8.713) e inmuebles (1.161).

**Conclusión: no hay datos reales que convertir.**
- **Talento humano no se convierte:** lo que tiene (su configuración) ya está en el formato de Edwin y sigue en las
  mismas llaves de `gh_estado`. Volver a generar el código no lo toca.
- **Inventario: se empieza vacío** (P4). Las tablas viejas y las copias quedan como respaldo. La torre libre del 26/11
  no es real (Edwin, 07/12).
- **Justo antes de P4 se cuenta otra vez,** por si alguien carga datos mientras tanto.

### 3.3 Fases

**Reglas de todas las fases:**
- cada una con su rama y su PR, pruebas, CI en verde, versión y CHANGELOG. El usuario autorizó mergearlas con el CI en
  verde (07/12); antes de cada una que escriba en producción se le avisa;
- nada de deploys entre 12:40 y 13:20, ni cerca de la corrida de las 7:00;
- la regla «cada elemento por separado» no cambia.

**P0 — Respaldo y conteo (solo lectura). Hecho el 07/12: resultado en § 3.2.**
- Conteo en producción por la interfaz, solo GET y solo cifras (nunca nombres):
  - Talento humano: empleados (activos y retirados), vacaciones, novedades y soportes;
  - Inventario: elementos por tipo y estado, agentes, asignaciones abiertas, y actas por estado y firmadas.
- Respaldo de la base de menos de 24 h (el diario, cifrado en S3). Además, otro con `VACUUM INTO` justo antes de cada
  deploy que cambie datos.
- Copias `.json` de los 2 módulos (`GET /activos/copia` y la «Copia de seguridad» de Talento humano), **fuera del
  repo**.
- Lista de los PDF en S3: solo cuántos son y cuánto pesan.
- Con esas cifras se decide P4: convertir los datos o empezar vacío. **Resultado:** no hay datos reales, así que P4
  empieza vacío.

**P1 — Inventario generado del HTML (1 día). Hecho el 07/12 (v1.328.0).**
- Un generador nuevo, `scripts/gestion-humana/generar-inventario.js`, igual al de Talento humano:
  - lee solo `app-inv`;
  - **cambia `SEED_RAW` por una plantilla vacía** y falla si queda algún dato. Lo comprueba una prueba guardiana, con
    un HTML de prueba de datos inventados;
  - quita la portada y el aviso de «vista previa»;
  - usa SheetJS y jsPDF como archivos propios de SinCo, en versiones actuales y revisadas;
  - «Menú principal» vuelve a SinCo.
- Sale en `public/gestion-humana/inventario.{html,css}` e `inventario-app.js`, en un iframe del mismo origen. Sus
  `onclick` en línea necesitan funciones globales, igual que Talento humano.
- Mientras tanto **solo lo ve el administrador completo**, como «Inventario (nuevo)» y vacío. Sistemas sigue con el de
  hoy.
- **Las reglas son las de su HTML** (Edwin, 07/12). Lo único que se agrega es **una confirmación más** en 3 botones, que
  su HTML ya preguntaba una vez:
  - «Restaurar copia» (`.json`);
  - «Restaurar datos de la plantilla»: en SinCo la plantilla va vacía, así que borra todo, y la confirmación lo dice;
  - «Reemplazar todo el inventario», al importar un Excel.
- **Un solo botón menos:** «Abrir en otra pestaña». La sesión de SinCo vive en su pestaña, y 2 copias abiertas chocarían
  al guardar.
- **En P1 todavía no guarda,** y lo dice en 3 partes: lo que se registre se pierde al cerrar. Guarda desde P2.
- **Revisión de seguridad:** el código de Edwin corre con el mismo origen que SinCo, así que un nombre con código podría
  leer la sesión de SinCo.
  - Todo texto que escribe una persona tiene que pasar por su función `esc()` antes de pintarse.
  - Ya la usa mucho: 378 veces en el Inventario y 268 en Talento humano.
  - Se revisan los textos que no pasan por ella.
  - **Resultado:** se protegieron los que faltaban (nombres de tipos de tecnología y fechas, sobre todo). Una prueba en
    Brave llenó todos los campos con textos que intentan ejecutar código y recorrió todas las pantallas y ventanas:
    ninguno corrió. Además, una copia `.json` con los códigos internos alterados no se restaura, y los archivos que
    trae una copia solo se abren como PDF.

**P2 — Guardar en el servidor (1 a 1½ días). Hecho el 07/12 (v1.329.0).**
- **Adaptador `INV_STORE`** (como `GH_STORE`): la llave `inventario_activos_inconexion_v1` va al servidor.
  - Tablas nuevas `inv_estado` e `inv_bitacora`, aparte de las de Gestión humana, para que cada una tenga sus permisos.
- **El documento se parte por secciones:** cada tipo de elemento, agentes, asignaciones, actas, historial y listas.
  - Cada sección lleva su versión y responde 409 si otra persona guardó antes, sin pisar.
  - Con un solo documento, 2 personas de Sistemas trabajando al tiempo chocarían en cada cambio.
- **Actas firmadas** (su IndexedDB): van a S3 privado, en el bucket de actas que ya existe (`ACTAS_S3_BUCKET`). El tipo
  se revisa por el contenido (PDF) y el tope es de 8 MB.
- Entran ADMIN y SISTEMAS, como hoy. Su «Usuario» lo escribe cada quien, como en su HTML (pregunta 7).
- **Cómo quedó:**
  - Solo viaja la sección que cambió. Si 2 personas guardan a la vez, se juntan los cambios registro por registro. Si
    las 2 cambiaron el mismo elemento, queda el de la primera y a la otra se le avisa.
  - Su código ya sabía tomar lo que guardaba «otra pestaña»: ahora toma así lo que guarda otra persona.
  - Antes de un cambio grande (20 registros o más quitados o cambiados de una vez: «Restaurar», «Reemplazar todo»,
    «Borrar todo»), el servidor deja una copia completa en `inv_respaldo`. Se recupera con «Restaurar copia».
  - «Usuario» y la fecha de la última copia son de cada persona: quedan en su navegador. Los datos, nunca.
  - La tarjeta sigue solo para el administrador hasta P4.

**P3 — El vínculo por el servidor, con lo mínimo (1 día). Arregla lo roto. Hecho el 07/12 (v1.330.0).**
- **Inventario ← Gestión humana:** una ruta de solo lectura (ADMIN y SISTEMAS).
  - Entrega las 3 llaves que lee el Inventario, **recortadas** a los campos de § 1.5.
  - Nunca van salario, EPS, contacto de emergencia, diagnóstico ni el tipo de novedad.
  - Con cargo y celular, como en su HTML (pregunta 5).
  - `INV_STORE` las sirve con el mismo nombre. Así `window.GH` y `syncGH` de Edwin funcionan sin tocarlos.
- **Gestión humana ← Inventario:** una ruta de solo lectura (administrador completo y GESTION_HUMANA).
  - Entrega la llave del Inventario **recortada** a los agentes (cédula y nombre) y lo que cada uno tiene asignado
    (tipo y código).
  - Sin seriales, precios ni especificaciones.
  - `GH_STORE` la toma de ahí, y **el aviso del retiro vuelve a funcionar**.
- **Ninguno escribe en el otro**, como en el HTML: si el código intenta guardar una llave ajena, el adaptador no la
  manda.
- **`server/gh-novedades.js` deja de calcular su propia versión** (§ 2.2, punto 3). La regla queda una sola vez, la de
  Edwin. Los ajustes de SinCo (no buscar por nombre si la cédula no aparece, y la novedad sin fecha de fin como ausente)
  no se vuelven a aplicar: «tal cual en TODO» (pregunta 6).
- **Cómo quedó:**
  - Las personas llegan al Inventario con sus datos (`GET /api/inv/estado`). De quien se retiró va solo su estado y la
    fecha; de las ausencias, solo las de hoy en adelante y sin el tipo.
  - Gestión humana lee `GET /api/gh/inventario` al abrir y **otra vez antes de cada retiro**. Si no puede leerlo, no abre
    el retiro y lo dice: si lo abriera, su aviso diría «sin elementos pendientes» sin saberlo, que era el error.
  - El agente que sale de Gestión humana lleva siempre el mismo código, para que no quede 2 veces si 2 personas de
    Sistemas abren a la vez.
  - `server/gh-novedades.js` ya no lo usa nadie en lo nuevo: solo el inventario de hoy, y se va con él en P5.

**P4 — Convertir los datos o empezar vacío, y cambiar (½ a 1 día). Hecho el 07/12 (v1.331.0): empezó vacío.**
- **P0 (07/12) encontró solo lo de prueba: se empieza vacío,** y las tablas viejas quedan como respaldo. Justo antes se
  cuenta otra vez.
- **Si para entonces aparecen datos reales:** un script los convierte al formato de Edwin.
  - **Qué pasa:** elementos por tipo con sus campos, agentes (unidos a Gestión humana por cédula), asignaciones
    abiertas, actas con su PDF en S3, listas y tipos propios.
  - **El historial completo se guarda aparte,** para que no se pierda aunque el HTML muestre menos columnas.
  - **Antes, un dry-run con cifras:** cuántos de cada cosa entran y cuántos no caben (actas de reparación, malo y
    baja, inmuebles y actas anuladas).
  - **Ensayo** con una copia de la base en local, y revisión con Playwright y Brave a 375, 768 y 1440 px.
- **El cambio:** la tarjeta «Inventario de sistemas» abre el nuevo, para ADMIN y SISTEMAS.

**P5 — Retirar el Inventario de SinCo (½ día). Hecho el 07/12 (v1.332.0).**
- Las rutas `/activos/*` responden 410 con un aviso, como en la Fase 383 y GH7.
- Las 9 tablas y los PDF en S3 se quedan. Borrarlos sería otra migración destructiva, con inventario, dry-run,
  respaldo y «OK borrar».
- Se actualiza la regla del Inventario en `CLAUDE.md`.

**P6 — Talento humano regenerado (½ día, junto con P3). Hecho el 07/12: salió idéntico, sin un solo cambio.**
- Como el HTML es el mismo, el generador debe dar el mismo código: se comprueba.
- Se revisa con Edwin qué cambios de SinCo se quedan (§ 2.4, pregunta 8).
- Sus datos no se tocan: ya tienen el formato de Edwin.

**Total aproximado:** de 4½ a 5 días de trabajo, sin contar P0 (hecho) ni las respuestas de Edwin.

**Orden:** P0 → P1 → P2 → P3 y P6 → P4 → P5.

### 3.4 Riesgos y cómo se cubren

- **Datos reales del HTML:** el generador nunca lee ni imprime `SEED_RAW`, y la prueba guardiana falla si queda algo.
- **Dos personas a la vez:** secciones con versión, y 409 sin pisar (P2).
- **Tamaño:**
  - hay un tope por sección;
  - los PDF van a S3, no al documento;
  - hay que vigilar el historial, que crece.
- **Privacidad entre roles:** Sistemas no ve salarios ni datos de salud, y Gestión humana no ve seriales ni
  especificaciones (P3).
- **Seguridad del código ajeno:** se revisa `esc()` y se usan librerías actuales (P1).
- **Volver atrás:** hasta P5, el Inventario de hoy sigue entero (tablas y rutas), y cada fase se revierte con su PR.

## 4. Decisiones viejas del Inventario: ¿el HTML las cambia?

### 4.1 Las decisiones vigentes del usuario (27/11): 16, 18, 19 y 20

- Son las «Decisiones vigentes» que el usuario fijó el 27/11, al pedir las partes del Inventario (INV1–INV7).
- No estaban en la bitácora. El usuario las confirmó el 07/12: no eran fechas, como se leyó en la primera versión de
  este plan.

| Decisión | ¿El HTML la cambia? | Cómo mantenerla |
|---|---|---|
| **16) Importar asignaciones solo para previsualizar, sin escribir hasta el OK del usuario con el archivo.** Hoy SinCo no importa asignaciones: su Excel solo crea elementos nuevos, y antes muestra la revisión. | **Sí.** «Importar Excel» guarda enseguida, sin vista previa: elementos, equipos administrables, agentes (los crea, aunque deberían salir de Gestión humana) y el historial de asignaciones. Tiene 2 modos: «Combinar» (actualiza por código y agrega) y «Reemplazar todo el inventario», que solo pide confirmar. | **En el generador:** la importación corre primero sobre una copia y muestra el resumen, y nada se guarda sin confirmar. **Además,** cargar asignaciones reales sigue necesitando el OK del usuario con el archivo. |
| **18) El `.json` solo se descarga.** | **Sí.** Tiene «Restaurar», que reemplaza todos los datos, también las actas firmadas que trae la copia. | Sin el botón «Restaurar». Si Edwin lo necesita, solo para el administrador completo y con un respaldo antes (pregunta 9). |
| **19) Zona de cuidado: NO.** | **Sí.** Tiene «Restaurar datos de la plantilla» y «Borrar todo». En SinCo la plantilla va vacía (sin `SEED_RAW`), así que «Restaurar datos de la plantilla» también borraría todo. | Sin la tarjeta. |
| **20) Los estados solo se pueden renombrar.** | **Sí, al revés.** En el HTML, los 5 estados de siempre vuelven solos al abrir: no se pueden renombrar ni quitar. Sí se pueden agregar estados nuevos, pero las vistas no los usan. | La tarjeta «Estados» queda de solo lectura, con los 5 de siempre. Renombrar como en INV6 obligaría a tocar su código en muchas partes: solo si el usuario lo pide. |

**La recomendación era mantener las 4. Edwin decidió el 07/12 que el HTML manda en las 4:** importar guarda de una vez,
«Restaurar» y «Zona de cuidado» se quedan, y los estados van como en el HTML. Solo se agrega una confirmación antes de
«Restaurar» y de «Reemplazar todo».

### 4.2 Otras decisiones viejas del Inventario

| Decisión | Fecha y fase | ¿El HTML la cambia? |
|---|---|---|
| **Cada elemento por separado, sin «equipo de mesa».** Regla en `CLAUDE.md`. | 18/11 (E1 y E2), confirmada el 27/11 | **No.** El HTML hace lo mismo: `migrateV2` parte el «equipo de mesa» viejo en elementos, no hay componentes (`COMPS=[]`), y el botón «Armar equipo» quedó sin uso porque la torre es un elemento más. |
| **Agentes a mano** (nombre, documento opcional, sede y operación) y asignación desde el elemento. | 18/11 (E2) | **Sí.** En el HTML los agentes salen solos de Gestión humana y se entrega solo desde Agentes. |
| **Actas en PDF, y la firmada en S3 privado.** | 18/11 (E3 y 371b) | **En parte.** El HTML también tiene actas de entrega y de recibo, pero guarda la firmada en el navegador. Se propone seguir con S3 (P2). |
| **Formularios editables por Sistemas** (campos por tipo y textos de las actas). | 19/11 (E4) | **No.** El HTML tiene su propio editor de tipos y campos, y se usa ese. |
| **Menú del diseño de Edwin, vistas por estado e inmuebles.** | 19/11 (I1) | **Sí, en los inmuebles:** el HTML no los tiene (pregunta 4). Lo demás coincide. |
| **Campos, rendimiento por RAM y filtros.** | 19/11 (I2) | **No.** Vienen en el HTML. |
| **Gestión desde el elemento** (asignar, reasignar, devolver y cambiar). | 19/11 (I3) | **Sí.** En el HTML, desde el elemento solo se recibe; todo lo demás va por Agentes. |
| **Actas automáticas** (reparación, retorno, malo, baja y cambio). | 19/11 (I4) | **Sí.** El HTML solo hace actas al entregar y al recibir, y quita las pendientes de los demás tipos. |
| **Equipos administrables.** | 19/11 (I5) | **No.** Vienen en el HTML. |
| **Historial, Excel, PDF e importación.** | 19/11 (I6) | **Casi no.** Vienen en el HTML, pero el historial de SinCo tiene más columnas (pregunta 10). |
| **Retiro del Inventario anterior** (tablas quietas, rutas con 410). | 20/11 (Fase 383) | **No.** Este plan repite ese patrón con el Inventario de hoy (P5). |
| **Parte 5:** sin componentes ni armado de equipos; solo hojas imprimibles. | 27/11 (INV5, decisión de Edwin) | **No.** El HTML es igual, y sus hojas imprimibles (`printFicha` y `printAgentes`) vienen dentro. |
| **Cédula que no está en Gestión humana:** avisar, no bloquear (`CEDULA_SIN_GH = 'avisar'`). | 25/11 (Edwin) | **Sí.** En el HTML no hay agentes a mano, así que no hay cédulas sueltas. |
| **Sin «Usuario», sin copia `.json` ni Zona de cuidado** (GH5), **y Historial con más columnas** (decisión del usuario). INV6 agregó después la copia, solo para descargar. | 23/11 (`docs/gestion-humana/inventario-diferencias.md`, filas 8 y 9); INV6 el 27/11 | **Sí, si es «tal cual».** El HTML tiene «Usuario», restaurar copia y Zona de cuidado (decisiones 18 y 19, § 4.1), y un historial más corto (preguntas 7, 9 y 10). El tema oscuro ya se igualó en INV1. |

## 5. Preguntas para Edwin

**Respondidas el 07/12: las respuestas están al inicio del plan.** Las preguntas quedan como se hicieron.

1. **¿Qué se dañó exactamente?** ¿En qué pantalla, y qué pasó? Por ejemplo: retiró a alguien y no le avisó de los
   equipos, o no le apareció una persona en Agentes. Con 1 o 2 casos se confirma que el plan los cubre.
2. **¿«Tal cual» también en las reglas, o solo en la apariencia?** Con su código cambian 4 cosas que él mismo aprobó
   antes:
   - no hay agentes a mano (hoy se permite con aviso, desde el 25/11);
   - se entrega solo desde Agentes;
   - no hay actas de reparación, malo ni baja;
   - torre y portátil cuentan como un solo «equipo de cómputo».

   ¿Las 4 quedan como en su HTML?
3. **Datos reales.** En SinCo no hay (P0, 07/12): Talento humano está vacío, y el Inventario solo tiene lo de prueba
   más 1 torre libre del 26/11, con solo el código.
   - ¿Esa torre es real?
   - ¿Tiene datos reales en su HTML, en algún computador?
   - Si los tiene, ¿se suben a SinCo? Sería por la interfaz y con el OK del usuario sobre el archivo (decisión 16).
4. **Inmuebles:** su HTML no los tiene. ¿Se quitan del Inventario?
5. **¿Sistemas debe ver el cargo y el celular de la persona?** Su HTML los copia al agente; SinCo hoy no se los muestra.
6. **¿Se quedan los ajustes de SinCo a sus reglas?**
   - Una novedad sin fecha de fin cuenta como ausente (en su HTML no cuenta).
   - Si la cédula no aparece, no se busca por nombre (su HTML sí busca por nombre).
7. **El «Usuario» del Inventario:** ¿se llena solo con la cuenta de SinCo, o lo escribe cada uno, como en su HTML?
8. **Los cambios de SinCo en Talento humano** (§ 2.4): ¿se quedan el salario y la sede obligatorios, y los tamaños para
   celular?
9. **«Zona de cuidado» y «Restaurar copia»** (borrar todo y reemplazar todo): el usuario decidió no tenerlos
   (decisiones 19 y 18 del 27/11). ¿Edwin los necesita? Si los necesita, solo el administrador completo y con un
   respaldo antes.
10. **Historial:** el de SinCo tiene más columnas (estado antes y después, y motivo). ¿Le sirve el suyo, más corto, o
    se guardan las 2 cosas?
11. **Portada «¿A dónde quiere ir?»:** en SinCo, cada rol ve su tarjeta en el menú. ¿Le basta así?

## 6. Cómo se sigue

1. **P0 está hecho (07/12):** no hay datos reales (§ 3.2).
2. **Edwin respondió (07/12).** El plan ya está ajustado.
3. **Las fases van en orden,** cada una con su PR: P1 → P2 → P3 y P6 → P4 → P5.
   - P1: el Inventario de Edwin se abre en SinCo, vacío y sin guardar, solo para el administrador («Inventario
     (nuevo)»).
   - P2: guarda en el servidor, para todas las personas de Sistemas. La tarjeta sigue solo para el administrador.
   - P3 y P6: el aviso del retiro ya dice qué tiene la persona en el Inventario nuevo, y Sistemas ve la novedad.
   - P4: se contó otra vez (nada real) y «Inventario de sistemas» ya abre el de Edwin, para el administrador y Sistemas.
   - P5: se retiró el inventario de antes (rutas con 410, tablas y PDF quietos) y se quitaron los inmuebles. **Plan terminado.**
4. Cada fase se anota en `docs/historico/progress-fases.md`, como siempre.
