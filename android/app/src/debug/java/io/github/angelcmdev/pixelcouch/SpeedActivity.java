package io.github.angelcmdev.pixelcouch;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowManager;
import java.io.*;

/** Developer speed test, started only from adb: measures every picture profile and writes the result to the log. */
public class SpeedActivity extends Activity {
    GameView view;
    volatile boolean stop;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        view = new GameView(this);
        setContentView(view);
        new Thread(this::run).start();
    }

    void run() {
        try {
            File dir = getIntent().hasExtra("states") ? new File(getExternalFilesDir(null), "games") : getExternalFilesDir(null);
            File[] games = dir.listFiles((d, n) -> n.toLowerCase().endsWith(".smc") || n.toLowerCase().endsWith(".sfc") || n.equals(getIntent().getStringExtra("exact")));
            if (games == null || games.length == 0) { Log.i("PixelCouch", "SPEED no game in " + dir); return; }
            String wanted = getIntent().getStringExtra("game");
            File game = games[0];
            for (File g : games) if (wanted != null && g.getName().startsWith(wanted)) game = g;
            for (File g : games) if (g.getName().equals(getIntent().getStringExtra("exact"))) game = g;
            byte[] rom = new byte[(int) game.length()];
            try (DataInputStream in = new DataInputStream(new FileInputStream(game))) { in.readFully(rom); }
            if (!Engine.load(rom, null, getFilesDir().getPath(), getIntent().getIntExtra("rewind", 0))) { Log.i("PixelCouch", "SPEED could not load"); return; }
            String check = getIntent().getStringExtra("states"); // reads every saved state of one game and stops
            if (check != null) {
                File[] list = new File(getFilesDir(), "states").listFiles((d, n) -> n.startsWith(check) && n.endsWith(".state"));
                for (File f : list == null ? new File[0] : list) Log.i("PixelCouch", "STATE " + f.getName() + " " + Engine.loadState(Library.read(f)));
                Log.i("PixelCouch", "SPEED DONE");
                return;
            }
            Engine.setFrame(0x9B6BFF, 0x0D0A1A, 0xFFFFFF, getIntent().getIntExtra("style", 0)); // the side art counts too
            Engine.setPaused(false);
            Thread.sleep(getIntent().getIntExtra("warm", 8000));
            for (int p = 0; p < Engine.PROFILES.length && !stop; p++) {
                Engine.setProfile(p);
                Thread.sleep(6500);
                Engine.stats();
                long t = System.nanoTime();
                Thread.sleep(8000);
                float[] s = Engine.stats();
                float sec = (System.nanoTime() - t) / 1e9f;
                Log.i("PixelCouch", String.format(java.util.Locale.US, "SPEED %s | game %.1f fps | drawn %.1f fps | late %d | core %.2f ms | worst gap %.0f ms | sound drops %d | level %d",
                    Engine.PROFILES[p], s[0] / sec, s[1] / sec, (int) s[2], s[3], s[4], (int) s[5], Engine.enhancedLevel()));
                int[] shot = Engine.screenshot();
                if (shot.length < 10) Log.i("PixelCouch", "SPEED empty picture");
            }
            Engine.setProfile(Engine.SOFT);
            Engine.setSpeed(8);
            Thread.sleep(1500);
            Engine.stats();
            long t = System.nanoTime();
            Thread.sleep(5000);
            float[] s = Engine.stats();
            Log.i("PixelCouch", String.format(java.util.Locale.US, "SPEED max %.0f fps", s[0] * 1e9f / (System.nanoTime() - t)));
            Engine.setSpeed(1);
            Log.i("PixelCouch", "SPEED DONE");
        } catch (Exception e) { Log.e("PixelCouch", "SPEED failed", e); }
    }

    @Override protected void onDestroy() { stop = true; Engine.unload(); super.onDestroy(); }
}
