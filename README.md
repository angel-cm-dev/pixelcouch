<div align="center">

<img src="docs/assets/banner.es.svg" alt="PixelCouch — el lanzador más bonito para Snes9x, listo para el sofá" width="100%">

<br>

[![Última versión](https://img.shields.io/github/v/release/angel-cm-dev/pixelcouch?style=for-the-badge&color=8b5cf6&label=versi%C3%B3n)](https://github.com/angel-cm-dev/pixelcouch/releases/latest)
[![Descargas](https://img.shields.io/github/downloads/angel-cm-dev/pixelcouch/total?style=for-the-badge&color=ec4899&label=descargas)](https://github.com/angel-cm-dev/pixelcouch/releases)
[![Estrellas](https://img.shields.io/github/stars/angel-cm-dev/pixelcouch?style=for-the-badge&color=f5c542&label=estrellas)](https://github.com/angel-cm-dev/pixelcouch/stargazers)
[![Licencia: GPL-3.0](https://img.shields.io/badge/licencia-GPL--3.0-3fb950?style=for-the-badge)](LICENSE)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-4c8dff?style=for-the-badge&logo=windows)](https://github.com/angel-cm-dev/pixelcouch/releases/latest)

**Convierte tu carpeta de ROMs de SNES en una biblioteca de juegos preciosa y juega desde el sofá.**

[**⬇️ Descargar**](https://github.com/angel-cm-dev/pixelcouch/releases/latest) ·
[Funciones](#-funciones) ·
[Capturas](#-capturas) ·
[Mando](#%EF%B8%8F-hecho-para-el-sofá) ·
[Compilar](#%EF%B8%8F-compilar-desde-el-código) ·
[Preguntas](#-preguntas-frecuentes) ·
[🇬🇧 English](README.en.md)

</div>

<img src="docs/assets/divider.svg" width="100%" alt="">

<p align="center">
  <img src="docs/screenshots/library-es.png" alt="Biblioteca de PixelCouch con portadas, búsqueda, filtros y Seguir jugando" width="92%">
</p>

## 🆕 Novedades de la 1.9

<p align="center">
  <img src="docs/screenshots/update-es.png" alt="Ventana de actualización: el sofá frente a una tele que muestra cuánto va la descarga, con las novedades debajo" width="72%">
</p>

- **Se actualiza desde la app:** cuando hay una versión nueva, PixelCouch te avisa y te muestra qué trae. Aparece en la biblioteca, nunca encima de un juego.
- **Tú decides cuándo:** ahora, más tarde o saltar esa versión. Puedes seguir jugando mientras se descarga.
- **Tus partidas se guardan antes de instalar,** y PixelCouch se abre solo al terminar.
- **Instalador con estilo propio,** con el sofá y la tele.

> ¿Tienes la 1.0? Esa versión no sabía buscar actualizaciones: descarga la nueva una vez y desde ahí te avisará sola.

### También, desde la 1.8

- **Diseño nuevo en toda la aplicación:** biblioteca, modo mando, pausa, ajustes y los seis temas.
- **Ficha de cada juego** (tecla <kbd>I</kbd> o **Select**): tiempo jugado, partidas con su imagen, retos, notas, fotos y videos. Entras directo a la partida que quieras.
- **Más fluido:** los juegos van parejos, también en pantallas de 120 Hz, y la biblioteca responde rápido aunque tengas cientos de juegos.
- **Sin lentitud con muchos enemigos** en los juegos hechos sobre Super Mario World.
- **Teclas sin cruzar:** A es el botón A, X es X, Z es B y S es Y.

### También, desde la 1.7

- **Para jugar hoy:** dices cuánto tiempo tienes y PixelCouch te sugiere qué seguir, qué dejaste a medias y qué nunca abriste.
- **Retos con cronómetro:** crea uno desde donde estás, termina con <kbd>F4</kbd> y mejora tu tiempo. Tu partida normal no cambia.
- **Notas y pistas de cada juego:** texto, la pantalla del momento o una imagen tuya, como un mapa. Las ves en la pausa.
- **Guía de inicio:** tus juegos, las carátulas y probar el mando, en tres pasos.

### También, desde la 1.6

- **Línea de tiempo:** guarda un momento cada pocos minutos y puedes volver al que quieras. Con <kbd>F3</kbd> deshaces un guardado o una carga.
- **Cada juego a tu manera:** volumen, velocidad, color y marco para todos los juegos o solo para uno.
- **Para las partes difíciles:** cámara lenta, cuadro por cuadro y botones combinados.
- **Biblioteca más completa:** varias carpetas, vista de lista, clic derecho, estado y estrellas, estadísticas y detector de archivos repetidos o dañados.
- **Perfiles:** cada persona tiene sus partidas, favoritos y colecciones.
- **Copia automática** de tus partidas en tu carpeta de OneDrive, Google Drive o Dropbox.
- **Más cómodo de leer:** letra más grande y alto contraste.

La lista completa está en el [registro de cambios](CHANGELOG.md).

## ✨ ¿Por qué PixelCouch?

Los emuladores clásicos emulan de maravilla, pero no ayudan a *explorar* tu colección. PixelCouch es una interfaz
moderna para el núcleo de [Snes9x](https://github.com/snes9xgit/snes9x) centrada en todo lo que rodea al juego:

- **Elige una carpeta y listo.** Aparecen todas tus ROMs, incluso las de nombres raros o sin extensión.
- **Portadas reales, automáticas.** Se descargan solas; los hacks usan la portada del juego original.
- **Sigue donde lo dejaste.** El panel *Seguir jugando* muestra una captura del momento exacto en que saliste.
- **Modo sofá.** Conecta cualquier mando y toda la interfaz se convierte en el menú de una consola.
- **Sin ventanas extra.** Los juegos corren *dentro* de PixelCouch, con su propio menú de pausa.

<img src="docs/assets/divider.svg" width="100%" alt="">

## 🚀 Funciones

<table>
<tr>
<td width="50%" valign="top">

### 📚 Biblioteca
- Escaneo recursivo (`.sfc` `.smc` `.fig` `.swc` `.bs` `.zip` `.jma` y volcados sin extensión)
- Títulos limpios: `(USA) [!] [T+Spa] (V1.1)` se convierten en etiquetas
- Búsqueda instantánea, sin importar tildes
- Favoritos, recientes y **filtros** (originales/hacks, región, subcarpeta)
- **Arrastra juegos** a la ventana o ábrelos con doble clic desde Windows
- Año, género, jugadores, tiempo jugado y botón *Sorpréndeme*
- Aplica **parches IPS / UPS / BPS** sin tocar el original

</td>
<td width="50%" valign="top">

### 🖼️ Portadas automáticas
- Un clic descarga las portadas de [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails)
- Búsqueda flexible: `Breath of Fire 2` → *Breath of Fire II*
- Prefiere la edición original frente a Virtual Console o betas
- Puedes poner tus propias imágenes en `covers/`

</td>
</tr>
<tr>
<td valign="top">

### 🎮 Juego integrado
- Snes9x compilado a **WebAssembly**, dentro de la app
- Menú de pausa propio (<kbd>Esc</kbd> o <kbd>Select</kbd>+<kbd>Start</kbd>)
- **⏩ Avance rápido** y **⏪ rebobinar** (mantén <kbd>Espacio</kbd> / <kbd>Retroceso</kbd> o RT / LT)
- Pantalla completa con <kbd>F11</kbd> y barra que se oculta sola
- **Fotos** (<kbd>F9</kbd>) y **videos** (<kbd>F10</kbd>) con su galería
- **Juega en línea** con un amigo, que no necesita tener el juego
- **Logros** con tu cuenta de [RetroAchievements](https://retroachievements.org)

</td>
<td valign="top">

### 💾 Partidas sin complicaciones
- **8 ranuras por juego** con captura y fecha, más autoguardado al salir
- La partida del juego (SRAM) se guarda cada 30 s y al salir
- **Importa tus partidas del Snes9x clásico** automáticamente
- Una partida vacía nunca puede sobrescribir tu progreso
- **Las mismas partidas en la PC y la TV** por tu Wi-Fi

</td>
</tr>
<tr>
<td valign="top">

### 🛋️ Modo PC y Modo Mando
- Ratón y teclado para el escritorio
- Interfaz grande a pantalla completa para la TV, todo con el mando
- Cambia solo en cuanto pulsas un botón

</td>
<td valign="top">

### 🎨 Detalles
- Seis temas: **Galaxia**, **Neón**, **Arcade**, **Portátil**, **Medianoche** y **Consola** (claro)
- Fondo animado de estrellas pixeladas y microinteracciones suaves
- Sonidos de interfaz sintetizados (se pueden desactivar)
- **Español e inglés**, detectado automáticamente
- Respeta *reducir movimiento*

</td>
</tr>
</table>

<img src="docs/assets/divider.svg" width="100%" alt="">

## 📸 Capturas

<table>
<tr>
<td width="50%"><img src="docs/screenshots/controller-mode-es.png" alt="Modo mando: tarjetas grandes y ayudas del mando"><p align="center"><sub><b>Modo mando</b> · tarjetas grandes y ayudas del mando</sub></p></td>
<td width="50%"><img src="docs/screenshots/game-page-es.png" alt="Ficha del juego: partidas, retos, notas y opciones en un solo lugar"><p align="center"><sub><b>Ficha del juego</b> · partidas, retos, notas y opciones en un solo lugar</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/menu-es.png" alt="Clic derecho: todo sobre el juego a la mano"><p align="center"><sub><b>Clic derecho</b> · todo sobre el juego a la mano</sub></p></td>
<td width="50%"><img src="docs/screenshots/today-es.png" alt="Para jugar hoy: ideas según el tiempo que tienes"><p align="center"><sub><b>Para jugar hoy</b> · ideas según el tiempo que tienes</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/challenges-es.png" alt="Retos: mejora tu tiempo"><p align="center"><sub><b>Retos</b> · mejora tu tiempo</sub></p></td>
<td width="50%"><img src="docs/screenshots/timeline-es.png" alt="Línea de tiempo: vuelve a cualquier momento"><p align="center"><sub><b>Línea de tiempo</b> · vuelve a cualquier momento</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/stats-es.png" alt="Estadísticas: horas por semana y más jugados"><p align="center"><sub><b>Estadísticas</b> · horas por semana y más jugados</sub></p></td>
<td width="50%"><img src="docs/screenshots/profiles-es.png" alt="Perfiles: cada persona con sus partidas"><p align="center"><sub><b>Perfiles</b> · cada persona con sus partidas</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/list-es.png" alt="Vista de lista: estado, estrellas y tiempo jugado"><p align="center"><sub><b>Vista de lista</b> · estado, estrellas y tiempo jugado</sub></p></td>
<td width="50%"><img src="docs/screenshots/pause-menu-es.png" alt="Menú de pausa: ayuda de teclado y mando"><p align="center"><sub><b>Menú de pausa</b> · ayuda de teclado y mando</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/save-slots-es.png" alt="Ranuras: con miniaturas"><p align="center"><sub><b>Ranuras</b> · con miniaturas</sub></p></td>
<td width="50%"><img src="docs/screenshots/frame-tv.png" alt="Marcos: TV de madera, arcade y más"><p align="center"><sub><b>Marcos</b> · TV de madera, arcade y más</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings-es.png" alt="Ajustes: tema claro Consola"><p align="center"><sub><b>Ajustes</b> · tema claro Consola</sub></p></td>
</tr>
</table>

<sub>Las capturas usan la biblioteca de demostración con juegos ficticios y arte generado. PixelCouch no incluye juegos.</sub>

<img src="docs/assets/divider.svg" width="100%" alt="">

## 🛋️ Hecho para el sofá

<p align="center"><img src="docs/assets/controller.es.svg" alt="Mando animado" width="680"></p>

| Acción | Mando | Teclado |
|---|---|---|
| Moverse | Cruceta / palanca | Flechas |
| Jugar | **A** | <kbd>Enter</kbd> / doble clic |
| Atrás · quitar filtros | **B** | <kbd>Esc</kbd> |
| Continuar el último juego | **X** | <kbd>C</kbd> |
| Favorito | **Y** | <kbd>F</kbd> |
| Cambiar de sección | **LB / RB** | — |
| Ajustes | **Start** | — |
| Pausa (en el juego) | **Select + Start** o Home | <kbd>Esc</kbd> |
| Avance rápido / rebobinar (mantener) | **RT / LT** | <kbd>Espacio</kbd> / <kbd>Retroceso</kbd> |
| Guardado / carga rápida | — | <kbd>F5</kbd> / <kbd>F8</kbd> |
| Cámara lenta / cuadro por cuadro | — | <kbd>F2</kbd> / <kbd>F7</kbd> |
| Deshacer guardar o cargar | — | <kbd>F3</kbd> |
| Terminar un reto | Pausa → Terminé el reto | <kbd>F4</kbd> |
| Ventana pequeña siempre visible | — | <kbd>F6</kbd> |
| Foto / video | Pausa → Más | <kbd>F9</kbd> / <kbd>F10</kbd> |

En el juego, los botones funcionan como un mando de SNES. Teclado: A = <kbd>A</kbd>, B = <kbd>Z</kbd>, X = <kbd>X</kbd>,
Y = <kbd>S</kbd>, L/R = <kbd>Q</kbd>/<kbd>E</kbd>, Start = <kbd>Enter</kbd>, Select = <kbd>V</kbd>.
Puedes cambiarlos en **Pausa → Cambiar controles**.

<img src="docs/assets/divider.svg" width="100%" alt="">

## ⚙️ Cómo funciona

<p align="center"><img src="docs/assets/how-it-works.es.svg" alt="Tu carpeta de ROMs → PixelCouch → núcleo Snes9x en WebAssembly → tú jugando" width="100%"></p>

PixelCouch es una app de [Electron](https://www.electronjs.org/). Las ROMs llegan al reproductor por un protocolo
privado `app://` que solo expone archivos de la carpeta que elegiste. El núcleo libretro de Snes9x corre como WebAssembly,
cargado por [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), con toda su interfaz sustituida por la de PixelCouch.
Para jugar no necesita internet. Solo se conecta para portadas, información de los juegos, logros, jugar en línea y buscar versiones nuevas.

## ⬇️ Instalar

1. Descarga **`PixelCouch-Setup-x.y.z.exe`** desde la [última versión](https://github.com/angel-cm-dev/pixelcouch/releases/latest).
2. Ejecútalo. Crea accesos directos en el Escritorio y en el menú Inicio.
   El instalador aún no está firmado, así que Windows SmartScreen puede avisarte: pulsa **Más información → Ejecutar de todas formas**.
3. Abre PixelCouch, elige la carpeta con **tus** ROMs y pulsa 🖼️ para descargar las portadas.

> Tu configuración y tus partidas se guardan en `%APPDATA%\PixelCouch`.

## 🛠️ Compilar desde el código

Necesitas [Node.js](https://nodejs.org/) 18+ en Windows.

```bash
git clone https://github.com/angel-cm-dev/pixelcouch.git
cd pixelcouch
npm install        # también copia el núcleo de Snes9x (~4 MB) a vendor/
npm start          # modo desarrollo
npm run dist       # crea el instalador de Windows en dist/
```

Opcional: para usar **Ajustes → Dónde jugar → Snes9x clásico**, descarga `snes9x-*-win32-x64.zip` de las
[versiones de Snes9x](https://github.com/snes9xgit/snes9x/releases) y extrae `snes9x-x64.exe` en `emulator/`.

## 🗺️ Hoja de ruta

- [x] Snes9x integrado (WebAssembly) con pausa, ranuras, rebobinar y avance rápido
- [x] Portadas automáticas, filtros y Seguir jugando
- [x] Modo Mando, temas, español e inglés
- [x] Imagen de TV retro, ajustes y trucos por juego
- [x] Perfiles, estadísticas y línea de tiempo
- [ ] Versiones para macOS y Linux
- [ ] Más idiomas (¡se agradecen! es un solo archivo: [`renderer/i18n.js`](renderer/i18n.js))
- [ ] Otros núcleos (NES, Game Boy, Genesis…)

¿Tienes una idea? [Abre un issue](https://github.com/angel-cm-dev/pixelcouch/issues/new/choose). ⭐ **Darle una estrella ayuda a que más gente lo encuentre.**

## ❓ Preguntas frecuentes

<details>
<summary><b>¿PixelCouch incluye juegos?</b></summary>

No. PixelCouch **no incluye ROMs** ni las descarga. Usa solo copias de juegos que tengas. El `.gitignore` del
repositorio bloquea ROMs, partidas y portadas para que nunca se suban por accidente.
</details>

<details>
<summary><b>¿Funcionan mis partidas del Snes9x clásico?</b></summary>

Sí. La primera vez que abres un juego, PixelCouch busca el `.srm` junto a la ROM o en la carpeta `Saves` de Snes9x y lo importa tal cual.
</details>

<details>
<summary><b>¿Es un proyecto oficial de Snes9x?</b></summary>

No. PixelCouch es una interfaz independiente hecha por fans que usa el núcleo de Snes9x. Todo el mérito de la emulación es del equipo de Snes9x.
</details>

## ⚖️ Licencia y créditos

- Código de **PixelCouch**: [GPL-3.0-or-later](LICENSE).
- **Snes9x** (núcleo y el `snes9x-x64.exe` clásico opcional): © equipo de Snes9x, bajo la
  [licencia de Snes9x](https://github.com/snes9xgit/snes9x/blob/master/LICENSE), que prohíbe el uso comercial. PixelCouch es gratuito y sin fines comerciales.
- **EmulatorJS** (GPL-3.0) carga el núcleo WebAssembly.
- Las **portadas** se descargan bajo demanda de [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails) y no se distribuyen con PixelCouch.

*SNES y Super Nintendo son marcas de Nintendo. PixelCouch no está afiliado ni respaldado por Nintendo ni por el equipo de Snes9x.*

<div align="center"><br><b>Si PixelCouch hizo tu sofá un poco más cómodo, regálale una ⭐</b></div>
