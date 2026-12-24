package io.github.angelcmdev.pixelcouch;

import android.app.Activity;
import android.os.Bundle;

/** Lets the person allow a controller for good, where Android offers it. It shows nothing. */
public class UsbAttachActivity extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        finish();
    }
}
