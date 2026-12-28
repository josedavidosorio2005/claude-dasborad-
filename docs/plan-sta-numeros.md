# STA de ORLANT: que no vuelva a entrar un número sin los ceros

Propuesta del 24/12/2026, por pedido del usuario. **Construida y en producción** desde el 28/12/2026 (v1.424.0 y v1.426.0). La corrección de los que ya habían entrado (v1.421.0) se aplicó ese mismo día.

## Qué pasa

- En el Excel de la base, la columna «Numero Autorizacion» de una entidad viene como **número** y no como texto. Excel borra los ceros de adelante antes de que el archivo llegue a la plataforma.
- El mismo caso puede llegar un día con los ceros y otro sin ellos. La plataforma los ve como dos números distintos y crea **dos casos**.
- La base de cada día trae otra vez los casos de antes. Si se corrigen los números y la base siguiente llega igual, la carga no los reconoce y los crea de nuevo, sin gestión.

## Qué se propone

| # | Cambio | Para qué | ¿Antes de aplicar la corrección? |
|---|---|---|---|
| 1 | «Cargar base», «Actualizar estado», el histórico y «Retirar autorizaciones» reconocen un número ya corregido y usan el caso que existe | Que la base de mañana no duplique lo corregido | **Sí** |
| 2 | Si un número nuevo es igual a otro sin contar los ceros de adelante, no se crea otro caso: sale aparte en el resumen de la carga, con los dos números | Que no haya más casos dobles por esto | **Sí** |
| 3 | Aviso al cargar: cuántas filas traen el número como número y de qué entidad | Que quien carga lo sepa ese mismo día. No bloquea | No |
| 4 | Rechazar las filas con más de 15 dígitos que vengan como número | Excel les cambia las últimas cifras por ceros, y eso no se puede recuperar. Hoy no hay ninguna | No |
| 5 | Pedir la base con esa columna como texto | Es el arreglo de raíz: los demás son una red por si vuelve a pasar | No |

## Qué se recomienda

1. Construir los cuatro primeros en un solo PR, con los dos primeros como condición para aplicar la corrección.
2. Preguntarle a Edwin si los números de esa entidad tienen siempre el mismo largo. Si es así, la carga podría completar los ceros sola, y la base de cada día quedaría bien desde que entra.
3. Mostrarle los casos que ya están dos veces, para que diga cuál queda.
