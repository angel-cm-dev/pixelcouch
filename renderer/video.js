// Picture profiles. Runs inside the player frame, next to the Snes9x core.
// "mejora" (Enhanced) is automatic: it starts at the best quality and steps down if the PC cannot keep up.
window.pixelVideo = (() => {
  'use strict';

  // Last step of Enhanced: sharpens edges without halos, and adds a little contrast and color.
  const ENHANCE = `
#if defined(VERTEX)
#if __VERSION__ >= 130
#define COMPAT_VARYING out
#define COMPAT_ATTRIBUTE in
#else
#define COMPAT_VARYING varying
#define COMPAT_ATTRIBUTE attribute
#endif
COMPAT_ATTRIBUTE vec4 VertexCoord;
COMPAT_ATTRIBUTE vec4 TexCoord;
COMPAT_VARYING vec4 TEX0;
uniform mat4 MVPMatrix;
void main()
{
   gl_Position = MVPMatrix * VertexCoord;
   TEX0.xy = TexCoord.xy;
}
#elif defined(FRAGMENT)
#ifdef GL_ES
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#define COMPAT_PRECISION highp
#else
precision mediump float;
#define COMPAT_PRECISION mediump
#endif
#else
#define COMPAT_PRECISION
#endif
#if __VERSION__ >= 130
#define COMPAT_VARYING in
#define COMPAT_TEXTURE texture
out vec4 FragColor;
#else
#define COMPAT_VARYING varying
#define COMPAT_TEXTURE texture2D
#define FragColor gl_FragColor
#endif
uniform COMPAT_PRECISION vec2 TextureSize;
uniform sampler2D Texture;
COMPAT_VARYING vec4 TEX0;
void main()
{
   vec2 px = 1.0 / TextureSize;
   vec3 c = COMPAT_TEXTURE(Texture, TEX0.xy).rgb;
   vec3 n = COMPAT_TEXTURE(Texture, TEX0.xy - vec2(0.0, px.y)).rgb;
   vec3 s = COMPAT_TEXTURE(Texture, TEX0.xy + vec2(0.0, px.y)).rgb;
   vec3 w = COMPAT_TEXTURE(Texture, TEX0.xy - vec2(px.x, 0.0)).rgb;
   vec3 e = COMPAT_TEXTURE(Texture, TEX0.xy + vec2(px.x, 0.0)).rgb;
   vec3 lo = min(c, min(min(n, s), min(w, e)));
   vec3 hi = max(c, max(max(n, s), max(w, e)));
   vec3 sharp = clamp(c + (c - (n + s + w + e) * 0.25) * 0.7, lo, hi);
   vec3 curve = sharp * sharp * (3.0 - 2.0 * sharp);
   vec3 col = mix(sharp, curve, 0.12);
   float luma = dot(col, vec3(0.299, 0.587, 0.114));
   float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
   col = mix(vec3(luma), col, 1.0 + 0.16 * (1.0 - sat));
   FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
#endif
`;

  // Profile -> shader. Enhanced has several, from best to lightest.
  const LEVELS = ['pc-enhance', 'sabr', 'bicubic'];
  const SHADERS = { original: 'disabled', antiguo: 'crt-lottes', curva: 'crt-geom.glslp', suave: 'bicubic' };

  let emu = null;
  let profile = 'original';
  let level = 0;
  let held = false;
  let onChange = () => {};

  function attach(emulator, changed) {
    emu = emulator;
    onChange = changed;
    const sabr = emu.config.shaders?.sabr;
    if (!sabr) return;
    emu.config.shaders['pc-enhance'] = {
      shader: {
        type: 'text',
        value: 'shaders = 2\n\nshader0 = sabr-v3.0.glsl\nfilter_linear0 = false\nscale_type0 = source\nscale0 = 4.0\n\nshader1 = pc-enhance.glsl\nfilter_linear1 = true\n',
      },
      resources: [...sabr.resources, { name: 'pc-enhance.glsl', type: 'text', value: ENHANCE }],
    };
  }

  function use(shader) {
    emu.enableShader('disabled'); // the core only reloads a shader after switching it off
    if (shader !== 'disabled') emu.enableShader(shader);
    onChange({ profile, shader, level });
  }

  function apply(name) {
    profile = name === 'mejora' || SHADERS[name] ? name : 'original';
    level = 0;
    restart();
    use(profile === 'mejora' ? LEVELS[0] : SHADERS[profile]);
  }

  // ---- Speed watch (Enhanced only) ----
  // Looks at 3 seconds of frames at a time. Two slow windows in a row lower the quality one step.
  let times = [];
  let slow = 0;
  let last = 0;
  let skipUntil = 0;

  function restart() {
    times = [];
    slow = 0;
    last = 0;
    skipUntil = performance.now() + 3000; // loading a shader is slow by itself
  }

  function isSlow(list) {
    const sorted = [...list].sort((a, b) => a - b);
    const refresh = sorted[Math.floor(sorted.length / 8)]; // usual time between screen updates
    const total = list.reduce((a, b) => a + b, 0);
    const dropped = list.filter((ms) => ms > refresh * 1.6).length / list.length;
    return (list.length * 1000) / total < 40 || dropped > 0.15;
  }

  function tick(now) {
    requestAnimationFrame(tick);
    const busy = held || document.hidden || !emu || emu.paused || profile !== 'mejora' || level >= LEVELS.length - 1;
    if (busy || now < skipUntil) { last = 0; times = []; return; }
    if (last) times.push(now - last);
    last = now;
    if (times.reduce((a, b) => a + b, 0) < 3000) return;
    slow = isSlow(times) ? slow + 1 : 0;
    times = [];
    if (slow < 2) return;
    level++;
    restart();
    use(LEVELS[level]);
  }
  requestAnimationFrame(tick);

  return {
    attach,
    apply,
    // Fast-forward and rewind change the speed on purpose: do not judge it meanwhile.
    hold(on) { held = on; if (!on) restart(); },
    get status() { return { profile, level, shader: profile === 'mejora' ? LEVELS[level] : SHADERS[profile] }; },
  };
})();
