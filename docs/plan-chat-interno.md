# Plan: chat interno dentro de SinCo (pedido de Edwin, 17/12/2026)

> **Solo plan.** No hay nada construido. Cada fase necesita el OK escrito del usuario y de Edwin antes de empezar.

Edwin pidió un chat parecido a Rocket.Chat dentro de la plataforma:
- usuarios;
- mensajes 1 a 1 y grupos;
- archivos e imágenes guardados en S3.

Este documento dice qué se haría, cuánto cuesta, qué riesgos tiene y en qué orden.

## 1. Antes de decidir: tres caminos

| Camino | Qué es | Costo de infraestructura (aprox.) | Trabajo | Lo bueno | Lo malo |
|---|---|---|---|---|---|
| **A. Construirlo en SinCo** (recomendado si se quiere dentro de la plataforma) | Un módulo nuevo con los mismos usuarios, roles e Historial de hoy | Casi nada: S3 para archivos, centavos de dólar al mes. La instancia actual alcanza para unas 90 personas | 4 fases (sección 5), una a la vez | Un solo inicio de sesión. Los permisos y la privacidad son los de SinCo y se controla qué se guarda | Es código propio que hay que mantener. Sin llamadas de voz ni video. Las notificaciones fuera del navegador son limitadas |
| **B. Rocket.Chat instalado aparte** | El producto Rocket.Chat en un servidor nuestro | Necesita MongoDB y al menos 2 GB de RAM. No cabe en la instancia actual (`micro_3_0`, 1 GB): sería otra instancia de unos 12–24 USD al mes, más respaldos propios | Instalarlo, actualizarlo y respaldarlo por aparte | Todo hecho, con apps de celular | Otro sistema expuesto a internet que hay que parchar. Usuarios aparte (o un SSO que SinCo no tiene) y sin los roles de SinCo |
| **C. El chat del correo corporativo** | Google Chat o Microsoft Teams, si la empresa ya paga Google Workspace o Microsoft 365 | 0 adicional, si ya está en el plan | Ninguno en SinCo | Listo hoy, con celular, llamadas y archivos | Queda fuera de SinCo y las cuentas de los asesores dependen del correo corporativo |

**Pregunta para Edwin antes de todo:** ¿la empresa ya tiene Google Workspace o Microsoft 365 con chat? Si lo tiene, el camino C cuesta cero y está listo hoy. El resto del documento describe el **camino A**.

## 2. Alcance del camino A

**Entra:**
- Conversaciones **1 a 1** entre usuarios activos de SinCo.
- **Grupos:**
  - los crean el administrador y los supervisores;
  - miembros, nombre y quién administra el grupo;
  - opcional: un grupo por campaña con sus asesores, que se llena solo.
- **Mensajes de texto**, con estas funciones:
  - «escribiendo…»;
  - leído / no leído;
  - contador de no leídos en la barra de arriba;
  - historial con scroll;
  - búsqueda en mis conversaciones.
- **Archivos e imágenes:**
  - se guardan en un bucket S3 **privado**, como los soportes de Talento humano (`server/gh-archivos.js`);
  - el servidor sube y entrega cada archivo y nunca da un enlace público;
  - tipos permitidos: PNG, JPG, PDF y Excel, con tope por archivo (por ejemplo 8 MB) y por persona al día;
  - el tipo se revisa por el contenido, no por el nombre (como los adjuntos de Tickets).
- **Notificación en el navegador** cuando llega un mensaje y SinCo está abierto en otra pestaña.
- **Para el administrador:**
  - desactivar el chat de una persona;
  - borrar un mensaje (queda «mensaje borrado» y una línea en el Historial, sin el texto);
  - ver el tamaño usado.

**No entra (al menos al principio):**
- llamadas de voz o video;
- app de celular (SinCo se abre en el navegador del celular);
- notificaciones con SinCo cerrado (push);
- integración con Wolkvox;
- bots;
- reacciones y mensajes editados;
- cuentas de cliente (`CLIENTES_DASH`): el chat es **solo interno**.

## 3. Cómo funcionaría (técnico, resumido)

- **Mensajes en vivo:**
  - con **Server-Sent Events** (una conexión abierta por pestaña, de servidor a navegador); los envíos van por una ruta normal (`POST`);
  - no hace falta WebSocket ni una librería nueva, y Caddy ya lo pasa;
  - si la conexión se cae, el navegador reconecta solo y pide lo que le faltó.
- **Base de datos (SQLite, la misma de hoy):** tablas nuevas, solo con `CREATE TABLE IF NOT EXISTS`, sin migraciones destructivas:
  - `chat_conversaciones`: tipo 1 a 1 o grupo, nombre, quién la creó;
  - `chat_miembros`: hasta dónde leyó cada uno y si administra;
  - `chat_mensajes`;
  - `chat_archivos`: solo el nombre, el tipo, el tamaño y la clave de S3, nunca el archivo.
- **S3:**
  - un prefijo nuevo, `chat/`, en un bucket privado;
  - el permiso del servidor se amplía solo a `s3:PutObject` y `s3:GetObject` en ese prefijo;
  - sin `DeleteObject`, igual que las actas;
  - lo hace el usuario en IAM, con su OK;
  - el chat queda apagado mientras no exista la variable del bucket en SSM (como `GH_SOPORTES_S3_BUCKET`).
- **Permisos:**
  - un permiso nuevo, «Chat», por usuario, apagado por defecto;
  - el administrador lo enciende por rol o por persona;
  - nadie lee conversaciones de las que no es miembro, tampoco el administrador desde la pantalla.

## 4. Costo

- **Infraestructura:**
  - S3: unos 0,023 USD por GB al mes. Con 5 GB de imágenes son unos 0,12 USD al mes.
  - La instancia actual no cambia. La app tiene 640 MB de tope y unas 90 conexiones abiertas son poco para Node.
  - Si el uso crece mucho (cientos de personas a la vez), se mide antes de pasar a una instancia más grande (`small_3_0`, unos 12 USD al mes; confirmar el precio en la consola de Lightsail).
- **Base de datos:**
  - crece con los mensajes: un mensaje de texto pesa menos de 1 KB, así que 100.000 mensajes son unos 100 MB;
  - los respaldos diarios crecen igual;
  - por eso se propone retención (sección 6).
- **Trabajo:** las 4 fases de abajo, una por PR (o varias), con pruebas y CI como siempre.

## 5. Fases

| Fase | Qué trae | Se puede usar sin lo siguiente |
|---|---|---|
| **CH1** | Mensajes 1 a 1 de solo texto. Lista de conversaciones, no leídos, «escribiendo…», SSE, permiso «Chat» apagado por defecto. Prueba con el equipo de sistemas y algunos supervisores | Sí |
| **CH2** | Grupos: crear, nombrar, agregar y quitar miembros; grupo por campaña opcional | Sí |
| **CH3** | Archivos e imágenes en S3: subir, ver la miniatura, descargar por el servidor, topes y revisión del tipo | Necesita el bucket y el permiso IAM (los pone el usuario) |
| **CH4** | Búsqueda, notificaciones del navegador, herramientas del administrador (desactivar, borrar con rastro, tamaño), retención automática | Sí |

**Antes de CH1 hacen falta:**
- la respuesta de Edwin a las preguntas de la sección 7;
- una pantalla de ejemplo para que la apruebe, en la línea del sistema de diseño (`docs/sistema-de-diseno.md`).

## 6. Riesgos y cómo se cubren

| Riesgo | Qué puede pasar | Cómo se cubre |
|---|---|---|
| **Datos de pacientes y clientes en el chat** | Alguien pega una cédula, un teléfono o una historia clínica (SURA, Aurora, HLM). El chat termina guardando lo que la plataforma evita guardar en otras partes | Aviso fijo en el chat: «No escribas datos de pacientes». Opcional: la misma revisión de cédula y teléfono que Calidad de SURA, que rechaza el mensaje. Retención limitada. Decisión de Edwin (sección 7) |
| **Habeas data (Ley 1581)** | Mensajes con datos personales de los propios empleados | Política de retención escrita. El administrador puede borrar. Nada en logs ni en el Historial (solo «mensaje borrado») |
| **Crecimiento de la base y de los respaldos** | Meses de mensajes inflan la base y cada respaldo diario | Retención (por ejemplo 12 meses) y archivos en S3, nunca en la base |
| **Carga en la instancia** | Muchas pestañas abiertas con SSE | Una conexión por pestaña, tope por persona. Medir en CH1 con el monitor de salud del servidor |
| **Seguridad de los archivos** | Un archivo malicioso o un enlace que se filtra | Tipo revisado por el contenido, tope de tamaño, entrega solo por el servidor a miembros de la conversación, sin enlace público |
| **Mantenimiento** | Es código propio, que la empresa tiene que sostener | Fases chicas con pruebas. Se puede apagar con el permiso sin borrar nada |
| **Expectativa de «un Rocket.Chat»** | Se espera celular, llamadas y push | Está escrito arriba lo que no entra. Si eso es indispensable, el camino B o el C |

## 7. Preguntas para Edwin

1. ¿La empresa ya tiene Google Workspace o Microsoft 365 con chat (camino C)?
2. ¿Quiénes usan el chat? ¿Todos los internos o solo supervisores, Calidad, administración y sistemas? ¿Los asesores también?
3. ¿Los asesores pueden escribirse entre ellos o solo con su supervisor?
4. ¿Se bloquean los mensajes con cédulas o teléfonos, como en SURA, o basta un aviso?
5. ¿Cuánto tiempo se guardan los mensajes y los archivos? Propuesta: 12 meses.
6. ¿Alguien de la empresa debe poder leer conversaciones ajenas (por ejemplo, por una queja)? Si es así, ¿quién, y queda registrado cada vez?
7. ¿Grupos automáticos por campaña?
