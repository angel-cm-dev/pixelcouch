package io.github.angelcmdev.pixelcouch;

import android.animation.TimeInterpolator;
import android.app.UiModeManager;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.*;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.animation.PathInterpolator;
import android.widget.*;
import java.util.Locale;

/** Colors, sizes, texts and motion shared by every screen. */
final class Ui {
    private Ui() {}
    // Set by the theme.
    static int BG, TEXT, MUTED, ACCENT, ON_ACCENT, GOLD, SURFACE, SURFACE_2;
    static Typeface HEAVY;
    static void use(Theme t) {
        BG = t.bg; TEXT = t.text; MUTED = t.muted; ACCENT = t.accent; ON_ACCENT = t.onAccent; GOLD = t.gold;
        SURFACE = t.light ? 0x14201640 : 0x17FFFFFF;
        SURFACE_2 = t.light ? 0x26201640 : 0x2BFFFFFF;
        HEAVY = t.mono ? Typeface.create(Typeface.MONOSPACE, Typeface.BOLD) : Typeface.create("sans-serif-black", Typeface.NORMAL);
    }
    static { use(Theme.ALL[0]); }
    static int alpha(int c, int a) { return c & 0xFFFFFF | a << 24; }
    static final PathInterpolator OUT = new PathInterpolator(.2f, .8f, .2f, 1f);
    static final TimeInterpolator SPRING = new PathInterpolator(.3f, 1.5f, .5f, 1f);
    static final Typeface BOLD = Typeface.create("sans-serif-medium", Typeface.NORMAL);

    static String t(String es, String en) { return Locale.getDefault().getLanguage().equals("es") ? es : en; }
    static boolean isTv(Context c) {
        if (BuildConfig.DEBUG && android.provider.Settings.Global.getInt(c.getContentResolver(), "pixelcouch_tv", 0) == 1) return true; // tests without a TV
        return ((UiModeManager) c.getSystemService(Context.UI_MODE_SERVICE)).getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION;
    }
    /**
     * Design pixels. On a TV everything is measured against the screen height (540 units tall), so it looks the same
     * on a 24 or an 85 inch set, whatever density the maker configured.
     */
    static int px(Context c, float v) {
        float unit = isTv(c) ? c.getResources().getDisplayMetrics().heightPixels / 540f : c.getResources().getDisplayMetrics().density;
        return Math.round(v * unit);
    }
    static TextView text(Context c, String s, float size, int color, Typeface f) {
        TextView v = new TextView(c);
        v.setText(s);
        v.setTextSize(TypedValue.COMPLEX_UNIT_PX, Ui.isTv(c) ? px(c, size) : size * c.getResources().getDisplayMetrics().scaledDensity);
        v.setTextColor(color);
        v.setTypeface(f);
        v.setIncludeFontPadding(false);
        return v;
    }
    static GradientDrawable round(int color, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }
    /** Focused, pressed and normal looks. */
    static StateListDrawable states(Context c, int normal, int focused, float radius) {
        StateListDrawable s = new StateListDrawable();
        // Focus: solid color with a soft halo around it, no hard outline.
        s.addState(new int[]{android.R.attr.state_focused}, halo(c, focused, radius));
        s.addState(new int[]{android.R.attr.state_pressed}, round(focused, radius));
        s.addState(new int[]{android.R.attr.state_selected}, round(alpha(ACCENT, 70), radius));
        s.addState(new int[]{}, round(normal, radius));
        s.setEnterFadeDuration(90);
        s.setExitFadeDuration(140);
        return s;
    }
    static android.graphics.drawable.Drawable halo(Context c, int color, float radius) {
        int g = px(c, 4);
        GradientDrawable in = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{color, mix(color, 0xFFFFFFFF, .16f)});
        in.setCornerRadius(radius);
        LayerDrawable l = new LayerDrawable(new android.graphics.drawable.Drawable[]{round(alpha(color, 46), radius + g), round(alpha(color, 70), radius + g / 2f), in});
        l.setLayerInset(0, -g, -g, -g, -g);
        l.setLayerInset(1, -g / 2, -g / 2, -g / 2, -g / 2);
        return l;
    }
    static int mix(int a, int b, float k) {
        return Color.rgb((int) (Color.red(a) + (Color.red(b) - Color.red(a)) * k), (int) (Color.green(a) + (Color.green(b) - Color.green(a)) * k), (int) (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * k));
    }
    /** Text and icons that turn to the right color when their button is focused. */
    static android.content.res.ColorStateList ink(int normal) {
        return new android.content.res.ColorStateList(new int[][]{{android.R.attr.state_focused}, {android.R.attr.state_pressed}, {}}, new int[]{ON_ACCENT, ON_ACCENT, normal});
    }
    static android.graphics.drawable.Drawable icon(Context c, int res, int size) {
        android.graphics.drawable.Drawable d = c.getDrawable(res).mutate();
        d.setTintList(ink(TEXT));
        d.setBounds(0, 0, px(c, size), px(c, size));
        return d;
    }
    static TextView iconButton(Context c, int res, String label, Runnable r) {
        TextView v = button(c, "", r);
        v.setContentDescription(label);
        v.setPadding(px(c, 12), 0, 0, 0);
        v.setCompoundDrawables(icon(c, res, 20), null, null, null);
        return v;
    }
    static TextView button(Context c, String s, Runnable r) {
        TextView v = text(c, s, 15, TEXT, BOLD);
        int h = px(c, 16), w = px(c, 10);
        v.setPadding(h, w, h, w);
        v.setMinHeight(px(c, 44));
        v.setGravity(Gravity.CENTER);
        v.setTextColor(ink(TEXT));
        v.setBackground(states(c, SURFACE, ACCENT, px(c, 22)));
        v.setFocusable(true);
        v.setOnClickListener(x -> r.run());
        grow(v, 1.06f);
        return v;
    }
    /** Springy growth while focused, and a small dip while touched. */
    static void grow(View v, float scale) {
        v.setOnFocusChangeListener((x, on) -> x.animate().scaleX(on ? scale : 1f).scaleY(on ? scale : 1f).setDuration(on ? 220 : 160).setInterpolator(on ? SPRING : OUT).start());
        dip(v);
    }
    @SuppressWarnings("ClickableViewAccessibility")
    static void dip(View v) {
        v.setOnTouchListener((x, e) -> {
            int a = e.getActionMasked();
            if (a == android.view.MotionEvent.ACTION_DOWN) x.animate().scaleX(.95f).scaleY(.95f).setDuration(90).start();
            else if (a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) x.animate().scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(SPRING).start();
            return false;
        });
    }
    static boolean motion(Context c) {
        return android.provider.Settings.Global.getFloat(c.getContentResolver(), android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) > 0f;
    }
    static void enter(View v, int index, float dx, float dy) {
        if (!motion(v.getContext())) return;
        v.setAlpha(0f);
        v.setTranslationX(dx);
        v.setTranslationY(dy);
        v.animate().alpha(1f).translationX(0).translationY(0).setStartDelay(Math.min(index, 12) * 35L).setDuration(340).setInterpolator(OUT).withEndAction(() -> v.animate().setStartDelay(0)).start();
    }
    static int hue(String s) {
        int h = 0;
        for (int i = 0; i < s.length(); i++) h = h * 31 + s.charAt(i);
        h ^= h >>> 15; h *= 0x9E3779B1; h ^= h >>> 13; // spread similar names over the whole color wheel
        return Math.floorMod(h, 360);
    }
    static int hsl(float h, float s, float v) { return Color.HSVToColor(new float[]{(h % 360 + 360) % 360, s, v}); }
    static void toast(Context c, String s) {
        TextView v = text(c, s, 15, TEXT, BOLD);
        v.setBackground(round(Theme.now.panelB | 0xFF000000, px(c, 18)));
        v.setPadding(px(c, 18), px(c, 12), px(c, 18), px(c, 12));
        android.app.Activity a = (android.app.Activity) c;
        FrameLayout root = a.findViewById(android.R.id.content);
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        p.bottomMargin = px(c, 48);
        root.addView(v, p);
        enter(v, 0, 0, px(c, 24));
        v.postDelayed(() -> v.animate().alpha(0).translationY(px(c, 16)).setDuration(220).withEndAction(() -> root.removeView(v)).start(), 2600);
    }
    static void immersive(android.app.Activity a) {
        a.getWindow().getAttributes().layoutInDisplayCutoutMode = android.os.Build.VERSION.SDK_INT >= 28 ? 1 : 0;
        a.getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
