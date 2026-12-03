// Cheat codes: validation and importing. No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';

  // Accepts Game Genie (DD62-6D07) and Pro Action Replay (7E001905, 7E0019:05, 7E0019=05).
  // Several codes can be joined with "+" or spaces. Returns the clean code, or '' if any part is wrong.
  function normalizeCode(text) {
    const parts = String(text || '').toUpperCase().split(/[+\s,;]+/).filter(Boolean);
    if (!parts.length) return '';
    const codes = parts.map((part) => {
      if (/^[0-9A-F]{4}-[0-9A-F]{4}$/.test(part)) return part;
      const par = part.match(/^([0-9A-F]{6})[:=]?([0-9A-F]{2})$/);
      return par ? par[1] + par[2] : '';
    });
    return codes.every(Boolean) ? codes.join('+') : '';
  }

  // Keeps only valid, non-repeated cheats. Also used on the saved file, which could be damaged.
  function clean(list) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(list) ? list : []) {
      const code = normalizeCode(item?.code);
      if (!code || seen.has(code)) continue;
      seen.add(code);
      out.push({ name: String(item.name || '').trim().slice(0, 80) || code, code, on: item.on === true });
    }
    return out.slice(0, 200);
  }

  // Reads RetroArch .cht files, or plain text with one "Name = code" per line.
  function parseFile(text) {
    const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
    const byIndex = new Map();
    for (const line of lines) {
      const m = line.match(/^\s*cheat(\d+)_(desc|code)\s*=\s*"?(.*?)"?\s*$/i);
      if (!m) continue;
      const item = byIndex.get(m[1]) || {};
      item[m[2].toLowerCase()] = m[3];
      byIndex.set(m[1], item);
    }
    if (byIndex.size) return clean([...byIndex.values()].map((c) => ({ name: c.desc, code: c.code })));
    return clean(lines.filter((l) => l.indexOf('=') > 0).map((l) => {
      const cut = l.indexOf('=');
      return { name: l.slice(0, cut), code: l.slice(cut + 1) };
    }));
  }

  const api = { normalizeCode, parseFile, clean };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.cheats = api;
})(typeof window !== 'undefined' ? window : globalThis);
