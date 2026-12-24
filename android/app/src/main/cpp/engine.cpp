// PixelCouch engine for Android: runs the Snes9x core, plays its sound and draws it with light GPU filters.
#include <jni.h>
#include <GLES3/gl3.h>
#define EGL_EGLEXT_PROTOTYPES
#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <aaudio/AAudio.h>
#include <android/log.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdarg>
#include <cstring>
#include <deque>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#include "libretro.h"

#define LOG(...) __android_log_print(ANDROID_LOG_INFO, "PixelCouch", __VA_ARGS__)

static double nowMs() {
    return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

// ---------------------------------------------------------------- Sound
// The core makes samples on the drawing thread; AAudio takes them from this ring on its own thread.
// The speed of the sound is nudged (under 0.5 %) to keep the ring half full, so there are no clicks and no waiting.
namespace audio {
constexpr int SIZE = 1 << 14; // frames, power of two
static int16_t ring[SIZE * 2];
static std::atomic<uint32_t> head{0}, tail{0};
static AAudioStream *stream = nullptr;
static std::mutex streamLock;
static std::atomic<int> outRate{48000};
static std::atomic<int> underruns{0};
static std::atomic<bool> primed{false}, wanted{false};
static int target = 2400;
static double coreRate = 32040;
static double pos = 0;
static float hist[4][2];
static float fadeL = 0, fadeR = 0;

static aaudio_data_callback_result_t onData(AAudioStream *, void *, void *out, int32_t frames) {
    auto *o = (int16_t *)out;
    uint32_t t = tail.load(std::memory_order_relaxed), h = head.load(std::memory_order_acquire);
    uint32_t have = h - t;
    if (!primed.load()) {
        if ((int)have < target) { memset(o, 0, frames * 4); return AAUDIO_CALLBACK_RESULT_CONTINUE; }
        primed = true;
    }
    int n = std::min<uint32_t>(have, frames);
    for (int i = 0; i < n; i++) {
        uint32_t k = (t + i) & (SIZE - 1);
        o[i * 2] = ring[k * 2];
        o[i * 2 + 1] = ring[k * 2 + 1];
    }
    if (n) { fadeL = o[n * 2 - 2]; fadeR = o[n * 2 - 1]; }
    for (int i = n; i < frames; i++) { // out of samples: fade out softly instead of clicking
        fadeL *= 0.98f; fadeR *= 0.98f;
        o[i * 2] = (int16_t)fadeL; o[i * 2 + 1] = (int16_t)fadeR;
    }
    if (n < frames) { underruns++; primed = false; }
    tail.store(t + n, std::memory_order_release);
    return AAUDIO_CALLBACK_RESULT_CONTINUE;
}

static void open();
static void close() {
    std::lock_guard<std::mutex> l(streamLock);
    if (!stream) return;
    AAudioStream_requestStop(stream);
    AAudioStream_close(stream);
    stream = nullptr;
}
// Headphones or a TV sound system were plugged in or out: start again on the new output.
static void onError(AAudioStream *, void *, aaudio_result_t) {
    std::thread([] { close(); if (wanted) open(); }).detach();
}
static void open() {
    std::lock_guard<std::mutex> l(streamLock);
    if (stream) return;
    AAudioStreamBuilder *b;
    if (AAudio_createStreamBuilder(&b) != AAUDIO_OK) return;
    AAudioStreamBuilder_setFormat(b, AAUDIO_FORMAT_PCM_I16);
    AAudioStreamBuilder_setChannelCount(b, 2);
    AAudioStreamBuilder_setPerformanceMode(b, AAUDIO_PERFORMANCE_MODE_LOW_LATENCY);
    AAudioStreamBuilder_setDataCallback(b, onData, nullptr);
    AAudioStreamBuilder_setErrorCallback(b, onError, nullptr);
    if (AAudioStreamBuilder_openStream(b, &stream) == AAUDIO_OK) {
        outRate = AAudioStream_getSampleRate(stream);
        int burst = AAudioStream_getFramesPerBurst(stream);
        AAudioStream_setBufferSizeInFrames(stream, burst * 2);
        target = std::max(burst * 2, outRate.load() / 22); // about 45 ms
        target = std::min(target, SIZE / 2);
        tail = head.load();
        primed = false;
        AAudioStream_requestStart(stream);
        LOG("audio %d Hz burst %d target %d", outRate.load(), burst, target);
    } else stream = nullptr;
    AAudioStreamBuilder_delete(b);
}
static int fill() { return (int)(head.load() - tail.load()); }

static void push(const int16_t *in, size_t frames, bool mute) {
    double err = (target - fill()) / (double)target;
    double step = coreRate / (outRate.load() * (1.0 + 0.005 * std::clamp(err, -1.0, 1.0)));
    uint32_t h = head.load(std::memory_order_relaxed);
    for (size_t i = 0; i < frames; i++) {
        for (int k = 0; k < 3; k++) { hist[k][0] = hist[k + 1][0]; hist[k][1] = hist[k + 1][1]; }
        hist[3][0] = in[i * 2]; hist[3][1] = in[i * 2 + 1];
        while (pos < 1.0) {
            if (!mute && h - tail.load(std::memory_order_acquire) < SIZE) {
                for (int c = 0; c < 2; c++) { // cubic interpolation
                    float a = hist[0][c], b = hist[1][c], d = hist[2][c], e = hist[3][c], x = (float)pos;
                    float v = b + 0.5f * x * (d - a + x * (2 * a - 5 * b + 4 * d - e + x * (3 * (b - d) + e - a)));
                    ring[(h & (SIZE - 1)) * 2 + c] = (int16_t)std::clamp(v, -32768.f, 32767.f);
                }
                h++;
            }
            pos += step;
        }
        pos -= 1.0;
    }
    head.store(h, std::memory_order_release);
}
} // namespace audio

// ---------------------------------------------------------------- Core
static std::mutex coreLock;
static std::string saveDir = ".";
static bool loaded = false;
static double coreFps = 60.0988;
static std::atomic<uint32_t> buttons[2];
static std::atomic<uint32_t> turbo{0};
static uint32_t inputFrame = 0;
static bool renderVideo = true;
static std::vector<uint16_t> frame(1024 * 512);
static unsigned frameW = 256, frameH = 224;
static bool frameNew = false;
static std::atomic<bool> paused{true};
static std::atomic<int> speed{1};
static std::atomic<int> rewinding{0};

static void logCb(enum retro_log_level level, const char *fmt, ...) {
    if (level < RETRO_LOG_WARN) return;
    va_list a; va_start(a, fmt);
    __android_log_vprint(ANDROID_LOG_WARN, "PixelCouch", fmt, a);
    va_end(a);
}

static bool env(unsigned cmd, void *data) {
    switch (cmd & 0xff) {
        case RETRO_ENVIRONMENT_GET_LOG_INTERFACE: ((retro_log_callback *)data)->log = logCb; return true;
        case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
        case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY: *(const char **)data = saveDir.c_str(); return true;
        case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: return *(retro_pixel_format *)data == RETRO_PIXEL_FORMAT_RGB565;
        case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE: *(bool *)data = false; return true;
        case (RETRO_ENVIRONMENT_GET_AUDIO_VIDEO_ENABLE & 0xff): *(int *)data = (renderVideo ? 1 : 0) | 2; return true;
        default: return false;
    }
}
static void video(const void *data, unsigned w, unsigned h, size_t pitch) {
    if (!data || !renderVideo || !w || !h || w > 1024 || h > 512) return;
    for (unsigned y = 0; y < h; y++) memcpy(&frame[y * w], (const char *)data + y * pitch, w * 2);
    frameW = w; frameH = h; frameNew = true;
}
static bool muteNow = false;
static size_t audioBatch(const int16_t *d, size_t n) { audio::push(d, n, muteNow); return n; }
static void audioOne(int16_t l, int16_t r) { int16_t s[2] = {l, r}; audioBatch(s, 1); }
static void poll() { inputFrame++; }
static int16_t input(unsigned port, unsigned device, unsigned, unsigned id) {
    if (port > 1 || (device & 0xff) != RETRO_DEVICE_JOYPAD || id > 15) return 0;
    if ((turbo.load(std::memory_order_relaxed) >> id & 1) && (inputFrame & 4)) return 0; // about 8 presses a second
    return (buttons[port].load(std::memory_order_relaxed) >> id) & 1;
}

// Rewind: the newest state whole, and for each older one only what changed, within a fixed memory limit.
// Every third frame: an odd step, so things that blink every other frame do not disappear.
static std::vector<uint8_t> newest, scratch;
static std::deque<std::vector<uint64_t>> deltas; // runs of {start << 32 | length, words...}, XOR with the state before
static size_t deltaBytes = 0, snapLimit = 0;
static int snapTick = 0;
static const int STEP = 3;

static void clearSnaps() { newest.clear(); scratch.clear(); deltas.clear(); deltaBytes = 0; snapTick = 0; }
static void takeSnap() {
    if (!snapLimit) return;
    size_t n = retro_serialize_size();
    if (!n) return;
    scratch.resize((n + 7) & ~(size_t)7);
    if (!retro_serialize(scratch.data(), n)) return;
    if (newest.size() != scratch.size()) { clearSnaps(); scratch.resize((n + 7) & ~(size_t)7); if (!retro_serialize(scratch.data(), n)) return; newest = scratch; return; }
    static std::vector<uint64_t> d;
    d.clear();
    auto *o = (const uint64_t *)newest.data(), *c = (const uint64_t *)scratch.data();
    size_t words = scratch.size() / 8;
    for (size_t i = 0; i < words;) {
        if (i + 8 <= words && !memcmp(o + i, c + i, 64)) { i += 8; continue; }
        if (o[i] == c[i]) { i++; continue; }
        size_t from = i, at = d.size();
        d.push_back(0);
        while (i < words && o[i] != c[i]) { d.push_back(o[i] ^ c[i]); i++; }
        d[at] = (uint64_t)from << 32 | (i - from);
    }
    deltas.emplace_back(d.begin(), d.end());
    deltaBytes += d.size() * 8 + 64;
    newest.swap(scratch);
    while (deltaBytes > snapLimit && !deltas.empty()) { deltaBytes -= deltas.front().size() * 8 + 64; deltas.pop_front(); }
}
static bool stepBack() {
    if (deltas.empty()) return false;
    auto &d = deltas.back();
    auto *w = (uint64_t *)newest.data();
    for (size_t i = 0; i < d.size();) {
        size_t from = d[i] >> 32, n = d[i] & 0xffffffff;
        for (size_t k = 0; k < n; k++) w[from + k] ^= d[i + 1 + k];
        i += n + 1;
    }
    deltaBytes -= d.size() * 8 + 64;
    deltas.pop_back();
    return retro_unserialize(newest.data(), retro_serialize_size());
}

static void runFrame(bool draw, bool mute) {
    renderVideo = draw;
    muteNow = mute;
    retro_run();
}

// ---------------------------------------------------------------- Picture
enum Profile { ENHANCED, RETRO, CURVED, SOFT, ORIGINAL };
static std::atomic<int> profile{ENHANCED};
static int level = 0; // Enhanced: 0 = 4x smoothing, 1 = 2x, 2 = none
static std::atomic<int> maxLevel{0};
static int surfaceW = 1, surfaceH = 1;
static std::atomic<float> refresh{60.f};
static std::atomic<int> aspectMode{0}; // 0 = 4:3, 1 = whole pixels, 2 = fill

static const char *VS = R"(#version 300 es
out highp vec2 uv;
uniform vec2 flip;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = vec2(p.x, mix(p.y, 1.0 - p.y, flip.y));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
})";

#define FS_HEAD "#version 300 es\nprecision highp float;\nprecision mediump sampler2D;\nin highp vec2 uv;\nout mediump vec4 o;\nuniform sampler2D t;\nuniform highp vec2 size;\nuniform highp vec2 outSize;\n"

// Doubles the picture and rounds diagonal edges: five reads per pixel.
static const char *FS_EDGE = FS_HEAD R"(
bool same(mediump vec3 a, mediump vec3 b) { mediump vec3 d = abs(a - b); return d.r * 0.6 + d.g + d.b * 0.4 < 0.10; }
void main() {
  highp vec2 q = uv * size;
  ivec2 p = ivec2(q), m = ivec2(size) - 1;
  ivec2 s = ivec2(fract(q.x) < 0.5 ? -1 : 1, fract(q.y) < 0.5 ? -1 : 1);
  mediump vec3 c = texelFetch(t, p, 0).rgb;
  mediump vec3 h = texelFetch(t, clamp(p + ivec2(s.x, 0), ivec2(0), m), 0).rgb;
  mediump vec3 v = texelFetch(t, clamp(p + ivec2(0, s.y), ivec2(0), m), 0).rgb;
  if (same(h, v) && !same(c, h)) {
    mediump vec3 nh = texelFetch(t, clamp(p - ivec2(s.x, 0), ivec2(0), m), 0).rgb;
    mediump vec3 nv = texelFetch(t, clamp(p - ivec2(0, s.y), ivec2(0), m), 0).rgb;
    if (!same(h, nv) && !same(v, nh)) c = mix(c, (h + v) * 0.5, 0.8);
  }
  o = vec4(c, 1.0);
})";
// Sharp enlarging with clean edges, plus a little contrast and color.
static const char *FS_FINISH = FS_HEAD R"(
void main() {
  highp vec2 q = uv * size, f = floor(q) + 0.5;
  highp vec2 k = max(outSize / size, vec2(1.0));
  highp vec2 r = f + clamp((q - f) * k * 0.75, -0.5, 0.5);
  mediump vec3 c = texture(t, r / size).rgb;
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.12);
  mediump float l = dot(c, vec3(0.299, 0.587, 0.114));
  o = vec4(clamp(mix(vec3(l), c, 1.14), 0.0, 1.0), 1.0);
})";
static const char *FS_ORIGINAL = FS_HEAD R"(
void main() {
  highp vec2 q = uv * size, f = floor(q) + 0.5;
  highp vec2 k = max(outSize / size, vec2(1.0));
  o = vec4(texture(t, (f + clamp((q - f) * k, -0.5, 0.5) - clamp((q - f) * k - (q - f), -0.5, 0.5) * 0.0) / size).rgb, 1.0);
})";
static const char *FS_SOFT = FS_HEAD "void main() { o = vec4(texture(t, uv).rgb, 1.0); }";
// Old TV: scanlines that get thinner on bright colors, and a faint color mask.
static const char *FS_RETRO = FS_HEAD R"(
uniform mediump float bend;
void main() {
  highp vec2 p = uv;
  mediump float edge = 1.0;
  if (bend > 0.0) {
    highp vec2 d = p * 2.0 - 1.0;
    d *= 1.0 + vec2(d.y * d.y, d.x * d.x) * vec2(0.035, 0.055);
    p = d * 0.5 + 0.5;
    mediump vec2 e = smoothstep(vec2(0.0), vec2(0.008), p) * smoothstep(vec2(0.0), vec2(0.008), 1.0 - p);
    edge = e.x * e.y * (1.0 - 0.22 * dot(d * d, d * d));
  }
  highp vec2 q = p * size;
  highp float lines = size.y > 300.0 ? size.y * 0.5 : size.y;
  highp float y = p.y * lines, fy = fract(y) - 0.5;
  mediump vec3 c = texture(t, vec2(p.x, (floor(y) + 0.5 + fy * 0.55) / lines)).rgb;
  c *= c;
  mediump float l = max(c.r, max(c.g, c.b));
  mediump float w = mix(10.0, 4.0, l);
  mediump float scan = outSize.y / lines >= 2.4 ? exp(-fy * fy * w) * 1.22 : 1.0;
  mediump float m = fract(floor(uv.x * outSize.x) / 3.0) * 3.0;
  mediump vec3 mask = vec3(0.88) + 0.24 * vec3(m < 0.5 ? 1.0 : 0.0, abs(m - 1.0) < 0.5 ? 1.0 : 0.0, m > 1.5 ? 1.0 : 0.0);
  o = vec4(sqrt(clamp(c * scan * mask * 1.15, 0.0, 1.0)) * edge, 1.0);
})";

// Particles of each theme, shared by the library background and the empty sides of the game.
// p: position in "pixels" of a 120 line tall screen, y down. n: 0..1 across the whole screen.
#define PARTICLES R"(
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
      mediump float l = max(smoothstep(0.5 - 0.05 * z * 0.35, 0.5, 0.5 - gz + 0.43), smoothstep(0.46, 0.5, gx));
      l = max(smoothstep(0.44, 0.5, gz), smoothstep(0.45, 0.5, gx));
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
)"
// Empty sides of the game: light in the game's color, over the theme's particles.
static const char *FS_FRAME = FS_HEAD PARTICLES R"(
uniform mediump vec3 tint;
uniform mediump vec3 base;
uniform highp vec2 edge;
void main() {
  highp float d = (uv.x < 0.5 ? edge.x - uv.x : uv.x - edge.y) / max(edge.x, 0.001);
  mediump float k = 1.0 - clamp(d, 0.0, 1.0);
  mediump vec3 c = base + tint * (0.05 + 0.36 * k * k * (1.0 - 0.45 * abs(uv.y * 2.0 - 1.0)));
  mediump vec4 q = particles(vec2(uv.x * outSize.x / outSize.y, uv.y) * 120.0, uv);
  o = vec4(mix(c, q.rgb, q.a * 0.8), 1.0);
})";
// Background of the library.
static const char *FS_SKY = FS_HEAD PARTICLES R"(
uniform mediump vec3 tint;
uniform mediump vec3 base;
uniform mediump vec3 low;
uniform mediump float light;
void main() {
  highp vec2 q = vec2(uv.x * outSize.x / outSize.y, uv.y);
  highp float m = max(outSize.x / outSize.y, 1.0);
  mediump float a = clamp(1.0 - length(vec2(uv.x - 0.78, uv.y - 0.08) * vec2(outSize.x / outSize.y, 1.0)) / (m * 0.66), 0.0, 1.0);
  mediump float b = clamp(1.0 - length(vec2(uv.x - 0.06, uv.y - 1.04) * vec2(outSize.x / outSize.y, 1.0)) / (m * 0.5), 0.0, 1.0);
  a *= a * (0.94 + 0.06 * sin(time * 0.5));
  mediump vec3 c = mix(base, tint, a * mix(0.62, 0.42, light));
  c = mix(c, low, b * b * mix(0.42, 0.35, light));
  mediump vec4 s = particles(q * 120.0, uv);
  c = mix(c, s.rgb, s.a * mix(0.85, 0.5, light));
  c += (hash(gl_FragCoord.xy) - 0.5) / 160.0; // hides color steps
  o = vec4(c, 1.0);
})";
static std::atomic<int> frameColor{-1}, frameBase{0}, frameStar{0xFFFFFF}, frameStyle{0};
static GLint uTint, uEdge, uBase, uTime, uStyle, uStar;

struct Prog { GLuint id = 0; GLint flip, size, outSize, bend; };
static Prog pEdge, pFinish, pOriginal, pSoft, pRetro, pFrame;
static const int SIDE_H = 240;
static GLuint sideTex = 0, sideFbo = 0;
static int sideW = 0, sideTick = 0;
static GLuint texGame = 0, vao = 0, fbo[2], fboTex[2];
static int fboW[2], fboH[2];

static Prog build(const char *fs) {
    Prog p;
    auto sh = [](GLenum type, const char *src) {
        GLuint s = glCreateShader(type);
        glShaderSource(s, 1, &src, nullptr);
        glCompileShader(s);
        GLint ok; glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
        if (!ok) { char b[600]; glGetShaderInfoLog(s, sizeof b, nullptr, b); LOG("shader: %s", b); }
        return s;
    };
    GLuint v = sh(GL_VERTEX_SHADER, VS), f = sh(GL_FRAGMENT_SHADER, fs);
    p.id = glCreateProgram();
    glAttachShader(p.id, v); glAttachShader(p.id, f);
    glLinkProgram(p.id);
    glDeleteShader(v); glDeleteShader(f);
    p.flip = glGetUniformLocation(p.id, "flip");
    p.size = glGetUniformLocation(p.id, "size");
    p.outSize = glGetUniformLocation(p.id, "outSize");
    p.bend = glGetUniformLocation(p.id, "bend");
    return p;
}
static void filterMode(GLuint tex, bool linear) {
    glBindTexture(GL_TEXTURE_2D, tex);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, linear ? GL_LINEAR : GL_NEAREST);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, linear ? GL_LINEAR : GL_NEAREST);
}
static void pass(const Prog &p, GLuint tex, int w, int h, int ow, int oh, bool flip, float bend = 0) {
    glUseProgram(p.id);
    glBindTexture(GL_TEXTURE_2D, tex);
    glUniform2f(p.flip, 0, flip ? 1 : 0);
    glUniform2f(p.size, w, h);
    glUniform2f(p.outSize, ow, oh);
    if (p.bend >= 0) glUniform1f(p.bend, bend);
    glDrawArrays(GL_TRIANGLES, 0, 3);
}
static void ensureFbo(int i, int w, int h) {
    if (fboW[i] == w && fboH[i] == h) return;
    glBindTexture(GL_TEXTURE_2D, fboTex[i]);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGB565, w, h, 0, GL_RGB, GL_UNSIGNED_SHORT_5_6_5, nullptr);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
    glBindFramebuffer(GL_FRAMEBUFFER, fbo[i]);
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, fboTex[i], 0);
    fboW[i] = w; fboH[i] = h;
}
static void viewport(int &x, int &y, int &w, int &h, float gameW, float gameH) {
    int mode = aspectMode;
    float aspect = 4.f / 3.f * (gameH > 300 ? 1.f : 224.f / gameH * 1.f);
    if (mode == 2) { x = y = 0; w = surfaceW; h = surfaceH; return; }
    if (mode == 1) {
        float lines = gameH > 300 ? gameH / 2 : gameH;
        int k = std::max(1, (int)(surfaceH / lines));
        while (k > 1 && lines * k * 8 / 7 * 256 / lines > surfaceW) k--;
        h = (int)(lines * k); w = (int)(256 * k * 8 / 7.f);
        if (w > surfaceW) { w = surfaceW; h = (int)(w / aspect); }
    } else if (surfaceW > surfaceH * aspect) { h = surfaceH; w = (int)lround(h * aspect); }
    else { w = surfaceW; h = (int)lround(w / aspect); }
    x = (surfaceW - w) / 2;
    y = surfaceH > surfaceW ? surfaceH - h - (surfaceH - h) / 8 : (surfaceH - h) / 2; // upright phones: near the top
}
static int upW = 0, upH = 0;
static void drawPicture() {
    glActiveTexture(GL_TEXTURE0);
    glBindVertexArray(vao);
    glPixelStorei(GL_UNPACK_ALIGNMENT, 2);
    int w = frameW, h = frameH;
    if (frameNew) {
        glBindTexture(GL_TEXTURE_2D, texGame);
        if (w != upW || h != upH) {
            glTexImage2D(GL_TEXTURE_2D, 0, GL_RGB565, w, h, 0, GL_RGB, GL_UNSIGNED_SHORT_5_6_5, frame.data());
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
            upW = w; upH = h;
        } else glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, w, h, GL_RGB, GL_UNSIGNED_SHORT_5_6_5, frame.data());
        frameNew = false;
    }
    int x, y, vw, vh;
    viewport(x, y, vw, vh, w, h);
    GLuint src = texGame;
    int p = profile, sw = w, sh = h;
    if (p == ENHANCED) {
        int steps = level == 0 ? 2 : level == 1 ? 1 : 0;
        if (w > 300 || h > 300) steps = std::min(steps, 1); // hi-res games start bigger
        for (int i = 0; i < steps; i++) {
            ensureFbo(i, sw * 2, sh * 2);
            glBindFramebuffer(GL_FRAMEBUFFER, fbo[i]);
            glInvalidateFramebuffer(GL_FRAMEBUFFER, 1, (const GLenum[]){GL_COLOR_ATTACHMENT0});
            glViewport(0, 0, sw * 2, sh * 2);
            filterMode(src, false);
            pass(pEdge, src, sw, sh, sw * 2, sh * 2, false);
            src = fboTex[i]; sw *= 2; sh *= 2;
        }
    }
    // Side art: drawn small and 30 times a second, so it costs almost nothing.
    int fc = frameColor;
    bool side = fc >= 0 && x > 8 && surfaceW > surfaceH;
    if (side && (++sideTick & 1 || !sideW)) {
        int nw = std::max(2, SIDE_H * surfaceW / surfaceH);
        glBindTexture(GL_TEXTURE_2D, sideTex);
        if (nw != sideW) {
            glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, nw, SIDE_H, 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
            sideW = nw;
        }
        glBindFramebuffer(GL_FRAMEBUFFER, sideFbo);
        glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, sideTex, 0);
        glViewport(0, 0, sideW, SIDE_H);
        glUseProgram(pFrame.id);
        int fb = frameBase, fs = frameStar;
        glUniform3f(uTint, (fc >> 16 & 255) / 255.f, (fc >> 8 & 255) / 255.f, (fc & 255) / 255.f);
        glUniform2f(uEdge, x / (float)surfaceW, (x + vw) / (float)surfaceW);
        glUniform3f(uBase, (fb >> 16 & 255) / 255.f, (fb >> 8 & 255) / 255.f, (fb & 255) / 255.f);
        glUniform3f(uStar, (fs >> 16 & 255) / 255.f, (fs >> 8 & 255) / 255.f, (fs & 255) / 255.f);
        glUniform1f(uTime, (float)std::fmod(nowMs() / 1000.0, 3600.0));
        glUniform1i(uStyle, frameStyle);
        int cut = x * sideW / surfaceW + 2;
        glEnable(GL_SCISSOR_TEST);
        glScissor(0, 0, cut, SIDE_H);
        pass(pFrame, texGame, 1, 1, sideW, SIDE_H, true);
        glScissor(sideW - cut, 0, cut, SIDE_H);
        pass(pFrame, texGame, 1, 1, sideW, SIDE_H, true);
        glDisable(GL_SCISSOR_TEST);
    }
    glBindFramebuffer(GL_FRAMEBUFFER, 0);
    glViewport(0, 0, surfaceW, surfaceH);
    glClearColor(0, 0, 0, 1);
    glClear(GL_COLOR_BUFFER_BIT);
    if (side) { // the small picture, stretched over the two sides
        glViewport(0, 0, surfaceW, surfaceH);
        filterMode(sideTex, true);
        glEnable(GL_SCISSOR_TEST);
        glScissor(0, 0, x, surfaceH);
        pass(pSoft, sideTex, sideW, SIDE_H, surfaceW, surfaceH, false);
        glScissor(x + vw, 0, surfaceW - x - vw, surfaceH);
        pass(pSoft, sideTex, sideW, SIDE_H, surfaceW, surfaceH, false);
        glDisable(GL_SCISSOR_TEST);
    }
    glViewport(x, y, vw, vh);
    filterMode(src, true);
    if (p == ENHANCED) pass(pFinish, src, sw, sh, vw, vh, true);
    else if (p == RETRO) pass(pRetro, src, sw, sh, vw, vh, true, 0);
    else if (p == CURVED) pass(pRetro, src, sw, sh, vw, vh, true, 1);
    else if (p == SOFT) pass(pSoft, src, sw, sh, vw, vh, true);
    else pass(pOriginal, src, sw, sh, vw, vh, true);
}

// ---------------------------------------------------------------- Pacing
// Asks the system when each picture was ready and when the screen collected it, and moves the start of the work so the
// picture is ready shortly before. Too early is delay; too late waits a whole extra turn.
namespace pace {
static PFNEGLGETNEXTFRAMEIDANDROIDPROC nextId;
static PFNEGLGETFRAMETIMESTAMPSANDROIDPROC times;
static bool ready = false, usable = false;
static std::atomic<int> offsetUs{0}; // wait after the screen's signal before starting
struct Frame { EGLuint64KHR id = 0; double start = 0; };
static Frame ring[8];
static uint32_t at = 0;
static int seen = 0, slips = 0, hold = 0;
static double slackMin = 1e9, lastPresent = 0, delaySum = 0;
static double sumReady = 0;
static const double MARGIN = 3.5;

static void reset() { usable = ready = false; offsetUs = 0; seen = slips = 0; hold = 120; slackMin = 1e9; lastPresent = 0; delaySum = sumReady = 0; for (auto &f : ring) f.id = 0; }
static void setup() {
    ready = true;
    EGLDisplay d = eglGetCurrentDisplay();
    EGLSurface s = eglGetCurrentSurface(EGL_DRAW);
    const char *x = eglQueryString(d, EGL_EXTENSIONS);
    if (!x || !strstr(x, "EGL_ANDROID_get_frame_timestamps")) { LOG("pace: not available"); return; }
    nextId = (PFNEGLGETNEXTFRAMEIDANDROIDPROC)eglGetProcAddress("eglGetNextFrameIdANDROID");
    times = (PFNEGLGETFRAMETIMESTAMPSANDROIDPROC)eglGetProcAddress("eglGetFrameTimestampsANDROID");
    usable = nextId && times && eglSurfaceAttrib(d, s, EGL_TIMESTAMPS_ANDROID, EGL_TRUE);
    LOG("pace: %s", usable ? "on" : "off");
}
/** At the end of a picture, before it is handed over. */
static void frame(double start, double period, bool steady) {
    if (!ready) setup();
    if (!usable) return;
    EGLDisplay d = eglGetCurrentDisplay();
    EGLSurface s = eglGetCurrentSurface(EGL_DRAW);
    Frame &old = ring[(at + 8 - 6) & 7];
    if (old.id && steady) {
        const EGLint names[3] = {EGL_RENDERING_COMPLETE_TIME_ANDROID, EGL_COMPOSITION_LATCH_TIME_ANDROID, EGL_DISPLAY_PRESENT_TIME_ANDROID};
        EGLnsecsANDROID v[3] = {-1, -1, -1};
        if (times(d, s, old.id, 3, names, v) && v[0] > 0 && v[1] > 0) {
            double done = v[0] / 1e6, latch = v[1] / 1e6, show = v[2] > 0 ? v[2] / 1e6 : 0;
            double slack = latch - done;
            slackMin = std::min(slackMin, slack);
            sumReady += done - old.start;
            if (show) {
                delaySum += show - old.start;
                if (lastPresent && show - lastPresent > period * 1.5 && show - lastPresent < period * 4) slips++;
                lastPresent = show;
            }
            seen++;
        }
    } else if (!steady) { seen = slips = 0; slackMin = 1e9; lastPresent = 0; delaySum = sumReady = 0; }
    ring[at & 7].id = 0;
    EGLuint64KHR id = 0;
    if (nextId(d, s, &id)) { ring[at & 7].id = id; ring[at & 7].start = start; }
    at++;
    if (seen < 90) return;
    double off = offsetUs / 1000.0;
    if (slips > 1) { off -= 3; hold = 600; }                     // too tight: step back and stay there for a while
    else if (slackMin < MARGIN - 1) off -= MARGIN - slackMin;
    else if (slackMin > MARGIN + 1 && hold <= 0) off += std::min(2.0, slackMin - MARGIN);
    while (off < 0) off += period;
    while (off >= period) off -= period;
    static int logs = 0;
    if (++logs % 4 == 1) LOG("pace: delay %.1f ms, work %.1f, slack %.1f, slips %d, offset %.1f", delaySum / seen, sumReady / seen, slackMin, slips, off);
    offsetUs = (int)(off * 1000);
    hold -= seen;
    seen = slips = 0; slackMin = 1e9; delaySum = sumReady = 0;
}
} // namespace pace

// ---------------------------------------------------------------- Frame loop
static bool snapDue = false;
static double lastDraw = 0, acc = 0, fastMs = 0;
static int fastSteps = 0;
static std::atomic<uint32_t> coreFrames{0}, drawn{0}, late{0};
static double coreMsSum = 0, gapMax = 0;
static std::mutex statLock;
static int slowDraws = 0, watchDraws = 0;
static double watchMs = 0;
static std::atomic<int> settle{0};

static void drawFrame() {
    double now = nowMs(), dt = lastDraw ? now - lastDraw : 1000.0 / refresh;
    lastDraw = now;
    std::lock_guard<std::mutex> l(coreLock);
    if (!loaded) { glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT); return; }
    double period = 1000.0 / refresh;
    if (!paused) {
        int sp = speed;
        if (rewinding && snapLimit) {
            snapTick = 0;
            if (stepBack()) runFrame(true, true); // at the oldest moment the picture just waits
        } else {
            int n;
            if (std::fabs(refresh - coreFps) < coreFps * 0.012) {
                // Screen and game run at nearly the same speed: one game frame per screen update, always even.
                n = std::clamp((int)lround(dt / period), 1, 4);
            } else {
                acc = std::min(acc + dt * coreFps / 1000.0, 4.0);
                n = (int)acc;
                acc -= n;
            }
            // Fast: always the same number per picture (odd, and no catching up), as many as this device can do in time.
            if (sp > 1) { if (!fastSteps) fastSteps = std::min(sp, 3); n = fastSteps; } else fastSteps = 0;
            double c0 = nowMs();
            int ran = 0;
            for (int i = 0; i < n; i++) {
                runFrame(i == n - 1, sp > 1);
                ran++;
                if (snapLimit && ++snapTick >= STEP) { snapTick = 0; if (sp > 1) takeSnap(); else snapDue = true; }
            }
            if (sp > 1 && n > 2) {
                fastMs = fastMs ? fastMs * 0.9 + (nowMs() - c0) * 0.1 : nowMs() - c0;
                if (fastMs > period * 1.6) { fastSteps = 2; fastMs = 0; }
            }
            coreFrames += ran;
            std::lock_guard<std::mutex> s(statLock);
            coreMsSum += nowMs() - c0;
        }
    }
    drawPicture();
    pace::frame(now, period, !paused && speed == 1 && !rewinding && settle <= 0);
    drawn++;
    if (dt > period * 1.5) late++;
    { std::lock_guard<std::mutex> s(statLock); gapMax = std::max(gapMax, dt); }
    // Enhanced lowers itself when the screen cannot keep up.
    if (settle > 0) { settle--; return; }
    if (profile == ENHANCED && !paused && speed == 1 && !rewinding && level < 2) {
        watchDraws++;
        if (dt > period * 1.5) slowDraws++;
        watchMs += dt;
        if (watchDraws >= 120) {
            // Many long gaps, or a little slow all the time (under 58 of 60).
            if (slowDraws > 14 || watchMs > watchDraws * period * 1.03) { level++; settle = 60; LOG("enhanced level %d", level); }
            watchDraws = slowDraws = 0; watchMs = 0;
        }
    }
}

// ---------------------------------------------------------------- Java side
#define JNI(type, name) extern "C" JNIEXPORT type JNICALL Java_io_github_angelcmdev_pixelcouch_Engine_##name
static jbyteArray toBytes(JNIEnv *e, const void *d, size_t n) {
    jbyteArray a = e->NewByteArray((jsize)n);
    if (a) e->SetByteArrayRegion(a, 0, (jsize)n, (const jbyte *)d);
    return a;
}
static std::vector<uint8_t> fromBytes(JNIEnv *e, jbyteArray a) {
    std::vector<uint8_t> v(a ? e->GetArrayLength(a) : 0);
    if (!v.empty()) e->GetByteArrayRegion(a, 0, (jsize)v.size(), (jbyte *)v.data());
    return v;
}

static bool started = false;
JNI(jboolean, load)(JNIEnv *e, jclass, jbyteArray rom, jbyteArray sram, jstring dir, jint rewindMb) {
    std::lock_guard<std::mutex> l(coreLock);
    const char *d = e->GetStringUTFChars(dir, nullptr);
    saveDir = d;
    e->ReleaseStringUTFChars(dir, d);
    if (!started) {
        retro_set_environment(env);
        retro_set_video_refresh(video);
        retro_set_audio_sample(audioOne);
        retro_set_audio_sample_batch(audioBatch);
        retro_set_input_poll(poll);
        retro_set_input_state(input);
        retro_init();
        started = true;
    }
    if (loaded) { retro_unload_game(); loaded = false; }
    clearSnaps();
    auto data = fromBytes(e, rom);
    if (data.size() < 32768) return false;
    retro_game_info info{};
    info.data = data.data();
    info.size = data.size();
    loaded = retro_load_game(&info);
    if (!loaded) return false;
    retro_set_controller_port_device(0, RETRO_DEVICE_JOYPAD);
    retro_set_controller_port_device(1, RETRO_DEVICE_JOYPAD);
    retro_system_av_info av{};
    retro_get_system_av_info(&av);
    coreFps = av.timing.fps;
    audio::coreRate = av.timing.sample_rate;
    auto save = fromBytes(e, sram);
    size_t n = retro_get_memory_size(RETRO_MEMORY_SAVE_RAM);
    void *mem = retro_get_memory_data(RETRO_MEMORY_SAVE_RAM);
    if (mem && !save.empty()) memcpy(mem, save.data(), std::min(n, save.size()));
    size_t one = retro_serialize_size();
    snapLimit = one && rewindMb > 0 ? (size_t)rewindMb * 1048576 : 0;
    std::fill(frame.begin(), frame.end(), 0);
    frameNew = true;
    buttons[0] = buttons[1] = 0;
    speed = 1; rewinding = 0; acc = 0; lastDraw = 0;
    level = maxLevel; settle = 180;
    LOG("loaded %.3f fps, sram %zu, state %zu, rewind %zu", coreFps, n, one, snapLimit);
    return true;
}
JNI(void, unload)(JNIEnv *, jclass) {
    paused = true;
    audio::wanted = false;
    audio::close();
    std::lock_guard<std::mutex> l(coreLock);
    if (loaded) { retro_unload_game(); loaded = false; }
    clearSnaps();
}
JNI(void, setPaused)(JNIEnv *, jclass, jboolean p) {
    paused = p;
    if (p) { audio::wanted = false; audio::close(); }
    else { lastDraw = 0; settle = 90; audio::wanted = true; audio::open(); }
}
JNI(void, setButtons)(JNIEnv *, jclass, jint port, jint mask) { if (port >= 0 && port < 2) buttons[port] = (uint32_t)mask; }
JNI(void, setTurbo)(JNIEnv *, jclass, jint mask) { turbo = (uint32_t)mask; }
JNI(void, setFrame)(JNIEnv *, jclass, jint rgb, jint base, jint star, jint style) { frameBase = base; frameStar = star; frameStyle = style; frameColor = rgb; }
static Prog pSky;
static GLuint skyVao;
JNI(void, skyCreated)(JNIEnv *, jclass) { pSky = build(FS_SKY); glGenVertexArrays(1, &skyVao); glDisable(GL_DITHER); }
JNI(void, skyDraw)(JNIEnv *, jclass, jint w, jint h, jfloat time, jint style, jboolean light, jint base, jint low, jint star, jfloat r, jfloat g, jfloat b) {
    glViewport(0, 0, w, h);
    glBindVertexArray(skyVao);
    glUseProgram(pSky.id);
    auto at = [](const char *n) { return glGetUniformLocation(pSky.id, n); };
    auto rgb = [&](const char *n, int c) { glUniform3f(at(n), (c >> 16 & 255) / 255.f, (c >> 8 & 255) / 255.f, (c & 255) / 255.f); };
    glUniform2f(pSky.flip, 0, 1);
    glUniform2f(pSky.outSize, w, h);
    glUniform1f(at("time"), time);
    glUniform1i(at("style"), style);
    glUniform1f(at("light"), light ? 1.f : 0.f);
    glUniform3f(at("tint"), r, g, b);
    rgb("base", base); rgb("low", low); rgb("starColor", star);
    glDrawArrays(GL_TRIANGLES, 0, 3);
}
JNI(jfloat, fps)(JNIEnv *, jclass) { return (float)coreFps; }
JNI(void, setSpeed)(JNIEnv *, jclass, jint s) { speed = std::clamp((int)s, 1, 8); settle = 90; }
JNI(void, setRewind)(JNIEnv *, jclass, jboolean on) { rewinding = on; settle = 90; }
JNI(void, setProfile)(JNIEnv *, jclass, jint p) {
    std::lock_guard<std::mutex> l(coreLock);
    profile = std::clamp((int)p, 0, 4); level = maxLevel; settle = 90; watchDraws = slowDraws = 0;
}
JNI(jint, enhancedLevel)(JNIEnv *, jclass) { return level; }
JNI(void, setAspect)(JNIEnv *, jclass, jint m) { aspectMode = m; }
JNI(void, reset)(JNIEnv *, jclass) { std::lock_guard<std::mutex> l(coreLock); if (loaded) retro_reset(); }
JNI(jbyteArray, saveState)(JNIEnv *e, jclass) {
    std::lock_guard<std::mutex> l(coreLock);
    size_t n = loaded ? retro_serialize_size() : 0;
    std::vector<uint8_t> v(n);
    if (!n || !retro_serialize(v.data(), n)) return nullptr;
    return toBytes(e, v.data(), n);
}
JNI(jboolean, loadState)(JNIEnv *e, jclass, jbyteArray a) {
    auto v = fromBytes(e, a);
    // Saved on Windows: "RASTATE", a version, and blocks with name and size. The game is in the block "MEM ".
    if (v.size() > 16 && !memcmp(v.data(), "RASTATE", 7)) {
        std::vector<uint8_t> game;
        for (size_t at = 8; at + 8 <= v.size();) {
            size_t n = v[at + 4] | v[at + 5] << 8 | v[at + 6] << 16 | (size_t)v[at + 7] << 24;
            if (n > v.size() - at - 8) break;
            if (!memcmp(&v[at], "MEM ", 4)) { game.assign(v.begin() + at + 8, v.begin() + at + 8 + n); break; }
            at += 8 + ((n + 7) & ~(size_t)7);
        }
        v.swap(game);
    }
    std::lock_guard<std::mutex> l(coreLock);
    bool ok = loaded && !v.empty() && retro_unserialize(v.data(), v.size());
    if (ok) runFrame(true, true);
    return ok;
}
JNI(jbyteArray, sram)(JNIEnv *e, jclass) {
    std::lock_guard<std::mutex> l(coreLock);
    size_t n = loaded ? retro_get_memory_size(RETRO_MEMORY_SAVE_RAM) : 0;
    void *m = n ? retro_get_memory_data(RETRO_MEMORY_SAVE_RAM) : nullptr;
    return m ? toBytes(e, m, n) : nullptr;
}
JNI(void, setCheats)(JNIEnv *e, jclass, jobjectArray codes) {
    std::lock_guard<std::mutex> l(coreLock);
    if (!loaded) return;
    retro_cheat_reset();
    for (int i = 0, n = codes ? e->GetArrayLength(codes) : 0; i < n; i++) {
        auto s = (jstring)e->GetObjectArrayElement(codes, i);
        const char *c = e->GetStringUTFChars(s, nullptr);
        if (strlen(c) < 250) retro_cheat_set(i, true, c); // the core copies into 256 bytes
        e->ReleaseStringUTFChars(s, c);
        e->DeleteLocalRef(s);
    }
}
// Last picture as {width, height, pixels...}
JNI(jintArray, screenshot)(JNIEnv *e, jclass) {
    std::lock_guard<std::mutex> l(coreLock);
    std::vector<jint> v(2 + frameW * frameH);
    v[0] = frameW; v[1] = frameH;
    for (unsigned i = 0; i < frameW * frameH; i++) {
        unsigned c = frame[i], r = c >> 11, g = (c >> 5) & 63, b = c & 31;
        v[i + 2] = (jint)(0xff000000u | (r * 255 / 31) << 16 | (g * 255 / 63) << 8 | (b * 255 / 31));
    }
    jintArray a = e->NewIntArray((jsize)v.size());
    if (a) e->SetIntArrayRegion(a, 0, (jsize)v.size(), v.data());
    return a;
}
// Since the last call: game frames, drawn frames, late draws, core ms per frame, longest gap ms, sound dropouts
JNI(jfloatArray, stats)(JNIEnv *e, jclass) {
    float v[6];
    uint32_t c = coreFrames.exchange(0);
    v[0] = c; v[1] = drawn.exchange(0); v[2] = late.exchange(0);
    { std::lock_guard<std::mutex> s(statLock); v[3] = c ? coreMsSum / c : 0; v[4] = gapMax; coreMsSum = 0; gapMax = 0; }
    v[5] = audio::underruns.exchange(0);
    jfloatArray a = e->NewFloatArray(6);
    e->SetFloatArrayRegion(a, 0, 6, v);
    return a;
}
JNI(void, glCreated)(JNIEnv *, jclass) {
    pEdge = build(FS_EDGE); pFinish = build(FS_FINISH); pOriginal = build(FS_ORIGINAL); pSoft = build(FS_SOFT); pRetro = build(FS_RETRO); pFrame = build(FS_FRAME);
    uTint = glGetUniformLocation(pFrame.id, "tint"); uEdge = glGetUniformLocation(pFrame.id, "edge");
    uBase = glGetUniformLocation(pFrame.id, "base"); uTime = glGetUniformLocation(pFrame.id, "time");
    uStyle = glGetUniformLocation(pFrame.id, "style"); uStar = glGetUniformLocation(pFrame.id, "starColor");
    glGenTextures(1, &texGame); glGenTextures(2, fboTex); glGenFramebuffers(2, fbo); glGenVertexArrays(1, &vao);
    glGenTextures(1, &sideTex); glGenFramebuffers(1, &sideFbo); sideW = 0;
    fboW[0] = fboW[1] = upW = upH = 0;
    frameNew = true;
    glDisable(GL_DITHER); glDisable(GL_DEPTH_TEST);
    LOG("GPU %s", glGetString(GL_RENDERER));
}
JNI(void, glResized)(JNIEnv *, jclass, jint w, jint h, jfloat hz) { surfaceW = w; surfaceH = h; if (hz > 20) refresh = hz; pace::reset(); lastDraw = 0; settle = 90; }
JNI(void, glDraw)(JNIEnv *, jclass) { drawFrame(); }
// After the picture was handed over: what does not need to be in time for it.
JNI(void, afterDraw)(JNIEnv *, jclass) {
    if (!snapDue) return;
    std::lock_guard<std::mutex> l(coreLock);
    snapDue = false;
    if (loaded && !rewinding) takeSnap();
}
JNI(jint, startOffset)(JNIEnv *, jclass) { return pace::offsetUs; }
