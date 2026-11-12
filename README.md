# Snes9x Launcher

Lanzador moderno y animado para Snes9x: elige tu carpeta de ROMs, busca y juega dentro de la app.

## Instalar (recomendado)

Ejecuta `dist/Snes9x-Launcher-Setup-1.0.0.exe`. Crea un acceso directo en el Escritorio y en el menú Inicio.
Windows puede avisar de que el instalador no está firmado: pulsa **Más información → Ejecutar de todas formas**.

Para generar el instalador de nuevo:

```bash
npm install
npm run dist
```

## Usar sin instalar (desarrollo)

```bash
npm install
npm start
```

`npm install` copia automáticamente a `vendor/` los ~4 MB del núcleo Snes9x (WebAssembly) y de EmulatorJS.

## Modos

- **PC**: ratón y teclado.
- **Mando**: pantalla completa, tarjetas grandes y todo se maneja con el mando.
  Se activa solo al pulsar un botón del mando, o desde la barra lateral / Ajustes.

## Biblioteca

- **Seguir jugando**: el último juego, con una captura de donde lo dejaste. "Continuar" carga ese punto.
- **Portadas automáticas**: botón 🖼️ (o el aviso de la biblioteca). Se descargan de
  [libretro-thumbnails](https://thumbnails.libretro.com) a `covers/` dentro de tu carpeta de ROMs.
  Los hacks usan la portada del juego original.
- **Filtros**: Originales / Hacks, región y subcarpeta.
- **Sonidos** suaves en la interfaz (se pueden desactivar en Ajustes).
- También detecta ROMs **sin extensión** si su tamaño es de ROM de SNES.

| Teclado | Mando | Acción |
|---|---|---|
| `/` o `Ctrl+F` | — | Buscar |
| Flechas | Cruceta / palanca | Moverse |
| `Enter` / doble clic | A | Jugar |
| `F` | Y | Favorito |
| `C` | X | Continuar el último juego |
| — | LB / RB | Cambiar de sección |
| `Esc` | B | Borrar búsqueda y filtros |
| — | Start | Ajustes |

## Jugando

El juego corre **dentro del launcher** con el núcleo Snes9x compilado a WebAssembly
(`@emulatorjs/core-snes9x`, basado en `libretro/` de este repo).

| Teclado | Mando | Acción |
|---|---|---|
| Flechas, `Z` `X` `A` `S`, `Q` `E`, `Enter`, `V` | Botones normales | Cruceta, A B X Y, L R, Start, Select |
| `Esc` | Select + Start (o Home) | Menú de pausa |
| `Espacio` (mantener) | RT (mantener) | Avance rápido |
| `Retroceso` (mantener) | LT (mantener) | Rebobinar |
| `F5` / `F8` | — | Guardado / carga rápida (ranura 1) |
| `F11` | — | Pantalla completa |

- **Pausa**: continuar, guardar/cargar partida, reiniciar, cambiar controles y salir.
- **4 ranuras de guardado** por juego, cada una con miniatura y fecha, más un **autoguardado** al salir.
- La **partida del juego** (SRAM) se guarda sola cada 30 s y al salir. La primera vez que abres un juego
  se importa tu partida del **Snes9x clásico** si existe (junto a la ROM o en `emulador/Saves`).
- Todo se guarda en `%APPDATA%/Snes9x Launcher/` (`saves`, `states`, `shots`, `config.json`).

En **Ajustes → Dónde jugar** puedes volver al Snes9x clásico (ventana aparte).
Los `.jma` siempre se abren en el Snes9x clásico.

## Formatos

`.sfc .smc .fig .swc .bs .st .zip .jma` y ROMs sin extensión.

## ROMs

Este proyecto **no incluye ni descarga ROMs**. Usa solo copias de juegos que poseas legalmente.
El `.gitignore` bloquea ROMs, partidas y portadas descargadas para que nunca se suban al repositorio.

## Pruebas automáticas (desarrollo)

Con `LAUNCHER_DEBUG=1` se registran los mensajes de la interfaz en la consola.
`LAUNCHER_AUTOPLAY="<texto>"` abre el primer juego cuyo nombre contenga ese texto y
`LAUNCHER_SHOTS=<carpeta>` guarda una captura de la ventana cada 4 s.

## Licencias y créditos

- Código del launcher: misma licencia que Snes9x (ver `LICENSE` en la raíz). **Sin uso comercial.**
- Núcleo Snes9x en WebAssembly: [`@emulatorjs/core-snes9x`](https://www.npmjs.com/package/@emulatorjs/core-snes9x),
  compilado desde el port `libretro/` de Snes9x.
- [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS) (GPL-3.0): cargador del núcleo en el navegador.
  No se incluye en el repositorio; se instala con `npm install`.
- [Electron](https://www.electronjs.org/) (MIT) y [electron-builder](https://www.electron.build/) (MIT).
- Portadas: [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails).
  Se descargan bajo demanda a la carpeta del usuario; no se distribuyen.
