// Reads and checks the achievement rules of RetroAchievements, in the same order as their own library (rcheevos).
// No UI here, so it can be tested with "npm test".
(function (root) {
  'use strict';
  const SIZES = { M: [1, 0, 1], N: [1, 1, 1], O: [1, 2, 1], P: [1, 3, 1], Q: [1, 4, 1], R: [1, 5, 1], S: [1, 6, 1], T: [1, 7, 1], L: [1, 0, 15], U: [1, 4, 15], H: [1, 0, 255], ' ': [2], W: [3], X: [4], I: [-2], J: [-3], G: [-4], K: ['bits'] };
  const OPS = ['!=', '<=', '>=', '==', '=', '<', '>', '*', '/', '&', '^', '%', '+', '-'];
  const COMPARE = new Set(['=', '!=', '<', '<=', '>', '>=']);
  const MODIFY = new Set(['I', 'A', 'B', 'K']);
  const CHAIN = new Set(['C', 'D', 'N', 'O', 'Z']);

  function parseOperand(s) {
    let m = s.match(/^([dpb~])?0x([MNOPQRSTLUHWXIJGK ]?)([0-9a-f]+)/i);
    if (m) {
      const size = SIZES[(m[2] || ' ').toUpperCase()];
      return [{ kind: 'mem', how: (m[1] || '').toLowerCase(), size, address: parseInt(m[3], 16) >>> 0, value: 0, last: 0, prior: 0 }, s.slice(m[0].length)];
    }
    m = s.match(/^\{recall\}/i);
    if (m) return [{ kind: 'recall' }, s.slice(m[0].length)];
    m = s.match(/^h([0-9a-f]+)/i);
    if (m) return [{ kind: 'const', value: Math.min(parseInt(m[1], 16), 0xffffffff) }, s.slice(m[0].length)];
    m = s.match(/^f([+-]?\d+\.\d+)/i);
    if (m) return [{ kind: 'const', value: Number(m[1]), float: true }, s.slice(m[0].length)];
    m = s.match(/^[vf]?([+-]?)(\d+)/i);
    if (m) return [{ kind: 'const', value: m[1] === '-' ? (-Math.min(Number(m[2]), 0x7fffffff)) >>> 0 : Math.min(Number(m[2]), 0xffffffff) }, s.slice(m[0].length)];
    throw new Error(`operand: ${s.slice(0, 20)}`);
  }
  function parseCondition(text) {
    let s = text;
    const f = s.match(/^([a-z]):/i);
    const c = { flag: '', target: 0, hits: 0, op: '', b: { kind: 'const', value: 1 } };
    if (f) { c.flag = f[1].toUpperCase(); s = s.slice(2); }
    if (c.flag === 'G') c.flag = 'M';
    if (!'PRABCDNOMQITKZ'.includes(c.flag)) throw new Error(`flag ${c.flag}`);
    [c.a, s] = parseOperand(s);
    const op = OPS.find((o) => s.startsWith(o));
    if (!op) { if (s || !MODIFY.has(c.flag)) throw new Error(`operator: ${text}`); return c; }
    c.op = op === '==' ? '=' : op;
    [c.b, s] = parseOperand(s.slice(op.length));
    const h = s.match(/^(?:\.(\d+)\.|\((\d+)\))$/);
    if (h) c.target = Number(h[1] || h[2]); else if (s) throw new Error(`end: ${text}`);
    if (MODIFY.has(c.flag)) { c.target = 0; if (COMPARE.has(c.op)) c.op = ''; } // old rules kept a comparison here
    return c;
  }
  // The library checks pauses first, then resets, hit counts, measured ones and the rest.
  const classOf = (c) => (c.flag === 'P' ? 0 : c.flag === 'R' ? 1 : c.flag === 'M' || c.flag === 'Q' ? 3 : c.target ? 2 : 4);
  function parseGroup(text) {
    const group = { all: [], sets: [[], [], [], [], []] };
    if (!text) return group;
    let chain = [];
    let before = []; // everything that leads to the next complete condition
    for (const part of text.split('_')) {
      const c = parseCondition(part);
      group.all.push(c);
      before.push(c);
      if (MODIFY.has(c.flag)) continue;
      chain.push(c);
      if (CHAIN.has(c.flag)) continue;
      if (c.flag === 'P') for (const b of before) b.inPause = true;
      before = [];
      group.sets[classOf(c)].push(...chain);
      chain = [];
    }
    group.sets[4].push(...chain);
    return group;
  }

  function read(peek, size, address) {
    const [n, shift, mask] = size;
    if (n === 1) return (peek(address) >> shift) & mask;
    if (n === 'bits') { let v = peek(address); let k = 0; for (; v; v >>= 1) k += v & 1; return k; }
    let v = 0;
    const len = Math.abs(n);
    for (let i = 0; i < len; i++) v += peek((address + (n > 0 ? i : len - 1 - i)) >>> 0) * 2 ** (8 * i);
    return v;
  }
  function calc(a, op, b, float) {
    let v;
    switch (op) {
      case '*': v = float ? a * b : Number((BigInt(Math.trunc(a)) * BigInt(Math.trunc(b))) & 0xffffffffn); break;
      case '/': v = b === 0 ? 0 : float ? a / b : Math.floor(a / b); break;
      case '%': v = b === 0 ? 0 : a % b; break;
      case '&': v = (a & b) >>> 0; break;
      case '^': v = (a ^ b) >>> 0; break;
      case '+': v = a + b; break;
      case '-': v = a - b; break;
      default: return a;
    }
    return float ? v : v >>> 0;
  }
  const compare = (a, op, b) => (op === '=' ? a === b : op === '!=' ? a !== b : op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : op === '>=' ? a >= b : true);

  /** Addresses after the main memory (the battery save) cannot be read here. */
  const readable = (t) => t.groups.every((g) => g.all.every((c) => [c.a, c.b].every((o) => o.kind !== 'mem' || o.address < 0x20000)));

  class Trigger {
    constructor(text) {
      this.groups = String(text).split('S').map(parseGroup); // the first one is the core, the others are options
      this.waiting = true;
      this.done = false;
      this.hadHits = false;
      this.measured = 0;
      const m = this.groups.flatMap((g) => g.all).find((c) => c.flag === 'M');
      this.goal = m ? m.target || (m.b.kind === 'const' ? m.b.value : 0) : 0;
    }
    /** Starts again, for example after loading a save. */
    reset() { this.clear(); this.waiting = true; this.measured = 0; }
    clear() { for (const g of this.groups) for (const c of g.all) c.hits = 0; }

    /** Every value is read each frame, also in groups that are paused, so the previous values are right. */
    look(peek) {
      for (const g of this.groups) {
        let base = null; // address added to the next condition
        let sum = null;
        let recall = null; // pauses are checked first, so they only remember what was noted for a pause
        let pauseRecall = null;
        let inPause = false;
        const get = (o) => {
          if (o.kind === 'const') return o.value;
          if (o.kind === 'recall') return (inPause ? pauseRecall : recall ?? pauseRecall) ?? 0;
          const now = read(peek, o.size, base === null ? o.address : (o.address + base) >>> 0);
          const last = o.value;
          if (now !== o.value) { o.prior = o.value; o.value = now; }
          if (o.how === 'd') return last;
          if (o.how === 'p') return o.prior;
          if (o.how === 'b') { let v = 0; let m = 1; for (let x = now; x; x = Math.floor(x / 16)) { v += (x % 16) * m; m *= 10; } return v; }
          if (o.how === '~') { const [n, , mask] = o.size; const full = n === 1 ? mask : n === 'bits' ? 255 : 2 ** (8 * Math.abs(n)) - 1; return full - now; }
          return now;
        };
        for (const c of g.all) {
          inPause = !!c.inPause;
          let a = get(c.a);
          const b = get(c.b);
          const float = !!(c.a.float || c.b.float);
          if (c.flag === 'I') { base = calc(a, c.op, b, false); continue; }
          base = null;
          if (MODIFY.has(c.flag)) {
            a = calc(a, c.op, b, float);
            if (c.flag === 'K') { const v = sum === null ? a : calc(sum, '+', a, float); if (inPause) pauseRecall = v; else recall = v; sum = null; }
            else sum = calc(sum === null ? 0 : sum, c.flag === 'A' ? '+' : '-', a, float || !Number.isInteger(sum ?? 0));
            continue;
          }
          c.left = sum === null ? a : calc(sum, '+', a, float || !Number.isInteger(sum));
          c.right = b;
          sum = null;
        }
      }
    }

    test(group, st) {
      Object.assign(st, { ok: true, paused: false, addHits: 0, and: true, or: false, resetNext: false, measure: null, canMeasure: true });
      const base = (c) => { // hits of this condition, without the added ones
        let v = compare(c.left, c.op, c.right);
        if (st.resetNext) { c.hits = 0; v = false; } else {
          v = (v && st.and) || st.or;
          if (v || c.hits > 0) st.hasHits = true;
          if (v) {
            if (!c.target) c.hits++;
            else if (c.hits < c.target) { c.hits++; v = c.hits === c.target; }
          } else if (c.hits > 0) v = c.hits === c.target;
        }
        st.and = true;
        st.or = false;
        return v;
      };
      const full = (c) => {
        let v = base(c);
        if (st.addHits !== 0 && c.target) { v = Math.max(0, c.hits + st.addHits) >= c.target; st.addHits = 0; }
        st.resetNext = false;
        return v;
      };
      const run = (list, stopEarly) => {
        for (const c of list) {
          let stop = false;
          switch (c.flag) {
            case 'P': if (full(c)) { st.paused = true; st.ok = false; stop = true; } else if (!c.target) c.hits = 0; break;
            case 'R': if (full(c)) { st.ok = false; st.wasReset = true; stop = true; } break;
            case 'C': base(c); st.addHits += c.hits; st.resetNext = false; break;
            case 'D': base(c); st.addHits -= c.hits; st.resetNext = false; break;
            case 'Z': st.resetNext = base(c); break;
            case 'N': st.and = base(c); break;
            case 'O': st.or = base(c); break;
            case 'Q': if (!full(c)) { st.ok = false; st.canMeasure = false; } break;
            case 'M':
              if (c.target) {
                base(c);
                const total = Math.max(0, c.hits + st.addHits);
                st.addHits = 0;
                st.resetNext = false;
                if (total < c.target) st.ok = false;
                st.measure = { value: total, hits: true };
              } else { if (!full(c)) st.ok = false; st.measure = { value: c.left, hits: false }; }
              break;
            default: if (!full(c)) st.ok = false;
          }
          if (stop && stopEarly) return;
        }
      };
      const [pause, reset, hits, measured, rest] = group.sets;
      if (pause.length) { run(pause, true); if (st.paused) return false; }
      run(reset, false);
      if (!st.wasReset) run(hits, false);
      if (st.wasReset) for (const c of measured) c.hits = 0;
      run(measured, false);
      if (st.measure && (!st.canMeasure || (st.measure.hits && st.wasReset))) st.measure.value = 0;
      if (st.ok || !st.wasReset) run(rest, false);
      return st.ok;
    }

    /** One frame of the game. Returns true the moment the achievement is won. */
    frame(peek) {
      if (this.done) return false;
      this.look(peek);
      const st = { wasReset: false };
      let ok = this.test(this.groups[0], st);
      let paused = st.paused;
      let measure = st.measure;
      if (this.groups.length > 1) {
        let any = false;
        let allPaused = true;
        for (const g of this.groups.slice(1)) {
          if (this.test(g, st)) any = true;
          if (!st.paused) allPaused = false;
          if (st.measure && (!measure || st.measure.value > measure.value)) measure = st.measure;
        }
        ok = ok && any;
        paused = paused || allPaused;
      }
      if (!paused && measure) this.measured = measure.value;
      if (st.wasReset) { if (measure?.hits) this.measured = 0; this.clear(); if (this.hadHits) this.hadHits = false; else this.waiting = false; return false; }
      this.hadHits = !!st.hasHits;
      if (!ok) { this.waiting = false; return false; }
      if (this.waiting) { this.clear(); return false; } // already true when the game started: it has to become false first
      this.done = true;
      return true;
    }
  }

  /** Where the memory begins inside a saved state, or -1. */
  function ramAt(state) {
    const tag = [0x52, 0x41, 0x4d, 0x3a]; // "RAM:"
    for (let i = 0; i < state.length - 11; i++) {
      if (tag.every((b, k) => state[i + k] === b) && parseInt(String.fromCharCode(...state.subarray(i + 4, i + 10)), 10) === 131072) return i + 11;
    }
    return -1;
  }
  const lastByte = (state) => state[ramAt(state) + 131071];

  /**
   * Where the memory of the console may be inside the core: a saved state holds a copy to compare with.
   * There can be more than one place, because the core also keeps old states (from..to is the one given).
   */
  function findRam(heap, state, from, to) {
    const found = [];
    const at = ramAt(state);
    if (at < 0 || at + 131072 > state.length) return found;
    const ram = state.subarray(at, at + 131072);
    // A rare piece of eight bytes to look for.
    let best = -1;
    let most = 4;
    for (let i = 0; i < ram.length - 8; i += 8) { const k = new Set(ram.subarray(i, i + 8)).size; if (k > most) { most = k; best = i; if (k === 8) break; } }
    if (best < 0) return found;
    for (let i = heap.indexOf(ram[best]); i >= 0; i = heap.indexOf(ram[best], i + 1)) {
      const start = i - best;
      if (start < 0 || start + 131072 > heap.length || (start >= from - 131072 && start < to)) continue;
      let k = 1;
      while (k < 8 && heap[i + k] === ram[best + k]) k++;
      if (k < 8) continue;
      let same = true;
      for (let j = 0; j < 131072; j++) if (heap[start + j] !== ram[j]) { same = false; break; }
      if (same) found.push(start);
    }
    return found;
  }

  const api = { Trigger, findRam, readable, lastByte };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.cheevos = api;
})(typeof window !== 'undefined' ? window : globalThis);
