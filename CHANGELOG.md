# Registro de cambios

[🇬🇧 English](CHANGELOG.en.md)

Aquí están todos los cambios importantes de PixelCouch. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/)
y las versiones siguen [Semantic Versioning](https://semver.org/lang/es/).

## [1.9.0] — 2026-12-26

### Añadido
- Aviso de versión nueva: PixelCouch la busca sola y te muestra qué trae antes de instalarla. Se abre solo en la biblioteca, nunca encima de un juego.
- Puedes actualizar ahora, dejarlo para más tarde o saltar esa versión. También funciona con el mando.
- La descarga muestra cuánto falta, se puede cancelar y puedes seguir jugando mientras tanto.
- Al terminar eliges: reiniciar y actualizar, o que se instale cuando cierres PixelCouch.
- Después de actualizar ves las novedades de la versión nueva.
- «Actualizaciones» en Ajustes: buscar a mano, leer las novedades, apagar el aviso o hacer que se descargue sola.

### Cambiado
- El botón «Actualizar» está ahora en la barra lateral, siempre a la vista mientras haya una versión nueva.
- El instalador y el desinstalador tienen el estilo de PixelCouch, con el sofá y la tele.
- Mientras se instala una actualización ves una tarjeta de PixelCouch en lugar de nada.

### Corregido
- Si la descarga o la instalación fallan, PixelCouch te dice por qué y te deja intentarlo otra vez o descargarla de la página.
- La partida abierta se guarda antes de empezar a instalar.

## [1.8.0] — 2026-12-24

### Añadido
- Ficha de cada juego a pantalla completa: carátula, tiempo jugado, partidas guardadas con su imagen, retos, notas, fotos y videos, y todas sus opciones. Se abre con la tecla I, con Select en el mando o con el clic derecho.
- Desde la ficha puedes entrar directo a cualquier partida guardada.
- «Fondo animado» en Ajustes. Viene apagado.

### Cambiado
- Diseño nuevo en toda la aplicación: biblioteca, modo mando, pausa, ajustes, ventanas y los seis temas.
- La barra de la ventana forma parte de PixelCouch, y sus botones siguen el color del tema.
- Los ajustes están ordenados por grupos.
- Las teclas del juego ya no se cruzan: A es el botón A, X es X, Z es B y S es Y. Si ya habías elegido tus teclas, se quedan como estaban.
- En los controles de un juego, dos botones ya no pueden quedar con la misma función: se intercambian.
- La ayuda de la pausa muestra tus teclas de verdad.
- El formato y el tamaño del archivo pasan de la tarjeta a la ficha.

### Corregido
- Si eliges RT o LT como botón del juego, ya no acelera ni rebobina a la vez.
- Los juegos van parejos: cada cuadro dura lo mismo, sin tirones, también en pantallas de 120 Hz.
- En los juegos hechos sobre Super Mario World, con muchos enemigos en pantalla el juego ya no se pone lento como en la consola original. Se puede cambiar para todos los juegos o para uno, en «Imagen, sonido y velocidad».
- La biblioteca responde mucho más rápido al buscar y al cambiar de sección cuando hay muchos juegos.

## [1.7.0] — 2026-12-24

### Añadido
- Guía de inicio en tres pasos: tus juegos, las carátulas y probar el mando. Se puede repetir desde Ajustes.
- «Para jugar hoy»: dices cuánto tiempo tienes y PixelCouch sugiere qué seguir, qué dejaste a medias y qué nunca abriste.
- Notas y pistas de cada juego, con texto, la pantalla del momento o una imagen tuya. Se ven en la pausa.
- Retos con cronómetro: crea uno desde donde estás, con o sin rebobinar y cámara lenta, termina con F4 y mejora tu tiempo. Tu partida normal no cambia.
- La copia de tus partidas incluye también las notas y los retos.

### Cambiado
- PixelCouch usa ahora F4. Si tenías un botón del juego en esa tecla, tienes que elegirlo de nuevo.

## [1.6.0] — 2026-12-23

### Añadido
- Menú de clic derecho en cada juego, selección de varios juegos a la vez (Ctrl, Shift, Ctrl+A), vista de lista y control del tamaño de las portadas.
- Varias carpetas de juegos. Se actualizan solas cuando copias un juego en ellas.
- Puedes quitar juegos de la biblioteca sin borrar el archivo, y recuperarlos después.
- Accesos directos en el escritorio para cada juego, con su portada como icono, y juegos recientes en el menú de la barra de tareas.
- Ventana pequeña siempre visible (F6).
- Ajustes para todos los juegos o solo para uno: volumen, velocidad del avance rápido y de la cámara lenta, marco, brillo, contraste y color.
- Cámara lenta (F2) y cuadro por cuadro (F7).
- Línea de tiempo: guarda cada pocos minutos, para volver a cualquier momento.
- Deshacer un guardado o una carga hechos por error (F3).
- Botones combinados: una tecla o un botón del mando que hace un movimiento completo.
- Marcos alrededor del juego: luces en movimiento, TV de madera, máquina arcade y portada difuminada.
- Filtros por estado, género, año y jugadores. Estado, estrellas y un comentario para cada juego.
- Estadísticas: tiempo por semana, rachas y juegos más jugados.
- Detector de archivos repetidos y dañados.
- Perfiles: cada persona tiene sus propias partidas, favoritos, colecciones, estados y logros.
- Copia automática diaria de las partidas en una carpeta de OneDrive, Google Drive, Dropbox o cualquier otra.
- Letra más grande y alto contraste.

### Cambiado
- PixelCouch usa ahora F2, F3, F6 y F7. Si tenías un botón del juego en una de esas teclas, tienes que elegirlo de nuevo.

## [1.5.0] — 2026-12-23

### Windows

- Una sola ventana a la vez; arrastra juegos a ella para añadirlos; abre un juego con doble clic en Windows
- Si cierras la ventana en medio de un juego, primero se guarda
- Las versiones nuevas se ofrecen dentro de la app y se instalan solo cuando tú lo pides
- Tiempo jugado y última vez de cada juego; orden por nombre, último jugado, más jugado o año; «Sorpréndeme»
- Ficha de cada juego con año, género, jugadores y un texto corto; puedes cambiar su nombre o su portada
- Fotos (F9) y videos con sonido (F10), con su galería
- 8 ranuras de guardado en vez de 4
- Aplica parches IPS, UPS y BPS a una copia; el original nunca cambia
- Rebobinado más fino, y el mando se lee más seguido
- Logros con tu cuenta de RetroAchievements
- Juega con un amigo por internet: no necesita tener el juego
- Las mismas partidas en la PC y en la TV

### Android y TV

- Comparte las partidas con una PC emparejada por código, mientras la biblioteca está a la vista
- 8 ranuras de guardado en vez de 4

## [1.4.6] — 2026-12-03 (Android y TV)

- Menos retraso: el juego dibuja al ritmo de la pantalla y ajusta cuándo empieza cada imagen
- Los equipos Android que lo ofrecen pueden recordar el permiso de un mando USB

## [1.4.5] — 2026-12-03 (Android y TV)

- Avance rápido y rebobinado más fluidos, rebobinado más largo con la misma memoria y un pequeño aviso mientras los mantienes

## [1.4.4] — 2026-12-02 (Android y TV)

- TV: botón para cerrar la app, también en los ajustes, en el menú de pausa y con Atrás
- Los receptores USB de estilo Xbox 360 que Android no lee funcionan después de permitirlos una vez por conexión
- La selección ya no se sale de un menú abierto

## [1.4.3] — 2026-12-02

- Todas las pantallas se adaptan al tamaño de la ventana; los lados también funcionan arriba y abajo del juego
- Se quitaron los avisos propios del motor, que salían cortados («Fast-Forward», «Rewinding»)
- Android lee las partidas hechas en Windows

## [1.4.2] — 2026-12-02

- Corregido: las portadas se descargan otra vez (el servidor anterior ya no tiene la lista); encuentra mejor cada una
- Vibración del mando que sigue los golpes y las explosiones, con cuatro niveles

## [1.4.1] — 2026-12-02

- Pantalla propia para el teclado y los mandos, con el estilo del tema y para dos jugadores; se guarda una vez para todos los juegos
- La palanca y la cruceta funcionan a la vez
- Corregido: los lados animados tapaban la pantalla de controles

## [1.4.0] — 2026-12-02

### Windows
- Perfiles de imagen (Mejora, TV retro, TV curva, Suave, Original) y trucos por juego
- Tres temas más (Arcade, Portátil, Medianoche), fondo vivo y lados animados junto al juego
- Pantalla de carga con el sofá, logo e icono nuevos, sonidos de menú nuevos y música de fondo con controles
- Colecciones, favoritos primero y vista previa de dónde quedó cada juego
- Botones y turbo por juego, papelera para las partidas reemplazadas, copia y recuperación de todas las partidas
- Modo niños con juegos permitidos, tiempo diario y PIN
- Los favoritos y los recientes se conservan al mover la carpeta; los ajustes guardan una copia; buscar juegos ya no bloquea la ventana

### Android (nuevo)
- App nativa de Snes9x para teléfonos y Android TV, con controles táctiles, mandos de cualquier marca y dos jugadores
- Juegos por Wi-Fi, con un código que aparece en la pantalla
- Los mismos temas, música, sonidos y funciones

### Créditos
- Música: «Retro Flashback», hecha por angel-cm-dev con TopMediai

## [1.0.0] — 2026-11-12

Primera versión pública.

### Biblioteca
- Busca juegos en la carpeta y sus subcarpetas, incluidos los que no tienen extensión, que reconoce por el tamaño
- Títulos limpios con etiquetas de región, formato y hack
- Búsqueda sin importar tildes, favoritos y jugados hace poco
- Filtros por tipo (originales / hacks), región y subcarpeta
- Portadas automáticas de libretro-thumbnails, aunque el nombre no sea idéntico
- Panel «Seguir jugando» con una captura de dónde lo dejaste

### Juego
- Snes9x dentro de la app como WebAssembly, con un menú de pausa propio
- 4 ranuras de guardado por juego con capturas, y autoguardado al salir
- Avance rápido y rebobinado
- La partida del juego se guarda cada 30 s y al salir, e importa solos los `.srm` del Snes9x clásico
- Protección para que una partida vacía no reemplace tu progreso
- Modo Snes9x clásico opcional (en otra ventana)

### Interfaz
- Modo PC y Modo Mando, con toda la navegación desde el mando
- Temas Galaxia, Neón y Consola; fondo animado; sonidos de interfaz sintetizados
- Español e inglés, detectado automáticamente
- Instalador de Windows con icono

[1.8.0]: https://github.com/angel-cm-dev/pixelcouch/releases/tag/v1.8.0
[1.7.0]: https://github.com/angel-cm-dev/pixelcouch/releases/tag/v1.7.0
[1.6.0]: https://github.com/angel-cm-dev/pixelcouch/releases/tag/v1.6.0
[1.0.0]: https://github.com/angel-cm-dev/pixelcouch/releases/tag/v1.0.0
