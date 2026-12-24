package io.github.angelcmdev.pixelcouch;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.hardware.input.InputManager;
import android.os.*;
import android.text.InputType;
import android.util.Log;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;

/** Plays one game: picture, controllers, touch buttons, saves and the pause menu. */
public class PlayActivity extends Activity implements InputManager.InputDeviceListener, UsbPad.Changed {
    private Library.Game game;
    private GameView view;
    private TouchPad touch;
    private Panel panel;
    private TextView hint;
    private Pads pads;
    private boolean ready, paused, tv;
    private byte[] lastSram;
    private int[] shot;
    private final Handler main = new Handler(Looper.getMainLooper());
    private static final ExecutorService disk = Executors.newSingleThreadExecutor();
    private Map<Integer, Integer> teaching;
    private int teachStep;
    private InputDevice teachPad;
    private static final int[] TEACH = {Engine.A, Engine.B, Engine.X, Engine.Y, Engine.L, Engine.R, Engine.SELECT, Engine.START};
    private static final String[] TEACH_NAMES = {"A", "B", "X", "Y", "L", "R", "SELECT", "START"};

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        tv = Ui.isTv(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Ui.immersive(this);
        Theme.load(this);
        Sfx.init(this);
        // Game mode: TVs that have one skip their slow picture processing.
        if (Build.VERSION.SDK_INT >= 30) getWindow().setPreferMinimalPostProcessing(true);
        game = Library.byId(String.valueOf(getIntent().getStringExtra("id")));
        if (game == null) { finish(); return; }
        if (Kids.on(this) && (Kids.over(this) || !Kids.allowed(this).contains(game.id))) { finish(); return; }
        pads = new Pads(this);
        loadControls();
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF000000);
        view = new GameView(this);
        root.addView(view);
        touch = new TouchPad(this, new TouchPad.Listener() {
            @Override public void changed(int b) { pads.touch = b; push(); }
            @Override public void pause() { pauseMenu(); }
        });
        touch.setVisibility(tv ? View.GONE : View.VISIBLE);
        touch.setAlpha(Library.prefs(this).getInt("touchAlpha", 80) / 100f);
        root.addView(touch);
        hint = Ui.text(this, "", 15, 0xFFFFFFFF, Ui.BOLD);
        hint.setBackground(Ui.round(0xB3000000, Ui.px(this, 18)));
        hint.setPadding(Ui.px(this, 16), Ui.px(this, 10), Ui.px(this, 16), Ui.px(this, 10));
        hint.setAlpha(0);
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        p.topMargin = Ui.px(this, 28);
        root.addView(hint, p);
        trick = Ui.text(this, "", 14, 0xFFFFFFFF, Ui.BOLD);
        trick.setBackground(Ui.round(0xCC000000, Ui.px(this, 17)));
        trick.setCompoundDrawablePadding(Ui.px(this, 8));
        trick.setGravity(Gravity.CENTER_VERTICAL);
        trick.setPadding(Ui.px(this, 14), Ui.px(this, 8), Ui.px(this, 16), Ui.px(this, 8));
        trick.setVisibility(View.GONE);
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.LEFT);
        tp.topMargin = tp.leftMargin = Ui.px(this, 28);
        root.addView(trick, tp);
        panel = new Panel(this);
        root.addView(panel);
        LoadingView fade = new LoadingView(this, game.title, Ui.t("Cargando juego…", "Loading game…"));
        root.addView(fade);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setPreferMinimalPostProcessing(true); // asks the TV for its game mode
        Engine.setAspect(Library.prefs(this).getInt("aspect", 0));
        Engine.setProfile(profile());
        applyFrame();
        ((InputManager) getSystemService(INPUT_SERVICE)).registerInputDeviceListener(this, main);
        boolean fresh = getIntent().getBooleanExtra("fresh", false);
        new Thread(() -> {
            String error = null;
            try {
                byte[] rom = Library.readRom(this, game);
                byte[] sram = Library.read(Library.data(this, "saves", game.id + ".srm"));
                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                int rewind = mi.totalMem < 1200L << 20 ? 24 : 96;
                if (!Engine.load(rom, sram, getFilesDir().getPath(), rewind)) error = Ui.t("Este archivo no es un juego válido.", "This file is not a valid game.");
                else {
                    lastSram = sram;
                    applyCheats();
                    byte[] auto = fresh ? null : Library.read(Library.data(this, "states", game.id + "-auto.state"));
                    if (auto != null && !Engine.loadState(auto)) Log.w("PixelCouch", "autosave not usable");
                }
            } catch (Exception e) { Log.w("PixelCouch", e); error = Ui.t("No pude abrir el juego.", "Could not open the game."); }
            String err = error;
            main.post(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (err != null) { Toast.makeText(this, err, Toast.LENGTH_LONG).show(); finish(); return; }
                ready = true;
                paused = true; // until the loading screen opens
                Library.played(this, game.id);
                view.match(Engine.fps());
                main.postDelayed(kidsClock, 60000);
                // The game starts under the loading screen, just before it opens.
                fade.opened = () -> { if (!isFinishing() && !isDestroyed() && shown && !panel.isOpen()) resumeGame(); };
                fade.finish(1250, () -> showHint(tv ? Ui.t("Atrás o Select + Start: pausa", "Back or Select + Start: pause") : Ui.t("Toca ⏸ para la pausa", "Tap ⏸ to pause")));
                main.postDelayed(saver, 30000);
            });
        }).start();
    }

    private final Runnable kidsClock = new Runnable() {
        @Override public void run() {
            if (Kids.on(PlayActivity.this) && !paused) {
                Kids.minute(PlayActivity.this);
                int left = Kids.limit(PlayActivity.this) - Kids.used(PlayActivity.this);
                if (Kids.over(PlayActivity.this)) { Toast.makeText(PlayActivity.this, Ui.t("Se acabó el tiempo de hoy", "Time is up for today"), Toast.LENGTH_LONG).show(); leave(); return; }
                if (Kids.limit(PlayActivity.this) > 0 && left == 5) showHint(Ui.t("Quedan 5 minutos", "5 minutes left"));
            }
            main.postDelayed(this, 60000);
        }
    };
    private void applyFrame() {
        Theme t = Theme.now;
        // Beside a game the base stays dark, also in the light theme.
        Engine.setFrame(Library.prefs(this).getBoolean("frame", true) ? Ui.hsl(Ui.hue(game.title), .7f, .8f) & 0xFFFFFF : -1,
            (t.light ? 0x1C1830 : t.bg) & 0xFFFFFF, t.star & 0xFFFFFF, t.style);
    }

    // ---- Controls of this game ----
    private void loadControls() {
        String[] v = Library.prefs(this).getString("map:" + game.id, "").split(",");
        for (int i = 0; i < 8; i++) {
            int k = i;
            try { if (v.length == 8) k = Integer.parseInt(v[i]); } catch (NumberFormatException ignored) {}
            pads.as[i] = k >= 0 && k < 8 ? k : i;
        }
        Engine.setTurbo(Library.prefs(this).getInt("turbo:" + game.id, 0));
    }
    private void controlsPage(int focus) {
        panel.page(Ui.t("Controles", "Controls"), Ui.t("Solo para este juego", "Only for this game"), () -> mainPage("controls"));
        panel.note(Ui.t("Elige un botón para cambiar lo que hace.", "Choose a button to change what it does."));
        View f = null;
        for (int i = 0; i < 8; i++) {
            int k = i;
            View v = panel.row(Ui.t("Botón ", "Button ") + Pads.EIGHT_NAMES[i], Pads.EIGHT_NAMES[pads.as[i]], () -> {
                pads.as[k] = (pads.as[k] + 1) % 8;
                StringBuilder b = new StringBuilder();
                for (int x : pads.as) b.append(b.length() > 0 ? "," : "").append(x);
                Library.prefs(this).edit().putString("map:" + game.id, b.toString()).apply();
                controlsPage(k);
            });
            if (i == focus) f = v;
        }
        panel.note(Ui.t("Turbo: se repite solo mientras lo mantienes.", "Turbo: repeats by itself while held."));
        int t = Library.prefs(this).getInt("turbo:" + game.id, 0);
        for (int i = 0; i < 6; i++) {
            int bit = Pads.EIGHT[i], k = 8 + i;
            View v = panel.check("Turbo " + Pads.EIGHT_NAMES[i], null, (t & bit) != 0, () -> {
                Library.prefs(this).edit().putInt("turbo:" + game.id, t ^ bit).apply();
                Engine.setTurbo(t ^ bit);
                controlsPage(k);
            });
            if (k == focus) f = v;
        }
        panel.row(Ui.t("Valores normales", "Defaults"), null, () -> { Library.prefs(this).edit().remove("map:" + game.id).remove("turbo:" + game.id).apply(); loadControls(); controlsPage(0); });
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage("controls"));
        panel.show(f);
    }
    private void touchPage(String focus) {
        android.content.SharedPreferences p = Library.prefs(this);
        panel.page(Ui.t("Pantalla", "Screen"), Ui.t("Botones en pantalla", "Screen buttons"), () -> mainPage("touch"));
        View f = null, v;
        v = panel.icon(R.drawable.i_hand).row(Ui.t("Mover los botones", "Move the buttons"), null, () -> {
            panel.hide();
            touch.setVisibility(View.VISIBLE);
            touch.setAlpha(1);
            touch.edit(true);
            showHint(Ui.t("Arrastra los botones. Atrás para terminar", "Drag the buttons. Back to finish"));
        });
        v = panel.row(Ui.t("Tamaño", "Size"), p.getInt("touchSize", 100) + " %", () -> {
            int s = p.getInt("touchSize", 100) + 10;
            if (s > 140) s = 70;
            p.edit().putInt("touchSize", s).apply();
            touch.setSize(s / 100f);
            touchPage("size");
        }); if ("size".equals(focus)) f = v;
        v = panel.row(Ui.t("Visibilidad", "Visibility"), p.getInt("touchAlpha", 80) + " %", () -> {
            int a = p.getInt("touchAlpha", 80);
            p.edit().putInt("touchAlpha", a >= 100 ? 20 : a + 20).apply();
            touchPage("alpha");
        }); if ("alpha".equals(focus)) f = v;
        panel.row(Ui.t("Posición normal", "Default layout"), null, () -> { p.edit().putInt("touchSize", 100).apply(); touch.setSize(1); touch.resetLayout(); Ui.toast(this, Ui.t("Listo", "Done")); });
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage("touch"));
        panel.show(f);
    }
    private void trashPage() {
        panel.page(Ui.t("Papelera", "Trash"), Ui.t("Partidas reemplazadas", "Replaced saves"), () -> slots(false));
        List<File> all = Backup.trashed(this, game.id);
        if (all.isEmpty()) panel.note(Ui.t("Está vacía.", "It is empty."));
        for (File f : all) {
            String name = Ui.t("Ranura ", "Slot ") + Backup.slot(f), when = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(new Date(Backup.time(f)));
            panel.slot(name, when, BitmapFactory.decodeFile(f.getPath().replace(".state", ".png")), () -> {
                byte[] d = Library.read(f);
                if (d != null && Engine.loadState(d)) { showHint(Ui.t("Partida recuperada", "Save recovered")); resumeGame(); } else Ui.toast(this, Ui.t("No se pudo cargar", "Could not load"));
            });
        }
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> slots(false));
        panel.show(null);
    }

    // ---- Saving ----
    private final Runnable saver = new Runnable() {
        @Override public void run() { saveSram(); main.postDelayed(this, 30000); }
    };
    private void saveSram() {
        if (!ready) return;
        byte[] s = Engine.sram();
        if (s == null || Arrays.equals(s, lastSram)) return;
        lastSram = s;
        File f = Library.data(this, "saves", game.id + ".srm");
        disk.execute(() -> Library.write(f, s));
    }
    private void saveState(String slot) {
        byte[] s = Engine.saveState();
        int[] pic = shot != null ? shot : Engine.screenshot();
        if (s == null) return;
        File f = Library.data(this, "states", game.id + "-" + slot + ".state"), img = Library.data(this, "shots", game.id + "-" + slot + ".png");
        disk.execute(() -> {
            if (!slot.equals("auto")) Backup.trash(this, game.id, slot); // keep what is being replaced
            Library.write(f, s);
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            Bitmap.createBitmap(pic, 2, pic[0], pic[0], pic[1], Bitmap.Config.RGB_565).compress(Bitmap.CompressFormat.PNG, 100, o);
            Library.write(img, o.toByteArray());
        });
    }

    // ---- Pause and resume ----
    private void resumeGame() {
        if (!ready) return;
        paused = false;
        shot = null;
        pads.clear();
        push();
        panel.hide();
        if (!tv) touch.animate().alpha(Library.prefs(this).getInt("touchAlpha", 80) / 100f).setDuration(200).start();
        Engine.setPaused(false);
    }
    private void pauseMenu() {
        if (!ready || paused) return;
        paused = true;
        Engine.setSpeed(1);
        Engine.setRewind(false);
        trick(0);
        openedAt = SystemClock.uptimeMillis();
        pads.clear();
        push();
        Engine.setPaused(true);
        shot = Engine.screenshot();
        saveSram();
        touch.animate().alpha(0).setDuration(150).start();
        mainPage(null);
    }
    private void mainPage(String focus) {
        panel.page(Ui.t("Pausa", "Paused"), game.title, this::resumeGame);
        View first = panel.icon(R.drawable.i_play).row(Ui.t("Continuar", "Resume"), null, this::resumeGame), f = first, v;
        v = panel.icon(R.drawable.i_save).row(Ui.t("Guardar partida", "Save game"), null, () -> slots(true)); if ("save".equals(focus)) f = v;
        v = panel.icon(R.drawable.i_load).row(Ui.t("Cargar partida", "Load game"), null, () -> slots(false)); if ("load".equals(focus)) f = v;
        v = panel.icon(R.drawable.i_picture).row(Ui.t("Imagen", "Picture"), profileName(profile()), this::picturePage); if ("picture".equals(focus)) f = v;
        int on = 0;
        for (Library.Cheat c : Library.cheats(this, game.id)) if (c.on) on++;
        v = panel.icon(R.drawable.i_bolt).row(Ui.t("Trucos", "Cheats"), on > 0 ? on + Ui.t(" activos", " on") : null, () -> cheatsPage(-1)); if ("cheats".equals(focus)) f = v;
        v = panel.icon(R.drawable.i_sliders).row(Ui.t("Controles de este juego", "Controls for this game"), null, () -> controlsPage(0)); if ("controls".equals(focus)) f = v;
        v = panel.icon(R.drawable.i_pad).row(Ui.t("Mandos", "Controllers"), null, this::padsPage); if ("pads".equals(focus)) f = v;
        if (!tv) { v = panel.icon(R.drawable.i_hand).row(Ui.t("Botones en pantalla", "Screen buttons"), null, () -> touchPage(null)); if ("touch".equals(focus)) f = v; }
        panel.icon(R.drawable.i_restart).row(Ui.t("Reiniciar juego", "Restart game"), null, () -> { Engine.reset(); resumeGame(); });
        panel.icon(R.drawable.i_exit).row(Ui.t("Salir a la biblioteca", "Back to library"), null, this::leave);
        panel.icon(R.drawable.i_power).row(Ui.t("Cerrar PixelCouch", "Close PixelCouch"), null, this::finishAffinity); // saves on the way out
        panel.show(f);
    }
    private void leave() {
        finish();
        overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
    }
    private void slots(boolean save) {
        panel.page(save ? Ui.t("Guardar", "Save") : Ui.t("Cargar", "Load"), save ? Ui.t("Elige dónde guardar", "Choose where to save") : Ui.t("Elige qué cargar", "Choose what to load"), () -> mainPage(save ? "save" : "load"));
        for (String s : new String[]{"auto", "1", "2", "3", "4", "5", "6", "7", "8"}) {
            if (save && s.equals("auto")) continue;
            File f = Library.data(this, "states", game.id + "-" + s + ".state");
            if (!save && !f.exists()) continue;
            Bitmap b = f.exists() ? BitmapFactory.decodeFile(Library.data(this, "shots", game.id + "-" + s + ".png").getPath()) : null;
            String when = f.exists() ? DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(new Date(f.lastModified())) : Ui.t("Vacía", "Empty");
            panel.slot(s.equals("auto") ? Ui.t("Autoguardado", "Autosave") : Ui.t("Ranura ", "Slot ") + s, when, b, () -> {
                if (save) { saveState(s); showHint(Ui.t("Partida guardada", "Game saved")); resumeGame(); return; }
                byte[] d = Library.read(f);
                if (d != null && Engine.loadState(d)) { showHint(Ui.t("Partida cargada", "Game loaded")); resumeGame(); }
                else Ui.toast(this, Ui.t("No se pudo cargar", "Could not load"));
            });
        }
        if (!save) panel.icon(R.drawable.i_trash).row(Ui.t("Papelera de partidas", "Replaced saves"), String.valueOf(Backup.trashed(this, game.id).size()), this::trashPage);
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage(save ? "save" : "load"));
        panel.show(null);
    }

    // ---- Picture ----
    private int profile() {
        SharedPreferences p = Library.prefs(this);
        return p.getInt("profile:" + game.id, p.getInt("profile", Engine.ENHANCED));
    }
    private static String profileName(int p) {
        return new String[]{Ui.t("Mejora", "Enhanced"), Ui.t("Antiguo", "Retro TV"), Ui.t("TV curva", "Curved TV"), Ui.t("Suave", "Soft"), "Original"}[p];
    }
    private void picturePage() {
        String[] notes = {Ui.t("Automático: bordes suaves y más color", "Automatic: smooth edges and richer color"), Ui.t("Líneas de una TV antigua", "Old TV scanlines"),
            Ui.t("TV antigua de vidrio curvo", "Old TV with curved glass"), Ui.t("Suavizado simple", "Simple smoothing"), Ui.t("Píxeles limpios", "Clean pixels")};
        panel.page(Ui.t("Imagen", "Picture"), Ui.t("Cómo se ve este juego", "How this game looks"), () -> mainPage("picture"));
        View f = null;
        for (int i = 0; i < 5; i++) {
            int k = i;
            View v = panel.check(profileName(i), notes[i], profile() == i, () -> {
                Library.prefs(this).edit().putInt("profile:" + game.id, k).apply();
                Engine.setProfile(k);
                picturePage();
            });
            if (profile() == i) f = v;
        }
        panel.icon(R.drawable.i_check).row(Ui.t("Usar en todos los juegos", "Use for all games"), null, () -> {
            SharedPreferences p = Library.prefs(this);
            SharedPreferences.Editor e = p.edit().putInt("profile", profile());
            for (String k : p.getAll().keySet()) if (k.startsWith("profile:")) e.remove(k);
            e.apply();
            Ui.toast(this, Ui.t("Listo, en todos los juegos", "Done, for all games"));
        });
        int a = Library.prefs(this).getInt("aspect", 0);
        panel.row(Ui.t("Tamaño", "Size"), new String[]{"4:3", Ui.t("Píxel exacto", "Whole pixels"), Ui.t("Completa", "Full")}[a], () -> {
            int n = (a + 1) % 3;
            Library.prefs(this).edit().putInt("aspect", n).apply();
            Engine.setAspect(n);
            picturePage();
        });
        boolean fr = Library.prefs(this).getBoolean("frame", true);
        panel.row(Ui.t("Marco a los lados", "Side art"), fr ? Ui.t("Sí", "On") : "No", () -> { Library.prefs(this).edit().putBoolean("frame", !fr).apply(); applyFrame(); picturePage(); });
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage("picture"));
        panel.show(f);
    }

    // ---- Cheats ----
    private void applyCheats() {
        List<String> on = new ArrayList<>();
        for (Library.Cheat c : Library.cheats(this, game.id)) if (c.on) on.add(c.code);
        Engine.setCheats(on.toArray(new String[0]));
    }
    private void cheatsPage(int focus) {
        List<Library.Cheat> list = Library.cheats(this, game.id);
        panel.page(Ui.t("Trucos", "Cheats"), Ui.t("Trucos de este juego", "Cheats for this game"), () -> mainPage("cheats"));
        View f = null;
        for (int i = 0; i < list.size(); i++) {
            Library.Cheat c = list.get(i);
            int k = i;
            View v = panel.check(c.name, c.code, c.on, () -> { c.on = !c.on; Library.saveCheats(this, game.id, list); applyCheats(); cheatsPage(k); });
            v.setOnLongClickListener(x -> {
                new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert).setTitle(Ui.t("¿Borrar este truco?", "Delete this cheat?")).setMessage(c.name)
                    .setPositiveButton(Ui.t("Borrar", "Delete"), (d, w) -> { list.remove(k); Library.saveCheats(this, game.id, list); applyCheats(); cheatsPage(0); })
                    .setNegativeButton(Ui.t("Cancelar", "Cancel"), null).show();
                return true;
            });
            if (i == focus) f = v;
        }
        panel.note(list.isEmpty() ? Ui.t("Aún no hay trucos.", "No cheats yet.") : Ui.t("Mantén pulsado un truco para borrarlo.", "Hold a cheat to delete it."));
        panel.icon(R.drawable.i_plus).row(Ui.t("Agregar truco", "Add cheat"), null, () -> addCheat(list));
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage("cheats"));
        panel.show(f);
    }
    private void addCheat(List<Library.Cheat> list) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int p = Ui.px(this, 20);
        box.setPadding(p, p / 2, p, 0);
        EditText name = new EditText(this), code = new EditText(this);
        name.setHint(Ui.t("Nombre: Vidas infinitas", "Name: Infinite lives"));
        code.setHint(Ui.t("Código: 7E0019:05 o DD62-6D07", "Code: 7E0019:05 or DD62-6D07"));
        for (EditText e : new EditText[]{name, code}) { e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS); e.setSingleLine(); box.addView(e); }
        AlertDialog d = new AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert).setTitle(Ui.t("Nuevo truco", "New cheat")).setView(box)
            .setPositiveButton(Ui.t("Agregar", "Add"), null).setNegativeButton(Ui.t("Cancelar", "Cancel"), null).create();
        d.show();
        d.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String k = Library.cleanCode(code.getText().toString());
            if (k.isEmpty()) { code.setError(Ui.t("Código no válido", "Wrong code")); return; }
            Library.Cheat c = new Library.Cheat();
            c.code = k; c.on = true; c.name = name.getText().toString().trim().isEmpty() ? k : name.getText().toString().trim();
            list.add(c);
            Library.saveCheats(this, game.id, list);
            applyCheats();
            d.dismiss();
            cheatsPage(list.size() - 1);
        });
    }

    // ---- Controllers ----
    private void padsPage() {
        teaching = null;
        panel.page(Ui.t("Mandos", "Controllers"), Ui.t("Mandos conectados", "Connected controllers"), () -> mainPage("pads"));
        List<InputDevice> list = Pads.connected();
        List<String> direct = UsbPad.names();
        panel.note(list.isEmpty() && direct.isEmpty() ? Ui.t("No hay mandos. Conecta uno por USB o Bluetooth.", "No controllers. Connect one by USB or Bluetooth.")
            : Ui.t("¿Algún botón no responde bien? Elige tu mando y enséñale los botones.", "A button is wrong? Pick your controller and teach it."));
        for (String n : direct) panel.icon(R.drawable.i_pad).row(n, Ui.t("Listo", "Ready"), () -> controlsPage(0));
        for (InputDevice d : list) panel.row(d.getName(), Ui.t("Configurar", "Set up"), () -> startTeaching(d));
        if (!list.isEmpty()) panel.row(Ui.t("Volver a los valores normales", "Back to defaults"), null, () -> { for (InputDevice d : list) pads.forget(d); Ui.toast(this, Ui.t("Listo", "Done")); });
        panel.row(Ui.t("Abrir Bluetooth", "Open Bluetooth"), null, () -> { try { startActivity(new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS)); } catch (Exception e) { Ui.toast(this, Ui.t("Ábrelo desde los ajustes", "Open it from settings")); } });
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, () -> mainPage("pads"));
        panel.show(null);
    }
    private void startTeaching(InputDevice d) { teachPad = d; teaching = new LinkedHashMap<>(); teachStep = 0; teachPage(); }
    private final Runnable skip = () -> { if (teaching != null) nextTeach(); };
    private void teachPage() {
        panel.page(Ui.t("Configurar mando", "Set up controller"), Ui.t("Pulsa ", "Press ") + TEACH_NAMES[teachStep], this::padsPage);
        panel.note((teachStep + 1) + " / " + TEACH.length + "\n" + teachPad.getName() + "\n\n" + Ui.t("Si tu mando no tiene ese botón, espera 6 segundos.", "If your controller lacks that button, wait 6 seconds."));
        panel.show(null);
        main.removeCallbacks(skip);
        main.postDelayed(skip, 6000);
    }
    private void nextTeach() {
        main.removeCallbacks(skip);
        if (++teachStep < TEACH.length) { teachPage(); return; }
        if (!teaching.isEmpty()) { pads.teach(teachPad, teaching); Ui.toast(this, Ui.t("Mando guardado", "Controller saved")); }
        padsPage();
    }

    // ---- Input ----
    private int before;
    private void push() {
        int a = pads.raw(0), b = pads.raw(1), all = a | b;
        Engine.setButtons(0, pads.state(0) & 0xFFFF);
        Engine.setButtons(1, pads.state(1) & 0xFFFF);
        int ch = all ^ before;
        before = all;
        if (paused || !ready) return;
        if ((ch & Pads.FAST) != 0) Engine.setSpeed((all & Pads.FAST) != 0 ? 3 : 1);
        if ((ch & Pads.REWIND) != 0) Engine.setRewind((all & Pads.REWIND) != 0);
        if ((ch & (Pads.FAST | Pads.REWIND)) != 0) trick((all & Pads.REWIND) != 0 ? R.drawable.i_rewind : (all & Pads.FAST) != 0 ? R.drawable.i_fast : 0);
        int combo = Engine.SELECT | Engine.START;
        if (((all & Pads.PAUSE) != 0 && (ch & Pads.PAUSE) != 0) || ((a & combo) == combo || (b & combo) == combo) && (ch & combo) != 0) pauseMenu();
    }
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (touch.editing()) {
            if (k == KeyEvent.KEYCODE_BACK || k == KeyEvent.KEYCODE_ESCAPE) { if (e.getAction() == KeyEvent.ACTION_UP) { touch.edit(false); touch.animate().alpha(0).setDuration(150).start(); touchPage(null); } return true; }
            return super.dispatchKeyEvent(e);
        }
        if (teaching != null) {
            if (k == KeyEvent.KEYCODE_BACK && !Pads.isPad(e.getDevice())) { if (e.getAction() == KeyEvent.ACTION_UP) padsPage(); return true; }
            boolean mine = e.getDeviceId() == teachPad.getId();
            boolean dpad = k >= KeyEvent.KEYCODE_DPAD_UP && k <= KeyEvent.KEYCODE_DPAD_RIGHT;
            if (mine && !dpad && e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0 && !teaching.containsKey(k)) { teaching.put(k, TEACH[teachStep]); nextTeach(); }
            return true;
        }
        if (!paused && ready) {
            if (Pads.isPad(e.getDevice()) || Pads.isPadKey(k) || e.getDeviceId() >= UsbPad.FIRST_ID) hideTouch();
            if (pads.key(e) >= 0) { if (e.getRepeatCount() == 0) push(); return true; }
            return super.dispatchKeyEvent(e);
        }
        // In menus every controller behaves the same, also the ones with unusual buttons.
        int bit = Pads.isPadKey(k) ? pads.map(k, e.getDevice()) : 0;
        if (bit == Engine.B) return super.dispatchKeyEvent(copy(e, KeyEvent.KEYCODE_DPAD_CENTER));
        if (bit == Engine.A || bit == Engine.START || bit == Pads.PAUSE) { if (e.getAction() == KeyEvent.ACTION_UP && e.getDownTime() > openedAt) panel.back(); return true; }
        if (k == KeyEvent.KEYCODE_BACK || k == KeyEvent.KEYCODE_ESCAPE) { if (e.getAction() == KeyEvent.ACTION_UP && ready && e.getDownTime() > openedAt) panel.back(); else if (!ready) return super.dispatchKeyEvent(e); return true; }
        return super.dispatchKeyEvent(e);
    }
    private long openedAt; // the press that opened the menu must not close it when released
    static KeyEvent copy(KeyEvent e, int k) { return new KeyEvent(e.getDownTime(), e.getEventTime(), e.getAction(), k, e.getRepeatCount(), e.getMetaState(), e.getDeviceId(), 0, e.getFlags(), e.getSource()); }
    @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if (!paused && ready && pads.motion(e)) { hideTouch(); push(); return true; }
        return super.dispatchGenericMotionEvent(e);
    }
    private void hideTouch() { if (touch.getVisibility() == View.VISIBLE) touch.setVisibility(View.GONE); }
    @Override public boolean dispatchTouchEvent(MotionEvent e) {
        if (touch.getVisibility() != View.VISIBLE && !panel.isOpen() && e.getActionMasked() == MotionEvent.ACTION_DOWN) { touch.setVisibility(View.VISIBLE); touch.setAlpha(Library.prefs(this).getInt("touchAlpha", 80) / 100f); }
        return super.dispatchTouchEvent(e);
    }
    @Override public void onInputDeviceAdded(int id) {
        InputDevice d = InputDevice.getDevice(id);
        if (Pads.isPad(d)) showHint("🎮 " + d.getName());
    }
    @Override public void onInputDeviceRemoved(int id) { if (pads.removed(id)) { push(); pauseMenu(); Ui.toast(this, Ui.t("Mando desconectado", "Controller disconnected")); } }
    @Override public void onInputDeviceChanged(int id) {}
    @Override public void padsChanged() {}
    void usbRemoved(int id) { pads.release(id); push(); pauseMenu(); Ui.toast(this, Ui.t("Mando desconectado", "Controller disconnected")); }

    /** Small sign in the corner while it is held. It only changes when the button does, so it costs nothing. */
    private void trick(int icon) {
        if (icon == 0) { trick.setVisibility(View.GONE); return; }
        trick.setCompoundDrawables(Ui.icon(this, icon, 20), null, null, null);
        trick.setText(icon == R.drawable.i_fast ? Ui.t("Avanzando", "Forward") : Ui.t("Retrocediendo", "Rewinding"));
        trick.setVisibility(View.VISIBLE);
    }
    private TextView trick;
    private void showHint(String s) {
        hint.setText(s);
        hint.animate().cancel();
        hint.setTranslationY(-Ui.px(this, 16));
        hint.animate().alpha(1).translationY(0).setStartDelay(0).setDuration(220).setInterpolator(Ui.OUT)
            .withEndAction(() -> hint.animate().alpha(0).setStartDelay(1500).setDuration(300).start()).start();
    }

    // ---- Lifecycle ----
    private boolean shown;
    @Override protected void onResume() {
        super.onResume();
        shown = true;
        if (game != null) UsbPad.attach(this);
        if (view != null) view.onResume();
        Music.here(this, Music.inGame(this));
    }
    @Override protected void onPause() {
        UsbPad.detach(this);
        shown = false;
        if (ready) {
            if (!paused) pauseMenu();
            saveState("auto");
            saveSram();
        }
        paused = true;
        if (!(isFinishing() && Music.inGame(this))) Music.here(this, false);
        if (view != null) view.onPause();
        super.onPause();
    }
    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) Ui.immersive(this); }
    @Override protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        ((InputManager) getSystemService(INPUT_SERVICE)).unregisterInputDeviceListener(this);
        if (game != null && isFinishing()) Engine.unload();
        super.onDestroy();
    }
}
