# STA de ORLANT: que no vuelva a entrar un número sin los ceros

Propuesta del 24/12/2026, por pedido del usuario. **Construida y en producción** desde el 28/12/2026 (v1.424.0 y v1.426.0). La corrección de los que ya habían entrado (v1.421.0) se aplicó ese mismo día.

## Qué pasaba

- En el Excel de la base, la columna «Numero Autorizacion» de una entidad viene como **número** y no como texto. Excel borra los ceros de adelante antes de que el archivo llegue a la plataforma.
- El mismo caso puede llegar un día con los ceros y otro sin ellos. La plataforma los veía como dos números distintos y creaba **dos casos**.
- La base de cada día trae otra vez los casos de antes. Si se corregían los números y la base siguiente llegaba igual, la carga los creaba de nuevo, sin gestión.

## Qué hace ahora

| Lo que trae el archivo | Qué pasa |
|---|---|
| El número sin los ceros, y el caso guardado con ellos | Se actualiza ese caso. El resumen dice cuántos fueron |
| El número con los ceros, y el caso guardado sin ellos | Se actualiza ese caso y sale en un aviso con los dos números. El número no cambia: se corrige en «Corregir números de autorización» |
| El mismo número en dos filas, con los ceros y sin ellos | Es una sola autorización. Si es nueva, entra con el número completo |
| Un número de más de 15 cifras que viene como número | Esa fila no entra, porque Excel le cambió las últimas cifras. El aviso dice cuáles son; el resto del archivo se carga |
| La columna como número | Entra, con un aviso de cuántas filas y de qué entidad |
| Los dos casos ya existían de antes | La fila no actualiza ninguno y queda aparte, con los dos números. No se unen solos: el administrador los une |
| Uno de los dos se retiró | La fila va al que quedó activo, y el retirado sigue retirado |
| Los dos casos se unieron | La fila va al que se quedó, venga con los ceros o sin ellos |

Vale para «Cargar base», «Actualizar estado de autorizaciones», «Retirar autorizaciones» y el histórico. Un número con letras o guiones solo coincide si es igual.

## Unir los casos que ya están dos veces (v1.443.0)

Decisión de Edwin (29/12/2026): se queda el que tiene los ceros. En «Corregir números de autorización», «Unir casos repetidos», solo para el administrador:

- **Pasan todas las gestiones del otro,** con su fecha, asesora, codificación, observación y citas. La más reciente de los dos queda como la actual.
- **El Estado** es el que cambió más tarde.
- **El otro no se borra:** queda retirado con el motivo «Unido a …».
- **Solo de a dos,** y si los dos ya se gestionaron. Si las cuentas no dan las mismas gestiones y las mismas citas, no se une nada.
- **«Revertir»** deja los dos como estaban. Lo que se hizo después de unir se queda en el que se quedó.
- **Qué cambia en las cifras:** un caso menos y, si los dos tenían gestiones en el mismo mes, una gestión menos en las gráficas de ese mes. La revisión lo dice antes.

## Qué falta

1. **Pedir la base con esa columna como texto.** Es el arreglo de raíz: lo demás es una red por si vuelve a pasar.
2. **Preguntarle a Edwin si los números de esa entidad tienen siempre el mismo largo.** Si es así, la carga podría completar los ceros sola.
