# Plan: avisos de Soporte por correo

Punto 73 de [`pendientes.md`](pendientes.md). **Estado (31/12/2026): el código está hecho y APAGADO** (`server/soporte-correo.js`). No se ha tocado AWS ni se ha enviado ningún correo real. Proveedor elegido: **Amazon SES**, porque el servidor ya tiene su cuenta de AWS y no hace falta una clave nueva.

## Qué hace

| Cuándo | A quién |
|---|---|
| Se crea una solicitud | A Sistemas |
| Otra persona le cambia el estado, o la resuelve | A quien la pidió, **solo si tiene un correo registrado** |

**Qué lleva:** el número, el tipo de falla, la prioridad, el estado (a quien la pidió) y el enlace a SinCo. **Nunca** la descripción, los comentarios, la foto, el equipo, nombres, teléfonos, cédulas ni datos de clientes: el texto sale de listas cerradas.

**El correo registrado** es el de la ficha de Talento humano de esa persona. Se llega a él por el usuario que confirma Sistemas en «Usuarios de SinCo», nunca por el nombre. Mientras no esté confirmada, esa persona sigue solo con la campana.

## Reglas

- **La solicitud manda.** El aviso se anota en una lista de espera (`soporte_correos`) y sale después, en menos de un minuto. Si el correo falla, la solicitud ya está guardada y la campana suena igual.
- **No sale dos veces.** Hay un aviso por movimiento y destino, y se marca antes de enviarlo. Si no se sabe si salió (se cortó la conexión o se reinició el servidor), no se repite: queda «INCIERTO». Solo se reintenta lo que con seguridad no salió (a los 1, 5, 15 y 60 minutos).
- **El error queda anotado** en la lista y en el Historial (`SOPORTE_CORREO`), con un código y sin la dirección.
- **Tope:** 150 correos en 24 horas.
- **Al apagarlo** deja de enviar en menos de un minuto, y lo que estaba en espera no sale después.

## Configuración (SSM, tipo String; la pone el usuario)

| Parámetro | Qué es |
|---|---|
| `SOPORTE_CORREO_ACTIVO` | `1` lo enciende. Sin él, o con otro valor, está apagado |
| `SOPORTE_CORREO_REMITENTE` | La dirección de la que salen |
| `SOPORTE_CORREO_SISTEMAS` | La dirección de Sistemas |

Van en la misma ruta de los demás parámetros. Se leen cada minuto: no hay que reiniciar. **Las direcciones nunca se escriben en el repo**, que es público. Si falta una o está mal escrita, queda apagado y el registro del servidor dice cuál.

## Qué haría el usuario, en orden

1. En Amazon SES, región N. Virginia, agregar el dominio como remitente. Da 3 registros CNAME.
2. Poner esos 3 registros en el DNS, donde se creó «sinco». El correo de la empresa no cambia.
3. En SES, verificar el correo de Sistemas: llega un enlace y se abre. Con eso alcanza para empezar (200 correos al día, solo a direcciones verificadas).
4. En IAM, dar al usuario del servidor el permiso `ses:SendEmail`, limitado al remitente (`ses:FromAddress`) y a la IP fija del servidor (`aws:SourceIp`).
5. Crear los tres parámetros de SSM. El de encender, al final.

Para avisarle también a cada persona hay que pedir que la cuenta de SES salga del modo de pruebas (AWS contesta en hasta 96 horas). Antes de eso, SES rechaza esos correos y cada rechazo queda anotado.

## Costo

Menos de US$0,20 al mes con unos 800 correos (US$0,16 por cada 1.000, sin mensualidad). Precio publicado, visto el 31/12/2026: confirmarlo antes de empezar.

## Cómo se revierte

Poner `SOPORTE_CORREO_ACTIVO` en `0`. Después, si se quiere, quitar el permiso, el dominio en SES y los 3 registros. No se pierde ninguna solicitud. La tabla `soporte_correos` puede quedarse: no guarda direcciones.

## Falta

- Que el usuario haga los pasos de AWS y dé el OK para encenderlo.
- Decidir si, cuando alguien pide a nombre de un compañero, el aviso también le llega al compañero. Hoy va solo a quien la pidió.

## Fuentes

- https://aws.amazon.com/ses/pricing/ y https://aws.amazon.com/blogs/messaging-and-targeting/introducing-amazon-simple-email-service-ses-pricing-plans/
- https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- https://docs.aws.amazon.com/ses/latest/dg/control-user-access.html
