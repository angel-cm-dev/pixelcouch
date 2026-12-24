package io.github.angelcmdev.pixelcouch;

/** The native Snes9x engine (engine.cpp). One game at a time. */
final class Engine {
    static { System.loadLibrary("pixelcouch"); }
    private Engine() {}

    // Picture profiles, in the order the engine knows them.
    static final int ENHANCED = 0, RETRO = 1, CURVED = 2, SOFT = 3, ORIGINAL = 4;
    static final String[] PROFILES = {"mejora", "antiguo", "curva", "suave", "original"};

    // SNES buttons as bits.
    static final int B = 1, Y = 1 << 1, SELECT = 1 << 2, START = 1 << 3, UP = 1 << 4, DOWN = 1 << 5, LEFT = 1 << 6, RIGHT = 1 << 7,
        A = 1 << 8, X = 1 << 9, L = 1 << 10, R = 1 << 11;

    static native boolean load(byte[] rom, byte[] sram, String dir, int rewindMb);
    static native void unload();
    static native void setPaused(boolean paused);
    static native void setButtons(int port, int mask);
    static native void setSpeed(int times);
    static native void setTurbo(int mask);
    /** Color of the side art, or -1 for none. */
    static native void setFrame(int rgb, int base, int star, int style);
    static native void skyCreated();
    static native void skyDraw(int w, int h, float time, int style, boolean light, int base, int low, int star, float r, float g, float b);
    static native float fps();
    static native void setRewind(boolean on);
    static native void setProfile(int profile);
    static native int enhancedLevel();
    static native void setAspect(int mode);
    static native void reset();
    static native byte[] saveState();
    static native boolean loadState(byte[] data);
    static native byte[] sram();
    static native void setCheats(String[] codes);
    static native int[] screenshot();
    static native float[] stats();
    static native void glCreated();
    static native void glResized(int width, int height, float refreshRate);
    static native void glDraw();
    static native void afterDraw();
    /** Microseconds to wait after the screen's signal. */
    static native int startOffset();
}
