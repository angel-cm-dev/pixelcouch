// Renders an SVG to PNG with Electron (used for the GitHub social preview and to check README art).
// Usage: npx electron build/render-svg.js <input.svg> <output.png> <width> <height> [delayMs]
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const [input, output, w = '1280', h = '640', delay = '600'] = process.argv.slice(2).filter((a) => !a.startsWith('--') && !a.endsWith('render-svg.js') && a !== '.');

app.whenReady().then(async () => {
  const width = Number(w);
  const height = Number(h);
  const win = new BrowserWindow({ width, height, show: false, useContentSize: true, webPreferences: { offscreen: true } });
  const url = 'file:///' + path.resolve(input).replace(/\\/g, '/');
  await win.loadURL(url);
  await new Promise((r) => setTimeout(r, Number(delay)));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width, height });
  fs.writeFileSync(output, img.toPNG());
  console.log('rendered', output);
  app.quit();
});
