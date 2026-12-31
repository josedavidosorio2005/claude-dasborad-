# Plan: avisos de Soporte por correo

Punto 73 de [`pendientes.md`](pendientes.md). **Estado (31/12/2026): el código está hecho y APAGADO** (`server/soporte-correo.js`). No se ha tocado AWS ni se ha enviado ningún correo real. Proveedor elegido: **Amazon SES**, porque el servidor ya tiene su cuenta de AWS y no hace falta una clave nueva.

## Qué hace

**Un solo aviso: a Sistemas, cuando se crea una solicitud.** Quien la pidió ve los cambios dentro de SinCo. El correo de la ficha de Talento humano **no se usa** (decisión del usuario, 31/12/2026).

**Qué lleva:** el número, el tipo de falla, la prioridad y el enlace a SinCo. **Nunca** la descripción, los comentarios, la foto, el equipo, nombres, teléfonos, cédulas ni datos de clientes: el texto sale de listas cerradas.

## Reglas

- **La solicitud manda.** El aviso se anota en una lista de espera (`soporte_correos`) y sale después, en menos de un minuto. Si el correo falla, la solicitud ya está guardada y la campana suena igual.
- **No sale dos veces.** Hay un aviso por solicitud, y se marca antes de enviarlo. Si no se sabe si salió (se cortó la conexión o se reinició el servidor), no se repite: queda «INCIERTO». Solo se reintenta lo que con seguridad no salió (a los 1, 5, 15 y 60 minutos).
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
3. En SES, verificar el correo de Sistemas: llega un enlace y se abre. Con eso alcanza (200 correos al día, solo a direcciones verificadas): no hace falta pedirle a AWS que saque la cuenta del modo de pruebas.
4. En IAM, dar al usuario del servidor el permiso `ses:SendEmail`, limitado al remitente (`ses:FromAddress`) y a la IP fija del servidor (`aws:SourceIp`).
5. Crear los tres parámetros de SSM. El de encender, al final.

## Costo

Menos de US$0,20 al mes con unos 800 correos (US$0,16 por cada 1.000, sin mensualidad). Precio publicado, visto el 31/12/2026: confirmarlo antes de empezar.

## Cómo se revierte

Poner `SOPORTE_CORREO_ACTIVO` en `0`. Después, si se quiere, quitar el permiso, el dominio en SES y los 3 registros. No se pierde ninguna solicitud. La tabla `soporte_correos` puede quedarse: no guarda direcciones.

## Falta

- Que el usuario haga los pasos de AWS y dé el OK para encenderlo.

## Idea, sin construir

- Que cada persona escriba, si quiere, el correo donde desea recibir los avisos de su solicitud (usuario, 31/12/2026). Haría falta sacar la cuenta de SES del modo de pruebas (AWS contesta en hasta 96 horas).

## Fuentes

- https://aws.amazon.com/ses/pricing/ y https://aws.amazon.com/blogs/messaging-and-targeting/introducing-amazon-simple-email-service-ses-pricing-plans/
- https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- https://docs.aws.amazon.com/ses/latest/dg/control-user-access.html
