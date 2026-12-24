// Generates the README screenshots in docs/screenshots/ using the built-in demo data
// (fictional games, generated art — no ROMs or copyrighted images).
// Usage: npm run screenshots
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
const INDEX = path.join(__dirname, '..', 'renderer', 'index.html');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Stages the embedded player (with a generated game scene) and optionally the save slots.
const stagePlayer = (view) => `(() => {
  const demo = window.__pixelcouchDemo;
  const $ = (s) => document.querySelector(s);
  const scene = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(demo.art('', 260, false));
  $('#player').hidden = false;
  $('#player-stage').innerHTML = '<img src="' + scene + '" style="width:100%;height:100%;object-fit:contain;image-rendering:pixelated;background:#000">';
  $('#player-title').textContent = 'Chrono Quest';
  $('#pause-title').textContent = 'Chrono Quest';
  $('#pause').hidden = false;
  document.querySelector('.pause-item').classList.add('focus');
  if (${JSON.stringify(view)} === 'slots') {
    $('#pause-main').hidden = true;
    $('#pause-slots').hidden = false;
    $('#slots-label').textContent = demo.t('slots.load');
    $('#slots-title').textContent = demo.t('slots.loadTitle');
    const rows = [['slots.auto', '', 12], ['slots.slot', '1', 95], ['slots.slot', '2', 200], ['slots.slot', '3', 300], ['slots.slot', '4', 0]];
    $('#slots').innerHTML = rows.map(([k, n, hue], i) => {
      const img = hue ? '<img src="data:image/svg+xml;charset=utf-8,' + encodeURIComponent(demo.art('', hue, false)) + '">' : '+';
      const when = hue ? new Date(Date.now() - (i + 1) * 3600000).toLocaleString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : demo.t('slots.empty');
      return '<button class="slot' + (hue ? '' : ' empty') + (i === 1 ? ' focus' : '') + '"' + (hue ? '' : ' disabled') + '><div class="slot-thumb">' + img + '</div><b>' + demo.t(k, { n }) + '</b><small>' + when + '</small></button>';
    }).join('');
  }
})()`;

const SHOTS = [
  { file: 'library.png', query: 'theme=galaxia&ui=pc&lang=en' },
  { file: 'library-es.png', query: 'theme=galaxia&ui=pc&lang=es' },
  { file: 'controller-mode.png', query: 'theme=neon&ui=mando&lang=en', js: `document.querySelectorAll('.card')[1]?.click()` },
  { file: 'pause-menu.png', query: 'theme=galaxia&ui=pc&lang=en', js: stagePlayer('main') },
  { file: 'save-slots.png', query: 'theme=neon&ui=pc&lang=en', js: stagePlayer('slots') },
  { file: 'settings.png', query: 'theme=consola&ui=pc&lang=en', js: `document.querySelector('#open-settings').click()` },
  // Spanish versions used by the marketing videos (marketing/)
  { file: 'controller-mode-es.png', query: 'theme=neon&ui=mando&lang=es', js: `document.querySelectorAll('.card')[1]?.click()` },
  { file: 'pause-menu-es.png', query: 'theme=galaxia&ui=pc&lang=es', js: stagePlayer('main') },
  { file: 'save-slots-es.png', query: 'theme=neon&ui=pc&lang=es', js: stagePlayer('slots') },
];

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ width: 1280, height: 800, show: false, useContentSize: true, backgroundColor: '#0d0a1a', webPreferences: { offscreen: true } });
  for (const shot of SHOTS) {
    await win.loadURL(`file:///${INDEX.replace(/\\/g, '/')}?${shot.query}`);
    await sleep(1800); // let the entrance animations finish
    if (shot.js) { await win.webContents.executeJavaScript(shot.js); await sleep(900); }
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, shot.file), img.toPNG());
    console.log('✓', shot.file);
  }
  app.quit();
});
