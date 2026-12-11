# Preguntas para Edwin — 09/12/2026

> **Nota (11/12/2026): son anteriores al ORLANT nuevo (10–11/12).** El ORLANT nuevo, hecho como el HTML de Edwin, ya
> tomó en la práctica algunas de estas decisiones: cuenta las 3 líneas de entrada (pregunta 1) y lo ven los mismos que
> ven el tablero de ORLANT (pregunta 10). Antes de llevarle la lista a Edwin, revisar en `docs/pendientes.md` cuáles
> siguen abiertas.

En orden de prioridad. Las 1 a 10 frenan el tablero de llamadas de entrada de ORLANT (detalle en
[`plan-orlant-entrantes-diagnostico.md`](plan-orlant-entrantes-diagnostico.md)). Reemplazan las 10 del 07/12
(`docs/pendientes.md` § 3, punto 9).

## Tablero de llamadas de entrada de ORLANT

1. **¿Qué skills cuentan?** ¿Solo los 3 de entrada (3P, General y Régimen especiales), como Tráfico de llamadas, o
   también Confirmaciones, Cancelaciones y Reprogramación, y Atención Tutelas? En agosto: 8.911 recibidas con los 3 y
   10.411 con todos.
2. **Régimen especiales:** ¿es una línea aparte, de General o de 3P?
3. **Llamadas que llegan a la cola por transferencia interna** (en Wolkvox, `internalcall_que`; 800 a 1.000 al mes,
   casi todas en General): ¿cuentan como entrada? Con ellas, el detalle de llamadas cuadra con el Flujo. Si una llamada
   pasa de una cola a otra, ¿se cuenta una vez o dos?
4. **Nivel de servicio 20 s:** ¿vale el % de Wolkvox o hay que quitar los abandonos cortos? Si se quitan, ¿de cuántos
   segundos? ¿Cuál es la meta (¿80/20?)?
5. **Abandono:** ¿todas las abandonadas o sin las cortas? ¿Cuál es la meta?
6. **TMO:** el de la API (solo conversación) sale entre 3 y 6 % por debajo del manual. ¿Cuál es el oficial? ¿Lleva el
   ACW? ¿Y el Hold? ¿Cuál es la meta?
7. **Por hora:** ¿alcanza con contestadas y TMO por hora (ya los tenemos), o también hacen falta recibidas, abandonadas
   y nivel de servicio por hora? Esas tres necesitan un reporte nuevo de Wolkvox.
8. **Número de asesores:** ¿los que contestaron o los que se conectaron?
9. **«Sin tipificación»:** ¿cuenta en el total de la tipificación? Hoy esas llamadas no se guardan.
10. **¿Quién ve el tablero?** ¿Solo el administrador, Jairo (GERENCIA) o el cliente ORLANT?

## Otras (no frenan el tablero)

11. **AHT de WhatsApp de Aurora (julio a noviembre) y de Hospital La María (agosto):** en la plataforma está vacío.
    ¿El reporte de esos meses lo trae? Si lo trae, ¿puede mandar los archivos?
12. **Líneas internas de la Aurora real:** del 1 al 3/12 el detalle de llamadas de las líneas salió todo de salida
    (143). ¿Las llamadas de entrada de las líneas llegan con otro nombre de agente?

**Ya resuelta:** el 08/12 (festivo) ORLANT no tuvo llamadas contestadas (revisión del 09/12), igual que el 12/10, el
02/11 y el 16/11. Queda «sin dato» y no hay que preguntarla.
