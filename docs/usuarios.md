# Usuarios — reglas para crearlos

Administración › Usuarios › **+ Nuevo Usuario**. Fase 280 (06/11/2026).

## Nombre completo

- Es lo que se ve en el **encabezado** de cada página (junto al rol) y en el saludo
  («Bienvenido, …», solo el primer nombre).
- Va con nombre y apellido, como se escribe normalmente, con tildes si las tiene:
  por ejemplo «María González».
- Si al entrar el encabezado muestra solo el usuario, es porque en «Nombre completo»
  quedó escrito el usuario: se corrige editando el usuario (Editar › Nombre completo).

## Usuario (para iniciar sesión)

- De **3 a 32 caracteres**.
- Solo **letras sin tilde ni ñ**, **números**, **punto (.)**, **guion (-)** y **guion
  bajo (_)**. Sin espacios. Ejemplo: «maria_gonzalez».
- El formulario muestra esta regla debajo del campo y no deja escribir más de 32.
  Si algo no sirve, el aviso dice qué es y cómo dejarlo (por ejemplo «gonzález» →
  «gonzalez»). La regla es la misma en el navegador y en el servidor
  (`public/js/usuario-regla-logic.js` y `userSchema` en `server/validation.js`).

## Malla de turnos: limitar a una persona (16/12/2026)

- Para una cuenta con rol **Administrador**, el formulario trae la casilla «**Malla de turnos: solo «Equipo Calidad»**».
- Es de esa persona, no del rol: los demás administradores siguen viendo todas las mallas.
- Con la casilla puesta, en la Malla ve y edita solo el equipo de Calidad. No ve ni cambia los horarios de las campañas,
  los festivos ni los tipos de excepción.
- Vale desde la siguiente acción, sin volver a iniciar sesión. Nadie se la quita a sí mismo: la cambia otro administrador.
- No limita «Ver como este usuario», que sigue siendo de solo lectura.

## Malla de turnos: «Equipo Sistemas» (23/12/2026)

- En «Editar usuario», una cuenta **SISTEMAS** o **Administrador** trae la casilla «**Malla de turnos: es del «Equipo Sistemas»**»: esa persona sale en la malla del equipo y ve
  su turno en «Mi malla». No le da nada más.
- Una cuenta **SISTEMAS** trae también «**Malla de turnos: administra el «Equipo Sistemas»**»: arma los horarios de ese equipo y de ninguna otra malla, y no cambia los festivos.
- Son de cada persona, no del rol: una cuenta SISTEMAS sin marcar no ve la malla. El administrador completo ya la ve y la edita sin marcar nada.
- Al cambiar a la persona a otro rol, las casillas se apagan. Valen desde la siguiente acción; para ver la tarjeta nueva, la persona vuelve a entrar.

## Una cuenta de Sistemas que consulta los tableros (24/12/2026)

1. Administración › Usuarios › **Editar** la cuenta.
2. Deja sin marcar «**Puede cargar datos operativos**». Con esa casilla marcada, sí podría cargar. (Hasta la v1.421.0 no se veía; desde la v1.422.0, sí.)
3. En «**Acceso a clientes**», marca los que va a ver, o «Marcar todo».
4. **Guardar**. «Dashboard Clientes» se enciende solo; la persona vuelve a entrar para ver la tarjeta.

- Es de esa cuenta, no del rol: las demás cuentas de Sistemas siguen igual. Un cliente nuevo se marca a mano.
- Conserva el Inventario y las casillas de la malla del «Equipo Sistemas».
- No ve los tableros nuevos que son solo del administrador, ni la gestión de STA, Inasistencia, 3P, correo y Equidad de ORLANT.
- **Tampoco le llegan las observaciones** (desde la v1.427.0), porque pueden traer datos de un paciente. Lo decide el servidor, por el rol:
  - de un monitoreo de Calidad: la observación, el motivo y la causa escritos a mano, la estrategia, la tipificación del sistema, el ID de contacto y la cédula. Son los mismos que no recibe la cuenta del cliente;
  - de «Errores» de Clínica Aurora: la observación de cada error y el plan de acción del mes.
- Sí ve la nota, la clasificación, los ítems, el asesor, el evaluador y la cantidad de errores.
- **El ID de la llamada** también lo ve. Si trae un celular o una cédula, ese número sale como «•••» (desde la v1.432.2). El correo que Sascha usa como ID sí se ve.

## Contraseñas y campañas (28/12/2026)

- **La contraseña de otra persona** la cambia el administrador o quien tenga el permiso «Cambiar contraseñas». A los demás no les sale ese campo en «Editar usuario»; al crear un usuario, sí.
- Cada cambio queda en el **Historial**: de quién es la cuenta, quién la cambió y cuándo. La contraseña nunca se guarda ahí.
- **La campaña de un asesor:** un Auxiliar administrativo con campañas marcadas asigna solo esas. Sin ninguna marcada, puede asignar cualquiera.

## Qué leen Gerencia y Auxiliar administrativo (28/12/2026)

- En Calidad, en la Encuesta de MOBILIZE y en «Errores» de Clínica Aurora leen las observaciones, con la cédula, el teléfono y el correo tapados («•••»).
- El ID de la llamada se ve. Si alguien escribió ahí un teléfono, una cédula o un correo (Sascha usa el correo como ID), se tapa solo eso.
- La asesora y el cliente leen el ID completo.
- Un nombre escrito a mano en la observación no se puede reconocer, así que no se tapa.

## Regla de Edwin para los usuarios de cliente (rol Dashboard Clientes)

- El **usuario** va con la **primera letra en mayúscula y el resto en minúscula**,
  como «Orlant».
- Es una convención para crearlos (la plataforma no la exige ni la cambia sola: el
  inicio de sesión respeta mayúsculas y minúsculas tal como se crearon).
