// Renders the PNG icon (for Android 7) and the TV banner from build/android-icon/*.svg.
// Usage: npx electron build/render-android-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const RES = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const SRC = path.join(__dirname, 'android-icon');
const JOBS = [
  ...[['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]].map(([d, s]) => ['icon.svg', `mipmap-${d}/ic_launcher.png`, s, s]),
  ...[['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]].map(([d, k]) => ['banner.svg', `drawable-${d}/banner.png`, 320 * k, 180 * k]),
];

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 400, height: 300, show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  for (const [svg, out, w, h] of JOBS) {
    const src = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(SRC, svg)).toString('base64');
    // A canvas keeps transparency and the exact pixel size, whatever the screen scale is.
    const png = await win.webContents.executeJavaScript(`(async () => {
      const img = new Image(); img.width = ${w}; img.height = ${h}; img.src = ${JSON.stringify(src)}; await img.decode();
      const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
      c.getContext('2d').drawImage(img, 0, 0, ${w}, ${h});
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    const file = path.join(RES, out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(png, 'base64'));
  }
  console.log('rendered', JOBS.length, 'files');
  app.quit();
});
