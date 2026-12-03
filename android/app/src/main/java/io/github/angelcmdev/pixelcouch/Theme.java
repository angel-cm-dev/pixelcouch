package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.graphics.*;

/** App themes: colors, lettering and the particles of the background. */
final class Theme {
    // Particles, as engine.cpp knows them.
    static final int STARS = 0, GRID = 1, BLOCKS = 2, RAIN = 3, BUBBLES = 4, QUIET = 5;

    final String id, es, en, noteEs, noteEn;
    final int bg, panelA, panelB, text, muted, accent, onAccent, gold, glow, star, style;
    final boolean light, mono;

    private Theme(String id, String es, String en, String noteEs, String noteEn, int bg, int panelA, int panelB, int text, int muted,
                  int accent, int onAccent, int gold, int glow, int star, int style, boolean light, boolean mono) {
        this.id = id; this.es = es; this.en = en; this.noteEs = noteEs; this.noteEn = noteEn;
        this.bg = bg; this.panelA = panelA; this.panelB = panelB; this.text = text; this.muted = muted; this.accent = accent;
        this.onAccent = onAccent; this.gold = gold; this.glow = glow; this.star = star; this.style = style; this.light = light; this.mono = mono;
    }
    static final Theme[] ALL = {
        new Theme("galaxia", "Galaxia", "Galaxy", "Violeta y estrellas", "Violet and stars",
            0xFF0D0A1A, 0xFA140E2C, 0xF01B1440, 0xFFF3EFFF, 0xFFA8A0CC, 0xFF8B5CF6, 0xFFFFFFFF, 0xFFF5C542, 0xFFDB2777, 0xFFFFFFFF, STARS, false, false),
        new Theme("neon", "Neón", "Neon", "Lluvia de luz en la ciudad", "City lights in the rain",
            0xFF050B12, 0xFA07131D, 0xF00A1C2A, 0xFFE6FFFD, 0xFF7FB3B8, 0xFF00D6C6, 0xFF001513, 0xFFFF5CB5, 0xFFFF2E88, 0xFF78FFF5, RAIN, false, false),
        new Theme("arcade", "Arcade", "Arcade", "Horizonte de los ochenta", "Eighties horizon",
            0xFF12051F, 0xFA1A0A2E, 0xF0260D3F, 0xFFFFEFFB, 0xFFC79BD6, 0xFFFF3EA5, 0xFFFFFFFF, 0xFFFFB347, 0xFF5B2BFF, 0xFFFF6AD5, GRID, false, true),
        new Theme("portatil", "Portátil", "Handheld", "Verde de bolsillo y píxeles", "Pocket green and pixels",
            0xFF0C1A0C, 0xFA10240F, 0xF0163216, 0xFFE4F5C4, 0xFF93B573, 0xFF9BBC0F, 0xFF0F2A0F, 0xFFD6E86B, 0xFF306230, 0xFF8BAC0F, BLOCKS, false, true),
        new Theme("consola", "Consola", "Console", "Clara, con los cuatro botones", "Light, with the four buttons",
            0xFFDAD7E4, 0xFCE9E7F0, 0xF8DFDCEA, 0xFF221B3A, 0xFF6A6383, 0xFF5B3FBF, 0xFFFFFFFF, 0xFFB5371F, 0xFF8F7FD6, 0xFF5B3FBF, BUBBLES, true, false),
        new Theme("medianoche", "Medianoche", "Midnight", "Negro puro y calma", "Pure black and calm",
            0xFF000000, 0xFA0B0B0D, 0xF0101013, 0xFFEDEDED, 0xFF8C8C93, 0xFFE8E8EC, 0xFF0A0A0A, 0xFFE0B357, 0xFF1B1B22, 0xFFFFFFFF, QUIET, false, false),
    };
    static Theme now = ALL[0];

    static void load(Context c) {
        String id = Library.prefs(c).getString("theme", "galaxia");
        now = ALL[0];
        for (Theme t : ALL) if (t.id.equals(id)) now = t;
        Ui.use(now);
    }
    static void choose(Context c, Theme t) { Library.prefs(c).edit().putString("theme", t.id).apply(); load(c); }
    String name() { return Ui.t(es, en); }
    String note() { return Ui.t(noteEs, noteEn); }

    /** A small picture of the theme for the chooser. */
    Bitmap swatch(int w, int h) {
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        c.drawColor(bg);
        p.setShader(new RadialGradient(w * .8f, h * .1f, w * .8f, 0xAA000000 | accent & 0xFFFFFF, accent & 0xFFFFFF, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, w, h, p);
        p.setShader(new RadialGradient(w * .1f, h, w * .6f, 0x88000000 | glow & 0xFFFFFF, glow & 0xFFFFFF, Shader.TileMode.CLAMP));
        c.drawRect(0, 0, w, h, p);
        p.setShader(null);
        java.util.Random r = new java.util.Random(5);
        int[] four = {0xFFE5484D, 0xFFF5C542, 0xFF3FB950, 0xFF4C8DFF};
        for (int i = 0; i < 14; i++) {
            float x = r.nextFloat() * w, y = r.nextFloat() * h, s = w * .02f;
            p.setColor(style == BUBBLES ? four[i % 4] : star);
            p.setAlpha(style == QUIET ? 90 : 190);
            if (style == BUBBLES) c.drawCircle(x, y, s * 1.5f, p);
            else if (style == RAIN) c.drawRect(x, y, x + s * .5f, y + s * 7, p);
            else if (style == BLOCKS) c.drawRect(x, y, x + s * 2.2f, y + s * 2.2f, p);
            else if (style != GRID || y < h * .5f) c.drawRect(x, y, x + s, y + s, p);
        }
        if (style == GRID) {
            p.setAlpha(200);
            p.setStrokeWidth(Math.max(1, w * .008f));
            for (int i = -6; i <= 6; i++) c.drawLine(w / 2f + i * w * .05f, h * .55f, w / 2f + i * w * .25f, h, p);
            for (int i = 0; i < 5; i++) { float y = h * (.55f + .45f * (i * i) / 16f); c.drawLine(0, y, w, y, p); }
        }
        p.setAlpha(255);
        p.setColor(accent);
        c.drawRoundRect(w * .12f, h * .62f, w * .52f, h * .82f, h * .1f, h * .1f, p);
        return b;
    }
}
