package io.github.angelcmdev.pixelcouch;

import android.animation.*;
import android.content.Context;
import android.graphics.*;
import android.os.SystemClock;
import android.view.View;

/**
 * Loading screen: the couch is put together piece by piece, its four buttons light up in turn,
 * and at the end the screen opens from the couch outwards.
 */
final class LoadingView extends View {
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG), tx = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF r = new RectF();
    private final Path hole = new Path();
    private final String title, note;
    private final boolean motion, wordmark;
    private long start; // when it was first seen, not when it was made
    private final float[] sx = new float[40], sy = new float[40], sv = new float[40];
    private Shader glow, low;
    private float open;
    private boolean leaving;
    /** Runs just before the screen opens. */
    Runnable opened;
    private static final int[] BUTTON = {0xFF4C8DFF, 0xFFE5484D, 0xFFF5C542, 0xFF3FB950};
    private static final float[][] AT = {{54, 38.2f}, {62.2f, 46.4f}, {54, 54.6f}, {45.8f, 46.4f}};

    /** With no title it shows the name of the app. */
    LoadingView(Context c, String title, String note) {
        super(c);
        this.title = title;
        this.note = note;
        wordmark = title == null;
        motion = Ui.motion(c);
        java.util.Random k = new java.util.Random(11);
        for (int i = 0; i < sx.length; i++) { sx[i] = k.nextFloat(); sy[i] = k.nextFloat(); sv[i] = .2f + k.nextFloat(); }
        tx.setTextAlign(Paint.Align.CENTER);
        setClickable(true); // nothing behind it can be touched meanwhile
    }
    long age() { return start == 0 ? 0 : SystemClock.uptimeMillis() - start; }

    /** Opens the screen once it has been seen for at least the given time. */
    void finish(long atLeast, Runnable then) {
        if (leaving) return;
        leaving = true;
        waitAndOpen(atLeast, then, SystemClock.uptimeMillis());
    }
    private void waitAndOpen(long atLeast, Runnable then, long asked) {
        postDelayed(() -> {
            // A slow device may draw late: show it for its full time, but never wait forever.
            if (motion && age() < atLeast && SystemClock.uptimeMillis() - asked < 6000) { waitAndOpen(atLeast, then, asked); return; }
            if (opened != null) opened.run();
            Runnable end = () -> {
                if (getParent() instanceof android.view.ViewGroup) ((android.view.ViewGroup) getParent()).removeView(this);
                if (then != null) then.run();
            };
            if (!motion || !isAttachedToWindow()) { end.run(); return; }
            ValueAnimator a = ValueAnimator.ofFloat(0, 1);
            a.setDuration(620);
            a.setInterpolator(new android.view.animation.PathInterpolator(.6f, 0, .2f, 1));
            a.addUpdateListener(x -> { open = (float) x.getAnimatedValue(); invalidate(); });
            a.addListener(new AnimatorListenerAdapter() { @Override public void onAnimationEnd(Animator x) { post(end); } });
            a.start();
        }, motion ? Math.max(30, atLeast - age()) : 0);
    }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        int a = Theme.now.accent, g = Theme.now.glow;
        float m = Math.max(w, h);
        glow = new RadialGradient(w / 2f, h * .44f, m * .48f, Ui.alpha(a, Theme.now.light ? 90 : 120), Ui.alpha(a, 0), Shader.TileMode.CLAMP);
        low = new RadialGradient(w * .1f, h, m * .45f, Ui.alpha(g, 80), Ui.alpha(g, 0), Shader.TileMode.CLAMP);
    }
    /** 0 to 1 with a little bounce, starting after a delay in ms. */
    private float in(float t, float delay) {
        if (!motion) return 1;
        float k = Math.max(0, Math.min(1, (t - delay) / 420f)) - 1;
        return 1 + 2.5f * k * k * k + 1.5f * k * k;
    }
    private static float ease(float k) { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) * (1 - k) * (1 - k); }

    @Override protected void onDraw(Canvas c) {
        int w = getWidth(), h = getHeight();
        if (start == 0) start = SystemClock.uptimeMillis();
        float t = age(), cx = w / 2f, cy = h * .44f;
        if (open > 0) { // a growing round window shows what is behind
            hole.reset();
            hole.addCircle(cx, cy, (float) Math.hypot(w, h) * .62f * open, Path.Direction.CW);
            c.clipOutPath(hole);
        }
        c.drawColor(Ui.BG);
        p.setShader(glow);
        c.drawRect(0, 0, w, h, p);
        p.setShader(low);
        c.drawRect(0, 0, w, h, p);
        p.setShader(null);
        float u = Math.min(w, h) / 540f;
        for (int i = 0; i < sx.length; i++) {
            float y = motion ? ((sy[i] - t * .00003f * sv[i]) % 1 + 1) % 1 : sy[i], s = (sv[i] > .8f ? 3 : 2) * u;
            p.setColor(Ui.alpha(Theme.now.star, (int) (70 + 60 * Math.sin(t * .002f * sv[i] + i))));
            c.drawRect(sx[i] * w, y * h, sx[i] * w + s, y * h + s, p);
        }
        c.save();
        float float_ = motion ? (float) Math.sin(t * .0026f) * 4 * u * Math.min(1, t / 1200) : 0;
        float k = Math.min(w, h) * .34f / 60 * (1 + open * .35f);
        c.translate(cx, cy + float_);
        c.scale(k, k);
        c.translate(-54, -55);
        couch(c, t);
        c.restore();

        float ty = cy + Math.min(w, h) * .29f, a = motion ? ease((t - 620) / 420f) : 1;
        tx.setTypeface(Ui.HEAVY);
        float size = Math.min(w, h) * (wordmark ? .095f : .062f);
        tx.setTextSize(size);
        float up = (1 - a) * 18 * u;
        if (wordmark) {
            float pw = tx.measureText("Pixel"), all = pw + tx.measureText("Couch"), x = cx - all / 2;
            tx.setTextAlign(Paint.Align.LEFT);
            tx.setColor(Ui.alpha(Ui.TEXT, (int) (255 * a)));
            c.drawText("Pixel", x, ty + up, tx);
            tx.setColor(Ui.alpha(Ui.GOLD, (int) (255 * a)));
            c.drawText("Couch", x + pw, ty + up, tx);
            tx.setTextAlign(Paint.Align.CENTER);
        } else {
            while (tx.measureText(title) > w * .86f && size > 8) tx.setTextSize(size *= .94f);
            tx.setColor(Ui.alpha(Ui.TEXT, (int) (255 * a)));
            c.drawText(title, cx, ty + up, tx);
        }
        if (note != null) {
            tx.setTypeface(Ui.BOLD);
            tx.setTextSize(Math.min(w, h) * .026f);
            tx.setColor(Ui.alpha(Ui.MUTED, (int) (255 * a)));
            c.drawText(note, cx, ty + up + Math.min(w, h) * .055f, tx);
        }
        // A light that runs along a thin bar.
        float bw = Math.min(w, h) * .34f, by = ty + Math.min(w, h) * .1f, bh = 4 * u;
        p.setColor(Ui.alpha(Ui.TEXT, (int) (30 * a)));
        r.set(cx - bw / 2, by, cx + bw / 2, by + bh);
        c.drawRoundRect(r, bh, bh, p);
        float run = motion ? (float) (.5 - .5 * Math.cos(t * .0032f)) : .5f, lw = bw * .3f, lx = cx - bw / 2 + (bw - lw) * run;
        p.setColor(Ui.alpha(Ui.ACCENT, (int) (255 * a)));
        r.set(lx, by, lx + lw, by + bh);
        c.drawRoundRect(r, bh, bh, p);
        if (motion) postInvalidateOnAnimation();
    }
    private void piece(Canvas c, float x, float y, float w, float h, float rad, int color, float dx, float dy, float k) {
        if (k <= 0) return;
        p.setColor(Ui.alpha(color, (int) (255 * Math.min(1, k * 1.4f))));
        float ox = dx * (1 - k), oy = dy * (1 - k);
        r.set(x + ox, y + oy, x + w + ox, y + h + oy);
        c.drawRoundRect(r, rad, rad, p);
    }
    private void couch(Canvas c, float t) {
        float back = in(t, 60), seat = in(t, 180), arms = in(t, 280), legs = in(t, 380);
        p.setColor(Ui.alpha(0xFF000000, (int) (60 * Math.max(0, Math.min(1, legs)))));
        r.set(29, 78, 79, 82);
        c.drawOval(r, p);
        piece(c, 33, 73, 5, 6, 2, 0xFF2A1466, 0, -10, legs);
        piece(c, 70, 73, 5, 6, 2, 0xFF2A1466, 0, -10, legs);
        piece(c, 35, 31, 38, 38, 10, 0xFFD9C9FF, 0, -40, back);
        piece(c, 34, 61, 40, 13, 5, 0xFFF2ECFF, 0, 40, seat);
        piece(c, 27, 51, 13, 24, 6.5f, 0xFFEDE4FF, -40, 0, arms);
        piece(c, 68, 51, 13, 24, 6.5f, 0xFFEDE4FF, 40, 0, arms);
        for (int i = 0; i < 4; i++) {
            float k = in(t, 480 + i * 110);
            if (k <= 0) continue;
            float x = AT[i][0], y = AT[i][1], beat = 0;
            if (motion && t > 900) { float q = ((t - 900) / 260) % 4 - i; if (q < 0) q += 4; beat = Math.max(0, 1 - q); }
            float rad = 4.7f * k * (1 + .2f * beat);
            p.setColor(Ui.alpha(BUTTON[i], (int) (90 * beat)));
            c.drawCircle(x, y, rad * 1.75f, p);
            p.setColor(Ui.mix(BUTTON[i], 0xFFFFFFFF, .25f * beat));
            c.drawCircle(x, y, rad, p);
            p.setColor(0x80FFFFFF);
            c.drawCircle(x - 1.4f, y - 1.5f, 1.2f * k, p);
        }
    }
}
