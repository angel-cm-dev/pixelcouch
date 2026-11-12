# Changelog

All notable changes to PixelCouch are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/)
and the project uses [Semantic Versioning](https://semver.org/).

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
