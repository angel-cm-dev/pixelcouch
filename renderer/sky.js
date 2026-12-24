// The living background: light in the color of the selected game and the particles of the theme.
// The same picture is used beside the game, on the empty sides.
window.makeSky = (() => {
  'use strict';
  const STYLES = { galaxia: 0, arcade: 1, portatil: 2, neon: 3, consola: 4, medianoche: 5 };
  const VS = `#version 300 es
out highp vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  const HEAD = `#version 300 es
precision highp float;
in highp vec2 uv;
out mediump vec4 o;
uniform highp vec2 outSize;
uniform mediump vec3 tint;
uniform mediump vec3 base;

uniform highp float time;
uniform int style;
uniform mediump vec3 starColor;
highp float hash(highp vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
mediump vec4 specks(highp vec2 p, highp float cell, highp float speed, mediump float amount) {
  highp vec2 q = vec2(p.x, p.y + time * speed);
  highp vec2 c = floor(q / cell);
  highp float h = hash(c + cell);
  if (h > amount) return vec4(0.0);
  highp vec2 at = vec2(hash(c + 7.1), hash(c + 3.7)) * (cell - 2.0);
  highp vec2 d = floor(q - c * cell - at);
  highp float s = h < amount * 0.25 ? 2.0 : 1.0;
  mediump float on = d.x >= 0.0 && d.y >= 0.0 && d.x < s && d.y < s ? 1.0 : 0.0;
  return vec4(starColor, on * (0.45 + 0.4 * sin(time * (1.0 + h * 9.0) + h * 40.0)));
}
mediump vec4 particles(highp vec2 p, highp vec2 n) {
  if (style == 1) { // horizon grid
    highp float y = (n.y - 0.62) / 0.38;
    if (y > 0.0) {
      highp float z = 1.0 / (y + 0.06);
      highp float gz = abs(fract(z * 1.4 + time * 0.5) - 0.5), gx = abs(fract((n.x - 0.5) * z * 7.0) - 0.5);
      mediump float l = max(smoothstep(0.44, 0.5, gz), smoothstep(0.45, 0.5, gx));
      return vec4(starColor, l * min(1.0, y * 1.8) * 0.55);
    }
    return specks(p, 15.0, 0.7, 0.35);
  }
  if (style == 2) { // falling blocks
    highp vec2 c = floor(p / 5.0);
    highp float h = hash(vec2(c.x, 4.0));
    highp float q = c.y - floor(time * (1.0 + h * 2.0));
    highp float k = hash(vec2(c.x, q));
    highp vec2 f = fract(p / 5.0);
    mediump float on = k > 0.93 && f.x > 0.14 && f.y > 0.14 ? 1.0 : 0.0;
    return vec4(starColor, on * (0.10 + 0.32 * hash(vec2(q, c.x))));
  }
  if (style == 3) { // neon rain
    highp float cx = floor(p.x / 3.0), h = hash(vec2(cx, 9.0));
    if (h > 0.4) return specks(p, 22.0, 1.2, 0.25);
    highp float y = fract((p.y - time * (26.0 + 50.0 * h)) / 120.0 + h * 7.0);
    mediump float tail = smoothstep(0.80, 1.0, y);
    mediump float on = fract(p.x / 3.0) < 0.34 ? 1.0 : 0.0;
    return vec4(starColor, on * tail * tail * 0.75);
  }
  if (style == 4) { // floating buttons
    highp vec2 q = vec2(p.x, p.y + time * 2.2);
    highp vec2 c = floor(q / 24.0);
    highp float h = hash(c);
    if (h > 0.5) return vec4(0.0);
    highp vec2 at = vec2(hash(c + 2.3), hash(c + 5.9)) * 10.0 + 7.0;
    at.x += sin(time * 0.6 + h * 20.0) * 1.5;
    highp float d = length(q - c * 24.0 - at), r = 2.0 + h * 5.0;
    mediump vec3 k = h < 0.125 ? vec3(0.90, 0.28, 0.30) : h < 0.25 ? vec3(0.96, 0.77, 0.26) : h < 0.375 ? vec3(0.25, 0.73, 0.31) : vec3(0.30, 0.55, 1.0);
    return vec4(k, smoothstep(r, r - 0.8, d) * 0.5);
  }
  if (style == 5) { mediump vec4 q = specks(p, 26.0, 0.5, 0.3); q.a *= 0.45; return q; }
  mediump vec4 far = specks(p, 11.0, 1.1, 0.4), near = specks(p, 19.0, 2.6, 0.4);
  far.a *= 0.55;
  return near.a > far.a ? near : far;
}
`;
  const SKY = `${HEAD}
uniform mediump vec3 low;
uniform mediump float light;
void main() {
  highp float wide = outSize.x / outSize.y, m = max(wide, 1.0);
  mediump float a = clamp(1.0 - length(vec2(uv.x - 0.78, uv.y - 0.08) * vec2(wide, 1.0)) / (m * 0.66), 0.0, 1.0);
  mediump float b = clamp(1.0 - length(vec2(uv.x - 0.06, uv.y - 1.04) * vec2(wide, 1.0)) / (m * 0.5), 0.0, 1.0);
  a *= a * (0.94 + 0.06 * sin(time * 0.5));
  mediump vec3 c = mix(base, tint, a * mix(0.62, 0.42, light));
  c = mix(c, low, b * b * mix(0.42, 0.35, light));
  mediump vec4 s = particles(vec2(uv.x * wide, uv.y) * 120.0, uv);
  c = mix(c, s.rgb, s.a * mix(0.85, 0.5, light));
  c += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  o = vec4(c, 1.0);
}`;
  const SIDES = `${HEAD}
uniform highp vec2 edge;
uniform mediump float tall; // 1: the bands are above and below
void main() {
  highp float at = mix(uv.x, uv.y, tall), across = mix(uv.y, uv.x, tall);
  if (at > edge.x && at < edge.y) { o = vec4(0.0); return; }
  highp float d = (at < 0.5 ? edge.x - at : at - edge.y) / max(edge.x, 0.001);
  mediump float k = 1.0 - clamp(d, 0.0, 1.0);
  mediump vec3 c = base + tint * (0.05 + 0.36 * k * k * (1.0 - 0.45 * abs(across * 2.0 - 1.0)));
  mediump vec4 q = particles(vec2(uv.x * outSize.x / outSize.y, uv.y) * 120.0, uv);
  o = vec4(mix(c, q.rgb, q.a * 0.8), 1.0);
}`;

  /** kind: "sky" or "sides". Returns null when the PC has no WebGL 2. */
  return function makeSky(canvas, kind) {
    const gl = canvas.getContext('webgl2', { alpha: kind === 'sides', antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('background', gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, kind === 'sky' ? SKY : SIDES));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const u = {};
    for (const n of ['outSize', 'tint', 'base', 'low', 'light', 'edge', 'tall', 'time', 'style', 'starColor']) u[n] = gl.getUniformLocation(prog, n);
    gl.bindVertexArray(gl.createVertexArray());

    let running = false;
    let last = 0;
    let target = null;
    let now = null;
    let edge = [0, 1];
    let tall = 0;
    const hex = (v) => {
      const s = v.trim().replace('#', '');
      const f = s.length === 3 ? [...s].map((c) => c + c).join('') : s;
      return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255);
    };
    function draw(t) {
      const css = getComputedStyle(document.documentElement);
      const theme = document.documentElement.dataset.theme;
      const light = theme === 'consola';
      const scale = kind === 'sky' ? 0.5 : Math.min(1, 300 / Math.max(1, canvas.clientHeight)); // soft light needs few pixels
      const w = Math.max(2, Math.round(canvas.clientWidth * scale));
      const h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      const want = target || hex(css.getPropertyValue(theme === 'medianoche' ? '--blob-a' : '--accent'));
      now = now && !still ? now.map((v, i) => v + (want[i] - v) * 0.07) : want;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.outSize, w, h);
      gl.uniform3fv(u.tint, now);
      gl.uniform3fv(u.base, kind === 'sides' && light ? [0.11, 0.094, 0.19] : hex(css.getPropertyValue('--bg')));
      gl.uniform3fv(u.low, hex(css.getPropertyValue('--blob-b')));
      gl.uniform3fv(u.starColor, css.getPropertyValue('--star').split(',').map((v) => parseFloat(v) / 255));
      gl.uniform1f(u.light, light ? 1 : 0);
      gl.uniform2fv(u.edge, edge);
      gl.uniform1f(u.tall, tall);
      gl.uniform1f(u.time, still ? 20 : (t / 1000) % 3600);
      gl.uniform1i(u.style, STYLES[theme] ?? 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function loop(t) {
      if (!running) return;
      requestAnimationFrame(loop);
      if (t - last < 30 || document.hidden) return; // about 30 times a second
      last = t;
      draw(t);
    }
    return {
      run(on) {
        if (on === running) return;
        running = on;
        if (on && still) { draw(0); running = false; } else if (on) requestAnimationFrame(loop);
      },
      tint(rgb) { target = rgb; if (still) draw(0); },
      edges(a, b, vertical) { edge = [a, b]; tall = vertical ? 1 : 0; },
      refresh() { if (still) draw(0); },
    };
  };
})();
