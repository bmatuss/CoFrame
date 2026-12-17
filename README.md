# CoFrame

CoFrame es una sala web para ver videos con amigos en la red local. Todos ven el mismo reproductor y pueden conversar por chat o por videollamada. CoFrame se ejecuta con Docker en el equipo anfitrión.

**El acceso es solo desde la red local.** Este repositorio es un proyecto personal para aprender. Si lo único que quieres es ver algo con amigos, compartir pantalla por Discord probablemente sea un 100 % mejor.

## Capturas

![Sala principal de CoFrame con el campo para pegar un enlace de video y los botones para unirse a la reproducción o a la videollamada](docs/img/sala.png)

![Sala de CoFrame con el panel de videollamada abierto a la derecha](docs/img/videollamada.png)

## Inicio rápido

1. Ejecuta `docker compose up -d`.
2. Abre [la sala local](https://localhost:3443/sala/), pega un enlace HTTPS de video y pulsa **Abrir video**.
3. Para invitar a alguien de tu red, abre la sala usando la IP local del anfitrión en lugar de `localhost` y pulsa **Invitar**. Los invitados pulsan **Unirme a la reproducción**.

Para iniciar **CoFrame con videollamada** en macOS o Linux, instala Docker con Compose v2, [mkcert](https://github.com/FiloSottile/mkcert) y OpenSSL. Luego ejecuta:

```sh
git clone https://github.com/bmatuss/CoFrame.git
cd CoFrame
./scripts/start.sh
```

El script genera las credenciales internas y el certificado si faltan, inicia CoFrame y Jitsi y muestra el enlace de la sala. Los invitados entran sin cuenta. Para usar cámara y micrófono desde otro dispositivo, instala allí el certificado público de la autoridad local.

En Windows, consulta [las opciones con WSL2 y la instalación manual](docs/operacion.md#videollamada-con-jitsi).

## Sitios compatibles

Vivarium, YouTube, Twitch, Kick, TikTok, Vimeo, Dailymotion y Wikimedia Commons. También se admiten enlaces directos a archivos MP4 y WebM en [dominios habilitados](docs/operacion.md#agregar-dominios).

## Documentación

- [Arquitectura](docs/arquitectura.md) — Componentes, tráfico, API y estado compartido.
- [Operación](docs/operacion.md) — Instalación de Jitsi, dominios, comprobaciones y diagnóstico.
