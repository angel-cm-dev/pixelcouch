package io.github.angelcmdev.pixelcouch;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.*;
import android.hardware.usb.*;
import android.os.*;
import android.util.Log;
import android.view.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.TimeoutException;

/**
 * Xbox 360 style controllers that Android itself does not know (many 2.4 GHz receivers): reads them directly by USB
 * and turns their buttons into the same keys as any other controller. Main thread only, except the reading loop.
 */
final class UsbPad {
    private UsbPad() {}
    static final int FIRST_ID = 90000;
    private static final String ASK = "io.github.angelcmdev.pixelcouch.USB";
    private static final Handler main = new Handler(Looper.getMainLooper());
    /** Does not wait behind the drawing of the interface. */
    private static final Handler quick = Build.VERSION.SDK_INT >= 28 ? Handler.createAsync(Looper.getMainLooper()) : main;
    private static final Map<String, Pad> pads = new LinkedHashMap<>();
    private static final Set<String> asked = new HashSet<>();
    private static Context app;
    private static Activity screen;
    private static UsbManager usb;

    // Every button as the key Android uses for it.
    private static final int[][] KEYS = {{XInput.UP, KeyEvent.KEYCODE_DPAD_UP}, {XInput.DOWN, KeyEvent.KEYCODE_DPAD_DOWN}, {XInput.LEFT, KeyEvent.KEYCODE_DPAD_LEFT}, {XInput.RIGHT, KeyEvent.KEYCODE_DPAD_RIGHT},
        {XInput.START, KeyEvent.KEYCODE_BUTTON_START}, {XInput.SELECT, KeyEvent.KEYCODE_BUTTON_SELECT}, {XInput.L3, KeyEvent.KEYCODE_BUTTON_THUMBL}, {XInput.R3, KeyEvent.KEYCODE_BUTTON_THUMBR},
        {XInput.LB, KeyEvent.KEYCODE_BUTTON_L1}, {XInput.RB, KeyEvent.KEYCODE_BUTTON_R1}, {XInput.GUIDE, KeyEvent.KEYCODE_BUTTON_MODE}, {XInput.A, KeyEvent.KEYCODE_BUTTON_A}, {XInput.B, KeyEvent.KEYCODE_BUTTON_B},
        {XInput.X, KeyEvent.KEYCODE_BUTTON_X}, {XInput.Y, KeyEvent.KEYCODE_BUTTON_Y}, {XInput.LT, KeyEvent.KEYCODE_BUTTON_L2}, {XInput.RT, KeyEvent.KEYCODE_BUTTON_R2}};

    private static final class Pad {
        UsbDevice device;
        UsbDeviceConnection link;
        UsbInterface face;
        UsbEndpoint in;
        boolean wireless;
        volatile boolean stop;
        int id, now;
        final Map<Integer, Long> since = new HashMap<>();
        final Map<Integer, Integer> repeats = new HashMap<>();
    }
    interface Changed { void padsChanged(); }

    // ---- Screens ----
    static void attach(Activity a) {
        if (app == null) {
            app = a.getApplicationContext();
            usb = (UsbManager) app.getSystemService(Context.USB_SERVICE);
            app.getPackageManager().setComponentEnabledSetting(new ComponentName(app, UsbAttachActivity.class),
                Ui.isTv(app) ? android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED : android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED, android.content.pm.PackageManager.DONT_KILL_APP);
            IntentFilter f = new IntentFilter(UsbManager.ACTION_USB_DEVICE_ATTACHED);
            f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
            f.addAction(ASK);
            BroadcastReceiver r = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) {
                    UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                    if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction())) { if (d != null) { asked.remove(d.getDeviceName()); close(d.getDeviceName()); } }
                    else look();
                }
            };
            if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(r, f, Context.RECEIVER_NOT_EXPORTED);
            else app.registerReceiver(r, f);
        }
        screen = a;
        main.removeCallbacks(rest);
        look();
    }
    static void detach(Activity a) {
        if (screen != a) return;
        for (Pad p : pads.values()) apply(p, 0); // lets go of everything in the screen that leaves
        screen = null;
        main.postDelayed(rest, 4000); // not while one screen opens another
    }
    private static final Runnable rest = () -> { if (screen == null) for (String n : new ArrayList<>(pads.keySet())) close(n); };
    static List<String> names() {
        List<String> out = new ArrayList<>();
        for (Pad p : pads.values()) out.add(name(p.device));
        return out;
    }
    /** The extra "keyboard" that these receivers also announce is not another player. */
    static boolean owns(InputDevice i) {
        for (Pad p : pads.values()) if (p.device != null && i.getVendorId() == p.device.getVendorId() && i.getProductId() == p.device.getProductId()) return true;
        return false;
    }
    private static String name(UsbDevice d) { String n = d.getProductName(); return n == null || n.trim().isEmpty() ? "Xbox 360" : n.trim(); }

    // ---- Finding and opening ----
    private static UsbInterface face(UsbDevice d) {
        for (int i = 0; i < d.getInterfaceCount(); i++) {
            UsbInterface f = d.getInterface(i);
            if (f.getInterfaceClass() == 255 && f.getInterfaceSubclass() == 93 && (f.getInterfaceProtocol() == 1 || f.getInterfaceProtocol() == 129)) return f;
        }
        return null;
    }
    /** The ones Android already reads are left to Android. */
    private static boolean known(UsbDevice d) {
        for (InputDevice i : Pads.connected()) if (i.getVendorId() == d.getVendorId() && i.getProductId() == d.getProductId()
            && (i.getSources() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD && i.hasKeys(KeyEvent.KEYCODE_BUTTON_A, KeyEvent.KEYCODE_BUTTON_START)[0]) return true;
        return false;
    }
    private static void look() {
        if (screen == null || usb == null) return;
        for (UsbDevice d : usb.getDeviceList().values()) {
            if (face(d) == null || pads.containsKey(d.getDeviceName()) || known(d)) continue;
            if (usb.hasPermission(d)) { open(d); continue; }
            if (!asked.add(d.getDeviceName())) continue; // asked already: a "no" is respected
            Intent i = new Intent(ASK).setPackage(app.getPackageName());
            usb.requestPermission(d, PendingIntent.getBroadcast(app, 0, i, Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0));
        }
    }
    private static void open(UsbDevice d) {
        Pad p = new Pad();
        p.device = d;
        p.face = face(d);
        p.wireless = p.face.getInterfaceProtocol() == 129;
        UsbEndpoint out = null;
        for (int i = 0; i < p.face.getEndpointCount(); i++) {
            UsbEndpoint e = p.face.getEndpoint(i);
            if (e.getType() != UsbConstants.USB_ENDPOINT_XFER_INT) continue;
            if (e.getDirection() == UsbConstants.USB_DIR_IN) { if (p.in == null) p.in = e; } else if (out == null) out = e;
        }
        if (p.in == null) return;
        p.link = usb.openDevice(d);
        if (p.link == null || !p.link.claimInterface(p.face, true)) {
            Log.w("PixelCouch", "controller could not be opened");
            if (p.link != null) p.link.close();
            return;
        }
        for (p.id = FIRST_ID; taken(p.id); ) p.id++;
        pads.put(d.getDeviceName(), p);
        UsbEndpoint led = out;
        new Thread(() -> read(p, led), "usb-pad").start();
        Log.i("PixelCouch", "usb controller ready: " + name(d));
        Ui.toast(screen, "🎮 " + Ui.t("Mando listo", "Controller ready"));
        changed();
    }
    private static boolean taken(int id) { for (Pad p : pads.values()) if (p.id == id) return true; return false; }
    private static void changed() { if (screen instanceof Changed) ((Changed) screen).padsChanged(); }
    private static void close(String n) {
        Pad p = pads.remove(n);
        if (p == null) return;
        p.stop = true;
        apply(p, 0);
        if (screen instanceof PlayActivity) ((PlayActivity) screen).usbRemoved(p.id);
        changed();
    }
    private static void read(Pad p, UsbEndpoint led) {
        android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_DISPLAY);
        byte[] hello = new byte[20];
        if (!p.wireless) p.link.controlTransfer(0xC1, 1, 0x100, 0, hello, 20, 200); // some copies only start after this
        if (led != null) {
            byte[] light = p.wireless ? new byte[]{0, 0, 8, 0x42, 0, 0, 0, 0, 0, 0, 0, 0} : new byte[]{1, 3, 6};
            p.link.bulkTransfer(led, light, light.length, 200);
        }
        UsbRequest q = new UsbRequest();
        boolean ok = q.initialize(p.link, p.in);
        ByteBuffer b = ByteBuffer.allocate(Math.max(32, p.in.getMaxPacketSize()));
        boolean waiting = false;
        int last = 0;
        while (ok && !p.stop) {
            try {
                if (!waiting) { b.clear(); if (!q.queue(b)) break; waiting = true; }
                if (p.link.requestWait(500) == null) break;
                waiting = false;
                int m = XInput.decode(b.array(), b.position(), p.wireless);
                if (m < 0 || m == last) continue;
                last = m;
                int now = m;
                quick.post(() -> { if (!p.stop) apply(p, now); });
            } catch (TimeoutException e) { // nothing pressed: keep waiting for the same report
            } catch (RuntimeException e) { Log.w("PixelCouch", "controller", e); break; }
        }
        if (waiting) q.cancel();
        q.close();
        p.link.releaseInterface(p.face);
        p.link.close();
        main.post(() -> { if (pads.get(p.device.getDeviceName()) == p) close(p.device.getDeviceName()); });
    }

    // ---- Buttons ----
    private static void apply(Pad p, int now) {
        int ch = p.now ^ now;
        p.now = now;
        for (int[] k : KEYS) if ((ch & k[0]) != 0) {
            boolean on = (now & k[0]) != 0;
            long t = SystemClock.uptimeMillis();
            if (on) { p.since.put(k[1], t); p.repeats.put(k[1], 0); send(p, k[1], KeyEvent.ACTION_DOWN, t, 0); }
            else { Long from = p.since.remove(k[1]); send(p, k[1], KeyEvent.ACTION_UP, from == null ? t : from, 0); }
        }
        main.removeCallbacks(repeat);
        if (held()) main.postDelayed(repeat, 60);
    }
    private static boolean held() { for (Pad p : pads.values()) if ((p.now & 15) != 0) return true; return false; }
    /** Arrows repeat while held, as on any remote. */
    private static final Runnable repeat = new Runnable() {
        @Override public void run() {
            long t = SystemClock.uptimeMillis();
            for (Pad p : new ArrayList<>(pads.values())) for (int i = 0; i < 4; i++) {
                Long from = p.since.get(KEYS[i][1]);
                if (from == null || t - from < 380) continue;
                int n = p.repeats.get(KEYS[i][1]) + 1;
                if (t - from < 380 + n * 105L - 105) continue;
                p.repeats.put(KEYS[i][1], n);
                send(p, KEYS[i][1], KeyEvent.ACTION_DOWN, from, n);
            }
            if (held()) main.postDelayed(this, 35);
        }
    };
    private static final Runnable sleepAgain = () -> { if (screen instanceof MainActivity) screen.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); };
    private static void send(Pad p, int key, int action, long down, int n) {
        Activity a = screen;
        if (a == null || a.isFinishing()) return;
        // A question in front of the screen is answered with the remote. Letting go always arrives.
        if (action == KeyEvent.ACTION_DOWN && !a.hasWindowFocus()) return;
        if (a instanceof MainActivity) { // Android does not see this controller: do not start the screen saver meanwhile
            a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            main.removeCallbacks(sleepAgain);
            main.postDelayed(sleepAgain, 120000);
        }
        KeyEvent e = new KeyEvent(down, SystemClock.uptimeMillis(), action, key, n, 0, p.id, 0, 0, InputDevice.SOURCE_GAMEPAD | InputDevice.SOURCE_DPAD);
        boolean used = a.dispatchKeyEvent(e);
        if (used || action != KeyEvent.ACTION_DOWN) return;
        int dir = key == KeyEvent.KEYCODE_DPAD_UP ? View.FOCUS_UP : key == KeyEvent.KEYCODE_DPAD_DOWN ? View.FOCUS_DOWN : key == KeyEvent.KEYCODE_DPAD_LEFT ? View.FOCUS_LEFT : key == KeyEvent.KEYCODE_DPAD_RIGHT ? View.FOCUS_RIGHT : 0;
        if (dir == 0) return;
        View f = a.getCurrentFocus(), to = f == null ? a.getWindow().getDecorView().findViewById(android.R.id.content) : f.focusSearch(dir);
        if (to != null && to != f) { if (to.isInTouchMode()) to.requestFocusFromTouch(); else to.requestFocus(dir); }
    }
}
