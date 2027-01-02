# Plan: «Codificaciones» de ORLANT salida, una sola para todos (punto 35)

**Estado: propuesta del 02/01/2027, sin programar. Falta el OK del usuario.** Aquí no van cifras: el repositorio es público.

**El problema:** en «Tráfico Outbound» de ORLANT, cada navegador guarda su propia lista de qué tipificaciones cuentan como «contestada».
Dos personas pueden ver una contactabilidad distinta del mismo mes, y nadie sabe por qué.

**La propuesta:** guardar una sola lista en el servidor. La cambia el administrador; los demás la ven.

## 1. Dónde se guarda hoy

- **En la pantalla:** ORLANT › Tráfico Outbound › botón «Codificaciones», en la gráfica del flujo de salida. Hay dos listas: llamadas y WhatsApp.
- **Por dentro:** en el navegador (`localStorage`), con las claves `orlant_out_contacto_v2` (llamadas) y `orlant_out_contacto_wpp_v1`
  (WhatsApp). No llega al servidor y no queda en el Historial.
- **Si nadie ha tocado nada:** se usan las listas de fábrica, las del HTML de Edwin (4 códigos «no contestada» y 30 «contestada»). No han
  cambiado desde la v1.360.0. Un código que no está en ninguna queda «sin clasificar» y no cuenta.

Por eso una misma persona puede ver cifras distintas en dos computadores, y quienes comparten el mismo navegador comparten la lista. También
puede cambiarla la cuenta del cliente, solo para sí.

## 2. Qué cambia

| | Hoy | Propuesta |
|---|---|---|
| Dónde se guarda | En cada navegador | En el servidor, en `app_config` (ya existe): **sin migración** |
| Qué se guarda | Las dos listas completas | Solo lo que el administrador cambió. Si un día se agrega un código a las listas de fábrica, entra solo |
| Quién la cambia | Cualquiera, para sí | Solo el administrador completo, comprobado en el servidor |
| Qué ven los demás | La suya, con botones | La de todos, sin botones, con la nota «La definen los administradores» |
| Cómo se guarda | Con cada clic | Se marca, se ve cómo quedaría la contactabilidad y se pulsa «Guardar para todos» |
| «Restaurar predeterminado» | Al instante | Pide confirmación, porque es para todos |
| Registro | Ninguno | Historial: quién, cuándo y qué códigos cambiaron, con el antes y el después |
| Dos administradores a la vez | No aplica | Avisa y no pisa lo del otro, como en Usuarios (v1.453.3) |

- **Cómo llega a la pantalla:** dentro de `GET /api/orlant/nuevo/datos`, con el mismo permiso de hoy. Al guardar, el servidor borra solo su copia
  en memoria del tablero. Quien lo tenga abierto ve el cambio cuando vuelva a abrirlo.
- **Ruta nueva:** `PUT /api/orlant/nuevo/salida-clases`, solo para guardar.
- **Archivos:** uno nuevo en `server/` para leer y guardar la lista, `server/orlant-nuevo.js`, `server/routes/orlant-nuevo.js`,
  `public/js/orlant-nuevo-salida.js` y `public/js/orlant-nuevo-salida-logic.js`. Un solo PR.
- **Fuera de este punto:** los intentos por registro (solo si Edwin los pide), las codificaciones de la STA, Inasistencia y Ordenamiento, y
  las demás campañas.

## 3. Qué cifras podrían moverse

**El día que se publique:**

- Quien nunca tocó «Codificaciones» ve **exactamente lo mismo**.
- Quien la cambió en su navegador pasa a ver la lista de todos, y a esa persona se le pueden mover las cifras de abajo.

**Después, cada vez que el administrador guarde**, se mueven para todos y **en todos los meses, también los ya presentados**. El Historial dice
cuándo y por qué.

| Se pueden mover | No se mueven |
|---|---|
| Contactabilidad | Llamadas y chats realizados |
| Contestadas y chats con respuesta | TMO / AHT |
| «Talk promedio» de llamadas | Cantidad de citas agendadas y motivos |
| «Tasa de agenda» de WhatsApp y el «% de las contestadas» de las citas de llamadas | No conectadas y chats al mismo tiempo |
| «Sin clasificar» | Todo lo que está fuera de «Tráfico Outbound» |

## 4. Cómo se revierte

1. **Solo la lista:** «Restaurar predeterminado» vuelve a las de fábrica para todos, sin tocar código.
2. **Todo el cambio:** `git revert` del PR, con su propio PR, CI y deploy. Lo que cada navegador tenía guardado **no se borra**, así que cada
   quien vuelve a ver lo de antes. En la base queda una fila sin uso en `app_config`; no hay nada que deshacer.

## 5. Cómo se comprueba

- **Permisos:** supervisor, Gerencia, Calidad, Sistemas y la cuenta del cliente no pueden guardar, aunque llamen la ruta a mano.
- **Cifras:** sin nada guardado, toda la sección da lo mismo que hoy, mes por mes y en los dos canales.
- **Guardado:** rechaza canales, clases y códigos que no existen; dos administradores a la vez no se pisan; el Historial trae el antes y el después.
- **Pantalla:** a 375, 768 y 1440, en claro y en oscuro, como administrador y como alguien que solo mira.
- **Producción:** una foto de «Tráfico Outbound» antes de publicar y otra después, solo leyendo. Con la lista de fábrica deben ser iguales.

## 6. Qué hay que decidir

1. **¿La cambia solo el administrador completo?** Propuesta: sí. Los supervisores de ORLANT la ven.
2. **¿Se empieza con las listas de fábrica?** Propuesta: sí. El servidor no puede leer lo que alguien ajustó en su navegador; si esa es la
   buena, un administrador la marca una vez en la ventana.
3. **Punto 34, para Edwin:** qué códigos «sin clasificar» cuentan como contestada. No hace falta esperarlo: cuando responda, el administrador
   lo marca una vez y queda para todos. De paso, preguntarle por `AGENDADA_INCONEXION_2`: suma como cita agendada, pero no está en ninguna de
   las dos listas; si aparece en una llamada de salida, esa llamada no cuenta en la contactabilidad.
