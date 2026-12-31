# Plan: avisos de Soporte por correo

Solo el plan (31/12/2026, punto 73 de [`pendientes.md`](pendientes.md)). No hay nada construido ni contratado.

**Hoy SinCo no puede enviar correos:** no tiene la librería, ni el código, ni una cuenta de envío. Los avisos salen en la campana, con sonido, y solo se ven con SinCo abierto.

## Qué haría

| Cuándo | A quién |
|---|---|
| Se crea un pedido | A Sistemas |
| Cambia de estado o le escriben | A quien lo pidió y, si lo pidió otra persona, a quien tiene la falla |
| Queda resuelto | A los mismos, con el recordatorio de que lo pueden reabrir |

**Qué lleva:** el número, el tipo de falla, la prioridad, el estado y «Ábrelo en SinCo», con el enlace. **Nunca** la descripción, los comentarios, la foto ni datos de clientes o pacientes.

## Con qué se envía

| Opción | Costo | A favor | En contra |
|---|---|---|---|
| **ZeptoMail, de Zoho (recomendada)** | US$2,50 por 10.000 correos; el crédito vale 6 meses | Es para avisos automáticos. Unos US$5 al año | Hay que crear la cuenta y comprar el crédito |
| Un buzón de la empresa, por SMTP | Desde US$1 al mes, si hay que crear uno | Ya se conoce | Tiene topes por hora y Zoho no lo recomienda para avisos automáticos |
| Amazon SES | Desde US$0,10 por 1.000 correos | El más barato | Hay que tocar AWS y pedir que la cuenta salga del modo de pruebas |

Los precios son los publicados el 31/12/2026. Los US$5 al año salen de un estimado de unos 800 correos al mes: alcanzaría con una compra cada 6 meses.

## Qué haría falta

1. **El envío, en el servidor:** una lista de espera en la base, con reintentos. Si el correo falla, el pedido queda guardado igual y la campana suena igual.
2. **Apagado hasta que exista la clave.** Va en SSM, nunca en el código, como las de Wolkvox.
3. **El correo de cada persona.** Las cuentas de SinCo no lo guardan. Dos caminos: un campo nuevo en la cuenta, o el de su ficha de Talento humano con el usuario que Sistemas confirma (v1.452.0). Se recomienda el segundo: ya existe y no se escribe dos veces. Quien no tenga, sigue con la campana.
4. **Los registros del dominio (DNS)** del proveedor. Sin ellos, los correos caen en no deseados.
5. **Un tope por día** y un solo correo cada pocos minutos por pedido, para no llenarle el buzón a nadie.

## Qué haría el usuario

1. Elegir la opción.
2. Crear la cuenta de envío y comprar el crédito.
3. Poner en el dominio los registros que dé el proveedor.
4. Decir a qué correo le llega a Sistemas.
5. Crear la clave en SSM y dar el OK para encenderlo.

## Fuentes

- ZeptoMail: https://zoho.com/zeptomail/pricing.html y https://help.zoho.com/portal/en/kb/zeptomail/faqs/subscription
- Zoho Mail: https://www.zoho.com/mail/zohomail-pricing.html, https://www.zoho.com/mail/help/zoho-smtp.html y https://www.zoho.com/mail/help/adminconsole/rates-and-limits.html
- Amazon SES: https://aws.amazon.com/ses/pricing/ y https://aws.amazon.com/ses/faqs/
