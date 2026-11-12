// Copies into vendor/ only the Snes9x WebAssembly core and EmulatorJS files PixelCouch uses,
// so the app does not ship node_modules (~300 MB of unused tooling).
// Runs automatically after "npm install" (postinstall).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const nm = path.join(root, 'node_modules', '@emulatorjs');
const out = path.join(root, 'vendor');

const copies = [
  ['emulatorjs/data/loader.js', 'emulatorjs/data/loader.js'],
  ['emulatorjs/data/emulator.css', 'emulatorjs/data/emulator.css'],
  ['emulatorjs/data/version.json', 'emulatorjs/data/version.json'],
  ['emulatorjs/data/src', 'emulatorjs/data/src'],
  ['emulatorjs/data/compression', 'emulatorjs/data/compression'],
  ['emulatorjs/data/localization/es-ES.json', 'emulatorjs/data/localization/es-ES.json'],
  ['emulatorjs/LICENSE', 'emulatorjs/LICENSE'],
  ['core-snes9x/snes9x-wasm.data', 'core-snes9x/snes9x-wasm.data'],
  ['core-snes9x/snes9x-legacy-wasm.data', 'core-snes9x/snes9x-legacy-wasm.data'],
  ['core-snes9x/reports', 'core-snes9x/reports'],
];

if (!fs.existsSync(nm)) {
  console.error('Missing node_modules/@emulatorjs. Run "npm install" first.');
  process.exit(1);
}
fs.rmSync(out, { recursive: true, force: true });
for (const [from, to] of copies) {
  const src = path.join(nm, from);
  const dst = path.join(out, to);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}
console.log('vendor/ ready');
