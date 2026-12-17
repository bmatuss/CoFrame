# Arquitectura de CoFrame

CoFrame sirve la sala con Nginx. Un contenedor ejecuta Chromium, transmite el reproductor con Selkies y aloja la API de la sala. La videollamada usa un stack de Jitsi opcional.

```mermaid
flowchart LR
    client["Navegadores de los participantes"]
    media["Sitios de video"]
    subgraph coframe["Docker Compose · CoFrame"]
        nginx["Nginx"]
        subgraph browser["Contenedor browser"]
            api["API Python"]
            chromium["Chromium"]
            selkies["Selkies"]
        end
    end
    subgraph jitsi["Docker Compose · Jitsi opcional"]
        web["Jitsi Web"]
        xmpp["Prosody"]
        focus["Jicofo"]
        jvb["Jitsi Videobridge"]
    end
    client -->|"HTTPS 3443 · sala, chat y reproductor"| nginx
    nginx -->|"HTTP 8765 · API"| api
    nginx -->|"HTTP / WebSocket 3000"| selkies
    api -->|"DevTools 9222 · loopback"| chromium
    media -->|"Contenido HTTPS"| chromium
    chromium -->|"Captura del reproductor"| selkies
    client -->|"HTTPS 3444 · interfaz y señalización"| nginx
    nginx -->|"HTTP / WebSocket 8000"| web
    web --> xmpp
    focus --> xmpp
    jvb --> xmpp
    client <-->|"UDP 10000 · audio y video"| jvb
```

## Componentes y código

| Componente | Responsabilidad | Archivos |
| --- | --- | --- |
| Sala web | Interfaz estática, controles de reproducción, invitaciones y chat sobre el video. | [frontend/](../frontend/) |
| Nginx | Sirve `/sala/`, enruta `/sala/api/` a Python y proxifica Selkies desde `/`. El puerto 3444 lleva a Jitsi cuando está habilitado. | [frontend.nginx.conf](../frontend.nginx.conf), [jitsi.nginx.conf](../jitsi.nginx.conf) |
| API de la sala | Valida enlaces, administra la pestaña compartida y conserva el chat en memoria. | [browser/server.py](../browser/server.py) |
| Chromium y Selkies | Chromium abre el sitio y Selkies transmite su imagen y audio a los participantes. La política del navegador activa uBlock Origin Lite. | [docker-compose.yml](../docker-compose.yml), [browser/policies/](../browser/policies/) |
| Extensión de Vivarium | Ajusta la página de Vivarium para mostrar su reproductor. | [browser/player/](../browser/player/) |
| Jitsi | Jitsi Web sirve la interfaz, Prosody gestiona la señalización, Jicofo coordina la reunión y Videobridge distribuye el audio y el video. | [compose.jitsi.yaml](../compose.jitsi.yaml), [frontend/call.js](../frontend/call.js) |

## Reproducción compartida

1. **Abrir video** envía el enlace a la API. Esta valida HTTPS y el dominio inicial contra la lista de sitios habilitados.
2. La API abre una pestaña en Chromium mediante DevTools y cierra las pestañas anteriores. DevTools escucha en el loopback del contenedor.
3. El cliente muestra Selkies en un iframe del mismo origen. Todos los participantes ven la captura de la misma pestaña. Pausar, adelantar o cambiar el enlace afecta a todos.
4. **Unirme a la reproducción** consulta el estado existente y abre el mismo reproductor sin cargar otro enlace.

## Chat y videollamada

El chat consulta la API cada 1,2 segundos mientras está activa la reproducción. Usa `ETag` para evitar descargar mensajes cuando no hubo cambios y muestra los mensajes temporalmente sobre el reproductor.

La videollamada tiene su propio iframe y todos entran a la misma reunión de Jitsi. Puede iniciarse antes de cargar un video. Al entrar, el micrófono y la cámara están apagados. Cambiar el tamaño o la posición del recuadro, entrar a pantalla completa o volver al cartel de la sala conserva la sesión de Jitsi. El tráfico de la llamada viaja entre los clientes y Videobridge.

## API de la sala

Las rutas comparten el origen de la sala y las escrituras usan JSON.

| Método y ruta | Entrada | Respuesta |
| --- | --- | --- |
| `GET /sala/api/player` | — | `200` con `{"url": null}` o la URL del reproductor activo. |
| `POST /sala/api/player` | `{"url": "https://…"}` | `200` con la URL aceptada. |
| `GET /sala/api/chat` | `If-None-Match` opcional. | `200` con `epoch`, `now` y `messages`, o `304` si no hubo cambios. |
| `POST /sala/api/chat` | `author` de ocho dígitos hexadecimales en minúscula y `text` de hasta 400 caracteres. | `201` con el mensaje creado. |

La API devuelve `400` ante datos inválidos y `503` si el servicio de reproducción no puede consultar Chromium.

## Estado, acceso y límites

- El volumen `browser-data` conserva el perfil de Chromium y la configuración del contenedor. El chat guarda los últimos 50 mensajes en memoria y se vacía al reiniciar la API. Reiniciar únicamente la API puede recuperar el enlace desde una pestaña abierta. Recrear Chromium interrumpe la reproducción.
- CoFrame tiene una sala, una pestaña compartida y una reunión de Jitsi. Quien pueda acceder por la red puede entrar y controlar la reproducción. Los dominios adicionales se configuran en el servidor.
- Chromium sigue las redirecciones de las páginas y la imagen actual lo inicia con `--no-sandbox`. La lista de dominios controla la URL inicial. Selkies escucha dentro de Docker y el puerto 3001 no está publicado en el anfitrión.
- Selkies está configurado para transmitir a 720p y 30 fps. La conexión del cliente y la carga del anfitrión influyen en la fluidez. Algunos sitios requieren cuenta, códecs o DRM compatibles con Chromium.
