# Changelog

All notable changes to PixelCouch are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/)
and the project uses [Semantic Versioning](https://semver.org/).

## [1.4.0] — 2026-12-02

### Windows
- Picture profiles (Enhanced, Retro TV, Curved TV, Soft, Original) and cheats per game
- Three more themes (Arcade, Handheld, Midnight), living background and animated sides beside the game
- Loading screen with the couch, new logo and icon, new menu sounds and background music with controls
- Collections, favorites first, preview of where each game was left
- Buttons and turbo per game, trash for replaced saves, copy and restore of all saves
- Kids mode with allowed games, daily time and PIN
- Favorites and recents survive moving the folder; settings keep a backup; scanning no longer blocks the window

### Android (new)
- Native Snes9x app for phones and Android TV, with touch controls, controllers of any brand and two players
- Games over Wi-Fi, with a code shown on the screen
- Same themes, music, sounds and features

### Credits
- Music: "Retro Flashback", made by angel-cm-dev with TopMediai

## [1.0.0] — 2026-11-12

First public release.

### Library
- Recursive ROM scan, including extension-less dumps detected by size
- Clean titles with region, format and hack badges
- Accent-insensitive search, favorites, recently played
- Filters by type (originals / hacks), region and subfolder
- Automatic box art from libretro-thumbnails with fuzzy matching
- "Continue playing" banner with a screenshot of where you left off

### Player
- Snes9x running inside the app as WebAssembly, with a custom pause menu
- 4 save slots per game with screenshots, plus an autosave on exit
- Fast-forward and rewind
- In-game saves every 30 s and on exit, with automatic import of classic Snes9x `.srm` files
- Guard that prevents a blank save from overwriting real progress
- Optional classic Snes9x mode (separate window)

### Interface
- PC mode and Controller mode with full gamepad navigation
- Galaxy, Neon and Console themes; animated background; synthesized UI sounds
- English and Spanish, auto-detected
- Windows installer with icon

[1.0.0]: https://github.com/angel-cm-dev/pixelcouch/releases/tag/v1.0.0
