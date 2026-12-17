# Operación de CoFrame

Se necesita Docker con Compose v2. Ejecuta los comandos desde la raíz del proyecto. Para compartir la sala, usa la IP local del equipo que ejecuta Docker desde todos los dispositivos.

## Arranque

```sh
docker compose up -d
docker compose ps
```

Abre `https://localhost:3443/sala/` desde el anfitrión. Desde otro equipo, abre `https://<IP-local>:3443/sala/`. Sin Jitsi, Nginx usa el certificado que genera el contenedor del navegador. Para habilitar la cámara y el micrófono en la LAN, configura un certificado de confianza con la IP de acceso.

## Videollamada con Jitsi

### Inicio automático

En macOS y Linux, instala Docker con Compose v2, [mkcert](https://github.com/FiloSottile/mkcert) y OpenSSL. Desde la raíz del repositorio ejecuta:

```sh
./scripts/start.sh
```

El script detecta la IPv4 local, completa las variables que falten en `.env`, genera el certificado si falta e inicia ambos servicios. Si no detecta la IP correcta en una instalación nueva, pásala como argumento:

```sh
./scripts/start.sh 192.168.1.50
```

Si `.env` ya contiene `COFRAME_LAN_IP`, el script conserva ese valor. Si necesitas cambiarlo, actualiza `.env` y emite un certificado para la nueva IP antes de arrancar.

En Windows, el script requiere Bash. Puedes probarlo en WSL2 con Docker Desktop integrado y con `mkcert` y OpenSSL instalados dentro de WSL. Pasa como argumento la IPv4 de **Windows** en la red local. La ruta con WSL2 está sin verificar. Para PowerShell o CMD, sigue los pasos de configuración manual y adapta el comando de creación de directorio a tu terminal.

### Configuración manual

1. Agrega estas variables a `.env`. Usa la IP local real y genera un valor distinto para cada contraseña con `openssl rand -hex 32`.

   ```dotenv
   COFRAME_LAN_IP=192.168.1.50
   JICOFO_AUTH_PASSWORD=<valor-aleatorio>
   JVB_AUTH_PASSWORD=<otro-valor-aleatorio>
   ```

2. Genera un certificado para el anfitrión con [mkcert](https://github.com/FiloSottile/mkcert). Sustituye la IP de ejemplo por el valor de `COFRAME_LAN_IP`.

   ```sh
   mkdir -p tls
   mkcert -install
   mkcert -cert-file tls/cert.pem -key-file tls/cert.key 192.168.1.50 localhost 127.0.0.1
   ```

   En cada dispositivo invitado instala como raíz de confianza el certificado público `rootCA.pem` del directorio que indica `mkcert -CAROOT`. Mantén privadas las claves y el archivo `.env`. Si el certificado vive en otro directorio, define `COFRAME_TLS_DIR` con la ruta que contiene `cert.pem` y `cert.key`.

3. Levanta CoFrame y Jitsi con los dos archivos de Compose.

   ```sh
   docker compose -f docker-compose.yml -f compose.jitsi.yaml up -d
   docker compose -f docker-compose.yml -f compose.jitsi.yaml ps
   ```

| Puerto del anfitrión | Uso |
| --- | --- |
| 3443 TCP | Sala, API, chat y reproductor de CoFrame. |
| 3444 TCP | Interfaz y señalización de Jitsi. |
| 10000 UDP | Audio y video entre cada participante y Videobridge. |

Si cambia la IP del anfitrión, actualiza `COFRAME_LAN_IP`, emite un certificado para la IP nueva y vuelve a ejecutar el comando de arranque. Usa los mismos archivos de Compose para administrar el despliegue.

### Entrada de invitados

El anfitrión abre `https://<IP-local>:3443/sala/` y comparte el enlace con **Invitar**. Cada invitado, desde la misma red, debe confiar en el certificado público de la autoridad que emitió el certificado HTTPS. Con la configuración de `mkcert`, es el archivo `rootCA.pem` que indica `mkcert -CAROOT` en el anfitrión. Comparte solo ese archivo público.

Cada participante pulsa **Unirme a la videollamada** y luego **Entrar a la reunión**. Puede hacerlo antes de abrir un video. Cámara y micrófono empiezan apagados. Las dos contraseñas de `.env` sirven para la comunicación interna de Jitsi; los invitados no necesitan cuenta ni contraseña.

## Agregar dominios

Quien administra el servidor agrega los dominios a `.env`, separados por comas. Cada entrada debe coincidir con el nombre exacto de la URL, incluido `www.` cuando corresponda.

```dotenv
COFRAME_PLAYER_HOSTS=videos.example.org,cdn.example.org
```

Para aplicar la lista en una instalación con Jitsi:

```sh
docker compose -f docker-compose.yml -f compose.jitsi.yaml up -d browser
```

Para una instalación básica, usa `docker compose up -d browser`. Si Compose recrea el contenedor, se interrumpirá la reproducción y se borrará el chat en memoria. Los enlaces se abren en Chromium, por lo que la reproducción depende también del sitio, el formato y los permisos del contenido.

## Comprobación

1. Desde el anfitrión, abre un video y comprueba que aparece el reproductor.
2. Desde otro dispositivo de la misma red, abre el enlace de **Invitar** y pulsa **Unirme a la reproducción**. Pausa desde un dispositivo y comprueba que se refleja en el otro. Prueba el chat.
3. Si instalaste Jitsi, entra a la videollamada desde ambos dispositivos. Activa micrófono y cámara en cada uno y comprueba el audio y el video en ambos sentidos.
4. Entra a pantalla completa y mueve el recuadro de la llamada desde su cabecera. Sal de la llamada y comprueba que el reproductor sigue activo.

## Diagnóstico

| Síntoma | Qué revisar |
| --- | --- |
| El invitado no puede abrir el enlace. | Comparte la URL con la IP del anfitrión. Comprueba que ambos equipos están en la misma red y que el puerto TCP 3443 es accesible. |
| La sala abre, pero falla el reproductor. | Comprueba el estado de `browser` y sus registros. La API en `/sala/api/player` debe devolver `200`; un `503` suele indicar que Chromium está iniciando o que DevTools no responde. |
| La sala rechaza un enlace. | Revisa que sea HTTPS y que el dominio exacto esté habilitado. Si el sitio sí abre pero el video falla, prueba otro enlace público del mismo sitio. |
| El panel de Jitsi no carga. | Revisa `jitsi-web`, el acceso al puerto TCP 3444 y la confianza del certificado desde el dispositivo invitado. |
| Ambos entran a Jitsi, pero no se oyen o no se ven. | Revisa los permisos del navegador, los controles de micrófono y cámara, la IP anunciada y el acceso a UDP 10000. Consulta los registros de `jitsi-jvb` y `jitsi-jicofo`. |

Para ver registros en un despliegue con Jitsi:

```sh
docker compose -f docker-compose.yml -f compose.jitsi.yaml logs --tail=80 frontend browser
docker compose -f docker-compose.yml -f compose.jitsi.yaml logs --tail=80 jitsi-web jitsi-prosody jitsi-jicofo jitsi-jvb
```

Para un despliegue básico usa `docker compose logs --tail=80 frontend browser`. Usa `docker compose stop` con los archivos de tu despliegue cuando quieras detener los servicios y conservar su estado en disco.
