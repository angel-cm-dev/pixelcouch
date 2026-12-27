// Draws the pictures of the Windows installer (build/*.bmp): npx electron build/make-installer-art.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const COUCH = (on) => { const c = on ? ['#4c8dff', '#e5484d', '#f5c542', '#3fb950'] : ['#5b5570', '#5b5570', '#5b5570', '#5b5570']; const s = on ? ['#d9c9ff', '#f5f0ff', '#ede4ff'] : ['#8a80a8', '#a39ac0', '#968cb4'];
  return `<g><rect x="33" y="73" width="5" height="6" rx="2" fill="#2a1466"/><rect x="70" y="73" width="5" height="6" rx="2" fill="#2a1466"/><rect x="35" y="31" width="38" height="38" rx="10" fill="${s[0]}"/><rect x="34" y="61" width="40" height="13" rx="5" fill="${s[1]}"/><rect x="27" y="51" width="13" height="24" rx="6.5" fill="${s[2]}"/><rect x="68" y="51" width="13" height="24" rx="6.5" fill="${s[2]}"/><circle cx="54" cy="38.2" r="4.7" fill="${c[0]}"/><circle cx="62.2" cy="46.4" r="4.7" fill="${c[1]}"/><circle cx="54" cy="54.6" r="4.7" fill="${c[2]}"/><circle cx="45.8" cy="46.4" r="4.7" fill="${c[3]}"/></g>`; };
/** Square stars, always in the same places. */
function stars(w, h, n, seed) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let out = '';
  for (let i = 0; i < n; i++) {
    const x = Math.round(rnd() * w);
    const y = Math.round(rnd() * h);
    if (w > 200 ? x < 300 && y < 74 : y > 20 && y < 50) continue; // not over the words
    out += `<rect x="${x}" y="${y}" width="${rnd() > 0.8 ? 2 : 1}" height="${rnd() > 0.8 ? 2 : 1}" fill="#fff" opacity="${(0.2 + rnd() * 0.6).toFixed(2)}"/>`;
  }
  return out;
}
const TV = (x, y, s, on, inside) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M34 2 L46 16 M66 2 L54 16" stroke="#6a5a9c" stroke-width="3" stroke-linecap="round"/><rect x="6" y="14" width="88" height="66" rx="10" fill="#33265f"/><rect x="6" y="14" width="88" height="60" rx="10" fill="#4a3a80"/><rect x="13" y="21" width="62" height="46" rx="7" fill="${on ? '#8f6bff' : '#17122a'}"/>${inside}<circle cx="84" cy="32" r="4" fill="${on ? '#f5c542' : '#2b2150'}"/><circle cx="84" cy="45" r="4" fill="${on ? '#3fb950' : '#2b2150'}"/><rect x="80" y="55" width="8" height="2" fill="#2b2150"/><rect x="80" y="60" width="8" height="2" fill="#2b2150"/><rect x="20" y="80" width="8" height="6" fill="#241a45"/><rect x="72" y="80" width="8" height="6" fill="#241a45"/></g>`;
const PLAY = '<path d="M37 33v22l19-11z" fill="#fff"/>';
const OFF = '<rect x="42" y="43" width="4" height="2" fill="#fff" opacity=".7"/>';
const side = (on) => `<defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="${on ? '#3a1f86' : '#1d1735'}"/><stop offset="1" stop-color="${on ? '#160d33' : '#0e0b1a'}"/></linearGradient><radialGradient id="g"><stop stop-color="#a98bff" stop-opacity=".55"/><stop offset="1" stop-color="#a98bff" stop-opacity="0"/></radialGradient></defs>
<rect width="164" height="314" fill="url(#b)"/>${stars(164, 150, on ? 46 : 60, on ? 77 : 41)}
<text x="82" y="42" text-anchor="middle" font-family="Segoe UI" font-weight="700" font-size="21" fill="#fff">Pixel<tspan fill="${on ? '#b79bff' : '#8a80a8'}">Couch</tspan></text>
${on ? '<circle cx="82" cy="122" r="86" fill="url(#g)"/>' : ''}${TV(33, 74, 0.98, on, on ? PLAY : OFF)}
<rect y="250" width="164" height="64" fill="${on ? '#241352' : '#141024'}"/>${Array.from({ length: 11 }, (_, i) => `<rect x="${i * 16 - (i % 2) * 0}" y="${250 + (i % 2) * 8}" width="8" height="8" fill="${on ? '#2f1b69' : '#1b1630'}"/>`).join('')}
${on ? '<path d="M52 160 L112 160 L150 250 L14 250z" fill="#a98bff" opacity=".10"/>' : '<text x="124" y="196" font-family="Consolas" font-weight="700" font-size="13" fill="#8a80a8">z</text><text x="134" y="182" font-family="Consolas" font-weight="700" font-size="17" fill="#8a80a8">z</text>'}
<ellipse cx="82" cy="286" rx="58" ry="7" fill="#000" opacity=".35"/><g transform="translate(-26.500 126) scale(2.01)">${COUCH(on)}</g>`;
const splash = (es) => `<defs><linearGradient id="b" x2="1" y2="1"><stop stop-color="#3a1f86"/><stop offset="1" stop-color="#160d33"/></linearGradient><radialGradient id="g"><stop stop-color="#a98bff" stop-opacity=".5"/><stop offset="1" stop-color="#a98bff" stop-opacity="0"/></radialGradient></defs>
<rect width="460" height="250" fill="url(#b)"/>${stars(460, 130, 90, 77)}<rect y="196" width="460" height="54" fill="#241352"/>${Array.from({ length: 58 }, (_, i) => (i % 2 ? '' : `<rect x="${i * 8}" y="196" width="8" height="8" fill="#2f1b69"/><rect x="${i * 8 + 8}" y="204" width="8" height="8" fill="#2f1b69"/>`)).join('')}
<circle cx="350" cy="116" r="110" fill="url(#g)"/>${TV(284, 72, 1.42, true, PLAY)}<ellipse cx="92" cy="204" rx="58" ry="7" fill="#000" opacity=".35"/><g transform="translate(-5.200 58) scale(1.8)">${COUCH(true)}</g>
<text x="24" y="42" font-family="Segoe UI" font-weight="700" font-size="21" fill="#fff">${es ? 'Actualizando PixelCouch' : 'Updating PixelCouch'}</text><text x="24" y="64" font-family="Segoe UI" font-size="13.500" fill="#cbbcf5">${es ? 'Se abre solo en unos segundos.' : 'It opens by itself in a few seconds.'}</text>`;
const PICS = {
  'installerSidebar.bmp': [164, 314, side(true)],
  'uninstallerSidebar.bmp': [164, 314, side(false)],
  'installerHeader.bmp': [150, 57, `<rect width="150" height="57" fill="#15111f"/><g transform="translate(75 -17) scale(.84)">${COUCH(true)}</g>`],
  'updating-es.bmp': [460, 250, splash(true)],
  'updating-en.bmp': [460, 250, splash(false)],
};
/** 24-bit BMP, the only kind the installer reads. */
function bmp(bgra, w, h) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const out = Buffer.alloc(54 + row * h);
  out.write('BM'); out.writeUInt32LE(out.length, 2); out.writeUInt32LE(54, 10); out.writeUInt32LE(40, 14); out.writeInt32LE(w, 18); out.writeInt32LE(h, 22); out.writeUInt16LE(1, 26); out.writeUInt16LE(24, 28); out.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bgra.copy(out, 54 + (h - 1 - y) * row + x * 3, (y * w + x) * 4, (y * w + x) * 4 + 3);
  return out;
}
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  for (const [name, [w, h, svg]] of Object.entries(PICS)) {
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, frame: false, show: false, webPreferences: { offscreen: true } });
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<body style="margin:0;overflow:hidden"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="display:block">${svg}</svg>`)}`);
    await new Promise((r) => setTimeout(r, 350));
    const img = (await win.webContents.capturePage({ x: 0, y: 0, width: w, height: h })).resize({ width: w, height: h });
    fs.writeFileSync(path.join(__dirname, name), bmp(img.toBitmap(), w, h));
    if (process.env.PNG) fs.writeFileSync(path.join(process.env.PNG, `${name}.png`), img.toPNG());
    win.destroy();
  }
  app.quit();
});
app.on('window-all-closed', () => {});
