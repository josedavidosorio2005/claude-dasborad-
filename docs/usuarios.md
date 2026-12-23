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

## Regla de Edwin para los usuarios de cliente (rol Dashboard Clientes)

- El **usuario** va con la **primera letra en mayúscula y el resto en minúscula**,
  como «Orlant».
- Es una convención para crearlos (la plataforma no la exige ni la cambia sola: el
  inicio de sesión respeta mayúsculas y minúsculas tal como se crearon).
