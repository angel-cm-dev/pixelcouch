# Contributing to PixelCouch

Thanks for helping make PixelCouch better! 🛋️

## Ground rules

- **Never commit ROMs, saves or copyrighted box art.** The `.gitignore` blocks the usual file types; please don't force-add them.
  Screenshots must use the built-in demo library (`npm run screenshots`).
- Keep the app working offline. Network access is only for the optional box-art download.
- Be kind. Everyone is welcome here.

## Getting started

```bash
git clone https://github.com/angel-cm-dev/pixelcouch.git
cd pixelcouch
npm install
npm start
```

Open `renderer/index.html` in a regular browser to preview the UI with demo data (no Electron needed).

## Good first contributions

- **Translations.** Add a language to [`renderer/i18n.js`](renderer/i18n.js). Copy the `en` block, translate the values
  and add a button in the Language setting in `renderer/index.html`.
- **Box art matching.** Improve `normTitle` / `buildMatcher` in `main.js` for names that are still missed.
- **Themes.** Themes are just CSS custom properties at the top of `renderer/styles.css`.

## Pull requests

1. Create a branch from `main`.
2. Keep changes focused. One feature or fix per PR.
3. Run `npm start` and check both **PC** and **Controller** modes, and both languages if you touched text.
4. If the UI changed, run `npm run screenshots` and include the updated images.
5. Describe *what* and *why* in the PR. Screenshots or a short clip are great.

## Reporting bugs

Use the [bug report template](https://github.com/angel-cm-dev/pixelcouch/issues/new?template=bug_report.yml).
Please include your Windows version, PixelCouch version and the steps to reproduce. Never attach ROMs.
