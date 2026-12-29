# Pasar el servidor a 2 GB de memoria

Preparado el 29/12/2026 por pedido del usuario. **Nada de esto está hecho, y hoy no hace falta.** Lo hace el usuario en la consola de AWS (Lightsail). El paso a paso sale de la guía de AWS y de cómo está montado el servidor; no se ha ensayado.

## ¿Hace falta?

Hoy no. Mediciones de «Salud del servidor», sobre 913 MB:

| Período | Memoria en uso (mediana) | De / a |
|---|---|---|
| 28/11 a 07/12 | 52 % | 43 % a 58 % |
| 08/12 a 20/12 | 55 % | 47 % a 61 % |
| 21/12 a 29/12 | 62 % | 55 % a 67 % |

- El 29/12 la app usó como máximo 322 de sus 640 MB. Caddy, entre 25 y 51 de sus 256.
- No se ha medido qué la hace subir.
- **Cuándo pasar:** cuando se cumpla alguna de las señales de «Aviso de memoria», en `infraestructura.md`.

## Qué cambia y cuánto cuesta

Lightsail no agranda un servidor. Se copia, se crea uno más grande con la copia y se le pasa la dirección IP.

| | Hoy (`micro_3_0`) | Después (`small_3_0`) |
|---|---|---|
| Memoria | 1 GB | 2 GB |
| Disco del sistema | 40 GB | 60 GB |
| Transferencia al mes | 2 TB | 3 TB |
| Precio al mes | US$7 | US$12 |

- **Son US$5 más al mes.** El disco de datos cuesta lo mismo.
- **Una semana se pagan los dos servidores.** El viejo se cobra también detenido, hasta que se borra. Las copias cuestan US$0,05 por GB al mes.
- **La IP no cambia,** así que Wolkvox y el dominio siguen igual. La IP fija es gratis mientras esté puesta en un servidor.
- **Hay un corte.** Dura lo que tarde la copia, más unos minutos. Por eso el primer paso es una copia de prueba: dice cuánto tarda.

## Antes (unos días antes)

1. Correr «Salud del servidor» y confirmar que está todo en verde, sobre todo el respaldo.
2. **Copia de prueba:** Lightsail › `inconexion-prod` › **Snapshots** › **Create snapshot**. No corta el servicio. Anotar cuánto tarda y borrarla después. **No crear un servidor con ella:** arrancaría una segunda SinCo, que también consultaría a Wolkvox y haría respaldos.
3. Pedir los dos PR que van después del cambio, para tenerlos listos:
   - el nombre del servidor nuevo, en `.github/actions/puerto-22/action.yml` (toca los workflows, así que necesita el OK del usuario);
   - los límites de memoria, en `deploy/docker-compose.override.yml`. Propuesta: 1.200 MB para la app, 1,5 GB con swap y `--max-old-space-size=900`. Hay que cambiar también la suma que revisa `d4-d6-docker-14dic.test.js`.
4. Elegir el día: un domingo entre las 8:00 y las 12:00. A las 7:00 y a las 13:00 corre Wolkvox. Avisar a los equipos.

## El día

Todos los comandos van en la terminal del navegador (Lightsail › servidor › **Connect using SSH**).

1. **Nada de merges** hasta terminar: un despliegue a mitad de camino daña el cambio.
2. Correr `respaldo-produccion.yml` con `respaldar-ahora` y ver que diga OK.
3. **Parar SinCo en el servidor viejo.** Desde aquí no hay servicio. El correo «Producción caída» es normal.

   ```bash
   cd /opt/inconexion && docker compose stop
   ```

   Tiene que ser `stop`: así, en el servidor nuevo, SinCo no arranca sola antes de revisar el disco.
4. **Copia definitiva:** otra vez **Create snapshot**, con la fecha en el nombre. Esperar a que termine.
5. **Servidor nuevo:** en esa copia, **⋮ › Create new instance**.
   - La misma zona, `us-east-1a`.
   - El plan de 2 GB.
   - Dejar marcado el disco adjunto: crea una copia del disco de datos.
   - Un nombre distinto, por ejemplo `inconexion-prod-2gb`.
6. **Firewall:** la copia **no trae las reglas**. El nuevo viene con las de fábrica de AWS, que dejan el puerto 22 abierto a todo el mundo. En **Networking** del nuevo, dejar exactamente las del viejo (IPv4 e IPv6) y quitar las que sobren. No pegarlas en ningún documento ni PR: traen direcciones IP.
7. **Revisar el disco antes de arrancar:**

   ```bash
   free -m
   mountpoint /opt/inconexion/data
   ls -la /opt/inconexion/data | head
   ```

   La memoria debe dar cerca de 1.900 MB, y el segundo comando debe decir `is a mountpoint`. Si no lo dice, correr `sudo mount -a` y mirar otra vez. **Si sigue igual, no seguir:** SinCo arrancaría con una base vacía.
8. **Arrancar y comprobar por dentro:**

   ```bash
   cd /opt/inconexion && docker compose start && sleep 20
   curl -fsS http://127.0.0.1:3000/api/health; docker compose ps
   ```

   Debe responder `"ok":true` con la versión de siempre, y los dos contenedores en `Up`.
9. **Pasar la IP:** Lightsail › **Networking** › la IP fija › **Detach** del viejo y **Attach** al nuevo. Hacerlo seguido: suelta más de una hora, se cobra.
10. **Comprobar desde afuera:** abrir `https://sinco.inconexion.com.co`, entrar y ver un tablero con el dato de ayer.
11. **Detener el viejo** con **Stop**. No borrarlo todavía.

## Después (el mismo día)

1. **Llave del servidor.** El nuevo puede traer otra, y entonces los workflows no entran («la llave del servidor no coincide»). Se actualiza el secreto `DEPLOY_SSH_HOST_KEY` como dice «SSH desde los workflows», en `infraestructura.md`.
2. **Permiso del firewall.** En IAM, revisar si el rol `inconexion-github-deploy` permite cambiar los puertos solo del servidor viejo. Si es así, poner el nuevo.
3. Unir el PR del nombre y ver que el despliegue termine bien. Después, el de los límites.
4. Correr `respaldo-produccion.yml` con `estado`: el respaldo de la noche debe estar activo. Si no, `activar-timer`.
5. Correr «Salud del servidor»: la memoria total debe dar cerca de 1.900 MB.
6. «Diagnóstico de red» de Wolkvox en cada campaña con API. No gasta consultas.
7. Si hay alarma de memoria en CloudWatch, apuntarla al servidor nuevo.
8. Si ya se aplicó el cambio de `sudo` (H-08 C), comprobarlo otra vez.
9. Actualizar la tabla «Recursos» de `infraestructura.md`.

## Si algo sale mal

- **Antes de pasar la IP** (pasos 3 a 8): en el viejo, `cd /opt/inconexion && docker compose start`. Todo queda como estaba. Borrar el servidor nuevo.
- **Después de pasar la IP,** en este orden: `docker compose stop` en el nuevo, encender el viejo, pasarle la IP y correr ahí `docker compose start`. **Se pierde lo que se haya guardado en el nuevo,** así que hay que decidirlo pronto.

## Una semana después

Borrar el servidor viejo, su disco de datos y las copias que ya no hagan falta. No se puede deshacer: va con un respaldo reciente y el «OK borrar» escrito del usuario.

## Cuidados

- **Nunca las dos SinCo encendidas a la vez.** Cada una haría sus consultas a Wolkvox y sus respaldos, y los datos quedarían repartidos.
- **Nunca los dos discos de datos en el mismo servidor.** Son copias con el mismo identificador (UUID), y puede montarse el que no es.

## De dónde sale

Consultado el 29/12/2026:

- [Crear un servidor más grande a partir de una copia](https://docs.aws.amazon.com/lightsail/latest/userguide/how-to-create-larger-instance-from-snapshot-using-console.html)
- [Crear un servidor a partir de una copia](https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-how-to-create-instance-from-snapshot.html)
- [Planes](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html), [precios](https://aws.amazon.com/lightsail/pricing/) y [preguntas de cobro](https://aws.amazon.com/lightsail/faq/)
