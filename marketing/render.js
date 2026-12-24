// Renders the PixelCouch social videos and flyers from promo.html.
// Usage: npx electron marketing/render.js [jobName ...]
// Needs ffmpeg on PATH. Output goes to marketing/out/.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// Real 1:1 pixels. The window size is set with setContentSize() after creation,
// which (unlike the constructor) is allowed to exceed the screen for offscreen windows.
app.commandLine.appendSwitch('force-device-scale-factor', '1');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'out');
const FRAMES = path.join(ROOT, 'frames');
const FPS = 30;
const DURATION = 12;
const PAGE = 'file:///' + path.join(ROOT, 'promo.html').replace(/\\/g, '/');

const SIZES = { story: [1080, 1920], portrait: [1080, 1350], square: [1080, 1080] };
const JOBS = {
  tiktok: { fmt: 'story', variant: 'tiktok', video: 'PixelCouch-TikTok.mp4', poster: 'PixelCouch-TikTok-portada.png', cover: 10.6 },
  shorts: { fmt: 'story', variant: 'shorts', video: 'PixelCouch-YouTube-Short.mp4', poster: 'PixelCouch-YouTube-Short-miniatura.png', cover: 10.6 },
  instagram: { fmt: 'portrait', variant: 'instagram', video: 'PixelCouch-Instagram-4x5.mp4', poster: 'PixelCouch-Instagram-flyer-4x5.png' },
  instagramStory: { fmt: 'story', variant: 'instagram', video: 'PixelCouch-Instagram-Reel-Story.mp4', poster: 'PixelCouch-Instagram-Story-flyer.png' },
  facebook: { fmt: 'square', variant: 'facebook', video: 'PixelCouch-Facebook-1x1.mp4', poster: 'PixelCouch-Facebook-flyer-1x1.png' },
};

async function open(win, query) {
  await win.loadURL(`${PAGE}?${query}`);
  await win.webContents.executeJavaScript('window.ready');
}

let shared = null; // one offscreen window reused for every job
function makeWindow(fmt) {
  const [w, h] = SIZES[fmt];
  if (!shared) {
    shared = new BrowserWindow({ width: w, height: h, useContentSize: true, show: false, frame: false, backgroundColor: '#0d0a1a', webPreferences: { offscreen: true } });
    shared.webContents.setFrameRate(60);
  }
  shared.setContentSize(w, h);
  return shared;
}

// Set the animation time, then wait for the *next* offscreen paint so the frame is never stale.
let stampId = 0;
// Paint once and read the frame stamp (BGRA bitmap, pixel 0,0).
function paintOnce(win) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { win.webContents.off('paint', onPaint); win.webContents.capturePage().then(resolve); }, 1000);
    function onPaint(_e, _dirty, img) { clearTimeout(timer); win.webContents.off('paint', onPaint); resolve(img); }
    win.webContents.on('paint', onPaint);
    win.webContents.invalidate();
  });
}

async function snap(win, t) {
  const id = ++stampId;
  await win.webContents.executeJavaScript(`renderAt(${t}, ${id}); true`);
  for (let attempt = 0; attempt < 60; attempt++) {
    const image = await paintOnce(win);
    const { width, height } = image.getSize();
    if (width && height) {
      const px = image.getBitmap(); // BGRA
      const got = px[2] + px[1] * 256;
      if (px[0] === 77 && got === id % 65536) return image.toPNG();
    }
    await new Promise((r) => setTimeout(r, 16));
  }
  throw new Error(`frame ${t}s never painted`);
}

async function renderJob(name, job) {
  const win = makeWindow(job.fmt);

  // Static flyer
  await open(win, `fmt=${job.fmt}&variant=${job.variant}&mode=poster&render=1`);
  fs.writeFileSync(path.join(OUT, job.poster), await snap(win, 30));
  console.log('✓', job.poster);
  if (process.env.POSTER_ONLY) return;

  // Video frames
  await open(win, `fmt=${job.fmt}&variant=${job.variant}&mode=video&render=1`);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const total = FPS * DURATION;
  for (let i = 0; i < total; i++) {
    fs.writeFileSync(path.join(FRAMES, String(i).padStart(4, '0') + '.png'), await snap(win, i / FPS));
    if (i % 60 === 0) process.stdout.write(`  ${name}: ${Math.round((i / total) * 100)}%\r`);
  }
  if (job.cover) fs.writeFileSync(path.join(OUT, job.poster.replace('.png', '-video.png')), await snap(win, job.cover));

  // Encode H.264 + AAC, optimised for social upload
  const music = path.join(OUT, 'pixelcouch-chiptune.wav');
  const args = ['-y', '-framerate', String(FPS), '-i', path.join(FRAMES, '%04d.png')];
  if (fs.existsSync(music)) args.push('-i', music);
  args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(FPS));
  if (fs.existsSync(music)) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push('-movflags', '+faststart', path.join(OUT, job.video));
  const res = spawnSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (res.status !== 0) throw new Error(res.stderr.toString().slice(-800));
  console.log('✓', job.video, '            ');
}

// PREVIEW=1 only captures a few key frames per job (fast design check).
async function previewJob(name, job) {
  const win = makeWindow(job.fmt);
  await open(win, `fmt=${job.fmt}&variant=${job.variant}&mode=video&render=1`);
  for (const t of [1.3, 2.9, 6.9, 8.9, 11.5]) fs.writeFileSync(path.join(OUT, `preview-${name}-${t}.png`), await snap(win, t));
  await open(win, `fmt=${job.fmt}&variant=${job.variant}&mode=poster&render=1`);
  fs.writeFileSync(path.join(OUT, `preview-${name}-poster.png`), await snap(win, 30));
  console.log('✓ preview', name);
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const wanted = process.argv.slice(2).filter((a) => JOBS[a]);
  if (process.env.PREVIEW) {
    for (const name of wanted.length ? wanted : Object.keys(JOBS)) await previewJob(name, JOBS[name]);
    return app.quit();
  }
  try {
    for (const name of wanted.length ? wanted : Object.keys(JOBS)) await renderJob(name, JOBS[name]);
  } catch (err) {
    console.error('ERROR', err.message);
  }
  fs.rmSync(FRAMES, { recursive: true, force: true });
  app.quit();
});
