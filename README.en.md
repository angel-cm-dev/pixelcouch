<div align="center">

<img src="docs/assets/banner.svg" alt="PixelCouch — the gorgeous, couch-ready launcher for Snes9x" width="100%">

<br>

[![Latest release](https://img.shields.io/github/v/release/angel-cm-dev/pixelcouch?style=for-the-badge&color=8b5cf6&label=release)](https://github.com/angel-cm-dev/pixelcouch/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/angel-cm-dev/pixelcouch/total?style=for-the-badge&color=ec4899)](https://github.com/angel-cm-dev/pixelcouch/releases)
[![Stars](https://img.shields.io/github/stars/angel-cm-dev/pixelcouch?style=for-the-badge&color=f5c542)](https://github.com/angel-cm-dev/pixelcouch/stargazers)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-3fb950?style=for-the-badge)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-4c8dff?style=for-the-badge&logo=windows)](https://github.com/angel-cm-dev/pixelcouch/releases/latest)

**Turn your SNES ROM folder into a beautiful, living game library — and play it from the couch.**

[**⬇️ Download**](https://github.com/angel-cm-dev/pixelcouch/releases/latest) ·
[Features](#-features) ·
[Screenshots](#-screenshots) ·
[Controller](#%EF%B8%8F-made-for-the-couch) ·
[Build](#%EF%B8%8F-build-from-source) ·
[FAQ](#-faq) ·
[🇪🇸 Español](README.md)

</div>

<img src="docs/assets/divider.svg" width="100%" alt="">

<p align="center">
  <img src="docs/screenshots/library.png" alt="PixelCouch library with box art, search, filters and the Continue playing banner" width="92%">
</p>

## 🆕 New in 1.9

<p align="center">
  <img src="docs/screenshots/update.png" alt="Update window: the couch in front of a TV that shows how far the download is, with what is new below" width="72%">
</p>

- **Updates from inside the app:** when there is a new version, PixelCouch tells you and shows what is new. It appears in the library, never over a game.
- **You choose when:** now, later or skip that version. You can keep playing while it downloads.
- **Your game is saved before installing,** and PixelCouch opens again by itself.
- **An installer with its own look,** with the couch and the TV.

> Still on 1.0? That version could not look for updates: download the new one once and from then on it will tell you.

### Also, since 1.8

- **New design in the whole app:** library, controller mode, pause menu, settings and the six themes.
- **A page for each game** (<kbd>I</kbd> key or **Select**): time played, saves with their picture, challenges, notes, pictures and clips. Go straight to the save you want.
- **Smoother:** games run evenly, also on 120 Hz screens, and the library answers fast even with hundreds of games.
- **No slowdown with many enemies** in games built on Super Mario World.
- **Keys that match:** A is the A button, X is X, Z is B and S is Y.

### Also, since 1.7

- **To play today:** say how much time you have and PixelCouch suggests what to go on with, what you left halfway and what you never opened.
- **Challenges against the clock:** make one from where you are, finish with <kbd>F4</kbd> and beat your time. Your own game does not change.
- **Notes and hints for each game:** text, the screen of that moment or a picture of yours, like a map. You see them in the pause menu.
- **Getting started:** your games, the box art and trying the controller, in three steps.

### Also, since 1.6
Right-click menu, several folders, list view, desktop shortcuts, profiles, automatic copies, statistics, timeline, undo (F3), slow motion (F2), frame by frame (F7), small window on top (F6), combined buttons, frames, and settings for each game.

## ✨ Why PixelCouch?

Classic emulators are amazing at emulation and terrible at *browsing*. PixelCouch is a modern front-end
for the [Snes9x](https://github.com/snes9xgit/snes9x) core that focuses on everything **around** the game:

- **Point it at a folder, done.** Every ROM shows up, even ones with weird names or no extension.
- **Real box art, automatically.** Covers are matched and downloaded for you, and hacks reuse the original game's art.
- **Pick up where you left off.** A *Continue playing* banner with a screenshot of the exact moment you quit.
- **Couch mode.** Plug in any gamepad and the whole UI becomes a big-screen console menu.
- **No windows popping up.** Games run *inside* PixelCouch, with a custom pause menu.

<img src="docs/assets/divider.svg" width="100%" alt="">

## 🚀 Features

<table>
<tr>
<td width="50%" valign="top">

### 📚 Library
- Recursive scan of your ROM folder (`.sfc` `.smc` `.fig` `.swc` `.bs` `.zip` `.jma` and extension-less dumps)
- Clean titles: `(USA) [!] [T+Spa] (V1.1)` tags become badges
- Instant, accent-insensitive search
- Favorites, recently played and **filters** (originals / hacks, region, subfolder)
- **Drag games** onto the window, or open them with a double click in Windows
- Year, genre, players, play time and a *Surprise me* button
- Apply **IPS / UPS / BPS patches** without touching the original

</td>
<td width="50%" valign="top">

### 🖼️ Automatic box art
- One click downloads covers from [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails)
- Fuzzy matching: `Breath of Fire 2` → *Breath of Fire II*
- Prefers the original release over Virtual Console and beta versions
- Drop your own images in `covers/` if you want custom art

</td>
</tr>
<tr>
<td valign="top">

### 🎮 Embedded player
- Snes9x compiled to **WebAssembly**, running inside the app
- Custom pause menu (<kbd>Esc</kbd> or <kbd>Select</kbd>+<kbd>Start</kbd>)
- **⏩ Fast-forward** and **⏪ rewind** (hold <kbd>Space</kbd> / <kbd>Backspace</kbd> or RT / LT)
- Fullscreen with <kbd>F11</kbd>, auto-hiding toolbar
- **Pictures** (<kbd>F9</kbd>) and **clips** (<kbd>F10</kbd>) with their own gallery
- **Play online** with a friend, who does not need the game
- **Achievements** with your [RetroAchievements](https://retroachievements.org) account

</td>
<td valign="top">

### 💾 Saves that just work
- **8 save slots per game** with screenshots and dates, plus an autosave on exit
- In-game saves (SRAM) are written every 30 s and on exit
- **Imports your classic Snes9x saves** automatically
- Blank saves can never overwrite real progress
- **Same saves on the PC and the TV** over your Wi-Fi

</td>
</tr>
<tr>
<td valign="top">

### 🛋️ PC mode & Controller mode
- Mouse & keyboard for the desk
- Big-screen, fullscreen UI for the TV, driven entirely by a gamepad
- Switches automatically the moment you press a button

</td>
<td valign="top">

### 🎨 Polish
- Six themes: **Galaxy**, **Neon**, **Arcade**, **Handheld**, **Midnight** and **Console** (light)
- Animated pixel-star background and smooth micro-interactions
- Subtle synthesized UI sounds (can be turned off)
- **English & Español**, auto-detected
- Respects *reduce motion*

</td>
</tr>
</table>

<img src="docs/assets/divider.svg" width="100%" alt="">

## 📸 Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/controller-mode.png" alt="Controller mode: big cards and gamepad hints"><p align="center"><sub><b>Controller mode</b> · big cards and gamepad hints</sub></p></td>
<td width="50%"><img src="docs/screenshots/game-page.png" alt="Game page: saves, challenges, notes and options in one place"><p align="center"><sub><b>Game page</b> · saves, challenges, notes and options in one place</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/menu.png" alt="Right-click menu: everything about a game at hand"><p align="center"><sub><b>Right-click menu</b> · everything about a game at hand</sub></p></td>
<td width="50%"><img src="docs/screenshots/today.png" alt="To play today: ideas for the time you have"><p align="center"><sub><b>To play today</b> · ideas for the time you have</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/challenges.png" alt="Challenges: beat your time"><p align="center"><sub><b>Challenges</b> · beat your time</sub></p></td>
<td width="50%"><img src="docs/screenshots/timeline.png" alt="Timeline: go back to any moment"><p align="center"><sub><b>Timeline</b> · go back to any moment</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/stats.png" alt="Statistics: hours per week and most played"><p align="center"><sub><b>Statistics</b> · hours per week and most played</sub></p></td>
<td width="50%"><img src="docs/screenshots/profiles.png" alt="Profiles: each person with their own saves"><p align="center"><sub><b>Profiles</b> · each person with their own saves</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/list.png" alt="List view: state, stars and time played"><p align="center"><sub><b>List view</b> · state, stars and time played</sub></p></td>
<td width="50%"><img src="docs/screenshots/pause-menu.png" alt="Pause menu: keyboard and controller cheatsheet"><p align="center"><sub><b>Pause menu</b> · keyboard and controller cheatsheet</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/save-slots.png" alt="Save slots: with thumbnails"><p align="center"><sub><b>Save slots</b> · with thumbnails</sub></p></td>
<td width="50%"><img src="docs/screenshots/frame-tv.png" alt="Frames: wooden TV, arcade and more"><p align="center"><sub><b>Frames</b> · wooden TV, arcade and more</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/settings.png" alt="Settings: light Console theme"><p align="center"><sub><b>Settings</b> · light Console theme</sub></p></td>
</tr>
</table>

<sub>Screenshots use the built-in demo library with fictional games and generated art. PixelCouch ships no games.</sub>

<img src="docs/assets/divider.svg" width="100%" alt="">

## 🛋️ Made for the couch

<p align="center"><img src="docs/assets/controller.svg" alt="Animated controller showing what each button does" width="680"></p>

| Action | Controller | Keyboard |
|---|---|---|
| Move | D-pad / left stick | Arrow keys |
| Play | **A** | <kbd>Enter</kbd> / double-click |
| Back · clear filters | **B** | <kbd>Esc</kbd> |
| Continue last game | **X** | <kbd>C</kbd> |
| Favorite | **Y** | <kbd>F</kbd> |
| Switch section | **LB / RB** | — |
| Settings | **Start** | — |
| Pause (in game) | **Select + Start** or Home | <kbd>Esc</kbd> |
| Fast-forward / rewind (hold) | **RT / LT** | <kbd>Space</kbd> / <kbd>Backspace</kbd> |
| Quick save / load | — | <kbd>F5</kbd> / <kbd>F8</kbd> |
| Slow motion / frame by frame | — | <kbd>F2</kbd> / <kbd>F7</kbd> |
| Undo a save or load | — | <kbd>F3</kbd> |
| Finish a challenge | Pause → I finished | <kbd>F4</kbd> |
| Small window on top | — | <kbd>F6</kbd> |
| Picture / clip | Pause → More | <kbd>F9</kbd> / <kbd>F10</kbd> |

In-game buttons map like a real SNES pad. Keyboard: A = <kbd>A</kbd>, B = <kbd>Z</kbd>, X = <kbd>X</kbd>,
Y = <kbd>S</kbd>, L/R = <kbd>Q</kbd>/<kbd>E</kbd>, Start = <kbd>Enter</kbd>, Select = <kbd>V</kbd>.
You can remap everything from **Pause → Change controls**.

<img src="docs/assets/divider.svg" width="100%" alt="">

## ⚙️ How it works

<p align="center"><img src="docs/assets/how-it-works.svg" alt="Your ROM folder → PixelCouch → Snes9x WebAssembly core → you, playing" width="100%"></p>

PixelCouch is an [Electron](https://www.electronjs.org/) app. ROMs are served to the player through a private
`app://` protocol that only exposes files inside the folder you chose. The Snes9x libretro core runs as WebAssembly,
loaded by [EmulatorJS](https://github.com/EmulatorJS/EmulatorJS), with all of its chrome replaced by PixelCouch's own UI.
You can play offline. It only connects for box art, game information, achievements, online play and to check for new versions.

<img src="docs/assets/divider.svg" width="100%" alt="">

## ⬇️ Install

1. Download **`PixelCouch-Setup-x.y.z.exe`** from the [latest release](https://github.com/angel-cm-dev/pixelcouch/releases/latest).
2. Run it. It creates Desktop and Start menu shortcuts.
   The installer is not code-signed yet, so Windows SmartScreen may warn you. Click **More info → Run anyway**.
3. Open PixelCouch, choose the folder with **your own** ROMs, and press 🖼️ to fetch box art.

> Your settings and saves live in `%APPDATA%\PixelCouch` (`config.json`, `saves`, `states`, `shots`).

## 🛠️ Build from source

Requires [Node.js](https://nodejs.org/) 18+ on Windows.

```bash
git clone https://github.com/angel-cm-dev/pixelcouch.git
cd pixelcouch
npm install        # also copies the ~4 MB Snes9x core into vendor/
npm start          # run in development
npm run dist       # build the Windows installer into dist/
```

Optional: to enable **Settings → Where to play → Classic Snes9x**, download `snes9x-*-win32-x64.zip`
from the [Snes9x releases](https://github.com/snes9xgit/snes9x/releases) and extract `snes9x-x64.exe` into `emulator/`.

<details>
<summary><b>Other scripts</b></summary>

| Script | What it does |
|---|---|
| `npm run screenshots` | Regenerates `docs/screenshots/` from the demo library |
| `npm run icon` | Renders `build/icon.png` from `build/icon.svg` |
| `npx electron build/render-svg.js in.svg out.png 1280 640` | Renders any SVG (used for the social preview) |

Automated testing: set `PIXELCOUCH_DEBUG=1` to log the UI console. `PIXELCOUCH_AUTOPLAY="<text>"` opens the first
game whose file name contains the text, and `PIXELCOUCH_SHOTS=<folder>` saves a window capture every 4 s.

</details>

<details>
<summary><b>Project structure</b></summary>

```
main.js              Electron main process: settings, ROM scan, app:// protocol, saves, box art
features.js          Adding games, play time, captures, TV and achievements
covers.js, info.js   Box art; year, genre and text of each game
patch.js             IPS, UPS and BPS patches
sync.js, backup.js   Saves shared with the TV; copies and trash
update.js           Finds, downloads and installs new versions
retro.js             RetroAchievements
preload.js           Safe IPC bridge
renderer/
  index.html         UI markup (translated through data-i18n attributes)
  app.js             Library, filters, Continue playing, embedded player, pause menu, save slots
  extras.js, more.js Pages of the side panel
  cheevos.js         Rules of the achievements
  net.js             Online play (WebRTC)
  player.html/.js    Isolated frame that boots the Snes9x WebAssembly core
  i18n.js            English and Spanish strings
  gamepad.js         Gamepad API reader with auto-repeat
  sfx.js             Synthesized UI sounds (Web Audio)
  styles.css         Themes, layout, animations, Controller mode
build/               Icon, vendor copy, screenshots and SVG rendering scripts
docs/                README art and screenshots
```

</details>

<img src="docs/assets/divider.svg" width="100%" alt="">

## 🗺️ Roadmap

- [x] Embedded Snes9x (WebAssembly) with pause menu, save slots, rewind and fast-forward
- [x] Automatic box art, filters, Continue playing
- [x] Controller mode, themes, English & Spanish
- [x] Retro TV picture, settings and cheats per game
- [x] Profiles, statistics and timeline
- [ ] macOS and Linux builds
- [ ] More languages (contributions welcome: it's one file, [`renderer/i18n.js`](renderer/i18n.js))
- [ ] Other cores (NES, Game Boy, Genesis…)

Have an idea? [Open an issue](https://github.com/angel-cm-dev/pixelcouch/issues/new/choose). ⭐ **Starring the repo helps more people find it.**

## 🤝 Contributing

PRs are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md). Translations are the easiest way to start.

## ❓ FAQ

<details>
<summary><b>Does PixelCouch include games?</b></summary>

No. PixelCouch ships **no ROMs** and never downloads them. Use only backups of games you own. The repository's
`.gitignore` blocks ROMs, saves and downloaded covers so they can never be committed by accident.
</details>

<details>
<summary><b>Will my old Snes9x saves work?</b></summary>

Yes. The first time you open a game, PixelCouch looks for a classic `.srm` next to the ROM or in the Snes9x
`Saves` folder and imports it. The import is byte-for-byte identical.
</details>

<details>
<summary><b>Which controllers are supported?</b></summary>

Anything Windows exposes through the standard Gamepad API: Xbox, PlayStation (DS4/DualSense), 8BitDo, generic USB pads…
</details>

<details>
<summary><b>Is this an official Snes9x project?</b></summary>

No. PixelCouch is an independent, fan-made front-end that uses the Snes9x core. All credit for the emulation goes to the Snes9x team.
</details>

## ⚖️ License & credits

- **PixelCouch** source code: [GPL-3.0-or-later](LICENSE).
- **Snes9x** (core and the optional classic `snes9x-x64.exe`): © the Snes9x team, under the
  [Snes9x license](https://github.com/snes9xgit/snes9x/blob/master/LICENSE), which forbids commercial use.
  PixelCouch is free and non-commercial.
- **EmulatorJS** (GPL-3.0) loads the WebAssembly core: [`@emulatorjs/emulatorjs`](https://www.npmjs.com/package/@emulatorjs/emulatorjs) and [`@emulatorjs/core-snes9x`](https://www.npmjs.com/package/@emulatorjs/core-snes9x).
- **Box art** is downloaded on demand from [libretro-thumbnails](https://github.com/libretro-thumbnails/libretro-thumbnails) and is not distributed with PixelCouch.
- Built with [Electron](https://www.electronjs.org/) and [electron-builder](https://www.electron.build/) (MIT).

*SNES and Super Nintendo are trademarks of Nintendo. PixelCouch is not affiliated with or endorsed by Nintendo or the Snes9x team.*

<div align="center">

<br>

**If PixelCouch made your couch a little cozier, consider giving it a ⭐**

<a href="https://star-history.com/#angel-cm-dev/pixelcouch&Date">
  <img src="https://api.star-history.com/svg?repos=angel-cm-dev/pixelcouch&type=Date" alt="Star history" width="600">
</a>

</div>
