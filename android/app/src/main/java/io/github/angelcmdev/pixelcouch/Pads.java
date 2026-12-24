package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.content.SharedPreferences;
import android.view.*;
import java.util.*;

/**
 * Controllers of any brand, wired or wireless. Known ones work straight away; the rest can be taught button by button,
 * and the app remembers each model. Two players.
 */
final class Pads {
    static final int FAST = 1 << 16, REWIND = 1 << 17, PAUSE = 1 << 18;
    private final Context c;
    private final Map<Integer, Integer> keys = new HashMap<>(), axes = new HashMap<>(), ports = new HashMap<>();
    private final Map<Integer, Map<Integer, Integer>> custom = new HashMap<>();
    int touch;

    Pads(Context c) { this.c = c; }

    static boolean isPad(InputDevice d) {
        if (d == null || d.isVirtual() || UsbPad.owns(d)) return false;
        int s = d.getSources();
        return (s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD || (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
    }
    /** TV remotes and receivers also say they are gamepads: a real one has sticks or arrows with axes, and buttons. */
    static boolean real(InputDevice d) {
        if (!isPad(d) || (d.getSources() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK) return false;
        boolean[] has = d.hasKeys(KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_1);
        return has[0] || has[1];
    }
    /** Keys that only a game controller sends, even when the device describes itself badly. */
    static boolean isPadKey(int k) { return KeyEvent.isGamepadButton(k); }
    private static String model(InputDevice d) { return "pad:" + d.getVendorId() + ":" + d.getProductId() + ":" + d.getName(); }

    private Map<Integer, Integer> taught(InputDevice d) {
        if (d == null) return Collections.emptyMap();
        return custom.computeIfAbsent(d.getId(), x -> {
            Map<Integer, Integer> m = new HashMap<>();
            for (String p : Library.prefs(c).getString(model(d), "").split(",")) {
                String[] kv = p.split("=");
                if (kv.length == 2) try { m.put(Integer.parseInt(kv[0]), Integer.parseInt(kv[1])); } catch (NumberFormatException ignored) {}
            }
            return m;
        });
    }
    void teach(InputDevice d, Map<Integer, Integer> map) {
        StringBuilder b = new StringBuilder();
        for (Map.Entry<Integer, Integer> e : map.entrySet()) b.append(b.length() > 0 ? "," : "").append(e.getKey()).append('=').append(e.getValue());
        Library.prefs(c).edit().putString(model(d), b.toString()).apply();
        custom.remove(d.getId());
    }
    void forget(InputDevice d) { Library.prefs(c).edit().remove(model(d)).apply(); custom.remove(d.getId()); }

    /** The SNES button (or shortcut) for a key, 0 when it means nothing here. */
    int map(int key, InputDevice d) {
        Integer own = taught(d).get(key);
        if (own != null) return own;
        boolean pad = isPad(d);
        switch (key) {
            // By position: the lower button is SNES B, the right one is A.
            case KeyEvent.KEYCODE_BUTTON_A: return Engine.B;
            case KeyEvent.KEYCODE_BUTTON_B: return Engine.A;
            case KeyEvent.KEYCODE_BUTTON_X: return Engine.Y;
            case KeyEvent.KEYCODE_BUTTON_Y: return Engine.X;
            case KeyEvent.KEYCODE_BUTTON_C: return Engine.A;
            case KeyEvent.KEYCODE_BUTTON_L1: case KeyEvent.KEYCODE_BUTTON_Z: return Engine.L;
            case KeyEvent.KEYCODE_BUTTON_R1: return Engine.R;
            case KeyEvent.KEYCODE_BUTTON_L2: return REWIND;
            case KeyEvent.KEYCODE_BUTTON_R2: return FAST;
            case KeyEvent.KEYCODE_BUTTON_START: return Engine.START;
            case KeyEvent.KEYCODE_BUTTON_SELECT: return Engine.SELECT;
            case KeyEvent.KEYCODE_BUTTON_MODE: return PAUSE;
            // Unbranded USB pads number their buttons like this.
            case KeyEvent.KEYCODE_BUTTON_1: return Engine.X;
            case KeyEvent.KEYCODE_BUTTON_2: return Engine.A;
            case KeyEvent.KEYCODE_BUTTON_3: return Engine.B;
            case KeyEvent.KEYCODE_BUTTON_4: return Engine.Y;
            case KeyEvent.KEYCODE_BUTTON_5: return Engine.L;
            case KeyEvent.KEYCODE_BUTTON_6: return Engine.R;
            case KeyEvent.KEYCODE_BUTTON_7: return REWIND;
            case KeyEvent.KEYCODE_BUTTON_8: return FAST;
            case KeyEvent.KEYCODE_BUTTON_9: return Engine.SELECT;
            case KeyEvent.KEYCODE_BUTTON_10: return Engine.START;
            case KeyEvent.KEYCODE_DPAD_UP: return Engine.UP;
            case KeyEvent.KEYCODE_DPAD_DOWN: return Engine.DOWN;
            case KeyEvent.KEYCODE_DPAD_LEFT: return Engine.LEFT;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return Engine.RIGHT;
            case KeyEvent.KEYCODE_BACK: return pad ? Engine.SELECT : PAUSE; // some pads send "back" for Select
            case KeyEvent.KEYCODE_ESCAPE: case KeyEvent.KEYCODE_MENU: return PAUSE;
            // TV remote
            case KeyEvent.KEYCODE_DPAD_CENTER: return Engine.B;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_MEDIA_PLAY: return Engine.START;
            case KeyEvent.KEYCODE_PROG_RED: return Engine.A;
            case KeyEvent.KEYCODE_PROG_GREEN: return Engine.Y;
            case KeyEvent.KEYCODE_PROG_YELLOW: return Engine.START;
            case KeyEvent.KEYCODE_PROG_BLUE: return Engine.X;
            // Keyboard, as in the Windows app
            case KeyEvent.KEYCODE_Z: return Engine.A;
            case KeyEvent.KEYCODE_X: return Engine.B;
            case KeyEvent.KEYCODE_A: return Engine.X;
            case KeyEvent.KEYCODE_S: return Engine.Y;
            case KeyEvent.KEYCODE_Q: return Engine.L;
            case KeyEvent.KEYCODE_E: return Engine.R;
            case KeyEvent.KEYCODE_ENTER: return Engine.START;
            case KeyEvent.KEYCODE_V: return Engine.SELECT;
            case KeyEvent.KEYCODE_SPACE: return FAST;
            case KeyEvent.KEYCODE_DEL: return REWIND;
            default: return 0;
        }
    }
    /** Returns the buttons held by this device now, or -1 if the key is not for the game. */
    int key(KeyEvent e) {
        int bit = map(e.getKeyCode(), e.getDevice());
        if (bit == 0) return -1;
        int id = e.getDeviceId(), now = keys.getOrDefault(id, 0);
        now = e.getAction() == KeyEvent.ACTION_DOWN ? now | bit : now & ~bit;
        keys.put(id, now);
        port(id, e.getDevice());
        return now;
    }
    boolean motion(MotionEvent e) {
        if ((e.getSource() & InputDevice.SOURCE_JOYSTICK) != InputDevice.SOURCE_JOYSTICK || e.getAction() != MotionEvent.ACTION_MOVE) return false;
        InputDevice d = e.getDevice();
        int m = dir(axis(e, d, MotionEvent.AXIS_HAT_X), axis(e, d, MotionEvent.AXIS_HAT_Y)) | dir(axis(e, d, MotionEvent.AXIS_X), axis(e, d, MotionEvent.AXIS_Y));
        // Some controllers report the triggers only as axes.
        if (Math.max(axis(e, d, MotionEvent.AXIS_LTRIGGER), axis(e, d, MotionEvent.AXIS_BRAKE)) > .5f) m |= REWIND;
        if (Math.max(axis(e, d, MotionEvent.AXIS_RTRIGGER), axis(e, d, MotionEvent.AXIS_GAS)) > .5f) m |= FAST;
        axes.put(e.getDeviceId(), m);
        if (m != 0) port(e.getDeviceId(), d);
        return true;
    }
    /** Axis value with its resting zone removed; worn sticks do not drift. */
    private static float axis(MotionEvent e, InputDevice d, int a) {
        InputDevice.MotionRange r = d == null ? null : d.getMotionRange(a, e.getSource());
        if (r == null) return 0;
        float mid = (r.getMax() + r.getMin()) / 2, half = (r.getMax() - r.getMin()) / 2;
        boolean trigger = a == MotionEvent.AXIS_LTRIGGER || a == MotionEvent.AXIS_RTRIGGER || a == MotionEvent.AXIS_BRAKE || a == MotionEvent.AXIS_GAS;
        float v = trigger ? (e.getAxisValue(a) - r.getMin()) / Math.max(.01f, r.getRange()) : (e.getAxisValue(a) - mid) / Math.max(.01f, half);
        return Math.abs(v) < Math.max(.3f, r.getFlat() / Math.max(.01f, half)) ? 0 : v;
    }
    /** Eight directions with equal room for diagonals. */
    private static int dir(float x, float y) {
        if (x * x + y * y < .2f) return 0;
        int m = 0;
        float ax = Math.abs(x), ay = Math.abs(y);
        if (ax > ay * .41f) m |= x < 0 ? Engine.LEFT : Engine.RIGHT;
        if (ay > ax * .41f) m |= y < 0 ? Engine.UP : Engine.DOWN;
        return m;
    }
    /** The first controller used is player 1, the next one player 2. Remote, keyboard and touch are player 1. */
    private int port(int id, InputDevice d) {
        if (!isPad(d) && id < UsbPad.FIRST_ID) return 0;
        Integer p = ports.get(id);
        if (p == null) ports.put(id, p = ports.containsValue(0) ? 1 : 0);
        return p;
    }
    /** Per game: what each of the SNES buttons acts as. */
    static final int[] EIGHT = {Engine.A, Engine.B, Engine.X, Engine.Y, Engine.L, Engine.R, Engine.SELECT, Engine.START};
    static final String[] EIGHT_NAMES = {"A", "B", "X", "Y", "L", "R", "Select", "Start"};
    final int[] as = {0, 1, 2, 3, 4, 5, 6, 7};
    private int remap(int m) {
        int out = m;
        for (int b : EIGHT) out &= ~b;
        for (int i = 0; i < 8; i++) if ((m & EIGHT[i]) != 0) out |= EIGHT[as[i]];
        return out;
    }
    int state(int port) { return remap(raw(port)); }
    /** Before the game's own changes, so shortcuts such as Select + Start always work. */
    int raw(int port) {
        int m = port == 0 ? touch : 0;
        Set<Integer> ids = new HashSet<>(keys.keySet());
        ids.addAll(axes.keySet());
        for (int id : ids) if (ports.getOrDefault(id, 0) == port) m |= keys.getOrDefault(id, 0) | axes.getOrDefault(id, 0);
        // Opposite directions at once confuse some games.
        if ((m & 0xC0) == 0xC0) m &= ~0xC0;
        if ((m & 0x30) == 0x30) m &= ~0x30;
        return m;
    }
    void release(int id) { keys.remove(id); axes.remove(id); ports.remove(id); }
    void clear() { keys.clear(); axes.clear(); touch = 0; }
    boolean removed(int id) { keys.remove(id); axes.remove(id); custom.remove(id); return ports.remove(id) != null; }
    static List<InputDevice> connected() {
        List<InputDevice> out = new ArrayList<>();
        for (int id : InputDevice.getDeviceIds()) { InputDevice d = InputDevice.getDevice(id); if (isPad(d)) out.add(d); }
        return out;
    }
}
