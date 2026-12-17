# CoFrame

CoFrame es una sala web para ver videos con amigos. Pegas un enlace, compartes la sala y todos ven el mismo reproductor. El navegador compartido usa uBlock Origin Lite para bloquear anuncios.

## Cómo usarlo

1. Inicia CoFrame con `docker compose up -d`.
2. Abre `https://localhost:3443/sala/` en el equipo donde corre Docker.
3. Pega un enlace HTTPS de Vivarium, YouTube, Twitch o Kick y pulsa **Abrir video**.
4. Para invitar desde otro dispositivo, abre la sala con `https://<IP-local-del-equipo>:3443/sala/` y usa **Invitar**. Los invitados pulsan **Unirme a la reproducción**.

## Agregar un sitio

Define `COFRAME_PLAYER_HOSTS` en el archivo `.env` de Docker Compose con los dominios adicionales, separados por comas. Por ejemplo, `COFRAME_PLAYER_HOSTS=videos.example.org,cdn.example.org`. Usa el dominio exacto que aparece en el enlace, incluido `www.` cuando corresponda. Ejecuta `docker compose up -d` para aplicar el cambio.

Esto también permite pegar enlaces directos a archivos como MP4 o WebM alojados en dominios configurados. Los enlaces se abren en el Chromium compartido. Configura dominios de confianza, ya que el filtro se aplica a la URL que se pega y el navegador sigue las redirecciones del sitio.

## Limitaciones actuales

- Algunos sitios requieren iniciar sesión o usar un códec o DRM compatible con Chromium. El modo que aísla el reproductor en la página es específico de Vivarium.
- Por ahora solo funciona en LOCAL
- Hay un solo reproductor compartido. Si alguien pausa, adelanta o abre otro enlace, el cambio afecta a todos.
- La transmisión es de 720p a 30 fps para todos. Una conexión lenta puede causar saltos o retraso.
- El chat conserva en memoria los últimos 50 mensajes y se vacía al reiniciar el servicio.
- La videollamada todavía no está implementada. El recuadro en la sala reserva su espacio.

## Próximas mejoras

- Integrar la videollamada en el recuadro de la sala.
- Mejorar la fluidez de la transmisión en celulares y redes Wi-Fi inestables.
- Añadir controles de anfitrión para decidir quién puede cambiar el video o manejar la reproducción.

## ¿Es mejor compartir pantalla en Discord y ya?

Probablemente sí. CoFrame existe como proyecto personal.
