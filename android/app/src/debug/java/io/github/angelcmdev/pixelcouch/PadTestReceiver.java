package io.github.angelcmdev.pixelcouch;

import android.content.*;
import java.lang.reflect.*;

/** Debug only: plays the part of a USB controller. --ei m MASK holds those buttons. */
public class PadTestReceiver extends BroadcastReceiver {
    static Object pad;
    @Override public void onReceive(Context c, Intent i) {
        try {
            Class<?> k = Class.forName("io.github.angelcmdev.pixelcouch.UsbPad$Pad");
            if (pad == null) {
                Constructor<?> n = k.getDeclaredConstructor(); n.setAccessible(true); pad = n.newInstance();
                Field id = k.getDeclaredField("id"); id.setAccessible(true); id.setInt(pad, UsbPad.FIRST_ID);
            }
            Method a = UsbPad.class.getDeclaredMethod("apply", k, int.class); a.setAccessible(true);
            android.util.Log.i("PixelCouch", "TESTPAD " + i.getIntExtra("m", 0));
            a.invoke(null, pad, i.getIntExtra("m", 0));
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> { try { a.invoke(null, pad, 0); } catch (Exception e) { throw new RuntimeException(e); } }, i.getIntExtra("ms", 120));
        } catch (Exception e) { throw new RuntimeException(e); }
    }
}
