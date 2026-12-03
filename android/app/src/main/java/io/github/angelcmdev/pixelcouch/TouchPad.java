package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.graphics.*;
import android.view.*;

/** On-screen controller for phones: several fingers, sliding between buttons, vibration and lit buttons. */
final class TouchPad extends View {
    interface Listener { void changed(int buttons); void pause(); }
    private final Listener out;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tx = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float[] lit = new float[12];
    private final float[][] spots = new float[8][]; // x, y, radius, bit
    private static final int[] BITS = {Engine.A, Engine.B, Engine.X, Engine.Y, Engine.L, Engine.R, Engine.START, Engine.SELECT};
    private static final String[] NAMES = {"A", "B", "X", "Y", "L", "R", "START", "SELECT"};
    private static final int[] COLORS = {0xFFE5484D, 0xFFF5C542, 0xFF4C8DFF, 0xFF3FB950, 0xFFB9A6FF, 0xFFB9A6FF, 0xFFB9A6FF, 0xFFB9A6FF};
    private float dx, dy, dr, menuX, menuY, menuR;
    private int state;
    private boolean editing;
    private int grabbed = -1;
    private float grabX, grabY;
    private float size = 1;
    private boolean tall;
    // Groups that move together: pad, A B X Y, L, R, Start, Select, pause
    private final float[][] shift = new float[7][2];

    void setSize(float s) { size = s; layout(); invalidate(); }
    boolean editing() { return editing; }
    void edit(boolean on) { editing = on; grabbed = -1; set(0); if (!on) save(); invalidate(); }
    void resetLayout() { for (float[] s : shift) s[0] = s[1] = 0; save(); layout(); invalidate(); }
    private String key() { return tall ? "touchTall" : "touchWide"; }
    private void save() {
        StringBuilder b = new StringBuilder();
        for (float[] s : shift) b.append(s[0]).append(' ').append(s[1]).append(' ');
        Library.prefs(getContext()).edit().putString(key(), b.toString().trim()).apply();
    }
    private void load() {
        String[] v = Library.prefs(getContext()).getString(key(), "").split(" ");
        for (int i = 0; i < 7; i++) for (int k = 0; k < 2; k++) {
            float f = 0;
            try { if (v.length == 14) f = Float.parseFloat(v[i * 2 + k]); } catch (NumberFormatException ignored) {}
            shift[i][k] = Float.isNaN(f) ? 0 : Math.max(-1, Math.min(1, f));
        }
    }
    private static int group(int spot) { return spot < 4 ? 1 : spot - 2; }
    private boolean editTouch(MotionEvent e) {
        float x = e.getX(), y = e.getY();
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                grabbed = near(x, y, menuX, menuY, menuR * 1.6f) ? 6 : near(x, y, dx, dy, dr * 1.2f) ? 0 : -1;
                for (int i = 0; i < 8 && grabbed < 0; i++) if (Math.abs(x - spots[i][0]) < spots[i][2] * (i < 4 ? 1.4f : 2.2f) && Math.abs(y - spots[i][1]) < spots[i][2] * 1.6f) grabbed = group(i);
                grabX = x; grabY = y;
                return true;
            case MotionEvent.ACTION_MOVE:
                if (grabbed >= 0) {
                    shift[grabbed][0] = Math.max(-1, Math.min(1, shift[grabbed][0] + (x - grabX) / getWidth()));
                    shift[grabbed][1] = Math.max(-1, Math.min(1, shift[grabbed][1] + (y - grabY) / getHeight()));
                    grabX = x; grabY = y;
                    layout();
                    invalidate();
                }
                return true;
            default: grabbed = -1; return true;
        }
    }

    TouchPad(Context c, Listener l) {
        super(c);
        out = l;
        tx.setTextAlign(Paint.Align.CENTER);
        tx.setTypeface(Ui.HEAVY);
    }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        tall = h > w;
        load();
        size = Library.prefs(getContext()).getInt("touchSize", 100) / 100f;
        layout();
    }
    private void layout() {
        int w = getWidth(), h = getHeight();
        if (w == 0 || h == 0) return;
        float u = getResources().getDisplayMetrics().density;
        float s = Math.min(tall ? w / 390f : h / 390f, 1.5f * u) * size; // scale: fits small and large phones
        dr = 74 * s;
        float br = 30 * s, gap = 48 * s, m = 26 * s;
        float cy = tall ? h - dr - 120 * s : h - dr - m * 1.4f;
        dx = m + dr; dy = cy;
        float bx = w - m - gap - br;
        spots[0] = new float[]{bx + gap, cy, br};
        spots[1] = new float[]{bx, cy + gap, br};
        spots[2] = new float[]{bx, cy - gap, br};
        spots[3] = new float[]{bx - gap, cy, br};
        float ly = tall ? cy - dr - 64 * s : 40 * s;
        spots[4] = new float[]{m + 44 * s, ly, 24 * s};
        spots[5] = new float[]{w - m - 44 * s, ly, 24 * s};
        float sy = tall ? h - 56 * s : h - 24 * s;
        spots[6] = new float[]{w / 2f + 52 * s, sy, 17 * s};
        spots[7] = new float[]{w / 2f - 52 * s, sy, 17 * s};
        menuX = w / 2f; menuY = tall ? ly : 30 * s; menuR = 22 * s;
        dx += shift[0][0] * w; dy += shift[0][1] * h;
        for (int i = 0; i < 8; i++) { spots[i][0] += shift[group(i)][0] * w; spots[i][1] += shift[group(i)][1] * h; }
        menuX += shift[6][0] * w; menuY += shift[6][1] * h;
        // Nothing may end up outside the screen.
        dx = Math.max(dr, Math.min(w - dr, dx)); dy = Math.max(dr, Math.min(h - dr, dy));
        for (float[] k : spots) { k[0] = Math.max(k[2], Math.min(w - k[2], k[0])); k[1] = Math.max(k[2], Math.min(h - k[2], k[1])); }
        menuX = Math.max(menuR, Math.min(w - menuR, menuX)); menuY = Math.max(menuR, Math.min(h - menuR, menuY));
    }
    @Override public boolean onTouchEvent(MotionEvent e) {
        if (editing) return editTouch(e);
        int act = e.getActionMasked(), now = 0;
        if ((act == MotionEvent.ACTION_DOWN || act == MotionEvent.ACTION_POINTER_DOWN)
            && near(e.getX(e.getActionIndex()), e.getY(e.getActionIndex()), menuX, menuY, menuR * 1.4f)) { set(0); out.pause(); return true; }
        if (act != MotionEvent.ACTION_UP && act != MotionEvent.ACTION_CANCEL)
            for (int i = 0; i < e.getPointerCount(); i++) {
                if (act == MotionEvent.ACTION_POINTER_UP && i == e.getActionIndex()) continue;
                now |= hit(e.getX(i), e.getY(i));
            }
        set(now);
        return true;
    }
    private static boolean near(float x, float y, float cx, float cy, float r) { return (x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r; }
    private int hit(float x, float y) {
        if (near(x, y, dx, dy, dr * 1.45f)) {
            float a = x - dx, b = y - dy, ax = Math.abs(a), ay = Math.abs(b);
            if (a * a + b * b < dr * dr * .05f) return 0;
            int m = 0;
            if (ax > ay * .45f) m |= a < 0 ? Engine.LEFT : Engine.RIGHT;
            if (ay > ax * .45f) m |= b < 0 ? Engine.UP : Engine.DOWN;
            return m;
        }
        int m = 0;
        for (int i = 0; i < 8; i++) {
            float[] s = spots[i];
            if (s == null) continue;
            boolean in = i >= 4 ? Math.abs(x - s[0]) < s[2] * 2.1f && Math.abs(y - s[1]) < s[2] * 1.5f : near(x, y, s[0], s[1], s[2] * 1.28f);
            if (in) m |= BITS[i];
        }
        return m;
    }
    private void set(int now) {
        if (now == state) return;
        if ((now & ~state) != 0) performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
        state = now;
        out.changed(now);
        invalidate();
    }
    @Override protected void onDraw(Canvas c) {
        boolean more = false;
        for (int i = 0; i < 12; i++) {
            int bit = i < 8 ? BITS[i] : i == 8 ? Engine.UP : i == 9 ? Engine.DOWN : i == 10 ? Engine.LEFT : Engine.RIGHT;
            float to = (state & bit) != 0 ? 1 : 0;
            lit[i] += (to - lit[i]) * (to > lit[i] ? .6f : .22f);
            if (Math.abs(to - lit[i]) > .01f) more = true; else lit[i] = to;
        }
        p.setStyle(Paint.Style.FILL);
        if (editing) c.drawColor(0x99140E2C);
        p.setColor(0x22FFFFFF);
        c.drawCircle(dx, dy, dr * 1.12f, p);
        float arm = dr * .34f;
        p.setColor(0x55FFFFFF);
        c.drawRoundRect(dx - arm, dy - dr, dx + arm, dy + dr, arm * .5f, arm * .5f, p);
        c.drawRoundRect(dx - dr, dy - arm, dx + dr, dy + arm, arm * .5f, arm * .5f, p);
        float[][] d = {{0, -1}, {0, 1}, {-1, 0}, {1, 0}};
        for (int i = 0; i < 4; i++) {
            p.setColor(Color.argb((int) (40 + 190 * lit[8 + i]), 255, 255, 255));
            c.drawCircle(dx + d[i][0] * dr * .68f, dy + d[i][1] * dr * .68f, arm * .6f, p);
        }
        for (int i = 0; i < 8; i++) {
            float[] s = spots[i];
            if (s == null) continue;
            float l = lit[i], r = s[2] * (1 + .1f * l);
            p.setColor(i < 4 ? alpha(COLORS[i], (int) (105 + 150 * l)) : alpha(0xFFFFFFFF, (int) (45 + 130 * l)));
            if (i < 4) c.drawCircle(s[0], s[1], r, p);
            else c.drawRoundRect(s[0] - r * 1.8f, s[1] - r, s[0] + r * 1.8f, s[1] + r, r, r, p);
            tx.setTextSize(i < 4 ? s[2] * .85f : i < 6 ? s[2] * .9f : s[2] * .68f);
            tx.setColor(0xDDFFFFFF);
            c.drawText(NAMES[i], s[0], s[1] - (tx.ascent() + tx.descent()) / 2, tx);
        }
        p.setColor(0x44FFFFFF);
        c.drawCircle(menuX, menuY, menuR, p);
        p.setColor(0xDDFFFFFF);
        float w = menuR * .18f;
        c.drawRoundRect(menuX - w * 2.4f, menuY - menuR * .42f, menuX - w * .7f, menuY + menuR * .42f, w, w, p);
        c.drawRoundRect(menuX + w * .7f, menuY - menuR * .42f, menuX + w * 2.4f, menuY + menuR * .42f, w, w, p);
        if (more) postInvalidateOnAnimation();
    }
    private static int alpha(int c, int a) { return (c & 0xFFFFFF) | Math.min(255, a) << 24; }
}
