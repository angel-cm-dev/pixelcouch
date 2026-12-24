# PixelCouch: textos para publicar

Archivos en `marketing/out/`. Todos los videos duran 12 s, van a 30 fps en H.264 y llevan música chiptune original (sin copyright).

| Red | Video | Imagen |
|---|---|---|
| TikTok | `PixelCouch-TikTok.mp4` (1080×1920) | `PixelCouch-TikTok-portada.png` / `PixelCouch-TikTok-portada-video.png` |
| YouTube Shorts | `PixelCouch-YouTube-Short.mp4` (1080×1920) | `PixelCouch-YouTube-Short-miniatura.png` |
| Instagram feed | `PixelCouch-Instagram-4x5.mp4` (1080×1350) | `PixelCouch-Instagram-flyer-4x5.png` |
| Instagram Reels / Historias | `PixelCouch-Instagram-Reel-Story.mp4` (1080×1920) | `PixelCouch-Instagram-Story-flyer.png` |
| Facebook | `PixelCouch-Facebook-1x1.mp4` (1080×1080) | `PixelCouch-Facebook-flyer-1x1.png` |

---

## 🎵 TikTok
**Descripción:**
> ¿Tu carpeta de ROMs también es un caos? 😵 Hice PixelCouch: portadas automáticas, ranuras de guardado, rebobinar y modo mando para jugar SNES desde el sofá 🛋️ Gratis y open source. Link en mi bio 🔗
>
> #retrogaming #snes #supernintendo #emulador #gaming #pcgaming #setup #nostalgia #indiedev #opensource #fyp #parati

**Consejos:**
- Pon `pixelcouch.angelcm.com` en el enlace de tu perfil.
- Usa la portada `PixelCouch-TikTok-portada-video.png`, o elige el fotograma del final del video.
- Si quieres más alcance, cambia la música por un sonido en tendencia, con volumen bajo.
- Responde los comentarios con otro video: "¿Funciona con mando de PS5?" → "¡Sí!" 🎮

## ▶️ YouTube Shorts
**Título:**
> Así se juega SNES en 2026 🛋️ (gratis y open source) #shorts

**Descripción:**
> PixelCouch convierte tu carpeta de ROMs en una biblioteca de consola: portadas automáticas, 4 ranuras de guardado con captura, rebobinar, avance rápido y modo mando.
>
> ⬇️ Descarga gratis: https://pixelcouch.angelcm.com
> 💻 Código: https://github.com/angel-cm-dev/pixelcouch
>
> Usa el motor de Snes9x. PixelCouch no incluye juegos.
>
> #shorts #retrogaming #snes #emulator #opensource

**Consejos:**
- Fija un comentario con el enlace de descarga.
- La miniatura de los Shorts se elige desde la app de YouTube, en el fotograma final.

## 📸 Instagram (feed y Reels)
**Descripción:**
> Tu colección de SNES merece algo mejor ✨
>
> 🖼️ Portadas automáticas
> 💾 4 ranuras de guardado con captura
> ⏪ Rebobina y avanza
> 🎮 Modo mando para jugar desde el sofá
>
> Gratis y open source para Windows 10/11. Link en la bio 🔗
>
> #retrogaming #snes #supernintendo #retrogamer #gamingsetup #emulation #pcgaming #nostalgia #90s #opensource #indiedev #gamer

**Consejos:**
- **Feed:** sube el video 4:5 o el flyer 4:5. Ocupan más pantalla que el cuadrado.
- **Reels e Historias:** usa el video 9:16. En Historias añade el sticker de **Enlace** → `pixelcouch.angelcm.com`.
- Haz un carrusel con el flyer más las capturas de `docs/screenshots/`.

## 👍 Facebook
**Publicación:**
> 🎮 ¿Te gustan los juegos de SNES? Hice PixelCouch, un programa gratis para Windows que convierte tu carpeta de ROMs en una biblioteca tipo consola: portadas automáticas, partidas con captura, rebobinar y modo mando para jugar desde el sofá.
>
> ⬇️ Descárgalo gratis: https://pixelcouch.angelcm.com
>
> Es open source, el código está en GitHub. ¡Cualquier comentario es bienvenido! 🙌

**Consejos:**
- Publícalo en grupos de retrogaming y emulación. Lee antes las reglas de cada grupo sobre autopromoción.
- En Facebook el enlace del texto ya genera la tarjeta con la imagen de vista previa.

---

## ⚠️ Importante en todas las redes
- **Nunca muestres ni enlaces ROMs.** PixelCouch no incluye juegos, y decirlo evita bloqueos.
- No uses logos de Nintendo. Los videos solo usan arte propio y juegos de demostración ficticios.
- Publica a la hora en que tu audiencia está activa (normalmente entre las 7 y las 10 p. m.) y responde rápido los primeros comentarios.

## 🔁 Volver a generar los videos
```bash
node marketing/music.js
npx electron marketing/render.js            # todos
npx electron marketing/render.js tiktok     # solo uno: tiktok | shorts | instagram | instagramStory | facebook
```
Para cambiar los textos, edita el bloque `COPY` en `marketing/promo.html`. Puedes verlo animado abriendo ese archivo en el navegador.
