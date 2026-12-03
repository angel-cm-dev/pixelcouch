package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.media.*;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

/** Background music: plays the songs one after another, quietly. Main thread only. */
final class Music {
    private Music() {}
    private static final int[] SONGS = {R.raw.retro_flashback_1, R.raw.retro_flashback_2};
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static MediaPlayer player;
    private static Context app;
    private static AudioFocusRequest focus;
    private static boolean wanted, ready, lost;
    private static int failures;
    private static float gain;

    // ---- What the person chose ----
    private static SharedPreferences p(Context c) { return Library.prefs(c); }
    static boolean on(Context c) { return p(c).getBoolean("musicOn", true); }
    static boolean paused(Context c) { return p(c).getBoolean("musicPaused", false); }
    static boolean muted(Context c) { return p(c).getBoolean("musicMuted", false); }
    static boolean inGame(Context c) { return p(c).getBoolean("musicInGame", false); }
    static int volume(Context c) { return p(c).getInt("musicVolume", 75); }
    private static int song(Context c) { return Math.floorMod(p(c).getInt("musicSong", 0), SONGS.length); }
    static String title(Context c) { return "Retro Flashback " + (song(c) + 1) + " / " + SONGS.length; }

    static void setOn(Context c, boolean v) { p(c).edit().putBoolean("musicOn", v).apply(); update(); }
    static void setPaused(Context c, boolean v) { p(c).edit().putBoolean("musicPaused", v).apply(); update(); }
    static void setMuted(Context c, boolean v) { p(c).edit().putBoolean("musicMuted", v).apply(); fade(); }
    static void setInGame(Context c, boolean v) { p(c).edit().putBoolean("musicInGame", v).apply(); }
    static void setVolume(Context c, int v) { p(c).edit().putInt("musicVolume", Math.max(0, Math.min(100, v))).putBoolean("musicMuted", false).apply(); fade(); }
    static void skip(Context c, int by) {
        p(c).edit().putInt("musicSong", Math.floorMod(song(c) + by, SONGS.length)).putBoolean("musicPaused", false).apply();
        release();
        update();
    }

    // ---- Playing ----
    /** Each screen says whether music belongs there now. */
    static void here(Context c, boolean yes) {
        app = c.getApplicationContext();
        wanted = yes;
        if (yes) lost = false;
        update();
    }
    private static void update() {
        if (app == null) return;
        boolean play = wanted && !lost && on(app) && !paused(app);
        if (!play) {
            if (player != null && ready && player.isPlaying()) player.pause();
            gain = 0;
            if (!wanted || !on(app)) dropFocus();
            return;
        }
        if (player == null) open();
        else if (ready && !player.isPlaying() && takeFocus()) { player.start(); fade(); }
    }
    private static void open() {
        ready = false;
        MediaPlayer m = player = new MediaPlayer();
        m.setAudioAttributes(attributes());
        m.setOnPreparedListener(x -> { if (x != player) return; ready = true; failures = 0; gain = 0; x.setVolume(0, 0); update(); });
        m.setOnCompletionListener(x -> { if (x == player) skip(app, 1); });
        m.setOnErrorListener((x, a, b) -> {
            if (x != player) return true;
            Log.w("PixelCouch", "music error " + a + " " + b);
            release();
            if (++failures < SONGS.length) skip(app, 1); // a song that cannot be played never loops forever
            return true;
        });
        try (AssetFileDescriptor f = app.getResources().openRawResourceFd(SONGS[song(app)])) {
            m.setDataSource(f.getFileDescriptor(), f.getStartOffset(), f.getLength());
            m.prepareAsync();
        } catch (Exception e) { Log.w("PixelCouch", e); release(); }
    }
    private static void release() {
        main.removeCallbacks(step);
        if (player != null) player.release();
        player = null;
        ready = false;
    }
    /** Volume moves smoothly to where it should be. */
    private static void fade() { main.removeCallbacks(step); step.run(); }
    private static final Runnable step = new Runnable() {
        @Override public void run() {
            if (player == null || !ready) return;
            float v = volume(app) / 100f, to = muted(app) ? 0 : v * v; // the ear hears volume this way
            gain += Math.max(-.03f, Math.min(.03f, to - gain));
            player.setVolume(gain, gain);
            if (Math.abs(to - gain) > .001f) main.postDelayed(this, 40);
        }
    };
    private static AudioAttributes attributes() { return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(); }
    private static boolean takeFocus() {
        if (focus != null) return true;
        AudioManager a = (AudioManager) app.getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest r = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(attributes()).setOnAudioFocusChangeListener(change -> {
            if (change == AudioManager.AUDIOFOCUS_GAIN) lost = false;
            else if (change == AudioManager.AUDIOFOCUS_LOSS) { lost = true; focus = null; }
            else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) lost = true;
            update();
        }, main).build();
        if (a.requestAudioFocus(r) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return false;
        focus = r;
        return true;
    }
    private static void dropFocus() {
        if (focus == null) return;
        ((AudioManager) app.getSystemService(Context.AUDIO_SERVICE)).abandonAudioFocusRequest(focus);
        focus = null;
    }
    static String debug() { return (player != null && ready && player.isPlaying() ? "playing" : "stopped") + " gain " + gain; }
}
