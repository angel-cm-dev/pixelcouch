package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.opengl.GLSurfaceView;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Process;
import android.view.Choreographer;
import android.view.Display;
import javax.microedition.khronos.egl.EGL10;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.egl.EGLContext;
import javax.microedition.khronos.egl.EGLDisplay;
import javax.microedition.khronos.opengles.GL10;

/** Draws the game. The drawing thread also runs the emulator, in step with the screen. */
final class GameView extends GLSurfaceView implements GLSurfaceView.Renderer {
    GameView(Context c) {
        super(c);
        setEGLContextClientVersion(3);
        setEGLContextFactory(new Urgent());
        setEGLConfigChooser(8, 8, 8, 0, 0, 0);
        setPreserveEGLContextOnPause(true);
        setRenderer(this);
        setRenderMode(RENDERMODE_WHEN_DIRTY);
        setFocusable(false);
    }
    /** Asks the graphics chip to draw the game before anything else, where it can. */
    private static final class Urgent implements EGLContextFactory {
        @Override public EGLContext createContext(EGL10 egl, EGLDisplay d, EGLConfig cfg) {
            String x = egl.eglQueryString(d, EGL10.EGL_EXTENSIONS);
            if (x != null && x.contains("EGL_IMG_context_priority")) {
                EGLContext c = egl.eglCreateContext(d, cfg, EGL10.EGL_NO_CONTEXT, new int[]{0x3098, 3, 0x3100, 0x3101, EGL10.EGL_NONE});
                if (c != null && c != EGL10.EGL_NO_CONTEXT) return c;
            }
            return egl.eglCreateContext(d, cfg, EGL10.EGL_NO_CONTEXT, new int[]{0x3098, 3, EGL10.EGL_NONE});
        }
        @Override public void destroyContext(EGL10 egl, EGLDisplay d, EGLContext c) { egl.eglDestroyContext(d, c); }
    }
    // One picture per screen update, never more: pictures waiting in a queue are what makes buttons feel late.
    private HandlerThread clock;
    private volatile boolean running;
    private void start() {
        if (running) return;
        running = true;
        clock = new HandlerThread("vsync", Process.THREAD_PRIORITY_URGENT_DISPLAY);
        clock.start();
        HandlerThread mine = clock;
        new Handler(mine.getLooper()).post(() -> {
            Choreographer c = Choreographer.getInstance();
            c.postFrameCallback(new Choreographer.FrameCallback() {
                @Override public void doFrame(long t) {
                    if (!running || clock != mine) return;
                    c.postFrameCallback(this);
                    long wait = t + Engine.startOffset() * 1000L - System.nanoTime();
                    if (wait > 200000) java.util.concurrent.locks.LockSupport.parkNanos(wait);
                    requestRender();
                }
            });
        });
    }
    private void stop() {
        running = false;
        if (clock != null) { clock.quitSafely(); clock = null; }
    }
    @Override protected void onAttachedToWindow() { super.onAttachedToWindow(); start(); }
    @Override protected void onDetachedFromWindow() { stop(); super.onDetachedFromWindow(); }
    @Override public void onResume() { super.onResume(); if (isAttachedToWindow()) start(); }
    @Override public void onPause() { stop(); super.onPause(); }
    @Override public void onSurfaceCreated(GL10 gl, EGLConfig config) {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_DISPLAY);
        Engine.glCreated();
    }
    @Override public void onSurfaceChanged(GL10 gl, int w, int h) {
        Display d = getDisplay();
        Engine.glResized(w, h, d == null ? 60f : d.getRefreshRate());
    }
    /** Asks the screen for the game's own speed (European games run at 50), where it can change without a black flash. */
    void match(float fps) {
        if (android.os.Build.VERSION.SDK_INT >= 30 && getHolder().getSurface().isValid())
            getHolder().getSurface().setFrameRate(fps, android.view.Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE);
    }
    @Override public void onDrawFrame(GL10 gl) { Engine.glDraw(); queueEvent(after); }
    private final Runnable after = Engine::afterDraw;
}
