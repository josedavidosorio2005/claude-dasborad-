# Plan: Hospital La María al estilo del ORLANT nuevo (23/12/2026)

**Estado: aprobado por el usuario el 23/12/2026 y construido en un solo PR (v1.411.0), solo para el administrador.** Se hizo todo lo de las dos
partes de la sección 6. WhatsApp y la salida tienen su espacio con un aviso, sin ninguna cifra, hasta que Edwin responda los puntos 3 y 4.
Detalle: `docs/historico/progress-fases.md` (23/12/2026, parte 9).

Pedido del usuario (23/12/2026): el plan de Hospital La María (HLM) al estilo del ORLANT nuevo, como el de
[Clínica Aurora](plan-aurora-nuevo.md). Está comprobado contra el código (v1.409.0) y contra producción (solo lectura y solo conteos).
Las cifras no van aquí porque el repositorio es público.

## 1. En pocas palabras

- **Casi todo ya está construido.** Las seis pestañas de cada sede tienen su sección en el motor desde el piloto de Aurora: llamadas,
  WhatsApp, salida, Total tráfico, Tipificación, Calidad y lo común (Exportar, «Ver datos», variación, mes parcial y «Actualizar datos»).
- **Lo propio de HLM son las sedes.** Son dos tableros, no uno: Castilla y Sede 33, cada una con su ficha, como hoy.
- **Hoy tiene pocos datos.** Cada sede tiene llamadas de diciembre (12 días: el 7 y desde el 10), su Tipificación de entrada y sus
  monitoreos de noviembre y diciembre. No hay WhatsApp ni salida: dependen de Edwin.
- **Recomendación:** hacerlo en dos PR, solo para el administrador, y no abrirlo al cliente hasta que Edwin responda lo de la sección 5.

## 2. Qué hay hoy en cada tablero

| Pestaña | Castilla | Sede 33 | «Sin sede» (el padre) |
|---|---|---|---|
| Tráfico de Llamadas | Diciembre, 12 días, 1 línea | Diciembre, 12 días, 1 línea | Agosto, 2 líneas |
| Tráfico de WhatsApp | Sale vacía | Sale vacía | Agosto, 1 cola |
| Llamadas y WhatsApp de salida | Oculta, sin datos | Oculta, sin datos | Oculta, sin datos |
| Total tráfico | Diciembre, solo llamadas | Diciembre, solo llamadas | Agosto |
| Tipificación | Llamadas de entrada de diciembre | Llamadas de entrada de diciembre | Sin datos |
| Calidad | Noviembre y diciembre, solo los de su plantilla | Igual | Todos los monitoreos |

Una pestaña oculta aparece sola cuando tiene datos.

## 3. Dónde queda cada cosa

«Igual» quiere decir que el motor ya lo hace para Aurora y sirve sin cambios.

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Pantalla para elegir la sede | La misma, sin cambios | Igual: el botón «Nuevo» sale dentro del tablero de cada sede |
| «Cambiar sede» en el encabezado | Encabezado | **Se construye:** vuelve a la pantalla de sedes |
| Título con la sede («Sede Castilla») | Encabezado | Se adapta: la ficha lleva el nombre del hospital y el de la sede |
| Logo: hoy solo sale el de InConexión | Encabezado | Igual, hasta que Edwin mande el del hospital |
| Tráfico de Llamadas: total, contestadas, abandonadas, nivel de servicio a 20 s, nivel de atención, abandono, AHT, ASA y ATA | Tráfico Inbound, canal Llamadas | Igual |
| Semáforo de 3 colores con las metas de «Umbrales» | Las mismas metas, de la misma tabla | Igual |
| Tráfico de WhatsApp, con sus rangos de tiempo y tablas | Tráfico Inbound, canal WhatsApp | Igual en el código. **Sin datos, el canal dice que está pendiente** (pedido del usuario del 23/12); con datos, se ve solo |
| Total tráfico: tres tarjetas y la gráfica por mes | Total tráfico | Igual |
| Tipificación: dos tarjetas, dos tortas y sus filtros | Tipificación | Se adapta: hoy HLM puede separar la salida en General y 3P, y Aurora no. Sin salida no se nota |
| Llamadas y WhatsApp de salida, por mes | Tráfico Outbound | Se adapta: **sin datos, la sección dice que está pendiente** (pedido del usuario del 23/12). Con General, 3P y «Sin clasificar» si Edwin dice que HLM las usa |
| Calidad: tarjetas, gráficas, tablas, filtros y botones | Calidad | **Se adapta (servidor):** los monitoreos de las sedes están guardados en el padre y se separan por el nombre de la plantilla. El motor hoy busca solo por campaña y daría cero |
| Exportar, «Ver datos», variación, mes parcial, «Actualizar datos» y el botón que lleva al mes con datos | Los mismos botones | Igual |
| Botón de Wolkvox del administrador | Encabezado | Igual |
| «Sin sede» y «Datos anteriores (agosto)» | Se quedan en el tablero de siempre | No se pasa (sección 5, punto 1) |

**Lo que el motor tiene y HLM no:** Agendas, Inasistencia, Encuestas, Errores, Gestión líneas internas, Ocupación, ACW, IVR, STA, Gestión
correo y Equidad. No se muestra, porque HLM no tiene esos datos.

## 4. Lo que hay que saber antes

1. **Diciembre está incompleto.** Faltan del 1 al 6, el 8 y el 9: la consulta automática empezó el 10/12. El tablero nuevo lo mostrará
   igual que el de siempre. Cargarlos es una decisión aparte (`docs/pendientes.md`).
2. **La Tipificación solo tiene la entrada.** La salida llega de Wolkvox sin decir de qué sede es y no se guarda.
3. **No hay mes anterior con qué comparar.** La variación empezará a verse en enero.
4. **Un día sin ASA queda vacío,** como en el tablero de siempre. Castilla tiene uno.
5. **Los monitoreos dependen del nombre de la plantilla.** Si una plantilla nueva no dice «Sede Castilla» o «Sede 33», sus monitoreos salen
   solo en «Sin sede», en los dos tableros.

## 5. Lo que hay que decidir

| # | Qué | Quién | Recomendación |
|---|---|---|---|
| 1 | ¿El tablero nuevo también para «Sin sede» (agosto)? | Usuario | No. Son datos viejos sin repartir; se quedan en el tablero de siempre |
| 2 | ¿Una vista que junte o compare las dos sedes? | Usuario | No por ahora: hoy no existe, y las sedes son dos operaciones distintas |
| 3 | ¿De qué sede es cada cola de WhatsApp? | Edwin | Sin esto no hay canal WhatsApp. No frena la construcción |
| 4 | ¿Cómo se sabe de qué sede es una llamada de salida, y se separa en General y 3P? | Edwin | Sin esto no hay Tráfico Outbound. No frena la construcción |
| 5 | ¿La espera de HLM es el ASA, como en ORLANT y Aurora? | Edwin | Dejarlo así hasta que responda |
| 6 | ¿Las metas de HLM son las generales (80 % a 20 s y 5 % de abandono)? | Edwin | Dejar las generales, que son las que usa hoy |
| 7 | El logo del hospital | Edwin | Pedirlo; mientras tanto, sin logo |

## 6. Cómo se construye

- **Dos fichas,** una por sede, en las dos listas (`ON_CAMPANAS`, en `public/js/orlant-nuevo-logic.js`, y `CAMPANAS`, en
  `server/tablero-campanas.js`), con rutas propias: `/hlm-castilla/nuevo` y `/hlm-sede33/nuevo`. Usan los modos que ya existen: `basico`,
  `soloAdmin`, `comoSiempre`, `whatsapp` y `salidaMensual`. El padre no lleva ficha.
- **Solo el administrador,** validado en el servidor (403 a los demás en todas sus rutas). El tablero de siempre no cambia.
- **Calidad por sede, en el servidor:** `monitoreosCalidad` y `plantillasCalidad` (`server/orlant-nuevo.js`) pasan a usar la regla que ya
  existe en `server/calidad-sedes.js`. En una campaña sin sedes da lo mismo que hoy; una prueba lo fija para ORLANT, Aurora, Infondo y Bivett.
- **Secciones y canales según los datos:** la ficha dice cuáles aparecen solo cuando hay datos. Aurora y ORLANT siguen igual.
- **Sin consultas a Wolkvox, sin migraciones y sin tocar SSM.**

**Por partes, un PR por parte:**

| Parte | Qué trae | Cómo se comprueba |
|---|---|---|
| 1 | Las dos fichas, el acceso, el encabezado con la sede y «Cambiar sede», llamadas, Total tráfico y Calidad por sede | Cada cifra del nuevo contra la del tablero de siempre, por sede y por mes, con datos inventados y con las filas de producción (solo lectura). Una sede nunca muestra datos de la otra |
| 2 | Tipificación, WhatsApp y salida (listos aunque estén vacíos) y lo común | Lo mismo. WhatsApp y salida, con datos inventados mientras no haya reales |

En las dos partes: claro y oscuro a 375, 768 y 1440, y capturas para el usuario antes de mergear, si las pide.

## 7. Antes de abrirlo a otros roles

- **Permisos por sede:** quien tiene marcada una sola sede ve solo esa; quien tiene el hospital completo ve las dos. El motor debe
  respetarlo en todas sus rutas.
- **Nombres de los asesores:** hoy HLM los oculta al cliente. El motor los manda a todos los que pueden verlo (es la misma tarea que en
  Aurora: sección 6 de su plan).
- **Rol Calidad:** en el tablero de siempre ve todos los monitoreos; en el motor, solo los suyos.
