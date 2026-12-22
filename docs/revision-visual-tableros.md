# Revisión visual de los tableros

Pedido del usuario (22/12/2026): revisar los tableros uno por uno, de solo lectura, y mostrar cada informe **antes** de seguir con otro.
La reconstrucción está en pausa hasta su OK. Los 11 fallos de Clínica Aurora se corrigieron el 22/12/2026 (v1.400.0), con el OK del usuario.

| Tablero | Estado |
|---|---|
| Clínica Aurora | Revisado y corregido el 22/12 (v1.400.0), en la pieza común: vale para todos los tableros de siempre |
| Los demás | Sin empezar |

## Clínica Aurora (22/12/2026)

Hecha en local con datos inventados, a 375, 768 y 1440 px. En computador se entiende bien; en el teléfono varias tablas pierden el
encabezado o las cifras, y en los tres anchos hay números encimados y rótulos que confunden. Los 11 fallos están comprobados en el código
y en las fotos.

| # | Dónde | Qué pasa | Causa y arreglo propuesto | También en |
|---|---|---|---|---|
| 1 | Salida, WhatsApp › Nivel de Servicio, Calidad y Errores (375 y 768) | La primera celda del encabezado queda blanca sobre blanco | `styles.css:921` gana a 1052 y 1277: el fondo, solo a `td` y `th[scope="row"]` | Todos |
| 2 | WhatsApp › Nivel de Servicio, Salida y Errores (375) y Calidad (1440) | La columna fija tapa las cifras (280 de 307 px) | `styles.css:569`, `min-width:600px`: 0 en 768 px o menos y en `.cmp-tabla` | Todos |
| 3 | Tráfico de Llamadas y de WhatsApp | La subpestaña recién pulsada queda azul sobre verde oscuro (2,16:1) | `styles.css:2560` gana a 1031: `.gd-subtab-btn:not(.on):hover` | Todos |
| 4 | Total tráfico, ASA/ATA y Salida | La primera cifra se monta en el eje y dos cifras se tapan | `charts.js:223` y `total-trafico.js:227`: `offset:true` y la cifra de la línea más baja, debajo | Todos |
| 5 | Gestión líneas internas (375) | Cifras de las barras encimadas | `lineas-internas-logic.js:305`: letra 10 y giro de −90° con menos de 480 px | Solo Aurora |
| 6 | Tráfico › Flujo | Cifras sobre las barras con poco contraste (3,62 y 3,03) | `charts.js:111` y 215: fondo al 95 % (4,84 y 4,70) | Todos |
| 7 | WhatsApp › Abandono | Dice «Llamadas abandonadas» y son chats | `trafico.js:723`: «WhatsApp abandonados» | Los que tienen WhatsApp |
| 8 | WhatsApp › Nivel de Servicio | «Total del mes» suma los tres meses; en teléfono sobra un «Filtros (3)» que no abre nada | `whatsapp-tiempos.js:199` y 48–53 | ORLANT y La María |
| 9 | Encabezado | «La comparación aplica a las pestañas de resumen», y no tiene ninguna | `dashboard-generic.js:1572`: ocultarlo si `gdDependeDeCargasGenericas` es falso | MOBILIZE y La María |
| 10 | Inasistencia › Por especialidad (375) | Salen 3 de 6 nombres | `filtros-movil-logic.js:45` gana a `aurora-bases.js:82`: nombres verticales | Solo Aurora |
| 11 | Total tráfico | «Ingresados» son dos cosas: la tarjeta suma la salida y la gráfica no | `total-trafico.js:96`: «(solo entrada)» | La María y ORLANT |

**Corregido el 22/12/2026 (v1.400.0):** los 11, más dos mejoras (en el teléfono «N más ›» avisa que hay más pestañas; el mes de arriba es el que se ve
adentro). Se compararon ORLANT, Aurora, La María (las dos sedes), MOBILIZE y SURA antes y después, a 375, 768 y 1440: los datos de todas las gráficas quedaron
iguales. Se decidió distinto de lo propuesto:
- **3:** en Agendas y en los botones resaltados no hacía falta: ahí el color de la elegida ya va después.
- **4:** la cifra se separó además 7 px de su punto, y solo baja la línea más baja si hay otra encima y cabe antes del eje.
- **5:** giradas van sin fondo, porque el de una cifra tapaba la de la barra de al lado, y con más aire arriba; los 5 nombres de área salen siempre.
- **8:** un total por mes y «Total de los N meses» al final; en Excel y PDF la columna «Mes» salía vacía con varios meses.
- **10:** vale para toda gráfica que pida todos sus nombres, si caben en vertical (14 px cada uno).
- **Errores:** la gráfica usa los meses de arriba y el detalle es de un solo mes; en vez de cambiar lo de arriba se rotuló «Mes del detalle» con una nota.

**Mejoras (opinión, de más a menos útil; las dos primeras ya están):** en 375 px se ven 2 de 10 pestañas sin pista de que hay más; en Inasistencia, Encuestas y Errores
arriba dice «Todos» y adentro «Diciembre 2026» (rotular «Mes del detalle»); el eje de ASA, ATA y AHT no arranca en 0; en teléfono el
encabezado fijo tapa 222 de 812 px; en Tipificación, «Volver a llamar» y «Pqrs» intercambian color entre las dos tortas; en el teléfono la
primera gráfica de Tráfico empieza a 1.331 px; textos y formatos («especificas», «Granularidad», «Skill», «69,4%» frente a «93,1 %»); el «?»
solo responde al mouse; tarjetas pegadas y botones de 34 a 40 px en Calidad y Errores; filtros con estilos distintos.

**Lo que está bien:** las metas se dicen con color y texto, cada gráfica tiene «Ver datos», Calidad se lee como tarjetas en el teléfono y los
avisos de «sin datos» cambian según el rol.

**Sin comprobar:** tema oscuro, vistas del cliente y del supervisor, foco del teclado, ventanas, Agendas con datos y un solo mes.
