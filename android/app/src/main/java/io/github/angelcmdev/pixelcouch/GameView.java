package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.opengl.GLSurfaceView;
import android.os.Process;
import android.view.Display;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Draws the game. The drawing thread also runs the emulator, in step with the screen. */
final class GameView extends GLSurfaceView implements GLSurfaceView.Renderer {
    GameView(Context c) {
        super(c);
        setEGLContextClientVersion(3);
        setEGLConfigChooser(8, 8, 8, 0, 0, 0);
        setPreserveEGLContextOnPause(true);
        setRenderer(this);
        setFocusable(false);
    }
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
    @Override public void onDrawFrame(GL10 gl) { Engine.glDraw(); }
}
