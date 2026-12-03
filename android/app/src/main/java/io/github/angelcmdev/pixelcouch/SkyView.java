package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.opengl.GLSurfaceView;
import android.view.Choreographer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * The living background: light in the color of the selected game and the theme's particles.
 * It has its own layer and thread, so it never makes the menus wait.
 */
final class SkyView extends GLSurfaceView implements GLSurfaceView.Renderer, Choreographer.FrameCallback {
    private final boolean motion;
    private volatile int target = Theme.now.style == Theme.QUIET ? Theme.now.glow : Theme.now.accent;
    private float r, g, b;
    private boolean running, started;
    private int w = 1, h = 1, skip;

    SkyView(Context c) {
        super(c);
        motion = Ui.motion(c);
        setEGLContextClientVersion(3);
        setEGLConfigChooser(8, 8, 8, 0, 0, 0);
        setRenderer(this);
        setRenderMode(RENDERMODE_WHEN_DIRTY);
        setFocusable(false);
    }
    @Override protected void onSizeChanged(int vw, int vh, int ow, int oh) {
        super.onSizeChanged(vw, vh, ow, oh);
        // Soft light needs few pixels: half size is four times less work.
        if (vw > 0 && vh > 0) getHolder().setFixedSize(Math.max(2, vw / 2), Math.max(2, vh / 2));
    }
    void tint(int color) { target = color; if (!running) requestRender(); }
    void run(boolean on) {
        if (on == running) return;
        running = on;
        if (on && motion) Choreographer.getInstance().postFrameCallback(this);
        else if (on) requestRender();
    }
    @Override public void doFrame(long t) {
        if (!running || !isAttachedToWindow()) return;
        if ((++skip & 1) == 0) requestRender(); // 30 times a second
        Choreographer.getInstance().postFrameCallback(this);
    }
    @Override protected void onDetachedFromWindow() { running = false; super.onDetachedFromWindow(); }

    @Override public void onSurfaceCreated(GL10 gl, EGLConfig config) { Engine.skyCreated(); }
    @Override public void onSurfaceChanged(GL10 gl, int width, int height) { w = width; h = height; requestRender(); }
    @Override public void onDrawFrame(GL10 gl) {
        int t = target;
        float k = started && motion ? .07f : 1;
        started = true;
        r += ((t >> 16 & 255) / 255f - r) * k;
        g += ((t >> 8 & 255) / 255f - g) * k;
        b += ((t & 255) / 255f - b) * k;
        Theme m = Theme.now;
        float time = motion ? android.os.SystemClock.uptimeMillis() % 3600000L / 1000f : 20;
        Engine.skyDraw(w, h, time, m.style, m.light, m.bg, m.glow, m.star, r, g, b);
    }
}
